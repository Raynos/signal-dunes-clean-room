// Area hazards for the boss fights and Undercroft traps: delayed circles (rockfall, falling sand,
// slams), expanding rings (stomp shockwaves, sound rings: jump or dodge them) and lines. Each one
// has been telegraphed when it is created. Pooled; ticked by the owner every frame.
//
// Height rule: a hazard lives on a floor at `floorY`; only a player within `reach` metres above
// that floor is affected (someone standing on the boss's back ignores ground shockwaves).

import { G } from '../core/g';
import type { Actor } from '../entities/actor';
import type { DamageKind } from '../core/events';
import { P, fx, hurtPlayer, hurtPlayerPercent } from './util';

export type HazardShape = 'circle' | 'ring' | 'line';

export interface Hazard {
  shape: HazardShape;
  x: number;
  z: number;
  floorY: number;
  onTerrain: boolean;
  /** circle: radius. ring: final radius. line: length. */
  r: number;
  /** ring: starting radius. */
  r0: number;
  /** ring: band half-width. line: full width. */
  w: number;
  yaw: number;
  delay: number;
  /** Seconds live after the delay (0 = one instant check). Ring: time to grow r0 -> r. */
  life: number;
  t: number;
  src: Actor;
  /** Damage: fraction of max hp when `percent`, else raw enemy damage. */
  dmg: number;
  percent: boolean;
  level: number;
  kind: DamageKind;
  knockback: number;
  stagger: number;
  fxKind: string;
  fxScale: number;
  hit: boolean;
  jumpable: boolean;
  /** Ring reverses once at half life (Discord-style). */
  reverse: boolean;
  /** Vertical band above floorY that counts as "on this floor". */
  reach: number;
  active: boolean;
}

export interface HazardSpec {
  shape: HazardShape;
  x: number; z: number; floorY: number; onTerrain?: boolean;
  r: number; r0?: number; w?: number; yaw?: number;
  delay: number; life: number;
  src: Actor;
  dmg: number; percent?: boolean; level?: number;
  kind?: DamageKind; knockback?: number; stagger?: number;
  fxKind?: string; fxScale?: number;
  jumpable?: boolean; reverse?: boolean; reach?: number;
}

export class HazardField {
  readonly list: Hazard[] = [];
  private pool: Hazard[] = [];
  /** Hits dealt (tests). */
  hits = 0;

  add(s: HazardSpec): Hazard {
    const h = this.pool.pop() ?? ({} as Hazard);
    h.onTerrain=!!s.onTerrain;
    h.shape = s.shape; h.x = s.x; h.z = s.z; h.floorY = s.floorY;
    h.r = s.r; h.r0 = s.r0 ?? 0; h.w = s.w ?? 1; h.yaw = s.yaw ?? 0;
    h.delay = s.delay; h.life = s.life; h.t = 0; h.src = s.src;
    h.dmg = s.dmg; h.percent = !!s.percent; h.level = s.level ?? s.src.level;
    h.kind = s.kind ?? 'crush'; h.knockback = s.knockback ?? 0; h.stagger = s.stagger ?? 0;
    h.fxKind = s.fxKind ?? ''; h.fxScale = s.fxScale ?? 1;
    h.hit = false; h.jumpable = !!s.jumpable; h.reverse = !!s.reverse; h.reach = s.reach ?? 3.2;
    h.active = false;
    this.list.push(h);
    return h;
  }

  clear(): void {
    for (const h of this.list) this.pool.push(h);
    this.list.length = 0;
  }

  /** Current ring radius. */
  static ringR(h: Hazard): number {
    const k = h.life > 0 ? Math.min(1, Math.max(0, (h.t - h.delay) / h.life)) : 1;
    let f = k;
    if (h.reverse) f = k < 0.4 ? k / 0.4 : k < 0.65 ? 1 - 0.7 * ((k - 0.4) / 0.25) : 0.3 + 0.7 * ((k - 0.65) / 0.35);
    return h.r0 + (h.r - h.r0) * f;
  }

  update(dt: number): void {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i];
      const was = h.t;
      h.t += dt;
      if (h.t < h.delay) continue;
      if (was <= h.delay && !h.active) {
        h.active = true;
        if (h.fxKind) fx(h.fxKind, h.x, h.floorY + 0.2, h.z, h.fxScale, h.yaw);
      }
      if (!h.hit && P.has && P.alive && this.inside(h)) {
        const dx = P.x - h.x, dz = P.z - h.z;
        const l = Math.hypot(dx, dz) || 1;
        const o = { dirX: dx / l, dirZ: dz / l, knockback: h.knockback, stagger: h.stagger };
        const ok = h.percent
          ? hurtPlayerPercent(h.src, h.dmg, h.kind, h.level, o)
          : hurtPlayer(h.src, h.dmg, h.kind, o);
        // A dodge through it still "uses" the hazard for a ring band (no double tap next frame).
        if (ok) { h.hit = true; this.hits++; } else if (P.invulnerable) h.hit = true;
      }
      if (h.t >= h.delay + h.life) {
        list[i] = list[list.length - 1];
        list.length--;
        this.pool.push(h);
      }
    }
  }

  private inside(h: Hazard): boolean {
    const up = P.y - (h.onTerrain && G.terrain ? G.terrain.heightAt(P.x,P.z) : h.floorY);
    if (up < -1.5 || up > h.reach) return false;
    const dx = P.x - h.x, dz = P.z - h.z;
    if (h.shape === 'circle') {
      const r = h.r + P.radius;
      return dx * dx + dz * dz < r * r;
    }
    if (h.shape === 'ring') {
      if (h.jumpable && (!P.grounded || up > 0.7) && P.airTime > 0.05) return false;
      const d = Math.sqrt(dx * dx + dz * dz);
      return Math.abs(d - HazardField.ringR(h)) < h.w + P.radius;
    }
    const fx_ = -Math.sin(h.yaw), fz = -Math.cos(h.yaw);
    const along = dx * fx_ + dz * fz;
    if (along < -P.radius || along > h.r + P.radius) return false;
    const side = Math.abs(dx * -fz + dz * fx_);
    return side < h.w * 0.5 + P.radius;
  }
}
