// The cutting edge and the rideable shoulder use one clock and one world-space strip.
// It is a temporary support, never a terrain edit or a Rapier heightfield rebuild.
import { WAKE_REACH, wakeHalfWidth } from './wakeFootprint';
import { evaded } from './evade';
import { G } from '../core/g';
import { clamp, clamp01, smoothstep } from '../core/math';
import { raycastWorld } from '../core/physics';
import { PLAY_HALF, TOWN } from '../world/zone';
import type { Vector3 } from 'three';
import type { ContactLease } from '../enemies/tokens';

export type WakeKind = 'shell' | 'fin' | 'shallow' | 'singer' | 'stomp' | 'sweep' | 'echo';
export interface Cut {
  kind: WakeKind;
  source: number;
  x: number;
  z: number;
  yaw: number;
  length: number;
  width?: number;
  height?: number;
  speed?: number;
  linger?: number;
  /** Signed sideways deflection in metres halfway along the cut. */
  bend?: number;
  /** Singer may roll along a packed stretch, but never up rock. */
  crossRoad?: boolean;
  onContact?(): void;
  lease?: ContactLease | null;
}

export interface WakeSurface {
  id: number;
  height: number;
  dx: number;
  dz: number;
  speed: number;
  crest: number;
  rideable: boolean;
  sheltered: boolean;
}

export function wakeSample(): WakeSurface {
  return { id: 0, height: 0, dx: 0, dz: 0, speed: 0, crest: 0, rideable: false, sheltered: false };
}

const COLS = 16;
let serial = 0;
const NO_SURFACE = wakeSample();

function soft(x: number, z: number, cut: Cut) {
  if (Math.abs(x) > PLAY_HALF || Math.abs(z) > PLAY_HALF) return false;
  if (Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 1) return false;
  if (cut.kind === 'echo') return true;
  const s = G.terrain.surfaceAt(x, z);
  return s === 'sand' || s === 'ash' || (s === 'road' && (cut.crossRoad || cut.kind === 'shallow'));
}

/** Leading face is short and dark. The other side is a long concave runout. */
function shoulder(side: number, kind: WakeKind, along: number) {
  if (kind === 'echo') {
    // A hollow, paired ripple of windblown dust. No cutting tooth or rideable back.
    return 1 - smoothstep(0, 0.34, Math.abs(Math.abs(side) - 0.49));
  }
  if (kind === 'singer') {
    // Two lips and a protected trough, not a hole below the world's collision surface.
    const a = Math.abs(side);
    return smoothstep(0.2, 0.69, a) * (1 - smoothstep(0.69, 1, a));
  }
  // A wind-cut slip face, broken along the crest. The tail spreads into
  // scallops. Both the motor and the normals see precisely this profile.
  const bow = Math.sin(along*0.87) + 0.41*Math.sin(along*2.13+0.71);
  const peak = -0.103 + bow*0.073;
  const d = side-peak;
  const scallop = Math.sin(along*1.83-side*3.7);
  const run = d<0 ? (1+peak)*(0.8+0.14*scallop) : (1-peak)*(0.91+0.08*scallop);
  const t = clamp01(Math.abs(d)/run);
  const crown = (1-t)*(1-t*(d<0 ? 0.31 : 0.82));
  const toe = 0.08 * smoothstep(0.23,0.71,t)*(1-smoothstep(0.67,1,t))*(0.5+0.5*scallop);
  return clamp01(crown + toe) * (0.956 + 0.033*Math.sin(along*2.9 + side*6.3) + 0.011*Math.sin(along*7.6));
}

export class Wake {
  readonly id = ++serial;
  readonly dx: number;
  readonly dz: number;
  readonly width: number;
  readonly height: number;
  readonly speed: number;
  readonly linger: number;
  readonly length: number;
  readonly cols = COLS;
  readonly rows: number;
  readonly step: number;
  /** Base XYZ and amplitude at each strip vertex. Cached once, in world coordinates. */
  readonly base: Float32Array;
  readonly profile: Float32Array;
  readonly rise: Float32Array;
  readonly shift: Float32Array;
  age = 0;
  tip = 0;
  previous = 0;
  spent = false;
  clipped = false;
  contacted = false;
  revealed = false;
  /** An airborne front leaves the load-bearing bank behind. Its crest
   * reaches the same world-space height and width as sweep(). */
  get frontHeight() { return Math.min(1.05,this.height*.73); }
  get frontWidth() { return this.cut.width??3; }
  get throwing() { return this.cut.kind==='shell'||this.cut.kind==='fin'; }
  private grain = 0;
  private spill = 0;
  private opposite = false;
  private ready = true;

  constructor(readonly cut: Cut) {
    this.dx = -Math.sin(cut.yaw);
    this.dz = -Math.cos(cut.yaw);
    this.speed = Math.max(1, cut.speed ?? 15);
    this.linger = cut.linger ?? 3;
    // A fan of harmless displaced sand extends beyond the line of contact.
    this.width = (cut.width ?? 3) * (cut.kind === 'shell' ? 1.54 : cut.kind === 'fin' ? 1.27 : 1);
    this.height = cut.height ?? 0.95;
    const planned = Math.ceil(Math.min(cut.length, 90) / 0.34);
    const count = (planned + 1) * (COLS + 1);
    this.base = new Float32Array(count * 3);
    this.profile = new Float32Array(count);
    this.rise = new Float32Array(count);
    this.shift = new Float32Array(planned + 1);
    this.step = cut.length / planned;
    let rows = 0;
    for (let r = 0; r <= planned; r++) {
      const shift = (cut.bend ?? 0) * Math.sin(Math.PI * r / planned);
      this.shift[r] = shift;
      const x = cut.x + this.dx * r * this.step - this.dz * shift;
      const z = cut.z + this.dz * r * this.step + this.dx * shift;
      const ground = G.terrain.heightAt(x, z);
      const obstacle = this.obstacle(x, ground, z);
      if (!soft(x, z, cut) || (obstacle > 0.36 && cut.kind !== 'echo')) {
        this.clipped = true;
        break;
      }
      rows = r;
      for (let c = 0; c <= COLS; c++) {
        const f = c / COLS * 2 - 1;
        const px = x - this.dz * f * this.width * 0.5;
        const pz = z + this.dx * f * this.width * 0.5;
        const i = r * (COLS + 1) + c;
        this.base[i * 3] = px;
        const floor = G.terrain.heightAt(px, pz);
        this.base[i * 3 + 1] = cut.kind === 'echo' && obstacle > 0.1 ? Math.max(floor, obstacle + ground) : floor;
        this.base[i * 3 + 2] = pz;
        const mask = c !== 0 && c !== COLS && soft(px, pz, cut);
        this.profile[i] = mask ? shoulder(f, cut.kind, r*this.step) * this.height : 0;
      }
    }
    this.rows = rows;
    this.length = this.step * rows;
    if (cut.kind === 'singer') this.age = this.length / this.speed;
    this.update(0);
  }

  private obstacle(x: number, y: number, z: number) {
    if (!G.physics || this.cut.kind === 'shallow') return 0;
    const h = raycastWorld(x, y + this.height + 2.25, z, 0, -1, 0, this.height + 2.5);
    return h.hit ? h.y - y : 0;
  }

  private finishContact() {
    this.contacted = true;
    this.cut.lease?.finish();
  }

  // A Singer deposits its whole trough at once. Its cutting edge has
  // already expired on the first frame, while the shelter is still new.
  claim() {
    if (!this.ready) return false;
    this.ready = false;
    return true;
  }

  dispose() {
    this.ready = false;
    if (!this.contacted) this.finishContact();
  }

  update(dt: number) {
    this.previous = this.tip;
    this.age += dt;
    const travelled = this.speed * this.age;
    this.tip = Math.min(this.length, travelled);
    const count = COLS + 1;
    for (let r = 0; r <= this.rows; r++) {
      const s = this.step * r;
      const since = this.age - s / this.speed;
      const shell = this.cut.kind === 'shell';
      const face = shell ? smoothstep(0.42, 2.12, travelled - s) : smoothstep(0, 0.72, travelled - s);
      // Feather the lee side all the way to the footprint. A full-height
      // last row rises through the animal as it comes to a halt on a slope.
      const ends = shell ? smoothstep(0,1.62,s)*smoothstep(0.48,3.12,this.length-s)
        : smoothstep(0, 0.95, Math.min(s, this.length - s));
      const decay = 1 - smoothstep(this.linger * 0.53, this.linger, since);
      const h = face * ends * decay;
      const start = r * count;
      for (let i = start; i < start + count; i++) this.rise[i] = h * this.profile[i];
      if (this.cut.kind === 'fin' && !this.revealed && h > 0.35) {
        const i = (start + COLS / 2) * 3;
        if (Math.hypot(this.base[i] + 172, this.base[i + 2] - 193) < 3.8) {
          this.revealed = true;
          G.events?.emit('world:interact', { id: 'erg_foundation', kind: 'foundation' });
        }
      }
    }
    if (dt > 0 && !this.contacted && this.cut.onContact) this.sweep();
    if (!this.contacted && this.tip >= this.length) this.finishContact();
    if (!this.throwing && this.tip < this.length && (this.grain -= dt) <= 0) this.throwSand();
    if ((!this.throwing || this.tip>=this.length) && this.height >= 0.6 && this.tip > 1.8 && dt>0 && (this.spill -= dt) <= 0) this.shed();
    return this.age < this.length / this.speed + this.linger;
  }

  private shed() {
    // One little stream off the crest, advected downslope, alternates between
    // the blade's back and the disturbed length. Do not re-roll the profile.
    const moving = this.tip < this.length;
    this.spill = moving ? 0.055 : 0.102;
    const where = moving ? this.tip - 1.8 : this.tip * (0.1 + 0.8 * ((this.age*3.81) % 1));
    const r = clamp(Math.round(where / this.step), 0, this.rows);
    const v = r * (COLS + 1);
    let peak = v;
    for (let c = 1; c < COLS; c++) if (this.rise[v+c]>this.rise[peak]) peak = v+c;
    const scale = this.rise[peak];
    if (scale < 0.34) return;
    G.events?.emit('fx:spawn', {
      kind:'wake_spray', x:this.base[peak*3], y:this.base[peak*3+1]+scale, z:this.base[peak*3+2],
      dx:-this.dz,dz:this.dx,scale:scale*(moving?1.28:0.73),
    });
  }

  private throwSand() {
    this.grain = this.cut.kind === 'shallow' ? 0.15 : 0.063;
    const i = Math.round(this.tip / this.step);
    const side = this.shift[i] + (this.opposite ? -1 : 1) * this.width * 0.25;
    this.opposite = !this.opposite;
    const x = this.cut.x + this.dx * this.tip - this.dz * side;
    const z = this.cut.z + this.dz * this.tip + this.dx * side;
    G.events?.emit('fx:spawn', {
      kind: 'sand_puff', x, y: G.terrain.heightAt(x, z) + this.height * 0.52, z,
      dx: this.dx - this.dz * side, dy: 0.6, dz: this.dz + this.dx * side, scale: this.height * 0.59,
    });
  }

  private sweep() {
    if (this.cut.lease && !this.cut.lease.live) { this.finishContact(); return; }
    const m = G.motor;
    if (!m || m.state === 'dead') return;
    const p = m.pos;
    const dx = p.x - this.cut.x, dz = p.z - this.cut.z;
    const s = dx * this.dx + dz * this.dz;
    if (s < this.previous - WAKE_REACH || s > this.tip + WAKE_REACH) return;
    const offset = this.shift[clamp(Math.round(s / this.step), 0, this.rows)];
    const across = -this.dz * dx + this.dx * dz - offset;
    if (Math.abs(across) > wakeHalfWidth(this.frontWidth)) return;
    // One decision at the cutting edge. A jump/dodge cannot be punished as it ends behind it.
    const y = p.y - G.terrain.heightAt(p.x, p.z);
    if (this.cut.onContact && y > -0.45 && y < this.frontHeight && soft(p.x,p.z,this.cut)) {
      if (m.invulnerable) evaded(G.actors?.get?.(this.cut.source));
      else this.cut.onContact();
    }
    this.finishContact();
  }

  /** Same diagonal as the rendered triangles. Overlaps take the upper strip, never the sum. */
  sample(x: number, z: number, out: WakeSurface) {
    if (this.cut.kind === 'echo') return;
    const dx = x - this.cut.x, dz = z - this.cut.z;
    const s = dx * this.dx + dz * this.dz;
    if (s < 0 || s >= this.length || s > this.tip) return;
    const r = Math.min(this.rows - 1, Math.floor(s / this.step));
    const t = s / this.step - r;
    const shift = this.shift[r] * (1 - t) + this.shift[r + 1] * t;
    const side = (-this.dz * dx + this.dx * dz - shift) * 2 / this.width;
    if (Math.abs(side) >= 1) return;
    const c = (side + 1) * 0.5 * COLS;
    const i = r * (COLS + 1) + Math.floor(c), f = c - Math.floor(c), j = i + COLS + 1;
    const h = this.rise;
    const y = t + f < 1 ? h[i] * (1 - t - f) + h[j] * t + h[i + 1] * f
      : h[j + 1] * (f + t - 1) + h[j] * (1 - f) + h[i + 1] * (1 - t);
    const kind = this.cut.kind;
    if (kind === 'singer' && Math.abs(side) < 0.52 && this.age - s / this.speed < this.linger * 0.85) out.sheltered = true;
    if (y <= out.height) return;
    const bend = (this.shift[r + 1] - this.shift[r]) / this.step;
    const scale = 1 / Math.hypot(1, bend);
    out.id = this.id;
    out.height = y;
    out.dx = (this.dx - this.dz * bend) * scale;
    out.dz = (this.dz + this.dx * bend) * scale;
    out.speed = this.speed;
    out.crest = y / this.height;
    out.rideable = kind !== 'shallow' && this.tip - s > 0.6 && y > 0.075;
  }
}

export class WakeField {
  readonly list: Wake[] = [];
  private lastSingerX = NaN;
  private lastSingerZ = NaN;

  constructor() {
    G.events?.on('player:died', () => this.clear());
    G.events?.on('player:respawn', () => this.clear());
    G.events?.on('boss:defeated', () => this.clear());
  }

  /** Resolve slope, rock and width once at commitment. The bank does not
   * reach the field, the motor or the renderer until the body dives. */
  prepare(cut: Cut) {
    if (!Number.isFinite(cut.x + cut.z + cut.yaw + cut.length) || cut.length < 0.35) {
      cut.lease?.finish();
      return null;
    }
    return new Wake(cut);
  }

  cut(cut: Cut) {
    return this.launch(this.prepare(cut));
  }

  launch(next: Wake | null) {
    if (!next?.claim()) return null;
    const { cut } = next;
    if (next.length < 0.6) {
      next.dispose();
      if (G.terrain.surfaceAt(cut.x, cut.z) === 'salt') G.events?.emit('fx:spawn', {
        kind: 'glass_shards', x: cut.x, y: G.terrain.heightAt(cut.x, cut.z), z: cut.z, scale: 0.7,
      });
      return null;
    }
    // Do not evict an active attack or an occupied lip to draw a distant ambient wake.
    if (this.list.length >= 4) {
      const p = G.motor?.pos;
      const i = this.list.findIndex(w => w.contacted && (!p || this.above(w, p.x, p.z) < 0.05));
      if (i < 0 && !cut.onContact) { next.dispose(); return null; }
      if (i >= 0) this.list.splice(i, 1)[0].dispose();
    }
    this.list.push(next);
    return next;
  }

  private above(w: Wake, x: number, z: number) {
    NO_SURFACE.height = 0;
    w.sample(x, z, NO_SURFACE);
    return NO_SURFACE.height;
  }

  private singer() {
    const s = G.singer;
    if (!s?.hasPlayer || !s.headPos) { this.lastSingerX = NaN; return; }
    const x = s.headPos.x, z = s.headPos.z;
    const dx = x - this.lastSingerX, dz = z - this.lastSingerZ;
    const len = Math.hypot(dx, dz);
    if (len < 10) return;
    if (len < 28) this.cut({
      kind: 'singer', source: s.id, x: this.lastSingerX - dx * 0.18, z: this.lastSingerZ - dz * 0.18,
      length: len + 3, yaw: Math.atan2(-dx, -dz), speed: 24, width: 10, height: 1.45, linger: 3.8, crossRoad: true,
    });
    this.lastSingerX = x; this.lastSingerZ = z;
  }

  update(dt: number) {
    if (!(dt > 0)) return;
    this.singer();
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (!this.list[i].update(dt)) this.list.splice(i, 1)[0].dispose();
    }
  }

  sample(x: number, z: number, out: WakeSurface) {
    out.id = 0;
    out.height = out.crest = out.speed = 0;
    out.rideable = out.sheltered = false;
    for (const w of this.list) w.sample(x, z, out);
    return out;
  }

  heightAt(x: number, z: number) { return this.sample(x, z, NO_SURFACE).height; }

  normalAt(x: number, z: number, normal: Vector3) {
    const h = (x: number, z: number) => this.heightAt(x, z) + G.terrain.heightAt(x, z);
    const r = 0.15;
    return normal.set(h(x - r, z) - h(x + r, z), 2 * r, h(x, z - r) - h(x, z + r)).normalize();
  }

  /** Riding must be intentional. Cross the crest at speed, steer into its tangent. */
  catch(s: WakeSurface, vx: number, vz: number, ix: number, iz: number) {
    if (!s.rideable || Math.hypot(vx, vz) < 2.8) return 0;
    const steer = ix * s.dx + iz * s.dz;
    const forward = vx * s.dx + vz * s.dz;
    if (forward < -1 || (steer < 0.23 && forward < 2.5)) return 0;
    const w = this.list.find(w => w.id === s.id);
    if (!w || w.spent) return 0;
    w.spent = true;
    return clamp((3.8 + forward * 0.22 + steer * 2) * (0.62 + 0.38 * s.crest), 1.5, 8);
  }

  clear(source?: number) {
    for (let i = this.list.length - 1; i >= 0; i--) if (source === undefined || this.list[i].cut.source === source) {
      this.list.splice(i, 1)[0].dispose();
    }
    if (source === undefined) this.lastSingerX = NaN;
  }
}
