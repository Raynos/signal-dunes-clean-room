// Geometry reduction runs once on the *finished* landform. Simplifying the individual
// frustum tiles would leave daylight between them. No source vertex or physics index
// changes. Terrace, shadow and ray hits continue to read the full resolution survey.
import { MeshoptSimplifier as opt } from 'three/addons/libs/meshopt_simplifier.module.js';
import type { BufferGeometry } from 'three';

type Index = Uint16Array | Uint32Array;
export const cuts = [.12, .32];
let enabled = false;
export async function prepareGeology() {
  if (opt.supported) {
    try { await opt.ready; enabled = true; }
    catch { /* the full survey is also valid on its own */ }
  }
}

export function cliffIndices(g: BufferGeometry) {
  if (!enabled || !g.index || g.index.count < 5400) return [];
  const xyz = g.getAttribute('position');
  const src = g.index.array;
  if (!(src instanceof Uint16Array || src instanceof Uint32Array)
      || xyz.itemSize !== 3 || !(xyz.array instanceof Float32Array)) return [];
  let input: Index = src;
  const out: Index[] = [];
  // Bound cumulative error when taking the second cut from the first.
  let error = 0;
  for (const budget of cuts) {
    const [next, residual]: [Index, number] = opt.simplify(
      input, xyz.array, 3, Math.floor(input.length / 16) * 3, budget - error,
      ['ErrorAbsolute', 'RegularizeLight']
    );
    error += Math.min(budget - error, residual);
    input = next;
    out.push(input);
  }
  return out;
}
