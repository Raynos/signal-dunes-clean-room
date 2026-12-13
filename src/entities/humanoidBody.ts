// Procedural humanoid: one skinned mesh built from elliptical tubes around a small skeleton.
// The player, townsfolk, drovers and raiders are all this body with different outfits.
//
// Model space: feet at the origin, faces -z, +x is the body's right, y up.
// At rest every bone is axis-aligned, so on any bone:
//   rotation.x > 0 swings what hangs below it FORWARD (legs, arms) / tips what stands on it BACK
//   rotation.y > 0 turns left, rotation.z > 0 rolls toward the body's left.

import * as THREE from 'three';
import { boundRig } from '../render/visibility';
import { atmo } from '../render/atmosphere';

export const B = {
  root: 0, hips: 1, spine: 2, chest: 3, neck: 4, head: 5,
  armL: 6, foreL: 7, handL: 8, armR: 9, foreR: 10, handR: 11,
  thighL: 12, shinL: 13, footL: 14, thighR: 15, shinR: 16, footR: 17,
} as const;
export type BoneId = keyof typeof B;
export const BONE_NAMES = Object.keys(B) as BoneId[];

/** Rest joint positions in model space (metres) for a 1.8 m figure. */
const REST: Record<BoneId, [number, number, number]> = {
  root: [0, 0, 0],
  hips: [0, 0.96, 0],
  spine: [0, 1.07, 0],
  chest: [0, 1.25, 0],
  neck: [0, 1.5, 0],
  head: [0, 1.58, 0],
  armL: [-0.195, 1.435, 0], foreL: [-0.215, 1.155, 0], handL: [-0.225, 0.895, 0],
  armR: [0.195, 1.435, 0], foreR: [0.215, 1.155, 0], handR: [0.225, 0.895, 0],
  thighL: [-0.095, 0.9, 0], shinL: [-0.1, 0.47, 0], footL: [-0.1, 0.075, 0],
  thighR: [0.095, 0.9, 0], shinR: [0.1, 0.47, 0], footR: [0.1, 0.075, 0],
};
const PARENT: Record<BoneId, BoneId | null> = {
  root: null, hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
};
export const LEG_UPPER = 0.43;
export const LEG_LOWER = 0.395;
export const ARM_UPPER = 0.28;
export const ARM_LOWER = 0.26;
export const HIP_HEIGHT = 0.96;

export interface OutfitColors {
  tunic: number; trim: number; trousers: number; wraps: number; leather: number;
  scarf: number; head: number; skin: number; metal: number; cloak: number;
}

export interface Outfit {
  seed: number;
  /** Overall bulk: 1 = lean adult. */
  build: number;
  colors: OutfitColors;
  head: 'wrap' | 'hood' | 'turban' | 'helm';
  goggles: boolean;
  /** Face covered by the scarf (true) or bare. */
  veil: boolean;
  pauldron: 'none' | 'left' | 'both';
  /** Tunic skirt length below the belt, metres (0 = none). */
  skirt: number;
  pack: boolean;
  /** A short skinned shoulder cape (the player's long cloak is simulated cloth, built elsewhere). */
  mantle: boolean;
  bracers: boolean;
  /** Body armour worn over the tunic: a quilted jack, rib plates on a jack, or scale. */
  armour?: { kind: 'jack' | 'ribs' | 'scale'; col: number; plate?: number };
}

export const OUTFITS = {
  /** The player: sun-bleached tunic, indigo mantle, saffron scarf. Cool against the warm sand. */
  wanderer: {
    seed: 1, build: 1, head: 'hood', goggles: true, veil: true, pauldron: 'none', skirt: 0.36, pack: false, mantle: true, bracers: true,
    colors: { tunic: 0xb9ab90, trim: 0xd9952a, trousers: 0x3f3832, wraps: 0x9a8562, leather: 0x3f2a1e, scarf: 0xd9952a, head: 0x24406a, skin: 0xa8734c, metal: 0xc9a25a, cloak: 0x24406a },
  },
  raider: {
    seed: 2, build: 1.08, head: 'helm', goggles: false, veil: true, pauldron: 'both', skirt: 0.22, pack: false, mantle: true, bracers: true,
    colors: { tunic: 0x5a2a22, trim: 0x1c1512, trousers: 0x3a2e28, wraps: 0x4a3a30, leather: 0x35271f, scarf: 0x8f1f1a, head: 0x3b3531, skin: 0x8a5a3c, metal: 0x6d665e, cloak: 0x4a1a16 },
  },
  villager: {
    seed: 3, build: 0.97, head: 'turban', goggles: false, veil: false, pauldron: 'none', skirt: 0.5, pack: false, mantle: true, bracers: false,
    colors: { tunic: 0xcbb38a, trim: 0x8a4a2a, trousers: 0x6b5a48, wraps: 0xb39a78, leather: 0x5a3a26, scarf: 0x4f8a86, head: 0xe6dcc8, skin: 0x9a6a46, metal: 0xb08a4a, cloak: 0x7a5a3c },
  },
  drover: {
    seed: 4, build: 1.02, head: 'hood', goggles: true, veil: true, pauldron: 'none', skirt: 0.42, pack: true, mantle: true, bracers: false,
    colors: { tunic: 0x9a8662, trim: 0x5a4630, trousers: 0x54463a, wraps: 0x8a7658, leather: 0x4a3524, scarf: 0xb8562a, head: 0x8a7a5c, skin: 0x8f6040, metal: 0xa88a52, cloak: 0x80694a },
  },
  guard: {
    seed: 5, build: 1.1, head: 'helm', goggles: false, veil: false, pauldron: 'both', skirt: 0.3, pack: false, mantle: true, bracers: true,
    colors: { tunic: 0x2f5a5c, trim: 0xc9a25a, trousers: 0x3a3430, wraps: 0x8a7a62, leather: 0x3a281c, scarf: 0xd8cdb8, head: 0xb08a4a, skin: 0x8a5c3e, metal: 0xc9a25a, cloak: 0x2a4a4c },
  },
  pilgrim: {
    seed: 6, build: 0.94, head: 'hood', goggles: false, veil: true, pauldron: 'none', skirt: 0.62, pack: false, mantle: true, bracers: false,
    colors: { tunic: 0xe4dfd2, trim: 0x9aa7b8, trousers: 0x8a8478, wraps: 0xcfc8b8, leather: 0x6a5a48, scarf: 0x8fa6c4, head: 0xe4dfd2, skin: 0x9a6c4a, metal: 0xcfd3d8, cloak: 0xd4cfc2 },
  },
} satisfies Record<string, Outfit>;

// ---------------------------------------------------------------------------------------------
// Geometry builder
// ---------------------------------------------------------------------------------------------

interface Ring {
  c: [number, number, number];
  rx: number;
  rz: number;
  col: number;
  /** Up to three bone influences. */
  b: [number, number, number?];
  w: [number, number, number?];
  /** Super-ellipse exponent: 2 = ellipse, higher = boxier. */
  e?: number;
}

interface TubeOpts {
  axis?: 'x' | 'y' | 'z';
  radial?: number;
  /** Dome height of the end caps as a fraction of the ring radius; -1 = open. */
  cap0?: number;
  cap1?: number;
  weight?: (ring: number, ang: number, r: Ring) => { b: Ring['b']; w: Ring['w'] } | null;
  shade?: (ring: number, ang: number) => number;
  /** Radial scale per vertex. */
  scale?: (ring: number, ang: number) => number;
  disp?: (ring: number, ang: number) => [number, number, number] | null;
  color?: (ring: number, ang: number) => number | null;
}

class MeshBuilder {
  pos: number[] = [];
  col: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  fin: number[] = [];
  idx: number[] = [];
  /** Rings added between each pair the caller gives (smooth silhouettes), and a radial multiplier. */
  sub = 2;
  radialK = 1;
  /** Colour -> finish (0 cloth, 1 leather, 2 metal, 3 skin, 4 glass). */
  finish = new Map<number, number>();
  private tmp = new THREE.Color();

  /** `b` / `w`: up to four bone influences. `rgb` already shaded. */
  private push(x: number, y: number, z: number, r: number, g: number, bl: number, fin: number, b: number[], w: number[]): number {
    const id = this.pos.length / 3;
    this.pos.push(x, y, z);
    this.col.push(r, g, bl);
    this.fin.push(fin);
    let sum = 0;
    for (let i = 0; i < 4; i++) sum += w[i] ?? 0;
    sum = sum || 1;
    this.si.push(b[0] ?? 0, b[1] ?? 0, b[2] ?? 0, b[3] ?? 0);
    this.sw.push((w[0] ?? 0) / sum, (w[1] ?? 0) / sum, (w[2] ?? 0) / sum, (w[3] ?? 0) / sum);
    return id;
  }

  vert(x: number, y: number, z: number, col: number, b: Ring['b'], w: Ring['w'], shade = 1): number {
    this.tmp.set(col);
    return this.push(x, y, z, this.tmp.r * shade, this.tmp.g * shade, this.tmp.b * shade, this.finish.get(col) ?? 0, b as number[], w as number[]);
  }

  /**
   * A closed tube through `rings`. `axis` is the direction the rings are stacked along; ring
   * radii rx / rz lie along the other two axes ('y': x,z   'z': x,y   'x': z,y).
   * Hooks get (ring index, angle): angle 0 = +u axis; for axis 'y' the FRONT (-z) is sin(a) = -1.
   * The rings given are control rings: the surface is a spline through them, so a limb is a
   * curve and not a stack of cones. Colour changes between rings stay crisp edges.
   */
  tube(rings: Ring[], o: TubeOpts = {}) {
    const axis = o.axis ?? 'y';
    const n = rings.length;
    const radial = Math.max(6, Math.round((o.radial ?? 12) * this.radialK));
    const sub = n > 1 ? Math.max(1, this.sub) : 1;
    const cap0 = o.cap0 ?? 0.5;
    const cap1 = o.cap1 ?? 0.5;
    const U: [number, number, number] = axis === 'x' ? [0, 0, 1] : [1, 0, 0];
    const V: [number, number, number] = axis === 'y' ? [0, 0, 1] : [0, 1, 0];
    const A: [number, number, number] = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
    // control data per (ring, angle)
    interface CV { p: number[]; c0: number[]; c1: number[]; f0: number; f1: number; b: number[]; w: number[] }
    const cv: CV[][] = [];
    const rgb = (hex: number, sh: number) => { this.tmp.set(hex); return [this.tmp.r * sh, this.tmp.g * sh, this.tmp.b * sh]; };
    for (let i = 0; i < n; i++) {
      const r = rings[i];
      const e = r.e ?? 2;
      const row: CV[] = [];
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const k = e === 2 ? 1 : Math.pow(Math.pow(Math.abs(ca), e) + Math.pow(Math.abs(sa), e), -1 / e);
        const sc = o.scale ? o.scale(i, a) : 1;
        const u = ca * k * r.rx * sc, v = sa * k * r.rz * sc;
        const sk = o.weight?.(i, a, r);
        const d = o.disp?.(i, a);
        const sh = o.shade ? o.shade(i, a) : 1;
        const hook = o.color?.(i, a) ?? null;
        // the stretch below this ring keeps the colour of the ring above it, up to a crisp edge here
        const above = i > 0 ? rings[i - 1].col : r.col;
        const hexIn = hook ?? above, hexOut = hook ?? r.col;
        row.push({
          p: [r.c[0] + U[0] * u + V[0] * v + (d ? d[0] : 0), r.c[1] + U[1] * u + V[1] * v + (d ? d[1] : 0), r.c[2] + U[2] * u + V[2] * v + (d ? d[2] : 0)],
          c0: rgb(hexIn, sh), c1: rgb(hexOut, sh), f0: this.finish.get(hexIn) ?? 0, f1: this.finish.get(hexOut) ?? 0,
          b: (sk ? sk.b : r.b) as number[], w: (sk ? sk.w : r.w) as number[],
        });
      }
      cv.push(row);
    }
    const mixW = (a: CV, b: CV, t: number): { b: number[]; w: number[] } => {
      if (t <= 0) return a;
      const m = new Map<number, number>();
      const add = (c: CV, k: number) => { let s = 0; for (const x of c.w) s += x ?? 0; s = s || 1; c.b.forEach((bn, q) => { const x = c.w[q] ?? 0; if (bn !== undefined && x > 0) m.set(bn, (m.get(bn) ?? 0) + (x / s) * k); }); };
      add(a, 1 - t); add(b, t);
      const top = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
      return { b: top.map((x) => x[0]), w: top.map((x) => x[1]) };
    };
    const base = this.pos.length / 3;
    const rowStart: number[] = []; // first vertex of each emitted ring
    const tris: number[] = [];
    const emit = (i: number, t: number, edge: 0 | 1) => {
      // ring at control i + t (0 <= t < 1), or exactly at control i with the incoming (0) / outgoing (1) colour
      rowStart.push(this.pos.length / 3);
      const i1 = Math.min(n - 1, i + 1);
      for (let j = 0; j < radial; j++) {
        const a = cv[i][j], b = cv[i1][j];
        let x = a.p[0], y = a.p[1], z = a.p[2];
        if (t > 0) {
          // chord-length Catmull-Rom between a and b
          const pa = cv[Math.max(0, i - 1)][j].p, pb = cv[Math.min(n - 1, i1 + 1)][j].p;
          const d0 = Math.hypot(a.p[0] - pa[0], a.p[1] - pa[1], a.p[2] - pa[2]);
          const d1 = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
          const d2 = Math.hypot(pb[0] - b.p[0], pb[1] - b.p[1], pb[2] - b.p[2]);
          const ka = d1 / Math.max(1e-6, d0 + d1), kb = d1 / Math.max(1e-6, d1 + d2);
          const t2 = t * t, t3 = t2 * t;
          const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
          const q = [0, 0, 0];
          for (let c = 0; c < 3; c++) q[c] = h00 * a.p[c] + h10 * (b.p[c] - pa[c]) * ka + h01 * b.p[c] + h11 * (pb[c] - a.p[c]) * kb;
          x = q[0]; y = q[1]; z = q[2];
        }
        // colour along a stretch: from this ring's outgoing colour to the next ring's incoming one
        const ca = edge === 0 && t === 0 ? a.c0 : a.c1, cb = b.c0;
        const sk = mixW(a, b, t);
        this.push(x, y, z, ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t,
          t < 0.5 ? (edge === 0 && t === 0 ? a.f0 : a.f1) : b.f0, sk.b, sk.w);
      }
    };
    const join = () => {
      const r1 = rowStart[rowStart.length - 1], r0 = rowStart[rowStart.length - 2];
      for (let j = 0; j < radial; j++) {
        const j2 = (j + 1) % radial;
        tris.push(r0 + j, r1 + j, r0 + j2, r0 + j2, r1 + j, r1 + j2);
      }
    };
    emit(0, 0, 1);
    for (let i = 0; i < n - 1; i++) {
      for (let s = 1; s < sub; s++) { emit(i, s / sub, 1); join(); }
      emit(i + 1, 0, 0); join();
      // a colour change: the next stretch starts on its own ring, so the edge is not a blend
      if (i + 1 < n - 1 && rings[i + 1].col !== rings[i].col) emit(i + 1, 0, 1);
    }
    const capAt = (start: number, ri: number, dome: number, dir: number) => {
      const r = rings[ri];
      const d = Math.min(r.rx, r.rz) * dome * dir;
      const cvx = this.vert(r.c[0] + A[0] * d, r.c[1] + A[1] * d, r.c[2] + A[2] * d, dir < 0 ? r.col : (ri > 0 ? rings[ri - 1].col : r.col), r.b, r.w);
      for (let j = 0; j < radial; j++) {
        const j2 = (j + 1) % radial;
        if (dir < 0) tris.push(cvx, start + j, start + j2);
        else tris.push(cvx, start + j2, start + j);
      }
    };
    if (cap0 >= 0) capAt(rowStart[0], 0, cap0, -1);
    if (cap1 >= 0) capAt(rowStart[rowStart.length - 1], n - 1, cap1, 1);
    // Make sure the tube faces outward whatever the axis handedness and stacking direction.
    const p = this.pos;
    const ia = tris[0], ib = tris[1], ic = tris[2];
    const ax = p[ib * 3] - p[ia * 3], ay = p[ib * 3 + 1] - p[ia * 3 + 1], az = p[ib * 3 + 2] - p[ia * 3 + 2];
    const bx = p[ic * 3] - p[ia * 3], by = p[ic * 3 + 1] - p[ia * 3 + 1], bz = p[ic * 3 + 2] - p[ia * 3 + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const r0 = rings[0];
    const ox = p[ia * 3] - r0.c[0], oy = p[ia * 3 + 1] - r0.c[1], oz = p[ia * 3 + 2] - r0.c[2];
    const flip = nx * ox + ny * oy + nz * oz < 0;
    for (let i = 0; i < tris.length; i += 3) {
      if (flip) this.idx.push(tris[i], tris[i + 2], tris[i + 1]);
      else this.idx.push(tris[i], tris[i + 1], tris[i + 2]);
    }
    void base;
  }

  /** An ellipsoid blob (pads, pouches, knuckles) bound to one bone. */
  blob(c: [number, number, number], rx: number, ry: number, rz: number, col: number, bone: number, radial = 8, stacks = 5) {
    const rings: Ring[] = [];
    for (let i = 1; i < stacks; i++) {
      const t = i / stacks;
      const a = (t - 0.5) * Math.PI;
      rings.push({ c: [c[0], c[1] + Math.sin(a) * ry, c[2]], rx: Math.cos(a) * rx, rz: Math.cos(a) * rz, col, b: [bone, bone], w: [1, 0] });
    }
    this.tube(rings, { radial, cap0: 1, cap1: 1 });
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setAttribute('aFin', new THREE.Float32BufferAttribute(this.fin, 1));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

function r(
  c: [number, number, number], rx: number, rz: number, col: number, b0: number, b1 = b0, w1 = 0, e?: number,
): Ring {
  return { c, rx, rz, col, b: [b0, b1], w: [1 - w1, w1], e };
}

export function buildHumanoidGeometry(o: Outfit, hero = false): THREE.BufferGeometry {
  const m = new MeshBuilder();
  const C = o.colors;
  // the hero is on screen all game, an arm's length from the lens in every scripted shot
  m.sub = hero ? 3 : 2;
  m.radialK = hero ? 1.34 : 1;
  m.finish.set(C.skin, 3).set(C.leather, 1).set(C.metal, 2).set(0x10161e, 4);
  const k = o.build;
  const DARK = 0x0d0b0c;
  /** Soft cloth folds: a few shallow vertical pleats that shift with height. */
  const folds = (n: number, amt: number) => (ring: number, a: number) => 1 - amt + amt * Math.abs(Math.sin(a * n + ring * 0.9));
  const FRONT = (a: number) => -Math.sin(a); // 1 at the front, -1 at the back

  // ---- torso: pelvis -> waist -> ribs -> shoulders ----
  m.tube([
    r([0, 0.86, 0.005], 0.132 * k, 0.1 * k, C.trousers, B.hips),
    r([0, 0.93, 0.005], 0.156 * k, 0.112 * k, C.tunic, B.hips, B.hips, 0, 2.3),
    r([0, 1.02, 0.004], 0.144 * k, 0.102 * k, C.tunic, B.hips, B.spine, 0.5, 2.3),
    r([0, 1.1, 0], 0.136 * k, 0.098 * k, C.tunic, B.spine, B.spine, 0, 2.2),
    r([0, 1.2, -0.004], 0.154 * k, 0.11 * k, C.tunic, B.spine, B.chest, 0.5, 2.3),
    r([0, 1.3, -0.012], 0.176 * k, 0.124 * k, C.tunic, B.chest, B.chest, 0, 2.3),
    r([0, 1.4, -0.008], 0.182 * k, 0.118 * k, C.tunic, B.chest, B.chest, 0, 2.3),
    r([0, 1.465, 0], 0.146 * k, 0.096 * k, C.tunic, B.chest, B.chest, 0, 2.2),
    r([0, 1.5, 0.004], 0.07, 0.07, C.scarf, B.chest, B.neck, 0.5),
  ], { radial: 20, cap0: 0.4, cap1: 0.2, shade: folds(3, 0.1) });

  // ---- body armour over the tunic ----
  const AR = o.armour;
  if (AR) {
    const scale = AR.kind === 'scale';
    if (scale) m.finish.set(AR.col, 2);
    const g = 1.075;
    m.tube([
      r([0, 1.06, 0.002], 0.139 * k * g, 0.1 * k * g, AR.col, B.spine, B.spine, 0, 2.3),
      r([0, 1.1, 0], 0.136 * k * g, 0.098 * k * g, AR.col, B.spine, B.spine, 0, 2.2),
      r([0, 1.2, -0.004], 0.154 * k * g, 0.11 * k * g, AR.col, B.spine, B.chest, 0.5, 2.3),
      r([0, 1.3, -0.012], 0.176 * k * g, 0.124 * k * g, AR.col, B.chest, B.chest, 0, 2.3),
      r([0, 1.4, -0.008], 0.182 * k * g, 0.118 * k * g, AR.col, B.chest, B.chest, 0, 2.3),
      r([0, 1.452, -0.002], 0.158 * k * g, 0.104 * k * g, AR.col, B.chest, B.chest, 0, 2.2),
    ], {
      radial: 24, cap0: -1, cap1: -1,
      // scale: rows of rounded plates, each row offset by half a plate; a jack: quilting lines
      shade: scale
        ? (ring, a) => 0.62 + 0.38 * Math.pow(Math.abs(Math.sin(a * 9 + ring * 1.5708)), 0.6)
        : (ring, a) => 0.86 + 0.14 * Math.pow(Math.abs(Math.sin(a * 7)), 0.35),
    });
  }

  // ---- belt, buckle, pouches ----
  m.tube([
    r([0, 0.992, 0.004], 0.158 * k, 0.114 * k, C.leather, B.hips, B.spine, 0.35, 2.3),
    r([0, 1.0, 0.004], 0.164 * k, 0.12 * k, C.leather, B.hips, B.spine, 0.4, 2.3),
    r([0, 1.04, 0.004], 0.162 * k, 0.118 * k, C.leather, B.hips, B.spine, 0.5, 2.3),
    r([0, 1.048, 0.004], 0.154 * k, 0.11 * k, C.leather, B.hips, B.spine, 0.5, 2.3),
  ], { radial: 20, cap0: -1, cap1: -1 });
  m.blob([0, 1.02, -0.122 * k], 0.026, 0.028, 0.012, C.metal, B.hips, 8, 4);
  // Sash: a band of scarf cloth under the belt with a knot and tails on the left hip
  m.tube([
    r([0, 0.955, 0.004], 0.162 * k, 0.118 * k, C.scarf, B.hips, B.hips, 0, 2.3),
    r([0, 0.992, 0.004], 0.163 * k, 0.119 * k, C.scarf, B.hips, B.spine, 0.3, 2.3),
  ], { radial: 20, cap0: -1, cap1: -1 });
  m.tube([
    r([-0.15 * k, 0.975, -0.06], 0.03, 0.026, C.scarf, B.hips),
    r([-0.165 * k, 0.88, -0.065], 0.034, 0.016, C.scarf, B.hips, B.thighL, 0.4),
    r([-0.17 * k, 0.74, -0.06], 0.03, 0.01, C.scarf, B.hips, B.thighL, 0.7),
    r([-0.172 * k, 0.66, -0.055], 0.018, 0.006, C.trim, B.thighL),
  ], { radial: 6, cap0: 0.6, cap1: 0.5 });
  m.blob([0.15 * k, 0.955, -0.05], 0.042, 0.056, 0.038, C.leather, B.hips, 8, 5);
  m.blob([-0.135 * k, 0.95, 0.07], 0.038, 0.048, 0.034, C.leather, B.hips, 8, 5);

  // ---- tunic skirt: follows the thighs so it opens with the stride ----
  if (o.skirt > 0) {
    const low = 0.9 - o.skirt;
    const n = 6;
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const y = 0.96 - t * (0.96 - low);
      const flare = 1 + t * 0.3;
      rings.push(r([0, y, 0.004], 0.16 * k * flare, 0.116 * k * flare * (1 + t * 0.14), i === n ? C.trim : C.tunic, B.hips, B.hips, 0, 2.2));
    }
    m.tube(rings, {
      radial: 24, cap0: -1, cap1: -1,
      weight: (_ring, a, ring) => {
        const t = (0.96 - ring.c[1]) / Math.max(0.01, 0.96 - low);
        const wt = Math.min(0.8, t * 1.05);
        const right = Math.max(0, Math.min(1, Math.cos(a) * 1.6 + 0.5));
        return { b: [B.hips, B.thighR, B.thighL], w: [1 - wt, wt * right, wt * (1 - right)] };
      },
      // Hem hangs longer front and back, and ripples.
      disp: (ring, a) => {
        const t = ring / n;
        return [0, -t * t * (0.07 * Math.abs(Math.sin(a)) + 0.012 * Math.sin(a * 7)), 0];
      },
      shade: (ring, a) => (0.8 + 0.2 * Math.abs(Math.sin(a * 5 + ring * 0.5))) * (1 - 0.12 * (ring / n)),
      scale: (ring, a) => 1 + 0.025 * Math.sin(a * 10 + ring) * (ring / n),
    });
  }

  // ---- armour below the belt: a fauld over the skirt (quilted, bone slats or scale) ----
  if (AR) {
    const len = AR.kind === 'scale' ? 0.25 : 0.21, n = 5, top = 0.972, cut = AR.kind !== 'jack';
    const face = AR.kind === 'ribs' ? AR.plate ?? AR.col : AR.col;
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, flare = 1.06 + t * 0.2;
      const col = i === 0 ? AR.col : !cut && i === n ? C.trim : face;
      rings.push(r([0, top - t * len, 0.004], 0.16 * k * flare, 0.116 * k * flare * (1 + t * 0.1), col, B.hips, B.hips, 0, 2.2));
    }
    m.tube(rings, {
      radial: 56, cap0: -1, cap1: -1,
      weight: (_ring, a, ring) => {
        const wt = Math.min(0.7, ((top - ring.c[1]) / len) * 0.9);
        const right = Math.max(0, Math.min(1, Math.cos(a) * 1.6 + 0.5));
        return { b: [B.hips, B.thighR, B.thighL], w: [1 - wt, wt * right, wt * (1 - right)] };
      },
      // slats and scale end in a row of points; a quilted hem hangs straight
      disp: (ring, a) => [0, cut && ring === n ? 0.045 * (1 - Math.abs(Math.sin(a * 7))) : 0, 0],
      // plates: dark seams between the columns, and each row a shade off the last
      shade: cut
        ? (ring, a) => (ring === 0 ? 1 : (0.5 + 0.5 * Math.pow(Math.abs(Math.sin(a * 7)), 0.3)) * (ring % 2 ? 1 : 0.82))
        : (ring, a) => (0.84 + 0.16 * Math.pow(Math.abs(Math.sin(a * 8)), 0.35)) * (ring % 2 ? 1 : 0.92),
    });
  }

  // ---- legs ----
  for (const s of [-1, 1]) {
    const th = s < 0 ? B.thighL : B.thighR;
    const sh = s < 0 ? B.shinL : B.shinR;
    const ft = s < 0 ? B.footL : B.footR;
    const x = s * 0.097;
    m.tube([
      r([x * 0.98, 0.9, 0], 0.088 * k, 0.094 * k, C.trousers, B.hips, th, 0.6),
      r([x, 0.8, 0], 0.086 * k, 0.092 * k, C.trousers, th),
      r([x, 0.66, -0.004], 0.076 * k, 0.082 * k, C.trousers, th),
      r([x * 1.03, 0.54, -0.006], 0.066 * k, 0.07 * k, C.trousers, th, sh, 0.2),
      r([x * 1.03, 0.47, -0.008], 0.06 * k, 0.064 * k, C.trousers, th, sh, 0.5),
      r([x * 1.03, 0.41, 0], 0.062 * k, 0.066 * k, C.trousers, th, sh, 0.8),
      r([x * 1.03, 0.37, 0.006], 0.064 * k, 0.07 * k, C.wraps, sh),
      r([x * 1.03, 0.29, 0.008], 0.06 * k, 0.066 * k, C.wraps, sh),
      r([x * 1.03, 0.2, 0.004], 0.052 * k, 0.056 * k, C.wraps, sh),
      r([x * 1.03, 0.16, 0.002], 0.054, 0.058, C.leather, sh),
      r([x * 1.03, 0.11, 0], 0.05, 0.054, C.leather, sh, ft, 0.3),
      r([x * 1.03, 0.07, 0], 0.048, 0.054, C.leather, sh, ft, 0.6),
    ], {
      radial: 12, cap0: 0.3, cap1: 0.3,
      // wrapped shins: diagonal bands
      shade: (ring, a) => (ring >= 6 && ring <= 8 ? 0.8 + 0.2 * Math.abs(Math.sin(ring * 2.4 + a * 1.5)) : ring <= 5 ? 0.9 + 0.1 * Math.abs(Math.sin(a * 2 + ring)) : 1),
    });
    if (AR && AR.kind !== 'jack') {
      // greave: a plate down the front of the shin, flared over the knee
      const pc = AR.plate ?? AR.col;
      m.tube([
        r([x * 1.03, 0.46, -0.05 * k], 0.03, 0.016, pc, sh),
        r([x * 1.03, 0.41, -0.052 * k], 0.046 * k, 0.026, pc, sh),
        r([x * 1.03, 0.33, -0.046 * k], 0.044 * k, 0.03, pc, sh),
        r([x * 1.03, 0.22, -0.034 * k], 0.036 * k, 0.028, pc, sh),
        r([x * 1.03, 0.17, -0.032], 0.03, 0.024, pc, sh),
      ], { radial: 10, cap0: 0.4, cap1: 0.5 });
    }
    // Boot: heel to toe, with a slightly upturned toe
    m.tube([
      r([x * 1.03, 0.05, 0.075], 0.036, 0.044, C.leather, ft),
      r([x * 1.03, 0.054, 0.03], 0.048, 0.054, C.leather, ft),
      r([x * 1.03, 0.046, -0.06], 0.052, 0.046, C.leather, ft),
      r([x * 1.03, 0.038, -0.14], 0.048, 0.034, C.leather, ft),
      r([x * 1.03, 0.036, -0.2], 0.036, 0.024, C.leather, ft),
      r([x * 1.03, 0.044, -0.225], 0.018, 0.014, C.leather, ft),
    ], { axis: 'z', radial: 10, cap0: 0.6, cap1: 0.7 });
  }

  // ---- arms: loose sleeves to the elbow, wrapped forearms, gloved hands ----
  for (const s of [-1, 1]) {
    const ar = s < 0 ? B.armL : B.armR;
    const fo = s < 0 ? B.foreL : B.foreR;
    const ha = s < 0 ? B.handL : B.handR;
    const x0 = s * 0.2, x1 = s * 0.215, x2 = s * 0.225;
    const fore = o.bracers ? C.leather : C.wraps;
    m.tube([
      r([x0 * 0.92, 1.475, 0], 0.064 * k, 0.07 * k, C.tunic, B.chest, ar, 0.5),
      r([x0, 1.41, 0], 0.066 * k, 0.07 * k, C.tunic, ar),
      r([x1 * 0.98, 1.3, 0], 0.062 * k, 0.066 * k, C.tunic, ar),
      r([x1, 1.22, 0.004], 0.062 * k, 0.066 * k, C.tunic, ar, fo, 0.15),
      r([x1, 1.185, 0.004], 0.058 * k, 0.062 * k, C.trim, ar, fo, 0.3),
      r([x1, 1.18, 0.004], 0.047 * k, 0.05 * k, C.wraps, ar, fo, 0.35),
      r([x1, 1.155, 0.006], 0.045 * k, 0.048 * k, C.wraps, ar, fo, 0.5),
      r([x1, 1.12, 0.004], 0.047 * k, 0.05 * k, fore, ar, fo, 0.8),
      r([x2 * 0.98, 1.05, 0], 0.05 * k, 0.052 * k, fore, fo),
      r([x2, 0.95, 0], 0.04 * k, 0.042 * k, fore, fo),
      r([x2, 0.925, 0], 0.036, 0.038, C.metal, fo),
      r([x2, 0.895, 0], 0.031, 0.034, C.leather, fo, ha, 0.5),
    ], { radial: 12, cap0: 0.5, cap1: 0.2, shade: (ring, a) => (ring <= 3 ? 0.84 + 0.16 * Math.abs(Math.sin(a * 2.5 + ring * 1.1)) : 1) });
    // Hand: a loose gloved fist with a thumb
    m.tube([
      r([x2, 0.892, 0], 0.03, 0.036, C.leather, ha),
      r([x2 * 1.01, 0.855, -0.004], 0.036, 0.042, C.leather, ha),
      r([x2 * 1.01, 0.815, -0.01], 0.034, 0.04, C.leather, ha),
      r([x2 * 1.01, 0.79, -0.014], 0.024, 0.03, C.leather, ha),
    ], { radial: 9, cap0: 0.3, cap1: 0.9 });
    m.blob([x2 * 0.97 - s * 0.022, 0.86, -0.03], 0.013, 0.028, 0.015, C.leather, ha, 6, 4);
    if (o.pauldron === 'both' || (o.pauldron === 'left' && s < 0)) {
      // Shoulder guard: three lames stepping down the arm, each a shallow dome with a rolled rim
      const pc = AR?.plate ?? C.metal;
      const lame = (cx: number, cy: number, rx: number, ry: number, rz: number, bone: number, w: number) => {
        m.tube([
          r([cx + s * 0.012, cy - ry, 0], rx * 1.02, rz * 1.02, C.trim, bone, ar, w),
          r([cx + s * 0.012, cy - ry * 0.8, 0], rx * 1.05, rz * 1.05, C.trim, bone, ar, w),
          r([cx + s * 0.01, cy - ry * 0.62, 0], rx, rz, pc, bone, ar, w),
          r([cx + s * 0.004, cy - ry * 0.1, 0], rx * 0.95, rz * 0.96, pc, bone, ar, w),
          r([cx - s * 0.004, cy + ry * 0.45, 0], rx * 0.78, rz * 0.82, pc, bone, ar, w),
          r([cx - s * 0.012, cy + ry * 0.85, 0], rx * 0.46, rz * 0.5, pc, bone, ar, w),
        ], { radial: 14, cap0: 0.05, cap1: 0.3 });
      };
      lame(x0 * 1.27, 1.352, 0.062 * k, 0.04, 0.08 * k, ar, 1);
      lame(x0 * 1.2, 1.408, 0.074 * k, 0.044, 0.09 * k, ar, 1);
      lame(x0 * 1.04, 1.468, 0.09 * k, 0.05, 0.1 * k, B.chest, 0.6);
    }
    if (AR && AR.kind !== 'jack') {
      // a plate down the outside of the forearm
      const pc = AR.plate ?? AR.col;
      m.tube([
        r([x1 + s * 0.03, 1.118, 0.002], 0.026, 0.04 * k, pc, fo),
        r([x2 * 0.98 + s * 0.034, 1.07, 0], 0.03, 0.048 * k, pc, fo),
        r([x2 + s * 0.026, 0.985, 0], 0.026, 0.042 * k, pc, fo),
        r([x2 + s * 0.02, 0.945, 0], 0.022, 0.036 * k, pc, fo),
      ], { radial: 10, cap0: 0.5, cap1: 0.5 });
    }
  }

  // ---- neck scarf: a thick, twisted wrap that hides the neck joint ----
  m.tube([
    r([0, 1.44, 0.012], 0.112, 0.1, C.scarf, B.chest),
    r([0, 1.475, 0.01], 0.132, 0.118, C.scarf, B.chest),
    r([0, 1.515, 0.006], 0.13, 0.118, C.scarf, B.chest, B.neck, 0.5),
    r([0, 1.555, 0.004], 0.116, 0.108, C.scarf, B.neck, B.head, 0.3),
    r([0, 1.59, 0], 0.094, 0.094, C.scarf, B.neck, B.head, 0.6),
  ], {
    radial: 18, cap0: 0.2, cap1: 0.1,
    shade: (ring, a) => 0.78 + 0.22 * Math.abs(Math.sin(a * 2 + ring * 1.4)),
    scale: (ring, a) => 1 + 0.05 * Math.sin(a * 2 + ring * 1.4),
  });

  // ---- head: veiled, with only a band across the eyes showing ----
  const hy = 1.585;
  // Under a hood the veil is a darker cloth, so the face reads as shadow with the eyes catching light.
  const dim = (c: number, f: number) => (((c >> 16) * f) << 16) | ((((c >> 8) & 255) * f) << 8) | ((c & 255) * f);
  const veil = o.veil ? (o.head === 'hood' ? dim(C.head, 0.42) : C.head) : C.skin;
  const eyeBand = (ring: number, a: number): number | null => {
    // rings 3..4 are the eye band; only the front arc is open
    if ((ring === 3 || ring === 4) && FRONT(a) > 0.35) return o.goggles ? DARK : C.skin;
    return null;
  };
  m.tube([
    r([0, hy, -0.004], 0.062, 0.068, veil, B.head),
    r([0, hy + 0.04, -0.014], 0.082, 0.096, veil, B.head),
    r([0, hy + 0.09, -0.016], 0.09, 0.106, veil, B.head),
    r([0, hy + 0.122, -0.014], 0.092, 0.108, veil, B.head),
    r([0, hy + 0.158, -0.01], 0.093, 0.108, veil, B.head),
    r([0, hy + 0.19, -0.004], 0.092, 0.106, C.head, B.head),
    r([0, hy + 0.235, 0.002], 0.078, 0.09, C.head, B.head),
    r([0, hy + 0.262, 0.004], 0.05, 0.058, C.head, B.head),
  ], {
    radial: 20, cap0: 0.3, cap1: 0.7, color: eyeBand,
    // the eye band sits a little recessed; the veil bulges over nose and chin
    scale: (ring, a) => ((ring === 3 || ring === 4) && FRONT(a) > 0.35 ? 0.955 : ring === 2 && FRONT(a) > 0.6 ? 1.03 : 1),
    shade: (ring, a) => (ring <= 2 ? 0.85 + 0.15 * Math.abs(Math.sin(a * 1.5 + ring * 2.0)) : 1),
  });
  if (o.goggles) {
    // Two brass-rimmed lenses, close-set, flush in the eye band
    for (const s of [-1, 1]) {
      m.tube([
        r([s * 0.04, hy + 0.14, -0.086], 0.037, 0.022, C.leather, B.head),
        r([s * 0.04, hy + 0.14, -0.106], 0.037, 0.022, C.leather, B.head),
        r([s * 0.04, hy + 0.14, -0.109], 0.034, 0.019, C.metal, B.head),
        r([s * 0.04, hy + 0.14, -0.109], 0.031, 0.016, 0x10161e, B.head),
      ], { axis: 'z', radial: 12, cap0: -1, cap1: 0.35 });
    }
  } else {
    for (const s of [-1, 1]) m.blob([s * 0.034, hy + 0.142, -0.097], 0.014, 0.007, 0.008, DARK, B.head, 6, 3);
    m.blob([0, hy + 0.118, -0.112], 0.012, 0.022, 0.012, veil, B.head, 6, 4);
  }

  if (o.head === 'wrap' || o.head === 'turban') {
    const big = o.head === 'turban' ? 1.2 : 1.05;
    m.tube([
      r([0, hy + 0.168, 0.002], 0.1 * big, 0.114 * big, C.head, B.head),
      r([0, hy + 0.2, 0.006], 0.11 * big, 0.124 * big, C.head, B.head),
      r([0, hy + 0.245, 0.01], 0.1 * big, 0.112 * big, C.head, B.head),
      r([0, hy + 0.285, 0.012], 0.07 * big, 0.08 * big, C.head, B.head),
      r([0, hy + 0.305, 0.014], 0.03 * big, 0.036 * big, C.head, B.head),
    ], {
      radial: 20, cap0: 0.2, cap1: 0.8,
      shade: (ring, a) => 0.78 + 0.22 * Math.abs(Math.sin(a * 1.5 + ring * 1.9)),
      scale: (ring, a) => 1 + 0.04 * Math.sin(a * 1.5 + ring * 1.9),
    });
    // Cloth falling down the back of the neck
    m.tube([
      r([0, hy + 0.18, 0.08], 0.09, 0.05, C.head, B.head),
      r([0, hy + 0.07, 0.098], 0.104, 0.044, C.head, B.head, B.neck, 0.3),
      r([0, hy - 0.04, 0.108], 0.112, 0.034, C.head, B.neck, B.chest, 0.5),
      r([0, hy - 0.14, 0.126], 0.1, 0.022, C.head, B.chest),
    ], { radial: 12, cap0: 0.5, cap1: 0.8, shade: folds(3, 0.16) });
  } else if (o.head === 'hood') {
    // A deep cowl: the front arc is pushed back and dark, so the face sits in shadow.
    const open = (a: number) => Math.max(0, (FRONT(a) - 0.25) / 0.75);
    m.tube([
      r([0, hy - 0.1, 0.03], 0.15, 0.13, C.head, B.chest, B.neck, 0.5),
      r([0, hy - 0.02, 0.03], 0.128, 0.13, C.head, B.neck, B.head, 0.6),
      r([0, hy + 0.07, 0.026], 0.126, 0.142, C.head, B.head),
      r([0, hy + 0.16, 0.024], 0.128, 0.15, C.head, B.head),
      r([0, hy + 0.222, 0.03], 0.118, 0.142, C.head, B.head),
      r([0, hy + 0.262, 0.044], 0.088, 0.112, C.head, B.head),
      r([0, hy + 0.284, 0.07], 0.04, 0.058, C.head, B.head),
    ], {
      radial: 22, cap0: -1, cap1: 0.8,
      disp: (ring, a) => (ring >= 1 && ring <= 4 ? [0, 0, open(a) * open(a) * 0.075] : null),
      color: (ring, a) => (ring >= 1 && ring <= 4 && open(a) > 0.5 ? DARK : null),
      shade: (ring, a) => (0.8 + 0.2 * Math.abs(Math.sin(a * 2 + ring * 0.8))) * (1 - 0.5 * open(a)),
    });
  } else {
    // Helm: a low domed cap with a brow rim, crest spike and leather neck guard
    m.tube([
      r([0, hy + 0.15, 0.002], 0.108, 0.122, C.metal, B.head),
      r([0, hy + 0.165, 0.002], 0.104, 0.118, C.metal, B.head),
      r([0, hy + 0.21, 0.004], 0.104, 0.116, C.metal, B.head),
      r([0, hy + 0.262, 0.006], 0.082, 0.094, C.metal, B.head),
      r([0, hy + 0.296, 0.008], 0.036, 0.042, C.metal, B.head),
      r([0, hy + 0.36, 0.01], 0.008, 0.008, C.metal, B.head),
    ], { radial: 20, cap0: 0.1, cap1: 1 });
    // Face plate: a narrow nasal bar
    m.tube([
      r([0, hy + 0.17, -0.115], 0.016, 0.008, C.metal, B.head),
      r([0, hy + 0.06, -0.118], 0.012, 0.008, C.metal, B.head),
    ], { radial: 6, cap0: 0.5, cap1: 0.5 });
    m.tube([
      r([0, hy + 0.14, 0.064], 0.106, 0.07, C.leather, B.head),
      r([0, hy + 0.02, 0.084], 0.118, 0.05, C.leather, B.head, B.neck, 0.4),
      r([0, hy - 0.06, 0.1], 0.124, 0.034, C.leather, B.neck, B.chest, 0.5),
    ], { radial: 12, cap0: 0.5, cap1: 0.5, shade: folds(4, 0.2) });
  }

  // ---- shoulder mantle (skinned short cape): drapes from the neck over the shoulders ----
  if (o.mantle) {
    const n = 5;
    const ys = [1.5, 1.475, 1.43, 1.36, 1.28, 1.2];
    const rx = [0.13, 0.19, 0.238, 0.262, 0.272, 0.28];
    const rz = [0.11, 0.132, 0.156, 0.172, 0.182, 0.19];
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) rings.push(r([0, ys[i], 0.006 + i * 0.002], rx[i] * k, rz[i] * k, i === n ? C.trim : C.cloak, B.chest));
    m.tube(rings, {
      radial: 24, cap0: -1, cap1: -1,
      weight: (ring, a) => {
        const t = ring / n;
        const side = Math.cos(a);
        const arm = Math.max(0, Math.abs(side) - 0.4) * 1.3 * t;
        return { b: [B.chest, side > 0 ? B.armR : B.armL, B.spine], w: [1 - arm - t * 0.2, arm, t * 0.2] };
      },
      // pointed front and back, like a poncho
      disp: (ring, a) => {
        const t = ring / n;
        return [0, -t * t * (0.16 * Math.pow(Math.abs(Math.sin(a)), 3) + 0.008 * Math.sin(a * 5)), 0];
      },
      shade: (ring, a) => (0.76 + 0.24 * Math.abs(Math.sin(a * 4 + ring * 0.7))) * (1 - 0.1 * (ring / n)),
      scale: (ring, a) => 1 + 0.03 * Math.sin(a * 8 + ring * 0.7) * (ring / n),
    });
  }

  // ---- pack: bedroll and satchel on the lower back ----
  if (o.pack) {
    m.tube([
      r([-0.175, 1.13, 0.14], 0.05, 0.05, C.wraps, B.spine),
      r([-0.16, 1.13, 0.142], 0.066, 0.066, C.wraps, B.spine),
      r([-0.1, 1.13, 0.144], 0.068, 0.068, C.wraps, B.spine),
      r([-0.095, 1.13, 0.144], 0.073, 0.073, C.leather, B.spine),
      r([-0.08, 1.13, 0.144], 0.073, 0.073, C.leather, B.spine),
      r([-0.075, 1.13, 0.144], 0.068, 0.068, C.wraps, B.spine),
      r([0.075, 1.13, 0.144], 0.068, 0.068, C.wraps, B.spine),
      r([0.08, 1.13, 0.144], 0.073, 0.073, C.leather, B.spine),
      r([0.095, 1.13, 0.144], 0.073, 0.073, C.leather, B.spine),
      r([0.1, 1.13, 0.144], 0.068, 0.068, C.wraps, B.spine),
      r([0.16, 1.13, 0.142], 0.066, 0.066, C.wraps, B.spine),
      r([0.175, 1.13, 0.14], 0.05, 0.05, C.wraps, B.spine),
    ], { axis: 'x', radial: 12, cap0: 0.3, cap1: 0.3 });
    m.tube([
      r([0, 1.19, 0.128], 0.104, 0.05, C.leather, B.chest, B.spine, 0.5, 3),
      r([0, 1.24, 0.134], 0.118, 0.06, C.leather, B.chest, B.spine, 0.3, 3),
      r([0, 1.36, 0.134], 0.114, 0.058, C.leather, B.chest, B.chest, 0, 3),
      r([0, 1.4, 0.128], 0.09, 0.04, C.leather, B.chest, B.chest, 0, 3),
    ], { radial: 12, cap0: 0.3, cap1: 0.6 });
    m.blob([0, 1.33, 0.196], 0.022, 0.026, 0.01, C.metal, B.chest, 6, 4);
    // Cross strap
    m.tube([
      r([0.16, 1.45, -0.02], 0.02, 0.02, C.leather, B.chest),
      r([0.07, 1.35, -0.124], 0.024, 0.01, C.leather, B.chest),
      r([-0.06, 1.2, -0.114], 0.024, 0.01, C.leather, B.chest, B.spine, 0.5),
      r([-0.15, 1.08, -0.04], 0.02, 0.02, C.leather, B.spine),
    ], { radial: 6, cap0: 0.3, cap1: 0.3 });
  }
  return m.build();
}

// ---------------------------------------------------------------------------------------------
// Skeleton + mesh
// ---------------------------------------------------------------------------------------------

export interface HumanoidBody {
  /** Add this to the scene (or to an actor root). Its origin is the feet. */
  group: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bones: Record<BoneId, THREE.Bone>;
  material: THREE.MeshStandardMaterial;
  outfit: Outfit;
  dispose(): void;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();

/** Woven-cloth detail in rest space, so it sticks to the body as it bends. */
export function fabric<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vFin;\nattribute float aFin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvFin = aFin;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vFin;\nuniform sampler2D uNoiseTex;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        // what this is made of: 0 cloth, 1 leather, 2 metal, 3 skin, 4 glass
        float fCloth = 1.0 - smoothstep(0.3, 0.7, vFin);
        float fLeather = smoothstep(0.3, 0.7, vFin) * (1.0 - smoothstep(1.3, 1.7, vFin));
        float fMetal = smoothstep(1.3, 1.7, vFin) * (1.0 - smoothstep(2.3, 2.7, vFin));
        float fSkin = smoothstep(2.3, 2.7, vFin) * (1.0 - smoothstep(3.3, 3.7, vFin));
        float fGlass = smoothstep(3.3, 3.7, vFin);
        vec2 fUv = vec2(vRest.x + vRest.z * 0.6, vRest.y);
        vec4 fbA = texture2D(uNoiseTex, vRest.xy * 2.3 + vRest.z * 1.7);
        vec4 fbS = texture2D(uNoiseTex, fUv * vec2(13.0, 1.1));  // slubs: long along the warp
        vec4 fbT = texture2D(uNoiseTex, fUv * vec2(1.4, 19.0));  // weft streaks
        vec4 fbG = texture2D(uNoiseTex, fUv * 46.0);             // grain
        // threads, shown only while a thread is wider than a pixel
        vec2 fTh = fUv * 2300.0;
        float fThK = 1.0 - smoothstep(0.5, 1.6, max(fwidth(fTh.x), fwidth(fTh.y)));
        float weave = sin(fTh.x) * sin(fTh.y) * fThK;
        // cloth: sun-bleach in broad patches, slubs and thread in fine ones
        diffuseColor.rgb *= 1.0 + fCloth * (-0.07 + 0.07 * fbA.r + 0.13 * (fbS.g - 0.5) + 0.1 * (fbT.b - 0.5) + 0.045 * weave);
        // leather: scuffed pale along its grain, dark in the creases
        diffuseColor.rgb *= 1.0 + fLeather * (0.16 * (fbG.r - 0.5) + 0.2 * (fbS.b - 0.5));
        diffuseColor.rgb *= 1.0 + fSkin * 0.1 * (fbG.g - 0.5);
        diffuseColor.rgb *= 1.0 + fMetal * 0.16 * (fbG.b - 0.5);
        // dust gathers low: boots and hems take on the colour of the sand
        float dusty = (1.0 - smoothstep(0.0, 0.42, vRest.y)) * (0.42 + 0.2 * fbS.r) * (1.0 - fMetal);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.4, 0.25), dusty * 0.5);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        normal = normalize(normal
          + fCloth * (vec3(fbS.r - 0.5, 0.0, fbS.a - 0.5) * 0.16 + vec3(cos(fTh.x) * sin(fTh.y), sin(fTh.x) * cos(fTh.y), 0.0) * 0.13 * fThK)
          + (fLeather + fSkin * 0.4) * (vec3(fbG.r, fbG.g, fbG.a) - 0.5) * 0.14
          + fMetal * (vec3(fbG.g, fbG.b, fbG.a) - 0.5) * 0.1);
        roughnessFactor = mix(roughnessFactor, 0.5, fLeather);
        roughnessFactor = mix(roughnessFactor, 0.62, fSkin);
        roughnessFactor = mix(roughnessFactor, 0.3, fMetal);
        roughnessFactor = mix(roughnessFactor, 0.12, fGlass);
        metalnessFactor = mix(metalnessFactor, 0.9, fMetal);
        {
          // metal and glass show the sky: a horizon band, blue above, sand below
          vec3 fRv = reflect(-normalize(vViewPosition), normal);
          vec3 fRw = normalize((vec4(fRv, 0.0) * viewMatrix).xyz);
          vec3 fEnv = fRw.y > 0.0 ? mix(uSkyHorizon * 1.25, uSkyZenith, pow(fRw.y, 0.45)) : mix(uSkyHorizon * 1.25, uAmbGround * 1.6, min(1.0, -fRw.y * 3.0));
          totalEmissiveRadiance += (diffuseColor.rgb * fMetal * 0.8 + vec3(0.25) * fGlass) * fEnv * (1.0 - 0.85 * uUnderground);
        }`,
      );
  };
  return mat;
}

export function makeClothMaterial(rim = 0.2): THREE.MeshStandardMaterial {
  const key = `cloth:${rim}`;
  let mat = matCache.get(key);
  if (!mat) {
    mat = atmo(fabric(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 })), { rim });
    matCache.set(key, mat);
  }
  return mat;
}

/** The skinned body mesh for an outfit (cached): every outfit shares the one skeleton, so a body can change clothes. */
export function humanoidGeometry(outfit: Outfit, hero = false): THREE.BufferGeometry {
  const key = JSON.stringify(outfit) + (hero ? ':hero' : '');
  let geo = geoCache.get(key);
  if (!geo) {
    geo = buildHumanoidGeometry(outfit, hero);
    geoCache.set(key, geo);
  }
  return geo;
}

/** What the hero wears for each garb tier (1-5): the same wanderer, better dressed. */
export function heroOutfit(tier: number): Outfit {
  const w = OUTFITS.wanderer;
  switch (tier) {
    case 2: // Saltcutter's Layers: salt-pale felt over the tunic, a longer hem
      return { ...w, skirt: 0.44, armour: { kind: 'jack', col: 0xcbbf9f }, colors: { ...w.colors, tunic: 0xc4b89c, wraps: 0xb09c78 } };
    case 3: // Bonepicker Harness: Singer-rib plates on a leather jack, one bone shoulder
      return { ...w, pauldron: 'left', armour: { kind: 'ribs', col: 0x5a3c28, plate: 0xcbbd9a }, colors: { ...w.colors, tunic: 0xa8987a, wraps: 0x8a7658 } };
    case 4: // Banner-Breaker's Mail: steel scale, both shoulders plated
      return { ...w, pauldron: 'both', skirt: 0.4, armour: { kind: 'scale', col: 0x7d7b78 }, colors: { ...w.colors, tunic: 0x8c7f68, trousers: 0x322c28, metal: 0xa7a39c } };
    case 5: // Signal-Keeper's Mantle: keeper's ivory, gold at the shoulders, a hem the colour of the signal
      return { ...w, pauldron: 'both', skirt: 0.52, armour: { kind: 'jack', col: 0xece4cf }, colors: { ...w.colors, tunic: 0xe6dec8, trim: 0x52c8b4, wraps: 0xd8cdb0, metal: 0xe6bd58 } };
    default:
      return w;
  }
}

export function buildHumanoid(outfit: Outfit, opts: { unique?: boolean; hero?: boolean } = {}): HumanoidBody {
  const key = JSON.stringify(outfit) + (opts.hero ? ':hero' : '');
  let geo = geoCache.get(key);
  if (!geo) {
    geo = buildHumanoidGeometry(outfit, !!opts.hero);
    geoCache.set(key, geo);
  }
  const material = opts.unique
    ? atmo(fabric(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 })), { rim: 0.2 })
    : makeClothMaterial();

  const bones = {} as Record<BoneId, THREE.Bone>;
  for (const name of BONE_NAMES) {
    const b = new THREE.Bone();
    b.name = name;
    b.rotation.order = 'YXZ';
    bones[name] = b;
  }
  for (const name of BONE_NAMES) {
    const p = PARENT[name];
    const rp = p ? REST[p] : [0, 0, 0];
    bones[name].position.set(REST[name][0] - rp[0], REST[name][1] - rp[1], REST[name][2] - rp[2]);
    if (p) bones[p].add(bones[name]);
  }
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.add(bones.root);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(BONE_NAMES.map((n) => bones[n])));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  boundRig(mesh);
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group, mesh, bones, material, outfit,
    dispose() {
      mesh.skeleton.dispose();
      if (opts.unique) material.dispose();
    },
  };
}

export function restOf(bone: BoneId): [number, number, number] {
  return REST[bone];
}
