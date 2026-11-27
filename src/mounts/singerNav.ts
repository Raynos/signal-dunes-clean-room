// Clearance fields for the Singer, baked once at boot from the terrain splats and the zone data.
//
// Two masks on a 4 m grid, each turned into "metres to the nearest blocked cell" by a chamfer
// distance transform:
//   sand  where it may swim on its own: loose sand / ash only, away from roads, Lastwater,
//         massifs, landmarks with geometry (arches, spires, ribs, the Sink) and the play edge.
//   ride  where a rider may take it: anything but Lastwater, massifs, landmarks, the play edge and
//         hard ground (salt pan, rock, scree, oasis soil, water). Roads are allowed (it leaps them).
// Lookups are O(1) and allocation free.

import { G } from '../core/g';
import { ARCHES, DUNGEON, PLAY_HALF, POIS, TOWN, ZONE_HALF } from '../world/zone';
import { massifAt } from './camel';

export const NAV_CELL = 4;
export const NAV_N = Math.round((ZONE_HALF * 2) / NAV_CELL); // 125

/** Circles the Singer must never pass through (meshes it would clip). [x, z, r] */
export function navObstacles(): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const a of ARCHES) {
    out.push([a.ax, a.az, 9]);
    out.push([a.bx, a.bz, 9]);
    out.push([(a.ax + a.bx) / 2, (a.az + a.bz) / 2, 6]);
  }
  for (const p of POIS) {
    if (p.kind === 'spire') out.push([p.x, p.z, 15]);
    else if (p.id === 'the_skull') out.push([p.x, p.z, 30]);
    else if (p.id === 'rib_walk') out.push([p.x, p.z, 24]);
    else if (p.id === 'the_hull') out.push([p.x, p.z, 18]);
    else if (p.id === 'listeners') out.push([p.x, p.z, 18]);
    else if (p.kind === 'camp' && p.id !== 'broken_caravan') out.push([p.x, p.z, 16]);
    else if (p.id === 'broken_caravan') out.push([p.x, p.z, 12]);
  }
  out.push([DUNGEON.entrance.x, DUNGEON.entrance.z, 28]);
  return out;
}

export class SingerNav {
  readonly sand = new Float32Array(NAV_N * NAV_N);
  readonly ride = new Float32Array(NAV_N * NAV_N);
  /** 1 where the cell is road (for leaping roads while ridden). */
  readonly road = new Uint8Array(NAV_N * NAV_N);
  built = false;

  build() {
    const t = G.terrain;
    const obst = navObstacles();
    const lim = PLAY_HALF - 6;
    const N = NAV_N;
    for (let iz = 0; iz < N; iz++) {
      const z = -ZONE_HALF + (iz + 0.5) * NAV_CELL;
      for (let ix = 0; ix < N; ix++) {
        const x = -ZONE_HALF + (ix + 0.5) * NAV_CELL;
        const i = iz * N + ix;
        let hard = Math.abs(x) > lim || Math.abs(z) > lim;
        if (!hard && Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 18) hard = true;
        if (!hard && massifAt(x, z, 7)) hard = true;
        if (!hard) for (const o of obst) if ((x - o[0]) ** 2 + (z - o[1]) ** 2 < o[2] * o[2]) { hard = true; break; }
        const surf = t ? t.surfaceAt(x, z) : 'sand';
        const isRoad = surf === 'road';
        this.road[i] = isRoad ? 1 : 0;
        const loose = surf === 'sand' || surf === 'ash';
        const rideBlocked = hard || !(loose || isRoad);
        const sandBlocked = hard || !loose;
        this.sand[i] = sandBlocked ? 0 : 1e9;
        this.ride[i] = rideBlocked ? 0 : 1e9;
      }
    }
    signedField(this.sand);
    signedField(this.ride);
    this.built = true;
  }

  private idx(x: number, z: number): number {
    let ix = Math.floor((x + ZONE_HALF) / NAV_CELL);
    let iz = Math.floor((z + ZONE_HALF) / NAV_CELL);
    if (ix < 0 || iz < 0 || ix >= NAV_N || iz >= NAV_N) return -1;
    return iz * NAV_N + ix;
  }

  /** Signed metres of clearance: + room to the nearest blocked cell, - depth inside a blocked area. */
  sandClear(x: number, z: number): number {
    const i = this.idx(x, z);
    return i < 0 ? -50 : this.sand[i];
  }

  rideClear(x: number, z: number): number {
    const i = this.idx(x, z);
    return i < 0 ? -50 : this.ride[i];
  }

  isRoad(x: number, z: number): boolean {
    const i = this.idx(x, z);
    return i >= 0 && this.road[i] === 1;
  }
}

/**
 * In place: 0 = blocked / large = free  ->  signed metres: + distance to the nearest blocked cell
 * when free, - distance to the nearest free cell when blocked (so there is always a way out).
 */
function signedField(d: Float32Array) {
  const inv = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) inv[i] = d[i] === 0 ? 1e9 : 0;
  chamfer(d);
  chamferInner(inv);
  for (let i = 0; i < d.length; i++) if (d[i] === 0) d[i] = -inv[i];
}

/** Chamfer without the grid-edge rule (distance to the nearest zero cell). */
function chamferInner(d: Float32Array) {
  const N = NAV_N;
  const a = NAV_CELL, b = NAV_CELL * Math.SQRT2;
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const i = iz * N + ix;
    let v = d[i];
    if (v === 0) continue;
    if (ix > 0) v = Math.min(v, d[i - 1] + a);
    if (iz > 0) {
      v = Math.min(v, d[i - N] + a);
      if (ix > 0) v = Math.min(v, d[i - N - 1] + b);
      if (ix < N - 1) v = Math.min(v, d[i - N + 1] + b);
    }
    d[i] = v;
  }
  for (let iz = N - 1; iz >= 0; iz--) for (let ix = N - 1; ix >= 0; ix--) {
    const i = iz * N + ix;
    let v = d[i];
    if (v === 0) continue;
    if (ix < N - 1) v = Math.min(v, d[i + 1] + a);
    if (iz < N - 1) {
      v = Math.min(v, d[i + N] + a);
      if (ix < N - 1) v = Math.min(v, d[i + N + 1] + b);
      if (ix > 0) v = Math.min(v, d[i + N - 1] + b);
    }
    d[i] = v;
  }
}

/** Two-pass chamfer distance transform in place (0 = blocked, large = free) -> metres. */
function chamfer(d: Float32Array) {
  const N = NAV_N;
  const a = NAV_CELL, b = NAV_CELL * Math.SQRT2;
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const i = iz * N + ix;
      let v = d[i];
      if (v === 0) continue;
      if (ix > 0) v = Math.min(v, d[i - 1] + a);
      if (iz > 0) {
        v = Math.min(v, d[i - N] + a);
        if (ix > 0) v = Math.min(v, d[i - N - 1] + b);
        if (ix < N - 1) v = Math.min(v, d[i - N + 1] + b);
      }
      // The grid edge counts as blocked.
      if (ix === 0 || iz === 0) v = Math.min(v, a);
      d[i] = v;
    }
  }
  for (let iz = N - 1; iz >= 0; iz--) {
    for (let ix = N - 1; ix >= 0; ix--) {
      const i = iz * N + ix;
      let v = d[i];
      if (v === 0) continue;
      if (ix < N - 1) v = Math.min(v, d[i + 1] + a);
      if (iz < N - 1) {
        v = Math.min(v, d[i + N] + a);
        if (ix < N - 1) v = Math.min(v, d[i + N + 1] + b);
        if (ix > 0) v = Math.min(v, d[i + N - 1] + b);
      }
      if (ix === N - 1 || iz === N - 1) v = Math.min(v, a);
      d[i] = v;
    }
  }
}
