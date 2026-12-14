// Enemy: one hostile creature of the Signal Dunes. Owns stats, perception, leash, poise and
// reactions, a generic windup -> active -> recovery attack runner, kinematic movement on the
// terrain, and the CreatureVisual it drives. What it actually *does* comes from its archetype's
// Brain (src/enemies/brains). No meshes, no audio: bodies come from G.visuals, effects from fx:*.

import * as THREE from 'three';
import { evaded } from '../combat/evade';
import { G } from '../core/g';
import { Actor, type HitInfo, type HitResult, type HitZone } from '../entities/actor';
import type { CreatureAction, CreaturePose, CreatureVisual } from '../core/contracts';
import type { DamageKind } from '../core/events';
import { angleDelta, clamp, clamp01 } from '../core/math';
import { raycastWorld } from '../core/physics';
import { ELITES, enemyBase, type EliteDef, type EnemyArchetype, type EnemyDef } from '../world/cast';
import { massifD, massifTopY } from '../world/height';
import { MASSIFS } from '../world/zone';
import { enemyStats, type EnemyStats, type Rank } from '../rpg/enemyStats';
import { levelDeltaMult } from '../rpg/curves';
import { POISE_DECAY } from '../rpg/combatMath';
import { galleryStair, turnGallery } from './gallery';
import { climbMarrow, marrowBlocked, marrowCover, marrowFloor, underMarrow } from './marrow';
import { MARROW_HOLD, inView, onFirstRoad, protectedRide, readingDialogue, sleepingHunt, WRECK } from './director';
import { abortToken, releaseToken, tryToken, type TokenKind } from './tokens';
import {
  ctx, enemies, fx, inBounds, inWater, inSleeper, inTownKeepOut, massifAt, massifNear, refreshCtx, rnd, rndRange, telegraph, yawTo,
} from './util';
import { brainFor } from './brains';
import { skirtWreck, wreckTravel } from './wreck';

export { enemies };

// ---------------------------------------------------------------------------------------------
// Types shared with brains
// ---------------------------------------------------------------------------------------------

export type Mode = 'idle' | 'combat' | 'return';

/** One attack: readable windup, committed active window, punishable recovery. */
export interface AttackDef {
  id: string;
  /** Seconds. Windup is never shortened below 0.45 s for heavy attacks. */
  windup: number;
  active: number;
  recover: number;
  windupAction?: CreatureAction;
  action?: CreatureAction;
  recoverAction?: CreatureAction;
  token?: TokenKind | null;
  /** Melee reach beyond both body radii, and total arc (radians). */
  range: number;
  arc: number;
  /** Circle hit area instead of an arc: radius and forward offset of its centre. */
  circle?: { r: number; off: number };
  /** Damage multiplier on stats.damage. */
  mult: number;
  kind: DamageKind;
  /** Knockback (m/s) and stagger applied to the player. */
  knockback: number;
  pStagger: number;
  /** Seconds into the active window before the strike can land. */
  hitDelay?: number;
  /** Metres travelled forward during the active window. */
  lunge?: number;
  /** Turn rate (rad/s) while tracking during the windup. */
  track?: number;
  /** Fraction of the windup after which facing locks and the ground decal appears. */
  lockAt?: number;
  /** Ground decal for area attacks. off = forward offset of the centre (circle). */
  tele?: { shape: 'circle' | 'cone' | 'line'; r: number; w?: number; arc?: number; off?: number };
  heavy?: boolean;
  /** combat:swing weapon name (audio keys off it). */
  weapon?: string;
  swingAtWindup?: boolean;
  /** Active lasts until the brain calls endActive() (charges, swoops, dives). */
  hold?: boolean;
  /** The brain resolves hits itself. */
  noHit?: boolean;
  combo?: number;
}

export type AttackEv = 'windup' | 'commit' | 'active' | 'recover' | 'end' | 'interrupt';

export interface Brain {
  init(e: Enemy): void;
  /** Local hunt obstacles shared by route choice, body motion and the attack sweep. */
  blocked?(e: Enemy, x: number, z: number): boolean;
  /** Unaware life (wander, graze, patrol, sleep under the sand...). */
  idle(e: Enemy, dt: number): void;
  /** Engaged, free to act (no attack / reaction / busy action running). */
  fight(e: Enemy, dt: number): void;
  attackTick?(e: Enemy, a: AttackDef, phase: 1 | 2 | 3, dt: number): void;
  attackEvent?(e: Enemy, a: AttackDef, ev: AttackEv): void;
  /** Return true to skip the generic 'alert' beat. */
  onAggro?(e: Enemy): boolean;
  /** Scripted arenas decide when to end pursuit after death and safe zones. */
  leftArena?(e: Enemy, dt: number): boolean;
  onHurt?(e: Enemy, hit: HitInfo, res: HitResult): void;
  modifyHit?(e: Enemy, hit: HitInfo, res: HitResult): void;
  /** Poise broke. Return true if handled (unseated, knocked out of the sky...). */
  onStagger?(e: Enemy, heavy: boolean): boolean;
  /** Whip pull. Return true if handled. */
  onWhip?(e: Enemy, puller: Actor): boolean;
  onDeath?(e: Enemy, hit: HitInfo): void;
  busyDone?(e: Enemy, id: string): void;
  /** Every frame while alive, after the state logic and before movement. */
  tick?(e: Enemy, dt: number): void;
  /** Authored grip points and hit volumes follow the visible pose, including its pitch. */
  posed?(e: Enemy): void;
  /** Riders: the mount died or vanished under them. */
  onMountLost?(e: Enemy): void;
}

export interface EnemyOpts {
  /** Base id, rare id or elite id from world/cast.ts. */
  id: string;
  level?: number;
  rare?: boolean;
  rank?: Rank;
  x: number;
  z: number;
  /** Height hint: spawns not on the terrain surface (mesa tops, the Undercroft). */
  y?: number;
  yaw?: number;
  tag?: string;
  packId?: string;
  leash?: number;
  /** World-population spawn point id (spawner bookkeeping). */
  pointId?: string;
}

// ---------------------------------------------------------------------------------------------
// Tunables
// ---------------------------------------------------------------------------------------------

export const ENEMY_TUNING = {
  corpseTime: 4,
  helpRadius: 16,
  helpRadiusHound: 26,
  /** Player further than max(aggro * k, min) for `lostTime` s: give up. */
  loseMult: 2.5,
  loseMin: 45,
  lostTime: 5,
  returnHealPerSec: 0.2,
  senseInterval: 0.2,
  behindAngle: 1.9,
  maxStepUp: 0.75, // tan(~37 deg)
};

/** Fallback body sizes [radius, height] when the visual does not report them. */
export const BODY_SIZE: Record<string, [number, number]> = {
  skitter: [0.55, 0.7], duneray: [1.3, 0.6], strider: [1.0, 2.6], jackal: [0.5, 1.0], burrower: [1.0, 1.5],
  kite: [1.2, 0.8], bonepicker: [0.45, 1.8], glassling: [0.5, 0.8], golem: [1.25, 3.2], raider: [0.45, 1.85],
  marksman: [0.45, 1.85], rider: [1.0, 2.9], warden: [0.95, 2.8], echo: [0.6, 1.3], torspawn: [0.8, 1.2],
};
const ELITE_SCALE: Record<string, number> = { old_clatter: 2.2, greyfin: 1.6, prism_tyrant: 1.4 };

const LIGHT: Record<EnemyArchetype, boolean> = {
  crawler: true, hound: true, flyer: true, humanoid: true, shooter: true, caster: true,
  burrower: false, rider: false, brute: false, charger: false,
};


const _v = new THREE.Vector3();
let nextPack = 1;

function makePose(): CreaturePose {
  return {
    speed: 0, strafe: 0, action: 'idle', actionT: 0, buried: 0, altitude: 0, bank: 0, pitch: 0,
    aimYaw: 0, aimPitch: 0, flash: 0, telegraph: 0, dead: -1, power: 0, mounted: false,
  };
}

// ---------------------------------------------------------------------------------------------
// Enemy
// ---------------------------------------------------------------------------------------------

export class Enemy extends Actor {
  kind = 'enemy';
  /** Specific id: base id, rare id (e.g. 'skitter_gilded') or elite id. */
  readonly enemyId: string;
  readonly baseId: string;
  readonly eliteId?: string;
  readonly def: EnemyDef;
  readonly elite?: EliteDef;
  readonly archetype: EnemyArchetype;
  readonly stats: EnemyStats;
  readonly rare: boolean;
  readonly isElite: boolean;
  tag?: string;
  packId: string;
  pointId?: string;
  /** Spawned by quests/scripts (never streamed out by the world population). */
  scripted = false;
  /** Killed without rewards (killTag). */
  noRewards = false;
  /** Far from the player and calm (set by the spawner): no AI, hidden. */
  sleeping = false;
  /** Created by another enemy's trick (calls for help, splits): never re-triggers it. */
  summoned = false;
  /** Set by a brain on the 'recover' event to override this attack's recovery length (s). */
  recoverOverride = NaN;

  visual: CreatureVisual | null = null;
  pose: CreaturePose;
  brain: Brain;
  /** Brain-private state. */
  bs: any = {};

  // --- awareness ---
  mode: Mode = 'idle';
  readonly home = { x: 0, z: 0 };
  leashR: number;
  aggroR: number;
  /** Multiplier on the aggro radius while buried (ambushers feel footsteps). */
  ambushMul = 0.7;
  private senseT = rnd() * 0.2;
  private lostT = 0;
  private aggroDelay = 0;
  returnT = 0;
  sinceAggro = 0;
  sincePlayerHit = 99;
  /** Target snapshot (updated every frame). */
  tdx = 0; tdz = 0; tdist = 99; tdy = 0; tyaw = 0;

  // --- movement ---
  wantX = 0;
  wantZ = 0;
  /** Desired facing; NaN = face the direction of travel. */
  faceYaw = NaN;
  turnRate = 6;
  accel = 18;
  kbX = 0;
  kbZ = 0;
  groundY = 0;
  maxStepUp = ENEMY_TUNING.maxStepUp;
  flyer = false;
  altitude = 0;
  buried = 0;
  /** Skip separation from the player (charges, dives pass through). */
  ghost = false;
  groundMode: 'terrain' | 'ray' = 'terrain';
  /** Position is driven by someone else (a rider's camel): skip integration. */
  externalMove = false;
  /** When set, the visual root goes here instead of the feet (a rider on the saddle). */
  rootOverride: THREE.Vector3 | null = null;
  /** Index into MASSIFS when living on a mesa top (confined to it), else -1. */
  mesa = -1;
  blockedT = 0;
  private yawRate = 0;
  private lastYaw = 0;
  readonly mass: number;

  // --- action / pose ---
  act: CreatureAction = 'idle';
  actT = 0;
  strafePose = 0;
  bank = 0;
  pitch = 0;
  aimYaw = 0;
  aimPitch = 0;
  power = 0;
  mounted = false;
  /** 0..1 glow outside of attack windups (casters charging, golem cores). */
  glow = 0;

  // --- busy (scripted timed action: alert, burrow, emerge, howl...) ---
  busy: string | null = null;
  busyAct: CreatureAction = 'idle';
  busyT = 0;
  busyDur = 0;

  // --- reactions ---
  reactA: CreatureAction | null = null;
  reactT = 0;
  reactDur = 0;
  poiseMeter = 0;
  exposedT = 0;

  // --- attacks ---
  atk: AttackDef | null = null;
  atkPh: 0 | 1 | 2 | 3 = 0;
  atkT = 0;
  atkHit = false;
  atkYaw = 0;
  /** Target point locked when the attack committed. */
  atkX = 0;
  atkZ = 0;
  private atkLocked = false;
  cooldown = 0;
  atkSpeed = 1;
  dmgMult = 1;
  token: TokenKind | null = null;
  tokenCool = 0;
  private tell = 0;
  seenAttack = true;
  buffT = 0;
  critChance: number;

  // --- weak point ---
  readonly weak: HitZone | null;
  weakOpen = true;
  /** A surfacing fin can remain in the lens while its buried body ignores new hits. */
  trackable = false;
  saddleOpen = true;
  lashSocket?: THREE.Vector3;
  /** Fixed ground contact worth keeping in a locked frame until impact. */
  castFocus?: THREE.Vector3;

  deadT = -1;

  constructor(o: EnemyOpts) {
    super();
    const elite = ELITES.find((e) => e.id === o.id);
    const def = enemyBase(o.id) ?? enemyBase('raider')!;
    const isRareId = def.rare.id === o.id;
    const rank: Rank = elite || o.rank === 'elite' ? 'elite' : o.rare || isRareId || o.rank === 'rare' ? 'rare' : 'normal';
    this.def = def;
    this.elite = elite;
    this.eliteId = elite?.id;
    this.baseId = def.id;
    this.archetype = def.archetype;
    this.enemyId = elite ? elite.id : rank === 'rare' ? def.rare.id : def.id;
    this.rare = rank === 'rare';
    this.isElite = rank === 'elite';
    this.rank = rank;
    const lvl = o.level ?? elite?.level ?? Math.round((def.levels[0] + def.levels[1]) / 2);
    this.stats = enemyStats(this.enemyId, lvl, rank);
    this.level = this.stats.level;
    this.name = this.stats.name;
    this.maxHp = this.hp = Math.max(1, this.stats.hp);
    this.faction = 'hostile';
    this.tag = o.tag;
    this.pointId = o.pointId;
    this.packId = o.packId ?? `pack${nextPack++}`;
    this.aggroR = this.stats.aggroRadius;
    this.leashR = o.leash ?? this.stats.leashRadius;
    if (this.isElite) {
      this.aggroR = this.eliteId === 'captain_rusk' ? 13 : 14;
      this.leashR = this.eliteId === 'captain_rusk' ? 21 : 30;
    }
    if (o.tag === WRECK) this.leashR = 23;
    if (o.pointId === 'jk_road_1') { this.aggroR = 7; this.leashR = 15; }
    this.critChance = rank === 'elite' ? 0.12 : rank === 'rare' ? 0.08 : 0;
    this.atkSpeed = rank === 'elite' ? 1.12 : rank === 'rare' ? 1.08 : 1;
    this.mass = this.isElite || !LIGHT[def.archetype] ? 0.35 : 1;

    // Body
    const sz = BODY_SIZE[def.id] ?? [0.5, 1.8];
    const sc = this.isElite ? (ELITE_SCALE[o.id] ?? 1.5) : 1;
    this.radius = sz[0] * sc;
    this.height = sz[1] * sc;
    this.pose = makePose();
    try {
      this.visual = G.visuals?.enemy(elite ? elite.id : def.id, { rare: this.rare, elite: this.isElite }) ?? null;
    } catch (err) {
      console.warn('[enemies] visual failed for', o.id, err);
      this.visual = null;
    }
    if (this.visual) {
      this.pose = this.visual.pose;
      if (this.visual.radius > 0) this.radius = this.visual.radius;
      if (this.visual.height > 0) this.height = this.visual.height;
      this.root.add(this.visual.root);
    }

    // Weak point
    this.weak = this.stats.weakMult > 1
      ? { id: this.stats.weakZone, center: new THREE.Vector3(), radius: Math.max(0.18, this.radius * 0.35), mult: this.stats.weakMult, active: true }
      : null;
    if (this.weak) this.zones.push(this.weak);

    // Placement
    this.home.x = o.x;
    this.home.z = o.z;
    this.pos.set(o.x, 0, o.z);
    this.yaw = this.lastYaw = o.yaw ?? rnd() * Math.PI * 2;
    // Placed on a mesa top (rim watchers, hold garrisons): stay on it.
    this.mesa = massifAt(o.x, o.z, 1.0);
    const th = this.surf(o.x, o.z);
    if (o.y !== undefined && Math.abs(o.y - th) > 2.5) {
      this.groundMode = 'ray';
      this.groundY = o.y;
    } else {
      this.groundY = th;
    }
    this.pos.y = this.groundY;

    this.brain = brainFor(def.archetype, this.eliteId);
    this.brain.init(this);
    this.snapGround();
    this.root.position.set(this.pos.x, this.groundY, this.pos.z);
    this.root.rotation.y = this.yaw;
    enemies.push(this);
  }

  // -------------------------------------------------------------------------------------------
  // Queries brains use
  // -------------------------------------------------------------------------------------------

  get defence(): number {
    return this.stats.defence;
  }
  get weakMult(): number {
    return this.stats.weakMult;
  }
  get isLight(): boolean {
    return this.mass >= 1;
  }
  /** Read by combat: may the whip pull this enemy (unseat / yank / bring down)? */
  get whipYankable(): boolean {
    if (!this.alive || this.buried > 0.5) return false;
    if (this.eliteId === 'mother_carrion') return this.atkPh === 2 && this.altitude <= 3.2;
    return (this.mounted && this.saddleOpen) || (this.flyer && this.altitude > 1) || this.isLight;
  }
  get inCombat(): boolean {
    return this.mode === 'combat';
  }
  /** True while the body is under the sand (untargetable). */
  get submerged(): boolean {
    return this.buried > 0.5;
  }
  get speedH(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }
  get fwdX(): number {
    return -Math.sin(this.yaw);
  }
  get fwdZ(): number {
    return -Math.cos(this.yaw);
  }
  /** Is the player within `arc` (total, radians) of our facing? */
  facingPlayer(arc: number): boolean {
    return Math.abs(angleDelta(this.yaw, this.tyaw)) < arc * 0.5;
  }

  override aimPoint(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z);
  }

  // -------------------------------------------------------------------------------------------
  // Movement intents (brains call these each frame)
  // -------------------------------------------------------------------------------------------

  /** Steer toward (x, z) at `speed`, slowing inside `arrive` metres. Returns remaining distance. */
  moveTo(x: number, z: number, speed: number, arrive = 0.6): number {
    const via = this.tag === WRECK && skirtWreck(this.pos.x, this.pos.z, x, z, this.radius);
    const dx = (via ? via.x : x) - this.pos.x, dz = (via ? via.z : z) - this.pos.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    const remaining = via ? Math.hypot(x-this.pos.x, z-this.pos.z) : d;
    if (d < 0.05) {
      this.wantX = this.wantZ = 0;
      return remaining;
    }
    const s = !via && d < arrive ? speed * (d / arrive) : speed;
    this.wantX = (dx / d) * s;
    this.wantZ = (dz / d) * s;
    return remaining;
  }

  moveDir(yaw: number, speed: number): void {
    this.wantX = -Math.sin(yaw) * speed;
    this.wantZ = -Math.cos(yaw) * speed;
  }

  stop(): void {
    this.wantX = this.wantZ = 0;
  }

  face(yaw: number, rate = 6): void {
    this.faceYaw = yaw;
    this.turnRate = rate;
  }

  facePlayer(rate = 6): void {
    this.face(this.tyaw, rate);
  }

  /** Hold a ring of `radius` around the player, drifting round it; faces the player. */
  ring(radius: number, speed: number, drift = 0.35, slot?: number): void {
    if (!this.token && !this.atk && !this.isElite) radius = Math.max(radius, 6 + (this.id % 4) * 0.55);
    const bs = this.bs;
    if (bs.ringDir === undefined) bs.ringDir = rnd() < 0.5 ? -1 : 1;
    let ang = slot ?? Math.atan2(this.pos.x - ctx.px, this.pos.z - ctx.pz);
    ang += bs.ringDir * drift;
    const tx = ctx.px + Math.sin(ang) * radius;
    const tz = ctx.pz + Math.cos(ang) * radius;
    this.moveTo(tx, tz, speed, 1.5);
    if (this.blockedT > 0) bs.ringDir = -bs.ringDir;
    this.facePlayer(5);
  }

  /** Random strolls around home. */
  wander(radius: number, speed: number, pauseMin = 2, pauseMax = 6): void {
    const bs = this.bs;
    if (bs.wx === undefined || bs.wPause === undefined) {
      bs.wx = this.home.x; bs.wz = this.home.z; bs.wPause = rndRange(0, pauseMax);
    }
    if (bs.wPause > 0) {
      bs.wPause -= G.time?.dt ?? 1 / 60;
      this.stop();
      return;
    }
    const d = this.moveTo(bs.wx, bs.wz, speed, 1.2);
    if (d < 0.8 || this.blockedT > 0) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * radius;
      bs.wx = this.home.x + Math.sin(a) * r;
      bs.wz = this.home.z + Math.cos(a) * r;
      bs.wPause = rndRange(pauseMin, pauseMax);
    }
  }

  // -------------------------------------------------------------------------------------------
  // Busy actions (alert, taunt, burrow, emerge, howl...)
  // -------------------------------------------------------------------------------------------

  startBusy(id: string, act: CreatureAction, dur: number): void {
    this.busy = id;
    this.busyAct = act;
    this.busyT = 0;
    this.busyDur = Math.max(0.05, dur);
  }

  // -------------------------------------------------------------------------------------------
  // Attacks
  // -------------------------------------------------------------------------------------------

  canAttack(): boolean {
    return this.cooldown <= 0 && !this.atk && !this.busy && !this.reactA && this.tokenCool <= 0;
  }

  /** Begin an attack. Fails if a token of its kind is not available. */
  startAttack(a: AttackDef): boolean {
    if (G.threats && !G.threats.eligible(this)) return false;
    if (a.token && !tryToken(this, a.token)) return false;
    this.seenAttack = inView(this);
    this.tell = this.tellLength(a) + (this.seenAttack ? 0 : 0.55);
    this.atk = a;
    this.atkPh = 1;
    this.atkT = 0;
    this.atkHit = false;
    this.atkLocked = false;
    this.atkYaw = this.yaw;
    this.atkX = ctx.px;
    this.atkZ = ctx.pz;
    G.threats?.start(this, a);
    if (a.swingAtWindup) this.emitSwing(a);
    this.brain.attackEvent?.(this, a, 'windup');
    return true;
  }

  windupDur(a: AttackDef): number {
    return a === this.atk ? this.tell : this.tellLength(a);
  }

  private tellLength(a: AttackDef) {
    const max = G.rpg?.maxHp ?? ctx.player?.maxHp ?? 120;
    const worst = this.stats.damage * a.mult * this.dmgMult * 1.1 * (this.critChance > 0 ? 1.5 : 1)
      * levelDeltaMult(this.level, G.rpg?.level ?? this.level);
    return Math.max(a.windup / this.atkSpeed, worst > max * 0.25 ? 1.2 : this.isElite ? 1 : 0.6);
  }

  /** End a `hold` active window (brains). */
  endActive(): void {
    if (this.atk && this.atkPh === 2) this.enterPhase(3);
  }

  /** Abort the current attack (stagger, unseat, leash). */
  interruptAttack(): void {
    const a = this.atk;
    if (!a) return;
    this.atk = null;
    this.atkPh = 0;
    this.ghost = false;
    G.threats?.end(this);
    this.brain.attackEvent?.(this, a, 'interrupt');
    releaseToken(this);
    this.cooldown = Math.max(this.cooldown, this.stats.attackCooldown * 0.5);
  }

  private enterPhase(ph: 2 | 3): void {
    const a = this.atk!;
    this.atkPh = ph;
    this.atkT = 0;
    if (ph === 2) {
      if (!this.atkLocked) this.commit(a);
      if (!a.swingAtWindup) this.emitSwing(a);
      this.brain.attackEvent?.(this, a, 'active');
    } else {
      this.ghost = false;
      this.recoverOverride = NaN;
      this.brain.attackEvent?.(this, a, 'recover');
    }
  }

  private commit(a: AttackDef): void {
    this.atkLocked = true;
    this.atkYaw = this.yaw;
    this.face(this.atkYaw, 0);
    this.atkX = ctx.px;
    this.atkZ = ctx.pz;
    const t = a.tele;
    if (t) {
      const remain = Math.max(0.25, this.windupDur(a) - this.atkT);
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      if (t.shape === 'circle') {
        const off = t.off ?? 0;
        telegraph('circle', this.pos.x + fx * off, this.pos.z + fz * off, t.r, remain);
      } else if (t.shape === 'cone') {
        telegraph('cone', this.pos.x, this.pos.z, t.r, remain, this.yaw, { arc: t.arc ?? 1.2 });
      } else {
        telegraph('line', this.pos.x, this.pos.z, t.r, remain, this.yaw, { w: t.w ?? 2 });
      }
    }
    this.brain.attackEvent?.(this, a, 'commit');
  }

  private emitSwing(a: AttackDef): void {
    G.events?.emit('combat:swing', { attacker: this, weapon: a.weapon ?? a.id, combo: a.combo ?? 0, heavy: !!a.heavy });
  }

  private endAttack(): void {
    const a = this.atk!;
    this.atk = null;
    this.atkPh = 0;
    this.cooldown = this.stats.attackCooldown * rndRange(0.75, 1.25) / this.atkSpeed;
    this.brain.attackEvent?.(this, a, 'end');
    // The brain may chain straight into another attack and keep the token.
    if (!this.atk) releaseToken(this);
  }

  private updateAttack(dt: number): void {
    const a = this.atk!;
    this.atkT += dt;
    if (this.atkPh === 1) {
      if (!this.seenAttack) this.seenAttack = inView(this);
      const dur = this.windupDur(a);
      const lockAt = a.lockAt ?? (a.tele ? 0.35 : 0.75);
      this.act = a.windupAction ?? 'windup';
      this.actT = clamp01(this.atkT / dur);
      this.pose.telegraph = this.actT;
      if (!this.atkLocked) {
        this.facePlayer(a.track ?? 5);
        if (this.atkT >= dur * lockAt) this.commit(a);
      } else this.face(this.atkYaw, 0);
      this.stop();
      this.brain.attackTick?.(this, a, 1, dt);
      if (this.atk === a && this.atkPh === 1 && this.atkT >= dur) this.enterPhase(2);
    } else if (this.atkPh === 2) {
      const dur = a.active / this.atkSpeed;
      this.act = a.action ?? 'attack';
      this.actT = a.hold ? (this.atkT % 1) : clamp01(this.atkT / dur);
      this.pose.telegraph = Math.max(0, 1 - this.atkT * 8);
      this.face(this.atkYaw, 0);
      if (a.lunge) {
        // Committed lunge: full speed at once (no acceleration ramp).
        this.moveDir(this.atkYaw, a.lunge / dur);
        this.vel.x = this.wantX;
        this.vel.z = this.wantZ;
      } else this.stop();
      if (!a.noHit && !this.atkHit && this.atkT >= (a.hitDelay ?? 0)) {
        if (this.meleeCheck(a)) this.atkHit = true;
      }
      this.brain.attackTick?.(this, a, 2, dt);
      if (this.atk === a && this.atkPh === 2 && !a.hold && this.atkT >= dur) this.enterPhase(3);
    } else {
      const dur = Number.isNaN(this.recoverOverride) ? a.recover / this.atkSpeed : this.recoverOverride;
      this.act = a.recoverAction ?? a.action ?? 'attack';
      this.actT = a.recoverAction ? clamp01(this.atkT / dur) : 1;
      this.pose.telegraph = 0;
      this.stop();
      this.brain.attackTick?.(this, a, 3, dt);
      if (this.atk === a && this.atkPh === 3 && this.atkT >= dur) this.endAttack();
    }
  }

  /** Generic melee resolution for an AttackDef (arc or circle). */
  meleeCheck(a: AttackDef): boolean {
    if (!ctx.has) return false;
    const dx = ctx.px - this.pos.x, dz = ctx.pz - this.pos.z;
    const dy = ctx.py - this.pos.y;
    if (dy > this.height + 0.6 || dy < -(ctx.pHeight + 0.6)) return false;
    if (a.circle) {
      const cx = this.pos.x - Math.sin(this.atkYaw) * a.circle.off;
      const cz = this.pos.z - Math.cos(this.atkYaw) * a.circle.off;
      const ex = ctx.px - cx, ez = ctx.pz - cz;
      const r = a.circle.r + ctx.pRadius;
      if (ex * ex + ez * ez > r * r) return false;
    } else {
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > a.range + this.radius + ctx.pRadius) return false;
      if (a.arc < Math.PI * 2 && d > 0.3) {
        const ang = Math.abs(angleDelta(this.atkYaw, yawTo(dx, dz)));
        if (ang > a.arc * 0.5 + Math.atan2(ctx.pRadius, d)) return false;
      }
    }
    if (this.tag === WRECK && wreckTravel(this.pos.x,this.pos.z,ctx.px,ctx.pz,.14) < 1) return false;
    if (this.tag === MARROW_HOLD && marrowCover(this, ctx.px, ctx.py, ctx.pz)) return false;
    // The body entered the sweep. A dodge spends this contact just as a hit
    // would. It cannot catch the player on a later frame of the same edge.
    this.hitPlayer(a.mult, a.kind, a.knockback, a.pStagger);
    return true;
  }

  /**
   * Deal damage to the player (dodge i-frames make it miss). The amount handed to
   * G.player.takeDamage is the raw enemy damage (stats.damage x mult); the Player rolls it
   * against defence (rpg.rollIncoming) itself. Without a player actor we roll and apply here.
   */
  hitPlayer(mult: number, kind: DamageKind, knockback: number, pStagger: number, dirX?: number, dirZ?: number): boolean {
    if (!ctx.has || ctx.dead || protectedRide() || (G.threats && !G.threats.eligible(this))) return false;
    if (ctx.invulnerable) {
      if (mult>0) evaded(this);
      G.player?.onProjectileDodged?.();
      return false;
    }
    let dx = dirX ?? ctx.px - this.pos.x, dz = dirZ ?? ctx.pz - this.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const m = mult * this.dmgMult;
    const amount = Math.max(1, Math.round(this.stats.damage * m));
    const crit = this.critChance > 0 && rnd() < this.critChance;
    const p = ctx.player;
    if (p) {
      _v.set(ctx.px, ctx.py + ctx.pHeight * 0.6, ctx.pz);
      p.takeDamage({ attacker: this, amount, kind, crit, point: _v.clone(), dirX: dx, dirZ: dz, knockback, stagger: pStagger });
    } else {
      const rpg = G.rpg;
      const r = rpg?.rollIncoming?.(this.stats.damage, this.level, m, crit ? 1 : 0);
      rpg?.damage?.(r ? r.amount : amount);
      if (pStagger >= 1) G.motor?.stagger?.(dx, dz, knockback, 0.5);
      else if (knockback > 0) G.motor?.impulse?.(dx * knockback, 0, dz * knockback);
    }
    hitStats.count++;
    hitStats.damage += amount;
    return true;
  }

  // -------------------------------------------------------------------------------------------
  // Awareness
  // -------------------------------------------------------------------------------------------

  /** Become engaged now (with the generic 'alert' beat unless the brain skips it). */
  aggro(help = true): void {
    if (!this.alive || this.mode === 'combat') return;
    if (!ctx.has || ctx.dead || protectedRide() || sleepingHunt(this.eliteId)) return;
    if (G.threats && !G.threats.join(this)) return;
    this.mode = 'combat';
    this.lostT = 0;
    this.sinceAggro = 0;
    G.events?.emit('actor:aggro', { actor: this });
    if (!this.brain.onAggro?.(this)) {
      if (!this.atk && !this.reactA) this.startBusy('alert', 'alert', rndRange(0.45, 0.7));
    }
    if (help) this.callForHelp();
  }

  callForHelp(): void {
    const r = this.archetype === 'hound' ? ENEMY_TUNING.helpRadiusHound : ENEMY_TUNING.helpRadius;
    for (const o of enemies) {
      if (o === this || !o.alive || o.mode !== 'idle' || o.packId !== this.packId) continue;
      const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z;
      if (dx * dx + dz * dz < r * r) o.aggroDelay = rndRange(0.12, 0.6);
    }
  }

  private canSense(): boolean {
    if (!ctx.has || ctx.dead || ctx.inTown) return false;
    if (this.tag === WRECK) {
      return ctx.pz <= 218.5 && Math.hypot(ctx.px - 8, ctx.pz - 213) < 12;
    }
    if (!this.scripted && this.level >= 3 && onFirstRoad(ctx.px, ctx.pz)) return false;
    let r = this.aggroR;
    const behind = Math.abs(angleDelta(this.yaw, this.tyaw)) > ENEMY_TUNING.behindAngle;
    if (behind && !ctx.sprinting && this.buried < 0.5) r *= 0.5;
    if (this.sinceHit < 8) r *= 2;
    if (this.buried > 0.5) r *= this.ambushMul * (ctx.sprinting ? 1.6 : 1);
    const d2 = this.tdist * this.tdist + this.tdy * this.tdy;
    return d2 < r * r;
  }

  private shouldLeash(dt: number): boolean {
    if (!ctx.has || ctx.dead || ctx.inTown || protectedRide()) return true;
    if (this.brain.leftArena) return this.brain.leftArena(this, dt);
    if (this.isElite && Math.hypot(ctx.px - this.home.x, ctx.pz - this.home.z) > this.leashR + 6) return true;
    if (!this.scripted && this.level >= 3 && onFirstRoad(ctx.px, ctx.pz) && this.sinceHit > 4) return true;
    const hx = this.pos.x - this.home.x, hz = this.pos.z - this.home.z;
    if (hx * hx + hz * hz > this.leashR * this.leashR) return true;
    const lose = Math.max(this.aggroR * ENEMY_TUNING.loseMult, ENEMY_TUNING.loseMin);
    // A patrol directly under a mesa can still be a full cliff away.
    // Keep short vaults and glides inside the normal pursuit window.
    const outOfReach = !this.flyer && !this.scripted && Math.abs(this.tdy) > Math.max(24, this.aggroR);
    if (this.tdist > lose || outOfReach) this.lostT += dt;
    else this.lostT = 0;
    return this.lostT > ENEMY_TUNING.lostTime;
  }

  /** Disengage and walk home (heals on arrival). */
  startReturn(): void {
    this.interruptAttack();
    G.wakes?.clear(this.id);
    abortToken(this);
    this.busy = null;
    this.mode = 'return';
    this.returnT = 0;
    this.lostT = 0;
  }

  // -------------------------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) return;
    if (this.sleeping && this.alive) return;
    refreshCtx();
    if (!this.alive) {
      this.updateDead(dt);
      this.writeVisual(dt);
      return;
    }
    this.cooldown -= dt;
    this.tokenCool -= dt;
    this.exposedT -= dt;
    this.blockedT -= dt;
    this.sinceAggro += dt;
    this.sincePlayerHit += dt;
    if (this.buffT > 0 && (this.buffT -= dt) <= 0) {
      this.atkSpeed = this.isElite ? 1.12 : this.rare ? 1.08 : 1;
      this.dmgMult = 1;
    }
    this.poiseMeter = Math.max(0, this.poiseMeter - POISE_DECAY * this.stats.poise * dt);

    // Target snapshot
    this.tdx = ctx.px - this.pos.x;
    this.tdz = ctx.pz - this.pos.z;
    this.tdy = ctx.py - this.pos.y;
    this.tdist = Math.sqrt(this.tdx * this.tdx + this.tdz * this.tdz);
    this.tyaw = yawTo(this.tdx, this.tdz);

    this.wantX = this.wantZ = 0;
    this.faceYaw = NaN;
    this.act = 'idle';
    this.actT = 0;
    this.pose.telegraph = this.atk ? this.pose.telegraph : 0;

    if (this.aggroDelay > 0 && (this.aggroDelay -= dt) <= 0 && this.mode === 'idle') this.aggro(false);

    if (this.reactA) this.updateReaction(dt);
    else if (this.atk) {
      if (this.mode === 'combat' && this.shouldLeash(dt) && this.atkPh !== 2) this.startReturn();
      else this.updateAttack(dt);
    } else if (this.busy) this.updateBusy(dt);
    else this.think(dt);

    this.brain.tick?.(this, dt);
    this.locomote(dt);
    this.writeVisual(dt);
  }

  private think(dt: number): void {
    if (this.mode === 'idle') {
      this.brain.idle(this, dt);
      if ((this.senseT -= dt) <= 0) {
        this.senseT = ENEMY_TUNING.senseInterval;
        if (this.canSense()) this.aggro(true);
      }
    } else if (this.mode === 'combat') {
      if (this.shouldLeash(dt)) {
        this.startReturn();
        return;
      }
      if (readingDialogue()) {
        this.faceYaw = this.tyaw;
        return;
      }
      if (this.groundMode === 'ray' && turnGallery(this)) return;
      if (this.tag === MARROW_HOLD && climbMarrow(this, ctx.px, ctx.pz)) return;
      this.brain.fight(this, dt);
    } else {
      this.returnT += dt;
      const d = this.moveTo(this.home.x, this.home.z, this.stats.run * 0.8, 1.5);
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * ENEMY_TUNING.returnHealPerSec * dt);
      if (d < 2 || this.returnT > 25 || (this.blockedT > 0 && this.returnT > 4)) {
        this.hp = this.maxHp;
        this.sinceHit = this.sincePlayerHit = 99;
        this.mode = 'idle';
        this.bs.wPause = 1;
        if (this.isElite && d >= 2) {
          this.pos.x = this.home.x; this.pos.z = this.home.z;
          this.vel.set(0, 0, 0);
          this.snapGround();
        } else if (d >= 2 && this.tag !== WRECK) {
          this.home.x = this.pos.x;
          this.home.z = this.pos.z;
        }
      }
    }
  }

  private updateBusy(dt: number): void {
    this.busyT += dt;
    this.act = this.busyAct;
    this.actT = clamp01(this.busyT / this.busyDur);
    if (this.busy === 'alert' || this.busy === 'taunt') this.facePlayer(5);
    if (this.busyT >= this.busyDur) {
      const id = this.busy!;
      this.busy = null;
      this.brain.busyDone?.(this, id);
    }
  }

  // -------------------------------------------------------------------------------------------
  // Reactions
  // -------------------------------------------------------------------------------------------

  /** Play a reaction: 'hit' flinch, 'stagger' (interrupts), 'down' (then 'getup'). */
  react(kind: CreatureAction, dur: number): void {
    if (kind !== 'hit') {
      this.interruptAttack();
      this.busy = null;
    }
    this.reactA = kind;
    this.reactT = 0;
    this.reactDur = dur;
  }

  private updateReaction(dt: number): void {
    this.reactT += dt;
    this.act = this.reactA!;
    this.actT = clamp01(this.reactT / this.reactDur);
    if (this.reactT >= this.reactDur) {
      if (this.reactA === 'down') this.react('getup', this.isElite ? 0.5 : 0.7);
      else this.reactA = null;
    }
  }

  private breakPoise(heavy: boolean): void {
    if (this.brain.onStagger?.(this, heavy)) return;
    if (heavy && !this.isElite) this.react('down', 1.3);
    else this.react('stagger', this.isElite ? 0.7 : 1.0);
  }

  protected override resolveDamage(hit: HitInfo): HitResult {
    if (this.buried > 0.5) return { dealt: 0, killed: false };
    let amt = hit.amount;
    if (this.exposedT > 0 && this.stats.exposed) amt *= this.stats.exposed.damageTaken;
    const res: HitResult = { dealt: amt, killed: false };
    if (this.weak && hit.zone !== undefined && (hit.zone === this.weak.id || hit.zone === 'weak')) res.weak = true;
    this.brain.modifyHit?.(this, hit, res);
    res.dealt = Math.max(0, Math.round(res.dealt));
    if (res.dealt <= 0 && !res.blocked) res.dealt = 0;
    return res;
  }

  protected override onDamaged(hit: HitInfo, res: HitResult): void {
    this.pose.flash = 1;
    const a = hit.attacker;
    if (a && a.faction === 'player') {
      this.sincePlayerHit = 0;
      if (hit.kind !== 'fire') G.threats?.challenge();
    }
    if (!this.alive) return;
    // Knockback
    let dx = hit.dirX ?? 0, dz = hit.dirZ ?? 0;
    if (!dx && !dz && a) {
      dx = this.pos.x - a.pos.x;
      dz = this.pos.z - a.pos.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
    }
    const kb = (hit.knockback ?? 0) * this.mass * (res.blocked ? 0.4 : 1);
    this.kbX += dx * kb;
    this.kbZ += dz * kb;
    // Aggro
    if (this.mode === 'idle') this.aggro(true);
    else if (this.mode === 'return' && this.returnT > 1.5) {
      const hx = this.pos.x - this.home.x, hz = this.pos.z - this.home.z;
      if (hx * hx + hz * hz < this.leashR * this.leashR * 0.6) this.aggro(false);
    }
    // Poise
    const st = (hit.stagger ?? 0.3) * (res.blocked ? 0.5 : 1);
    const poise = this.exposedT > 0 && this.stats.exposed ? this.stats.exposed.poise : this.stats.poise;
    this.poiseMeter += st;
    if (this.poiseMeter >= poise) {
      this.poiseMeter = 0;
      const heavy = st >= poise * 1.8 || (hit.knockback ?? 0) >= 9;
      this.breakPoise(heavy);
    } else if (!this.atk && !this.reactA && !this.busy && !res.blocked && !this.flyer && this.isLight) {
      this.react('hit', 0.22);
    }
    this.brain.onHurt?.(this, hit, res);
  }

  /**
   * Whip pull (called by combat with the puller, normally G.player). Light enemies are yanked
   * toward the puller and staggered; heavy ones only flinch. Riders are unseated; flyers come
   * down. Returns true when the pull moved / unseated / grounded the enemy.
   */
  onWhipPull(puller: Actor): boolean {
    if (!this.alive) return false;
    if (this.mode !== 'combat') this.aggro(true);
    if (this.brain.onWhip?.(this, puller)) return true;
    if (!this.isLight || this.buried > 0.5) {
      this.pose.flash = Math.max(this.pose.flash, 0.5);
      if (!this.atk && !this.reactA) this.react('hit', 0.25);
      return false;
    }
    this.yankToward(puller);
    return true;
  }

  /** Called by a G.camels Camel when it dies under this rider. */
  onMountLost(_camel?: Actor): void {
    if (this.alive) this.brain.onMountLost?.(this);
  }

  /** Snap toward `puller`, stopping just in front of them, and stagger. */
  yankToward(puller: Actor): void {
    const dx = puller.pos.x - this.pos.x, dz = puller.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const travel = Math.max(0, d - 1.4 - puller.radius - this.radius);
    const v = Math.min(45, travel * 5);
    this.kbX = (dx / d) * v;
    this.kbZ = (dz / d) * v;
    this.react('stagger', 1.0);
  }

  protected override onKilled(hit: HitInfo): void {
    this.deadT = 0;
    this.atk = null;
    this.atkPh = 0;
    this.busy = null;
    this.reactA = null;
    this.ghost = false;
    G.threats?.end(this);
    G.threats?.finishDuel(this);
    abortToken(this);
    this.tokenCool = 0;
    this.targetable = false;
    for (const weak of this.zones) weak.active = false;
    // Carry the killing blow's impulse into the death.
    let dx = hit.dirX ?? 0, dz = hit.dirZ ?? 0;
    const a = hit.attacker;
    if (!dx && !dz && a) {
      dx = this.pos.x - a.pos.x;
      dz = this.pos.z - a.pos.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
    }
    const k = Math.max(3, (hit.knockback ?? 0) * 1.3) * Math.max(0.5, this.mass);
    this.kbX += dx * k;
    this.kbZ += dz * k;
    this.vel.x = this.kbX;
    this.vel.z = this.kbZ;
    this.brain.onDeath?.(this, hit);

    // Rewards (only for kills the player made or took part in).
    let xp = 0;
    const byPlayer = !!a && (a.faction === 'player') || this.sincePlayerHit < 10;
    if (byPlayer && !this.noRewards) {
      const rpg = G.rpg;
      if (rpg && typeof rpg.onEnemyKilled === 'function') {
        const r = rpg.onEnemyKilled(this.enemyId, this.level, this.rank === 'boss' ? 'normal' : this.rank);
        xp = r?.xp ?? 0;
        const drops = r?.drops ?? [];
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          const ox = Math.sin(i * 2.4) * 0.6, oz = Math.cos(i * 2.4) * 0.6;
          if (G.pickups?.drop) G.pickups.drop(d.itemId, d.count, this.pos.x + ox, this.groundY + 0.3, this.pos.z + oz);
          else rpg.addItem?.(d.itemId, d.count);
        }
      } else xp = this.stats.xp;
    }
    G.events?.emit('actor:died', { actor: this, killer: a ?? null, xp });
  }

  private updateDead(dt: number): void {
    this.deadT += dt;
    const f = Math.exp(-(this.deadT < 0.4 ? 2.5 : 7) * dt);
    this.kbX *= f;
    this.kbZ *= f;
    this.wantX = this.wantZ = 0;
    this.vel.x = this.kbX;
    this.vel.z = this.kbZ;
    if (this.vel.x || this.vel.z) this.applyMove(this.vel.x * dt, this.vel.z * dt);
    if (this.altitude > 0) {
      this.bs.fallV = (this.bs.fallV ?? 0) + 22 * dt;
      this.altitude = Math.max(0, this.altitude - this.bs.fallV * dt);
      if (this.altitude === 0) fx('sand_burst', this.pos.x, this.groundY, this.pos.z, 1.2);
    }
    this.buried = Math.max(0, this.buried - dt * 3);
    this.snapGround(dt);
    this.act = 'die';
    this.actT = clamp01(this.deadT / 1.2);
    this.pose.telegraph = 0;
    if (this.deadT >= ENEMY_TUNING.corpseTime) this.remove = true;
  }

  // -------------------------------------------------------------------------------------------
  // Movement
  // -------------------------------------------------------------------------------------------

  private locomote(dt: number): void {
    if (this.externalMove) {
      this.yawRate = angleDelta(this.lastYaw, this.yaw) / dt;
      this.lastYaw = this.yaw;
      return;
    }
    // Accelerate toward the desired velocity.
    const dvx = this.wantX - this.vel.x, dvz = this.wantZ - this.vel.z;
    const dl = Math.sqrt(dvx * dvx + dvz * dvz);
    const md = this.accel * dt;
    if (dl > md) {
      this.vel.x += (dvx / dl) * md;
      this.vel.z += (dvz / dl) * md;
    } else {
      this.vel.x = this.wantX;
      this.vel.z = this.wantZ;
    }
    const kd = Math.exp(-5 * dt);
    this.kbX *= kd;
    this.kbZ *= kd;
    if (Math.abs(this.kbX) < 0.01) this.kbX = 0;
    if (Math.abs(this.kbZ) < 0.01) this.kbZ = 0;
    let mx = (this.vel.x + this.kbX) * dt;
    let mz = (this.vel.z + this.kbZ) * dt;

    // Soft separation from other enemies and the player.
    if (this.buried < 0.5 && !(this.flyer && this.altitude > 2)) {
      const k = Math.min(1, 10 * dt);
      for (let i = 0; i < enemies.length; i++) {
        const o = enemies[i];
        if (o === this || !o.alive || o.buried > 0.5 || (o.flyer && o.altitude > 2)) continue;
        const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z;
        const min = this.radius + o.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5 * k * (o.mass >= this.mass ? 1 : 0.4);
        mx += (dx / d) * push;
        mz += (dz / d) * push;
      }
      if (ctx.has && !this.ghost && !ctx.dead) {
        const dx = this.pos.x - ctx.px, dz = this.pos.z - ctx.pz;
        const min = this.radius + ctx.pRadius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-8 && Math.abs(this.tdy) < 2) {
          const d = Math.sqrt(d2);
          mx += (dx / d) * (min - d) * k;
          mz += (dz / d) * (min - d) * k;
        }
      }
    }
    if (mx !== 0 || mz !== 0) this.applyMove(mx, mz);
    this.snapGround(dt);

    // Facing
    let target = this.faceYaw;
    if (Number.isNaN(target)) {
      const sp = this.vel.x * this.vel.x + this.vel.z * this.vel.z;
      target = sp > 0.16 ? yawTo(this.vel.x, this.vel.z) : this.yaw;
      this.turnRate = 7;
    }
    if (this.turnRate > 0) {
      const da = angleDelta(this.yaw, target);
      const step = this.turnRate * dt;
      this.yaw += Math.abs(da) <= step ? da : Math.sign(da) * step;
    }
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.yawRate = angleDelta(this.lastYaw, this.yaw) / dt;
    this.lastYaw = this.yaw;
  }

  /** Apply a horizontal displacement with world constraints (slides along blockers). */
  applyMove(mx: number, mz: number): void {
    const x = this.pos.x, z = this.pos.z;
    if (this.canStand(x + mx, z + mz, x, z)) {
      this.pos.x = x + mx;
      this.pos.z = z + mz;
      return;
    }
    this.blockedT = 0.4;
    if (Math.abs(mx) > 1e-5 && this.canStand(x + mx, z, x, z)) {
      this.pos.x = x + mx;
      this.vel.z *= 0.5;
      this.kbZ = 0;
      return;
    }
    if (Math.abs(mz) > 1e-5 && this.canStand(x, z + mz, x, z)) {
      this.pos.z = z + mz;
      this.vel.x *= 0.5;
      this.kbX = 0;
      return;
    }
    // Stuck somewhere illegal (knocked into it, spawned on a ledge): let it walk out.
    // There is no walkable surface to leave by in midair. A missed
    // tread must never grant permission to pass through a parapet.
    if (!galleryStair(this) && !this.canStand(x, z, x, z)) {
      this.pos.x = x + mx;
      this.pos.z = z + mz;
      return;
    }
    this.vel.x = this.vel.z = 0;
    this.kbX = this.kbZ = 0;
  }

  /** Can this enemy step from (fx, fz) to (x, z)? */
  canStand(x: number, z: number, fx: number, fz: number): boolean {
    if (this.tag === WRECK && wreckTravel(fx,fz,x,z,this.radius) < 1) return false;
    if (this.brain.blocked?.(this, x, z)) return false;
    if (this.tag === MARROW_HOLD && marrowBlocked(this, x, z)) return false;
    if (!inBounds(x, z, 2)) return false;
    if (inTownKeepOut(x, z)) return false;
    if (this.groundMode === 'ray') return this.canStandRay(x, z, fx, fz);
    if (inSleeper(x, z) && !this.flyer) return false;
    if (this.flyer && this.altitude > 1.5) return !inSleeper(x, z, -10);
    if (this.mesa >= 0) {
      if (massifD(MASSIFS[this.mesa], x, z) > 0.9) return false;
    } else if (massifNear(x, z, 6.5) >= 0) return false;
    const t = G.terrain;
    if (!t) return true;
    if (!this.flyer && inWater(x,z)) return false;
    if (this.buried > 0.5 && !t.isLooseSand(x, z)) return false;
    if (this.flyer) return true;
    const h = this.surf(x, z);
    const rise = h - this.surf(fx, fz);
    if (this.tag === MARROW_HOLD && underMarrow(x, z)) return rise <= 0.42;
    if (rise > 0.02) {
      const step = Math.hypot(x - fx, z - fz);
      if (rise > this.maxStepUp * step + 0.02) return false;
    }
    return true;
  }

  /**
   * Ground height for a terrain walker. On its own mesa that is the plateau top right out to the
   * rim: the heightfield falls away under the cap mesh from d = 0.72, and an enemy following it
   * sinks out of sight inside the cliff.
   */
  surf(x: number, z: number): number {
    const t = G.terrain ? G.terrain.heightAt(x, z) : 0;
    if (this.mesa < 0) {
      const sand = t + (G.wakes?.heightAt(x, z) ?? 0);
      return this.tag === MARROW_HOLD ? marrowFloor(x, z, sand) : sand;
    }
    const m = MASSIFS[this.mesa];
    return massifD(m, x, z) < 0.97 ? Math.max(t, massifTopY(m, x, z)) : t;
  }

  private canStandRay(x: number, z: number, fx: number, fz: number): boolean {
    if (this.mesa >= 0 && massifD(MASSIFS[this.mesa], x, z) > 0.94) return false;
    if (!G.physics) return true;
    const dx = x - fx, dz = z - fz;
    const d = Math.hypot(dx, dz);
    if (d > 1e-4) {
      const h = raycastWorld(fx, this.groundY + 0.6, fz, dx / d, 0, dz / d, d + this.radius);
      if (h.hit && h.ny < 0.6) return false;
    }
    const gy = this.rayGround(x, z, this.groundY + 1.2);
    return gy > this.groundY - 2.5 && gy < this.groundY + 1.0;
  }

  private rayGround(x: number, z: number, fromY: number, depth = 8): number {
    if (!G.physics) return this.groundY;
    let h = raycastWorld(x, fromY, z, 0, -1, 0, depth);
    if (!h.hit) h = raycastWorld(x + 0.002, fromY, z + 0.002, 0, -1, 0, depth);
    return h.hit ? h.y : -Infinity;
  }

  snapGround(dt = 0): void {
    let y = this.groundY;
    let canFall = false;
    if (this.groundMode === 'ray') {
      const stair = galleryStair(this);
      // Search down to this gallery's tiles, never the arena one storey below.
      const depth = stair ? Math.max(1.4, this.groundY + 1.4 - stair.y1) : 8;
      const gy = this.rayGround(this.pos.x, this.pos.z, this.groundY + 1.2, depth);
      if (Number.isFinite(gy)) y = gy;
      canFall = !!stair;
    } else if (G.terrain) {
      y = this.surf(this.pos.x, this.pos.z);
      canFall = this.tag === MARROW_HOLD && !this.flyer;
    }
    // Follow the small treads. A knock off the high side takes time to land.
    if (canFall && dt > 0 && (this.bs.dropSpeed || this.groundY - y > .45)) {
      const speed = (this.bs.dropSpeed ?? 0) + 24 * dt;
      const falling = this.groundY - speed * dt;
      this.bs.dropSpeed = falling > y ? speed : 0;
      y = Math.max(y, falling);
    }
    this.groundY = y;
    this.pos.y = this.groundY + this.altitude;
  }

  // -------------------------------------------------------------------------------------------
  // Visual
  // -------------------------------------------------------------------------------------------

  private writeVisual(dt: number): void {
    const p = this.pose;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    p.speed = sp;
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    p.strafe = sp > 0.2 ? clamp((this.vel.x * rx + this.vel.z * rz) / sp, -1, 1) : 0;
    p.action = this.act;
    p.actionT = this.actT;
    p.buried = this.buried;
    p.altitude = this.altitude;
    if (this.flyer) {
      p.bank = clamp(-this.yawRate * 0.35, -0.8, 0.8) + this.bank;
      p.pitch = this.pitch;
    } else {
      p.bank = this.bank;
      p.pitch = this.pitch;
      if (this.alive && G.terrain && this.groundMode === 'terrain' && this.buried < 0.5) {
        const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
        const L = Math.max(0.5, this.radius);
        const hf = this.surf(this.pos.x + fx * L, this.pos.z + fz * L);
        const hb = this.surf(this.pos.x - fx * L, this.pos.z - fz * L);
        p.pitch += clamp(Math.atan2(hf - hb, 2 * L), -0.5, 0.5) * (this.archetype === 'humanoid' || this.archetype === 'shooter' ? 0.15 : 0.8);
      }
    }
    if (this.alive && this.mode === 'combat' && ctx.has) {
      this.aimYaw = clamp(angleDelta(this.yaw, this.tyaw), -1.3, 1.3);
      this.aimPitch = clamp(Math.atan2(this.tdy + ctx.pHeight * 0.6 - this.height * 0.8, Math.max(0.5, this.tdist)), -1, 1);
    } else {
      this.aimYaw *= 0.9;
      this.aimPitch *= 0.9;
    }
    p.aimYaw = this.aimYaw;
    p.aimPitch = this.aimPitch;
    if (!this.atk) p.telegraph = Math.max(this.glow, p.telegraph * 0.8);
    p.dead = this.alive ? -1 : this.deadT;
    p.power = this.isElite ? 0.7 + 0.3 * (this.mode === 'combat' ? 1 : 0) : this.rare ? 0.35 : this.power;
    p.mounted = this.mounted;
    if (this.rootOverride) this.root.position.copy(this.rootOverride);
    else this.root.position.set(this.pos.x, this.groundY, this.pos.z);
    this.root.rotation.y = this.yaw;
    this.visual?.update(dt);
    this.updateWeak();
    if (this.alive) this.brain.posed?.(this);
  }

  private updateWeak(): void {
    const w = this.weak;
    if (!w) return;
    w.active = this.alive && this.targetable && this.weakOpen && this.buried < 0.5;
    if (!w.active) return;
    if (this.visual && this.visual.point('weak', w.center)) return;
    // Fallback placement by zone name.
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const y = this.pos.y;
    switch (w.id) {
      case 'head': w.center.set(this.pos.x + fx * this.radius * 0.6, y + this.height * 0.9, this.pos.z + fz * this.radius * 0.6); break;
      case 'belly': w.center.set(this.pos.x, y + this.height * 0.2, this.pos.z); break;
      case 'maw': w.center.set(this.pos.x + fx * this.radius, y + this.height * 0.6, this.pos.z + fz * this.radius); break;
      case 'wing': w.center.set(this.pos.x - fz * this.radius * 0.7, y + this.height * 0.5, this.pos.z + fx * this.radius * 0.7); break;
      case 'flank': w.center.set(this.pos.x - fz * this.radius * 0.9, y + this.height * 0.5, this.pos.z + fx * this.radius * 0.9); break;
      default: w.center.set(this.pos.x + fx * this.radius * 0.5, y + this.height * 0.6, this.pos.z + fz * this.radius * 0.5);
    }
  }

  /** Kill outright (scripts / killTag): death animation and actor:died, no rewards. */
  forceKill(): void {
    if (!this.alive) return;
    this.noRewards = true;
    this.buried = 0;
    this.hp = 0;
    this.alive = false;
    this.onKilled({ attacker: null, amount: 0, kind: 'crush' });
  }

  /** Remove without a death (streamed out / despawned by a quest). */
  despawn(): void {
    if (this.remove) return;
    this.interruptAttack();
    G.wakes?.clear(this.id);
    abortToken(this);
    this.alive = false;
    this.remove = true;
    this.targetable = false;
  }

  override dispose(): void {
    abortToken(this);
    const i = enemies.indexOf(this);
    if (i >= 0) enemies.splice(i, 1);
    if (this.bs.dispose) this.bs.dispose();
    try {
      this.visual?.dispose();
    } catch { /* ignore */ }
  }
}

/** Running totals of damage enemies dealt (tests / debug overlay). */
export const hitStats = { count: 0, damage: 0 };
