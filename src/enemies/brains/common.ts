// Helpers shared by the archetype brains.

import { MARROW_HOLD } from '../director';
import { POI } from '../../world/zone';
import { G } from '../../core/g';
import type { AttackDef, Enemy } from '../enemy';
import { releaseToken, tryToken, type TokenKind } from '../tokens';
import { ctx, rnd } from '../util';

// This only changes the endpoint at commitment. The same committed line is
// shown and then flown or run. Back out of the lane or cut inside the ring.
export function leadMarrowCircuit(e: Enemy, delay: number, speed: number): boolean {
  if (e.tag !== MARROW_HOLD) return false;
  const { x, z } = POI.spire_wormgrave;
  const dx = ctx.px - x, dz = ctx.pz - z;
  const r = Math.hypot(dx, dz);
  if (r < 8 || r > 25) return false;
  const omega = (dx * ctx.pvz - dz * ctx.pvx) / (r * r);
  if (Math.abs(omega) * r < 4) return false;
  let t = delay + e.tdist / speed;
  for (let i = 0; i < 4; i++) {
    const a = Math.max(-1.35, Math.min(1.35, omega * t));
    const c = Math.cos(a), s = Math.sin(a);
    e.atkX = x + c * dx - s * dz;
    e.atkZ = z + s * dx + c * dz;
    t = delay + Math.hypot(e.atkX - e.pos.x, e.atkZ - e.pos.z) / speed;
  }
  return true;
}

/** AttackDef with sensible defaults. */
export function attack(p: Partial<AttackDef> & Pick<AttackDef, 'id' | 'windup' | 'active' | 'recover'>): AttackDef {
  return {
    token: 'melee', range: 1.2, arc: 1.6, mult: 1, kind: 'slash', knockback: 3, pStagger: 0.4, ...p,
  };
}

/**
 * Turn taking: grab an attack token, then close to `range`. Returns 'ready' when in range with a
 * token in hand, 'closing' while approaching, 'wait' when the budget is full / on cooldown.
 * A holder that cannot close the gap in `patience` seconds gives the token back.
 */
export function engage(e: Enemy, kind: TokenKind, range: number, speed: number, dt: number, patience = 3.5): 'wait' | 'closing' | 'ready' {
  // On the Marrow ring, cut across the courier's lane rather than chasing
  // their heels. No reservation at long range. A reversal or a turn through
  // the lantern stair beats the lead, and the final attack still has to aim.
  if (e.tag === MARROW_HOLD && kind === 'melee' && e.tdist > range + 2.2) {
    if (e.token) releaseToken(e, 0.15);
    const { x, z } = POI.spire_wormgrave;
    const dx = ctx.px - x, dz = ctx.pz - z;
    const turn = (dx * ctx.pvz - dz * ctx.pvx) / Math.max(100, dx * dx + dz * dz);
    const a = Math.max(-1.35, Math.min(1.35, turn * Math.min(2.2, e.tdist / speed)));
    const c = Math.cos(a), s = Math.sin(a);
    e.moveTo(x + c * dx - s * dz, z + s * dx + c * dz, speed, 0.4);
    return 'closing';
  }
  if (!e.token) {
    if (e.cooldown > 0 || e.tokenCool > 0) return 'wait';
    if (!tryToken(e, kind)) return 'wait';
    e.bs.engageT = 0;
  }
  e.bs.engageT = (e.bs.engageT ?? 0) + dt;
  if (e.bs.engageT > patience) {
    releaseToken(e, 1.2);
    return 'wait';
  }
  if (e.tdist <= range) {
    e.facePlayer(8);
    return 'ready';
  }
  e.moveTo(ctx.px, ctx.pz, speed, 0.4);
  return 'closing';
}

/** Release a token held for an approach that is being abandoned. */
export function disengage(e: Enemy, cool = 0.8): void {
  if (e.token && !e.atk) releaseToken(e, cool);
}

/** Reach (centre to centre) for a melee AttackDef. */
export function reachOf(e: Enemy, a: AttackDef): number {
  return a.range + e.radius + ctx.pRadius - 0.15;
}

/** Per-enemy fixed angle offset so packs spread round the player. */
export function slotAngle(e: Enemy, n = 5): number {
  return ((e.id * 2.399) % (Math.PI * 2)) + (e.id % n) * 0.1;
}

export function looseSand(x: number, z: number): boolean {
  return G.terrain ? G.terrain.isLooseSand(x, z) : true;
}

/** Point `d` metres from the player on the side facing `fromYaw`-ish, jittered. */
export function flankPoint(e: Enemy, d: number, out: { x: number; z: number }): void {
  const a = Math.atan2(e.pos.x - ctx.px, e.pos.z - ctx.pz) + (rnd() - 0.5) * 1.6;
  out.x = ctx.px + Math.sin(a) * d;
  out.z = ctx.pz + Math.cos(a) * d;
}

/** Spawn helper for tricks (calls for help, splits): goes through the spawner when present. */
export function spawnNear(id: string, count: number, x: number, z: number, r: number, from: Enemy, scale?: number): void {
  const sp = G.spawner;
  if (!sp || typeof sp.spawnGroup !== 'function') return;
  sp.spawnGroup(id, count, x, z, r, { level: from.level, tag: from.tag, aggro: true, packId: from.packId, scale, summoned: true });
}
