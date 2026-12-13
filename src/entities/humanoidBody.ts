// Procedural humanoid: one skinned mesh built from elliptical tubes around a small skeleton.
// The player, townsfolk, drovers and raiders are all this body with different outfits.
//
// Model space: feet at the origin, faces -z, +x is the body's right, y up.
// At rest every bone is axis-aligned, so on any bone:
//   rotation.x > 0 swings what hangs below it FORWARD (legs, arms) / tips what stands on it BACK
//   rotation.y > 0 turns left, rotation.z > 0 rolls toward the body's left.

import * as THREE from 'three';
import { boundRig } from '../render/visibility';
import { atmo } from '../render/atmosphere';
import { reflection } from './heartStone';
import { boots } from './boots';
import { hideGrain } from './garmentWear';
import { glove } from './hands';
import { portrait } from './portrait';
import { headdress } from './headdress';

import { B, BONE_NAMES, REST, PARENT, type BoneId, type Ring, type Outfit, MeshBuilder, r } from './humanoidKit';
export { B, BONE_NAMES, type BoneId, type Outfit, type OutfitColors, LEG_LOWER, LEG_UPPER, ARM_LOWER, ARM_UPPER, HIP_HEIGHT } from './humanoidKit';

export const OUTFITS = {
  /** The player: sun-bleached tunic, indigo mantle, saffron scarf. Cool against the warm sand. */
  wanderer: {
    seed: 1, build: 1, head: 'hood', goggles: true, veil: false, pauldron: 'none', skirt: 0.36, pack: false, mantle: true, bracers: true,
    colors: { tunic: 0xb9ab90, trim: 0xd9952a, trousers: 0x3f3832, wraps: 0x9a8562, leather: 0x3f2a1e, scarf: 0xd9952a, head: 0x24406a, skin: 0xbe7954, metal: 0xc9a25a, cloak: 0x24406a },
  },
  raider: {
    seed: 2, build: 1.08, head: 'helm', goggles: false, veil: true, pauldron: 'both', skirt: 0.22, pack: false, mantle: true, bracers: true,
    colors: { tunic: 0x5a2a22, trim: 0x1c1512, trousers: 0x3a2e28, wraps: 0x4a3a30, leather: 0x35271f, scarf: 0x8f1f1a, head: 0x3b3531, skin: 0x8a5a3c, metal: 0x6d665e, cloak: 0x4a1a16 },
  },
  villager: {
    seed: 3, build: 0.97, head: 'turban', goggles: false, veil: false, pauldron: 'none', skirt: 0.5, pack: false, mantle: true, bracers: false,
    colors: { tunic: 0xcbb38a, trim: 0x8a4a2a, trousers: 0x6b5a48, wraps: 0xb39a78, leather: 0x5a3a26, scarf: 0x4f8a86, head: 0xe6dcc8, skin: 0x9a6a46, metal: 0xb08a4a, cloak: 0x7a5a3c },
  },
  drover: {
    seed: 4, build: 1.02, head: 'hood', goggles: true, veil: true, pauldron: 'none', skirt: 0.42, pack: true, mantle: true, bracers: false,
    colors: { tunic: 0x9a8662, trim: 0x5a4630, trousers: 0x54463a, wraps: 0x8a7658, leather: 0x4a3524, scarf: 0xb8562a, head: 0x8a7a5c, skin: 0x8f6040, metal: 0xa88a52, cloak: 0x80694a },
  },
  guard: {
    seed: 5, build: 1.1, head: 'helm', goggles: false, veil: false, pauldron: 'both', skirt: 0.3, pack: false, mantle: true, bracers: true,
    colors: { tunic: 0x2f5a5c, trim: 0xc9a25a, trousers: 0x3a3430, wraps: 0x8a7a62, leather: 0x3a281c, scarf: 0xd8cdb8, head: 0xb08a4a, skin: 0x8a5c3e, metal: 0xc9a25a, cloak: 0x2a4a4c },
  },
  pilgrim: {
    seed: 6, build: 0.94, head: 'hood', goggles: false, veil: true, pauldron: 'none', skirt: 0.62, pack: false, mantle: true, bracers: false,
    colors: { tunic: 0xe4dfd2, trim: 0x9aa7b8, trousers: 0x8a8478, wraps: 0xcfc8b8, leather: 0x6a5a48, scarf: 0x8fa6c4, head: 0xe4dfd2, skin: 0x9a6c4a, metal: 0xcfd3d8, cloak: 0xd4cfc2 },
  },
} satisfies Record<string, Outfit>;

// ---------------------------------------------------------------------------------------------
// Geometry builder
// ---------------------------------------------------------------------------------------------

export function buildHumanoidGeometry(o: Outfit, hero = false): THREE.BufferGeometry {
  const m = new MeshBuilder();
  const C = o.colors;
  // the hero is on screen all game, an arm's length from the lens in every scripted shot
  m.sub = hero ? 3 : 2;
  m.radialK = hero ? 1.34 : 1;
  m.finish.set(C.skin, 3).set(C.leather, 1).set(C.metal, 2).set(0x10161e, 4);
  const k = o.build;
  /** Soft cloth folds: a few shallow vertical pleats that shift with height. */
  const folds = (n: number, amt: number) => (ring: number, a: number) => 1 - amt + amt * Math.abs(Math.sin(a * n + ring * 0.9));

  // ---- torso: pelvis -> waist -> ribs -> shoulders ----
  m.tube([
    r([0, 0.86, 0.005], 0.132 * k, 0.1 * k, C.trousers, B.hips),
    r([0, 0.93, 0.005], 0.156 * k, 0.112 * k, C.tunic, B.hips, B.hips, 0, 2.3),
    r([0, 1.02, 0.004], 0.144 * k, 0.102 * k, C.tunic, B.hips, B.spine, 0.5, 2.3),
    r([0, 1.1, 0], 0.136 * k, 0.098 * k, C.tunic, B.spine, B.spine, 0, 2.2),
    r([0, 1.2, -0.004], 0.154 * k, 0.11 * k, C.tunic, B.spine, B.chest, 0.5, 2.3),
    r([0, 1.3, -0.012], 0.176 * k, 0.124 * k, C.tunic, B.chest, B.chest, 0, 2.3),
    r([0, 1.4, -0.008], 0.182 * k, 0.118 * k, C.tunic, B.chest, B.chest, 0, 2.3),
    r([0, 1.465, 0], 0.146 * k, 0.096 * k, C.tunic, B.chest, B.chest, 0, 2.2),
    r([0, 1.5, 0.004], 0.07, 0.07, C.scarf, B.chest, B.neck, 0.5),
  ], { radial: 20, cap0: 0.4, cap1: 0.2, shade: folds(3, 0.1) });

  // ---- body armour over the tunic ----
  const AR = o.armour;
  if (AR) {
    const scale = AR.kind === 'scale';
    if (scale) m.finish.set(AR.col, 2);
    const g = 1.075;
    m.tube([
      r([0, 1.06, 0.002], 0.139 * k * g, 0.1 * k * g, AR.col, B.spine, B.spine, 0, 2.3),
      r([0, 1.1, 0], 0.136 * k * g, 0.098 * k * g, AR.col, B.spine, B.spine, 0, 2.2),
      r([0, 1.2, -0.004], 0.154 * k * g, 0.11 * k * g, AR.col, B.spine, B.chest, 0.5, 2.3),
      r([0, 1.3, -0.012], 0.176 * k * g, 0.124 * k * g, AR.col, B.chest, B.chest, 0, 2.3),
      r([0, 1.4, -0.008], 0.182 * k * g, 0.118 * k * g, AR.col, B.chest, B.chest, 0, 2.3),
      r([0, 1.452, -0.002], 0.158 * k * g, 0.104 * k * g, AR.col, B.chest, B.chest, 0, 2.2),
    ], {
      radial: 24, cap0: -1, cap1: -1,
      // scale: rows of rounded plates, each row offset by half a plate; a jack: quilting lines
      shade: scale
        ? (ring, a) => 0.62 + 0.38 * Math.pow(Math.abs(Math.sin(a * 9 + ring * 1.5708)), 0.6)
        : (ring, a) => 0.86 + 0.14 * Math.pow(Math.abs(Math.sin(a * 7)), 0.35),
    });
  }

  // ---- belt, buckle, pouches ----
  m.tube([
    r([0, 0.992, 0.004], 0.158 * k, 0.114 * k, C.leather, B.hips, B.spine, 0.35, 2.3),
    r([0, 1.0, 0.004], 0.164 * k, 0.12 * k, C.leather, B.hips, B.spine, 0.4, 2.3),
    r([0, 1.04, 0.004], 0.162 * k, 0.118 * k, C.leather, B.hips, B.spine, 0.5, 2.3),
    r([0, 1.048, 0.004], 0.154 * k, 0.11 * k, C.leather, B.hips, B.spine, 0.5, 2.3),
  ], { radial: 20, cap0: -1, cap1: -1 });
  m.blob([0, 1.02, -0.122 * k], 0.026, 0.028, 0.012, C.metal, B.hips, 8, 4);
  // Sash: a band of scarf cloth under the belt with a knot and tails on the left hip
  m.tube([
    r([0, 0.955, 0.004], 0.162 * k, 0.118 * k, C.scarf, B.hips, B.hips, 0, 2.3),
    r([0, 0.992, 0.004], 0.163 * k, 0.119 * k, C.scarf, B.hips, B.spine, 0.3, 2.3),
  ], { radial: 20, cap0: -1, cap1: -1 });
  m.tube([
    r([-0.15 * k, 0.975, -0.06], 0.03, 0.026, C.scarf, B.hips),
    r([-0.165 * k, 0.88, -0.065], 0.034, 0.016, C.scarf, B.hips, B.thighL, 0.4),
    r([-0.17 * k, 0.74, -0.06], 0.03, 0.01, C.scarf, B.hips, B.thighL, 0.7),
    r([-0.172 * k, 0.66, -0.055], 0.018, 0.006, C.trim, B.thighL),
  ], { radial: 6, cap0: 0.6, cap1: 0.5 });
  m.blob([0.15 * k, 0.955, -0.05], 0.042, 0.056, 0.038, C.leather, B.hips, 8, 5);
  m.blob([-0.135 * k, 0.95, 0.07], 0.038, 0.048, 0.034, C.leather, B.hips, 8, 5);

  // ---- tunic skirt: follows the thighs so it opens with the stride ----
  if (o.skirt > 0) {
    const low = 0.9 - o.skirt;
    const n = 6;
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const y = 0.96 - t * (0.96 - low);
      const flare = 1 + t * 0.3;
      rings.push(r([0, y, 0.004], 0.16 * k * flare, 0.116 * k * flare * (1 + t * 0.14), i === n ? C.trim : C.tunic, B.hips, B.hips, 0, 2.2));
    }
    m.tube(rings, {
      radial: 24, cap0: -1, cap1: -1,
      weight: (_ring, a, ring) => {
        const t = (0.96 - ring.c[1]) / Math.max(0.01, 0.96 - low);
        const wt = Math.min(0.8, t * 1.05);
        const right = Math.max(0, Math.min(1, Math.cos(a) * 1.6 + 0.5));
        return { b: [B.hips, B.thighR, B.thighL], w: [1 - wt, wt * right, wt * (1 - right)] };
      },
      // Hem hangs longer front and back, and ripples.
      disp: (ring, a) => {
        const t = ring / n;
        return [0, -t * t * (0.07 * Math.abs(Math.sin(a)) + 0.012 * Math.sin(a * 7)), 0];
      },
      shade: (ring, a) => (0.8 + 0.2 * Math.abs(Math.sin(a * 5 + ring * 0.5))) * (1 - 0.12 * (ring / n)),
      scale: (ring, a) => 1 + 0.025 * Math.sin(a * 10 + ring) * (ring / n),
    });
  }

  // ---- armour below the belt: a fauld over the skirt (quilted, bone slats or scale) ----
  if (AR) {
    const len = AR.kind === 'scale' ? 0.25 : 0.21, n = 5, top = 0.972, cut = AR.kind !== 'jack';
    const face = AR.kind === 'ribs' ? AR.plate ?? AR.col : AR.col;
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, flare = 1.06 + t * 0.2;
      const col = i === 0 ? AR.col : !cut && i === n ? C.trim : face;
      rings.push(r([0, top - t * len, 0.004], 0.16 * k * flare, 0.116 * k * flare * (1 + t * 0.1), col, B.hips, B.hips, 0, 2.2));
    }
    m.tube(rings, {
      radial: 56, cap0: -1, cap1: -1,
      weight: (_ring, a, ring) => {
        const wt = Math.min(0.7, ((top - ring.c[1]) / len) * 0.9);
        const right = Math.max(0, Math.min(1, Math.cos(a) * 1.6 + 0.5));
        return { b: [B.hips, B.thighR, B.thighL], w: [1 - wt, wt * right, wt * (1 - right)] };
      },
      // slats and scale end in a row of points; a quilted hem hangs straight
      disp: (ring, a) => [0, cut && ring === n ? 0.045 * (1 - Math.abs(Math.sin(a * 7))) : 0, 0],
      // plates: dark seams between the columns, and each row a shade off the last
      shade: cut
        ? (ring, a) => (ring === 0 ? 1 : (0.5 + 0.5 * Math.pow(Math.abs(Math.sin(a * 7)), 0.3)) * (ring % 2 ? 1 : 0.82))
        : (ring, a) => (0.84 + 0.16 * Math.pow(Math.abs(Math.sin(a * 8)), 0.35)) * (ring % 2 ? 1 : 0.92),
    });
  }

  // ---- legs ----
  for (const s of [-1, 1]) {
    boots(m,o,s,hero);
    const sh = s < 0 ? B.shinL : B.shinR;
    const x = s * .097;
    if (AR && AR.kind !== 'jack') {
      // greave: a plate down the front of the shin, flared over the knee
      const pc = AR.plate ?? AR.col;
      m.tube([
        r([x * 1.03, 0.46, -0.05 * k], 0.03, 0.016, pc, sh),
        r([x * 1.03, 0.41, -0.052 * k], 0.046 * k, 0.026, pc, sh),
        r([x * 1.03, 0.33, -0.046 * k], 0.044 * k, 0.03, pc, sh),
        r([x * 1.03, 0.22, -0.034 * k], 0.036 * k, 0.028, pc, sh),
        r([x * 1.03, 0.17, -0.032], 0.03, 0.024, pc, sh),
      ], { radial: 10, cap0: 0.4, cap1: 0.5 });
    }
  }

  // ---- arms: loose sleeves to the elbow, wrapped forearms, gloved hands ----
  for (const s of [-1, 1]) {
    const ar = s < 0 ? B.armL : B.armR;
    const fo = s < 0 ? B.foreL : B.foreR;
    const ha = s < 0 ? B.handL : B.handR;
    const x0 = s * 0.2, x1 = s * 0.215, x2 = s * 0.225;
    const fore = o.bracers ? C.leather : C.wraps;
    m.tube([
      r([x0 * 0.92, 1.475, 0], 0.064 * k, 0.07 * k, C.tunic, B.chest, ar, 0.5),
      r([x0, 1.41, 0], 0.066 * k, 0.07 * k, C.tunic, ar),
      r([x1 * 0.98, 1.3, 0], 0.062 * k, 0.066 * k, C.tunic, ar),
      r([x1, 1.22, 0.004], 0.062 * k, 0.066 * k, C.tunic, ar, fo, 0.15),
      r([x1, 1.185, 0.004], 0.058 * k, 0.062 * k, C.trim, ar, fo, 0.3),
      r([x1, 1.18, 0.004], 0.047 * k, 0.05 * k, C.wraps, ar, fo, 0.35),
      r([x1, 1.155, 0.006], 0.045 * k, 0.048 * k, C.wraps, ar, fo, 0.5),
      r([x1, 1.12, 0.004], 0.047 * k, 0.05 * k, fore, ar, fo, 0.8),
      r([x2 * 0.98, 1.05, 0], 0.05 * k, 0.052 * k, fore, fo),
      r([x2, 0.95, 0], 0.04 * k, 0.042 * k, fore, fo),
      r([x2, 0.925, 0], 0.036, 0.038, C.metal, fo),
      r([x2, 0.895, 0], 0.031, 0.034, C.leather, fo, ha, 0.5),
    ], { radial: 12, cap0: 0.5, cap1: 0.2, shade: (ring, a) => (ring <= 3 ? 0.84 + 0.16 * Math.abs(Math.sin(a * 2.5 + ring * 1.1)) : 1) });
    glove(m,o,s,hero);
    if (o.pauldron === 'both' || (o.pauldron === 'left' && s < 0)) {
      // Shoulder guard: three lames stepping down the arm, each a shallow dome with a rolled rim
      const pc = AR?.plate ?? C.metal;
      const lame = (cx: number, cy: number, rx: number, ry: number, rz: number, bone: number, w: number) => {
        m.tube([
          r([cx + s * 0.012, cy - ry, 0], rx * 1.02, rz * 1.02, C.trim, bone, ar, w),
          r([cx + s * 0.012, cy - ry * 0.8, 0], rx * 1.05, rz * 1.05, C.trim, bone, ar, w),
          r([cx + s * 0.01, cy - ry * 0.62, 0], rx, rz, pc, bone, ar, w),
          r([cx + s * 0.004, cy - ry * 0.1, 0], rx * 0.95, rz * 0.96, pc, bone, ar, w),
          r([cx - s * 0.004, cy + ry * 0.45, 0], rx * 0.78, rz * 0.82, pc, bone, ar, w),
          r([cx - s * 0.012, cy + ry * 0.85, 0], rx * 0.46, rz * 0.5, pc, bone, ar, w),
        ], { radial: 14, cap0: 0.05, cap1: 0.3 });
      };
      lame(x0 * 1.27, 1.352, 0.062 * k, 0.04, 0.08 * k, ar, 1);
      lame(x0 * 1.2, 1.408, 0.074 * k, 0.044, 0.09 * k, ar, 1);
      lame(x0 * 1.04, 1.468, 0.09 * k, 0.05, 0.1 * k, B.chest, 0.6);
    }
    if (AR && AR.kind !== 'jack') {
      // a plate down the outside of the forearm
      const pc = AR.plate ?? AR.col;
      m.tube([
        r([x1 + s * 0.03, 1.118, 0.002], 0.026, 0.04 * k, pc, fo),
        r([x2 * 0.98 + s * 0.034, 1.07, 0], 0.03, 0.048 * k, pc, fo),
        r([x2 + s * 0.026, 0.985, 0], 0.026, 0.042 * k, pc, fo),
        r([x2 + s * 0.02, 0.945, 0], 0.022, 0.036 * k, pc, fo),
      ], { radial: 10, cap0: 0.5, cap1: 0.5 });
    }
  }

  const sub = m.sub, radial = m.radialK;
  m.sub = m.radialK = 1;
  portrait(m, o, hero);
  headdress(m, o, hero);
  m.sub = sub;
  m.radialK = radial;

  // ---- shoulder mantle (skinned short cape): drapes from the neck over the shoulders ----
  if (o.mantle) {
    const n = 5;
    const ys = [1.5, 1.475, 1.43, 1.36, 1.28, 1.2];
    const rx = [0.13, 0.19, 0.238, 0.262, 0.272, 0.28];
    const rz = [0.11, 0.132, 0.156, 0.172, 0.182, 0.19];
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) rings.push(r([0, ys[i], 0.006 + i * 0.002], rx[i] * k, rz[i] * k, i === n ? C.trim : C.cloak, B.chest));
    m.tube(rings, {
      radial: 24, cap0: -1, cap1: -1,
      weight: (ring, a) => {
        const t = ring / n;
        const side = Math.cos(a);
        const arm = Math.max(0, Math.abs(side) - 0.4) * 1.3 * t;
        return { b: [B.chest, side > 0 ? B.armR : B.armL, B.spine], w: [1 - arm - t * 0.2, arm, t * 0.2] };
      },
      // pointed front and back, like a poncho
      disp: (ring, a) => {
        const t = ring / n;
        return [0, -t * t * (0.16 * Math.pow(Math.abs(Math.sin(a)), 3) + 0.008 * Math.sin(a * 5)), 0];
      },
      shade: (ring, a) => (0.76 + 0.24 * Math.abs(Math.sin(a * 4 + ring * 0.7))) * (1 - 0.1 * (ring / n)),
      scale: (ring, a) => 1 + 0.03 * Math.sin(a * 8 + ring * 0.7) * (ring / n),
    });
  }

  // ---- pack: bedroll and satchel on the lower back ----
  if (o.pack) {
    m.tube([
      r([-0.175, 1.13, 0.14], 0.05, 0.05, C.wraps, B.spine),
      r([-0.16, 1.13, 0.142], 0.066, 0.066, C.wraps, B.spine),
      r([-0.1, 1.13, 0.144], 0.068, 0.068, C.wraps, B.spine),
      r([-0.095, 1.13, 0.144], 0.073, 0.073, C.leather, B.spine),
      r([-0.08, 1.13, 0.144], 0.073, 0.073, C.leather, B.spine),
      r([-0.075, 1.13, 0.144], 0.068, 0.068, C.wraps, B.spine),
      r([0.075, 1.13, 0.144], 0.068, 0.068, C.wraps, B.spine),
      r([0.08, 1.13, 0.144], 0.073, 0.073, C.leather, B.spine),
      r([0.095, 1.13, 0.144], 0.073, 0.073, C.leather, B.spine),
      r([0.1, 1.13, 0.144], 0.068, 0.068, C.wraps, B.spine),
      r([0.16, 1.13, 0.142], 0.066, 0.066, C.wraps, B.spine),
      r([0.175, 1.13, 0.14], 0.05, 0.05, C.wraps, B.spine),
    ], { axis: 'x', radial: 12, cap0: 0.3, cap1: 0.3 });
    m.tube([
      r([0, 1.19, 0.128], 0.104, 0.05, C.leather, B.chest, B.spine, 0.5, 3),
      r([0, 1.24, 0.134], 0.118, 0.06, C.leather, B.chest, B.spine, 0.3, 3),
      r([0, 1.36, 0.134], 0.114, 0.058, C.leather, B.chest, B.chest, 0, 3),
      r([0, 1.4, 0.128], 0.09, 0.04, C.leather, B.chest, B.chest, 0, 3),
    ], { radial: 12, cap0: 0.3, cap1: 0.6 });
    m.blob([0, 1.33, 0.196], 0.022, 0.026, 0.01, C.metal, B.chest, 6, 4);
    // Cross strap
    m.tube([
      r([0.16, 1.45, -0.02], 0.02, 0.02, C.leather, B.chest),
      r([0.07, 1.35, -0.124], 0.024, 0.01, C.leather, B.chest),
      r([-0.06, 1.2, -0.114], 0.024, 0.01, C.leather, B.chest, B.spine, 0.5),
      r([-0.15, 1.08, -0.04], 0.02, 0.02, C.leather, B.spine),
    ], { radial: 6, cap0: 0.3, cap1: 0.3 });
  }
  const geometry=m.build();
  geometry.userData.tailored=!hero;
  return geometry;
}

// ---------------------------------------------------------------------------------------------
// Skeleton + mesh
// ---------------------------------------------------------------------------------------------

export interface HumanoidBody {
  /** Add this to the scene (or to an actor root). Its origin is the feet. */
  group: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bones: Record<BoneId, THREE.Bone>;
  material: THREE.MeshStandardMaterial;
  outfit: Outfit;
  dispose(): void;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();

/** Woven-cloth detail in rest space, so it sticks to the body as it bends. */
export function fabric<T extends THREE.Material>(mat: T): T {
  const use=mat.userData.journey=new THREE.Vector4(.21,0,0,0);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uJourney={value:use};
    shader.uniforms.uHide={value:hideGrain()};
    shader.uniforms.uHeartLight=reflection;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vFin;\nattribute float aFin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvFin = aFin;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vFin;\nuniform sampler2D uNoiseTex;\nuniform vec4 uHeartLight;\nuniform vec4 uJourney;\nuniform sampler2D uHide;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        // what this is made of: 0 cloth, 1 leather, 2 metal, 3 skin, 4 glass
        float fCloth = 1.0 - smoothstep(0.3, 0.7, vFin);
        float fLeather = smoothstep(0.3, 0.7, vFin) * (1.0 - smoothstep(1.3, 1.7, vFin));
        float fMetal = smoothstep(1.3, 1.7, vFin) * (1.0 - smoothstep(2.3, 2.7, vFin));
        float fSkin = smoothstep(2.3, 2.7, vFin) * (1.0 - smoothstep(3.3, 3.7, vFin));
        float fEye = smoothstep(4.3, 4.7, vFin);
        float fGlass = smoothstep(3.3, 3.7, vFin) - fEye;
        vec2 fUv = vec2(vRest.x + vRest.z * 0.6, vRest.y);
        vec4 fbA = texture2D(uNoiseTex, vRest.xy * 2.3 + vRest.z * 1.7);
        vec4 fbS = texture2D(uNoiseTex, fUv * vec2(13.0, 1.1));  // slubs: long along the warp
        vec4 fbT = texture2D(uNoiseTex, fUv * vec2(1.4, 19.0));  // weft streaks
        vec4 fbG = texture2D(uNoiseTex, fUv * 46.0);             // grain
        // threads, shown only while a thread is wider than a pixel
        vec2 fTh = fUv * 2300.0;
        float fThK = 1.0 - smoothstep(0.5, 1.6, max(fwidth(fTh.x), fwidth(fTh.y)));
        float weave = sin(fTh.x) * sin(fTh.y) * fThK;
        // cloth: sun-bleach in broad patches, slubs and thread in fine ones
        diffuseColor.rgb *= 1.0 + fCloth * (-0.07 + 0.07 * fbA.r + 0.13 * (fbS.g - 0.5) + 0.1 * (fbT.b - 0.5) + 0.045 * weave);
        // Grain with an oblique bias so the vamp and fingers retain detail.
        vec2 fHideUv=vec2(vRest.x+.7*vRest.z,vRest.y-.37*vRest.z);
        vec4 skinGrain=texture2D(uHide,fHideUv*vec2(6.4,5.2));
        vec4 scuff=texture2D(uHide,fHideUv.yx*vec2(2.4,2.9)+.29);
        float rub=smoothstep(.56,.91,skinGrain.a*.55+scuff.a*.65);
        diffuseColor.rgb *= mix(1.,(1.13+.53*(skinGrain.a-.5)+.43*(scuff.a-.5))*skinGrain.b*scuff.b,fLeather);
        diffuseColor.rgb += vec3(.075,.041,.021)*rub*fLeather;
        diffuseColor.rgb *= 1.+fCloth*(.19*(scuff.a-.42)+.19*(fbS.r-.42));
        diffuseColor.rgb *= 1.0 + fSkin * 0.1 * (fbG.g - 0.5);
        diffuseColor.rgb *= 1.0 + fMetal * 0.16 * (fbG.b - 0.5);
        // dust gathers low: boots and hems take on the colour of the sand
        float fHeight = vRest.y+.056*(scuff.a-.46)+.02*(fbG.g-.5);
        float fDark = smoothstep(.024,.12,dot(diffuseColor.rgb,vec3(.25,.65,.1)));
        float travel = (1.0-smoothstep(.008,.31+.27*uJourney.x,fHeight))
          * (.023+.213*uJourney.x) * (.36+.65*skinGrain.a+fbT.b*.27)
          * (.36+.64*scuff.b) * (1.0-fMetal);
        float fWet = max(uJourney.y*(1.0-smoothstep(uJourney.z-.04,uJourney.z+.08,fHeight)),
          smoothstep(.001,.045,uJourney.w)*(1.-smoothstep(uJourney.w,uJourney.w+.025,fHeight)));
        fWet *= (fCloth+fLeather);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46,.285,.14)*(.56+.44*fDark),travel);
        diffuseColor.rgb *= 1.0-.58*fWet;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        normal = normalize(normal
          + fCloth * (vec3(fbS.r - 0.5, 0.0, fbS.a - 0.5) * 0.16 + vec3(cos(fTh.x) * sin(fTh.y), sin(fTh.x) * cos(fTh.y), 0.0) * 0.13 * fThK)
          + (fLeather + fSkin * 0.4) * (vec3(fbG.r, fbG.g, fbG.a) - 0.5) * 0.14
          + fMetal * (vec3(fbG.g, fbG.b, fbG.a) - 0.5) * 0.1);
        // Project the signed grain slope through the deformed surface.
        vec3 ud=dFdx(-vViewPosition),vd=dFdy(-vViewPosition);
        vec2 stx=dFdx(fHideUv),sty=dFdy(fHideUv);
        vec2 gr=(skinGrain.rg-.5)*1.42+(scuff.rg-.5)*.86;
        vec3 xu=cross(vd,normal),xv=cross(normal,ud);
        float jac=dot(ud,xu);
        vec3 dr=(dot(stx,gr)*xu+dot(sty,gr)*xv)/max(1.e-10,abs(jac));
        normal=normalize(normal-(.54*fLeather+.35*fCloth)*sign(jac)*dr);
        roughnessFactor = mix(roughnessFactor, .62+.3*(skinGrain.a-.5)-.14*rub, fLeather);
        roughnessFactor = mix(roughnessFactor, .34+.27*fCloth,fWet);
        roughnessFactor = mix(roughnessFactor, 0.62, fSkin);
        roughnessFactor = mix(roughnessFactor, 0.3, fMetal);
        roughnessFactor = mix(roughnessFactor, 0.12, fGlass);
        roughnessFactor = mix(roughnessFactor, 0.24, fEye);
        // Diffuse wrap under the veil. Pigment and occlusion lie on the
        // actual landmarks so their bands follow the skinned lids and lips.
        vec3 fFill = (uAmbSky + uAmbGround) * .5;
        float fGrey = dot(fFill, vec3(.26,.63,.11));
        // Warm reflected sand and skylight remain distinct on the dark side.
        totalEmissiveRadiance += (fLeather*.38+fCloth*.16) * diffuseColor.rgb *
          mix(vec3(fGrey), fFill, .37) * (1. - .85*uUnderground);
        totalEmissiveRadiance += (fSkin*.39+fEye*.27) * diffuseColor.rgb *
          mix(vec3(fGrey), fFill, .28) * (1. - .87*uUnderground);
        // Soft contact light from the carried Heart, in world metres.
        if(uHeartLight.w>0.) {
          vec3 toHeart = uHeartLight.xyz - vAtmoWorld;
          float strength = uHeartLight.w / (.067 + 2.2 * dot(toHeart,toHeart));
          float facing = max(.0, dot(normal, normalize(mat3(viewMatrix)*toHeart)));
          totalEmissiveRadiance += (diffuseColor.rgb+vec3(.018,.042,.052))
            *vec3(.21,1.24,1.65) * (.12+.74*facing) * strength;
        }
        metalnessFactor = mix(metalnessFactor, 0.9, fMetal);
        {
          // metal and glass show the sky: a horizon band, blue above, sand below
          vec3 fRv = reflect(-normalize(vViewPosition), normal);
          vec3 fRw = normalize((vec4(fRv, 0.0) * viewMatrix).xyz);
          vec3 fEnv = fRw.y > 0.0 ? mix(uSkyHorizon * 1.25, uSkyZenith, pow(fRw.y, 0.45)) : mix(uSkyHorizon * 1.25, uAmbGround * 1.6, min(1.0, -fRw.y * 3.0));
          float sunEye = pow(max(dot(fRw,uSunDir),0.),142.);
          totalEmissiveRadiance += fEye*(sunEye*uSunColor*.27 +
            fEnv*(.012+.12*pow(max(0.,fRw.y),4.))) * (1.-.96*uUnderground);
          totalEmissiveRadiance += (diffuseColor.rgb * fMetal * 0.8 + vec3(.045,.084,.092) * fGlass) * fEnv * (1.0 - 0.85 * uUnderground);
        }`,
      );
  };
  return mat;
}

export function makeClothMaterial(rim = 0.2): THREE.MeshStandardMaterial {
  const key = `cloth:${rim}`;
  let mat = matCache.get(key);
  if (!mat) {
    mat = atmo(fabric(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 })), { rim });
    matCache.set(key, mat);
  }
  return mat;
}

/** The skinned body mesh for an outfit (cached): every outfit shares the one skeleton, so a body can change clothes. */
export function humanoidGeometry(outfit: Outfit, hero = false): THREE.BufferGeometry {
  const key = JSON.stringify(outfit) + (hero ? ':hero' : '');
  let geo = geoCache.get(key);
  if (!geo) {
    geo = buildHumanoidGeometry(outfit, hero);
    geoCache.set(key, geo);
  }
  return geo;
}

/** What the hero wears for each garb tier (1-5): the same wanderer, better dressed. */
export function heroOutfit(tier: number): Outfit {
  const w = OUTFITS.wanderer;
  switch (tier) {
    case 2: // Saltcutter's Layers: salt-pale felt over the tunic, a longer hem
      return { ...w, skirt: 0.44, armour: { kind: 'jack', col: 0xcbbf9f }, colors: { ...w.colors, tunic: 0xc4b89c, wraps: 0xb09c78 } };
    case 3: // Bonepicker Harness: Singer-rib plates on a leather jack, one bone shoulder
      return { ...w, pauldron: 'left', armour: { kind: 'ribs', col: 0x5a3c28, plate: 0xcbbd9a }, colors: { ...w.colors, tunic: 0xa8987a, wraps: 0x8a7658 } };
    case 4: // Banner-Breaker's Mail: steel scale, both shoulders plated
      return { ...w, pauldron: 'both', skirt: 0.4, armour: { kind: 'scale', col: 0x7d7b78 }, colors: { ...w.colors, tunic: 0x8c7f68, trousers: 0x322c28, metal: 0xa7a39c } };
    case 5: // Signal-Keeper's Mantle: keeper's ivory, gold at the shoulders, a hem the colour of the signal
      return { ...w, pauldron: 'both', skirt: 0.52, armour: { kind: 'jack', col: 0xece4cf }, colors: { ...w.colors, tunic: 0xe6dec8, trim: 0x52c8b4, wraps: 0xd8cdb0, metal: 0xe6bd58 } };
    default:
      return w;
  }
}

export function buildHumanoid(outfit: Outfit, opts: { unique?: boolean; hero?: boolean } = {}): HumanoidBody {
  const key = JSON.stringify(outfit) + (opts.hero ? ':hero' : '');
  let geo = geoCache.get(key);
  if (!geo) {
    geo = buildHumanoidGeometry(outfit, !!opts.hero);
    geoCache.set(key, geo);
  }
  const material = opts.unique
    ? atmo(fabric(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 })), { rim: 0.2 })
    : makeClothMaterial();

  const bones = {} as Record<BoneId, THREE.Bone>;
  for (const name of BONE_NAMES) {
    const b = new THREE.Bone();
    b.name = name;
    b.rotation.order = 'YXZ';
    bones[name] = b;
  }
  for (const name of BONE_NAMES) {
    const p = PARENT[name];
    const rp = p ? REST[p] : [0, 0, 0];
    bones[name].position.set(REST[name][0] - rp[0], REST[name][1] - rp[1], REST[name][2] - rp[2]);
    if (p) bones[p].add(bones[name]);
  }
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.add(bones.root);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(BONE_NAMES.map((n) => bones[n])));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  boundRig(mesh);
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group, mesh, bones, material, outfit,
    dispose() {
      mesh.skeleton.dispose();
      if (opts.unique) material.dispose();
    },
  };
}

export function restOf(bone: BoneId): [number, number, number] {
  return REST[bone];
}
