// Opaque, two-sided sand lips. World positions (including the lee side) come from the
// simulation. A single batched shadow caster survives recentering of the track texture.
import * as THREE from 'three';
import { atmo } from './atmosphere';
import type { WakeField } from '../combat/wakes';

const CAPACITY = 22500;
const sand = new THREE.Color(0xd4a872);
const ash = new THREE.Color(0x928578);

export class WakeMesh {
  private readonly position = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly color = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly normal = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly indices = new THREE.BufferAttribute(new Uint16Array(CAPACITY * 6), 1).setUsage(THREE.DynamicDrawUsage);
  private readonly geometry = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;

  constructor(scene: THREE.Scene) {
    const g = this.geometry;
    g.setAttribute('position', this.position);
    g.setAttribute('normal', this.normal);
    g.setAttribute('color', this.color);
    g.setIndex(this.indices);
    this.mesh = new THREE.Mesh(g, atmo(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { rim: 0 }));
    this.mesh.name = 'Wake shoulders';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(wakes?: WakeField) {
    let base = 0, n = 0;
    this.mesh.visible = false;
    if (!wakes?.list.length) return;
    const idx = this.indices.array;
    const pos = this.position.array;
    for (const w of wakes.list) {
      const cols = w.cols + 1;
      const rows = Math.min(w.rows, Math.ceil(w.tip / w.step));
      const count = (rows + 1) * cols;
      if (base + count > CAPACITY) continue;
      const tone = w.cut.kind === 'echo' ? ash : sand;
      for (let r = 0; r <= rows; r++) {
        const behind = w.tip - r * w.step;
        const edge = Math.max(0, 1 - Math.abs(behind - 0.25) * 1.8);
        const curl = Math.max(0, 1 - Math.abs(behind - 0.85) * 1.8);
        for (let c = 0; c < cols; c++) {
          const v = r * cols + c, i = base + v, j = i + cols;
          const rise = w.rise[v];
          const x = w.base[v * 3], y = w.base[v * 3 + 1], z = w.base[v * 3 + 2];
          // Sink the two feet just under the field. No floating sheet where the ridge has settled.
          this.position.setXYZ(i, x, y + rise - Math.max(0, 0.046 - rise * 0.7), z);
          const crest = rise / w.height;
          const streak = Math.sin(x * 2.73 + z * 5.1 + Math.sin(5 * z) * 0.77);
          const tooth = 0.04 * Math.sin(x * 26 + z * 12.1 + 3 * streak);
          const value = 0.86 + crest * (0.19 + 0.09 * streak) + tooth + curl * 0.22 - edge * 0.55;
          this.color.setXYZ(i, tone.r * value, tone.g * value, tone.b * value);
          if (c + 1 === cols || r === rows) continue;
          if (rise + w.rise[v + 1] + w.rise[v + cols] + w.rise[v + cols + 1] < 0.02) continue;
          idx[n++] = i; idx[n++] = i + 1; idx[n++] = j;
          idx[n++] = j; idx[n++] = i + 1; idx[n++] = j + 1;
        }
      }
      for (let i = base; i < base + count; i++) {
        const c = (i - base) % cols;
        const p = (c === 0 ? i : i - 1) * 3, q = (c === cols - 1 ? i : i + 1) * 3;
        const a = (i - base < cols ? i : i - cols) * 3, b = (i - base + cols >= count ? i : i + cols) * 3;
        const x = pos[q] - pos[p], y = pos[q + 1] - pos[p + 1], z = pos[q + 2] - pos[p + 2];
        const u = pos[b] - pos[a], v = pos[b + 1] - pos[a + 1], w = pos[b + 2] - pos[a + 2];
        const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
        const inv = 1 / Math.max(1e-6, Math.hypot(nx, ny, nz));
        this.normal.setXYZ(i, nx * inv, ny * inv, nz * inv);
      }
      base += count;
    }
    if (!n) return;
    this.geometry.setDrawRange(0, n);
    for (const attr of [this.position, this.color, this.normal, this.indices]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, attr === this.indices ? n : base * 3);
      attr.needsUpdate = true;
    }
    this.mesh.visible = true;
  }
}
