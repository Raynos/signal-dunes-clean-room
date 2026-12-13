import * as THREE from 'three';
import { type Area, type Batch, M, S, tubeGeo } from './kit';

const bronze = { surf: S.METAL, color: 0x71523b, color2: 0xae7c46, ground: null };
const timber = { surf: S.WOOD, color: 0x5f4127, color2: 0x926b46, ground: null, round: true };
const rope = { ...timber, color: 0xad875b, color2: 0xcdab75, close: true };
const tau = 2 * Math.PI;

/** The amber shade sits inside a frame with an open crown and six caged faces. */
export function oilLantern(b: Batch, x: number, y: number, z: number, s: number, detail: boolean) {
  const nodes = 6;
  const cage = { ...bronze, cutaway: true };
  const wick = new THREE.Vector4(x, y + .127 * s, z, 1);
  if (b.xf) wick.applyMatrix4(b.xf);
  wick.w = s;
  (b.oilWicks ??= []).push(wick);
  b.cyl(x, y - .015 * s, z, .105 * s, .064 * s, .058 * s, { ...cage, seg: nodes });
  b.cyl(x, y + .040 * s, z, .089 * s, .086 * s, .174 * s, {
    surf: S.GLASS, ground: null, color: 0xefa34d, glow: 1.68, seg: nodes, cutaway: true,
  });
  b.cyl(x, y + .212 * s, z, .102 * s, .102 * s, .021 * s, { ...cage, seg: nodes });
  b.cyl(x, y + .233 * s, z, .030 * s, .114 * s, .079 * s, { ...cage, seg: nodes });
  b.beam(x, y + .301 * s, z, x, y + .347 * s, z, .024 * s, cage);
  if (!detail) return;
  const hanger = new THREE.TorusGeometry(.038 * s, .006 * s, 5, 9);
  b.add(hanger, M(x, y + .346 * s, z), { ...cage, close: true });
  hanger.dispose();
  for (let i = 0; i < nodes; i++) {
    const angle = i * tau / nodes, next = angle + tau / nodes;
    const left = [Math.cos(angle), Math.sin(angle)], right = [Math.cos(next), Math.sin(next)];
    const at = (u: number, h: number) => [
      x + s * .104 * (left[0] + (right[0] - left[0]) * u),
      y + s * h,
      z + s * .104 * (left[1] + (right[1] - left[1]) * u),
    ] as const;
    b.beam(...at(0, .031), ...at(0, .231), .018 * s, cage);
    for (const sign of [1, -1]) {
      const u = (1 + sign) * .5;
      b.beam(...at(u, .055), ...at(.5, .137), .0081 * s, { ...cage, close: true });
      b.beam(...at(.5, .137), ...at(u, .215), .0081 * s, { ...cage, close: true });
    }
  }
}

function lashing(b: Batch, x: number, y: number, z: number, radius: number, seed: number, turns: number) {
  const n = turns * 7;
  const cord = Array.from({ length: n + 1 }, (_, i) => {
    const a = seed + i / n * tau * turns;
    const r = radius + .0035 * Math.sin(i * .81);
    return new THREE.Vector3(x + Math.sin(a) * r, y + i / n * .113, z + Math.cos(a) * r);
  });
  const twist = tubeGeo(cord, .0105, 5, { caps: false });
  b.add(twist, null, rope);
  twist.dispose();
  const last = cord[n];
  b.beam(last.x, last.y, last.z, last.x + .084, last.y - .102, last.z + .049, .011, rope);
}

export function streetLamp(A: Area, x: number, z: number, h = 3.1, yaw = 0) {
  const b = A.props, y = A.h(x, z);
  b.frame(x, y, z, yaw, () => {
    const trunk = tubeGeo([
      new THREE.Vector3(-.018, -.23, .008), new THREE.Vector3(.009, h * .26, -.019),
      new THREE.Vector3(-.028, h * .57, -.013), new THREE.Vector3(.034, h * .83, .015),
      new THREE.Vector3(.045, h + .123, .039),
    ], (t) => .095 - t * .031, 7, { caps: true });
    b.add(trunk, null, { ...timber, ground: y });
    trunk.dispose();
    b.beam(-.156, h - .021, .03, .776, h + .14, .015, .048, timber);
    b.beam(.019, h - .337, .024, .36, h + .027, .011, .035, timber);
    b.beam(.634, h + .112, .018, .634, h - .172, .018, .012, bronze);
    oilLantern(b, .634, h - .603, .018, 1.27, true);
    lashing(b, .037, h - .116, .029, .082, 1.7, 4);
    lashing(b, -.024, h * .60, -.014, .082, .2, 3);
  });
  A.post(x, y, z, h, .1);
}
