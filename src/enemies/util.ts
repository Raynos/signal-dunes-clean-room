// Shared helpers for the enemy layer: a per-frame snapshot of the player, a seeded rng, world
// constraints (town, massifs, the Sleeper, the storm wall) and fx requests. No Enemy import here
// so brains can use it without import cycles.

import { G } from '../core/g';
import { wakeWarning } from '../combat/wakeFootprint';
import type { Wake } from '../combat/wakes';
import type { GameEvents } from '../core/events';
import type { GatePass } from '../combat/gatePass';
import type { Actor } from '../entities/actor';
import type { Enemy } from './enemy';
import { mulberry32, type Rng } from '../core/math';
import { massifD } from '../world/height';
import { waterLevel } from '../world/waterLevel';
import { MASSIFS, PLAY_HALF, SLEEPER, TOWN, type MassifDef } from '../world/zone';

// ---------------------------------------------------------------------------------------------
// Rng (seedable for headless tests)
// ---------------------------------------------------------------------------------------------

let _rng: Rng = mulberry32(0x5d1e5);
export const rnd = (): number => _rng();
export const rndRange = (a: number, b: number): number => a + (b - a) * _rng();
export function seedEnemies(seed: number): void {
  _rng = mulberry32(seed);
}

/** Every live Enemy (for separation, packs, the spawner). Maintained by Enemy itself. */
export const enemies: Enemy[] = [];

// ---------------------------------------------------------------------------------------------
// Player snapshot, refreshed once per frame by whoever asks first
// ---------------------------------------------------------------------------------------------

export const ctx = {
  frame: -999,
  player: null as Actor | null,
  has: false,
  px: 0, py: 0, pz: 0,
  pvx: 0, pvz: 0,
  pRadius: 0.45,
  pHeight: 1.8,
  /** Player feet height above the terrain (jumping over rings). */
  pAir: 0,
  yaw: 0,
  invulnerable: false,
  sprinting: false,
  dead: false,
  inTown: false,
  /** Player is winding up / swinging a melee attack (raiders block). */
  attacking: false,
  /** Player stance is ranged (aiming). */
  ranged: false,
};

let fallbackT = 0;
let fallback: Actor | null = null;

export function refreshCtx(): void {
  const f = G.time?.frame ?? 0;
  if (f === ctx.frame) return;
  ctx.frame = f;
  let p: Actor | null = (G.player as Actor | undefined) ?? null;
  if (!p || !p.pos) {
    if (--fallbackT <= 0 || (fallback && fallback.remove)) {
      fallbackT = 30;
      fallback = null;
      const list = G.actors?.list as Actor[] | undefined;
      if (list) for (const a of list) if (a.faction === 'player' && a.alive) { fallback = a; break; }
    }
    p = fallback;
  }
  ctx.player = p;
  const m = G.motor;
  if (p) {
    ctx.px = p.pos.x; ctx.py = p.pos.y; ctx.pz = p.pos.z;
    ctx.pvx = p.vel.x; ctx.pvz = p.vel.z;
    ctx.pRadius = p.radius; ctx.pHeight = p.height;
    ctx.yaw = p.yaw;
    ctx.has = true;
    ctx.dead = !p.alive;
  } else if (m && m.pos) {
    ctx.px = m.pos.x; ctx.py = m.pos.y; ctx.pz = m.pos.z;
    ctx.pvx = m.vel?.x ?? 0; ctx.pvz = m.vel?.z ?? 0;
    ctx.yaw = m.yaw ?? 0;
    ctx.has = true;
    ctx.dead = m.state === 'dead';
  } else {
    ctx.has = false;
  }
  if (m) {
    ctx.invulnerable = !!m.invulnerable;
    ctx.sprinting = !!m.sprinting;
    // ActorManager runs later. Use the motor's *current* sweep, not last frame's mirror.
    if (m.pos) {
      ctx.px = m.pos.x; ctx.py = m.pos.y; ctx.pz = m.pos.z;
      ctx.pvx = m.vel?.x ?? 0; ctx.pvz = m.vel?.z ?? 0;
      ctx.yaw = m.yaw;
    }
    if (m.state === 'dead') ctx.dead = true;
  } else {
    ctx.invulnerable = !!(p as any)?.invulnerable;
    ctx.sprinting = false;
  }
  const t = G.terrain;
  ctx.pAir = t ? ctx.py - t.heightAt(ctx.px, ctx.pz) : 0;
  const dx = ctx.px - TOWN.x, dz = ctx.pz - TOWN.z;
  ctx.inTown = dx * dx + dz * dz < (TOWN.r + 2) * (TOWN.r + 2);
  const ph = G.combat?.action?.phase;
  ctx.attacking = ph === 'windup' || ph === 'active';
  ctx.ranged = G.combat?.stance === 'ranged';
}

// ---------------------------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------------------------

/** Yaw that faces along (dx, dz). Yaw 0 faces -z. */
export const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

/** Safe radius around the town centre that enemies never enter. */
export const TOWN_KEEP_OUT = TOWN.r + 4;
/** The Sleeper's body: ground enemies keep out. */
export const SLEEPER_KEEP_OUT = 50;

const MASSIF_BOUND = MASSIFS.map((m) => Math.max(m.rx, m.rz) * 1.35);

/** Index of the massif whose footprint contains (x, z) (normalised distance < `d`), or -1. */
export function massifAt(x: number, z: number, d = 1.06): number {
  for (let i = 0; i < MASSIFS.length; i++) {
    const m = MASSIFS[i];
    const dx = x - m.x, dz = z - m.z;
    const b = MASSIF_BOUND[i] * d;
    if (dx * dx + dz * dz > b * b) continue;
    if (massifD(m, x, z) < d) return i;
  }
  return -1;
}

/**
 * Index of a massif whose rim is within `margin` metres, else -1. The cliff mesh stands a few
 * metres outside the rim and its rubble skirt a few more: a ground walker closer than ~6 m is
 * inside rock.
 */
export function massifNear(x: number, z: number, margin: number): number {
  for (let i = 0; i < MASSIFS.length; i++) {
    const m = MASSIFS[i];
    const d = 1 + margin / Math.min(m.rx, m.rz);
    const dx = x - m.x, dz = z - m.z;
    const b = MASSIF_BOUND[i] * d;
    if (dx * dx + dz * dz > b * b) continue;
    if (massifD(m, x, z) < d) return i;
  }
  return -1;
}

export function massifIndex(m: MassifDef): number {
  return MASSIFS.indexOf(m);
}

export function inTownKeepOut(x: number, z: number, pad = 0): boolean {
  const dx = x - TOWN.x, dz = z - TOWN.z;
  const r = TOWN_KEEP_OUT + pad;
  return dx * dx + dz * dz < r * r;
}

export function inSleeper(x: number, z: number, pad = 0): boolean {
  const dx = x - SLEEPER.x, dz = z - SLEEPER.z;
  const r = SLEEPER_KEEP_OUT + pad;
  const d2=dx*dx+dz*dz;
  if(d2<r*r)return true;
  if(!G.ridge?.solid || d2>71*71)return false;
  const scale = 1 - Math.max(0,pad)/Math.sqrt(d2);
  const sx = SLEEPER.x+dx*scale, sz = SLEEPER.z+dz*scale;
  return G.ridge.surface(sx,sz)>G.terrain.heightAt(sx,sz)-.5;
}

export function inBounds(x: number, z: number, pad = 2): boolean {
  return Math.abs(x) < PLAY_HALF - pad && Math.abs(z) < PLAY_HALF - pad;
}

/** Both pools. Keep the edge of a grounded creature's foot out of the water. */
export function inWater(x: number, z: number): boolean {
  const y = waterLevel(x,z,G.terrain);
  return Number.isFinite(y) && (G.terrain?.heightAt(x, z) ?? 0) < y + 0.2;
}

/**
 * Is (x, z) a legal place for a world spawn? Ground units: not in a massif, town, the Sleeper,
 * water, outside the play square, or on a cliff-steep slope.
 */
export function validSpawn(x: number, z: number, opts?: { flyer?: boolean; sand?: boolean; slope?: number }): boolean {
  if (!inBounds(x, z, 6)) return false;
  if (inTownKeepOut(x, z, 6)) return false;
  if (inSleeper(x, z, 4)) return false;
  if (massifNear(x, z, 9) >= 0) return false;
  if (inWater(x, z)) return false;
  const t = G.terrain;
  if (!t) return true;
  if (!opts?.flyer && t.slopeAt(x, z) > (opts?.slope ?? 0.62)) return false;
  if (opts?.sand && !t.isLooseSand(x, z)) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Fx requests (the render side draws them)
// ---------------------------------------------------------------------------------------------

export function fx(kind: string, x: number, y: number, z: number, scale = 1, yaw?: number): void {
  if (!G.events) return;
  G.events.emit('fx:spawn', yaw === undefined ? { kind, x, y, z, scale } : { kind, x, y, z, scale, yaw });
}

export function fxDir(kind: string, x: number, y: number, z: number, dx: number, dy: number, dz: number, scale = 1): void {
  if (!G.events) return;
  G.events.emit('fx:spawn', { kind, x, y, z, dx, dy, dz, scale });
}

export function fxBeam(kind: string, x: number, y: number, z: number, tx: number, ty: number, tz: number,
  conductor?: GameEvents['fx:spawn']['conductor']): void {
  if (!G.events) return;
  G.events.emit('fx:spawn', { kind, x, y, z, tx, ty, tz, conductor });
}

/** Counters for tests / the debug overlay. */
export const fxStats = { telegraphs: 0, byShape: { circle: 0, cone: 0, line: 0 } as Record<string, number> };

/** One committed shell or fin. The fan of sand left behind is wider
 * than the cut. The mark shows where the moving edge can touch a foot. */
export function warnCut(wake: Wake | null, time: number) {
  if (!wake || wake.length < 0.6) return;
  const { x, z, yaw } = wake.cut;
  const mark = wakeWarning(x, z, yaw, wake.length, wake.frontWidth);
  telegraph('line', mark.x, mark.z, mark.length, time, yaw, { w: mark.width, wake: wake.id });
}

export function telegraph(
  shape: 'circle' | 'cone' | 'line', x: number, z: number, r: number, dur: number,
  yaw?: number, extra?: { arc?: number; w?: number; wake?: number; pass?: GatePass; sound?: GameEvents['fx:telegraph']['sound'] },
): void {
  fxStats.telegraphs++;
  fxStats.byShape[shape]++;
  if (!G.events) return;
  G.events.emit('fx:telegraph', {
    shape, x, z, r, dur, hostile: true,
    ...(yaw !== undefined ? { yaw } : {}),
    ...(extra?.arc !== undefined ? { arc: extra.arc } : {}),
    ...(extra?.w !== undefined ? { w: extra.w } : {}),
    ...(extra?.wake ? { wake: extra.wake } : {}),
    ...(extra?.pass ? { pass: extra.pass } : {}),
    ...(extra?.sound ? { sound: extra.sound } : {}),
  });
}

export function shake(amount: number, x: number, y: number, z: number, duration = 0.3): void {
  if (!G.events) return;
  const dx = x - ctx.px, dz = z - ctx.pz;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d > 30) return;
  G.events.emit('camera:shake', { amount: amount * (1 - d / 30), duration, x, y, z });
}
