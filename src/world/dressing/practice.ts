import * as THREE from 'three';
import { G } from '../../core/g';
import type { Targets, TrainingTarget } from '../../worldlogic/targets';
import type { LastwaterLife } from '../../worldlogic/life';
import { Batch, DUST, makePropMaterial, S, sheetGeo } from './kit';
import { PAL } from './furniture';

const COLOUR = [PAL.madder, PAL.indigo, 0x725b45] as const;
const UP = new THREE.Vector3(0, 1, 0);
const vec = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const cloth = (color: number) => ({ surf: S.CLOTH, color, ground: null, double: true });
const wood = { surf: S.WOOD, color: PAL.woodDark, ground: null };

interface Display {
  target: TrainingTarget;
  hinge: THREE.Group;
  foot?: THREE.Mesh;
  yaw: number;
  line?: THREE.Mesh;
  mast?: THREE.Vector3;
}

function makeFace(paint: number, mark: boolean): THREE.Mesh {
  const face = new Batch(paint);
  face.beam(0, 0.09, 0, 0, 1.53, 0, 0.11, wood);
  face.beam(0, 1.3, -0.02, 0, 1.3, -0.26, 0.1, wood);
  const band = (z: number, radius: number, color: number, depth: number) => {
    face.cyl(0, 1.18, z, radius, radius, depth, { rx: Math.PI / 2, seg: 32, color, surf: S.CLOTH, ground: null, tint: 0.025 });
  };
  band(-0.12, 0.50, 0x816644, 0.19);
  band(0.071, 0.47, 0xa88756, 0.018);
  band(0.090, 0.335, paint, 0.013);
  band(0.104, 0.247, 0xc5ad80, 0.013);
  band(0.118, 0.132, paint, 0.013);
  band(0.132, 0.054, 0xab874e, 0.016);
  for (let i = 0; i < 23; i++) {
    const a = i * Math.PI * 2 / 23;
    const x = Math.cos(a), y = Math.sin(a);
    face.beam(x * 0.44, 1.18 + y * 0.44, 0.111, x * 0.49, 1.18 + y * 0.49, 0.068, 0.014,
      { ...wood, color: i % 3 ? 0xb6a374 : 0x8a734e, round: true });
  }
  if (mark) {
    for (const x of [-0.05, 0, 0.05]) face.box(x, 1.15, 0.159, 0.01, 0.08, 0.004, { ...cloth(0xbfa66a), rz: x });
  }
  return face.build(makePropMaterial(DUST.sand), mark ? 'painted range mark' : 'woven clasp target');
}

function makeStand(): THREE.Mesh {
  const b = new Batch(22);
  b.beam(-0.38, 0.03, 0.11, 0, 0.15, 0, 0.09, wood);
  b.beam(0.37, 0.03, 0.11, 0, 0.15, 0, 0.09, wood);
  b.beam(0, 0.035, -0.45, 0, 0.14, 0, 0.075, wood);
  for (const x of [-0.13, 0.13]) {
    b.box(x, 0.01, 0, 0.12, 0.25, 0.2, { ...wood, taper: 0.15 });
    b.cyl(x, 0.17, 0.03, 0.045, 0.045, 0.14, { seg: 9, rz: Math.PI / 2, color: 0x67563d, surf: S.METAL, ground: null });
  }
  return b.build(makePropMaterial(DUST.sand), 'wooden target hinge');
}

function makeKite(paint: number): THREE.Mesh {
  const b = new Batch(paint);
  const peak = vec(0, 1.13), left = vec(-0.62, 0.57), right = vec(0.62, 0.57), toe = vec(0, -0.41), fold = vec(0, 0.60, 0.105);
  for (const [outer, tone] of [[left, paint], [right, 0xc6a167]] as const) {
    const leaf = sheetGeo(peak, outer, toe, fold, 5, 5, { sag: 0.025 });
    b.add(leaf, null, { ...cloth(tone), sway: (_x, y) => 0.15 + Math.max(0, 0.62 - y) * 0.25 });
    leaf.dispose();
    b.beam(peak.x, peak.y, peak.z, outer.x, outer.y, outer.z, 0.019, { ...wood, color: PAL.woodPale });
    b.beam(outer.x, outer.y, outer.z, toe.x, toe.y, toe.z, 0.014, { ...wood, color: PAL.woodPale });
  }
  b.beam(peak.x, peak.y, peak.z, toe.x, toe.y, toe.z, 0.019, { ...wood, color: PAL.wood });
  b.beam(left.x, left.y, left.z, right.x, right.y, right.z, 0.015, { ...wood, color: PAL.wood });
  for (const x of [-0.1, 0.1]) b.box(x, 0.45, -0.029, 0.032, 0.24, 0.008, { ...cloth(PAL.indigo), rz: -x * 5 });
  b.box(0, 0.36, -0.029, 0.26, 0.028, 0.008, cloth(PAL.indigo));
  b.beam(0, -0.38, 0, 0.08, -1.26, 0.08, 0.009, { ...wood, color: PAL.rope, sway: 0.5 });
  for (let i = 0; i < 3; i++) b.box((i % 2 ? 1 : -1) * 0.07, -0.65 - i * 0.25, 0.035 * i, 0.23, 0.115, 0.008,
    { ...cloth(i % 2 ? paint : PAL.cream), rz: 0.26 * (i % 2 ? 1 : -1), sway: 0.45 + 0.22 * i });
  return b.build(makePropMaterial(DUST.sand), 'folded paper and reed kite');
}

/** The range uses the gameplay actor for every target and a tether from the actual mast. */
export function buildPracticeDressing(parent: THREE.Object3D, targets: Targets, life: LastwaterLife): (dt: number) => void {
  const stand = makeStand();
  const threadGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 5);
  const threadMat = new THREE.MeshLambertMaterial({ color: 0x755536 });
  const recovered = new THREE.Group();
  recovered.name = 'the kite carried to Brask';
  const folded = makeKite(PAL.madder);
  folded.position.y = -0.22;
  recovered.add(folded);
  recovered.scale.set(0.42, 0.63, 0.75);
  parent.add(recovered);
  const displays: Display[] = targets.list.map((target, i) => {
    const hinge = new THREE.Group();
    const mark = target.def.step === 'marks';
    const fly = !!target.def.fly;
    const yaw = mark ? Math.atan2(34 - target.def.x, -126 - target.def.z) : 3.74 + 0.12 * (i % 3);
    target.root.rotation.y = yaw;
    hinge.add(fly ? makeKite(COLOUR[i % COLOUR.length]) : makeFace(COLOUR[i % COLOUR.length], mark));
    target.root.add(hinge);
    if (!fly) {
      const foot=stand.clone();
      target.root.add(foot);
      return { target, hinge, yaw, foot };
    }
    const line = new THREE.Mesh(threadGeo, threadMat);
    line.visible = false;
    parent.add(line);
    const j = target.def.id === 'kite_1' ? 0 : 1;
    const x = 27.2 + j * 1.8, z = 40.6 - j * 1.6;
    return { target, hinge, yaw, line, mast: vec(x - 0.21, G.terrain.heightAt(x, z) + 4.92, z) };
  });
  let t = 0;
  const endpoint = new THREE.Vector3(), axis = new THREE.Vector3();
  return (dt) => {
    t += dt;
    const kit = life.recoveredKite;
    recovered.visible = kit.visible;
    if (kit.visible) {
      recovered.position.copy(kit.pos);
      recovered.rotation.set(0.24, kit.yaw + 2.97, -0.39 + Math.sin(t * 5) * 0.12);
    }
    for (const { target, hinge, yaw, line, mast, foot } of displays) {
      if (!target.def.fly) {
        // Preserve the complete face and falling motion downrange.
        // Only the little wooden foot can disappear beyond the range.
        if(foot)foot.visible=!G.camera || G.camera.position.distanceToSquared(target.pos)<78**2;
        const u = Math.min(1, target.fallingFor / 0.52);
        hinge.rotation.x = 1.29 * u * (2 - u) + Math.sin(u * 7.2) * u * (1 - u) * 0.12;
        continue;
      }
      const fall = Math.min(1, target.fallingFor / 1.42);
      const a = t * 1.24 + yaw;
      target.root.rotation.y = yaw + Math.sin(a * 0.75) * (0.25 + 1.5 * fall);
      hinge.rotation.z = Math.sin(a) * (0.16 + fall * 0.54);
      hinge.rotation.x = -0.18 + fall * 1.48;
      if (!line || !mast) continue;
      line.visible = target.targetable;
      if (!line.visible) continue;
      endpoint.copy(target.pos).y += 0.55;
      axis.subVectors(endpoint, mast);
      line.scale.y = axis.length();
      line.position.copy(mast).lerp(endpoint, 0.5);
      line.quaternion.setFromUnitVectors(UP, axis.normalize());
    }
  };
}
