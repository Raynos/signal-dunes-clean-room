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
  /** Discord draws back after the first 40 percent, then expands at 65 percent. */
  reverse?: boolean;
  /** Ray-grounded actors include the chamber and the stair. Capture the floor before the caster moves. */
  floor?: number;
  /** Player can hop the low front. */
  jumpable?: boolean;
}

const list: (Hazard & { lease: ContactLease })[] = [];

export function addHazard(h: Omit<Hazard, 't' | 'hit' | 'w' | 'yaw'> & { w?: number; yaw?: number }): Hazard | undefined {
  if (protectedRide()) return;
  const lease = retainContact(h.src, 'ranged');
  if (!lease) return;
  const floor = h.src.groundMode === 'ray' ? h.src.groundY : undefined;
  const entry = { lease, floor, w: 1, yaw: 0, ...h, t: 0, hit: false };
  list.push(entry);
  return entry;
}

export function hazardCount(): number {
  return list.length;
}

export function clearHazards(): void {
  for (const h of list) h.lease.finish();
  list.length = 0;
}

export const hazards: readonly Readonly<Hazard & { lease: ContactLease }>[] = list;

export function hazardGround(h: Hazard, x:number, z:number): number {
  return h.floor ?? h.src.surf(x,z);
}

/** Current radius of a ring hazard. */
export function ringRadius(h: Hazard): number {
  const k = h.life > 0 ? Math.max(0,Math.min(1, (h.t - h.delay) / h.life)) : 1;
  if (!h.reverse) return h.r * k;
  // Out to full, back to 30 %, then out again.
  if (k < 0.4) return h.r * (k / 0.4);
  if (k < 0.65) return h.r * (1 - 0.7 * ((k - 0.4) / 0.25));
  return h.r * (0.3 + 0.7 * ((k - 0.65) / 0.35));
}

export function updateHazards(dt: number): void {
  if (!(dt>0)) return;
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
    if (was === 0 || was < h.delay) {
      if (h.fxKind) fx(h.fxKind, h.x, hazardGround(h,h.x,h.z)+0.2, h.z, h.shape === 'circle' ? h.r / 2 : 1, h.yaw);
    }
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
  const air = ctx.py - hazardGround(h,ctx.px,ctx.pz);
  if (Math.abs(air) > 3 || (h.jumpable && air > .6)) return false;
  if (h.shape === 'circle') {
    const r = h.r + ctx.pRadius;
    return dx * dx + dz * dz < r * r;
  }
  if (h.shape === 'ring') {
    const d = Math.sqrt(dx * dx + dz * dz);
    return Math.abs(d - ringRadius(h)) < h.w + ctx.pRadius;
  }
  // line from (x,z) along yaw
  const fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw);
  const along = dx * fx + dz * fz;
  if (h.r <= 0 || along < -ctx.pRadius || along > h.r + ctx.pRadius) return false;
  const side = Math.abs(dx * -fz + dz * fx);
  return side < h.w * 0.5 + ctx.pRadius;
}
