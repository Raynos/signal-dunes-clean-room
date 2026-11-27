// Actor base: anything alive in the world (player, enemies, NPCs, mounts, the Singer, the boss).
// Logic lives in subclasses; visuals hang off `root`. The ActorManager owns the update loop
// and the spatial queries combat needs.

import * as THREE from 'three';
import { G } from '../core/g';
import type { ActorRef, DamageKind } from '../core/events';

export type Faction = 'player' | 'hostile' | 'neutral' | 'friendly';

export interface HitInfo {
  attacker: Actor | null;
  amount: number;
  kind: DamageKind;
  crit?: boolean;
  /** World-space impact point. */
  point?: THREE.Vector3;
  /** Horizontal push direction (unit) and strength in m/s. */
  dirX?: number;
  dirZ?: number;
  knockback?: number;
  /** Stagger strength 0..1+ (compared against the target's poise). */
  stagger?: number;
  /** Named hit zone, if the attack resolved one (e.g. 'head', 'core_chest'). */
  zone?: string;
}

export interface HitResult {
  dealt: number;
  killed: boolean;
  blocked?: boolean;
  weak?: boolean;
}

/** Extra hit volumes for big things (boss weak points, the Singer's body). Spheres in world space. */
export interface HitZone {
  id: string;
  center: THREE.Vector3;
  radius: number;
  /** Damage multiplier when this zone is hit. */
  mult: number;
  active: boolean;
}

let nextId = 1;

export abstract class Actor implements ActorRef {
  readonly id = nextId++;
  abstract kind: string;
  name = '';
  level = 1;
  faction: Faction = 'hostile';
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  /** Body cylinder for hit tests and soft separation. */
  radius = 0.45;
  height = 1.8;
  hp = 10;
  maxHp = 10;
  alive = true;
  /** Set true to have the manager remove (and dispose) this actor next frame. */
  remove = false;
  /** Can be picked as a combat / aim-assist / lock-on target. */
  targetable = true;
  /** Elite / rare / boss flags drive nameplate styling. */
  rank: 'normal' | 'rare' | 'elite' | 'boss' = 'normal';
  /** Visual root. Added to the scene by the manager. */
  readonly root = new THREE.Group();
  /** Optional precise hit zones. If non-empty, ranged hits test these as well as the body. */
  zones: HitZone[] = [];
  /** Seconds since last damaged (for nameplate fade, regen). */
  sinceHit = 99;

  /** World point to aim at (centre mass). */
  aimPoint(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z);
  }
  /** World point for the nameplate. */
  headPoint(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + this.height + 0.35, this.pos.z);
  }

  abstract update(dt: number): void;

  /** Apply a hit. Subclasses override `onDamaged` / `onKilled` for reactions. */
  takeDamage(hit: HitInfo): HitResult {
    if (!this.alive) return { dealt: 0, killed: false };
    const res = this.resolveDamage(hit);
    if (res.dealt > 0 || res.blocked) {
      this.sinceHit = 0;
      this.hp = Math.max(0, this.hp - res.dealt);
      if (this.hp <= 0) {
        this.alive = false;
        res.killed = true;
      }
      const p = hit.point ?? this.aimPoint(_tmp);
      G.events.emit('combat:hit', {
        attacker: hit.attacker, target: this, amount: res.dealt, crit: !!hit.crit, kind: hit.kind,
        x: p.x, y: p.y, z: p.z, killed: res.killed, weak: res.weak, blocked: res.blocked,
      });
      this.onDamaged(hit, res);
      if (res.killed) this.onKilled(hit);
    }
    return res;
  }

  /** Override to apply armour, weak zones, invulnerability. Default: full damage. */
  protected resolveDamage(hit: HitInfo): HitResult {
    return { dealt: hit.amount, killed: false };
  }
  protected onDamaged(_hit: HitInfo, _res: HitResult): void {}
  protected onKilled(_hit: HitInfo): void {}

  heal(amount: number) {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  /** Free GPU resources / colliders. Called by the manager on removal. */
  dispose(): void {}
}

const _tmp = new THREE.Vector3();
const _tmp2 = new THREE.Vector3();

export interface ActorRayHit {
  actor: Actor;
  t: number;
  point: THREE.Vector3;
  zone: HitZone | null;
}

export class ActorManager {
  readonly list: Actor[] = [];
  private byId = new Map<number, Actor>();

  add<T extends Actor>(a: T): T {
    this.list.push(a);
    this.byId.set(a.id, a);
    G.scene.add(a.root);
    G.events.emit('actor:spawned', { actor: a });
    return a;
  }

  get(id: number): Actor | undefined {
    return this.byId.get(id);
  }

  update(dt: number) {
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      a.sinceHit += dt;
      a.update(dt);
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      if (a.remove) {
        list.splice(i, 1);
        this.byId.delete(a.id);
        G.scene.remove(a.root);
        a.dispose();
      }
    }
  }

  /** All living actors within `r` of a point (horizontal distance, edge to edge). */
  inRadius(x: number, z: number, r: number, filter?: (a: Actor) => boolean, out: Actor[] = []): Actor[] {
    out.length = 0;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      const dx = a.pos.x - x;
      const dz = a.pos.z - z;
      const rr = r + a.radius;
      if (dx * dx + dz * dz > rr * rr) continue;
      if (filter && !filter(a)) continue;
      out.push(a);
    }
    return out;
  }

  /** Nearest living actor matching the filter, or null. */
  nearest(x: number, z: number, maxR: number, filter?: (a: Actor) => boolean): Actor | null {
    let best: Actor | null = null;
    let bestD = maxR * maxR;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      const dx = a.pos.x - x;
      const dz = a.pos.z - z;
      const d = dx * dx + dz * dz;
      if (d < bestD && (!filter || filter(a))) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  /**
   * Ray vs actor bodies (vertical capsule approximated as a cylinder with sphere caps) and their
   * hit zones. Returns the nearest hit within maxT, or null. `dir` must be normalised.
   */
  raycast(
    origin: THREE.Vector3, dir: THREE.Vector3, maxT: number, filter?: (a: Actor) => boolean, pad = 0,
  ): ActorRayHit | null {
    let best: ActorRayHit | null = null;
    let bestT = maxT;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive || !a.targetable) continue;
      if (filter && !filter(a)) continue;
      // Hit zones first (they can sit outside the body cylinder on huge actors).
      for (let z = 0; z < a.zones.length; z++) {
        const hz = a.zones[z];
        if (!hz.active) continue;
        const t = raySphere(origin, dir, hz.center, hz.radius + pad);
        if (t >= 0 && t < bestT) {
          bestT = t;
          best = best ?? { actor: a, t, point: new THREE.Vector3(), zone: null };
          best.actor = a; best.t = t; best.zone = hz;
        }
      }
      const t = rayCapsuleY(origin, dir, a.pos, a.radius + pad, a.height);
      if (t >= 0 && t < bestT) {
        bestT = t;
        best = best ?? { actor: a, t, point: new THREE.Vector3(), zone: null };
        best.actor = a; best.t = t; best.zone = null;
      }
    }
    if (best) best.point.copy(dir).multiplyScalar(best.t).add(origin);
    return best;
  }

  /**
   * Best target inside a cone from `origin` along `dir` (aim assist / lock-on / melee targeting).
   * Scores by angular closeness first, then distance.
   */
  inCone(
    origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, halfAngle: number, filter?: (a: Actor) => boolean,
  ): { actor: Actor; angle: number; dist: number } | null {
    let best: Actor | null = null;
    let bestScore = Infinity;
    let bestAngle = 0;
    let bestDist = 0;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive || !a.targetable) continue;
      if (filter && !filter(a)) continue;
      a.aimPoint(_tmp2).sub(origin);
      const d = _tmp2.length();
      if (d > maxDist + a.radius || d < 0.05) continue;
      const cos = _tmp2.dot(dir) / d;
      // Widen the cone by the target's angular size.
      const ang = Math.acos(Math.min(1, Math.max(-1, cos))) - Math.atan2(a.radius, d);
      if (ang > halfAngle) continue;
      const score = Math.max(0, ang) / halfAngle + (d / maxDist) * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = a;
        bestAngle = Math.max(0, ang);
        bestDist = d;
      }
    }
    return best ? { actor: best, angle: bestAngle, dist: bestDist } : null;
  }
}

function raySphere(o: THREE.Vector3, d: THREE.Vector3, c: THREE.Vector3, r: number): number {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  if (cc > 0 && b > 0) return -1;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t < 0 ? 0 : t;
}

/** Ray vs upright capsule standing on `foot` with total `height`. Returns t or -1. */
function rayCapsuleY(o: THREE.Vector3, d: THREE.Vector3, foot: THREE.Vector3, r: number, height: number): number {
  const y0 = foot.y + r;
  const y1 = foot.y + Math.max(r, height - r);
  // Infinite cylinder around y axis
  const ox = o.x - foot.x, oz = o.z - foot.z;
  const a = d.x * d.x + d.z * d.z;
  let best = -1;
  if (a > 1e-8) {
    const b = ox * d.x + oz * d.z;
    const c = ox * ox + oz * oz - r * r;
    const disc = b * b - a * c;
    if (disc >= 0) {
      const t = (-b - Math.sqrt(disc)) / a;
      if (t >= 0) {
        const y = o.y + d.y * t;
        if (y >= y0 && y <= y1) best = t;
      } else if (c <= 0) {
        // origin inside the cylinder
        const y = o.y;
        if (y >= y0 && y <= y1) best = 0;
      }
    }
  }
  _tmp.set(foot.x, y0, foot.z);
  let t = raySphere(o, d, _tmp, r);
  if (t >= 0 && (best < 0 || t < best)) best = t;
  _tmp.set(foot.x, y1, foot.z);
  t = raySphere(o, d, _tmp, r);
  if (t >= 0 && (best < 0 || t < best)) best = t;
  return best;
}
