// Small shared helpers for the boss fights: a seeded rng, the player snapshot, hurting the player,
// telegraphs, fx and camera requests. No per-frame allocations.

import * as THREE from 'three';
import { evaded, protectedDive } from '../combat/evade';
import { G } from '../core/g';
import type { Actor } from '../entities/actor';
import type { DamageKind } from '../core/events';
import { mulberry32, type Rng } from '../core/math';
import { rollPercentHit } from '../rpg/combatMath';

let _rng: Rng = mulberry32(0xb055);
export const rnd = (): number => _rng();
export const rndRange = (a: number, b: number): number => a + (b - a) * _rng();
export function seedBoss(seed: number): void {
  _rng = mulberry32(seed);
}

/** Yaw that faces along (dx, dz). Yaw 0 faces -z. */
export const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

/** Player snapshot for boss logic (refreshed by `snapPlayer`). */
export const P = {
  has: false,
  x: 0, y: 0, z: 0,
  vx: 0, vz: 0,
  radius: 0.4,
  height: 1.8,
  alive: true,
  grounded: true,
  invulnerable: false,
  diving: false,
  airTime: 0,
  maxHp: 100,
  defence: 0,
};

export function snapPlayer(): void {
  const m = G.motor;
  const pl = G.player as Actor | undefined;
  if (pl && pl.pos) {
    P.x = pl.pos.x; P.y = pl.pos.y; P.z = pl.pos.z;
    P.alive = pl.alive;
    P.radius = pl.radius; P.height = pl.height;
  } else if (m && m.pos) {
    P.x = m.pos.x; P.y = m.pos.y; P.z = m.pos.z;
    P.alive = m.state !== 'dead';
  } else {
    P.has = false;
    return;
  }
  P.has = true;
  // Resolve the crossing once, even when the same band is still touching
  // the courier as she resurfaces. Diving doesn't score a perfect dodge.
  P.diving = protectedDive();
  P.invulnerable = P.diving || !!m?.invulnerable;
  if (m) {
    // Boss fields tick before ActorManager updates the player's actor.
    // A jump or sidestep must be credited on the simulation frame it occurred.
    if (m.pos) { P.x = m.pos.x; P.y = m.pos.y; P.z = m.pos.z; }
    P.vx = m.vel?.x ?? 0; P.vz = m.vel?.z ?? 0;
    P.grounded = m.grounded !== false;
    P.airTime = m.airTime ?? 0;
    if (m.state === 'dead') P.alive = false;
  } else {
    P.grounded = true; P.airTime = 0;
  }
  const r = G.rpg;
  P.maxHp = Number(r?.maxHp) || (pl ? pl.maxHp : 100);
  P.defence = Number(r?.stats?.defence) || 0;
}

const _pt = new THREE.Vector3();

/** Counters for headless tests. */
export const bossStats = { playerHits: 0, playerDamage: 0, telegraphs: 0, dodged: 0 };

/**
 * Hurt the player. `amount` is raw enemy damage (the Player rolls defence against `attacker.level`)
 * unless `premitigated` (percent hits rolled here). Dodge i-frames make it miss. Returns true on hit.
 */
export function hurtPlayer(
  attacker: Actor, amount: number, kind: DamageKind,
  o: { dirX?: number; dirZ?: number; knockback?: number; stagger?: number; premitigated?: boolean } = {},
): boolean {
  if (!P.has || !P.alive || P.diving) return false;
  if (P.invulnerable) {
    if (amount>0) evaded(attacker);
    bossStats.dodged++;
    return false;
  }
  const pl = G.player as Actor | undefined;
  _pt.set(P.x, P.y + P.height * 0.6, P.z);
  if (pl) {
    const hit: any = {
      attacker, amount: Math.max(1, Math.round(amount)), kind, point: _pt.clone(),
      dirX: o.dirX, dirZ: o.dirZ, knockback: o.knockback ?? 0, stagger: o.stagger ?? 0,
    };
    if (o.premitigated) hit.premitigated = true;
    const before = pl.hp;
    const res = pl.takeDamage(hit);
    if (res.dealt <= 0) {
      if ((pl as any).iframes) bossStats.dodged++;
      return false;
    }
    bossStats.playerHits++;
    bossStats.playerDamage += Math.min(before, res.dealt);
    return true;
  }
  const r = G.rpg;
  if (r?.damage) r.damage(Math.round(amount));
  bossStats.playerHits++;
  bossStats.playerDamage += amount;
  return true;
}

/** Uzur-Tor style hit: a fraction of the player's max hp (combatMath.rollPercentHit). */
export function hurtPlayerPercent(
  attacker: Actor, frac: number, kind: DamageKind, level: number,
  o: { dirX?: number; dirZ?: number; knockback?: number; stagger?: number } = {},
): boolean {
  if (frac <= 0) return false;
  const roll = rollPercentHit(_rng, P.maxHp, frac, P.defence, level);
  return hurtPlayer(attacker, roll.amount, kind, { ...o, premitigated: true });
}

export function telegraph(
  shape: 'circle' | 'cone' | 'line', x: number, z: number, r: number, dur: number,
  yaw?: number, extra?: { arc?: number; w?: number },
): void {
  bossStats.telegraphs++;
  const ev = G.events;
  if (!ev) return;
  const p: any = { shape, x, z, r, dur, hostile: true };
  if (yaw !== undefined) p.yaw = yaw;
  if (extra?.arc !== undefined) p.arc = extra.arc;
  if (extra?.w !== undefined) p.w = extra.w;
  ev.emit('fx:telegraph', p);
}

export function fx(kind: string, x: number, y: number, z: number, scale = 1, yaw?: number): void {
  const ev = G.events;
  if (!ev) return;
  ev.emit('fx:spawn', yaw === undefined ? { kind, x, y, z, scale } : { kind, x, y, z, scale, yaw });
}

/** Camera shake that falls off with distance from the player (range in metres). */
export function shakeAt(amount: number, x: number, z: number, range: number, duration = 0.4): void {
  const ev = G.events;
  if (!ev || !P.has) return;
  const d = Math.hypot(x - P.x, z - P.z);
  if (d > range) return;
  ev.emit('camera:shake', { amount: amount * (1 - d / range), duration, x, y: P.y, z });
}

export function emitCue(id: string, arg?: string): void {
  G.events?.emit('story:cue', arg === undefined ? { id } : { id, arg });
}
