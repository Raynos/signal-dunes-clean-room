// Dust Jackal (hound) and Horned Strider (charger): geometry and proportions.

import { Geo, R, cachedModel, mixc, shadec, sstep, type BeastModel, type Ring, type V3 } from './beastKit';
import { jawMantle, Marrowjaw } from './marrowjaw';
import { QB, Quad, quadLeg, quadRig, spineSkin, type QuadSpec } from './quad';

// ---------------------------------------------------------------------------------------------
// Dust Jackal
// ---------------------------------------------------------------------------------------------

const JACKAL: QuadSpec = {
  kind: 'hound',
  body: [0, 0.57, 0.02], chest: [0, 0.58, -0.25], hips: [0, 0.57, 0.28],
  neck: [[0, 0.62, -0.33], [0, 0.68, -0.41], [0, 0.74, -0.49]], head: [0, 0.79, -0.55], jaw: [0, 0.752, -0.57], muzzle: [0, 0.75, -0.84],
  tail: [[0, 0.58, 0.38], [0, 0.52, 0.53], [0, 0.42, 0.66], [0, 0.3, 0.77]],
  ears: [[0.045, 0.845, -0.535], [0.075, 1.02, -0.51]],
  front: { hip: [0.085, 0.5, -0.27], knee: [0.09, 0.355, -0.2], ankle: [0.09, 0.1, -0.25], toe: [0.09, 0, -0.29], r: [0.052, 0.031, 0.02, 0.028] },
  hind: { hip: [0.085, 0.53, 0.29], knee: [0.105, 0.36, 0.2], ankle: [0.095, 0.17, 0.38], toe: [0.095, 0, 0.33], r: [0.068, 0.038, 0.02, 0.028] },
  walk: 3.2, run: 8.5, strideWalk: 0.36, strideRun: 0.8, dutyWalk: 0.6, dutyRun: 0.34, lift: 0.085,
  offWalk: [0.25, 0.75, 0, 0.5], offRun: [0.5, 0.63, 0, 0.13],
  bobWalk: 0.012, bobRun: 0.05, rockRun: 0.13, lieH: 0.13, sitDrop: 0.3,
};

type JackalVariant = 'base' | 'pale' | 'marrowjaw';

function buildJackal(v: JackalVariant): BeastModel {
  const S = JACKAL;
  const g = new Geo();
  const pale = v === 'pale';
  const C = pale
    ? { back: 0xd9d2c2, belly: 0xf1ece0, dark: 0x8a8378, sock: 0xb8b0a0, nose: 0x2a2422, ear: 0x6a5f58, tail: 0xf4f0e6, mane: 0x3a2f2c }
    : v === 'marrowjaw'
      ? { back: 0x5c4634, belly: 0x9a7f5e, dark: 0x241a14, sock: 0x2e221a, nose: 0x120e0c, ear: 0x1c1410, tail: 0x241a14, mane: 0x15100d }
      : { back: 0x9b7a52, belly: 0xd8bf94, dark: 0x4a3626, sock: 0x5a4330, nose: 0x1a1412, ear: 0x2a1e16, tail: 0x3a2a1e, mane: 0x2a1e16 };
  // torso: deep narrow chest, tucked waist
  const st: [number, number, number, number][] = [
    [0.4, 0.585, 0.045, 0.055], [0.33, 0.57, 0.092, 0.105], [0.2, 0.565, 0.1, 0.108], [0.06, 0.55, 0.105, 0.122],
    [-0.1, 0.52, 0.12, 0.158], [-0.24, 0.515, 0.126, 0.168], [-0.33, 0.545, 0.1, 0.135], [-0.38, 0.57, 0.07, 0.1],
  ];
  g.tube(st.map(([z, y, rx, ry]) => R([0, y, z], rx, ry, C.back, spineSkin(S, z))), {
    radial: 12, under: C.belly, cap0: 0.6, cap1: 0.4,
    color: (_i, a, col) => (Math.sin(a) > 0.86 ? mixc(col, C.dark, 0.55) : null),
  });
  // neck
  g.tube([
    R([0, 0.555, -0.3], 0.092, 0.115, C.back, QB.chest),
    R([0, 0.615, -0.36], 0.078, 0.092, C.back, [QB.chest, QB.neck1, 0.6]),
    R([0, 0.68, -0.43], 0.066, 0.074, C.back, [QB.neck1, QB.neck2, 0.6]),
    R([0, 0.74, -0.5], 0.06, 0.066, C.back, [QB.neck2, QB.neck3, 0.6]),
    R([0, 0.785, -0.545], 0.058, 0.062, C.back, [QB.neck3, QB.head, 0.6]),
  ], { radial: 10, under: C.belly, cap0: -1, cap1: -1 });
  // head: broad skull, long narrow muzzle
  g.tube([
    R([0, 0.792, -0.5], 0.05, 0.052, C.back, QB.head),
    R([0, 0.797, -0.565], 0.068, 0.064, C.back, QB.head),
    R([0, 0.79, -0.63], 0.054, 0.05, C.back, QB.head),
    R([0, 0.776, -0.7], 0.034, 0.033, mixc(C.back, C.dark, 0.3), QB.head),
    R([0, 0.768, -0.78], 0.026, 0.025, mixc(C.back, C.dark, 0.4), QB.head),
    R([0, 0.764, -0.83], 0.021, 0.02, C.nose, QB.head),
  ], { radial: 10, under: C.belly, underAmt: 0.8, cap0: 0.5, cap1: 0.7 });
  g.tube([
    R([0, 0.748, -0.56], 0.04, 0.02, C.belly, QB.jaw),
    R([0, 0.744, -0.68], 0.026, 0.014, C.belly, QB.jaw),
    R([0, 0.744, -0.8], 0.017, 0.01, C.dark, QB.jaw),
  ], { radial: 6, cap0: 0.4, cap1: 0.6 });
  // fangs + eyes
  for (const s of [-1, 1]) {
    g.shard([s * 0.016, 0.758, -0.79], [s * 0.017, 0.728, -0.795], 0.006, 0xf2ead6, QB.head, { sides: 3 });
    g.blob([s * 0.046, 0.812, -0.6], 0.012, 0.011, 0.014, 0x0a0806, QB.head, 6, 4);
    g.blob([s * 0.05, 0.813, -0.604], 0.007, 0.007, 0.008, 0xffc860, QB.head, 5, 3, { glow: () => 1 });
    // ears: tall, dark-backed
    g.limb([[s * 0.04, 0.83, -0.535], [s * 0.058, 0.93, -0.525], [s * 0.078, 1.02, -0.505]], 0.036, 0.004, C.back, QB.earL + (s > 0 ? 1 : 0), { squash: 0.35, col1: C.ear, radial: 6, cap0: -1 });
  }
  // tail: a brush
  g.tube([
    R(S.tail[0], 0.028, 0.028, C.back, [QB.hips, QB.tail1, 0.6]),
    R([0, 0.55, 0.455], 0.05, 0.05, C.back, QB.tail1),
    R(S.tail[1], 0.062, 0.062, mixc(C.back, C.tail, 0.4), [QB.tail1, QB.tail2, 0.5]),
    R(S.tail[2], 0.056, 0.056, C.tail, [QB.tail2, QB.tail3, 0.5]),
    R([0, 0.35, 0.72], 0.038, 0.038, C.tail, QB.tail3),
    R(S.tail[3], 0.008, 0.008, pale ? C.tail : shadec(C.tail, 0.6), QB.tail3),
  ], { radial: 8, cap0: -1, cap1: 0.5 });
  // legs
  for (const s of [-1, 1]) {
    quadLeg(g, S.front, s, QB.chest, s < 0 ? [QB.flU, QB.flL, QB.flF] : [QB.frU, QB.frL, QB.frF], C.back, C.sock, { radial: 7 });
    quadLeg(g, S.hind, s, QB.hips, s < 0 ? [QB.hlU, QB.hlL, QB.hlF] : [QB.hrU, QB.hrL, QB.hrF], C.back, C.sock, { radial: 7 });
  }
  // ---- variants ----
  if (pale || v === 'marrowjaw') {
    // a ridge of quills from the skull to the tail
    const n = pale ? 11 : 8;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const z = -0.47 + k * 0.82;
      const y = z < -0.3 ? 0.8 - (z + 0.47) * 0.5 : 0.69 - sstep(-0.3, 0.3, z) * 0.06;
      const h = (pale ? 0.19 : 0.13) * (0.6 + 0.4 * Math.sin(k * Math.PI)) * (i % 2 ? 0.75 : 1);
      g.shard([0, y - 0.02, z], [0, y + h, z + 0.07 + h * 0.4], 0.02, C.mane, z < -0.33 ? QB.neck2 : spineSkin(S, z), { sides: 3, col1: pale ? 0xe8e2d4 : 0x6a5a4a, flatX: 0.5 });
    }
  }
  const rig=quadRig(S);
  if (v === 'marrowjaw') {
    jawMantle(g,rig);
    // skull plate over the snout, tusks, a collar of ribs
    g.tube([
      R([0, 0.812, -0.55], 0.062, 0.03, 0xd8cdb4, QB.head),
      R([0, 0.806, -0.63], 0.052, 0.028, 0xe6dcc4, QB.head),
      R([0, 0.792, -0.72], 0.036, 0.022, 0xd8cdb4, QB.head),
      R([0, 0.782, -0.8], 0.028, 0.018, 0xc8bc9f, QB.head),
    ], { radial: 8, cap0: 0.3, cap1: 0.5, flat: true });
    for (const s of [-1, 1]) {
      g.shard([s * 0.03, 0.75, -0.72], [s * 0.05, 0.69, -0.76], 0.012, 0xe6dcc4, QB.jaw, { sides: 3 });
      for (let i = 0; i < 3; i++) {
        const a = 0.5 + i * 0.55;
        g.limb([[s * 0.02, 0.72, -0.4], [s * Math.sin(a) * 0.1, 0.67 - Math.cos(a) * 0.1, -0.39 + i * 0.012], [s * Math.sin(a + 0.6) * 0.115, 0.67 - Math.cos(a + 0.6) * 0.115, -0.37]], 0.012, 0.005, 0xded3ba, QB.neck1, { radial: 5 });
      }
    }
  }
  if (pale) {
    for (const s of [-1, 1]) g.blob([s * 0.05, 0.813, -0.604], 0.009, 0.009, 0.01, 0xff5030, QB.head, 5, 3, { glow: () => 1 });
  }
  return {
    geometry: g.build(), rig,
    mat: { kind: 'hide', glow: pale ? [6, 1.2, 0.5] : [4.5, 2.6, 0.7], glowBase: 0.7, glowPower: 1.2, detail: 5, detailAmt: 0.3, dustY: 0.16 },
    points: { center: [QB.body, [0, 0, 0]], head: [QB.head, [0, 0, -0.08]], weak: [QB.head, [0, 0, -0.08]], back: [QB.body, [0, 0.12, 0]], muzzle: [QB.head, [0, -0.02, -0.28]] },
    radius: 0.5, height: 1.0,
  };
}

export function makeJackal(o: { rare?: boolean; elite?: boolean; scale?: number; seed?: number }): Quad {
  const v: JackalVariant = o.elite ? 'marrowjaw' : o.rare ? 'pale' : 'base';
  const model = cachedModel(`jackal:${v}`, () => buildJackal(v));
  const Actor=o.elite?Marrowjaw:Quad;
  return new Actor(model, JACKAL, (o.scale ?? 1) * (o.elite ? 1.5 : o.rare ? 1.12 : 1), o.seed ?? 1);
}

// ---------------------------------------------------------------------------------------------
// Horned Strider
// ---------------------------------------------------------------------------------------------

const STRIDER: QuadSpec = {
  kind: 'charger',
  body: [0, 1.66, 0.02], chest: [0, 1.7, -0.36], hips: [0, 1.62, 0.42],
  neck: [[0, 1.74, -0.6], [0, 1.72, -0.8], [0, 1.66, -0.97]], head: [0, 1.58, -1.1], jaw: [0, 1.44, -1.14], muzzle: [0, 1.16, -1.36],
  tail: [[0, 1.62, 0.64], [0, 1.4, 0.77], [0, 1.16, 0.82], [0, 0.94, 0.82]],
  ears: [[0.11, 1.6, -1.02], [0.24, 1.62, -0.96]],
  front: { hip: [0.2, 1.46, -0.36], knee: [0.2, 1.19, -0.29], ankle: [0.19, 0.62, -0.38], toe: [0.19, 0, -0.4], r: [0.12, 0.062, 0.046, 0.058] },
  hind: { hip: [0.19, 1.5, 0.42], knee: [0.2, 1.1, 0.3], ankle: [0.19, 0.64, 0.52], toe: [0.19, 0, 0.46], r: [0.14, 0.066, 0.044, 0.058] },
  walk: 3.5, run: 9, strideWalk: 1.0, strideRun: 2.1, dutyWalk: 0.62, dutyRun: 0.4, lift: 0.3,
  offWalk: [0.25, 0.75, 0, 0.5], offRun: [0.5, 0.62, 0, 0.12],
  bobWalk: 0.03, bobRun: 0.1, rockRun: 0.075, lieH: 0.36, sitDrop: 1.0,
};

type StriderVariant = 'base' | 'ironhorn' | 'longhorn';

function buildStrider(v: StriderVariant): BeastModel {
  const S = STRIDER;
  const g = new Geo();
  const iron = v === 'ironhorn';
  const C = iron
    ? { back: 0x4c3b36, belly: 0x8a7462, dark: 0x191312, sock: 0x141010, face: 0x120e0d, horn: 0x5d5c62, hornTip: 0x1b1a1e, mane: 0x0f0c0c, blaze: 0x8a7462 }
    : v === 'longhorn'
      ? { back: 0x7b5a44, belly: 0xcbb596, dark: 0x30241e, sock: 0x2a201b, face: 0x3a2e28, horn: 0xe9dec4, hornTip: 0x4a3a2c, mane: 0xb8ad9c, blaze: 0xd8cfc0 }
      : { back: 0x8e4d2c, belly: 0xdcbb8a, dark: 0x3a2018, sock: 0x24160f, face: 0x2c1a14, horn: 0xe6d6b0, hornTip: 0x2e2018, mane: 0x1e120d, blaze: 0xe6cfa4 };
  // torso: a short barrel under a tall shoulder hump
  const st: [number, number, number, number][] = [
    [0.68, 1.6, 0.05, 0.08], [0.56, 1.57, 0.19, 0.23], [0.32, 1.55, 0.245, 0.3], [0.06, 1.57, 0.265, 0.345],
    [-0.2, 1.66, 0.285, 0.45], [-0.42, 1.68, 0.255, 0.44], [-0.6, 1.62, 0.17, 0.31], [-0.72, 1.6, 0.09, 0.19],
  ];
  g.tube(st.map(([z, y, rx, ry]) => R([0, y, z], rx, ry, C.back, spineSkin(S, z))), {
    radial: 14, under: C.belly, cap0: 0.6, cap1: 0.5,
    color: (i, a, col) => {
      // pale flank bars, dark spine
      if (Math.sin(a) > 0.9) return mixc(col, C.dark, 0.6);
      const bar = Math.sin(a) > -0.2 && Math.sin(a) < 0.55 && (i === 2 || i === 3) && Math.abs(Math.cos(a)) > 0.5;
      return bar ? mixc(col, C.belly, 0.55) : null;
    },
  });
  // neck: thick, carried low and forward
  g.tube([
    R([0, 1.66, -0.56], 0.17, 0.27, C.back, QB.chest),
    R([0, 1.72, -0.7], 0.135, 0.2, C.back, [QB.chest, QB.neck1, 0.6]),
    R([0, 1.72, -0.84], 0.115, 0.16, C.back, [QB.neck1, QB.neck2, 0.6]),
    R([0, 1.68, -0.97], 0.105, 0.135, mixc(C.back, C.face, 0.4), [QB.neck2, QB.neck3, 0.6]),
    R([0, 1.62, -1.07], 0.1, 0.12, C.face, [QB.neck3, QB.head, 0.6]),
  ], { radial: 10, under: C.belly, underAmt: 0.6, cap0: -1, cap1: -1 });
  // head: a long hanging face
  const face: Ring[] = [
    R([0, 1.64, -1.02], 0.085, 0.07, C.face, QB.head),
    R([0, 1.58, -1.1], 0.105, 0.1, C.face, QB.head),
    R([0, 1.48, -1.18], 0.092, 0.09, C.face, QB.head),
    R([0, 1.36, -1.26], 0.07, 0.07, C.face, QB.head),
    R([0, 1.24, -1.33], 0.062, 0.058, C.face, QB.head),
    R([0, 1.17, -1.37], 0.056, 0.048, shadec(C.face, 0.6), QB.head),
  ];
  g.tube(face, { radial: 10, cap0: 0.5, cap1: 0.6, color: (i, a, col) => (Math.sin(a) > 0.75 && i >= 1 && i <= 4 ? C.blaze : null) });
  g.tube([
    R([0, 1.44, -1.12], 0.06, 0.035, C.face, QB.jaw),
    R([0, 1.3, -1.21], 0.048, 0.03, C.face, QB.jaw),
    R([0, 1.16, -1.3], 0.04, 0.025, shadec(C.face, 0.7), QB.jaw),
  ], { radial: 6, cap0: 0.4, cap1: 0.6 });
  // beard
  g.limb([[0, 1.3, -1.19], [0, 1.16, -1.14], [0, 1.04, -1.12]], 0.035, 0.005, C.mane, QB.jaw, { radial: 5, squash: 0.6 });
  for (const s of [-1, 1]) {
    g.blob([s * 0.088, 1.55, -1.14], 0.018, 0.02, 0.024, 0x080605, QB.head, 6, 4);
    g.blob([s * 0.096, 1.552, -1.145], 0.01, 0.011, 0.013, 0xffb040, QB.head, 5, 3, { glow: () => 1 });
    // ears: leaf-shaped, held out sideways
    g.limb([[s * 0.1, 1.6, -1.02], [s * 0.19, 1.63, -0.99], [s * 0.27, 1.6, -0.96]], 0.02, 0.004, C.face, QB.earL + (s > 0 ? 1 : 0), { radial: 5, squash: 2.2, side: [0, 0, 1] });
  }
  // ---- horns: great forward-hooking crescents ----
  const horn = (s: number, k: number, broken: boolean) => {
    const P: V3[] = [
      [s * 0.07, 1.63, -1.0], [s * (0.07 + 0.2 * k), 1.63 + 0.14 * k, -0.95], [s * (0.07 + 0.4 * k), 1.63 + 0.4 * k, -0.98],
      [s * (0.07 + 0.47 * k), 1.63 + 0.68 * k, -1.02 - 0.14 * k], [s * (0.07 + 0.4 * k), 1.63 + 0.9 * k, -1.02 - 0.38 * k], [s * (0.07 + 0.26 * k), 1.63 + 1.0 * k, -1.02 - 0.62 * k],
    ];
    const pts = broken ? P.slice(0, 3) : P;
    const n = pts.length;
    const rings: Ring[] = pts.map((p, i) => {
      const t = i / (P.length - 1);
      const rr = 0.082 * Math.sqrt(k) * (1 - t * 0.86) * (i % 2 ? 0.94 : 1.06);
      return R(p, rr, rr, mixc(C.horn, C.hornTip, sstep(0.55, 1, t)), QB.head, iron && i % 2 === 0 ? 0.6 : 0);
    });
    g.tube(rings, { radial: 8, cap0: 0.3, cap1: broken ? 0.1 : 1.5, shade: (i, a) => 0.82 + 0.18 * Math.sin(a * 2 + i) + (i % 2 ? -0.1 : 0.08) });
    void n;
  };
  if (v === 'longhorn') {
    horn(1, 1.55, false);
    horn(-1, 1.0, true);
  } else {
    horn(1, iron ? 1.12 : 1, false);
    horn(-1, iron ? 1.12 : 1, false);
  }
  // boss plate between the horns
  g.blob([0, 1.67, -1.02], 0.12, 0.05, 0.07, C.horn, QB.head, 8, 4, { shade: () => 0.85 });
  // dorsal mane: a crest of bristles over the hump
  const nm = 9;
  for (let i = 0; i < nm; i++) {
    const k = i / (nm - 1);
    const z = -0.86 + k * 1.0;
    const top = z < -0.56 ? 1.9 + (z + 0.56) * 0.1 : 2.08 - sstep(-0.3, 0.3, z) * 0.22;
    const h = 0.2 * (0.5 + 0.5 * Math.sin(k * Math.PI)) + 0.06;
    g.shard([0, top - 0.06, z], [0, top + h, z + 0.1], 0.05, C.mane, z < -0.56 ? [QB.chest, QB.neck1, 0.5] : spineSkin(S, z), { sides: 3, flatX: 0.4, col1: v === 'longhorn' ? 0xd8cfc0 : shadec(C.mane, 1.8) });
  }
  // tail with a tuft
  g.tube([
    R(S.tail[0], 0.04, 0.04, C.back, [QB.hips, QB.tail1, 0.6]),
    R(S.tail[1], 0.026, 0.026, C.back, [QB.tail1, QB.tail2, 0.5]),
    R(S.tail[2], 0.02, 0.02, C.back, [QB.tail2, QB.tail3, 0.5]),
    R([0, 1.08, 0.825], 0.05, 0.05, C.mane, QB.tail3),
    R(S.tail[3], 0.01, 0.01, C.mane, QB.tail3),
  ], { radial: 6, cap0: -1, cap1: 0.5 });
  for (const s of [-1, 1]) {
    quadLeg(g, S.front, s, QB.chest, s < 0 ? [QB.flU, QB.flL, QB.flF] : [QB.frU, QB.frL, QB.frF], C.back, C.sock, { radial: 8, knob: 1.45, bands: true, footCol: 0x15100d });
    quadLeg(g, S.hind, s, QB.hips, s < 0 ? [QB.hlU, QB.hlL, QB.hlF] : [QB.hrU, QB.hrL, QB.hrF], C.back, C.sock, { radial: 8, knob: 1.45, bands: true, footCol: 0x15100d });
  }
  if (iron) {
    // riveted plates over the shoulders and a spiked brow
    for (const s of [-1, 1]) {
      g.tube([
        R([s * 0.2, 1.98, -0.3], 0.02, 0.16, 0x4a4a50, QB.chest),
        R([s * 0.29, 1.78, -0.32], 0.03, 0.21, 0x5d5c62, QB.chest),
        R([s * 0.31, 1.52, -0.34], 0.03, 0.17, 0x3d3c42, QB.chest),
      ], { radial: 6, cap0: 0.2, cap1: 0.2, flat: true, glow: (i, a) => (i === 1 && Math.abs(Math.cos(a)) > 0.9 ? 0.7 : 0) });
      g.shard([s * 0.3, 1.8, -0.32], [s * 0.5, 1.9, -0.36], 0.04, 0x5d5c62, QB.chest, { sides: 4, col1: 0x1b1a1e });
    }
    g.shard([0, 1.66, -1.08], [0, 1.82, -1.3], 0.04, 0x5d5c62, QB.head, { sides: 4, col1: 0x1b1a1e, glow: 0.4 });
  }
  return {
    geometry: g.build(), rig: quadRig(S),
    mat: { kind: 'hide', glow: iron ? [6, 1.6, 0.3] : [4, 2.2, 0.5], glowBase: 0.6, glowPower: 1.4, detail: 2.2, detailAmt: 0.28, dustY: 0.5 },
    points: { center: [QB.body, [0, 0, 0]], head: [QB.head, [0, -0.1, -0.1]], weak: [QB.body, [0.3, -0.05, 0.12]], back: [QB.body, [0, 0.4, -0.1]], muzzle: [QB.head, [0, -0.4, -0.26]] },
    radius: 1.0, height: 2.6,
  };
}

export function makeStrider(o: { rare?: boolean; elite?: boolean; scale?: number; seed?: number }): Quad {
  const v: StriderVariant = o.elite ? 'longhorn' : o.rare ? 'ironhorn' : 'base';
  const model = cachedModel(`strider:${v}`, () => buildStrider(v));
  return new Quad(model, STRIDER, (o.scale ?? 1) * (o.elite ? 1.35 : o.rare ? 1.1 : 1), o.seed ?? 1);
}
