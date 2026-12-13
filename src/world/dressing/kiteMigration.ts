import * as THREE from 'three';
import { G } from '../../core/g';
import { atmo, U } from '../../render/atmosphere';

const COUNT = 12;

/** Visible advance flock. The hunt creates the real birds only on reaching their clearing. */
export function buildKiteMigration(parent: THREE.Object3D): () => void {
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.12, 0.27, 0.048, -0.18, 0.67, 0.02, -0.29, 1.08, 0, -0.21, 0.94, 0, -0.08,
    0.82, -0.014, -0.075, 0.85, -0.02, 0.008, 0.64, -0.015, 0.016, 0.66, -0.02, 0.074, 0.30, 0.01, 0.15, 0, 0, 0.10,
  ], 3));
  wing.setIndex([0, 1, 10, 1, 9, 10, 1, 2, 9, 2, 8, 9, 2, 7, 8, 2, 6, 7, 2, 5, 6, 2, 4, 5, 2, 3, 4]);
  wing.computeVertexNormals();
  const feather = atmo(new THREE.MeshBasicMaterial({ color: 0x332d34, side: THREE.DoubleSide }));
  const dark = atmo(new THREE.MeshBasicMaterial({ color: 0x211c22, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
  const flights = new THREE.InstancedMesh(wing, feather, COUNT * 2);
  const silhouettes = new THREE.InstancedMesh(wing, dark, COUNT * 2);
  const bodies = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), feather, COUNT);
  const flock = new THREE.Group();
  flock.name = 'Migrating carrion kites';
  flock.visible = false;
  flock.add(flights, silhouettes, bodies);
  for (const m of [flights, silhouettes, bodies]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  parent.add(flock);

  const part = new THREE.Object3D();
  part.rotation.order = 'YXZ';
  const groundNormal = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const tilt = new THREE.Quaternion();
  return () => {
    const event = G.happenings?.active;
    const active = event?.id === 'kite_migration' && G.quests?.currentStep(event.questId)?.id === 'approach';
    flock.visible = active;
    if (!active) return;
    const { x, z } = event.site;
    const floor = G.terrain.heightAt(x, z);
    const sun = U.uSunDir.value;
    const sunHeight = Math.max(0.18, sun.y);
    const t = event.elapsed;
    for (let i = 0; i < COUNT; i++) {
      const seed = i * 2.39996;
      const angle = seed + t * (0.16 + i % 3 * 0.015);
      const r = 12 + i % 4 * 3.25;
      const px = x + Math.sin(angle) * r;
      const pz = z + Math.cos(angle) * (r + 3.3);
      const py = floor + 21 + i % 5 * 2.05 + Math.sin(seed + t) * 1.5;
      const yaw = Math.atan2(-Math.cos(angle) * r, Math.sin(angle) * (r + 3.3));
      const size = 0.85 + (i % 5) * 0.12;
      const span = (py - floor) / sunHeight;
      const sx = px - sun.x * span, sz = pz - sun.z * span;
      const sy = G.terrain.heightAt(sx, sz) + 0.06;
      G.terrain.normalAt(sx, sz, groundNormal, 0.65);
      tilt.setFromUnitVectors(up, groundNormal);
      const stroke = Math.sin(t * 4.15 + seed) * (0.22 + Math.sin(t * 0.48 + i) * 0.17);
      for (const [j, side] of [-1, 1].entries()) {
        part.position.set(px, py, pz);
        part.rotation.set(0, yaw, side * stroke - 0.19);
        part.scale.set(size * side, size, size);
        part.updateMatrix();
        flights.setMatrixAt(i * 2 + j, part.matrix);
        part.position.set(sx, sy, sz);
        part.rotation.set(0, yaw, 0);
        part.quaternion.premultiply(tilt);
        part.scale.set(size * side * 1.23, 1, size * 1.24);
        part.updateMatrix();
        silhouettes.setMatrixAt(i * 2 + j, part.matrix);
      }
      part.position.set(px, py, pz);
      part.rotation.set(0, yaw, -0.19);
      part.scale.set(0.09 * size, 0.075 * size, 0.37 * size);
      part.updateMatrix();
      bodies.setMatrixAt(i, part.matrix);
    }
    flights.instanceMatrix.needsUpdate = true;
    silhouettes.instanceMatrix.needsUpdate = true;
    bodies.instanceMatrix.needsUpdate = true;
  };
}
