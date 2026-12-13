import * as THREE from 'three';
import { G } from '../../core/g';
import { atmo } from '../../render/atmosphere';

const rings = 14;
const sides = 5;

export class NettleBraid {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly points = Array.from({ length: rings }, () => new THREE.Vector3());
  private readonly verts = new THREE.Float32BufferAttribute(new Float32Array(rings * sides * 2 * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  private readonly normals = new THREE.Float32BufferAttribute(new Float32Array(rings * sides * 2 * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  private readonly right = new THREE.Vector3();
  private readonly left = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private readonly radial = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(parent: THREE.Object3D) {
    const geometry = new THREE.BufferGeometry();
    const inds: number[] = [], colors: number[] = [];
    const dye = new THREE.Color();
    const palette = [0xcc9e60, 0x986041, 0x9a5239];
    for (let part = 0; part < 2; part++) {
      for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
        const a = (part * rings + i) * sides + j;
        const b = a - j + (j + 1) % sides;
        if (i) inds.push(a - sides, b - sides, a, a, b - sides, b);
        dye.setHex(palette[(i + j + part) % 3]);
        colors.push(dye.r, dye.g, dye.b);
      }
    }
    geometry.setIndex(inds);
    geometry.setAttribute('position', this.verts);
    geometry.setAttribute('normal', this.normals);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const material = atmo(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }), { rim: .16 });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'Nettle’s working braid';
    this.mesh.visible = false;
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), .92);
    parent.add(this.mesh);
  }

  update(eye?: THREE.Vector3): void {
    this.mesh.visible = false;
    const nettle = G.npcs?.get('nettle');
    const hands = nettle?.body;
    const pose = hands?.pose;
    const phase = pose?.gesture;
    if (!nettle || !hands || pose.action !== 'work' ||
      (phase !== 'braid_lash' && phase !== 'test_knot') ||
      (eye && eye.distanceToSquared(nettle.pos) > 18 ** 2) ||
      !hands.point('hand_r', this.right) || !hands.point('hand_l', this.left)) return;

    this.mesh.visible = true;
    this.mesh.geometry.boundingSphere!.center.copy(nettle.pos).y += 1.06;
    this.forward.set(-Math.sin(nettle.yaw), 0, -Math.cos(nettle.yaw));
    const reach = this.right.distanceTo(this.left);
    const slack = Math.max(.014, .103 - .119 * reach);
    for (let i = 0; i < rings; i++) {
      const t = i / (rings - 1), sag = 4 * t * (1 - t);
      this.points[i].lerpVectors(this.right, this.left, t).addScaledVector(this.forward, .036 * sag);
      this.points[i].y -= slack * sag;
    }
    this.write(0, .022, .019);

    const pull = Math.sin((pose.taskTime ?? 0) * 2.38) * .043;
    for (let i = 0; i < rings; i++) {
      const t = i / (rings - 1);
      this.points[i].copy(this.left).addScaledVector(this.forward, (.215 + pull) * Math.sin(2.3 * t));
      this.points[i].x += (.132 * this.forward.z + pull) * t;
      this.points[i].z -= .132 * this.forward.x * t;
      this.points[i].y -= .36 * t ** 1.22;
    }
    this.write(rings, .019, .006);
    this.verts.needsUpdate = this.normals.needsUpdate = true;
  }

  private write(offset: number, start: number, tip: number): void {
    for (let i = 0; i < rings; i++) {
      const p = this.points[i];
      this.tangent.subVectors(this.points[Math.min(rings - 1, i + 1)], this.points[Math.max(0, i - 1)]).normalize();
      this.radial.crossVectors(this.tangent, this.forward).normalize();
      this.up.crossVectors(this.tangent, this.radial).normalize();
      const r = start + (tip - start) * i / (rings - 1);
      for (let j = 0; j < sides; j++) {
        const a = Math.PI * 2 * j / sides + i * .27;
        const x = this.radial.x * Math.cos(a) + this.up.x * Math.sin(a);
        const y = this.radial.y * Math.cos(a) + this.up.y * Math.sin(a);
        const z = this.radial.z * Math.cos(a) + this.up.z * Math.sin(a);
        const n = (offset + i) * sides + j;
        this.verts.setXYZ(n, p.x + r * x, p.y + r * y, p.z + r * z);
        this.normals.setXYZ(n, x, y, z);
      }
    }
  }
}
