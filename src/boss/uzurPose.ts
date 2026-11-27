// Pose mixing for Uzur-Tor: allocation-free pose buffers, a crossfading mixer and the knuckle-walk
// cycle (4 keys + additive limb lifts). Output is one full Pose per frame that both the logic
// skeleton and the visual rig apply.

import type { BoneName, Pose } from '../entities/sleeperRig';
import {
  POSE_LIFT_BL, POSE_LIFT_BR, POSE_LIFT_FL, POSE_LIFT_FR,
  POSE_WALK_0, POSE_WALK_1, POSE_WALK_2, POSE_WALK_3,
} from '../entities/sleeperRig';
import { BONE_NAMES } from './skeleton';

export type FullPose = Pose & Record<BoneName, [number, number, number]> & { hipZ: number };

export function newPose(): FullPose {
  const p = { hipY: 0, hipZ: 0 } as FullPose;
  for (const b of BONE_NAMES) p[b] = [0, 0, 0];
  return p;
}

export function copyPose(o: FullPose, a: Pose): void {
  o.hipY = a.hipY;
  o.hipZ = a.hipZ ?? 0;
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const n = BONE_NAMES[i];
    const r = a[n], d = o[n];
    if (r) { d[0] = r[0]; d[1] = r[1]; d[2] = r[2]; } else { d[0] = 0; d[1] = 0; d[2] = 0; }
  }
}

/** o = a + (b - a) * t (linear; missing bones count as zero). o may alias a. */
export function lerpPose(o: FullPose, a: Pose, b: Pose, t: number): void {
  o.hipY = a.hipY + (b.hipY - a.hipY) * t;
  const az = a.hipZ ?? 0;
  o.hipZ = az + ((b.hipZ ?? 0) - az) * t;
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const n = BONE_NAMES[i];
    const ra = a[n], rb = b[n], d = o[n];
    const a0 = ra ? ra[0] : 0, a1 = ra ? ra[1] : 0, a2 = ra ? ra[2] : 0;
    const b0 = rb ? rb[0] : 0, b1 = rb ? rb[1] : 0, b2 = rb ? rb[2] : 0;
    d[0] = a0 + (b0 - a0) * t;
    d[1] = a1 + (b1 - a1) * t;
    d[2] = a2 + (b2 - a2) * t;
  }
}

/** o += d * w (additive delta pose). */
export function addPose(o: FullPose, d: Pose, w: number): void {
  if (w === 0) return;
  o.hipY += d.hipY * w;
  o.hipZ += (d.hipZ ?? 0) * w;
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const n = BONE_NAMES[i];
    const r = d[n];
    if (!r) continue;
    const t = o[n];
    t[0] += r[0] * w; t[1] += r[1] * w; t[2] += r[2] * w;
  }
}

export const smooth = (t: number): number => {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return k * k * (3 - 2 * k);
};

export const WALK_KEYS: readonly Pose[] = [POSE_WALK_0, POSE_WALK_1, POSE_WALK_2, POSE_WALK_3];
/** Additive lift per limb, indexed like LIMBS (fl, fr, bl, br). */
export const LIFTS: readonly Pose[] = [POSE_LIFT_FL, POSE_LIFT_FR, POSE_LIFT_BL, POSE_LIFT_BR];
/** Which limb swings during walk interval k (lateral sequence: bl, fl, br, fr). */
export const SWING_LIMB: readonly number[] = [2, 0, 3, 1];

/**
 * Crossfading mixer. The target is a static pose `a`, a sweep lerp(a, b, k) (k set by the
 * caller each frame), or the walk cycle (filled by the caller into `walkPose`).
 */
export class PoseMixer {
  readonly out = newPose();
  readonly from = newPose();
  readonly target = newPose();
  readonly walkPose = newPose();
  a: Pose;
  b: Pose | null = null;
  k = 0;
  walk = false;
  fadeT = 1;
  fadeDur = 1;
  /** Name of what is playing (debug / tests). */
  name = '';

  constructor(start: Pose, name = 'start') {
    this.a = start;
    this.name = name;
    copyPose(this.out, start);
    copyPose(this.from, start);
  }

  play(a: Pose, dur: number, name: string, b: Pose | null = null): void {
    copyPose(this.from, this.out);
    this.a = a;
    this.b = b;
    this.k = 0;
    this.walk = false;
    this.fadeT = 0;
    this.fadeDur = Math.max(0.001, dur);
    this.name = name;
  }

  playWalk(dur: number): void {
    copyPose(this.from, this.out);
    this.walk = true;
    this.b = null;
    this.fadeT = 0;
    this.fadeDur = Math.max(0.001, dur);
    this.name = 'walk';
  }

  /** Snap without fading. */
  snap(a: Pose, name: string): void {
    this.a = a;
    this.b = null;
    this.walk = false;
    this.fadeT = this.fadeDur = 1;
    this.name = name;
    copyPose(this.out, a);
  }

  get fading(): boolean {
    return this.fadeT < this.fadeDur;
  }

  update(dt: number): FullPose {
    if (this.walk) copyPose(this.target, this.walkPose);
    else if (this.b) lerpPose(this.target, this.a, this.b, smooth(this.k));
    else copyPose(this.target, this.a);
    this.fadeT = Math.min(this.fadeDur, this.fadeT + dt);
    lerpPose(this.out, this.from, this.target, smooth(this.fadeT / this.fadeDur));
    return this.out;
  }
}
