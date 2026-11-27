// Uzur-Tor's logic skeleton: the same bone hierarchy, offsets and rotation order as the visual
// rig (entities/sleeperRig.ts buildSkeleton), built from bare THREE.Groups so the fight runs the
// same forward kinematics headless and in game. Gameplay reads bone/core/contact positions from
// here; the visual rig is driven with the same Pose and root transform each frame.
//
// If the rig's skeleton offsets change, change BONE_OFFSETS to match.

import * as THREE from 'three';
import { DIM, SLEEPER_SCALE, STAND_HIP, type BoneName, type Pose } from '../entities/sleeperRig';

const S = SLEEPER_SCALE;

export const BONE_NAMES: readonly BoneName[] = [
  'pelvis', 'spine', 'chest', 'head',
  'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
];

/** [parent, x, y, z] in the parent's space. Mirrors SleeperRig.buildSkeleton. */
export const BONE_OFFSETS: Record<BoneName, [BoneName | null, number, number, number]> = {
  pelvis: [null, 0, STAND_HIP, 0],
  spine: ['pelvis', 0, DIM.pelvisH * 0.5, 0],
  chest: ['spine', 0, DIM.abdomen, 0],
  head: ['chest', 0, DIM.chest + 2 * S, -3 * S],
  armL: ['chest', -DIM.shoulderW, DIM.chest * 0.78, 0],
  foreL: ['armL', 0, -DIM.upperArm, 0],
  handL: ['foreL', 0, -DIM.forearm, 0],
  armR: ['chest', DIM.shoulderW, DIM.chest * 0.78, 0],
  foreR: ['armR', 0, -DIM.upperArm, 0],
  handR: ['foreR', 0, -DIM.forearm, 0],
  thighL: ['pelvis', -DIM.hipW, -DIM.pelvisH * 0.2, 0],
  shinL: ['thighL', 0, -DIM.thigh, 0],
  footL: ['shinL', 0, -DIM.shin, 0],
  thighR: ['pelvis', DIM.hipW, -DIM.pelvisH * 0.2, 0],
  shinR: ['thighR', 0, -DIM.thigh, 0],
  footR: ['shinR', 0, -DIM.shin, 0],
};

/** Limb ids in quest order (knuckle-walker: arms are the front legs). */
export type LimbId = 'fl' | 'fr' | 'bl' | 'br';
export const LIMBS: readonly LimbId[] = ['fl', 'fr', 'bl', 'br'];

/** Ground contact of each limb: bone + local point (bottom of the knuckles / middle of the sole). */
export const CONTACT: Record<LimbId, { bone: BoneName; p: [number, number, number] }> = {
  fl: { bone: 'handL', p: [0, -15.5 * S, -4 * S] },
  fr: { bone: 'handR', p: [0, -15.5 * S, -4 * S] },
  bl: { bone: 'footL', p: [0, -7.5 * S, -5 * S] },
  br: { bone: 'footR', p: [0, -7.5 * S, -5 * S] },
};

/** The crown: the broken Fifth Voice spire on its upper back (SleeperRig.buildCrownSpire). */
export const CROWN = { bone: 'chest' as BoneName, p: [0, DIM.chest * 0.9 + 4 * S, 9 * S] as [number, number, number] };

export class BossSkeleton {
  readonly root = new THREE.Group();
  readonly bones = {} as Record<BoneName, THREE.Group>;

  constructor() {
    for (const name of BONE_NAMES) {
      const [parent, x, y, z] = BONE_OFFSETS[name];
      const g = new THREE.Group();
      g.name = name;
      g.position.set(x, y, z);
      g.rotation.order = 'YXZ';
      (parent ? this.bones[parent] : this.root).add(g);
      this.bones[name] = g;
    }
  }

  /** Same rules as SleeperRig.applyPose. */
  applyPose(p: Pose): void {
    const b = this.bones;
    b.pelvis.position.y = p.hipY;
    b.pelvis.position.z = p.hipZ ?? 0;
    for (let i = 0; i < BONE_NAMES.length; i++) {
      const k = BONE_NAMES[i];
      const r = p[k];
      if (r) b[k].rotation.set(r[0], r[1], r[2]);
    }
  }

  /**
   * Set the root transform and refresh every bone matrix. Rotation order YXZ: yaw, then pitch
   * (+ raises the front, -z) and roll (+ raises the right side, +x) to follow sloping ground.
   */
  place(x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0): void {
    this.root.position.set(x, y, z);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.set(pitch, yaw, roll);
    this.root.updateMatrixWorld(true);
  }

  /** World position of a bone-local point (call after place()). */
  point(bone: BoneName, lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(lx, ly, lz).applyMatrix4(this.bones[bone].matrixWorld);
  }

  contact(limb: LimbId, out: THREE.Vector3): THREE.Vector3 {
    const c = CONTACT[limb];
    return this.point(c.bone, c.p[0], c.p[1], c.p[2], out);
  }
}
