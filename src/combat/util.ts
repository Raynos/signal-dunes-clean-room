// Small shared helpers for the combat layer: guarded feedback calls (every system they touch may
// be missing in headless tests), reusable event payloads, and duck-typed reads of optional actor
// fields that the enemy layer may or may not provide.

import { G } from '../core/g';
import { protectedRide } from '../enemies/director';
import type { GameEvents } from '../core/events';
import type { Actor, HitZone } from '../entities/actor';
import type * as THREE from 'three';
import { enemyBase } from '../world/cast';

/** Emit (guarded). */
export function emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
  G.events?.emit(type, payload);
}

// Reused fx:spawn payload. Listeners must copy what they need; never keep the object.
const _fx: GameEvents['fx:spawn'] = { kind: '', x: 0, y: 0, z: 0 };

/** One-shot effect request (no allocation). */
export function fx(
  kind: string, x: number, y: number, z: number,
  o?: { dx?: number; dy?: number; dz?: number; tx?: number; ty?: number; tz?: number; yaw?: number; scale?: number; color?: number },
): void {
  const p = _fx;
  p.kind = kind; p.x = x; p.y = y; p.z = z;
  p.dx = o?.dx; p.dy = o?.dy; p.dz = o?.dz;
  p.tx = o?.tx; p.ty = o?.ty; p.tz = o?.tz;
  p.yaw = o?.yaw; p.scale = o?.scale; p.color = o?.color;
  G.events?.emit('fx:spawn', p);
}

// Shared option bag for fx() so hot paths do not build literals.
export const fxo: { dx?: number; dy?: number; dz?: number; tx?: number; ty?: number; tz?: number; yaw?: number; scale?: number; color?: number } = {};
export function fxClear() {
  fxo.dx = fxo.dy = fxo.dz = fxo.tx = fxo.ty = fxo.tz = fxo.yaw = fxo.scale = fxo.color = undefined;
  return fxo;
}

export function shake(amount: number, duration?: number): void {
  if (amount <= 0) return;
  try { G.cam?.shake(Math.min(1, amount), duration); } catch { /* camera optional */ }
}

export function hitStop(seconds: number): void {
  if (!(seconds > 0)) return;
  try { if (typeof G.hitStop === 'function') G.hitStop(seconds); } catch { /* optional */ }
}

export function slowMo(scale: number, seconds: number): void {
  try { if (typeof G.slowMo === 'function') G.slowMo(scale, seconds); } catch { /* optional */ }
}

/**
 * Haptic pulse. The InputApi contract has no haptic yet; input.ts exports a module function, which
 * the lead can expose as `G.input.haptic` or `G.haptic`. Both are tried.
 */
export function haptic(kind: 'light' | 'medium' | 'heavy'): void {
  try {
    const inp = G.input as unknown as { haptic?: (k: string) => void } | undefined;
    if (inp && typeof inp.haptic === 'function') inp.haptic(kind);
    else if (typeof G.haptic === 'function') G.haptic(kind);
  } catch { /* optional */ }
}

// --- duck-typed actor reads --------------------------------------------------------------------

type AnyActor = Actor & Record<string, any>;

/** Archetype from the actor (field), or from its enemy id. */
export function archetypeOf(a: Actor): string {
  const x = a as AnyActor;
  if (typeof x.archetype === 'string') return x.archetype;
  if (typeof x.stats?.archetype === 'string') return x.stats.archetype;
  const id = enemyIdOf(a);
  if (id) {
    const d = enemyBase(id);
    if (d) return d.archetype;
  }
  return a.kind;
}

/** Enemy id for loot/xp (enemyId / eliteId / bossId / defId), or ''. */
export function enemyIdOf(a: Actor): string {
  const x = a as AnyActor;
  for (const k of ['enemyId', 'eliteId', 'bossId', 'defId', 'baseId']) {
    if (typeof x[k] === 'string' && x[k]) return x[k];
  }
  return '';
}

export function defenceOf(a: Actor): number {
  const x = a as AnyActor;
  if (typeof x.defence === 'number') return x.defence;
  if (typeof x.stats?.defence === 'number') return x.stats.defence;
  return 0;
}

export function isMountedRider(a: Actor): boolean {
  const x = a as AnyActor;
  return x.mounted === true || (a.kind === 'rider' && x.mounted !== false);
}

/** Bystanders sent home during a named duel must not divert an assisted
 * attack or a lock flick. Free aim, projectiles and area strikes stay physical. */
export function canFocus(a: Actor): boolean {
  // A bystander below the tow cannot steal the camera or catch a
  // stroke meant for a boss core, even if locked before the call.
  if (a.kind === 'enemy' && protectedRide()) return false;
  const rival = G.threats?.duel;
  if (!rival?.alive || rival.mode !== 'combat' || rival === a) return true;
  const pack = (a as Actor & { packId?: string }).packId;
  return !pack || pack === rival.packId;
}

/** Can the player hit this actor at all? */
export function isPlayerTarget(a: Actor, hitNeutral: boolean): boolean {
  if (!a.alive || !a.targetable) return false;
  if (a.faction === 'hostile') return true;
  return hitNeutral && a.faction === 'neutral';
}

/** Impact effect kind by what was hit. Actors may set `impactFx` to override. */
export function impactFxFor(a: Actor): string {
  const x = a as AnyActor;
  if (typeof x.impactFx === 'string') return x.impactFx;
  const id = enemyIdOf(a);
  if (id.includes('glass') || id.includes('prism')) return 'glass_shards';
  if (id.includes('golem') || id.includes('torspawn') || id.includes('heartstone') || id.includes('warden') || id === 'sleeper') return 'stone_chips';
  if (id.includes('echo') || id.includes('discord') || id === 'cantor') return 'signal';
  switch (archetypeOf(a)) {
    case 'crawler': return 'chitin';
    case 'brute': return 'stone_chips';
    case 'caster': return 'signal';
    default: return 'blood';
  }
}

/** Light enough to be yanked to the player by the whip. */
export function isYankable(a: Actor, yanks: readonly string[]): boolean {
  const x = a as AnyActor;
  if (typeof x.whipYankable === 'boolean') return x.whipYankable;
  if (a.rank === 'boss' || a.rank === 'elite') return false;
  return yanks.includes(archetypeOf(a));
}

/**
 * First active hit zone of `a` that the ray passes through within maxT (zones inside the body
 * capsule never win ActorManager.raycast's nearest-hit test, so ranged hits re-check here).
 */
export function rayZone(a: Actor, o: THREE.Vector3, d: THREE.Vector3, maxT: number): HitZone | null {
  let best: HitZone | null = null;
  let bestT = maxT;
  for (let i = 0; i < a.zones.length; i++) {
    const z = a.zones[i];
    if (!z.active) continue;
    const ox = o.x - z.center.x, oy = o.y - z.center.y, oz = o.z - z.center.z;
    const b = ox * d.x + oy * d.y + oz * d.z;
    const c = ox * ox + oy * oy + oz * oz - z.radius * z.radius;
    const disc = b * b - c;
    if (disc < 0) continue;
    const t = -b - Math.sqrt(disc);
    if (t < -z.radius * 2 || t > bestT) continue;
    bestT = t;
    best = z;
  }
  return best;
}
