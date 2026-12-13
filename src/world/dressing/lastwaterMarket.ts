import * as THREE from 'three';
import { G } from '../../core/g';
import { mulberry32, type Rng } from '../../core/math';
import { POOL } from '../zone';
import { type Area, Batch, latheGeo, M, makePropMaterial, S, tubeGeo } from './kit';
import { loomPanel } from './shelter';

type Point = [number, number, number];

const plaster = { surf: S.PLASTER, ground: null };
const stone = { surf: S.STONE, ground: null };
const wood = { surf: S.WOOD, ground: null, color: 0x795033, color2: 0x9a7148, round: true };
const hemp = { surf: S.WOOD, ground: null, color: 0xc2975f, color2: 0xe4b37a, close: true };
const bronze = { surf: S.METAL, ground: null, color: 0x815337 };
const pi = Math.PI;

// Wheel-thrown profiles run from the foot, round the shoulder and lip, and back into the mouth.
const JARS: [number, number][][] = [
  [[0, 0], [.146, 0], [.16, .035], [.265, .13], [.313, .285], [.31, .44], [.272, .555],
    [.228, .617], [.168, .667], [.136, .73], [.141, .796], [.171, .829], [.177, .864], [.154, .885],
    [.129, .865], [.109, .78], [.102, .685], [.057, .36], [0, .29]],
  [[0, 0], [.115, 0], [.119, .03], [.169, .08], [.206, .21], [.207, .366], [.184, .485],
    [.144, .588], [.106, .66], [.086, .742], [.088, .817], [.11, .852], [.102, .881],
    [.079, .88], [.064, .84], [.065, .736], [.04, .59], [0, .53]],
  [[0, 0], [.171, 0], [.182, .047], [.233, .072], [.281, .127], [.311, .216], [.323, .261],
    [.314, .292], [.279, .293], [.271, .269], [.241, .197], [.196, .138], [.117, .105], [0, .101]],
  [[0, 0], [.228, 0], [.24, .03], [.311, .09], [.361, .217], [.375, .427], [.363, .592],
    [.324, .742], [.245, .845], [.185, .864], [.181, .907], [.218, .942], [.222, .981], [.193, .996],
    [.165, .98], [.162, .898], [.201, .824], [.236, .701], [.102, .418], [0, .38]],
];

const FIRES = [0xaa542e, 0xbe7341, 0x8b452d, 0xa35532];
const OCHRE = new THREE.Color(0xe4b075);
const INK = new THREE.Color(0x375e58);

function earthenware(b: Batch, x: number, y: number, z: number, kind: number, scale: number, base: number, tilt: number, yaw: number, glaze: boolean, detail: boolean, drystone?: Area) {
  const full = JARS[kind];
  const rim = full.reduce((hi, p) => Math.max(hi, p[1]), 0);
  const profile = detail ? full.flatMap((p, i, all) => {
    const q = all[i + 1];
    if (!q || !glaze || p[1] > q[1] || q[1] < rim * .57 || p[1] > rim * .86) return [p];
    const intermediate = (t: number): [number, number] => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    return [p, intermediate(.33), intermediate(.67)];
  }) : full.filter((_, i) => i % 2 === 0 || i === full.length - 1);
  const g = latheGeo(profile, detail ? 18 : 8);
  const positions = g.getAttribute('position');
  const colors: number[] = [];
  const clay = new THREE.Color(base), color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const vx = positions.getX(i), vy = positions.getY(i), vz = positions.getZ(i);
    const u = Math.atan2(vx, vz), h = vy / rim;
    const band = kind === 2 ? .74 : .671;
    const tooth = Math.abs(Math.sin(4 * u + yaw));
    const edge = band + .084 * tooth;
    const mineral = .96 + .078 * Math.cos(u * 2 + h * 7 + yaw) + .06 * Math.sin(u * 11 + h * 23);
    const blemish = Math.max(0, Math.sin(17 * u + h * 19) * Math.sin(13 * u - h * 25) - .67);
    color.copy(clay).multiplyScalar(mineral).lerp(OCHRE, blemish * .35);
    if (glaze && Math.abs(h - edge) < .081) color.lerp(INK, .63 + .18 * (1 - tooth));
    if (glaze && Math.abs(h - band - .145) < .037) color.lerp(OCHRE, .78 - .12 * tooth);
    if (glaze && kind !== 2 && Math.abs(h - band + .107) < .026) color.lerp(OCHRE, .67);
    if (h > .95) color.lerp(OCHRE, .46 + .19 * Math.sin(u * 7));
    if (detail && h > .095) {
      const wheel = 1 + .0091 * Math.cos(9 * u + yaw) + .0113 * Math.cos(u * 6 + vy * 9);
      const chipped = h > .97 ? -.009 * Math.max(0, Math.cos(u * 9 + yaw) - .56) : 0;
      positions.setXYZ(i, vx * wheel, vy + chipped, vz * wheel);
    }
    colors.push(color.r, color.g, color.b);
  }
  if (detail) { g.computeVertexNormals(); g.computeBoundingBox(); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const foot = full.reduce((min, [radius, height]) =>
    Math.min(min, height * Math.cos(tilt) - radius * Math.abs(Math.sin(tilt))), 0);
  let seat = y - .016 - foot * scale;
  if (drystone && tilt) {
    const axis = new THREE.Euler(tilt, yaw, 0, 'YXZ');
    const sample = new THREE.Vector3();
    for (const [radius, height] of profile) {
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        sample.set(radius * Math.sin(a), height, radius * Math.cos(a)).applyEuler(axis).multiplyScalar(scale);
        seat = Math.max(seat, drystone.h(x + sample.x, z + sample.z) - sample.y - .026);
      }
    }
  }
  b.add(g, M(x, seat, z, yaw, tilt, 0, scale), { ...plaster, ao: .13, tint: .12 });
  if (kind === 1 && detail) b.frame(x, seat, z, yaw, () => {
    const handle = [[.105, .802, 0], [.211, .778, 0], [.24, .664, 0], [.194, .511, 0]]
      .map(([px, py, pz]) => new THREE.Vector3(px * scale, py * scale, pz * scale));
    b.add(tubeGeo(handle, .022 * scale, 6, { caps: true }), M(0, 0, 0, 0, tilt), { ...plaster, color: base });
  });
}

/** Keep the old sequence of cluster rolls so the remaining market and the palm grove stay seeded. */
function vesselCluster(A: Area, b: Batch, r: Rng, x: number, z: number, count: number, spread: number, detail: boolean) {
  for (let i = 0; i < count; i++) {
    const a = r() * 2 * pi, d = Math.sqrt(r()) * spread;
    const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    const finish = Math.floor(r() * FIRES.length);
    const kind = Math.floor(r() * JARS.length), scale = .7 + r() * .5;
    const tilt = r() < .12 ? 1.45 : 0, yaw = r() * 6;
    const y = A.h(px, pz) + (detail ? .018 : 0);
    earthenware(b, px, y, pz, kind, scale, FIRES[finish], tilt, yaw, finish !== 2, detail, A);
  }
}

function spar(b: Batch, a: Point, e: Point, r: number, seed: number, detail: boolean) {
  if (!detail) {
    b.beam(...a, ...e, r, { ...wood, t2: r * .892 });
    return;
  }
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...e);
  const ridge = (t: number) => from.clone().lerp(to, t).add(new THREE.Vector3(
    Math.sin(seed + t * 8.1) * .023 * Math.sin(pi * t),
    Math.sin(seed + t * 3.3) * .012 * Math.sin(pi * t),
    Math.cos(seed + t * 5.1) * .013 * Math.sin(pi * t),
  ));
  const trunk = Array.from({ length: 9 }, (_, i) => ridge(i / 8));
  const radius = (t: number) => r * (.99 - .15 * t + .052 * Math.cos(seed + t * 19));
  const shaft = tubeGeo(trunk, radius, 8, { caps: true });
  b.add(shaft, null, { ...wood, color: 0x70492d, color2: 0xb18559 });
  shaft.dispose();
  for (const t of [.117, .382, .751]) {
    const root = ridge(t), tip = ridge(t + .048);
    root.x += r * .54; root.z += r * .51;
    tip.x += r * .57; tip.z += r * .53;
    b.beam(root.x, root.y, root.z, tip.x, tip.y, tip.z, .011 + .008 * Math.cos(seed + t) ** 2, {
      ...wood, color: 0x392a21, color2: 0x87644c, close: true,
    });
  }
}

function wrappedSpar(b: Batch, x: number, y: number, z: number, seed: number) {
  const turns: THREE.Vector3[] = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30, a = t * 10 * pi + seed;
    const radius = .085 + .008 * Math.sin(t * 17 + seed);
    turns.push(new THREE.Vector3(x + radius * Math.sin(a), y + .157 * t, z + radius * Math.cos(a)));
  }
  b.add(tubeGeo(turns, .0135, 5, { caps: false }), null, hemp);
  b.beam(x + .087, y + .104, z, x + .129, y - .09, z + .056, .011,
    { ...hemp, round: true });
  b.beam(x + .026, y + .14, z - .089, x + .10, y + .086, z - .056, .025,
    { ...hemp, color: 0x976a43, round: true });
}

function fennLantern(b: Batch, x: number, roof: number, z: number, length: number, detail: boolean) {
  const y = roof - length;
  b.beam(x, roof, z, x, y + .217, z, .006, { ...hemp, round: true });
  b.cyl(x, y + .18, z, .028, .116, .092, { ...bronze, seg: 6 });
  b.cyl(x, y + .021, z, .088, .077, .158, {
    surf: S.GLASS, ground: null, color: 0xe9923b, glow: 2.65, seg: 8,
  });
  b.cyl(x, y, z, .092, .074, .026, { ...bronze, seg: 6 });
  if (!detail) return;
  for (let i = 0; i < 6; i++) {
    const a = i * pi / 3;
    const u = x + .094 * Math.cos(a), v = z + .094 * Math.sin(a);
    b.beam(u, y, v, u, y + .194, v, .013, bronze);
  }
}

function counter(b: Batch, detail: boolean) {
  b.box(0, -.08, .75, 2.7, .92, .70, {
    ...plaster, color: 0x8c5136, color2: 0xab643e, tint: .1, ao: .28,
  });
  if (!detail) {
    b.box(0, .85, .75, 2.90, .061, .817, { ...wood, color: 0xb49162 });
    return;
  }
  const courses = [[-.035, .17, .72, 0xa78661], [.132, .085, .73, 0xad8057],
    [.717, .091, .74, 0xbda279]] as const;
  for (const [y, h, d, color] of courses) {
    b.box(0, y, .75, 2.72, h, d, { ...stone, color, taper: .013 });
  }
  for (let i = 0; i < 4; i++) {
    b.box(0, .848 + .001 * i, .432 + i * .208, 2.90 - (i % 3) * .016, .062, .193,
      { ...wood, color: [0x967550, 0xb59569, 0xa0835a, 0xc0a174][i], color2: 0xbc9e73, ry: .002 * (i - 2) });
  }
  b.add(loomPanel(16, 4, (u, v) => [2.64 * (u - .5), .704 - v * .153, 1.129 + .006 * Math.sin(u * 34)]), null,
    { surf: S.FLY, color: 0x574331, dye: 0x79998c, ground: null, double: true });
  const run = (u: number, v: number): Point => {
    const x = -.64 + .38 * (u - .5) + .012 * v;
    return v < .5
      ? [x, .923 + .007 * Math.sin(8 * u), .455 + 1.46 * v]
      : [x, .924 - .64 * (v - .5), 1.184 + .017 * Math.sin(10 * u)];
  };
  b.add(loomPanel(8, 8, run), null, { surf: S.RUG, color: 0xb99b6a, dye: 0x417275, ground: null, double: true });
  for (let i = 0; i < 11; i++) {
    const [x, y, z] = run((i + .5) / 11, 1);
    b.beam(x, y, z, x + .007 * Math.sin(i), y - .046 - .013 * Math.cos(i * 6), z + .005, .007, hemp);
  }
}

const STALL_X = -12;
const STALL_Z = 29.9;
const DETAIL_DISTANCE = 48;
const VIEW_DISTANCE = 142;

function marketView(A: Area, b: Batch, r: Rng, detail: boolean) {
  const y = A.h(STALL_X, STALL_Z);
  const roofY = (u: number, v: number) =>
    2.758 - .238 * v - Math.sin(pi * v) * (.256 + .087 * Math.sin(pi * u) -
      .017 * Math.cos(u * 23 + v * 3)) - .091 * Math.sin(pi * u) * (.27 + .73 * v);
  b.frame(STALL_X, y, STALL_Z, pi, () => {
    for (const zz of [-1, 1]) {
      const top = zz < 0 ? 2.683 : 2.445;
      for (const xx of [-1, 1]) {
        const px = xx * 1.49, pz = zz * 1.19;
        spar(b, [px + xx * .05, -.22, pz], [px, top + .154, pz - zz * .04], .081,
          px * 8 + zz, detail);
        if (detail) {
          wrappedSpar(b, px, top - .051, pz - zz * .037, xx + zz * 2);
          wrappedSpar(b, px + xx * .039, .425, pz - zz * .01, -xx + zz);
        }
      }
      spar(b, [-1.83, top, zz * 1.245], [1.83, top + .004, zz * 1.245], .083, zz * 17, detail);
      if (detail) for (const sign of [-1, 1]) {
        const x = sign * 1.487, z = zz * 1.25;
        for (let i = 0; i < 3; i++) {
          const tie = x - .063 + .062 * i;
          const knot = new THREE.TorusGeometry(.093, .012, 5, 12);
          b.add(knot, M(tie, top, z, pi / 2, .034 * Math.sin(i)), hemp);
          knot.dispose();
        }
        b.beam(x + .031, top - .019, z + .071, x + .105, top - .118, z + .098, .013, hemp);
      }
    }
    const canopy = (u: number, v: number): Point => [3.68 * (u - .5), roofY(u, v), -1.31 + 2.625 * v];
    b.add(loomPanel(detail ? 24 : 8, detail ? 16 : 4, canopy), null, {
      surf: S.FLY, color: 0x315c57, dye: 0x9d9c74, double: true, ground: null,
      sway: (px, _py, pz) => .025 + .044 * Math.abs(px) * Math.max(0, pz),
    });
    if (detail) for (const end of [0, 1]) {
      const fringe = loomPanel(24, 2, (u, v) => {
        const [px, cy, pz] = canopy(u, end);
        return [px, cy - (.078 + .016 * Math.cos(37 * u)) * v, pz + .017 * (end ? 1 : -1)];
      });
      b.add(fringe, null, { surf: S.FLY, color: 0x28584e, dye: 0xbd9d62, double: true, ground: null });
    }
    if (detail) for (let i = 0; i < 44; i++) {
      const [px, py, pz] = canopy((i + .4) / 44, 1);
      const ay = py - .069 - .014 * Math.cos(i * 1.7);
      for (const s of [-1, 1]) b.beam(px + s * .004, ay, pz + .014, px + .022 * Math.cos(i) + s * .011,
        ay - .044 - .017 * Math.sin(i + s), pz + .033 + s * .006, .0065,
        { surf: S.CLOTH, color: i % 6 > 3 ? 0xcaa56f : 0x315e54, ground: null, close: true });
    }
    for (const [px, pz, top, len] of [[-1.16, 1.26, 2.451, .44], [.94, 1.26, 2.45, .49]]) {
      fennLantern(b, px, top, pz, len, detail);
    }
    counter(b, detail);
    // The six counter pieces take the old five placement rolls per piece.
    // Keep the drinking bowl at the centre where Fenn can set her cup.
    for (let i = 0; i < 6; i++) {
      const px = -1.05 + .42 * i + (r() - .5) * .1, pz = .75 + (r() - .5) * .24;
      const kind = Math.floor(r() * 3), scale = .41 + r() * .17, angle = r() * 6;
      earthenware(b, px, .914, pz, i === 2 || i === 3 ? 2 : kind, scale, FIRES[(i + 1) % FIRES.length],
        0, angle, i % 2 === 0, detail);
    }
    for (const hx of [-.48, .52]) {
      const twist = r() * .08;
      b.add(latheGeo([[0, 0], [.068, 0], [.092, .024], [.094, .056], [.082, .061], [.067, .033], [0, .02]], 10),
        M(hx, 2.085, 1.237, 0, twist), { ...bronze, tint: .14 });
      b.beam(hx, 2.45, 1.26, hx, 2.11, 1.237, .006, { ...hemp, round: true });
    }
  });
  vesselCluster(A, b, r, -14.6, 31.4, 7, .9, detail);
  vesselCluster(A, b, r, -9.6, 31.2, 4, .6, detail);
}

export function fennMarket(A: Area, parent: THREE.Object3D) {
  const y = A.h(STALL_X, STALL_Z);
  A.solid(STALL_X, y + .45, STALL_Z - .75, 1.35, .45, .38, pi);

  // The legacy town streams continue after the same placement and tint rolls.
  // Reuse those rolls at both distances so jars never shuffle during the cut.
  const layout: number[] = [], tints: number[] = [];
  const local = new Batch();
  local.rng = () => {
    const roll = A.props.rng();
    tints.push(roll);
    return roll;
  };
  marketView(A, local, () => {
    const roll = A.rng();
    layout.push(roll);
    return roll;
  }, true);

  const broad = new Batch();
  let li = 0, ti = 0;
  broad.rng = () => tints[ti++];
  marketView(A, broad, () => layout[li++], false);

  const floor = new Batch();
  marketStone(A, floor);

  const material = makePropMaterial(A.dust);
  const paving = floor.build(material, 'lastwater:market-flagstones');
  paving.castShadow = false;
  const craft = local.build(material, 'lastwater:fenn-craft');
  const distant = broad.build(material, 'lastwater:fenn-distant');
  craft.userData.sunCaster = distant.userData.sunCaster = true;
  parent.add(craft, distant, paving);
  G.stage?.late.push(() => {
    const p = G.camera.position;
    const limit = DETAIL_DISTANCE + (craft.visible ? 4 : -4);
    const distance = (p.x - STALL_X) ** 2 + (p.y - y) ** 2 + (p.z - STALL_Z) ** 2;
    paving.visible = craft.visible = distance < limit ** 2;
    distant.visible = !craft.visible && distance < VIEW_DISTANCE ** 2;
  });
  distant.visible = false;
}

function marketStone(A: Area, b: Batch) {
  const rng = mulberry32(0x1a57a7e);
  const colors = [0xa78059, 0xa27955, 0x9f7655, 0xad8a69, 0xa88c6c, 0xaf8d66, 0x9d7c5d, 0xaa8663];
  for (let startZ = 27.1; startZ < 38; ) {
    const courseDepth = .418 + rng() * .186;
    const z = startZ + courseDepth * .5;
    let startX = -15.85 + .56 * rng();
    startZ += courseDepth;
    while (startX < -2.55) {
      const stride = .37 + rng() * .39;
      const x = startX + stride * .5;
      startX += stride;
      const apron = Math.hypot((x + 9.3) / 6.7, (z - 32.1) / 5.35);
      if (apron + .23 * rng() > 1.23 || Math.hypot(x - POOL.x, z - POOL.z) < 11.15) continue;
      const y = A.h(x, z);
      const edge = Math.max(0, apron - .76) * .094;
      const cap = .023 + .009 * rng() - edge;
      const w = stride * .5 - .009 - rng() * .01, d = courseDepth * .5 - .009 - rng() * .009;
      const cut = .018 + .069 * rng();
      const flat = [[-w, -d + cut], [-w + cut * .64, -d], [w - cut * .86, -d], [w, -d + cut * .9],
        [w, d - cut * .4], [w - cut * .5, d], [-w + cut, d], [-w, d - cut * .7]];
      const corners = flat.map(([u, v]) => [x + u + (rng() - .5) * .016, z + v + (rng() - .5) * .022]);
      if (Math.max(...corners.map(([px, pz]) => Math.abs(A.h(px, pz) - y))) > .14) continue;
      const capRing = corners.flatMap(([px, pz]) => [px, A.h(px, pz) + cap, pz]);
      const bottom = corners.flatMap(([px, pz]) =>
        [px + (px - x) * .024, A.h(px, pz) + cap - .024, pz + (pz - z) * .024]);
      const points = [x, y + cap + .003, z, ...capRing, ...capRing, ...bottom];
      const index: number[] = [];
      for (let k = 0; k < corners.length; k++) {
        const a = 1 + k, c = 1 + (k + 1) % corners.length;
        index.push(0, c, a, a + 8, c + 8, a + 16, c + 8, c + 16, a + 16);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      b.add(g, null, { ...stone, color: colors[Math.floor(rng() * colors.length)] });
    }
  }
}
