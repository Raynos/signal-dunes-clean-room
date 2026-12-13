// The camel: riding dromedary with a desert saddle, pack camel with a caravan load, and the
// raiders' armoured war camel. Same rig and gait as the other quadrupeds (it paces, then gallops).

import { MountSkin, folds, hollowBanner } from './bridle';
import { R, cachedModel, hash, lerp, mixc, shadec, type BeastModel, type Ring, type Skin, type V3 } from './beastKit';
import { QB, Quad, quadLeg, quadRig, spineSkin, type QuadSpec } from './quad';

export const CAMEL: QuadSpec = {
  kind: 'camel',
  body: [0, 1.4, 0.02], chest: [0, 1.42, -0.52], hips: [0, 1.42, 0.58],
  neck: [[0, 1.44, -0.78], [0, 1.52, -1.06], [0, 1.88, -1.24]], head: [0, 2.24, -1.22], jaw: [0, 2.2, -1.27], muzzle: [0, 2.14, -1.63],
  tail: [[0, 1.5, 0.94], [0, 1.26, 1.02], [0, 1.02, 1.04], [0, 0.8, 1.03]],
  ears: [[0.07, 2.31, -1.17], [0.11, 2.39, -1.14]],
  front: { hip: [0.2, 1.28, -0.55], knee: [0.2, 1.0, -0.46], ankle: [0.185, 0.55, -0.52], toe: [0.185, 0, -0.55], r: [0.13, 0.075, 0.058, 0.085] },
  hind: { hip: [0.2, 1.34, 0.62], knee: [0.21, 0.98, 0.5], ankle: [0.19, 0.56, 0.7], toe: [0.19, 0, 0.62], r: [0.16, 0.08, 0.054, 0.085] },
  walk: 2.4, run: 11.5, strideWalk: 0.95, strideRun: 2.5, dutyWalk: 0.64, dutyRun: 0.4, lift: 0.2,
  // a camel paces: both legs of one side swing together
  offWalk: [0.08, 0.58, 0, 0.5], offRun: [0.5, 0.63, 0, 0.14],
  bobWalk: 0.03, bobRun: 0.085, rockRun: 0.06, lieH: 0.42, sitDrop: 1.08,
  bagPivot: [0.3, 1.78, 0.2],
};

// torso stations: z, centre y, half width, half height (rear to front)
const TORSO: [number, number, number, number][] = [
  [0.96, 1.5, 0.06, 0.09], [0.85, 1.46, 0.2, 0.25], [0.62, 1.43, 0.285, 0.33], [0.32, 1.39, 0.325, 0.385],
  [0.0, 1.37, 0.335, 0.4], [-0.3, 1.38, 0.32, 0.4], [-0.55, 1.4, 0.275, 0.375], [-0.74, 1.43, 0.2, 0.3], [-0.86, 1.45, 0.11, 0.19],
];
function prof(z: number): [number, number, number] {
  for (let i = 0; i < TORSO.length - 1; i++) {
    const a = TORSO[i], b = TORSO[i + 1];
    if (z <= a[0] && z >= b[0]) {
      const k = (a[0] - z) / (a[0] - b[0]);
      return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)];
    }
  }
  const e = z > 0 ? TORSO[0] : TORSO[TORSO.length - 1];
  return [e[1], e[2], e[3]];
}

export interface CamelOpts {
  seed?: number;
  saddled?: boolean;
  packs?: boolean;
  /** The Hollow Banner's war camel: barding, chamfron, red caparison. */
  armoured?: boolean;
  captain?: boolean;
  scale?: number;
}

const COATS = [
  { back: 0xc9a472, belly: 0xe3cda2, dark: 0x8a6842, foot: 0x4a3828 },
  { back: 0xd8bf96, belly: 0xefe2c4, dark: 0xa08660, foot: 0x5a4838 },
  { back: 0xb58652, belly: 0xd8b98a, dark: 0x74502e, foot: 0x3e2c1e },
  { back: 0x9a6e48, belly: 0xc9a67a, dark: 0x5c3e26, foot: 0x34251a },
];
const TACKS = [
  { field: 0x27457a, stripe: 0xe0a030, border: 0xa8322a, cushion: 0xb8402e, tassel: 0xe8b040 },
  { field: 0x9a3226, stripe: 0xe9dcc0, border: 0x27457a, cushion: 0x2f6a66, tassel: 0xe9dcc0 },
  { field: 0x2f6a66, stripe: 0xe0a030, border: 0x6a2a4a, cushion: 0xd9952a, tassel: 0xa8322a },
];
const RAIDER_TACK = { field: 0x5a1612, stripe: 0x120d0c, border: 0x120d0c, cushion: 0x1c1513, tassel: 0x8f1f1a };

function buildCamel(coatI: number, tackI: number, mode: 'bare' | 'saddle' | 'pack' | 'armoured', captain:boolean): BeastModel {
  const S = CAMEL;
  const g = new MountSkin();
  const rig=quadRig(S);
  const C = COATS[coatI];
  const T = mode === 'armoured' ? RAIDER_TACK : TACKS[tackI];
  const LEATHER = mode === 'armoured' ? 0x1c1412 : 0x4a2f1e;
  const WOOD = 0x6e4a2a;
  const IRON = 0x4c4a50;
  // ---- body ----
  g.tube(TORSO.map(([z, y, rx, ry]) => R([0, y, z], rx, ry, C.back, spineSkin(S, z))), {
    radial: 14, under: C.belly, underAmt: 0.85, cap0: 0.6, cap1: 0.5,
    scale: (i, a) => (Math.sin(a) < -0.5 && i >= 1 && i <= 3 ? 1 - 0.12 * (i === 2 ? 1 : 0.6) : 1),
  });
  // hump: a shaggy dome, darker on top
  g.tube([
    R([0, 1.7, 0.52], 0.1, 0.05, C.back, QB.body),
    R([0, 1.78, 0.36], 0.2, 0.13, C.back, QB.body),
    R([0, 1.81, 0.12], 0.245, 0.19, C.back, QB.body),
    R([0, 1.8, -0.12], 0.23, 0.17, C.back, QB.body),
    R([0, 1.74, -0.34], 0.14, 0.09, C.back, QB.body),
    R([0, 1.7, -0.46], 0.06, 0.04, C.back, QB.body),
  ], { radial: 12, cap0: 0.4, cap1: 0.4, color: (_i, a, col) => (Math.sin(a) > 0.55 ? mixc(col, C.dark, 0.5) : null) });
  // neck: a long S, deep at the base
  const neck: Ring[] = [
    R([0, 1.42, -0.66], 0.19, 0.27, C.back, QB.chest),
    R([0, 1.42, -0.84], 0.15, 0.215, C.back, [QB.chest, QB.neck1, 0.6]),
    R([0, 1.46, -1.0], 0.12, 0.165, C.back, [QB.neck1, QB.neck2, 0.5]),
    R([0, 1.6, -1.14], 0.1, 0.125, C.back, QB.neck2),
    R([0, 1.8, -1.22], 0.09, 0.106, C.back, [QB.neck2, QB.neck3, 0.5]),
    R([0, 2.02, -1.245], 0.082, 0.092, C.back, QB.neck3),
    R([0, 2.2, -1.225], 0.078, 0.082, C.back, [QB.neck3, QB.head, 0.6]),
  ];
  g.tube(neck, { radial: 10, under: C.belly, underAmt: 0.5, cap0: -1, cap1: -1 });
  // throat fringe
  g.limb([[0, 1.36, -1.02], [0, 1.24, -1.0], [0, 1.16, -0.96]], 0.05, 0.008, C.dark, QB.neck1, { radial: 5, squash: 0.5 });
  // head
  g.tube([
    R([0, 2.26, -1.13], 0.066, 0.07, C.back, QB.head),
    R([0, 2.275, -1.24], 0.088, 0.082, C.back, QB.head),
    R([0, 2.245, -1.36], 0.074, 0.068, C.back, QB.head),
    R([0, 2.205, -1.48], 0.06, 0.056, mixc(C.back, C.dark, 0.25), QB.head),
    R([0, 2.17, -1.58], 0.063, 0.054, mixc(C.back, C.dark, 0.4), QB.head),
    R([0, 2.15, -1.635], 0.046, 0.04, C.foot, QB.head),
  ], { radial: 10, under: C.belly, underAmt: 0.5, cap0: 0.6, cap1: 0.6 });
  g.tube([
    R([0, 2.2, -1.25], 0.052, 0.03, C.belly, QB.jaw),
    R([0, 2.155, -1.42], 0.044, 0.026, C.belly, QB.jaw),
    R([0, 2.115, -1.57], 0.046, 0.03, mixc(C.back, C.dark, 0.4), QB.jaw),
    R([0, 2.1, -1.615], 0.034, 0.022, C.foot, QB.jaw),
  ], { radial: 7, cap0: 0.4, cap1: 0.7 });
  g.blob([0, 2.335, -1.2], 0.05, 0.035, 0.06, C.dark, QB.head, 7, 4);
  for (const s of [-1, 1]) {
    // heavy-lidded eyes under a brow ridge
    g.use('glass').blob([s * 0.078, 2.275, -1.3], 0.02, 0.02, 0.026, 0x0c0908, QB.head, 6, 4);
    g.use('coat').blob([s * 0.074, 2.3, -1.3], 0.026, 0.014, 0.036, C.back, QB.head, 6, 4);
    g.limb([[s * 0.065, 2.31, -1.17], [s * 0.09, 2.36, -1.155], [s * 0.115, 2.4, -1.14]], 0.03, 0.006, C.back, QB.earL + (s > 0 ? 1 : 0), { radial: 5, squash: 0.45, col1: C.dark });
    // nostril slits
    g.blob([s * 0.03, 2.175, -1.635], 0.012, 0.007, 0.012, 0x0c0908, QB.head, 5, 3);
  }
  // tail
  g.tube([
    R(S.tail[0], 0.04, 0.04, C.back, [QB.hips, QB.tail1, 0.6]),
    R(S.tail[1], 0.026, 0.026, C.back, [QB.tail1, QB.tail2, 0.5]),
    R(S.tail[2], 0.02, 0.02, C.back, [QB.tail2, QB.tail3, 0.5]),
    R([0, 0.92, 1.04], 0.04, 0.04, C.dark, QB.tail3),
    R(S.tail[3], 0.008, 0.008, C.dark, QB.tail3),
  ], { radial: 6, cap0: -1, cap1: 0.5 });
  for (const s of [-1, 1]) {
    quadLeg(g, S.front, s, QB.chest, s < 0 ? [QB.flU, QB.flL, QB.flF] : [QB.frU, QB.frL, QB.frF], C.back, mixc(C.back, C.dark, 0.5), { radial: 8, knob: 1.3, footCol: C.foot, footR: 0.09 });
    quadLeg(g, S.hind, s, QB.hips, s < 0 ? [QB.hlU, QB.hlL, QB.hlF] : [QB.hrU, QB.hrL, QB.hrF], C.back, mixc(C.back, C.dark, 0.5), { radial: 8, knob: 1.3, footCol: C.foot, footR: 0.09 });
    // knee callus
    g.blob([s * 0.185, 0.57, -0.585], 0.045, 0.05, 0.03, C.dark, s < 0 ? QB.flL : QB.frL, 6, 4);
  }

  // ---- tack ----
  const band = (z: number, w: number, col: number, out = 0.03) => {
    g.use('leather');
    const rings: Ring[] = [];
    for (const dz of [-w, w]) {
      const [y, rx, ry] = prof(z + dz);
      rings.push(R([0, y, z + dz], rx + out, ry + out, col, spineSkin(S, z)));
    }
    g.tube(rings, { radial: 14, cap0: -1, cap1: -1 });
  };
  const halter = () => {
    g.use('leather');
    g.tube([R([0, 2.19, -1.5], 0.07, 0.066, LEATHER, QB.head), R([0, 2.18, -1.54], 0.071, 0.064, LEATHER, QB.head)], { radial: 8, cap0: -1, cap1: -1 });
    for (const s of [-1, 1]) {
      g.limb([[s * 0.066, 2.19, -1.52], [s * 0.09, 2.25, -1.36], [s * 0.085, 2.3, -1.2]], 0.01, 0.01, LEATHER, QB.head, { radial: 4 });
      // rein back to the pommel
      const P: V3[] = [[s * 0.07, 2.17, -1.52], [s * 0.16, 1.98, -1.25], [s * 0.2, 1.86, -0.95], [s * 0.14, 1.94, -0.62], [s * 0.03, 2.14, -0.47]];
      const sk: Skin[] = [QB.head, [QB.head, QB.neck3, 0.6], [QB.neck2, QB.body, 0.5], [QB.neck1, QB.body, 0.8], QB.body];
      g.limb(P, 0.008, 0.008, LEATHER, (i) => sk[i], { radial: 4 });
    }
    // nose tassel
    g.limb([[0, 2.14, -1.56], [0, 2.06, -1.55], [0, 1.98, -1.53]], 0.022, 0.004, T.tassel, QB.jaw, { radial: 5 });
  };
  const blanket = (z0: number, z1: number, drop: number) => {
    g.use('weave');
    const rows = 8, cols = 13;
    g.sheet(rows, cols, (i, j) => {
      const z = lerp(z1, z0, i / (rows - 1));
      const [y, rx, ry] = prof(z);
      const a = lerp(-drop, Math.PI + drop, j / (cols - 1));
      const edge = j === 0 || j === cols - 1;
      const fl = edge ? 0.07 : 0.028; // the hem stands off the flank
      const jj = Math.min(j, cols - 1 - j);
      const col = i === 0 || i === rows - 1 || jj <= 1 ? T.border : jj === 3 || (jj === 5 && i % 2 === 0) ? T.stripe : T.field;
      return {
        p: [Math.cos(a) * (rx + fl), y + Math.sin(a) * (ry + 0.028) - (edge ? 0.03 + (i % 2) * 0.05 : 0), z],
        col, skin: spineSkin(S, z), shade: 0.9 + 0.1 * hash(i * 7.1 + j * 3.3),
      };
    });
    // tassels along the hem
    for (const s of [-1, 1]) {
      for (let i = 0; i < rows; i += 1) {
        const z = lerp(z1, z0, i / (rows - 1));
        const [y, rx, ry] = prof(z);
        const a = -drop;
        const x = s * Math.cos(a) * (rx + 0.07), yy = y + Math.sin(a) * (ry + 0.028) - 0.05 - (i % 2) * 0.05;
        g.limb([[x, yy, z], [x * 1.02, yy - 0.07, z], [x * 1.02, yy - 0.15, z]], 0.008, 0.02, T.tassel, s < 0 ? QB.bagL : QB.bagR, { radial: 4, cap1: 0.8 });
      }
    }
  };
  if (mode === 'saddle' || mode === 'armoured') {
    halter();
    blanket(-0.52, 0.62, mode === 'armoured' ? 0.75 : 0.42);
    band(-0.4, 0.035, LEATHER);
    band(0.42, 0.035, LEATHER);
    g.use('weave');
    // seat: a quilted cushion over the hump between two wooden horns
    g.tube([
      R([0, 1.86, 0.5], 0.14, 0.05, T.cushion, QB.body),
      R([0, 1.9, 0.36], 0.25, 0.1, T.cushion, QB.body),
      R([0, 1.93, 0.1], 0.28, 0.125, T.cushion, QB.body),
      R([0, 1.93, -0.16], 0.27, 0.12, T.cushion, QB.body),
      R([0, 1.9, -0.36], 0.22, 0.09, T.cushion, QB.body),
      R([0, 1.86, -0.46], 0.12, 0.04, T.cushion, QB.body),
    ], { radial: 12, cap0: 0.4, cap1: 0.4, shade: (i, a) => 0.85 + 0.15 * Math.abs(Math.sin(a * 4 + i * 1.3)), color: (_i, a) => (Math.abs(Math.sin(a)) < 0.2 ? T.stripe : null) });
    g.use('leather');
    // pommel and cantle
    g.limb([[0, 1.92, -0.4], [0, 2.12, -0.46], [0, 2.3, -0.44]], 0.045, 0.028, WOOD, QB.body, { radial: 6 });
    g.blob([0, 2.33, -0.44], 0.045, 0.045, 0.045, mode === 'armoured' ? IRON : T.tassel, QB.body, 6, 4);
    g.limb([[0, 1.9, 0.4], [0, 2.08, 0.48], [0, 2.2, 0.47]], 0.05, 0.03, WOOD, QB.body, { radial: 6 });
    g.limb([[-0.17, 2.14, 0.47], [0, 2.2, 0.47], [0.17, 2.14, 0.47]], 0.03, 0.03, WOOD, QB.body, { radial: 5, side: [0, 0, 1] });
    // stirrup loops
    for (const s of [-1, 1]) g.limb([[s * 0.3, 1.8, -0.2], [s * 0.4, 1.4, -0.22], [s * 0.4, 1.12, -0.2]], 0.012, 0.012, LEATHER, [QB.body, s < 0 ? QB.bagL : QB.bagR, 0.5], { radial: 4 });
    // saddlebags, bedroll, waterskin
    for (const s of [-1, 1]) {
      const bone = s < 0 ? QB.bagL : QB.bagR;
      g.tube([
        R([s * 0.38, 1.62, 0.28], 0.07, 0.18, LEATHER, bone, 0, 3),
        R([s * 0.44, 1.48, 0.28], 0.1, 0.21, mode === 'armoured' ? 0x2a1c18 : 0x7a5232, bone, 0, 3),
        R([s * 0.46, 1.28, 0.28], 0.105, 0.2, mode === 'armoured' ? 0x2a1c18 : 0x7a5232, bone, 0, 3),
        R([s * 0.43, 1.18, 0.28], 0.07, 0.15, LEATHER, bone, 0, 3),
      ], { radial: 8, cap0: 0.4, cap1: 0.6 });
      g.blob([s * 0.54, 1.5, 0.28], 0.02, 0.02, 0.02, 0xc9a25a, bone, 5, 3);
      g.limb([[s * 0.2, 1.98, 0.28], [s * 0.34, 1.84, 0.28], [s * 0.4, 1.64, 0.28]], 0.022, 0.022, LEATHER, [QB.body, bone, 0.4], { radial: 4, squash: 0.4 });
    }
    g.tube([R([-0.34, 1.98, 0.62], 0.1, 0.1, T.stripe, QB.body), R([-0.12, 1.99, 0.62], 0.105, 0.105, T.field, QB.body), R([0.12, 1.99, 0.62], 0.105, 0.105, T.stripe, QB.body), R([0.34, 1.98, 0.62], 0.1, 0.1, T.field, QB.body)],
      { radial: 8, cap0: 0.3, cap1: 0.3, side: [0, 0, 1] });
    g.blob([-0.4, 1.56, -0.3], 0.08, 0.15, 0.1, 0x8a6a48, QB.bagL, 7, 5);
  }
  if (mode === 'pack') {
    halter();
    blanket(-0.5, 0.66, 0.3);
    band(-0.4, 0.035, LEATHER);
    band(0.44, 0.035, LEATHER);
    g.use('weave');
    // pack frame: bundles lashed either side, rolled carpets on top, a water jar, a lantern pole
    const cloth = [T.field, T.cushion, 0xcbb38a, T.border];
    for (const s of [-1, 1]) {
      const bone = s < 0 ? QB.bagL : QB.bagR;
      g.tube([
        R([s * 0.36, 1.92, 0.04], 0.1, 0.36, cloth[s < 0 ? 0 : 1], bone, 0, 3.5),
        R([s * 0.5, 1.72, 0.04], 0.17, 0.44, cloth[s < 0 ? 0 : 1], bone, 0, 3.5),
        R([s * 0.54, 1.4, 0.04], 0.18, 0.45, cloth[s < 0 ? 2 : 0], bone, 0, 3.5),
        R([s * 0.5, 1.16, 0.04], 0.13, 0.38, cloth[s < 0 ? 2 : 0], bone, 0, 3.5),
      ], { radial: 10, cap0: 0.4, cap1: 0.5, shade: (i, a) => 0.82 + 0.18 * Math.abs(Math.sin(a * 3 + i)) });
      // lashings
      for (const z of [-0.2, 0.26]) g.limb([[s * 0.3, 2.0, z], [s * 0.68, 1.75, z], [s * 0.73, 1.4, z], [s * 0.6, 1.12, z]], 0.012, 0.012, 0x2a1c14, bone, { radial: 4 });
      // hanging pot and jar
      g.blob([s * 0.6, 1.02, -0.3], 0.08, 0.09, 0.08, s < 0 ? 0xb07a3a : 0x8a5a3a, bone, 7, 5);
      g.limb([[s * 0.52, 1.2, -0.3], [s * 0.6, 1.1, -0.3]], 0.008, 0.008, 0x2a1c14, bone, { radial: 4 });
    }
    const rolls: [number, number, number, number][] = [[-0.13, 2.08, 0.115, T.stripe], [0.12, 2.07, 0.11, T.border], [0, 2.24, 0.1, T.field]];
    for (const [x, y, rr, col] of rolls) {
      g.tube([R([x, y, 0.58], rr * 0.9, rr * 0.9, shadec(col, 0.7), QB.body), R([x, y, 0.5], rr, rr, col, QB.body), R([x, y, -0.4], rr, rr, col, QB.body), R([x, y, -0.48], rr * 0.9, rr * 0.9, shadec(col, 0.7), QB.body)],
        { radial: 8, cap0: 0.1, cap1: 0.1, shade: (i, a) => 0.85 + 0.15 * Math.sin(a * 5 + i) });
    }
    // lantern pole with a pennant
    g.limb([[0.02, 2.1, 0.62], [0.02, 2.6, 0.7], [0.02, 3.0, 0.74]], 0.018, 0.012, WOOD, QB.body, { radial: 5 });
    g.fan([[0.02, 2.98, 0.75], [0.02, 2.78, 0.76], [0.02, 2.84, 1.12]], T.cushion, QB.body, { col1: T.stripe });
    g.blob([0.02, 2.56, 0.78], 0.045, 0.06, 0.045, 0xffc060, QB.body, 6, 4, { glow: () => 1 });
  }
  if (mode === 'armoured') {
    g.use('brass');
    // chamfron: an iron face with a brow spike
    g.tube([
      R([0, 2.3, -1.2], 0.08, 0.04, IRON, QB.head),
      R([0, 2.3, -1.3], 0.094, 0.05, 0x5c5a60, QB.head),
      R([0, 2.255, -1.44], 0.075, 0.045, IRON, QB.head),
      R([0, 2.215, -1.56], 0.066, 0.04, 0x3a393e, QB.head),
    ], { radial: 8, cap0: 0.3, cap1: 0.4, flat: true });
    g.shard([0, 2.33, -1.3], [0, 2.46, -1.5], 0.03, 0x5c5a60, QB.head, { sides: 4, col1: 0x1b1a1e });
    // lamellar collar down the neck
    for (let i = 0; i < 4; i++) {
      const k = i / 3;
      const p: V3 = [0, lerp(1.46, 2.0, k), lerp(-0.98, -1.24, Math.sqrt(k))];
      const rr = lerp(0.15, 0.1, k);
      g.tube([R([p[0], p[1] - 0.07, p[2] + 0.02], rr + 0.012, rr * 1.25 + 0.012, IRON, i < 2 ? QB.neck1 : QB.neck2), R([p[0], p[1] + 0.07, p[2] - 0.03], rr + 0.004, rr * 1.2 + 0.004, 0x38373c, i < 2 ? QB.neck2 : QB.neck3)], { radial: 8, cap0: -1, cap1: -1, flat: true });
    }
    // peytral: a studded chest plate
    g.tube([
      R([0, 1.42, -0.6], 0.3, 0.36, 0x3a393e, QB.chest),
      R([0, 1.4, -0.74], 0.24, 0.31, IRON, QB.chest),
      R([0, 1.38, -0.86], 0.14, 0.2, 0x5c5a60, QB.chest),
    ], { radial: 10, cap0: -1, cap1: 0.6, flat: true });
    for (const s of [-1, 1]) g.shard([s * 0.2, 1.36, -0.8], [s * 0.3, 1.34, -0.98], 0.035, 0x5c5a60, QB.chest, { sides: 4, col1: 0x1b1a1e });
    if(captain)hollowBanner(g,rig);
  }
  const tall = mode === 'pack' || mode === 'armoured';
  return {
    geometry: g.build(), rig,
    mat: { kind: 'hide', tack:true, detail: 1.85, detailAmt: 0.174, dustY: 0.45, doubleSide: true },
    points: {
      center: [QB.body, [0, 0, 0]], head: [QB.head, [0, 0, -0.15]], weak: [QB.head, [0, 0, -0.15]],
      saddle: [QB.body, [0, mode==='bare'?.596:.65, .082]],
      // Unit tangent and normal endpoints for the moving cloth support.
      across: [QB.body, [1, mode==='bare'?.596:.65, .082]],
      upright: [QB.body, [0, mode==='bare'?1.596:1.65, .082]],
      back: [QB.body, [0, 0.66, -0.17]], muzzle: [QB.head, [0, -0.08, -0.4]],
      halter: [QB.head, [0, -.112, -.303]],
    },
    radius: 1.0, height: tall ? 2.6 : 2.45,
  };
}

// Cloth is pinned at the pole. Air catches the hem a little after it
// reaches the first fold. At speed the long edge pulls out behind the seat.
class Dromedary extends Quad {
  private breeze=0;
  protected override animate(dt:number) {
    super.animate(dt);
    const first=QB.bagR+1;
    if(this.bones.length<first+folds)return;
    const run=Math.min(1,this.spd/11.5);
    this.breeze+=dt*(4.1+run*2.5);
    for(let j=0;j<folds;j++){
      const phase=this.breeze-j*1.263;
      const k=.78+.47*j/folds;
      this.bones[first+j].rotation.set(
        (j===0?.12-.19*run:0)+.073*Math.sin(phase+.12)*k,
        (j===0?.23-.16*run:0)+(.218*Math.sin(phase)+.092*Math.sin(phase*1.7-.79))*k,
        .079*Math.cos(phase-.5)*k,'YXZ');
    }
  }
}

export function makeCamel(o: CamelOpts = {}): Quad {
  const seed = o.seed ?? 1;
  const mode = o.armoured ? 'armoured' : o.packs ? 'pack' : o.saddled === false ? 'bare' : 'saddle';
  const coat = o.armoured ? 3 : Math.floor(hash(seed * 1.37) * COATS.length) % COATS.length;
  const tack = Math.floor(hash(seed * 2.91 + 4) * TACKS.length) % TACKS.length;
  const captain=!!o.captain && !!o.armoured;
  const model = cachedModel(`camel:${coat}:${mode === 'bare' || mode === 'armoured' ? 0 : tack}:${mode}:${+captain}`, () => buildCamel(coat, tack, mode,captain));
  const sc = (o.scale ?? 1) * (0.97 + 0.06 * hash(seed * 5.3));
  return new Dromedary(model, CAMEL, sc, seed);
}
