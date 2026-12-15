// The player's fighting state machine (`G.combat`). Reads G.input, drives the motor (moveScale,
// strafe/aimYaw, lunges, grapples), resolves hits through G.rpg, and asks for feedback (hit stop,
// shake, haptics, fx:* events, damage numbers). No visuals: the animator reads `action`, the
// camera reads `ads` / mode calls, the HUD reads `ammo`, `charge`, `softTarget`, `whip` ...
//
// Stances: 'none' (holstered), 'melee' (third person), 'ranged' (first person). 'whip' is
// reported while a whip move is out (alt in melee/none).
//
// Call order each frame (see the report in combat/index.ts): input.update -> combat.update ->
// motor.update -> actors.update -> projectiles.update -> pickups.update -> camera.update.

import * as THREE from 'three';
import { G } from '../core/g';
import type { CombatApi } from '../core/contracts';
import type { DamageKind } from '../core/events';
import type { Actor, HitZone } from '../entities/actor';
import { angleDelta, clamp01, lerp, mulberry32 } from '../core/math';
import { raycastWorld } from '../core/physics';
import {
  BOW, REPEATER, RIFLE, SIGNAL_BURST, SKILLS, WHIP,
  type HeavyMove, type HitShape, type MeleeMoveset, type MeleeStep, type RangedMoveset, type SkillDef,
} from '../rpg/moves';
import { bowChargeMult, heavyChargeMult, rangeFalloff } from '../rpg/combatMath';
import { WATERSKIN_HEAL } from '../rpg/stats';
import type { ResolvedWeapon, WeaponSlotId } from '../rpg/rpg';
import type { WeaponProc } from '../rpg/items';
import { COMBAT_TUNING as T } from './tuning';
import { lashPoint, LashAim, type LashAnchor, type LashChoice } from './lash';
import { Footwork } from './footwork';
import { AimAssist } from './aimAssist';
import type { ProjectileView } from './projectiles';
import {
  canFocus, defenceOf, emit, enemyIdOf, fx, fxClear, fxo, haptic, rayZone, hitStop, impactFxFor, isMountedRider, isPlayerTarget,
  isYankable, shake,
} from './util';

const DEG = Math.PI / 180;
type Stance = 'none' | 'melee' | 'ranged';
type ActType =
  | 'step' | 'heavyCharge' | 'skill' | 'ult' | 'whipPull' | 'grapple' | 'drink' | 'draw' | 'bowDraw' | 'shot' | 'reload';
type Phase = 'windup' | 'active' | 'recovery';

/** Internal action record (one, reused). */
interface Act {
  type: ActType;
  id: string;
  anim: string;
  t: number;
  windup: number;
  active: number;
  recovery: number;
  /** Recovery time after which a buffered attack / skill may cut in. */
  cancel: number;
  chain: number;
  step: MeleeStep | SkillDef | null;
  heavyDef: HeavyMove | null;
  slot: WeaponSlotId;
  combo: number;
  /** Move damage multiplier actually used (step dmg, heavy charge lerp, ult table). */
  moveDmg: number;
  hits: number;
  ticks: number;
  hitIds: number[];
  yaw: number;
  moveScale: number;
  armored: boolean;
  iframes: boolean;
  /** Entered the active phase (swing fired). */
  fired: boolean;
  connected: boolean;
  finisher: boolean;
  heavy: boolean;
  target: Actor | null;
  /** Button whose hold may turn this into a heavy, or null. */
  holdBtn: 'attack' | 'alt' | null;
  /** Reach multiplier (whip weapons longer than the class default). */
  reachScale: number;
  /** Whip: what it reaches for. */
  whipTarget: THREE.Vector3;
  committed: boolean;
}

interface Dot {
  target: Actor;
  perTick: number;
  left: number;
  tick: number;
  kind: DamageKind;
}

const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();
const _hand = new THREE.Vector3();
const _aimO = new THREE.Vector3();
const _aimD = new THREE.Vector3();
const _list: Actor[] = [];
const _list2: Actor[] = [];
const _seen: Actor[] = [];

const yawOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);

/** Reusable options for strike(). */
interface StrikeOpts {
  slot: WeaponSlotId;
  moveDmg: number;
  kind: DamageKind;
  stagger: number;
  knockback: number;
  dirX: number;
  dirZ: number;
  point: THREE.Vector3 | null;
  zone: HitZone | null;
  headshot: boolean;
  mult: number;
  critBonus: number;
  hitStopMs: number;
  shake: number;
  melee: boolean;
  finisher: boolean;
  quiet: boolean;
  procs: boolean;
}

export class Combat implements CombatApi {
  // --- CombatApi ---------------------------------------------------------------------------------
  private _stance: Stance = 'none';
  weaponClass: string | null = null;
  ads = 0;
  charge = 0;
  lockTarget: Actor | null = null;
  softTarget: Actor | null = null;
  inCombat = false;
  /** Magazine of the equipped ranged weapon (kept across stance changes; -1 for bows). */
  private mag = -1;
  get ammo(): number {
    return this._stance === 'ranged' ? this.mag : -1;
  }
  reloading = 0;
  readonly whip = {
    active: false, phase: 'recover' as 'throw' | 'latched' | 'recover', t: 0,
    free: new THREE.Vector3(),
    grip: null as THREE.Vector3 | null,
    // A boss or other moving anchor updates after Combat this frame. Keep
    // the actual contact while latched, even once the next cast is disabled.
    get tip(){ return this.grip ?? this.free; },
  };

  // --- extra public state (HUD / camera / Player read these) -------------------------------------
  /** Current hip/ADS spread half-angle (rad), for the reticle. */
  spread = 0;
  /** A grapple point the whip would latch right now (for a HUD marker), or null. */
  grappleCandidate: THREE.Vector3 | null = null;
  lashHint = '';
  readonly lash = new LashAim();
  private casting: LashChoice | null = null;
  private selected: LashChoice | null = null;
  private aimingLash = false;
  private lashHold = 0;
  private pauseFrame = -1;
  private holdGuard = false;

  addAnchor(a: LashAnchor) {
    return this.lash.add(a);
  }
  /** Hits pass through (skill i-frames). Dodge i-frames live on the motor. */
  iframes = false;
  /** Not staggered by hits (heavy charge hyper-armour, Juggernaut). */
  armored = false;
  /** Current combo index (next light attack). */
  combo = 0;
  /** Seconds until a ranged weapon can fire after drawing. */
  drawLock = 0;
  readonly aim = new AimAssist();
  /** Total kills credited (debug). */
  kills = 0;

  private act: Act;
  private acting = false;
  private readonly actionOut = { id: '', anim: '', t: 0, dur: 0, phase: 'windup' as Phase };
  private buf: 'attack' | 'alt' | 'skill1' | 'skill2' | 'skill3' | 'heal' | null = null;
  private bufT = 0;
  private chainLeft = 0;
  private whipCombo = 0;
  private whipChainLeft = 0;
  private dodgeBuf = 0;
  private releaseVirtualDash = false;
  private swapHeld = 0;
  private swapHolsterDone = false;
  private adsOn = false;
  private adsToggle = false;
  private bloom = 0;
  private fireCd = 0;
  private idleFire = 0;
  private stormT = 0;
  private quiet = 99;
  private pressureCheck = 0;
  private lookYaw = 0;
  private lookRate = 0;
  private lookNoted = false;
  private prevCamYaw = NaN;
  private lockLos = 0;
  private flickCd = 0;
  private pullCd = 0;
  private grappleCd = 0;
  private hitCounter = 0;
  private whipRecoverT = 0;
  private readonly whipFrom = new THREE.Vector3();
  private readonly whipLatch = new THREE.Vector3();
  private grappleTarget = new THREE.Vector3();
  private latchedActor: Actor | null = null;
  private readonly dots: Dot[] = [];
  private readonly dotPool: Dot[] = [];
  private readonly diedSeen = new WeakSet<Actor>();
  private readonly rewarded = new WeakSet<Actor>();
  private readonly pendingKills: Actor[] = [];
  private readonly footwork = new Footwork();
  private rng = mulberry32(0xc0ba7);
  private readonly ho: StrikeOpts = {
    slot: 'melee', moveDmg: 1, kind: 'slash', stagger: 0, knockback: 0, dirX: 0, dirZ: 0, point: null, zone: null,
    headshot: false, mult: 1, critBonus: 0, hitStopMs: 0, shake: 0, melee: true, finisher: false, quiet: false, procs: true,
  };
  private lastRangedId: string | null = null;
  private unsub: (() => void)[] = [];

  constructor() {
    this.act = {
      type: 'step', id: '', anim: '', t: 0, windup: 0, active: 0, recovery: 0, cancel: 0, chain: 0, step: null, heavyDef: null,
      slot: 'melee', combo: 0, moveDmg: 1, hits: 1, ticks: 0, hitIds: [], yaw: 0, moveScale: 1, armored: false, iframes: false,
      fired: false, connected: false, finisher: false, heavy: false, target: null, holdBtn: null, reachScale: 1,
      whipTarget: new THREE.Vector3(), committed: false,
    };
    const ev = G.events;
    if (ev) {
      this.unsub.push(ev.on('combat:hit', (p) => {
        const pl = G.player as Actor | undefined;
        if (!pl) return;
        if (p.attacker === pl || p.target === pl) this.touchCombat();
        if (p.killed && p.attacker === pl && p.target !== pl) {
          const a = G.actors?.get(p.target.id);
          if (a && !this.rewarded.has(a) && !this.pendingKills.includes(a)) this.pendingKills.push(a);
        }
      }));
      this.unsub.push(ev.on('actor:aggro', () => this.touchCombat()));
      this.unsub.push(ev.on('actor:died', (p) => {
        const a = G.actors?.get(p.actor.id);
        if (a) this.diedSeen.add(a);
      }));
      this.unsub.push(ev.on('dialog:open', () => this.cancelInput()));
      this.unsub.push(ev.on('game:pause', ({ paused }) => { if (paused) this.cancelInput(); }));
      this.unsub.push(ev.on('mount:on', () => this.cancelInput()));
      this.unsub.push(ev.on('mount:off', () => this.cancelInput()));
      this.unsub.push(ev.on('singer:hook', () => this.cancelInput()));
      this.unsub.push(ev.on('player:died', () => this.onPlayerDied()));
      this.unsub.push(ev.on('rpg:equip', (p) => {
        if (p.slot === 'melee' || p.slot === 'ranged' || p.slot === 'whip') this.onEquipChange(p.slot);
      }));
    }
    this.syncWeapon();
  }

  // =============================================================================================
  // CombatApi getters
  // =============================================================================================

  get stance(): 'none' | 'melee' | 'whip' | 'ranged' {
    if (this.acting && this.act.slot === 'whip' && (this.act.type === 'step' || this.act.type === 'heavyCharge' ||
      this.act.type === 'whipPull' || this.act.type === 'grapple')) return 'whip';
    return this._stance;
  }

  /** The stance you stay in (never 'whip'). */
  get baseStance(): Stance {
    return this._stance;
  }

  get aimedAtGrip() {
    const choice=this.lash.choice;
    return choice?.kind==='custom' || choice?.kind==='lip' ||
      (this.acting && this.act.type==='grapple');
  }

  /** A timed catch in reach, beyond merely having a target in view. */
  get catchReady(): boolean {
    const c = this.lash.choice;
    if (!c || this.acting || G.singer?.hasPlayer || this._stance === 'ranged') return false;
    if (c.kind === 'pull' && c.actor) return isMountedRider(c.actor);
    return !!c.anchor?.catch && !!this.inCombat;
  }

  get action(): { id: string; anim: string; t: number; dur: number; phase: Phase } | null {
    if (!this.acting) return null;
    const a = this.act;
    const o = this.actionOut;
    o.id = a.id;
    o.anim = a.anim;
    o.t = a.t;
    o.dur = a.windup + a.active + a.recovery;
    o.phase = this.phase();
    return o;
  }

  /** Called by the camera rig with the look input it consumed (radians, InputApi signs). */
  noteLook(dyaw: number, dpitch: number, dt: number): void {
    this.lookNoted = true;
    this.lookYaw = dyaw;
    this.lookRate = dt > 0 ? Math.hypot(dyaw, dpitch) / dt : 0;
    this.aim.noteLook(dyaw, dpitch, dt);
  }

  /** Called by Player when it takes damage. */
  onPlayerHurt(): void {
    this.touchCombat();
  }

  dispose(): void {
    for (const u of this.unsub) u();
    this.unsub.length = 0;
  }

  // =============================================================================================
  // Frame
  // =============================================================================================

  update(dt: number): void {
    const m = G.motor;
    const rpg = G.rpg;
    if (!m || !rpg) return;
    const inp = G.input;
    if (this.releaseVirtualDash) {
      this.releaseVirtualDash = false;
      try { inp?.virtualPress('dash', false); } catch { /* optional */ }
    }

    G.wakes?.update(dt);
    this.tickTimers(dt);
    const dead = m.state === 'dead' || !(G.player?.alive ?? true);
    const live = !!inp && inp.gameplayEnabled !== false && !G.paused && !dead
      && G.uzur?.state!=='heart' && G.uzur?.state!=='collapse';

    // Motor took over (dodge, stagger, grapple, death): drop what we were doing.
    if (this.acting) this.checkInterrupts();

    if (!live) this.cancelInput();
    else if (this.holdGuard && !inp.held('attack')) this.holdGuard = false;
    if (live) {
      this.handleSwap(dt);
      this.handleLock();
      this.handleDash();
      if (!inp.pressed('dash') && this.dodgeBuf <= 0 && m.state !== 'dodge') this.handleButtons();
    } else if (dead) {
      this.cancelAction();
      this.buf = null;
      this.charge = 0;
      if (this.lockTarget) this.lockTarget = null;
    }

    if (this.acting) this.advance(dt);
    if (this.dodgeBuf > 0 && (!this.acting || this.phase() !== 'active')) this.fireBufferedDodge();
    if (!this.acting && live) this.tryBuffered();

    if (this._stance === 'ranged') this.updateRanged(dt, live);
    if (!this.aimingLash) this.lash.endTap();
    this.updateLashChoice(live && this._stance !== 'ranged' && m.state !== 'external' && m.state !== 'grapple');

    this.inferLook(dt);
    this.updateLock(dt);
    this.updateSoftTarget();
    this.updateWhipTip(dt);
    this.updateDots(dt);
    this.driveMotor();
    this.processKills();
    // noteLook() is per frame: forget it once used.
    this.lookRate = 0;
    this.lookYaw = 0;
    this.lookNoted = false;
    this.prevCamYaw = G.cam ? G.cam.yaw : NaN;
  }

  /** Without noteLook(), read look input off the camera's yaw change (no auto-turn while strafing). */
  private inferLook(dt: number) {
    if (this.lookNoted || !G.cam || !Number.isFinite(this.prevCamYaw) || !(dt > 0)) return;
    if (!G.motor.strafe) return;
    this.lookYaw = angleDelta(this.prevCamYaw, G.cam.yaw) - this.aim.appliedYaw;
    this.lookRate = Math.abs(this.lookYaw) / dt;
  }

  private tickTimers(dt: number) {
    if (this.bufT > 0) { this.bufT -= dt; if (this.bufT <= 0) this.buf = null; }
    if (this.chainLeft > 0 && !this.acting) { this.chainLeft -= dt; if (this.chainLeft <= 0) this.combo = 0; }
    if (this.whipChainLeft > 0 && !this.acting) { this.whipChainLeft -= dt; if (this.whipChainLeft <= 0) this.whipCombo = 0; }
    if (this.dodgeBuf > 0) this.dodgeBuf -= dt;
    if (this.flickCd > 0) this.flickCd -= dt;
    if (this.pullCd > 0) this.pullCd -= dt;
    if (this.grappleCd > 0) this.grappleCd -= dt;
    if (this.drawLock > 0) this.drawLock -= dt;
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.stormT > 0) this.stormT -= dt;
    this.quiet += dt;
    // Sample the live reservation ledger during a lull, and always at the
    // quiet boundary. Interrupted attacks leave no cached threat.
    this.pressureCheck -= dt;
    const expiring = this.inCombat && this.quiet > T.combatQuietTime;
    if (G.boss?.active) this.touchCombat();
    else if (expiring || this.pressureCheck <= 0) {
      this.pressureCheck = .2;
      if (G.threats?.pressing) this.touchCombat();
    }
    if (this.inCombat && this.quiet > T.combatQuietTime) {
      this.inCombat = false;
      emit('combat:state', { inCombat: false });
    }
  }

  private touchCombat() {
    this.quiet = 0;
    if (!this.inCombat) {
      this.inCombat = true;
      emit('combat:state', { inCombat: true });
    }
  }

  // =============================================================================================
  // Stance / weapons
  // =============================================================================================

  private weapon(slot: WeaponSlotId): ResolvedWeapon | null {
    try { return G.rpg?.getWeapon(slot) ?? null; } catch { return null; }
  }

  private syncWeapon() {
    const s = this._stance;
    const w = s === 'none' ? null : this.weapon(s);
    this.weaponClass = w?.cls ?? null;
    if (s === 'ranged') {
      if (w && w.id !== this.lastRangedId) {
        this.lastRangedId = w.id;
        this.mag = w.cls === 'bow' ? -1 : (w.magSize ?? (w.cls === 'rifle' ? RIFLE.fire.magSize : REPEATER.fire.magSize));
        this.reloading = 0;
      }
    }
  }

  private onEquipChange(slot: string) {
    if (slot === 'ranged') this.lastRangedId = null;
    if (this._stance !== 'none' && slot === this._stance && !this.weapon(this._stance)) {
      this.setStance(this._stance === 'ranged' && this.weapon('melee') ? 'melee' : 'none');
      return;
    }
    if (slot === this._stance) this.syncWeapon();
  }

  /** Change stance (draw / holster). `quiet` skips the draw animation (attack-from-holster). */
  setStance(s: Stance, quiet = false): void {
    if (s !== 'none' && !this.weapon(s)) return;
    const prev = this._stance;
    if (s === prev) return;
    this.cancelAction();
    this.buf = null;
    this.aimingLash = false;
    this._stance = s;
    this.syncWeapon();
    if (s === 'ranged') {
      this.lockTarget = null;
      this.drawLock = T.drawRangedTime;
      try { G.cam?.setMode('first'); } catch { /* optional */ }
    } else {
      if (prev === 'ranged') {
        this.setAdsOn(false);
        this.adsToggle = false;
        this.ads = 0;
        this.aim.release();
        this.charge = 0;
      }
      this.drawLock = s === 'melee' ? T.drawMeleeTime : 0;
      try { G.cam?.setMode(G.camels?.riding||G.singer?.riding?'mount':'third'); } catch { /* optional */ }
    }
    const w = s === 'none' ? null : this.weapon(s);
    emit('rpg:weapon', { itemId: w?.id ?? null, holstered: s === 'none', ranged: s === 'ranged' });
    if (!quiet) {
      const anim = s === 'none' ? 'holster' : s === 'ranged' ? 'draw_ranged' : 'draw_melee';
      const dur = s === 'ranged' ? T.drawRangedTime : T.drawMeleeTime;
      this.begin('draw', anim, anim, 0, dur, 0, 0, s === 'ranged' ? 'ranged' : 'melee');
      this.act.moveScale = 1;
    }
  }

  private handleSwap(dt: number) {
    const inp = G.input;
    if (inp.pressed('swap')) {
      this.swapHeld = 0;
      this.swapHolsterDone = false;
    }
    if (inp.held('swap')) {
      this.swapHeld += Math.max(dt, 1 / 120);
      if (!this.swapHolsterDone && Math.max(this.swapHeld, inp.holdTime('swap')) >= T.swapHoldHolster) {
        this.swapHolsterDone = true;
        this.setStance('none');
      }
    } else if (inp.released('swap')) {
      if (!this.swapHolsterDone) this.cycleStance();
      this.swapHolsterDone = false;
      this.swapHeld = 0;
    }
  }

  private cycleStance() {
    const hasM = !!this.weapon('melee');
    const hasR = !!this.weapon('ranged');
    switch (this._stance) {
      // Strike already draws melee from rest. Swap shows the ranged icon.
      case 'none': this.setStance(hasR ? 'ranged' : hasM ? 'melee' : 'none'); break;
      case 'melee':
        if (hasR) this.setStance('ranged');
        else emit('ui:toast', { text: 'No ranged weapon equipped.', kind: 'warn' });
        break;
      case 'ranged': this.setStance(hasM ? 'melee' : 'none'); break;
    }
  }

  // =============================================================================================
  // Buttons
  // =============================================================================================

  private handleDash() {
    const inp = G.input;
    if (!inp.pressed('dash')) return;
    this.buf = null;
    if (this.aimingLash) this.charge = 0;
    this.aimingLash = false;
    this.holdGuard = !!inp.held('attack');
    if (!this.acting) return;
    const ph = this.phase();
    const a = this.act;
    // The hit window is short and committed: hold the dodge until it ends.
    if (ph === 'active' && (a.type === 'step' || a.type === 'skill' || a.type === 'ult') && !a.iframes) {
      inp.consume('dash');
      this.dodgeBuf = Math.max(T.dodgeBuffer, a.windup + a.active - a.t + 0.05);
      return;
    }
    // Anything else (windup, recovery, drinking before the sip, bow draw) yields to the dodge.
    if (a.type === 'drink' && a.committed) {
      // The sip already went down: finishing the animation is optional.
      this.cancelAction();
      return;
    }
    if (a.type === 'grapple' || a.type === 'whipPull') {
      if (ph !== 'recovery') return;
    }
    if (a.type === 'drink' && T.drinkCancelSpendsCharge) G.rpg?.drink();
    this.cancelAction();
  }

  private handleButtons() {
    const inp = G.input;
    const st = this._stance;
    if (inp.pressed('heal')) this.queue('heal');
    if (inp.pressed('skill1')) this.queue('skill1');
    if (inp.pressed('skill2')) this.queue('skill2');
    if (inp.pressed('skill3')) this.queue('skill3');
    if (st !== 'ranged') {
      if (inp.pressed('attack')) {
        if (st === 'none') {
          if (this.weapon('melee')) this.setStance('melee', true);
          else if (this.weapon('ranged')) { this.setStance('ranged'); return; }
        }
        this.queue('attack');
      }
      if (inp.pressed('alt') && G.motor.state !== 'external' && !G.singer?.hasPlayer) {
        this.aimingLash = true;
        this.lash.beginTap();
        this.lashHold = 0;
      }
      if (this.aimingLash && inp.held('alt')) {
        this.lashHold = inp.holdTime('alt');
        if (!this.lash.choice || this.lash.choice.kind === 'strike') this.charge = clamp01(this.lashHold / WHIP.heavy.charge);
        else this.charge = 0;
      }
      if (this.aimingLash && inp.released('alt')) {
        this.aimingLash = false;
        this.charge = 0;
        this.selected = this.lash.choice;
        this.queue('alt');
      }
    }
    if (this.acting) this.tryCancelInto();
    else this.tryBuffered();
  }

  private queue(b: NonNullable<Combat['buf']>) {
    this.buf = b;
    this.bufT = T.inputBuffer;
  }

  /** Mid-action: can the buffered input cut in now? */
  private tryCancelInto() {
    if (!this.buf || !this.acting) return;
    const a = this.act;
    const ph = this.phase();
    if (a.type === 'heavyCharge' || a.type === 'bowDraw') return;
    if (a.type === 'draw') { this.tryBuffered(true); return; }
    const intoRecovery = a.t - a.windup - a.active;
    const b = this.buf;
    // Skills / heal cut any recovery; attacks wait for the step's cancel point.
    if (ph === 'recovery') {
      if (b === 'skill1' || b === 'skill2' || b === 'skill3' || b === 'heal') { this.tryBuffered(true); return; }
      if (intoRecovery >= a.cancel) this.tryBuffered(true);
    }
  }

  private tryBuffered(interrupt = false) {
    const b = this.buf;
    if (!b) return;
    const st = this._stance;
    let ok = false;
    switch (b) {
      case 'attack': if (st !== 'ranged') ok = this.startLight(interrupt); break;
      case 'alt': if (st !== 'ranged') ok = this.startWhip(interrupt); break;
      case 'skill1': ok = this.startSkill(0, interrupt); break;
      case 'skill2': ok = this.startSkill(1, interrupt); break;
      case 'skill3': ok = this.startUlt(interrupt); break;
      case 'heal': ok = this.startDrink(interrupt); break;
    }
    if (ok || b === 'heal') { this.buf = null; this.bufT = 0; }
  }

  // =============================================================================================
  // Actions
  // =============================================================================================

  private phase(): Phase {
    const a = this.act;
    if (a.t < a.windup) return 'windup';
    if (a.t < a.windup + a.active) return 'active';
    return 'recovery';
  }

  private speedMul(slot: WeaponSlotId): number {
    const w = this.weapon(slot);
    const s = (G.rpg?.stats?.attackSpeed ?? 1) * (w?.speed ?? 1);
    return Math.max(T.minAttackSpeed, s);
  }

  private begin(type: ActType, id: string, anim: string, windup: number, active: number, recovery: number, cancel: number, slot: WeaponSlotId) {
    if (this.acting) this.endAction(true);
    const a = this.act;
    a.type = type; a.id = id; a.anim = anim; a.t = 0;
    a.windup = windup; a.active = active; a.recovery = recovery; a.cancel = cancel; a.chain = 0;
    a.step = null; a.heavyDef = null; a.slot = slot; a.combo = 0; a.moveDmg = 1; a.hits = 1; a.ticks = 0;
    a.hitIds.length = 0; a.yaw = G.motor.yaw; a.moveScale = T.defaultAttackMoveScale; a.armored = false; a.iframes = false;
    a.fired = false; a.connected = false; a.finisher = false; a.heavy = false; a.target = null; a.holdBtn = null;
    a.reachScale = 1; a.committed = false;
    this.footwork.reset();
    this.acting = true;
  }

  /** Light attack (combo step) with the melee weapon. */
  private startLight(interrupt: boolean): boolean {
    const w = this.weapon('melee');
    if (!w) return false;
    const ms = w.moveset as MeleeMoveset;
    if (!ms || !('combo' in ms)) return false;
    if (this.acting && !interrupt) return false;
    if (this.combo >= ms.combo.length) this.combo = 0;
    const idx = this.combo;
    const step = ms.combo[idx];
    this.beginStep(step, 'melee', idx, step.dmg, ms.attackMoveScale);
    const a = this.act;
    a.finisher = idx === ms.combo.length - 1;
    a.heavyDef = ms.heavy;
    a.holdBtn = G.input.held('attack') ? 'attack' : null;
    this.combo = idx + 1;
    return true;
  }

  private beginStep(
    step: MeleeStep | SkillDef, slot: WeaponSlotId, combo: number, moveDmg: number, moveScale: number,
    type: ActType = 'step', reachScale = 1,
  ) {
    const sp = type === 'ult' ? 1 : this.speedMul(slot);
    const cancel = 'cancel' in step ? (step as MeleeStep).cancel : step.recovery * 0.5;
    this.begin(type, step.id, step.anim, step.windup / sp, step.active / sp, step.recovery / sp, cancel / sp, slot);
    const a = this.act;
    // Variants with a longer shaft add metres to the authored thrust.
    const weapon=slot==='melee'&&type==='step'?this.weapon(slot):null;
    const extra=weapon?.cls==='spear'?weapon.reach-3.6:0;
    a.reachScale = reachScale+extra/Math.max(.1,step.shape.reach);
    if (slot === 'whip') this.whipChainLeft = 0;
    else this.chainLeft = 0;
    a.step = step;
    a.combo = combo;
    a.moveDmg = moveDmg;
    a.hits = Math.max(1, step.hits ?? 1);
    a.chain = 'chain' in step ? (step as MeleeStep).chain : 0.3;
    a.moveScale = (step as MeleeStep).moveScale ?? moveScale;
    const tags = step.tags ?? [];
    a.iframes = tags.includes('iframes');
    a.armored = tags.includes('armor');
    // Signal Burst radiates from the courier. A weapon's steering lunge
    // must not move its centre towards a target during the windup.
    if(type!=='ult')this.aimStep(step, slot);
  }

  /** Pick the target, face it, and commit the lunge (magnetised toward the target). */
  private aimStep(step: MeleeStep | SkillDef, slot: WeaponSlotId) {
    const m = G.motor;
    const a = this.act;
    const shape = step.shape;
    const reach = shape.reach * a.reachScale;
    const tags = step.tags ?? [];
    const isDash = tags.includes('dash') || tags.includes('leap');
    const baseLunge = ('lunge' in step ? (step as MeleeStep).lunge : 0) || 0;
    const travel = ('distance' in step ? step.distance : undefined) ?? baseLunge;
    const range = Math.max(reach, travel) + T.magnetRange;
    const tgt = this.pickTarget(range);
    a.target = tgt;
    let yaw = m.yaw;
    if (tgt) yaw = yawOf(tgt.pos.x - m.pos.x, tgt.pos.z - m.pos.z);
    else {
      const ix = m.intent.x, iz = m.intent.z;
      if (Math.hypot(ix, iz) > 0.2) yaw = yawOf(ix, iz);
    }
    a.yaw = yaw;
    m.yaw = yaw;
    if (m.state === 'external' || m.state === 'grapple') return;
    if (this.footwork.prepare(step.id, travel, tgt)) return;
    let dist = travel;
    if (tgt) {
      const surf = Math.hypot(tgt.pos.x - m.pos.x, tgt.pos.z - m.pos.z) - tgt.radius - 0.4;
      if (isDash) {
        // The long thrust stops with the point through the target.
        dist = Math.min(travel, Math.max(0, surf - T.magnetStandoff));
      } else if (slot === 'whip') {
        dist = Math.min(baseLunge, Math.max(0, surf - T.magnetStandoff));
      } else {
        // Close to ~55% of reach (magnetism), never less than the authored lunge unless that
        // would run into the target, never more than lunge + magnetRange.
        const minL = Math.min(baseLunge, Math.max(0, surf - T.magnetStandoff));
        dist = Math.max(minL, Math.min(baseLunge + T.magnetRange, surf - reach * 0.55));
      }
    }
    const dur = Math.max(0.05, (a.windup + a.active) * T.lungeTimeFrac);
    if (step.id.startsWith('spear_') && step.id!=='spear_heavy' && G.input.held('attack')) {
      // Start a visible step now, but never magnetise a potential
      // plant metres down the lane towards the incoming horns.
      dist=Math.min(baseLunge,dist);
    }
    if (dist > 0.01) m.lunge(yaw, dist, dur);
  }

  /** Lock target, or best soft target within `range`. */
  private pickTarget(range: number): Actor | null {
    const lt = this.lockTarget;
    if (lt && lt.alive) return lt;
    return this.softTargetWithin(range);
  }

  private softTargetWithin(range: number): Actor | null {
    const m = G.motor;
    const actors = G.actors;
    if (!actors) return null;
    _o.set(m.pos.x, m.pos.y + 1.1, m.pos.z);
    // Forward: stick direction when moving, else the body's facing.
    let fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw);
    const il = Math.hypot(m.intent.x, m.intent.z);
    if (il > 0.2) { fx = m.intent.x / il; fz = m.intent.z / il; }
    let best: Actor | null = null;
    let bestS = Infinity;
    const cone = T.softConeDeg * DEG;
    for (const a of actors.list) {
      if (!isPlayerTarget(a, T.hitNeutral) || !canFocus(a)) continue;
      const dx = a.pos.x - _o.x, dz = a.pos.z - _o.z;
      const dy = a.pos.y - m.pos.y;
      if (Math.abs(dy) > 4 + a.height) continue;
      const d = Math.hypot(dx, dz);
      if (d - a.radius > range) continue;
      const c = d > 1e-3 ? (dx * fx + dz * fz) / d : 1;
      const ang = Math.acos(Math.max(-1, Math.min(1, c))) - Math.atan2(a.radius, Math.max(d, 0.1));
      // Very close enemies behind you still count (a little), the cone handles the rest.
      if (ang > cone && d - a.radius > 1.4) continue;
      const s = Math.max(0, ang) / cone + (d / range) * 0.8;
      if (s < bestS) { bestS = s; best = a; }
    }
    return best;
  }

  private startHeavyCharge() {
    const a = this.act;
    const h = a.heavyDef;
    if (!h) return;
    const slot = a.slot;
    const ms = slot === 'whip' ? WHIP.attackMoveScale : (this.weapon('melee')?.moveset as MeleeMoveset | undefined)?.attackMoveScale ?? T.defaultAttackMoveScale;
    const btn = a.holdBtn;
    const hold=h.id==='spear_heavy'?T.braceHold:T.heavyMaxHold;
    this.begin('heavyCharge', h.id + '_charge', h.anim + '_charge', h.charge + hold, 0, 0, 0, slot);
    const b = this.act;
    b.heavyDef = h;
    b.holdBtn = btn;
    b.armored = !!h.armored;
    b.moveScale = Math.min(ms, 0.35);
    b.reachScale = slot === 'whip' ? this.whipReachScale() : 1;
    this.charge = 0;
    if (slot === 'whip') this.whipBack();
    // Face the target while winding up.
    const tgt = this.pickTarget(h.shape.reach * b.reachScale + T.magnetRange);
    b.target = tgt;
    if (tgt) b.yaw = G.motor.yaw = yawOf(tgt.pos.x - G.motor.pos.x, tgt.pos.z - G.motor.pos.z);
  }

  /** Called by a charging enemy at the tip, before its body reaches us.
   * A committed plant consumes the charged thrust. No passive immunity. */
  tryBrace(t:Actor) {
    const a=this.act,m=G.motor;
    if (!this.acting || a.type!=='heavyCharge' || a.heavyDef?.id!=='spear_heavy' ||
        !G.input.held('attack') || this.charge<T.braceCharge ||
        !m.grounded || m.state!=='ground' || m.speed>2.45) return false;
    if (a.target?.alive && a.target!==t) return false;
    const to=yawOf(t.pos.x-m.pos.x,t.pos.z-m.pos.z);
    if (Math.abs(angleDelta(m.yaw,to))>T.braceAngle) return false;
    this.releaseHeavy();
    m.lunge(to,0,.01);
    m.yaw=a.yaw=to;
    a.moveScale=0;
    a.target=t;
    a.t=a.windup*.92;
    return true;
  }

  private releaseHeavy() {
    const c = this.act;
    const h = c.heavyDef!;
    const frac = clamp01(c.t / Math.max(0.01, h.charge));
    const slot = c.slot;
    const reachScale = c.reachScale;
    const moveScale = slot === 'whip' ? WHIP.attackMoveScale : (this.weapon('melee')?.moveset as MeleeMoveset | undefined)?.attackMoveScale ?? T.defaultAttackMoveScale;
    this.charge = 0;
    this.beginStep(h, slot, 0, heavyChargeMult(frac, h.minDmg, h.dmg), moveScale, 'step', reachScale);
    const a = this.act;
    a.heavy = true;
    a.finisher = true;
    a.armored = !!h.armored;
    if (slot === 'melee') this.combo = 0;
    else {
      this.whipCombo = 0;
      const m = G.motor;
      _hand.set(m.pos.x, m.pos.y + T.whipHandHeight, m.pos.z);
      if (a.target) a.target.aimPoint(a.whipTarget);
      else a.whipTarget.set(_hand.x - Math.sin(a.yaw) * h.shape.reach * reachScale, _hand.y, _hand.z - Math.cos(a.yaw) * h.shape.reach * reachScale);
      this.whipOut(a.whipTarget);
    }
  }

  // --- skills ------------------------------------------------------------------------------------

  private startSkill(i: 0 | 1, interrupt: boolean): boolean {
    if (this.acting && !interrupt) return false;
    const rpg = G.rpg;
    let st = this._stance;
    if (st === 'none') {
      if (!this.weapon('melee')) return false;
      this.setStance('melee', true);
      st = 'melee';
    }
    const slot: 'melee' | 'ranged' = st === 'ranged' ? 'ranged' : 'melee';
    const skills = rpg.skillsFor(slot) as SkillDef[];
    const sk = skills[i];
    if (!sk) return false;
    if (!rpg.skillReady(sk.id)) return false;
    if (sk.tags.includes('leap') && !['ground', 'slide', 'air'].includes(G.motor.state)) return false;
    if (slot === 'ranged' && this.drawLock > 0) return false;
    rpg.triggerCooldown(sk.id);
    const ms = slot === 'melee' ? (this.weapon('melee')?.moveset as MeleeMoveset).attackMoveScale : 0.6;
    this.beginStep(sk, slot, 0, sk.dmg, ms, 'skill');
    this.act.finisher = true;
    if (slot === 'melee') this.combo = 0;
    return true;
  }

  private startUlt(interrupt: boolean): boolean {
    if (this.acting && !interrupt) return false;
    const rpg = G.rpg;
    const sb = rpg.signalBurst;
    if (!sb?.unlocked || !rpg.skillReady(SIGNAL_BURST.id)) return false;
    const slot: WeaponSlotId = this.weapon('melee') ? 'melee' : this.weapon('ranged') ? 'ranged' : 'whip';
    rpg.triggerCooldown(SIGNAL_BURST.id, SIGNAL_BURST.cooldown * (rpg.stats?.skillCooldownMult ?? 1));
    const def = SKILLS[SIGNAL_BURST.id];
    this.beginStep(def, slot, 0, sb.dmg, 0.1, 'ult');
    const a = this.act;
    a.iframes = true;
    a.armored = true;
    a.finisher = true;
    this.ultRadius = sb.radius;
    this.ultStagger = sb.stagger;
    const p=G.motor.pos;
    fxClear().scale=sb.radius;
    fx('signal_gather',p.x,p.y,p.z,fxo);
    return true;
  }
  private ultRadius = 6;
  private ultStagger = 1.5;

  // --- drink -------------------------------------------------------------------------------------

  private startDrink(interrupt: boolean): boolean {
    const rpg = G.rpg;
    if (this.acting && !interrupt) return false;
    if (rpg.waterskin.charges <= 0) {
      emit('ui:toast', { text: 'Your waterskin is empty.', kind: 'warn' });
      return false;
    }
    if (rpg.hp >= rpg.maxHp) return false;
    this.begin('drink', 'drink', 'drink', T.drinkCommit, 0.001, Math.max(0.05, T.drinkTime - T.drinkCommit), 0, this._stance === 'ranged' ? 'ranged' : 'melee');
    this.act.moveScale = T.drinkMoveScale;
    return true;
  }

  // --- whip --------------------------------------------------------------------------------------

  private whipReachScale(): number {
    const w = this.weapon('whip');
    return w ? Math.max(0.5, w.reach / 6.5) : 1;
  }

  private startWhip(interrupt: boolean): boolean {
    if (this.acting && !interrupt) return false;
    const w = this.weapon('whip');
    if (!w) return false;
    if (G.motor.state === 'grapple') return false;
    const reachScale = this.whipReachScale();
    const reach = 6.5 * reachScale;
    this.getAim(_aimO, _aimD);
    _hand.set(G.motor.pos.x, G.motor.pos.y + T.whipHandHeight, G.motor.pos.z);
    const c = this.selected;
    this.selected = null;
    if (c && this.lash.valid(c)) {
      if (c.kind === 'lip' || c.kind === 'custom') {
        this.startGrapple(c.pos);
        this.casting = c;
        return true;
      }
      if (c.kind === 'pull' && c.actor) {
        this.startPull(c.actor);
        return true;
      }
    }
    if (this.lashHold >= T.heavyDecide + 0.1 && (!c || c.kind === 'strike')) {
      this.beginStep(WHIP.heavy, 'whip', 0,
        heavyChargeMult(clamp01(this.lashHold / WHIP.heavy.charge), WHIP.heavy.minDmg, WHIP.heavy.dmg),
        WHIP.attackMoveScale, 'step', reachScale);
      this.act.heavy = this.act.finisher = true;
      this.act.whipTarget.copy(_hand).addScaledVector(_aimD, reach);
      this.whipOut(this.act.whipTarget);
      return true;
    }
    // Crack (combo on alt).
    if (this.whipCombo >= WHIP.combo.length) this.whipCombo = 0;
    const idx = this.whipCombo;
    const step = WHIP.combo[idx];
    this.beginStep(step, 'whip', idx, step.dmg, WHIP.attackMoveScale, 'step', reachScale);
    const a = this.act;
    a.finisher = idx === WHIP.combo.length - 1;
    a.heavyDef = WHIP.heavy;
    a.holdBtn = null;
    a.target = c?.actor?.alive ? c.actor : null;
    a.yaw = G.motor.yaw = a.target ? yawOf(a.target.pos.x - _hand.x, a.target.pos.z - _hand.z) : yawOf(_aimD.x, _aimD.z);
    this.whipCombo = idx + 1;
    // The cord reaches for the target (or straight along the aim).
    if (a.target) a.target.aimPoint(a.whipTarget);
    else a.whipTarget.copy(_hand).addScaledVector(_aimD, reach);
    this.whipOut(a.whipTarget);
    return true;
  }

  private updateLashChoice(live: boolean) {
    const w = live && this.weapon('whip');
    let c: LashChoice | null = null;
    if (w) {
      this.getAim(_aimO, _aimD);
      _hand.copy(G.motor.pos);
      _hand.y += T.whipHandHeight;
      c = this.lash.select(_hand, _aimO, _aimD, this.lockTarget, 6.5 * this.whipReachScale(),
        this.pullCd <= 0 ? w.pullRange ?? 9 : -Infinity, this.grappleCd <= 0 ? w.grappleRange ?? 14 : 0);
    } else this.lash.choice = null;
    this.grappleCandidate = c?.pos ?? null;
    this.lashHint = c?.label ?? '';
  }

  private startGrapple(point: THREE.Vector3) {
    const g = WHIP.grapple;
    this.begin('grapple', 'whip_grapple', g.anim, g.throwTime, 0.001, 0.25, 0, 'whip');
    this.act.moveScale = 0.6;
    this.act.whipTarget.copy(point);
    this.grappleTarget.copy(point);
    this.grappleCd = g.cooldown;
    const m = G.motor;
    this.act.yaw = m.yaw = yawOf(point.x - m.pos.x, point.z - m.pos.z);
    this.whipOut(point);
    emit('player:grapple', { phase: 'throw', x: point.x, y: point.y, z: point.z });
    emit('combat:swing', { attacker: G.player, weapon: this.weapon('whip')?.id ?? 'whip', combo: 0 });
  }

  private startPull(tgt: Actor) {
    const pl = WHIP.pull;
    this.begin('whipPull', 'whip_pull', pl.anim, pl.windup, pl.travel, pl.recovery, pl.recovery * 0.6, 'whip');
    const a = this.act;
    a.target = tgt;
    a.moveScale = WHIP.attackMoveScale;
    const m = G.motor;
    a.yaw = m.yaw = yawOf(tgt.pos.x - m.pos.x, tgt.pos.z - m.pos.z);
    lashPoint(tgt,a.whipTarget);
    this.pullCd = pl.cooldown;
    this.whipOut(a.whipTarget);
  }

  private whipOut(to: THREE.Vector3) {
    const m = G.motor;
    this.whip.active = true;
    this.whip.phase = 'throw';
    this.whip.t = 0;
    this.whipFrom.set(m.pos.x, m.pos.y + T.whipHandHeight, m.pos.z);
    this.whip.grip = null;
    this.whip.free.copy(this.whipFrom);
    this.whipLatch.copy(to);
    this.latchedActor = null;
  }

  private whipBack() {
    if (!this.whip.active) return;
    this.casting = null;
    this.whip.phase = 'recover';
    this.whip.t = 0;
    this.whipRecoverT = 0;
    this.whipLatch.copy(this.whip.tip);
    this.whip.grip = null;
    this.whip.free.copy(this.whipLatch);
    this.latchedActor = null;
  }

  // =============================================================================================
  // Advancing the current action
  // =============================================================================================

  private advance(dt: number) {
    const a = this.act;
    const inp = G.input;
    const before = a.t;

    // Heavy charge: hold to charge, release (or overhold) to fire.
    if (a.type === 'heavyCharge') {
      a.t += dt;
      const h = a.heavyDef!;
      this.charge = clamp01(a.t / Math.max(0.01, h.charge));
      const held = !!a.holdBtn && inp?.held(a.holdBtn);
      if (!held || a.t >= a.windup) this.releaseHeavy();
      if (this.lockTarget?.alive) a.yaw = G.motor.yaw = yawOf(this.lockTarget.pos.x - G.motor.pos.x, this.lockTarget.pos.z - G.motor.pos.z);
      return;
    }

    // Hold-to-heavy decision: freeze at the end of the windup until the button is released or
    // held long enough. A quick tap never waits.
    if (a.holdBtn && a.heavyDef) {
      const held = inp?.held(a.holdBtn) ?? false;
      if (!held) a.holdBtn = null;
      else if (inp.holdTime(a.holdBtn) >= T.heavyDecide) {
        this.startHeavyCharge();
        return;
      } else if (a.t + dt >= a.windup) {
        a.t = Math.max(a.t, a.windup - 1e-4);
        return;
      }
    }

    if (this.footwork.leap && !a.fired) {
      const result=this.footwork.plunge(a,dt);
      if (result==='abort') { this.cancelAction(); return; }
      if (result==='waiting') return;
    } else a.t += dt;
    const w0 = a.windup, w1 = a.windup + a.active, end = w1 + a.recovery;

    switch (a.type) {
      case 'step':
      case 'skill':
      case 'ult':
        if (!a.fired && a.t >= w0) this.onActiveStart();
        if (a.fired && before < w1 && this.footwork.crossing) {
          // Sweep both moving edges independently. Reuse hitIds across
          // frames, since a wide target can remain inside a cut for many.
          for (a.ticks=0;a.ticks<a.hits;a.ticks++) {
            this.doTick();
            if (!this.acting) return;
          }
          this.footwork.previous.copy(G.motor.pos);
        } else if (a.fired && before < w1 && a.active > 0) {
          // Ticks evenly spread over the active window.
          const n = a.hits;
          while (a.ticks < n) {
            const at = w0 + (a.active * a.ticks) / n;
            if (a.t < at) break;
            this.doTick();
            a.ticks++;
            if (!this.acting) return;
          }
        }
        if (a.fired && a.t >= w1 && a.ticks < a.hits) {
          while (a.ticks < a.hits) { this.doTick(); a.ticks++; }
        }
        if (before < w1 && a.t >= w1) this.onActiveEnd();
        break;
      case 'whipPull':
        if (before < w1 && a.t >= w1) this.onPullLatch();
        break;
      case 'grapple':
        if (before < w0 && a.t >= w0) this.onGrappleLatch();
        break;
      case 'drink':
        if (!a.committed && a.t >= w0) {
          a.committed = true;
          const rpg = G.rpg;
          if (rpg.drink()) {
            const m = G.motor;
            fx('heal', m.pos.x, m.pos.y + 1, m.pos.z);
            emit('ui:damageNumber', {
              x: m.pos.x, y: m.pos.y + 2, z: m.pos.z, kind: 'heal', crit: false,
              amount: Math.round(rpg.maxHp * WATERSKIN_HEAL * (rpg.stats?.healMult ?? 1)),
            });
          }
        }
        break;
      default:
        break;
    }
    if (this.acting && a.t >= end) this.endAction(false);
  }

  private onActiveStart() {
    const a = this.act;
    a.fired = true;
    this.footwork.release(a);
    const step = a.step!;
    const m = G.motor;
    const pl = G.player as Actor;
    const tags = step.tags ?? [];
    // Last anticipation correction is bounded and never changes the chosen victim.
    if (a.target?.alive && a.type === 'step') {
      const to = yawOf(a.target.pos.x - m.pos.x, a.target.pos.z - m.pos.z);
      a.yaw += clamp(angleDelta(a.yaw, to), -0.22, 0.22);
      m.yaw = a.yaw;
    }
    const w = this.weapon(a.slot);
    const wid = a.type==='ult' ? SIGNAL_BURST.id : w?.id ?? a.slot;
    if (a.type === 'step' || a.type === 'skill' || a.type === 'ult') {
      if (a.slot === 'ranged' && a.type === 'skill') emit('combat:shoot', { attacker: pl, weapon: wid, charged: 1 });
      else emit('combat:swing', { attacker: pl, weapon: wid, combo: a.combo, heavy: a.heavy || a.type !== 'step' });
    }
    // Ground effects. Held-weapon traces sample the sockets after animation.
    const sh = step.shape;
    const reach = sh.reach * a.reachScale;
    if (a.type==='ult') {
      fxClear().scale=this.ultRadius;
      fx('signal_burst',m.pos.x,m.pos.y,m.pos.z,fxo);
      shake(step.shake,0.4);
    } else if (tags.includes('shockwave')) {
      const fwd = sh.kind === 'line' ? reach * 0.5 : 0;
      const x = m.pos.x - Math.sin(a.yaw) * fwd, z = m.pos.z - Math.cos(a.yaw) * fwd;
      const y = !fwd && m.grounded ? m.pos.y : G.terrain ? G.terrain.heightAt(x, z) : m.pos.y;
      fxClear().scale = reach;
      fx('shock', x, y, z, fxo);
      fx('dust_ring', x, y, z, fxo);
      shake(step.shake, 0.4);
    }
    // Buffs.
    if (tags.includes('buff')) this.applySkillBuff(step as SkillDef);
    // Projectile skills fire at the start of the active window.
    if (a.type === 'skill' && !tags.includes('buff') && (tags.includes('projectile') || a.slot === 'ranged')) {
      this.fireSkill(step as SkillDef);
    }
  }

  private onActiveEnd() {
    const a = this.act;
    if (a.slot === 'whip') this.whipBack();
    if (a.connected || !a.step) return;
    if (a.type === 'skill' && (a.slot === 'ranged' || (a.step.tags ?? []).includes('projectile'))) return;
    if ((a.step.tags ?? []).includes('buff')) return;
    // Whiff. Carry the body past the mark, without a contact freeze or impact cue.
    const m = G.motor;
    if (a.slot === 'melee' && a.type === 'step' && m.grounded) {
      m.lunge(a.yaw, a.heavy ? 0.9 : 0.32, Math.max(0.1, Math.min(0.22, a.recovery)));
    }
    const pl = G.player as Actor;
    const step = a.step;
    const reach = step.shape.reach * a.reachScale;
    const fwd = step.shape.kind === 'circle' ? 0 : reach * 0.8;
    const x = m.pos.x - Math.sin(a.yaw) * fwd, z = m.pos.z - Math.cos(a.yaw) * fwd;
    const gy = G.terrain ? G.terrain.heightAt(x, z) : m.pos.y;
    const surface = G.terrain ? G.terrain.surfaceAt(x, z) : 'sand';
    emit('combat:miss', { attacker: pl, x, y: gy, z, surface });
    const low = step.kind === 'blunt' || step.kind === 'crush' || step.shape.kind === 'circle' || a.heavy || a.finisher || a.slot === 'whip';
    if (low && Math.abs(gy - m.pos.y) < 1.5) {
      const o = fxClear();
      o.yaw = a.yaw;
      o.scale = a.heavy ? 1.4 : 1;
      fx(surface === 'rock' || surface === 'scree' ? 'stone_chips' : 'sand_puff', x, gy, z, o);
    }
  }

  /** One hit tick of the active window: test the shape, strike each target once. */
  private doTick() {
    const a = this.act;
    const step = a.step;
    if (!step || (step.tags ?? []).includes('buff')) return;
    if (a.type === 'skill' && (a.slot === 'ranged' || (step.tags ?? []).includes('projectile'))) return;
    const m = G.motor;
    let shape: HitShape = step.shape;
    let reachScale = a.reachScale;
    if (a.type === 'ult') reachScale = this.ultRadius / Math.max(0.1, shape.reach);
    const path=this.footwork;
    if(path.crossing) reachScale=path.sweep(a,a.ticks)/shape.reach;
    const hits = this.shapeTest(shape, reachScale, path.crossing?path.from:m.pos, a.yaw, _list, a.type==='ult');
    if (!hits.length) return;
    const n = Math.max(1, a.hits);
    let hitStopMs = step.hitStopMs;
    if (a.type === 'step' && !a.heavy) {
      // Rising impact through the combo; the finisher keeps its authored (big) value + a bonus.
      hitStopMs += a.finisher ? T.finisherHitStopBonusMs : a.combo * T.comboHitStopRampMs;
    }
    const stagger = a.type === 'ult' ? this.ultStagger : step.stagger;
    let contacted=false;
    for (let i = 0; i < hits.length; i++) {
      const t = hits[i];
      if(path.crossing){
        const key=t.id*2+a.ticks;
        if (a.hitIds.includes(key)) continue;
        // Cover stops the moving blade, too. Only check the short gap
        // from this capsule rather than casting through the whole charge.
        const dx=t.pos.x-m.pos.x,dz=t.pos.z-m.pos.z,d=Math.hypot(dx,dz);
        if (d>t.radius+.25 && G.physics &&
          raycastWorld(m.pos.x,m.pos.y+1,m.pos.z,dx/d,0,dz/d,d-t.radius).hit) continue;
        a.hitIds.push(key);
      }
      const dx = t.pos.x - m.pos.x, dz = t.pos.z - m.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      // The shock hits the nearest side of the body. Check sight to
      // that edge, not the crystal above a planted foot. Solid ground
      // and closed gates stop the sound before any on-hit procs.
      if(a.type==='ult' && G.physics && d>t.radius+.12) {
        const oy=m.pos.y+1.06;
        const dy=clamp(oy,t.pos.y+.12,t.pos.y+t.height-.12)-oy;
        const length=Math.hypot(d,dy);
        if(raycastWorld(m.pos.x,oy,m.pos.z,dx/length,dy/length,dz/length,length*(1-t.radius/d)).hit &&
            !this.signalPath(m.pos,t,d))continue;
      }
      const o = this.resetHo();
      o.slot = a.slot;
      o.moveDmg = a.moveDmg / n;
      o.kind = step.kind;
      o.stagger = stagger / (n > 1 ? Math.sqrt(n) : 1);
      o.knockback = step.knockback * T.knockbackScale * (a.ticks === n - 1 ? 1 : 0.35) * (a.finisher ? T.finisherKnockbackMult : 1);
      o.dirX = dx / d;
      o.dirZ = dz / d;
      t.aimPoint(_p);
      _p.x -= (dx / d) * t.radius;
      _p.z -= (dz / d) * t.radius;
      o.point = _p;
      o.hitStopMs = contacted ? 0 : hitStopMs;
      o.shake = contacted ? 0 : step.shake;
      o.melee = true;
      o.finisher = a.finisher && a.ticks === n - 1;
      if (a.type==='ult') {
        // Instrument damage can stun ordinary foes. It doesn't carry
        // bleed, life steal, chain lightning or equipped blade counters.
        o.procs=false;
        if(t.kind==='boss_core' && enemyIdOf(t)==='sleeper')o.mult=SIGNAL_BURST.coreMult;
      }
      const res = this.strike(t, o);
      if (res) {
        a.connected = contacted = true;
        if (res.dealt>0) this.applyStepEffects(step,t);
      }
      if (!this.acting) return;
    }
  }

  /** Bleed / burn / slow / stun on skills that carry them. */
  private applyStepEffects(step: MeleeStep | SkillDef, t: Actor) {
    const tags = step.tags ?? [];
    if (!tags.length || !t.alive) return;
    const sk = step as SkillDef;
    const base = this.weapon(this.act.slot)?.hitDamage ?? 10;
    if (tags.includes('bleed')) this.addDot(t, (sk.dotDmg ?? 0.2) * base, sk.duration ?? 3, 'slash');
    if (tags.includes('burn')) this.addDot(t, (sk.dotDmg ?? 0.25) * base, sk.duration ?? 3, 'fire');
    if (tags.includes('slow')) (t as any).applyStatus?.('slow', sk.duration ?? 2, 0.4);
    if (tags.includes('stun')) (t as any).applyStatus?.('stun', sk.duration ?? 1.5, 1);
    if (tags.includes('knockdown')) (t as any).applyStatus?.('down', 1.2, 1);
    if (tags.includes('launch')) (t as any).applyStatus?.('launch', 0.8, 1);
  }

  private applySkillBuff(sk: SkillDef) {
    const b = sk.buff ?? {};
    if (b.fireRate || b.infiniteMag) {
      this.stormT = sk.duration ?? 5;
      if (this.mag >= 0) this.reloading = 0;
      return;
    }
    const mods: Record<string, number> = {};
    for (const k of Object.keys(b)) mods[k] = b[k];
    const tags = sk.tags.includes('armor') ? ['armor'] : [];
    try { G.rpg.addBuff(sk.id, sk.name, sk.duration ?? 8, mods, tags); } catch { /* optional */ }
    const m = G.motor;
    fx('signal', m.pos.x, m.pos.y + 1, m.pos.z);
  }

  private onPullLatch() {
    const a = this.act;
    const t = a.target;
    const pl = G.player as Actor;
    if (!t || !t.alive) { this.whipBack(); return; }
    const m = G.motor;
    lashPoint(t,this.whipLatch);
    this.whip.phase = 'latched';
    this.whip.t = 0;
    this.latchedActor = t;
    const dx = m.pos.x - t.pos.x, dz = m.pos.z - t.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const rider = isMountedRider(t);
    const reach = this.weapon('whip')?.pullRange ?? 9;
    const height = m.pos.y + T.whipHandHeight;
    _q.copy(this.whipLatch).sub(_hand.set(m.pos.x, height, m.pos.z));
    const len = _q.length();
    _q.normalize();
    if (d > reach + t.radius + 1.75 || (G.physics && len > 1.6 &&
        raycastWorld(_hand.x, height, _hand.z, _q.x, _q.y, _q.z, len - Math.max(0.5, t.radius)).hit)) {
      this.whipBack();
      return;
    }
    const yank = rider || isYankable(t, WHIP.pull.yanks);
    // Pull damage pushes toward the player.
    const o = this.resetHo();
    o.slot = 'whip';
    o.moveDmg = WHIP.pull.dmg;
    o.kind = 'whip';
    o.stagger = WHIP.pull.stagger * (rider ? T.riderPullStagger : 1);
    o.knockback = yank ? WHIP.pull.pullSpeed : 0;
    o.dirX = dx / d;
    o.dirZ = dz / d;
    o.point = this.whipLatch;
    o.hitStopMs = 70;
    o.shake = 0.18;
    o.melee = true;
    emit('combat:swing', { attacker: pl, weapon: this.weapon('whip')?.id ?? 'whip', combo: 0 });
    if (yank) {
      try { (t as any).onWhipPull?.(pl); } catch (e) { console.error('[combat] onWhipPull threw', e); }
      // Riders throw sand at dismount. An extra burst here was in
      // mid-air, directly between the camera and the falling actor.
      if (!rider) fx('sand_puff', t.pos.x, t.pos.y, t.pos.z);
    }
    this.strike(t, o);
    if (!yank && T.whipPullHeavyZip && t.alive) {
      // Too heavy to move: it pulls you in instead.
      _p.set(t.pos.x + (dx / d) * (t.radius + T.whipZipStandoff), t.pos.y, t.pos.z + (dz / d) * (t.radius + T.whipZipStandoff));
      m.startGrapple(_p, { popUp: 0.3, speed: WHIP.pull.pullSpeed * 1.6 });
    }
  }

  private onGrappleLatch() {
    const p = this.grappleTarget;
    const m = G.motor;
    const grip = this.casting;
    if (!grip || !this.lash.valid(grip, 'flight')) { this.whipBack(); return; }
    p.copy(grip.pos);
    emit('player:grapple', { phase: 'latch', x: p.x, y: p.y, z: p.z });
    this.whip.phase = 'latched';
    this.whip.t = 0;
    this.whip.grip = grip.pos;
    shake(0.12, 0.2);
    haptic('light');
    if (grip.anchor?.catch?.()) { this.whipBack(); return; }
    const opts = { popUp: grip.anchor?.popUp ?? grip.lip?.popUp ?? WHIP.grapple.popUp, follow: !!grip.anchor || grip.lip?.kind === 'boss' };
    const ok = m.startGrapple(grip.anchor?.landing ?? grip.pos, opts);
    if (!ok) this.whipBack();
  }

  private endAction(interrupted: boolean) {
    if (!this.acting) return;
    const a = this.act;
    this.acting = false;
    if (a.type === 'step' && !interrupted) {
      if (a.slot === 'whip') this.whipChainLeft = a.chain;
      else this.chainLeft = a.chain;
      if (a.heavy) { if (a.slot === 'whip') this.whipCombo = 0; else this.combo = 0; }
    }
    if (a.type === 'heavyCharge') this.charge = 0;
    if (a.type === 'bowDraw') {
      this.charge = 0;
      this.fullAt = -1;
    }
    if (a.slot === 'whip' && this.whip.active && this.whip.phase !== 'latched') this.whipBack();
    if (interrupted && this.footwork.distance>0) G.motor.lunge(a.yaw,0,.01);
    if (interrupted && a.type === 'step') {
      // A cancelled swing keeps the combo position only within the chain window.
      this.chainLeft = Math.max(this.chainLeft, a.chain);
    }
  }

  /** Cancel whatever is going on (dodge, stagger, stance change, death). */
  cancelAction(): void {
    if (!this.acting) return;
    this.endAction(true);
    this.charge = 0;
  }

  private checkInterrupts() {
    const m = G.motor;
    const a = this.act;
    const s = m.state;
    if (s === 'dead' || s === 'stagger') {
      if (s === 'stagger' && a.armored) return;
      this.cancelAction();
      this.combo = 0;
      this.whipCombo = 0;
      this.buf = null;
      return;
    }
    if (s === 'dodge' && a.type !== 'draw') { this.cancelAction(); return; }
    if (s === 'grapple' && a.type !== 'grapple' && a.type !== 'whipPull') this.cancelAction();
  }

  private fireBufferedDodge() {
    this.dodgeBuf = 0;
    if (this.acting) this.cancelAction();
    const m = G.motor as unknown as { dodge?: () => boolean };
    if (typeof m.dodge === 'function') { m.dodge(); return; }
    // No motor dodge API yet: press the dash button for one frame.
    try {
      G.input.virtualPress('dash', true);
      this.releaseVirtualDash = true;
    } catch { /* optional */ }
  }

  /** Held releases after blur, death or a mount change must never spend an action. */
  cancelInput() {
    this.cancelAction();
    this.buf = null;
    this.bufT = this.charge = this.dodgeBuf = this.swapHeld = 0;
    this.swapHolsterDone = true;
    this.aimingLash = false;
    this.lash.endTap();
    this.selected = this.casting = null;
    this.lash.choice = this.grappleCandidate = null;
    this.lashHint = '';
    this.holdGuard = !!G.input?.held?.('attack');
    this.adsToggle = false;
    this.ads = 0;
    this.setAdsOn(false);
    this.aim.release();
    if (this.whip.active && this.whip.phase !== 'recover') this.whipBack();
  }

  private onPlayerDied() {
    this.cancelInput();
    this.cancelAction();
    this.lockTarget = null;
    this.buf = null;
    this.dodgeBuf = 0;
    this.charge = 0;
    if (this.whip.active) this.whip.active = false;
    if (this.adsOn) this.setAdsOn(false);
  }

  // =============================================================================================
  // Hit testing and striking
  // =============================================================================================

  /** Actors inside a hit shape at `origin` facing `yaw` (player-hittable only). */
  shapeTest(shape: HitShape, reachScale: number, origin: THREE.Vector3, yaw: number, out: Actor[], signal=false): Actor[] {
    out.length = 0;
    const actors = G.actors;
    if (!actors) return out;
    const fx_ = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const reach = shape.reach * reachScale;
    const h = shape.height ?? T.shapeHeightDefault;
    for (const a of actors.list) {
      if (!isPlayerTarget(a, T.hitNeutral)) continue;
      const aboveOrBelow=a.pos.y + a.height < origin.y - T.shapeBelow || a.pos.y > origin.y + h;
      if (aboveOrBelow && !signal) continue;
      const dx = a.pos.x - origin.x, dz = a.pos.z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d > reach + a.radius) continue;
      if (aboveOrBelow && !this.sameBank(origin,a,d)) continue;
      if (shape.kind === 'arc') {
        if (d > a.radius + 0.25) {
          const c = (dx * fx_ + dz * fz) / d;
          const ang = Math.acos(Math.max(-1, Math.min(1, c))) - Math.asin(Math.min(1, a.radius / d));
          if (ang > (shape.arc ?? Math.PI / 2) / 2) continue;
        }
      } else if (shape.kind === 'line') {
        const f = dx * fx_ + dz * fz;
        const s = dx * rx + dz * rz;
        if (f < -a.radius - 0.3 || f > reach + a.radius) continue;
        if (Math.abs(s) > (shape.width ?? 1) / 2 + a.radius) continue;
      }
      out.push(a);
    }
    return out;
  }

  // The ring follows open ground. Airborne targets, cores and other
  // floors keep their ordinary vertical range and cover checks.
  private sameBank(p: THREE.Vector3, t: Actor, d: number) {
    const land=G.terrain;
    return land && t.kind==='enemy' && Math.abs(t.pos.y-p.y)<=Math.min(3,d*.85+.15) &&
      Math.abs(p.y-land.heightAt(p.x,p.z))<=.38 &&
      Math.abs(t.pos.y-land.heightAt(t.pos.x,t.pos.z))<=.38;
  }

  // A straight ray to the feet can hit a convex bank. Follow the slope
  // in short segments instead. Cover still stops the wave at each step.
  private signalPath(p: THREE.Vector3, t: Actor, d: number) {
    if(!this.sameBank(p,t,d))return false;
    const land=G.terrain;
    const count=Math.ceil(d);
    const dx=(t.pos.x-p.x)/count,dz=(t.pos.z-p.z)/count;
    let y=p.y;
    const lift=Math.min(.76,t.height*.55);
    for(let i=0;i<count;i++){
      const x=p.x+i*dx,z=p.z+i*dz;
      const next=land.heightAt(x+dx,z+dz);
      const dy=next-y,len=Math.hypot(dx,dy,dz);
      if(Math.abs(dy)>.92*d/count || Math.abs(next-p.y)>3 ||
          raycastWorld(x,y+lift,z,dx/len,dy/len,dz/len,len).hit)return false;
      y=next;
    }
    return true;
  }

  private resetHo(): StrikeOpts {
    const o = this.ho;
    o.slot = 'melee'; o.moveDmg = 1; o.kind = 'slash'; o.stagger = 0.3; o.knockback = 0; o.dirX = 0; o.dirZ = 0;
    o.point = null; o.zone = null; o.headshot = false; o.mult = 1; o.critBonus = 0; o.hitStopMs = 0; o.shake = 0;
    o.melee = true; o.finisher = false; o.quiet = false; o.procs = true;
    return o;
  }

  /**
   * Roll and apply one player hit, with all feedback. Returns the result, or null if nothing
   * was dealt (dead target, fully blocked by i-frames ...).
   */
  strike(t: Actor, o: StrikeOpts): { dealt: number; killed: boolean; crit: boolean } | null {
    if (!t.alive) return null;
    const rpg = G.rpg;
    const pl = G.player as Actor;
    let weakMult: number | undefined;
    let mult = o.mult;
    if (o.headshot) {
      const w = this.weapon('ranged');
      const ms = w?.moveset as RangedMoveset | undefined;
      mult *= (ms?.headshotMult ?? 1.5) + (w?.headshotBonus ?? 0);
    } else if (o.zone && o.zone.mult > 1) {
      weakMult = o.zone.mult;
    }
    let roll = rpg.rollHit(o.slot, o.moveDmg, { level: t.level, defence: defenceOf(t) }, {
      moveStagger: o.stagger, weakMult, mult, critBonus: o.critBonus,
    });
    if (!roll) {
      // No weapon in that slot (e.g. the ultimate barehanded): a plain roll from player stats.
      const atk = rpg.stats?.attack ?? 1;
      roll = { amount: Math.max(1, Math.round(8 * o.moveDmg * atk * mult)), crit: false, weak: false, stagger: o.stagger };
    }
    const pt = o.point ?? t.aimPoint(_q);
    const res = t.takeDamage({
      attacker: pl, amount: roll.amount, kind: o.kind, crit: roll.crit, point: pt.clone(),
      dirX: o.dirX, dirZ: o.dirZ, knockback: o.knockback, stagger: roll.stagger,
      zone: o.headshot ? 'head' : o.zone?.id,
    });
    if (res.dealt <= 0 && !res.blocked) return null;
    this.touchCombat();
    if (!o.quiet) {
      let hs = o.hitStopMs;
      if (roll.crit) hs += T.critHitStopBonusMs;
      if (res.killed) hs += T.killHitStopBonusMs;
      if (hs > 0 && this.pauseFrame !== G.time.frame) {
        this.pauseFrame = G.time.frame;
        hitStop(Math.min(T.maxHitStopMs, res.blocked ? 22 : hs) / 1000);
      }
      let sh = o.shake;
      if (sh > 0 || res.killed) {
        if (roll.crit) sh += T.critShakeBonus;
        if (res.killed) sh += T.killShakeBonus;
        shake(sh, T.shakeDuration);
      }
      haptic(res.killed || roll.crit ? 'heavy' : o.melee ? 'medium' : 'light');
      const f = fxClear();
      f.dx = o.dirX; f.dy = 0; f.dz = o.dirZ;
      f.scale = (roll.crit ? 1.4 : 1) * (res.killed ? 1.3 : 1);
      fx(res.blocked ? 'spark' : impactFxFor(t), pt.x, pt.y, pt.z, f);
      if (roll.crit && !res.blocked) fx('spark', pt.x, pt.y, pt.z, f);
    }
    emit('ui:damageNumber', { x: pt.x, y: pt.y + 0.3, z: pt.z, amount: res.dealt, crit: roll.crit, kind: 'dealt' });
    if (o.procs) this.runProcs(t, o, roll.crit, res.killed, pt);
    if (res.killed) this.rewardKill(t);
    return { dealt: res.dealt, killed: res.killed, crit: roll.crit };
  }

  private runProcs(t: Actor, o: StrikeOpts, crit: boolean, killed: boolean, pt: THREE.Vector3) {
    const w = this.weapon(o.slot);
    const rpg = G.rpg;
    if (!w) return;
    this.hitCounter++;
    const base = w.hitDamage;
    for (const p of w.procs as WeaponProc[]) {
      const trig = p.trigger;
      const fire = trig === 'hit' || (trig === 'crit' && crit) || (trig === 'kill' && killed) ||
        (trig === 'finisher' && o.finisher) || (trig === 'every3' && this.hitCounter % 3 === 0);
      if (!fire || this.rng() >= p.chance) continue;
      switch (p.tag) {
        case 'bleed': if (t.alive) this.addDot(t, p.power * base, p.duration ?? 3, 'slash'); break;
        case 'burn': if (t.alive) this.addDot(t, p.power * base, p.duration ?? 3, 'fire'); break;
        case 'shock':
          if (p.radius) this.chainShock(t, p.power, p.radius, 1, o.slot);
          else if (t.alive) this.addDot(t, p.power * base, p.duration ?? 2, 'shock');
          break;
        case 'heal': {
          const amt = Math.round(rpg.maxHp * p.power);
          rpg.heal(amt);
          const m = G.motor;
          emit('ui:damageNumber', { x: m.pos.x, y: m.pos.y + 2, z: m.pos.z, amount: amt, crit: false, kind: 'heal' });
          break;
        }
        case 'ring':
          if (trig === 'kill' && p.duration) rpg.reduceCooldowns(p.duration);
          else if (p.radius) this.ringAt(pt, p.radius, p.power, o.slot, t);
          break;
        case 'slow': if (t.alive) (t as any).applyStatus?.('slow', p.duration ?? 2, p.power); break;
        default: break;
      }
    }
    // Consumable buff tags (Fire Oil ...).
    const tags = rpg.stats?.tags ?? [];
    if (tags.length && t.alive) {
      if (tags.includes('burn')) this.addDot(t, 0.2 * base, 3, 'fire');
      if (tags.includes('shock')) this.addDot(t, 0.2 * base, 2, 'shock');
      if (tags.includes('bleed')) this.addDot(t, 0.2 * base, 3, 'slash');
    }
  }

  /** Signal ring: damage everything else in a radius. */
  private ringAt(pt: THREE.Vector3, radius: number, power: number, slot: WeaponSlotId, except: Actor | null) {
    const actors = G.actors;
    if (!actors) return;
    fxClear().scale = radius;
    fx('signal', pt.x, pt.y, pt.z, fxo);
    const list = actors.inRadius(pt.x, pt.z, radius, (a) => a !== except && isPlayerTarget(a, T.hitNeutral), _list2);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const dx = a.pos.x - pt.x, dz = a.pos.z - pt.z;
      const d = Math.hypot(dx, dz) || 1;
      const o = this.resetHo();
      o.slot = slot; o.moveDmg = power; o.kind = 'shock'; o.stagger = 0.4; o.knockback = 2; o.dirX = dx / d; o.dirZ = dz / d;
      o.quiet = true; o.procs = false;
      this.strike(a, o);
    }
  }

  /** Lightning jumps from `from` to up to `count` other targets within `radius`. */
  private chainShock(from: Actor, power: number, radius: number, count: number, slot: WeaponSlotId) {
    const actors = G.actors;
    if (!actors) return;
    let src: Actor = from;
    const done = _list2;
    done.length = 0;
    done.push(from);
    for (let k = 0; k < count; k++) {
      let best: Actor | null = null;
      let bd = radius;
      for (const a of actors.list) {
        if (!isPlayerTarget(a, T.hitNeutral) || done.includes(a)) continue;
        const d = Math.hypot(a.pos.x - src.pos.x, a.pos.z - src.pos.z) - a.radius;
        if (d < bd) { bd = d; best = a; }
      }
      if (!best) break;
      done.push(best);
      src.aimPoint(_u);
      best.aimPoint(_r);
      const f = fxClear();
      f.tx = _r.x; f.ty = _r.y; f.tz = _r.z; f.color = 0x9fd8ff;
      fx('tracer', _u.x, _u.y, _u.z, f);
      fx('spark', _r.x, _r.y, _r.z);
      const o = this.resetHo();
      o.slot = slot; o.moveDmg = power; o.kind = 'shock'; o.stagger = 0.5; o.quiet = true; o.procs = false; o.melee = false;
      o.point = _r;
      this.strike(best, o);
      src = best;
    }
  }

  private addDot(t: Actor, perSec: number, dur: number, kind: DamageKind) {
    if (!(perSec > 0) || !(dur > 0)) return;
    for (const d of this.dots) {
      if (d.target === t && d.kind === kind) {
        d.left = Math.max(d.left, dur);
        d.perTick = Math.max(d.perTick, perSec * T.dotTick);
        return;
      }
    }
    const d = this.dotPool.pop() ?? ({ target: t, perTick: 0, left: 0, tick: 0, kind } as Dot);
    d.target = t; d.perTick = perSec * T.dotTick; d.left = dur; d.tick = T.dotTick; d.kind = kind;
    this.dots.push(d);
  }

  private updateDots(dt: number) {
    const pl = G.player as Actor;
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i];
      d.left -= dt;
      d.tick -= dt;
      if (d.tick <= 0 && d.target.alive) {
        d.tick += T.dotTick;
        const amt = Math.max(1, Math.round(d.perTick));
        const t = d.target;
        t.aimPoint(_p);
        const res = t.takeDamage({ attacker: pl, amount: amt, kind: d.kind, point: _p.clone() });
        if (res.dealt > 0) {
          emit('ui:damageNumber', { x: _p.x, y: _p.y + 0.2, z: _p.z, amount: res.dealt, crit: false, kind: 'dealt' });
          this.touchCombat();
        }
        if (res.killed) this.rewardKill(t);
      }
      if (d.left <= 0 || !d.target.alive) {
        this.dots[i] = this.dots[this.dots.length - 1];
        this.dots.length--;
        this.dotPool.push(d);
      }
    }
  }

  // =============================================================================================
  // Kills
  // =============================================================================================

  /**
   * Credit a kill to the player: rpg xp/coin, item drops as pickups, `actor:died`. Idempotent. If
   * the actor already announced its own death (`actor:died` seen), nothing is granted here: the
   * enemy layer owns rewards for that kill.
   */
  rewardKill(a: Actor): void {
    if (this.rewarded.has(a)) return;
    this.rewarded.add(a);
    const i = this.pendingKills.indexOf(a);
    if (i >= 0) this.pendingKills.splice(i, 1);
    if (this.diedSeen.has(a)) return;
    this.kills++;
    const pl = G.player as Actor;
    const id = enemyIdOf(a);
    let xp = 0;
    if (id) {
      const r = G.rpg.onEnemyKilled(id, a.level, a.rank);
      xp = r.xp;
      const pk = G.pickups as import('./pickups').Pickups | undefined;
      if (pk) for (const d of r.drops) pk.drop(d.itemId, d.count, a.pos.x, a.pos.y, a.pos.z);
      if (r.coin > 0) fx('pickup', a.pos.x, a.pos.y + 0.5, a.pos.z);
    }
    if (xp > 0) {
      a.headPoint(_p);
      emit('ui:damageNumber', { x: _p.x, y: _p.y + 0.3, z: _p.z, amount: xp, crit: false, kind: 'xp' });
    }
    this.diedSeen.add(a);
    emit('actor:died', { actor: a, killer: pl, xp });
  }

  private processKills() {
    while (this.pendingKills.length) this.rewardKill(this.pendingKills[0]);
  }

  // =============================================================================================
  // Ranged
  // =============================================================================================

  private rangedMoveset(): { w: ResolvedWeapon; ms: RangedMoveset } | null {
    const w = this.weapon('ranged');
    if (!w) return null;
    return { w, ms: w.moveset as RangedMoveset };
  }

  private setAdsOn(on: boolean) {
    if (on === this.adsOn) return;
    this.adsOn = on;
    const r = this.rangedMoveset();
    try { G.cam?.setAds(on, r ? r.w.zoomFov ?? r.ms.zoomFov : undefined); } catch { /* optional */ }
    if (on) this.aim.startAdsSnap();
  }

  private updateRanged(dt: number, live: boolean) {
    const r = this.rangedMoveset();
    if (!r) { this.setStance(this.weapon('melee') ? 'melee' : 'none'); return; }
    const { w, ms } = r;
    const inp = G.input;
    const m = G.motor;

    // Toggle on the down edge. A release has no effect on aim.
    if (live && inp.pressed('alt')) this.adsToggle = !this.adsToggle;
    let want = live && this.adsToggle;
    if (this.acting && (this.act.type === 'drink' || this.act.type === 'draw')) want = false;
    this.setAdsOn(want);
    const adsT = Math.max(0.05, ms.adsTime);
    this.ads = clamp01(this.ads + (want ? dt : -dt) / adsT);

    // Bloom / spread.
    const runSpeed = (m.tuning?.runSpeed as number) || 6.4;
    const moveFrac = clamp01(m.speed / runSpeed) * (m.grounded ? 1 : 1.5);
    const recover = (ms.cls === 'repeater' ? ms.fire.bloomRecover : T.bloomRecoverDeg * DEG);
    this.bloom = Math.max(0, this.bloom - recover * dt);
    const base = lerp(ms.hipSpread, ms.adsSpread, this.ads);
    this.spread = base + this.bloom * (1 - 0.6 * this.ads) + T.moveBloomDeg * DEG * moveFrac * (1 - 0.7 * this.ads);

    // Reload.
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        this.reloading = 0;
        this.mag = w.magSize ?? (ms.cls === 'rifle' ? ms.fire.magSize : ms.cls === 'repeater' ? ms.fire.magSize : -1);
      }
    }
    this.idleFire += dt;
    if (this.mag >= 0 && this.reloading <= 0) {
      const mag = w.magSize ?? 1;
      if (this.mag <= 0 || (this.mag < mag && this.idleFire > T.autoReloadIdle && !inp?.held('attack'))) this.startReload(w, ms);
    }

    // Aim assist (and look sensitivity while aiming).
    const zoom = w.zoomFov ?? ms.zoomFov;
    const adsLook = lerp(1, Math.min(1, zoom / T.baseFov), this.ads);
    this.aim.update(dt, adsLook);

    if (!live) {
      if (this.acting && this.act.type === 'bowDraw') this.cancelAction();
      return;
    }
    if (this.drawLock > 0 || this.holdGuard || m.state === 'dodge' || m.state === 'stagger') return;
    if (this.acting && this.act.type !== 'bowDraw' && this.act.type !== 'shot' && this.act.type !== 'reload') return;

    switch (ms.cls) {
      case 'bow': this.updateBow(dt, w, ms); break;
      case 'rifle':
        if (inp.pressed('attack') || (this.buf === 'attack' && this.bufT > 0)) {
          if (this.fireCd <= 0 && this.mag > 0 && this.reloading <= 0 && !(this.acting && this.act.type === 'shot')) {
            this.buf = null;
            this.fireRifle(w, ms);
          } else if (inp.pressed('attack')) this.queue('attack');
        }
        break;
      case 'repeater':
        if (inp.held('attack') && this.fireCd <= 0 && this.reloading <= 0 && (this.mag > 0 || this.stormT > 0)) this.fireRepeater(w, ms);
        break;
    }
  }

  private startReload(w: ResolvedWeapon, ms: RangedMoveset) {
    const base = w.reload ?? (ms.cls === 'rifle' ? ms.fire.reload : ms.cls === 'repeater' ? ms.fire.reload : 1);
    this.reloading = ms.cls === 'rifle' ? base * T.rifleCycleScale : base;
    if (!this.acting) {
      const anim = ms.cls === 'rifle' ? 'rifle_bolt' : 'rep_reload';
      this.begin('reload', anim, anim, 0, 0.001, this.reloading, 0, 'ranged');
      this.act.moveScale = 1;
    }
  }

  private updateBow(dt: number, w: ResolvedWeapon, ms: Extract<RangedMoveset, { cls: 'bow' }>) {
    const inp = G.input;
    const f = ms.fire;
    const drawTime = Math.max(0.15, (w.drawTime ?? f.drawTime) * T.bowDrawScale);
    if (!this.acting || this.act.type === 'shot') {
      if (this.acting && this.act.type === 'shot' && this.phase() !== 'recovery') return;
      if (this.fireCd > 0) return;
      if (inp.held('attack') && (inp.pressed('attack') || !this.acting)) {
        // windup = drawing, active = holding at full draw.
        this.begin('bowDraw', 'bow_draw', 'bow_draw', drawTime, 600, 0, 0, 'ranged');
        this.act.moveScale = 0.75;
        this.charge = 0;
        this.fullAt = -1;
      }
      return;
    }
    if (this.act.type !== 'bowDraw') return;
    const a = this.act;
    this.charge = clamp01(a.t / drawTime);
    if (this.charge >= 1 && this.fullAt < 0) {
      this.fullAt = a.t;
      this.perfectWindow = f.perfectWindow;
      haptic('light');
    }
    if (!inp.held('attack')) {
      const c = this.charge;
      const perfect = this.perfectDraw;
      this.endAction(true);
      this.charge = 0;
      if (c < f.minCharge) return;
      this.fireBow(w, ms, c, perfect);
    }
  }
  private fullAt = -1;
  private perfectWindow = 0;
  /** Same time source and edge as the sung arrow bonus. */
  get perfectDraw(): boolean {
    return this.acting && this.act.type === 'bowDraw' && this.fullAt >= 0 &&
      this.act.t - this.fullAt <= this.perfectWindow;
  }

  private fireBow(w: ResolvedWeapon, ms: Extract<RangedMoveset, { cls: 'bow' }>, c: number, perfect: boolean) {
    const f = ms.fire;
    const speed = lerp(f.minSpeed, f.maxSpeed, c);
    const dmg = bowChargeMult(c, f.minDmg, f.maxDmg) * (perfect ? 1 + f.perfectBonus : 1);
    this.getAim(_aimO, _aimD);
    // A fully drawn bow is steadier than a snap shot.
    this.applySpread(_aimD, this.spread * lerp(1, T.bowDrawSteady, c));
    const lift = this.aim.ballisticLift(_aimO, speed, f.gravity);
    if (lift > 0) this.pitchDir(_aimD, lift);
    this.launch(perfect ? 'sung_arrow' : 'arrow', _aimO, _aimD, speed, f.gravity, dmg, perfect ? 1 : 0, '', w.procs.some((p) => p.tag === 'ring') && perfect ? 1 : 0);
    this.bloom += T.bowShotBloomDeg * DEG;
    try { G.cam?.kick(ms.recoil, (this.rng() - 0.5) * ms.recoil * T.recoilYawJitter); } catch { /* optional */ }
    emit('combat:shoot', { attacker: G.player as Actor, weapon: w.id, charged: c });
    haptic(perfect ? 'medium' : 'light');
    this.begin('shot', 'bow_release', 'bow_release', 0, 0.001, f.recovery, 0, 'ranged');
    this.act.moveScale = 0.85;
    this.idleFire = 0;
  }

  private fireRifle(w: ResolvedWeapon, ms: Extract<RangedMoveset, { cls: 'rifle' }>) {
    const f = ms.fire;
    this.getAim(_aimO, _aimD);
    this.applySpread(_aimD, this.spread);
    this.hitscan(_aimO, _aimD, f.range, f.range * T.hitscanRangeMult, f.dmg, f.kind, f.stagger, f.knockback, f.hitStopMs, f.shake, f.falloffMin, w.pierce ? 3 : 0);
    this.mag = Math.max(0, this.mag - 1);
    this.bloom += T.rifleShotBloomDeg * DEG;
    try {
      G.cam?.kick(ms.recoil * (1 - 0.35 * this.ads), (this.rng() - 0.5) * ms.recoil * T.recoilYawJitter);
      G.cam?.punch(T.rifleFovPunch);
    } catch { /* optional */ }
    shake(f.shake * (1 - 0.5 * this.ads), 0.25);
    haptic('heavy');
    emit('combat:shoot', { attacker: G.player as Actor, weapon: w.id, charged: 1 });
    this.idleFire = 0;
    this.begin('shot', 'rifle_fire', 'rifle_fire', 0, 0.001, 0.18, 0, 'ranged');
    this.act.moveScale = 0.6;
  }

  private fireRepeater(w: ResolvedWeapon, ms: Extract<RangedMoveset, { cls: 'repeater' }>) {
    const f = ms.fire;
    const interval = (w.fireInterval ?? f.fireInterval) * T.repeaterIntervalScale / (this.stormT > 0 ? 2 : 1);
    // Carry the sub-frame remainder so the rate is exact at any frame rate.
    this.fireCd = Math.max(this.fireCd, -0.05) + interval;
    this.getAim(_aimO, _aimD);
    this.applySpread(_aimD, this.spread);
    const lift = this.aim.ballisticLift(_aimO, f.boltSpeed, f.gravity);
    if (lift > 0) this.pitchDir(_aimD, lift);
    this.launch('bolt', _aimO, _aimD, f.boltSpeed, f.gravity, f.dmg, 0, '', 0);
    if (this.stormT <= 0) this.mag = Math.max(0, this.mag - 1);
    this.bloom = Math.min(f.maxBloom, this.bloom + f.bloom);
    try { G.cam?.kick(ms.recoil, (this.rng() - 0.5) * ms.recoil); } catch { /* optional */ }
    shake(f.shake, 0.1);
    haptic('light');
    emit('combat:shoot', { attacker: G.player as Actor, weapon: w.id, charged: 1 });
    this.idleFire = 0;
    const m = G.motor;
    const o = fxClear();
    o.dx = _aimD.x; o.dy = _aimD.y; o.dz = _aimD.z;
    this.muzzle(_p);
    fx('muzzle', _p.x, _p.y, _p.z, o);
    void m;
  }

  /** Hitscan shot with optional pierce, headshots, falloff, tracer and impact effects. */
  private hitscan(
    origin: THREE.Vector3, dir: THREE.Vector3, range: number, maxRange: number, moveDmg: number, kind: DamageKind,
    stagger: number, knockback: number, hitStopMs: number, shakeAmt: number, falloffMin: number, pierce: number,
    onImpact?: (x: number, y: number, z: number, t: Actor | null) => void,
  ) {
    let worldT = maxRange;
    let worldHit = false;
    let nx = 0, ny = 1, nz = 0;
    if (G.physics) {
      try {
        const h = raycastWorld(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, maxRange);
        if (h.hit) { worldT = h.t; worldHit = true; nx = h.nx; ny = h.ny; nz = h.nz; }
      } catch { /* optional */ }
    } else if (G.terrain) {
      // Coarse march against the heightfield.
      for (let s = 1; s <= maxRange; s += 1) {
        const x = origin.x + dir.x * s, y = origin.y + dir.y * s, z = origin.z + dir.z * s;
        if (y < G.terrain.heightAt(x, z)) { worldT = s; worldHit = true; break; }
      }
    }
    const actors = G.actors;
    let from = 0;
    let endT = worldT;
    let hits = 0;
    const pad = this.aim.pad;
    const seen = _seen;
    seen.length = 0;
    while (actors) {
      _o.copy(dir).multiplyScalar(from).add(origin);
      const r = actors.raycast(_o, dir, worldT - from, (a) => isPlayerTarget(a, T.hitNeutral) && !seen.includes(a), pad);
      if (!r) break;
      const t = r.actor;
      seen.push(t);
      const dist = from + r.t;
      const zone = r.zone ?? (t.zones.length ? rayZone(t, _o, dir, r.t + t.radius * 2 + 0.5) : null);
      const head = this.isHeadshot(t, zone, r.point);
      const o = this.resetHo();
      o.slot = 'ranged'; o.moveDmg = moveDmg; o.kind = kind; o.stagger = stagger; o.knockback = knockback;
      const hl = Math.hypot(dir.x, dir.z) || 1;
      o.dirX = dir.x / hl; o.dirZ = dir.z / hl;
      o.point = _p.copy(r.point);
      o.zone = head ? null : zone;
      o.headshot = head;
      o.mult = rangeFalloff(dist, range, falloffMin);
      o.hitStopMs = hitStopMs * T.rangedHitStopScale * (hits === 0 ? 1 : 0);
      o.shake = 0;
      o.melee = false;
      this.strike(t, o);
      onImpact?.(r.point.x, r.point.y, r.point.z, t);
      hits++;
      if (hits > pierce) { endT = dist; break; }
      from = dist + 0.1;
    }
    // Tracer from the muzzle to wherever the shot stopped.
    _r.copy(dir).multiplyScalar(endT).add(origin);
    this.muzzle(_u);
    const f = fxClear();
    f.tx = _r.x; f.ty = _r.y; f.tz = _r.z;
    fx('tracer', _u.x, _u.y, _u.z, f);
    const f2 = fxClear();
    f2.dx = dir.x; f2.dy = dir.y; f2.dz = dir.z;
    fx('muzzle', _u.x, _u.y, _u.z, f2);
    if (hits === 0) {
      const surf = G.terrain ? G.terrain.surfaceAt(_r.x, _r.z) : 'sand';
      if (worldHit) {
        const f3 = fxClear();
        f3.dx = nx; f3.dy = ny; f3.dz = nz;
        fx(surf === 'rock' || surf === 'scree' || surf === 'road' ? 'stone_chips' : 'sand_puff', _r.x, _r.y, _r.z, f3);
        onImpact?.(_r.x, _r.y, _r.z, null);
      }
      emit('combat:miss', { attacker: G.player as Actor, x: _r.x, y: _r.y, z: _r.z, surface: worldHit ? surf : undefined });
    }
    void shakeAmt;
  }

  private isHeadshot(t: Actor, zone: HitZone | null, point: THREE.Vector3): boolean {
    if (zone) return zone.id.includes('head');
    if (t.zones.length) return false;
    if ((t as any).noHeadshots) return false;
    return point.y >= t.pos.y + t.height * T.headFrac;
  }

  /** Launch a player projectile along `dir` from (near) `origin`. */
  private launch(kind: string, origin: THREE.Vector3, dir: THREE.Vector3, speed: number, gravity: number, power: number, flags: number, tag: string, ring: number) {
    const pr = G.projectiles as import('./projectiles').Projectiles | undefined;
    if (!pr) return;
    pr.spawn({
      kind, owner: G.player as Actor, hostile: false,
      x: origin.x + dir.x * 0.6, y: origin.y + dir.y * 0.6 - 0.05, z: origin.z + dir.z * 0.6,
      vx: dir.x * speed, vy: dir.y * speed, vz: dir.z * speed, gravity, radius: this.aim.pad + 0.04, life: 5,
      hit: SHOT_HIT, power, flags: flags | (ring ? FLAG_RING : 0), tag, onHit: this.onShotHit,
    });
  }

  /** Shared impact handler for every player projectile (no closure per shot). */
  private readonly onShotHit = (t: Actor | null, x: number, y: number, z: number, p: ProjectileView) => {
    const sk = p.tag ? SKILLS[p.tag] : undefined;
    const slot: WeaponSlotId = p.flags & FLAG_MELEE ? 'melee' : 'ranged';
    const w = this.weapon(slot);
    const cls = w?.cls;
    _p.set(x, y, z);
    if (t) {
      const sp = Math.hypot(p.vel.x, p.vel.z) || 1;
      const o = this.resetHo();
      o.slot = slot;
      o.moveDmg = p.power;
      o.kind = sk?.kind ?? (cls === 'repeater' ? REPEATER.fire.kind : cls === 'bow' ? BOW.fire.kind : 'arrow');
      o.stagger = sk?.stagger ?? (cls === 'repeater' ? REPEATER.fire.stagger : BOW.fire.stagger * (p.flags & FLAG_PERFECT ? 1.5 : 1));
      o.knockback = sk?.knockback ?? (cls === 'repeater' ? 0.5 : 2);
      o.dirX = p.vel.x / sp; o.dirZ = p.vel.z / sp;
      o.point = _p;
      const head = slot === 'ranged' && this.isHeadshot(t, p.zone, _p);
      o.headshot = head;
      o.zone = head ? null : p.zone;
      o.hitStopMs = (sk?.hitStopMs ?? (cls === 'repeater' ? REPEATER.fire.hitStopMs : BOW.fire.hitStopMs)) * T.rangedHitStopScale;
      o.shake = cls === 'repeater' ? 0 : 0.06;
      o.melee = false;
      o.critBonus = p.flags & FLAG_PERFECT ? 0.25 : 0;
      this.strike(t, o);
      if (sk) this.applyStepEffects(sk, t);
      if (sk && sk.chain) this.chainShock(t, sk.dmg * 0.6, sk.shape.reach, sk.chain, slot);
    } else {
      const surf = G.terrain ? G.terrain.surfaceAt(x, z) : 'sand';
      fx(surf === 'rock' || surf === 'scree' || surf === 'road' ? 'stone_chips' : 'sand_puff', x, y, z);
      emit('combat:miss', { attacker: G.player as Actor, x, y, z, surface: surf });
    }
    if (p.flags & FLAG_AOE && sk) this.skillBurst(sk, _p, t);
    if (p.flags & FLAG_RING) this.ringAt(_p, 2, 0.4, slot, t);
  };

  /** Area burst for projectile/hitscan skills (fire arrow, concussion charge). */
  private skillBurst(sk: SkillDef, pt: THREE.Vector3, except: Actor | null) {
    const r = sk.shape.reach;
    fxClear().scale = r;
    fx(sk.kind === 'fire' ? 'ember' : 'explosion', pt.x, pt.y, pt.z, fxo);
    fx('dust_ring', pt.x, pt.y, pt.z, fxo);
    shake(sk.shake, 0.35);
    const actors = G.actors;
    if (!actors) return;
    const list = actors.inRadius(pt.x, pt.z, r, (a) => a !== except && isPlayerTarget(a, T.hitNeutral), _list);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const dx = a.pos.x - pt.x, dz = a.pos.z - pt.z;
      const d = Math.hypot(dx, dz) || 1;
      const o = this.resetHo();
      o.slot = 'ranged'; o.moveDmg = sk.dmg; o.kind = sk.kind; o.stagger = sk.stagger; o.knockback = sk.knockback;
      o.dirX = dx / d; o.dirZ = dz / d; o.melee = false; o.hitStopMs = i === 0 ? sk.hitStopMs * 0.5 : 0;
      this.strike(a, o);
      this.applyStepEffects(sk, a);
    }
  }

  /** Ranged / projectile skills, at the start of their active window. */
  private fireSkill(sk: SkillDef) {
    const a = this.act;
    const m = G.motor;
    const ranged = a.slot === 'ranged';
    if (ranged) this.getAim(_aimO, _aimD);
    else {
      // Melee projectile skill (Fan of Knives): from the chest along the facing, aimed at the target.
      _aimO.set(m.pos.x, m.pos.y + 1.3, m.pos.z);
      if (a.target) {
        a.target.aimPoint(_aimD).sub(_aimO).normalize();
      } else _aimD.set(-Math.sin(a.yaw), 0, -Math.cos(a.yaw));
    }
    const tags = sk.tags;
    if (tags.includes('projectile')) {
      const n = Math.max(1, sk.projectiles ?? 1);
      const spread = sk.spread ?? 0;
      const speed = sk.speed ?? 50;
      const flags = (ranged ? 0 : FLAG_MELEE) | (tags.includes('aoe') && n === 1 ? FLAG_AOE : 0);
      const g = T.skillProjectileGravity;
      for (let i = 0; i < n; i++) {
        const off = n === 1 ? 0 : -spread / 2 + (spread * i) / (n - 1);
        _d.copy(_aimD);
        if (off !== 0) _d.applyAxisAngle(UP, off);
        if (ranged) {
          const lift = this.aim.ballisticLift(_aimO, speed, g);
          if (lift > 0) this.pitchDir(_d, lift);
        }
        this.launch(sk.id === 'dag_fan' ? 'knife' : sk.kind === 'fire' ? 'fire_arrow' : sk.kind === 'shock' ? 'shock_bolt' : 'arrow',
          _aimO, _d, speed, g, sk.dmg, flags, sk.id, 0);
      }
    } else if (ranged) {
      // Hitscan skills (rifle).
      const pierce = tags.includes('pierce') ? 7 : 0;
      const aoe = tags.includes('aoe');
      this.hitscan(_aimO, _aimD, sk.shape.kind === 'line' ? sk.shape.reach : 120, 150, sk.dmg, sk.kind, sk.stagger, sk.knockback,
        sk.hitStopMs, sk.shake, 0.6, pierce, aoe ? this.onConcussImpact : undefined);
      try { G.cam?.kick(RIFLE.recoil * 1.3, 0); G.cam?.punch(T.rifleFovPunch * 1.5); } catch { /* optional */ }
      shake(sk.shake, 0.3);
      haptic('heavy');
    }
    a.connected = true;
  }

  private readonly onConcussImpact = (x: number, y: number, z: number) => {
    const sk = SKILLS.rifle_concuss;
    _q.set(x, y, z);
    if (sk) this.skillBurst(sk, _q, null);
  };

  /** Rotate a direction by a random angle inside a cone of half-angle `spread`. */
  private applySpread(dir: THREE.Vector3, spread: number) {
    if (spread <= 1e-5) return;
    const a = spread * Math.sqrt(this.rng());
    const phi = this.rng() * Math.PI * 2;
    _r.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.95) _r.set(1, 0, 0);
    _u.crossVectors(dir, _r).normalize();
    _r.crossVectors(_u, dir).normalize();
    const ta = Math.tan(a);
    dir.addScaledVector(_u, Math.cos(phi) * ta).addScaledVector(_r, Math.sin(phi) * ta).normalize();
  }

  /** Raise a direction's pitch by `lift` radians. */
  private pitchDir(dir: THREE.Vector3, lift: number) {
    const h = Math.hypot(dir.x, dir.z);
    if (h < 1e-4) return;
    const p = Math.atan2(dir.y, h) + lift;
    const c = Math.cos(p);
    dir.set((dir.x / h) * c, Math.sin(p), (dir.z / h) * c);
  }

  /** World aim ray: camera reticle if there is a camera, else the body's facing at eye height. */
  getAim(o: THREE.Vector3, d: THREE.Vector3) {
    const cam = G.cam;
    const m = G.motor;
    if (cam && cam.aimDir && cam.aimDir.lengthSq() > 0.5) {
      o.copy(cam.aimOrigin);
      d.copy(cam.aimDir).normalize();
      return;
    }
    o.set(m.pos.x, m.pos.y + 1.6, m.pos.z);
    d.set(-Math.sin(m.yaw), 0, -Math.cos(m.yaw));
  }

  private muzzle(out: THREE.Vector3) {
    this.getAim(_aimO, out);
    const dx = out.x, dy = out.y, dz = out.z;
    const h = Math.hypot(dx, dz) || 1;
    const rx = -dz / h, rz = dx / h;
    out.set(
      _aimO.x + dx * T.muzzleFwd + rx * T.muzzleRight,
      _aimO.y + dy * T.muzzleFwd - T.muzzleDown,
      _aimO.z + dz * T.muzzleFwd + rz * T.muzzleRight,
    );
    return out;
  }

  // =============================================================================================
  // Lock-on / soft target
  // =============================================================================================

  private canTrack(actor: Actor) {
    if (!canFocus(actor)) return false;
    return isPlayerTarget(actor, T.hitNeutral) || (actor.alive && actor.faction === 'hostile'
      && !!(actor as Actor & { trackable?: boolean }).trackable);
  }

  lockOn(actor: Actor | null) {
    if (actor && (this._stance === 'ranged' || !this.canTrack(actor)
      || actor.pos.distanceTo(G.motor.pos) > T.lockRange)) return false;
    this.lockTarget = actor;
    this.lockLos = 0;
    if (actor) haptic('light');
    return true;
  }

  switchLock(side: number) {
    const next = this.flickTarget(Math.sign(side));
    if (!next) return false;
    this.flickCd = T.lockFlickCooldown;
    return this.lockOn(next);
  }

  private handleLock() {
    const inp = G.input;
    if (!inp.pressed('lock')) return;
    if (this.lockTarget) { this.lockTarget = null; return; }
    if (this._stance === 'ranged') return;
    this.lockTarget = this.acquireLock();
    this.lockLos = 0;
    if (this.lockTarget) haptic('light');
  }

  private acquireLock(): Actor | null {
    const actors = G.actors;
    if (!actors) return null;
    this.getAim(_aimO, _aimD);
    const duel = G.threats?.duel;
    if (duel?.trackable && this.canTrack(duel) && duel.pos.distanceTo(G.motor.pos) < T.lockRange) return duel;
    const filt = (a: Actor) => isPlayerTarget(a, T.hitNeutral) && canFocus(a);
    const r = actors.inCone(_aimO, _aimD, T.lockRange, T.lockConeDeg * DEG, filt);
    if (r) return r.actor;
    _aimD.y = 0;
    if (_aimD.lengthSq() > 1e-4) {
      _aimD.normalize();
      const r2 = actors.inCone(_aimO, _aimD, T.lockRange, T.lockConeDeg * DEG, filt);
      if (r2) return r2.actor;
    }
    const m = G.motor;
    return actors.nearest(m.pos.x, m.pos.z, T.lockRange * 0.6, filt);
  }

  private updateLock(dt: number) {
    const lt = this.lockTarget;
    if (!lt) return;
    const m = G.motor;
    if (!this.canTrack(lt) || lt.remove) { this.lockTarget = null; return; }
    const d = Math.hypot(lt.pos.x - m.pos.x, lt.pos.z - m.pos.z);
    if (d > T.lockBreakRange) { this.lockTarget = null; return; }
    // Line of sight (every few frames).
    if (G.physics && ((G.time?.frame ?? 0) % 6) === 0) {
      try {
        _o.set(m.pos.x, m.pos.y + 1.5, m.pos.z);
        lt.aimPoint(_p).sub(_o);
        const l = _p.length();
        if (l > 0.5) {
          _p.divideScalar(l);
          const h = raycastWorld(_o.x, _o.y, _o.z, _p.x, _p.y, _p.z, l - 0.5);
          this.lockLos = h.hit ? this.lockLos + dt * 6 : 0;
        }
      } catch { /* optional */ }
    }
    if (this.lockLos > T.lockLosGrace) { this.lockTarget = null; return; }
    // Flick look to switch.
    if (!this.aimingLash && this.flickCd <= 0 && this.lookRate > T.lockFlickRate && Math.abs(this.lookYaw) > 1e-4) {
      const next = this.flickTarget(Math.sign(this.lookYaw));
      if (next) {
        this.lockTarget = next;
        this.flickCd = T.lockFlickCooldown;
        haptic('light');
      }
    }
  }

  /** Next target to the left (+1) or right (-1) of the current lock, as seen from the player. */
  private flickTarget(side: number): Actor | null {
    const lt = this.lockTarget;
    const actors = G.actors;
    if (!lt || !actors) return null;
    const m = G.motor;
    const cur = yawOf(lt.pos.x - m.pos.x, lt.pos.z - m.pos.z);
    let best: Actor | null = null;
    let bestA = Infinity;
    for (const a of actors.list) {
      if (a === lt || !isPlayerTarget(a, T.hitNeutral) || !canFocus(a)) continue;
      const d = Math.hypot(a.pos.x - m.pos.x, a.pos.z - m.pos.z);
      if (d > T.lockRange) continue;
      const da = angleDelta(cur, yawOf(a.pos.x - m.pos.x, a.pos.z - m.pos.z));
      if (da * side <= 0.02) continue;
      const s = Math.abs(da) + d * 0.01;
      if (s < bestA) { bestA = s; best = a; }
    }
    return best;
  }

  private updateSoftTarget() {
    if (this.lockTarget) { this.softTarget = this.lockTarget; return; }
    if (this._stance === 'ranged') {
      this.softTarget = this.aim.target;
      if (!this.softTarget && G.actors && G.cam) {
        const {aimOrigin:o,aimDir:d}=G.cam;
        const r = G.actors.raycast(o, d, 120, (a) => isPlayerTarget(a, T.hitNeutral) && canFocus(a), this.aim.pad);
        // Aim assist already checks the sightline. Its direct-hit fallback
        // must stop at the same stone as the shot, even with assist off.
        if(r && (!G.physics || !raycastWorld(o.x,o.y,o.z,d.x,d.y,d.z,r.t).hit))this.softTarget=r.actor;
      }
      return;
    }
    if (G.motor.state === 'dead') { this.softTarget = null; return; }
    this.softTarget = this.softTargetWithin(T.softRange);
  }

  // =============================================================================================
  // Motor coupling and the whip cord
  // =============================================================================================

  private driveMotor() {
    const m = G.motor;
    const rpg = G.rpg;
    let scale = 1;
    const a = this.act;
    if (this.acting) {
      const ph = this.phase();
      if (ph === 'recovery') {
        const u = a.recovery > 0 ? clamp01((a.t - a.windup - a.active) / a.recovery) : 1;
        scale = lerp(a.moveScale, 1, u * u);
      } else scale = a.moveScale;
    }
    this.iframes = this.acting && a.iframes && (a.type === 'ult' || this.phase() !== 'recovery');
    this.armored = this.acting && a.armored && this.phase() !== 'recovery';
    if (this._stance === 'ranged') {
      const r = this.rangedMoveset();
      if (r) scale = Math.min(scale, lerp(1, r.ms.moveScaleAds, this.ads));
    }
    scale *= rpg.stats?.moveSpeed ?? 1;
    m.moveScale = scale;

    // Facing.
    const cam = G.cam;
    if (this._stance === 'ranged') {
      m.strafe = true;
      m.aimYaw = cam ? cam.yaw : m.yaw;
    } else if (this.acting && (a.fired || this.footwork.leap) && a.type !== 'draw') {
      m.strafe = true;
      m.aimYaw = a.yaw;
    } else if (this.lockTarget) {
      m.strafe = true;
      m.aimYaw = yawOf(this.lockTarget.pos.x - m.pos.x, this.lockTarget.pos.z - m.pos.z);
    } else if (this.acting && (a.type === 'step' || a.type === 'skill' || a.type === 'ult' || a.type === 'heavyCharge' ||
      a.type === 'whipPull' || a.type === 'grapple')) {
      m.strafe = true;
      m.aimYaw = a.yaw;
    } else {
      m.strafe = false;
      m.aimYaw = m.yaw;
    }
  }

  private updateWhipTip(dt: number) {
    const w = this.whip;
    if (w.phase === 'throw' && this.casting && this.lash.valid(this.casting, 'flight')) this.whipLatch.copy(this.casting.pos);
    if (!w.active) return;
    const m = G.motor;
    _hand.set(m.pos.x, m.pos.y + T.whipHandHeight, m.pos.z);
    const a = this.act;
    if (w.phase === 'throw') {
      let dur = 0.15;
      let el = 0;
      if (this.acting && a.slot === 'whip') {
        dur = a.type === 'grapple' ? a.windup : a.type === 'whipPull' ? a.windup + a.active : a.windup + a.active;
        el = a.t;
        if (a.target && a.type !== 'grapple' && a.target.alive) lashPoint(a.target,this.whipLatch);
      } else {
        this.whipBack();
        return;
      }
      const u = clamp01(el / Math.max(0.01, dur));
      w.t = u;
      const e = 1 - (1 - u) * (1 - u);
      w.free.copy(_hand).lerp(this.whipLatch, e);
      // A little lift mid-throw so the cord arcs.
      w.free.y += Math.sin(u * Math.PI) * 0.6;
    } else if (w.phase === 'latched') {
      const holdPull = this.acting && a.type === 'whipPull' && a.t < a.windup + a.active + T.whipPullHold;
      const holdGrapple = m.state === 'grapple' || (this.acting && a.type === 'grapple' && this.phase() !== 'recovery');
      if (holdPull && this.latchedActor?.alive) lashPoint(this.latchedActor,this.whipLatch);
      else if (!holdPull && !holdGrapple) { this.whipBack(); return; }
      w.t = clamp01(w.t + dt * 3);
      if (!w.grip) w.free.copy(this.whipLatch);
    } else {
      this.whipRecoverT += dt;
      const u = clamp01(this.whipRecoverT / T.whipRecover);
      w.t = u;
      w.free.copy(this.whipLatch).lerp(_hand, u * u);
      if (u >= 1) w.active = false;
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const FLAG_PERFECT = 1;
const FLAG_AOE = 2;
const FLAG_MELEE = 8;
const FLAG_RING = 16;
const SHOT_HIT = { attacker: null, amount: 0, kind: 'arrow' as DamageKind };

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}
