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
    inner.call(mat, shader, r);
    shader.vertexShader = shader.vertexShader
      .replace('varying vec3 vRest;', 'varying vec3 vRest;\nattribute vec3 aRest;')
      .replace('vRest = position;', 'vRest = aRest;');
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

  constructor(opts: {
    cols: number; rows: number; topWidth: number; bottomWidth: number; length: number;
    color: number; trim?: number; restOrigin?: [number, number, number];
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

    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.norAttr = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.norAttr.setUsage(THREE.DynamicDrawUsage);
    const col = new Float32Array(n * 3);
    const rest = new Float32Array(n * 3);
    const c0 = new THREE.Color(opts.color), c1 = new THREE.Color(opts.trim ?? opts.color);
    const ro = opts.restOrigin ?? [0, 1.4, 0.2];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 3;
        const hem = j === rows - 1;
        const c = hem ? c1 : c0;
        // soft vertical pleats baked into the colour
        const sh = (0.84 + 0.16 * Math.abs(Math.sin(i * 1.9 + j * 0.35))) * (1 - 0.1 * (j / rows));
        col[k] = c.r * sh; col[k + 1] = c.g * sh; col[k + 2] = c.b * sh;
        rest[k] = ro[0] + (i - (cols - 1) / 2) * this.restH[j];
        rest[k + 1] = ro[1] - j * this.restV;
        rest[k + 2] = ro[2];
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('normal', this.norAttr);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aRest', new THREE.BufferAttribute(rest, 3));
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
    const { cols, rows, p } = this;
    const pos = this.posAttr.array as Float32Array;
    const nor = this.norAttr.array as Float32Array;
    pos.set(p);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 3;
        const il = (j * cols + Math.max(0, i - 1)) * 3, ir = (j * cols + Math.min(cols - 1, i + 1)) * 3;
        const iu = (Math.max(0, j - 1) * cols + i) * 3, id = (Math.min(rows - 1, j + 1) * cols + i) * 3;
        _a.set(p[ir] - p[il], p[ir + 1] - p[il + 1], p[ir + 2] - p[il + 2]);
        _b.set(p[id] - p[iu], p[id + 1] - p[iu + 1], p[id + 2] - p[iu + 2]);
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
