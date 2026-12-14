// UZUR-TOR, the Mountain That Walks: the final fight at the Sleeper.
//
// Logic only: a BossSkeleton (same bones as the visual rig) is posed every frame by a small
// animation state machine (PoseMixer + knuckle-walk cycle) and placed on the terrain from its
// planted contacts. The same Pose + root transform drive G.sleeperRig when it exists.
//
//  dormant ─(story:cue sleeper_wakes)─▶ waking (shell breaks, rise, roar; boss:cine cues)
//    ─▶ roam (walks its loop, no attacks) ─(story:cue boss_start)─▶ fight
//  fight phase 1 "Stride": walks at the player, plants, stomps (shock rings), rockfall, torspawn.
//        Four limb cores (leg_fl/fr/bl/br) on the forearms and shins; reachable from the ground
//        while the limb is planted, from whip points on the limb, from the Singer, or by rifle.
//  fight phase 2 "Heart": drops onto its forearms; beam sweeps L→R, then the chest opens
//        (chest_l / chest_r) for UZUR.exposeTime s. A Singer ram slumps it (chest low + open).
//  fight phase 3 "Kneel": kneels; heaves, roars and rockfall; climb to the crown and interact
//        `sleeper_crown` → heart → collapse → boss:defeated → eight quiet seconds → reward.
//
// Player death respawns at the arena edge; broken cores stay broken. If the player is away
// (> UZUR.leaveDist) for UZUR.leaveTime s the fight resets (unbroken cores heal, adds go).

import * as THREE from 'three';
import { CROWN_RITE, CROWN_CUTS, crownHeat } from './crown';
import type { Ball } from '@dimforge/rapier3d-compat';
import { evaded } from '../combat/evade';
import { G } from '../core/g';
import { findOpenGround, isOpenGround, onTerrain, type Spot } from '../core/openGround';
import { wakeSample } from '../combat/wakes';
import { enemies } from '../enemies/util';
import type { PlayerMotor } from '../entities/playerMotor';
import { Actor, type HitInfo, type HitResult, type HitZone } from '../entities/actor';
import type { DamageKind } from '../core/events';
import { angleDelta, clamp, clamp01 } from '../core/math';
import {
  DIM, SLEEPER_CORES, SLEEPER_SCALE,
  POSE_COLLAPSE, POSE_DORMANT, POSE_HEART, POSE_HEART_SLUMP, POSE_BEAM_L, POSE_BEAM_R, POSE_KNEEL,
  POSE_KNEEL_SHRUG, POSE_KNUCKLE, POSE_REAR, POSE_RISE, POSE_SLAM_HIT, POSE_SLAM_WIND, POSE_STAGGER,
  POSE_STAND, POSE_STOMP_DOWN_L, POSE_STOMP_DOWN_R, POSE_STOMP_UP_L, POSE_STOMP_UP_R,
  type BoneName, type Pose,
} from '../entities/sleeperRig';
import { BOSSES } from '../world/cast';
import { LASTWATER_REST, MASSIFS, PLAY_HALF, POI, SLEEPER, TOWN } from '../world/zone';
import { UZUR_TOR } from '../rpg/enemyStats';
import { GROUPS_STATIC, QUERY_WORLD, groundYBelow } from '../core/physics';
import { BONE_NAMES, BossSkeleton, CONTACT, CROWN, LIMBS, type LimbId } from './skeleton';
import { LIFTS, PoseMixer, SWING_LIMB, WALK_KEYS, addPose, copyPose, lerpPose, newPose, smooth } from './uzurPose';
import { StrideStone, crownSeat } from '../render/strideStone';
import type { JointStone } from './stoneGrasp';
import { KnuckleRoll } from './knuckleRoll';
import { LimbClearance } from './limbClearance';
import { Bearing } from './bearing';
import { SignalSweep } from './signalSweep';
import { MountainSurvey } from './survey';
import { Shoulder } from './shoulder';
import { Settling } from './settling';
import { BrokenStride } from './brokenStride';
import { HazardField } from './hazards';
import { P, emitCue, fx, hurtPlayerPercent, rnd, rndRange, shakeAt, snapPlayer, telegraph, yawTo } from './util';

const S = SLEEPER_SCALE;
const FINALE = 'main_10_long_signal';
type Finish = { beat:'heart'|'collapse'|'quiet'; t:number };
interface MountainSave {
  state:'dormant'|'awake'|'dead';
  broken:string[];
  passage?:number;
  finish?:Finish;
  x:number; z:number; yaw:number;
}


// ---------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------

export interface UzurCoreDef {
  id: string;
  name: string;
  hp: number;
  phase: number;
  limb: LimbId | null;
}

/** Single source for statistics and saved identities. */
export const UZUR_CORES: UzurCoreDef[] = UZUR_TOR.cores.map(({id,name,hp,phase},i)=>({
  id,name,hp,phase,limb:LIMBS[i]??null,
}));

/** Damage-kind multipliers on cores (it is stone: crush it, shoot it; whips barely scratch). */
export const CORE_KIND_MULT: Record<DamageKind, number> = {
  blunt: 1.5, crush: 1.5, bullet: 0.47, shock: 1.25, slash: 1, pierce: 0.9, arrow: 1.12, fire: 0.75, whip: 0.5, fall: 0,
};

export const UZUR = {
  level: UZUR_TOR.level,
  coreDefence: 0.2,
  /** Ranged weak hits on the core sphere. */
  coreZoneMult: 2,
  exposeTime: UZUR_TOR.exposeTime,
  gaitPeriod: 6.4,
  turnWalk: 0.1,
  /** Max root rise/fall speed (m/s). */
  maxRise: 7,
  /** Terrain this much higher than under the root is out of the hands' reach (blocked). */
  reachUp: 26,
  turnStand: 0.06,
  /** Phase 1: stop walking when the player is this close to the root. */
  approach: 70,
  walkMin: 6,
  walkMax: 14,
  restTime: 6.5,
  addsEvery: 50,
  addsCap: 3,
  leaveDist: 230,
  leaveTime: 60,
  reengage: 150,
  ramRadius: 24,
  ramCoreFrac: 0.1,
  slumpTime: 7.5,
  beamTick: 0.25,
  beamWidth: 7,
  beamSplash: 7,
  crownRange: 8,
  crownShelter: 10,
  wakeTime: 10,
  heartTime: 4.5,
  collapseTime: 7,
  maxPitch: 0.5,
  maxRoll: 0.3,
  liftMax: 15,
  /** Root clamp (|x|, |z|) and keep-outs. */
  bound: 190,
  townKeep: 120,
};

/** Attack table (seconds; damage as fraction of the player's max hp, rolled by combatMath). */
export const UZUR_ATTACKS = {
  stomp: { windup: 1.45, fall: 0.45, recover: 1.6, r: 16, dmg: UZUR_TOR.attacks.stomp, ring: { to: 70, speed: 22, w: 1.3, dmg: UZUR_TOR.attacks.stomp_ring } },
  slam: { windup: 2.3, fall: 0.5, recover: 2.2, r: 22, dmg: UZUR_TOR.attacks.stomp, ring: { to: 95, speed: 24, w: 1.4, dmg: UZUR_TOR.attacks.stomp_ring } },
  rockfall: { delay: 1.6, r: 5, count: 6, spread: 26, dmg: UZUR_TOR.attacks.rockfall },
  roar: { windup: 1.5, r0: 25, to: 130, speed: 26, w: 1.4, dmg: UZUR_TOR.attacks.roar_wave },
  beam: { aim: 1.6, sweep: 5.0, end: 1.4, dmg: UZUR_TOR.attacks.signal_beam },
  shrug: { windup: 1.6, hold: 0.7, recover: 1.6, dmg: 0.15 },
} as const;

/** Loop route while roaming (never within UZUR.townKeep of Lastwater, clear of the mesas). */
export const UZUR_ROUTE: readonly [number, number][] = [
  // Open sand west of its plateau, clear of the Farseer, the Pulpit and Kite Roost (its hands
  // reach ~92 m ahead and ±40 m to the sides).
  // A long east-west loop: legs run along x, so the reach ahead stays on open sand.
  [15, -140], [-20, -136], [-60, -138], [-100, -145], [-60, -152], [-20, -150],
];

const KEEP_OUTS: { x: number; z: number; r: number }[] = [{ x: TOWN.x, z: TOWN.z, r: UZUR.townKeep }];
/** Its own plateau: steep rims make a bad stage. Walk targets only (it starts up there). */
const PLATEAU = { x: 148, z: -178, r: 82 };
// Already down in a save from an older terrain revision. This bearing
// keeps both approaches and the full shoulder traverse on the low sand.
const LOW_BASIN = { x:-25, z:-137, yaw:Math.PI/2 };
for (const m of MASSIFS) {
  const near = Math.hypot(m.x - SLEEPER.x, m.z - SLEEPER.z) < 260;
  if (near) KEEP_OUTS.push({ x: m.x, z: m.z, r: Math.max(m.rx, m.rz) + (m.kind === 'pinnacle' ? 42 : 45) });
}

// ---------------------------------------------------------------------------------------------
// Core actor
// ---------------------------------------------------------------------------------------------

export class UzurCore extends Actor {
  kind = 'boss_core';
  readonly bossId = BOSSES.sleeper.id;
  readonly def: UzurCoreDef;
  readonly index: number;
  readonly zone: HitZone;
  readonly center = new THREE.Vector3();
  /** The daylight split at the back of either fist, visible during load. */
  readonly split:HitZone={id:'knuckle',center:new THREE.Vector3(),radius:3.94,mult:1.62,active:false};
  readonly splitLocal=[0,0,0];
  exposed = false;
  loaded=false;
  broken = false;
  impactFx = 'stone_chips';
  onBreak: ((c: UzurCore) => void) | null = null;
  /** Damage taken (tests). */
  taken = 0;

  constructor(def: UzurCoreDef, index: number) {
    super();
    this.def = def;
    this.index = index;
    this.name = def.name;
    this.level = UZUR.level;
    this.rank = 'boss';
    this.faction = 'hostile';
    this.maxHp = this.hp = def.hp;
    const r = SLEEPER_CORES.find((c) => c.id === def.id)?.radius ?? 5 * S;
    this.radius = r;
    this.height = r * 2;
    this.zone = { id: 'core', center: this.center, radius: r * 0.85, mult: UZUR.coreZoneMult, active: false };
    this.zones.push(this.zone);
    if(index<2)this.zones.push(this.split);
    this.targetable = false;
  }

  get defence(): number {
    return UZUR.coreDefence;
  }

  get frac(): number {
    return this.broken ? 0 : this.hp / this.maxHp;
  }

  update(_dt: number): void {
    /* positioned by UzurTor */
  }

  override aimPoint(out:THREE.Vector3) {
    const eye=G.motor?.pos;
    const other=this.zones[1];
    if(eye && other?.active && eye.distanceTo(other.center)+2.4<eye.distanceTo(this.center))return out.copy(other.center);
    return out.copy(this.center);
  }

  protected override resolveDamage(hit: HitInfo): HitResult {
    if (this.broken || !this.exposed) return { dealt: 0, killed: false, blocked: true };
    const player=hit.attacker===G.player;
    const launch=player && (G.motor as PlayerMotor)?.fromWake;
    const angle=player && this.index>=4 && G.uzur?.supportId===(this.index===4?'rib_r':'rib_l');
    const weight=player && this.loaded;
    const bonus=(launch?1.95:1)*(angle?1.82:weight?1.34:1);
    const amt = Math.round(hit.amount * bonus * (CORE_KIND_MULT[hit.kind] ?? 1));
    // Cores never "die" as actors (no combat kill rewards); hp floor 1, then they break.
    const dealt = Math.max(0, Math.min(amt, this.hp - 1));
    return { dealt, killed: false, weak: hit.zone==='core' || hit.zone==='knuckle' || hit.zone==='heel' || launch || angle };
  }

  protected override onDamaged(_hit: HitInfo, res: HitResult): void {
    this.taken += res.dealt;
    if(res.dealt>0)G.sleeperRig?.cores?.[this.index]?.impact?.(this.hp<=1?0:this.frac);
    if (!this.broken && this.hp <= 1) {
      this.broken = true;
      this.hp = 0;
      this.alive = false;
      this.targetable = false;
      this.zone.active = false;
      this.onBreak?.(this);
    }
  }

  /** Damage that bypasses exposure (Singer rams). */
  forceDamage(amount: number): void {
    if (this.broken) return;
    const was = this.exposed;
    this.exposed = true;
    this.takeDamage({ attacker: null, amount, kind: 'crush' });
    this.exposed = was && !this.broken;
  }
}

/** A non-targetable stand-in for the whole body (events, attacker of player hits). */
class UzurBody extends Actor {
  kind = 'boss';
  readonly bossId = BOSSES.sleeper.id;
  constructor() {
    super();
    this.name = BOSSES.sleeper.name;
    this.level = UZUR.level;
    this.rank = 'boss';
    this.targetable = false;
    this.radius = 30;
    this.height = 120;
  }
  update(): void {}
}

// ---------------------------------------------------------------------------------------------
// Collider segments
// ---------------------------------------------------------------------------------------------

interface Seg {
  bone: BoneName;
  a: [number, number, number];
  b: [number, number, number];
  r: number;
  A: THREE.Vector3;
  B: THREE.Vector3;
  pA: THREE.Vector3;
  pB: THREE.Vector3;
  half: number;
  body: any;
  col: any;
}

interface FingerPlate extends Plate {
  part:JointStone;
  active:boolean;
}
/** A kinematic body carrying the convex hulls of a bone's rock chunks. */
interface Plate {
  bone: BoneName;
  body: any;
  cols: any[];
  /** Bone transform at the last sync and the one before (what carries a rider). */
  cur: THREE.Matrix4;
  prev: THREE.Matrix4;
  /** Rock points in bone space (kept for the hands and feet: their footprint when planted). */
  pts: Float32Array[];
}

function segDefs(): { bone: BoneName; a: [number, number, number]; b: [number, number, number]; r: number }[] {
  const out: { bone: BoneName; a: [number, number, number]; b: [number, number, number]; r: number }[] = [];
  for (const side of ['L', 'R'] as const) {
    out.push({ bone: `arm${side}`, a: [0, 0, 0], b: [0, -DIM.upperArm, 0], r: 6 * S });
    out.push({ bone: `fore${side}`, a: [0, 0, 0], b: [0, -DIM.forearm, 0], r: 5 * S });
    out.push({ bone: `hand${side}`, a: [0, 0, 0], b: [0, -11 * S, -4 * S], r: 5 * S });
    out.push({ bone: `thigh${side}`, a: [0, 0, 0], b: [0, -DIM.thigh, 0], r: 7 * S });
    out.push({ bone: `shin${side}`, a: [0, 0, 0], b: [0, -DIM.shin, 0], r: 5 * S });
    out.push({ bone: `foot${side}`, a: [0, -2 * S, 2 * S], b: [0, -3 * S, -8 * S], r: 4.5 * S });
  }
  out.push({ bone: 'pelvis', a: [-DIM.hipW, 0, 0], b: [DIM.hipW, 0, 0], r: 9 * S });
  out.push({ bone: 'spine', a: [0, 0, 0], b: [0, DIM.abdomen, 0], r: 10 * S });
  out.push({ bone: 'chest', a: [0, 0, 0], b: [0, DIM.chest, 0], r: 9 * S });
  out.push({ bone: 'chest', a: [-DIM.shoulderW, DIM.chest * 0.8, 0], b: [DIM.shoulderW, DIM.chest * 0.8, 0], r: 7 * S });
  out.push({ bone: 'head', a: [0, 2 * S, 0], b: [0, DIM.head * 0.8, -DIM.head * 0.4], r: 7 * S });
  return out;
}

/** Grapple points that ride on the bones: [bone, local, phases enabled (bitmask 1|2|4 = p1|p2|p3)]. */
const GRAPPLE_DEFS: { id: string; bone: BoneName; p: [number, number, number]; phases: number }[] = [
  { id: 'core_fl', bone: 'foreL', p: [-7 * S, -DIM.forearm * 0.7, -2 * S], phases: 1 },
  { id: 'core_fr', bone: 'foreR', p: [7 * S, -DIM.forearm * 0.7, -2 * S], phases: 1 },
  { id: 'core_bl', bone: 'shinL', p: [-7 * S, -DIM.shin * 0.62, -2 * S], phases: 1 },
  { id: 'core_br', bone: 'shinR', p: [7 * S, -DIM.shin * 0.62, -2 * S], phases: 1 },
  { id: 'elbow_l', bone: 'foreL', p: [-6 * S, 0, 3 * S], phases: 7 },
  { id: 'elbow_r', bone: 'foreR', p: [6 * S, 0, 3 * S], phases: 7 },
  { id: 'arm_lo_l', bone: 'armL', p: [-7.5 * S, -DIM.upperArm * 0.75, 2 * S], phases: 6 },
  { id: 'arm_lo_r', bone: 'armR', p: [7.5 * S, -DIM.upperArm * 0.75, 2 * S], phases: 6 },
  { id: 'arm_hi_l', bone: 'armL', p: [-7.5 * S, -DIM.upperArm * 0.35, 2 * S], phases: 6 },
  { id: 'arm_hi_r', bone: 'armR', p: [7.5 * S, -DIM.upperArm * 0.35, 2 * S], phases: 6 },
  { id: 'haunch_l', bone: 'thighL', p: [-9 * S, -DIM.thigh * 0.4, 0], phases: 4 },
  { id: 'haunch_r', bone: 'thighR', p: [9 * S, -DIM.thigh * 0.4, 0], phases: 4 },
  { id: 'shoulder_l', bone: 'armL', p: [-4 * S, 8 * S, 3 * S], phases: 6 },
  { id: 'shoulder_r', bone: 'armR', p: [4 * S, 8 * S, 3 * S], phases: 6 },
  { id: 'ledge_l', bone: 'chest', p: [-15 * S, DIM.chest * 0.42, -10 * S], phases: 2 },
  { id: 'ledge_r', bone: 'chest', p: [15 * S, DIM.chest * 0.42, -10 * S], phases: 2 },
  { id: 'back', bone: 'spine', p: [0, DIM.abdomen * 0.6, 11.5 * S], phases: 4 },
  // Kneeling, the head hangs in front of the crown: jaw (~14 m) and brow (~26 m) are the way up.
  // (On the flanks of the head capsule, so the cord has a clear line from the sand.)
  { id: 'jaw_l', bone: 'head', p: [-9.5 * S, DIM.head * 0.75, -DIM.head * 0.38], phases: 4 },
  { id: 'jaw_r', bone: 'head', p: [9.5 * S, DIM.head * 0.75, -DIM.head * 0.38], phases: 4 },
  { id: 'brow_l', bone: 'head', p: [-9.5 * S, DIM.head * 0.2, -DIM.head * 0.1], phases: 4 },
  { id: 'brow_r', bone: 'head', p: [9.5 * S, DIM.head * 0.2, -DIM.head * 0.1], phases: 4 },
  { id: 'crown_l', bone: 'chest', p: [-9 * S, CROWN.p[1] + 2 * S, CROWN.p[2]], phases: 4 },
  { id: 'crown_r', bone: 'chest', p: [9 * S, CROWN.p[1] + 2 * S, CROWN.p[2]], phases: 4 },
  { id: 'crown', bone: 'chest', p: [CROWN.p[0], CROWN.p[1] + 2 * S, CROWN.p[2] + 2.5 * S], phases: 4 },
  // The last hop: the edges of its back either side of the crown (placed by perchCrown as it kneels).
  { id: 'lip_l', bone: 'chest', p: [-14 * S, CROWN.p[1], CROWN.p[2]], phases: 4 },
  { id: 'lip_r', bone: 'chest', p: [14 * S, CROWN.p[1], CROWN.p[2]], phases: 4 },
];

// ---------------------------------------------------------------------------------------------

type State = 'dormant' | 'waking' | 'roam' | 'fight' | 'heart' | 'collapse' | 'dead';
type Move =
  | 'none' | 'walk' | 'plant' | 'stomp' | 'slam' | 'stagger' | 'enter2' | 'beam_aim' | 'beam' | 'beam_end'
  | 'vent' | 'slump' | 'enter3' | 'kneel' | 'shrug' | 'roar';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _tr = { x: 0, y: 0, z: 0 };
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _h = [0, 0, 0, 0];
const _w = [0, 0, 0, 0];
const _need = [0, 0, 0, 0];
const _l0 = [0, 0, 0, 0];
/** Contact rise (m) of each POSE_LIFT_* at weight 1 (fore 12.7, hind 18.3). */
const LIFT_H = [12.7, 12.7, 18.3, 18.3];
const IDENTITY={x:0,y:0,z:0,w:1};
const _mouthLocal = new THREE.Vector3(0, DIM.head * 0.45, -DIM.head * 0.6);
const _mouthDir = new THREE.Vector3(0, -0.35, -1).normalize();

export class UzurTor {
  readonly skel = new BossSkeleton();
  readonly shuffle = new BrokenStride();
  readonly shoulder = new Shoulder(this);
  readonly sweep = new SignalSweep(this);
  readonly bearing = new Bearing(this);
  private surveyView?:MountainSurvey;

  /** Inspect reach and physical support on the live development rig. */
  survey(on=true){
    if(import.meta.env.DEV){
      this.surveyView?.dispose();
      this.surveyView=on && G.scene ? new MountainSurvey(G.scene) : undefined;
      this.surveyView?.update(this);
      return this.surveyView;
    }
  }

  private loose?:StrideStone;
  get onBoard() { return !!this.shoulder.support; }
  get supportBone() { return this.onBoard?'chest':null; }
  get supportNormal() { return this.shoulder.normal; }
  get supportId() { return this.shoulder.support?.id; }
  private readonly shambleOrigin = new THREE.Vector3();
  readonly mixer = new PoseMixer(POSE_DORMANT, 'dormant');
  /** The pose applied this frame (mixer + terrain fixes). */
  readonly final = newPose();
  private readonly slamWind = newPose();
  private readonly liftFix: number[] = [0, 0, 0, 0];
  readonly hazards = new HazardField();
  readonly cores: UzurCore[] = [];
  readonly body = new UzurBody();
  readonly name = BOSSES.sleeper.name;
  readonly title = BOSSES.sleeper.title;

  state: State = 'dormant';
  phase = 0;
  stateT = 0;
  move: Move = 'none';
  moveT = 0;
  private moveStep = 0;

  /** Root transform (feet / planted contacts at the terrain). */
  readonly root = new THREE.Vector3(SLEEPER.x, 0, SLEEPER.z);
  yaw = 0;
  pitch = 0;
  roll = 0;
  /** Per-limb: planted on the ground this frame. */
  readonly planted: boolean[] = [true, true, true, true];
  readonly contacts: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly localC: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly prevLocalC: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly liftW: number[] = [0, 0, 0, 0];
  readonly limbWeak: boolean[] = [false, false, false, false];
  readonly crown = new THREE.Vector3();
  readonly settling=new Settling();
  private seat?:THREE.Group;
  readonly ritual={feet:new THREE.Vector3(),palm:new THREE.Vector3(),yaw:0};
  private struck=false;
  private readonly ritualEye=new THREE.Vector3();
  private readonly ritualLook=new THREE.Vector3();
  readonly mouth = new THREE.Vector3();
  readonly firstCry = new THREE.Vector4(0,0,0,-1);
  readonly beamHit = new THREE.Vector3();

  private gait = 0;
  private headingClock=0;
  private clearing:number|null=null;
  private heading=0;
  /** Seconds the hands have been blocked from walking on (phase 1 plants instead). */
  blockedT = 0;
  private blockTurn = 1;
  private wantYaw = 0;
  private routeIdx = 0;
  private walkT = 0;
  /** Seconds after the kill until the zone's packs return. */
  private calmT = 0;
  /** Consuming the Heart commits the finale. Its remaining performance and
   * reward must survive a save, independently of the quest wait timer. */
  private rewardIn=0;
  private resume:Finish['beat']|'legacy'|null=null;
  private restT = 0;
  private addsT = 20;
  private rockT = 0;
  private bowYaw = 0;
  private anchorX=NaN;
  private anchorZ=NaN;
  private stillT=0;
  private rainCd=0;
  private leaveT = 0;
  private cycle = 0;
  private stompSide: 0 | 1 = 0;
  private readonly stompAt = new THREE.Vector3();
  private shellT = -1;
  private wakeCues = 0;
  private shellYaw=0;
  private shellHeight=0;
  private nextVoice=0;
  private onApproach=false;
  private approachT=0;
  private fightQueued = false;
  private crownPrompt = false;
  private freshPlacement=false;
  private rigDormantY = NaN;
  private savedRespawn: { x: number; z: number; yaw?: number } | null = null;
  private readonly recoil = new LimbClearance();
  private transferTime=0;
  private readonly knuckles = [new KnuckleRoll(false),new KnuckleRoll(true)];
  private readonly segs: Seg[] = [];
  private collidersOn = false;
  private crest?:Ball;
  private readonly fingers:FingerPlate[]=[];
  private readonly plates: Plate[] = [];
  private readonly plateOf = new Map<number, Plate>();
  /** How far the rock of each planted hand or foot reaches from its contact point at ground level (0: not measured). */
  private readonly plantR = [0, 0, 0, 0];
  /** The crown in chest space; kneeling, it is perched on whatever rock is uppermost there (perchCrown). */
  private readonly crownP: [number, number, number] = [CROWN.p[0], CROWN.p[1], CROWN.p[2]];
  private perchT = 0;
  private readonly gps: { def: (typeof GRAPPLE_DEFS)[number]; p: [number, number, number]; gp: { pos: THREE.Vector3; enabled: boolean } }[] = [];
  private unsub: (() => void)[] = [];
  /** Telemetry for tests. */
  readonly log = {
    phaseStart: [] as number[], fightT: 0, attacks: {} as Record<string, number>, rams: 0, coreBreaks: [] as string[],
    maxRootStep: 0, resets: 0, maxCarry: 0,
  };
  fightT = 0;
  /** Seconds since the boss became active (wake). */
  activeT = 0;

  constructor() {
    UZUR_CORES.forEach((d, i) => {
      const c = new UzurCore(d, i);
      c.onBreak = (cc) => this.onCoreBreak(cc);
      this.cores.push(c);
    });
    const rig = G.sleeperRig;
    if (rig?.root) {
      this.root.copy(rig.root.position);
      this.yaw = rig.root.rotation.y;
      this.rigDormantY = rig.root.position.y;
    } else {
      this.root.y = G.terrain ? G.terrain.heightAt(SLEEPER.x, SLEEPER.z) : 0;
      this.yaw = yawTo(-SLEEPER.x, -SLEEPER.z);
      this.rigDormantY = this.root.y;
    }
    this.pose(0);
    this.walkRootMotion(0);
    for (let i = 0; i < 4; i++) this.prevLocalC[i].copy(this.localC[i]);
  }

  /** Register actors, colliders, grapple points and event hooks. */
  init(): void {
    const actors = G.actors;
    if (actors) for (const c of this.cores) actors.add(c);
    const spire=G.sleeperRig?.spire;
    if(spire) {
      // An active spire clears the traversal slot. Set before baking the
      // bone-local hulls so its collision and visible stones always agree.
      spire.position.set(0,42,24);
      spire.rotation.x=1.49;
      this.seat=crownSeat(G.sleeperRig);
    }
    this.buildColliders();
    const gpm = G.grapplePoints;
    if (gpm?.add) {
      for (const def of GRAPPLE_DEFS) {
        const gp = gpm.add(0, -999, 0, 'boss', `uzur_${def.id}`);
        gp.enabled = false;
        this.gps.push({ def, p: [def.p[0], def.p[1], def.p[2]], gp });
      }
    }
    this.snapToRock();
    this.shoulder.init();
    this.bearing.init();
    if(import.meta.env.DEV && typeof location!=='undefined' && new URLSearchParams(location.search).get('survey')==='tor')this.survey();
    if(this.seat && G.sleeperRig?.root?.parent)this.loose=new StrideStone(G.sleeperRig,this.seat);
    const ev = G.events;
    if (!ev) return;
    this.unsub.push(ev.on('story:cue', (c) => {
      if (c.id === 'sleeper_wakes') this.wake();
      else if (c.id === 'boss_start') this.startFight();
      else if (c.id === 'sleeper_falls' && this.state !== 'collapse' && this.state !== 'dead') this.startCollapse();
    }));
    this.unsub.push(ev.on('world:interact', (e) => {
      if (e.id === 'sleeper_crown') this.driveHeart();
    }));
    this.unsub.push(ev.on('player:died', () => this.onPlayerDied()));
    this.unsub.push(ev.on('player:respawn', () => this.onPlayerRespawn()));
  }

  dispose(): void {
    for (const u of this.unsub) u();
    this.unsub.length = 0;
    if(import.meta.env.DEV)this.survey(false);
    this.loose?.dispose();
    this.seat?.removeFromParent();
    for(const root of this.seat?.children??[])(root as THREE.Mesh).geometry.dispose();
    this.shoulder.dispose();
    if (G.physics) {
      for(const s of this.segs) if(s.body)G.physics.removeRigidBody(s.body);
      for(const p of this.plates) G.physics.removeRigidBody(p.body);
      for(const p of this.fingers) G.physics.removeRigidBody(p.body);
    }
    G.sleeperRig?.grasp?.clear();
    this.segs.length=this.plates.length=this.fingers.length=0;
    this.plateOf.clear();
  }

  get active(): boolean {
    return this.state === 'fight' || this.state === 'heart';
  }

  get brokenLegs(): number {
    let n = 0;
    for (let i = 0; i < 4; i++) if (this.cores[i].broken) n++;
    return n;
  }

  get brokenChest(): number {
    return (this.cores[4].broken ? 1 : 0) + (this.cores[5].broken ? 1 : 0);
  }

  get hpFrac(): number {
    let a = 0, b = 0;
    for (const c of this.cores) { a += c.broken ? 0 : c.hp; b += c.maxHp; }
    return b > 0 ? a / b : 0;
  }

  /** Save data: broken cores, whether it is up or down, and where it stands. */
  serialize(): MountainSave {
    const finish:Finish|undefined=this.state==='heart'||this.state==='collapse'
      ? { beat:this.state,t:this.stateT }
      : this.rewardIn>0?{ beat:'quiet',t:8-this.rewardIn }:undefined;
    const st = this.state === 'dormant' ? 'dormant' : this.state === 'dead' || this.state === 'collapse' || this.state === 'heart' ? 'dead' : 'awake';
    return { ...(finish?{finish}:{}), ...(this.onApproach?{passage:this.approachT}:{}), broken: this.cores.filter((c) => c.broken).map((c) => c.def.id), state: st, x: this.root.x, z: this.root.z, yaw: this.yaw };
  }

  private clearFooting(){
    this.shoulder.clear();
    this.settling.reset();
    this.bearing.reset();
    this.recoil.reset();
    this.transferTime=0;
    for(const roll of this.knuckles)roll.reset();
    this.hazards.clear();
    G.wakes?.clear?.(this.body.id);
    this.sweep.clear();
    this.liftFix.fill(0);
    this.liftW.fill(0);
    this.plantR.fill(0);
  }

  /** A world change drops the old transform. A walking body starts at
   * its ledge, a fallen one in a surveyed basin with both elbows clear. */
  restore(d: { finish?:Finish; passage?:number; broken?: string[]; state?: string; x?: number; z?: number; yaw?: number } | null, sameWorld = true): void {
    if (!d || typeof d !== 'object') return;
    this.clearFooting?.();
    this.rewardIn=this.calmT=0;
    this.struck=false;
    this.resume=null;
    this.onApproach=d.state==='awake' && Number.isFinite(d.passage) && d.passage!<65;
    this.approachT=this.onApproach?clamp(d.passage!,0,65):0;
    const broken = Array.isArray(d.broken) ? d.broken : [];
    for (const c of this.cores) {
      const b = broken.includes(c.def.id);
      c.broken = b;
      c.alive = !b;
      c.hp = b ? 0 : c.maxHp;
      const rig = G.sleeperRig;
      const socket=rig?.cores?.[c.index];
      if(socket){
        socket.alive=!b;
        socket.reset?.(!b);
      }
    }
    for (let i = 0; i < 4; i++) this.limbWeak[i] = this.cores[i].broken;
    if (d.state !== 'awake' && d.state !== 'dead') return; // 'dormant', missing or unknown
    const lim = PLAY_HALF - 6;
    const placed=sameWorld && Number.isFinite(d.x) && Number.isFinite(d.z);
    if (placed) {
      this.root.x = Math.max(-lim, Math.min(lim, d.x!));
      this.root.z = Math.max(-lim, Math.min(lim, d.z!));
    }
    if (sameWorld && Number.isFinite(d.yaw)) this.yaw = d.yaw!;
    if(!placed && d.state==='awake' && this.brokenLegs===4) {
      this.root.x=LOW_BASIN.x;
      this.root.z=LOW_BASIN.z;
      this.yaw=LOW_BASIN.yaw;
    }
    const rig = G.sleeperRig;
    try {
      rig?.setShellIntact?.(false);
      if (rig?.shellGroup) rig.shellGroup.visible = false;
    } catch { /* ignore */ }
    this.phase = 0;
    this.pitch=this.roll=this.blockedT=this.gait=0;
    this.freshPlacement=true;
    if (d.state === 'dead') {
      this.phase = 4;
      const collapse=this.settling?.choose?.(this.root,this.yaw)??POSE_COLLAPSE;
      const f=d.finish;
      const t=Number.isFinite(f?.t)?f!.t:0;
      if(f?.beat==='heart') {
        this.resume='heart';
        this.phase=3;
        this.move='kneel';
        this.enterState('heart');
        this.stateT=clamp(t,0,UZUR.heartTime-.2);
        this.moveStep=this.stateT<1.2?0:1;
        this.mixer.snap(this.moveStep===0?POSE_KNEEL:POSE_KNEEL_SHRUG,'kneel');
        if(this.moveStep===0)this.mixer.play(POSE_KNEEL_SHRUG,1.2,'heart_spasm');
        else this.mixer.play(POSE_KNEEL,1.5,'kneel');
        this.mixer.update(this.moveStep===0?this.stateT:this.stateT-1.2);
      }else if(f?.beat==='collapse') {
        this.resume='collapse';
        this.enterState('collapse');
        this.stateT=clamp(t,0,UZUR.collapseTime-.05);
        this.mixer.snap(POSE_KNEEL,'kneel');
        this.mixer.play(collapse,UZUR.collapseTime,'collapse');
        this.mixer.update(this.stateT);
      }else {
        this.mixer.snap(collapse, 'collapse');
        this.enterState('dead');
        this.resume=f?.beat==='quiet'?'quiet':'legacy';
        if(this.resume==='quiet')this.rewardIn=8-clamp(t,0,7.999);
      }
    } else {
      this.enterState('roam');
      this.waitForReturn(true);
    }
    if (rig) rig.awake = this.state === 'dead' ? 0 : 1;
  }

  // -------------------------------------------------------------------------------------------
  // Story hooks
  // -------------------------------------------------------------------------------------------

  wake(): void {
    if (this.state !== 'dormant') return;
    this.enterState('waking');
    // nothing that lives here stays to watch a mesa stand up: the zone's packs clear out under the wake shot
    G.spawner?.setSuppressed?.(true);
    this.shellT = 0;
    this.firstCry.w=-1;
    this.wakeCues = this.nextVoice = 0;
    this.shellYaw=this.yaw;
    this.shellHeight=this.root.y;
    this.onApproach=true;
    this.approachT=0;
    fx('uzur_wake',this.root.x,this.root.y+96,this.root.z,10);
    const rig = G.sleeperRig;
    try { rig?.setShellIntact?.(false); } catch { /* ignore */ }
    G.events?.emit('ui:banner', { title: this.name, sub: this.title, kind: 'boss' });
  }

  startFight(): void {
    if (this.state === 'dead' || this.state === 'collapse' || this.state === 'heart') return;
    if (this.state === 'dormant') this.wake();
    if (this.state === 'waking') { this.fightQueued = true; return; }
    if (this.state === 'fight') return;
    this.enterState('fight');
    G.spawner?.setSuppressed?.(true);
    this.fightQueued = false;
    const ph = this.cores[5].broken && this.cores[4].broken ? 3 : this.brokenLegs >= 4 ? 2 : 1;
    this.phase = 0;
    this.setPhase(ph, true);
    const pl = G.player;
    if (pl?.respawnPoint && !this.savedRespawn) this.savedRespawn = { x: pl.respawnPoint.x, z: pl.respawnPoint.z, yaw: pl.respawnYaw };
    this.callRide();
  }

  private callRide() {
    if (this.phase>2) return;
    const singer=G.singer;
    const p=G.motor?.pos;
    // The boss is often on an inaccessible mesa with the player more
    // than 100 m away. Leave the lead pass at the reached sand instead.
    const landing=p && !singer?.hasPlayer && singer?.canCallAt?.(p.x,p.z) ? p : undefined;
    singer?.summonForBoss?.(this.root.x,this.root.z,landing);
    // The first broadside takes several seconds to surface and bring an
    // exposed segment within lash range. Do not punish waiting at the
    // Caller as camping. This only defers the first overhead stones.
    const pass=singer?.callerSpot;
    if(pass && p && Math.hypot(p.x-pass.x,p.z-pass.z)<17)this.rainCd=Math.max(this.rainCd,10.5);
  }

  private shelteredInTown() {
    return P.has && P.alive && !G.singer?.hasPlayer && !G.trials?.current &&
      Math.hypot(P.x-TOWN.x,P.z-TOWN.z) < TOWN.r+3;
  }

  private setPhase(ph: number, resume = false): void {
    if (ph === this.phase) return;
    this.phase = ph;
    this.headingClock=0;
    this.clearing=null;
    this.anchorX=NaN;
    this.stillT=0;
    this.rainCd=3.7;
    if(ph>=2){
      this.onApproach=false;
      this.hazards.clear();
      this.sweep.clear();
      G.spawner?.despawnTag?.('uzur_adds');
    }
    this.liftW.fill(0);
    if (ph===2) {
      this.shuffle.reset();
      this.shambleOrigin.copy(this.root);
    }
    this.log.phaseStart[ph] = this.fightT;
    const names = ['', 'Stride', 'Heart', 'Kneel'];
    G.events?.emit('boss:phase', { phase: ph, name: names[ph] });
    if (ph === 1) this.startMove('walk');
    else if (ph === 2) {
      this.startMove('enter2');
      if(!resume)this.callRide();
    } else if (ph === 3) this.startMove('enter3');
    if(ph>=2 && !this.onBoard && !this.shoulder.transfer)this.cine(ph===2?'uzur_heart':'uzur_kneel',3.2);
  }

  // -------------------------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    snapPlayer();
    this.stateT += dt;
    this.moveT += dt;
    if (this.calmT > 0 && (this.calmT -= dt) <= 0) {
      // the zone fills back in from a distance, not as a pack appearing at the victor's feet
      if (P.has) G.spawner?.clearAround?.(P.x, P.z, 70, 180);
      G.spawner?.setSuppressed?.(false);
    }
    // Crossing the gate on foot ends the pursuit. A roaming mountain
    // coming within 150 m cannot start dropping stones on a named rest.
    if(this.state==='fight' && !this.onApproach && this.shelteredInTown() &&
       !this.playerOnBoss() && this.reachedFinale())this.resetFight();
    this.hazards.update(dt);
    if (this.state !== 'dormant') this.activeT += dt;
    if(this.onApproach) {
      const before=this.approachT;
      this.approachT+=dt;
      if(!this.sweep.active && this.approachT>=58.7 && this.approachT<63.4)this.sweep.resumeRoad(Math.max(0,before-58.7));
    }
    if (this.shotTrack > 0) {
      this.shotTrack -= dt;
      const cine = (G.cam as any)?.cine as { active: boolean; look: THREE.Vector3 } | undefined;
      if (cine?.active) {
        this.skel.point('chest', 0, 0, 0, _v);
        cine.look.lerp(_v, 1 - Math.exp(-2.5 * dt));
      }
    }

    switch (this.state) {
      case 'dormant':
        break;
      case 'waking':
        this.updateWake(dt);
        break;
      case 'roam':
        this.updateRoam(dt);
        break;
      case 'fight':
        this.fightT += dt;
        this.log.fightT = this.fightT;
        this.updateFight(dt);
        this.checkLeave(dt);
        break;
      case 'heart':
        if(!this.resume)this.updateHeart(dt);
        break;
      case 'collapse': {
        if (!this.resume && this.stateT >= UZUR.collapseTime) this.enterState('dead');
        break;
      }
      case 'dead':
        if(!this.resume && this.rewardIn>0 && (this.rewardIn-=dt)<=0)this.reward();
        break;
    }
    this.pose(dt);
    this.walkRootMotion(dt);
    this.ground(dt);
    this.clearRider(dt);
    this.place();
    this.syncCores();
    this.bearing.update(dt,this.liftW);
    this.shoulder.update(dt);
    this.sweep.update(dt);
    this.syncColliders(dt);
    this.perchCrown(dt);
    if(this.phase===3 && this.shoulder.enabled)this.placeRitual();
    this.syncGrapple();
    this.syncRig();
    this.settling.update(this,dt);
    this.loose?.update(this);
    if(import.meta.env.DEV)this.surveyView?.update(this);
    this.crownInteract();
    if(this.resume)this.continueEnding();
    else if(this.state==='dead' && this.stateT===0)this.settle();
  }

  private enterState(s: State): void {
    this.state = s;
    this.stateT = 0;
  }

  private startMove(m: Move): void {
    this.clearing=null;
    this.move = m;
    this.moveT = 0;
    this.moveStep = 0;
    this.log.attacks[m] = (this.log.attacks[m] ?? 0) + 1;
    const mx = this.mixer;
    switch (m) {
      case 'walk': mx.playWalk(1.4); this.walkT = 0; this.blockedT = 0; break; // a fresh walk tries its new facing: left over, a long block ended every later walk on its first frame
      case 'plant': mx.play(POSE_KNUCKLE, 1.3, 'knuckle'); this.restT = 0; break;
      case 'stagger': mx.play(POSE_STAGGER, 0.7, 'stagger'); break;
      case 'enter2': mx.play(POSE_STAGGER, 1.0, 'stagger'); break;
      case 'beam_aim': mx.play(POSE_BEAM_L, UZUR_ATTACKS.beam.aim, 'beam_l'); break;
      case 'beam': mx.play(POSE_BEAM_L, 0.2, 'beam_sweep', POSE_BEAM_R); break;
      case 'beam_end': mx.play(POSE_HEART, UZUR_ATTACKS.beam.end, 'heart'); break;
      case 'vent': mx.play(POSE_HEART, 0.8, 'heart'); break;
      case 'slump': mx.play(POSE_HEART_SLUMP, 0.8, 'heart_slump'); break;
      case 'enter3': this.bowYaw=this.planBow(); mx.play(POSE_HEART_SLUMP, 1.5, 'heart_slump'); break;
      case 'kneel': mx.play(POSE_KNEEL, 1.6, 'kneel'); break;
      case 'shrug': mx.play(POSE_KNEEL_SHRUG, UZUR_ATTACKS.shrug.windup, 'kneel_shrug'); break;
      case 'roar': mx.play(this.phase >= 3 ? POSE_KNEEL_SHRUG : POSE_HEART, 1.2, 'roar'); break;
      default: break;
    }
  }

  // --- wake ----------------------------------------------------------------------------------

  private updateWake(dt: number): void {
    const t = this.stateT;
    const rig = G.sleeperRig;
    if (this.shellT >= 0) {
      this.shellT += dt*1.61;
      let left = 0;
      try { left = rig?.updateShell ? rig.updateShell(this.shellT, dt*1.61) : 0; } catch { left = 0; }
      if (left === 0 && this.shellT > 6) this.shellT = -1;
    }
    const mx = this.mixer;
    const cue = (n: number, at: number, fn: () => void) => {
      if (this.wakeCues === n && t >= at) { this.wakeCues++; fn(); }
    };
    const rx = this.root.x, rz = this.root.z, ry = this.root.y;
    // The player retains the full ten seconds. No cut hijacks the look
    // stick, the Caller, an early mount, or a run away from the horizon.
    cue(0,0,()=>{
      shakeAt(.32,rx,rz,600,2);
      fx('sand_burst',rx,ry+5,rz,8);
    });
    cue(1,1.18,()=>{
      fx('uzur_slab',rx-38,ry+105,rz+42,2.4);
      mx.play(POSE_RISE,3.46,'rise');
    });
    cue(2,4.47,()=>{
      mx.play(POSE_STAND,2.35,'stand');
      fx('uzur_step',this.contacts[2].x,this.contacts[2].y,this.contacts[2].z,3);
    });
    cue(3,6.72,()=>{
      shakeAt(.78,rx,rz,700,1.65);
      const {x,y,z}=this.mouth;
      this.firstCry.set(x,y,z,t);
      fx('uzur_roar',x,y,z,1.43);
      mx.play(POSE_KNUCKLE,3.19,'knuckle');
    });
    if(t>3.5)this.steer(16,-145,.272,dt);
    if(this.nextVoice<4 && t>=6.9+this.nextVoice*.68) {
      const id=['spire_erg','spire_wormgrave','spire_glass','spire_redwall'][this.nextVoice++];
      const site=POI[id],y=G.terrain.heightAt(site.x,site.z)+17;
      fx('uzur_spire',site.x,y,site.z,this.nextVoice);
      emitCue('sleeper_answer',id);
    }
    if (rig) rig.awake = clamp01(t / 8);
    if (t >= UZUR.wakeTime) {
      if (this.fightQueued) {
        this.enterState('roam');
        this.startFight();
      } else {
        this.enterState('roam');
        this.startMove('walk');
      }
    }
  }

  /** Camera cue placed relative to the player looking at the boss. */
  private cineFromPlayer(id: string, dur: number, side: number, back: number, lookFrac: number): void {
    const dx = this.root.x - P.x, dz = this.root.z - P.z;
    const d = Math.hypot(dx, dz) || 1;
    const fx_ = dx / d, fz = dz / d;
    const x = P.x - fx_ * back * 0.3 + fz * side * back, z = P.z - fz * back * 0.3 - fx_ * side * back;
    const y = (G.terrain ? G.terrain.heightAt(x, z) : P.y) + 10 + back * 0.2;
    G.events?.emit('boss:cine', {
      id, dur, blend: 1, x, y, z, tx: this.root.x, ty: this.root.y + 80 * lookFrac, tz: this.root.z, fov: 55,
    });
  }

  /** Camera cue placed around the boss: angle off its facing, distance, height, look height. */
  private cineAt(id: string, dur: number, ang: number, dist: number, h: number, look: number, lead = 0): void {
    // (lead: metres ahead of the hips the shot is built around)
    const ox = this.root.x - Math.sin(this.yaw) * lead, oz = this.root.z - Math.cos(this.yaw) * lead;
    const ty = this.root.y + look;
    // The asked-for angle may put the camera on a mesa or behind one. Try it, its mirror, then
    // wider and tighter; if the rock around it hides it from every side, go up and look over.
    let x = 0, z = 0, y = 0, best = Infinity;
    search: for (const up of [0, 45, 95]) {
      for (const k of [1, -1, 0.45, -0.45, 1.6, -1.6, 2.3, -2.3]) {
        const a = this.yaw + ang * k;
        const cx = ox - Math.sin(a) * dist, cz = oz - Math.cos(a) * dist;
        if (Math.abs(cx) > 244 || Math.abs(cz) > 244) continue;
        const g = G.terrain ? G.terrain.heightAt(cx, cz) : this.root.y;
        const cy = g + h + up;
        let bad = Math.max(0, groundYBelow(cx, cz, g + 400) - g - 1.5) + up * 0.1;
        // two lines of sight, to its chest and to its feet: a mesa in front of its legs hides it too
        const dx = ox - cx, dz = oz - cz;
        if(id==='sleeper_falls'){
          // The rising crown and the two hands span far more than the
          // centre ray. Penalise tall intervening silhouettes across it.
          const vx=dx-Math.sin(this.yaw)*26,vz=dz-Math.cos(this.yaw)*26;
          const ll=vx*vx+vz*vz;
          for(const p of MASSIFS){
            const k=((p.x-cx)*vx+(p.z-cz)*vz)/ll;
            if(k<=0 || k>1.08 || p.top+6<cy+(this.root.y+12-cy)*k)continue;
            const gap=Math.hypot(cx+k*vx-p.x,cz+k*vz-p.z);
            if(gap<Math.max(p.rx,p.rz)+39*k)bad+=32;
          }
        }
        for (const yy of [ty, this.root.y + 12]) {
          const dy = yy - cy, l = Math.hypot(dx, dy, dz) || 1;
          _raySee.origin.x = cx; _raySee.origin.y = cy; _raySee.origin.z = cz;
          _raySee.dir.x = dx / l; _raySee.dir.y = dy / l; _raySee.dir.z = dz / l;
          // (anything but its own rock: a mesa it is standing against counts)
          if (G.physics.castRay(_raySee as any, l * 0.97, true, undefined, QUERY_WORLD, undefined, undefined, this.notRock)) bad += 40;
        }
        if (bad < best) { best = bad; x = cx; z = cz; y = cy; }
        if (bad <= up * 0.1) break search;
      }
    }
    if (best === Infinity) {
      const a = this.yaw + ang;
      x = ox - Math.sin(a) * dist; z = oz - Math.cos(a) * dist;
      y = (G.terrain ? G.terrain.heightAt(x, z) : this.root.y) + h;
    }
    const aspect=G.camera?.aspect||1;
    const fov=id==='sleeper_falls'?Math.max(50,Math.min(111,2*Math.atan(.53/aspect)*180/Math.PI)):50;
    G.events?.emit('boss:cine', { id, dur, blend: 0.8, x, y, z, tx: ox, ty, tz: oz, fov });
  }

  /** Seconds left of a shot that keeps its eye on the chest as the body moves. */
  private shotTrack = 0;

  /** The shot that opens a phase. Down on its arms the body lies far ahead of its hips, so the
   *  camera stands off from where the body is going and follows the chest there. */
  private cine(id: string, dur: number): void {
    const low = this.phase >= 2;
    this.cineAt(id, dur, 0.7, low ? 240 : 170, 25, 60, low ? 60 : 0);
    this.shotTrack = dur;
  }

  // --- roam ----------------------------------------------------------------------------------

  private pilgrim(dt:number):boolean {
    if(!this.onApproach || this.phase>1)return false;
    if(this.approachT>=65) {
      this.onApproach=false;
      this.walkT=0;
      this.addsT=21;
      return false;
    }
    // Ahead of the caravan the slope turns west. This same opening pass
    // happens whether the Singer was called early, late or from the Erg.
    if(this.move!=='walk')this.startMove('walk');
    if(this.blockedT<=0)this.steer(-42,-148,.16,dt);
    this.walkCycle(dt,this.root.x>56?1.1:.82);
    return true;
  }

  private updateRoam(dt: number): void {
    if(this.pilgrim(dt))return;
    if(this.brokenLegs===4){
      if(!G.quests && P.has && Math.hypot(P.x-this.root.x,P.z-this.root.z)<UZUR.reengage)this.startFight();
      return;
    }
    const wp = UZUR_ROUTE[this.routeIdx];
    if (Math.hypot(wp[0] - this.root.x, wp[1] - this.root.z) < 25) this.routeIdx = (this.routeIdx + 1) % UZUR_ROUTE.length;
    if (this.move !== 'walk') this.startMove('walk');
    // Boxed in (hands would reach a mesa / Lastwater): give up on this waypoint.
    if (this.blockedT > 4) {
      this.blockedT = 0;
      this.routeIdx = (this.routeIdx + 1) % UZUR_ROUTE.length;
    }
    if (this.blockedT === 0) this.steer(wp[0], wp[1], UZUR.turnWalk, dt);
    this.walkCycle(dt, 1);
    // Without a quest driving it, a player who walks up to it starts the fight.
    if (!G.quests && P.has && Math.hypot(P.x - this.root.x, P.z - this.root.z) < UZUR.reengage) this.startFight();
  }

  // --- fight ---------------------------------------------------------------------------------

  private updateFight(dt: number): void {
    this.rainCd-=dt;
    if(this.phase<3 && !this.onApproach && !this.playerOnBoss() && !G.singer?.hasPlayer && P.alive) {
      // Warn a committed archer, fixing the fall to the spot held rather
      // than to a lead computed from the player's velocity on release.
      if(!(Math.hypot(P.x-this.anchorX,P.z-this.anchorZ)<4.6)) {
        this.anchorX=P.x;
        this.anchorZ=P.z;
        this.stillT=0;
      }
      this.stillT+=dt;
      if(this.stillT>4.35 && !this.sweep.active && this.move!=='enter2' &&
        this.cores.every(c=>c.broken||Math.hypot(c.center.x-P.x,c.center.z-P.z)>24)) {
        this.rockfall(3,this.anchorX,this.anchorZ);
      }
    } else this.stillT=0;
    if (this.phase === 1) this.updateP1(dt);
    else if (this.phase === 2) this.updateP2(dt);
    else this.updateP3(dt);
    // Torspawn adds (phase 1-2).
    if (this.phase <= 2 && P.alive && !this.onApproach) {
      this.addsT -= dt;
      if (this.addsT <= 0) {
        this.addsT = UZUR.addsEvery;
        this.spawnAdds();
      }
    }
  }

  private updateP1(dt: number): void {
    if(this.pilgrim(dt))return;
    const A = UZUR_ATTACKS;
    const dP = Math.hypot(P.x - this.root.x, P.z - this.root.z);
    switch (this.move) {
      case 'walk': {
        this.walkT += dt;
        // Woken and fought at once, it is still on its ledge, 40 m above the sand on every side. It comes
        // down before it plants: knelt up there, its bowed head hangs 60 m in the air and the crown cannot be climbed to.
        const ledge = Math.hypot(this.root.x - PLATEAU.x, this.root.z - PLATEAU.z) < PLATEAU.r && this.walkT < 120;
        const t = ledge ? this.safeTarget(UZUR_ROUTE[0][0], UZUR_ROUTE[0][1]) : this.safeTarget(P.x, P.z);
        if(!ledge && this.brokenLegs===3 && this.blockedT>=2.5 && this.clearing===null && this.strandedWrist())
          this.clearing=this.turnFromWall(t.x,t.z);
        if(this.clearing!==null) {
          const a=this.clearing;
          // Finish the turn even if the player is still standing inside
          // the same blocked approach. Resume pursuit after the plant.
          this.steer(this.root.x-Math.sin(a)*120,this.root.z-Math.cos(a)*120,.157,dt);
          this.walkCycle(dt,.69);
          if(Math.abs(angleDelta(this.yaw,a))<.029) {
            this.clearing=null;
            this.heading=this.yaw;
            this.headingClock=5.5;
            this.startMove('plant');
          }
          return;
        }
        if(ledge && this.blockedT===0)this.steer(t.x,t.z,UZUR.turnWalk,dt);
        else if(!ledge)this.fightHeading(t.x,t.z,UZUR.turnWalk,dt);
        this.walkCycle(dt, 1 - 0.12 * this.brokenLegs);
        if (ledge) break;
        if ((this.walkT > UZUR.walkMin && dP < UZUR.approach) || this.walkT > UZUR.walkMax || this.blockedT > 8) this.startMove('plant');
        break;
      }
      case 'plant': {
        this.restT += dt;
        this.fightHeading(P.x,P.z,UZUR.turnStand,dt);
        if (this.moveStep === 0 && this.moveT > 1.4) {
          this.moveStep = 1;
          this.cycle++;
          if (P.alive && dP < 150) {
            if (this.brokenLegs >= 2 && this.cycle % 3 === 0) this.startMove('slam');
            else this.beginStomp();
            return;
          }
        }
        if (this.moveStep === 1 && this.moveT > 2.5) {
          this.moveStep = 2;
          if (P.alive) this.rockfall(A.rockfall.count);
        }
        if (this.moveT > UZUR.restTime + 1.4) this.startMove('walk');
        break;
      }
      case 'stomp':
        this.updateStomp();
        break;
      case 'slam':
        this.updateSlam();
        break;
      case 'stagger':
        if (this.moveT > 3.2 && this.moveStep === 0) { this.moveStep = 1; this.mixer.play(POSE_KNUCKLE, 1.6, 'knuckle'); }
        if (this.moveT > 4.8) this.startMove('plant');
        break;
      default:
        this.startMove('walk');
    }
  }

  private beginStomp(): void {
    // Fist on the player's side.
    const lx = (P.x - this.root.x) * Math.cos(this.yaw) - (P.z - this.root.z) * Math.sin(this.yaw);
    this.stompSide = lx < 0 ? 0 : 1;
    this.startMove('stomp');
    const A = UZUR_ATTACKS.stomp;
    this.mixer.play(this.stompSide === 0 ? POSE_STOMP_UP_L : POSE_STOMP_UP_R, A.windup, 'stomp_up');
    // Where the fist will land: FK of the impact pose at the current root.
    this.poseContact(this.stompSide === 0 ? POSE_STOMP_DOWN_L : POSE_STOMP_DOWN_R, this.stompSide === 0 ? 'fl' : 'fr', this.stompAt);
    const hl = G.terrain ? G.terrain.heightAt(this.stompAt.x, this.stompAt.z) : this.stompAt.y;
    if (Math.abs(this.stompAt.y - hl) > 12 || this.frontBlocked(this.stompAt.x, this.stompAt.z)) {
      // Bad footing for the fist (a rim or a rock): rain stones instead.
      this.mixer.play(POSE_KNUCKLE, 0.8, 'knuckle');
      this.startMove('plant');
      this.moveStep = 1;
      this.moveT = 1.5;
      return;
    }
    const tt = A.windup + A.fall;
    this.knuckles[this.stompSide].plan(this.skel);
    telegraph('circle', this.stompAt.x, this.stompAt.z, A.r, tt);

    G.events?.emit('combat:swing', { attacker: this.body, weapon: 'stomp', combo: 0, heavy: true });
  }

  private updateStomp(): void {
    const A = UZUR_ATTACKS.stomp;
    if (this.moveStep === 0 && this.moveT >= A.windup) {
      this.moveStep = 1;
      this.mixer.play(this.stompSide === 0 ? POSE_STOMP_DOWN_L : POSE_STOMP_DOWN_R, A.fall, 'stomp_down');
    }
    if (this.moveStep === 1 && this.moveT >= A.windup + A.fall) {
      this.moveStep = 2;
      this.bearing.push(this.stompSide,this.stompAt.x,this.stompAt.z,1.22);
      this.impact(this.stompAt, A.r, A.dmg, A.ring.to, A.ring.speed, A.ring.w, A.ring.dmg, 1);
    }
    if (this.moveStep === 2 && this.moveT >= A.windup + A.fall + 0.6) {
      this.moveStep = 3;
      this.mixer.play(POSE_KNUCKLE, A.recover, 'knuckle');
    }
    if (this.moveT >= A.windup + A.fall + 0.6 + A.recover) {
      this.startMove('plant');
      this.moveStep = 1;
      this.moveT = 1.5;
    }
  }

  /** A broken pair and a rolled hillside can put the high knuckles an
   * extra forty metres outboard. Draw that elbow in before committing
   * the raise. The blow still has its full height, timing and footprint.
   * Preview the actual lean once and ease to the chosen pose throughout. */
  private planSlam() {
    const wind=this.slamWind;
    copyPose(wind,POSE_SLAM_WIND);
    this.bearing.pose(wind,0);
    this.skel.applyPose(wind);
    this.skel.place(this.root.x,this.root.y,this.root.z,this.yaw,this.pitch,this.roll);
    copyPose(wind,POSE_SLAM_WIND);
    for(const side of [-1,1]){
      const hand=side<0?'handL':'handR', arm=side<0?'armL':'armR';
      const p=this.skel.point(hand,0,-6*S,0,_v);
      // Allow for the crown of the rock, the last weight shift and
      // changes to the slope as the rear feet take up the strain.
      const margin=PLAY_HALF-24;
      const offset=Math.max(0,Math.abs(p.x)-margin,Math.abs(p.z)-margin);
      const reach=DIM.upperArm+DIM.forearm;
      wind[arm][2]-=side*clamp(offset*1.34/reach,0,.335);
    }
    return wind;
  }

  private updateSlam(): void {
    const A = UZUR_ATTACKS.slam;
    if (this.moveStep === 0) {
      this.moveStep = 1;
      this.mixer.play(this.planSlam(), A.windup, 'slam_wind');
      this.poseContact(POSE_SLAM_HIT, 'fl', _v);
      this.poseContact(POSE_SLAM_HIT, 'fr', _v2);
      this.stompAt.copy(_v).add(_v2).multiplyScalar(0.5);
      for(const roll of this.knuckles)roll.plan(this.skel);
      telegraph('circle', this.stompAt.x, this.stompAt.z, A.r, A.windup + A.fall);

      shakeAt(0.3, this.root.x, this.root.z, 300, A.windup);
    }
    if (this.moveStep === 1 && this.moveT >= A.windup) {
      this.moveStep = 2;
      this.mixer.play(POSE_SLAM_HIT, A.fall, 'slam_hit');
    }
    if (this.moveStep === 2 && this.moveT >= A.windup + A.fall) {
      this.moveStep = 3;
      this.bearing.push(0,this.stompAt.x,this.stompAt.z,1.12);
      this.bearing.push(1,this.stompAt.x,this.stompAt.z,1.12);
      this.impact(this.stompAt, A.r, A.dmg, A.ring.to, A.ring.speed, A.ring.w, A.ring.dmg, 1.6);
      this.impact(this.stompAt, 0, 0, A.ring.to, A.ring.speed * 0.8, A.ring.w, A.ring.dmg, 0, 0.9);
    }
    if (this.moveStep === 3 && this.moveT >= A.windup + A.fall + 0.8) {
      this.moveStep = 4;
      this.mixer.play(POSE_KNUCKLE, A.recover, 'knuckle');
    }
    if (this.moveT >= A.windup + A.fall + 0.8 + A.recover) {
      this.startMove('plant');
      this.moveStep = 1;
      this.moveT = 1.5;
    }
  }

  /** Ground impact: damage circle + expanding jumpable ring. */
  private impact(at: THREE.Vector3, r: number, dmg: number, ringTo: number, speed: number, w: number, ringDmg: number, power: number, delay = 0): void {
    const fy = G.terrain ? G.terrain.heightAt(at.x, at.z) : at.y;
    if (r > 0) {
      this.hazards.add({
        shape: 'circle', x: at.x, z: at.z, floorY: fy, onTerrain:true, r, delay, life: 0, src: this.body, dmg, percent: true,
        level: UZUR.level, kind: 'crush', knockback: 14, stagger: 1.5, fxKind: 'sand_burst', fxScale: r / 4, reach: 8,
      });
    }
    this.hazards.add({
      shape: 'ring', x: at.x, z: at.z, floorY: fy, onTerrain:true, r: ringTo, r0: Math.max(2, r), w, delay, life: (ringTo - r) / speed,
      src: this.body, dmg: ringDmg, percent: true, level: UZUR.level, kind: 'shock', knockback: 6, stagger: 0.6,
      fxKind: delay === 0 ? 'dust_ring' : '', fxScale: ringTo / 10, jumpable: true, reach: 4,
    });
    if (power > 0) {
      G.events?.emit('boss:stomp', { x: at.x, y: fy, z: at.z, power });
      shakeAt(0.9 * power, at.x, at.z, 260, 0.8);
    }
  }

  private rockfall(n:number,x0=P.x,z0=P.z) {
    if(this.rainCd>0 || this.playerOnBoss() || !P.has || !P.alive || G.singer?.hasPlayer)return;
    this.rainCd=this.phase===3?6.36:8.2;
    this.stillT=0;
    const A=UZUR_ATTACKS.rockfall;
    const spoke=rnd()*Math.PI*2;
    // One field of suspended stones. The old footprint is never tracked
    // after the first lift. Slot spacing leaves a full walking lane.
    for(let i=0;i<n;i++) {
      const a=spoke+2*Math.PI*i/(n-1);
      const r=i===0?0:15.2+rnd()*7.2;
      const x=x0+Math.sin(a)*r,z=z0+Math.cos(a)*r;
      if(Math.max(Math.abs(x),Math.abs(z))>PLAY_HALF-2)continue;
      const fy=G.terrain.heightAt(x,z);
      const d=A.delay+i*.17;
      if(i===0)fx('uzur_rockfall',x,fy,z,d);
      telegraph('circle',x,z,A.r,d);
      this.hazards.add({
        shape:'circle',x,z,floorY:fy,onTerrain:true,r:A.r,delay:d,life:0,src:this.body,dmg:A.dmg,percent:true,
        level:UZUR.level,kind:'crush',knockback:5,stagger:.8,fxKind:'stone_chips',fxScale:2.5,reach:6,
      });
    }
    this.log.attacks.rockfall=(this.log.attacks.rockfall??0)+1;
  }

  private spawnAdds(): void {
    const sp = G.spawner;
    if (!sp?.spawnGroup) return;
    const alive = sp.countAlive ? sp.countAlive('uzur_adds') : 0;
    if (alive >= UZUR.addsCap) return;
    // Two at a time, a level under it. Measured on a level-13 character: three level-14 Torspawn a
    // wave, five alive, did 85% of the damage in the fight and the mountain itself almost none.
    const n = Math.min(2, UZUR.addsCap - alive);
    // Torspawn break off its skin and land between the boss and the player.
    const x = P.x + (this.root.x - P.x) * 0.25, z = P.z + (this.root.z - P.z) * 0.25;
    try {
      sp.spawnGroup('torspawn', n, x, z, 10, { level: 13, tag: 'uzur_adds', aggro: true, leash: 200 });
      this.log.attacks.adds = (this.log.attacks.adds ?? 0) + 1;
    } catch (err) {
      console.warn('[uzur] adds failed', err);
    }
  }

  // --- phase 2 -------------------------------------------------------------------------------

  /** Keep the new shuffle in the open lane in which the fourth joint gave out.
   * Reverse onto existing prints if another plant would reach a wall. */
  private advanceStagger(dt:number) {
    if(this.move==='enter2')return;
    const pace=this.move==='vent'?1.28:this.move==='slump'?0:0.46;
    const step=this.shuffle.advance(dt,pace);
    const dx=-Math.sin(this.yaw),dz=-Math.cos(this.yaw);
    const o=this.root;
    const beyond=(d:number,w:number)=>this.frontBlocked(o.x+d*dx-w*dz,o.z+d*dz+w*dx);
    const offset=(o.x-this.shambleOrigin.x)*dx+(o.z-this.shambleOrigin.z)*dz;
    if(this.shuffle.sign>0 && (offset>16 || beyond(130,39) || beyond(130,-39)))this.shuffle.sign=-1;
    else if (this.shuffle.sign<0 && (offset<-12 || beyond(-20,22) || beyond(-20,-22)))this.shuffle.sign=1;
    if (step*this.shuffle.sign>0) {
      o.x+=dx*step;
      o.z+=dz*step;
    }
  }

  private updateP2(dt: number): void {
    this.advanceStagger(dt);
    const B = UZUR_ATTACKS.beam;
    switch (this.move) {
      case 'enter2':
        if (this.moveStep === 0 && this.moveT > 2.5) { this.moveStep = 1; this.mixer.play(POSE_HEART, 3.5, 'heart'); }
        if (this.moveT > 6.5) this.startMove('vent');
        break;
      case 'beam_aim':
        if (this.moveStep === 0) {
          this.moveStep = 1;
          this.beamTelegraph();
        }
        if (this.moveT >= B.aim) this.startMove('beam');
        break;
      case 'beam': {
        this.mixer.k = clamp01(this.moveT / B.sweep);
        if (this.moveT >= B.sweep) {
          this.startMove('beam_end');
        }
        break;
      }
      case 'beam_end':
        if (this.moveT >= B.end) this.startMove('vent');
        break;
      case 'vent':
        // Keep the released stratum on the player's side while it shuffles.
        if(this.moveT<=dt)fx('uzur_vent',this.mouth.x,this.mouth.y,this.mouth.z,UZUR.exposeTime);
        if (this.moveStep === 0 && this.moveT > 3) { this.moveStep = 1; if (P.alive) this.rockfall(5); }
        if (this.moveStep === 1 && this.moveT > 9) { this.moveStep = 2; if (P.alive) this.rockfall(5); }
        if (this.moveT >= UZUR.exposeTime) {
          this.cycle++;
          this.startMove(this.cycle % 3 === 2 ? 'roar' : 'beam_aim');
        }
        break;
      case 'roar':
        this.updateRoar(dt, 'beam_aim');
        break;
      case 'slump':
        if (this.moveStep === 0 && this.moveT > UZUR.slumpTime) { this.moveStep = 1; this.mixer.play(POSE_HEART, 2, 'heart'); }
        if (this.moveT > UZUR.slumpTime + 2) this.startMove('beam_aim');
        break;
      default:
        this.startMove('vent');
    }
    this.singerRam();
  }

  private chestOpen(): boolean {
    return this.phase === 2 && (this.move === 'vent' || this.move === 'slump' || this.move === 'beam_end');
  }

  /** Drain the light inwards over the final two seconds. Recovering
   * from a beam flows straight into the long opening with no blink. */
  get ventPressure():number {
    if(!this.chestOpen() || this.state!=='fight')return 0;
    if(this.move==='beam_end')return 1;
    const end=this.move==='slump'?UZUR.slumpTime+2:UZUR.exposeTime;
    return clamp01((end-this.moveT)*.5);
  }

  private beamTelegraph() {
    const dir=(this.cycle&1)?-1:1;
    const x=this.playerOnBoss()?this.root.x-Math.sin(this.yaw)*90:P.x;
    const z=this.playerOnBoss()?this.root.z-Math.cos(this.yaw)*90:P.z;
    this.sweep.open(x,z,Math.cos(this.yaw)*dir,-Math.sin(this.yaw)*dir,
      UZUR_ATTACKS.beam.aim,UZUR_ATTACKS.beam.sweep);
  }

  private beamOff(){ this.sweep.clear(); }

  private singerRam(): void {
    const sg = G.singer;
    if (!sg?.hasPlayer || !sg.ramTarget || this.move === 'slump' || this.move === 'enter2') return;
    const a = this.cores[4].center, b = this.cores[5].center;
    const gx = (a.x + b.x) * 0.5, gz = (a.z + b.z) * 0.5;
    const gy = Math.min((a.y + b.y) * 0.5, (G.terrain ? G.terrain.heightAt(gx, gz) : this.root.y) + 22);
    _v.set(gx, gy, gz);
    let hit = false;
    try { hit = sg.ramTarget(_v, UZUR.ramRadius); } catch { hit = false; }
    if (!hit) return;
    this.log.rams++;
    for (let i = 4; i < 6; i++) this.cores[i].forceDamage(this.cores[i].maxHp * UZUR.ramCoreFrac);
    if (this.phase !== 2) return;
    this.beamOff();
    this.startMove('slump');
    shakeAt(1, gx, gz, 200, 1);
    fx('stone_chips', gx, gy, gz, 6);
  }

  // --- phase 3 -------------------------------------------------------------------------------

  private updateP3(dt: number): void {
    const A = UZUR_ATTACKS.shrug;
    switch (this.move) {
      case 'enter3': {
        if (this.moveStep === 0 && this.moveT > 2) { this.moveStep = 1; this.mixer.play(POSE_KNEEL, 4, 'kneel'); }
        // It turns as it sinks so the bowed head (and the crown) lands on open, reachable sand.
        const delta=angleDelta(this.yaw,this.bowYaw);
        this.yaw=angleDelta(0,this.yaw+clamp(delta,-.1*dt,.1*dt));
        const ok=Math.abs(delta)<.001 && this.kneelSpotOk(this.yaw);
        // It roars before it bows its head for the first time.
        if (this.moveT > 6.5 && (ok || this.moveT > 14)) this.startMove('roar');
        break;
      }
      case 'kneel':
        this.rockT -= dt;
        if (this.rockT <= 0 && P.alive) {
          this.rockT = 5.5;
          if (!this.playerOnBoss()) this.rockfall(7);
        }
        if (this.moveT > 10) {
          this.cycle++;
          this.startMove(this.cycle % 2 ? 'shrug' : 'roar');
        }
        break;
      case 'shrug':
        if (this.moveStep === 0) {
          this.moveStep = 1;
          shakeAt(0.4, this.root.x, this.root.z, 200, A.windup);
          fx('stone_chips', this.crown.x, this.crown.y, this.crown.z, 6);
          fx('uzur_lift',this.crown.x,this.crown.y,this.crown.z,A.windup);
          G.events?.emit('combat:swing', { attacker: this.body, weapon: 'shrug', combo: 0, heavy: true });
        }
        if (this.moveStep === 1 && this.moveT >= A.windup) {
          this.moveStep = 2;
          this.shrugHit();
        }
        if (this.moveStep === 2 && this.moveT >= A.windup + A.hold) {
          this.moveStep = 3;
          this.mixer.play(POSE_KNEEL, A.recover, 'kneel');
        }
        if (this.moveT >= A.windup + A.hold + A.recover) this.startMove('kneel');
        break;
      case 'roar':
        this.updateRoar(dt, 'kneel');
        break;
      default:
        this.startMove('kneel');
    }
  }

  /** Choose the turn before the weight comes off the wrists. The usual
   * inward turn can carry a climber through a cliff even if both ends
   * look clear. Sweep the released ledges, too. At .01 radians each step
   * advances the outermost foothold about a metre. */
  private planBow():number {
    if(this.kneelSpotOk(this.yaw))return this.yaw;
    const centre=angleDelta(this.yaw,yawTo(-this.root.x,-this.root.z));
    const inward=Math.sign(centre)||1;
    const tr=G.terrain;
    const floor=tr?.heightAt(this.root.x,this.root.z)??this.root.y;
    const rocks=MASSIFS.filter(m=>m.top>floor+6 &&
      Math.hypot(m.x-this.root.x,m.z-this.root.z)<120+Math.max(m.rx,m.rz));
    // The chest tilt changes during the sink. Project the lower pose,
    // with room at each landing for pitch and the last running stride.
    const sk=new BossSkeleton();
    sk.applyPose(POSE_KNEEL);
    sk.place(0,0,0,0);
    const steps=this.shoulder.beds.map(b=>b.base.clone().applyMatrix4(sk.bones.chest.matrixWorld));
    const blocked=(a:number)=>{
      const s=Math.sin(a),c=Math.cos(a);
      return rocks.some(r=>{
        const dx=r.x-this.root.x,dz=r.z-this.root.z;
        const x=dx*c-dz*s,z=dx*s+dz*c,radius=Math.max(r.rx,r.rz)+6;
        return steps.some(p=>p.y+floor<r.top+6 && (p.x-x)**2+(p.z-z)**2<radius*radius);
      });
    };
    let fallback=this.yaw;
    for(const side of [inward,-inward]){
      const arc=side===inward?Math.min(1.38,Math.abs(centre)):1.38;
      // The raised arm can already be over a rim, especially by the
      // Roost. Let it swing away before planting. Never re-enter it.
      let clear=!blocked(this.yaw);
      for(let i=1;i<=Math.ceil(arc*100);i++) {
        const a=this.yaw+side*Math.min(arc,i*.01);
        if(blocked(a)){
          if(clear)break;
          continue;
        }
        clear=true;
        if(this.kneelSpotOk(a))return a;
        if(side===inward)fallback=a;
      }
    }
    return fallback;
  }

  /** Would the kneeling head (~90 m ahead) be inside the zone and off the keep-outs? */
  private kneelSpotOk(yaw:number): boolean {
    const x = this.root.x - Math.sin(yaw) * 90, z = this.root.z - Math.cos(yaw) * 90;
    if (Math.abs(x) > 215 || Math.abs(z) > 215 || this.frontBlocked(x,z))return false;
    for(const side of [-1,1])for(const reach of [58,78]) {
      // A clear head does not guarantee clear elbows. The northern shoulder
      // can otherwise sink into the side of Kite-Mother's Roost.
      const ex=this.root.x-Math.sin(yaw)*reach+Math.cos(yaw)*side*55;
      const ez=this.root.z-Math.cos(yaw)*reach-Math.sin(yaw)*side*55;
      if(this.frontBlocked(ex,ez))return false;
    }
    return true;
  }

  playerOnBoss(): boolean {
    if (!P.has || G.singer?.hasPlayer)return false;
    const gy = G.terrain ? G.terrain.heightAt(P.x, P.z) : this.root.y;
    return P.y > gy + 4 && Math.hypot(P.x - this.root.x, P.z - this.root.z) < 140;
  }

  private shrugHit(): void {
    shakeAt(1, this.root.x, this.root.z, 250, 0.8);
    if (!this.playerOnBoss() || !P.alive) return;
    if (this.shoulder.braced) {
      fx('uzur_braced',P.x,P.y+.5,P.z);
      return;
    }
    if (this.shoulder.escaping) return;
    if (!P.invulnerable) G.player?.shelterLanding?.(5.5);
    const dc = Math.hypot(P.x - this.crown.x, P.y - this.crown.y, P.z - this.crown.z);
    if (dc < UZUR.crownShelter) return; // braced on the spire
    if (P.invulnerable) { evaded(this.body); return; }
    const dx = P.x - this.root.x, dz = P.z - this.root.z;
    const l = Math.hypot(dx, dz) || 1;
    hurtPlayerPercent(this.body, UZUR_ATTACKS.shrug.dmg, 'blunt', UZUR.level, { dirX: dx / l, dirZ: dz / l, knockback: 4, stagger: 1 });
    try { G.motor?.impulse?.((dx / l) * 14, 12, (dz / l) * 14); } catch { /* ignore */ }
  }

  private updateRoar(dt: number, next: Move): void {
    const A = UZUR_ATTACKS.roar;
    if (this.moveStep === 0) {
      this.moveStep = 1;
      const hx = this.skel.bones.head.matrixWorld.elements[12], hz = this.skel.bones.head.matrixWorld.elements[14];
      this.stompAt.set(hx, 0, hz);
      telegraph('circle', hx, hz, A.r0, A.windup);
      telegraph('circle', hx, hz, A.to, A.windup + 0.5);
      G.events?.emit('combat:swing', { attacker: this.body, weapon: 'roar', combo: 0, heavy: true });
    }
    if (this.moveStep === 1 && this.moveT >= A.windup) {
      this.moveStep = 2;
      fx('uzur_roar',this.stompAt.x,this.root.y+60,this.stompAt.z);
      shakeAt(0.8, this.stompAt.x, this.stompAt.z, 300, 1.5);
      const fy = G.terrain ? G.terrain.heightAt(this.stompAt.x, this.stompAt.z) : this.root.y;
      this.hazards.add({
        shape: 'ring', x: this.stompAt.x, z: this.stompAt.z, floorY: fy, onTerrain:true, r: A.to, r0: A.r0, w: A.w, delay: 0,
        life: (A.to - A.r0) / A.speed, src: this.body, dmg: A.dmg, percent: true, level: UZUR.level, kind: 'shock',
        knockback: 6, stagger: 0.6, fxKind: 'shock', fxScale: 8, jumpable: true, reach: 4,
      });
    }
    if (this.moveStep === 2 && this.moveT >= A.windup + 1.2) {
      this.moveStep = 3;
      this.mixer.play(this.phase >= 3 ? POSE_KNEEL : POSE_HEART, 1.2, this.phase >= 3 ? 'kneel' : 'heart');
    }
    if (this.moveT >= A.windup + 2.5) this.startMove(next);
    void dt;
  }

  // --- crown, heart, collapse ----------------------------------------------------------------

  /** Within reach of the crown during phase 3. */
  crownReachable(): boolean {
    // Only while it kneels with its head bowed (not mid-roar / mid-heave).
    return this.state === 'fight' && this.phase === 3 && this.move === 'kneel' && this.moveT > 1.2 && this.supportId==='gap' && P.has && P.alive &&
      Math.hypot(P.x - this.crown.x, P.y + 1 - this.crown.y, P.z - this.crown.z) < UZUR.crownRange;
  }

  private crownInteract(): void {
    const can = this.crownReachable();
    // The world interact registry owns the prompt (and its quest/item gate): keep its
    // 'sleeper_crown' entry on the crown while it can be reached, parked far below otherwise.
    const ia = G.interact;
    const e = ia?.get?.('sleeper_crown');
    if (e) {
      e.x = this.crown.x;
      e.z = this.crown.z;
      e.gy = can ? this.crown.y - 1 : -9999;
      e.radius = UZUR.crownRange;
      return;
    }
    if (can !== this.crownPrompt) {
      this.crownPrompt = can;
      G.events?.emit('ui:prompt', { text: can ? 'Drive the Signal Heart into its crown' : null, action: 'interact' });
    }
    if (!can) return;
    const inp = G.input;
    if (inp?.pressed?.('interact')) {
      inp.consume?.('interact');
      G.events?.emit('world:interact', { id: 'sleeper_crown', kind: 'boss' });
    }
  }

  driveHeart(): void {
    if (this.state !== 'fight' || this.phase !== 3) return;
    this.enterState('heart');
    this.struck=false;
    this.moveStep = 0;
    this.beamOff();
    this.hazards.clear();
    if (this.crownPrompt) { this.crownPrompt = false; G.events?.emit('ui:prompt', { text: null }); }
    this.mixer.play(POSE_KNEEL_SHRUG, 1.2, 'heart_spasm');
    G.spawner?.despawnTag?.('uzur_adds');
    this.heartShot();
  }

  private placeRitual() {
    const r=this.ritual,b=this.shoulder.matrix;
    r.feet.set(-1.03,35.03,29).applyMatrix4(b);
    const empty=CROWN_CUTS[4];
    r.palm.set(empty.x,empty.y,CROWN_RITE.z+.32).applyMatrix4(b);
    _v.set(0,-1,0).transformDirection(b);
    r.yaw=yawTo(_v.x,_v.z);
    if(this.state!=='heart')return;
    const m=G.motor as PlayerMotor;
    if(m && G.player?.alive){
      this.shoulder.support=this.shoulder.find('gap');
      this.shoulder.feet.set(-1.03,35.03,29);
      m.plantFeet(r.feet,this.shoulder.normal,r.yaw);
    }
    if(!this.struck && this.stateT>=CROWN_RITE.strike){
      this.struck=true;
      fx('uzur_heart',r.palm.x,r.palm.y,r.palm.z,UZUR.heartTime-this.stateT);
    }
    const k=smooth(this.stateT/3.95),narrow=(G.camera?.aspect??1)<.8;
    const distance=narrow?1.42:1;
    this.ritualEye.set(-1.03-(3.25+.55*k)*distance,35-(2.53-k)*distance,31.04+k*.74).applyMatrix4(b);
    this.ritualLook.set(-.95,narrow?34.85:34.72,29.71+.17*k).applyMatrix4(b);
    const shot=(G.cam as any)?.cine;
    if(shot?.active) {
      shot.pos.copy(this.ritualEye);
      shot.look.copy(this.ritualLook);
    }
  }

  private heartShot() {
    const dur=Math.max(.3,UZUR.heartTime-this.stateT);
    this.placeRitual();
    const p=this.ritualEye,f=this.ritualLook;
    G.events?.emit('boss:cine', {
      id:'heart_driven',dur,blend:.5,x:p.x,y:p.y,z:p.z,tx:f.x,ty:f.y,tz:f.z,fov:38,
    });
    // CameraRig normally lifts a shot over the monster. This one is
    // anchored to the already open top, on the hand side of the lip.
    this.placeRitual();
  }

  private updateHeart(_dt: number): void {
    const t = this.stateT;
    if (this.moveStep === 0 && t > 1.2) { this.moveStep = 1; this.mixer.play(POSE_KNEEL, 1.5, 'kneel'); }
    if (this.moveStep === 1 && t > UZUR.heartTime - 1) { this.moveStep = 2; G.events?.emit('ui:fade', { to: 1, dur: 0.6 }); }
    if (this.moveStep === 2 && t > UZUR.heartTime - 0.2) {
      this.moveStep = 3;
      this.landAtEdge();
      G.events?.emit('ui:fade', { to: 0, dur: 1.2 });
      this.startCollapse();
      if(!G.trials?.current)emitCue('sleeper_falls');
    }
  }

  private landAtEdge() {
    // The open edge beside the head is about to be covered in stone.
    // Find a shelf facing the fall, with a clear walk back to the road.
    const outside=this.settling.fallClearance(this.root,this.yaw);
    const {x,z}=LASTWATER_REST;
    const p=this.perimeter(TOWN.x,TOWN.z,129,outside) ??
      findOpenGround(x,G.terrain.heightAt(x,z),z,8);
    if(!p)return;
    const yaw=yawTo(this.root.x-p.x,this.root.z-p.z);
    G.motor?.teleport?.(p.x,p.y,p.z,yaw);
    G.cam?.snap?.(yaw,.19);
  }

  /** First live frame after loading. Quest state, camera and player are now
   * available and the bones have their current matrices. */
  private continueEnding() {
    const beat=this.resume;
    this.resume=null;
    if(beat==='legacy') {
      if(!G.trials?.current && G.quests?.currentStep?.(FINALE)?.id==='fall') {
        G.spawner?.setSuppressed?.(true);
        this.settle();
      }
      return;
    }
    G.spawner?.setSuppressed?.(true);
    if(beat==='quiet') {
      this.calmT=this.rewardIn+52;
    }else if(beat==='heart') {
      this.heartShot();
    }else {
      this.landAtEdge();
      this.fallShot();
    }
  }

  private settle() {
    const memory=!!G.trials?.current;
    this.rewardIn=memory?0:8;
    this.calmT=60;
    this.restoreRespawn();
    fx('uzur_settle',this.root.x,this.root.y,this.root.z);
    if(!memory)emitCue('sleeper_settled');
    G.events?.emit('boss:defeated', {});
  }

  private reward() {
    this.rewardIn=0;
    if(G.trials?.current)return;
    const rpg = G.rpg;
    let xp = 0;
    if (rpg?.onEnemyKilled) {
      try {
        const r = rpg.onEnemyKilled(BOSSES.sleeper.id, UZUR.level, 'boss');
        xp = r?.xp ?? 0;
        const drops = (r?.drops ?? []).filter((d: { itemId: string }) => d.itemId !== 'scimitar_longsignal');
        for(const d of drops) {
          if(rpg.rewardItem)rpg.rewardItem(d.itemId,d.count);
          else rpg.addItem?.(d.itemId,d.count);
        }
      } catch (err) {
        console.warn('[uzur] loot failed', err);
      }
    }
    this.body.pos.copy(this.crown);
    G.events?.emit('actor:died', { actor: this.body, killer: G.player ?? null, xp });
  }

  startCollapse(): void {
    if (this.state === 'collapse' || this.state === 'dead') return;
    this.phase=4;
    this.enterState('collapse');
    this.shotTrack=0;
    this.settling.reset();
    this.beamOff();
    this.hazards.clear();
    this.mixer.play(this.settling.choose(this.root,this.yaw), UZUR.collapseTime, 'collapse');
    for (const c of this.cores) { c.exposed = false; c.targetable = false; c.zone.active = false; }
    this.fallShot();
  }

  private fallShot(){
    const dur=Math.max(.08,UZUR.collapseTime-this.stateT);
    fx('uzur_fall',this.root.x,this.root.y+25,this.root.z,dur);
    this.cineAt('sleeper_falls',dur+1,-1.18,228,63,48,41);
    shakeAt(1,this.root.x,this.root.z,800,dur);
  }

  // --- death / leaving -----------------------------------------------------------------------

  private onPlayerDied(): void {
    this.shoulder.detach();
    if (!this.active) return;
    const p = this.perimeter(P.x,P.z,125) ?? this.safeEdge(P.x, P.z, 125);
    G.player?.setRespawn?.(p.x, p.z, yawTo(this.root.x - p.x, this.root.z - p.z));
    this.beamOff();
  }

  private onPlayerRespawn(): void {
    if (!this.active) return;
    this.hazards.clear();
    this.sweep.clear();
    this.stillT=0;
    this.rainCd=3.7;
    this.addsT=Math.max(this.addsT,7);
    this.callRide();
    const p=G.motor?.pos;
    if(p){
      const {viewYaw,pitch}=this.edgeView(p);
      G.cam?.snap?.(viewYaw,pitch);
    }
  }

  private restoreRespawn(): void {
    const s = this.savedRespawn;
    if (s) G.player?.setRespawn?.(s.x, s.z, s.yaw);
    this.savedRespawn = null;
  }

  private checkLeave(dt: number): void {
    const d = Math.hypot(P.x - this.root.x, P.z - this.root.z);
    if (P.has && P.alive && d > UZUR.leaveDist) this.leaveT += dt;
    else if (d < UZUR.leaveDist) this.leaveT = 0;
    if (this.leaveT >= UZUR.leaveTime) this.resetFight();
  }

  /** Clean reset: unbroken cores heal, adds and hazards go, back to roaming. Broken cores stay. */
  resetFight(): void {
    this.leaveT = 0;
    this.log.resets++;
    this.onApproach=false;
    this.shoulder.clear();
    this.bearing.reset();
    G.wakes?.clear?.(this.body.id);
    this.beamOff();
    this.hazards.clear();
    for (const c of this.cores) if (!c.broken) {
      c.hp=c.maxHp;
      G.sleeperRig?.cores?.[c.index]?.reset?.(true);
    }
    G.spawner?.despawnTag?.('uzur_adds');
    G.spawner?.setSuppressed?.(false);
    this.restoreRespawn();
    this.phase = 0;
    this.enterState('roam');
    this.waitForReturn(false);
    G.events?.emit('boss:phase', { phase: 0, name: 'Reset' });
  }

  /** Waiting for an approach is not a new stride. Leave the mountain
   * where the player brought it down, including its bearing. */
  private waitForReturn(loaded:boolean) {
    if(this.brokenLegs!==4 || this.onApproach) {
      if(loaded)this.mixer.snap(POSE_KNUCKLE,'knuckle');
      this.startMove('walk');
      return;
    }
    this.move='none';
    this.moveT=0;
    this.liftW.fill(0);
    const down=this.brokenChest===2;
    const pose=down?POSE_KNEEL:POSE_HEART_SLUMP;
    const name=down?'kneel':'heart_slump';
    if(loaded)this.mixer.snap(pose,name);
    else this.mixer.play(pose,2,name);
  }

  /** Drop transient fight state before the caller restores its original world snapshot.
   * No phase, loot, quest or victory event is generated by leaving a memory. */
  endMemory(): void {
    this.shoulder.clear();
    this.bearing.reset();
    G.wakes?.clear?.(this.body.id);
    this.beamOff();
    this.hazards.clear();
    G.spawner?.despawnTag?.('uzur_adds');
    G.spawner?.setSuppressed?.(false);
    G.singer?.releasePlayer?.('memory');
    if (G.singer?.mode === 'boss') G.singer.dismiss?.('drop');
    G.motor?.cancelGrapple?.();
    this.restoreRespawn();
    this.onApproach=false;
    this.resume=null;
    this.rewardIn=0;
    this.phase = this.leaveT = this.calmT = this.fightT = this.shotTrack = this.cycle = 0;
    this.addsT = 20;
    this.fightQueued = false;
    this.enterState('dormant');
    this.move = 'none';
    this.crownInteract();
    for (const grip of this.gps) grip.gp.enabled = false;
    for (const core of this.cores) core.targetable = core.exposed = core.zone.active = false;
    // Reset the collider history too. Restoring the old pose should not carry the
    // passenger through the distance between the replay and the real mountain.
    this.syncColliders(0);
  }

  /** Re-engage after a reset when the player comes back (quest still on the fight step). */
  private maybeReengage(): void {
    if (this.state !== 'roam' || (this.log.resets===0 && !this.reachedFinale()))return;
    if (P.has && !this.shelteredInTown() && Math.hypot(P.x - this.root.x, P.z - this.root.z) < UZUR.reengage) this.startFight();
  }

  // -------------------------------------------------------------------------------------------
  // Core breaks
  // -------------------------------------------------------------------------------------------

  private onCoreBreak(c: UzurCore): void {
    let remaining = 0;
    for (const k of this.cores) if (!k.broken) remaining++;
    this.log.coreBreaks.push(`${c.def.id}@${this.fightT.toFixed(0)}`);
    G.events?.emit('boss:core', { id: c.def.id, broken: true, remaining });
    G.events?.emit('ui:toast', { text: `${c.def.name} shattered`, kind: 'quest' });
    fx('stone_chips', c.center.x, c.center.y, c.center.z, 2);
    fx('uzur_core',c.center.x,c.center.y,c.center.z,c.index+1);
    shakeAt(0.9, c.center.x, c.center.z, 250, 1);
    const rig = G.sleeperRig;
    if (rig?.cores?.[c.index]) rig.cores[c.index].alive = false;
    if (c.def.limb) {
      this.limbWeak[LIMBS.indexOf(c.def.limb)] = true;
      if (this.phase === 1) {
        if (this.brokenLegs >= 4) this.setPhase(2);
        else { this.hazards.clear(); this.startMove('stagger'); }
      }
    } else if (this.brokenChest >= 2 && this.phase === 2) {
      this.beamOff();
      this.setPhase(3);
    }
    // Intermediate breaks advance the objective without a new quest step.
    // Mark the combined snapshot dirty after the core and phase events so
    // page-hide and the normal autosave agree on the same set of cores.
    if(!G.trials?.current)G.rpg?.requestSave?.();
  }

  // -------------------------------------------------------------------------------------------
  // Locomotion
  // -------------------------------------------------------------------------------------------

  /** Advance the gait and fill the mixer's walk pose. */
  private walkCycle(dt: number, speed: number): void {
    const s = clamp(speed, 0.4, 1.2);
    const k0=this.phase===1?this.bearing.cadence(this.gait):1;
    this.gait = (this.gait + (4 / UZUR.gaitPeriod) * s * k0 * dt) % 4;
    const k = Math.floor(this.gait), u = this.gait - k;
    const wp = this.mixer.walkPose;
    lerpPose(wp, WALK_KEYS[k], WALK_KEYS[(k + 1) % 4], smooth(u));
    for (let i = 0; i < 4; i++) this.liftW[i] = 0;
    const limb = SWING_LIMB[k];
    const w = Math.sin(Math.PI * u) * (this.limbWeak[limb] ? 0.4 : 1);
    this.liftW[limb] = w;
    addPose(wp, LIFTS[limb], w);
  }

  /** A shoulder extends far beyond the knuckles during the next phase.
   * Choose a viable bearing in advance and keep the same turn during a
   * plant. At a cliff or the outer wall do not spin the far hand through
   * the wall to track a runner who crossed between the heels. */
  private fightHeading(tx:number,tz:number,rate:number,dt:number) {
    if((this.headingClock-=dt)<=0) {
      this.headingClock=.54;
      const x=this.root.x,z=this.root.z;
      const target=yawTo(tx-x,tz-z);
      let best=Infinity;
      this.heading=this.yaw;
      for(let j=-21;j<=21;j++) {
        const a=this.yaw+j*.085;
        const dx=-Math.sin(a),dz=-Math.cos(a);
        const width=Math.abs(dz)*49,length=Math.abs(dx)*49;
        const extent=Math.max(Math.abs(x+dx*132)+width,Math.abs(z+dz*132)+length);
        const flank=Math.max(Math.abs(x+dx*71)+width*1.31,Math.abs(z+dz*71)+length*1.31);
        const edge=Math.max(extent,flank);
        const wall=Math.max(0,edge-223);
        const dist=Math.hypot(tx-x,tz-z);
        const near=Math.abs(angleDelta(a,target));
        const cost=wall*.31+Math.abs(j)*.042+near*(dist<49?.61:1)
          +Math.max(0,Math.abs(x+dx*120)-179,Math.abs(z+dz*120)-182)*.013;
        if(cost>=best)continue;
        const px=x+dx*93,pz=z+dz*93;
        let blocked=0;
        for(let i=-2;i<=2;i++)if(this.frontBlocked(px+dz*22*i,pz-dx*22*i))blocked+=.74;
        if(cost+blocked>=best)continue;
        this.heading=a;
        best=cost+blocked;
      }
    }
    this.steer(this.root.x-Math.sin(this.heading)*120,this.root.z-Math.cos(this.heading)*120,rate,dt);
  }

  private strandedWrist() {
    // A blocked stride alone is a useful opening. Only take it away
    // when the remaining forearm would plant on top of a steep rim.
    const t=G.terrain;
    const floor=t.heightAt(this.root.x,this.root.z);
    for(let i=0;i<2;i++){
      if(this.cores[i].broken)continue;
      const {x,z}=this.contacts[i];
      if(t.heightAt(x,z)>floor+14 || t.slopeAt(x,z)>.72)return true;
    }
    return false;
  }

  /** A pillar can trap the near wrist while every heading in the forward
   * arc still puts a hand on the plateau. At a sustained block, look all
   * the way round for a plant where the elbow and both contacts fit. */
  private turnFromWall(tx:number,tz:number) {
    const {x,z}=this.root,t=G.terrain;
    const target=yawTo(tx-x,tz-z),h=t.heightAt(x,z);
    let best=Infinity,heading:number|null=null;
    for(let j=-32;j<32;j++){
      const turn=j*Math.PI/32;
      if(Math.abs(turn)<.38)continue;
      const a=this.yaw+turn,dx=-Math.sin(a),dz=-Math.cos(a);
      let cost=Math.abs(turn)*.58+Math.abs(angleDelta(a,target))*.33;
      if(cost>=best)continue;
      for(const side of [-1,1]){
        const hx=x+dx*92-dz*side*40,hz=z+dz*92+dx*side*40;
        if(this.frontBlocked(hx,hz))cost+=18;
        if(this.frontBlocked(hx+dx*32,hz+dz*32))cost+=5;
        if(this.frontBlocked(hx+dz*side*20,hz-dx*side*20))cost+=8;
        const dy=Math.abs(t.heightAt(hx,hz)-h);
        cost+=Math.max(0,dy-6)*.47+t.slopeAt(hx,hz)*2;
        if(!t.isLooseSand(hx,hz))cost+=2.5;
      }
      if(this.frontBlocked(x+dx*92,z+dz*92))cost+=8;
      if(cost<best){best=cost;heading=a;}
    }
    return heading;
  }

  private steer(tx: number, tz: number, rate: number, dt: number): void {
    const want = yawTo(tx - this.root.x, tz - this.root.z);
    this.wantYaw = want;
    const da = angleDelta(this.yaw, want);
    const st = rate * dt;
    this.yaw += Math.abs(da) <= st ? da : Math.sign(da) * st;
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
  }

  /** Clamp a walk target out of keep-outs and inside the zone. */
  private safeTarget(x: number, z: number): { x: number; z: number } {
    const o = _tgt;
    o.x = clamp(x, -UZUR.bound, UZUR.bound);
    o.z = clamp(z, -UZUR.bound, UZUR.bound);
    for (let ki = 0; ki <= KEEP_OUTS.length; ki++) {
      const k = ki < KEEP_OUTS.length ? KEEP_OUTS[ki] : PLATEAU;
      const dx = o.x - k.x, dz = o.z - k.z;
      const d = Math.hypot(dx, dz);
      if (d < k.r) {
        const s = d > 0.01 ? k.r / d : 1;
        o.x = k.x + (d > 0.01 ? dx * s : k.r);
        o.z = k.z + (d > 0.01 ? dz * s : 0);
      }
    }
    return o;
  }

  /** A reached phase authorises the scout's return. The fight can keep the
   * combat flag set even from town, so check actual danger here. */
  get canResumeAtEdge(): boolean {
    const p=G.motor?.pos;
    if(!p || !G.player?.alive || G.dungeon?.inside || G.trials?.current ||
       G.camels?.riding || G.singer?.hasPlayer || G.cam?.mode==='cinematic' || (G.cam as any)?.cine?.active ||
       G.threats?.count || this.onApproach || this.sweep.active ||
       (this.state!=='roam' && this.state!=='fight'))return false;
    if(Math.hypot(this.root.x-p.x,this.root.z-p.z)<115 && Math.hypot(p.x-TOWN.x,p.z-TOWN.z)>TOWN.r+3)return false;
    // A kneeling hand can extend 160 m and hang over the scout road.
    // It cannot strike on departure. Still keep all arrivals clear of it.
    const stationary=this.state==='roam' && this.brokenLegs===4 && this.move==='none';
    if(this.nearThreat(p,!stationary))return false;
    return this.brokenLegs>0 || this.reachedFinale();
  }

  private reachedFinale() {
    const step=G.quests?.currentStep?.(FINALE)?.id;
    return step==='legs'||step==='chest'||step==='crown';
  }

  private nearThreat(p: Spot,checkLimbs=true) {
    if(checkLimbs)for(const f of this.contacts)if(Math.hypot(p.x-f.x,p.z-f.z)<31)return true;
    for(const h of this.hazards.list)if(Math.hypot(p.x-h.x,p.z-h.z)<h.r+11)return true;
    for(const e of enemies)if(e.alive && Math.hypot(p.x-e.pos.x,p.z-e.pos.z)<(e.mode==='combat'?38:22))return true;
    return false;
  }

  /** Re-evaluate at the moment of departure. Face the body and compose
   * the camera separately so the passing Singer enters the same view. */
  approachSpot() {
    const p=this.canResumeAtEdge ? this.perimeter(TOWN.x,TOWN.z,134) : null;
    return p ? {...p,...this.edgeView(p)} : null;
  }

  private edgeView(p:Spot) {
    const dx=this.root.x-p.x,dz=this.root.z-p.z;
    const yaw=yawTo(dx,dz);
    const pitch=clamp(Math.atan2(this.root.y+30-p.y,Math.hypot(dx,dz)),0,.35);
    const line=this.brokenChest===2?null:G.singer?.previewPass?.(p.x,p.z);
    if(!line)return {viewYaw:yaw,pitch};
    const along=yawTo(line.x+8*line.dx-p.x,line.z+8*line.dz-p.z);
    const turn=G.camera?.aspect<.92 ? .16 : .36;
    return {viewYaw:yaw+clamp(angleDelta(yaw,along)*.5,-turn,turn),pitch};
  }

  // A single valid footprint at a cliff edge can still cost half a life
  // on the first dodge. Check the escape in both directions across the
  // approach and sample the whole runout, including the downhill edge.
  private clearExit(p:Spot,yaw:number) {
    const t=G.terrain;
    if(Math.max(Math.abs(p.x),Math.abs(p.z))>PLAY_HALF-28 ||
        Math.hypot(p.x-TOWN.x,p.z-TOWN.z)<TOWN.r+24)return false;
    for(let i=0;i<12;i++) {
      const a=yaw+i*Math.PI/6;
      const dx=Math.sin(a),dz=Math.cos(a);
      for(const r of [6,13]){
        const x=p.x+dx*r,z=p.z+dz*r;
        const y=t.heightAt(x,z);
        if(Math.abs(y-p.y)>.57*r || t.slopeAt(x,z)>.60)return false;
        if(r===6 && (i===3 || i===9) && !isOpenGround(x,y,z))return false;
      }
    }
    return true;
  }

  /** Check enough of the first frame to see both sides of the body.
   * A narrow crack in a pillar can let a single ray through. */
  private viewFrom(p:Spot) {
    if(!G.physics)return true;
    const x=this.root.x-p.x,z=this.root.z-p.z;
    _raySee.origin.x=p.x;
    _raySee.origin.y=p.y+1.58;
    _raySee.origin.z=p.z;
    for(const side of [0,-.105,.105]){
      const dx=x+z*side,dz=z-x*side,dy=this.root.y+23-_raySee.origin.y;
      const len=Math.hypot(dx,dy,dz);
      _raySee.dir.x=dx/len;
      _raySee.dir.y=dy/len;
      _raySee.dir.z=dz/len;
      if(G.physics.castRay(_raySee as any,len*.96,true,undefined,QUERY_WORLD,undefined,undefined,this.notRock))return false;
    }
    return true;
  }

  private perimeter(x:number,z:number,dist:number,outside?:ReturnType<Settling['fallClearance']>) {
    const base=Math.atan2(x-this.root.x,z-this.root.z);
    const sample=wakeSample();
    let approach:(Spot & {yaw:number})|null=null;
    let best=Infinity;
    let open:(Spot & {yaw:number})|null=null;
    let reserve:(Spot & {yaw:number})|null=null;
    const accept=(p:Spot)=>onTerrain(p) && !this.nearThreat(p) &&
      !G.wakes?.sample?.(p.x,p.z,sample)?.id;
    const radii=outside?[dist,154,102,182]:[dist];
    for(const radius of radii)for(let i=0;i<36;i++) {
      const a=base+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/18;
      const px=this.root.x+Math.sin(a)*radius,pz=this.root.z+Math.cos(a)*radius;
      if(outside && !outside(px,pz))continue;
      if(Math.abs(px)>230 || Math.abs(pz)>230 || Math.hypot(px-TOWN.x,pz-TOWN.z)<TOWN.r+6)continue;
      if(!G.terrain || G.terrain.slopeAt?.(px,pz)>.48)continue;
      const spot=findOpenGround(px,G.terrain.heightAt(px,pz),pz,1.5,0,accept);
      if(!spot)continue;
      const place={...spot,yaw:yawTo(this.root.x-spot.x,this.root.z-spot.z)};
      if(outside){
        const dx=TOWN.x-spot.x,dz=TOWN.z-spot.z,d=Math.hypot(dx,dz);
        if(d<TOWN.r+10 || !outside(place.x,place.z))continue;
        let clear=true;
        for(let j=1;j<=14;j++){
          const qx=spot.x+dx*j/d,qz=spot.z+dz*j/d;
          if(G.terrain.slopeAt(qx,qz)>.54 || !isOpenGround(qx,G.terrain.heightAt(qx,qz),qz)){
            clear=false;
            break;
          }
        }
        if(!clear)continue;
        open??=place;
        const k=1-TOWN.r/d;
        if(!outside(place.x,place.z,spot.x+dx*k,spot.z+dz*k,10))continue;
        approach??=place;
        if(this.viewFrom(place))return place;
        continue;
      }
      reserve??=place;
      if(!this.clearExit(place,place.yaw))continue;
      open??=place;
      const needRide=this.brokenChest<2;
      if(needRide && !(G.singer?.canCallAt?.(place.x,place.z) ?? G.terrain.isLooseSand(place.x,place.z)))continue;
      // On the first approach, choose a flank where the first lash cue
      // and the Sleeper share a frame. Once it has fallen, avoid sending
      // a player toward the back of a body 100 m deep.
      let score=0;
      if(this.brokenLegs===4)score=Math.abs(angleDelta(this.yaw+Math.PI,place.yaw))*2;
      const line=needRide && G.singer?.previewPass?.(place.x,place.z);
      if(line){
        const pass=yawTo(line.x+6*line.dx-place.x,line.z+6*line.dz-place.z);
        score+=Math.abs(angleDelta(place.yaw,pass));
      }
      if(score>=best)continue;
      if(!this.viewFrom(place))score+=3.5;
      if(score>=best)continue;
      if(score<.32)return place;
      approach=place;
      best=score;
    }
    return approach??open??reserve;
  }

  /** A safe spot on open ground `dist` m from the boss, toward (x, z) if possible. */
  safeEdge(x: number, z: number, dist: number): { x: number; z: number } {
    const base = Math.atan2(x - this.root.x, z - this.root.z);
    for (let i = 0; i < 18; i++) {
      const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35;
      const px = this.root.x + Math.sin(a) * dist, pz = this.root.z + Math.cos(a) * dist;
      if (Math.abs(px) > 230 || Math.abs(pz) > 230) continue;
      let bad = false;
      for (const m of MASSIFS) if (Math.hypot(px - m.x, pz - m.z) < Math.max(m.rx, m.rz) + 6) bad = true;
      if (Math.hypot(px - TOWN.x, pz - TOWN.z) < TOWN.r) bad = true;
      if (!bad && G.terrain && G.terrain.slopeAt?.(px, pz) > 0.6) bad = true;
      if (!bad) { _edge.x = px; _edge.z = pz; return _edge; }
    }
    _edge.x = clamp(this.root.x + Math.sin(base) * dist, -230, 230);
    _edge.z = clamp(this.root.z + Math.cos(base) * dist, -230, 230);
    return _edge;
  }

  /** True if a point the hands would reach is inside a massif footprint or Lastwater. */
  private frontBlocked(x: number, z: number): boolean {
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 25) return true;
    if (Math.abs(x) > 236 || Math.abs(z) > 236) return true;
    for (const m of MASSIFS) if (Math.hypot(x - m.x, z - m.z) < Math.max(m.rx, m.rz) + (m.kind === 'pinnacle' ? 30 : 12)) return true;
    // A rim far above where it stands (its own plateau from below): the hands cannot plant there.
    const tr = G.terrain;
    if (tr && tr.heightAt(x, z) - tr.heightAt(this.root.x, this.root.z) > UZUR.reachUp) return true;
    return false;
  }

  /** World position of a limb contact if posed as `p` at the current root (temporary FK). */
  private poseContact(p: Pose, limb: LimbId, out: THREE.Vector3): THREE.Vector3 {
    this.skel.applyPose(p);
    this.skel.place(this.root.x, this.root.y, this.root.z, this.yaw, this.pitch, this.roll);
    return this.skel.contact(limb, out);
  }

  // -------------------------------------------------------------------------------------------
  // Posing and placement
  // -------------------------------------------------------------------------------------------

  /** Mixer output + per-limb terrain fix (lift a limb whose contact would sink into the ground). */
  private pose(dt: number): void {
    const f = this.final;
    copyPose(f, this.mixer.update(dt));
    if (this.state === 'dormant') return;
    if(this.state==='fight' && this.phase===1)this.bearing.pose(f,dt);
    if (this.state==='fight' && this.phase===2) this.shuffle.apply(f,this.liftW,this.move==='slump'?0:1);
    else if(!this.mixer.walk)this.liftW.fill(0);
    for (let i = 0; i < 4; i++) addPose(f, LIFTS[i], this.liftFix[i]);
  }

  /** Root motion from planted contacts (no foot skating). */
  private walkRootMotion(dt: number): void {
    const sk = this.skel;
    sk.applyPose(this.final);
    sk.place(0, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      this.prevLocalC[i].copy(this.localC[i]);
      sk.contact(LIMBS[i], this.localC[i]);
    }
    if (this.clearing!==null || !this.mixer.walk || this.mixer.fading && this.mixer.fadeT < this.mixer.fadeDur * 0.5) return;
    let sw = 0, dz = 0;
    for (let i = 0; i < 4; i++) {
      const w = 1 - this.liftW[i];
      if (w <= 0.05) continue;
      sw += w;
      dz += w * (this.localC[i].z - this.prevLocalC[i].z);
    }
    if (sw <= 0) return;
    const adv = clamp(dz / sw, 0, 6 * dt);
    const fx_ = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    // The hands reach ~92 m ahead (±40 m): never walk them into a mesa or onto Lastwater.
    const rx_ = -fz * 40, rz_ = fx_ * 40;
    const ax = this.root.x + fx_ * (92 + adv), az = this.root.z + fz * (92 + adv);
    const bl = this.frontBlocked(ax - rx_, az - rz_) || this.frontBlocked(ax - rx_ * 0.5, az - rz_ * 0.5);
    const br = this.frontBlocked(ax + rx_, az + rz_) || this.frontBlocked(ax + rx_ * 0.5, az + rz_ * 0.5);
    if (bl || br || this.frontBlocked(ax, az)) {
      if(this.phase===1 && !this.onApproach && Math.hypot(this.root.x-PLATEAU.x,this.root.z-PLATEAU.z)>=PLATEAU.r) {
        this.blockedT+=dt;
        return;
      }
      // Turn away from the blocked side while walking on the spot.
      // Pick the turn direction once per block (else it dithers left/right on the spot).
      if (this.blockedT === 0) {
        const da = angleDelta(this.yaw, this.wantYaw);
        this.blockTurn = Math.abs(da) > 0.3 ? Math.sign(da) : br && !bl ? 1 : -1;
      }
      this.blockedT += dt;
      this.yaw += this.blockTurn * UZUR.turnWalk * 2.5 * dt;
      return;
    }
    this.blockedT = 0;
    if(this.phase===1 && !this.onApproach && Math.max(
      Math.abs(this.root.x+fx_*(132+adv))+Math.abs(fz*49),
      Math.abs(this.root.z+fz*(132+adv))+Math.abs(fx_*49))>232)return;
    this.root.x += fx_ * adv;
    this.root.z += fz * adv;
    this.log.maxRootStep = Math.max(this.log.maxRootStep, adv / Math.max(dt, 1e-4));
    // Hard fail-safes: inside the zone, out of keep-outs.
    this.root.x = clamp(this.root.x, -UZUR.bound, UZUR.bound);
    this.root.z = clamp(this.root.z, -UZUR.bound, UZUR.bound);
    for (const k of KEEP_OUTS) {
      const ddx = this.root.x - k.x, ddz = this.root.z - k.z;
      const d = Math.hypot(ddx, ddz);
      if (d < k.r && d > 0.01) {
        this.root.x = k.x + (ddx / d) * k.r;
        this.root.z = k.z + (ddz / d) * k.r;
      }
    }
  }

  /**
   * Root height, pitch and roll from the planted contacts over the terrain: the body tilts to
   * follow the slope between its fore and hind limbs, then sits on the weighted contact heights.
   */
  private ground(dt: number): void {
    const tr = G.terrain;
    if (!tr) return;
    if (this.state === 'dormant' && Number.isFinite(this.rigDormantY)) {
      this.root.y = this.rigDormantY;
      return;
    }
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const H = _h, W = _w;
    // Contact heights without this system's own terrain lift (LIFT_H per unit of liftFix).
    const L0 = _l0;
    let low = Infinity;
    for (let i = 0; i < 4; i++) {
      L0[i] = this.localC[i].y - this.liftFix[i] * LIFT_H[i];
      low = Math.min(low, L0[i]);
    }
    for (let i = 0; i < 4; i++) {
      const L = this.localC[i];
      H[i] = tr.heightAt(this.root.x + L.x * c + L.z * s, this.root.z - L.x * s + L.z * c);
      // Planted: within a few metres of the lowest contact (and not lifted by the walk).
      W[i] = clamp01(1 - (L0[i] - low) / 6) * (1 - this.liftW[i]);
    }
    // Pitch from fore (0, 1) vs hind (2, 3); roll from left (0, 2) vs right (1, 3). Only re-solved
    // while all four limbs are (nominally) down; held through stomps, rears and swings.
    let tp = this.pitch, trl = this.roll;
    let allDown = true;
    for (let i = 0; i < 4; i++) if (L0[i] - low > 4) allDown = false;
    if (allDown || this.mixer.walk || this.phase===2 && this.move!=='enter2') {
      // Walking: the swinging limb is weighted out (W includes the swing lift).
      const wf = W[0] + W[1], wb = W[2] + W[3], wl = W[0] + W[2], wr = W[1] + W[3];
      if (wf > 0.3 && wb > 0.3) {
        const hf = (H[0] * W[0] + H[1] * W[1]) / wf, hb = (H[2] * W[2] + H[3] * W[3]) / wb;
        const zf = (this.localC[0].z * W[0] + this.localC[1].z * W[1]) / wf;
        const zb = (this.localC[2].z * W[2] + this.localC[3].z * W[3]) / wb;
        tp = clamp(Math.atan2(hf - hb, Math.max(10, zb - zf)), -UZUR.maxPitch, UZUR.maxPitch);
      }
      if (wl > 0.3 && wr > 0.3) {
        const hl = (H[0] * W[0] + H[2] * W[2]) / wl, hr = (H[1] * W[1] + H[3] * W[3]) / wr;
        const xl = (this.localC[0].x * W[0] + this.localC[2].x * W[2]) / wl;
        const xr = (this.localC[1].x * W[1] + this.localC[3].x * W[3]) / wr;
        trl = clamp(Math.atan2(hr - hl, Math.max(10, xr - xl)), -UZUR.maxRoll, UZUR.maxRoll);
      }
    } else if (this.state === 'waking' || this.state === 'collapse' || this.state === 'dead') {
      tp = 0; trl = 0;
    }
    // When the wrists fold, the low ribs also bear weight. Keep solving
    // through the bow and each return from a roar. Allow the extra descent
    // during the last part of the kneel while the hind legs take the load.
    if((this.phase===2 && this.move==='slump') || (this.phase===3 && this.state==='fight')){
      const clearance=this.phase===3 ? 1.18 : .65;
      _e.set(this.pitch,this.yaw,this.roll,'YXZ');
      _m.makeRotationFromEuler(_e);
      const chest=this.skel.bones.chest.matrixWorld;
      for(const b of this.shoulder.beds) {
        if(b.index!==0)continue;
        for(let i=0;i<3;i++) {
          _v.lerpVectors(b.gripLocal,b.base,i===0?0:i===1?.37:1);
          _v.z=b.base.z;
          _v.applyMatrix4(chest).applyMatrix4(_m);
          const rise=tr.heightAt(this.root.x+_v.x,this.root.z+_v.z)+clearance-this.root.y-_v.y;
          const arm=-(_v.x*s+_v.z*c);
          if(arm>10)tp=Math.max(tp,Math.min(UZUR.maxPitch,this.pitch+rise/arm));
        }
      }
    }
    const snap = this.freshPlacement || this.state === 'waking' && this.stateT < 1;
    this.freshPlacement=false;
    const kr = snap ? 1 : 1 - Math.exp(-1.5 * dt);
    this.pitch += (tp - this.pitch) * kr;
    this.roll += (trl - this.roll) * kr;
    _e.set(this.pitch, this.yaw, this.roll, 'YXZ');
    _m.makeRotationFromEuler(_e);
    // Root height: the lowest planted contact sits on the ground, unless that buries another
    // planted limb by more than liftMax (then split the difference). Buried limbs get lifted.
    let lo = Infinity, hi = -Infinity;
    const need = _need;
    for (let i = 0; i < 4; i++) {
      _v.copy(this.localC[i]).applyMatrix4(_m);
      need[i] = H[i] - (_v.y - this.liftFix[i] * LIFT_H[i]);
      if (W[i] < 0.3) continue;
      lo = Math.min(lo, need[i]);
      hi = Math.max(hi, need[i]);
    }
    let target = lo < Infinity ? Math.max(lo, hi - UZUR.liftMax) : tr.heightAt(this.root.x, this.root.z);
    // The knuckles can no longer carry the torso. Settle the pelvis into
    // the sand over the second half of the fall, before measuring the scar.
    const sinking=this.state==='dead'?1:this.state==='collapse'?smooth((this.stateT-2.15)/3.92):0;
    if(sinking)target+=sinking*(tr.heightAt(this.root.x,this.root.z)-6.4-target);
    if (!Number.isFinite(target)) return;
    const k = snap ? 1 : 1 - Math.exp(-(3+4*sinking) * dt);
    // Rate-limited: no popping when the planted set changes (the lift fix covers the gap).
    const dy = (target - this.root.y) * k;
    this.root.y += snap ? dy : clamp(dy, -(UZUR.maxRise+16*sinking) * dt, UZUR.maxRise * dt);
    if (!Number.isFinite(this.root.y)) this.root.y = tr.heightAt(this.root.x, this.root.z);
    const kl = snap?1:1-Math.exp(-5*dt);
    for (let i = 0; i < 4; i++) {
      // Every limb (also ones weighted out of the height solve) is lifted clear of the ground.
      const err = need[i] - this.root.y;
      const want = clamp(err / LIFT_H[i], 0, 1.3)*(1-sinking);
      this.liftFix[i] += (want - this.liftFix[i]) * kl;
    }
    if (!Number.isFinite(this.pitch)) this.pitch = 0;
    if (!Number.isFinite(this.roll)) this.roll = 0;
  }

  /** Run after root motion, before contacts, sockets and the visual rig.
   * A committed strike uses the same landing pose as its warning. */
  private clearRider(dt:number) {
    const s=G.singer;
    const rider=this.state==='fight' && this.phase<=2 && s?.riding && s.headPos ? G.motor?.pos : null;
    // A dismount can leave the courier in the same crossing. Let a
    // leaping or lashing rider finish it without closing the arm.
    if(rider&&this.phase===2)this.transferTime=2.2;
    else this.transferTime=Math.max(0,this.transferTime-dt);
    const transfer=this.phase===2 && this.transferTime>0 && !this.onBoard && G.motor?.state!=='dead';
    if(!rider && !transfer && !this.recoil.active && !this.knuckles[0].active && !this.knuckles[1].active)return;
    this.skel.place(this.root.x,this.root.y,this.root.z,this.yaw,this.pitch,this.roll);
    const feet=this.bearing.feet;
    for(let i=0;i<2;i++){
      const roll=this.knuckles[i];
      if(this.phase!==1 && !roll.active)continue;
      const hit=this.move==='slam'?UZUR_ATTACKS.slam
        :this.move==='stomp' && this.stompSide===i?UZUR_ATTACKS.stomp:null;
      const time=hit?hit.windup+hit.fall-this.moveT:-1;
      roll.solve(this.skel,this.final,this.phase===1?rider:null,time,dt,!hit&&(this.limbWeak[i]||feet[i].recoil>0));
    }
    const limbs=this.phase===2 ? 15 : this.phase===1
      ? (feet[2].recoil>0?4:0)|(feet[3].recoil>0?8:0) : 0;
    if(limbs || this.recoil.active){
      const at=rider || (transfer?G.motor?.pos:null);
      this.recoil.solve(this.skel,this.final,at,rider?s?.headPos:at??undefined,dt,limbs);
    }
  }

  private place(): void {
    if (!Number.isFinite(this.root.x) || !Number.isFinite(this.root.z)) this.root.set(SLEEPER.x, this.root.y, SLEEPER.z);
    const sk = this.skel;
    sk.place(this.root.x, this.root.y, this.root.z, this.yaw, this.pitch, this.roll);
    const tr = G.terrain;
    for (let i = 0; i < 4; i++) {
      sk.contact(LIMBS[i], this.contacts[i]);
      const h = tr ? tr.heightAt(this.contacts[i].x, this.contacts[i].z) : this.root.y;
      this.planted[i] = this.contacts[i].y - h < 3;
    }
    sk.point('head',0,8.44,-11.25,this.mouth);
    sk.point(CROWN.bone, this.crownP[0], this.crownP[1], this.crownP[2], this.crown);
    this.body.pos.set(this.root.x, this.root.y, this.root.z);
    this.maybeReengage();
  }

  private syncCores(): void {
    const sk = this.skel;
    const tr = G.terrain;
    const fight = this.state === 'fight';
    const open = this.chestOpen();
    const slumped = this.move === 'slump';
    for (let i = 0; i < this.cores.length; i++) {
      const c = this.cores[i];
      const def = SLEEPER_CORES[i];
      sk.point(def.bone, def.pos[0], def.pos[1], def.pos[2], c.center);
      const r = def.radius;
      const isLeg = c.def.limb !== null;
      c.exposed = fight && !c.broken && (isLeg ? this.phase === 1 : open);
      if(i<2) {
        const pt=c.splitLocal;
        if(pt[2]>0)sk.point(def.bone,pt[0],pt[1],pt[2],c.split.center);
        c.split.active=pt[2]>0 && c.exposed && this.planted[i];
      }
      c.targetable = c.exposed;
      c.zone.active = c.exposed;
      const rc = G.sleeperRig?.cores?.[i];
      if (rc) {
        rc.open = c.exposed;
        if(!isLeg){
          const source=fight && this.phase===2 && !open && !c.broken && this.sweep.active && this.sweep.source===i;
          rc.pressure.set(c.exposed?this.ventPressure:0,source?clamp01(this.sweep.time/this.sweep.warn):0);
        }
      }
      // Column: a planted limb's core (or the slumped chest) can be hit from the ground below it.
      const g = tr ? tr.heightAt(c.center.x, c.center.z) : this.root.y;
      const limbIdx = isLeg ? LIMBS.indexOf(c.def.limb!) : -1;
      const column = isLeg ? this.planted[limbIdx] : slumped;
      c.radius = r;
      if (isLeg && !column) this.plantR[limbIdx] = 0;
      if (column && isLeg) {
        // A planted limb: the whole hand or foot under the core takes the blow (the crystal is
        // still the weak point), so a blade can reach it from wherever the rock lets you stand.
        const ct = this.contacts[limbIdx];
        const cg = tr ? tr.heightAt(ct.x, ct.z) : this.root.y;
        // (based well under the sand: the ground round a foot is rarely level with it)
        c.pos.set(ct.x, cg - 8, ct.z);
        if (!this.plantR[limbIdx]) this.plantR[limbIdx] = this.footprint(limbIdx, ct, cg);
        c.radius = this.plantR[limbIdx];
        c.height = Math.max(r * 2, c.center.y - cg + r) + 8;
      } else if (column && c.center.y - r > g) {
        c.pos.set(c.center.x, g, c.center.z);
        c.height = c.center.y - g + r;
      } else {
        c.pos.set(c.center.x, c.center.y - r, c.center.z);
        c.height = r * 2;
      }
      c.root.position.copy(c.center);
    }
  }

  /** Radius of a planted hand or foot's rock round its contact point, within a man's reach of the ground. */
  private footprint(limb: number, ct: THREE.Vector3, ground: number): number {
    const bone = CONTACT[LIMBS[limb]].bone;
    const pl = this.plates.find((p) => p.bone === bone);
    if (!pl) return 6;
    const e = this.skel.bones[bone].matrixWorld.elements;
    let far = 0;
    for (const pts of pl.pts) {
      for (let k = 0; k < pts.length; k += 3) {
        const x = pts[k], y = pts[k + 1], z = pts[k + 2];
        if (e[1] * x + e[5] * y + e[9] * z + e[13] > ground + 3.5) continue;
        far = Math.max(far, Math.hypot(e[0] * x + e[4] * y + e[8] * z + e[12] - ct.x, e[2] * x + e[6] * y + e[10] * z + e[14] - ct.z));
      }
    }
    return clamp(far + 0.4, 5, 24);
  }

  /** Top of the boss's own rock under (x, z), looking down from `fromY` (null: none there). */
  private rockTop(x: number, z: number, fromY: number): number | null {
    _rayDown.origin.x = x; _rayDown.origin.y = fromY; _rayDown.origin.z = z;
    const h = G.physics.castRay(_rayDown as any, 140, true, undefined, QUERY_WORLD, undefined, undefined, this.isRock);
    return h ? fromY - h.timeOfImpact : null;
  }

  /**
   * Phase 3. Bowed to the ground, its back is a tilted plateau and the bone-space crown is deep
   * inside it. Put the crown where a rider can stand (on top, at the foot of the spire) and the
   * two whip lips at the plateau's edges either side. Measured while it is still; kept in chest
   * space so they ride its heaves.
   */
  private perchCrown(dt: number): void {
    if(this.phase===3 && this.shoulder.enabled) {
      const gap=this.shoulder.find('gap');
      this.crown.copy(gap.centre).addScaledVector(this.shoulder.normal,1.2);
      return;
    }
    if (!G.physics || !this.plates.length || this.state !== 'fight' || this.phase !== 3) return;
    this.perchT -= dt;
    if (this.perchT > 0 || this.move !== 'kneel' || this.moveT < 1) return;
    this.perchT = 0.35;
    const chest = this.skel.bones[CROWN.bone].matrixWorld;
    _v.set(CROWN.p[0], CROWN.p[1], CROWN.p[2]).applyMatrix4(chest);
    const cx = _v.x, cz = _v.z;
    const top = this.rockTop(cx, cz, _v.y + 70);
    if (top === null) return;
    _m.copy(chest).invert();
    const put = (p: number[], x: number, y: number, z: number) => {
      _v2.set(x, y, z).applyMatrix4(_m);
      p[0] = _v2.x; p[1] = _v2.y; p[2] = _v2.z;
    };
    put(this.crownP, cx, top + 1, cz);
    // its shoulders run along the chest's own x: walk out each way until the rock falls away
    const e = chest.elements;
    const al = Math.hypot(e[0], e[2]) || 1;
    const ax = e[0] / al, az = e[2] / al;
    for (const g of this.gps) {
      const sgn = g.def.id === 'lip_l' ? -1 : g.def.id === 'lip_r' ? 1 : 0;
      if (g.def.id === 'crown') put(g.p, cx, top + 0.8, cz);
      if (!sgn) continue;
      let lx = cx, lz = cz, ly = top;
      for (let d = 1.5; d <= 36; d += 1.5) {
        const x = cx + ax * sgn * d, z = cz + az * sgn * d;
        const t = this.rockTop(x, z, top + 40);
        if (t === null || t < ly - 4) break;
        lx = x; lz = z; ly = t;
      }
      put(g.p, lx + ax * sgn * 0.9, ly + 0.5, lz + az * sgn * 0.9);
    }
  }

  private syncGrapple(): void {
    const bit = this.state === 'fight' ? 1 << (this.phase - 1) : 0;
    for (const g of this.gps) {
      this.skel.point(g.def.bone, g.p[0], g.p[1], g.p[2], g.gp.pos);
      let on = (g.def.phases & bit) !== 0;
      if (on && g.def.id.startsWith('core_')) on = !this.cores[LIMBS.indexOf(g.def.id.slice(5) as LimbId)].broken;
      g.gp.enabled = on;
    }
  }

  private syncRig(): void {
    const rig = G.sleeperRig;
    if (!rig) return;
    try {
      if(this.seat)this.seat.visible=this.state!=='dormant' && (this.state!=='waking'||this.stateT>1.8);
      rig.applyPose(this.final);
      rig.root.position.copy(this.root);
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.set(this.pitch, this.yaw, this.roll);
      if(this.state==='waking' && rig.shellGroup) {
        // The shell stays in the dormant frame as the body underneath turns.
        // Negating the Euler angles in the same order leaves a residual roll.
        const inv=rig.shellGroup.quaternion.copy(rig.root.quaternion).invert();
        rig.shellGroup.position.set(0,this.shellHeight-this.root.y,0).applyQuaternion(inv);
        inv.multiply(_q.setFromAxisAngle(_v.set(0,1,0),this.shellYaw));
      }
      rig.heat=crownHeat(this.state,this.stateT);
      if (this.state !== 'dormant' && this.state !== 'waking') rig.awake = this.state === 'dead' ? 0 : this.state==='collapse'?1-smooth((this.stateT-3.15)/3.84):1;
    } catch (err) {
      console.warn('[uzur] rig sync failed', err);
    }
  }

  // -------------------------------------------------------------------------------------------
  // Kinematic colliders + carrying the player
  // -------------------------------------------------------------------------------------------

  private buildColliders(): void {
    const R = G.RAPIER, W = G.physics;
    for (const d of segDefs()) {
      const len = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1], d.b[2] - d.a[2]);
      const seg: Seg = {
        bone: d.bone, a: d.a, b: d.b, r: d.r, half: len / 2,
        A: new THREE.Vector3(), B: new THREE.Vector3(), pA: new THREE.Vector3(), pB: new THREE.Vector3(),
        body: null, col: null,
      };
      if (R && W) {
        try {
          seg.body = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(this.root.x, -500, this.root.z));
          seg.col = W.createCollider(R.ColliderDesc.capsule(seg.half, seg.r).setCollisionGroups(GROUPS_STATIC), seg.body);
          seg.col.setEnabled(false);
        } catch (err) {
          console.warn('[uzur] collider failed', err);
          seg.body = seg.col = null;
        }
      }
      this.segs.push(seg);
    }
    // The rock itself: one body per bone, a hull per chunk. The capsules above stay as the
    // fallback (no rig, no physics) and are switched off wherever these exist.
    const rig = G.sleeperRig;
    if (R && W && rig?.rockPoints) {
      for (const bone of BONE_NAMES) {
        try {
          const chunks: Float32Array[] = rig.rockPoints(bone, 2);
          if (!chunks.length) continue;
          this.settling.add(bone,chunks);
          const plate: Plate = {
            bone, body: W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()), cols: [],
            cur: new THREE.Matrix4(), prev: new THREE.Matrix4(),
            pts: LIMBS.some((l) => CONTACT[l].bone === bone) ? chunks : [],
          };
          for (const pts of chunks) {
            const desc = R.ColliderDesc.convexHull(pts);
            if (!desc) continue;
            const col = W.createCollider(desc.setCollisionGroups(GROUPS_STATIC), plate.body);
            plate.cols.push(col);
            this.plateOf.set(col.handle, plate);
          }
          this.plates.push(plate);
        } catch (err) {
          console.warn('[uzur] rock collider failed', bone, err);
        }
      }
      for(const part of rig.grasp?.stones??[]){
        const desc=R.ColliderDesc.convexHull(part.points);
        if(!desc)continue;
        const body=W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
        const col=W.createCollider(desc.setCollisionGroups(GROUPS_STATIC),body);
        const p:FingerPlate={bone:part.bone,part,body,cols:[col],pts:[],active:false,
          cur:new THREE.Matrix4(),prev:new THREE.Matrix4()};
        col.setEnabled(false);
        this.fingers.push(p);
        this.plateOf.set(col.handle,p);
      }
    }
  }

  /**
   * Grapple points, the crown and the cores were laid out on the bones; the rock is thicker than
   * that. Move each out to the stone you can see. Runs once, while the hulls still sit in bone space.
   */
  private snapToRock(): void {
    const R = G.RAPIER;
    if (!R || !this.plates.length) return;
    const far = 120;
    /** Distance from `a` along unit `d` to where the ray leaves the bone's rock (null: never touches it). */
    const surface = (bone: BoneName, a: number[], d: number[]): number | null => {
      const pl = this.plates.find((p) => p.bone === bone);
      if (!pl) return null;
      const ray = new R.Ray(
        { x: a[0] + d[0] * far, y: a[1] + d[1] * far, z: a[2] + d[2] * far }, { x: -d[0], y: -d[1], z: -d[2] });
      let best: number | null = null;
      for (const c of pl.cols) {
        const t = c.castRay(ray, far * 2, true);
        if (t >= 0 && (best === null || far - t > best)) best = far - t;
      }
      return best;
    };
    const out = (bone: BoneName, p: number[], a: number[], d: number[], lift: number): boolean => {
      const l = Math.hypot(d[0], d[1], d[2]);
      if (l < 1e-4) return false;
      const u = [d[0] / l, d[1] / l, d[2] / l];
      const t = surface(bone, a, u);
      if (t === null) return false;
      p[0] = a[0] + u[0] * (t + lift); p[1] = a[1] + u[1] * (t + lift); p[2] = a[2] + u[2] * (t + lift);
      return true;
    };
    // Grapple points: straight out from the bone's long axis, or from the joint for the ones past its end.
    for (const g of this.gps) {
      const p = g.def.p;
      if (!out(g.def.bone, g.p, [0, p[1], 0], [p[0], 0, p[2]], 0.7)) out(g.def.bone, g.p, [0, 0, 0], p, 0.7);
    }
    // Cores: set in the face of the rock, standing proud of it (the rig's crystals move with them).
    const rig = G.sleeperRig;
    for (let i = 0; i < SLEEPER_CORES.length; i++) {
      const def = SLEEPER_CORES[i];
      const p = def.pos as number[];
      const done = def.bone === 'chest'
        ? out(def.bone, p, [p[0], p[1], 0], [0, 0, Math.sign(p[2]) || -1], def.radius * 0.1)
        : out(def.bone, p, [0, p[1], 0], [p[0], 0, p[2]], def.radius * 0.1);
      if (done) rig?.cores?.[i]?.mesh?.position.set(p[0], p[1], p[2]);
      if(i<2)out(def.bone,this.cores[i].splitLocal,[0,p[1]-3.2,0],[i===0?-.39:.39,0,1],.35);
    }
    for (const pl of this.plates) for (const c of pl.cols) c.setEnabled(false);
  }

  private moveFingers(){
    const time=this.state==='fight'&&this.phase===3
      ? this.move==='enter3'?this.moveT-3.6:this.move==='roar'?this.moveT:0
      : 0;
    G.sleeperRig?.grasp?.update(this.skel,time);
    for(const p of this.fingers){
      const mesh=p.part.mesh;
      if(p.active!==mesh.visible)p.cols[0].setEnabled(mesh.visible);
      if(!mesh.visible){p.active=false;continue;}
      p.prev.copy(p.cur);
      p.cur.multiplyMatrices(this.skel.bones[p.bone].matrixWorld,mesh.matrix);
      p.cur.decompose(_v,_q,_v2);
      if(!p.active){
        p.prev.copy(p.cur);
        p.body.setTranslation(_v,true);
        p.body.setRotation(_q,true);
        p.active=true;
      }else{
        p.body.setNextKinematicTranslation(_v);
        p.body.setNextKinematicRotation(_q);
      }
    }
  }

  private syncColliders(dt: number): void {
    const on = this.state !== 'dormant' && !(this.state === 'waking' && this.stateT < 6);
    const sk = this.skel;
    for (const s of this.segs) {
      s.pA.copy(s.A); s.pB.copy(s.B);
      sk.point(s.bone, s.a[0], s.a[1], s.a[2], s.A);
      sk.point(s.bone, s.b[0], s.b[1], s.b[2], s.B);
      if (!s.body) continue;
      if (on !== this.collidersOn) s.col?.setEnabled(on && !this.plates.length);
      _v.copy(s.B).sub(s.A);
      const l = _v.length();
      if (l > 1e-4) _q.setFromUnitVectors(_up, _v.multiplyScalar(1 / l));
      _tr.x = (s.A.x + s.B.x) * 0.5; _tr.y = (s.A.y + s.B.y) * 0.5; _tr.z = (s.A.z + s.B.z) * 0.5;
      if (on) {
        s.body.setNextKinematicTranslation(_tr);
        s.body.setNextKinematicRotation(_q);
      }
    }
    for (const pl of this.plates) {
      if (on !== this.collidersOn) for (const c of pl.cols) c.setEnabled(on);
      pl.prev.copy(pl.cur);
      pl.cur.copy(sk.bones[pl.bone].matrixWorld);
      if (!on) continue;
      pl.cur.decompose(_v, _q, _v2);
      _tr.x = _v.x; _tr.y = _v.y; _tr.z = _v.z;
      if (this.collidersOn) {
        pl.body.setNextKinematicTranslation(_tr);
        pl.body.setNextKinematicRotation(_q);
      } else {
        // just switched on: appear in place rather than sweep in from where the hulls were built
        pl.body.setTranslation(_tr, true);
        pl.body.setRotation(_q, true);
      }
    }
    this.moveFingers();
    const was = this.collidersOn;
    this.collidersOn = on;
    if (!on) return;
    if (!this.plates.length) this.carryPlayer(dt);
    else if (was) this.rideRock();
  }

  /** A high breach can hit the knuckle well before the low sand ram.
   * Query the last solid placement, in the same frame as the crest. */
  wristContact(i:number,head:THREE.Vector3,radius:number,out:THREE.Vector3) {
    if(!this.collidersOn || !this.plates.length || head.distanceToSquared(this.contacts[i])>76*76)return false;
    if(!this.crest || this.crest.radius!==radius)this.crest=new G.RAPIER.Ball(radius);
    const hand=i?'handR':'handL',wrist=i?'foreR':'foreL';
    // Bound the search to the moving mouth before locating the contact.
    const hit=G.physics.intersectionWithShape(head,IDENTITY,this.crest,undefined,QUERY_WORLD,undefined,undefined,c=>{
      const bone=this.plateOf.get(c.handle)?.bone;
      return bone===hand || bone===wrist;
    });
    if(!hit)return false;
    const near=G.physics.projectPoint(head,true,undefined,QUERY_WORLD,undefined,undefined,c=>c.handle===hit.handle);
    if(!near)return false;
    out.copy(near.point);
    return head.distanceToSquared(out)<=radius*radius;
  }

  /** On the rock: go where the stone underfoot goes, and get out of any that swept into you. */
  private rideRock(): void {
    const m = G.motor, W = G.physics;
    if (!m || !W || !P.has || !P.alive || this.onBoard || m.state==='external')return;
    let moved = false;
    if (m.grounded && !this.onBoard) {
      _rayDown.origin.x = P.x; _rayDown.origin.y = P.y + 0.6; _rayDown.origin.z = P.z;
      const h = W.castRay(_rayDown as any, 1.5, true, undefined, QUERY_WORLD);
      const pl = h ? this.plateOf.get(h.collider.handle) : undefined;
      if (pl) {
        _v.copy(m.pos).applyMatrix4(_m.copy(pl.prev).invert()).applyMatrix4(pl.cur);
        const step = _v.distanceTo(m.pos);
        if (step > 0 && step < 8) {
          m.pos.copy(_v);
          moved = true;
          this.log.maxCarry = Math.max(this.log.maxCarry, step);
        }
      }
    }
    // Swept into the player: out through the nearest face. (Not mid-whip: the cord hauls a rider
    // over lips and through overhangs on its own, and ends outside the stone.)
    const tr0 = G.terrain;
    // Query the full capsule. Projecting just the midpoint misses a
    // shin that clips the ankles, or the second overlapping hull at a
    // knuckle. Resolve it against that limb before the stuck timer runs.
    const shell=(m as PlayerMotor).collider?.shape;
    if(shell && tr0 && m.state!=='grapple')for(let i=0;i<5;i++) {
      _tr.x=m.pos.x;_tr.y=m.pos.y+.91;_tr.z=m.pos.z;
      const other=W.intersectionWithShape(_tr,IDENTITY,shell,undefined,QUERY_WORLD,undefined,undefined,this.isRock);
      if(!other)break;
      const overlap=other.contactShape(shell,_tr,IDENTITY,0);
      if(!overlap || overlap.distance>=-.018)break;
      const n=overlap.normal1,depth=-overlap.distance;
      const gy=tr0.heightAt(_tr.x,_tr.z);
      _v.set(n.x,n.y,n.z);
      if(n.y<-.22 && m.pos.y<gy+depth+.62) {
        // Under a dropping foot, exit to the nearer side of THAT foot,
        // not radially away from the mountain's entire body.
        const pl=this.plateOf.get(other.handle);
        const bone=pl?.bone;
        const id=bone?.endsWith('L')?0:1;
        const sole=this.contacts[id+(bone?.startsWith('foot') || bone?.startsWith('shin')?2:0)];
        _v.set(_tr.x-sole.x,0,_tr.z-sole.z);
      }
      if(_v.lengthSq()<1e-6)_v.set(1,0,0);
      m.pos.addScaledVector(_v.normalize(),Math.min(depth+.115,2.87));
      m.pos.y=Math.max(m.pos.y,tr0.heightAt(m.pos.x,m.pos.z)+.02);
      moved=true;
    }
    const low = tr0 ? m.pos.y - tr0.heightAt(m.pos.x, m.pos.z) < 2.5 : false;
    for (let i = 0; i < (m.state === 'grapple' ? 0 : low ? 6 : 2); i++) {
      _tr.x = m.pos.x; _tr.y = m.pos.y + 0.9; _tr.z = m.pos.z;
      const pr = W.projectPoint(_tr, false, undefined, QUERY_WORLD, undefined, undefined, this.isRock);
      if (!pr || !pr.isInside) break;
      _v.set(pr.point.x - _tr.x, pr.point.y - _tr.y, pr.point.z - _tr.z);
      const l = _v.length();
      if (low && (_v.y < -0.25 * l || l < 1e-3)) {
        // On the sand, never down into it: from under a limb, out sideways and away from the body.
        _v.set(m.pos.x - this.root.x, 0, m.pos.z - this.root.z);
        if (_v.lengthSq() < 1e-4) _v.set(0, 0, 1);
        m.pos.addScaledVector(_v.normalize(), 2);
      } else if (l > 1e-3) {
        m.pos.addScaledVector(_v, Math.min(l + 0.5, 3) / l);
      }
      moved = true;
    }
    // Only after we moved the player (never touches someone in the Undercroft).
    const tr = G.terrain;
    if (tr && moved) {
      const gy = tr.heightAt(m.pos.x, m.pos.z);
      if (m.pos.y < gy) m.pos.y = gy + 0.05;
    }
  }

  private readonly isRock = (c: any): boolean => this.plateOf.has(c.handle);
  private readonly notRock = (c: any): boolean => !this.plateOf.has(c.handle);

  /** Carry a player standing on a moving limb; push them out of a limb that swept into them. */
  private carryPlayer(_dt: number): void {
    const m = G.motor;
    if (!m || !P.has || !P.alive) return;
    _v.set(P.x, P.y + 0.9, P.z);
    let best: Seg | null = null, bestGap = 1e9, bestT = 0;
    for (const s of this.segs) {
      const t = segParam(_v, s.A, s.B);
      _v2.copy(s.A).lerp(s.B, t);
      const gap = _v.distanceTo(_v2) - s.r - 0.9;
      if (gap < bestGap) { bestGap = gap; best = s; bestT = t; }
    }
    if (!best) return;
    if (bestGap < -0.3) {
      // Swept into the player: push out along the normal.
      _v2.copy(best.A).lerp(best.B, bestT);
      _v3.copy(_v).sub(_v2);
      // Never into the ground: from under a limb, out sideways (horizontal part only).
      if (_v3.y < 0) {
        _v3.y = 0;
        if (_v3.lengthSq() < 1e-4) _v3.set(P.x - this.root.x, 0, P.z - this.root.z);
        const lh = _v3.length() || 1;
        // Horizontal distance to clear the capsule at the player's height.
        m.pos.addScaledVector(_v3, Math.min(12, best.r + 1.2 - Math.hypot(_v.x - _v2.x, _v.z - _v2.z)) / lh);
      } else {
        const l = _v3.length() || 1;
        m.pos.addScaledVector(_v3, (-bestGap) / l);
      }
    }
    if (bestGap < 0.6 && m.grounded) {
      // Standing on it: move with the bone (delta of the closest point).
      _v2.copy(best.A).lerp(best.B, bestT);
      _v3.copy(best.pA).lerp(best.pB, bestT);
      _v2.sub(_v3);
      const step = _v2.length();
      if (step > 0 && step < 8) {
        m.pos.add(_v2);
        this.log.maxCarry = Math.max(this.log.maxCarry, step);
      }
    }
    // Only after we moved the player (never touches someone in the Undercroft).
    const tr = G.terrain;
    if (tr && bestGap < 0.6) {
      const gy = tr.heightAt(m.pos.x, m.pos.z);
      if (m.pos.y < gy) m.pos.y = gy + 0.05;
    }
  }
}

const _rayDown = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: -1, z: 0 } };
const _raySee = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: -1, z: 0 } };
const _tgt = { x: 0, z: 0 };
const _edge = { x: 0, z: 0 };

function segParam(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  if (l2 < 1e-8) return 0;
  return clamp01(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2);
}

function distToSeg(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const t = segParam(p, a, b);
  const x = a.x + (b.x - a.x) * t - p.x, y = a.y + (b.y - a.y) * t - p.y, z = a.z + (b.z - a.z) * t - p.z;
  return Math.sqrt(x * x + y * y + z * z);
}

void rndRange;
