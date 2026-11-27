// Persistent ambience bed: looped beds per layer, each played twice from different loop offsets and
// panned apart (cheap decorrelated stereo from a mono buffer), smoothed toward targets every frame,
// plus a wind gust model and sparse random one-shots (town chimes, cave drips, distant camels).

import { PRIO, sfxKey } from './bank';
import type { BufferBank } from './bank';

export type AmbLayer = 'wind' | 'storm' | 'town' | 'cave' | 'water' | 'night' | 'heat';
export const AMB_LAYERS: readonly AmbLayer[] = ['wind', 'storm', 'town', 'cave', 'water', 'night', 'heat'];

interface Bed {
  id: string;
  /** Layer gain multiplier. */
  gain: number;
  /** Optional live low-pass (wind gusts open it). */
  lp?: boolean;
  src: AudioBufferSourceNode[];
  g: GainNode | null;
  f: BiquadFilterNode | null;
  lastG: number;
  lastF: number;
  idle: number;
  requested: boolean;
}

/** Which beds each layer drives. */
const BEDS: Record<AmbLayer, [string, number, boolean?][]> = {
  wind: [['wind_loop', 0.9, true], ['amb_whistle', 0]],
  storm: [['storm_loop', 1, true], ['amb_grit', 0.6]],
  town: [['amb_town', 0.7]],
  cave: [['amb_cave', 0.8]],
  water: [['amb_water', 0.9]],
  night: [['amb_night', 0.6]],
  heat: [['amb_heat', 0.7]],
};

export type OneShot = (id: string, vol: number, pan: number, distance: number) => void;

export class Ambience {
  private ctx: AudioContext;
  private out: AudioNode;
  private bank: BufferBank;
  private shot: OneShot;
  readonly target: Record<AmbLayer, number> = { wind: 0, storm: 0, town: 0, cave: 0, water: 0, night: 0, heat: 0 };
  readonly cur: Record<AmbLayer, number> = { wind: 0, storm: 0, town: 0, cave: 0, water: 0, night: 0, heat: 0 };
  private beds: Record<AmbLayer, Bed[]>;
  private gust = 0.5;
  private gustTarget = 0.5;
  private gustTimer = 0;
  private timers: Record<string, number> = { town: 3, cave: 2, night: 6, wind: 8, storm: 5 };
  private hasPanner: boolean;

  constructor(ctx: AudioContext, out: AudioNode, bank: BufferBank, shot: OneShot) {
    this.ctx = ctx;
    this.out = out;
    this.bank = bank;
    this.shot = shot;
    this.hasPanner = typeof ctx.createStereoPanner === 'function';
    const beds = {} as Record<AmbLayer, Bed[]>;
    for (const l of AMB_LAYERS) {
      beds[l] = BEDS[l].map(([id, gain, lp]) => ({ id, gain, lp, src: [], g: null, f: null, lastG: -1, lastF: -1, idle: 0, requested: false }));
    }
    this.beds = beds;
  }

  set(a: Partial<Record<AmbLayer, number>>): void {
    for (const l of AMB_LAYERS) {
      const v = a[l];
      if (v !== undefined && Number.isFinite(v)) this.target[l] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
  }

  private start(b: Bed): void {
    const e = this.bank.get(sfxKey(b.id, 0));
    if (!e) {
      if (!b.requested) {
        b.requested = true;
        this.bank.request('sfx', b.id, 0, PRIO.now);
      }
      return;
    }
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0;
    let head: AudioNode = g;
    if (b.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1200;
      f.Q.value = 0.5;
      f.connect(g);
      b.f = f;
      head = f;
    }
    g.connect(this.out);
    const dur = e.buf.duration;
    const t = ctx.currentTime + 0.02;
    for (let k = 0; k < 2; k++) {
      const s = ctx.createBufferSource();
      s.buffer = e.buf;
      s.loop = true;
      // Slightly different rates keep the two copies from ever lining up.
      s.playbackRate.value = k === 0 ? 1 : 0.987;
      if (this.hasPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = k === 0 ? -0.65 : 0.65;
        s.connect(p);
        p.connect(head);
      } else s.connect(head);
      s.start(t, (Math.random() * 0.3 + k * 0.5) * dur);
      b.src.push(s);
    }
    b.g = g;
    b.lastG = 0;
    b.lastF = -1;
  }

  private stop(b: Bed): void {
    const now = this.ctx.currentTime;
    for (const s of b.src) {
      try {
        s.stop(now + 0.05);
        s.disconnect();
      } catch {
        /* ignore */
      }
    }
    b.src.length = 0;
    try {
      b.g?.disconnect();
      b.f?.disconnect();
    } catch {
      /* ignore */
    }
    b.g = null;
    b.f = null;
  }

  update(dt: number): void {
    if (!(dt > 0)) return;
    if (dt > 0.25) dt = 0.25;
    const now = this.ctx.currentTime;
    // Gust model: a slowly wandering 0..1 target, eased.
    this.gustTimer -= dt;
    if (this.gustTimer <= 0) {
      this.gustTimer = 1.5 + Math.random() * 4;
      this.gustTarget = Math.random() < 0.25 ? 0.85 + Math.random() * 0.15 : 0.15 + Math.random() * 0.55;
    }
    this.gust += (this.gustTarget - this.gust) * Math.min(1, dt * 0.7);
    const gust = this.gust;

    for (const l of AMB_LAYERS) {
      const k = 1 - Math.exp(-dt * (this.target[l] > this.cur[l] ? 0.8 : 0.5));
      this.cur[l] += (this.target[l] - this.cur[l]) * k;
      if (Math.abs(this.cur[l] - this.target[l]) < 0.0005) this.cur[l] = this.target[l];
      const lv = this.cur[l];
      const beds = this.beds[l];
      for (let i = 0; i < beds.length; i++) {
        const b = beds[i];
        let g = lv * b.gain;
        if (l === 'wind') {
          if (b.id === 'amb_whistle') g = lv * Math.max(0, gust - 0.45) * 1.3;
          else g *= 0.55 + 0.45 * gust;
        } else if (l === 'storm') g *= 0.8 + 0.2 * gust;
        if (g > 0.002) {
          b.idle = 0;
          if (!b.g) this.start(b);
        } else if (b.g) {
          b.idle += dt;
          if (b.idle > 4) this.stop(b);
        }
        if (!b.g) continue;
        if (Math.abs(g - b.lastG) > 0.002) {
          b.g.gain.setTargetAtTime(g, now, 0.12);
          b.lastG = g;
        }
        if (b.f) {
          const fq = l === 'storm' ? 500 + 1100 * gust : 280 + 1500 * gust * (0.4 + 0.6 * lv);
          if (Math.abs(fq - b.lastF) > 15) {
            b.f.frequency.setTargetAtTime(fq, now, 0.25);
            b.lastF = fq;
          }
        }
      }
    }
    this.oneShots(dt);
  }

  private oneShots(dt: number): void {
    const c = this.cur;
    const T = this.timers;
    const rp = () => (Math.random() * 2 - 1) * 0.9;
    if (c.town > 0.05 && (T.town -= dt) <= 0) {
      T.town = 2 + Math.random() * 6;
      const x = Math.random();
      const id = x < 0.4 ? 'town_chime' : x < 0.65 ? 'town_hammer' : x < 0.85 ? 'camel_grunt' : 'human_shout';
      this.shot(id, c.town * (id === 'human_shout' ? 0.12 : id === 'camel_grunt' ? 0.3 : 0.45), rp(), 20 + Math.random() * 30);
    }
    if (c.cave > 0.05 && (T.cave -= dt) <= 0) {
      T.cave = 0.8 + Math.random() * 3.5;
      this.shot('drip', c.cave * (0.4 + 0.6 * Math.random()), rp(), 4 + Math.random() * 14);
    }
    if (c.wind > 0.3 && c.storm < 0.3 && (T.wind -= dt) <= 0) {
      T.wind = 10 + Math.random() * 18;
      this.shot('sand_gust', c.wind * 0.5, rp(), 8 + Math.random() * 10);
    }
    if (c.night > 0.3 && c.town < 0.3 && (T.night -= dt) <= 0) {
      T.night = 25 + Math.random() * 40;
      this.shot('jackal_howl', c.night * 0.18, rp(), 150);
    }
  }

  /** Warm the beds a layer needs (call when a layer is about to fade in). */
  prewarm(): void {
    for (const l of AMB_LAYERS) for (const [id] of BEDS[l]) this.bank.request('sfx', id, 0, PRIO.warm);
  }
}
