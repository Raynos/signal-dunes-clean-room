// G.singer: the great Singer, a ~90 m sand-swimming creature, and the ride on its back.
//
// Body: a head that swims a path (heading + speed in x,z; height from a spring toward a depth
// target, or ballistic during a breach) and a spine of segments laid along the head's own trail
// at fixed arc spacing (so the body slides through the same hole in the sand the head made, and
// the spacing is exact). Navigation: a planner tries a fan of turn rates over a short horizon on a
// baked clearance field (singerNav.ts) and picks the best one that stays clear.
//
// Riding loop: call (`callTo`) -> it arrives and passes alongside, surfaced -> hook (`tryHook`,
// the whip) -> dragged beside it (sand-skiing) -> climb (1.2 s haul) -> ride (stick steers, dash
// surges, slide dives, hold jump to leap off) -> lost (it dives and goes back to the Erg).
//
// No meshes. The renderer reads `segments`, `headPos`, `headDir`, `mouthOpen`, `surfaced`,
// `speed`, `song`, `bank` and the `crossings` array.

import * as THREE from 'three';
import { G } from '../core/g';
import { Actor, type HitInfo, type HitResult } from '../entities/actor';
import type { SingerSegment } from '../core/contracts';
import { SingerNav } from './singerNav';
import { groundYBelow, raycastWorld } from '../core/physics';
import { haptic } from '../core/input';
import { angleDelta, clamp, clamp01, damp, lerp, mulberry32, smoothstep, type Rng } from '../core/math';
import { PLAY_HALF, POI, BIOMES } from '../world/zone';
import { vaultSinger } from './singerLeap';
import { SingerUnderpass } from './singerUnderpass';
import { breachKick } from './singerBreach';
import { singerFooting } from './singerFrame';

const DEG = Math.PI / 180;
const FINALE_LEAD = 62;
const FINALE_RUNOUT = 52;
const FINALE_CLEARANCE = 8;
const FINALE_SAND_CLEARANCE = 7;
const FINALE_OFFSETS = [15, 13.5, 16.5];
const DEFAULT_BOSS_LEASH = 170;
const FINALE_LEASH_ROOM = 80;

export const SINGER_TUNING = {
  // --- body ------------------------------------------------------------------------------------
  segments: 28,
  length: 90,
  radius: 4.5,
  headRadius: 3.9,
  tailRadius: 1.0,
  trailStep: 0.75,
  // --- wild ------------------------------------------------------------------------------------
  wildSpeed: 9,
  wildTurnDeg: 16,
  wildAccel: 2,
  ergCenter: { x: BIOMES.erg.x, z: BIOMES.erg.z },
  ergLeash: 116,
  /** Seconds between wild breaches. */
  breachMin: 40,
  breachMax: 70,
  /** Head centre height above the ground at a wild breach apex (m). */
  breachApex: 24,
  breachSpeed: 14,
  /** Gravity on the breach arc (lighter than real: it reads huge and slow). */
  breachGravity: 7.5,
  /** How fast the launch speed builds at the start of a breach (m/s^2). */
  breachKickAccel: 30,
  /** Cruise depth of the head centre, in head radii below the surface (deep .. shallow, porpoising). */
  cruiseDeep: 1.8,
  cruiseShallow: 0.75,
  porpoisePeriod: 17,
  /** Head centre above the surface when surfaced, in head radii (its back rides out of the sand). */
  surfaceLift: 0.3,
  diveDepth: 2.3,
  ySpringW: 1.35,
  /** Limits on the depth spring: vertical acceleration (m/s^2) and climb slope (vy / speed). */
  yAccelMax: 10,
  climbSlopeMax: 0.85,
  lookAhead1: 10,
  lookAhead2: 22,
  // --- planner -----------------------------------------------------------------------------------
  planHorizon: 4,
  planMinDist: 45,
  planSteps: 8,
  /** Required clearance (m) from blocked cells along the planned path. */
  safeClear: 11,
  brakeSpeed: 5,
  turnResponse: 1.6,
  // --- call / pass -------------------------------------------------------------------------------
  callArriveMin: 12,
  callArriveMax: 20,
  callSpeedMax: 22,
  /** Pass line offset from the call point (it comes by alongside, not over you). */
  passOffset: 15,
  passSpeed: 7.5,
  passLead: 45,
  passLen: 150,
  passes: 3,
  // --- hook / climb / ride -------------------------------------------------------------------------
  whipRange: 14,
  hookSegMin: 3,
  hookSegMax: 15,
  hookTime: 1.4,
  yankTime: 0.35,
  climbTime: 1.2,
  riderSeg: 3,
  skiSide: 2.2,
  rideSpeed: 16,
  surgeSpeed: 24,
  bankSpeed: 10,
  rideAccel: 3.2,
  surgeAccel: 6.5,
  rideTurnDeg: 27,
  rideTurnSlowDeg: 46,
  staminaDrain: 0.2,
  staminaRegen: 0.11,
  staminaResume: 0.25,
  diveTime: 1.6,
  diveCooldown: 3,
  diveInvuln: 1.5,
  /** Head apex above ground on the launch out of a dive. */
  diveLaunch: 11,
  leapHold: 0.5,
  leapUp: 11,
  leapSide: 6,
  leapKeep: 0.55,
  rideBreachMin: 22,
  rideBreachMax: 36,
  /** Rider feet apex above the ground on a ridden breach (m). */
  rideBreachRiderApex: 14,
  roadBreachLook: 30,
  bankK: 0.06,
  maxBank: 0.42,
  /** A hit on the rider worth this fraction of max hp throws them off (unless ducked). */
  throwHitFrac: 0.35,
  // --- plough / ram / player --------------------------------------------------------------------------
  ploughExtra: 1.6,
  ploughDamage: 420,
  ploughKnock: 22,
  ploughCooldown: 1.2,
  ploughSegs: 6,
  playerHitFrac: 0.3,
  ramCooldown: 1.2,
  ramMinSpeed: 6,
  // --- feel --------------------------------------------------------------------------------------------
  fxThrottle: 0.45,
  fovSurge: 9,
  shakeSurge: 0.25,
  shakeSlam: 0.9,
  shakeBreachNear: 0.5,
  /** Camera framing while on it (CameraRig.follow / roll, when the rig has them). */
  // The travelling lens sits just beyond the second trailing plate.
  // Keep the rider and the next lip in sight as the saddle rises.
  camDist: 8.1,
  camHeight: 1.66,
  /** Camera roll per radian of body bank: the horizon tilts in a turn. */
  camRollK: 0.6,
  /** Hold interact in loose sand to plant the Caller when it is needed (the finale), else HUD only. */
  callerOnHold: false,
};

export type SingerMode = 'wild' | 'scripted' | 'called' | 'hooked' | 'climb' | 'riding' | 'lost' | 'boss';
type FinaleLine = { x: number; z: number; dx: number; dz: number; yaw: number };
type DepthGoal = 'cruise' | 'surface' | 'dive' | 'deep';

const MAX_CROSS = 8;
const TRAIL_CAP = 512;

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _hits: Actor[] = [];

export class Singer extends Actor {
  kind = 'singer';
  readonly tuning = SINGER_TUNING;

  // --- renderer-facing state -----------------------------------------------------------------------
  /** Spine, head first. pos = centre of the body tube; dir = unit tangent toward the head. */
  readonly segments: SingerSegment[] = [];
  readonly headPos = new THREE.Vector3();
  /** Unit 3D heading of the head (pitches up in a breach). */
  readonly headDir = new THREE.Vector3(0, 0, -1);
  mouthOpen = 0;
  /** 0..1: how much of the body is above the sand. */
  surfaced = 0;
  /** Horizontal speed, m/s. */
  speed = 0;
  /** 0..1 resonant call (audio + glow). */
  song = 0;
  /** Roll of the whole body, radians; positive leans left (into a left turn). */
  bank = 0;
  /**
   * Where the body crosses the sand surface this frame: `crossingCount` entries of 5 floats
   * [x, y, z, strength 0..~2, type] where type +1 = body rising out of the sand, -1 = going in.
   */
  readonly crossings = new Float32Array(MAX_CROSS * 5);
  crossingCount = 0;

  // --- gameplay state --------------------------------------------------------------------------------
  mode: SingerMode = 'wild';
  /** Hooks allowed (the boss fight can lock / unlock this). */
  rideable = true;
  /** Has the player ever ridden it. Saved. */
  tamed = false;
  /** 0..1 surge stamina while ridden. */
  stamina = 1;
  surging = false;
  /** The rider is ducked under the sand in a dive and cannot be hit. */
  riderInvulnerable = false;
  riderDucked = false;
  /** Speed at the last ram, for the boss fight's damage number. */
  lastRamSpeed = 0;
  yawRate = 0;
  heading = 0;
  readonly nav: SingerNav;

  // --- internals ---------------------------------------------------------------------------------------
  private suspended = false;
  private vy = 0;
  private ballistic = false;
  private depthGoal: DepthGoal = 'cruise';
  private targetSpeed = 9;
  private desiredYaw = 0;
  private hasDesire = false;
  private planK = 0;
  private braking = false;
  private t = 0;
  private rng: Rng = mulberry32(0x51a6e2);
  private readonly wp = { x: 0, z: 0 };
  private wpT = 0;
  private breachT = 50;
  private leash: { x: number; z: number; r: number } | null = null;
  private readonly trailX = new Float32Array(TRAIL_CAP);
  private readonly trailY = new Float32Array(TRAIL_CAP);
  private readonly trailZ = new Float32Array(TRAIL_CAP);
  private trailHead = 0;
  private trailCount = 0;
  private readonly segGround = new Float32Array(64);
  private segLen = 0;
  // call / pass
  private readonly callPt = { x: 0, z: 0 };
  private readonly passDir = { x: 0, z: -1 };
  private passSide = 1;
  private passPhase: 'approach' | 'pass' | 'turn' = 'approach';
  private passCount = 0;
  private cradle: 'dive' | 'run' | null = null;
  private finalePass: { line: FinaleLine; running: boolean } | null = null;
  private surveyedCall: { x: number; z: number; line: FinaleLine | null } | null = null;
  private modeT = 0;
  // scripted breach
  private readonly scriptPt = { x: 0, z: 0 };
  private scriptBreached = false;
  // hook / climb / ride
  private hookSeg = 6;
  private hookSide = 1;
  private readonly hookFrom = new THREE.Vector3();
  private readonly climbFrom = new THREE.Vector3();
  private climbSeconds = SINGER_TUNING.climbTime;
  private diveT = 0;
  private diveCd = 0;
  private rideBreachT = 30;
  private surgeHeld = false;
  private winded = false;
  private riderAirMax = 0;
  private riderAir = false;
  private songT = 0;
  private mouthKick = 0;
  // feel / fx
  private headWasUp = false;
  private fxT = 0;
  private breachEvT = 0;
  private ramCd = 0;
  private playerHitCd = 0;
  private readonly ploughCd = new Map<number, number>();
  private prompt: string | null = null;
  private readonly offs: (() => void)[] = [];
  private readonly underpass = new SingerUnderpass(SINGER_TUNING.segments);
  private apexWatch = false;
  private breachApexH = 20;
  private breachKick = 0;
  private roadLeapCd = 0;

  constructor(nav = new SingerNav()) {
    super();
    this.nav = nav;
    this.faction = 'neutral';
    this.targetable = false;
    this.name = 'The Singer';
    this.hp = this.maxHp = 1e9;
    this.radius = SINGER_TUNING.headRadius;
    this.height = SINGER_TUNING.headRadius * 2;
    const T = SINGER_TUNING;
    this.segLen = T.length / (T.segments - 1);
    for (let i = 0; i < T.segments; i++) {
      this.segments.push({ pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), radius: radiusAt(i / (T.segments - 1)) });
    }
    if (G.terrain && !this.nav.built) this.nav.build();
    // Start somewhere in the Erg, submerged, heading round the circuit.
    this.pickWaypoint(true);
    const sx = T.ergCenter.x - 30, sz = T.ergCenter.z + 20;
    this.placeHead(sx, sz, Math.atan2(-(this.wp.x - sx), -(this.wp.z - sz)), true);
    this.breachT = 18 + this.rng() * 20; // the first breach comes early: it is the zone's signature
    const ev = G.events;
    if (ev) {
      this.offs.push(ev.on('story:cue', (p) => { if (!this.suspended) this.onCue(p.id, p.arg); }));
      this.offs.push(ev.on('combat:hit', (p) => { if (!this.suspended) this.onPlayerHit(p); }));
      this.offs.push(ev.on('player:died', () => { if (!this.suspended) this.releasePlayer('died'); }));
    }
    G.actors?.add(this);
  }

  // =====================================================================================================
  // Public API
  // =====================================================================================================

  /** True while the player is hooked to, climbing or riding the Singer. */
  get hasPlayer(): boolean {
    return this.mode === 'hooked' || this.mode === 'climb' || this.mode === 'riding';
  }

  get riding(): boolean {
    return this.mode === 'riding';
  }

  /** A short reserve is usable right up to exhaustion. Only after
   * draining the last drop does the quarter-tank restart apply. */
  get surgeRecovery(): number {
    const t=SINGER_TUNING;
    return this.winded ? Math.max(0,t.staminaResume-this.stamina)/t.staminaRegen : 0;
  }
  get diveRecovery(): number { return this.diveCd; }
  /** A timer can finish in the air. Both inputs need sand again. */
  get canDrive(): boolean { return this.riding && !this.diveT && !this.ballistic; }

  // The first Caller has a known broadside. The approach can guide
  // an idle camera to the catch even when the player faces the disc.
  get cradleShoulder() {
    if (this.mode !== 'called' || this.cradle !== 'run') return;
    return this.segments[SINGER_TUNING.hookSegMin].pos;
  }

  get towSegment() { return this.hookSeg; }
  get towSide() { return this.hookSide; }
  get climbProgress() {
    return this.riding?1:this.mode==='climb'?clamp01(this.modeT/this.climbSeconds):0;
  }

  get callerSpot(): Readonly<{ x: number; z: number }> | null {
    return this.mode === 'called' || this.mode === 'boss' ? this.callPt : null;
  }

  canCallAt(x: number, z: number): boolean {
    return !!this.finaleLineAt(x, z);
  }

  /** Framing only. Look along the pass the Caller would actually receive. */
  previewPass(x: number, z: number): Readonly<FinaleLine> | null {
    return this.finaleLineAt(x, z);
  }

  private finaleLineAt(x: number, z: number): FinaleLine | null {
    if (!this.nav.built || !G.terrain?.isLooseSand(x, z) || this.nav.sandClear(x, z) < FINALE_SAND_CLEARANCE) return null;
    const last = this.surveyedCall;
    if (last && Math.hypot(last.x - x, last.z - z) < 0.35) return last.line;
    let line: FinaleLine | null = null, best = -Infinity;
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16, dx = Math.sin(a), dz = Math.cos(a);
      for (const offset of FINALE_OFFSETS) for (const side of [-1, 1]) {
        const ox = x - dz * offset * side, oz = z + dx * offset * side;
        let clear = Infinity;
        for (let d = -FINALE_LEAD; d <= FINALE_RUNOUT; d += 2) {
          clear = Math.min(clear, this.clearFor('boss', ox + dx * d, oz + dz * d));
          if (clear < FINALE_CLEARANCE) break;
        }
        if (clear < FINALE_CLEARANCE) continue;
        const score = Math.min(clear, 22) - dz * 3 - Math.abs(offset - SINGER_TUNING.passOffset) * .4;
        if (score <= best) continue;
        best = score;
        line = { x: ox, z: oz, dx, dz, yaw: Math.atan2(-dx, -dz) };
      }
    }
    this.surveyedCall = { x, z, line };
    return line;
  }

  private get firstFinaleCall(): boolean {
    return !!G.story?.has?.('sleeper_awake') && !G.story?.has?.('sleeper_defeated') && !G.story?.has?.('boss_active');
  }

  /** Call it to a point in loose sand (the Caller). It arrives in ~12-20 s and passes alongside. */
  callTo(x: number, z: number, opts?: { boss?: boolean }): boolean {
    if (this.hasPlayer) return false;
    if (!this.nav.built && G.terrain) this.nav.build();
    const T = SINGER_TUNING;
    this.callPt.x = x;
    this.callPt.z = z;
    this.finalePass = null;
    if (opts?.boss) {
      const line = this.finaleLineAt(x, z);
      if (line) {
        this.cradle = null;
        this.finalePass = { line, running: false };
        this.mode = 'boss';
        this.modeT = this.passCount = 0;
        this.songT = Math.max(this.songT, 3);
        G.events?.emit('singer:hook', { phase: 'call' });
        return true;
      }
    }
    // Chapter V asks for a stationary catch anywhere in the bowl. The
    // roaming planner steers away from the road just north of the stones
    // and can miss every pass. Surface on the east side, facing the Erg.
    const bowl = POI.singers_cradle;
    this.cradle = !opts?.boss && !this.leash && Math.hypot(x-bowl.x,z-bowl.z) < 6 ? 'dive' : null;
    if (this.cradle) {
      this.mode = 'called';
      this.modeT = this.passCount = 0;
      this.songT = Math.max(this.songT, 3);
      G.events?.emit('singer:hook', { phase: 'call' });
      return true;
    }
    // Pick the pass direction with the most room along it, preferring the way it is already facing.
    const hx = this.headPos.x, hz = this.headPos.z;
    let inX = x - hx, inZ = z - hz;
    const il = Math.hypot(inX, inZ) || 1;
    inX /= il;
    inZ /= il;
    let bestScore = -Infinity;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const dx = Math.sin(a), dz = Math.cos(a);
      for (const side of [1, -1]) {
        const ox = x + -dz * T.passOffset * side, oz = z + dx * T.passOffset * side;
        let minC = Infinity;
        for (let s = -T.passLead - 40; s <= T.passLen; s += 10) minC = Math.min(minC, this.clearRide(ox + dx * s, oz + dz * s, true));
        const score = Math.min(minC, 40) + (dx * inX + dz * inZ) * 6;
        if (score > bestScore) {
          bestScore = score;
          this.passDir.x = dx;
          this.passDir.z = dz;
          this.passSide = side;
        }
      }
    }
    // Start point: back along the pass line, far enough to take 12-20 s.
    const tArrive = lerp(T.callArriveMin, T.callArriveMax, 0.5);
    // Unless the player is watching it, it comes in from out of sight along the pass line, timed
    // to be alongside the call point in ~tArrive seconds.
    if (!this.playerSees(hx, hz, 140)) {
      for (const back of [175, 150, 125, 100, 80]) {
        const sx = x - this.passDir.x * back + -this.passDir.z * T.passOffset * this.passSide;
        const sz = z - this.passDir.z * back + this.passDir.x * T.passOffset * this.passSide;
        if (this.clearFor('called', sx, sz) < T.safeClear) continue;
        this.placeHead(sx, sz, Math.atan2(-this.passDir.x, -this.passDir.z), true);
        break;
      }
    }
    this.mode = opts?.boss ? 'boss' : 'called';
    this.modeT = 0;
    // Already right there: it sinks and swings out first, so the arrival still reads as an answer.
    this.passPhase = Math.hypot(this.headPos.x - x, this.headPos.z - z) < 90 ? 'turn' : 'approach';
    this.passCount = 0;
    const d2 = Math.hypot(this.headPos.x - x, this.headPos.z - z);
    const passT = T.passLead / T.passSpeed;
    this.targetSpeed = clamp((d2 - T.passLead) / Math.max(4, tArrive - passT), T.wildSpeed, T.callSpeedMax);
    this.speed = Math.max(this.speed, this.targetSpeed * 0.8);
    this.songT = Math.max(this.songT, 3);
    G.events?.emit('singer:hook', { phase: 'call' });
    return true;
  }

  /** Plant the Caller at the player's feet (inventory / HUD). */
  useCaller(): boolean {
    const m = G.motor;
    if (!m || G.dungeon?.inside || !this.callerAllowed() || !this.onCallingSand(m.pos)) return false;
    if (this.firstFinaleCall && !this.canCallAt(m.pos.x, m.pos.z)) {
      G.events?.emit('ui:toast', { text: 'The Sink rim is too tight. Follow the compass to open sand before planting the Caller.', kind: 'warn' });
      return false;
    }
    return this.callTo(m.pos.x, m.pos.z, { boss: !!G.story?.has?.('boss_active') || this.firstFinaleCall });
  }

  /** True when holding interact here should plant the Caller (camels then leave the hold alone). */
  callerUsableHere(): boolean {
    const m = G.motor;
    if (!m || this.hasPlayer || this.mode === 'called' || G.dungeon?.inside) return false;
    if (this.mode === 'boss') {
      const localPass = this.finalePass && Math.hypot(m.pos.x - this.callPt.x, m.pos.z - this.callPt.z) < 35;
      if (localPass || Math.hypot(m.pos.x - this.headPos.x, m.pos.z - this.headPos.z) < 45) return false;
      if (!this.canCallAt(m.pos.x, m.pos.z)) return false;
    }
    if (!SINGER_TUNING.callerOnHold && !G.story?.has?.('sleeper_awake') && !this.undertowRecall) return false;
    if (this.firstFinaleCall && !this.canCallAt(m.pos.x, m.pos.z)) return false;
    return this.callerAllowed() && this.onCallingSand(m.pos);
  }

  // The last frame of the grapple can precede the shoulder support flag.
  // A loose patch 30 m below the rib would steal Swap on touch. Allow room
  // for the wake and a step up the bank, never an overhead platform.
  private onCallingSand(p: THREE.Vector3): boolean {
    const t = G.terrain;
    return !G.uzur?.onBoard && !!t?.isLooseSand(p.x, p.z) && Math.abs(p.y - t.heightAt(p.x, p.z)) <= 2;
  }

  private get undertowRecall(): boolean {
    const step = G.quests?.currentStep?.('main_05_undertow')?.id;
    return step === 'hook' || step === 'ride';
  }

  private callerAllowed(): boolean {
    const s = G.story;
    const unlocked = !s || s.has('unlock:singer_call') || s.has('sleeper_awake') || this.undertowRecall;
    return unlocked && this.hasItem('singer_caller');
  }

  private hasItem(id: string): boolean {
    const r = G.rpg;
    if (r && typeof r.countItem === 'function') return r.countItem(id) > 0;
    if (r && typeof r.hasItem === 'function') return !!r.hasItem(id);
    return true; // no inventory system: do not gate
  }

  /**
   * The whip was cracked at it (combat calls this on `alt`). Returns 'hooked' when it caught, or
   * why not: 'out_of_range' | 'submerged' | 'no_hook' | 'busy' | 'not_rideable'.
   */
  tryHook(playerPos: { x: number; y: number; z: number }): 'hooked' | 'out_of_range' | 'submerged' | 'no_hook' | 'busy' | 'not_rideable' {
    if (this.hasPlayer) return 'busy';
    if (!this.rideable) return 'not_rideable';
    if (!this.hasItem('singer_hook')) return 'no_hook';
    const k = this.hookCandidate(playerPos.x, playerPos.y, playerPos.z);
    if (k === -2) return 'submerged';
    if (k < 0) return 'out_of_range';
    const m = G.motor;
    if (!m) return 'busy';
    if (G.camels?.riding) G.camels.dismount('none');
    this.cradle = null;
    this.finalePass = null;
    this.hookSeg = k;
    const seg = this.segments[k];
    // Which flank is the player on?
    const rx = Math.cos(this.segYaw(k)), rz = -Math.sin(this.segYaw(k));
    this.hookSide = (playerPos.x - seg.pos.x) * rx + (playerPos.z - seg.pos.z) * rz >= 0 ? 1 : -1;
    this.hookFrom.set(playerPos.x, playerPos.y, playerPos.z);
    m.setExternal(true);
    this.mode = 'hooked';
    this.modeT = 0;
    this.targetSpeed = SINGER_TUNING.passSpeed;
    this.depthGoal = 'surface';
    G.cam?.setMode('mount');
    G.cam?.shake(0.35, 0.3);
    haptic('medium');
    G.events?.emit('singer:hook', { phase: 'hooked' });
    return 'hooked';
  }

  /** Make it come up close by (scripts: the spire lighting, the "Singer Surfaces" happening). */
  breachNear(x: number, z: number, keep = 0): void {
    if (this.hasPlayer) return;
    if (!this.nav.built && G.terrain) this.nav.build();
    const T = SINGER_TUNING;
    // Approach from a clear direction, 70 m out, submerged.
    let best = -Infinity, bx = x, bz = z, byaw = 0;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const dx = Math.sin(a), dz = Math.cos(a);
      let minC = Infinity;
      for (let s = -75; s <= 40; s += 8) minC = Math.min(minC, this.nav.sandClear(x + dx * s, z + dz * s));
      if (minC > best) {
        best = minC;
        bx = x - dx * 75;
        bz = z - dz * 75;
        byaw = Math.atan2(-dx, -dz);
      }
    }
    const d = Math.hypot(this.headPos.x - x, this.headPos.z - z);
    if (d > 110 && !this.playerSees(this.headPos.x, this.headPos.z, 120)) this.placeHead(bx, bz, byaw, true);
    this.scriptPt.x = x;
    this.scriptPt.z = z;
    this.scriptBreached = false;
    this.mode = 'scripted';
    this.modeT = keep;
    this.targetSpeed = T.breachSpeed;
  }

  /** Boss fight: bring it to x,z, rideable, and keep it around (repeat passes). */
  summonForBoss(x: number, z: number, landing?: { x: number; z: number }): void {
    this.rideable = true;
    const player = landing ?? G.motor?.pos;
    const rider = this.hasPlayer ? this.headPos : player;
    const distance = rider ? Math.hypot(x - rider.x, z - rider.z) : 0;
    const leash = this.leash;
    const room = leash ? leash.r - Math.max(Math.hypot(x - leash.x, z - leash.z),
      rider ? Math.hypot(rider.x - leash.x, rider.z - leash.z) : 0) : -Infinity;
    if (room < FINALE_LEASH_ROOM) {
      if (rider && distance > DEFAULT_BOSS_LEASH - FINALE_LEASH_ROOM) {
        this.setLeash({ x: (x + rider.x) * 0.5, z: (z + rider.z) * 0.5 }, distance * 0.5 + 95);
      } else this.setLeash({ x, z }, DEFAULT_BOSS_LEASH);
    }
    if (this.hasPlayer) return;
    const line = this.finalePass?.line;
    if (player && line && Math.hypot(player.x - this.callPt.x, player.z - this.callPt.z) < 17) {
      const side = Math.abs((player.x - line.x) * line.dz - (player.z - line.z) * line.dx);
      if (side >= 10 && side <= 16.5) return;
    }
    const target = player && this.canCallAt(player.x, player.z) ? player : { x, z };
    this.callTo(target.x, target.z, { boss: true });
  }

  /** Let it out of the Erg (finale): a circle it may roam in, any open sand. null = back to the Erg. */
  setLeash(center: { x: number; z: number } | null, radius = 150): void {
    this.leash = center ? { x: center.x, z: center.z, r: radius } : null;
    this.surveyedCall = null;
  }

  /**
   * Boss hook: true if the head (or the front of the body) slammed into the sphere at `pos` this
   * frame. On a ram it recoils and `lastRamSpeed` holds the impact speed.
   */
  ramTarget(pos: { x: number; y: number; z: number }, radius: number): boolean {
    const T = SINGER_TUNING;
    if (this.ramCd > 0 || this.speed < T.ramMinSpeed) return false;
    for (let k = 0; k < 3; k++) {
      const s = this.segments[k];
      const d = Math.hypot(s.pos.x - pos.x, s.pos.y - pos.y, s.pos.z - pos.z);
      if (d > radius + s.radius) continue;
      this.ramCd = T.ramCooldown;
      this.lastRamSpeed = this.speed;
      this.speed *= 0.45;
      this.mouthKick = 1;
      G.events?.emit('fx:spawn', { kind: 'shock', x: s.pos.x, y: s.pos.y, z: s.pos.z, scale: 2 });
      if (this.hasPlayer) {
        G.cam?.shake(0.8, 0.5);
        haptic('heavy');
      }
      return true;
    }
    return false;
  }

  /** Throw the player off / end the ride. 'leap' = jump off on purpose, 'thrown' = flung. */
  dismiss(how: 'leap' | 'thrown' | 'drop' = 'leap'): void {
    if (!this.hasPlayer) {
      if (this.mode === 'called' || this.mode === 'boss' || this.mode === 'scripted') this.goLost();
      return;
    }
    this.endRide(how);
  }

  /** Something else takes the player (a camel, death, a cutscene): let go quietly. */
  releasePlayer(_reason?: string): void {
    if (!this.hasPlayer) return;
    this.endRide('none');
  }

  // =====================================================================================================
  // Frame
  // =====================================================================================================

  update(dt: number): void {
    if (this.suspended || !(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    if (!this.nav.built && G.terrain) this.nav.build();
    this.t += dt;
    this.modeT += dt;
    if (this.ramCd > 0) this.ramCd -= dt;
    // The Singer recovers even if the rider vaults off into a climb.
    if (this.diveCd > 0) this.diveCd = Math.max(0, this.diveCd - dt);
    if (this.playerHitCd > 0) this.playerHitCd -= dt;
    if (this.fxT > 0) this.fxT -= dt;
    if (this.breachEvT > 0) this.breachEvT -= dt;

    this.think(dt);
    this.steer(dt);
    this.moveHead(dt);
    this.pushTrail();
    this.layoutSegments(dt);
    this.scanSurface();
    this.riderUpdate(dt);
    if (this.hasPlayer) this.camFrame(true);
    this.plough(dt);
    this.cosmetics(dt);
    this.updatePrompt();
    const ter = G.terrain;
    this.pos.set(this.headPos.x, ter ? ter.heightAt(this.headPos.x, this.headPos.z) : 0, this.headPos.z);
    this.yaw = this.heading;
    this.vel.set(-Math.sin(this.heading) * this.speed, this.vy, -Math.cos(this.heading) * this.speed);
    if (!Number.isFinite(this.headPos.x + this.headPos.y + this.headPos.z + this.speed + this.heading)) {
      console.warn('[singer] NaN, resetting');
      this.vy = 0;
      this.speed = SINGER_TUNING.wildSpeed;
      this.yawRate = 0;
      this.mode = 'wild';
      this.placeHead(SINGER_TUNING.ergCenter.x, SINGER_TUNING.ergCenter.z, 0, true);
    }
  }

  // --- behaviour: fills desiredYaw / targetSpeed / depthGoal ------------------------------------------

  private think(dt: number) {
    const T = SINGER_TUNING;
    const hx = this.headPos.x, hz = this.headPos.z;
    this.hasDesire = true;
    switch (this.mode) {
      case 'wild': {
        this.targetSpeed = this.ballistic ? T.breachSpeed : T.wildSpeed;
        const outside = this.clearFor('wild', hx, hz) < 0;
        if (outside) {
          // Back toward the home range (under roads if it must).
          const c = this.leash ?? { x: T.ergCenter.x, z: T.ergCenter.z };
          this.desiredYaw = Math.atan2(-(c.x - hx), -(c.z - hz));
          this.depthGoal = 'deep';
          break;
        }
        this.wpT -= dt;
        if (Math.hypot(this.wp.x - hx, this.wp.z - hz) < 28 || this.wpT <= 0) this.pickWaypoint(false);
        this.desiredYaw = Math.atan2(-(this.wp.x - hx), -(this.wp.z - hz));
        if (!this.ballistic) this.depthGoal = 'cruise';
        this.breachT -= dt;
        if (this.breachT <= 0 && !this.ballistic && this.clearFor('wild', hx, hz) > T.safeClear) {
          this.startBreach(T.breachApex);
          this.breachT = T.breachMin + this.rng() * (T.breachMax - T.breachMin);
        }
        break;
      }
      case 'lost': {
        this.depthGoal = 'dive';
        this.targetSpeed = T.wildSpeed;
        this.hasDesire = false;
        if (this.modeT > 6) {
          this.mode = 'wild';
          this.modeT = 0;
          this.pickWaypoint(false);
        }
        break;
      }
      case 'scripted': {
        const dx = this.scriptPt.x - hx, dz = this.scriptPt.z - hz;
        const d = Math.hypot(dx, dz);
        this.targetSpeed = T.breachSpeed;
        if (!this.scriptBreached) {
          this.desiredYaw = Math.atan2(-dx, -dz);
          this.depthGoal = 'cruise';
          if (d < 26 && !this.ballistic) {
            this.startBreach(T.breachApex * 0.9);
            this.scriptBreached = true;
            this.modeT = 0;
          }
          if (this.modeT > 40) this.goLost();
        } else {
          this.hasDesire = false;
          if (!this.ballistic && this.modeT > 6) this.goLost();
        }
        break;
      }
      case 'called':
      case 'boss':
        if (this.finalePass) this.thinkFinalePass();
        else this.thinkPass(dt);
        break;
      case 'hooked':
      case 'climb':
        // Hold the line it was on, surfaced, slow enough to cling to.
        this.hasDesire = false;
        this.targetSpeed = T.passSpeed;
        if (!this.ballistic) this.depthGoal = 'surface';
        break;
      case 'riding':
        this.thinkRide(dt);
        break;
    }
  }

  /** The road cuts across the approach at z=10. Keep the crest down
   * north of it and rise as the head reaches the stones. The right side
   * of the body then runs down a surveyed trough 12.5 m off the Caller.
   * The 4.5 m shoulder is in reach even at the far side of the prompt. */
  private cradlePass() {
    const T = SINGER_TUNING, p = POI.singers_cradle;
    this.hasDesire = false;
    if (this.cradle === 'dive') {
      this.depthGoal = 'deep';
      this.targetSpeed = 15;
      // Retire the previous trail only after the last exposed plate sinks.
      if (this.ballistic || this.segments.some(s =>
        s.pos.y + s.radius * 1.26 > (G.terrain?.heightAt(s.pos.x, s.pos.z) ?? 0))) return;
      this.placeHead(p.x + 12.5, p.z - 132, Math.PI, true);
      this.planK = this.bank = 0;
      this.speed = 12;
      this.cradle = 'run';
      this.modeT = 0;
    }
    const along = this.headPos.z - p.z;
    this.depthGoal = along < -42 ? 'cruise' : 'surface';
    this.targetSpeed = along < -55 ? 12 : T.passSpeed;
    if (along > -68 && along < 9) this.songT = Math.max(this.songT, .5);
    if (along > 70) {
      if (++this.passCount >= T.passes) this.goLost();
      else this.cradle = 'dive';
    }
  }

  /** Bring the whole exposed spine past the Caller before the mountain reaches the road. */
  private thinkFinalePass(): void {
    const pass = this.finalePass!;
    const { line } = pass;
    this.hasDesire = false;
    if (!pass.running) {
      this.depthGoal = 'deep';
      this.targetSpeed = 12;
      if (this.segments.some(s => this.visibleForFinalePass(s))) return;
      this.placeHead(line.x - line.dx * FINALE_LEAD, line.z - line.dz * FINALE_LEAD, line.yaw, true);
      this.planK = this.bank = this.yawRate = 0;
      this.speed = 15;
      this.modeT = 0;
      pass.running = true;
    }
    const along = (this.headPos.x - line.x) * line.dx + (this.headPos.z - line.z) * line.dz;
    this.depthGoal = along >= -43 ? 'surface' : 'deep';
    this.targetSpeed = along >= -22 ? SINGER_TUNING.passSpeed : 15;
    if (along > -45 && along < 12) this.songT = Math.max(this.songT, 0.6);
    if (along >= FINALE_RUNOUT - 9) {
      pass.running = false;
      this.depthGoal = 'deep';
    }
  }

  private visibleForFinalePass(segment: SingerSegment): boolean {
    const { x, y, z } = segment.pos;
    const top = y + segment.radius * 1.26;
    if (top <= G.terrain.heightAt(x, z)) return false;
    if (this.playerSees(x, z, 140)) return true;
    const camera = G.camera;
    if (!camera || !G.physics) return false;
    const screen = _v.set(x, top, z).project(camera);
    if (Math.abs(screen.x) > 1.06 || Math.abs(screen.y) > 1.06 || Math.abs(screen.z) > 1) return false;
    const eye = camera.position;
    const dir = _v.set(x - eye.x, top - eye.y, z - eye.z);
    const distance = dir.length();
    dir.multiplyScalar(1 / distance);
    return !raycastWorld(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, distance - segment.radius * 0.4).hit;
  }

  private thinkPass(dt: number) {
    if (this.mode === 'called' && this.cradle) {
      this.cradlePass();
      return;
    }
    const T = SINGER_TUNING;
    const hx = this.headPos.x, hz = this.headPos.z;
    const ox = this.callPt.x + -this.passDir.z * T.passOffset * this.passSide;
    const oz = this.callPt.z + this.passDir.x * T.passOffset * this.passSide;
    // Signed position along the pass line.
    const along = (hx - ox) * this.passDir.x + (hz - oz) * this.passDir.z;
    const lat = (hx - ox) * -this.passDir.z + (hz - oz) * this.passDir.x;
    if (this.passPhase === 'approach') {
      // Aim at a point on the line a little ahead of us (pure pursuit onto the line).
      const aim = Math.max(along + 30, -T.passLead);
      const px = ox + this.passDir.x * aim, pz = oz + this.passDir.z * aim;
      this.desiredYaw = Math.atan2(-(px - hx), -(pz - hz));
      const toStart = Math.hypot(ox - this.passDir.x * T.passLead - hx, oz - this.passDir.z * T.passLead - hz);
      this.depthGoal = toStart < 70 ? 'surface' : 'cruise';
      if (toStart < 70) this.targetSpeed = Math.max(T.passSpeed, Math.min(this.targetSpeed, T.passSpeed + toStart * 0.12));
      if (toStart < 120) this.songT = Math.max(this.songT, 0.5);
      if (along > -T.passLead && Math.abs(lat) < 12) {
        this.passPhase = 'pass';
        this.modeT = 0;
      }
      if (this.modeT > 45) this.passPhase = 'pass';
    } else if (this.passPhase === 'pass') {
      const px = ox + this.passDir.x * (along + 40), pz = oz + this.passDir.z * (along + 40);
      this.desiredYaw = Math.atan2(-(px - hx), -(pz - hz));
      this.targetSpeed = T.passSpeed;
      if (!this.ballistic) this.depthGoal = 'surface';
      if (along > T.passLen * 0.6 || this.modeT > 30) {
        this.passCount++;
        if (this.mode === 'called' && this.passCount >= T.passes) {
          this.goLost();
          return;
        }
        // Dive, swing round and come back the other way.
        this.passDir.x = -this.passDir.x;
        this.passDir.z = -this.passDir.z;
        this.passSide = -this.passSide;
        this.passPhase = 'turn';
        this.modeT = 0;
      }
    } else {
      // turn: head back toward the call point underwater-style, then re-approach.
      this.depthGoal = 'cruise';
      this.targetSpeed = T.wildSpeed + 3;
      const sx = ox - this.passDir.x * T.passLead, sz = oz - this.passDir.z * T.passLead;
      this.desiredYaw = Math.atan2(-(sx - hx), -(sz - hz));
      if (this.modeT > 8) {
        this.passPhase = 'approach';
        this.modeT = 0;
      }
    }
    void dt;
  }

  private thinkRide(dt: number) {
    const T = SINGER_TUNING;
    const inp = G.input;
    const live = !!inp && !G.paused && inp.gameplayEnabled !== false;
    // Steering: camera-relative stick sets where we want to go; no stick keeps the heading.
    this.hasDesire = false;
    if (live) {
      let mx = inp.move.x, my = inp.move.y;
      const mag = Math.hypot(mx, my);
      if (mag > 0.15) {
        mx /= mag;
        my /= mag;
        const camYaw = G.cam ? G.cam.yaw : this.heading;
        const s = Math.sin(camYaw), c = Math.cos(camYaw);
        const wx = c * mx - s * my;
        const wz = -s * mx - c * my;
        this.desiredYaw = Math.atan2(-wx, -wz);
        this.hasDesire = true;
      }
    }
    // Dive (slide): under for a moment, then launch out.
    if (live && inp.pressed('slide') && this.canDrive && !this.diveRecovery) {
      inp.consume('slide');
      this.diveT = T.diveTime;
      this.diveCd = T.diveCooldown + T.diveTime;
      G.events?.emit('fx:spawn', { kind: 'sand_burst', x: this.headPos.x, y: this.pos.y, z: this.headPos.z, scale: 1.6 });
    }

    // A depleted Singer must catch its breath. Otherwise the first
    // drop of stamina fires another surge and another audio onset on
    // every other frame. A held press may resume after a full breath.
    const press = live && inp.held('dash');
    const wantSurge = press && this.canDrive;
    if (this.stamina <= 0) this.winded = true;
    if (this.stamina >= T.staminaResume) this.winded = false;
    if (wantSurge && !this.surgeHeld && !this.winded && this.stamina >= T.staminaResume) {
      G.cam?.punch(T.fovSurge);
      G.cam?.shake(T.shakeSurge, 0.4);
      haptic('medium');
      this.mouthKick = Math.max(this.mouthKick, 0.6);
      this.songT = Math.max(this.songT, 1.5);
    }
    this.surgeHeld = press;
    this.surging = wantSurge && !this.winded;
    if (this.surging) {
      this.stamina = Math.max(0, this.stamina - T.staminaDrain * dt);
      if (this.stamina <= 0) this.winded = true;
    } else this.stamina = Math.min(1, this.stamina + T.staminaRegen * dt);
    this.targetSpeed = this.surging ? T.surgeSpeed : T.rideSpeed;
    // Asked to come about, it slows into the turn: at full speed its turning circle is wider than
    // a quest marker, and a rider who misses one would orbit it forever.
    if (this.hasDesire) {
      const off = Math.abs(angleDelta(this.heading, this.desiredYaw));
      this.targetSpeed *= lerp(1, 0.58, clamp01((off - 0.55) / 1.1));
      // A straight run still gets all the thrust. Bank into the bend
      // between 12 and 56 degrees to tighten the radius on held Surge.
      if (this.surging) this.targetSpeed = Math.min(this.targetSpeed,
        lerp(T.surgeSpeed, T.bankSpeed, smoothstep(.21, .97, off)));
    }

    if (this.diveT > 0) {
      this.diveT -= dt;
      this.depthGoal = 'dive';
      this.riderDucked = true;
      this.riderInvulnerable = this.diveT > T.diveTime - T.diveInvuln;
      if (this.diveT <= 0) {
        this.diveT = 0;
        this.riderDucked = false;
        this.riderInvulnerable = false;
        this.startBreach(this.diveClearance(), true);
      }
    } else if (!this.ballistic) {
      this.depthGoal = 'surface';
    }

    // Ridden breaches on a timer, and to leap over a road.
    this.rideBreachT -= dt;
    if (!this.ballistic && this.diveT <= 0) {
      const fx = -Math.sin(this.heading), fz = -Math.cos(this.heading);
      const roadAhead = this.nav.isRoad(this.headPos.x + fx * T.roadBreachLook, this.headPos.z + fz * T.roadBreachLook)
        || this.nav.isRoad(this.headPos.x + fx * T.roadBreachLook * 0.6, this.headPos.z + fz * T.roadBreachLook * 0.6);
      if (this.roadLeapCd > 0) this.roadLeapCd -= dt;
      const leapRoad = roadAhead && this.roadLeapCd <= 0;
      if (leapRoad || this.rideBreachT <= 0) {
        if (leapRoad) this.roadLeapCd = 5;
        this.startBreach(T.rideBreachRiderApex - this.segments[T.riderSeg].radius, true);
        this.rideBreachT = T.rideBreachMin + this.rng() * (T.rideBreachMax - T.rideBreachMin);
      }
    }
    // Leap off: hold jump.
    if (live && inp.held('jump') && inp.holdTime('jump') >= T.leapHold) {
      this.endRide('leap');
    }
  }

  // --- navigation -----------------------------------------------------------------------------------------

  /** Clearance in metres for the current mode at x,z (negative = forbidden). */
  private clearFor(mode: SingerMode, x: number, z: number): number {
    const T = SINGER_TUNING;
    const n = this.nav;
    let c: number;
    if (mode === 'riding' || mode === 'hooked' || mode === 'climb' || mode === 'boss') {
      c = n.rideClear(x, z);
      if (this.leash) c = Math.min(c, this.leash.r - Math.hypot(x - this.leash.x, z - this.leash.z));
      return c;
    }
    if (mode === 'called' || mode === 'scripted') return this.clearRide(x, z, true);
    // wild / lost
    c = n.sandClear(x, z);
    const L = this.leash ?? { x: T.ergCenter.x, z: T.ergCenter.z, r: T.ergLeash };
    return Math.min(c, L.r - Math.hypot(x - L.x, z - L.z));
  }

  /** Clearance on open sand anywhere (called / scripted), or the ride mask. */
  private clearRide(x: number, z: number, sandOnly: boolean): number {
    let c = sandOnly ? this.nav.sandClear(x, z) : this.nav.rideClear(x, z);
    if (this.leash) c = Math.min(c, this.leash.r - Math.hypot(x - this.leash.x, z - this.leash.z));
    return c;
  }

  private steer(dt: number) {
    const T = SINGER_TUNING;
    if ((this.mode === 'called' && this.cradle === 'run') || (this.mode === 'boss' && this.finalePass?.running)) {
      this.braking = false;
      return;
    }
    const sp = Math.max(this.speed, 6);
    let maxTurn: number;
    if (this.mode === 'riding' || this.mode === 'hooked' || this.mode === 'climb') {
      maxTurn = lerp(T.rideTurnSlowDeg, T.rideTurnDeg, clamp01((this.speed - 6) / 10)) * DEG;
      if (this.speed > T.rideSpeed) maxTurn *= lerp(1, 0.8, clamp01((this.speed - T.rideSpeed) / (T.surgeSpeed - T.rideSpeed)));
    } else {
      maxTurn = lerp(28, T.wildTurnDeg, clamp01((this.speed - 5) / 8)) * DEG;
    }
    if (this.ballistic) {
      // A rising dune can reach the belly while the head is still
      // gaining altitude. Restore purchase as the sand closes the gap.
      const { x, y, z } = this.headPos;
      const open = this.mode === 'riding' && !this.leash && G.uzur?.state !== 'fight' &&
        G.terrain && this.breachKick === 0;
      maxTurn *= open ? lerp(1, .35, smoothstep(1, 7, y - G.terrain.heightAt(x, z))) : .35;
    }
    // Out of bounds (returning home): the "outside" mode uses the permissive ride mask.
    let mode: SingerMode = this.mode;
    const here = this.clearFor(mode, this.headPos.x, this.headPos.z);
    const returning = (mode === 'wild' || mode === 'lost') && here < 0;
    if (returning) mode = 'riding';

    const want = this.hasDesire ? this.desiredYaw : this.heading;
    // Only a rider's stick gets the turn-onto-heading plan; its own passes and wandering were
    // tuned on the plain one.
    const snap = this.hasDesire && this.mode === 'riding';
    const dist = Math.max(T.planMinDist, sp * T.planHorizon);
    const steps = T.planSteps;
    const hStep = dist / sp / steps;
    let bestK = 0, bestScore = -Infinity, bestMin = 0;
    // Fallback when no candidate is clear: the one that ends with the most room.
    let fbK = 0, fbScore = -Infinity, fbMin = 0;
    const ks = PLAN_KS;
    for (let ci = 0; ci < ks.length; ci++) {
      const k = ks[ci];
      const w = k * maxTurn;
      let yaw = this.heading;
      let px = this.headPos.x, pz = this.headPos.z;
      let minC = Infinity;
      let endC = 0;
      // Turn-rate inertia: ramp from the current rate toward w.
      let rate = this.yawRate;
      // Step at which this turn comes onto the wanted heading (it then holds it). Without this
      // the plan picked whichever rate ended the horizon aligned, i.e. the slowest one, and a
      // rider steering at a marker spiralled around it.
      let aligned = snap && Math.abs(angleDelta(yaw, want)) < 0.04 ? 0 : -1;
      for (let s = 1; s <= steps; s++) {
        rate += (w - rate) * Math.min(1, T.turnResponse * hStep);
        if (aligned >= 0) {
          yaw = want;
          rate = 0;
        } else if (snap) {
          const d0 = angleDelta(yaw, want), ny = yaw + rate * hStep;
          if (d0 * angleDelta(ny, want) <= 0 && Math.abs(d0) < 1.6) {
            yaw = want;
            aligned = s;
          } else yaw = ny;
        } else yaw += rate * hStep;
        px += -Math.sin(yaw) * sp * hStep;
        pz += -Math.cos(yaw) * sp * hStep;
        const c = this.clearFor(mode, px, pz);
        if (c < minC) minC = c;
        endC = c;
      }
      const align = this.hasDesire ? Math.cos(angleDelta(yaw, want)) : 1 - Math.abs(k) * 0.25;
      const ok = returning ? minC > 0 : minC >= T.safeClear;
      if (ok) {
        const late = snap ? (aligned < 0 ? 1 : aligned / steps) * 0.3 + Math.abs(k) * 0.05 : 0;
        const score = align + Math.min(minC, 40) / 50 - Math.abs(k - this.planK) * 0.04 - late;
        if (score > bestScore) {
          bestScore = score;
          bestK = k;
          bestMin = minC;
        }
      }
      const fs = endC + minC * 0.5 + align * 2;
      if (fs > fbScore) {
        fbScore = fs;
        fbK = k;
        fbMin = minC;
      }
    }
    if (bestScore === -Infinity) {
      bestK = fbK;
      bestMin = fbMin;
    }
    this.planK = bestK;
    this.braking = returning ? bestMin <= 0 : bestMin < T.safeClear;
    const wantRate = bestK * maxTurn;
    this.yawRate += (wantRate - this.yawRate) * Math.min(1, T.turnResponse * dt * (this.braking ? 2.5 : 1));
    this.heading += this.yawRate * dt;
    if (this.heading > Math.PI) this.heading -= Math.PI * 2;
    else if (this.heading < -Math.PI) this.heading += Math.PI * 2;
    // Bank into the turn (positive = lean left = turning left).
    const bankT = clamp(this.yawRate * this.speed * T.bankK, -T.maxBank, T.maxBank);
    this.bank = damp(this.bank, bankT, 2.5, dt);
  }

  private moveHead(dt: number) {
    const T = SINGER_TUNING;
    const ter = G.terrain;
    let target = this.targetSpeed;
    if (this.braking) target = Math.min(target, T.brakeSpeed + 3);
    const accel = this.mode === 'riding' ? (this.surging ? T.surgeAccel : T.rideAccel) : this.braking ? 6 : T.wildAccel * 2;
    const decel = this.braking ? 9 : 3.5;
    if (this.speed < target) this.speed = Math.min(target, this.speed + accel * dt);
    else this.speed = Math.max(target, this.speed - decel * dt);
    const fx = -Math.sin(this.heading), fz = -Math.cos(this.heading);
    let nx = this.headPos.x + fx * this.speed * dt;
    let nz = this.headPos.z + fz * this.speed * dt;
    const lim = PLAY_HALF - 4;
    nx = clamp(nx, -lim, lim);
    nz = clamp(nz, -lim, lim);
    const rh = T.headRadius;
    const g0 = ter ? ter.heightAt(nx, nz) : 0;
    // Depth goal.
    let ty: number;
    const freeRide = this.mode === 'riding' && !this.leash && !this.diveT && !this.breachKick;
    const skim = this.depthGoal === 'surface' || (freeRide && this.ballistic && this.vy <= 0);
    if (skim) {
      let ga = g0;
      if (ter) {
        ga = Math.max(ga, ter.heightAt(nx + fx * T.lookAhead1, nz + fz * T.lookAhead1));
        ga = Math.max(ga, ter.heightAt(nx + fx * T.lookAhead2, nz + fz * T.lookAhead2) - 2);
      }
      ty = ga + rh * T.surfaceLift + Math.sin(this.t * 0.7) * 0.4;
    } else if (this.depthGoal === 'dive') {
      ty = g0 - rh * T.diveDepth;
    } else if (this.depthGoal === 'deep') {
      ty = g0 - rh * (T.cruiseDeep + 0.8);
    } else {
      const p = 0.5 + 0.5 * Math.sin((this.t / T.porpoisePeriod) * Math.PI * 2);
      ty = g0 - rh * lerp(T.cruiseDeep, T.cruiseShallow, p);
    }
    let y = this.headPos.y;
    const lastVy = this.vy;
    if (this.ballistic) {
      // Falling far past the apex height (it leapt off a crest): fall faster, so a ridden breach
      // stays a ~14 m hop and not a cliff dive.
      const over = this.vy < 0 ? Math.max(0, y - g0 - this.breachApexH) : 0;
      if (this.breachKick > 0) {
        this.vy = Math.min(this.breachKick, this.vy + T.breachKickAccel * dt);
        if (this.vy >= this.breachKick) this.breachKick = 0;
      } else {
        this.vy -= T.breachGravity * Math.min(2.5, 1 + over * 0.15) * dt;
        this.vy = Math.max(this.vy, -Math.max(18, this.speed * 1.6));
      }
      if (freeRide && skim) this.vy = this.landingSpeed(y - g0, this.vy);
      if (freeRide) this.vy = this.climbSpeed(nx, nz, y, g0, fx, fz, lastVy, dt);
      y += this.vy * dt;
      // A commanded dive can still be descending below the depth goal
      // when the kick begins. Keep driving it up. An incidental leap
      // on a downhill run can still yield to the surface spring.
      const pushingOut = this.breachKick > 0 && this.depthGoal === 'dive';
      if (!pushingOut && this.vy <= 0 && y < ty) this.ballistic = this.apexWatch = false;
      if (this.breachKick === 0 && this.apexWatch && this.vy <= 0) {
        this.apexWatch = false;
        if (this.mode === 'riding' && typeof G.slowMo === 'function') G.slowMo(0.55, 0.45);
      }
    } else {
      const w = T.ySpringW;
      // Bounded climb rate and vertical acceleration keep the path smooth (the body follows it).
      const a = clamp(w * w * (ty - y) - 2 * w * this.vy, -T.yAccelMax, T.yAccelMax);
      const vmax = Math.max(3, this.speed * T.climbSlopeMax);
      this.vy += a * dt;
      // Over the climb limit (coming out of a breach): ease back, never snap.
      if (this.vy > vmax) this.vy = Math.max(vmax, this.vy - T.yAccelMax * 1.5 * dt);
      else if (this.vy < -vmax) this.vy = Math.min(-vmax, this.vy + T.yAccelMax * 1.5 * dt);
      if (freeRide && skim) {
        this.vy = this.landingSpeed(y - g0, this.vy);
        this.vy = this.climbSpeed(nx, nz, y, g0, fx, fz, lastVy, dt);
      }
      y += this.vy * dt;
    }
    this.headPos.set(nx, y, nz);
    const hl = Math.hypot(this.speed, this.vy) || 1;
    this.headDir.set((fx * this.speed) / hl, this.vy / hl, (fz * this.speed) / hl);
  }

  // How fast must the nose rise now to get within a metre of each
  // steep face? Assume 8 m/s² of available lift over the next 2.4 s.
  // Leave half of the actual lift in reserve for turns. This does not
  // change the trail, a commanded descent or the mountain intercept.
  private climbSpeed(x: number, z: number, y: number, ground: number, fx: number, fz: number, previous: number, dt: number) {
    const ter = G.terrain;
    if (!ter || G.uzur?.state === 'fight') return this.vy;
    let vy = this.vy;
    for (let i = 1; i <= 6; i++) {
      const t = i * .4, d = this.speed * t, at = ter.heightAt(x + fx * d, z + fz * d);
      if (at - ground < d * .53) continue;
      vy = Math.max(vy, (at - y - 1) / t - 4 * t);
    }
    return Math.max(this.vy, Math.min(vy, previous + 16 * dt, this.speed * 1.7));
  }

  // Begin braking before the nose reaches the sand. At the speed limit
  // the remaining stroke is exactly the stopping distance. The active
  // dive, ascent and aimed passes under the mountain keep their own arcs.
  private landingSpeed(height: number, speed: number) {
    const T = SINGER_TUNING;
    const room = height + T.headRadius * .42;
    return speed < 0 ? Math.max(speed, -Math.sqrt(2 * T.yAccelMax * Math.max(0, room))) : speed;
  }

  // On an uphill dive the dune can rise by more than the entire
  // leap. Read the slope ahead through the expected crest.
  // Bound both grade and absolute gain at the approach to a cliff.
  private diveClearance() {
    const T = SINGER_TUNING, ter = G.terrain;
    if (!ter || G.uzur?.state === 'fight') return T.diveLaunch;
    const { x, z } = this.headPos;
    const reach = this.speed * 3.35;
    const across = ter.heightAt(x - Math.sin(this.heading) * reach, z - Math.cos(this.heading) * reach);
    const shoulder = clamp(across - ter.heightAt(x,z), 0, Math.min(27, reach * .91));
    return T.diveLaunch + shoulder;
  }

  private startBreach(apexAboveGround: number, ridden = false) {
    const T = SINGER_TUNING;
    const ter = G.terrain;
    const g = ter ? ter.heightAt(this.headPos.x, this.headPos.z) : 0;
    const rise = Math.max(4, g + apexAboveGround - this.headPos.y);
    // The launch speed is reached over a fraction of a second (no kink in the path).
    this.breachKick = Math.max(this.vy, Math.sqrt(2 * T.breachGravity * rise) * 1.04);
    if (ridden) this.breachKick = breachKick(G.uzur, this, this.vy, this.breachKick,
      this.hasDesire ? this.desiredYaw : this.heading, g);
    this.breachApexH = apexAboveGround;
    this.ballistic = true;
    this.apexWatch = ridden;
    this.mouthKick = 1;
    this.songT = Math.max(this.songT, 2.5);
    if (!ridden) this.speed = Math.max(this.speed, T.breachSpeed * 0.8);
  }

  private pickWaypoint(initial: boolean) {
    const T = SINGER_TUNING;
    const L = this.leash ?? { x: T.ergCenter.x, z: T.ergCenter.z, r: T.ergLeash };
    const hx = initial ? L.x : this.headPos.x, hz = initial ? L.z : this.headPos.z;
    let bx = L.x, bz = L.z, best = -Infinity;
    for (let i = 0; i < 24; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * L.r * 0.85;
      const x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r;
      const c = this.nav.built ? this.clearFor('wild', x, z) : 30;
      if (c < 22) continue;
      const d = Math.hypot(x - hx, z - hz);
      if (!initial && (d < 60 || d > 190)) continue;
      // Prefer ahead-ish (wide loops, not reversals).
      const ang = initial ? 0 : Math.abs(angleDelta(this.heading, Math.atan2(-(x - hx), -(z - hz))));
      const score = Math.min(c, 40) / 40 - ang * 0.6 + this.rng() * 0.5;
      if (score > best) { best = score; bx = x; bz = z; }
    }
    this.wp.x = bx;
    this.wp.z = bz;
    this.wpT = 40;
  }

  /** Teleport the head (unseen) and lay the body out straight behind it. */
  private placeHead(x: number, z: number, yaw: number, submerged: boolean) {
    const T = SINGER_TUNING;
    const ter = G.terrain;
    this.underpass.reset();
    this.heading = yaw;
    this.yawRate = 0;
    this.vy = 0;
    this.ballistic = false;
    this.breachKick = 0;
    const g = ter ? ter.heightAt(x, z) : 0;
    const y = submerged ? g - T.headRadius * (T.cruiseDeep + 0.5) : g;
    this.headPos.set(x, y, z);
    this.speed = Math.max(this.speed, T.wildSpeed);
    // Fill the trail straight back: a gently smoothed depth profile under the ground, resampled
    // so consecutive trail points are exactly `trailStep` apart in 3D.
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const step = T.trailStep;
    const n = Math.ceil((T.length + 40) / step);
    const ys = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const bx = x - fx * i * step, bz = z - fz * i * step;
      ys[i] = submerged ? Math.min(y, (ter ? ter.heightAt(bx, bz) : 0) - T.radius * 2.2) : y;
    }
    // Straight and level under everything (it is out of sight; the spring brings it up).
    let lowest = y;
    for (let i = 0; i <= n; i++) lowest = Math.min(lowest, ys[i]);
    for (let i = 0; i <= n; i++) ys[i] = lowest;
    if (submerged) this.headPos.y = lowest;
    const y0 = lowest;
    // Walk from the head backwards at exact 3D spacing, then push tail-first.
    const px: number[] = [], py: number[] = [], pz: number[] = [];
    let cx = x, cy = y0, cz = z, u = 0; // u = horizontal distance back along the profile
    while (px.length < TRAIL_CAP - 8 && px.length * step < T.length + 30) {
      // find the next point at 3D distance `step` along the profile
      let lo = u, hi = u + step;
      const at = (uu: number) => {
        const f = uu / step, i = Math.min(n - 1, Math.floor(f)), t = Math.min(1, f - i);
        return ys[i] + (ys[i + 1] - ys[i]) * t;
      };
      for (let it = 0; it < 18; it++) {
        const mid = (lo + hi) / 2;
        const d = Math.hypot(mid - u, at(mid) - cy);
        if (d < step) lo = mid; else hi = mid;
      }
      u = hi;
      cx = x - fx * u;
      cz = z - fz * u;
      cy = at(u);
      px.push(cx); py.push(cy); pz.push(cz);
    }
    this.trailCount = 0;
    this.trailHead = 0;
    for (let i = px.length - 1; i >= 0; i--) this.trailPush(px[i], py[i], pz[i]);
    // The head sits exactly one step ahead of the newest trail point.
    this.layoutSegments();
  }

  // --- trail + spine -------------------------------------------------------------------------------------

  private trailPush(x: number, y: number, z: number) {
    this.trailHead = (this.trailHead + 1) % TRAIL_CAP;
    this.trailX[this.trailHead] = x;
    this.trailY[this.trailHead] = y;
    this.trailZ[this.trailHead] = z;
    if (this.trailCount < TRAIL_CAP) this.trailCount++;
  }

  private pushTrail() {
    const step = SINGER_TUNING.trailStep;
    let i = this.trailHead;
    let lx = this.trailX[i], ly = this.trailY[i], lz = this.trailZ[i];
    const hx = this.headPos.x, hy = this.headPos.y, hz = this.headPos.z;
    let d = Math.hypot(hx - lx, hy - ly, hz - lz);
    let guard = 0;
    while (d >= step && guard++ < 64) {
      const t = step / d;
      lx += (hx - lx) * t;
      ly += (hy - ly) * t;
      lz += (hz - lz) * t;
      this.trailPush(lx, ly, lz);
      d = Math.hypot(hx - lx, hy - ly, hz - lz);
    }
    void i;
  }

  private layoutSegments(dt = 0) {
    const T = SINGER_TUNING;
    const step = T.trailStep;
    const segs = this.segments;
    const h = this.trailHead;
    const hx = this.headPos.x, hy = this.headPos.y, hz = this.headPos.z;
    const d0 = Math.hypot(hx - this.trailX[h], hy - this.trailY[h], hz - this.trailZ[h]);
    for (let s = 0; s < segs.length; s++) {
      const want = s * this.segLen;
      const p = segs[s].pos;
      if (want <= d0 || this.trailCount < 2) {
        const t = d0 > 1e-6 ? want / d0 : 0;
        p.set(hx + (this.trailX[h] - hx) * t, hy + (this.trailY[h] - hy) * t, hz + (this.trailZ[h] - hz) * t);
      } else {
        const back = (want - d0) / step;
        let k = Math.floor(back);
        const f = back - k;
        if (k >= this.trailCount - 1) { k = this.trailCount - 2; }
        const a = (h - k + TRAIL_CAP) % TRAIL_CAP;
        const b = (h - k - 1 + TRAIL_CAP) % TRAIL_CAP;
        p.set(
          this.trailX[a] + (this.trailX[b] - this.trailX[a]) * f,
          this.trailY[a] + (this.trailY[b] - this.trailY[a]) * f,
          this.trailZ[a] + (this.trailZ[b] - this.trailZ[a]) * f,
        );
      }
    }
    // The back cannot fold through the saddle at the bottom of a dive.
    // Preserve the path in plan. Ease the inside of a tight bend upward
    // before solving each plate's tangent and its rigid footing.
    for(let j=0;j<6;j++){
      let change=false;
      let back=segs[0].pos.y;
      for(let i=1;i<segs.length-1;i++) {
        const p=segs[i].pos;
        const curve=back+segs[i+1].pos.y-2*p.y;
        back=p.y;
        if(curve>.74){p.y+=.45*(curve-.74);change=true;}
      }
      if(!change)break;
    }
    const turn = this.mode === 'boss' && this.passPhase === 'turn' && !this.finalePass;
    this.underpass.apply(segs, this.segLen, G.uzur?.shoulder, turn, dt);
    segs[0].dir.copy(this.headDir);
    for (let s = 1; s < segs.length; s++) {
      const d = segs[s].dir.subVectors(segs[s - 1].pos, segs[s].pos);
      const l = d.length();
      if (l > 1e-5) d.multiplyScalar(1 / l);
      else d.copy(segs[s - 1].dir);
    }
  }

  /** Horizontal yaw of segment k's tangent. */
  private segYaw(k: number): number {
    const d = this.segments[k].dir;
    return Math.atan2(-d.x, -d.z);
  }

  /** Body crossings of the sand, surfaced fraction, breach / dive events. */
  private scanSurface() {
    const T = SINGER_TUNING;
    const ter = G.terrain;
    const segs = this.segments;
    let n = 0;
    let surf = 0;
    let prevC = 0;
    for (let i = 0; i < segs.length; i++) {
      const p = segs[i].pos;
      const g = ter ? ter.heightAt(p.x, p.z) : 0;
      this.segGround[i] = g;
      const c = p.y - g;
      const r = segs[i].radius;
      surf += clamp01((c + r) / (2 * r));
      if (i > 0 && (c >= 0) !== (prevC >= 0) && n < MAX_CROSS) {
        const t = prevC / (prevC - c);
        const a = segs[i - 1].pos;
        const o = n * 5;
        const x = a.x + (p.x - a.x) * t, z = a.z + (p.z - a.z) * t;
        this.crossings[o] = x;
        this.crossings[o + 1] = ter ? ter.heightAt(x, z) : 0;
        this.crossings[o + 2] = z;
        const dy = Math.abs(segs[i].dir.y);
        this.crossings[o + 3] = clamp(this.speed / 16, 0.2, 1.6) * (r / T.radius) * (0.6 + dy);
        this.crossings[o + 4] = prevC >= 0 ? 1 : -1;
        n++;
      }
      prevC = c;
    }
    this.crossingCount = n;
    this.surfaced = damp(this.surfaced, surf / segs.length, 6, 1 / 60);
    // Head breaking the surface / diving back in.
    const hc = this.headPos.y - this.segGround[0];
    const up = hc > 0;
    if (up !== this.headWasUp) {
      const hx = this.headPos.x, hz = this.headPos.z, gy = this.segGround[0];
      if (up && this.vy > 2) {
        const size = clamp(this.vy / 10, 0.6, 2);
        if (this.breachEvT <= 0) {
          this.breachEvT = 2.5;
          G.events?.emit('singer:breach', { x: hx, y: gy, z: hz, size });
          this.nearShake(hx, hz, T.shakeBreachNear * size);
        }
        if (this.fxT <= 0) {
          this.fxT = T.fxThrottle;
          G.events?.emit('fx:spawn', { kind: 'breach', x: hx, y: gy, z: hz, dx: this.headDir.x, dy: this.headDir.y, dz: this.headDir.z, scale: size });
        }
      } else if (!up && this.vy < -2 && this.fxT <= 0) {
        this.fxT = T.fxThrottle;
        const size = clamp(-this.vy / 12, 0.5, 1.6);
        G.events?.emit('fx:spawn', { kind: 'breach', x: hx, y: gy, z: hz, dx: this.headDir.x, dy: this.headDir.y, dz: this.headDir.z, scale: size * 0.7 });
        G.events?.emit('fx:spawn', { kind: 'sand_burst', x: hx, y: gy, z: hz, scale: size });
      }
      this.headWasUp = up;
    }
  }

  private nearShake(x: number, z: number, amount: number) {
    const m = G.motor;
    if (!m) return;
    const d = Math.hypot(m.pos.x - x, m.pos.z - z);
    if (d > 110) return;
    G.cam?.shake(amount * (1 - d / 110), 0.6);
    if (d < 40) haptic('medium');
  }

  // --- hook / climb / ride --------------------------------------------------------------------------------

  /** Segment index the whip can catch from here: >= 0, -1 out of range, -2 in range but under the sand. */
  private hookCandidate(px: number, py: number, pz: number): number {
    const T = SINGER_TUNING;
    // A broadside can pass under a released rib. Aim and Lash remain
    // available on the footrest. A hook is possible again after leaving it.
    if (G.uzur?.onBoard) return -1;
    if (this.mode === 'called' && this.cradle === 'dive') return -2;
    let best = -1, bestD = Infinity, submerged = false;
    for (let k = T.hookSegMin; k <= T.hookSegMax; k++) {
      const s = this.segments[k];
      // Wait for a broadside pull. Catching at the forward edge of the
      // arc would throw the rider across the standing stones.
      if (this.mode === 'called' && this.cradle === 'run' && Math.abs(s.pos.z - pz) > 4) continue;
      const d = Math.hypot(s.pos.x - px, s.pos.z - pz) - s.radius;
      if (d > T.whipRange || Math.abs(s.pos.y - py) > T.whipRange + s.radius) continue;
      const top = s.pos.y + s.radius - this.segGround[k];
      if (top < 0.8) { submerged = true; continue; }
      if (d < bestD) { bestD = d; best = k; }
    }
    return best >= 0 ? best : submerged ? -2 : -1;
  }

  /** Feet point on the back at segment k (with bank). */
  private backPoint(k: number, out: THREE.Vector3): THREE.Vector3 {
    return singerFooting(this.segments[k],this.bank,out);
  }

  /** A whip catch is external motion, so the character controller isn't
   * correcting the feet. The start / end chord can cut through a dune.
   * Query the actual take-off ground at each step. Ignore high overhangs. */
  private skiFloor(x: number, z: number) {
    const y = G.terrain.heightAt(x,z);
    const support = G.physics ? Math.max(y, groundYBelow(x,z,y+5)) : y;
    return Math.max(support, y + (G.wakes?.heightAt(x,z) ?? 0)) + .055;
  }

  private riderUpdate(dt: number) {
    const T = SINGER_TUNING;
    const m = G.motor;
    if (!this.hasPlayer || !m) return;
    if (m.state !== 'external') {
      // Someone else took the motor.
      this.endRide('none');
      return;
    }
    const ter = G.terrain;
    if (this.mode === 'hooked') {
      const k = this.hookSeg;
      const s = this.segments[k];
      const yaw = this.segYaw(k);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const swing = Math.sin(this.modeT * 5.5) * 1.1;
      const off = (s.radius + T.skiSide + swing) * this.hookSide;
      const x = s.pos.x + rx * off, z = s.pos.z + rz * off;
      const gy = ter ? ter.heightAt(x, z) : s.pos.y;
      _v.set(x, gy + 0.05, z);
      const yank = clamp01(this.modeT / T.yankTime);
      const lastY = m.pos.y;
      m.pos.lerpVectors(this.hookFrom, _v, yank * yank * (3 - 2 * yank));
      if (ter) {
        m.pos.y += .53 * (4*yank*(1-yank));
        m.pos.y = Math.max(m.pos.y, lastY - dt*13, this.skiFloor(m.pos.x,m.pos.z));
      }
      m.yaw = yaw;
      m.vel.set(-Math.sin(this.heading) * this.speed, 0, -Math.cos(this.heading) * this.speed);
      if (this.fxT <= 0 && yank >= 1 && m.pos.y-gy < .24) {
        this.fxT = 0.12;
        G.events?.emit('fx:spawn', { kind: 'sand_puff', x, y: gy, z, yaw, scale: 0.9 });
      }
      const inp = G.input;
      const climbNow = this.modeT >= T.hookTime || (this.modeT > T.yankTime && !!inp && !G.paused && inp.pressed('jump'));
      if (climbNow) {
        inp?.consume('jump');
        this.mode = 'climb';
        this.modeT = 0;
        this.climbFrom.copy(m.pos);
        // A late catch can leave another forty metres of line to recover.
        // Take time proportional to that reach, retaining the quick pull
        // at the crest. The camera, rig and line share the same clock.
        this.climbSeconds = T.climbTime + (this.hookSeg - T.riderSeg)*.107;
        G.events?.emit('singer:hook', { phase: 'climb' });
      }
      return;
    }
    if (this.mode === 'climb') {
      const t = this.climbProgress;
      this.backPoint(T.riderSeg, _w);
      // Quadratic arc: up the flank and over onto the back.
      const cx = (this.climbFrom.x + _w.x) * 0.5, cz = (this.climbFrom.z + _w.z) * 0.5;
      const cy = Math.max(this.climbFrom.y, _w.y) + this.segments[T.riderSeg].radius * 0.6;
      const e = t * t * (3 - 2 * t);
      const a = 1 - e;
      m.pos.set(
        a * a * this.climbFrom.x + 2 * a * e * cx + e * e * _w.x,
        a * a * this.climbFrom.y + 2 * a * e * cy + e * e * _w.y,
        a * a * this.climbFrom.z + 2 * a * e * cz + e * e * _w.z,
      );
      if (ter) m.pos.y = Math.max(m.pos.y,this.skiFloor(m.pos.x,m.pos.z));
      m.yaw = this.segYaw(T.riderSeg);
      if (t >= 1) {
        this.mode = 'riding';
        this.modeT = 0;
        this.tamed = true;
        this.stamina = 1;
        this.rideBreachT = 10 + this.rng() * 6;
        this.songT = 4;
        G.cam?.setMode(G.combat?.stance==='ranged'?'first':'mount');
        G.events?.emit('singer:hook', { phase: 'riding' });
        G.events?.emit('mount:on', { kind: 'singer', id: this.id });
      }
      return;
    }
    // riding
    this.backPoint(T.riderSeg, _w);
    const gy = ter ? ter.heightAt(_w.x, _w.z) : _w.y;
    // The rider braces as soon as the dive starts. The saddle, ten
    // metres behind the head, may still be climbing at that instant.
    // Follow its actual plate until that plate goes under the sand.
    _w.y = Math.max(_w.y, gy + 0.05);
    m.pos.copy(_w);
    m.yaw = this.segYaw(T.riderSeg);
    m.vel.set(-Math.sin(this.heading) * this.speed, this.vy, -Math.cos(this.heading) * this.speed);
    // Air time on a breach, and the slam back down.
    const base = this.segments[T.riderSeg].radius * (0.95 + (T.headRadius / T.radius) * T.surfaceLift);
    const air = _w.y - gy - base;
    if (air > 6) {
      this.riderAir = true;
      this.riderAirMax = Math.max(this.riderAirMax, air);
    } else if (this.riderAir && air < 1.5) {
      this.riderAir = false;
      const k = clamp((this.riderAirMax + base) / 14, 0.4, 1.3);
      this.riderAirMax = 0;
      G.cam?.shake(T.shakeSlam * k, 0.6);
      haptic('heavy');
      if (typeof G.hitStop === 'function') G.hitStop(0.05);
      G.events?.emit('fx:spawn', { kind: 'sand_burst', x: _w.x, y: gy, z: _w.z, scale: 2 * k });
      G.events?.emit('fx:spawn', { kind: 'dust_ring', x: _w.x, y: gy, z: _w.z, scale: 2.5 * k });
    }
    void dt;
  }

  private endRide(how: 'leap' | 'thrown' | 'drop' | 'none') {
    const T = SINGER_TUNING;
    const m = G.motor;
    const wasRiding = this.mode === 'riding';
    // Clear the body on a deliberate transfer before its segments can bowl the former rider over.
    if (wasRiding && how === 'leap') this.playerHitCd = Math.max(this.playerHitCd, 2);
    this.riderDucked = false;
    this.riderInvulnerable = false;
    this.surging = false;
    this.surgeHeld = false;
    this.winded = false;
    this.diveT = 0;
    if (m && m.state === 'external' && how !== 'none') {
      const vx = -Math.sin(this.heading) * this.speed, vz = -Math.cos(this.heading) * this.speed;
      const lx = -Math.cos(this.heading), lz = Math.sin(this.heading);
      // Leap toward where the stick points (sideways), else to the left.
      let sx = lx, sz = lz;
      const inp = G.input;
      const directed = inp && Math.hypot(inp.move.x, inp.move.y) > 0.3;
      if (directed) {
        const camYaw = G.cam ? G.cam.yaw : this.heading;
        const s = Math.sin(camYaw), c = Math.cos(camYaw);
        const wx = c * inp.move.x - s * inp.move.y, wz = -s * inp.move.x - c * inp.move.y;
        const l = Math.hypot(wx, wz) || 1;
        sx = wx / l;
        sz = wz / l;
      }
      if (how === 'leap') {
        m.vel.set(vx * T.leapKeep + sx * T.leapSide, T.leapUp + Math.max(0, this.vy * 0.5), vz * T.leapKeep + sz * T.leapSide);
        if(wasRiding && this.leash && G.story?.has?.('boss_active')) {
          vaultSinger(m.vel,this.segments[T.riderSeg],T.leapUp,this.heading,sx,sz,directed,m.pos,G.uzur?.shoulder?.beds);
        }
        G.cam?.punch(4);
      } else if (how === 'thrown') {
        m.vel.set(vx * 0.4 + lx * 9, 8, vz * 0.4 + lz * 9);
      } else {
        m.vel.set(vx * 0.3, 2, vz * 0.3);
      }
      m.pos.y += 0.3;
      m.setExternal(false);
      if (how === 'thrown') {
        m.stagger(lx, lz, 9, 0.9);
        G.cam?.shake(0.7, 0.5);
        haptic('heavy');
      }
    } else if (m && m.state === 'external') {
      m.setExternal(false);
    }
    G.cam?.setMode(G.combat?.stance==='ranged'?'first':'third');
    this.camFrame(false);
    if (wasRiding) G.events?.emit('mount:off', how === 'thrown' ? { kind: 'singer', id: this.id, thrown: true } : { kind: 'singer', id: this.id });
    G.events?.emit('singer:hook', { phase: 'lost' });
    if (this.mode === 'riding' && this.leash && G.story?.has?.('boss_active')) {
      // In the finale it stays close for another hook.
      this.underpass.release();
      this.mode = 'boss';
      this.passPhase = 'turn';
      this.modeT = 0;
      if (m) { this.callPt.x = m.pos.x; this.callPt.z = m.pos.z; }
    } else this.goLost();
  }

  private readonly camFollow = { dist: SINGER_TUNING.camDist, height: SINGER_TUNING.camHeight, yaw: 0, tow: 0 };

  private camFrame(on: boolean) {
    const c = G.cam as any;
    if (!c) return;
    if (on) {
      // Come round outside the hooked flank while the rider is still
      // skiing. Cross back to the centre only when both boots clear the lip.
      const tow = 1-smoothstep(.64,1,this.climbProgress);
      const side = this.segYaw(this.hookSeg)+this.hookSide*.94;
      this.camFollow.tow = tow;
      this.camFollow.yaw = this.heading+angleDelta(this.heading,side)*tow;
      // Let the nose climb into the sky without leaving the narrow
      // vertical field of a wide display. The lift follows the actual
      // saddle, including while cresting steep sand outside a breach.
      const noseLift = this.riding ? this.headPos.y-G.motor.pos.y+2.1*Math.max(0,this.headDir.y) : 0;
      const rise = smoothstep(.45,6.25,noseLift);
      this.camFollow.dist = lerp(SINGER_TUNING.camDist+rise*10.85,this.mode==='hooked'?12.8:15.7,tow);
      this.camFollow.height = lerp(SINGER_TUNING.camHeight+rise*3.24,1.82,tow);
      if ('follow' in c) c.follow = this.camFollow;
      if ('roll' in c) c.roll = this.bank * SINGER_TUNING.camRollK;
    } else {
      if ('follow' in c && c.follow === this.camFollow) c.follow = null;
      if ('roll' in c) c.roll = 0;
    }
  }

  private goLost() {
    this.mode = 'lost';
    this.modeT = 0;
    this.depthGoal = 'dive';
    this.finalePass = null;
  }

  private onPlayerHit(p: { target: { id: number; kind: string }; amount: number }) {
    if (this.mode !== 'riding') return;
    const pl = G.player;
    if (!((pl && p.target.id === pl.id) || p.target.kind === 'player')) return;
    if (this.riderInvulnerable) return;
    const maxHp = Number(pl?.maxHp ?? G.rpg?.maxHp ?? 100) || 100;
    if (p.amount >= maxHp * SINGER_TUNING.throwHitFrac) this.endRide('thrown');
  }

  // --- plough / player knock ---------------------------------------------------------------------------------

  private readonly ploughFilter = (a: Actor) => a !== this && a.faction === 'hostile';

  private plough(dt: number) {
    const T = SINGER_TUNING;
    for (const [id, t] of this.ploughCd) {
      const nt = t - dt;
      if (nt <= 0) this.ploughCd.delete(id);
      else this.ploughCd.set(id, nt);
    }
    if (this.speed < 3) return;
    const actors = G.actors;
    const ridden = this.mode === 'riding';
    for (let k = 0; k < T.ploughSegs; k += 2) {
      const s = this.segments[k];
      const top = s.pos.y + s.radius - this.segGround[k];
      if (top < -1) continue; // too deep to touch anything on the surface
      if (actors) {
        actors.inRadius(s.pos.x, s.pos.z, s.radius + T.ploughExtra, this.ploughFilter, _hits);
        for (let i = 0; i < _hits.length; i++) {
          const a = _hits[i];
          if (this.ploughCd.has(a.id)) continue;
          if (a.pos.y > s.pos.y + s.radius + 2) continue; // flyers above it
          this.ploughCd.set(a.id, T.ploughCooldown);
          let dx = a.pos.x - s.pos.x, dz = a.pos.z - s.pos.z;
          const l = Math.hypot(dx, dz) || 1;
          dx = dx / l + s.dir.x * 0.8;
          dz = dz / l + s.dir.z * 0.8;
          const l2 = Math.hypot(dx, dz) || 1;
          const amount = Math.round(T.ploughDamage * clamp(this.speed / 16, 0.5, 1.6));
          _v.set(a.pos.x, a.pos.y + a.height * 0.5, a.pos.z);
          a.takeDamage({
            attacker: ridden ? (G.player ?? null) : null, amount, kind: 'crush',
            dirX: dx / l2, dirZ: dz / l2, knockback: T.ploughKnock, stagger: 2, point: _v,
          });
          this.mouthKick = Math.max(this.mouthKick, 0.8);
          G.events?.emit('fx:spawn', { kind: 'sand_burst', x: a.pos.x, y: a.pos.y, z: a.pos.z, scale: 1.2 });
          if (ridden) {
            G.cam?.shake(0.25, 0.2);
            if (typeof G.hitStop === 'function') G.hitStop(0.035);
          }
        }
      }
      // The wild Singer bowls the player over (never while you are on it).
      const m = G.motor;
      if (m && !this.hasPlayer && this.playerHitCd <= 0 && m.state !== 'external' && m.state !== 'dead') {
        const d = Math.hypot(m.pos.x - s.pos.x, m.pos.z - s.pos.z);
        if (d < s.radius + 1.2 && m.pos.y < s.pos.y + s.radius + 1) {
          this.playerHitCd = 2;
          let dx = m.pos.x - s.pos.x, dz = m.pos.z - s.pos.z;
          const l = Math.hypot(dx, dz) || 1;
          dx /= l;
          dz /= l;
          m.impulse(dx * 10 + s.dir.x * 6, 11, dz * 10 + s.dir.z * 6);
          G.cam?.shake(0.8, 0.5);
          haptic('heavy');
          const pl = G.player;
          if (pl && typeof pl.takeDamage === 'function') {
            const amt = Math.round((Number(pl.maxHp) || 100) * T.playerHitFrac);
            pl.takeDamage({ attacker: this, amount: amt, kind: 'crush', dirX: dx, dirZ: dz, knockback: 10, stagger: 2 });
          }
        }
      }
    }
  }

  // --- cosmetics / prompt ------------------------------------------------------------------------------------

  private cosmetics(dt: number) {
    if (this.songT > 0) this.songT -= dt;
    // While ridden it sings now and then on its own.
    if (this.mode === 'riding' && this.modeT > 0 && Math.floor(this.modeT / 24) !== Math.floor((this.modeT - dt) / 24)) this.songT = 4;
    const songT = this.songT > 0 ? 1 : this.mode === 'called' || this.mode === 'boss' ? 0.35 : 0;
    this.song = damp(this.song, songT, this.songT > 0 ? 2 : 0.8, dt);
    if (this.mouthKick > 0) this.mouthKick = Math.max(0, this.mouthKick - dt * 1.2);
    const rising = this.ballistic && this.vy > 0 ? 1 : 0;
    const mouthT = Math.max(this.mouthKick, rising, this.song * 0.45, this.surging ? 0.5 : 0);
    this.mouthOpen = damp(this.mouthOpen, mouthT, 4, dt);
  }

  private updatePrompt() {
    const m = G.motor;
    let text: string | null = null;
    let action = 'alt';
    if (m && this.mode === 'hooked') {
      text = 'Climb';
      action = 'jump';
    } else if (m && this.mode === 'riding') {
      // Nothing else on screen says how to get off: shown as the ride starts, then now and again.
      text = this.modeT < 8 || this.modeT % 45 > 39 ? 'Hold Jump to leap off' : null;
      action = 'jump';
    } else if (m && this.rideable && m.state !== 'external' && m.state !== 'dead' &&
        m.state !== 'grapple' && !G.combat?.aimedAtGrip && this.surfaced > 0.05) {
      const k = this.hookCandidate(m.pos.x, m.pos.y, m.pos.z);
      if (k >= 0 && this.hasItem('singer_hook')) text = 'Hook the Singer';
    }
    // Only a visible hook prompt may use this press. A targeted ledge
    // holds the same button until release, even during a second pass.
    const inp = G.input;
    if (text === 'Hook the Singer' && inp && !G.paused && inp.pressed('alt') && m) {
      if (this.tryHook(m.pos) === 'hooked') {
        inp.consume('alt');
        text = 'Climb';
        action = 'jump';
      }
    }
    if (text !== this.prompt) {
      const had = this.prompt !== null;
      this.prompt = text;
      if (text) G.events?.emit('ui:prompt', { text, action });
      else if (had) G.events?.emit('ui:prompt', { text: null });
    }
  }

  // --- story cues -----------------------------------------------------------------------------------------------

  private onCue(id: string, arg?: string) {
    if (id === 'singer_call') {
      const p = (arg && POI[arg]) || POI.singers_cradle;
      this.callTo(p.x, p.z);
    } else if (id === 'singer_first_breach') {
      const p = (arg && POI[arg]) || POI.spire_erg;
      // Comes up beside the spire, not through it.
      this.breachNear(p.x + 34, p.z - 26);
    } else if (id === 'singer_surface') {
      const [x, z] = (arg ?? '').split(',').map(Number);
      if (Number.isFinite(x) && Number.isFinite(z)) this.breachNear(x, z);
    } else if (id === 'sleeper_settled' && !G.trials?.current) {
      this.setLeash(null);
      if (this.mode === 'boss') this.goLost();
    }
  }

  /** Is the point within `r` of the player (crudely "on screen")? */
  private playerSees(x: number, z: number, r: number): boolean {
    const m = G.motor;
    return !!m && Math.hypot(m.pos.x - x, m.pos.z - z) < r;
  }

  // --- Actor plumbing -----------------------------------------------------------------------------------------

  protected override resolveDamage(_hit: HitInfo): HitResult {
    return { dealt: 0, killed: false };
  }

  /** A memory changes only its own Singer. The real course and call resume on return. */
  forkMemory(): () => void {
    const copy = new Singer(this.nav);
    copy.loadState(this.saveState());
    this.suspended = true;
    G.singer = copy;
    return () => {
      copy.suspended = true;
      copy.remove = true;
      copy.dispose();
      G.singer = this;
      this.suspended = false;
    };
  }

  saveState() {
    return { tamed: this.tamed };
  }

  loadState(d: { tamed?: boolean } | null | undefined) {
    if (d && typeof d.tamed === 'boolean') this.tamed = d.tamed;
  }

  override dispose(): void {
    for (const f of this.offs) f();
    this.offs.length = 0;
  }
}

const PLAN_KS = [-1, -0.6, -0.3, 0, 0.3, 0.6, 1];

/** Body radius along the spine (u = 0 head .. 1 tail). */
export function radiusAt(u: number): number {
  const T = SINGER_TUNING;
  if (u < 0.12) return lerp(T.headRadius, T.radius, smoothstep(0, 0.12, u));
  if (u < 0.45) return T.radius;
  return lerp(T.radius, T.tailRadius, smoothstep(0.45, 1, u));
}
