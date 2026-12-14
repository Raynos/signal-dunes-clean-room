// Tracks in the sand: a small height map that follows the player. Feet, slides, hooves and the
// Singer press into it; the wind slowly fills it back in. The terrain shader reads it.

import * as THREE from 'three';
import { G } from '../core/g';
import { soleSide } from './footDust';

// A 5 cm texel leaves room for a heel, a narrower waist and the ball.
const N = 1024;
const SIZE = 51.2; // metres covered
const CELL = SIZE / N;
/** Re-centre when the player is this far from the middle of the window. */
const RECENTER = 9;

export class Tracks {
  readonly texture: THREE.DataTexture;
  private data = new Uint8Array(N * N);
  private tmp = new Uint8Array(N * N);
  private cx = 0;
  private cz = 0;
  private dirty = false;
  private decayT = 0;
  private decayRow = 0;
  private decayDirty = false;
  private uploadAge = 0;
  private lastX = 0;
  private lastZ = 0;
  private hasLast = false;

  constructor() {
    const t = new THREE.DataTexture(this.data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    this.texture = t;
    const m = G.motor;
    this.center(m ? m.pos.x : 0, m ? m.pos.z : 0);
    G.terrainMesh.setTracks(t);

    const ev = G.events;
    ev.on('player:footstep', (e) => {
      if (e.surface === 'rock' || e.surface === 'water') return;
      const m=G.motor;
      if (G.dungeon?.inside || G.uzur?.onBoard || m.state==='external') return;
      const yaw=m.yaw, side=soleSide(e.foot);
      const dx=-Math.sin(yaw), dz=-Math.cos(yaw);
      const x=e.x-dz*side, z=e.z+dx*side;
      const soft=e.surface==='sand'||e.surface==='ash';
      const d=(.57+Math.min(.37,e.speed*.043))*(soft ? 1 : e.surface==='road' ? .45 : .62);
      this.stamp(x-dx*.083,z-dz*.083,.059,d);
      this.stamp(x,z,.042,d*.76);
      this.stamp(x+dx*.066,z+dz*.066,.071,d*.94);
      this.stamp(x+dx*.113,z+dz*.113,.058,d*.81);
    });
    ev.on('camel:step', ({x,z,yaw,foot,surface,strength,skid}) => {
      if (surface==='water' || surface==='rock' || G.dungeon?.inside) return;
      const deep=surface==='sand'||surface==='ash';
      const force=Math.min(.93,.37+.36*strength)*(deep ? 1 : .4);
      const a=yaw+(foot%2?-.052:.052), dx=-Math.sin(a), dz=-Math.cos(a);
      // Two small toes spread in front of a broad oval pad.
      this.stamp(x-.033*dx,z-.033*dz,.105,force);
      for(const side of [-1,1]) this.stamp(x+.064*dx-side*.044*dz,z+.064*dz+side*.044*dx,.056,force*.87);
      if(skid && deep)this.line(x,z,x+dx*.36,z+dz*.36,.106,force*.85);
    });
    ev.on('player:land', (e) => {
      const mm = G.motor;
      if (e.surface==='rock' || e.surface==='water'|| G.dungeon?.inside || G.uzur?.onBoard) return;
      if (e.impact > .15) {
        // Two landings with a fan of displaced grains, never a single crater.
        const kick=Math.min(1,e.impact*.12);
        const sx=Math.cos(mm.yaw)*.113, sz=-Math.sin(mm.yaw)*.113;
        const loose=e.surface==='sand'||e.surface==='ash';
        for(const s of [-1,1]) {
          const x=mm.pos.x+sx*s,z=mm.pos.z+sz*s;
          this.stamp(x,z,.113+.115*kick,loose ? .77 : .26);
          if(loose) this.stamp(x-sz*s,z+sx*s,.137+.12*kick,.46);
        }
      }
    });
    ev.on('player:respawn', () => {
      this.hasLast = false;
    });
    ev.on('singer:breach', (e) => this.stamp(e.x, e.z, 3 + e.size * 3, 1));
  }

  private center(x: number, z: number) {
    this.cx = Math.round(x / CELL) * CELL;
    this.cz = Math.round(z / CELL) * CELL;
    G.terrainMesh.trackRect.set(this.cx, this.cz, SIZE, 1);
  }

  /** Move the window, carrying over what is still inside it. */
  private recenter(x: number, z: number) {
    const ox = this.cx, oz = this.cz;
    this.center(x, z);
    const sx = Math.round((this.cx - ox) / CELL), sz = Math.round((this.cz - oz) / CELL);
    const src = this.data, dst = this.tmp;
    dst.fill(0);
    if (Math.abs(sx) < N && Math.abs(sz) < N) {
      for (let r = 0; r < N; r++) {
        const sr = r + sz;
        if (sr < 0 || sr >= N) continue;
        const c0 = Math.max(0, -sx), c1 = Math.min(N, N - sx);
        if (c1 > c0) dst.set(src.subarray(sr * N + c0 + sx, sr * N + c1 + sx), r * N + c0);
      }
    }
    src.set(dst);
    this.dirty = true;
  }

  /** Press a round dent into the sand. `depth` 0..1. */
  stamp(x: number, z: number, radius: number, depth: number) {
    const u = (x - this.cx) / CELL + N / 2, v = (z - this.cz) / CELL + N / 2;
    const r = radius / CELL;
    const c0 = Math.max(0, Math.floor(u - r - 1)), c1 = Math.min(N - 1, Math.ceil(u + r + 1));
    const r0 = Math.max(0, Math.floor(v - r - 1)), r1 = Math.min(N - 1, Math.ceil(v + r + 1));
    if (c1 < c0 || r1 < r0) return;
    const d = this.data;
    const peak = depth * 255;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const dx = col + 0.5 - u, dz = row + 0.5 - v;
        const q = 1 - Math.sqrt(dx * dx + dz * dz) / (r + 0.5);
        if (q <= 0) continue;
        const val = peak * Math.min(1, q * 1.8);
        const i = row * N + col;
        if (val > d[i]) d[i] = val;
      }
    }
    this.dirty = true;
  }

  /** A groove from one point to another. */
  line(x0: number, z0: number, x1: number, z1: number, radius: number, depth: number) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(len / Math.max(CELL, radius * 0.5)));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.stamp(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, radius, depth);
    }
  }

  update(dt: number) {
    const m = G.motor;
    if (!m) return;
    const px = m.pos.x, pz = m.pos.z;
    if (Math.abs(px - this.cx) > RECENTER || Math.abs(pz - this.cz) > RECENTER) this.recenter(px, pz);

    // Continuous marks from a surf groove or dodge. Hooves stamp at contact.
    const moved = this.hasLast ? Math.hypot(px - this.lastX, pz - this.lastZ) : 0;
    if (this.hasLast && moved > .02 && moved < 4 && m.grounded && !G.dungeon?.inside
        && !G.uzur?.onBoard && m.surface !== 'water' && m.surface !== 'rock') {
      if (m.state === 'slide') {
        this.line(this.lastX, this.lastZ, px, pz, 0.26 + Math.min(0.2, Math.abs(m.carve) * 0.12), 0.85);
      } else if (m.state === 'dodge') {
        this.line(this.lastX, this.lastZ, px, pz, 0.3, 0.55);
      }
    }
    this.lastX = px; this.lastZ = pz; this.hasLast = true;

    // Wind fills the tracks in: a band of rows at a time, so the cost is spread out.
    const wind = G.U?.uWind?.value;
    const rate = 1 + (wind ? wind.y * 1.5 + wind.w * 14 : 0);
    this.uploadAge+=dt;
    this.decayT += dt * rate * 185;
    if (this.decayT >= 1) {
      const rows = Math.min(N, Math.floor(this.decayT));
      this.decayT -= rows;
      const d = this.data;
      let any = false;
      for (let k = 0; k < rows; k++) {
        const row = this.decayRow;
        this.decayRow = (row + 1) % N;
        const o = row * N;
        for (let i = o; i < o + N; i++) {
          const v = d[i];
          if (v) { d[i] = v > 8 ? v - 8 : 0; any = true; }
        }
      }
      if (any) this.decayDirty = true;
    }
    if (this.dirty || (this.decayDirty && this.uploadAge>.32)) {
      this.dirty = this.decayDirty = false;
      this.uploadAge=0;
      this.texture.needsUpdate = true;
    }
  }
}
