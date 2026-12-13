import * as THREE from 'three';
import { B, buildHumanoid, type BoneId, type HumanoidBody } from '../entities/humanoidBody';
import { HumanoidAnimator } from '../entities/humanoidAnim';
import { CourierCuff } from './courierCuff';
import { BOW_POSE, type Grip } from './viewmodel';

const fingers = [
  ['knuckleL', 'middleL', 'tipL', 'thumbL'],
  ['knuckleR', 'middleR', 'tipR', 'thumbR'],
] as const satisfies readonly (readonly BoneId[])[];
const fingerBones = fingers.flat();
const arm = new Set<number>([B.armL, B.foreL, B.handL, B.armR, B.foreR, B.handR,
  ...fingerBones.map(name => B[name])]);
const slices = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Share the exact skin, stitches and finish attributes of the equipped body. */
export function courierSleeves(source: THREE.BufferGeometry) {
  const found = slices.get(source);
  if (found) return found;
  const bones = source.getAttribute('skinIndex');
  const influence = source.getAttribute('skinWeight');
  const sourceFaces = source.getIndex();
  const included = new Uint8Array(bones.count);
  for (let i = 0; i < bones.count; i++) {
    let weight = 0;
    for (let j = 0; j < bones.itemSize; j++) {
      if (arm.has(bones.getComponent(i, j))) weight += influence.getComponent(i, j);
    }
    included[i] = Number(weight >= 0.32);
  }
  const faces: number[] = [];
  for (let i = 0, end = sourceFaces?.count ?? bones.count; i < end; i += 3) {
    const a = sourceFaces?.getX(i) ?? i;
    const b = sourceFaces?.getX(i + 1) ?? i + 1;
    const c = sourceFaces?.getX(i + 2) ?? i + 2;
    if (included[a] || included[b] || included[c]) faces.push(a, b, c);
  }
  const mesh = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) mesh.setAttribute(name, attr);
  mesh.setIndex(faces);
  slices.set(source, mesh);
  return mesh;
}

export class CourierEye {
  readonly body: HumanoidBody;
  readonly cuff: CourierCuff;
  private readonly animator: HumanoidAnimator;
  private current?: THREE.BufferGeometry;
  private readonly along = new THREE.Vector3();
  private readonly down = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly contact = new THREE.Vector3();
  private readonly wrist = new THREE.Vector3();

  constructor(private readonly source: HumanoidBody) {
    this.body = buildHumanoid(source.outfit, { hero: true });
    this.animator = new HumanoidAnimator(this.body);
    const { mesh, bones } = this.body;
    mesh.name = 'courier-eye-arms';
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    // The same finish and journey uniforms, without fading like nearby world cloth.
    const material = source.material.clone();
    material.customProgramCacheKey = source.material.customProgramCacheKey;
    material.onBeforeCompile = (shader, renderer) => {
      source.material.onBeforeCompile(shader, renderer);
      if (shader.uniforms.uCoverage) shader.uniforms.uCoverage = { value: 1 };
    };
    mesh.material = this.body.material = material;
    bones.root.position.set(0, -1.721, 0.044);
    bones.chest.rotation.y = -0.15;
    this.cuff = new CourierCuff(bones.foreL, material);
    this.fit();
  }

  pose(hold: THREE.Matrix4, nockY: number, release: number) {
    this.fit();
    this.place(0, BOW_POSE.l, hold, 0, 0);
    this.place(1, BOW_POSE.r, hold, nockY, release);
    for (const name of fingerBones) this.body.bones[name].quaternion.copy(this.source.bones[name].quaternion);
  }

  private fit() {
    const source = this.source.mesh.geometry;
    if (this.current !== source) {
      this.body.mesh.geometry = courierSleeves(source);
      this.current = source;
    }
  }

  private place(side: 0 | 1, grip: Grip, hold: THREE.Matrix4, nockY: number, release: number) {
    const sign = side ? 1 : -1;
    const { along, down, across, contact, wrist } = this;
    along.fromArray(grip.axis).normalize();
    contact.fromArray(grip.c);
    down.copy(contact).sub(wrist.fromArray(grip.wrist));
    down.addScaledVector(along, -down.dot(along)).normalize().applyAxisAngle(along, -sign * 0.185);
    across.crossVectors(down, along);
    // The same palm aperture as the world rig. Offset the centre slightly inside
    // the curl, so the palm face stays outside of the held object.
    wrist.copy(contact).addScaledVector(down, -0.075).addScaledVector(along, -0.02)
      .addScaledVector(across, 0.014 * sign);
    wrist.x += release * 0.036;
    wrist.y += nockY - release * 0.085;
    wrist.applyMatrix4(hold);
    along.transformDirection(hold);
    down.transformDirection(hold);
    this.animator.reachHand(side, wrist, along, down, 0);
  }
}
