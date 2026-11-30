// THE CANTOR, Keeper of the Fifth Voice: the Undercroft's mini-boss (level 12).
//
// A four-armed warden that conducts the Undercroft's sound. A three-phase duel on a flat arena
// floor (the dungeon hands us the arena rectangle). Every attack is telegraphed (fx:telegraph +
// pose.telegraph) with windups >= 0.6 s on big hits; every big attack ends in a punishable recovery.
//
//  Phase 1 "Overture"        baton sweep, four-hand slash, hymn ring (jump it), tempo step
//  Phase 2 "Four Hands"      + choir beam (sweeping line), metronome pillar rings, 2 Echoes
//  Phase 3 "The Fifth Voice" + crescendo (big ring around itself), chest opens while it sings,
//                            2 Echoes + a Discord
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
import { HazardField } from './hazards';
import { P, fx, hurtPlayer, rnd, rndRange, shakeAt, snapPlayer, telegraph, yawTo } from './util';

export interface ArenaRect {
  x: number; z: number; y: number;
  /** Half extents of the walkable floor. */
  hw: number; hd: number;
  /** Metronome pillars (phase 2+ ring sources). */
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
  minPhase: number;
  /** Preferred distance band to the player. */
  near: number;
  far: number;
  weight: number;
  cooldown: number;
  windupAction: CreatureAction;
  action: CreatureAction;
}

/** The Cantor's attack table (seconds, metres). Read by the HUD/tests as data. */
export const CANTOR_ATTACKS: Record<AtkId, CantorAttack> = {
  baton_sweep: { id: 'baton_sweep', windup: 0.85, active: 0.22, recover: 0.95, minWindup: 0.7, units: CANTOR.attacks.baton_sweep, kind: 'blunt', minPhase: 1, near: 0, far: 6, weight: 3, cooldown: 3, windupAction: 'windup', action: 'attack' },
  quad_slash: { id: 'quad_slash', windup: 0.8, active: 1.45, recover: 1.2, minWindup: 0.72, units: CANTOR.attacks.quad_slash, kind: 'slash', minPhase: 1, near: 0, far: 5, weight: 2.5, cooldown: 5, windupAction: 'windup', action: 'attack2' },
  hymn_ring: { id: 'hymn_ring', windup: 1.0, active: 0.3, recover: 1.0, minWindup: 0.8, units: CANTOR.attacks.hymn_ring, kind: 'shock', minPhase: 1, near: 0, far: 30, weight: 1.6, cooldown: 7, windupAction: 'cast', action: 'slam' },
  tempo_step: { id: 'tempo_step', windup: 0.75, active: 0.32, recover: 0.8, minWindup: 0.65, units: 1.0, kind: 'pierce', minPhase: 1, near: 7, far: 16, weight: 2.2, cooldown: 4, windupAction: 'windup', action: 'charge' },
  choir_beam: { id: 'choir_beam', windup: 1.05, active: 1.8, recover: 1.2, minWindup: 0.9, units: CANTOR.attacks.choir_beam, kind: 'shock', minPhase: 2, near: 4, far: 30, weight: 2, cooldown: 9, windupAction: 'aim', action: 'cast' },
  crescendo: { id: 'crescendo', windup: 1.8, active: 0.3, recover: 2.0, minWindup: 1.55, units: CANTOR.attacks.crescendo, kind: 'shock', minPhase: 3, near: 0, far: 12, weight: 2, cooldown: 11, windupAction: 'cast', action: 'slam' },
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
  beamTick: 0.25,
  beamWidth: 2.2,
  beamLength: 26,
  beamArc: 1.0,
  hymnRingR: 22,
  hymnRingSpeed: 12,
  crescendoR: 9,
  metronomeEvery: 8,
  metronomeRingR: 18,
  awakenTime: 2.8,
};

const _v = new THREE.Vector3();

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
  private beamTickT = 0;
  private cool: Record<string, number> = {};
  private gap = 1;
  private hugT = 0;
  private hopT = 0;
  private poiseMeter = 0;
  private staggerImmune = 0;
  private metronomeT = 0;
  private metronomeIdx = 0;
  private act: CreatureAction = 'idle';
  private actT = 0;
  private lastYaw = 0;
  deadT = -1;
  /** Fired once on death (the dungeon listens). */
  onDefeated: (() => void) | null = null;
  /** Telemetry for tests. */
  readonly log = { attacks: {} as Record<string, number>, staggers: 0, phases: [] as number[] };

  constructor(arena: ArenaRect, level = BOSSES.cantor.level) {
    super();
    this.arena = arena;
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
    this.yaw = this.lastYaw = 0;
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

  /** Wake and start the duel (the dungeon calls this when the player walks onto the arena floor). */
  awaken(): void {
    if (this.state !== 'dormant') return;
    this.state = 'awaken';
    this.stateT = 0;
    this.phase = 1;
    this.fightT = 0;
    this.log.phases.push(1);
    G.events?.emit('boss:phase', { phase: 1, name: 'Overture' });
    G.events?.emit('actor:aggro', { actor: this });
    G.events?.emit('ui:banner', { title: BOSSES.cantor.name, sub: BOSSES.cantor.title, kind: 'boss' });
    const a = this.arena;
    G.events?.emit('boss:cine', {
      id: 'cantor_awakens', dur: CANTOR_TUNING.awakenTime, blend: 0.6,
      x: this.pos.x + 3.6, y: this.pos.y + 1.7, z: this.pos.z - 6.2, tx: this.pos.x, ty: this.pos.y + 2.5, tz: this.pos.z, fov: 50,
    });
    void a;
  }

  /** Back to dormant (player died or left), adds cleared. The movement already reached is kept:
   *  it wakes at the health that movement began at, so a death costs a movement, not the fight. */
  reset(): void {
    if (this.state === 'dead') return;
    this.state = 'dormant';
    this.stateT = 0;
    this.hp = Math.round(this.maxHp * (CANTOR.phases[Math.max(0, this.phase - 1)]?.at ?? 1));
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
        if (this.stateT >= CANTOR_TUNING.awakenTime) this.enter('fight');
        break;
      case 'transition':
        this.act = 'taunt';
        this.actT = clamp01(this.stateT / CANTOR_TUNING.transitionTime);
        if (this.stateT >= CANTOR_TUNING.transitionTime) this.enter('fight');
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
        this.metronome(dt);
        break;
      case 'dead':
        this.deadT += dt;
        this.act = 'die';
        this.actT = clamp01(this.deadT / 2.5);
        break;
    }
    if (this.state !== 'dormant' && this.state !== 'dead' && !P.alive) {
      // The player died: the dungeon resets the fight when they respawn.
      this.atk = null;
    }
    this.open = this.state === 'stagger' || (this.atk !== null && (this.atk.id === 'choir_beam' || (this.atk.id === 'crescendo' && this.atkPh >= 1)));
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
    if (this.phase >= 2 && this.hugT > CANTOR_TUNING.hugTime && (this.cool.choir_beam ?? 0) <= 0) {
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
    let total = 0;
    const cands: CantorAttack[] = [];
    for (const k of Object.keys(CANTOR_ATTACKS) as AtkId[]) {
      const a = CANTOR_ATTACKS[k];
      if (a.minPhase > this.phase) continue;
      if ((this.cool[a.id] ?? 0) > 0) continue;
      if (d < a.near || d > a.far) continue;
      cands.push(a);
      total += a.weight;
    }
    if (!cands.length) return null;
    let r = rnd() * total;
    for (const a of cands) {
      r -= a.weight;
      if (r <= 0) return a;
    }
    return cands[cands.length - 1];
  }

  private windup(a: CantorAttack): number {
    return Math.max(a.minWindup, a.windup / CANTOR_TUNING.tempo[this.phase]);
  }

  private startAttack(a: CantorAttack): void {
    this.atk = a;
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
    const fx_ = -Math.sin(this.atkYaw), fz = -Math.cos(this.atkYaw);
    switch (a.id) {
      case 'baton_sweep': telegraph('cone', this.pos.x, this.pos.z, 5.8, left, this.atkYaw, { arc: 2.1 }); break;
      case 'quad_slash': telegraph('cone', this.pos.x, this.pos.z, 4.4, left, this.atkYaw, { arc: 1.6 }); break;
      case 'hymn_ring':
        telegraph('circle', this.pos.x, this.pos.z, 3, left);
        telegraph('circle', this.pos.x, this.pos.z, CANTOR_TUNING.hymnRingR, left + 0.4);
        break;
      case 'tempo_step': telegraph('line', this.pos.x, this.pos.z, 13, left, this.atkYaw, { w: 4.4 }); break;
      // the beam sweeps: the warning is the whole fan it will cross, not the line it starts on
      case 'choir_beam': telegraph('cone', this.pos.x, this.pos.z, CANTOR_TUNING.beamLength, left, this.atkYaw, { arc: CANTOR_TUNING.beamArc + 0.2 }); break;
      case 'crescendo': telegraph('circle', this.pos.x, this.pos.z, CANTOR_TUNING.crescendoR, left); break;
    }
  }

  /** Returns the telegraph glow 0..1. */
  private updateAttack(dt: number): number {
    const a = this.atk!;
    this.atkT += dt;
    const T = CANTOR_TUNING;
    if (this.atkPh === 1) {
      const w = this.windup(a);
      this.act = a.windupAction;
      this.actT = clamp01(this.atkT / w);
      // Track only during the first third of the windup, then commit and show where it will land.
      if (this.atkT < w * 0.34 && a.id !== 'hymn_ring' && a.id !== 'crescendo') {
        const want = yawTo(P.x - this.pos.x, P.z - this.pos.z);
        const da = angleDelta(this.atkYaw, want);
        this.atkYaw += clamp(da, -2.5 * dt, 2.5 * dt);
      } else if (!this.teleDone) this.warn(a, Math.max(0.05, w - this.atkT));
      this.yaw = this.atkYaw;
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
      this.yaw = this.atkYaw;
      this.tickActive(a, dt);
      if (this.atk === a && this.atkT >= a.active) {
        this.atkPh = 3;
        this.atkT = 0;
      }
      return 0;
    }
    this.act = a.action;
    this.actT = 1;
    if (this.atkT >= a.recover / Math.min(1.1, T.tempo[this.phase])) {
      this.atk = null;
      this.atkPh = 0;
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
        this.hazards.add({
          shape: 'circle', x: this.pos.x, z: this.pos.z, floorY: fl, r: T.crescendoR, delay: 0, life: 0,
          src: this, dmg: this.dmg(a.units), kind: 'shock', knockback: 12, stagger: 1.4, fxKind: 'explosion', fxScale: 2,
        });
        for (let i = 0; i < 2; i++) {
          this.hazards.add({
            shape: 'ring', x: this.pos.x, z: this.pos.z, floorY: fl, r: T.hymnRingR, r0: T.crescendoR, w: 0.7,
            delay: 0.55 + i * 0.8, life: (T.hymnRingR - T.crescendoR) / T.hymnRingSpeed, src: this,
            dmg: this.dmg(CANTOR.attacks.hymn_ring * 0.7), kind: 'shock', knockback: 4, stagger: 0.5, jumpable: true,
          });
        }
        shakeAt(0.7, this.pos.x, this.pos.z, 40, 0.6);
        break;
      case 'choir_beam':
        this.beamTickT = 0;
        telegraph('cone', this.pos.x, this.pos.z, T.beamLength, a.active, this.atkYaw, { arc: T.beamArc + 0.2 });
        break;
      default:
        break;
    }
  }

  private tickActive(a: CantorAttack, dt: number): void {
    const T = CANTOR_TUNING;
    switch (a.id) {
      case 'quad_slash': {
        // Four strikes, 0.36 s apart, each re-aimed a little and telegraphed one beat ahead.
        const at = [0.0, 0.36, 0.72, 1.08];
        while (this.atkStep < 4 && this.atkT >= at[this.atkStep]) {
          if (this.inCone(4.4, 1.6, this.atkYaw)) this.strike(a.units, a.kind, 3, 0.4);
          fx('slash', this.pos.x, this.arena.y + 1.8, this.pos.z, 1.1, this.atkYaw + (this.atkStep % 2 ? 0.6 : -0.6));
          this.pos.x += -Math.sin(this.atkYaw) * 0.6;
          this.pos.z += -Math.cos(this.atkYaw) * 0.6;
          this.atkStep++;
          if (this.atkStep < 4) {
            const want = yawTo(P.x - this.pos.x, P.z - this.pos.z);
            this.atkYaw += clamp(angleDelta(this.atkYaw, want), -0.35, 0.35);
            telegraph('cone', this.pos.x, this.pos.z, 4.4, 0.34, this.atkYaw, { arc: 1.6 });
          }
        }
        break;
      }
      case 'tempo_step': {
        const v = 13 / a.active;
        this.pos.x += -Math.sin(this.atkYaw) * v * dt;
        this.pos.z += -Math.cos(this.atkYaw) * v * dt;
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
        this.yaw = yaw;
        const fx_ = -Math.sin(yaw), fz = -Math.cos(yaw);
        G.events?.emit('boss:beam', {
          on: k < 1, x: this.pos.x, y: this.arena.y + this.height * 0.7, z: this.pos.z,
          tx: this.pos.x + fx_ * T.beamLength, ty: this.arena.y + 0.3, tz: this.pos.z + fz * T.beamLength, w: T.beamWidth,
        });
        this.beamTickT -= dt;
        if (this.beamTickT <= 0) {
          this.beamTickT = T.beamTick;
          const dx = P.x - this.pos.x, dz = P.z - this.pos.z;
          const along = dx * fx_ + dz * fz;
          const side = Math.abs(dx * -fz + dz * fx_);
          if (along > 0 && along < T.beamLength && side < T.beamWidth * 0.5 + P.radius && Math.abs(P.y - this.arena.y) < 3.5) {
            this.strike(a.units, 'shock', 1, 0.2);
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

  /** Phase 2+: the arena pillars ring in turn (telegraphed 1.2 s ahead). */
  private metronome(dt: number): void {
    if (this.phase < 2 || !this.arena.pillars.length) return;
    this.metronomeT -= dt;
    if (this.metronomeT > 0) return;
    const T = CANTOR_TUNING;
    this.metronomeT = T.metronomeEvery / (this.phase >= 3 ? 1.25 : 1);
    const p = this.arena.pillars[this.metronomeIdx++ % this.arena.pillars.length];
    telegraph('circle', p.x, p.z, 2.2, 1.2);
    this.hazards.add({
      shape: 'ring', x: p.x, z: p.z, floorY: this.arena.y, r: T.metronomeRingR, r0: 1.2, w: 0.6,
      delay: 1.2, life: T.metronomeRingR / 10, src: this, dmg: this.dmg(0.6), kind: 'shock',
      knockback: 3, stagger: 0.3, fxKind: 'shock', jumpable: true,
    });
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
    let amt = hit.amount;
    if (this.state === 'stagger') amt *= CANTOR_TUNING.staggerTaken;
    const res: HitResult = { dealt: Math.round(amt), killed: false };
    if (hit.zone === 'chest' || hit.zone === 'weak') res.weak = true;
    // Phase gates: a single hit cannot skip a phase.
    const next = this.phase === 1 ? CANTOR.phases[1].at : this.phase === 2 ? CANTOR.phases[2].at : 0;
    const floor = Math.ceil(this.maxHp * next) - 1;
    if (next > 0 && this.hp - res.dealt < floor) res.dealt = Math.max(0, this.hp - floor);
    return res;
  }

  protected override onDamaged(hit: HitInfo, res: HitResult): void {
    this.pose.flash = 1;
    if (!this.alive) return;
    if (this.state === 'dormant') return;
    // Phase changes.
    const f = this.hpFrac;
    const want = f <= CANTOR.phases[2].at ? 3 : f <= CANTOR.phases[1].at ? 2 : 1;
    if (want > this.phase) {
      this.phase = want;
      this.log.phases.push(want);
      this.atk = null;
      this.atkPh = 0;
      this.state = 'transition';
      this.stateT = 0;
      const ph = CANTOR.phases[want - 1];
      G.events?.emit('boss:phase', { phase: want, name: ph.name });
      shakeAt(0.5, this.pos.x, this.pos.z, 40, 0.6);
      fx('signal', this.pos.x, this.pos.y + 2, this.pos.z, 2.5);
      this.summonAdds(want);
      return;
    }
    // Poise.
    if (this.state === 'fight' && this.staggerImmune <= 0) {
      this.poiseMeter += (hit.stagger ?? 0.3) * (res.weak ? 1.5 : 1);
      if (this.poiseMeter >= this.stats.poise) {
        this.poiseMeter = 0;
        this.staggerImmune = CANTOR_TUNING.staggerImmune + CANTOR_TUNING.staggerTime;
        this.atk = null;
        this.atkPh = 0;
        this.state = 'stagger';
        this.stateT = 0;
        this.log.staggers++;
        G.events?.emit('boss:beam', { on: false, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, w: 0 });
      }
    }
  }

  private summonAdds(phase: number): void {
    const sp = G.spawner;
    if (!sp?.spawnGroup) return;
    const a = this.arena;
    const opts = { y: a.y + 1, level: this.level, tag: 'uc_cantor_adds', aggro: true, leash: 60 };
    try {
      sp.spawnGroup('echo', 2, a.x, a.z - a.hd * 0.4, 5, opts);
      if (phase >= 3) sp.spawnGroup('echo_discord', 1, a.x, a.z - a.hd * 0.5, 2, { ...opts, rank: 'rare' });
    } catch (err) {
      console.warn('[cantor] adds failed', err);
    }
  }

  protected override onKilled(hit: HitInfo): void {
    this.state = 'dead';
    this.deadT = 0;
    this.atk = null;
    this.open = false;
    this.targetable = false;
    this.weak.active = false;
    this.hazards.clear();
    G.events?.emit('boss:beam', { on: false, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, w: 0 });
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
    this.lastYaw = this.yaw;
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.root.rotation.y = this.yaw;
    // Weak point: the chest, open while it sings / staggers.
    const w = this.weak;
    w.active = this.alive && this.open;
    if (w.active && !(this.visual && this.visual.point('weak', w.center))) {
      w.center.set(this.pos.x - Math.sin(this.yaw) * 0.55, this.pos.y + this.height * 0.66, this.pos.z - Math.cos(this.yaw) * 0.55);
    }
    this.visual?.update(dt);
    void _v;
  }

  override dispose(): void {
    this.hazards.clear();
    try {
      this.visual?.dispose();
    } catch { /* ignore */ }
  }
}
