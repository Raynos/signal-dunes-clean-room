// Ground loot (`G.pickups`). Items pop out in a little arc, bounce and settle on the ground, then
// fly to the player when they come within the magnet radius and are collected on touch through
// G.rpg.addItem (gold through addGold). A full bag leaves the item on the ground (one toast, then
// it waits until there is room). The lead draws `list`.

import * as THREE from 'three';
import { G } from '../core/g';
import { ITEMS } from '../rpg/items';
import { mulberry32 } from '../core/math';
import { raycastWorld } from '../core/physics';
import { emit, fx } from './util';

export const PICKUP_TUNING = {
  /** Pop: upward speed range and outward speed range (m/s). */
  popUp: [3.2, 5.2] as [number, number],
  popOut: [1.2, 3.0] as [number, number],
  gravity: 20,
  bounce: 0.3,
  /** Resting height of the item's centre above the ground. */
  rest: 0.25,
  /** No magnet for this long after dropping (so the pop reads). */
  magnetDelay: 0.5,
  magnetRadius: 3.5,
  /** Magnet acceleration and top speed. */
  magnetAccel: 45,
  magnetMaxSpeed: 18,
  /** Collected inside this distance of the player's chest. */
  collectRadius: 0.75,
  /** Gone after this long on the ground. */
  life: 300,
  /** After failing to collect (bag full), ignore the player for this long. */
  fullRetry: 4,
  /** Gold: max piles per dropGold call. */
  goldPiles: 5,
};

export interface Pickup {
  readonly id: number;
  /** Item id, or 'gold'. */
  readonly itemId: string;
  readonly count: number;
  readonly rarity: string;
  readonly pos: THREE.Vector3;
  /** Seconds since dropped. */
  readonly age: number;
  /** True once resting on the ground. */
  readonly settled: boolean;
  /** True while flying to the player. */
  readonly magnet: boolean;
}

interface PickupState extends Pickup {
  id: number;
  itemId: string;
  count: number;
  rarity: string;
  age: number;
  settled: boolean;
  magnet: boolean;
  vel: THREE.Vector3;
  delay: number;
  blocked: number;
  live: boolean;
  mspeed: number;
}

let nextId = 1;
const _chest = new THREE.Vector3();

export class Pickups {
  /** Live pickups, for drawing. Do not mutate. */
  readonly list: readonly Pickup[] = [];
  private pool: PickupState[] = [];
  private rng = mulberry32(0x51c0ffee);
  private toastCd = 0;

  /** Drop `count` of `itemId` at a point. Returns the pickup id (0 if the item is unknown). */
  drop(itemId: string, count: number, x: number, y: number, z: number, opts?: { delay?: number; spread?: number; rarity?: string }): number {
    if (itemId !== 'gold' && !ITEMS[itemId]) {
      console.warn(`[pickups] unknown item "${itemId}"`);
      return 0;
    }
    const T = PICKUP_TUNING;
    const p = this.pool.pop() ?? ({
      id: 0, itemId: '', count: 0, rarity: 'common', pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: 0,
      settled: false, magnet: false, delay: 0, blocked: 0, live: false, mspeed: 0,
    } as PickupState);
    p.id = nextId++;
    p.itemId = itemId;
    p.count = Math.max(1, Math.floor(count));
    p.rarity = opts?.rarity ?? (itemId === 'gold' ? 'gold' : ITEMS[itemId]?.rarity ?? 'common');
    p.pos.set(x, y + 0.4, z);
    const a = this.rng() * Math.PI * 2;
    const out = (T.popOut[0] + (T.popOut[1] - T.popOut[0]) * this.rng()) * (opts?.spread ?? 1);
    p.vel.set(Math.cos(a) * out, T.popUp[0] + (T.popUp[1] - T.popUp[0]) * this.rng(), Math.sin(a) * out);
    p.age = 0;
    p.settled = false;
    p.magnet = false;
    p.delay = opts?.delay ?? 0;
    p.blocked = 0;
    p.live = true;
    (this.list as PickupState[]).push(p);
    return p.id;
  }

  /** Drop coin as a few piles. */
  dropGold(n: number, x: number, y: number, z: number): void {
    let left = Math.max(0, Math.round(n));
    if (!left) return;
    const piles = Math.max(1, Math.min(PICKUP_TUNING.goldPiles, Math.ceil(left / 6)));
    for (let i = 0; i < piles; i++) {
      const c = i === piles - 1 ? left : Math.max(1, Math.round(left / (piles - i)));
      left -= c;
      this.drop('gold', c, x, y, z, { delay: i * 0.04, spread: 0.8 });
      if (left <= 0) break;
    }
  }

  /** Remove everything (zone reset / load). */
  clear(): void {
    const l = this.list as PickupState[];
    for (const p of l) { p.live = false; this.pool.push(p); }
    l.length = 0;
  }

  update(dt: number): void {
    if (!(dt > 0)) return;
    const T = PICKUP_TUNING;
    if (this.toastCd > 0) this.toastCd -= dt;
    const l = this.list as PickupState[];
    const pl = G.motor;
    const alive = !!pl && pl.state !== 'dead';
    if (pl) _chest.set(pl.pos.x, pl.pos.y + 1.0, pl.pos.z);
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      if (p.blocked > 0) p.blocked -= dt;
      if (p.age > T.life) { this.removeAt(i); continue; }

      // Magnet.
      if (alive && p.age > T.magnetDelay && p.blocked <= 0) {
        const dx = _chest.x - p.pos.x, dy = _chest.y - p.pos.y, dz = _chest.z - p.pos.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < T.collectRadius) {
          if (this.collect(p)) { this.removeAt(i); continue; }
          p.blocked = T.fullRetry;
          p.magnet = false;
        } else if (d < T.magnetRadius || p.magnet) {
          if (!p.magnet) { p.magnet = true; p.settled = false; p.mspeed = 3; }
          p.mspeed = Math.min(T.magnetMaxSpeed, p.mspeed + T.magnetAccel * dt);
          const stepLen = p.mspeed * dt;
          if (stepLen >= d) p.pos.copy(_chest);
          else p.pos.set(p.pos.x + dx / d * stepLen, p.pos.y + dy / d * stepLen, p.pos.z + dz / d * stepLen);
          continue;
        }
      }
      if (p.settled) continue;

      // Ballistic pop + bounce.
      p.vel.y -= T.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      const gy = this.groundY(p.pos.x, p.pos.z, p.pos.y + 1) + T.rest;
      if (p.pos.y <= gy) {
        p.pos.y = gy;
        if (p.vel.y < -2.5) {
          p.vel.y = -p.vel.y * T.bounce;
          p.vel.x *= 0.5; p.vel.z *= 0.5;
        } else {
          p.vel.set(0, 0, 0);
          p.settled = true;
        }
      }
    }
  }

  private groundY(x: number, z: number, fromY: number): number {
    const t = G.terrain ? G.terrain.heightAt(x, z) : 0;
    if (G.physics) {
      try {
        const h = raycastWorld(x, Math.max(fromY, t + 0.5), z, 0, -1, 0, 50);
        if (h.hit) return Math.max(h.y, t - 50);
      } catch { /* physics optional */ }
    }
    return t;
  }

  private collect(p: PickupState): boolean {
    const rpg = G.rpg;
    if (!rpg) return true;
    if (p.itemId === 'gold') {
      rpg.addGold(p.count);
    } else {
      if (typeof rpg.canCarry === 'function' && !rpg.canCarry(p.itemId, p.count)) {
        // Take what fits, leave the rest.
        let fit = 0;
        while (fit < p.count && rpg.canCarry(p.itemId, fit + 1)) fit++;
        if (fit > 0) {
          rpg.addItem(p.itemId, fit);
          p.count -= fit;
        }
        if (this.toastCd <= 0) {
          emit('ui:toast', { text: 'Your pack is full.', kind: 'warn' });
          this.toastCd = 8;
        }
        return false;
      }
      rpg.addItem(p.itemId, p.count);
    }
    fx('pickup', p.pos.x, p.pos.y, p.pos.z);
    return true;
  }

  private removeAt(i: number) {
    const l = this.list as PickupState[];
    const p = l[i];
    p.live = false;
    l[i] = l[l.length - 1];
    l.length--;
    this.pool.push(p);
  }
}
