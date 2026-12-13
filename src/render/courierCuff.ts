import * as THREE from 'three';
import { MeshBuilder } from '../entities/humanoidKit';
import { bead, cord } from '../entities/tailor';

const down = new THREE.Vector3(0, -1, 0);
const outward = new THREE.Vector3(-0.87, 0, -0.49).normalize();
const cuffClearance = 0.17;
let geometry: THREE.BufferGeometry;

function tallyGeometry() {
  if (geometry) return geometry;
  const m = new MeshBuilder();
  m.sub = 1;
  const leather = 0x543225, copper = 0xa4794a, lip = 0xd59a52;
  const glaze = 0x267a79, raised = 0x9bc7b1;
  m.finish.set(copper, 2).set(lip, 2).set(raised, 0);
  cord(m, [[0, 1, 0, 2.1], [-3, -4, 1, 2.2], [-4, -10, 1, 1.5], [0, -16, 0, 1.8]], leather, 0, 7, 1);
  cord(m, [[0, 1, 0, 2.1], [3, -4, -1, 2.2], [3, -10, -1, 1.5], [0, -16, 0, 1.8]], leather, 0, 7, 1);
  bead(m, [0, -15, 0], [4.6, 3.35, 4.2], lip, 0, 9, 4);
  // A flattened copper housing, its inset the colour of old signal glass.
  bead(m, [0, -33, 0], [11.6, 16, 3.3], copper, 0, 12, 7);
  for (const side of [-1, 1]) {
    bead(m, [0, -34, 2.5 * side], [8.8, 10.9, 1.1], glaze, 0, 12, 6);
    cord(m, [[-5, -35, 3.3 * side, .6], [-2, -31, 3.6 * side, .8],
      [0, -30, 3.6 * side, .7], [2, -33, 3.6 * side, .8], [5, -34, 3.3 * side, .6]],
    raised, 0, 6, 0);
    bead(m, [0, -41.1, 3.3 * side], [1.65, 1.85, .75], raised, 0, 7, 4);
  }
  geometry = m.build();
  geometry.deleteAttribute('skinIndex');
  geometry.deleteAttribute('skinWeight');
  return geometry;
}

/** Keep the end of the cord outside the cuff's rolled edge. */
function clearCuff(direction: THREE.Vector3) {
  direction.normalize();
  const edge = direction.dot(outward);
  if (edge < cuffClearance) direction.addScaledVector(outward, cuffClearance - edge).normalize();
  return direction;
}

export class CourierCuff {
  readonly mesh: THREE.Mesh;
  private started = false;
  private readonly last = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  private readonly drift = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly pull = new THREE.Vector3();
  private readonly swing = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly deviation = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();

  constructor(private readonly forearm: THREE.Bone, finish: THREE.Material) {
    this.mesh = new THREE.Mesh(tallyGeometry(), finish);
    this.mesh.name = 'courier-cuff-tally';
    this.mesh.position.set(-.048, -.224, -.021);
    forearm.add(this.mesh);
  }

  reset() { this.started = false; }

  update(dt: number) {
    if (dt <= 0) return;
    const { anchor, last, drift, speed, target, pull, swing, direction, deviation, rotation } = this;
    this.mesh.getWorldPosition(anchor);
    this.forearm.getWorldQuaternion(rotation).invert();
    target.copy(down);
    if (!this.started || anchor.distanceToSquared(last) > 4 || dt > .12) {
      drift.set(0, 0, 0);
      swing.set(0, 0, 0);
      direction.copy(clearCuff(target.applyQuaternion(rotation)));
      this.started = true;
    } else {
      speed.copy(anchor).sub(last).multiplyScalar(1 / dt);
      pull.copy(drift).sub(speed).multiplyScalar(.48).clampLength(0, 1.35);
      drift.lerp(speed, 1 - Math.exp(-dt * 15));
      clearCuff(target.add(pull).applyQuaternion(rotation));
      // Exact critically damped spring. The tally settles after the wrist.
      const omega = 14;
      const decay = Math.exp(-dt * omega);
      deviation.copy(direction).sub(target);
      swing.addScaledVector(deviation, omega);
      direction.copy(target).addScaledVector(deviation, decay).addScaledVector(swing, dt * decay);
      swing.multiplyScalar(decay * (1 - dt * omega)).addScaledVector(deviation, -omega * decay);
    }
    last.copy(anchor);
    this.mesh.quaternion.setFromUnitVectors(down, clearCuff(target.copy(direction)));
  }
}
