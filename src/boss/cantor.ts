// THE CANTOR, Keeper of the Fifth Voice: the Undercroft's mini-boss (level 12).
//
// A four-armed warden that conducts the Undercroft's sound. A three-phase duel on a flat arena
// floor (the dungeon hands us the arena rectangle). Every attack is telegraphed (fx:telegraph +
// pose.telegraph) with windups >= 0.6 s on big hits; every big attack ends in a punishable recovery.
//
//  Phase 1 "Overture"        baton sweep, four-hand slash, hymn ring (jump it), tempo step
//  Phase 2 "Four Hands"      choir beam, reverse Stair calls, Echo interruption and hand transfer
//  Phase 3 "The Fifth Voice" four closing arms, then the missing note opens the chest
//
// Poise breaks into a long stagger (chest open, +25% damage taken). Damage is raw enemy damage
// (trashHit units from rpg/enemyStats CANTOR.attacks); the Player rolls defence.

import * as THREE from 'three';
import { G } from '../core/g';
import { Actor, type HitInfo, type HitResult, type HitZone } from '../entities/actor';
import type { CreatureAction, CreaturePose, CreatureVisual } from '../core/contracts';
import type { DamageKind } from '../core/events';
import { angleDelta, clamp, clamp01 } from '../core/math';
import { BOSSES } from '../world/cast';
import { CANTOR, enemyStats, trashHit, type EnemyStats } from '../rpg/enemyStats';
import { POISE_DECAY } from '../rpg/combatMath';
import { gesture } from '../combat/duelPose';
import { Chorus } from './chorus';
import { abortToken, tryToken, type TokenKind } from '../enemies/tokens';
import { HazardField } from './hazards';
import { P, fx, hurtPlayer, rndRange, shakeAt, snapPlayer, telegraph, yawTo } from './util';

export interface ArenaRect {
  x: number; z: number; y: number;
  /** Half extents of the walkable floor. */
  hw: number; hd: number;
  /** Voice pillars, indexed by the room layout. */
  pillars: { x: number; z: number }[];
}

type AtkId = 'baton_sweep' | 'quad_slash' | 'hymn_ring' | 'tempo_step' | 'choir_beam' | 'crescendo';

interface CantorAttack {
  id: AtkId;
  windup: number;
  active: number;
  recover: number;
  /** Never shorten the windup below this (fair on touch). */
  minWindup: number;
  /** Damage in trashHit(level) units. */
  units: number;
  kind: DamageKind;
  cooldown: number;
  windupAction: CreatureAction;
  action: CreatureAction;
}

/** The Cantor's attack table (seconds, metres). Read by the HUD/tests as data. */
export const CANTOR_ATTACKS: Record<AtkId, CantorAttack> = {
  baton_sweep: { id: 'baton_sweep', windup: 1.26, active: 0.22, recover: 1.07, minWindup: 1.2, units: CANTOR.attacks.baton_sweep, kind: 'blunt', cooldown: 3, windupAction: 'windup', action: 'attack' },
  quad_slash: { id: 'quad_slash', windup: 1.3, active: 1.64, recover: 1.27, minWindup: 1.2, units: CANTOR.attacks.quad_slash, kind: 'slash', cooldown: 5, windupAction: 'windup', action: 'attack2' },
  hymn_ring: { id: 'hymn_ring', windup: 1.63, active: 0.32, recover: 2.84, minWindup: 1.45, units: CANTOR.attacks.hymn_ring, kind: 'shock', cooldown: 7, windupAction: 'cast', action: 'slam' },
  tempo_step: { id: 'tempo_step', windup: 1.38, active: 0.46, recover: 1.16, minWindup: 1.25, units: 1.0, kind: 'pierce', cooldown: 4, windupAction: 'windup', action: 'charge' },
  choir_beam: { id: 'choir_beam', windup: 2.54, active: 2.06, recover: 2.38, minWindup: 2.4, units: CANTOR.attacks.choir_beam, kind: 'shock', cooldown: 9, windupAction: 'aim', action: 'cast' },
  crescendo: { id: 'crescendo', windup: 2.88, active: 0.52, recover: 4.2, minWindup: 2.88, units: CANTOR.attacks.crescendo, kind: 'shock', cooldown: 11, windupAction: 'cast', action: 'slam' },
};

export const CANTOR_TUNING = {
  radius: 1.25,
  height: 4.3,
  walk: 3.1,
  turn: 4.5,
  /** Attack speed by phase (windups clamp to minWindup). */
  tempo: [1, 1, 1.12, 1.22],
  idleGap: [0.7, 1.4] as [number, number],
  staggerTime: 2.4,
  /** Poise decay relative to trash (POISE_DECAY). */
  poiseDecayScale: 0.12,
  /** Hugged this long (phase 2+): glide back to open range for the beam / tempo step. */
  hugTime: 5,
  hopBack: 9,
  hopTime: 0.55,
  staggerImmune: 6,
  staggerTaken: 1.25,
  transitionTime: 2.6,
  beamWidth: 2.2,
  beamLength: 26,
  beamArc: 1.0,
  hymnRingR: 22,
  hymnRingSpeed: 12,
  awakenTime: 2.8,
};


function makePose(): CreaturePose {
  return {
    speed: 0, strafe: 0, action: 'idle', actionT: 0, buried: 0, altitude: 0, bank: 0, pitch: 0,
    aimYaw: 0, aimPitch: 0, flash: 0, telegraph: 0, dead: -1, power: 0, mounted: false,
  };
}

export class Cantor extends Actor {
  kind = 'boss';
  readonly bossId = BOSSES.cantor.id;
  readonly stats: EnemyStats;
  readonly arena: ArenaRect;
  readonly hazards = new HazardField();
  visual: CreatureVisual | null = null;
  pose: CreaturePose;
  title = BOSSES.cantor.title;
  impactFx = 'signal';

  state: 'dormant' | 'awaken' | 'fight' | 'transition' | 'stagger' | 'dead' = 'dormant';
  phase = 0;
  stateT = 0;
  /** Seconds since the fight started. */
  fightT = 0;
  readonly weak: HitZone;
  /** Chest open (weak point live). */
  open = false;

  private atk: CantorAttack | null = null;
  private atkPh: 0 | 1 | 2 | 3 = 0;
  private teleDone = true;
  private atkT = 0;
  private atkYaw = 0;
  private atkStep = 0;
  private atkHit = false;
  private cool: Record<string, number> = {};
  private gap = 1;
  private hugT = 0;
  private hopT = 0;
  private poiseMeter = 0;
  private staggerImmune = 0;
  private phrase = 0;
  private opening = 0;
  private advanceYaw = 0;
  counter: 'baton' | 'arm' | null = null;
  checkpointPhase: 1 | 2 | 3 = 1;
  token: TokenKind | null = null;
  tokenCool = 0;
  readonly score: Chorus;

  get silent() { return this.score.silence > 0; }
  get attack() { return this.atk?.id; }
  get stage() { return this.atkPh; }
  get progress() { return this.atkT; }
  get attackingYaw() { return this.atkYaw; }

  private act: CreatureAction = 'idle';
  private actT = 0;
  deadT = -1;
  /** Fired once on death (the dungeon listens). */
  onDefeated: (() => void) | null = null;
  /** Telemetry for tests. */
  readonly log = { attacks: {} as Record<string, number>, staggers: 0, phases: [] as number[] };

  constructor(arena: ArenaRect, level = BOSSES.cantor.level) {
    super();
    this.arena = arena;
    this.score = new Chorus(this);
    this.stats = enemyStats(BOSSES.cantor.id, level);
    this.level = this.stats.level;
    this.name = BOSSES.cantor.name;
    this.rank = 'boss';
    this.faction = 'hostile';
    this.maxHp = this.hp = this.stats.hp;
    this.radius = CANTOR_TUNING.radius;
    this.height = CANTOR_TUNING.height;
    this.pose = makePose();
    try {
      this.visual = G.visuals?.enemy?.(BOSSES.cantor.id) ?? null;
    } catch (err) {
      console.warn('[cantor] visual failed', err);
      this.visual = null;
    }
    if (this.visual) {
      this.pose = this.visual.pose;
      this.root.add(this.visual.root);
    }
    this.weak = { id: 'chest', center: new THREE.Vector3(), radius: 0.7, mult: CANTOR.weakMult, active: false };
    this.zones.push(this.weak);
    this.pos.set(arena.x, arena.y, arena.z + arena.hd * 0.45);
    this.yaw = 0;
    this.targetable = true;
  }

  get defence(): number {
    return this.stats.defence;
  }

  get hpFrac(): number {
    return this.maxHp > 0 ? this.hp / this.maxHp : 0;
  }

  get engaged(): boolean {
    return this.state !== 'dormant' && this.state !== 'dead';
  }

  /** Solid while planted. The dash, vault, two passing blade skills and
   * the arm swing all cross this line deliberately. */
  get solidRadius(): number {
    if (!this.engaged || !this.alive || (this.attack === 'tempo_step' && this.stage === 2)) return 0;
    const m = G.motor;
    if (m.state === 'dodge' || m.state === 'grapple') return 0;
    const id = G.combat?.action?.id;
    if (id === 'scim_mirage' || id === 'dag_shadowcut' || id === 'spear_vault') return 0;
    return this.radius;
  }

  /** Wake and start the duel (the dungeon calls this when the player walks onto the arena floor). */
  awaken(): void {
    if (this.state !== 'dormant') return;
    this.state = 'awaken';
    this.stateT = 0;
    this.phase = this.checkpointPhase;
    this.hp = Math.ceil(this.maxHp * CANTOR.phases[this.phase-1].at);
    this.fightT = this.phrase = this.hopT = this.hugT = this.staggerImmune = 0;
    this.log.phases.push(this.phase);
    G.events?.emit('boss:phase', { phase: this.phase, name: CANTOR.phases[this.phase-1].name });
    G.events?.emit('actor:aggro', { actor: this });
    G.events?.emit('ui:banner', { title: BOSSES.cantor.name, sub: BOSSES.cantor.title, kind: 'boss' });
    G.events?.emit('boss:cine', {
      id: 'cantor_awakens', dur: CANTOR_TUNING.awakenTime, blend: 0.6,
      x: this.pos.x + 3.6, y: this.pos.y + 1.7, z: this.pos.z - 6.2, tx: this.pos.x, ty: this.pos.y + 2.5, tz: this.pos.z, fov: 50,
    });
  }

  /** Back to dormant (player died or left), adds cleared. The movement already reached is kept:
   *  it wakes at the health that movement began at, so a death costs a movement, not the fight. */
  reset(): void {
    if (this.state === 'dead') return;
    this.state = 'dormant';
    this.stateT = 0;
    this.hp = Math.ceil(this.maxHp * CANTOR.phases[this.checkpointPhase-1].at);
    this.stop();
    this.score.clearAdds();
    this.phase = 0;
    this.atk = null;
    this.atkPh = 0;
    this.open = false;
    this.poiseMeter = 0;
    this.hazards.clear();
    this.pos.set(this.arena.x, this.arena.y, this.arena.z + this.arena.hd * 0.45);
    this.yaw = 0;
    this.cool = {};
    G.spawner?.despawnTag?.('uc_cantor_adds');
  }

  // -------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) return;
    snapPlayer();
    this.stateT += dt;
    this.hazards.update(dt);
    // Bosses bleed poise much slower than trash (sustained pressure staggers it every ~20 s).
    this.poiseMeter = Math.max(0, this.poiseMeter - POISE_DECAY * CANTOR_TUNING.poiseDecayScale * this.stats.poise * dt);
    if (this.staggerImmune > 0) this.staggerImmune -= dt;
    for (const k in this.cool) this.cool[k] -= dt;
    this.act = 'idle';
    this.actT = 0;
    let speed = 0;
    let telegraphT = 0;

    switch (this.state) {
      case 'dormant':
        this.act = 'sit';
        this.actT = 1;
        break;
      case 'awaken':
        this.act = 'taunt';
        this.actT = clamp01(this.stateT / CANTOR_TUNING.awakenTime);
        this.faceToward(P.x, P.z, dt, 2);
        if (this.stateT >= CANTOR_TUNING.awakenTime) {
          if(this.phase===2)this.score.summon();
          this.enter('fight');
        }
        break;
      case 'transition':
        this.act = 'taunt';
        this.actT = clamp01(this.stateT / CANTOR_TUNING.transitionTime);
        if (this.stateT >= CANTOR_TUNING.transitionTime) {
          if(this.phase===2)this.score.summon();
          this.enter('fight');
        }
        break;
      case 'stagger':
        this.act = this.stateT < CANTOR_TUNING.staggerTime * 0.75 ? 'stagger' : 'getup';
        this.actT = clamp01(this.stateT / CANTOR_TUNING.staggerTime);
        if (this.stateT >= CANTOR_TUNING.staggerTime) this.enter('fight');
        break;
      case 'fight':
        this.fightT += dt;
        if (this.atk) telegraphT = this.updateAttack(dt);
        else speed = this.think(dt);
        break;
      case 'dead':
        this.deadT += dt;
        this.act = 'die';
        this.actT = clamp01(this.deadT / 2.5);
        break;
    }
    if (this.state !== 'dormant' && this.state !== 'dead' && !P.alive) {
      // The player died: the dungeon resets the fight when they respawn.
      this.stop();
      this.score.clearAdds();
    }
    this.open = this.silent || (this.phase !== 3 && (this.state === 'stagger' ||
      (this.atkPh===3 && (this.atk?.id==='hymn_ring' || this.atk?.id==='choir_beam'))));
    this.clampToArena();
    this.writePose(dt, speed, telegraphT);
  }

  private enter(s: Cantor['state']): void {
    this.state = s;
    this.stateT = 0;
    if (s === 'fight') this.gap = rndRange(0.4, 0.9);
  }

  /** Free to act: walk in, pick an attack. Returns speed. */
  private think(dt: number): number {
    const dx = P.x - this.pos.x, dz = P.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    this.faceToward(P.x, P.z, dt, CANTOR_TUNING.turn);
    if (!P.alive) return 0;
    this.gap -= dt;
    let speed = 0;
    if (this.hopT > 0) {
      // Glide backwards (away from the player), facing them.
      this.hopT -= dt;
      const v = CANTOR_TUNING.hopBack / CANTOR_TUNING.hopTime;
      this.pos.x -= (dx / (d || 1)) * v * dt;
      this.pos.z -= (dz / (d || 1)) * v * dt;
      this.act = 'leap';
      this.actT = 1 - this.hopT / CANTOR_TUNING.hopTime;
      if (this.hopT <= 0) this.gap = Math.min(this.gap, 0.15);
      return v;
    }
    this.hugT = d < 3.5 ? this.hugT + dt : Math.max(0, this.hugT - dt * 2);
    if (this.phase === 2 && this.hugT > CANTOR_TUNING.hugTime && (this.cool.choir_beam ?? 0) <= 0) {
      this.hugT = 0;
      this.hopT = CANTOR_TUNING.hopTime;
      fx('dust_ring', this.pos.x, this.pos.y + 0.1, this.pos.z, 1.2);
      return 0;
    }
    if (d > 4.2) {
      speed = CANTOR_TUNING.walk * (d > 10 ? 1.25 : 1);
      this.pos.x += (dx / d) * speed * dt;
      this.pos.z += (dz / d) * speed * dt;
    }
    if (this.gap <= 0) {
      const a = this.pick(d);
      if (a) this.startAttack(a);
      else this.gap = 0.3;
    }
    return speed;
  }

  private pick(d: number): CantorAttack | null {
    const choose = (id: AtkId) => CANTOR_ATTACKS[id];
    const k = this.phrase;
    if (this.phase === 3) {
      // Give a new player the whole first silence. Only the later repeats
      // are separated by a committed step or sweep.
      if (!(k%2)) return choose('crescendo');
      return choose(d>6?'tempo_step':'baton_sweep');
    }
    if (this.phase === 2 && !(k%2)) return choose('choir_beam');
    if (this.phase === 1 && !(k%3)) return choose('hymn_ring');
    if (d>6) return choose(d>17?'hymn_ring':'tempo_step');
    return choose(k%3===2?'quad_slash':'baton_sweep');
  }

  private windup(a: CantorAttack): number {
    return Math.max(a.minWindup, a.windup / CANTOR_TUNING.tempo[this.phase]);
  }

  private startAttack(a: CantorAttack): void {
    if (!tryToken(this,'melee')) return;
    this.atk = a;
    this.phrase++;
    if(a.id==='choir_beam') this.score.start();
    if(a.id==='hymn_ring') this.score.cue('hymn',this.pos);
    if(a.id==='crescendo') this.score.beat(1);
    this.atkPh = 1;
    this.atkT = 0;
    this.atkStep = 0;
    this.atkHit = false;
    this.atkYaw = yawTo(P.x - this.pos.x, P.z - this.pos.z);
    this.cool[a.id] = a.cooldown;
    this.log.attacks[a.id] = (this.log.attacks[a.id] ?? 0) + 1;
    G.events?.emit('combat:swing', { attacker: this, weapon: a.id === 'choir_beam' ? 'beam' : a.id, combo: 0, heavy: a.units >= 1.4 });
    // Aimed attacks turn with the player for the first part of the wind-up: their ground warning
    // is drawn when the aim locks, so the red on the floor is where the blow lands.
    this.teleDone = false;
    if (a.id === 'hymn_ring' || a.id === 'crescendo') this.warn(a, this.windup(a));
  }

  /** Draw the ground warning for `a`, to land in `left` seconds. */
  private warn(a: CantorAttack, left: number): void {
    this.teleDone = true;
    switch (a.id) {
      case 'baton_sweep': telegraph('cone', this.pos.x, this.pos.z, 5.8, left, this.atkYaw, { arc: 2.1 }); break;
      case 'quad_slash': telegraph('cone', this.pos.x, this.pos.z, 4.4, left, this.atkYaw, { arc: 1.6 }); break;
      case 'hymn_ring':
        telegraph('circle', this.pos.x, this.pos.z, 3, left);
        // A drawn expanding band follows the actual radius after impact.
        break;
      case 'tempo_step': telegraph('line', this.pos.x, this.pos.z, 13, left, this.atkYaw, { w: 4.4 }); break;
      // Both the moving beam and the Echo marker are clipped at the aisles.
      case 'choir_beam': this.score.lock(); break;
      case 'crescendo': break;
    }
  }

  /** Returns the telegraph glow 0..1. */
  private updateAttack(dt: number): number {
    const a = this.atk!;
    this.atkT += dt;
    const T = CANTOR_TUNING;
    if(!this.counter && P.alive && this.phase<3) {
      if(a.id==='hymn_ring' && this.atkPh>1 && this.score.landed(dt))this.counter='baton';
      if(a.id==='choir_beam' && this.atkPh<3 && this.score.transferred())this.counter='arm';
      if(this.counter) {
        // A real crossing buys one additional light attack. Walking the
        // aisles and coming in after the ring retain their full recovery.
        this.opening=a.recover/Math.min(1.1,T.tempo[this.phase])+.88;
        this.score.cue('counter',this.counter==='arm'?this.score.arm:this.score.baton);
      }
    }
    if (this.atkPh === 1) {
      const w = this.windup(a);
      this.act = a.windupAction;
      this.actT = clamp01(this.atkT / w);
      if(a.id==='crescendo'){
        const chord = Math.min(4,1+Math.floor(this.actT*4));
        if(chord>this.score.chord)this.score.beat(chord);
      }
      // Track only during the first third of the windup, then commit and show where it will land.
      if (this.atkT < w * 0.34 && a.id !== 'hymn_ring' && a.id !== 'crescendo') {
        const want = yawTo(P.x - this.pos.x, P.z - this.pos.z);
        const da = angleDelta(this.atkYaw, want);
        this.atkYaw += clamp(da, -2.5 * dt, 2.5 * dt);
      } else if (!this.teleDone) this.warn(a, Math.max(0.05, w - this.atkT));
      // The warned centre line stays fixed. Wind the shoulder across to
      // the opening bearing before the beam lands, without a 29° snap.
      const set=clamp01((this.actT-.36)/.64);
      const target=this.atkYaw-(a.id==='choir_beam' ? .5*T.beamArc*set*set*(3-2*set) : 0);
      this.yaw+=clamp(angleDelta(this.yaw,target),-4.5*dt,4.5*dt);
      if (this.atkT >= w) {
        this.atkPh = 2;
        this.atkT = 0;
        this.onActive(a);
      }
      return this.actT;
    }
    if (this.atkPh === 2) {
      this.act = a.action;
      this.actT = clamp01(this.atkT / a.active);
      this.yaw+=clamp(angleDelta(this.yaw,this.atkYaw),-2.6*dt,2.6*dt);
      this.tickActive(a, dt);
      if (this.atk === a && this.atkT >= a.active) {
        this.atkPh = 3;
        this.atkT = 0;
        if(a.id==='choir_beam')this.score.clear();
        if(a.id==='crescendo'){
          this.score.open();
          this.opening=this.score.silence;
        }
      }
      return 0;
    }
    this.act = this.silent ? 'down' : a.action;
    this.actT = this.silent ? clamp01(this.atkT/0.54) : 1;
    if (this.silent) this.score.silence = Math.max(0,this.opening-this.atkT);
    const recovery = this.opening || a.recover / Math.min(1.1, T.tempo[this.phase]);
    if (this.atkT >= recovery) {
      this.stop(false);
      this.gap = rndRange(T.idleGap[0], T.idleGap[1]) / T.tempo[this.phase];
    }
    return 0;
  }

  private dmg(units: number): number {
    return trashHit(this.level) * units;
  }

  private inCone(r: number, arc: number, yaw: number): boolean {
    if (Math.abs(P.y - this.arena.y) > 3) return false;
    const dx = P.x - this.pos.x, dz = P.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > r + P.radius * 0.5) return false;
    if (d < 0.5) return true;
    return Math.abs(angleDelta(yaw, yawTo(dx, dz))) < arc * 0.5 + Math.atan2(P.radius, d);
  }

  private onActive(a: CantorAttack): void {
    const T = CANTOR_TUNING;
    const fl = this.arena.y;
    switch (a.id) {
      case 'baton_sweep':
        if (this.inCone(5.8, 2.1, this.atkYaw)) this.strike(a.units, a.kind, 7, 1.1);
        fx('slash', this.pos.x, fl + 2, this.pos.z, 1.6, this.atkYaw);
        break;
      case 'hymn_ring':
        this.hazards.add({
          shape: 'ring', x: this.pos.x, z: this.pos.z, floorY: fl, r: T.hymnRingR, r0: 1.5, w: 0.75,
          delay: 0, life: T.hymnRingR / T.hymnRingSpeed, src: this, dmg: this.dmg(a.units), kind: 'shock',
          knockback: 5, stagger: 0.6, fxKind: 'shock', fxScale: 1.4, jumpable: true,
        });
        shakeAt(0.35, this.pos.x, this.pos.z, 30);
        fx('signal', this.pos.x, fl + 0.5, this.pos.z, 1.5);
        break;
      case 'crescendo':
        // The chord has four voices, never five. No attack arrives in the
        // intake or its aftermath. The lowered chest is the only live seam.
        if(this.score.chord<4)this.score.beat(4);
        break;
      case 'choir_beam':
        // Safe aisles are reserved through both the sweep and the answer.
        break;
      default:
        break;
    }
  }

  private tickActive(a: CantorAttack, dt: number): void {
    const T = CANTOR_TUNING;
    switch (a.id) {
      case 'quad_slash': {
        // Four strikes, 0.43 s apart, each re-aimed a little and telegraphed one beat ahead.
        const at = [0.0, 0.43, 0.86, 1.29];
        while (this.atkStep < 4 && this.atkT >= at[this.atkStep]) {
          if (!this.atkHit && this.inCone(4.4, 1.6, this.atkYaw)) {
            this.atkHit=true;
            this.strike(a.units,a.kind,3,0.4);
          }
          fx('slash', this.pos.x, this.arena.y + 1.8, this.pos.z, 1.1, this.atkYaw + (this.atkStep % 2 ? 0.6 : -0.6));
          this.advanceYaw=this.atkYaw;
          this.atkStep++;
          if (this.atkStep < 4) {
            const want = yawTo(P.x - this.pos.x, P.z - this.pos.z);
            this.atkYaw += clamp(angleDelta(this.atkYaw, want), -0.35, 0.35);
            telegraph('cone', this.pos.x, this.pos.z, 4.4, 0.42, this.atkYaw, { arc: 1.6 });
          }
        }
        // Follow the strike with a weighted step over its recovery. Keep
        // the direction of the cut just made as the next hand takes aim.
        const u=this.atkT-at[this.atkStep-1];
        const now=clamp01(u/.27),was=clamp01((u-dt)/.27);
        const d=.6*(now*now*(3-2*now)-was*was*(3-2*was));
        this.pos.x -= Math.sin(this.advanceYaw)*d;
        this.pos.z -= Math.cos(this.advanceYaw)*d;
        break;
      }
      case 'tempo_step': {
        const d=13*(clamp01(this.atkT/a.active)-clamp01((this.atkT-dt)/a.active));
        this.pos.x -= Math.sin(this.atkYaw)*d;
        this.pos.z -= Math.cos(this.atkYaw)*d;
        if (!this.atkHit && Math.hypot(P.x - this.pos.x, P.z - this.pos.z) < this.radius + P.radius + 0.55 && Math.abs(P.y - this.arena.y) < 3) {
          this.atkHit = true;
          this.strike(a.units, a.kind, 8, 1.0);
        }
        break;
      }
      case 'choir_beam': {
        // Sweep across the locked direction: -arc/2 .. +arc/2.
        const k = clamp01(this.atkT / a.active);
        const yaw = this.atkYaw + (k - 0.5) * T.beamArc;
        this.score.answer(k);
        this.yaw = yaw;
        const fx_ = -Math.sin(yaw), fz = -Math.cos(yaw);
        G.events?.emit('boss:beam', {
          on: k < 1, x: this.pos.x, y: this.arena.y + this.height * 0.7, z: this.pos.z,
          tx: this.pos.x + fx_ * T.beamLength, ty: this.arena.y + 0.3, tz: this.pos.z + fz * T.beamLength, w: T.beamWidth,
        });
        if (!this.atkHit && !this.score.safe(P.x)) {
          const dx = P.x - this.pos.x, dz = P.z - this.pos.z;
          const along = dx * fx_ + dz * fz;
          const side = Math.abs(dx * -fz + dz * fx_);
          if (along > 0 && along < T.beamLength && side < T.beamWidth * 0.5 + P.radius && Math.abs(P.y - this.arena.y) < 1.92) {
            this.atkHit=true;
            this.strike(a.units*2.5,'shock',1,0.2);
          }
        }
        if (this.atkT + dt >= a.active) G.events?.emit('boss:beam', { on: false, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, w: 0 });
        break;
      }
      default:
        break;
    }
  }

  private strike(units: number, kind: DamageKind, knockback: number, stagger: number): void {
    const dx = P.x - this.pos.x, dz = P.z - this.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    hurtPlayer(this, this.dmg(units), kind, { dirX: dx / l, dirZ: dz / l, knockback, stagger });
  }

  /** End exactly one attack. On a reset, stagger or phase change a lingering
   * ring must not trail the player into the next movement. */
  private stop(erase = true) {
    if (this.atk?.id === 'choir_beam') {
      G.events?.emit('boss:beam', { on:false,x:0,y:0,z:0,tx:0,ty:0,tz:0,w:0 });
    }
    this.atk=null;
    this.atkPh=0;
    this.atkT=this.opening=0;
    this.counter=null;
    this.open=this.weak.active=false;
    this.score.clear();
    if(erase)this.hazards.clear();
    abortToken(this);
  }

  private faceToward(x: number, z: number, dt: number, rate: number): void {
    const want = yawTo(x - this.pos.x, z - this.pos.z);
    const da = angleDelta(this.yaw, want);
    const st = rate * dt;
    this.yaw += Math.abs(da) <= st ? da : Math.sign(da) * st;
  }

  private clampToArena(): void {
    const a = this.arena;
    const m = this.radius + 0.6;
    this.pos.x = clamp(this.pos.x, a.x - a.hw + m, a.x + a.hw - m);
    this.pos.z = clamp(this.pos.z, a.z - a.hd + m, a.z + a.hd - m);
    this.pos.y = a.y;
  }

  // -------------------------------------------------------------------------------------------
  // Damage
  // -------------------------------------------------------------------------------------------

  protected override resolveDamage(hit: HitInfo): HitResult {
    if (this.state === 'dormant' || this.state === 'transition' || this.state === 'awaken') {
      return { dealt: 0, killed: false, blocked: true };
    }
    if (this.phase===3 && !this.silent) return {dealt:0,killed:false,blocked:true};
    let amt = hit.amount;
    if(!this.open)amt*=this.phase===2 ? 0.58 : 0.76;
    if(this.silent && hit.zone!=='chest')amt*=1.18;
    if(this.open && this.atk?.id==='hymn_ring' && hit.attacker && hit.attacker.pos.distanceToSquared(this.score.baton) < 5.8)amt*=1.33;
    if(this.open && this.counter==='arm')amt*=1.28;
    if (this.state === 'stagger') amt *= CANTOR_TUNING.staggerTaken;
    const res: HitResult = { dealt: Math.round(amt), killed: false };
    if (this.open && (hit.zone === 'chest' || hit.zone === 'weak' || this.silent)) res.weak = true;
    // Phase gates: a single hit cannot skip a phase.
    const next = this.phase === 1 ? CANTOR.phases[1].at : this.phase === 2 ? CANTOR.phases[2].at : 0;
    const floor = Math.ceil(this.maxHp * next) - 1;
    if (next > 0 && this.hp - res.dealt < floor) res.dealt = Math.max(0, this.hp - floor);
    return res;
  }

  protected override onDamaged(hit: HitInfo, res: HitResult): void {
    this.pose.flash = 1;
    if (!this.alive) return;
    if (this.state === 'dormant' || res.dealt<=0) return;
    // Phase changes.
    const f = this.hpFrac;
    const want = f <= CANTOR.phases[2].at ? 3 : f <= CANTOR.phases[1].at ? 2 : 1;
    if (want > this.phase) {
      this.stop();
      this.score.clearAdds();
      this.phase = this.checkpointPhase = want;
      this.phrase = this.poiseMeter = this.hugT = this.hopT = 0;
      this.log.phases.push(want);
      this.atk = null;
      this.atkPh = 0;
      this.state = 'transition';
      this.stateT = 0;
      const ph = CANTOR.phases[want - 1];
      G.events?.emit('boss:phase', { phase: want, name: ph.name });
      shakeAt(0.5, this.pos.x, this.pos.z, 40, 0.6);
      fx('signal', this.pos.x, this.pos.y + 2, this.pos.z, 2.5);

      return;
    }
    // Poise.
    if (this.phase!==3 && !this.score.conducting && this.state==='fight' && this.staggerImmune <= 0) {
      this.poiseMeter += (hit.stagger ?? 0.3) * (res.weak ? 1.5 : 1);
      if (this.poiseMeter >= this.stats.poise) {
        this.poiseMeter = 0;
        this.staggerImmune = CANTOR_TUNING.staggerImmune + CANTOR_TUNING.staggerTime;
        this.stop();
        this.state = 'stagger';
        this.stateT = 0;
        this.log.staggers++;
      }
    }
  }

  protected override onKilled(hit: HitInfo): void {
    this.stop();
    this.score.clearAdds();
    this.state = 'dead';
    this.deadT = 0;
    this.atk = null;
    this.targetable = false;
    G.spawner?.killTag?.('uc_cantor_adds');
    let xp = 0;
    const rpg = G.rpg;
    if (rpg?.onEnemyKilled) {
      const r = rpg.onEnemyKilled(BOSSES.cantor.id, this.level, 'boss');
      xp = r?.xp ?? 0;
      const drops = r?.drops ?? [];
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        const ox = Math.sin(i * 2.4) * 1.2, oz = Math.cos(i * 2.4) * 1.2;
        if (G.pickups?.drop) G.pickups.drop(d.itemId, d.count, this.pos.x + ox, this.arena.y + 0.3, this.pos.z + oz);
        else rpg.addItem?.(d.itemId, d.count);
      }
    }
    G.events?.emit('actor:died', { actor: this, killer: hit.attacker ?? null, xp });
    shakeAt(0.8, this.pos.x, this.pos.z, 40, 1);
    fx('signal', this.pos.x, this.pos.y + 2, this.pos.z, 3);
    this.onDefeated?.();
  }

  // -------------------------------------------------------------------------------------------

  private writePose(dt: number, speed: number, telegraphT: number): void {
    const p = this.pose;
    p.beat=this.silent?'cantor_silence':this.atk?.id;
    const a=this.atk;
    const duration=!a?1:this.atkPh===1?this.windup(a):this.atkPh===2?a.active:
      this.opening||a.recover/Math.min(1.1,CANTOR_TUNING.tempo[this.phase]);
    gesture(p,this.atkPh,this.atkT/duration);
    p.opening=+this.open;
    p.side=this.score.side;
    p.broken=this.score.chord;
    p.speed = speed;
    p.strafe = 0;
    p.action = this.act;
    p.actionT = this.actT;
    p.telegraph = Math.max(telegraphT, p.telegraph * Math.exp(-6 * dt));
    p.dead = this.state === 'dead' ? this.deadT : -1;
    p.power = this.state === 'dormant' ? 0 : this.open ? 1 : 0.35 + 0.2 * this.phase;
    const dx = P.x - this.pos.x, dz = P.z - this.pos.z;
    p.aimYaw = clamp(angleDelta(this.yaw, yawTo(dx, dz)), -1.2, 1.2);
    p.aimPitch = clamp(Math.atan2(P.y + 1 - (this.pos.y + this.height * 0.8), Math.max(0.5, Math.hypot(dx, dz))), -0.8, 0.8);
    p.bank = 0;
    p.pitch = 0;
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.root.rotation.y = this.yaw;
    this.visual?.update(dt);
    this.score.pose();
    // The aperture, not the whole body, follows the armature.
    const w = this.weak;
    w.active = this.alive && this.open;
    if (w.active) w.center.copy(this.score.chest);
  }

  override dispose(): void {
    this.stop();
    this.score.dispose();
    this.hazards.clear();
    try {
      this.visual?.dispose();
    } catch { /* ignore */ }
  }
}
