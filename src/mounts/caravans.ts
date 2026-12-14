// G.caravans: strings of pack camels with drovers and a guard that really walk the roads.
//
// Each caravan runs a closed loop over two roads: in along road A to Lastwater, round the town
// rim, out along road B to its gate, a teardrop turn, back in along B, round the rim, out along A,
// turn, repeat. They keep to the right-hand lane, rest at Lastwater, at the road camps and at the
// gates. Progress is a 1D arc-length simulation, so a caravan costs almost nothing when it is far
// away; Actors (bodies, hit volumes) exist only within `spawnDist` of the player.
//
// Followers use a rope rule along the path (each camel closes the gap to the one ahead toward a
// fixed spacing), so starts ripple down the string and stops bunch it up.

import * as THREE from 'three';
import { G } from '../core/g';
import { EVACUATION_WRECK } from '../quests/aftermath';
import { requestSave } from '../rpg/save';
import { Actor, type HitInfo, type HitResult } from '../entities/actor';
import type { CreatureAction, CreatureVisual } from '../core/contracts';
import { RightOfWay } from './rightOfWay';
import { Camel, massifAt } from './camel';
import { Escort, DRAWBAR, TAIL_ROOM, yardPoint } from './escort';
import type { CaravanIntercept } from '../quests/happenings';
import { DROVER_BARKS, ROAD_CAMPS } from './data';
import { catmullRom2, clamp, clamp01, damp, hashString } from '../core/math';
import { PLAY_HALF, ROADS, TOWN, PLAYER_START, type RoadDef } from '../world/zone';

export const CARAVAN_TUNING = {
  walkSpeed: 1.5,
  accel: 0.5,
  decel: 0.7,
  /** Nose-to-nose spacing of the string (m) and how bunched it gets when stopped. */
  spacing: 3.7,
  stopBunch: 0.86,
  /** Rope rule gain (1/s) and max catch-up speed factor. */
  ropeK: 1.3,
  ropeMax: 1.6,
  laneOffset: 1.6,
  restTown: 30,
  restCamp: 16,
  restGate: 10,
  /** Turnaround this far inside the play edge. */
  turnInset: 24,
  spawnDist: 160,
  despawnDist: 190,
  /** Drovers / guards walk this far to the side of the string. */
  sideOffset: 2.4,
  humanHp: 80,
  /** Fraction of members down that loses an ambushed caravan. */
  lostFrac: 0.6,
  lostHold: 40,
  talkRange: 2.6,
  /** Path is pushed this far (m) outside massif cliff footprints. */
  massifPad: 4.5,
  /** Resample spacing of the loop path (m). */
  pathStep: 1,
  /** Boot: the Salt Road caravan's lead starts here (ahead of PLAYER_START, walking to town). */
  bootLeadZ: 190,
};

export type CaravanMemberKind = 'camel' | 'drover' | 'guard';

/** One member of a string. Positions are valid every frame, near or far. */
export interface CaravanMember {
  kind: CaravanMemberKind;
  index: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  /** False once killed / knocked down (revived at the next Lastwater rest). */
  alive: boolean;
  /** The Actor while instantiated near the player, else null. */
  actor: Actor | null;
  seed: number;
  /** Path offset (camels: own arc-length s; humans: anchored to a camel). */
  s: number;
  v: number;
  anchor: number;
  ds: number;
  lat: number;
  passing: RightOfWay;
}

interface Stop {
  s: number;
  kind: 'town' | 'camp' | 'gate';
  dur: number;
  name: string;
}

export interface CaravanDef {
  id: string;
  name: string;
  roads: [RoadDef['id'], RoadDef['id']];
  camels: number;
  drovers: number;
  guards: number;
  seed: number;
  /** Where the lead starts: near this point on the first inbound leg, or a loop fraction. */
  startNear?: { x: number; z: number };
  startFrac?: number;
  /** Story flag that must be set for this caravan to run. */
  requires?: string;
}

export const CARAVAN_DEFS: CaravanDef[] = [
  { id: 'kettle', name: 'The Kettle String', roads: ['south', 'west'], camels: 5, drovers: 2, guards: 1, seed: 11, startNear: { x: 8, z: CARAVAN_TUNING.bootLeadZ } },
  { id: 'ochre', name: 'The Ochre String', roads: ['east', 'north'], camels: 6, drovers: 2, guards: 1, seed: 23, startFrac: 0.62 },
  { id: 'imra', name: 'Imra\'s String', roads: ['south', 'east'], camels: 5, drovers: 1, guards: 1, seed: 37, startFrac: 0.27, requires: 'caravans_return' },
];

// ---------------------------------------------------------------------------------------------
// Path building
// ---------------------------------------------------------------------------------------------

interface Loop {
  x: Float32Array;
  z: Float32Array;
  n: number;
  len: number;
  stops: Stop[];
  /** s ranges of the first inbound leg (for start placement). */
  in1: [number, number];
}

function roadDense(id: string): [number, number][] {
  const r = ROADS.find((q) => q.id === id)!;
  const pts = catmullRom2(r.pts, 10);
  const lim = PLAY_HALF - CARAVAN_TUNING.turnInset;
  let i0 = 0;
  while (i0 < pts.length - 2 && (Math.abs(pts[i0][0]) > lim || Math.abs(pts[i0][1]) > lim)) i0++;
  return pts.slice(i0);
}

/** Offset a polyline to the right of travel by `off`. */
function laneOf(pts: [number, number][], off: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    out.push([pts[i][0] - dz * off, pts[i][1] + dx * off]);
  }
  return out;
}

/** Arc round the town centre from a to b (shorter way), radius interpolated. Excludes endpoints. */
function rimArc(a: [number, number], b: [number, number]): [number, number][] {
  const cx = TOWN.x, cz = TOWN.z;
  const a0 = Math.atan2(a[1] - cz, a[0] - cx);
  let a1 = Math.atan2(b[1] - cz, b[0] - cx);
  let d = a1 - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  a1 = a0 + d;
  const r0 = Math.hypot(a[0] - cx, a[1] - cz), r1 = Math.hypot(b[0] - cx, b[1] - cz);
  const n = Math.max(2, Math.ceil(Math.abs(d) / 0.16));
  const out: [number, number][] = [];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    // Swing a little wider mid-arc so the corner off the road end is gentle.
    const r = r0 + (r1 - r0) * t + Math.sin(t * Math.PI) * 4;
    const ang = a0 + d * t;
    out.push([cx + Math.cos(ang) * r, cz + Math.sin(ang) * r]);
  }
  return out;
}

/** Teardrop turn at the end of an outbound lane (keep-right lanes: ends in the inbound lane). */
function teardrop(end: [number, number], prev: [number, number]): [number, number][] {
  let ux = end[0] - prev[0], uz = end[1] - prev[1];
  const l = Math.hypot(ux, uz) || 1;
  ux /= l;
  uz /= l;
  const rx = -uz, rz = ux; // right of travel
  const L = CARAVAN_TUNING.laneOffset;
  const local: [number, number][] = [[4, 1.2], [9, 3.6], [15, 3.4], [18.5, -L], [15, -2 * L - 3.4], [9, -2 * L - 3.6], [4, -2 * L - 1.2]];
  return local.map(([u, v]) => [end[0] + ux * u + rx * v, end[1] + uz * u + rz * v] as [number, number]);
}

function chaikinClosed(pts: [number, number][], iters: number): [number, number][] {
  let p = pts;
  for (let k = 0; k < iters; k++) {
    const out: [number, number][] = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    p = out;
  }
  return p;
}

function buildLoop(def: CaravanDef): Loop {
  const T = CARAVAN_TUNING;
  const A = roadDense(def.roads[0]);
  const B = roadDense(def.roads[1]);
  const inA = laneOf(A, T.laneOffset);
  const outA = laneOf([...A].reverse(), T.laneOffset);
  const inB = laneOf(B, T.laneOffset);
  const outB = laneOf([...B].reverse(), T.laneOffset);
  // Mark where the legs start so stops can be placed after resampling.
  const marks: { at: number; kind: Stop['kind']; name: string; dur: number }[] = [];
  const ctl: [number, number][] = [];
  const push = (pts: [number, number][]) => { for (const p of pts) ctl.push(p); };
  const in1Start = 0;
  push(inA);
  marks.push({ at: ctl.length - 1, kind: 'town', name: 'Lastwater', dur: T.restTown });
  const in1End = ctl.length - 1;
  push(rimArc(inA[inA.length - 1], outB[0]));
  push(outB);
  marks.push({ at: ctl.length - 1, kind: 'gate', name: def.roads[1], dur: T.restGate });
  push(teardrop(outB[outB.length - 1], outB[outB.length - 2]));
  push(inB);
  marks.push({ at: ctl.length - 1, kind: 'town', name: 'Lastwater', dur: T.restTown });
  push(rimArc(inB[inB.length - 1], outA[0]));
  push(outA);
  marks.push({ at: ctl.length - 1, kind: 'gate', name: def.roads[0], dur: T.restGate });
  push(teardrop(outA[outA.length - 1], outA[outA.length - 2]));

  // Smooth corners (keeps dense road parts intact), then resample at a fixed step.
  // Track control-point arc positions so the marks survive smoothing approximately.
  const ctlS: number[] = [0];
  for (let i = 1; i < ctl.length; i++) ctlS.push(ctlS[i - 1] + Math.hypot(ctl[i][0] - ctl[i - 1][0], ctl[i][1] - ctl[i - 1][1]));
  const sm = chaikinClosed(ctl, 2);
  const cum: number[] = [0];
  for (let i = 1; i <= sm.length; i++) {
    const a = sm[i - 1], b = sm[i % sm.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const len = cum[sm.length];
  const n = Math.floor(len / T.pathStep);
  const X = new Float32Array(n), Z = new Float32Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * len;
    while (cum[j + 1] < s) j++;
    const a = sm[j], b = sm[(j + 1) % sm.length];
    const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    X[i] = a[0] + (b[0] - a[0]) * t;
    Z[i] = a[1] + (b[1] - a[1]) * t;
  }
  // Keep clear of cliff footprints (the Red Road brushes the Narrows mesa): push points outward,
  // then relax so the detour is smooth.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      for (let guard = 0; guard < 40; guard++) {
        const m = massifAt(X[i], Z[i], T.massifPad);
        if (!m) break;
        const dx = X[i] - m.x, dz = Z[i] - m.z;
        const l = Math.hypot(dx, dz) || 1;
        X[i] += (dx / l) * 0.5;
        Z[i] += (dz / l) * 0.5;
      }
    }
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < n; i++) {
        const a = (i - 1 + n) % n, b = (i + 1) % n;
        const nx = (X[a] + X[b] + X[i] * 2) / 4, nz = (Z[a] + Z[b] + Z[i] * 2) / 4;
        if (!massifAt(nx, nz, T.massifPad)) { X[i] = nx; Z[i] = nz; }
      }
    }
  }
  const loop: Loop = { x: X, z: Z, n, len: (n * len) / n, stops: [], in1: [0, 0] };
  const nearestS = (px: number, pz: number, s0 = 0, s1 = len): number => {
    let best = s0, bd = Infinity;
    const i0 = Math.max(0, Math.floor((s0 / len) * n)), i1 = Math.min(n - 1, Math.ceil((s1 / len) * n));
    for (let i = i0; i <= i1; i++) {
      const d = (X[i] - px) ** 2 + (Z[i] - pz) ** 2;
      if (d < bd) { bd = d; best = (i / n) * len; }
    }
    return best;
  };
  const ctlTotal = ctlS[ctlS.length - 1] + Math.hypot(ctl[0][0] - ctl[ctl.length - 1][0], ctl[0][1] - ctl[ctl.length - 1][1]);
  for (const m of marks) {
    const approx = (ctlS[m.at] / ctlTotal) * len;
    const s = nearestS(ctl[m.at][0], ctl[m.at][1], Math.max(0, approx - 40), Math.min(len, approx + 40));
    loop.stops.push({ s: Math.max(0, s - 2), kind: m.kind, dur: m.dur, name: m.name });
  }
  loop.in1 = [(ctlS[in1Start] / ctlTotal) * len, (ctlS[in1End] / ctlTotal) * len];
  // Camps on the inbound lanes of either road.
  const in2Approx = loop.stops[1].s; // after the first gate turn, inbound B runs to the second town stop
  for (const cp of ROAD_CAMPS) {
    if (cp.road !== def.roads[0] && cp.road !== def.roads[1]) continue;
    const range: [number, number] = cp.road === def.roads[0] ? loop.in1 : [in2Approx, loop.stops[2].s];
    const s = nearestS(cp.x, cp.z, range[0], range[1]);
    loop.stops.push({ s, kind: 'camp', dur: T.restCamp, name: cp.name });
  }
  loop.stops.sort((a, b) => a.s - b.s);
  return loop;
}

// ---------------------------------------------------------------------------------------------
// Members (actors near the player)
// ---------------------------------------------------------------------------------------------

/** A drover or guard walking with a caravan. Friendly, can be hit (ambushes), never truly dies. */
export class CaravanWalker extends Actor {
  kind = 'npc';
  readonly role: 'drover' | 'guard';
  body: CreatureVisual | null = null;
  caravan: Caravan;
  member: CaravanMember;
  speed = 0;
  action: CreatureAction = 'idle';
  actionT = 0;
  private flash = 0;
  private downT = -1;

  constructor(caravan: Caravan, m: CaravanMember) {
    super();
    this.caravan = caravan;
    this.member = m;
    this.role = m.kind === 'guard' ? 'guard' : 'drover';
    this.faction = 'friendly';
    this.name = this.role === 'guard' ? 'Caravan Guard' : 'Drover';
    this.hp = this.maxHp = CARAVAN_TUNING.humanHp;
    this.radius = 0.4;
    this.height = 1.8;
    if (G.visuals && typeof G.visuals.humanoid === 'function') {
      try {
        this.body = G.visuals.humanoid(this.role, m.seed);
        this.root.add(this.body.root);
      } catch (err) {
        console.warn('[caravans] visuals.humanoid failed', err);
      }
    }
  }

  protected override resolveDamage(hit: HitInfo): HitResult {
    // Only hostile hands hurt the caravan (the player's misswings do not).
    if (hit.attacker && (hit.attacker.faction === 'player' || hit.attacker.faction === 'friendly')) return { dealt: 0, killed: false };
    return { dealt: hit.amount, killed: false };
  }

  protected override onDamaged(): void {
    this.flash = 1;
    this.actionT = 0;
    this.action = 'hit';
  }

  protected override onKilled(): void {
    this.member.alive = false;
    this.downT = 0;
    this.action = 'down';
    this.actionT = 0;
  }

  revive() {
    this.alive = true;
    this.hp = this.maxHp;
    this.downT = -1;
    this.action = 'getup';
    this.actionT = 0;
  }

  update(dt: number): void {
    this.actionT += dt;
    if (this.downT >= 0) this.downT += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 4);
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0);
    const b = this.body;
    if (!b) return;
    const p = b.pose;
    p.speed = this.alive ? this.speed : 0;
    p.strafe = 0;
    let act: CreatureAction = 'idle';
    let at = 0;
    if (!this.alive) { act = 'down'; at = 1; }
    else if ((this.action === 'hit' && this.actionT < 0.3) || (this.action === 'getup' && this.actionT < 1) || (this.action === 'talk' && this.actionT < 3)) {
      act = this.action;
      at = clamp01(this.actionT / (this.action === 'hit' ? 0.3 : this.action === 'getup' ? 1 : 3));
    } else if(this.caravan.escort?.shelter && this.role==='drover') {
      act='sit'; at=this.caravan.escort.shelter;
    } else if (this.caravan.underAttack) {
      act = this.role === 'guard' ? 'alert' : 'work';
      at = this.actionT%2/2;
    } else if (this.caravan.resting && this.speed < 0.1) {
      act = this.member.index % 2 === 0 ? 'sit' : 'idle';
      at = 1;
    }
    p.action = act;
    p.actionT = at;
    const road=this.role==='drover' && this.caravan.underAttack && this.alive && act==='work' ? G.happenings?.caravan : null;
    const lead=this.member.index===this.caravan.def.camels;
    p.task=road?(lead?'lead_camel':'set_pin'):undefined;
    p.taskTime=road?(lead?road.traceAge:road.braced>0?10-road.braced:-1):undefined;
    p.buried = 0;
    p.altitude = 0;
    p.bank = 0;
    p.pitch = 0;
    p.aimYaw = 0;
    p.aimPitch = 0;
    if (this.flash > p.flash) p.flash = this.flash;
    p.telegraph = 0;
    p.dead = -1;
    p.power = 0;
    p.mounted = false;
    b.update(dt);
  }

  override dispose(): void {
    if (this.body) {
      this.root.remove(this.body.root);
      this.body.dispose();
      this.body = null;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Caravan
// ---------------------------------------------------------------------------------------------

export class Caravan {
  readonly def: CaravanDef;
  readonly id: string;
  readonly name: string;
  private readonly homeLoop: Loop;
  loop: Loop;
  /** Lead arc-length position on the loop (m) and its speed. */
  s = 0;
  v = 0;
  /** Distance travelled since boot (m), for tests / stats. */
  travelled = 0;
  laps = 0;
  /** Stopped at a rest stop (town / camp / gate), and for how much longer. */
  resting = false;
  restLeft = 0;
  restName = '';
  /** Halted by script (ambush). */
  halted = false;
  underAttack = false;
  /** Members: camels first (index 0 = lead camel), then humans. */
  readonly members: CaravanMember[] = [];
  /** True while Actors exist for this caravan (player within range). */
  instantiated = false;
  active = true;
  escort: Escort|null=null;
  private stranded: string | null = null;
  private nextStop = 0;
  private lostT = 0;
  private lostFlagged = false;
  /** Seconds until it walks on by itself (-1 = not scheduled). */
  resumeT = -1;

  constructor(def: CaravanDef) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.loop = this.homeLoop = buildLoop(def);
    const T = CARAVAN_TUNING;
    for (let i = 0; i < def.camels; i++) {
      this.members.push(member('camel', i, def.seed * 1000 + i, i, 0, 0));
    }
    // Lead drover walks ahead of the lead camel on the rope; the rest walk alongside / behind.
    let h = 0;
    const humans: [CaravanMemberKind, number, number, number][] = [];
    humans.push(['drover', 0, 2.3, 0]);
    for (let i = 1; i < def.drovers; i++) humans.push(['drover', Math.min(def.camels - 1, 2 + i), 0.4, -T.sideOffset]);
    for (let i = 0; i < def.guards; i++) humans.push(['guard', def.camels - 1, -2.8 - i * 1.6, T.sideOffset * 0.5]);
    for (const [k, anchor, ds, lat] of humans) this.members.push(member(k, def.camels + h++, def.seed * 1000 + 100 + h, anchor, ds, lat));
    this.active = !def.requires || !!G.story?.has?.(def.requires);
    // Start position.
    if (def.startNear) {
      const [s0, s1] = this.loop.in1;
      let best = s0, bd = Infinity;
      for (let s = s0; s <= s1; s += 1) {
        this.sample(s, _p);
        const d = (_p.x - def.startNear.x) ** 2 + (_p.z - def.startNear.z) ** 2;
        if (d < bd) { bd = d; best = s; }
      }
      this.s = best;
      this.v = T.walkSpeed;
    } else {
      this.s = (def.startFrac ?? 0) * this.loop.len;
      this.v = T.walkSpeed;
    }
    this.nextStop = this.findNextStop(this.s);
    this.layoutFar();
  }

  /** Lead camel position. */
  get x() { return this.members[0].x; }
  get z() { return this.members[0].z; }

  /** Attach the same actors to the rescue wagon. Align to the outgoing
   * lane as well as position, otherwise a saved team turns through itself. */
  private rejoin(w:Escort) {
    const a=w.wheel, p=yardPoint();
    let nearest=Infinity, start=0;
    for(let i=0;i<this.loop.n;i++) {
      const s=this.loop.len*i/this.loop.n;
      this.sample(s,p);
      const d=Math.hypot(p.x-a.x,p.z-a.z)+24*(1-p.tx*a.tx-p.tz*a.tz);
      if(d<nearest){ nearest=d; start=s; }
    }
    this.s=(start+DRAWBAR)%this.loop.len;
    this.nextStop=this.findNextStop(this.s+1);
  }

  takeWagon(w:Escort,route:Caravan=this) {
    this.loop=route.homeLoop;
    this.rejoin(w);
    this.escort=w;
    this.stranded=null;
    this.v=0;
    this.resting=false;
    this.resumeT=-1;
    this.underAttack=!w.run;
    this.halted=true;
    this.lostT=0;
    this.lostFlagged=false;
    this.reviveAll();
    this.layoutFar();
  }

  retireWagon(after='caravan_attack') {
    this.escort=null;
    this.loop=this.homeLoop;
    this.resume();
    this.despawn();
    this.stranded=after;
  }

  /** Stop where you are (ambush, scripts). */
  halt() {
    this.halted = true;
  }

  /** Walk on (clears the attack flag). */
  resume() {
    this.halted = false;
    this.underAttack = false;
    this.lostT = 0;
    this.lostFlagged = false;
    this.resumeT = -1;
  }

  /** Halt under attack. With `moveTo`, the caravan is first moved to the loop point nearest it. */
  ambush(moveTo?: { x: number; z: number }) {
    if (moveTo) {
      const s = this.nearestS(moveTo.x, moveTo.z);
      this.s = s;
      this.v = 0;
      this.resting = false;
      this.nextStop = this.findNextStop(s);
      this.despawn();
      this.layoutFar();
    }
    this.halted = true;
    this.underAttack = true;
    this.lostT = 0;
    this.lostFlagged = false;
  }

  nearestS(x: number, z: number): number {
    const L = this.loop;
    let best = 0, bd = Infinity;
    for (let i = 0; i < L.n; i++) {
      const d = (L.x[i] - x) ** 2 + (L.z[i] - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return (best / L.n) * L.len;
  }

  /** Path point + tangent at arc length s (wraps). */
  sample(s: number, out: { x: number; z: number; tx: number; tz: number }, smooth=false) {
    const L = this.loop;
    s = ((s % L.len) + L.len) % L.len;
    const f = (s / L.len) * L.n;
    const i = Math.floor(f) % L.n;
    const j = (i + 1) % L.n;
    const t = f - Math.floor(f);
    out.x = L.x[i] + (L.x[j] - L.x[i]) * t;
    out.z = L.z[i] + (L.z[j] - L.z[i]) * t;
    let tx = L.x[j] - L.x[i], tz = L.z[j] - L.z[i];
    // A lateral gap magnifies a discontinuous unit tangent. Interpolate
    // directions at the path knots so a bag cannot hop at a metre mark.
    if(smooth) {
      const a=(i+L.n-1)%L.n, b=(j+1)%L.n;
      tx=(1-t)*(L.x[j]-L.x[a])+t*(L.x[b]-L.x[i]);
      tz=(1-t)*(L.z[j]-L.z[a])+t*(L.z[b]-L.z[i]);
    }
    const l = Math.hypot(tx, tz) || 1;
    out.tx = tx / l;
    out.tz = tz / l;
    return out;
  }

  private findNextStop(s: number): number {
    const st = this.loop.stops;
    for (let i = 0; i < st.length; i++) if (st[i].s > s + 0.5) return i;
    return 0;
  }

  /** Arc distance from s forward to stop s (wraps). */
  private ahead(from: number, to: number): number {
    const L = this.loop.len;
    return (((to - from) % L) + L) % L;
  }

  update(dt: number, closed=false) {
    const T = CARAVAN_TUNING;
    if(closed&&!this.escort?.run){
      if(this.instantiated)this.despawn();
      return;
    }
    if(this.stranded) {
      if(G.happenings?.aftermath?.some((m:{id:string;outcome:string})=>m.id===this.stranded&&m.outcome==='lost'))return;
      // Come back from outside sight at a stop, not on top of the wreck.
      const p=G.motor?.pos;
      const stop=this.loop.stops.find(q=>{
        this.sample(q.s,_p);
        return !p||Math.hypot(_p.x-p.x,_p.z-p.z)>T.spawnDist;
      });
      if(!stop)return;
      this.s=stop.s;
      this.nextStop=this.findNextStop(this.s+1);
      this.stranded=null;
      this.reviveAll();
      this.layoutFar();
    }
    const trip=this.escort,start=this.travelled;
    if(trip){
      if(trip.run?.status==='saved' && !closed)trip.roll(6);
      if(!trip.run&&this.underAttack)trip.draw=G.happenings?.caravan?.draw??trip.draw;
      trip.step(dt);
      if(trip.released && this.halted) {
        // The team can have travelled 19 m before shelter. Starting on the
        // lane at its original call would drag it backwards after the sweep.
        this.rejoin(trip);
        this.layoutFar();
        this.resume();
      }
    }
    if (!this.active) {
      if (this.def.requires && G.story?.has?.(this.def.requires)) {
        this.active = true;
        // Come out of Lastwater.
        const town = this.loop.stops.find((q) => q.kind === 'town');
        if (town) { this.s = town.s; this.resting = true; this.restLeft = 6; this.nextStop = this.findNextStop(town.s); }
        this.layoutFar();
      } else return;
    }
    // --- lead progress (1D) ---
    if (this.resting) {
      this.v = 0;
      this.restLeft -= dt;
      if (this.restLeft <= 0 && !this.halted) {
        this.resting = false;
        this.nextStop = this.findNextStop(this.s + 1);
      }
    } else {
      const stop = this.loop.stops[this.nextStop];
      const d = stop ? this.ahead(this.s, stop.s) : Infinity;
      let target = this.halted ? 0 : T.walkSpeed;
      // Brake for the stop.
      target = Math.min(target, Math.sqrt(2 * T.decel * Math.max(0, d - 0.05)));
      if (this.v < target) this.v = Math.min(target, this.v + T.accel * dt);
      else this.v = Math.max(target, this.v - (this.halted ? T.decel * 2 : T.decel) * dt);
      const step = Math.min(this.v * dt, d);
      this.advance(step);
      if (stop && d - step < 0.06 && !this.halted) {
        this.resting = true;
        this.restLeft = stop.dur;
        this.restName = stop.name;
        this.v = 0;
        if (stop.kind === 'town') {
          this.reviveAll();
          if (trip?.released && trip.run?.status === 'saved' && !trip.run.returned) {
            trip.run.returned = true;
            G.story?.set('intercept_returned');
            requestSave();
          }
        }
      }
    }
    // --- ambush bookkeeping ---
    if (this.underAttack) this.checkLosses(dt);
    if (this.resumeT >= 0) {
      this.resumeT -= dt;
      if (this.resumeT < 0) this.resume();
    }
    if(trip) {
      this.sample(this.s-DRAWBAR,trip.wheel);
      trip.axle(dt,this.travelled-start);
      if (trip.released && trip.run?.status === 'saved' && !trip.run.returned) {
        const { x, z, tx, tz } = trip.wheel;
        trip.run.position.x = x;
        trip.run.position.z = z;
        trip.run.heading = Math.atan2(-tx, -tz);
      }
    }
    // --- members ---
    const mp = G.motor?.pos;
    const near = !!mp && this.distTo(mp.x, mp.z) < (this.instantiated ? T.despawnDist : T.spawnDist);
    if (!near && trip?.released && trip.formation===0 && (!trip.run || trip.run.returned)) {
      if(this.loop!==this.homeLoop) {this.retireWagon();return;}
      this.escort=null;
    }
    if (near && !this.instantiated) this.spawn();
    else if (!near && this.instantiated) this.despawn();
    if (this.instantiated) this.layoutNear(dt);
    else this.layoutFar();
  }

  private advance(step: number) {
    const L = this.loop.len;
    this.s += step;
    this.travelled += step;
    if (this.s >= L) {
      this.s -= L;
      this.laps++;
    }
  }

  /** Smallest distance from a point to any member (cheap: lead, middle, tail). */
  distTo(x: number, z: number): number {
    const m = this.members;
    const n = this.def.camels;
    let d = Math.hypot(m[0].x - x, m[0].z - z);
    d = Math.min(d, Math.hypot(m[n - 1].x - x, m[n - 1].z - z));
    d = Math.min(d, Math.hypot(m[n >> 1].x - x, m[n >> 1].z - z));
    return d;
  }

  /** Far: rigid spacing, no actors. */
  private layoutFar() {
    const T = CARAVAN_TUNING;
    for (let i = 0; i < this.def.camels; i++) {
      const m = this.members[i];
      m.s = this.s - i * T.spacing - (i>0&&this.escort?TAIL_ROOM:0);
      m.v = this.v;
    }
    this.placeAll(1 / 60, true);
  }

  /** Near: rope dynamics, actors follow. */
  private layoutNear(dt: number) {
    const T = CARAVAN_TUNING;
    const L = this.loop.len;
    const m0 = this.members[0];
    m0.s = this.s;
    m0.v = this.v;
    const stopped = this.v < 0.05;
    const gap0 = stopped ? T.spacing * T.stopBunch : T.spacing;
    for (let i = 1; i < this.def.camels; i++) {
      const a = this.members[i - 1], m = this.members[i];
      const gap = ((((a.s - m.s) % L) + L) % L);
      const extra=i===1&&this.escort?TAIL_ROOM:0;
      const want = clamp((gap - gap0 - extra) * T.ropeK, 0, T.walkSpeed * T.ropeMax);
      m.v = damp(m.v, want, 4, dt);
      m.s += m.v * dt;
      if (m.s >= L) m.s -= L;
      // Never overrun the camel in front.
      const g2 = ((((a.s - m.s) % L) + L) % L);
      if (g2 < T.spacing * 0.7+extra || g2 > L * 0.5) m.s = a.s - T.spacing * 0.7-extra;
    }
    this.placeAll(dt, false);
  }

  private placeAll(dt: number, far: boolean) {
    const ter = G.terrain;
    const nC = this.def.camels;
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i];
      let s: number, lat: number;
      if (m.kind === 'camel') {
        s = m.s;
        lat = 0;
      } else {
        const a = this.members[Math.min(m.anchor, nC - 1)];
        s = a.s + m.ds;
        lat = m.lat;
        // Humans drift in toward the string while resting, stand off while walking.
        if (this.resting && m.ds === 2.3) lat = 1.4;
      }
      const trip=this.escort;
      if(trip&&m.kind==='drover'){
        const lead=m.index===nC;
        const line=trip.formation;
        let offset=this.s-DRAWBAR+(lead ? 5.32 : -.48)-s;
        offset-=Math.round(offset/this.loop.len)*this.loop.len;
        s+=offset*line;
        lat+=((lead ? 1.19:-1.57)-lat)*line;
      }
      this.sample(s, _p, !trip);
      if(trip) {
        const d=s-(this.s-DRAWBAR);
        trip.align(_p,d-Math.round(d/this.loop.len)*this.loop.len);
      }
      if(far || trip || this.underAttack || !m.alive)m.passing.reset();
      else lat+=m.passing.step(_p,lat,m.kind==='camel',this.members[m.anchor].v,dt);
      const x = _p.x + -_p.tz * lat;
      const z = _p.z + _p.tx * lat;
      const y = (ter ? ter.heightAt(x, z) : 0)+(trip?.run?G.wakes?.heightAt?.(x,z)??0:0);
      const yaw = Math.atan2(-_p.tx, -_p.tz)+m.passing.turn;
      const dx = x - m.x, dz = z - m.z;
      m.speed = far ? this.v : Math.min(6, Math.hypot(dx, dz) / Math.max(dt, 1e-3));
      m.x = x;
      m.y = y;
      m.z = z;
      m.yaw = yaw;
      const act = m.actor;
      if (act) {
        if (!act.alive && m.kind === 'camel') continue;
        act.pos.set(x, y, z);
        if (m.kind === 'camel') {
          const c = act as Camel;
          c.yaw = c.moveYaw = yaw;
          c.speed = m.speed;
          const sit=!!trip&&trip.shelter>.48&&i<2;
          if(c.sitting!==sit) {
            c.sitting=sit;
            c.playAction(sit?'sit':'getup',.69);
          }
        } else {
          const w = act as CaravanWalker;
          // Face along the road when walking, toward the string when standing.
          w.yaw = this.underAttack ? yaw + (m.lat >= 0 ? -Math.PI / 2 : Math.PI / 2) : yaw;
          w.speed = m.speed;
          if(trip && m.kind==='drover') {
            const lead=i===nC;
            w.name=lead?'Salek':'Nadi';
            if(this.underAttack) {
              const age=G.happenings?.caravan?.traceAge??-1;
              const pull=age<0?0:Math.sin(Math.PI*Math.min(1,age/1.94));
              w.yaw=yaw+(lead?1.57-1.5*pull:-.96);
            }
          }
        }
      }
    }
  }

  private spawn() {
    if (this.instantiated) return;
    this.instantiated = true;
    for (const m of this.members) {
      if (!m.alive) continue;
      if (m.kind === 'camel') {
        const c = new Camel({ x: m.x, z: m.z, yaw: m.yaw, seed: m.seed, saddled: false, packs: true, role: 'caravan', name: 'Pack camel' });
        c.external = true;
        c.state = 'caravan';
        c.homeRole = 'caravan';
        c.displayName = 'pack camel';
        (c as any).caravan = this;
        (c as any).member = m;
        m.actor = c;
        G.actors?.add(c);
      } else {
        const w = new CaravanWalker(this, m);
        w.pos.set(m.x, m.y, m.z);
        w.yaw = m.yaw;
        m.actor = w;
        G.actors?.add(w);
      }
    }
  }

  private despawn() {
    if (!this.instantiated) return;
    this.instantiated = false;
    for (const m of this.members) {
      if (m.actor) {
        m.actor.remove = true;
        if (!G.actors) m.actor.dispose();
      }
      m.actor = null;
      // Out of sight, the walking wounded get back up.
      if (m.kind !== 'camel') m.alive = true;
    }
  }

  private reviveAll() {
    for (const m of this.members) {
      if (m.alive) continue;
      m.alive = true;
      if (m.actor && m.kind !== 'camel') (m.actor as CaravanWalker).revive();
      else if (m.actor && m.kind === 'camel') m.actor = null; // a fresh camel is bought; spawned on next approach
    }
  }

  private checkLosses(dt: number) {
    // Members whose actor died are down.
    let down = 0;
    for (const m of this.members) {
      if (m.actor && !m.actor.alive) m.alive = false;
      if (!m.alive) down++;
    }
    if (!this.lostFlagged && down / this.members.length >= CARAVAN_TUNING.lostFrac) {
      this.lostFlagged = true;
      G.story?.set?.('happening_caravan_lost', true);
      this.resumeT = CARAVAN_TUNING.lostHold;
    }
    this.lostT += dt;
  }

  /** Called every frame by the system with all actors already updated. */
  memberActorsDead() {
    for (const m of this.members) if (m.actor && !m.actor.alive) m.alive = false;
  }
}

function member(kind: CaravanMemberKind, index: number, seed: number, anchor: number, ds: number, lat: number): CaravanMember {
  return { kind, index, x: 0, y: 0, z: 0, yaw: 0, speed: 0, alive: true, actor: null, seed, s: 0, v: 0, anchor, ds, lat, passing:new RightOfWay() };
}

const _p = { x: 0, z: 0, tx: 0, tz: -1 };

// ---------------------------------------------------------------------------------------------
// System
// ---------------------------------------------------------------------------------------------

export class Caravans {
  readonly list: Caravan[] = [];
  readonly tuning = CARAVAN_TUNING;
  private prompt: string | null = null;
  private bark = 0;
  private company:Caravan|null=null;
  private evacuation:CaravanIntercept|null=null;
  private readonly offs: (() => void)[] = [];

  constructor() {
    for (const d of CARAVAN_DEFS) this.list.push(new Caravan(d));
    const ev = G.events;
    if (ev) {
      this.offs.push(ev.on('story:cue', (p) => {
        if (p.id === 'caravan_attacked') this.onAmbush(p.arg);
        else if (p.id === 'caravan_saved') this.onSaved(p.arg);
        else if(p.id==='caravan_grounded'||p.id==='caravan_intercept_missed'){
          this.company?.retireWagon(p.id === 'caravan_intercept_missed' ? EVACUATION_WRECK : 'caravan_attack');
          this.company=null;
        } else if(p.id==='caravan_intercept') this.followIntercept();
      }));
      this.offs.push(ev.on('world:happening', (p) => {
        if (p.id === 'caravan_attack' && p.phase !== 'start') {
          for (const c of this.list) if (c.underAttack) {
            c.underAttack=false;
            if(c.escort)c.escort.roll(4);else {c.halted=true;c.resumeT=4;}
          }
        }
      }));
    }
  }

  /** Active caravan nearest a point. */
  nearest(x: number, z: number): Caravan | null {
    let best: Caravan | null = null, bd = Infinity;
    for (const c of this.list) {
      if (!c.active) continue;
      const d = c.distTo(x, z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  private parse(arg?: string): { x: number; z: number } | null {
    if (!arg) return null;
    const [a, b] = arg.split(',').map(Number);
    return Number.isFinite(a) && Number.isFinite(b) ? { x: a, z: b } : null;
  }

  get wagon() {return this.company?.escort??null;}

  private followIntercept() {
    const run:CaravanIntercept|null=G.happenings?.intercept??null;
    if(this.evacuation===run)return;
    if(this.evacuation && this.company?.escort?.run===this.evacuation)this.company.retireWagon();
    this.evacuation=run;
    if(!run||run.status==='missed'||run.returned)return;
    // Transfer the pressured crew on a wake that interrupts a rescue. The
    // Pilgrim route supplies the lead when it is an ordinary evacuation.
    const road=this.list.find(c=>c.active&&c.def.roads.includes('north'));
    const c=this.company?.underAttack ? this.company : road;
    if(!c)return;
    if(this.company&&this.company!==c)this.company.escort=null;
    this.company=c;
    c.takeWagon(new Escort(run.position.x,run.position.z,run.heading,run),road);
  }

  /** An ambush happening started at x,z: bring the nearest caravan there and halt it. */
  onAmbush(arg?: string) {
    const p = this.parse(arg);
    if (!p) return;
    let c:Caravan|null=null, cost=Infinity;
    // Choose the closest route, not a walker who happens to be crossing
    // the player's lens on another road.
    for(const q of this.list)if(q.active) {
      const mark=q.sample(q.nearestS(p.x,p.z),_p);
      const d=Math.hypot(mark.x-p.x,mark.z-p.z)+.002*q.distTo(p.x,p.z);
      if(d<cost) {cost=d;c=q;}
    }
    if(!c)return;
    if(this.company&&this.company!==c)this.company.escort=null;
    this.company=c;
    c.takeWagon(new Escort(p.x,p.z,Math.atan2(p.x-TOWN.x,p.z-TOWN.z)));
  }

  onSaved(arg?: string) {
    const p = this.parse(arg);
    for (const c of this.list) {
      if (!c.underAttack) continue;
      if (p && c.distTo(p.x, p.z) > 60) continue;
      c.underAttack = false;
      if(c.escort)c.escort.roll(3);else c.resumeT = 3;
    }
  }

  update(dt: number) {
    if (!(dt > 0) || G.trials?.current) return;
    this.followIntercept();
    // Traffic leaves the Pilgrim Road to the evacuation crew and the
    // moving feet. A rescued string remains down until the passage clears.
    const closed=!!G.uzur?.active || !!(G.story?.has?.('sleeper_awake')&&!G.story.has('sleeper_defeated'));
    for (let i = 0; i < this.list.length; i++) this.list[i].update(dt,closed);
    this.updateTalk();
    if (!G.actors) {
      for (const c of this.list) for (const m of c.members) m.actor?.update(dt);
    }
  }

  private updateTalk() {
    const m = G.motor;
    const inp = G.input;
    if (!m) return;
    let best: CaravanWalker | null = null;
    let bd = CARAVAN_TUNING.talkRange;
    if (m.state !== 'external' && m.state !== 'dead') {
      for (const c of this.list) {
        if (!c.instantiated || c.underAttack || (c.escort?.run&&!c.escort.released)) continue;
        for (const mm of c.members) {
          const a = mm.actor;
          if (!a || mm.kind === 'camel' || !a.alive) continue;
          const d = Math.hypot(a.pos.x - m.pos.x, a.pos.z - m.pos.z);
          if (d < bd) { bd = d; best = a as CaravanWalker; }
        }
      }
    }
    const text = best ? (best.role === 'guard' ? 'Talk to the guard' : 'Talk to the drover') : null;
    if (text !== this.prompt) {
      const had = this.prompt !== null;
      this.prompt = text;
      if (text) G.events?.emit('ui:prompt', { text, action: 'interact' });
      else if (had) G.events?.emit('ui:prompt', { text: null });
    }
    if (best && inp && !G.paused && inp.pressed('interact')) {
      inp.consume('interact');
      best.action = 'talk';
      best.actionT = 0;
      best.yaw = Math.atan2(-(m.pos.x - best.pos.x), -(m.pos.z - best.pos.z));
      G.events?.emit('npc:talk', { npc: best.role === 'guard' ? 'caravan_guard' : 'caravan_drover' });
      const line = DROVER_BARKS[(this.bark++ + hashString(best.caravan.id)) % DROVER_BARKS.length];
      G.events?.emit('ui:toast', { text: `${best.role === 'guard' ? 'Guard' : 'Drover'}: ${line}`, kind: 'info' });
    }
  }

  dispose() {
    for (const f of this.offs) f();
    this.offs.length = 0;
  }
}

void THREE;
void PLAYER_START;
