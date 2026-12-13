// Small garment / portrait tools. The measurements at this scale are in millimetres.
// Each piece is welded along its length and carries its own skin instead of a new draw.
import * as THREE from 'three';
import { MeshBuilder } from './humanoidKit';

export type V = [number, number, number];
export type Pin = number | [number, number, number];
export interface Sample {
  p: V; col: number; pin: Pin; light?: number; finish?: number;
}

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ink(a: number, b: number, t: number) {
  const k = Math.max(0, Math.min(1, t));
  const channel = (n: number) => Math.round(mix((a >> n) & 255, (b >> n) & 255, k)) << n;
  return channel(16) | channel(8) | channel(0);
}

export function stitch(m: MeshBuilder, { p: [x, y, z], col, pin, light, finish }: Sample) {
  const [a, b, t] = typeof pin === 'number' ? [pin, pin, 0] : pin;
  const i = m.vert(x * .001, y * .001, z * .001, col, [a, b], [1 - t, t], light);
  if (finish !== undefined) m.fin[i] = finish;
  return i;
}

/** A panel with a real shared seam when looped. Columns to the right and rows up
 * face the portrait camera (-Z). Flip for the back or a mirrored panel. */
export function panel(m: MeshBuilder, cols: number, rows: number, sample: (u: number, v: number, i: number, j: number) => Sample, loop = false, flip = false) {
  const first = m.fin.length, stride = loop ? cols : cols + 1;
  const start = m.idx.length;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < stride; i++) stitch(m, sample(i / cols, j / rows, i, j));
    if (!j) continue;
    for (let i = 0; i < cols; i++) {
      const a = first + (j - 1) * stride + i, b = first + (j - 1) * stride + (i + 1) % stride;
      if (flip) m.idx.push(a, b, a + stride, b, b + stride, a + stride);
      else m.idx.push(a, a + stride, b, b, a + stride, b + stride);
    }
  }
  if (m.street && cols >= 6) {
    // The end rows are fitted to the adjacent garment. Keep them on both
    // sides of the lining. Skip arcs on the way round and rows in between.
    m.copyUncut(start);
    const nx = Math.ceil(cols / 2), ny = rows > 3 ? Math.ceil(rows / 2) : rows;
    const at = (i: number, j: number) =>
      first + Math.round(j * rows / ny) * stride + Math.round(i * cols / nx) % stride;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      if (flip) m.street.push(a, b, c, b, d, c);
      else m.street.push(a, c, b, b, c, d);
    }
  }
  return first;
}

/** Fine swept piping, folds, finger tips and hair. The first radius is in the
 * image plane when possible. Transport the section to keep highlights continuous. */
export function cord(m: MeshBuilder, path: Array<[number,number,number,number,number?]>, col: number,
                     pin: Pin | ((j: number) => Pin), sides = 6, finish?: number, shade = .8) {
  const tangent = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  panel(m, sides, path.length - 1, (t, _, i, j) => {
    if (!i) {
      const a = path[Math.max(j - 1, 0)], b = path[Math.min(path.length - 1, j + 1)];
      tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!j) {
        if (Math.abs(tangent.z) < .95) u.set(-tangent.y, tangent.x, 0);
        else u.set(1, 0, 0);
      }
      v.crossVectors(u, tangent).normalize();
      u.crossVectors(tangent, v).normalize();
    }
    const [x, y, z, r, d = r] = path[j], a = 2 * Math.PI * t, h = Math.cos(a) * r, l = Math.sin(a) * d;
    return { p: [x + u.x*h + v.x*l, y + u.y*h + v.y*l, z + u.z*h + v.z*l],
      col, pin: typeof pin === 'function' ? pin(j) : pin, finish, light: mix(shade, 1.16, Math.abs(Math.cos(a + .4))) };
  }, true);
}

export function bead(m: MeshBuilder, p: V, radii: V, col: number, bone: number, sides = 7, stacks = 5) {
  m.blob([p[0] * .001, p[1] * .001, p[2] * .001], radii[0] * .001, radii[1] * .001, radii[2] * .001, col, bone, sides, stacks);
}
