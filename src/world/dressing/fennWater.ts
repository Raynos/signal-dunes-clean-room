import * as THREE from 'three';
import { G } from '../../core/g';
import { FENN_CUP, FENN_STALL, fennServingPhase } from '../townTrades';
import type { Area } from './kit';

const RINGS = 7;
const SIDES = 5;

/** Visible only when the actual jug hangs over the serving cup. */
export function makeServingStream(A: Area, parent: THREE.Object3D): (near: boolean) => void {
  const mouth = new THREE.Vector3();
  const cup = new THREE.Vector3(FENN_CUP.x, A.h(FENN_STALL.x, FENN_STALL.z) + FENN_CUP.surface + FENN_CUP.waterline, FENN_CUP.z);
  const positions = new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry().setAttribute('position', positions);
  const triangles: number[] = [];
  for (let i = 0; i + 1 < RINGS; i++) for (let j = 0; j < SIDES; j++) {
    const a = i * SIDES + j, b = i * SIDES + (j + 1) % SIDES;
    triangles.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
  }
  geometry.setIndex(triangles);
  const material = new THREE.MeshStandardMaterial({
    color: 0xb3bcad, roughness: .20, metalness: .08, transparent: true, opacity: .57,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const water = new THREE.Mesh(geometry, material);
  water.name = 'lastwater:fenn-serve';
  water.visible = false;
  // A new lip position is copied before each visible pass.
  water.frustumCulled = false;
  parent.add(water);
  return (near) => {
    const actor = near ? G.npcs?.get('fenn') : null;
    const pose = actor?.body?.pose;
    if (!actor || !pose || actor.path.moving || pose.action === 'talk' || pose.task !== 'pour_cups') {
      water.visible = false;
      return;
    }
    const phase = fennServingPhase(pose.taskTime ?? 0);
    const active = phase > .39 && phase < .65 && actor.body?.point('tool_tip', mouth);
    const dx = cup.x - mouth.x, dz = cup.z - mouth.z, dy = mouth.y - cup.y;
    water.visible = !!active && dy > .09 && dy < .64 && dx * dx + dz * dz < .13 ** 2;
    if (!water.visible) return;
    const life = Math.min(1, (phase - .39) * 49, (.65 - phase) * 26);
    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1), fall = t * (.19 + .81 * t);
      const swell = Math.sin(t * 12 - phase * 77);
      const r = life * (.011 - .006 * fall + .002 * swell);
      for (let j = 0; j < SIDES; j++) {
        const a = j * 2 * Math.PI / SIDES;
        positions.setXYZ(i * SIDES + j, mouth.x + dx * t + r * Math.cos(a), mouth.y - dy * fall,
          mouth.z + dz * t + r * Math.sin(a));
      }
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
  };
}
