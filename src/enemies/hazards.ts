// Delayed / lingering area hazards that outlive a single attack frame: death explosions, lightning
// called down on a slam, a line of static left by a dive, sound rings. Each one has already been
// telegraphed (fx:telegraph) when it is created. Ticked by the spawner.

import type { DamageKind } from '../core/events';
import { protectedRide } from './director';
import { retainContact, type ContactLease } from './tokens';
import type { Enemy } from './enemy';
import { ctx, fx } from './util';

export interface Hazard {
  shape: 'circle' | 'line' | 'ring';
  x: number;
  z: number;
  /** circle/ring: radius (ring: final radius). line: length. */
  r: number;
  /** line: width. ring: band half-width. */
  w: number;
  yaw: number;
  /** Seconds before it becomes live. */
  delay: number;
  /** Seconds it stays live after the delay (0 = one instant check). */
  life: number;
  t: number;
  src: Enemy;
  mult: number;
  kind: DamageKind;
  knockback: number;
  stagger: number;
  fxKind: string;
  hit: boolean;
  /** ring: reverses once at half life (Discord). */
  reverse?: boolean;
  /** Player can hop it (rings). */
  jumpable?: boolean;
}

const list: (Hazard & { lease: ContactLease })[] = [];

export function addHazard(h: Omit<Hazard, 't' | 'hit' | 'w' | 'yaw'> & { w?: number; yaw?: number }): void {
  if (protectedRide()) return;
  const lease = retainContact(h.src, 'ranged');
  if (!lease) return;
  list.push({ lease, w: 1, yaw: 0, ...h, t: 0, hit: false });
}

export function hazardCount(): number {
  return list.length;
}

export function clearHazards(): void {
  for (const h of list) h.lease.finish();
  list.length = 0;
}

/** Current radius of a ring hazard. */
export function ringRadius(h: Hazard): number {
  const k = h.life > 0 ? Math.min(1, (h.t - h.delay) / h.life) : 1;
  if (!h.reverse) return h.r * k;
  // Out to full, back to 30 %, then out again.
  if (k < 0.4) return h.r * (k / 0.4);
  if (k < 0.65) return h.r * (1 - 0.7 * ((k - 0.4) / 0.25));
  return h.r * (0.3 + 0.7 * ((k - 0.65) / 0.35));
}

export function updateHazards(dt: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    if (!h.lease.live || protectedRide()) {
      h.lease.finish();
      list.splice(i, 1);
      continue;
    }
    const was = h.t;
    h.t += dt;
    if (h.t < h.delay) continue;
    if (was < h.delay && h.fxKind) fx(h.fxKind, h.x, h.src.groundY + 0.2, h.z, h.shape === 'circle' ? h.r / 2 : 1, h.yaw);
    if (!h.hit && ctx.has && inside(h)) {
      if (h.src.hitPlayer(h.mult, h.kind, h.knockback, h.stagger, ctx.px - h.x, ctx.pz - h.z) || ctx.invulnerable) h.hit = true;
    }
    if (h.hit || h.t >= h.delay + h.life) {
      h.lease.finish();
      list.splice(i, 1);
    }
  }
}

function inside(h: Hazard): boolean {
  const dx = ctx.px - h.x, dz = ctx.pz - h.z;
  if (Math.abs(ctx.py - h.src.groundY) > 3) return false;
  if (h.shape === 'circle') {
    const r = h.r + ctx.pRadius;
    return dx * dx + dz * dz < r * r;
  }
  if (h.shape === 'ring') {
    if (h.jumpable && ctx.pAir > 0.6) return false;
    const d = Math.sqrt(dx * dx + dz * dz);
    return Math.abs(d - ringRadius(h)) < h.w + ctx.pRadius;
  }
  // line from (x,z) along yaw
  const fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw);
  const along = dx * fx + dz * fz;
  if (along < -ctx.pRadius || along > h.r + ctx.pRadius) return false;
  const side = Math.abs(dx * -fz + dz * fx);
  return side < h.w * 0.5 + ctx.pRadius;
}
