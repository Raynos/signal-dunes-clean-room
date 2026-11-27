// Helpers shared by the archetype brains.

import { G } from '../../core/g';
import type { AttackDef, Enemy } from '../enemy';
import { releaseToken, tryToken, type TokenKind } from '../tokens';
import { ctx, rnd } from '../util';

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
