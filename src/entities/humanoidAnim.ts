// Procedural animation for the humanoid body. No clips on disk: locomotion is foot-IK driven by
// speed, everything else is layered poses. The owner fills in a `HumanoidDrive` each frame.

import * as THREE from 'three';
import { clamp, clamp01, lerp, smoothstep, damp } from '../core/math';
import { type HumanoidBody, type BoneId, LEG_UPPER, LEG_LOWER, HIP_HEIGHT } from './humanoidBody';

export type HumanoidMode = 'ground' | 'air' | 'slide' | 'dodge' | 'dead' | 'stagger' | 'ride' | 'sit' | 'grapple';

export interface HumanoidDrive {
  /** Horizontal speed, m/s. */
  speed: number;
  /** Direction of travel in body space: x = to the body's right, f = forward. Unit-ish. */
  moveX: number;
  moveF: number;
  mode: HumanoidMode;
  /** Seconds in the current mode. */
  modeT: number;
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
  /** Upper-body aim pitch, radians (+ up). */
  aimPitch: number;
  /** Upper-body action: clip name + normalised time. */
  action: string | null;
  actionT: number;
  /** What is in hand, for idle arm poses. */
  armed: 'none' | 'melee' | 'ranged';
  /** 0..1 sprint lean. */
  sprint: number;
}

export function makeDrive(): HumanoidDrive {
  return {
    speed: 0, moveX: 0, moveF: 1, mode: 'ground', modeT: 0, vy: 0, turn: 0, carve: 0, tuck: 0, land: 0, slope: 0,
    aimPitch: 0, action: null, actionT: 0, armed: 'none', sprint: 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Action clips: sparse keyframes over upper-body channels. Angles in radians.
// ---------------------------------------------------------------------------------------------

/** Channels an action clip may drive. Anything it leaves out keeps its locomotion value. */
export interface ClipPose {
  hipsYaw?: number; hipsY?: number; hipsLean?: number;
  spineX?: number; spineY?: number; chestX?: number; chestY?: number; headY?: number; headX?: number;
  armR?: [number, number, number]; foreR?: number; handR?: [number, number, number];
  armL?: [number, number, number]; foreL?: number; handL?: [number, number, number];
  /** Planted-foot stance: forward offset of the lead (left) foot and how far apart. */
  stance?: number;
}
export interface Clip { keys: { t: number; p: ClipPose }[]; }

const CH_SCALAR = ['hipsYaw', 'hipsY', 'hipsLean', 'spineX', 'spineY', 'chestX', 'chestY', 'headY', 'headX', 'foreR', 'foreL', 'stance'] as const;
const CH_VEC = ['armR', 'handR', 'armL', 'handL'] as const;

export const CLIPS: Record<string, Clip> = {};

/** Register (or replace) a clip. Keys must be sorted by t and every key should list the same channels. */
export function defineClip(name: string, keys: [number, ClipPose][]) {
  CLIPS[name] = { keys: keys.map(([t, p]) => ({ t, p })) };
}

const _pose: Required<ClipPose> = {
  hipsYaw: 0, hipsY: 0, hipsLean: 0, spineX: 0, spineY: 0, chestX: 0, chestY: 0, headY: 0, headX: 0,
  armR: [0, 0, 0], foreR: 0, handR: [0, 0, 0], armL: [0, 0, 0], foreL: 0, handL: [0, 0, 0], stance: 0,
};
const _has: Record<string, boolean> = {};

function ease(t: number) {
  return t * t * (3 - 2 * t);
}

/** Sample a clip into `_pose`, marking the channels it drives in `_has`. */
function sampleClip(c: Clip, t: number) {
  const ks = c.keys;
  let i = 0;
  while (i < ks.length - 2 && ks[i + 1].t <= t) i++;
  const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)];
  const span = Math.max(1e-5, b.t - a.t);
  const u = ease(clamp01((t - a.t) / span));
  for (const ch of CH_SCALAR) {
    const va = a.p[ch], vb = b.p[ch];
    _has[ch] = va !== undefined || vb !== undefined;
    if (_has[ch]) _pose[ch] = lerp(va ?? vb ?? 0, vb ?? va ?? 0, u);
  }
  for (const ch of CH_VEC) {
    const va = a.p[ch], vb = b.p[ch];
    _has[ch] = va !== undefined || vb !== undefined;
    if (_has[ch]) {
      const x = va ?? vb!, y = vb ?? va!;
      _pose[ch][0] = lerp(x[0], y[0], u);
      _pose[ch][1] = lerp(x[1], y[1], u);
      _pose[ch][2] = lerp(x[2], y[2], u);
    }
  }
}

// ---------------------------------------------------------------------------------------------

const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qh = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);
const XAXIS = new THREE.Vector3(1, 0, 0);
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

function stepLength(speed: number): number {
  if (speed < 2.1) return lerp(0.42, 0.78, clamp01(speed / 2.1));
  if (speed < 6.4) return lerp(0.78, 1.95, (speed - 2.1) / 4.3);
  return lerp(1.95, 2.5, clamp01((speed - 6.4) / 3));
}

export class HumanoidAnimator {
  /** Locomotion cycle, 0..1 (left heel strike at 0, right at 0.5). */
  phase = 0;
  /** Fires with 0 (left) or 1 (right) when a foot plants. */
  onStep: ((foot: 0 | 1) => void) | null = null;
  time = Math.random() * 10;
  /** Scales the idle sway (NPCs standing around differ slightly). */
  idleSeed = Math.random() * 6.28;

  private b: Record<BoneId, THREE.Bone>;
  private moveK = 0;
  private airK = 0;
  private slideK = 0;
  private dodgeK = 0;
  private deadK = 0;
  private rideK = 0;
  private crouch = 0;
  private crouchV = 0;
  private lean = 0;
  private fwdLean = 0;
  private actionW = 0;
  private lastAction: string | null = null;
  private lastPhase = 0;
  private footL = new THREE.Vector3();
  private footR = new THREE.Vector3();
  private pitchL = 0;
  private pitchR = 0;
  private mx = 0;
  private mf = 1;

  constructor(readonly body: HumanoidBody) {
    this.b = body.bones;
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
    const k = this.moveK;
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

    // ---- gait ----
    const sl = stepLength(Math.max(speed, 0.3));
    if (onGround && speed > 0.12) this.phase = (this.phase + (speed / (2 * sl)) * dt) % 1;
    const contact = Math.min(sl * 1.2, 0.86 + sprintK * 0.08);
    const duty = clamp(contact / (2 * sl), 0.2, 0.62);
    const liftH = 0.05 + 0.03 * Math.min(speed, 10) + runK * 0.06;
    const ph = this.phase;
    if (this.onStep && k > 0.3) {
      if (ph < this.lastPhase) this.onStep(0);
      else if (this.lastPhase < 0.5 && ph >= 0.5) this.onStep(1);
    }
    this.lastPhase = ph;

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
      const width = lerp(0.105, 0.06, runK);
      // Travel is along the (body-space) move direction; forward is -z.
      const fx = s * width + mx * along * k;
      const fz = -mf * along * k + s * 0.03 * (1 - k);
      // On a slope the lead foot lands higher (uphill) or lower.
      const fy = lift * k - d.slope * fz * 0.9;
      tgt.set(fx, fy, fz);
      if (side === 0) this.pitchL = pitch * k;
      else this.pitchR = pitch * k;
    }

    // ---- body: hips, spine, arms (locomotion + idle) ----
    const c2 = Math.cos(ph * Math.PI * 2), s2 = Math.sin(ph * Math.PI * 2);
    const bobA = (0.018 + 0.03 * runK) * k;
    const bob = -bobA * Math.cos(Math.PI * 4 * (ph - duty * 0.5)) - runK * 0.035 * k;
    const idle = 1 - k;
    const breath = Math.sin(t * 1.7 + this.idleSeed);
    let hipsY = HIP_HEIGHT - 0.015 + bob - this.crouch - idle * 0.004 * breath;
    let hipsX = (-s2 * 0.022 * (1 - runK)) * k + idle * 0.012 * Math.sin(t * 0.6 + this.idleSeed);
    let hipsZ = 0;
    let hipsYaw = -0.16 * k * c2 * (0.6 + 0.4 * runK);
    let hipsRoll = 0.05 * k * s2 * (1 - runK * 0.5);
    this.fwdLean = damp(this.fwdLean, k * (0.05 + 0.028 * Math.min(speed, 10) + d.sprint * 0.06) + clamp(d.slope, -0.5, 0.5) * 0.25 * k, 8, dt);
    let spineX = -this.fwdLean * 0.55 + idle * 0.012 * breath;
    let chestX = -this.fwdLean * 0.45 + idle * 0.02 * breath;
    let spineY = 0.1 * k * c2;
    let chestY = 0.2 * k * c2 * (0.7 + 0.5 * runK);
    let headX = this.fwdLean * 0.6 - d.aimPitch * 0.4;
    let headY = -0.14 * k * c2 * 0.4 + idle * 0.16 * Math.sin(t * 0.33 + this.idleSeed * 2);
    this.lean = damp(this.lean, clamp(d.turn * 0.035 * Math.min(speed, 9) / 6, -0.3, 0.3), 9, dt);

    const armA = (0.32 + 0.62 * runK + 0.2 * sprintK) * k;
    const aL: [number, number, number] = [-armA * c2 + 0.04 + 0.1 * runK * k, 0, -0.1 - 0.06 * runK * k - idle * 0.01 * breath];
    const aR: [number, number, number] = [armA * c2 + 0.04 + 0.1 * runK * k, 0, 0.1 + 0.06 * runK * k + idle * 0.01 * breath];
    let fL = 0.22 + (1.15 * runK + 0.25 * sprintK) * k + Math.max(0, -c2) * 0.35 * k * (1 - runK * 0.5);
    let fR = 0.22 + (1.15 * runK + 0.25 * sprintK) * k + Math.max(0, c2) * 0.35 * k * (1 - runK * 0.5);
    const hL: [number, number, number] = [0, 0, 0];
    const hR: [number, number, number] = [0, 0, 0];
    // A blade or rifle in hand: the weapon arm carries, it does not pump.
    if (d.armed !== 'none') {
      const w = d.armed === 'melee' ? 0.55 : 0.8;
      aR[0] = lerp(aR[0], 0.18, w);
      aR[2] = lerp(aR[2], 0.24, w);
      fR = lerp(fR, 0.75 + 0.2 * runK * k, w);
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

    // ---- riding / sitting: straddle, knees out ----
    const rk = this.rideK;
    if (rk > 0.001) {
      const sit = d.mode === 'sit' ? 1 : 0;
      this.footL.lerp(_v.set(-0.3, lerp(0.34, 0.04, sit), lerp(-0.12, -0.34, sit)), rk);
      this.footR.lerp(_v.set(0.3, lerp(0.34, 0.04, sit), lerp(-0.12, -0.3, sit)), rk);
      hipsY = lerp(hipsY, lerp(0.74, 0.26, sit) + bob * 0.5, rk);
      spineX = lerp(spineX, -0.1 - 0.02 * Math.min(speed, 12), rk);
      aL[0] = lerp(aL[0], 0.55, rk); aR[0] = lerp(aR[0], 0.55, rk);
      fL = lerp(fL, 0.9, rk); fR = lerp(fR, 0.9, rk);
    }

    // ---- stagger: thrown back on the heels ----
    if (d.mode === 'stagger') {
      const u = Math.exp(-d.modeT * 5);
      spineX += 0.35 * u; chestX += 0.25 * u; headX += 0.3 * u;
      aL[2] -= 0.5 * u; aR[2] += 0.5 * u;
      hipsY -= 0.06 * u;
    }

    // ---- action clip (upper body, optionally stance) ----
    const clip = d.action ? CLIPS[d.action] : undefined;
    this.actionW = damp(this.actionW, clip ? 1 : 0, clip ? 30 : 12, dt);
    const useClip = clip ?? (this.lastAction ? CLIPS[this.lastAction] : undefined);
    if (clip) this.lastAction = d.action;
    if (useClip && this.actionW > 0.002) {
      const w = this.actionW;
      sampleClip(useClip, clip ? d.actionT : 1);
      const P = _pose;
      if (_has.hipsYaw) hipsYaw = lerp(hipsYaw, P.hipsYaw, w);
      if (_has.hipsY) hipsY += P.hipsY * w;
      if (_has.hipsLean) rootRx += P.hipsLean * w;
      if (_has.spineX) spineX = lerp(spineX, P.spineX, w);
      if (_has.spineY) spineY = lerp(spineY, P.spineY, w);
      if (_has.chestX) chestX = lerp(chestX, P.chestX, w);
      if (_has.chestY) chestY = lerp(chestY, P.chestY, w);
      if (_has.headX) headX = lerp(headX, P.headX, w);
      if (_has.headY) headY = lerp(headY, P.headY, w);
      if (_has.armR) { aR[0] = lerp(aR[0], P.armR[0], w); aR[1] = lerp(aR[1], P.armR[1], w); aR[2] = lerp(aR[2], P.armR[2], w); }
      if (_has.armL) { aL[0] = lerp(aL[0], P.armL[0], w); aL[1] = lerp(aL[1], P.armL[1], w); aL[2] = lerp(aL[2], P.armL[2], w); }
      if (_has.foreR) fR = lerp(fR, P.foreR, w);
      if (_has.foreL) fL = lerp(fL, P.foreL, w);
      if (_has.handR) { hR[0] = P.handR[0] * w; hR[1] = P.handR[1] * w; hR[2] = P.handR[2] * w; }
      if (_has.handL) { hL[0] = P.handL[0] * w; hL[1] = P.handL[1] * w; hL[2] = P.handL[2] * w; }
      if (_has.stance && k < 0.5) {
        // Plant into a fighting stance while standing still: lead foot forward.
        const st = P.stance * w * (1 - k * 2);
        this.footL.z -= 0.22 * st; this.footL.x -= 0.05 * st;
        this.footR.z += 0.2 * st; this.footR.x += 0.06 * st;
        hipsY -= 0.07 * Math.abs(st);
      }
    }

    // ---- death: crumple backward ----
    const dead = this.deadK;
    if (dead > 0.001) {
      const u = d.mode === 'dead' ? clamp01(d.modeT / 0.7) : 1;
      const fall = 1 - Math.pow(1 - u, 2.2);
      rootRx = lerp(rootRx, 1.45 * fall, dead);
      rootY = lerp(rootY, 0.14 * fall, dead);
      hipsY = lerp(hipsY, HIP_HEIGHT - 0.1 * (1 - fall), dead);
      aL[2] = lerp(aL[2], -1.1, dead * fall); aR[2] = lerp(aR[2], 0.9, dead * fall);
      aL[0] = lerp(aL[0], -0.3, dead); aR[0] = lerp(aR[0], -0.2, dead);
      this.footL.lerp(_v.set(-0.16, 0.02, -0.1), dead);
      this.footR.lerp(_v.set(0.2, 0.02, 0.12), dead);
      headX = lerp(headX, 0.3, dead);
    }

    // ---- write bones ----
    b.root.position.set(0, rootY, rootZ);
    b.root.rotation.set(rootRx, 0, rootRz);
    b.hips.position.set(hipsX, hipsY, hipsZ);
    b.hips.rotation.set(0, hipsYaw, hipsRoll);
    b.spine.rotation.set(spineX, spineY - hipsYaw * 0.5, -hipsRoll * 0.6);
    b.chest.rotation.set(chestX - d.aimPitch * 0.35 * (d.armed === 'ranged' ? 1 : 0.3), chestY - hipsYaw * 0.5, -hipsRoll * 0.4);
    b.neck.rotation.set(headX * 0.4, headY * 0.4, 0);
    b.head.rotation.set(headX * 0.6, headY * 0.6, 0);
    b.armL.rotation.set(aL[0], aL[1], aL[2]);
    b.armR.rotation.set(aR[0], aR[1], aR[2]);
    b.foreL.rotation.set(fL, 0, 0);
    b.foreR.rotation.set(fR, 0, 0);
    b.handL.rotation.set(hL[0], hL[1], hL[2]);
    b.handR.rotation.set(hR[0], hR[1], hR[2]);

    this.solveLeg(0, this.footL, this.pitchL);
    this.solveLeg(1, this.footR, this.pitchR);
  }

  /** Two-bone IK in the root bone's space. `target` is where the sole should be. */
  private solveLeg(side: 0 | 1, target: THREE.Vector3, footPitch: number) {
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
    _e.set(footPitch, 0, 0);
    _q2.setFromEuler(_e);
    foot.quaternion.copy(_q).multiply(_q2);
  }
}
