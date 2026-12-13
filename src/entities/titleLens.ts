import * as THREE from 'three';
import { lerp, smoothstep } from '../core/math';
import { SLEEPER } from '../world/zone';

/** Compose on the distant spire, then translate the lens until the courier occupies
 * the near third. A 32 second drift crosses one boot width either side of the mark.
 * Changing aspect keeps both in view even across a live rotation of the screen. */
export function titleLens(cam: THREE.PerspectiveCamera, at: THREE.Vector3, time: number) {
  const a = cam.aspect;
  const wide = smoothstep(0.78, 1.28, a);
  const drift = Math.sin(time * Math.PI / 16);
  const fov = lerp(56, 44, wide);
  const t = Math.tan(fov * Math.PI / 360);
  const spire = Math.atan2(at.x - SLEEPER.x, at.z - SLEEPER.z);
  const yaw = spire + Math.atan(lerp(0.59, 0.36, wide) * t * Math.min(2.3, a)) + 0.007 * drift;
  const pitch = lerp(0.041, 0.093, wide);
  const dist = lerp(6.35, 5.1, wide);
  const offset = dist * t * Math.min(2.3, a) * lerp(0.036, 0.475, wide) + 0.16 * drift;
  const height = lerp(1.19, 1.18, wide);
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  cam.position.set(at.x + sy * dist - cy * offset, at.y + height, at.z + cy * dist + sy * offset);
  cam.rotation.set(pitch, yaw, 0, 'YXZ');
  if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  cam.updateMatrixWorld();
  return spire;
}
