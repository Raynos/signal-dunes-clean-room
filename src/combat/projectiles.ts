// Projectiles shared by the player and enemies (`G.projectiles`). Arrows, bolts, spines, glass
// shards: point masses with gravity, swept each frame against solid world geometry (Rapier ray,
// falling back to the terrain heightfield) and against the bodies of the opposing faction.
//
// Pooled: spawn() never allocates. The renderer draws each one from `fx:projectile` (initial
// state + gravity, so it can integrate on its own) until `fx:projectileEnd`.
//
// Faction rules: hostile projectiles test the player (and 'friendly' actors); player projectiles
// test 'hostile' actors. The owner is never hit. A target that is currently invulnerable
// (`iframes === true`, the player mid-dodge) is passed through: the projectile keeps flying.
//
// Damage: if `hit.amount > 0` the projectile calls target.takeDamage() with `hit` plus the impact
// point and push direction. `onHit` (optional) is called on every impact, actor or world (target
// null), after damage. The HitInfo passed to takeDamage is a reused scratch object: do not keep it.

import * as THREE from 'three';
import { evaded } from './evade';
import { G } from '../core/g';
import type { GameEvents } from '../core/events';
import { protectedRide } from '../enemies/director';
import type { ContactLease } from '../enemies/tokens';
import type { Actor, HitInfo, HitZone } from '../entities/actor';
import { raycastWorld } from '../core/physics';
import { rayZone } from './util';

export interface ProjectileSpawn {
  kind: string;
  owner: Actor | null;
  hostile: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** m/s^2 downward. Default 9.8. */
  gravity?: number;
  /** Extra radius added to target bodies (bullet magnetism / fat projectiles). Default 0.05. */
  radius?: number;
  /** Seconds before it expires in the air. Default 4. */
  life?: number;
  hit: Omit<HitInfo, 'point' | 'dirX' | 'dirZ'>;
  /** Extra bodies it passes through after the first. Default 0. */
  pierce?: number;
  lease?: ContactLease;
  onHit?: (target: Actor | null, x: number, y: number, z: number, p: ProjectileView) => void;
  /** Free slots for the owner's own bookkeeping (read back in onHit via `p`). */
  power?: number;
  flags?: number;
  tag?: string;
}

/** Read-only view of a live projectile (passed to onHit). */
export interface ProjectileView {
  readonly id: number;
  readonly kind: string;
  readonly owner: Actor | null;
  readonly hostile: boolean;
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  readonly age: number;
  /** Zone the last actor hit landed on (from ActorManager.raycast), if any. */
  readonly zone: HitZone | null;
  readonly power: number;
  readonly flags: number;
  readonly tag: string;
  /** Number of bodies hit so far. */
  readonly hits: number;
}

interface Slot extends ProjectileView {
  lease?: ContactLease;
  live: boolean;
  id: number;
  kind: string;
  owner: Actor | null;
  hostile: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  radius: number;
  life: number;
  age: number;
  zone: HitZone | null;
  pierceLeft: number;
  hits: number;
  hitIds: number[];
  power: number;
  flags: number;
  tag: string;
  onHit: ProjectileSpawn['onHit'] | null;
  hit: HitInfo;
}

export const PROJECTILE_TUNING = {
  poolSize: 160,
  defaultGravity: 9.8,
  defaultRadius: 0.05,
  defaultLife: 4,
  /** Below this y (or out of the zone) projectiles die. */
  killY: -260,
  zoneHalf: 260,
};

const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _hit: HitInfo = { attacker: null, amount: 0, kind: 'arrow' };
const _evStart: GameEvents['fx:projectile'] = { id: 0, kind: '', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, gravity: 0, hostile: false };
const _evEnd: GameEvents['fx:projectileEnd'] = { id: 0, x: 0, y: 0, z: 0, hit: 'none' };

let nextId = 1;

export class Projectiles {
  private pool: Slot[] = [];
  /** Live count (for debug / budget). */
  live = 0;
  private filterSlot: Slot | null = null;
  private readonly filter = (a: Actor): boolean => {
    const s = this.filterSlot!;
    if (a === s.owner) return false;
    if (s.hostile ? a.faction !== 'player' && a.faction !== 'friendly' : a.faction !== 'hostile') return false;
    for (let i = 0; i < s.hits; i++) if (s.hitIds[i] === a.id) return false;
    return true;
  };

  constructor() {
    for (let i = 0; i < PROJECTILE_TUNING.poolSize; i++) this.pool.push(this.makeSlot());
  }

  /** A memory takes this mark before starting. Older world shots are left alone. */
  mark(): number { return nextId; }

  clear(since = 0): void {
    for (const shot of this.pool) if (shot.live && shot.id >= since) this.end(shot, 'none');
  }

  private makeSlot(): Slot {
    return {
      live: false, id: 0, kind: '', owner: null, hostile: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      gravity: 0, radius: 0, life: 0, age: 0, zone: null, pierceLeft: 0, hits: 0, hitIds: [0, 0, 0, 0, 0, 0, 0, 0],
      power: 0, flags: 0, tag: '', onHit: null,
      hit: { attacker: null, amount: 0, kind: 'arrow' },
    };
  }

  /** Launch a projectile. Returns its id, or 0 if the pool is exhausted (the oldest is recycled first). */
  spawn(o: ProjectileSpawn): number {
    let s: Slot | null = null;
    let oldest: Slot | null = null;
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.live) { s = p; break; }
      if (!oldest || p.age > oldest.age) oldest = p;
    }
    if (!s) {
      if (!oldest) return 0;
      this.end(oldest, 'none');
      s = oldest;
    }
    s.live = true;
    s.id = nextId++;
    s.kind = o.kind;
    s.owner = o.owner;
    s.lease = o.lease;
    s.hostile = o.hostile;
    s.pos.set(o.x, o.y, o.z);
    s.vel.set(o.vx, o.vy, o.vz);
    s.gravity = o.gravity ?? PROJECTILE_TUNING.defaultGravity;
    s.radius = o.radius ?? PROJECTILE_TUNING.defaultRadius;
    s.life = o.life ?? PROJECTILE_TUNING.defaultLife;
    s.age = 0;
    s.zone = null;
    s.pierceLeft = Math.min(7, Math.max(0, o.pierce ?? 0));
    s.hits = 0;
    s.power = o.power ?? 1;
    s.flags = o.flags ?? 0;
    s.tag = o.tag ?? '';
    s.onHit = o.onHit ?? null;
    const h = s.hit;
    h.attacker = o.hit.attacker;
    h.amount = o.hit.amount;
    h.kind = o.hit.kind;
    h.crit = o.hit.crit;
    h.knockback = o.hit.knockback;
    h.stagger = o.hit.stagger;
    h.zone = o.hit.zone;
    this.live++;
    const e = _evStart;
    e.id = s.id; e.kind = s.kind; e.x = o.x; e.y = o.y; e.z = o.z;
    e.vx = o.vx; e.vy = o.vy; e.vz = o.vz; e.gravity = s.gravity; e.hostile = s.hostile;
    G.events?.emit('fx:projectile', e);
    return s.id;
  }

  /** Remove a projectile early (e.g. a shield). */
  kill(id: number): void {
    for (const s of this.pool) if (s.live && s.id === id) this.end(s, 'none');
  }

  /** Visit every live projectile (debug / threat queries for enemy AI). */
  forEach(fn: (p: ProjectileView) => void): void {
    for (const s of this.pool) if (s.live) fn(s);
  }

  update(dt: number): void {
    if (!(dt > 0) || this.live === 0) return;
    for (let i = 0; i < this.pool.length; i++) {
      const s = this.pool[i];
      if (s.live) this.step(s, dt);
    }
  }

  private step(s: Slot, dt: number) {
    if ((s.lease && !s.lease.live) || (s.hostile && protectedRide() && s.owner?.rank !== 'boss')) {
      this.end(s, 'none');
      return;
    }
    s.age += dt;
    // Semi-implicit Euler with exact gravity displacement over the step.
    const g = s.gravity;
    const dx = s.vel.x * dt;
    const dy = s.vel.y * dt - 0.5 * g * dt * dt;
    const dz = s.vel.z * dt;
    s.vel.y -= g * dt;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) {
      if (s.age > s.life) this.end(s, 'none');
      return;
    }
    _o.copy(s.pos);
    _d.set(dx / len, dy / len, dz / len);

    // World first: how far can it go?
    let worldT = len;
    let worldHit = false;
    if (G.physics) {
      try {
        const h = raycastWorld(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, len);
        if (h.hit) { worldT = h.t; worldHit = true; }
      } catch { /* physics not ready */ }
    }
    // The dune is a roof in the Undercroft. Its heightfield is above
    // the whole shot. Only the actual room solids can stop it there.
    if (!worldHit && G.terrain && !G.dungeon?.inside) {
      const ex = _o.x + dx, ey = _o.y + dy, ez = _o.z + dz;
      const gy = G.terrain.heightAt(ex, ez);
      if (ey < gy) {
        // Bisect the crossing along the segment (heightfield only; statics need Rapier).
        let lo = 0, hi = 1;
        for (let k = 0; k < 8; k++) {
          const m = (lo + hi) * 0.5;
          const x = _o.x + dx * m, y = _o.y + dy * m, z = _o.z + dz * m;
          if (y < G.terrain.heightAt(x, z)) hi = m; else lo = m;
        }
        worldT = hi * len;
        worldHit = true;
      }
    }

    // Bodies along the clear part of the segment. Pierce: keep testing past each hit.
    const actors = G.actors;
    let from = 0;
    while (actors && s.live) {
      this.filterSlot = s;
      _pt.copy(_d).multiplyScalar(from).add(_o);
      const r = actors.raycast(_pt, _d, worldT - from, this.filter, s.radius);
      this.filterSlot = null;
      if (!r) break;
      const tgt = r.actor;
      const at = from + r.t;
      if ((tgt as any).iframes === true) {
        // Dodged through: mark it so it is not tested again, keep flying.
        if (s.hits < s.hitIds.length) s.hitIds[s.hits++] = tgt.id;
        if (tgt===G.player && s.hostile && s.hit.amount>0) evaded(s.hit.attacker ?? s.owner);
        (tgt as any).onProjectileDodged?.(s);
        from = at + 0.01;
        continue;
      }
      s.pos.copy(r.point);
      s.zone = r.zone ?? (tgt.zones.length ? rayZone(tgt, _pt, _d, r.t + tgt.radius * 2 + 0.5) : null);
      if (s.hits < s.hitIds.length) s.hitIds[s.hits++] = tgt.id;
      if (s.hit.amount > 0) {
        const h = _hit;
        const sp = Math.hypot(s.vel.x, s.vel.z) || 1;
        h.attacker = s.hit.attacker; h.amount = s.hit.amount; h.kind = s.hit.kind; h.crit = s.hit.crit;
        h.knockback = s.hit.knockback; h.stagger = s.hit.stagger;
        h.zone = s.zone?.id ?? s.hit.zone;
        h.point = r.point;
        h.dirX = s.vel.x / sp; h.dirZ = s.vel.z / sp;
        try { tgt.takeDamage(h); } catch (err) { console.error('[projectiles] takeDamage threw', err); }
        h.point = undefined;
      }
      if (s.onHit) {
        try { s.onHit(tgt, r.point.x, r.point.y, r.point.z, s); } catch (err) { console.error('[projectiles] onHit threw', err); }
      }
      if (s.pierceLeft > 0) {
        s.pierceLeft--;
        from = at + 0.05;
        continue;
      }
      this.end(s, 'actor');
      return;
    }
    if (!s.live) return;

    if (worldHit) {
      s.pos.copy(_d).multiplyScalar(worldT).add(_o);
      if (s.onHit) {
        try { s.onHit(null, s.pos.x, s.pos.y, s.pos.z, s); } catch (err) { console.error('[projectiles] onHit threw', err); }
      }
      this.end(s, 'world');
      return;
    }
    s.pos.x += dx; s.pos.y += dy; s.pos.z += dz;
    const T = PROJECTILE_TUNING;
    if (s.age > s.life || s.pos.y < T.killY || Math.abs(s.pos.x) > T.zoneHalf || Math.abs(s.pos.z) > T.zoneHalf) {
      this.end(s, 'none');
    }
  }

  private end(s: Slot, hit: 'actor' | 'world' | 'none') {
    if (!s.live) return;
    s.live = false;
    this.live--;
    const e = _evEnd;
    e.id = s.id; e.x = s.pos.x; e.y = s.pos.y; e.z = s.pos.z; e.hit = hit;
    G.events?.emit('fx:projectileEnd', e);
    s.lease?.finish();
    s.lease = undefined;
    s.owner = null;
    s.onHit = null;
    s.hit.attacker = null;
  }
}
