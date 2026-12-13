// Procedural animation for the humanoid body. Locomotion is foot-IK driven by speed; weapons are
// held with two-bone arm IK in chest space; attacks are sparse keyframe clips (humanoidMoves.ts)
// layered over both with a short cross-fade. The owner fills in a `HumanoidDrive` each frame.

import * as THREE from 'three';
import { clamp, clamp01, lerp, smoothstep, damp } from '../core/math';
import { type HumanoidBody, type BoneId, LEG_UPPER, LEG_LOWER, ARM_UPPER, ARM_LOWER, HIP_HEIGHT } from './humanoidBody';
import {
  CARRY, findClip, sampleClip, NCH, SHOULDER_X,
  C_HIPSYAW, C_HIPSX, C_HIPSY, C_HIPSZ, C_LEAN, C_ROLL, C_ROOTYAW, C_ROOTY, C_ROOTZ, C_SPINEX, C_SPINEY, C_CHESTX, C_CHESTY,
  C_HEADX, C_HEADY, C_AR, C_FR, C_AL, C_FL, C_IKR, C_HR, C_DR, C_UR, C_IKL, C_HL, C_DL, C_UL, C_G2ON, C_G2, C_FTL, C_FTR,
  C_PTL, C_PTR, C_AIM,
} from './humanoidClips';
import { actionClipTime } from './humanoidMoves';
import { pairHands } from './pairedHands';

export { CLIPS, defineClip, defineCarry, CARRY, findClip, type ClipPose, type Clip } from './humanoidClips';

export type HumanoidMode = 'ground' | 'air' | 'slide' | 'dodge' | 'dead' | 'stagger' | 'ride' | 'sit' | 'grapple';

/** An optional facial direction for a staged conversation or a resident at work. */
export interface HumanoidExpression {
  attention: number;
  voice: number;
  squint: number;
  brow: number;
}

export interface HumanoidDrive {
  /** Horizontal speed, m/s. */
  speed: number;
  /** Direction of travel in body space: x = to the body's right, f = forward. Unit-ish. */
  moveX: number;
  moveF: number;
  mode: HumanoidMode;
  /** Seconds in the current mode. */
  modeT: number;
  /** Set only while on the Singer. Zero during the tow, one on its back. */
  undertow?: number;
  towSide?: number;
  ducked?: boolean;
  /** Metres of water against a standing courier. */
  wade?: number;
  /** Vertical speed (air pose). */
  vy: number;
  /** Yaw rate, rad/s (lean into turns). */
  turn: number;
  /** Slide carve (rad/s) and tuck 0..1. */
  carve: number;
  tuck: number;
  /** Set to the impact speed on the frame of a landing; the animator consumes it. */
  land: number;
  /** Ground rise per metre along the facing direction (positive = uphill ahead). */
  slope: number;
  /** Contact normal in the actor frame and floor offset from its visual root.
   * Supplied on weight-bearing frames. Leave scripted leaps and mounts alone. */
  support?: THREE.Vector3;
  floorOffset?: number;
  /** Attached hook in the actor frame, retained through the mantle. */
  lashGrip?: THREE.Vector3;
  /** Upper-body aim pitch, radians (+ up). */
  aimPitch: number;
  /** Action clip name and its time (phase time for attacks: 0..1 windup, 1..2 active, 2..3 recovery). */
  action: string | null;
  actionT: number;
  /** Coarse "what is in hand" (kept for older callers; `weapon` wins when set). */
  armed: 'none' | 'melee' | 'ranged';
  /** 0..1 sprint lean. */
  sprint: number;
  /** Carry pose key: a weapon class ('scimitar', 'spear', ...) or an idle pose ('pose:crossed'). */
  weapon?: string | null;
  /** Where the head and chest turn to look, relative to body yaw (radians, + left), and up. */
  lookYaw?: number;
  lookPitch?: number;
  expression?: HumanoidExpression;
  grip?: readonly [left: number, right: number];
  /** Set > 0 on the frame of taking a hit; the animator consumes it (a flinch). */
  flinch?: number;
}

export function makeDrive(): HumanoidDrive {
  return {
    speed: 0, moveX: 0, moveF: 1, mode: 'ground', modeT: 0, vy: 0, turn: 0, carve: 0, tuck: 0, land: 0, slope: 0,
    aimPitch: 0, action: null, actionT: 0, armed: 'none', sprint: 0, weapon: null, lookYaw: 0, lookPitch: 0, flinch: 0,
  };
}

/** The slice of CombatApi the animator needs. */
export interface CombatLike {
  readonly stance: 'none' | 'melee' | 'whip' | 'ranged';
  readonly weaponClass: string | null;
  readonly action: { id: string; anim: string; t: number; dur: number } | null;
  readonly charge: number;
}

/** Fill the action / weapon fields of a drive from the player's combat state. */
export function driveFromCombat(d: HumanoidDrive, combat: CombatLike | null | undefined) {
  const act = combat?.action ?? null;
  const stance = combat?.stance ?? 'none';
  if (stance !== 'none') d.weapon = combat?.weaponClass ?? null;
  else if (!(act && act.anim === 'holster')) d.weapon = null; // keep it in hand while it is being put away
  d.armed = stance === 'ranged' ? 'ranged' : stance === 'none' ? 'none' : 'melee';
  if (act) {
    d.action = act.anim;
    d.actionT = actionClipTime(act.id, act.anim, act.t, act.dur, combat!.charge);
  } else {
    d.action = null;
    d.actionT = 0;
  }
}

// ---------------------------------------------------------------------------------------------

const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _chest = new THREE.Quaternion();
const _origin = new THREE.Vector3();
const _palm = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qh = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _qf = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);
const XAXIS = new THREE.Vector3(1, 0, 0);
const HUMERUS=Math.hypot(ARM_UPPER,.02), ULNA=Math.hypot(ARM_LOWER,.01);
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

function stepLength(speed: number): number {
  if (speed < 2.1) return lerp(0.42, 0.78, clamp01(speed / 2.1));
  if (speed < 6.4) return lerp(0.78, 1.95, (speed - 2.1) / 4.3);
  return lerp(1.95, 2.5, clamp01((speed - 6.4) / 3));
}

function wrapPi(a: number): number {
  return a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
}

function rotX(V: Float32Array, o: number, c: number, s: number) {
  const y = V[o + 1], z = V[o + 2];
  V[o + 1] = y * c - z * s;
  V[o + 2] = y * s + z * c;
}

export class HumanoidAnimator {
  /** Locomotion cycle, 0..1 (left heel strike at 0, right at 0.5). */
  phase = 0;
  /** Fires with 0 (left) or 1 (right) when a foot plants. */
  onStep: ((foot: 0 | 1) => void) | null = null;
  time = Math.random() * 10;
  /** Offsets the idle sway (people standing around differ slightly). */
  idleSeed = Math.random() * 6.28;
  /** Scales idle fidgeting (0 = statue). */
  idleScale = 1;

  private b: Record<BoneId, THREE.Bone>;
  private moveK = 0;
  private airK = 0;
  private slideK = 0;
  private dodgeK = 0;
  private deadK = 0;
  private rideK = 0;
  private sitK = 0;
  private grapK = 0;
  private haul = 0;
  private reachPast = 0;
  private crouch = 0;
  private crouchV = 0;
  private lean = 0;
  private fwdLean = 0;
  private accLean = 0;
  private lastSpeed = 0;
  private lastPhase = 0;
  private footL = new THREE.Vector3();
  private footR = new THREE.Vector3();
  private pitchL = 0;
  private pitchR = 0;
  private support = new THREE.Vector3();
  private hipSettle = 0;
  private curlL = 0;
  private curlR = 0;
  private mx = 0;
  private mf = 1;
  // layering
  private base = new Float32Array(NCH);
  private tgt = new Float32Array(NCH);
  private out = new Float32Array(NCH);
  private snap = new Float32Array(NCH);
  private inited = false;
  private curClip: string | null = null;
  private lastT = 0;
  private fadeT = 1;
  private fadeDur = 0.1;
  private carryW = 0;
  private carryKey: string | null = null;
  private rec = 0;
  private recV = 0;
  private fl = 0;
  private flV = 0;
  private lookY = 0;
  private lookP = 0;
  private attention = 0;
  private speech = 0;
  private eyeX = 0;
  private eyeY = 0;
  private swing = 0;
  private swingV = 0;

  constructor(readonly body: HumanoidBody) {
    this.b = body.bones;
  }

  /** Recoil impulse (a shot, a parried blow): the chest and weapon arm kick back and settle. */
  kick(amount: number) {
    this.recV += amount * 22;
  }

  update(dt: number, d: HumanoidDrive) {
    const b = this.b;
    this.time += dt;
    const t = this.time;
    const speed = d.speed;

    // ---- blends ----
    const onGround = d.mode === 'ground' || d.mode === 'stagger';
    this.moveK = damp(this.moveK, onGround ? smoothstep(0.12, 1.3, speed) : 0, 14, dt);
    this.airK = damp(this.airK, d.mode === 'air' || d.mode === 'grapple' ? 1 : 0, d.mode === 'air' ? 12 : 16, dt);
    this.slideK = damp(this.slideK, d.mode === 'slide' ? 1 : 0, 11, dt);
    this.dodgeK = damp(this.dodgeK, d.mode === 'dodge' ? 1 : 0, 22, dt);
    this.deadK = damp(this.deadK, d.mode === 'dead' ? 1 : 0, 7, dt);
    this.rideK = damp(this.rideK, d.mode === 'ride' || d.mode === 'sit' ? 1 : 0, 10, dt);
    this.sitK = damp(this.sitK, d.mode === 'sit' ? 1 : 0, 10, dt);
    this.grapK = damp(this.grapK, d.mode === 'grapple' ? 1 : 0, 14, dt);
    // Turning on the spot shuffles the feet instead of pivoting on glued soles.
    const turnK = onGround ? smoothstep(1.2, 4.5, Math.abs(d.turn)) * (1 - this.moveK) : 0;
    const k = Math.max(this.moveK, turnK * 0.22);
    const runK = smoothstep(2.4, 6.2, speed);
    const sprintK = smoothstep(6.6, 9.2, speed);
    // Smooth the travel direction so strafing blends rather than snaps.
    this.mx = damp(this.mx, d.moveX, 12, dt);
    this.mf = damp(this.mf, d.moveF, 12, dt);
    const ml = Math.hypot(this.mx, this.mf) || 1;
    const mx = this.mx / ml, mf = this.mf / ml;

    // ---- landing squash (spring) ----
    if (d.land > 0) {
      this.crouchV += Math.min(d.land, 16) * 0.16;
      d.land = 0;
    }
    this.crouchV += (-260 * this.crouch - 24 * this.crouchV) * dt;
    this.crouch = clamp(this.crouch + this.crouchV * dt, -0.05, 0.34);
    // ---- flinch and recoil springs ----
    if (d.flinch && d.flinch > 0) {
      this.flV += Math.min(d.flinch, 2) * 14;
      d.flinch = 0;
    }
    this.flV += (-190 * this.fl - 20 * this.flV) * dt;
    this.fl = clamp(this.fl + this.flV * dt, -0.6, 1.2);
    this.recV += (-240 * this.rec - 24 * this.recV) * dt;
    this.rec = clamp(this.rec + this.recV * dt, -0.5, 1.5);

    // ---- gait ----
    const sl = stepLength(Math.max(speed, 0.3));
    if (onGround && speed > 0.12) this.phase = (this.phase + (speed / (2 * sl)) * dt) % 1;
    else if (turnK > 0.01) this.phase = (this.phase + Math.abs(d.turn) * 0.3 * dt) % 1;
    const contact = Math.min(sl * 1.2, 0.86 + sprintK * 0.08);
    const duty = clamp(contact / (2 * sl), 0.2, 0.62);
    const liftH = 0.05 + 0.03 * Math.min(speed, 10) + runK * 0.06 + turnK * 0.1;
    const ph = this.phase;
    if (this.onStep && this.moveK > 0.3) {
      if (ph < this.lastPhase) this.onStep(0);
      else if (this.lastPhase < 0.5 && ph >= 0.5) this.onStep(1);
    }
    this.lastPhase = ph;
    const strafeK = Math.abs(mx) * (1 - runK * 0.5);

    for (let side = 0; side < 2; side++) {
      const s = side === 0 ? -1 : 1;
      const p = (ph + (side === 0 ? 0 : 0.5)) % 1;
      let along: number, lift: number, pitch: number;
      if (p < duty) {
        const u = p / duty;
        along = contact * (0.5 - u);
        lift = 0;
        // heel strike -> flat -> toe-off
        pitch = lerp(0.28 * (1 - runK * 0.6), -0.55 - runK * 0.2, Math.pow(u, 1.6));
      } else {
        const u = (p - duty) / (1 - duty);
        const e = u * u * (3 - 2 * u);
        along = contact * (-0.5 + e) + 0.06 * Math.sin(Math.PI * u) * runK;
        lift = liftH * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.9);
        pitch = lerp(-0.6 - runK * 0.5, 0.28, e) - 0.25 * Math.sin(Math.PI * u) * runK;
      }
      const tgt = side === 0 ? this.footL : this.footR;
      // Side-steps keep the feet apart instead of crossing them.
      const width = lerp(0.105, 0.06, runK) + strafeK * 0.05;
      const mk = this.moveK;
      // Travel is along the (body-space) move direction; forward is -z.
      const fx = s * width + mx * along * mk * (1 - strafeK * 0.35);
      const fz = -mf * along * mk + s * 0.03 * (1 - mk);
      // On a slope the lead foot lands higher (uphill) or lower.
      const fy = lift * k - (d.support ? 0 : d.slope * fz * .9);
      tgt.set(fx, fy, fz);
      const pk = pitch * mk * (1 - strafeK * 0.6);
      if (side === 0) this.pitchL = pk;
      else this.pitchR = pk;
    }

    // ---- body: hips, spine, arms (locomotion + idle) ----
    const c2 = Math.cos(ph * Math.PI * 2), s2 = Math.sin(ph * Math.PI * 2);
    const mk = this.moveK;
    const bobA = (0.018 + 0.03 * runK) * mk;
    const bob = -bobA * Math.cos(Math.PI * 4 * (ph - duty * 0.5)) - runK * 0.035 * mk;
    const idle = (1 - mk) * this.idleScale;
    const seed = this.idleSeed;
    const breath = Math.sin(t * 1.55 + seed);
    const breath2 = Math.sin(t * 1.55 + seed - 0.9);
    // slow weight shift from one leg to the other
    const shift = Math.sin(t * 0.27 + seed * 1.3) + 0.35 * Math.sin(t * 0.61 + seed);
    let hipsY = HIP_HEIGHT - 0.015 + bob - this.crouch - idle * (0.004 * breath + 0.006 * Math.abs(shift));
    let hipsX = (-s2 * 0.022 * (1 - runK)) * mk + idle * 0.022 * shift;
    let hipsZ = 0;
    let hipsYaw = -0.16 * mk * c2 * (0.6 + 0.4 * runK) * (1 - strafeK * 0.7) + idle * 0.03 * shift;
    let hipsRoll = 0.05 * mk * s2 * (1 - runK * 0.5) + idle * 0.035 * shift;
    // lean into speed changes: shoulders lead a start, sit back into a stop
    const accel = dt > 1e-4 ? (speed - this.lastSpeed) / dt : 0;
    this.lastSpeed = speed;
    this.accLean = damp(this.accLean, onGround ? clamp(accel * 0.012, -0.16, 0.14) : 0, 9, dt);
    this.fwdLean = damp(
      this.fwdLean,
      mk * mf * (0.05 + 0.028 * Math.min(speed, 10) + d.sprint * 0.06) + clamp(d.slope, -0.5, 0.5) * 0.25 * mk, 8, dt,
    );
    const fl = this.fwdLean + this.accLean;
    let spineX = -fl * 0.55 + idle * 0.014 * breath;
    let chestX = -fl * 0.45 + idle * 0.03 * breath2;
    let spineY = 0.1 * mk * c2;
    let chestY = 0.2 * mk * c2 * (0.7 + 0.5 * runK);
    let headX = fl * 0.6 + idle * 0.02 * Math.sin(t * 0.41 + seed);
    let headY = -0.06 * mk * c2 + idle * 0.2 * Math.sin(t * 0.33 + seed * 2) * (0.5 + 0.5 * Math.sin(t * 0.11 + seed));
    this.lean = damp(this.lean, clamp(d.turn * 0.035 * Math.min(speed, 9) / 6, -0.3, 0.3) - mx * strafeK * 0.06 * mk, 9, dt);

    const armA = (0.32 + 0.62 * runK + 0.2 * sprintK) * mk;
    const sh = idle * 0.012 * breath2; // shoulders rise with the breath
    const aL: [number, number, number] = [-armA * c2 + 0.04 + 0.1 * runK * mk, 0, -0.1 - 0.06 * runK * mk - sh];
    const aR: [number, number, number] = [armA * c2 + 0.04 + 0.1 * runK * mk, 0, 0.1 + 0.06 * runK * mk + sh];
    let fL = 0.22 + (1.15 * runK + 0.25 * sprintK) * mk + Math.max(0, -c2) * 0.35 * mk * (1 - runK * 0.5);
    let fR = 0.22 + (1.15 * runK + 0.25 * sprintK) * mk + Math.max(0, c2) * 0.35 * mk * (1 - runK * 0.5);

    // Brace a free arm against the current. The hands sweep out on
    // opposite beats and lift away on the inside of the stride.
    const wade=smoothstep(.34,1.07,d.wade??0);
    if(wade>0 && !d.action && d.armed==='none'){
      const sweep=(.18+.32*mk)*c2+.12*idle*breath;
      aL[0]=lerp(aL[0],.14-sweep,wade);
      aR[0]=lerp(aR[0],.12+sweep,wade);
      aL[2]=lerp(aL[2],-.77-.24*s2*mk-.08*breath,wade);
      aR[2]=lerp(aR[2],.74-.25*s2*mk-.08*breath,wade);
      fL=lerp(fL,.36+.49*smoothstep(-.18,.62,-sweep),wade);
      fR=lerp(fR,.39+.47*smoothstep(-.18,.62,sweep),wade);
      chestX+=.042*wade;
      headX-=.07*wade;
    }

    let rootRx = 0, rootRz = this.lean, rootY = 0, rootZ = 0;

    // ---- air ----
    const air = this.airK;
    if (air > 0.001) {
      const rise = clamp01(d.vy / 6 + 0.5);
      // Lead knee drives up on the way up; legs reach down for the ground on the way down.
      this.footR.lerp(_v.set(0.1, lerp(0.1, 0.36, rise), lerp(-0.06, -0.2, rise)), air);
      this.footL.lerp(_v.set(-0.1, lerp(0.02, 0.14, rise), lerp(0.1, 0.26, rise)), air);
      this.pitchL = lerp(this.pitchL, -0.7, air);
      this.pitchR = lerp(this.pitchR, lerp(0.1, -0.5, rise), air);
      hipsY = lerp(hipsY, HIP_HEIGHT - 0.02 - this.crouch, air);
      const up = lerp(0.35, -0.15, rise);
      aL[0] = lerp(aL[0], up - 0.2, air); aL[2] = lerp(aL[2], lerp(-0.8, -0.38, rise), air);
      aR[0] = lerp(aR[0], up + 0.25, air); aR[2] = lerp(aR[2], lerp(0.8, 0.38, rise), air);
      fL = lerp(fL, 0.9, air); fR = lerp(fR, 1.05, air);
      spineX = lerp(spineX, lerp(0.1, -0.16, rise), air);
      chestX = lerp(chestX, lerp(0.08, -0.1, rise), air);
      headX = lerp(headX, lerp(-0.2, 0.1, rise), air);
      hipsYaw = lerp(hipsYaw, 0.08, air);
    }

    // ---- sand surf: sideways, low, arms out, lean with the carve ----
    const sk = this.slideK;
    if (sk > 0.001) {
      const tuck = d.tuck;
      const wob = Math.sin(t * 7.3) * 0.012 + Math.sin(t * 13.1) * 0.006;
      this.footL.lerp(_v.set(-0.04, 0, -0.3 - tuck * 0.04), sk);
      this.footR.lerp(_v.set(0.05, 0, 0.3 + tuck * 0.04), sk);
      this.pitchL = lerp(this.pitchL, 0, sk);
      this.pitchR = lerp(this.pitchR, 0, sk);
      hipsY = lerp(hipsY, HIP_HEIGHT - 0.3 - tuck * 0.14 - this.crouch * 0.6 + wob, sk);
      hipsZ = lerp(hipsZ, 0.04, sk);
      hipsYaw = lerp(hipsYaw, -0.95, sk);
      hipsRoll = lerp(hipsRoll, 0, sk);
      spineX = lerp(spineX, -0.16 - tuck * 0.28, sk);
      chestX = lerp(chestX, -0.12 - tuck * 0.2, sk);
      spineY = lerp(spineY, 0.2, sk);
      chestY = lerp(chestY, 0.25, sk);
      headY = lerp(headY, 0.55, sk);
      headX = lerp(headX, 0.18 + tuck * 0.2, sk);
      const cv = clamp(d.carve * 0.5, -1, 1);
      // lead (left) arm points down the line, trailing arm rides high; both swing with the carve
      aL[0] = lerp(aL[0], 0.15, sk); aL[2] = lerp(aL[2], -1.15 + cv * 0.35 + tuck * 0.5, sk);
      aR[0] = lerp(aR[0], -0.25, sk); aR[2] = lerp(aR[2], 1.3 + cv * 0.4 - tuck * 0.6, sk);
      fL = lerp(fL, 0.25 + tuck * 0.8, sk); fR = lerp(fR, 0.45 + tuck * 0.7, sk);
      rootRz = lerp(rootRz, clamp(d.carve * 0.22, -0.5, 0.5), sk);
    }

    // ---- dodge: a tight forward roll about the body's centre ----
    const dk = this.dodgeK;
    if (dk > 0.001) {
      const u = d.mode === 'dodge' ? clamp01(d.modeT / 0.42) : 1;
      const spin = d.mode === 'dodge' ? -Math.PI * 2 * (u * u * (3 - 2 * u)) : 0;
      const tuckK = Math.sin(Math.PI * clamp01(u * 1.05)) * dk;
      rootRx = spin;
      const cy = 0.62;
      rootY = cy * (1 - Math.cos(spin)) * 1 - tuckK * 0.12;
      rootZ = -cy * Math.sin(spin);
      this.footL.lerp(_v.set(-0.1, 0.42, -0.16), tuckK);
      this.footR.lerp(_v.set(0.1, 0.4, -0.08), tuckK);
      hipsY = lerp(hipsY, 0.7, tuckK);
      spineX = lerp(spineX, -0.75, tuckK);
      chestX = lerp(chestX, -0.6, tuckK);
      headX = lerp(headX, -0.5, tuckK);
      aL[0] = lerp(aL[0], 0.9, tuckK); aR[0] = lerp(aR[0], 0.9, tuckK);
      aL[2] = lerp(aL[2], -0.2, tuckK); aR[2] = lerp(aR[2], 0.2, tuckK);
      fL = lerp(fL, 1.7, tuckK); fR = lerp(fR, 1.7, tuckK);
    }

    // ---- riding (straddle, knees out) / sitting on the ground (cross-legged) ----
    const rk = this.rideK;
    if (d.undertow!==undefined) {
      // Ski wide, pull the lead knee up and clear the flange before
      // planting the sole. Only the camel uses the seated straddle.
      const t=d.undertow, vault=Math.sin(Math.PI*t), side=d.towSide??1;
      const surf=smoothstep(.45,1,t);
      const pressure=d.ducked?.21:.064*smoothstep(15,24,speed);
      this.footL.set(-.195,.026+.39*vault,-.212-.11*vault);
      this.footR.set(.194,.028+.17*vault,.236+.139*vault);
      this.pitchL=.28*vault;
      this.pitchR=-.43*vault;
      hipsY=.734+.067*vault-.036*(1-surf)-pressure+.014*breath;
      hipsX=.063*(1-surf)*side+.043*clamp(d.turn,-1,1);
      hipsZ=.114-.072*surf+.031*pressure;
      hipsYaw=-.38;
      hipsRoll=0;
      rootRz=0;
      spineX=-.18-.17*vault-pressure*.85;
      chestX=-.13-.46*pressure;
      spineY=lerp(.23*side,.14,surf);
      chestY=lerp(.26*side,.12,surf);
      headY=.18*side*(1-surf);
      headX=.24+.36*pressure;
      aL[0]=-.2+.67*vault;
      aR[0]=.93+.71*vault-.39*surf;
      aL[2]=-.89-.27*vault+.21*surf;
      aR[2]=.09-.16*side*(1-surf);
      fL=.48+.25*vault;
      fR=.53+.66*surf;
    } else if (rk > 0.001) {
      const sit = this.sitK;
      this.footL.lerp(_v.set(lerp(-0.3, -0.26, sit), lerp(0.34, 0.03, sit), lerp(-0.12, -0.3, sit)), rk);
      this.footR.lerp(_v.set(lerp(0.3, 0.24, sit), lerp(0.34, 0.03, sit), lerp(-0.12, -0.26, sit)), rk);
      this.pitchL = lerp(this.pitchL, lerp(-0.25, 0.5, sit), rk);
      this.pitchR = lerp(this.pitchR, lerp(-0.25, 0.5, sit), rk);
      hipsY = lerp(hipsY, lerp(0.74, 0.2, sit) + bob * 0.5 - idle * 0.004 * breath, rk);
      hipsZ = lerp(hipsZ, lerp(0, 0.1, sit), rk);
      spineX = lerp(spineX, lerp(-0.1 - 0.02 * Math.min(speed, 12), -0.12, sit), rk);
      aL[0] = lerp(aL[0], lerp(0.55, 0.5, sit), rk); aR[0] = lerp(aR[0], lerp(0.55, 0.5, sit), rk);
      aL[2] = lerp(aL[2], lerp(-0.1, -0.22, sit), rk); aR[2] = lerp(aR[2], lerp(0.1, 0.22, sit), rk);
      fL = lerp(fL, lerp(0.9, 0.75, sit), rk); fR = lerp(fR, lerp(0.9, 0.75, sit), rk);
    }

    // ---- stagger: thrown back on the heels ----
    if (d.mode === 'stagger') {
      const u = Math.exp(-d.modeT * 5);
      spineX += 0.35 * u; chestX += 0.25 * u; headX += 0.3 * u;
      aL[2] -= 0.5 * u; aR[2] += 0.5 * u;
      hipsY -= 0.06 * u;
    }
    // flinch from a hit
    const flc = this.fl;
    spineX += 0.22 * flc; chestX += 0.14 * flc; headX -= 0.2 * flc; hipsY -= 0.035 * Math.abs(flc);

    // ---- base pose: everything above, dense ----
    const B = this.base;
    const locoTwist = spineY + chestY;
    B[C_HIPSYAW] = hipsYaw; B[C_HIPSX] = hipsX; B[C_HIPSY] = hipsY; B[C_HIPSZ] = hipsZ;
    B[C_LEAN] = rootRx; B[C_ROLL] = rootRz; B[C_ROOTYAW] = 0; B[C_ROOTY] = rootY; B[C_ROOTZ] = rootZ;
    B[C_SPINEX] = spineX; B[C_SPINEY] = spineY; B[C_CHESTX] = chestX; B[C_CHESTY] = chestY;
    B[C_HEADX] = headX; B[C_HEADY] = headY;
    B[C_AR] = aR[0]; B[C_AR + 1] = aR[1]; B[C_AR + 2] = aR[2]; B[C_FR] = fR;
    B[C_AL] = aL[0]; B[C_AL + 1] = aL[1]; B[C_AL + 2] = aL[2]; B[C_FL] = fL;
    B[C_IKR] = 0; B[C_IKL] = 0; B[C_G2ON] = 0; B[C_G2] = 0; B[C_AIM] = 0;
    B[C_FTL] = this.footL.x; B[C_FTL + 1] = this.footL.y; B[C_FTL + 2] = this.footL.z;
    B[C_FTR] = this.footR.x; B[C_FTR + 1] = this.footR.y; B[C_FTR + 2] = this.footR.z;
    B[C_PTL] = this.pitchL; B[C_PTR] = this.pitchR;

    // ---- carry: what is in hand, and how ----
    const wKey = d.weapon !== undefined && d.weapon !== null ? d.weapon : d.weapon === undefined ? (d.armed === 'melee' ? 'scimitar' : d.armed === 'ranged' ? 'rifle' : null) : null;
    const carryNow = wKey ? CARRY[wKey] : undefined;
    if (carryNow && wKey !== this.carryKey) {
      // a different thing in hand: start its blend from wherever the arms are
      if (this.carryKey && this.carryW > 0.3) this.restartFade(0.16);
      this.carryKey = wKey;
    }
    this.carryW = damp(this.carryW, carryNow ? 1 : 0, 9, dt);
    const carry = this.carryKey ? CARRY[this.carryKey] : undefined;
    if (carry && this.carryW > 0.002) {
      const cw = this.carryW;
      const cv = carry.v, chh = carry.h;
      const still = cw * (1 - mk) * (1 - air) * (1 - sk);
      for (let c = 0; c <= C_HEADY; c++) if (chh[c]) B[c] += cv[c] * (c === C_HIPSY || c === C_HIPSYAW ? still : cw * (1 - sk));
      if (chh[C_FTL]) { B[C_FTL] += cv[C_FTL] * still; B[C_FTL + 2] += cv[C_FTL + 2] * still; }
      if (chh[C_FTR]) { B[C_FTR] += cv[C_FTR] * still; B[C_FTR + 2] += cv[C_FTR + 2] * still; }
      const hw = cw * (1 - sk * 0.85);
      const pump = carry.bob * armA;
      const bobY = carry.bob * mk * 0.016 * Math.cos(Math.PI * 4 * ph) - idle * 0.006 * breath2;
      if (chh[C_AR] && !chh[C_HR]) { for (let c = 0; c < 4; c++) B[C_AR + c] = lerp(B[C_AR + c], cv[C_AR + c], hw); }
      if (chh[C_AL] && !chh[C_HL] && !chh[C_G2]) { for (let c = 0; c < 4; c++) B[C_AL + c] = lerp(B[C_AL + c], cv[C_AL + c], hw); }
      if (chh[C_HR]) {
        B[C_IKR] = hw;
        for (let c = 0; c < 9; c++) B[C_HR + c] = cv[C_HR + c];
        B[C_HR + 1] += bobY;
        B[C_HR + 2] -= pump * c2 * 0.07;
      }
      if (chh[C_G2]) {
        B[C_IKL] = hw; B[C_G2ON] = 1; B[C_G2] = cv[C_G2];
      } else if (chh[C_HL]) {
        B[C_IKL] = hw;
        for (let c = 0; c < 9; c++) B[C_HL + c] = cv[C_HL + c];
        B[C_HL + 1] += bobY;
        B[C_HL + 2] += pump * c2 * 0.07;
      }
      if (chh[C_AIM]) B[C_AIM] = cv[C_AIM] * cw;
    }
    // hanging from the whip: the right arm is the rope
    const gk = this.grapK;
    // Once the wrist clears the lip, keep tension by hauling back to
    // the right hip. Reach the free hand forward over the approaching bed.
    const hook=d.lashGrip;
    const load=hook?1-smoothstep(.67,2.83,hook.y):0;
    this.haul=damp(this.haul,load,load>this.haul?21:12,dt);
    this.reachPast=damp(this.reachPast,hook?smoothstep(-.79,.51,hook.z):0,18,dt);
    if (gk > 0.01) {
      B[C_IKR] = Math.max(B[C_IKR], gk);
      B[C_HR] = lerp(B[C_HR], 0.16, gk); B[C_HR + 1] = lerp(B[C_HR + 1], 0.44, gk); B[C_HR + 2] = lerp(B[C_HR + 2], -0.2, gk);
      B[C_DR] = 0; B[C_DR + 1] = 0.85; B[C_DR + 2] = -0.52;
      B[C_UR] = 0; B[C_UR + 1] = 0; B[C_UR + 2] = 0;
      B[C_SPINEX] += 0.2 * gk; B[C_CHESTX] += 0.15 * gk;
      const pull=this.haul*gk, back=this.reachPast;
      if(pull>.001) {
        B[C_HR]=lerp(B[C_HR],.29+.1*back,pull);
        B[C_HR+1]=lerp(B[C_HR+1],-.11-.245*back,pull);
        B[C_HR+2]=lerp(B[C_HR+2],-.36+.53*back,pull);
        B[C_DR]=.45*pull;
        B[C_DR+1]=lerp(.85,-.69,pull);
        B[C_DR+2]=lerp(-.52,-.51+1.24*back,pull);
        B[C_SPINEX]-=.29*pull;
        B[C_CHESTX]-=.31*pull;
        B[C_CHESTY]-=.33*pull;
        B[C_HEADX]+=.12*pull;
        B[C_IKL]=Math.max(B[C_IKL],pull);
        B[C_HL]=-.27;B[C_HL+1]=-.18;B[C_HL+2]=-.47;
        B[C_DL]=.18;B[C_DL+1]=-.38;B[C_DL+2]=-.93;
        B[C_UL]=0;B[C_UL+1]=0;B[C_UL+2]=0;
        const knee=.18*Math.sin(pull*Math.PI);
        B[C_FTL+1]+=knee;
        B[C_FTL+2]-=.16*pull;
      }
    }

    // ---- action clip over the base, cross-faded ----
    const clip = findClip(d.action, this.carryKey ?? wKey);
    const key = clip ? clip.name : null;
    if (key !== this.curClip || (clip && d.actionT < this.lastT - 0.25)) {
      this.restartFade(clip ? 0.065 : 0.2);
      this.curClip = key;
    }
    this.lastT = d.actionT;
    const T = this.tgt;
    T.set(B);
    if (clip) {
      sampleClip(clip, d.actionT, T);
      if (clip.driven[C_FTL]) {
        // feet planted by the clip do not also walk
        T[C_PTL] = clip.driven[C_PTL] ? T[C_PTL] : 0;
        T[C_PTR] = clip.driven[C_PTR] ? T[C_PTR] : 0;
      }
    }
    const O = this.out;
    if (!this.inited) {
      this.snap.set(T);
      this.inited = true;
    }
    this.fadeT += dt;
    const fu = clamp01(this.fadeT / this.fadeDur);
    const f = fu * fu * (3 - 2 * fu);
    const S = this.snap;
    if (f >= 1) O.set(T);
    else {
      for (let c = 0; c < NCH; c++) O[c] = S[c] + (T[c] - S[c]) * f;
      // a hand target only means something while that hand is on IK
      for (let hnd = 0; hnd < 2; hnd++) {
        const ik = hnd ? C_IKL : C_IKR, h0 = hnd ? C_HL : C_HR;
        if (S[ik] < 0.02) for (let c = 0; c < 9; c++) O[h0 + c] = T[h0 + c];
        else if (T[ik] < 0.02) for (let c = 0; c < 9; c++) O[h0 + c] = S[h0 + c];
      }
      if (S[C_G2ON] < 0.02 && T[C_G2ON] > 0.5) O[C_G2] = T[C_G2];
      else if (T[C_G2ON] < 0.02) O[C_G2] = S[C_G2];
    }

    // ---- finals ----
    hipsYaw = O[C_HIPSYAW]; hipsX = O[C_HIPSX]; hipsY = O[C_HIPSY]; hipsZ = O[C_HIPSZ];
    rootRx = O[C_LEAN]; rootRz = O[C_ROLL]; rootY = O[C_ROOTY]; rootZ = O[C_ROOTZ];
    let rootYaw = O[C_ROOTYAW];
    spineX = O[C_SPINEX]; spineY = O[C_SPINEY]; chestX = O[C_CHESTX]; chestY = O[C_CHESTY];
    // the head keeps facing where the body is going while the torso winds and unwinds
    headY = O[C_HEADY] - (spineY + chestY - locoTwist) * 0.75;
    headX = O[C_HEADX];
    this.footL.set(O[C_FTL], O[C_FTL + 1], O[C_FTL + 2]);
    this.footR.set(O[C_FTR], O[C_FTR + 1], O[C_FTR + 2]);
    let pitchL = O[C_PTL], pitchR = O[C_PTR];
    let ikR = O[C_IKR], ikL = O[C_IKL];

    // aim: torso and arms follow the pitch; look: head and chest turn to a point of interest
    const aimK = O[C_AIM];
    const ap = d.aimPitch;
    spineX += ap * (0.08 + 0.22 * aimK);
    chestX += ap * (0.1 + 0.25 * aimK);
    headX += ap * (0.35 - 0.1 * aimK);
    this.lookY = damp(this.lookY, clamp(d.lookYaw ?? 0, -1.3, 1.3), 6, dt);
    this.lookP = damp(this.lookP, clamp(d.lookPitch ?? 0, -0.7, 0.7), 6, dt);
    headY += this.lookY * 0.62;
    chestY += this.lookY * 0.2;
    spineY += this.lookY * 0.1;
    headX += this.lookP * 0.7;
    // recoil
    const rec = this.rec;
    chestX += rec * 0.09; spineX += rec * 0.04; headX -= rec * 0.05;

    // ---- death: crumple backward ----
    const dead = this.deadK;
    if (dead > 0.001) {
      const u = d.mode === 'dead' ? clamp01(d.modeT / 0.7) : 1;
      const fall = 1 - Math.pow(1 - u, 2.2);
      rootRx = lerp(rootRx, 1.45 * fall, dead);
      rootYaw = lerp(rootYaw, 0, dead);
      rootY = lerp(rootY, 0.14 * fall, dead);
      hipsY = lerp(hipsY, HIP_HEIGHT - 0.1 * (1 - fall), dead);
      O[C_AL + 2] = lerp(O[C_AL + 2], -1.1, dead * fall); O[C_AR + 2] = lerp(O[C_AR + 2], 0.9, dead * fall);
      O[C_AL] = lerp(O[C_AL], -0.3, dead); O[C_AR] = lerp(O[C_AR], -0.2, dead);
      this.footL.lerp(_v.set(-0.16, 0.02, -0.1), dead);
      this.footR.lerp(_v.set(0.2, 0.02, 0.12), dead);
      headX = lerp(headX, 0.3, dead);
      spineX = lerp(spineX, 0.05, dead); chestX = lerp(chestX, 0.1, dead);
      ikR *= 1 - dead * fall; ikL *= 1 - dead * fall;
      pitchL = lerp(pitchL, -0.5, dead); pitchR = lerp(pitchR, -0.6, dead);
    }

    // ---- write bones ----
    b.root.position.set(0, rootY, rootZ);
    b.root.rotation.set(rootRx, rootYaw, rootRz);
    b.hips.position.set(hipsX, hipsY, hipsZ);
    b.hips.rotation.set(0, hipsYaw, hipsRoll);
    let bank = 0;
    if (onGround && d.support && d.support.y>.48 && Math.abs(rootRx)<.65) {
      // Bring a single physical plane into the animated root frame. Include
      // the root's authored yaw and turn, so the planted foot stays in the
      // same plane throughout a swing. Pivot over heel and toe during stride.
      const n=this.support.copy(d.support).applyQuaternion(_q.copy(b.root.quaternion).invert());
      const origin=(d.floorOffset??0)*d.support.y-d.support.dot(b.root.position);
      if(n.y>.46) {
        const incline=Math.atan2(n.z,n.y);
        bank=-Math.asin(clamp(n.x,-1,1));
        const dl=this.plant(0,this.footL,pitchL,origin);
        const dr=this.plant(1,this.footR,pitchR,origin);
        // Keep the lower, loaded foot within reach of the shin. The lifting
        // knee can shorten its stride rather than lifting the other ankle.
        const sink=clamp(Math.max(dl,dr),0,.106);
        this.hipSettle=damp(this.hipSettle,sink,sink>this.hipSettle ? 51 : 19,dt);
        b.hips.position.y-=this.hipSettle;
        pitchL+=incline;
        pitchR+=incline;
      }
    } else {
      this.hipSettle=0;
    }
    b.spine.rotation.set(spineX, spineY - hipsYaw * 0.5, -hipsRoll * 0.6);
    b.chest.rotation.set(chestX, chestY - hipsYaw * 0.5, -hipsRoll * 0.4);
    b.neck.rotation.set(headX * 0.4, headY * 0.4, 0);
    b.head.rotation.set(headX * 0.6, headY * 0.6, 0);
    this.expression(dt, d, runK, flc, aimK);
    b.armL.rotation.set(O[C_AL], O[C_AL + 1], O[C_AL + 2]);
    b.armR.rotation.set(O[C_AR], O[C_AR + 1], O[C_AR + 2]);
    b.foreL.rotation.set(O[C_FL], 0, 0);
    b.foreR.rotation.set(O[C_FR], 0, 0);
    b.handL.rotation.set(0, 0, 0);
    b.handR.rotation.set(0, 0, 0);

    if (ikR > 0.003 || ikL > 0.003) {
      const W = this.tgt; // scratch from here on: the targets after aim, recoil and grip
      for (let c = C_IKR; c <= C_G2; c++) W[c] = O[c];
      // charge-up tremble
      if (clip && d.actionT >= 0.98 && clip.name.includes('_charge')) {
        W[C_HR] += Math.sin(t * 61) * 0.004; W[C_HR + 1] += Math.sin(t * 47) * 0.004;
      }
      W[C_HR + 2] += rec * 0.05; W[C_HR + 1] += rec * 0.015; W[C_DR + 1] += rec * 0.16;
      const g2 = W[C_G2ON];
      if(g2>.98 && (wKey==='maul'||wKey==='spear') && gk<.01) {
        pairHands(W,b,wKey==='maul',onGround?d.support:undefined,d.floorOffset??0,d.action,d.actionT);
      }
      if (g2 > 0.01) {
        // the off hand rides the weapon
        const s = W[C_G2];
        const tx = W[C_HR] + W[C_DR] * s, ty = W[C_HR + 1] + W[C_DR + 1] * s, tz = W[C_HR + 2] + W[C_DR + 2] * s;
        const kk = S[C_IKL] < 0.02 && f < 1 ? 1 : g2;
        W[C_HL] = lerp(W[C_HL], tx, kk); W[C_HL + 1] = lerp(W[C_HL + 1], ty, kk); W[C_HL + 2] = lerp(W[C_HL + 2], tz, kk);
        for (let c = 0; c < 6; c++) W[C_DL + c] = lerp(W[C_DL + c], W[C_DR + c], kk);
      }
      if (aimK > 0.01 && Math.abs(ap) > 1e-3) {
        const th = ap * 0.3 * aimK;
        const cs = Math.cos(th), sn = Math.sin(th);
        rotX(W, C_HR, cs, sn); rotX(W, C_DR, cs, sn); rotX(W, C_UR, cs, sn);
        rotX(W, C_HL, cs, sn); rotX(W, C_DL, cs, sn); rotX(W, C_UL, cs, sn);
      }
      if (ikR > 0.003) this.solveArm(1, ikR, W, C_HR);
      if (ikL > 0.003) this.solveArm(0, ikL, W, C_HL);
    }

    // The fingers relax separately from the wrist and close against the grip.
    const bow=wKey==='bow', riding=d.mode==='ride', holding=wKey==='pose:hold';
    const active=!!wKey&&!wKey.startsWith('pose:');
    const relax=d.mode==='dead'?0:clamp(.08+.23*runK+.033*Math.sin(1.8*t),0,.42);
    const left=d.grip?.[0] ?? (bow||wKey==='daggers'||O[C_G2ON]>.45?1:holding||riding?.72:relax);
    const right=d.grip?.[1] ?? (d.mode==='grapple'?1:bow?(d.action==='bow_draw'?.75:.14):active?1:holding||riding?.72:relax);
    this.curlL=damp(this.curlL,left,left>.6?36:14,dt);
    this.curlR=damp(this.curlR,right,right>.6?36:14,dt);
    this.curl(-1,this.curlL);
    this.curl(1,this.curlR);
    this.solveLeg(0, this.footL, pitchL, bank);
    this.solveLeg(1, this.footR, pitchR, bank);
  }

  /** The motor is already at saddle height. Place weight on the actual
   * support, preserving the arms, aim and the forward lean of the gait.
   * Separate from "ride" mode, which is also used on lifts and the Singer. */
  sitOnCamel(weight:number,scale=1,crossing=0,free=false) {
    const {hips,root,chest,spine,head,armL,armR}=this.b;
    const u=1/scale,k=clamp01(weight);
    const seat=_palm.copy(hips.position).applyQuaternion(root.quaternion).add(root.position);
    root.position.y+=k*(.122*u-seat.y);
    root.position.z-=k*seat.z;
    const vault=Math.abs(crossing);
    if(free&&vault>0){
      // Turn towards the pommel first. The landing-side forearm
      // folds while the arm over the far knee opens for balance.
      spine.rotation.x-=.29*vault;
      spine.rotation.y+=.47*crossing;
      chest.rotation.x-=.18*vault;
      chest.rotation.z-=.31*crossing;
      head.rotation.x+=.32*vault;
      head.rotation.y+=.23*crossing;
      const lead=crossing<0?armL:armR, trail=crossing<0?armR:armL;
      lead.rotation.x+=.37*vault;
      trail.rotation.z-=.68*crossing;
      trail.rotation.x-=.46*vault;
    }
    const toes=.389*u+.02;
    const y=hips.position.y-.73*u,z=hips.position.z-.218*u;
    for(const side of [0,1] as const) {
      const sign=side?1:-1;
      const sweep=sign*crossing>0?vault:0;
      _palm.set(sign*toes,y,z);
      if(k<1)_palm.lerp(side?this.footR:this.footL,1-k);
      _palm.x+=.24*sign*sweep;
      _palm.y+=.58*sweep+.082*vault;
      _palm.z+=.46*sweep-.07*vault;
      this.solveLeg(side,_palm,lerp(side?this.pitchR:this.pitchL,-.18,k)-.68*sweep);
    }
  }

  /** A choreographed character can keep the normal gait, then specify
   * the supporting plane or a particular step in the root bone's frame. */
  plantFeet(left:THREE.Vector3,right:THREE.Vector3,pitchL:number,pitchR:number) {
    this.solveLeg(0,left,pitchL);
    this.solveLeg(1,right,pitchR);
  }

  /** Reach in model space after the hips and shoulder girdle have been
   * placed. The per-frame inverse is local to the skeleton, so this works
   * while the mount itself is still moving. */
  reachHand(side:0|1,wrist:THREE.Vector3,along:THREE.Vector3,down:THREE.Vector3,curl:number) {
    const b=this.b,ch=this.tgt;
    _chest.copy(b.root.quaternion).multiply(b.hips.quaternion);
    _origin.copy(b.hips.position).applyQuaternion(b.root.quaternion).add(b.root.position);
    _origin.add(_v.copy(b.spine.position).applyQuaternion(_chest));
    _chest.multiply(b.spine.quaternion);
    _origin.add(_v.copy(b.chest.position).applyQuaternion(_chest));
    _chest.multiply(b.chest.quaternion).invert();
    _v.copy(wrist).sub(_origin).applyQuaternion(_chest).toArray(ch,0);
    const shoulder=side?b.armR.position:b.armL.position;
    ch[0]-=shoulder.x-(side?SHOULDER_X:-SHOULDER_X);
    ch[1]-=shoulder.y;
    ch[2]-=shoulder.z;
    _v.copy(along).applyQuaternion(_chest).toArray(ch,3);
    _v.copy(down).applyQuaternion(_chest).toArray(ch,6);
    this.solveArm(side,1,ch,0);
    this.curl(side?1:-1,curl);
  }

  /** The first four lights belong to the mountain. Lower onto the right
   * knee and bring the fifth one down with the palm, then look up slowly.
   * All poses are sampled by event time so Continue also works mid-gesture.
   * target is the crown socket in the actor's moving frame. */
  offerHeart(t:number, target:THREE.Vector3) {
    const b=this.b, kneel=smoothstep(.06,.91,t), lean=smoothstep(.33,1.26,t);
    const lift=smoothstep(2.08,3.38,t);
    const reach=smoothstep(.59,1.26,t);
    const drop=Math.sin(kneel*Math.PI);
    const breath=.009*Math.sin(4.7*t)*lean;
    b.root.position.set(0,0,0);
    b.root.quaternion.identity();
    b.hips.position.set(-.026*kneel, .943-.396*kneel, -.026*kneel+.026*drop);
    b.hips.rotation.set(-.08*lean, .074*kneel, -.03*kneel);
    b.spine.rotation.set(-.33*kneel-.612*lean+.009*lift+breath,-.12*kneel,-.03*lean);
    b.chest.rotation.set(-.15*kneel-.263*lean+.015*lift,-.216*lean,.024*lean);
    const nod=lean*(.57+.97*lift);
    b.neck.rotation.set(-.16*kneel+.44*nod,-.08*kneel+.16*lift,0);
    b.head.rotation.set(-.23*kneel+.56*nod,-.075*kneel+.19*lift,-.085*lean);
    // Place the left sole under the supporting hand, roll the right boot
    // onto its toe as the knee drops. Both use the normal leg lengths.
    const back=smoothstep(.035,.65,t), step=smoothstep(.18,.74,t);
    const pitch=-1.14*back;
    const toe=.225*Math.sin(-pitch)+.043*Math.cos(pitch)-.075;
    this.solveLeg(0,_palm.set(-.1-.072*step,.074*Math.sin(Math.PI*step),-.338*step),0,0);
    this.solveLeg(1,_palm.set(.1+.033*back,Math.max(0,toe)+.053*Math.sin(Math.PI*back),.219*back),pitch,0);

    // Inverse chest transform, including the articulation below the ribs.
    _chest.copy(b.hips.quaternion);
    _origin.copy(b.spine.position).applyQuaternion(_chest).add(b.hips.position);
    _chest.multiply(b.spine.quaternion);
    _origin.add(_v.copy(b.chest.position).applyQuaternion(_chest));
    _chest.multiply(b.chest.quaternion).invert();
    const carry=smoothstep(0,.42,t), settle=smoothstep(.86,1.26,t);
    _palm.set(.24+.052*drop,.98-.235*kneel,-.324-.086*kneel).lerp(target,reach);
    _palm.y+=.092*Math.sin(Math.PI*reach);
    this.placePalm(1,_palm,carry,.84-.38*settle);
    // Left palm follows the front knee.
    _palm.copy(b.shinL.position).applyQuaternion(b.thighL.quaternion)
      .add(b.thighL.position).applyQuaternion(b.hips.quaternion).add(b.hips.position);
    _palm.y+=.092;_palm.z+=.01;_palm.x-=.025;
    this.placePalm(0,_palm,step,.28);
    this.curl(1,.05+.38*carry-.36*smoothstep(1.08,1.44,t));
    this.curl(-1,.13+.13*step);
  }

  private placePalm(side:0|1, point:THREE.Vector3, weight:number, pitch:number) {
    const s=side?1:-1;
    // Local -Z runs across the hand and -Y out through the fingers.
    _d.set(-s,0,0).applyQuaternion(_chest);
    _x.set(0,-Math.sin(pitch),-Math.cos(pitch)).applyQuaternion(_chest);
    _v.copy(point).sub(_origin).applyQuaternion(_chest)
      .addScaledVector(_d,-.02).addScaledVector(_x,-.075);
    const ch=this.tgt;
    ch[0]=_v.x; ch[1]=_v.y-.185; ch[2]=_v.z;
    _d.toArray(ch,3); _x.toArray(ch,6);
    this.solveArm(side,weight,ch,0);
  }

  private curl(s:number,k:number) {
    const b=this.b, a=s>0?b.knuckleR:b.knuckleL, m=s>0?b.middleR:b.middleL;
    const end=s>0?b.tipR:b.tipL, thumb=s>0?b.thumbR:b.thumbL;
    a.rotation.z=-s*lerp(.052,.78,k);
    m.rotation.z=-s*lerp(.11,1.46,k);
    end.rotation.z=-s*lerp(.03,.84,k);
    thumb.rotation.set(-.03-k*.8,s*.28*k,-s*(.04+.18*k));
  }

  private expression(dt: number, d: HumanoidDrive, run: number, flinch: number, aim: number) {
    const t = this.time, b = this.b, seed = this.idleSeed;
    const talking = Number(d.action === 'n_talk');
    const face = d.expression;
    this.attention = damp(this.attention, face?.attention ?? talking, 6, dt);
    this.speech = face ? damp(this.speech, face.voice, 6, dt) : this.attention;
    const focus = this.attention;
    const beat = (t + seed) % 9.8;
    // Closing is faster than opening. The second beat is a double blink.
    const blinkAt = (start: number) => smoothstep(0,.064,beat-start)*(1-smoothstep(.076,.194,beat-start));
    const blink = Math.max(blinkAt(2.3),blinkAt(6.84),blinkAt(7.13)*.78,this.deadK,clamp01(flinch*1.6));
    const aperture = 1 - .988*blink;
    const sun = clamp01(.065 + run*.085 + aim*.17 + .06*Math.sin(t*1.7+seed) + (face?.squint ?? 0));
    b.lidL.scale.y = aperture*(1 - sun*.71);
    b.lidR.scale.y = aperture*(1 - sun);
    // Eye dart leads the head. The two corneas sit on opposite slopes,
    // so a horizontal shift must also change their depth oppositely.
    const shift = Math.tanh(4*Math.sin(t*1.28+seed))*(.42+.59*Math.sin(t*2.15-seed));
    const sx = -((d.lookYaw??0) - .78*this.lookY)*4 + shift*(1-focus)*(1-aim);
    const sy = ((d.lookPitch??0) - .71*this.lookP)*3 + d.aimPitch*.69 + .2*Math.cos(t*.7);
    this.eyeX = damp(this.eyeX,clamp(sx,-2.4,2.4)*.001,42,dt);
    this.eyeY = damp(this.eyeY,clamp(sy,-.68,.92)*.001,39,dt);
    b.irisL.position.set(this.eyeX,this.eyeY,-this.eyeX*.32);
    b.irisR.position.set(this.eyeX,this.eyeY,this.eyeX*.32);
    const accent = .5+.5*Math.sin(t*5.2+seed);
    const lift = focus*accent - flinch - run*.18 - aim*.34 + (face?.brow ?? 0);
    b.browL.position.y = .107 + lift*.0024;
    b.browR.position.y = .107 + lift*.0038;
    b.browL.rotation.z = .08*lift;
    b.browR.rotation.z = -.06*lift;
    const phrase = smoothstep(-.51,.04,Math.sin(t*3.17+seed));
    const breath = (.5+.5*Math.sin(4.8*t+seed))*run;
    const syllable = .5+.32*Math.sin(t*24)+.18*Math.sin(t*16+seed);
    b.jaw.rotation.x = -(.023*breath + .10*this.speech*phrase*syllable + .035*Math.abs(flinch));
    // Lag behind a turn, then settle under gravity. Integrate with bounded
    // steps so a long frame cannot throw the earring through the neck.
    const want = clamp(d.turn*(-.07) + d.moveX*run*.12,-.32,.32);
    for(let left=Math.min(dt,.1); left>0;) {
      const step = Math.min(1/90,left);
      this.swingV += ((want-this.swing)*176-this.swingV*11)*step;
      this.swing += this.swingV*step;
      left-=step;
    }
    const tilt = -.8*(b.neck.rotation.x+b.head.rotation.x)+run*.32*Math.sin(t*12.6);
    b.dropL.rotation.set(tilt-.09,this.swing*1.2,this.swing-.105);
    b.dropR.rotation.set(tilt+.1,this.swing*.9,this.swing+.11);
    b.lockL.rotation.set(tilt*.32,.7*this.swing,.36*this.swing-.034*Math.sin(t*2.8+seed));
    b.lockR.rotation.set(tilt*.29,.56*this.swing,.34*this.swing+.03*Math.sin(t*2.6+seed));
  }

  private plant(side:0|1, target:THREE.Vector3, pitch:number, origin:number) {
    const n=this.support;
    const lever=Math.sin(pitch)*(pitch>0 ? .071 : -.185);
    const lift=target.y;
    target.y+=clamp((origin+.075+lever-n.x*target.x-n.z*target.z)/n.y-.075,-.31,.38);
    if (lift>.075) return 0;
    const b=this.b;
    _v.copy(side===0 ? b.thighL.position : b.thighR.position)
      .applyQuaternion(b.hips.quaternion).add(b.hips.position);
    const x=target.x-_v.x,z=target.z-_v.z;
    const reach=LEG_UPPER+LEG_LOWER-.007;
    const vertical=Math.sqrt(Math.max(.08,reach*reach-x*x-z*z));
    return (_v.y-target.y-.075-vertical)*(1.-smoothstep(.018,.075,lift));
  }

  private restartFade(dur: number) {
    if (this.inited) {
      this.snap.set(this.out);
      this.snap[C_ROOTYAW] = wrapPi(this.snap[C_ROOTYAW]);
    }
    this.fadeT = 0;
    this.fadeDur = dur;
  }

  /** Snap straight to the current drive's pose (spawn, teleports, look-dev). */
  settle() {
    this.fadeT = 1e3;
    this.carryW = this.carryKey ? 1 : 0;
  }

  /**
   * Two-bone arm IK in chest space. `V[o..]` holds the wrist target (relative to the point
   * midway between the shoulders), then the weapon direction, then its edge direction.
   */
  private solveArm(side: 0 | 1, w: number, V: Float32Array, o: number) {
    const b = this.b;
    const arm = side ? b.armR : b.armL, fore = side ? b.foreR : b.foreL, hand = side ? b.handR : b.handL;
    const sx = side ? SHOULDER_X : -SHOULDER_X;
    let dx = V[o] - sx, dy = V[o + 1], dz = V[o + 2];
    let len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) { dx = 0; dy = -1; dz = 0; len = 0.3; }
    dx /= len; dy /= len; dz /= len;
    // The rest arms have a natural outward taper. Solve for the actual
    // lengths and compensate the two small rest angles below.
    const L1 = HUMERUS, L2 = ULNA;
    const reach = clamp(len, 0.13, L1 + L2 - 0.006);
    const a = Math.acos(clamp((L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach), -1, 1));
    // Elbow hint: out, down and back; higher and wider when the hand is up.
    const up = clamp01(dy * 1.2 + 0.2);
    let px = (side ? 1 : -1) * (0.55 + 0.5 * up), py = -0.8 + 0.5 * up, pz = 0.5;
    const pd = px * dx + py * dy + pz * dz;
    px -= pd * dx; py -= pd * dy; pz -= pd * dz;
    let pl = Math.hypot(px, py, pz);
    if (pl < 1e-3) { px = side ? 1 : -1; py = 0; pz = 0; pl = 1; }
    px /= pl; py /= pl; pz /= pl;
    const ca = Math.cos(a), sa = Math.sin(a);
    const ux = dx * ca + px * sa, uy = dy * ca + py * sa, uz = dz * ca + pz * sa;
    let fx = dx * reach - ux * L1, fy = dy * reach - uy * L1, fz = dz * reach - uz * L1;
    const flen = Math.hypot(fx, fy, fz) || 1;
    fx /= flen; fy /= flen; fz /= flen;
    const fu = fx * ux + fy * uy + fz * uz;
    let bx = fx - fu * ux, by = fy - fu * uy, bz = fz - fu * uz;
    let bl = Math.hypot(bx, by, bz);
    if (bl < 1e-3) { bx = -px; by = -py; bz = -pz; bl = 1; }
    bx /= bl; by /= bl; bz /= bl;
    _y.set(-ux, -uy, -uz);
    _z.set(-bx, -by, -bz);
    _x.crossVectors(_y, _z);
    _m.makeBasis(_x, _y, _z);
    _qa.setFromRotationMatrix(_m);
    _qf.setFromAxisAngle(XAXIS, Math.acos(clamp(fu, -1, 1)));
    const sign=side?1:-1;
    _q2.setFromAxisAngle(_v.set(0,0,1),-sign*Math.atan2(.02,ARM_UPPER));
    _qa.multiply(_q2);
    _qf.premultiply(_q2.invert());
    _qf.multiply(_q2.setFromAxisAngle(_v,-sign*Math.atan2(.01,ARM_LOWER)));
    // Hand: weapon axis along -z, its edge along -y.
    let wx = V[o + 3], wy = V[o + 4], wz = V[o + 5];
    let wl = Math.hypot(wx, wy, wz);
    if (wl < 1e-3) { wx = 0; wy = 0; wz = -1; wl = 1; }
    wx /= wl; wy /= wl; wz /= wl;
    let ex = V[o + 6], ey = V[o + 7], ez = V[o + 8];
    if (Math.hypot(ex, ey, ez) < 0.05) {
      if (Math.abs(wy) > 0.92) { ex = 0; ey = 0; ez = -1; }
      else { ex = 0; ey = -1; ez = 0; }
    }
    const ed = ex * wx + ey * wy + ez * wz;
    ex -= ed * wx; ey -= ed * wy; ez -= ed * wz;
    let el = Math.hypot(ex, ey, ez);
    if (el < 1e-3) { ex = 1; ey = 0; ez = 0; el = 1; }
    ex /= el; ey /= el; ez /= el;
    _z.set(-wx, -wy, -wz);
    _y.set(-ex, -ey, -ez);
    _x.crossVectors(_y, _z);
    _m.makeBasis(_x, _y, _z);
    _qh.setFromRotationMatrix(_m);
    _q.copy(_qa).multiply(_qf).invert().multiply(_qh);
    if (w >= 0.999) {
      arm.quaternion.copy(_qa); fore.quaternion.copy(_qf); hand.quaternion.copy(_q);
    } else {
      arm.quaternion.slerp(_qa, w); fore.quaternion.slerp(_qf, w); hand.quaternion.slerp(_q, w);
    }
  }

  /** Two-bone IK in the root bone's space. `target` is where the sole should be. */
  private solveLeg(side: 0 | 1, target: THREE.Vector3, footPitch: number, bank = 0) {
    const b = this.b;
    const thigh = side === 0 ? b.thighL : b.thighR;
    const shin = side === 0 ? b.shinL : b.shinR;
    const foot = side === 0 ? b.footL : b.footR;
    const hips = b.hips;
    _qh.setFromEuler(hips.rotation);
    // Hip joint in root space, then the ankle target relative to it, in hips space.
    _v.copy(thigh.position).applyQuaternion(_qh).add(hips.position);
    _d.set(target.x, target.y + 0.075, target.z).sub(_v);
    _q.copy(_qh).invert();
    _d.applyQuaternion(_q);
    const full = LEG_UPPER + LEG_LOWER - 0.004;
    const len = clamp(_d.length(), 0.22, full);
    _d.normalize();
    const cosK = clamp((LEG_UPPER * LEG_UPPER + LEG_LOWER * LEG_LOWER - len * len) / (2 * LEG_UPPER * LEG_LOWER), -1, 1);
    const knee = Math.PI - Math.acos(cosK);
    const cosA = clamp((LEG_UPPER * LEG_UPPER + len * len - LEG_LOWER * LEG_LOWER) / (2 * LEG_UPPER * len), -1, 1);
    const a = Math.acos(cosA);
    thigh.quaternion.setFromUnitVectors(DOWN, _d);
    _q2.setFromAxisAngle(XAXIS, a);
    thigh.quaternion.multiply(_q2);
    shin.quaternion.setFromAxisAngle(XAXIS, -knee);
    // Keep the sole at an absolute pitch whatever the leg is doing.
    _q.copy(_qh).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
    _e.set(footPitch, 0, bank);
    _q2.setFromEuler(_e);
    foot.quaternion.copy(_q).multiply(_q2);
  }
}
