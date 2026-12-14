// Procedural humanoid: one skinned mesh built from elliptical tubes around a small skeleton.
// The player, townsfolk, drovers and raiders are all this body with different outfits.
//
// Model space: feet at the origin, faces -z, +x is the body's right, y up.
// At rest every bone is axis-aligned, so on any bone:
//   rotation.x > 0 swings what hangs below it FORWARD (legs, arms) / tips what stands on it BACK
//   rotation.y > 0 turns left, rotation.z > 0 rolls toward the body's left.

import * as THREE from 'three';

export const B = {
  root: 0, hips: 1, spine: 2, chest: 3, neck: 4, head: 5,
  armL: 6, foreL: 7, handL: 8, armR: 9, foreR: 10, handR: 11,
  thighL: 12, shinL: 13, footL: 14, thighR: 15, shinR: 16, footR: 17,
  jaw: 18, lidL: 19, lidR: 20, irisL: 21, irisR: 22, browL: 23, browR: 24,
  dropL: 25, dropR: 26, lockL: 27, lockR: 28,
  knuckleL: 29, middleL: 30, tipL: 31, thumbL: 32,
  knuckleR: 33, middleR: 34, tipR: 35, thumbR: 36,
} as const;
export type BoneId = keyof typeof B;
export const BONE_NAMES = Object.keys(B) as BoneId[];

/** Rest joint positions in model space (metres) for a 1.8 m figure. */
export const REST: Record<BoneId, [number, number, number]> = {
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
  jaw: [0, 1.638, -0.003],
  lidL: [-0.033, 1.664, -0.091], lidR: [0.033, 1.664, -0.091],
  irisL: [-0.033, 1.664, -0.091], irisR: [0.033, 1.664, -0.091],
  browL: [-0.034, 1.687, -0.09], browR: [0.034, 1.687, -0.09],
  dropL: [-0.077, 1.629, -0.011], dropR: [0.077, 1.629, -0.011],
  lockL: [-0.065, 1.699, -0.05], lockR: [0.065, 1.699, -0.05],
  knuckleL: [-.249,.824,-.014], middleL: [-.249,.792,-.014],
  tipL: [-.249,.768,-.014], thumbL: [-.22,.869,-.041],
  knuckleR: [.249,.824,-.014], middleR: [.249,.792,-.014],
  tipR: [.249,.768,-.014], thumbR: [.22,.869,-.041],
};
export const PARENT: Record<BoneId, BoneId | null> = {
  root: null, hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
  jaw: 'head', lidL: 'head', lidR: 'head', irisL: 'lidL', irisR: 'lidR',
  browL: 'head', browR: 'head', dropL: 'head', dropR: 'head', lockL: 'head', lockR: 'head',
  knuckleL: 'handL', middleL: 'knuckleL', tipL: 'middleL', thumbL: 'handL',
  knuckleR: 'handR', middleR: 'knuckleR', tipR: 'middleR', thumbR: 'handR',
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

export type Headwear = 'watch-cap' | 'knot-wrap' | 'veil-band' | 'forge-band' | 'lens-wrap' | 'archive-roll' | 'road-hood' |
  'roost-wrap' | 'salt-wrap' | 'banner-cap' | 'pilgrim-wrap';

/** Rest-space fitting for a named resident. The eye and jaw pivots stay on the shared rig. */
export interface FaceFit {
  jaw: number;
  cheeks: number;
  nose: number;
  mouth: number;
  brow: number;
  eyes: number;
  weathering: number;
  hair: number;
  iris: number;
  beard?: 'trimmed' | 'stubble';
  jewelry?: 'left' | 'right' | 'both';
  scar?: -1 | 1;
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
  resident?: { face: FaceFit; headwear: Headwear };
  /** The rider at Red Gate has a fitted face and his own ceremonial kit. */
  captain?: FaceFit;
}

export interface Ring {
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

export interface TubeOpts {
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

export class MeshBuilder {
  pos: number[] = [];
  col: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  fin: number[] = [];
  idx: number[] = [];
  // The tailor supplies rows on the same skin for the distant street.
  // Preserve every intervening part, including the hands and the shoe lasts.
  street?: number[];
  private copied = 0;

  /** Copy up to a fitted panel, then resume after its full-resolution faces. */
  copyUncut(end: number) {
    if (!this.street) return;
    while (this.copied < end) this.street.push(this.idx[this.copied++]);
    this.copied = this.idx.length;
  }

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
    // The cap height follows the missing arc instead of the horizontal radius.
    const dome = ry * (1 - Math.cos(Math.PI / stacks)) / (Math.min(rx, rz) * Math.sin(Math.PI / stacks));
    this.tube(rings, { radial, cap0: dome, cap1: dome });
  }

  // A row can taper down to a point. Its last triangle has zero area,
  // yet a distant skin can pick any one of those coincident stitches as
  // the tip of a real triangle. Share the nearest connected normal, never
  // one from a separate layer of the coat or the other side of a lid.
  private finishTips(g: THREE.BufferGeometry): void {
    const n = g.getAttribute('normal').array, p = g.getAttribute('position').array;
    const links = new Map<number, number>();
    for (let i = 0; i < n.length; i += 3)
      if (n[i] === 0 && n[i+1] === 0 && n[i+2] === 0) links.set(i,-1);
    if (!links.size) return;
    const distance = (a:number,b:number) =>
      (p[a]-p[b])**2 + (p[a+1]-p[b+1])**2 + (p[a+2]-p[b+2])**2;
    const indices = g.index!.array;
    while (links.size) {
      for (let i=0; i<indices.length; i++) {
        const a = 3*indices[i];
        if (n[a] || n[a+1] || n[a+2]) continue;
        const base = i-i%3;
        let nearest = links.get(a)!;
        for (let j=base; j<base+3; j++) {
          const b = 3*indices[j];
          if (!links.has(b) && (nearest < 0 || distance(a,b) < distance(a,nearest))) nearest=b;
        }
        links.set(a,nearest);
      }
      const size = links.size;
      for (const [a,b] of links) if (b>=0) {
        n[a]=n[b]; n[a+1]=n[b+1]; n[a+2]=n[b+2];
        links.delete(a);
      }
      if (links.size===size) break; // An entirely unused or collapsed panel.
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setAttribute('aFin', new THREE.Float32BufferAttribute(this.fin, 1));
    g.setIndex(this.idx);
    if (this.street) {
      this.copyUncut(this.idx.length);
      g.userData.street = this.fin.length < 65536 ? new Uint16Array(this.street) : new Uint32Array(this.street);
    }
    g.computeVertexNormals();
    this.finishTips(g);
    return g;
  }
}

export function r(
  c: [number, number, number], rx: number, rz: number, col: number, b0: number, b1 = b0, w1 = 0, e?: number,
): Ring {
  return { c, rx, rz, col, b: [b0, b1], w: [1 - w1, w1], e };
}
