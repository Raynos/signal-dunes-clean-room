// The rest of the bestiary: crawlers (skitter, glassling, torspawn), flyers (dune ray, carrion kite),
// the Finback, brutes (fulgurite golem, vault warden) and the Echo. All face -z; left = -x.
// Bone rule: rotation.x > 0 tips a forward-pointing part nose-up and swings a hanging limb forward.
import * as THREE from 'three';
import { Beast, Geo, R, RigDef, bump, cachedModel, ease, hash, lerp, mixc, ramp, sat, shadec, sstep, type BeastModel, type Ring, type Skin, type V3 } from './beastKit';

export interface CritterOpts { rare?: boolean; elite?: boolean; scale?: number; seed?: number }
type Variant = 'base' | 'rare' | 'elite';
const variantOf = (o: CritterOpts): Variant => (o.elite ? 'elite' : o.rare ? 'rare' : 'base');
const TAU = Math.PI * 2;

/** Shared base: subclasses pose the bones each frame; changes are eased so action switches never pop. */
abstract class Critter extends Beast {
  private pq: THREE.Quaternion[] = [];
  private pp: THREE.Vector3[] = [];
  protected snap = 20;
  protected side: number;
  constructor(model: BeastModel, scale: number, seed: number) {
    super(model, scale, seed);
    this.side = hash(seed * 3.1) < 0.5 ? -1 : 1;
    this.phase = hash(seed) * 4;
  }
  protected animate(dt: number) {
    this.poseBones(dt);
    const b = this.bones;
    const first = this.pq.length === 0;
    const a = first ? 1 : 1 - Math.exp(-dt * this.snap);
    for (let i = 0; i < b.length; i++) {
      if (first) { this.pq.push(b[i].quaternion.clone()); this.pp.push(b[i].position.clone()); }
      this.pq[i].slerp(b[i].quaternion, a); b[i].quaternion.copy(this.pq[i]);
      this.pp[i].lerp(b[i].position, a); b[i].position.copy(this.pp[i]);
    }
  }
  protected abstract poseBones(dt: number): void;
  protected rot(i: number, x: number, y: number, z: number) { this.bones[i].rotation.set(x, y, z); }
}

// ---------------------------------------------------------------------------------------------
// Crawlers: six legs, tripod gait
// ---------------------------------------------------------------------------------------------

type CrawlerKind = 'skitter' | 'glassling' | 'torspawn';
const CH = 0.3; // body height
const LEG_Z = [-0.24, 0.0, 0.26];
const HIP_X = 0.16, KNEE_X = 0.42, KNEE_Y = 0.5, FOOT_X = 0.62;
const legHip = (i: number): V3 => [(i & 1 ? 1 : -1) * HIP_X, CH, LEG_Z[i >> 1]];
const legKnee = (i: number): V3 => [(i & 1 ? 1 : -1) * KNEE_X, KNEE_Y, LEG_Z[i >> 1] * 1.35];
const legFoot = (i: number): V3 => [(i & 1 ? 1 : -1) * FOOT_X, 0, LEG_Z[i >> 1] * 1.7 - 0.03];
const CB = { root: 0, body: 1, head: 2, abd: 3, leg0: 4, mandL: 16, mandR: 17 };

function crawlerRig(): RigDef {
  const g = new RigDef();
  g.bone('root', -1, [0, 0, 0]);
  g.bone('body', 0, [0, CH, 0]);
  g.bone('head', 1, [0, CH, -0.3]);
  g.bone('abd', 1, [0, CH, 0.12]);
  for (let i = 0; i < 6; i++) {
    const u = g.bone('legU' + i, 1, legHip(i));
    g.bone('legL' + i, u, legKnee(i));
  }
  g.bone('mandL', 2, [-0.06, CH - 0.03, -0.5]);
  g.bone('mandR', 2, [0.06, CH - 0.03, -0.5]);
  return g;
}

function buildCrawler(kind: CrawlerKind, v: Variant): BeastModel {
  const g = new Geo();
  const U = (i: number) => CB.leg0 + i * 2, L = (i: number) => CB.leg0 + i * 2 + 1;
  let mat: BeastModel['mat'];
  if (kind === 'skitter') {
    const C = v === 'rare' ? { shell: 0xd9a93a, dark: 0x7a5216, belly: 0xf0d890, leg: 0x8a5a1a, tip: 0x3a2408 }
      : v === 'elite' ? { shell: 0xd8d0c0, dark: 0x6a6054, belly: 0xb8ae9c, leg: 0x8a8070, tip: 0x2a241e }
        : { shell: 0xa8683a, dark: 0x4a2618, belly: 0xd8b888, leg: 0x7a4426, tip: 0x24120c };
    // abdomen: banded teardrop shell
    const ab: [number, number, number, number][] = [[-0.02, 0.33, 0.17, 0.12], [0.1, 0.37, 0.27, 0.18], [0.26, 0.4, 0.31, 0.22], [0.42, 0.39, 0.27, 0.2], [0.54, 0.35, 0.17, 0.13], [0.62, 0.31, 0.06, 0.05]];
    g.tube(ab.map(([z, y, rx, ry], i) => R([0, y, z], rx, ry, i % 2 ? C.shell : mixc(C.shell, C.dark, 0.45), CB.abd)), { radial: 12, under: C.belly, cap0: 0.3, cap1: 0.6 });
    // thorax + wedge head
    g.tube([R([0, 0.31, 0.02], 0.17, 0.12, C.shell, CB.body), R([0, 0.32, -0.14], 0.2, 0.13, mixc(C.shell, C.dark, 0.3), CB.body), R([0, 0.31, -0.3], 0.16, 0.11, C.shell, [CB.body, CB.head, 0.5])], { radial: 10, under: C.belly, cap0: -1, cap1: -1 });
    g.tube([R([0, 0.31, -0.28], 0.15, 0.1, C.shell, CB.head), R([0, 0.3, -0.4], 0.16, 0.085, mixc(C.shell, C.dark, 0.5), CB.head), R([0, 0.28, -0.52], 0.09, 0.05, C.dark, CB.head)], { radial: 10, under: C.belly, cap0: -1, cap1: 0.6 });
    for (const s of [-1, 1]) {
      for (let e = 0; e < 3; e++) g.blob([s * (0.075 + e * 0.028), 0.345 - e * 0.012, -0.42 + e * 0.045], 0.016, 0.014, 0.016, 0xffb040, CB.head, 5, 3, { glow: () => 1 });
      g.limb([[s * 0.06, 0.27, -0.5], [s * 0.14, 0.25, -0.6], [s * 0.11, 0.24, -0.7], [s * 0.03, 0.24, -0.74]], 0.032, 0.006, C.dark, s < 0 ? CB.mandL : CB.mandR, { radial: 6, col1: C.tip, cap0: 0.5 });
      // antennae
      g.limb([[s * 0.05, 0.36, -0.46], [s * 0.12, 0.5, -0.62], [s * 0.2, 0.52, -0.8]], 0.008, 0.003, C.dark, CB.head, { radial: 4 });
    }
    // ridge spikes
    for (let i = 0; i < 5; i++) {
      const z = 0.08 + i * 0.11, y = 0.52 + Math.sin((i + 0.6) / 5 * Math.PI) * 0.08;
      g.shard([0, y - 0.04, z], [0, y + 0.1 + (i === 2 ? 0.05 : 0), z + 0.09], 0.03, C.dark, CB.abd, { sides: 3, col1: C.tip, flatX: 0.6 });
    }
    if (v === 'elite') for (let i = 0; i < 6; i++) g.shard([(hash(i) - 0.5) * 0.4, 0.5, 0.15 + i * 0.07], [(hash(i) - 0.5) * 0.7, 0.72, 0.25 + i * 0.07], 0.025, 0xf0e8d8, CB.abd, { sides: 3 });
    for (let i = 0; i < 6; i++) {
      const h = legHip(i), k = legKnee(i), f = legFoot(i);
      g.limb([h, [(h[0] + k[0]) / 2, (h[1] + k[1]) / 2 + 0.04, (h[2] + k[2]) / 2], k], 0.05, 0.036, C.leg, U(i), { radial: 6, cap0: 0.5, cap1: 0.5 });
      g.blob(k, 0.045, 0.045, 0.045, C.dark, L(i), 6, 4);
      g.limb([k, [lerp(k[0], f[0], 0.55), lerp(k[1], f[1], 0.5), lerp(k[2], f[2], 0.5)], f], 0.036, 0.006, C.leg, L(i), { radial: 6, col1: C.tip, cap0: 0.5 });
    }
    mat = { kind: 'shell', glow: v === 'elite' ? [7, 1.2, 0.6] : [5, 2.4, 0.5], glowBase: 0.8, glowPower: 1.2, detail: 7, detailAmt: 0.25, dustY: 0.14 };
  } else if (kind === 'glassling') {
    const pal = v === 'rare' ? [0xff8ad0, 0x8ae8ff, 0xfff08a, 0xb89aff] : v === 'elite' ? [0xffffff, 0xc8f0ff, 0xa0d8ff, 0xe8f8ff] : [0x8adccc, 0x6ac0b8, 0xe8c080, 0xb0e8d8];
    const col = (i: number) => pal[i % pal.length];
    // a core and a crown of shards leaning back
    g.shard([0, 0.2, -0.3], [0, 0.34, 0.42], 0.17, col(0), CB.body, { sides: 5, belly: 0.5, col1: col(1) });
    g.blob([0, 0.33, 0.02], 0.07, 0.07, 0.09, 0xffffff, CB.body, 6, 4, { glow: () => 1 });
    const crown: [number, number, number, number, number][] = [[0, 0.2, 0.86, 0.42, 0.07], [-0.14, 0.14, 0.72, 0.3, 0.06], [0.14, 0.16, 0.68, 0.34, 0.06], [-0.22, 0, 0.56, 0.1, 0.05], [0.24, -0.02, 0.6, 0.06, 0.05], [-0.08, -0.12, 0.62, -0.08, 0.05], [0.1, 0.3, 0.6, 0.56, 0.05], [0, 0.34, 0.5, 0.7, 0.045]];
    crown.forEach(([x, z, ty, tz, r], i) => g.shard([x * 0.6, 0.3, z], [x * 1.5, ty, tz], r, col(i + 1), z > 0.1 ? CB.abd : CB.body, { sides: 4, belly: 0.35, col1: col(i + 2), glowTip: 0.25 }));
    // head: a forward blade with two prongs
    g.shard([0, 0.3, -0.22], [0, 0.26, -0.62], 0.085, col(2), CB.head, { sides: 4, belly: 0.3, col1: col(0) });
    for (const s of [-1, 1]) {
      g.shard([s * 0.06, 0.27, -0.44], [s * 0.1, 0.22, -0.72], 0.028, col(3), s < 0 ? CB.mandL : CB.mandR, { sides: 3 });
      g.blob([s * 0.05, 0.325, -0.4], 0.014, 0.012, 0.016, 0xffffff, CB.head, 5, 3, { glow: () => 1 });
    }
    for (let i = 0; i < 6; i++) {
      const h = legHip(i), k = legKnee(i), f = legFoot(i);
      g.shard(h, [k[0] * 1.04, k[1] + 0.03, k[2]], 0.04, col(i), U(i), { sides: 3, belly: 0.5 });
      g.shard([k[0], k[1] + 0.05, k[2]], f, 0.034, col(i + 1), L(i), { sides: 3, belly: 0.25, col1: col(i + 3) });
    }
    mat = { kind: 'glass', glow: v === 'rare' ? [7, 4, 8] : [3, 7, 6.5], glowBase: 0.9, glowPower: 1.6 };
  } else {
    const C = v === 'base' ? { rock: 0x6a5a4c, dark: 0x3a3028, lite: 0x8a7a66 } : { rock: 0x54423c, dark: 0x2a1e1c, lite: 0x7a6258 };
    g.rock([0, 0.36, 0.2], 0.3, 0.24, 0.36, 11, C.rock, CB.abd, { radial: 7, stacks: 5, col1: C.dark });
    g.rock([0, 0.34, -0.12], 0.25, 0.2, 0.24, 23, C.lite, CB.body, { radial: 7, stacks: 5, col1: C.dark });
    g.rock([0, 0.3, -0.42], 0.17, 0.14, 0.18, 37, C.rock, CB.head, { radial: 6, stacks: 4, col1: C.dark });
    g.rock([-0.16, 0.5, 0.1], 0.14, 0.12, 0.16, 41, C.lite, CB.abd, { col1: C.rock });
    g.rock([0.17, 0.48, 0.3], 0.13, 0.1, 0.15, 53, C.rock, CB.abd, { col1: C.dark });
    // seams of ember between the stones
    g.blob([0, 0.34, 0.04], 0.2, 0.15, 0.07, 0xff8030, CB.body, 7, 4, { glow: () => 1 });
    g.blob([0, 0.3, -0.29], 0.13, 0.1, 0.05, 0xff8030, CB.head, 6, 4, { glow: () => 1 });
    for (const s of [-1, 1]) {
      g.blob([s * 0.08, 0.34, -0.55], 0.03, 0.02, 0.03, 0xffb060, CB.head, 5, 3, { glow: () => 1 });
      g.rock([s * 0.09, 0.22, -0.6], 0.045, 0.04, 0.09, 61 + s, C.dark, s < 0 ? CB.mandL : CB.mandR, { col1: C.dark });
    }
    if (v !== 'base') {
      g.blob([0, 0.56, 0.22], 0.15, 0.13, 0.17, 0xff5020, CB.abd, 8, 5, { glow: () => 1 });
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.shard([Math.cos(a) * 0.13, 0.5, 0.22 + Math.sin(a) * 0.15], [Math.cos(a) * 0.2, 0.74, 0.22 + Math.sin(a) * 0.22], 0.045, C.dark, CB.abd, { sides: 4 }); }
    }
    for (let i = 0; i < 6; i++) {
      const h = legHip(i), k = legKnee(i), f = legFoot(i);
      g.rock([(h[0] + k[0]) / 2, (h[1] + k[1]) / 2, (h[2] + k[2]) / 2], 0.15, 0.09, 0.08, 70 + i, C.rock, U(i), { col1: C.dark });
      g.blob(k, 0.04, 0.04, 0.04, 0xff8030, L(i), 5, 3, { glow: () => 1 });
      g.rock([lerp(k[0], f[0], 0.5), lerp(k[1], f[1], 0.45), lerp(k[2], f[2], 0.5)], 0.08, 0.24, 0.08, 80 + i, C.lite, L(i), { col1: C.dark });
      g.shard([lerp(k[0], f[0], 0.7), 0.16, lerp(k[2], f[2], 0.7)], f, 0.05, C.dark, L(i), { sides: 4 });
    }
    mat = { kind: 'rock', glow: v === 'base' ? [7, 2.2, 0.4] : [9, 1.2, 0.4], glowBase: 0.7, glowPower: 1.8, detail: 5, detailAmt: 0.4, dustY: 0.1 };
  }
  return {
    geometry: g.build(), rig: crawlerRig(), mat,
    points: { center: [CB.body, [0, 0.05, 0]], head: [CB.head, [0, 0, -0.12]], weak: [CB.abd, [0, 0.12, 0.2]], back: [CB.abd, [0, 0.25, 0.2]], muzzle: [CB.head, [0, -0.02, -0.25]] },
    radius: 0.55, height: 0.7,
  };
}

class Crawler extends Critter {
  constructor(model: BeastModel, scale: number, seed: number, private heavy: boolean) {
    super(model, scale, seed);
    this.sinkDepth = 0.5;
    this.snap = heavy ? 14 : 24;
  }
  protected poseBones(dt: number) {
    const p = this.pose, T = this.t, a = p.action, t = p.actionT;
    const mv = sstep(0.05, 0.6, this.spd);
    this.phase += dt * (this.heavy ? 0.9 + this.spd * 0.9 : 1.2 + this.spd * 1.5) * (mv > 0.01 ? 1 : 0);
    let y = Math.sin(T * 2.1) * 0.008, z = 0, pitch = 0, roll = 0, mand = 0.2 + 0.12 * Math.sin(T * 3.3 + this.seed), curl = 0, front = 0, strike = 0, abd = Math.sin(T * 2.1) * 0.03;
    switch (a) {
      case 'alert': pitch = 0.16; y += 0.04; mand = 0.6; front = 0.2; break;
      case 'taunt': { const k = bump(t, 0, 0.3, 1); pitch = 0.4 * k; y += 0.07 * k; mand = 0.6 + 0.35 * Math.sin(T * 30); front = 0.7 * k; abd = 0.3 * k; break; }
      case 'windup': { const k = ease(sat(t * 2)); z = 0.13 * k; y -= 0.07 * k; pitch = 0.24 * k; mand = 0.9 * k; roll = Math.sin(T * 40) * 0.03 * k; front = 0.45 * k; abd = 0.35 * k; break; }
      case 'attack': case 'attack2': case 'attack3': case 'leap': case 'charge': {
        const k = bump(t, 0, 0.25, 0.95); z = -0.32 * k; pitch = -0.2 * k; y += 0.09 * k; mand = 1 - bump(t, 0.15, 0.3, 0.55) * 1.3; strike = k; break;
      }
      case 'shoot': case 'cast': { const k = bump(t, 0, 0.3, 1); abd = 0.7 * k; pitch = -0.2 * k; break; }
      case 'hit': { const k = 1 - sat(t); z = 0.09 * k; pitch = 0.22 * k; mand = 0.8; break; }
      case 'stagger': { const k = bump(t, 0, 0.2, 1); roll = 0.45 * k * this.side; y -= 0.08 * k; curl = 0.4 * k; break; }
      case 'down': roll = 1.1 * this.side; y -= 0.1; curl = 0.6 + 0.2 * Math.sin(T * 14); break;
      case 'burrow': case 'emerge': roll = Math.sin(T * 34) * 0.06; pitch = a === 'burrow' ? -0.35 : 0.3 * (1 - t); break;
      default: break;
    }
    if (p.dead >= 0) {
      const k = ease(sat(p.dead * 2.4));
      roll = Math.PI * k * this.side; y = Math.sin(k * Math.PI) * 0.3 - 0.02 * k; curl = k * (0.85 + 0.15 * Math.sin(Math.min(p.dead, 1.6) * 20) * (1 - sat(p.dead / 1.6))); mand = 0.1; pitch = 0; z = 0; front = 0; strike = 0;
    }
    const b = this.bones;
    b[CB.body].position.y += y; b[CB.body].position.z += z;
    this.rot(CB.body, pitch, 0, roll);
    this.rot(CB.head, Math.sin(T * 1.1 + this.seed) * 0.05 - pitch * 0.4, Math.sin(T * 0.5 + this.seed * 2) * 0.12 * (1 - mv) + p.aimYaw * 0.5, 0);
    this.rot(CB.abd, abd, Math.sin(this.phase * TAU) * 0.06 * mv, 0);
    this.rot(CB.mandL, 0, mand * 0.7, 0);
    this.rot(CB.mandR, 0, -mand * 0.7, 0);
    for (let i = 0; i < 6; i++) {
      const pair = i >> 1, s = i & 1 ? 1 : -1;
      const ph = (this.phase + (((pair + (i & 1)) & 1) ? 0.5 : 0)) * TAU;
      let sweep = Math.sin(ph) * 0.42 * mv, lift = Math.max(0, Math.cos(ph)) * 0.45 * mv + Math.max(0, Math.sin(T * 1.3 + i * 1.7) - 0.9) * 0.8 * (1 - mv);
      let knee = 0;
      if (pair === 0) { lift += front * 0.9 + strike * 0.3; sweep += front * 0.35 + strike * 0.7; knee += strike * 0.5; }
      lift += curl * 0.7; knee -= curl * 1.5;
      // keep feet planted against body bob / pitch
      lift += (y * 1.6 - pitch * LEG_Z[pair] * 2.2) * (1 - curl);
      this.rot(CB.leg0 + i * 2, 0, sweep * s, lift * s);
      this.rot(CB.leg0 + i * 2 + 1, 0, 0, (knee - lift * 0.55) * s);
    }
    this.body.position.y -= p.buried * this.height * 1.15;
  }
}

const CRAWL_SCALE: Record<CrawlerKind, number> = { skitter: 0.82, glassling: 0.9, torspawn: 1.5 };
export function makeCrawler(kind: CrawlerKind, o: CritterOpts = {}): Beast {
  const v = variantOf(o);
  const model = cachedModel(`${kind}:${v}`, () => buildCrawler(kind, v));
  return new Crawler(model, CRAWL_SCALE[kind] * (o.scale ?? 1) * (v === 'elite' ? 2.3 : v === 'rare' ? 1.15 : 1), o.seed ?? 1, kind === 'torspawn');
}

// ---------------------------------------------------------------------------------------------
// Flyers
// ---------------------------------------------------------------------------------------------

type FlyerKind = 'duneray' | 'kite';
const FB = { root: 0, body: 1, head: 2, tail1: 3, tail2: 4, tail3: 5, wl1: 6, wl2: 7, wr1: 8, wr2: 9 };
const FY = 0.3;

function flyerRig(kind: FlyerKind): RigDef {
  const ray = kind === 'duneray';
  const w1 = ray ? 0.22 : 0.2, w2 = ray ? 0.75 : 1.05;
  const g = new RigDef();
  g.bone('root', -1, [0, 0, 0]);
  g.bone('body', 0, [0, FY, 0]);
  g.bone('head', 1, [0, FY + 0.04, ray ? -0.4 : -0.3]);
  g.bone('tail1', 1, [0, FY, ray ? 0.5 : 0.4]);
  g.bone('tail2', 3, [0, FY, ray ? 0.95 : 0.62]);
  g.bone('tail3', 4, [0, FY, ray ? 1.4 : 0.84]);
  g.bone('wl1', 1, [-w1, FY + 0.02, 0]);
  g.bone('wl2', 6, [-w2, FY + 0.02, 0.04]);
  g.bone('wr1', 1, [w1, FY + 0.02, 0]);
  g.bone('wr2', 8, [w2, FY + 0.02, 0.04]);
  return g;
}

function buildFlyer(kind: FlyerKind, v: Variant): BeastModel {
  const g = new Geo();
  const ray = kind === 'duneray';
  const span = ray ? 1.3 : 2.0;
  const w1 = ray ? 0.22 : 0.2, w2 = ray ? 0.75 : 1.05;
  const wingSkin = (x: number): Skin => {
    const ax = Math.abs(x), s = x < 0;
    const a = s ? FB.wl1 : FB.wr1, b = s ? FB.wl2 : FB.wr2;
    if (ax < w1 * 0.5) return FB.body;
    if (ax < w2) return [FB.body, a, sat((ax - w1 * 0.5) / (w1 * 1.2))];
    return [a, b, sat((ax - w2 * 0.85) / (w2 * 0.3))];
  };
  let mat: BeastModel['mat'];
  if (ray) {
    const C = v === 'rare' ? { top: 0xd86a1e, dark: 0x6a2408, belly: 0xf8e0b0, edge: 0xffc060 } : { top: 0xc09a62, dark: 0x6a4a2a, belly: 0xf0e2c4, edge: 0xe0c898 };
    const le = (u: number) => lerp(-0.62, 0.1, Math.pow(u, 0.75));
    const te = (u: number) => lerp(0.5, 0.14, Math.pow(u, 1.25));
    for (const top of [1, -1]) {
      g.sheet(9, 19, (i, j) => {
        const fx = j / 9 - 1, u = Math.abs(fx), vv = i / 8;
        const z = lerp(le(u), te(u), vv);
        const th = (top > 0 ? 0.13 : 0.06) * Math.pow(1 - u, 1.3) * Math.pow(Math.sin(Math.PI * Math.min(0.999, vv * 0.85 + 0.06)), 0.7);
        const x = fx * span;
        const spot = Math.sin(x * 9 + Math.sin(z * 7) * 2) * Math.sin(z * 11 + x * 3);
        const stripe = v === 'rare' ? sstep(0.55, 0.9, Math.sin(u * 16 - vv * 3)) : 0;
        const col = top > 0 ? mixc(mixc(C.top, C.dark, sat(spot * 0.9) * 0.6), C.edge, sstep(0.75, 1, Math.max(u, Math.abs(vv - 0.5) * 2)) * 0.6) : C.belly;
        return { p: [x, FY + top * th + (top > 0 ? 0 : 0.002), z], col, skin: wingSkin(x), glow: top > 0 ? stripe * 0.8 : 0 };
      });
    }
    for (const s of [-1, 1]) {
      g.blob([s * 0.1, FY + 0.115, -0.34], 0.03, 0.025, 0.035, 0x1a120c, FB.body, 6, 4);
      g.blob([s * 0.105, FY + 0.125, -0.345], 0.016, 0.014, 0.018, 0xffc050, FB.body, 5, 3, { glow: () => 1 });
      // cephalic horns
      g.limb([[s * 0.07, FY + 0.02, -0.55], [s * 0.1, FY, -0.7], [s * 0.07, FY - 0.03, -0.8]], 0.035, 0.008, C.top, FB.head, { radial: 6, col1: C.dark, squash: 0.5 });
    }
    const tp: V3[] = [[0, FY + 0.02, 0.42], [0, FY + 0.02, 0.7], [0, FY, 0.95], [0, FY, 1.2], [0, FY, 1.4], [0, FY, 1.75]];
    const ts = [FB.body, FB.tail1, FB.tail2, FB.tail2, FB.tail3, FB.tail3];
    g.limb(tp, 0.055, 0.01, C.top, (i) => ts[i], { radial: 6, col1: C.dark, cap0: -1 });
    g.shard([0, FY, 1.7], [0, FY + 0.02, 2.0], 0.035, 0x2a1a10, FB.tail3, { sides: 3, col1: 0xf0e0c0, flatX: 0.4 });
    g.shard([0, FY + 0.06, 0.3], [0, FY + 0.26, 0.52], 0.04, C.dark, FB.body, { sides: 3, flatX: 0.35 });
    mat = { kind: 'hide', glow: v === 'rare' ? [9, 4, 0.8] : [5, 3, 0.8], glowBase: 0.8, glowPower: 1.4, doubleSide: true, detail: 6, detailAmt: 0.25 };
  } else {
    const C = v === 'rare' ? { body: 0x24304a, mem: 0x3a5a8a, bone: 0x141c2c, head: 0xb8c8e0, beak: 0x10141c, ruff: 0xd8e8ff }
      : v === 'elite' ? { body: 0x2a1a18, mem: 0x7a2a22, bone: 0x180e0c, head: 0xe8dcc8, beak: 0x3a3028, ruff: 0xe8dcc8 }
        : { body: 0x4a382c, mem: 0x9a6a4e, bone: 0x2a1e18, head: 0xc89a82, beak: 0x2a2420, ruff: 0xe8e0d0 };
    // body, neck, bald head, hooked beak
    g.tube([R([0, FY, 0.42], 0.05, 0.05, C.body, FB.tail1), R([0, FY, 0.25], 0.14, 0.13, C.body, FB.body), R([0, FY + 0.01, 0], 0.17, 0.16, C.body, FB.body), R([0, FY + 0.03, -0.22], 0.13, 0.13, C.body, FB.body), R([0, FY + 0.06, -0.32], 0.07, 0.07, C.body, [FB.body, FB.head, 0.5])], { radial: 10, under: shadec(C.body, 1.4), cap0: 0.5, cap1: -1 });
    g.limb([[0, FY + 0.06, -0.3], [0, FY + 0.13, -0.42], [0, FY + 0.17, -0.52]], 0.05, 0.04, C.head, FB.head, { radial: 7, cap0: -1, cap1: -1 });
    g.blob([0, FY + 0.18, -0.57], 0.06, 0.055, 0.075, C.head, FB.head, 8, 5);
    g.limb([[0, FY + 0.18, -0.62], [0, FY + 0.17, -0.74], [0, FY + 0.11, -0.8], [0, FY + 0.06, -0.78]], 0.032, 0.006, C.beak, FB.head, { radial: 6, squash: 0.8 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.shard([Math.cos(a) * 0.06, FY + 0.07 + Math.sin(a) * 0.06, -0.3], [Math.cos(a) * 0.15, FY + 0.05 + Math.sin(a) * 0.15, -0.2], 0.03, C.ruff, FB.body, { sides: 3 }); }
    for (const s of [-1, 1]) {
      g.blob([s * 0.045, FY + 0.2, -0.6], 0.012, 0.012, 0.014, 0xff6030, FB.head, 5, 3, { glow: () => 1 });
      // legs and talons, tucked
      g.limb([[s * 0.08, FY - 0.1, 0.1], [s * 0.09, FY - 0.2, 0.2], [s * 0.09, FY - 0.24, 0.08]], 0.03, 0.014, C.bone, FB.body, { radial: 5 });
      for (let k = -1; k <= 1; k++) g.shard([s * 0.09 + k * 0.02, FY - 0.24, 0.08], [s * 0.09 + k * 0.05, FY - 0.29, -0.02], 0.01, 0x100c0a, FB.body, { sides: 3 });
      // arm bones along the leading edge, and three fingers through the membrane
      g.limb([[s * 0.12, FY + 0.04, -0.12], [s * w2 * 0.6, FY + 0.05, -0.26], [s * w2, FY + 0.04, -0.2]], 0.04, 0.026, C.bone, (i) => (i === 0 ? FB.body : s < 0 ? FB.wl1 : FB.wr1), { radial: 6 });
      g.limb([[s * w2, FY + 0.04, -0.2], [s * 1.6, FY + 0.03, -0.12], [s * span, FY + 0.02, 0.1]], 0.026, 0.006, C.bone, s < 0 ? FB.wl2 : FB.wr2, { radial: 5 });
      for (let f = 0; f < 2; f++) g.limb([[s * w2, FY + 0.04, -0.2], [s * (1.3 + f * 0.22), FY + 0.03, 0.2 + f * 0.05], [s * (1.45 + f * 0.25), FY + 0.02, 0.52 - f * 0.14]], 0.016, 0.004, C.bone, s < 0 ? FB.wl2 : FB.wr2, { radial: 4 });
    }
    // membrane: scalloped trailing edge
    g.sheet(7, 25, (i, j) => {
      const fx = j / 12 - 1, u = Math.abs(fx), vv = i / 6;
      const x = fx * span;
      const lead = -0.14 - 0.12 * Math.sin(Math.min(1, u * 1.9) * Math.PI * 0.5) + sstep(0.5, 1, u) * 0.4;
      const trail = lerp(0.5, 0.12, Math.pow(u, 1.4)) - Math.abs(Math.sin(u * Math.PI * 3)) * 0.11 * (1 - u * 0.5);
      const z = lerp(lead, Math.max(lead + 0.02, trail), vv);
      const vein = Math.pow(Math.abs(Math.cos(u * Math.PI * 3)), 6);
      const col = mixc(mixc(C.mem, C.body, sat(1 - vv * 1.2) * 0.7 + vein * 0.4), 0x100808, sstep(0.8, 1, vv) * 0.4);
      return { p: [x, FY + 0.03 + Math.sin(vv * Math.PI) * 0.03 * (1 - u), z], col, skin: wingSkin(x), glow: v === 'rare' ? vein * sstep(0.2, 0.9, u) * 0.7 : 0 };
    });
    // tail fan
    g.sheet(2, 7, (i, j) => { const a = (j / 6 - 0.5) * 1.3; return { p: [Math.sin(a) * (0.08 + i * 0.36), FY + 0.01, 0.36 + Math.cos(a) * i * 0.5], col: i ? C.bone : C.body, skin: i ? [FB.tail1, FB.tail2, 0.6] : FB.tail1 }; });
    mat = { kind: 'hide', glow: v === 'rare' ? [2.5, 6, 10] : [8, 2, 0.6], glowBase: 0.8, glowPower: 1.6, doubleSide: true, detail: 8, detailAmt: 0.3 };
  }
  return {
    geometry: g.build(), rig: flyerRig(kind), mat,
    points: { center: [FB.body, [0, 0, 0]], head: [FB.head, [0, 0.1, -0.25]], weak: [FB.body, [0, 0, 0]], back: [FB.body, [0, 0.15, 0]], muzzle: [FB.head, [0, 0, -0.4]] },
    radius: ray ? 1.3 : 1.2, height: ray ? 0.6 : 0.8,
  };
}

class Flyer extends Critter {
  private fall = 0;
  private deadAlt = -1;
  constructor(model: BeastModel, scale: number, seed: number, private ray: boolean) {
    super(model, scale, seed);
    this.sinkDepth = 0.4;
    this.snap = 16;
  }
  protected poseBones(dt: number) {
    const p = this.pose, T = this.t, a = p.action, t = p.actionT, ray = this.ray;
    const air = sat(p.altitude / 0.5);
    let rate = ray ? 3.2 : 4.4, amp = ray ? 0.42 : 0.6, sweep = 0, pitch = p.pitch, dihedral = ray ? 0.05 : 0.14, sting = 0, neck = 0;
    const glide = sstep(3, 8, this.spd);
    amp *= 1 - glide * 0.55; rate *= 1 - glide * 0.3;
    switch (a) {
      case 'hover': case 'alert': rate *= 1.7; amp *= 1.15; pitch += 0.25; break;
      case 'windup': case 'taunt': rate *= 2.2; amp *= 1.3; pitch += 0.5 * ease(sat(t * 2)); neck = -0.5; sting = 0.5 * ease(sat(t * 2)); break;
      case 'swoop': case 'charge': case 'leap': amp *= 0.12; sweep = 0.55; dihedral = 0.3; neck = 0.3; break;
      case 'attack': case 'attack2': case 'attack3': { const k = bump(t, 0, 0.3, 0.9); amp *= 1 - 0.7 * k; pitch += (ray ? -0.3 : 0.7) * k; sting = k; neck = 0.5 * k; break; }
      case 'shoot': case 'cast': { const k = bump(t, 0, 0.35, 1); sting = k; rate *= 1.6; break; }
      case 'hit': case 'stagger': { const k = 1 - sat(t); pitch += 0.5 * k; rate *= 2; amp *= 1.3; break; }
      default: break;
    }
    this.phase += dt * rate / TAU;
    const ph = this.phase * TAU;
    let f1 = Math.sin(ph) * amp + dihedral, f2 = Math.sin(ph - 1.0) * amp * 1.25, fold = (1 - air) * 0.8;
    let bodyRoll = p.bank, yOff = p.altitude - Math.sin(ph) * amp * 0.1 * air, tailLimp = 0;
    if (p.dead >= 0) {
      if (this.deadAlt < 0) { this.deadAlt = p.altitude; this.fall = 0; }
      this.fall = Math.min(this.deadAlt, this.fall + (4 + p.dead * 22) * dt);
      const k = this.deadAlt > 0.05 ? this.fall / this.deadAlt : 1;
      yOff = Math.max(0, this.deadAlt - this.fall);
      const tw = Math.min(p.dead * 5, k * Math.PI);
      bodyRoll = tw * this.side; pitch = -0.6 * (1 - k);
      f1 = lerp(1.0, 0.12, sat((k - 0.9) * 10)); f2 = lerp(-1.6, 0.1, sat((k - 0.9) * 10)); fold = 0; sweep = 0.3; tailLimp = 1; sting = 0;
      if (k >= 1) yOff = this.ray ? 0.0 : 0.02;
    } else this.deadAlt = -1;
    this.body.position.y += yOff;
    this.body.rotation.set(pitch, 0, bodyRoll);
    // wings: +z rotation lifts the right tip, -z the left
    this.rot(FB.wr1, 0, -sweep, f1 + fold * 0.9);
    this.rot(FB.wl1, 0, sweep, -(f1 + fold * 0.9));
    this.rot(FB.wr2, 0, -sweep * 0.8, f2 - fold * 2.2);
    this.rot(FB.wl2, 0, sweep * 0.8, -(f2 - fold * 2.2));
    this.rot(FB.head, neck + Math.sin(T * 0.9) * 0.05, Math.sin(T * 0.6 + this.seed) * 0.15 + p.aimYaw * 0.5, 0);
    // tail: trailing wave; the ray's sting curls up and over
    const tw = ray ? 0.22 : 0.08;
    for (let i = 0; i < 3; i++) {
      const w = Math.sin(T * 2.3 - i * 0.9 + this.seed) * tw * (1 - tailLimp);
      this.rot(FB.tail1 + i, -sting * (ray ? 0.95 : 0.3) + Math.sin(ph - 1.5 - i * 0.6) * 0.1 * air + tailLimp * 0.2, w, 0);
    }
  }
}

export function makeFlyer(kind: FlyerKind, o: CritterOpts = {}): Beast {
  const v = variantOf(o);
  const model = cachedModel(`${kind}:${v}`, () => buildFlyer(kind, v));
  return new Flyer(model, (o.scale ?? 1) * (v === 'elite' ? 1.9 : v === 'rare' ? 1.15 : 1), o.seed ?? 1, kind === 'duneray');
}

// ---------------------------------------------------------------------------------------------
// Finback: a sand shark; mostly you see the sail
// ---------------------------------------------------------------------------------------------

const SB = { root: 0, body: 1, front: 2, head: 3, jaw: 4, tailA: 5, tailB: 6, tailC: 7 };
const SY = 0.45;
function finRig(): RigDef {
  const g = new RigDef();
  g.bone('root', -1, [0, 0, 0]);
  g.bone('body', 0, [0, SY, 0]);
  g.bone('front', 1, [0, SY, -0.5]);
  g.bone('head', 2, [0, SY, -0.95]);
  g.bone('jaw', 3, [0, SY - 0.1, -0.95]);
  g.bone('tailA', 1, [0, SY, 0.5]);
  g.bone('tailB', 5, [0, SY, 1.0]);
  g.bone('tailC', 6, [0, SY, 1.5]);
  return g;
}
function finSkin(z: number): Skin {
  if (z < -0.95) return SB.head;
  if (z < -0.5) return [SB.front, SB.head, sat((-0.5 - z) / 0.45) * 0.8];
  if (z < 0) return [SB.body, SB.front, sat(-z / 0.5) * 0.8];
  if (z < 0.5) return [SB.body, SB.tailA, sat(z / 0.5) * 0.6];
  if (z < 1.0) return [SB.tailA, SB.tailB, sat((z - 0.5) / 0.5) * 0.8];
  return [SB.tailB, SB.tailC, sat((z - 1.0) / 0.5)];
}
function buildFinback(v: Variant): BeastModel {
  const g = new Geo();
  const C = v === 'rare' ? { back: 0xc8a040, dark: 0x6a4a10, belly: 0xf4e4b0, fin: 0xe8b830, mem: 0xff7a20 }
    : v === 'elite' ? { back: 0x8a8a84, dark: 0x3a3a38, belly: 0xc8c8c0, fin: 0x5a5a58, mem: 0x9a3028 }
      : { back: 0xb8946a, dark: 0x5a3e28, belly: 0xecdcbc, fin: 0x8a5a34, mem: 0xd0582a };
  const st: [number, number, number, number][] = [[-1.5, 0.4, 0.1, 0.06], [-1.3, 0.42, 0.3, 0.17], [-0.95, 0.45, 0.42, 0.28], [-0.45, 0.47, 0.5, 0.37], [0.15, 0.46, 0.46, 0.35], [0.7, 0.44, 0.32, 0.26], [1.2, 0.42, 0.18, 0.16], [1.6, 0.42, 0.07, 0.08]];
  g.tube(st.map(([z, y, rx, ry]) => R([0, y, z], rx, ry, C.back, finSkin(z), 0, 2.6)), {
    radial: 14, under: C.belly, cap0: 0.5, cap1: 0.5,
    color: (i, a, col) => (Math.sin(a) > 0.2 && Math.sin(i * 2.1 + Math.cos(a) * 5) > 0.35 ? mixc(col, C.dark, 0.5) : null),
  });
  // armoured brow, eyes, lower jaw, teeth
  g.tube([R([0, 0.54, -1.42], 0.12, 0.03, C.dark, SB.head), R([0, 0.62, -1.2], 0.3, 0.05, C.dark, SB.head), R([0, 0.72, -0.9], 0.36, 0.06, mixc(C.dark, C.back, 0.4), SB.head), R([0, 0.78, -0.62], 0.26, 0.04, C.back, SB.front)], { radial: 8, cap0: 0.3, cap1: 0.3, flat: true });
  g.tube([R([0, 0.3, -0.9], 0.34, 0.1, C.belly, SB.jaw), R([0, 0.3, -1.2], 0.26, 0.07, C.belly, SB.jaw), R([0, 0.33, -1.44], 0.1, 0.04, mixc(C.belly, C.dark, 0.4), SB.jaw)], { radial: 8, cap0: 0.4, cap1: 0.6 });
  for (const s of [-1, 1]) {
    g.blob([s * 0.3, 0.58, -1.08], 0.04, 0.035, 0.045, 0x100c08, SB.head, 6, 4);
    g.blob([s * 0.315, 0.585, -1.085], 0.022, 0.02, 0.025, 0xffb040, SB.head, 5, 3, { glow: () => 1 });
    for (let i = 0; i < 6; i++) {
      const k = i / 5, z = -1.42 + k * 0.42, x = s * (0.08 + k * 0.2);
      g.shard([x, 0.4, z], [x * 1.05, 0.31, z - 0.02], 0.022, 0xf4ecd8, SB.head, { sides: 3 });
      g.shard([x * 0.92, 0.35, z + 0.03], [x * 0.95, 0.44, z + 0.02], 0.02, 0xf4ecd8, SB.jaw, { sides: 3 });
    }
    // side fins and gill slashes
    g.sheet(2, 5, (i, j) => { const k = j / 4; return { p: [s * (0.44 + i * (0.5 - k * 0.3)), 0.36 - i * 0.12, -0.5 + k * 0.5 + i * 0.25], col: i ? C.fin : C.back, skin: SB.front }; });
  }
  // the sail: spines with membrane between, tallest behind the shoulders
  const N = 9;
  const sail = (k: number): [number, number, number] => { const z = -0.55 + k * 1.45; return [z, 0.8 + Math.pow(Math.sin(Math.pow(k, 0.7) * Math.PI), 0.8) * 0.72, z + 0.12 + k * 0.25]; };
  g.sheet(2, N * 2 - 1, (i, j) => {
    const k = j / (N * 2 - 2), [z, top, zt] = sail(k);
    const dip = j % 2 ? 0.09 : 0;
    return { p: [0, i ? top - dip : 0.72, i ? zt : z], col: i ? mixc(C.mem, C.fin, dip ? 0 : 0.4) : C.fin, skin: finSkin(z), glow: v === 'rare' && i ? 0.35 : 0 };
  });
  for (let i = 0; i < N; i++) { const [z, top, zt] = sail(i / (N - 1)); g.limb([[0, 0.7, z], [0, top + 0.05, zt + 0.02]], 0.022, 0.006, C.dark, finSkin(z), { radial: 4 }); }
  // tail fluke (vertical)
  g.sheet(2, 5, (i, j) => { const a = (j / 4 - 0.5) * 2.0; return { p: [0, 0.42 + Math.sin(a) * i * 0.5, 1.55 + i * (0.25 + Math.abs(Math.sin(a)) * 0.3)], col: i ? C.mem : C.fin, skin: SB.tailC }; });
  return {
    geometry: g.build(), rig: finRig(),
    mat: { kind: 'hide', glow: [6, 2.8, 0.6], glowBase: 0.8, glowPower: 1.3, doubleSide: true, detail: 4, detailAmt: 0.3 },
    points: { center: [SB.body, [0, 0, 0]], head: [SB.head, [0, 0.1, -0.3]], weak: [SB.body, [0, 0.6, 0.1]], back: [SB.body, [0, 0.4, 0]], muzzle: [SB.head, [0, 0, -0.5]] },
    radius: 1.0, height: 1.5,
  };
}

class Finback extends Critter {
  constructor(model: BeastModel, scale: number, seed: number) {
    super(model, scale, seed);
    this.sinkDepth = 0.9;
    this.snap = 14;
  }
  protected poseBones(dt: number) {
    const p = this.pose, T = this.t, a = p.action, t = p.actionT;
    this.phase += dt * (0.25 + this.spd * 0.16);
    const ph = this.phase * TAU, w = 0.5 + sstep(0, 5, this.spd) * 0.5;
    let jaw = 0.05 + 0.04 * Math.sin(T * 1.3), arch = 0, roll = 0, pitch = p.pitch, y = 0;
    switch (a) {
      case 'windup': roll = Math.sin(T * 36) * 0.05; arch = -0.1; jaw = 0.3 * sat(t * 2); break;
      case 'attack': case 'attack2': case 'leap': case 'emerge': case 'charge': { const k = bump(t, 0, 0.3, 0.95); jaw = 0.9 * bump(t, 0, 0.25, 0.7); arch = 0.3 * k; pitch += 0.3 * bump(t, 0, 0.2, 0.6) - 0.3 * bump(t, 0.5, 0.75, 1); y = 0.25 * k; break; }
      case 'taunt': case 'alert': jaw = 0.6; arch = 0.2; break;
      case 'hit': roll = 0.2 * (1 - t) * this.side; break;
      case 'stagger': case 'down': roll = 0.7 * this.side; jaw = 0.5; break;
      default: break;
    }
    let limp = 0;
    if (p.dead >= 0) { const k = ease(sat(p.dead * 1.4)); roll = 1.45 * k * this.side; jaw = 0.5 * k; limp = k; y = -0.1 * k; arch = 0.15 * k; }
    const sw = (o: number) => Math.sin(ph + o) * w * (1 - limp);
    this.rot(SB.front, arch * 0.6, sw(0.8) * 0.13, 0);
    this.rot(SB.head, arch * 0.5, sw(1.5) * 0.1 + p.aimYaw * 0.3, 0);
    this.rot(SB.jaw, -jaw * 0.8, 0, 0);
    this.rot(SB.tailA, arch * 0.5, -sw(-0.7) * 0.2, 0);
    this.rot(SB.tailB, arch * 0.5, -sw(-1.5) * 0.28, 0);
    this.rot(SB.tailC, arch * 0.3, -sw(-2.3) * 0.34, 0);
    this.bones[SB.body].position.y += y;
    this.rot(SB.body, 0, sw(0) * 0.06, roll + sw(0.4) * 0.04);
    this.body.rotation.x = pitch;
    this.body.position.y -= p.buried * 0.84 * this.scale;
  }
}
export function makeFinback(o: CritterOpts = {}): Beast {
  const v = variantOf(o);
  return new Finback(cachedModel(`finback:${v}`, () => buildFinback(v)), (o.scale ?? 1) * (v === 'elite' ? 1.6 : v === 'rare' ? 1.12 : 1), o.seed ?? 1);
}

// ---------------------------------------------------------------------------------------------
// Brutes: the Fulgurite Golem and the Vault Warden share a rig
// ---------------------------------------------------------------------------------------------

type BruteKind = 'golem' | 'warden';
const BB = { root: 0, hips: 1, chest: 2, head: 3, alU: 4, alL: 5, arU: 6, arL: 7, llU: 8, llL: 9, lrU: 10, lrL: 11 };
const B_SH: V3 = [0.9, 2.45, 0], B_EL: V3 = [1.02, 1.6, 0], B_HIP: V3 = [0.4, 1.3, 0], B_KN: V3 = [0.42, 0.66, -0.04];
function bruteRig(): RigDef {
  const g = new RigDef();
  const m = (p: V3): V3 => [-p[0], p[1], p[2]];
  g.bone('root', -1, [0, 0, 0]);
  g.bone('hips', 0, [0, 1.35, 0]);
  g.bone('chest', 1, [0, 1.8, 0]);
  g.bone('head', 2, [0, 2.7, -0.1]);
  g.bone('alU', 2, m(B_SH)); g.bone('alL', 4, m(B_EL));
  g.bone('arU', 2, B_SH); g.bone('arL', 6, B_EL);
  g.bone('llU', 1, m(B_HIP)); g.bone('llL', 8, m(B_KN));
  g.bone('lrU', 1, B_HIP); g.bone('lrL', 10, B_KN);
  return g;
}

function buildBrute(kind: BruteKind, v: Variant): BeastModel {
  const g = new Geo();
  let mat: BeastModel['mat'];
  if (kind === 'golem') {
    const C = v === 'rare' ? { rock: 0x2a3440, dark: 0x141c26, glass: 0x8ac8f0, core: 0xc0f0ff }
      : v === 'elite' ? { rock: 0x3a2a44, dark: 0x1c1224, glass: 0xf08ae0, core: 0xffd0ff }
        : { rock: 0x3e342a, dark: 0x1e1812, glass: 0xd8a858, core: 0xfff0b0 };
    g.rock([0, 1.32, 0], 0.5, 0.36, 0.4, 3, C.rock, BB.hips, { radial: 8, stacks: 5, col1: C.dark });
    g.rock([0, 1.7, 0.02], 0.36, 0.3, 0.3, 5, C.dark, [BB.hips, BB.chest, 0.5], { radial: 7 });
    g.rock([0, 2.2, 0.05], 0.86, 0.62, 0.6, 7, C.rock, BB.chest, { radial: 9, stacks: 6, col1: C.dark });
    // the core in a ribbed cavity
    g.blob([0, 2.15, -0.5], 0.24, 0.26, 0.16, C.core, BB.chest, 8, 5, { glow: () => 1 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.shard([Math.cos(a) * 0.4, 2.15 + Math.sin(a) * 0.4, -0.42], [Math.cos(a) * 0.2, 2.15 + Math.sin(a) * 0.2, -0.72], 0.075, C.dark, BB.chest, { sides: 4, col1: C.glass, glowTip: 0.3 }); }
    g.rock([0, 2.78, -0.16], 0.26, 0.24, 0.26, 13, C.rock, BB.head, { radial: 7, col1: C.dark });
    for (const s of [-1, 1]) {
      g.blob([s * 0.1, 2.8, -0.39], 0.05, 0.022, 0.03, C.core, BB.head, 5, 3, { glow: () => 1 });
      g.rock([s * 0.95, 2.52, 0.02], 0.44, 0.38, 0.42, 17 + s, C.rock, [BB.chest, s < 0 ? BB.alU : BB.arU, 0.5], { radial: 8, col1: C.dark });
      // lightning-glass branches off the shoulders and back
      const br: [number, number, number, number, number, number, number][] = [[0.85, 2.75, 0.1, 1.25, 3.5, 0.3, 0.13], [1.1, 2.7, 0, 1.75, 3.1, 0.05, 0.1], [0.6, 2.7, 0.3, 0.75, 3.35, 0.7, 0.1], [0.35, 2.6, 0.45, 0.3, 3.05, 0.95, 0.09]];
      for (const [x, y, z, tx, ty, tz, r] of br) g.shard([s * x, y, z], [s * tx, ty, tz], r, C.dark, BB.chest, { sides: 4, col1: C.glass, glowTip: 0.5, belly: 0.3 });
      const sx = s * B_EL[0];
      g.rock([s * 0.98, 2.02, 0], 0.26, 0.42, 0.26, 21 + s, C.dark, s < 0 ? BB.alU : BB.arU, { radial: 7 });
      g.blob([sx, 1.6, 0], 0.15, 0.13, 0.15, C.core, s < 0 ? BB.alL : BB.arL, 6, 4, { glow: () => 1 });
      g.rock([sx, 1.2, -0.04], 0.34, 0.46, 0.34, 25 + s, C.rock, s < 0 ? BB.alL : BB.arL, { radial: 8, stacks: 5, col1: C.dark });
      g.rock([sx, 0.74, -0.1], 0.36, 0.3, 0.38, 29 + s, C.rock, s < 0 ? BB.alL : BB.arL, { radial: 8, col1: C.dark });
      for (let k = 0; k < 3; k++) g.shard([sx + (k - 1) * 0.16, 1.3, 0.1], [sx + (k - 1) * 0.3, 1.75 + (k === 1 ? 0.2 : 0), 0.4], 0.07, C.dark, s < 0 ? BB.alL : BB.arL, { sides: 4, col1: C.glass, glowTip: 0.4 });
      g.rock([s * 0.41, 1.0, 0], 0.27, 0.4, 0.28, 33 + s, C.dark, s < 0 ? BB.llU : BB.lrU, { radial: 7 });
      g.blob([s * 0.42, 0.66, -0.04], 0.13, 0.11, 0.13, C.core, s < 0 ? BB.llL : BB.lrL, 6, 4, { glow: () => 1 });
      g.rock([s * 0.43, 0.36, -0.02], 0.26, 0.36, 0.28, 37 + s, C.rock, s < 0 ? BB.llL : BB.lrL, { radial: 7, col1: C.dark });
      g.rock([s * 0.44, 0.1, -0.12], 0.3, 0.12, 0.42, 41 + s, C.dark, s < 0 ? BB.llL : BB.lrL, { radial: 7 });
    }
    if (v === 'elite') for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.2; g.shard([Math.sin(a) * 0.2, 2.9, -0.1 + Math.cos(a) * 0.1], [Math.sin(a) * 0.55, 3.5 - Math.abs(a) * 0.15, 0.05], 0.06, C.dark, BB.head, { sides: 4, col1: C.glass, glowTip: 0.7 }); }
    mat = { kind: 'glass', glow: v === 'rare' ? [2.5, 7, 11] : v === 'elite' ? [10, 2.5, 9] : [10, 6, 1.8], glowBase: 0.8, glowPower: 2.2 };
  } else {
    const C = v === 'rare' ? { m: 0xd8b04a, dark: 0x6a4e1a, trim: 0xf4e4b0, verd: 0xe8d8a0, eye: 0xffffff }
      : { m: 0x9a7a46, dark: 0x4a3a24, trim: 0xc8a868, verd: 0x4f8f80, eye: 0xa0fff0 };
    const X: V3 = [1, 0, 0];
    // torso: narrow waist flaring to a broad cuirass
    g.tube([R([0, 1.2, 0], 0.34, 0.26, C.dark, BB.hips, 0, 3), R([0, 1.45, 0], 0.3, 0.24, C.dark, BB.hips, 0, 3), R([0, 1.75, 0], 0.4, 0.3, C.m, [BB.hips, BB.chest, 0.6], 0, 3), R([0, 2.15, 0], 0.66, 0.42, C.m, BB.chest, 0, 3.5), R([0, 2.5, 0], 0.7, 0.4, C.trim, BB.chest, 0, 3.5), R([0, 2.62, 0], 0.4, 0.3, C.dark, BB.chest, 0, 3)], { radial: 12, side: X, cap0: 0.3, cap1: 0.3, color: (_i, a, col) => (Math.abs(Math.cos(a)) > 0.93 ? mixc(col, C.verd, 0.6) : null) });
    g.box([0, 2.2, -0.42], 0.035, 0.26, 0.02, C.eye, BB.chest, { glow: 1 });
    g.box([0, 2.3, -0.42], 0.2, 0.03, 0.02, C.eye, BB.chest, { glow: 1 });
    // tassets
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.52; g.box([Math.sin(a) * 0.38, 1.02, Math.cos(a) * 0.3], 0.17, 0.26, 0.035, i % 2 ? C.m : C.trim, BB.hips, { taper: 0.35, rot: new THREE.Euler(0, a, 0) }); }
    // casque: tall, with a visor slit and a crest
    g.tube([R([0, 2.62, -0.08], 0.2, 0.2, C.dark, BB.head), R([0, 2.78, -0.1], 0.26, 0.27, C.m, BB.head, 0, 2.6), R([0, 2.98, -0.1], 0.25, 0.26, C.m, BB.head, 0, 2.6), R([0, 3.14, -0.08], 0.16, 0.18, C.trim, BB.head), R([0, 3.26, -0.04], 0.05, 0.07, C.trim, BB.head)], { radial: 10, side: X, cap0: -1, cap1: 0.6 });
    g.box([0, 2.88, -0.365], 0.17, 0.022, 0.02, C.eye, BB.head, { glow: 1 });
    g.box([0, 3.16, 0.04], 0.025, 0.24, 0.26, C.verd, BB.head, { taper: 0.5 });
    for (const s of [-1, 1]) {
      const aU = s < 0 ? BB.alU : BB.arU, aL = s < 0 ? BB.alL : BB.arL, lU = s < 0 ? BB.llU : BB.lrU, lL = s < 0 ? BB.llL : BB.lrL;
      // layered pauldron
      for (let k = 0; k < 3; k++) g.blob([s * (0.86 + k * 0.07), 2.56 - k * 0.13, 0], 0.34 - k * 0.03, 0.14, 0.36 - k * 0.03, k % 2 ? C.trim : C.m, [BB.chest, aU, 0.6], 9, 4);
      g.tube([R([s * 0.94, 2.36, 0], 0.17, 0.17, C.dark, aU, 0, 3), R([s * 0.99, 1.95, 0], 0.16, 0.16, C.dark, aU, 0, 3), R([s * 1.02, 1.62, 0], 0.13, 0.13, C.dark, [aU, aL, 0.5], 0, 3)], { radial: 8, side: X, cap0: 0.4, cap1: -1 });
      g.tube([R([s * 1.02, 1.62, 0], 0.15, 0.15, C.m, aL, 0, 3), R([s * 1.02, 1.3, -0.02], 0.2, 0.2, C.m, aL, 0, 3.5), R([s * 1.02, 0.98, -0.04], 0.19, 0.19, C.trim, aL, 0, 3.5), R([s * 1.02, 0.78, -0.06], 0.16, 0.18, C.dark, aL, 0, 3)], { radial: 8, side: X, cap0: 0.4, cap1: 0.5 });
      g.tube([R([s * 0.38, 1.3, 0], 0.2, 0.2, C.dark, lU, 0, 3), R([s * 0.4, 1.0, 0], 0.22, 0.22, C.m, lU, 0, 3), R([s * 0.42, 0.68, -0.04], 0.17, 0.17, C.dark, [lU, lL, 0.5], 0, 3)], { radial: 8, side: X, cap0: 0.4, cap1: -1 });
      g.blob([s * 0.42, 0.68, -0.2], 0.13, 0.15, 0.08, C.trim, lL, 7, 4);
      g.tube([R([s * 0.42, 0.68, -0.04], 0.17, 0.17, C.m, lL, 0, 3), R([s * 0.43, 0.4, -0.02], 0.2, 0.2, C.m, lL, 0, 3.5), R([s * 0.43, 0.14, -0.02], 0.16, 0.16, C.dark, lL, 0, 3)], { radial: 8, side: X, cap0: -1, cap1: -1 });
      g.box([s * 0.44, 0.07, -0.12], 0.19, 0.07, 0.32, C.dark, lL, { taper: 0.2 });
    }
    // right arm: a glaive blade along the forearm. left: a tower shield
    g.shard([1.02, 1.5, -0.24], [1.02, -0.25, -0.3], 0.16, C.trim, BB.arL, { sides: 4, flatX: 0.18, belly: 0.25, col1: 0xf4f0e0 });
    g.box([1.02, 1.42, -0.24], 0.03, 0.03, 0.02, C.eye, BB.arL, { glow: 1 });
    g.box([-1.06, 1.15, -0.26], 0.42, 0.66, 0.045, C.m, BB.alL, { taper: 0.25 });
    g.box([-1.06, 1.15, -0.31], 0.3, 0.5, 0.02, C.dark, BB.alL, { taper: 0.25 });
    g.box([-1.06, 1.22, -0.335], 0.05, 0.32, 0.012, C.eye, BB.alL, { glow: 1 });
    mat = { kind: 'metal', glow: v === 'rare' ? [9, 8, 5] : [1.6, 8, 6.5], glowBase: 0.9, glowPower: 2, detail: 6, detailAmt: 0.3, dustY: 0.5 };
  }
  return {
    geometry: g.build(), rig: bruteRig(), mat,
    points: { center: [BB.chest, [0, 0.3, 0]], head: [BB.head, [0, 0.15, -0.1]], weak: [BB.chest, [0, 0.35, -0.55]], back: [BB.chest, [0, 0.5, 0.5]], muzzle: [BB.chest, [0, 0.35, -0.7]], handR: [BB.arL, [0, -0.85, -0.1]], handL: [BB.alL, [0, -0.85, -0.1]] },
    radius: 1.25, height: 3.2,
  };
}

class Brute extends Critter {
  constructor(model: BeastModel, scale: number, seed: number) {
    super(model, scale, seed);
    this.sinkDepth = 1.2;
    this.snap = 13;
  }
  protected poseBones(dt: number) {
    const p = this.pose, T = this.t, a = p.action, t = p.actionT;
    const mv = sstep(0.05, 0.8, this.spd);
    this.phase += dt * this.spd * 0.3 / this.scale;
    const ph = this.phase * TAU, s = Math.sin(ph), c = Math.cos(ph);
    // [shoulder x, shoulder out, elbow] per arm; chest pitch/yaw; hips drop; knees
    let lx = -s * 0.35 * mv + Math.sin(T * 1.1) * 0.03, rx = s * 0.35 * mv - Math.sin(T * 1.1) * 0.03, lo = 0.1, ro = 0.1, le = 0.25, re = 0.25;
    let cp = Math.sin(T * 1.2) * 0.02 - 0.06 * mv, cy = s * 0.12 * mv, cz = 0, drop = Math.abs(s) * 0.06 * mv, kneel = 0, head = 0, tip = 0;
    switch (a) {
      case 'alert': head = -0.1; lo = ro = 0.25; break;
      case 'taunt': case 'cast': { const k = bump(t, 0, 0.25, 0.9); lo = ro = 0.1 + 1.0 * k; lx = rx = -0.3 * k; le = re = 0.9 * k; cp = 0.3 * k + Math.sin(T * 28) * 0.015 * k; head = 0.4 * k; break; }
      case 'windup': case 'aim': { const k = ease(sat(t * 1.5)); lx = rx = 2.75 * k; le = re = 0.5 * k; cp = 0.28 * k; drop = 0.1 * k; lo = ro = 0.2; break; }
      case 'slam': case 'attack3': case 'leap': {
        const k = ease(sat(t / 0.22)), r = ramp(t, 0.62, 1);
        lx = rx = lerp(lerp(2.75, 0.85, k), 0, r); le = re = lerp(0.5, 0.2, k); cp = lerp(lerp(0.28, -0.62, k), 0, r); drop = lerp(0.1 + 0.3 * k, 0, r); lo = ro = 0.15; break;
      }
      case 'attack': case 'attack2': {
        const right = a === 'attack', sw = ease(sat((t - 0.12) / 0.25)), r = ramp(t, 0.6, 1), d = right ? 1 : -1;
        const tw = lerp(lerp(-0.55, 0.75, sw), 0, r) * d; cy = tw; cp = lerp(-0.2 * sw, 0, r);
        const arm = lerp(1.35, 0.2, r), el = lerp(lerp(1.0, 0.15, sw), 0.25, r), out = lerp(lerp(0.9, 0.2, sw), 0.1, r);
        if (right) { rx = arm; re = el; ro = out; lx = -0.3; } else { lx = arm; le = el; lo = out; rx = -0.3; }
        drop = 0.12 * sw * (1 - r); break;
      }
      case 'charge': cp = -0.4; lx = rx = -0.5; le = re = 0.8; break;
      case 'block': lx = rx = 1.25; le = re = 1.3; lo = ro = -0.25; cp = -0.1; drop = 0.1; break;
      case 'shoot': { const k = bump(t, 0, 0.3, 0.9); rx = 1.5 * k; re = 0.1; cy = 0.3 * k; break; }
      case 'hit': { const k = 1 - sat(t); cp = 0.16 * k; head = 0.2 * k; break; }
      case 'stagger': { const k = bump(t, 0, 0.2, 1); cp = 0.42 * k; lo = ro = 0.1 + 0.7 * k; lx = rx = -0.4 * k; drop = 0.12 * k; head = 0.3 * k; cz = Math.sin(T * 9) * 0.06 * k; break; }
      case 'down': kneel = 1; break;
      case 'getup': kneel = 1 - ease(sat(t)); break;
      default: break;
    }
    if (p.dead >= 0) { kneel = ease(sat(p.dead / 0.9)); tip = ramp(p.dead, 0.7, 1.7); lx = rx = 0.2; le = re = 0.1; lo = ro = 0.3 * kneel; head = -0.5 * kneel; cy = 0; }
    let lth = s * 0.5 * mv, rth = -s * 0.5 * mv, lkn = -Math.max(0, -c) * 0.8 * mv, rkn = -Math.max(0, c) * 0.8 * mv;
    if (kneel > 0) { lth = lerp(lth, 1.25, kneel); rth = lerp(rth, 0.2, kneel); lkn = lerp(lkn, -1.5, kneel); rkn = lerp(rkn, -1.75, kneel); drop = lerp(drop, 0.62, kneel); cp = lerp(cp, -0.5, kneel); lx = lerp(lx, 0.5, kneel); rx = lerp(rx, 0.5, kneel); }
    else if (drop > 0.07) { const k = (drop - 0.07) * 2.2; lth += k; rth += k; lkn -= k * 2; rkn -= k * 2; }
    const b = this.bones;
    b[BB.hips].position.y -= drop;
    this.rot(BB.hips, 0, -cy * 0.3, Math.sin(ph) * 0.03 * mv);
    this.rot(BB.chest, cp, cy, cz);
    this.rot(BB.head, head - cp * 0.5, p.aimYaw * 0.6 + Math.sin(T * 0.4 + this.seed) * 0.12 * (1 - mv), 0);
    this.rot(BB.alU, lx, 0, -lo); this.rot(BB.alL, le, 0, 0);
    this.rot(BB.arU, rx, 0, ro); this.rot(BB.arL, re, 0, 0);
    this.rot(BB.llU, lth, 0, 0); this.rot(BB.llL, lkn, 0, 0);
    this.rot(BB.lrU, rth, 0, 0); this.rot(BB.lrL, rkn, 0, 0);
    this.body.rotation.x = -1.3 * tip;
    this.body.position.y += tip * 0.35 * this.scale;
  }
}
export function makeBrute(kind: BruteKind, o: CritterOpts = {}): Beast {
  const v = variantOf(o);
  const base = kind === 'warden' ? 0.875 : 1;
  return new Brute(cachedModel(`${kind}:${v}`, () => buildBrute(kind, v)), base * (o.scale ?? 1) * (v === 'elite' ? 1.35 : v === 'rare' ? 1.1 : 1), o.seed ?? 1);
}

// ---------------------------------------------------------------------------------------------
// Echo: broken rings turning around a note that never stopped
// ---------------------------------------------------------------------------------------------

const EB = { root: 0, core: 1, ringA: 2, ringB: 3, ringC: 4, top: 5, bot: 6 };
const EY = 1.0;
function buildEcho(v: Variant): BeastModel {
  const g = new Geo();
  const rig = new RigDef();
  rig.bone('root', -1, [0, 0, 0]);
  rig.bone('core', 0, [0, EY, 0]);
  rig.bone('ringA', 1, [0, EY, 0]); rig.bone('ringB', 1, [0, EY, 0]); rig.bone('ringC', 1, [0, EY, 0]);
  rig.bone('top', 1, [0, EY + 0.42, 0]); rig.bone('bot', 1, [0, EY - 0.42, 0]);
  const C = v === 'base' ? { m: 0x7a6a48, dark: 0x3a3020, core: 0xc0fff4 } : { m: 0x5a3a52, dark: 0x2a1626, core: 0xffc0e8 };
  g.shard([0, EY - 0.2, 0], [0, EY + 0.2, 0], 0.11, C.core, EB.core, { sides: 6, belly: 0.5, glow: 1, glowTip: 1 });
  // rings: arcs in three planes, each with gaps
  const arc = (bone: number, r: number, th: number, plane: 0 | 1 | 2, a0: number, a1: number) => {
    const n = Math.max(4, Math.round((a1 - a0) * 7));
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) {
      const a = lerp(a0, a1, i / n), cs = Math.cos(a) * r, sn = Math.sin(a) * r;
      const p: V3 = plane === 0 ? [cs, EY, sn] : plane === 1 ? [cs, EY + sn, 0] : [0, EY + cs, sn];
      const e = Math.min(i, n - i) === 0 ? 0.4 : 1;
      rings.push(R(p, th * e, th * 1.7 * e, mixc(C.m, C.dark, 0.5 + 0.5 * Math.sin(a * 5)), bone, e < 1 ? 0.9 : 0.12, 3));
    }
    g.tube(rings, { radial: 6, cap0: 0.6, cap1: 0.6 });
    if (v !== 'base') for (let i = 1; i < n; i += 2) { const q = rings[i].p; g.shard(q, [EY * 0 + q[0] * 1.3, EY + (q[1] - EY) * 1.3, q[2] * 1.3], th * 1.2, C.dark, bone, { sides: 3, glowTip: 0.6 }); }
  };
  arc(EB.ringA, 0.3, 0.018, 0, 0.2, 2.6); arc(EB.ringA, 0.3, 0.018, 0, 3.2, 5.9);
  arc(EB.ringB, 0.44, 0.024, 1, 0.5, 2.2); arc(EB.ringB, 0.44, 0.024, 1, 2.7, 4.6); arc(EB.ringB, 0.44, 0.024, 1, 5.0, 6.4);
  arc(EB.ringC, 0.58, 0.02, 2, 1.0, 3.9); arc(EB.ringC, 0.58, 0.02, 2, 4.5, 6.9);
  // bell fragments above and below
  g.shard([0, EY + 0.34, 0], [0, EY + 0.62, 0], 0.07, C.m, EB.top, { sides: 5, belly: 0.25, col1: C.dark, glow: 0.2 });
  g.shard([0, EY - 0.34, 0], [0, EY - 0.78, 0], 0.06, C.m, EB.bot, { sides: 5, belly: 0.2, col1: C.dark, glowTip: 0.8 });
  return {
    geometry: g.build(), rig,
    mat: { kind: 'metal', glow: v === 'base' ? [2, 8, 8.5] : [10, 1.6, 6], glowBase: 1.1, glowPower: 2.2, doubleSide: true },
    points: { center: [EB.core, [0, 0, 0]], head: [EB.core, [0, 0, 0]], weak: [EB.core, [0, 0, 0]], back: [EB.core, [0, 0.2, 0]], muzzle: [EB.core, [0, 0, -0.3]] },
    radius: 0.6, height: 1.6,
  };
}
class Echo extends Critter {
  private spin = 0;
  constructor(model: BeastModel, scale: number, seed: number) {
    super(model, scale, seed);
    this.sinkDepth = 0.2;
    this.snap = 22;
  }
  protected poseBones(dt: number) {
    const p = this.pose, T = this.t, a = p.action, t = p.actionT;
    let rate = 1, grow = 1, wob = 0, y = Math.sin(T * 1.6 + this.seed) * 0.06, core = 1, tilt = 0;
    switch (a) {
      case 'windup': case 'aim': { const k = ease(sat(t * 1.6)); rate = 1 + 5 * k; grow = 1 - 0.3 * k; core = 1 + 0.5 * k; break; }
      case 'cast': case 'shoot': case 'attack': case 'attack2': case 'attack3': { const k = bump(t, 0, 0.18, 0.8); rate = 4; grow = 1 + 0.55 * k; core = 1 + 0.4 * k; tilt = -0.3 * k; break; }
      case 'taunt': case 'alert': rate = 2.5; grow = 1.15; break;
      case 'hit': wob = 1 - sat(t); break;
      case 'stagger': case 'down': wob = 1; rate = 0.3; y -= 0.25; break;
      default: break;
    }
    if (p.dead >= 0) { const k = ease(sat(p.dead / 1.1)); rate = 0.2; grow = 1 + 1.6 * k; core = 1 - k; y -= 0.75 * k; wob = 1 - k; }
    this.spin += dt * rate;
    const S = this.spin, w = Math.sin(T * 38) * 0.25 * wob;
    const b = this.bones;
    b[EB.core].position.y += y + p.altitude;
    this.rot(EB.core, tilt, S * 1.7, w);
    b[EB.core].scale.setScalar(Math.max(0.02, core));
    this.rot(EB.ringA, Math.sin(S * 0.7) * 0.5 + w, S * 1.3, 0);
    this.rot(EB.ringB, S * 0.9, -S * 1.7 + Math.sin(S * 0.5) * 0.5, w);
    this.rot(EB.ringC, w, -S * 1.7 + S * 0.35, -S * 0.75);
    const inv = 1 / Math.max(0.02, core);
    b[EB.ringA].scale.setScalar(grow * inv); b[EB.ringB].scale.setScalar(grow * inv); b[EB.ringC].scale.setScalar(grow * inv);
    b[EB.top].position.y += Math.sin(T * 2.1) * 0.04 + (grow - 1) * 0.3; b[EB.bot].position.y -= Math.sin(T * 1.8) * 0.04 + (grow - 1) * 0.3;
    this.rot(EB.top, 0, -S * 2.2, 0); this.rot(EB.bot, 0, S * 0.6, 0);
  }
}
export function makeEcho(o: CritterOpts = {}): Beast {
  const v = variantOf(o);
  return new Echo(cachedModel(`echo:${v === 'elite' ? 'rare' : v}`, () => buildEcho(v === 'elite' ? 'rare' : v)), (o.scale ?? 1) * (v !== 'base' ? 1.2 : 1), o.seed ?? 1);
}
