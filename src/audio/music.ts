// Adaptive generative score. A small lookahead sequencer (scheduled on the audio clock) plays
// pre-rendered instrument buffers. Each MusicState is an arrangement that writes one bar at a time
// from seeded-random phrase generators, so it never loops exactly. State changes crossfade on the
// outgoing arrangement's next bar line when that is close, otherwise immediately.
//
// Modal colour: D Hijaz (Phrygian dominant: D Eb F# G A Bb C) over drones, with plain Phrygian for
// the dark places and D major for the resolution. All melodies are original.

import type { MusicState } from '../core/contracts';
import { mulberry32, hashString } from '../core/math';
import type { Rng } from '../core/math';
import { PRIO, instKey, sfxKey } from './bank';
import type { BufferBank } from './bank';
import { mtof } from './synth';

const LOOKAHEAD = 0.6;

const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
const PHRYG = [0, 1, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** Scale degree (any integer, octaves wrap) -> MIDI. */
const deg = (d: number, root = 50, scale = HIJAZ) => {
  const o = Math.floor(d / 7);
  return root + o * 12 + scale[((d % 7) + 7) % 7];
};
/** All scale notes between lo and hi (MIDI), for pre-warming. */
function notes(lo: number, hi: number, scale = HIJAZ, root = 50): number[] {
  const out: number[] = [];
  for (let d = -21; d < 28; d++) {
    const m = deg(d, root, scale);
    if (m >= lo && m <= hi) out.push(m);
  }
  return out;
}

interface InstInfo {
  gain: number;
  att: number;
  rel: number;
  wet: boolean;
  /** Plays its whole buffer (percussion, pings). */
  oneShot?: boolean;
  /** Percussion variants rendered under midi 0..n-1. */
  variants?: number;
}

const INSTS: Record<string, InstInfo> = {
  pluck: { gain: 0.5, att: 0.002, rel: 0.35, wet: true },
  lead: { gain: 0.3, att: 0.08, rel: 0.4, wet: true },
  choir: { gain: 0.2, att: 1.8, rel: 2.5, wet: true },
  choir_u: { gain: 0.22, att: 1.8, rel: 2.5, wet: true },
  brass: { gain: 0.28, att: 0.02, rel: 0.3, wet: true },
  str: { gain: 0.3, att: 0, rel: 0, wet: false, oneShot: true },
  ping: { gain: 0.24, att: 0, rel: 0, wet: true, oneShot: true },
  bell: { gain: 0.18, att: 0, rel: 0, wet: true, oneShot: true },
  doum: { gain: 0.7, att: 0, rel: 0, wet: false, oneShot: true, variants: 3 },
  tek: { gain: 0.38, att: 0, rel: 0, wet: false, oneShot: true, variants: 3 },
  slap: { gain: 0.42, att: 0, rel: 0, wet: false, oneShot: true, variants: 3 },
  taiko: { gain: 0.85, att: 0, rel: 0, wet: true, oneShot: true, variants: 3 },
  shaker: { gain: 0.14, att: 0, rel: 0, wet: false, oneShot: true, variants: 3 },
  swell_storm: { gain: 0.45, att: 0, rel: 0, wet: true, oneShot: true },
  swell_wake: { gain: 0.85, att: 0, rel: 0, wet: true, oneShot: true },
  swell_soft: { gain: 0.4, att: 0, rel: 0, wet: true, oneShot: true },
};

interface NoteOpts {
  pan?: number;
  /** Start this many semitones away and slide in (ornament). */
  glide?: number;
  att?: number;
  rel?: number;
  rate?: number;
}

interface Arr {
  bpm: number;
  beats: number;
  gain: number;
  /** Max fade-in when entering this state (combat wants the downbeat to land). */
  fadeIn?: number;
  drone?: [string, number];
  sub?: [number, number];
  warm: [string, number[]][];
  bar(b: Bar): void;
}

class Perf {
  state: MusicState;
  arr: Arr;
  out: GainNode;
  wet: GainNode;
  next: number;
  bar = 0;
  stopAt = Infinity;
  endAt = Infinity;
  r: Rng;
  persist: AudioScheduledSourceNode[] = [];
  persistGains: GainNode[] = [];
  mem: Record<string, number> = {};
  constructor(state: MusicState, arr: Arr, out: GainNode, wet: GainNode, t0: number) {
    this.state = state;
    this.arr = arr;
    this.out = out;
    this.wet = wet;
    this.next = t0;
    this.r = mulberry32((Date.now() ^ hashString(state)) >>> 0);
  }
}

/** One bar being written. Beats are relative to the bar start and may run past it. */
class Bar {
  m: Music;
  p: Perf;
  t: number;
  spb: number;
  i: number;
  constructor(m: Music, p: Perf, t: number, spb: number, i: number) {
    this.m = m;
    this.p = p;
    this.t = t;
    this.spb = spb;
    this.i = i;
  }
  get r() {
    return this.p.r.bind(this.p.r) as Rng;
  }
  rnd() {
    return this.p.r();
  }
  n(inst: string, beat: number, midi: number, beats: number, vel = 1, o?: NoteOpts) {
    this.m.note(this.p, inst, this.t + beat * this.spb, midi, beats * this.spb, vel, o);
  }
  hit(inst: string, beat: number, vel = 1) {
    const info = INSTS[inst];
    const v = info?.variants ? Math.floor(this.p.r() * info.variants) : 0;
    this.m.note(this.p, inst, this.t + beat * this.spb, v, 0, vel, { rate: 1 + (this.p.r() - 0.5) * 0.04 });
  }
  chord(inst: string, beat: number, ms: number[], beats: number, vel = 1) {
    for (const m of ms) this.n(inst, beat, m, beats, vel * (0.85 + 0.3 * this.p.r()) / Math.sqrt(ms.length / 2));
  }
}

// ---------------------------------------------------------------------------------------------
// Phrase generation
// ---------------------------------------------------------------------------------------------

const CELLS = [
  [1, 1, 2], [0.5, 0.5, 1, 2], [1.5, 0.5, 2], [2, 2], [0.5, 0.5, 0.5, 0.5, 2], [3, 1],
  [1, 0.5, 0.5, 2], [0.75, 0.25, 1, 2], [1, 1, 1, 1],
];

interface PNote { d: number; beat: number; dur: number }

/** Random-walk melody over `bars` 4-beat bars, ending on a stable degree (tonic / fifth / octave). */
function phrase(r: Rng, bars: number, start: number, lo: number, hi: number): PNote[] {
  const out: PNote[] = [];
  let d = start;
  for (let b = 0; b < bars; b++) {
    const cell = CELLS[Math.floor(r() * CELLS.length)];
    let beat = b * 4;
    for (const dur of cell) {
      if (r() > 0.12 || out.length === 0) out.push({ d, beat, dur });
      beat += dur;
      const x = r();
      const step = x < 0.3 ? -1 : x < 0.6 ? 1 : x < 0.71 ? -2 : x < 0.82 ? 2 : x < 0.88 ? 0 : x < 0.94 ? 3 : -3;
      d += step;
      if (d < lo) d = lo + (lo - d);
      if (d > hi) d = hi - (d - hi);
    }
  }
  if (out.length) {
    const last = out[out.length - 1];
    let best = 0;
    for (const c of [0, 4, 7, -3]) if (Math.abs(c - last.d) < Math.abs(best - last.d)) best = c;
    last.d = best;
  }
  return out;
}

function playPhrase(b: Bar, inst: string, ph: PNote[], root: number, scale: number[], vel: number, pan = 0) {
  for (const nt of ph) {
    const m = deg(nt.d, root, scale);
    // Ornament: long notes sometimes slide in from the scale step above (a maqam-ish turn).
    const glide = nt.dur >= 1.5 && b.rnd() < 0.4 ? deg(nt.d + 1, root, scale) - m : 0;
    b.n(inst, nt.beat, m, nt.dur * 0.95, vel * (0.8 + 0.3 * b.rnd()), { pan, glide });
  }
}

// Original themes (MIDI, beats; 0 = rest).
const THEME_A: [number, number][] = [
  [62, 2], [69, 1.5], [70, 0.5], [69, 1], [67, 1], [66, 2], [67, 1], [66, 0.5], [63, 0.5], [62, 2], [0, 4],
];
const THEME_B: [number, number][] = [
  [69, 1], [70, 1], [72, 2], [74, 1.5], [72, 0.5], [70, 1], [69, 1], [70, 0.5], [69, 0.5], [67, 1], [66, 1], [63, 1], [62, 4],
];

function playTheme(b: Bar, theme: [number, number][], tr: number, inst = 'lead', vel = 0.9, dbl?: string) {
  let beat = 0;
  for (const [m, d] of theme) {
    if (m) {
      const glide = d >= 1.5 && b.rnd() < 0.35 ? 1 : 0;
      b.n(inst, beat, m + tr, d * 0.97, vel * (0.85 + 0.25 * b.rnd()), { glide });
      if (dbl && d >= 1) b.n(dbl, beat, m + tr - 24, d * 0.9, 0.5);
    }
    beat += d;
  }
}

// ---------------------------------------------------------------------------------------------
// Arrangements
// ---------------------------------------------------------------------------------------------

const CH_TITLE = [[50, 57, 62, 66], [51, 58, 63, 67], [48, 55, 60, 63], [50, 57, 62, 66]];
const CH_BOSS = [[50, 57, 62], [46, 53, 58], [48, 55, 60], [50, 57, 62, 66]];
const CH_BOSS_HI = [[62, 69, 74], [58, 65, 70], [60, 67, 72], [62, 66, 69, 74]];
const OSTINATI: (number | null)[][] = [
  [0, 4, 7, 4, 0, 4, 7, 4], [0, null, 4, 5, 4, null, 1, 0], [0, 7, 4, 7, 5, 4, 1, 0], [0, 4, 5, 4, 7, 5, 4, 1],
];
const OST_ACC = [1, 0.55, 0.75, 0.55, 0.9, 0.55, 0.75, 0.55];

function combatBar(b: Bar, brass: boolean, intensity: number) {
  const i = b.i;
  const r = () => b.rnd();
  const s = 0.25; // one 16th, in beats
  for (const st of [0, 6, 8, 11]) b.hit('doum', st * s, st === 0 ? 0.95 : 0.7);
  if (r() < 0.3) b.hit('doum', 14 * s, 0.5);
  for (const st of [4, 12]) b.hit('tek', st * s, 0.8);
  for (let st = 1; st < 16; st += 2) if (r() < 0.22 * intensity) b.hit('tek', st * s, 0.3);
  b.hit('taiko', 0, 0.9);
  if (i % 2 === 1) b.hit('taiko', 2, 0.7);
  if (i % 4 === 3) for (let st = 12; st < 16; st++) b.hit('taiko', st * s, 0.45 + (st - 12) * 0.15);
  for (let st = 0; st < 16; st++) b.hit('shaker', st * s, st % 2 ? 0.25 : 0.5);
  const line = i % 2 === 0 ? [38, 38, 38, 38, 39, 39, 38, 38] : [38, 38, 36, 36, 39, 39, 38, r() < 0.5 ? 38 : 41];
  line.forEach((m, k) => {
    b.n('str', k * 0.5, m, 0.5, k % 2 ? 0.6 : 0.9);
    if (k % 2) b.n('str', k * 0.5, m + 12, 0.5, 0.45);
  });
  if (i % 4 === 3 && r() < 0.6) {
    [69, 70, 69, 67, 66].forEach((m, k) => b.n('lead', k * 0.5, m, 0.4, 0.6, { att: 0.02, rel: 0.12 }));
  }
  if (i % 8 === 0) b.chord('choir_u', 0, [50, 57], 8, 0.5);
  if (brass) {
    b.chord('brass', 0, [38, 45, 50], 0.6, 0.9);
    b.chord('brass', 6 * s, [38, 45], 0.4, 0.6);
    if (i % 2 === 1) b.chord('brass', 10 * s, [39, 46], 0.5, 0.75);
    if (i % 4 === 3) [51, 50, 48, 50].forEach((m, k) => b.n('brass', k, m, 0.9, 0.7));
  }
}

function bossBar(b: Bar, final: boolean) {
  const i = b.i;
  const r = () => b.rnd();
  for (const [bt, v] of [[0, 1], [1.5, 0.7], [2, 0.85], [3, 0.6], [3.5, 0.7]] as [number, number][]) b.hit('taiko', bt, v);
  if (i % 4 === 3 || (final && i % 2 === 1)) for (let st = 12; st < 16; st++) b.hit('taiko', st * 0.25, 0.5 + (st - 12) * 0.12);
  for (const st of [2, 6, 10, 14]) b.hit('tek', st * 0.25, 0.5);
  b.hit('doum', 0, 0.75);
  b.hit('doum', 2, 0.65);
  for (let st = 0; st < 16; st++) if (final || st % 2 === 0) b.hit('shaker', st * 0.25, st % 4 === 0 ? 0.45 : 0.25);
  const line = i % 2 === 0 ? [38, 38, 38, 39, 38, 38, 36, 38] : [38, 38, 38, 39, 41, 39, 38, 36];
  line.forEach((m, k) => {
    b.n('brass', k * 0.5, m, 0.35, k === 0 || k === 4 ? 0.85 : 0.6);
    b.n('str', k * 0.5, m + 12, 0.5, 0.45);
  });
  if (i % 2 === 0) {
    const ch = (final ? CH_BOSS_HI : CH_BOSS)[(i / 2) % 4];
    b.chord('choir', 0, ch, 8, 0.85);
    if (final) b.chord('choir_u', 0, CH_BOSS[(i / 2) % 4], 8, 0.6);
  }
  if (final) {
    const sec = i % 16;
    if (sec === 0) playTheme(b, THEME_A, 12, 'lead', 1, 'brass');
    if (sec === 4) playTheme(b, THEME_B, 12, 'lead', 1, 'brass');
    if (sec === 8) playTheme(b, THEME_A, 0, 'lead', 1, 'brass');
    if (sec === 12 && r() < 0.7) playPhrase(b, 'lead', phrase(b.r, 3, 7, 4, 11), 62, HIJAZ, 0.9);
  }
}

const ARR: Record<Exclude<MusicState, 'none'>, Arr> = {
  title: {
    bpm: 60, beats: 4, gain: 0.9, drone: ['drone', 0.45], sub: [26, 0.12],
    warm: [['choir', [48, 50, 51, 55, 57, 58, 60, 62, 63, 66, 67]], ['lead', notes(62, 86)], ['doum', [0, 1, 2]], ['taiko', [0, 1, 2]], ['bell', notes(74, 93)], ['pluck', notes(45, 74)]],
    bar(b) {
      const i = b.i;
      const sec = i % 16;
      if (i % 2 === 0) b.chord('choir', 0, CH_TITLE[(i / 2) % 4], 8, 0.8);
      if (sec === 0) playTheme(b, THEME_A, 0);
      if (sec === 4) playTheme(b, THEME_B, 0);
      if (sec === 8) playTheme(b, THEME_A, b.rnd() < 0.5 ? 12 : 0, 'lead', 0.8);
      if (sec === 12) playPhrase(b, 'pluck', phrase(b.r, 3, 4, -3, 9), 50, HIJAZ, 0.7, (b.rnd() - 0.5) * 0.6);
      if (i % 2 === 0) b.hit('doum', 0, 0.5);
      if (sec === 7 || sec === 15) {
        b.hit('taiko', 0, 0.6);
        b.hit('taiko', 2, 0.4);
      }
      if (b.rnd() < 0.25) b.n('bell', Math.floor(b.rnd() * 4), deg(7 + Math.floor(b.rnd() * 7), 62), 1, 0.5);
    },
  },
  explore: {
    bpm: 72, beats: 4, gain: 0.75, drone: ['drone', 0.32], sub: [26, 0.08],
    warm: [['pluck', notes(45, 77)], ['lead', notes(62, 81)], ['doum', [0, 1, 2]], ['choir_u', [50, 57]], ['bell', notes(74, 93)]],
    bar(b) {
      const p = b.p;
      const busy = (p.mem.busy ?? -1) >= b.i;
      const x = b.rnd();
      if (!busy && x < 0.35) {
        const bars = b.rnd() < 0.5 ? 1 : 2;
        playPhrase(b, 'pluck', phrase(b.r, bars, Math.floor(b.rnd() * 8) - 1, -3, 10), 50, HIJAZ, 0.65, (b.rnd() - 0.5) * 0.7);
        p.mem.busy = b.i + bars;
      } else if (!busy && x < 0.47) {
        let d = Math.floor(b.rnd() * 5);
        let beat = b.rnd() < 0.5 ? 0 : 1;
        for (let k = 0; k < 2 + Math.floor(b.rnd() * 2); k++) {
          const dur = 2 + Math.floor(b.rnd() * 2);
          const m = deg(d, 62);
          b.n('lead', beat, m, dur * 0.95, 0.55, { glide: b.rnd() < 0.5 ? deg(d + 1, 62) - m : 0 });
          beat += dur;
          d += b.rnd() < 0.5 ? -1 : 1;
          if (d < 0) d = 0;
        }
        p.mem.busy = b.i + 2;
      }
      if (b.rnd() < 0.18) b.hit('doum', 0, 0.35);
      if (b.i % 8 === 0 && b.rnd() < 0.5) b.chord('choir_u', 0, [50, 57], 8, 0.5);
      if (b.rnd() < 0.1) b.n('bell', Math.floor(b.rnd() * 4), deg(7 + Math.floor(b.rnd() * 7), 62), 1, 0.3);
    },
  },
  town: {
    bpm: 96, beats: 4, gain: 0.8, drone: ['drone', 0.18],
    warm: [['pluck', notes(38, 77)], ['lead', notes(62, 81)], ['doum', [0, 1, 2]], ['tek', [0, 1, 2]], ['shaker', [0, 1, 2]]],
    bar(b) {
      const p = b.p;
      if (b.i % 4 === 0) p.mem.ost = Math.floor(b.rnd() * OSTINATI.length);
      const ost = OSTINATI[p.mem.ost ?? 0];
      ost.forEach((d, k) => {
        if (d === null) return;
        b.n('pluck', k * 0.5, deg(d, 50), 0.5, OST_ACC[k] * 0.62, { pan: 0.2 });
      });
      b.n('pluck', 0, 38, 2, 0.75, { pan: -0.15 });
      if (b.rnd() < 0.5) b.n('pluck', 2.5, 45, 1.5, 0.55, { pan: -0.15 });
      for (const [bt, inst, v] of [[0, 'doum', 0.8], [0.5, 'tek', 0.6], [1.5, 'tek', 0.7], [2, 'doum', 0.75], [3, 'tek', 0.7]] as [number, string, number][]) b.hit(inst, bt, v);
      for (let st = 1; st < 16; st += 2) if (b.rnd() < 0.18) b.hit('tek', st * 0.25, 0.25);
      for (let k = 0; k < 8; k++) b.hit('shaker', k * 0.5, k % 2 ? 0.75 : 0.45);
      if (b.i % 4 === 2 && b.rnd() < 0.5) playPhrase(b, 'lead', phrase(b.r, 2, 4, 0, 9), 62, HIJAZ, 0.5, 0.15);
    },
  },
  combat: {
    bpm: 128, beats: 4, gain: 0.9, fadeIn: 0.4, sub: [26, 0.2],
    warm: [['doum', [0, 1, 2]], ['tek', [0, 1, 2]], ['taiko', [0, 1, 2]], ['shaker', [0, 1, 2]], ['str', [36, 38, 39, 41, 48, 50, 51, 53]], ['lead', [66, 67, 69, 70]], ['choir_u', [50, 57]]],
    bar: (b) => combatBar(b, false, 1),
  },
  elite: {
    bpm: 132, beats: 4, gain: 0.95, fadeIn: 0.4, sub: [26, 0.25],
    warm: [['doum', [0, 1, 2]], ['tek', [0, 1, 2]], ['taiko', [0, 1, 2]], ['shaker', [0, 1, 2]], ['str', [36, 38, 39, 41, 48, 50, 51, 53]], ['lead', [66, 67, 69, 70]], ['choir_u', [50, 57]], ['brass', [38, 39, 45, 46, 48, 50, 51]]],
    bar: (b) => combatBar(b, true, 1.4),
  },
  dungeon: {
    bpm: 52, beats: 4, gain: 0.85, drone: ['drone_low', 0.22], sub: [26, 0.15],
    warm: [['choir_u', [48, 50, 51, 55, 57]], ['ping', notes(62, 86, PHRYG)], ['taiko', [0, 1, 2]]],
    bar(b) {
      if (b.i % 2 === 0) b.chord('choir_u', 0, b.i % 4 === 0 ? [50, 51, 57] : [48, 50, 55], 8, 0.55);
      for (const bt of [0, 2]) {
        if (b.rnd() < 0.6) b.n('ping', bt + (b.rnd() < 0.3 ? 0.5 : 0), deg(Math.floor(b.rnd() * 14), 62, PHRYG), 1, 0.5 + 0.3 * b.rnd(), { pan: (b.rnd() - 0.5) * 1.2 });
      }
      if (b.i % 4 === 0) b.hit('taiko', 0, 0.45);
    },
  },
  singer: {
    bpm: 50, beats: 4, gain: 1, drone: ['drone', 0.25], sub: [26, 0.3],
    warm: [['choir', [50, 51, 48, 55, 57, 58, 60, 62, 63, 66, 67, 69]], ['choir_u', [38]], ['taiko', [0, 1, 2]], ['doum', [0, 1, 2]], ['lead', [69, 74]]],
    bar(b) {
      const CH = [[50, 57, 62, 66], [51, 58, 63, 67], [48, 55, 60, 63], [50, 57, 62, 69]];
      if (b.i % 2 === 0) {
        b.chord('choir', 0, CH[(b.i / 2) % 4], 8, 0.95);
        b.n('choir_u', 0, 38, 8, 0.7);
        const rate = b.rnd() < 0.5 ? 1 : 0.89;
        b.m.song(b.p, b.t + 0.5 * b.spb, rate, 0.75);
        b.m.song(b.p, b.t + 0.5 * b.spb, rate * (b.rnd() < 0.6 ? 1.5 : 1.335), 0.35);
      } else {
        b.hit('taiko', 0, 0.5);
        b.hit('doum', 2, 0.4);
      }
      if (b.i % 4 === 3 && b.rnd() < 0.6) {
        const m = b.rnd() < 0.5 ? 74 : 69;
        b.n('lead', 0, m, 6, 0.5, { glide: 1 });
      }
    },
  },
  storm: {
    bpm: 84, beats: 4, gain: 0.85, drone: ['drone_low', 0.18], sub: [26, 0.22],
    warm: [['str', [38, 39]], ['taiko', [0, 1, 2]], ['doum', [0, 1, 2]], ['shaker', [0, 1, 2]], ['swell_storm', [0]], ['choir_u', [50, 51]]],
    bar(b) {
      const odd = b.i % 2 === 1;
      [0.7, 0.5, 0.6, 0.5].forEach((v, k) => b.n('str', k, odd && k >= 2 ? 39 : 38, 1, v));
      b.hit('taiko', 0, 0.55);
      if (odd) b.hit('doum', 2.5, 0.4);
      for (let k = 0; k < 8; k++) b.hit('shaker', k * 0.5, 0.25);
      if (b.i % 4 === 0) b.n('swell_storm', 0, 0, 0, 0.7);
      if (b.i % 4 === 2 && b.rnd() < 0.5) b.chord('choir_u', 0, [50, 51], 8, 0.4);
    },
  },
  boss_wake: {
    bpm: 60, beats: 4, gain: 1,
    warm: [['swell_wake', [0]]],
    bar(b) {
      if (b.i === 0) b.n('swell_wake', 0, 0, 0, 1);
    },
  },
  boss: {
    bpm: 96, beats: 4, gain: 1, fadeIn: 0.5, sub: [26, 0.28],
    warm: [['taiko', [0, 1, 2]], ['tek', [0, 1, 2]], ['doum', [0, 1, 2]], ['shaker', [0, 1, 2]], ['brass', [36, 38, 39, 41]], ['str', [48, 50, 51, 53]], ['choir', [46, 48, 50, 53, 55, 57, 58, 60, 62, 66]]],
    bar: (b) => bossBar(b, false),
  },
  boss_final: {
    bpm: 100, beats: 4, gain: 1, fadeIn: 0.5, sub: [26, 0.3],
    warm: [['taiko', [0, 1, 2]], ['tek', [0, 1, 2]], ['doum', [0, 1, 2]], ['shaker', [0, 1, 2]], ['brass', [36, 38, 39, 41, 42, 43, 45, 46, 48, 50]], ['str', [48, 50, 51, 53]], ['choir', [58, 60, 62, 65, 66, 67, 69, 70, 72, 74]], ['choir_u', [46, 48, 50, 53, 55, 57, 58, 60, 62, 66]], ['lead', notes(62, 86)]],
    bar: (b) => bossBar(b, true),
  },
  victory: {
    bpm: 72, beats: 4, gain: 0.9, drone: ['drone', 0.22],
    warm: [['brass', [46, 48, 50, 53, 55, 57, 58, 60, 62, 64, 66, 69]], ['choir', [46, 48, 50, 53, 55, 57, 58, 60, 62, 64, 66, 69]], ['taiko', [0, 1, 2]], ['bell', [74, 78, 81, 86]], ['swell_soft', [0]], ['pluck', notes(50, 81, MAJOR)], ['lead', notes(62, 81, MAJOR)], ['choir_u', [50, 57, 62]]],
    bar(b) {
      const i = b.i;
      if (i === 0) {
        b.chord('brass', 0, [46, 53, 58, 62], 2, 0.7);
        b.chord('choir', 0, [46, 53, 58, 62], 2, 0.6, );
        b.chord('brass', 2, [48, 55, 60, 64], 2, 0.75);
        b.chord('choir', 2, [48, 55, 60, 64], 2, 0.6);
        b.hit('taiko', 0, 0.8);
        b.hit('taiko', 2, 0.8);
        return;
      }
      if (i === 1) {
        b.chord('brass', 0, [50, 57, 62, 66, 69], 3, 0.85);
        b.chord('choir', 0, [50, 57, 62, 66], 10, 0.8);
        [74, 78, 81, 86].forEach((m, k) => b.n('bell', k * 0.25, m, 1, 0.7));
        b.hit('taiko', 0, 1);
        b.n('swell_soft', 0, 0, 0, 0.6);
        return;
      }
      if (i < 4) return; // let the arrival breathe
      for (let k = 0; k < 8; k++) if (b.rnd() > 0.4) b.n('pluck', k * 0.5, deg(Math.floor(b.rnd() * 8), 50, MAJOR), 0.6, 0.42, { pan: (b.rnd() - 0.5) * 0.6 });
      if (b.rnd() < 0.25) {
        const d = Math.floor(b.rnd() * 5);
        b.n('lead', 0, deg(d, 62, MAJOR), 3, 0.45, { glide: deg(d + 1, 62, MAJOR) - deg(d, 62, MAJOR) });
      }
      if (i % 4 === 0) b.chord('choir_u', 0, [50, 57, 62], 8, 0.4);
    },
  },
};

// ---------------------------------------------------------------------------------------------

export class Music {
  private ctx: AudioContext;
  private out: AudioNode;
  private verb: AudioNode;
  private bank: BufferBank;
  private perfs: Perf[] = [];
  private cur: MusicState = 'none';
  private hasPanner: boolean;

  constructor(ctx: AudioContext, out: AudioNode, verb: AudioNode, bank: BufferBank) {
    this.ctx = ctx;
    this.out = out;
    this.verb = verb;
    this.bank = bank;
    this.hasPanner = typeof ctx.createStereoPanner === 'function';
  }

  get state(): MusicState {
    return this.cur;
  }

  /** Queue renders for a state's instruments (so its first bars are not missing notes). */
  prewarm(state: MusicState, prio: number = PRIO.music): void {
    if (state === 'none') return;
    const a = ARR[state];
    if (a.drone) this.bank.request('inst', a.drone[0], 0, prio);
    for (const [inst, ms] of a.warm) for (const m of ms) this.bank.request('inst', inst, m, prio);
    if (state === 'singer') for (let v = 0; v < 3; v++) this.bank.request('sfx', 'singer_song', v, prio);
  }

  set(state: MusicState, fade = 2): void {
    if (state === this.cur) return;
    this.cur = state;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (!Number.isFinite(fade) || fade < 0) fade = 2;
    let T = now + 0.06;
    for (const p of this.perfs) {
      if (p.stopAt !== Infinity) continue;
      // Land the change on the outgoing bar line if it is close.
      if (p.next > now && p.next - now < 1.5) T = Math.max(T, p.next);
    }
    for (const p of this.perfs) if (p.stopAt === Infinity) this.stopPerf(p, T, fade);
    if (state === 'none') return;
    this.prewarm(state);
    const arr = ARR[state];
    const out = ctx.createGain();
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    out.connect(this.out);
    wet.connect(this.verb);
    const fin = Math.max(0.05, Math.min(fade, arr.fadeIn ?? fade));
    out.gain.setValueAtTime(0.0001, now);
    out.gain.setValueAtTime(0.0001, T);
    out.gain.linearRampToValueAtTime(arr.gain, T + fin);
    const p = new Perf(state, arr, out, wet, T);
    this.perfs.push(p);
    if (arr.sub) this.startSub(p, arr.sub[0], arr.sub[1], T, fin);
    if (arr.drone) this.startDrone(p, arr.drone[0], arr.drone[1], T, fin);
  }

  private stopPerf(p: Perf, T: number, fade: number): void {
    const now = this.ctx.currentTime;
    p.stopAt = T;
    p.endAt = T + fade + 6;
    const g = p.out.gain;
    try {
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.setTargetAtTime(0, T, Math.max(0.03, fade / 3));
    } catch {
      /* ignore */
    }
    for (const s of p.persist) {
      try {
        s.stop(T + fade * 1.6 + 0.3);
      } catch {
        /* ignore */
      }
    }
  }

  private startSub(p: Perf, midi: number, vol: number, T: number, fin: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = mtof(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, T);
    g.gain.linearRampToValueAtTime(vol, T + Math.max(1.5, fin));
    o.connect(g);
    g.connect(p.out);
    o.start(T);
    p.persist.push(o);
    p.persistGains.push(g);
  }

  private startDrone(p: Perf, name: string, vol: number, T: number, fin: number): void {
    const go = () => {
      if (p.stopAt !== Infinity) return;
      const e = this.bank.get(instKey(name, 0));
      if (!e) return;
      const ctx = this.ctx;
      const t = Math.max(T, ctx.currentTime + 0.02);
      const s = ctx.createBufferSource();
      s.buffer = e.buf;
      s.loop = true;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + Math.max(2, fin));
      s.connect(g);
      g.connect(p.out);
      g.connect(p.wet);
      s.start(t, Math.random() * e.buf.duration);
      p.persist.push(s);
      p.persistGains.push(g);
    };
    if (this.bank.has(instKey(name, 0))) go();
    else this.bank.request('inst', name, 0, PRIO.now, go);
  }

  /** Schedule one note. Missing buffers are requested and the note is skipped. */
  note(p: Perf, inst: string, time: number, midi: number, dur: number, vel: number, o?: NoteOpts): void {
    const info = INSTS[inst];
    if (!info || !(vel > 0) || !Number.isFinite(time)) return;
    if (time >= p.stopAt + 0.01) return;
    const e = this.bank.get(instKey(inst, midi));
    if (!e) {
      this.bank.request('inst', inst, midi, PRIO.music);
      return;
    }
    const ctx = this.ctx;
    const t = Math.max(time, ctx.currentTime + 0.005);
    const src = ctx.createBufferSource();
    src.buffer = e.buf;
    if (e.loop) src.loop = true;
    const rate = o?.rate ?? 1;
    if (o?.glide) {
      src.playbackRate.setValueAtTime(rate * Math.pow(2, o.glide / 12), t);
      src.playbackRate.exponentialRampToValueAtTime(rate, t + 0.11);
    } else if (rate !== 1) src.playbackRate.value = rate;
    const g = ctx.createGain();
    const peak = vel * info.gain;
    let end: number;
    if (info.oneShot) {
      g.gain.value = peak;
      end = t + e.buf.duration / rate;
    } else {
      const att = o?.att ?? info.att;
      const rel = o?.rel ?? info.rel;
      if (att > 0.004) {
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(peak, t + att);
      } else g.gain.setValueAtTime(peak, t);
      const off = t + Math.max(att, dur);
      g.gain.setTargetAtTime(0, off, Math.max(0.01, rel / 4));
      end = off + rel * 1.3;
      if (!e.loop) end = Math.min(end, t + e.buf.duration / rate);
    }
    src.connect(g);
    let tail: AudioNode = g;
    if (o?.pan && this.hasPanner) {
      const pn = ctx.createStereoPanner();
      pn.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(pn);
      tail = pn;
    }
    tail.connect(p.out);
    if (info.wet) tail.connect(p.wet);
    src.onended = () => {
      try {
        tail.disconnect();
        if (tail !== g) g.disconnect();
      } catch {
        /* ignore */
      }
    };
    src.start(t);
    src.stop(end + 0.05);
  }

  /** The Singer's song, harmonised: the sound-effect recipe replayed through the score. */
  song(p: Perf, time: number, rate: number, vel: number): void {
    const v = Math.floor(p.r() * 3);
    const e = this.bank.get(sfxKey('singer_song', v));
    if (!e) {
      this.bank.request('sfx', 'singer_song', v, PRIO.music);
      return;
    }
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = e.buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = vel * 0.55;
    src.connect(g);
    g.connect(p.out);
    g.connect(p.wet);
    src.onended = () => g.disconnect();
    src.start(Math.max(time, ctx.currentTime + 0.005));
  }

  /** Write bars up to the lookahead horizon. Safe to call often. */
  tick(): void {
    const now = this.ctx.currentTime;
    for (let k = 0; k < this.perfs.length; k++) {
      const p = this.perfs[k];
      const barLen = (p.arr.beats * 60) / p.arr.bpm;
      // Fell far behind (context was suspended): realign instead of bursting old bars.
      if (p.next < now - 0.25) p.next = now + 0.05;
      while (p.next < now + LOOKAHEAD && p.next < p.stopAt) {
        try {
          p.arr.bar(new Bar(this, p, p.next, 60 / p.arr.bpm, p.bar));
        } catch (err) {
          console.warn('[audio] music bar failed', p.state, err);
        }
        p.next += barLen;
        p.bar++;
      }
    }
    for (let k = this.perfs.length - 1; k >= 0; k--) {
      const p = this.perfs[k];
      if (now > p.endAt) {
        try {
          p.out.disconnect();
          p.wet.disconnect();
          for (const g of p.persistGains) g.disconnect();
        } catch {
          /* ignore */
        }
        this.perfs.splice(k, 1);
      }
    }
  }
}

export const MUSIC_STATES: readonly MusicState[] = [
  'none', 'title', 'explore', 'town', 'combat', 'elite', 'dungeon', 'singer', 'storm', 'boss_wake', 'boss', 'boss_final', 'victory',
];
