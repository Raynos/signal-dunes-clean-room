// Verlet cloth for the things that sell motion: the player's cloak and scarf tails.
// Simulated in world space so cloth lags, trails and snaps the way fabric does.

import * as THREE from 'three';
import { G } from '../core/g';
import { U, atmo } from '../render/atmosphere';
import { fabric } from './humanoidBody';

export interface ClothSphere { c: THREE.Vector3; r: number; }

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _n = new THREE.Vector3();

function clothMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  // Reuse the body's weave, keyed on the cloth's own rest coordinates.
  fabric(mat);
  const inner = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    // the needlework goes in after the weave (the fabric hook expands this same include first)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        if (vSheet.x > -0.5) {
          float su = vSheet.x, sv = vSheet.y;
          // a worn hem: threads pulled, a few longer tears
          vec4 hemN = texture2D(uNoiseTex, vec2(su * 3.1, 0.37));
          vec4 hemF = texture2D(uNoiseTex, vec2(su * 17.0, 0.71));
          if (sv > 0.972 - 0.05 * hemN.r * hemN.r - 0.016 * hemF.g) discard;
          vec3 gold = vec3(0.86, 0.56, 0.13), pale = vec3(0.62, 0.7, 0.84);
          // hem band: a saffron border with a row of lozenges let into it
          float band = smoothstep(0.835, 0.842, sv) * (1.0 - smoothstep(0.918, 0.925, sv));
          float bu = fract(su * 11.0) - 0.5, bv = (sv - 0.88) / 0.08;
          float loz = 1.0 - smoothstep(0.3, 0.36, abs(bu) + abs(bv));
          float dot2 = 1.0 - smoothstep(0.07, 0.11, abs(bu) + abs(bv));
          float line = (smoothstep(0.805, 0.809, sv) * (1.0 - smoothstep(0.817, 0.821, sv)));
          float side = (1.0 - smoothstep(0.018, 0.024, min(su, 1.0 - su))) * (1.0 - smoothstep(0.93, 0.95, sv));
          // the wanderer's star on the back: eight points in a ring, in pale thread
          vec2 sp = vec2((su - 0.5) * (0.62 + 0.43 * sv), (sv - 0.47) * 0.86);
          float sr = length(sp), sa = atan(sp.x, sp.y);
          float pts = pow(abs(cos(sa * 2.0)), 5.0) * 0.082 + pow(abs(sin(sa * 2.0)), 9.0) * 0.046 + 0.018;
          float star = (1.0 - smoothstep(pts - 0.004, pts + 0.004, sr)) * smoothstep(pts - 0.02, pts - 0.012, sr);
          float core = 1.0 - smoothstep(0.012, 0.018, sr);
          float ring = 1.0 - smoothstep(0.003, 0.006, abs(sr - 0.105));
          float stitch = 0.75 + 0.25 * sin((su + sv) * 900.0);
          vec3 base = diffuseColor.rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, pale * stitch, clamp(star + core + ring, 0.0, 1.0) * 0.36);
          diffuseColor.rgb = mix(diffuseColor.rgb, gold * stitch, clamp(band + line + side, 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, base * 0.75, band * loz * (1.0 - dot2));
          // the lining: sun-faded rust, seen when the wind turns the cloak over
          if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.42, 0.17, 0.1) * (0.8 + 0.4 * hemN.g);
        }`,
      );
    inner.call(mat, shader, r);
    shader.vertexShader = shader.vertexShader
      .replace('varying vec3 vRest;', 'varying vec3 vRest;\nattribute vec3 aRest;\nattribute vec2 aSheet;\nvarying vec2 vSheet;')
      .replace('vRest = position;', 'vRest = aRest;\nvSheet = aSheet;');
  };
  return atmo(mat, { rim: 0.3 });
}
let sharedMat: THREE.MeshStandardMaterial | null = null;

/**
 * A rectangular sheet pinned along its top row. Columns run across, rows run down.
 */
export class ClothSheet {
  readonly mesh: THREE.Mesh;
  readonly cols: number;
  readonly rows: number;
  /** World-space pin targets for the top row; the owner writes these every frame. */
  readonly pins: THREE.Vector3[] = [];
  private p: Float32Array;
  private prev: Float32Array;
  private restH: Float32Array; // per row: horizontal spacing
  private restV: number;
  private posAttr: THREE.BufferAttribute;
  private norAttr: THREE.BufferAttribute;
  private started = false;
  /** Extra outward push from the wearer's speed etc. */
  /** Air drag, 1/s: how hard the cloth is held back by the air it moves through. */
  drag = 1.0;
  gravity = 7.5;
  windScale = 1;

  /** Render rows / columns per simulated one: the sheet is drawn as a spline through its threads. */
  private S: number;
  private rc: number;
  private rr: number;
  private tmp: Float32Array;

  constructor(opts: {
    cols: number; rows: number; topWidth: number; bottomWidth: number; length: number;
    color: number; trim?: number; restOrigin?: [number, number, number];
    /** Needlework (hem band, star, lining, worn hem): the cloak has it, scarf tails do not. */
    worked?: boolean; smooth?: number;
  }) {
    const { cols, rows } = opts;
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.p = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.restH = new Float32Array(rows);
    this.restV = opts.length / (rows - 1);
    for (let j = 0; j < rows; j++) this.restH[j] = (opts.topWidth + (opts.bottomWidth - opts.topWidth) * (j / (rows - 1))) / (cols - 1);
    for (let i = 0; i < cols; i++) this.pins.push(new THREE.Vector3());

    const S = this.S = Math.max(1, opts.smooth ?? 3);
    const RC = this.rc = (cols - 1) * S + 1, RR = this.rr = (rows - 1) * S + 1, rn = RC * RR;
    this.tmp = new Float32Array(rows * RC * 3);
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(rn * 3), 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.norAttr = new THREE.BufferAttribute(new Float32Array(rn * 3), 3);
    this.norAttr.setUsage(THREE.DynamicDrawUsage);
    const col = new Float32Array(rn * 3);
    const rest = new Float32Array(rn * 3);
    const sheet = new Float32Array(rn * 2);
    const c0 = new THREE.Color(opts.color), c1 = new THREE.Color(opts.trim ?? opts.color);
    const ro = opts.restOrigin ?? [0, 1.4, 0.2];
    for (let j = 0; j < RR; j++) {
      const v = j / (RR - 1), w = opts.topWidth + (opts.bottomWidth - opts.topWidth) * v;
      for (let i = 0; i < RC; i++) {
        const k = j * RC + i, u = i / (RC - 1);
        // the worked cloak draws its own border; a plain tail just ends in its trim colour
        const c = !opts.worked && v > 0.93 ? c1 : c0;
        const sh = 1 - 0.12 * v;
        col[k * 3] = c.r * sh; col[k * 3 + 1] = c.g * sh; col[k * 3 + 2] = c.b * sh;
        rest[k * 3] = ro[0] + (u - 0.5) * w;
        rest[k * 3 + 1] = ro[1] - v * opts.length;
        rest[k * 3 + 2] = ro[2];
        sheet[k * 2] = opts.worked ? u : -1; sheet[k * 2 + 1] = v;
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < RR - 1; j++) {
      for (let i = 0; i < RC - 1; i++) {
        const a = j * RC + i, b = a + 1, c = a + RC, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('normal', this.norAttr);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aRest', new THREE.BufferAttribute(rest, 3));
    geo.setAttribute('aSheet', new THREE.BufferAttribute(sheet, 2));
    geo.setIndex(idx);
    sharedMat ??= clothMaterial();
    this.mesh = new THREE.Mesh(geo, sharedMat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Drop the sheet straight down from its pins (after a teleport or on spawn). */
  reset() {
    const { cols, rows, p, prev } = this;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 3;
        const pin = this.pins[i];
        p[k] = prev[k] = pin.x;
        p[k + 1] = prev[k + 1] = pin.y - j * this.restV;
        p[k + 2] = prev[k + 2] = pin.z;
      }
    }
    this.started = true;
  }

  update(dt: number, spheres: ClothSphere[], time: number) {
    const { cols, rows, p, prev } = this;
    if (!this.started) this.reset();
    // Teleport guard
    const k0 = 0;
    _a.set(p[k0], p[k0 + 1], p[k0 + 2]);
    if (_a.distanceToSquared(this.pins[0]) > 16) this.reset();

    const h = Math.min(dt, 1 / 30);
    const w = U.uWind.value;
    const windAmt = (0.25 + w.y * 2.4 + w.w * 7) * this.windScale;
    const wx = w.x * windAmt, wz = w.z * windAmt;
    const g = this.gravity;
    const hh = h * h;
    const keep = Math.exp(-this.drag * h);
    for (let j = 1; j < rows; j++) {
      const flex = j / (rows - 1);
      for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 3;
        const x = p[k], y = p[k + 1], z = p[k + 2];
        // gusts: travelling ripples across the sheet
        const gust = Math.sin(time * 3.1 + i * 0.5 + j * 0.6) * 0.6 + Math.sin(time * 5.3 + i * 0.3 - j * 0.9) * 0.4;
        const ax = wx * (1 + gust * 0.8) * flex;
        const az = wz * (1 + gust * 0.8) * flex;
        const ay = -g + gust * windAmt * 0.35 * flex;
        p[k] = x + (x - prev[k]) * keep + ax * hh;
        p[k + 1] = y + (y - prev[k + 1]) * keep + ay * hh;
        p[k + 2] = z + (z - prev[k + 2]) * keep + az * hh;
        prev[k] = x; prev[k + 1] = y; prev[k + 2] = z;
      }
    }
    for (let i = 0; i < cols; i++) {
      const k = i * 3, pin = this.pins[i];
      p[k] = pin.x; p[k + 1] = pin.y; p[k + 2] = pin.z;
    }
    const terrain = G.terrain;
    for (let it = 0; it < 3; it++) {
      // vertical (warp) threads: never stretch, so walk down from the pins
      for (let j = 1; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = ((j - 1) * cols + i) * 3, b = (j * cols + i) * 3;
          let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const s = this.restV / d;
          dx *= s; dy *= s; dz *= s;
          p[b] = p[a] + dx; p[b + 1] = p[a + 1] + dy; p[b + 2] = p[a + 2] + dz;
        }
      }
      // horizontal (weft) threads: soft
      for (let j = 1; j < rows; j++) {
        const rest = this.restH[j];
        for (let i = 0; i < cols - 1; i++) {
          const a = (j * cols + i) * 3, b = a + 3;
          const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const s = ((d - rest) / d) * 0.5;
          p[a] += dx * s; p[a + 1] += dy * s; p[a + 2] += dz * s;
          p[b] -= dx * s; p[b + 1] -= dy * s; p[b + 2] -= dz * s;
        }
      }
      // bending: every other thread resists folding, so the sheet hangs in broad curves
      for (let j = 2; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = ((j - 2) * cols + i) * 3, b = (j * cols + i) * 3;
          const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const want = this.restV * 1.9;
          if (d < want) {
            const s = ((d - want) / d) * 0.3;
            p[b] -= dx * s; p[b + 1] -= dy * s; p[b + 2] -= dz * s;
          }
        }
      }
      for (let j = 1; j < rows; j++) {
        const want = this.restH[j] * 1.85;
        for (let i = 0; i < cols - 2; i++) {
          const a = (j * cols + i) * 3, b = a + 6;
          const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          if (d < want) {
            const s = ((d - want) / d) * 0.25;
            p[a] += dx * s; p[a + 1] += dy * s; p[a + 2] += dz * s;
            p[b] -= dx * s; p[b + 1] -= dy * s; p[b + 2] -= dz * s;
          }
        }
      }
      // body
      for (let s = 0; s < spheres.length; s++) {
        const sp = spheres[s];
        const r2 = sp.r * sp.r;
        for (let k = cols * 3; k < p.length; k += 3) {
          const dx = p[k] - sp.c.x, dy = p[k + 1] - sp.c.y, dz = p[k + 2] - sp.c.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < r2) {
            const d = Math.sqrt(d2) || 1e-6;
            const push = sp.r / d;
            p[k] = sp.c.x + dx * push; p[k + 1] = sp.c.y + dy * push; p[k + 2] = sp.c.z + dz * push;
          }
        }
      }
    }
    // ground
    if (terrain) {
      for (let k = (rows - 3) * cols * 3; k < p.length; k += 3) {
        const gy = terrain.heightAt(p[k], p[k + 2]) + 0.03;
        if (p[k + 1] < gy && p[k + 1] > gy - 3) { // far below the sand means we are in the Undercroft
          p[k + 1] = gy;
          prev[k] = lerp1(prev[k], p[k], 0.5);
          prev[k + 2] = lerp1(prev[k + 2], p[k + 2], 0.5);
        }
      }
    }
    this.write();
  }

  private write() {
    const { cols, rows, p, S, rc, rr, tmp } = this;
    const pos = this.posAttr.array as Float32Array;
    const nor = this.norAttr.array as Float32Array;
    // Catmull-Rom across each simulated row, then down each drawn column
    for (let j = 0; j < rows; j++) {
      for (let ri = 0; ri < rc; ri++) {
        const i0 = Math.min(cols - 2, (ri / S) | 0), t = ri / S - i0, t2 = t * t, t3 = t2 * t;
        const a = (j * cols + Math.max(0, i0 - 1)) * 3, b = (j * cols + i0) * 3, c = b + 3, d = (j * cols + Math.min(cols - 1, i0 + 2)) * 3;
        const o = (j * rc + ri) * 3;
        for (let q = 0; q < 3; q++) {
          const p0 = p[a + q], p1 = p[b + q], p2 = p[c + q], p3 = p[d + q];
          tmp[o + q] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
        }
      }
    }
    for (let rj = 0; rj < rr; rj++) {
      const j0 = Math.min(rows - 2, (rj / S) | 0), t = rj / S - j0, t2 = t * t, t3 = t2 * t;
      const ja = Math.max(0, j0 - 1) * rc, jb = j0 * rc, jc = jb + rc, jd = Math.min(rows - 1, j0 + 2) * rc;
      for (let ri = 0; ri < rc; ri++) {
        const o = (rj * rc + ri) * 3;
        for (let q = 0; q < 3; q++) {
          const p0 = tmp[(ja + ri) * 3 + q], p1 = tmp[(jb + ri) * 3 + q], p2 = tmp[(jc + ri) * 3 + q], p3 = tmp[(jd + ri) * 3 + q];
          pos[o + q] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
        }
      }
    }
    for (let j = 0; j < rr; j++) {
      for (let i = 0; i < rc; i++) {
        const k = (j * rc + i) * 3;
        const il = (j * rc + Math.max(0, i - 1)) * 3, ir = (j * rc + Math.min(rc - 1, i + 1)) * 3;
        const iu = (Math.max(0, j - 1) * rc + i) * 3, id = (Math.min(rr - 1, j + 1) * rc + i) * 3;
        _a.set(pos[ir] - pos[il], pos[ir + 1] - pos[il + 1], pos[ir + 2] - pos[il + 2]);
        _b.set(pos[id] - pos[iu], pos[id + 1] - pos[iu + 1], pos[id + 2] - pos[iu + 2]);
        _n.crossVectors(_b, _a).normalize();
        nor[k] = _n.x; nor[k + 1] = _n.y; nor[k + 2] = _n.z;
      }
    }
    this.posAttr.needsUpdate = true;
    this.norAttr.needsUpdate = true;
  }
}

function lerp1(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
