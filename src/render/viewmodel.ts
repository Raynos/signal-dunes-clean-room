// The first-person viewmodel: what the player sees a forearm's length from the eye. The weapons
// in humans.ts are built to be read at ten metres (flat-shaded, a few dozen boxes); these are
// smooth sweeps with three finishes (cloth and skin, polished wood and horn, metal) and hands
// that actually wrap what they hold.
// Hold space: grip at the origin, muzzle / arrow along -z, +y up (the bow: stave along z, the
// string and the archer toward -y).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from '../core/g';
import { atmo } from './atmosphere';

type V = [number, number, number];
const MATTE = 0, GLOSS = 1, METAL = 2;
const DEG = Math.PI / 180;

const LOCK = 0x7d828c;
const WALNUT = 0x5d3822, WALNUT_DK = 0x3f2416, BRASS = 0xe0b25c, STEEL = 0xb4b9c2, BLUED = 0x50535f, IRON = 0x2a2b30;
const BONE = 0xe6dcc4, RED = 0x9a2a1e, LACQUER = 0x8a2c1e, HORN = 0x3a2a1e, HORN_LT = 0x7a5630, LEATHER = 0x3a2618, GOLD = 0xd2a64e;
const WRAP = 0xcdbb94, WRAP_DK = 0xb5a27a, SKIN = 0xb8835c, INDIGO = 0x24336e, INDIGO_DK = 0x1b2754, STRING = 0xe8dcc0;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

function paint(g: THREE.BufferGeometry, color: number) {
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

interface SweepOpts { tint?: (i: number, a: number, base: number) => number; flat?: boolean; phase?: number; capA?: boolean; capB?: boolean }

/**
 * Sweep an ellipse along a path. Each point is [x, y, z, rx, ry, color]: ry is the half-size
 * along `up`, rx across it. Two points in the same place make a step.
 */
function sweep(pts: number[][], sides: number, up: V, o: SweepOpts = {}): THREE.BufferGeometry {
  const n = pts.length, ring = sides + 1;
  const P: number[] = [], N: number[] = [], C: number[] = [], T: number[] = [];
  const t = new THREE.Vector3(), nn = new THREE.Vector3(), b = new THREE.Vector3(), u = new THREE.Vector3(up[0], up[1], up[2]), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    let a = i, c = i;
    while (a > 0) { a--; if (Math.hypot(pts[a][0] - p[0], pts[a][1] - p[1], pts[a][2] - p[2]) > 1e-5) break; }
    while (c < n - 1) { c++; if (Math.hypot(pts[c][0] - p[0], pts[c][1] - p[1], pts[c][2] - p[2]) > 1e-5) break; }
    const pa = pts[a], pc = pts[c];
    t.set(pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]);
    const len = t.length() || 1;
    t.divideScalar(len);
    const slope = ((pc[3] + pc[4]) - (pa[3] + pa[4])) * 0.5 / len;
    nn.copy(u).addScaledVector(t, -u.dot(t)).normalize();
    b.crossVectors(t, nn);
    T.push(t.x, t.y, t.z);
    const rx = Math.max(p[3], 1e-5), ry = Math.max(p[4], 1e-5), rm = (rx + ry) / 2;
    for (let j = 0; j < ring; j++) {
      const ang = (j / sides) * Math.PI * 2 + (o.phase ?? 0), ca = Math.cos(ang), sa = Math.sin(ang);
      P.push(p[0] + nn.x * ca * ry + b.x * sa * rx, p[1] + nn.y * ca * ry + b.y * sa * rx, p[2] + nn.z * ca * ry + b.z * sa * rx);
      v.set(0, 0, 0).addScaledVector(nn, (ca / ry) * rm).addScaledVector(b, (sa / rx) * rm).addScaledVector(t, -slope).normalize();
      N.push(v.x, v.y, v.z);
      _c.set(o.tint ? o.tint(i, ang, p[5]) : p[5]);
      C.push(_c.r, _c.g, _c.b);
    }
  }
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const vert = (k: number) => { pos.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); nor.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); col.push(C[k * 3], C[k * 3 + 1], C[k * 3 + 2]); };
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const v00 = i * ring + j, v01 = v00 + 1, v10 = v00 + ring, v11 = v10 + 1;
    vert(v00); vert(v01); vert(v11);
    vert(v00); vert(v11); vert(v10);
  }
  const cap = (i: number, sign: number) => {
    const p = pts[i];
    _c.set(p[5]);
    const centre = () => { pos.push(p[0], p[1], p[2]); nor.push(T[i * 3] * sign, T[i * 3 + 1] * sign, T[i * 3 + 2] * sign); col.push(_c.r, _c.g, _c.b); };
    const rim = (k: number) => { pos.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); nor.push(T[i * 3] * sign, T[i * 3 + 1] * sign, T[i * 3 + 2] * sign); col.push(C[k * 3], C[k * 3 + 1], C[k * 3 + 2]); };
    for (let j = 0; j < sides; j++) {
      const k = i * ring + j;
      centre();
      if (sign > 0) { rim(k); rim(k + 1); } else { rim(k + 1); rim(k); }
    }
  };
  if (o.capA !== false) cap(0, -1);
  if (o.capB !== false) cap(n - 1, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (o.flat) g.computeVertexNormals();
  return g;
}

/** Points of a round or oval section along z: [z, rx, ry?, color] at height y. */
function alongZ(rows: number[][], y = 0, x = 0): number[][] {
  return rows.map((r) => (r.length > 3 ? [x, y, r[0], r[1], r[2], r[3]] : [x, y, r[0], r[1], r[1], r[2]]));
}

class Kit {
  b: THREE.BufferGeometry[][] = [[], [], []];
  /** A geometry with its own normals; `color` paints it unless it brought its own colours. */
  put(geo: THREE.BufferGeometry, mat: number, color?: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g.attributes.uv) g.deleteAttribute('uv');
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    if (color !== undefined) paint(g, color);
    this.b[mat].push(g);
    return this;
  }
  /** A capsule from a to b. */
  seg(a: V, b: V, r: number, mat: number, color: number, radial = 9): this {
    const va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
    const d = vb.clone().sub(va), len = d.length();
    const g = new THREE.CapsuleGeometry(r, len, 4, radial).toNonIndexed();
    g.deleteAttribute('uv');
    _q.setFromUnitVectors(UP, len > 1e-6 ? d.divideScalar(len) : UP);
    _m.compose(va.add(vb).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    g.applyMatrix4(_m);
    paint(g, color);
    this.b[mat].push(g);
    return this;
  }
  ball(c: V, r: number, mat: number, color: number, sx = 1, sy = 1, sz = 1): this {
    return this.put(new THREE.SphereGeometry(r, 12, 9), mat, color, c[0], c[1], c[2], 0, 0, 0, sx, sy, sz);
  }
  box(w: number, h: number, l: number, mat: number, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    return this.put(new THREE.BoxGeometry(w, h, l), mat, color, x, y, z, rx, ry, rz);
  }
  sweep(pts: number[][], sides: number, mat: number, o: SweepOpts = {}, up: V = [0, 1, 0]): this {
    this.b[mat].push(sweep(pts, sides, up, o));
    return this;
  }
  mesh(): THREE.Mesh {
    const M = materials();
    let root: THREE.Mesh | null = null;
    for (let i = 0; i < 3; i++) {
      if (!this.b[i].length) continue;
      const m = new THREE.Mesh(mergeGeometries(this.b[i], false)!, M[i]);
      m.frustumCulled = false;
      if (root) root.add(m); else root = m;
    }
    return root!;
  }
}

// ---------------------------------------------------------------------------------------------
// Finishes
// ---------------------------------------------------------------------------------------------

let mats: THREE.MeshStandardMaterial[] | null = null;

/** A small sky to reflect: blue overhead, a bright warm horizon, sand below, and the sun. */
function reflection(): THREE.Texture | null {
  const r = G.renderer;
  if (!r) return null;
  const sc = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 20), n = geo.attributes.position.count, col = new Float32Array(n * 3);
  const sky = new THREE.Color(0x6f9fd8), hor = new THREE.Color(0xfff0d0), sand = new THREE.Color(0xc89a5e), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const y = geo.attributes.position.getY(i) / 10;
    if (y >= 0) c.copy(hor).lerp(sky, Math.pow(y, 0.55)); else c.copy(hor).lerp(sand, Math.min(1, -y * 4));
    c.multiplyScalar(y >= 0 ? 1.15 : 0.9);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false })));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(18, 15, 10), toneMapped: false }));
  sun.position.set(-3.5, 6.5, 5.5);
  sc.add(sun);
  const pm = new THREE.PMREMGenerator(r);
  const tex = pm.fromScene(sc, 0.03).texture;
  pm.dispose();
  geo.dispose();
  return tex;
}

function materials(): THREE.MeshStandardMaterial[] {
  if (mats) return mats;
  let env: THREE.Texture | null = null;
  try { env = reflection(); } catch { env = null; }
  const mk = (roughness: number, metalness: number, envI: number) => {
    // two-sided: where the lens cuts through a sleeve or the butt, the cut shows a wall and not a hole
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, side: THREE.DoubleSide });
    if (env) { m.envMap = env; m.envMapIntensity = envI; }
    return atmo(m, { rim: 0.18 });
  };
  // polished wood stays wood: much reflection and its top turns white where it runs away from the eye
  mats = [mk(0.86, 0, 0.2), mk(0.44, 0, 0.2), mk(0.32, env ? 0.8 : 0.35, 0.7)];
  return mats;
}

// ---------------------------------------------------------------------------------------------
// Hands and arms
// ---------------------------------------------------------------------------------------------

/**
 * A hand closed round something. `c` is the centre of what it holds and `axis` its direction,
 * pointing to the thumb side; `palm` points from it to the palm, `side` the way the fingers set
 * off round it (the thumb goes the other way); `wrist` is where the forearm takes over.
 */
export interface Grip { c: V; axis: V; palm: V; side: V; wrist: V; R: number; offs?: number[]; curl?: number; thumb?: number }

function hand(k: Kit, g: Grip) {
  const c = new THREE.Vector3(g.c[0], g.c[1], g.c[2]), a = new THREE.Vector3(g.axis[0], g.axis[1], g.axis[2]).normalize();
  const p = new THREE.Vector3(g.palm[0], g.palm[1], g.palm[2]);
  p.addScaledVector(a, -p.dot(a)).normalize();
  const f = new THREE.Vector3(g.side[0], g.side[1], g.side[2]);
  f.addScaledVector(a, -f.dot(a)).addScaledVector(p, -f.dot(p)).normalize();
  const at = (o: number, rho: number, deg: number, sgn = 1): V => {
    const t = deg * DEG;
    return [
      c.x + a.x * o + (p.x * Math.cos(t) + f.x * Math.sin(t) * sgn) * rho,
      c.y + a.y * o + (p.y * Math.cos(t) + f.y * Math.sin(t) * sgn) * rho,
      c.z + a.z * o + (p.z * Math.cos(t) + f.z * Math.sin(t) * sgn) * rho,
    ];
  };
  const W = g.wrist, curl = g.curl ?? 1;
  const offs = g.offs ?? [0.031, 0.0105, -0.0105, -0.03], rad = [0.0102, 0.0108, 0.0103, 0.0089];
  k.ball(W, 0.0265, MATTE, WRAP);
  k.seg(W, at(0, g.R + 0.013, 4), 0.0185, MATTE, WRAP); // the heel of the palm
  for (let i = 0; i < 4; i++) {
    const r = rad[i], rho = g.R + r * 0.92, o = offs[i], more = i === 3 ? 10 : i === 0 ? -6 : 0;
    const K = at(o, rho + 0.007, 34), P1 = at(o, rho, 98 * curl), P2 = at(o, rho, (158 + more) * curl), P3 = at(o * 0.97, rho - 0.001, (208 + more) * curl);
    k.seg([W[0] + a.x * o * 0.5, W[1] + a.y * o * 0.5, W[2] + a.z * o * 0.5], K, 0.0126, MATTE, i % 2 ? WRAP_DK : WRAP);
    k.ball(K, r * 1.2, MATTE, SKIN);
    k.seg(K, P1, r, MATTE, SKIN).seg(P1, P2, r * 0.95, MATTE, SKIN).seg(P2, P3, r * 0.88, MATTE, SKIN);
  }
  const rt = 0.0118, rhoT = g.R + rt * 0.9, ot = offs[0] + 0.021;
  const tc = g.thumb ?? curl, lay = (1 - Math.min(1, tc)) * 0.03; // an open thumb lies along what it holds
  const T1 = at(ot - 0.004, rhoT + 0.008, 22, -1), T2 = at(ot + 0.004 + lay, rhoT, 22 + 52 * tc, -1), T3 = at(ot + 0.002 + lay * 2.1, rhoT - 0.001, 22 + 100 * tc, -1);
  k.seg([W[0] + a.x * 0.024, W[1] + a.y * 0.024, W[2] + a.z * 0.024], T1, 0.0165, MATTE, WRAP);
  k.ball(T1, rt * 1.15, MATTE, SKIN);
  k.seg(T1, T2, rt, MATTE, SKIN).seg(T2, T3, rt * 0.9, MATTE, SKIN);
}

/** Where each ranged weapon is held (hold space). The bow's right hand rides the nocking point. */
const GRIPS: Record<string, { r: Grip; l: Grip }> = {
  rifle: {
    // low on the wrist of the stock, thumb laid along the side: clear of the sights when aiming
    r: { c: [0, -0.014, 0.078], axis: [0, 0.24, -1], palm: [0.92, -0.4, 0], side: [-0.4, -0.92, 0], wrist: [0.046, -0.07, 0.152], R: 0.021, thumb: 0.25 },
    l: { c: [0, 0.013, -0.42], axis: [0, 0, -1], palm: [-0.4, -0.92, 0], side: [0.92, -0.4, 0], wrist: [-0.055, -0.062, -0.345], R: 0.0185, curl: 0.72 },
  },
  repeater: {
    r: { c: [0, -0.014, 0.078], axis: [0, 0.24, -1], palm: [0.92, -0.4, 0], side: [-0.4, -0.92, 0], wrist: [0.046, -0.07, 0.152], R: 0.021, thumb: 0.25 },
    l: { c: [0, 0.008, -0.4], axis: [0, 0, -1], palm: [-0.4, -0.92, 0], side: [0.92, -0.4, 0], wrist: [-0.056, -0.07, -0.325], R: 0.0235, curl: 0.72 },
  },
  bow: {
    r: { c: [0, 0, 0], axis: [0, 0, 1], palm: [0.7, -0.7, 0], side: [0.7, 0.7, 0], wrist: [0.05, -0.078, -0.016], R: 0.004, offs: [0.021, -0.016, -0.037, -0.057] },
    l: { c: [0, 0.002, 0], axis: [0, 0, 1], palm: [-0.75, -0.66, 0], side: [-0.66, 0.75, 0], wrist: [-0.046, -0.086, -0.014], R: 0.0165 },
  },
};

/** Wrists (hold space) and elbows (view space) for the forearms. */
export const VIEW_ARMS: Record<string, { r: V; l: V; er: V; el: V }> = {
  rifle: { r: GRIPS.rifle.r.wrist, l: GRIPS.rifle.l.wrist, er: [0.36, -0.6, 0.06], el: [-0.36, -0.62, -0.3] },
  repeater: { r: GRIPS.repeater.r.wrist, l: GRIPS.repeater.l.wrist, er: [0.36, -0.6, 0.06], el: [-0.36, -0.62, -0.3] },
  bow: { r: GRIPS.bow.r.wrist, l: GRIPS.bow.l.wrist, er: [0.42, -0.36, 0.2], el: [-0.4, -0.46, 0.05] },
};

/** The string's rest line: it leaves the limbs at (y, +-z). */
export const BOW_STRING = { y: -0.147, z: 0.535 };

/** A forearm running back along +z from the wrist: hand wrap, strapped bracer, cuff, sleeve. */
export function viewArm(): THREE.Mesh {
  const k = new Kit();
  k.sweep(alongZ([
    [-0.012, 0.022, 0.02, WRAP], [0.012, 0.0285, 0.0255, WRAP], [0.03, 0.0305, 0.027, WRAP_DK],
    [0.03, 0.0335, 0.03, LEATHER], [0.044, 0.034, 0.0305, LEATHER], [0.1, 0.0385, 0.0335, LEATHER], [0.165, 0.043, 0.037, LEATHER], [0.2, 0.0455, 0.039, LEATHER],
    [0.2, 0.0525, 0.0455, GOLD], [0.214, 0.054, 0.047, GOLD],
    [0.214, 0.0545, 0.0475, INDIGO], [0.26, 0.0575, 0.0505, INDIGO], [0.31, 0.0555, 0.049, INDIGO_DK], [0.37, 0.0605, 0.0535, INDIGO], [0.43, 0.058, 0.052, INDIGO_DK],
    [0.5, 0.064, 0.056, INDIGO], [0.58, 0.0625, 0.0555, INDIGO_DK], [0.68, 0.068, 0.06, INDIGO], [0.8, 0.07, 0.062, INDIGO],
  ]), 18, MATTE);
  // two straps with buckles, and a row of studs down the back of the bracer
  for (const z of [0.052, 0.168]) {
    const r = z < 0.1 ? 0.0352 : 0.0442;
    k.sweep(alongZ([[z - 0.008, r, r * 0.885, IRON], [z - 0.006, r + 0.0022, (r + 0.0022) * 0.885, IRON], [z + 0.006, r + 0.0026, (r + 0.0026) * 0.885, IRON], [z + 0.008, r + 0.0004, r * 0.885, IRON]]), 18, MATTE, { capA: false, capB: false });
    k.box(0.014, 0.004, 0.02, METAL, BRASS, 0, (r + 0.0026) * 0.885 + 0.0012, z);
  }
  for (let i = 0; i < 5; i++) k.ball([0.012, 0.0335 + i * 0.0008, 0.078 + i * 0.017], 0.0034, METAL, BRASS);
  return k.mesh();
}

/** The archer's drawing hand, closed on the string; put it at the nocking point. */
export function viewDrawHand(): THREE.Mesh {
  const k = new Kit();
  hand(k, GRIPS.bow.r);
  return k.mesh();
}

/** An arrow, nock at the origin, head toward -z. */
export function viewArrow(): THREE.Mesh {
  const k = new Kit();
  k.sweep(alongZ([[0.004, 0.0034, BONE], [0, 0.0046, BONE], [-0.012, 0.0046, BONE], [-0.012, 0.0041, 0xd9c79c], [-0.715, 0.0041, 0xd9c79c], [-0.715, 0.0052, IRON], [-0.742, 0.0052, IRON]]), 8, GLOSS);
  // a flat broadhead and its socket
  k.put(new THREE.ConeGeometry(0.013, 0.07, 4), METAL, STEEL, 0, 0, -0.775, -Math.PI / 2, 0, 0, 1, 1, 0.3);
  k.sweep(alongZ([[-0.74, 0.0052, STEEL], [-0.762, 0.0036, STEEL]]), 8, METAL);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    k.box(0.0012, 0.022, 0.085, MATTE, i === 0 ? BONE : RED, Math.cos(a) * 0.0135, Math.sin(a) * 0.0135, -0.062, 0.2, 0, a - Math.PI / 2);
  }
  return k.mesh();
}

// ---------------------------------------------------------------------------------------------
// Weapons
// ---------------------------------------------------------------------------------------------

/** A long desert rifle: octagon breech, banded barrel, a full-length stock with inlay. */
function buildRifle(k: Kit) {
  const grain = (i: number, a: number, base: number) => {
    const s = 0.5 + 0.5 * Math.sin(a * 5 + i * 0.6) * Math.sin(a * 2 + i * 0.23 + 1);
    return _c.set(base).lerp(new THREE.Color(WALNUT_DK), s * 0.75).getHex();
  };
  const stock: number[][] = [];
  const S = (z: number, y: number, rx: number, ry: number) => stock.push([0, y, z, rx, ry, WALNUT]);
  // the butt runs on past the eye to the shoulder, dropping out of the view
  S(0.5, -0.135, 0.02, 0.05); S(0.4, -0.105, 0.0195, 0.04); S(0.3, -0.074, 0.019, 0.031); S(0.22, -0.05, 0.0185, 0.0265); S(0.15, -0.031, 0.018, 0.024); S(0.11, -0.021, 0.0178, 0.023); S(0.07, -0.012, 0.0185, 0.0225); S(0.03, -0.004, 0.021, 0.025);
  S(-0.02, 0.004, 0.0235, 0.029); S(-0.08, 0.008, 0.0235, 0.028); S(-0.14, 0.011, 0.021, 0.024); S(-0.22, 0.012, 0.0195, 0.0215);
  for (let z = -0.3; z > -0.96; z -= 0.06) S(z, 0.012 + (-z - 0.3) * 0.008, 0.019 - (-z - 0.3) * 0.006, 0.0205 - (-z - 0.3) * 0.0085);
  S(-0.985, 0.0178, 0.0148, 0.0148);
  k.sweep(stock, 16, GLOSS, { tint: grain });
  k.sweep(alongZ([[-0.985, 0.0156, BRASS], [-1.012, 0.0152, BRASS], [-1.02, 0.0125, BRASS]], 0.0178), 14, METAL);

  // barrel: octagon at the breech, a turned ring, then round to a flared muzzle
  const by = 0.035;
  k.sweep(alongZ([[0, 0.0172, IRON], [-0.022, 0.0172, IRON], [-0.022, 0.0165, BLUED], [-0.262, 0.0158, BLUED]], by), 8, METAL, { flat: true, phase: Math.PI / 8 });
  k.sweep(alongZ([
    [-0.262, 0.0158, BRASS], [-0.266, 0.0176, BRASS], [-0.274, 0.0176, BRASS], [-0.278, 0.0146, BRASS],
    [-0.278, 0.0143, BLUED], [-0.7, 0.013, BLUED], [-1.2, 0.0118, BLUED], [-1.225, 0.0122, BLUED], [-1.243, 0.0138, BLUED], [-1.25, 0.0128, BLUED], [-1.2505, 0.0082, 0x08080a],
  ], by), 16, METAL, { capA: false });
  for (const z of [-0.335, -0.6, -0.865]) {
    k.sweep(alongZ([[z + 0.013, 0.0202, 0.0288, BRASS], [z + 0.011, 0.0222, 0.031, BRASS], [z + 0.008, 0.0214, 0.0302, BRASS], [z - 0.008, 0.0214, 0.0302, BRASS], [z - 0.011, 0.0222, 0.031, BRASS], [z - 0.013, 0.0202, 0.0288, BRASS]], 0.0228), 18, METAL, { capA: false, capB: false });
  }
  // sights: the notch and the blade both top out on the aim line (y = 0.0725 .. 0.076)
  k.box(0.024, 0.007, 0.022, METAL, IRON, 0, 0.0545, -0.03);
  k.box(0.005, 0.02, 0.012, METAL, IRON, 0.0085, 0.066, -0.03).box(0.005, 0.02, 0.012, METAL, IRON, -0.0085, 0.066, -0.03);
  k.box(0.012, 0.004, 0.02, METAL, IRON, 0, 0.0485, -1.215).box(0.0036, 0.022, 0.014, METAL, BRASS, 0, 0.0615, -1.215);
  // lock: cock, pan and frizzen on the right, a brass side plate with its screws on the left
  k.ball([0.0245, 0.008, -0.05], 1, METAL, LOCK, 0.0035, 0.0135, 0.056);
  k.seg([0.0285, 0.01, -0.012], [0.0285, 0.03, 0.01], 0.0052, METAL, LOCK).seg([0.0285, 0.03, 0.01], [0.0285, 0.044, 0.0], 0.0046, METAL, LOCK);
  k.box(0.01, 0.01, 0.018, METAL, LOCK, 0.0285, 0.047, -0.005, 0.35).box(0.007, 0.005, 0.014, MATTE, 0x1c1a18, 0.0285, 0.045, -0.019, 0.35);
  k.box(0.01, 0.022, 0.004, METAL, LOCK, 0.0285, 0.036, -0.066, -0.3).ball([0.0295, 0.026, -0.057], 0.007, METAL, BRASS, 1, 0.6, 1.3);
  k.ball([-0.0245, 0.008, -0.05], 1, METAL, BRASS, 0.003, 0.012, 0.052);
  k.ball([-0.0262, 0.01, -0.018], 0.0036, METAL, STEEL).ball([-0.0262, 0.006, -0.086], 0.0036, METAL, STEEL);
  // trigger and guard
  k.put(new THREE.TorusGeometry(0.027, 0.0034, 7, 16, Math.PI), METAL, BRASS, 0, -0.02, -0.03, Math.PI, Math.PI / 2, 0);
  k.seg([0, -0.02, -0.032], [0, -0.04, -0.024], 0.0028, METAL, STEEL);
  // ramrod in its pipes
  k.sweep(alongZ([[-0.27, 0.0036, STEEL], [-1.03, 0.0036, STEEL]], -0.0085), 8, METAL);
  k.ball([0, -0.0085, -1.034], 0.006, METAL, BRASS);
  for (const z of [-0.47, -0.76]) k.sweep(alongZ([[z + 0.016, 0.0064, BRASS], [z - 0.016, 0.0064, BRASS]], -0.0085), 10, METAL);
  // inlay down the near side, wire on the wrist, a red cord and tassel
  for (let i = 0; i < 7; i++) {
    const z = -0.16 - i * 0.105, rx = 0.02 - (-z - 0.3 > 0 ? (-z - 0.3) * 0.006 : 0);
    k.ball([-rx, 0.013 + i * 0.0007, z], 1, GLOSS, i % 2 ? BONE : 0x9fd8d0, 0.0016, i % 2 ? 0.0052 : 0.0068, i % 2 ? 0.0052 : 0.0068);
  }
  for (const z of [0.062, 0.052]) k.sweep([[0, -0.0105 - (z - 0.06) * 0.2, z + 0.003, 0.0192, 0.0234, GOLD], [0, -0.0105 - (z - 0.06) * 0.2, z - 0.003, 0.0192, 0.0234, GOLD]], 16, METAL, { capA: false, capB: false });
  // the barrel tang let into the top of the wrist
  k.box(0.012, 0.004, 0.07, METAL, IRON, 0, 0.0195, 0.03, 0.2);
  for (let i = 0; i < 4; i++) {
    const z = -0.495 - i * 0.008;
    k.sweep(alongZ([[z + 0.004, 0.02, 0.0288, RED], [z, 0.0228, 0.0316, RED], [z - 0.004, 0.02, 0.0288, RED]], 0.0228), 14, MATTE, { capA: false, capB: false });
  }
  k.seg([-0.022, 0.012, -0.507], [-0.027, -0.03, -0.5], 0.0028, MATTE, RED).ball([-0.027, -0.034, -0.5], 0.0075, MATTE, GOLD);
  k.put(new THREE.ConeGeometry(0.011, 0.05, 9), MATTE, RED, -0.0275, -0.062, -0.5, Math.PI, 0, 0);
}

/** A repeating crossbow: a tiller, a horn prod, a bolt magazine worked by a lever. */
function buildRepeater(k: Kit) {
  const grain = (i: number, a: number, base: number) => _c.set(base).lerp(new THREE.Color(WALNUT_DK), (0.5 + 0.5 * Math.sin(a * 5 + i * 0.6) * Math.sin(a * 2 + i * 0.23 + 1)) * 0.75).getHex();
  const st: number[][] = [];
  const S = (z: number, y: number, rx: number, ry: number) => st.push([0, y, z, rx, ry, WALNUT]);
  S(0.5, -0.135, 0.02, 0.05); S(0.4, -0.105, 0.0195, 0.04); S(0.3, -0.074, 0.019, 0.031); S(0.22, -0.05, 0.0185, 0.0265); S(0.15, -0.031, 0.018, 0.024);
  S(0.11, -0.021, 0.0178, 0.023); S(0.07, -0.012, 0.0185, 0.0225); S(0.03, -0.004, 0.021, 0.025); S(-0.03, 0.004, 0.0225, 0.027);
  for (let z = -0.1; z > -0.5; z -= 0.08) S(z, 0.008, 0.0225, 0.026);
  S(-0.5, 0.008, 0.0215, 0.025);
  k.sweep(st, 16, GLOSS, { tint: grain });
  k.sweep(alongZ([[-0.5, 0.0228, 0.0262, BRASS], [-0.535, 0.0222, 0.0256, BRASS], [-0.545, 0.018, 0.02, BRASS]], 0.008), 14, METAL);
  // prod: horn limbs swept back from the nose, bound on with cord
  const prod: number[][] = [];
  for (let i = 0; i <= 28; i++) {
    const x = -0.26 + (0.52 * i) / 28, t = Math.abs(x) / 0.26;
    prod.push([x, 0.022 + t * t * 0.004, -0.5 + 0.13 * Math.pow(t, 1.7) - (t > 0.85 ? (t - 0.85) * 0.1 : 0), 0.0075 - t * 0.003, 0.0165 - t * 0.008, t > 0.9 ? BONE : HORN]);
  }
  const hornA = new THREE.Color(HORN), hornB = new THREE.Color(HORN_LT);
  k.sweep(prod, 12, GLOSS, { tint: (i, a, base) => {
    const t = Math.abs(-0.26 + (0.52 * i) / 28) / 0.26;
    if (t > 0.9) return base;
    if ((t > 0.74 && t < 0.79) || (t > 0.2 && t < 0.25)) return GOLD;
    return Math.sin(a) > 0.2 ? LACQUER : _c.copy(hornA).lerp(hornB, 0.5 + 0.5 * Math.sin(i * 1.9 + a * 3)).getHex();
  } });
  for (let i = 0; i < 5; i++) k.sweep(alongZ([[-0.478 - i * 0.009, 0.0245, 0.031, RED], [-0.4825 - i * 0.009, 0.0262, 0.0328, RED], [-0.487 - i * 0.009, 0.0245, 0.031, RED]], 0.012), 14, MATTE, { capA: false, capB: false });
  const tipZ = -0.5 + 0.13 - 0.015;
  for (const sx of [-1, 1]) k.seg([sx * 0.257, 0.026, tipZ], [0, 0.04, -0.2], 0.0016, MATTE, STRING, 5);
  // magazine: a tall bolt box with brass straps and a lid, bolts showing through a slot
  const box = (w: number, h: number, z0: number, z1: number, y: number, color: number, mat: number) =>
    k.sweep(alongZ([[z0, w * Math.SQRT2, h * Math.SQRT2, color], [z1, w * Math.SQRT2, h * Math.SQRT2, color]], y), 4, mat, { flat: true, phase: Math.PI / 4 });
  box(0.027, 0.05, -0.14, -0.38, 0.094, 0x4a2c1c, GLOSS);
  box(0.0295, 0.007, -0.134, -0.386, 0.149, BRASS, METAL);
  for (const z of [-0.16, -0.36]) box(0.0282, 0.051, z + 0.008, z - 0.008, 0.094, BRASS, METAL);
  box(0.0276, 0.03, -0.2, -0.32, 0.1, 0x1c1410, MATTE);
  for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) k.box(0.002, 0.0055, 0.1, METAL, STEEL, sx * 0.0284, 0.078 + i * 0.0085, -0.26);
  // the face the shooter looks at: a brass lozenge and its pins
  k.box(0.026, 0.026, 0.002, METAL, BRASS, 0, 0.098, -0.139, 0, 0, Math.PI / 4).box(0.012, 0.012, 0.003, GLOSS, 0x9fd8d0, 0, 0.098, -0.1385, 0, 0, Math.PI / 4);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.ball([sx * 0.02, 0.094 + sy * 0.04, -0.139], 0.003, METAL, BRASS);
  // sights on the lid: the notch and the bead top out on the aim line (y = 0.178)
  k.box(0.005, 0.024, 0.008, METAL, IRON, 0.0085, 0.168, -0.15).box(0.005, 0.024, 0.008, METAL, IRON, -0.0085, 0.168, -0.15).box(0.022, 0.006, 0.008, METAL, IRON, 0, 0.158, -0.15);
  k.box(0.0036, 0.022, 0.008, METAL, BRASS, 0, 0.167, -0.372);
  // the lever: two arms pivoting on the tiller, a bar across the top to pull
  for (const sx of [-1, 1]) {
    k.seg([sx * 0.0335, 0.022, -0.08], [sx * 0.0335, 0.12, -0.2], 0.0058, GLOSS, WALNUT_DK).ball([sx * 0.034, 0.022, -0.08], 0.0085, METAL, BRASS);
    k.seg([sx * 0.0335, 0.12, -0.2], [sx * 0.0335, 0.132, -0.12], 0.0052, GLOSS, WALNUT_DK);
  }
  // nut, bolt in the groove, trigger and guard
  k.box(0.012, 0.012, 0.03, METAL, STEEL, 0, 0.036, -0.2);
  k.sweep(alongZ([[-0.39, 0.0038, BONE], [-0.545, 0.0038, BONE], [-0.545, 0.0055, STEEL], [-0.59, 0.0006, STEEL]], 0.036), 8, METAL);
  k.put(new THREE.TorusGeometry(0.027, 0.0034, 7, 16, Math.PI), METAL, BRASS, 0, -0.02, -0.03, Math.PI, Math.PI / 2, 0);
  k.seg([0, -0.02, -0.032], [0, -0.04, -0.024], 0.0028, METAL, STEEL);
  for (let i = 0; i < 5; i++) k.ball([-0.0228, 0.01, -0.09 - i * 0.07], 1, GLOSS, i % 2 ? BONE : 0x9fd8d0, 0.0016, 0.006, 0.006);
}

function bowY(t: number): number {
  return t < 0.8 ? -0.14 * Math.pow(Math.sin((t / 0.8) * Math.PI / 2), 1.5) : -0.14 + 0.078 * Math.pow((t - 0.8) / 0.2, 1.25);
}

/** A horn recurve: lacquered back, horn belly, bone ears, a wrapped grip. */
function buildBow(k: Kit) {
  const pts: number[][] = [], ts: number[] = [];
  const N = 72;
  for (let i = 0; i <= N; i++) {
    const z = -0.66 + (1.32 * i) / N, t = Math.max(0, (Math.abs(z) - 0.045) / 0.615);
    let rx: number, ry: number;
    if (t <= 0) { rx = 0.0148; ry = 0.0168; }
    else if (t < 0.12) { const s = t / 0.12; rx = 0.0148 + 0.0057 * s; ry = 0.0168 - 0.0073 * s; }
    else if (t < 0.78) { const s = (t - 0.12) / 0.66; rx = 0.0205 - 0.0055 * s; ry = 0.0095 - 0.0023 * s; }
    else if (t < 0.84) { const s = (t - 0.78) / 0.06; rx = 0.015 - 0.0085 * s; ry = 0.0072 + 0.0043 * s; }
    else { const s = (t - 0.84) / 0.16; rx = 0.0065 - 0.0012 * s; ry = 0.0115 - 0.0035 * s; }
    pts.push([0, bowY(t), z, rx, ry, LACQUER]);
    ts.push(t);
  }
  const horn = new THREE.Color(HORN), hornLt = new THREE.Color(HORN_LT);
  k.sweep(pts, 14, GLOSS, {
    tint: (i, a) => {
      const t = ts[i], ca = Math.cos(a);
      if (t <= 0.012) return LEATHER;
      if (t < 0.035 || (t > 0.1 && t < 0.118) || (t > 0.72 && t < 0.738) || (t > 0.762 && t < 0.78)) return GOLD;
      if (t >= 0.78) return t > 0.965 ? HORN : BONE;
      if (ca < -0.2) return _c.copy(horn).lerp(hornLt, 0.5 + 0.5 * Math.sin(i * 1.7 + a * 3)).getHex(); // the belly, toward the archer
      if (Math.abs(ca) <= 0.2) return GOLD; // a line of gold down each edge
      return LACQUER;
    },
  });
  // grip: wound leather, a bone arrow pass
  for (let i = 0; i < 7; i++) {
    const z = -0.036 + i * 0.012;
    k.sweep([[0, 0, z - 0.0052, 0.0152, 0.0172, LEATHER], [0, 0, z, 0.0166, 0.0186, 0x4a3120], [0, 0, z + 0.0052, 0.0152, 0.0172, LEATHER]], 14, MATTE, { capA: false, capB: false });
  }
  k.ball([0.0155, 0.004, 0.0], 1, GLOSS, BONE, 0.0028, 0.012, 0.02);
  for (const s of [-1, 1]) {
    // string bridge on the belly, the nock, and the string's run along the ear
    k.box(0.012, 0.008, 0.016, GLOSS, HORN, 0, BOW_STRING.y + 0.009, s * 0.545);
    k.seg([0, BOW_STRING.y, s * BOW_STRING.z], [0, bowY(1) - 0.009, s * 0.652], 0.0017, MATTE, STRING, 5);
    k.ball([0, bowY(1) - 0.004, s * 0.655], 0.0062, GLOSS, HORN);
    // a wrap of red silk where the ears are spliced in
    k.sweep([[0, bowY(0.79), s * (0.045 + 0.615 * 0.79) - 0.004, 0.0152, 0.0085, RED], [0, bowY(0.8), s * (0.045 + 0.615 * 0.8) + 0.004, 0.0152, 0.0085, RED]], 12, MATTE, { capA: false, capB: false });
  }
}

/** A first-person weapon with the hand that steadies it (the trigger and drawing hands are their own meshes). */
export function makeViewWeapon(cls: string): THREE.Mesh | null {
  const k = new Kit();
  if (cls === 'riflefp') { buildRifle(k); hand(k, GRIPS.rifle.l); }
  else if (cls === 'bowfp') { buildBow(k); hand(k, GRIPS.bow.l); }
  else if (cls === 'repeaterfp') { buildRepeater(k); hand(k, GRIPS.repeater.l); }
  else return null;
  return k.mesh();
}

/** The supporting hand alone, for a weapon that brings its own mesh. */
export function viewForeHand(cls: string): THREE.Mesh | null {
  const g = GRIPS[cls];
  if (!g) return null;
  const k = new Kit();
  hand(k, g.l);
  return k.mesh();
}

/** The trigger hand: its own mesh, so it can drop away from the eye when the weapon comes up to aim. */
export function viewTrigHand(cls: string): THREE.Mesh | null {
  const g = GRIPS[cls];
  if (!g) return null;
  const k = new Kit();
  hand(k, g.r);
  return k.mesh();
}
