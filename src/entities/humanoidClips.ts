// Clip engine for the humanoid animator: sparse keyframes compiled to dense channel arrays.
//
// Spaces and signs
//  - Body angles in radians. chestY/spineY/hipsYaw > 0 turn LEFT. spineX/chestX/lean > 0 tip BACK.
//  - Hand targets (hR, hL) are in CHEST space, origin midway between the shoulders:
//    x = body's right, y = up, z = back (forward is -z). The right shoulder is at x = +0.195 and
//    the arm reaches 0.535. Because they ride the chest, torso twist swings the arms for free.
//  - dR / dL: direction the weapon's long axis points (same space). uR / uL: where its edge
//    (belly of a bow, underside of a gun) faces; [0,0,0] = automatic (downward).
//  - grip2: the left hand holds the right hand's weapon this far along its axis (two-handed).
//  - footL / footR: offset of the sole from the neutral standing spot, in root space.
//  - Attack clips run in PHASE time: 0..1 windup, 1..2 active (the hit window), 2..3 recovery.

import { HIP_HEIGHT } from './humanoidBody';

export type V3 = [number, number, number];
export type Ease = 'io' | 'i' | 'o' | 'l' | 'x';

export interface ClipPose {
  hipsYaw?: number; hipsX?: number; hipsY?: number; hipsZ?: number;
  /** Whole-body pitch about the feet (+ back), roll, spin about the vertical, and lift. */
  lean?: number; roll?: number; rootYaw?: number; rootY?: number; rootZ?: number;
  spineX?: number; spineY?: number; chestX?: number; chestY?: number; headX?: number; headY?: number;
  /** Forward-kinematic arms: [x swing forward, y turn about vertical, z abduct], elbow bend. */
  armR?: V3; foreR?: number; armL?: V3; foreL?: number;
  hR?: V3; dR?: V3; uR?: V3;
  hL?: V3; dL?: V3; uL?: V3;
  grip2?: number;
  footL?: V3; footR?: V3; pitchL?: number; pitchR?: number;
  /** 0..1: arms and torso follow the aim pitch. */
  aim?: number;
  /** Legacy alias of `lean`. */
  hipsLean?: number;
}

export type Key = [number, ClipPose, Ease?];

// ---- channel layout ----
export const C_HIPSYAW = 0, C_HIPSX = 1, C_HIPSY = 2, C_HIPSZ = 3, C_LEAN = 4, C_ROLL = 5, C_ROOTYAW = 6, C_ROOTY = 7,
  C_SPINEX = 8, C_SPINEY = 9, C_CHESTX = 10, C_CHESTY = 11, C_HEADX = 12, C_HEADY = 13,
  C_AR = 14, C_FR = 17, C_AL = 18, C_FL = 21,
  C_IKR = 22, C_HR = 23, C_DR = 26, C_UR = 29,
  C_IKL = 32, C_HL = 33, C_DL = 36, C_UL = 39,
  C_G2ON = 42, C_G2 = 43,
  C_FTL = 44, C_FTR = 47, C_PTL = 50, C_PTR = 51, C_AIM = 52, C_ROOTZ = 53;
export const NCH = 54;

export const SHOULDER_X = 0.195;
export const NEUTRAL_FOOT_L: V3 = [-0.105, 0, 0.03];
export const NEUTRAL_FOOT_R: V3 = [0.105, 0, -0.03];
export const HIPS_BASE = HIP_HEIGHT - 0.015;

const CH: Record<string, [number, number]> = {
  hipsYaw: [C_HIPSYAW, 1], hipsX: [C_HIPSX, 1], hipsY: [C_HIPSY, 1], hipsZ: [C_HIPSZ, 1], lean: [C_LEAN, 1], hipsLean: [C_LEAN, 1],
  roll: [C_ROLL, 1], rootYaw: [C_ROOTYAW, 1], rootY: [C_ROOTY, 1], rootZ: [C_ROOTZ, 1],
  spineX: [C_SPINEX, 1], spineY: [C_SPINEY, 1], chestX: [C_CHESTX, 1], chestY: [C_CHESTY, 1], headX: [C_HEADX, 1], headY: [C_HEADY, 1],
  armR: [C_AR, 3], foreR: [C_FR, 1], armL: [C_AL, 3], foreL: [C_FL, 1],
  hR: [C_HR, 3], dR: [C_DR, 3], uR: [C_UR, 3], hL: [C_HL, 3], dL: [C_DL, 3], uL: [C_UL, 3], grip2: [C_G2, 1],
  footL: [C_FTL, 3], footR: [C_FTR, 3], pitchL: [C_PTL, 1], pitchR: [C_PTR, 1], aim: [C_AIM, 1],
};

export interface Clip {
  name: string;
  t: Float32Array;
  e: Uint8Array;
  v: Float32Array[];
  driven: Uint8Array;
  /** Last key time. */
  end: number;
}

export const CLIPS: Record<string, Clip> = {};
const EASE: Record<Ease, number> = { io: 0, i: 1, o: 2, l: 3, x: 4 };

function norm3(v: Float32Array, o: number) {
  const l = Math.hypot(v[o], v[o + 1], v[o + 2]);
  if (l > 1e-5) {
    v[o] /= l; v[o + 1] /= l; v[o + 2] /= l;
  }
}

/** Compile one pose into dense values + a mask of the channels it sets. */
export function compilePose(p: ClipPose, v: Float32Array, h: Uint8Array) {
  for (const key in p) {
    const val = (p as Record<string, number | V3 | undefined>)[key];
    const ch = CH[key];
    if (val === undefined || !ch) continue;
    const [o, n] = ch;
    if (n === 1) {
      v[o] = val as number;
      h[o] = 1;
    } else {
      const a = val as V3;
      v[o] = a[0]; v[o + 1] = a[1]; v[o + 2] = a[2];
      h[o] = h[o + 1] = h[o + 2] = 1;
    }
  }
  if (h[C_HIPSY]) v[C_HIPSY] += HIPS_BASE;
  if (h[C_FTL]) { v[C_FTL] += NEUTRAL_FOOT_L[0]; v[C_FTL + 2] += NEUTRAL_FOOT_L[2]; }
  if (h[C_FTR]) { v[C_FTR] += NEUTRAL_FOOT_R[0]; v[C_FTR + 2] += NEUTRAL_FOOT_R[2]; }
  if (h[C_DR]) norm3(v, C_DR);
  if (h[C_DL]) norm3(v, C_DL);
  if (h[C_UR]) norm3(v, C_UR);
  if (h[C_UL]) norm3(v, C_UL);
  // Which solver owns each arm.
  if (h[C_HR]) { v[C_IKR] = 1; h[C_IKR] = 1; }
  else if (h[C_AR]) { v[C_IKR] = 0; h[C_IKR] = 1; }
  if (h[C_G2]) { v[C_G2ON] = 1; h[C_G2ON] = 1; v[C_IKL] = 1; h[C_IKL] = 1; }
  else if (h[C_HL]) { v[C_IKL] = 1; h[C_IKL] = 1; v[C_G2ON] = 0; h[C_G2ON] = 1; }
  else if (h[C_AL]) { v[C_IKL] = 0; h[C_IKL] = 1; v[C_G2ON] = 0; h[C_G2ON] = 1; }
}

/**
 * Register (or replace) a clip. Keys sorted by time. A channel named in any key is driven for
 * the whole clip: keys that leave it out hold the nearest value. `scale` multiplies key times
 * (author plain 0..1 clips and pass 3 to run them in phase time).
 */
export function defineClip(name: string, keys: Key[], scale = 1): Clip {
  const n = keys.length;
  const clip: Clip = { name, t: new Float32Array(n), e: new Uint8Array(n), v: [], driven: new Uint8Array(NCH), end: 0 };
  const has: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const [t, p, e] = keys[i];
    clip.t[i] = t * scale;
    clip.e[i] = EASE[e ?? 'io'];
    const v = new Float32Array(NCH), h = new Uint8Array(NCH);
    compilePose(p, v, h);
    clip.v.push(v);
    has.push(h);
  }
  clip.end = n ? clip.t[n - 1] : 0;
  for (let c = 0; c < NCH; c++) {
    let any = false;
    for (let i = 0; i < n; i++) if (has[i][c]) any = true;
    if (!any) continue;
    clip.driven[c] = 1;
    let last = -1, first = -1;
    for (let i = 0; i < n; i++) {
      if (has[i][c]) {
        if (first < 0) first = i;
        last = i;
      } else if (last >= 0) clip.v[i][c] = clip.v[last][c];
    }
    for (let i = 0; i < first; i++) clip.v[i][c] = clip.v[first][c];
  }
  CLIPS[name] = clip;
  return clip;
}

function arc(a: Float32Array, b: Float32Array, u: number, out: Float32Array, o: number, sx: number) {
  const ax = a[o] - sx, ay = a[o + 1], az = a[o + 2];
  const bx = b[o] - sx, by = b[o + 1], bz = b[o + 2];
  const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
  if (la < 0.05 || lb < 0.05) return;
  const cos = (ax * bx + ay * by + az * bz) / (la * lb);
  if (cos > 0.9995 || cos < -0.98) return;
  const ang = Math.acos(cos);
  const sn = Math.sin(ang);
  const s0 = Math.sin((1 - u) * ang) / sn / la, s1 = Math.sin(u * ang) / sn / lb;
  const len = la + (lb - la) * u;
  out[o] = sx + (ax * s0 + bx * s1) * len;
  out[o + 1] = (ay * s0 + by * s1) * len;
  out[o + 2] = (az * s0 + bz * s1) * len;
}

/** Sample `c` at `time` into `out` (driven channels only; the rest of `out` is left alone). */
export function sampleClip(c: Clip, time: number, out: Float32Array) {
  const ts = c.t;
  const n = ts.length;
  let i = 0;
  while (i < n - 2 && ts[i + 1] <= time) i++;
  const j = Math.min(i + 1, n - 1);
  const a = c.v[i], b = c.v[j];
  const span = Math.max(1e-5, ts[j] - ts[i]);
  let u = (time - ts[i]) / span;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  switch (c.e[j]) {
    case 0: u = u * u * (3 - 2 * u); break;
    case 1: u = u * u; break;
    case 2: u = 1 - (1 - u) * (1 - u); break;
    case 4: u = u * u * u; break;
  }
  const dr = c.driven;
  for (let k = 0; k < NCH; k++) if (dr[k]) out[k] = a[k] + (b[k] - a[k]) * u;
  // Hands travel on arcs about their shoulders, not straight lines.
  if (dr[C_HR]) arc(a, b, u, out, C_HR, SHOULDER_X);
  if (dr[C_HL]) arc(a, b, u, out, C_HL, -SHOULDER_X);
  if (dr[C_DR]) norm3(out, C_DR);
  if (dr[C_DL]) norm3(out, C_DL);
}

/** Look up a clip, preferring the variant for what is in hand (`name@weapon`). */
export function findClip(name: string | null | undefined, weapon?: string | null): Clip | undefined {
  if (!name) return undefined;
  if (weapon) {
    const v = CLIPS[name + '@' + weapon];
    if (v) return v;
  }
  return CLIPS[name];
}

// ---------------------------------------------------------------------------------------------
// Carry poses: how each thing is held while not attacking. Body channels here are ADDED to the
// locomotion pose; hand targets replace the swinging arm.
// ---------------------------------------------------------------------------------------------

export interface Carry {
  v: Float32Array;
  h: Uint8Array;
  /** How much of the run's arm pump still shows in the hands (0 = locked to the chest). */
  bob: number;
}
export const CARRY: Record<string, Carry> = {};

export function defineCarry(name: string, p: ClipPose, bob = 1): Carry {
  const v = new Float32Array(NCH), h = new Uint8Array(NCH);
  compilePose(p, v, h);
  // body channels are offsets: undo the absolute bases compilePose added
  if (h[C_HIPSY]) v[C_HIPSY] -= HIPS_BASE;
  if (h[C_FTL]) { v[C_FTL] -= NEUTRAL_FOOT_L[0]; v[C_FTL + 2] -= NEUTRAL_FOOT_L[2]; }
  if (h[C_FTR]) { v[C_FTR] -= NEUTRAL_FOOT_R[0]; v[C_FTR + 2] -= NEUTRAL_FOOT_R[2]; }
  const c = { v, h, bob };
  CARRY[name] = c;
  return c;
}
