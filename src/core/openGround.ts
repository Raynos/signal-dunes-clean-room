// Open ground: may the hero stand here? (docs/SAVES.md)
//
// One rule used by everything that puts the hero somewhere: loading a save, resting, a respawn,
// the motor's safety net and the Unstuck button. A spot is open ground when its numbers are
// finite, it is inside the play area, the hero's body there overlaps no solid, there is walkable
// ground under the feet within a short drop, it is not under the terrain (outside the Undercroft)
// and not deep in the Lastwater pool. `findOpenGround` searches rings outward (to ~10 m) for the
// nearest such spot.
//
// Rapier's trimeshes and the terrain heightfield are hollow: a body wholly inside a boulder mesh
// or under the ground touches nothing. So "inside a mesh" is a ray parity test (an odd number of
// crossings of one mesh, both straight up and sideways), and "under the ground" is a height test.

import RAPIER from '@dimforge/rapier3d-compat';
import { G } from './g';
import { GROUP, groups, raycastWorld } from './physics';
import { DUNGEON, PLAY_HALF, POOL } from '../world/zone';
import { PLAYER_MOTOR_TUNING } from '../entities/playerMotorTuning';

/** The hero's capsule (the motor uses these numbers). */
export const HERO = {
  radius: 0.38,
  halfHeight: 0.51,
  /** Character-controller skin. */
  skin: 0.02,
  /** Capsule centre above the feet. */
  get feet() { return this.halfHeight + this.radius + this.skin; },
} as const;

export type SpotProblem = 'nan' | 'bounds' | 'buried' | 'solid' | 'no-ground' | 'steep' | 'water';

/** Highest the world goes / lowest the hero may be before the motor's kill floor. */
const TOP_Y = 250;
const MIN_Y = PLAYER_MOTOR_TUNING.killY + 10;
/** Walkable ground must be this close under the feet. */
const MAX_DROP = 1.2;
/** Deeper than this in the pool is not a place to put someone. */
const POOL_MAX_DEPTH = 0.6;
const STAND_NY = Math.cos((PLAYER_MOTOR_TUNING.maxWalkSlopeDeg * Math.PI) / 180);
/** Solid props only: the terrain is checked by height (it is a hollow sheet to Rapier). */
const QUERY_STATIC = groups(0xffff, GROUP.STATIC);
const _n = { x: 0, y: 1, z: 0 };
const ID_ROT = { x: 0, y: 0, z: 0, w: 1 };
let probe: RAPIER.Capsule | null = null;

/** Inside the Undercroft's volume (the one place the hero is legitimately under the terrain). */
export function inUndercroft(x: number, y: number, z: number): boolean {
  return x > DUNGEON.min.x - 2 && x < DUNGEON.max.x + 2 && z > DUNGEON.min.z - 2 && z < DUNGEON.max.z + 2 &&
    y > DUNGEON.min.y - 4 && y < DUNGEON.max.y + 6;
}

/** Inside the play area (with a margin for the soft boundary). */
export function inBounds(x: number, y: number, z: number, margin = 0.5): boolean {
  return Math.abs(x) <= PLAY_HALF + margin && Math.abs(z) <= PLAY_HALF + margin && y >= MIN_Y && y <= TOP_Y;
}

/** First solid surface straight down from (x, fromY, z) within `len` m: its y and slope, or null. */
export function groundBelow(x: number, fromY: number, z: number, len: number): { y: number; ny: number } | null {
  let h = raycastWorld(x, fromY, z, 0, -1, 0, len);
  // Rapier 0.21 heightfield bug: a vertical ray a hair below a grid line misses it (see the motor).
  if (!h.hit) h = raycastWorld(x + 0.0021, fromY, z + 0.0013, 0, -1, 0, len);
  if (!h.hit) return null;
  const y = h.y;
  let ny = Math.abs(h.ny);
  const t = G.terrain;
  if (t && Math.abs(y - t.heightAt(x, z)) < 0.35) {
    // On the terrain: the smooth analytic normal, as the motor reads it.
    t.normalAt(x, z, _n, 0.6);
    ny = _n.y;
  }
  return { y, ny };
}

/** Number of times a ray crosses each trimesh it passes through (closed meshes: odd = inside). */
function meshCrossings(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): Map<number, number> {
  const W = G.physics;
  const out = new Map<number, number>();
  let t0 = 0;
  for (let i = 0; i < 24 && t0 < len; i++) {
    const ray = new RAPIER.Ray({ x: ox + dx * t0, y: oy + dy * t0, z: oz + dz * t0 }, { x: dx, y: dy, z: dz });
    const hit = W.castRay(ray, len - t0, false, undefined, QUERY_STATIC);
    if (!hit) break;
    const c = hit.collider;
    if (c.shapeType() === RAPIER.ShapeType.TriMesh) out.set(c.handle, (out.get(c.handle) ?? 0) + 1);
    t0 += hit.timeOfImpact + 0.01;
  }
  return out;
}

/** Is a point inside a closed static mesh (a boulder, a ruin block)? Both rays must agree. */
function insideMesh(x: number, y: number, z: number): boolean {
  const up = meshCrossings(x, y, z, 0, 1, 0, 40);
  if (![...up.values()].some((n) => n % 2 === 1)) return false;
  const side = meshCrossings(x, y, z, 0.7071, 0, 0.7071, 40);
  for (const [h, n] of up) if (n % 2 === 1 && (side.get(h) ?? 0) % 2 === 1) return true;
  return false;
}

/** Does a hero body standing with its feet at (x, y, z) overlap a solid? */
export function bodyBlocked(x: number, y: number, z: number): boolean {
  const W = G.physics;
  if (!W) return false;
  // A slightly slimmer capsule, lifted clear of the floor it stands on.
  probe ??= new RAPIER.Capsule(HERO.halfHeight, HERO.radius - 0.06);
  const cy = y + HERO.radius + HERO.halfHeight + 0.12;
  let hit = false;
  W.intersectionsWithShape({ x, y: cy, z }, ID_ROT, probe, () => { hit = true; return false; }, undefined, QUERY_STATIC);
  if (hit) return true;
  return insideMesh(x, y + 0.9, z);
}

/** Why a hero with feet at (x, y, z) could not stand there, or null if it is open ground. */
export function spotProblem(x: number, y: number, z: number): SpotProblem | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return 'nan';
  if (!inBounds(x, y, z)) return 'bounds';
  const t = G.terrain;
  const th = t ? t.heightAt(x, z) : -Infinity;
  if (!inUndercroft(x, y, z) && y < th - 0.3) return 'buried';
  if (bodyBlocked(x, y, z)) return 'solid';
  const g = groundBelow(x, y + 0.5, z, 0.5 + MAX_DROP);
  if (!g) return 'no-ground';
  if (g.ny < STAND_NY) return 'steep';
  if (Math.abs(g.y - y) > 0.05 && bodyBlocked(x, g.y, z)) return 'solid';
  if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 2 && g.y < POOL.waterY - POOL_MAX_DEPTH) return 'water';
  return null;
}

export function isOpenGround(x: number, y: number, z: number): boolean {
  return spotProblem(x, y, z) === null;
}

/** The ground a hero would stand on at (x, z), looking from a little above `yRef`. */
export function groundNear(x: number, z: number, yRef: number): number | null {
  const t = G.terrain;
  const under = inUndercroft(x, yRef, z);
  const g = groundBelow(x, yRef + 2.5, z, 8);
  if (g && (under || !t || g.y >= t.heightAt(x, z) - 0.3)) return g.y;
  if (!under && t) {
    // Searching from under the ground (or over a drop): stand on the surface instead.
    const th = t.heightAt(x, z);
    const s = groundBelow(x, th + 2.5, z, 4);
    return s ? s.y : th;
  }
  return null;
}

export interface Spot { x: number; y: number; z: number }

/** Open ground on the terrain itself (not on a rock or a roof): for things placed at terrain height. */
export function onTerrain(s: Spot): boolean {
  const t = G.terrain;
  return !t || Math.abs(s.y - t.heightAt(s.x, s.z)) < 0.4;
}

/**
 * Nearest open ground to (x, y, z): the spot itself if it is open, else rings outward to `maxR`
 * metres (`minR` skips spots closer than that: an Unstuck press that should move the hero).
 * Null if nothing within reach is open.
 */
export function findOpenGround(
  x: number, y: number, z: number, maxR = 10, minR = 0, accept?: (s: Spot) => boolean,
): Spot | null {
  const ok = (sx: number, sy: number, sz: number) => isOpenGround(sx, sy, sz) && (!accept || accept({ x: sx, y: sy, z: sz }));
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const yRef = Number.isFinite(y) ? y : (G.terrain?.heightAt(x, z) ?? 0);
  if (minR <= 0) {
    const gy = groundNear(x, z, yRef);
    if (gy !== null && Math.abs(gy - yRef) < 3 && ok(x, gy, z)) return { x, y: gy + 0.02, z };
  }
  const start = Math.max(0.75, minR);
  for (let r = start; r <= maxR + 1e-6; r += r < 3 ? 0.75 : 1) {
    const n = Math.max(8, Math.ceil((2 * Math.PI * r) / 0.9));
    const a0 = r * 1.7; // stagger the rings so the spokes do not line up
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      const cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
      const gy = groundNear(cx, cz, yRef);
      if (gy === null) continue;
      if (ok(cx, gy, cz)) return { x: cx, y: gy + 0.02, z: cz };
    }
  }
  return null;
}
