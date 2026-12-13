// Enemy projectiles. Uses G.projectiles (combat/projectiles.ts) when present; otherwise a tiny
// built-in integrator so shooters still work headless or before combat boots.

import * as THREE from 'three';
import { evaded } from '../combat/evade';
import { G } from '../core/g';
import type { DamageKind } from '../core/events';
import { raycastWorld } from '../core/physics';
import { protectedRide } from './director';
import { retainContact, type ContactLease } from './tokens';
import type { Enemy } from './enemy';
import { ctx } from './util';

export interface ShotOpts {
  kind: string;
  speed: number;
  gravity: number;
  mult: number;
  dmgKind: DamageKind;
  knockback?: number;
  stagger?: number;
  radius?: number;
  life?: number;
}

interface LocalShot {
  id: number;
  src: Enemy;
  passed: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  g: number;
  life: number;
  radius: number;
  o: ShotOpts;
  lease: ContactLease;
}

const local: LocalShot[] = [];
let nextLocalId = 900000;
/** Shots fired / landed on the player (tests). */
export const shotStats = { fired: 0, landed: 0 };

/**
 * Fire from (sx, sy, sz) at a world point. With gravity the launch angle is solved for the
 * flatter arc; out of range falls back to a 45 degree lob. Returns the launch velocity in `out`.
 */
export function fireAt(e: Enemy, sx: number, sy: number, sz: number, tx: number, ty: number, tz: number, o: ShotOpts): void {
  const dx = tx - sx, dy = ty - sy, dz = tz - sz;
  const dh = Math.hypot(dx, dz) || 0.001;
  let vx: number, vy: number, vz: number;
  if (o.gravity > 0) {
    const v = o.speed, g = o.gravity;
    const disc = v ** 4 - g * (g * dh * dh + 2 * dy * v * v);
    const ang = disc >= 0 ? Math.atan2(v * v - Math.sqrt(disc), g * dh) : Math.PI / 4;
    vy = Math.sin(ang) * v;
    const vh = Math.cos(ang) * v;
    vx = (dx / dh) * vh;
    vz = (dz / dh) * vh;
  } else {
    const d = Math.hypot(dh, dy);
    vx = (dx / d) * o.speed;
    vy = (dy / d) * o.speed;
    vz = (dz / d) * o.speed;
  }
  if (protectedRide()) return;
  const lease = retainContact(e, 'ranged');
  if (!lease) return;
  shotStats.fired++;
  const amount = Math.max(1, Math.round(e.stats.damage * o.mult * e.dmgMult));
  const pj = G.projectiles;
  if (pj && typeof pj.spawn === 'function') {
    const id = pj.spawn({
      lease,
      kind: o.kind, owner: e, hostile: true, x: sx, y: sy, z: sz, vx, vy, vz, gravity: o.gravity,
      radius: o.radius ?? 0.12, life: o.life ?? 3,
      hit: { attacker: e, amount, kind: o.dmgKind, knockback: o.knockback ?? 2, stagger: o.stagger ?? 0.4 },
      onHit: (target: any) => {
        if (target && target.faction === 'player') shotStats.landed++;
      },
    });
    if (id === 0) lease.finish();
    return;
  }
  const id = nextLocalId++;
  local.push({ id, passed: false, lease, src: e, x: sx, y: sy, z: sz, vx, vy, vz, g: o.gravity, life: o.life ?? 3, radius: o.radius ?? 0.12, o });
  G.events?.emit('fx:projectile', { id, kind: o.kind, x: sx, y: sy, z: sz, vx, vy, vz, gravity: o.gravity, hostile: true });
}

const _a = new THREE.Vector3();

/** Fallback integrator (only used when G.projectiles is missing). */
export function updateLocalShots(dt: number): void {
  for (let i = local.length - 1; i >= 0; i--) {
    const s = local[i];
    if (!s.lease.live || protectedRide()) {
      s.lease.finish();
      G.events?.emit('fx:projectileEnd', { id: s.id, x: s.x, y: s.y, z: s.z, hit: 'none' });
      local.splice(i, 1);
      continue;
    }
    s.life -= dt;
    const ox = s.x, oy = s.y, oz = s.z;
    s.vy -= s.g * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    let end: 'actor' | 'world' | 'none' | null = null;
    // Player: segment vs vertical capsule (sampled).
    if (ctx.has && !ctx.dead && !s.passed) {
      for (let k = 1; k <= 4 && !end; k++) {
        const t = k / 4;
        const x = ox + (s.x - ox) * t, y = oy + (s.y - oy) * t, z = oz + (s.z - oz) * t;
        const dx = x - ctx.px, dz = z - ctx.pz;
        const r = ctx.pRadius + s.radius;
        if (dx * dx + dz * dz < r * r && y > ctx.py - 0.1 && y < ctx.py + ctx.pHeight + 0.1) {
          if (ctx.invulnerable) {
            s.passed = true;
            if (s.o.mult>0) evaded(s.src);
            break; // A through shot remains live, with the player behind it.
          }
          const o = s.o;
          if (s.src.hitPlayer(o.mult, o.dmgKind, o.knockback ?? 2, o.stagger ?? 0.4, s.vx, s.vz)) shotStats.landed++;
          end = 'actor';
        }
      }
    }
    if (!end && G.physics) {
      const dx = s.x - ox, dy = s.y - oy, dz = s.z - oz;
      const l = Math.hypot(dx, dy, dz);
      if (l > 1e-5) {
        const h = raycastWorld(ox, oy, oz, dx / l, dy / l, dz / l, l);
        if (h.hit) end = 'world';
      }
    } else if (!end && G.terrain && s.y < G.terrain.heightAt(s.x, s.z)) end = 'world';
    if (!end && s.life <= 0) end = 'none';
    if (end) {
      s.lease.finish();
      _a.set(s.x, s.y, s.z);
      G.events?.emit('fx:projectileEnd', { id: s.id, x: s.x, y: s.y, z: s.z, hit: end });
      local.splice(i, 1);
    }
  }
}

export function localShotCount(): number {
  return local.length;
}
