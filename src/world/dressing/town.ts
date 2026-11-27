// Lastwater: the caravan town on the crossroads well.
//
// Layout notes (centre TOWN = (-8, 14), basin floor y ~ -13):
//  - buildings keep inside r < 33; caravans circle the town on a ring at r 35..43 between the
//    road ends (south-west, north-east and south-east quadrants), so that ring stays clear;
//  - the wall stands at r ~ 46.5 with a gate where each road comes through;
//  - the Well-Pool (-22, 20) fills the west side; the plaza with its shade sails is east of it.

import * as THREE from 'three';
import { G } from '../../core/g';
import { catmullRom2, noise2 } from '../../core/math';
import { MASSIFS, POOL, ROADS, TOWN } from '../zone';
import { massifD } from '../height';
import { Area, M, S, DUST, boxGeo, curve, cylGeo, latheGeo, sheetGeo, tubeGeo } from './kit';
import {
  PAL, awning, banner, barrel, bunting, campfire, cart, crate, fence, goods, house, ladder, lampPost, lanternBody,
  palm, pot, potCluster, rack, reeds, rug, sack, signpost, stall, trough,
} from './furniture';
import { makeWater } from './water';

const WALL_R = 46.5;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

export function buildTown(parent: THREE.Object3D): Area {
  const A = new Area('lastwater', 101, DUST.sand, 'tan');
  const b = A.props, r = A.rng;
  const E = Math.PI / 2, W = -Math.PI / 2, N = Math.PI, SO = 0;

  // ---- the civic buildings ---------------------------------------------------------------------
  // Warden's hall (Rahe stands in front of it)
  const hy = house(A, -1, -4.5, 9, 7, 4.4, SO, { color: 0xdcc199, upper: 0.5, stairs: true, awning: [PAL.indigo, PAL.cream], windows: 4 });
  banner(A, -4.6, 0.2, 5.2, PAL.indigo, { accent: PAL.saffron, yaw: 0, len: 2.6 });
  banner(A, 2.6, 0.2, 5.2, PAL.indigo, { accent: PAL.saffron, yaw: Math.PI, len: 2.6 });
  // roof: watch fire bowl and a signal horn frame
  b.cyl(1.2, hy + 4.4 + 2.6, -6.2, 0.5, 0.2, 0.3, { color: PAL.brass, surf: S.METAL, seg: 8, ground: null });
  b.cyl(1.2, hy + 4.4 + 2.86, -6.2, 0.3, 0.42, 0.06, { color: PAL.ember, surf: S.STONE, glow: 4, seg: 8, ground: null });

  // Archive (Onnoway): domed, with stone tablets stacked outside
  const ay = house(A, -17, -12.5, 7, 6, 3.6, SO, { color: 0xe3caa3, dome: true, awning: [PAL.cream, PAL.teal], windows: 2 });
  for (let i = 0; i < 5; i++) {
    b.box(-19.6 + i * 0.5, ay, -8.9 + (i % 2) * 0.12, 0.42, 0.9 + r() * 0.3, 0.1, { color: PAL.stone, surf: S.STONE, rx: -0.22, tint: 0.1 });
  }
  b.box(-13.9, ay, -8.4, 1.5, 0.75, 0.8, { color: PAL.wood, surf: S.WOOD, ao: 0.3 });
  b.box(-13.9, ay + 0.77, -8.4, 0.5, 0.05, 0.7, { color: PAL.cream, surf: S.CLOTH, ground: null, ry: 0.2 });
  A.solid(-13.9, ay + 0.4, -8.4, 0.75, 0.4, 0.4);

  // Nettle's whip workshop: open to the west, hides and lashes everywhere
  const ny = house(A, -19.5, 1, 6, 4.5, 3.1, W, { color: 0xc9a67c, lantern: true, windows: 0 });
  b.frame(-19.5, ny, 1, W, () => awning(b, 0, 2.75, 2.25, 5.4, 3.3, [PAL.madder, PAL.cream], r));
  rack(A, -23.4, -2.6, W, 'whips');
  rack(A, -23.6, 4.9, W + 0.25, 'hides');
  // braiding bench with coils
  b.frame(-22.6, A.h(-22.6, 0.2), 0.2, W, () => {
    b.box(0, 0, 0, 1.9, 0.78, 0.7, { color: PAL.wood, surf: S.WOOD, ao: 0.35 });
    for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(0.16, 0.03, 5, 12), M(-0.6 + i * 0.6, 0.82, 0, 0, Math.PI / 2), { color: [0x5a3a22, 0x2c2420, 0x8a2a1e][i], surf: S.WOOD, ground: null });
  });
  A.solid(-22.6, A.h(-22.6, 0.2) + 0.4, 0.2, 0.35, 0.4, 0.95);
  // a long hide stretched to dry on a frame
  b.frame(-26.4, A.h(-26.4, -3.5), -3.5, 0.5, () => {
    for (const sx of [-1, 1]) b.beam(sx * 1.1, -0.2, 0, sx * 1.0, 2.3, 0.3, 0.04, { color: PAL.woodDark, surf: S.WOOD, round: true });
    b.beam(-1.1, 2.2, 0.28, 1.1, 2.2, 0.28, 0.035, { color: PAL.woodDark, surf: S.WOOD, round: true, ground: null });
    _a.set(-0.85, 2.1, 0.27); _b.set(0.85, 2.1, 0.27); _c.set(0.7, 0.4, 0.06); _d.set(-0.7, 0.4, 0.06);
    b.add(sheetGeo(_a, _b, _c, _d, 4, 4, { sag: 0.02 }), null, { color: PAL.hide, surf: S.CLOTH, double: true, ground: null, sway: 0.03 });
  });

  // Brask's forge: house and an open smithy with furnace, anvil and racks
  const fy = house(A, 3.6, 22, 6, 4.2, 3.5, E, { color: 0xbf9566, windows: 0 });
  b.frame(3.6, fy, 22, E, () => awning(b, 0, 2.9, 2.1, 5.2, 3.2, [0x3a3632, PAL.madder], r));
  rack(A, 7.6, 18.4, E, 'weapons');
  rack(A, 6.4, 25.9, E - 0.2, 'weapons');
  b.frame(4.4, A.h(4.4, 27.6), 27.6, 0, () => {
    // furnace: battered stone block, glowing mouth, leaning chimney
    b.box(0, -0.2, 0, 1.9, 1.6, 1.7, { color: PAL.stoneDark, surf: S.STONE, taper: 0.12, ao: 0.3 });
    b.box(0, 0.45, 0.82, 0.8, 0.55, 0.12, { color: 0x140f0c, surf: S.VOID });
    b.box(0, 0.48, 0.8, 0.62, 0.3, 0.1, { color: PAL.ember, surf: S.STONE, glow: 6, ground: null });
    b.cyl(0, 1.4, -0.2, 0.3, 0.42, 2.6, { color: PAL.stoneDark, surf: S.STONE, seg: 7, rz: 0.04, ground: null });
    b.cyl(0, 3.95, -0.3, 0.34, 0.3, 0.14, { color: 0x1c1816, surf: S.STONE, seg: 7, ground: null });
    // bellows
    b.box(-1.5, 0.1, 0.5, 0.9, 0.3, 0.5, { color: PAL.hide, surf: S.CLOTH, rz: 0.2 });
    // anvil on a stump
    b.cyl(1.9, 0, 1.3, 0.3, 0.34, 0.55, { color: PAL.woodDark, surf: S.WOOD, seg: 8 });
    b.box(1.9, 0.55, 1.3, 0.2, 0.2, 0.36, { color: PAL.iron, surf: S.METAL, ground: null });
    b.box(1.9, 0.75, 1.3, 0.26, 0.12, 0.75, { color: PAL.iron, surf: S.METAL, ground: null });
    b.add(cylGeo(0.0, 0.09, 0.3, 5), M(1.9, 0.81, 1.68, 0, Math.PI / 2), { color: PAL.iron, surf: S.METAL, ground: null });
    // coal heap, quench barrel, bar stock
    b.add(new THREE.SphereGeometry(0.6, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), M(-1.7, 0, -0.9, 0, 0, 0, [1, 0.6, 1]), { color: 0x1a1614, surf: S.STONE });
    barrel(b, 2.9, 0, 0.2, 1.05);
    for (let i = 0; i < 5; i++) b.beam(2.2 + i * 0.07, 0.05, -1.2, 2.3 + i * 0.07, 1.6, -0.8, 0.018, { color: PAL.iron, surf: S.METAL });
  });
  A.solid(4.4, A.h(4.4, 27.6) + 0.8, 27.6, 0.95, 0.9, 0.85);
  A.solid(6.3, A.h(6.3, 28.9) + 0.4, 28.9, 0.35, 0.45, 0.4);
  // lean-to roof over the smithy on four posts
  {
    const y0 = A.h(4.6, 28);
    for (const [px, pz, ph] of [[2.6, 26.2, 3.3], [7.4, 26.2, 3.3], [2.6, 29.9, 2.8], [7.4, 29.9, 2.8]]) b.cyl(px, y0 - 0.2, pz, 0.06, 0.07, ph + 0.2, { color: PAL.woodDark, surf: S.WOOD, seg: 6, ground: y0 });
    _a.set(2.3, y0 + 3.35, 25.9); _b.set(7.7, y0 + 3.35, 25.9); _c.set(7.7, y0 + 2.8, 30.3); _d.set(2.3, y0 + 2.8, 30.3);
    b.add(sheetGeo(_a, _b, _c, _d, 6, 5, { sag: 0.12, stripes: [0x8a7654, 0x7a6648, 9] }), null, { surf: S.WOOD, double: true, ground: null });
  }

  // Inn / tea house, and the drover's hut by the pen
  const iy = house(A, 8.5, -9.5, 6, 5, 3.8, SO, { color: 0xd2ae84, awning: [PAL.saffron, PAL.cream], upper: 0.55 });
  A.interact('rest_lastwater', 'rest', 8.5, -5.6, 'Rest at the Kettle House', { y: iy });
  rug(A, 6.2, -5.0, 1.6, 2.4, 0.2, [PAL.madder, PAL.indigo]);
  b.frame(10.4, iy, -5.3, 0, () => {
    b.cyl(0, 0, 0, 0.5, 0.12, 0.42, { color: PAL.woodPale, surf: S.WOOD, seg: 9 });
    pot(b, 0, 0.42, 0, 1, 0.42, PAL.brass, 0, r);
    for (let i = 0; i < 3; i++) b.box(Math.cos(i * 2.1) * 0.95, 0, Math.sin(i * 2.1) * 0.95, 0.55, 0.16, 0.55, { color: [PAL.madder, PAL.indigo, PAL.saffron][i], surf: S.CLOTH, ry: i });
  });
  house(A, 13, -3.5, 5, 4, 3.0, SO, { color: 0xc9a67c, awning: null, windows: 1 });

  // ---- homes -----------------------------------------------------------------------------------
  house(A, -3, -14.5, 5, 4.5, 3.3, W, { awning: [PAL.teal, PAL.cream] });
  house(A, -18, -21.5, 5, 4.5, 3.2, 0.2, { dome: true });
  house(A, -27, -26, 4.5, 4.5, 3.0, 0.5, {});
  house(A, -19, 36.5, 5, 5, 3.4, E, { awning: [PAL.plum, PAL.cream], stairs: true });
  house(A, -17, 42.2, 5, 4.5, 3.0, E, {});
  house(A, -27, 33.5, 5, 4.5, 3.5, 0.5, { dome: true, awning: [PAL.cream, PAL.madder] });
  house(A, -34, 28.5, 4.5, 4.5, 3.2, 1.25, {});
  house(A, 8.5, 33.5, 5, 5, 3.6, W, { upper: 0.6, awning: [PAL.indigo, PAL.saffron] });
  house(A, -8, -24, 4.5, 4, 3.0, E + 0.2, { windows: 1 });

  // ---- the market street (south) -----------------------------------------------------------------
  stall(A, -12, 29.9, N, [PAL.teal, PAL.cream], 'water');
  potCluster(A, -14.6, 31.4, 7, 0.9);
  potCluster(A, -9.6, 31.2, 4, 0.6);
  stall(A, -11.2, 35.6, E, [PAL.madder, PAL.saffron], 'cloth');
  stall(A, -11.2, 40.4, E, [PAL.saffron, PAL.cream], 'fruit');
  stall(A, 1.6, 36, W, [PAL.indigo, PAL.cream], 'tools');
  stall(A, 1.6, 41, W, [PAL.plum, PAL.saffron], 'pots');
  potCluster(A, 3.4, 43.3, 8, 1.1);
  goods(A, -13.4, 43.8, 5, 1.0);
  goods(A, 3.9, 38.4, 4, 0.8);
  rug(A, -8.6, 38, 1.5, 2.3, 0.1, [PAL.madder, PAL.cream]);
  rug(A, -1.2, 38.6, 1.4, 2.1, -0.15, [PAL.indigo, PAL.saffron]);
  potCluster(A, -8.9, 37.7, 5, 0.5);
  {
    const yb = A.h(-4, 38) + 4.3;
    bunting(b, -11.5, yb + 0.3, 33.2, 1.8, yb, 34.2, r);
    bunting(b, -11.5, yb, 38.2, 1.8, yb + 0.2, 38.6, r, true);
    bunting(b, -11.5, yb + 0.2, 42.6, 1.8, yb, 43.2, r);
    for (const [px, pz] of [[-11.5, 33.2], [1.8, 34.2], [-11.5, 38.2], [1.8, 38.6], [-11.5, 42.6], [1.8, 43.2]]) {
      const py = A.h(px, pz);
      b.cyl(px, py - 0.3, pz, 0.045, 0.07, 4.9, { color: PAL.woodDark, surf: S.WOOD, seg: 5, ground: py });
      A.post(px, py, pz, 4.5, 0.09);
    }
  }
  // the old wall behind the forge (a Signal Shard hides in its niche)
  {
    const pts: [number, number, number][] = [[3, 40.6, 2.4], [5, 40.3, 1.5], [7, 40.0, 2.9], [9, 39.8, 1.1], [11, 39.5, 2.0]];
    for (const [wx, wz, wh] of pts) {
      const y0 = A.h(wx, wz);
      b.box(wx, y0 - 0.4, wz, 2.05, wh + 0.4, 0.75, { color: PAL.stone, surf: S.STONE, ry: 0.13, taper: 0.1, ao: 0.3, tint: 0.1, ground: y0 });
      A.solid(wx, y0 + wh / 2, wz, 1.0, wh / 2, 0.38, 0.13);
    }
    b.box(7, A.h(7, 40) + 1.2, 39.75, 0.7, 0.9, 0.3, { color: 0x140f0c, surf: S.VOID, ry: 0.13 });
  }

  // ---- the plaza: shade sails, bounty board, well-head ---------------------------------------------
  {
    const masts: [number, number, number][] = [[3.6, 7.2, 7.6], [3.8, 19.4, 5.6], [-9.2, 21.8, 6.6], [-10.6, 5.4, 5.4]];
    const P = masts.map(([mx, mz, mh]) => {
      const y0 = A.h(mx, mz);
      b.cyl(mx, y0 - 0.5, mz, 0.07, 0.12, mh + 0.9, { color: PAL.woodDark, surf: S.WOOD, seg: 7, ground: y0 });
      b.cyl(mx, y0 + mh + 0.4, mz, 0.0, 0.07, 0.3, { color: PAL.brass, surf: S.METAL, seg: 5, ground: null });
      A.post(mx, y0, mz, mh, 0.14);
      return new THREE.Vector3(mx, y0 + mh, mz);
    });
    const sway = (cx: number, cz: number) => (lx: number, _ly: number, lz: number) => Math.max(0, 1 - Math.hypot(lx - cx, lz - cz) / 7) * 0.5;
    b.add(sheetGeo(P[0], P[1], P[2], P[2], 10, 10, { sag: 1.1, stripes: [PAL.indigo, PAL.cream, 9] }), null, { surf: S.CLOTH, double: true, ground: null, sway: sway(-1, 16.5) });
    b.add(sheetGeo(P[2].clone().setY(P[2].y - 0.5), P[3], P[0].clone().setY(P[0].y - 0.7), P[0].clone().setY(P[0].y - 0.7), 10, 10, { sag: 0.9, stripes: [PAL.saffron, PAL.madder, 11] }), null, { surf: S.CLOTH, double: true, ground: null, sway: sway(-5, 11) });
    // lantern lines under the sails
    bunting(b, P[0].x, P[0].y - 2.2, P[0].z, P[2].x, P[2].y - 1.6, P[2].z, r, true);
    bunting(b, P[1].x, P[1].y - 1.2, P[1].z, P[3].x, P[3].y - 1.0, P[3].z, r, true);
  }
  // bounty board
  {
    const y0 = A.h(2, 12);
    b.frame(2, y0, 12, 0, () => {
      for (const sx of [-1, 1]) b.cyl(sx * 1.15, -0.3, 0, 0.06, 0.075, 2.9, { color: PAL.woodDark, surf: S.WOOD, seg: 6, ground: y0 });
      b.box(0, 0.75, 0, 2.3, 1.5, 0.08, { color: PAL.woodPale, surf: S.WOOD, ground: null });
      b.box(0, 2.38, 0, 2.9, 0.07, 0.75, { color: PAL.wood, surf: S.WOOD, ground: null, rx: 0.18 });
      for (let i = 0; i < 9; i++) {
        const px = -0.9 + (i % 5) * 0.45 + (r() - 0.5) * 0.1, py = 0.95 + Math.floor(i / 5) * 0.62 + (r() - 0.5) * 0.1;
        b.add(boxGeo(0.3 + r() * 0.1, 0.4 + r() * 0.1, 0.012), M(px, py, -0.05, 0, 0, (r() - 0.5) * 0.25), { color: i === 2 ? PAL.madder : [0xe6d8b8, 0xd8c8a0, 0xcbb88c][i % 3], surf: S.CLOTH, ground: null, sway: 0.02 });
      }
      lanternBody(b, 1.15, 2.05, -0.2);
    });
    A.solid(2, y0 + 1.1, 12, 1.2, 1.1, 0.1);
  }
  // the well-head on the pool's plaza bank: stone ring, A-frame, wheel and bucket
  {
    const wx = -11.2, wz = 13.4, y0 = A.h(wx, wz);
    b.frame(wx, y0, wz, 0.4, () => {
      b.cyl(0, -0.3, 0, 1.15, 1.25, 1.2, { color: PAL.stone, surf: S.STONE, seg: 12, ao: 0.3, ground: y0, open: true });
      b.cyl(0, 0.86, 0, 1.25, 1.25, 0.1, { color: PAL.stoneDark, surf: S.STONE, seg: 12, ground: null });
      b.cyl(0, 0.3, 0, 1.0, 1.0, 0.05, { color: 0x10343c, surf: S.GLASS, seg: 12, ground: null });
      for (const sx of [-1, 1]) {
        b.beam(sx * 1.5, 0, -0.5, sx * 1.2, 3.0, 0, 0.06, { color: PAL.woodDark, surf: S.WOOD, round: true });
        b.beam(sx * 1.5, 0, 0.5, sx * 1.2, 3.0, 0, 0.06, { color: PAL.woodDark, surf: S.WOOD, round: true });
      }
      b.beam(-1.35, 2.9, 0, 1.35, 2.9, 0, 0.07, { color: PAL.wood, surf: S.WOOD, round: true, ground: null });
      b.add(new THREE.TorusGeometry(0.42, 0.05, 5, 12), M(0, 2.9, 0, Math.PI / 2), { color: PAL.woodPale, surf: S.WOOD, ground: null });
      b.beam(0, 2.5, 0, 0, 1.25, 0, 0.012, { color: PAL.rope, surf: S.WOOD, ground: null });
      barrel(b, 0, 0.95, 0, 0.42);
    });
    A.post(wx, y0, wz, 1.0, 1.3);
    A.interact('well_lastwater', 'well', wx, wz, 'Drink from the last well', { radius: 2.8 });
  }
  // town signpost and notice cairn at the plaza crossing
  signpost(A, -1.2, 9.2, [0.1, 1.7, -1.5, 3.1]);

  // ---- Hask's pen --------------------------------------------------------------------------------
  fence(A, [[30.2, -2.6], [19.4, -2.6], [19.4, 10.2], [30.2, 10.2]], { gap: (i) => false, h: 1.25 });
  // gate posts on the west side with a lantern arch
  {
    const y0 = A.h(19.4, 4);
    b.beam(19.4, y0 + 2.5, 2.4, 19.4, y0 + 2.5, 5.6, 0.05, { color: PAL.woodDark, surf: S.WOOD, round: true, ground: null });
    for (const pz of [2.4, 5.6]) b.cyl(19.4, y0 - 0.3, pz, 0.06, 0.08, 2.9, { color: PAL.woodDark, surf: S.WOOD, seg: 6, ground: y0 });
    lanternBody(b, 19.4, y0 + 2.1, 4, 1);
  }
  trough(A, 24.4, -1.2, E);
  trough(A, 23.2, 9.2, E, false);
  // hay and tack
  for (let i = 0; i < 4; i++) {
    const hx = 27 + (i % 2) * 1.3, hz = -1.4 + Math.floor(i / 2) * 0.2;
    b.box(hx, A.h(hx, hz) + (i > 1 ? 0.6 : 0), hz, 1.2, 0.6, 0.8, { color: PAL.straw, surf: S.CLOTH, ry: i * 0.3, ao: 0.2, tint: 0.1 });
  }
  goods(A, 17.4, 9.4, 4, 0.8);
  lampPost(A, 18.2, 0.4, 3.2, 0.6);

  // ---- practice yard (the first-weapon tutorial) -----------------------------------------------
  const targets: [number, number][] = [[19.2, 30.4], [21.3, 32.4], [22.8, 29.6]];
  targets.forEach(([tx, tz], i) => {
    const y0 = A.h(tx, tz);
    b.cyl(tx, y0 - 0.3, tz, 0.11, 0.13, 2.0, { color: PAL.woodDark, surf: S.WOOD, seg: 7, ground: y0 });
    b.cyl(tx, y0 + 1.15, tz, 0.3, 0.3, 0.5, { color: PAL.straw, surf: S.CLOTH, seg: 9, ground: null });
    b.box(tx, y0 + 1.25, tz, 1.3, 0.09, 0.09, { color: PAL.wood, surf: S.WOOD, ground: null, ry: i * 0.9 });
    b.cyl(tx, y0 + 1.72, tz, 0.17, 0.2, 0.3, { color: PAL.straw, surf: S.CLOTH, seg: 7, ground: null });
    b.cyl(tx, y0 + 1.3, tz, 0.305, 0.305, 0.12, { color: PAL.madder, surf: S.CLOTH, seg: 9, ground: null, open: true });
    A.post(tx, y0, tz, 2.0, 0.3);
    A.interact(`practice_target:${i}`, 'target', tx, tz, 'Practice post', { y: y0 + 1.2, radius: 0.6 });
  });
  fence(A, [[17.2, 28.2], [17.2, 34.2], [24.6, 34.4]], { h: 1.0, collide: true });
  rack(A, 17.9, 26.6, 0.3, 'weapons');
  // paper kites flown from poles past the ring road
  for (let i = 0; i < 2; i++) {
    const kx = 27.2 + i * 1.8, kz = 40.6 - i * 1.6, y0 = A.h(kx, kz);
    b.cyl(kx, y0 - 0.3, kz, 0.03, 0.05, 5.3, { color: PAL.woodPale, surf: S.WOOD, seg: 5, ground: y0, rz: 0.05 });
    const ky = y0 + 6.6 + i * 0.9, ox = 1.8 + i * 0.5, oz = -0.8;
    b.beam(kx, y0 + 5, kz, kx + ox, ky, kz + oz, 0.006, { color: PAL.rope, surf: S.WOOD, ground: null, sway: 0.15 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, -0.38, 0, 0, 0.38, 0, 0, 0, -0.75, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 1, 0, 0.6, 1, 0.6, 0.5, 0], 2));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    g.computeVertexNormals();
    g.computeBoundingBox();
    b.add(g, M(kx + ox, ky, kz + oz, 0.9, 0.5), { color: i ? PAL.saffron : PAL.madder, surf: S.CLOTH, double: true, ground: null, sway: 0.35 });
    A.interact(`practice_kite:${i}`, 'target', kx + ox, kz + oz, 'Paper kite', { y: ky, radius: 0.7 });
  }

  // ---- the Well-Pool -----------------------------------------------------------------------------
  const water = makeWater(POOL.x, POOL.z, POOL.r + 2.5, POOL.waterY);
  parent.add(water);
  // palms: a grove on the far (west and south) banks, a few sentinels round the plaza side
  const palms: [number, number, number, number][] = [
    [-33.5, 16, 7.5, 2.0], [-34.5, 21.5, 9, 1.4], [-32, 27.5, 6.5, 0.8], [-27.5, 31, 8, 0.2], [-22, 33.2, 7, -0.3],
    [-16.5, 32.4, 8.5, -0.9], [-30, 10.4, 8, 2.6], [-36.5, 12.5, 6, 2.2], [-25, 7.6, 6.8, 3.0], [-37.5, 19.5, 7.2, 1.6],
    [-12.8, 24.6, 7.8, -1.4], [-30.6, 31.6, 5.6, 0.5], [-9.4, 9.2, 8.6, -2.2], [-23.5, 36.8, 6.4, 0.1],
  ];
  for (const [px, pz, ph, pyaw] of palms) palm(A, px, pz, ph, pyaw, 0.1 + r() * 0.12);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + r() * 0.3;
    if (a > 5.3 || a < 0.5) continue; // keep the plaza bank open
    reeds(A, POOL.x + Math.cos(a) * (POOL.r + 0.4), POOL.z + Math.sin(a) * (POOL.r + 0.4), 9, 1.3, 1.5);
  }
  // stone steps down the plaza bank into the water
  for (let i = 0; i < 5; i++) {
    const sx = -12.2 - i * 0.75, sz = 18.6 + i * 0.25;
    b.box(sx, A.h(sx, sz) - 0.5, sz, 0.85, 0.62, 3.2 - i * 0.2, { color: PAL.stone, surf: S.STONE, ry: 0.2, tint: 0.1, ground: null });
  }
  // the old well-house ruin on the south-west bank (Echo Tablet 1 inside)
  {
    const cx = -30.4, cz = 26.2, y0 = A.h(cx, cz);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const hgt = [2.6, 2.2, 0.9, 0.5, 1.6, 2.9, 3.1, 1.2, 0.4][i];
      const px = cx + Math.cos(a) * 2.6, pz = cz + Math.sin(a) * 2.6;
      if (i === 3) continue;
      b.box(px, A.h(px, pz) - 0.5, pz, 1.7, hgt + 0.5, 0.6, { color: PAL.stone, surf: S.STONE, ry: -a + Math.PI / 2, taper: 0.12, ao: 0.3, tint: 0.12, ground: y0 });
      A.solid(px, A.h(px, pz) + hgt / 2, pz, 0.85, hgt / 2, 0.3, -a + Math.PI / 2);
    }
    b.cyl(cx, y0 - 0.2, cz, 0.9, 1.0, 0.7, { color: PAL.stoneDark, surf: S.STONE, seg: 10, ground: y0 });
  }

  // ---- wall and gates -------------------------------------------------------------------------------
  const gates: { x: number; z: number; yaw: number }[] = [];
  for (const rd of ROADS) {
    const pts = catmullRom2(rd.pts, 14);
    for (let i = pts.length - 1; i > 0; i--) {
      const d0 = Math.hypot(pts[i][0] - TOWN.x, pts[i][1] - TOWN.z), d1 = Math.hypot(pts[i - 1][0] - TOWN.x, pts[i - 1][1] - TOWN.z);
      if (d0 <= WALL_R && d1 > WALL_R) {
        const t = (WALL_R - d0) / (d1 - d0);
        const gx = pts[i][0] + (pts[i - 1][0] - pts[i][0]) * t, gz = pts[i][1] + (pts[i - 1][1] - pts[i][1]) * t;
        gates.push({ x: gx, z: gz, yaw: Math.atan2(pts[i - 1][0] - pts[i][0], pts[i - 1][1] - pts[i][1]) });
        break;
      }
    }
  }
  const rock = MASSIFS.find((m) => m.id === 'lastwater_rock')!;
  const segN = 64;
  for (let i = 0; i < segN; i++) {
    const a0 = (i / segN) * Math.PI * 2, a1 = ((i + 1) / segN) * Math.PI * 2, am = (a0 + a1) / 2;
    const rr = WALL_R + noise2(Math.cos(am) * 2.2, Math.sin(am) * 2.2, 5) * 1.6;
    const mx = TOWN.x + Math.cos(am) * rr, mz = TOWN.z + Math.sin(am) * rr;
    if (gates.some((g) => Math.hypot(g.x - mx, g.z - mz) < 6.2)) continue;
    if (massifD(rock, mx, mz) < 1.35) continue;
    const y0 = A.h(mx, mz);
    const len = (Math.PI * 2 * rr) / segN + 0.5;
    const worn = noise2(am * 3.1, 1.7, 9);
    // the windward (west-south-west) stretch is half buried and broken
    const windward = Math.max(0, Math.cos(am - 2.75));
    let wh = 3.5 + worn * 0.7 - windward * windward * 2.2;
    if (worn < -0.42 && windward > 0.3) wh = 0.9;
    const yaw = -am;
    b.box(mx, y0 - 0.8, mz, 1.15, wh + 0.8, len, { color: PAL.plaster[1 + (i % 3)], surf: S.PLASTER, ry: yaw, taper: 0.14, ao: 0.25, tint: 0.07, ground: y0 });
    if (wh > 2.6 && i % 2 === 0) b.box(mx, y0 + wh, mz, 0.8, 0.45, len * 0.45, { color: PAL.plaster[1], surf: S.PLASTER, ry: yaw, taper: 0.2, tint: 0.07, ground: null });
    A.solid(mx, y0 + wh / 2, mz, 0.55, wh / 2 + 0.3, len / 2, yaw);
    if (i % 8 === 3 && wh > 2.6) {
      // buttress tower
      b.box(mx + Math.cos(am) * 0.5, y0 - 0.8, mz + Math.sin(am) * 0.5, 2.6, wh + 2.2, 2.6, { color: PAL.plaster[3], surf: S.PLASTER, ry: yaw, taper: 0.16, ao: 0.25, ground: y0 });
      b.box(mx + Math.cos(am) * 0.5, y0 + wh + 1.4, mz + Math.sin(am) * 0.5, 2.5, 0.4, 2.5, { color: PAL.plaster[1], surf: S.PLASTER, ry: yaw, ground: null });
      for (let k = 0; k < 3; k++) b.add(cylGeo(0.07, 0.07, 3.3, 5), M(mx + Math.cos(am) * 0.5, y0 + wh + 0.5, mz + Math.sin(am) * 0.5, yaw + Math.PI / 2, Math.PI / 2).multiply(M(-0.8 + k * 0.8, -1.65, 0)), { color: PAL.woodDark, surf: S.WOOD, ground: null });
      A.solid(mx + Math.cos(am) * 0.5, y0 + wh / 2 + 0.7, mz + Math.sin(am) * 0.5, 1.3, wh / 2 + 1.1, 1.3, yaw);
    }
  }
  gates.forEach((g, gi) => townGate(A, g.x, g.z, g.yaw, [PAL.indigo, PAL.madder, PAL.saffron, PAL.teal][gi % 4]));

  // ---- ring-road dressing: lamps, hitching rails and troughs where the caravans rest ---------------------
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.17;
    const lx = TOWN.x + Math.cos(a) * 44.2, lz = TOWN.z + Math.sin(a) * 44.2;
    if (gates.some((g) => Math.hypot(g.x - lx, g.z - lz) < 7) || massifD(rock, lx, lz) < 1.4 || A.h(lx, lz) > TOWN.y + 5) continue;
    if (i % 3 === 0) lampPost(A, lx, lz, 3.3, -a + Math.PI);
    else if (i % 3 === 1) goods(A, lx, lz, 3, 0.9);
    else potCluster(A, lx, lz, 4, 0.8);
  }
  for (const rd of ROADS) {
    const e = rd.pts[rd.pts.length - 1], p = rd.pts[rd.pts.length - 2];
    const dx = e[0] - p[0], dz = e[1] - p[1], dl = Math.hypot(dx, dz);
    const rx = -dz / dl, rz = dx / dl;
    const tx = e[0] - (dx / dl) * 6 + rx * 6.5, tz = e[1] - (dz / dl) * 6 + rz * 6.5;
    trough(A, tx, tz, Math.atan2(dx, dz));
    // hitching rail
    const hx = e[0] - (dx / dl) * 6 - rx * 6.5, hz = e[1] - (dz / dl) * 6 - rz * 6.5;
    fence(A, [[hx - (dx / dl) * 1.6, hz - (dz / dl) * 1.6], [hx + (dx / dl) * 1.6, hz + (dz / dl) * 1.6]], { h: 1.1, rails: 1 });
  }
  // a parked water-cart and a goods cart inside the south gate
  cart(A, 5.5, 52.5, 2.5, { load: 'goods' });
  cart(A, -14, 50, 0.7, { load: 'water' });

  // ---- Lastwater Rock: the watch-post on top (vista + shard) ----------------------------------------------
  {
    const tx = rock.x + 1, tz = rock.z, ty = rock.top;
    const prevG = b.ground;
    b.ground = ty;
    b.frame(tx, ty, tz, 0.5, () => {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.cyl(sx * 1.2, -0.3, sz * 1.2, 0.07, 0.08, 3.3, { color: PAL.woodDark, surf: S.WOOD, seg: 6 });
      b.box(0, 2.2, 0, 3.0, 0.1, 3.0, { color: PAL.woodPale, surf: S.WOOD, ground: null });
      for (const s of [-1, 1]) {
        b.box(s * 1.4, 2.3, 0, 0.06, 0.7, 2.9, { color: PAL.wood, surf: S.WOOD, ground: null });
        b.box(0, 2.3, s * 1.4, 2.9, 0.7, 0.06, { color: PAL.wood, surf: S.WOOD, ground: null });
      }
      _a.set(-1.6, 4.4, -1.6); _b.set(1.6, 4.4, -1.6); _c.set(1.7, 3.7, 1.7); _d.set(-1.7, 3.7, 1.7);
      b.add(sheetGeo(_a, _b, _c, _d, 5, 5, { sag: 0.2, stripes: [PAL.indigo, PAL.cream, 5] }), null, { surf: S.CLOTH, double: true, ground: null, sway: 0.12 });
      for (const [sx, sz, hh] of [[-1, -1, 4.4], [1, -1, 4.4], [-1, 1, 3.7], [1, 1, 3.7]]) b.cyl(sx * 1.45, 2.2, sz * 1.45, 0.035, 0.04, hh - 2.2, { color: PAL.woodPale, surf: S.WOOD, seg: 5, ground: null });
      ladder(b, 0, 0, 1.75, 2.3, Math.PI, 0.2);
      // signal brazier
      b.cyl(2.4, 0, -0.6, 0.45, 0.2, 0.7, { color: PAL.iron, surf: S.METAL, seg: 8 });
      b.cyl(2.4, 0.66, -0.6, 0.3, 0.4, 0.07, { color: PAL.ember, surf: S.STONE, glow: 4, seg: 8, ground: null });
    });
    b.ground = prevG;
    A.solid(tx, ty + 2.25, tz, 1.5, 0.08, 1.5, 0.5);
    banner(A, tx - 3.5, tz + 1.5, 6.5, PAL.indigo, { accent: PAL.saffron, y: ty, len: 3.2, width: 1.0 });
  }

  // lamps and small life at street corners
  lampPost(A, -8.6, 26.4, 3.2, 1.2);
  lampPost(A, -6.2, 0.6, 3.2, 2.4);
  lampPost(A, -14.4, 6.0, 3.0, 0.3);
  lampPost(A, 12.4, 14.2, 3.2, -1.2);
  lampPost(A, -0.4, 47.2, 3.2, 0.2);
  potCluster(A, -4.8, -0.6, 5, 0.6);
  potCluster(A, 5.9, 18.6, 4, 0.5);
  goods(A, 11.5, -6.2, 4, 0.9);
  goods(A, -14.2, -8.6, 3, 0.7);
  potCluster(A, -21.2, -8.2, 4, 0.6);
  rug(A, -22.9, 2.0, 1.6, 2.2, W, [PAL.madder, PAL.saffron]);
  campfire(A, 14.2, 10.6, true);
  for (let i = 0; i < 3; i++) sack(b, 13.2 + Math.cos(i * 2.1) * 1.4, A.h(13.2, 10.6), 10.6 + Math.sin(i * 2.1) * 1.4, 1, i);
  crate(b, -7.2, A.h(-7.2, 23.4), 23.4, 0.6, 0.3);

  A.finish(parent);
  void curve; void tubeGeo; void latheGeo; void G;
  return A;
}

/** A gate in the town wall: two battered towers, a timber lintel hung with banners and lanterns. */
function townGate(A: Area, x: number, z: number, yaw: number, color: number) {
  const b = A.props;
  const y = A.h(x, z);
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const half = 4.6;
  const prevG = b.ground;
  for (const s of [-1, 1]) {
    // local x is across the road
    const tx = x + s * half * cs, tz = z - s * half * sn;
    const ty = A.h(tx, tz);
    b.ground = ty;
    b.frame(tx, ty, tz, yaw, () => {
      b.box(0, -0.8, 0, 3.4, 6.6, 3.6, { color: 0xcfaa7e, surf: S.PLASTER, taper: 0.18, ao: 0.25, tint: 0.05 });
      b.box(0, 5.8, 0, 3.1, 0.5, 3.3, { color: 0xc49c70, surf: S.PLASTER, ground: null });
      for (const [cx2, cz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(cx2 * 1.25, 6.3, cz2 * 1.35, 0.6, 0.55, 0.6, { color: 0xcfaa7e, surf: S.PLASTER, taper: 0.25, ground: null });
      b.box(0, 3.4, 1.72, 0.5, 0.9, 0.12, { color: 0x1a1410, surf: S.VOID });
      b.box(0, 3.4, -1.72, 0.5, 0.9, 0.12, { color: 0x1a1410, surf: S.VOID });
      for (let k = 0; k < 3; k++) b.add(cylGeo(0.08, 0.08, 4.4, 6), M(-0.9 + k * 0.9, 5.3, -2.2, 0, Math.PI / 2), { color: PAL.woodDark, surf: S.WOOD, ground: null });
      lanternBody(b, -s * 1.75, 3.0, 1.2, 1.3);
      b.box(-s * 1.6, 3.38, 1.2, 0.4, 0.05, 0.05, { color: PAL.iron, surf: S.METAL, ground: null });
    });
    A.solid(tx, ty + 3, tz, 1.6, 3.4, 1.7, yaw);
  }
  b.ground = null;
  b.frame(x, y, z, yaw, () => {
    b.beam(-half + 0.6, 5.5, 0, half - 0.6, 5.5, 0, 0.16, { color: PAL.woodDark, surf: S.WOOD, round: true });
    b.beam(-half + 0.6, 4.9, 0, half - 0.6, 4.9, 0, 0.1, { color: PAL.wood, surf: S.WOOD, round: true });
    for (let i = 0; i < 5; i++) {
      const px = -2.4 + i * 1.2;
      const len = i === 2 ? 2.2 : 1.5 - Math.abs(i - 2) * 0.2;
      const a = new THREE.Vector3(px - 0.42, 4.85, 0), bb = new THREE.Vector3(px + 0.42, 4.85, 0);
      const c = new THREE.Vector3(px + 0.42, 4.85 - len, 0), d = new THREE.Vector3(px - 0.42, 4.85 - len, 0);
      b.add(sheetGeo(a, bb, c, d, 2, 6, { sag: 0, stripes: [i % 2 ? PAL.cream : color, color, 2] }), null, {
        surf: S.CLOTH, double: true, sway: (_lx, ly) => Math.pow(Math.max(0, (4.85 - ly) / len), 1.4) * 0.6,
      });
    }
  });
  b.ground = prevG;
}
