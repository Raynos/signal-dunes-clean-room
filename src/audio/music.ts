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
import { BIOME_VOICE, ROAD_PHRASES, ROAD_VOICES, VOICE_PITCH, voiceInstrument, type RoadVoice } from './voices';

const LOOKAHEAD = 0.6;

const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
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
  voice_erg: { gain: .29, att: .02, rel: .44, wet: true },
  voice_marrow: { gain: .27, att: 0, rel: 0, wet: true, oneShot: true },
  voice_glass: { gain: .31, att: .016, rel: .82, wet: true },
  voice_high: { gain: .24, att: .025, rel: .41, wet: true },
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

export interface ScoreScene {
  biome: string;
  voices: number;
  room: string;
  cantor: boolean;
  cantorPhase: number;
  encounter: string;
  legsBroken: number;
}

export const FIRST_SCORE_SCENE: Readonly<ScoreScene> = {
  biome: 'road', voices: 0, room: '', cantor: false, cantorPhase: 0, encounter: '', legsBroken: 0,
};

const VOICE_WARM: Arr['warm'] = ROAD_VOICES.map((name) => [voiceInstrument(name), [...new Set([VOICE_PITCH[name], ...ROAD_PHRASES[name].map((n) => n[1])])]]);

export function roadVoiceAt(scene: ScoreScene, bar: number): RoadVoice | undefined {
  const local = BIOME_VOICE[scene.biome];
  if (local && (scene.voices & (1 << ROAD_VOICES.indexOf(local)))) return local;
  const restored = ROAD_VOICES.filter((_, i) => scene.voices & (1 << i));
  return restored.length ? restored[Math.floor(bar / 8) % restored.length] : undefined;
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
  get scene() { return this.m.scene; }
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

function roadPhrase(b: Bar, voice: RoadVoice, strength: number, pan = 0, offset = 0) {
  for (const [beat, midi, duration, weight] of ROAD_PHRASES[voice]) {
    b.n(voiceInstrument(voice), offset + beat, midi, duration, strength * weight, { pan });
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
  if (b.scene.encounter === 'old_clatter') {
    // Two weight transfers and open ground. The third scrape stays with the real claw.
    if (i % 3 === 2) return;
    b.hit('doum', 0, .51);
    b.hit('tek', .61, .27);
    b.n('str', 1.36, i % 2 ? 51 : 50, .47, .48);
    if (i % 4 === 0) b.n('str', 2.5, 53, .55, .34);
    return;
  }
  const rusk = b.scene.encounter === 'captain_rusk';
  // Heel–toe–heel for the rider. The last beat stays open for the attack tell.
  const rhythm = rusk ? [0, .72, 1.03, 2.34] : i % 2 ? [0, 1.5, 2.75] : [0, 1.78, 2.48];
  rhythm.forEach((beat, k) => b.hit('doum', beat, (k === 0 ? .56 : .32) * intensity));
  if (i % 4 !== 3) b.hit('tek', 2.96, .31 * intensity);
  if (i % 4 === 0 && brass) b.hit('taiko', 0, .52);
  const line = i % 2 === 0 ? [50, 50, 51] : [48, 50, 45];
  rhythm.slice(0, 3).forEach((beat, k) => b.n('str', beat, line[k], .42, k === 0 ? .66 : .43));
  if (i % 8 === 1) b.chord('choir_u', 0, [50, 57], 5.7, .33);
  const voice = roadVoiceAt(b.scene, i);
  if (i % 8 === 5 && voice) roadPhrase(b, voice, .55, .16);
  if (i % 4 === 2 && brass) b.n('brass', 1.25, rusk ? 51 : 45, .65, .52);
}

export function remainingStride(mask: number): number[] {
  return [0, .93, 1.86, 2.83].filter((_, index) => !(mask & (1 << index)));
}

function bossBar(b: Bar, final: boolean) {
  const { legsBroken } = b.scene;
  const i = b.i;
  const phrase = i % 4;
  // As legs fall away the percussion loses the corresponding foot and exposes its empty space.
  const stride = remainingStride(legsBroken);
  for (const beat of stride) b.hit('taiko', beat, beat === 0 ? .74 : .36);
  if (stride.length === 2 && phrase % 2 === 1) b.hit('doum', 3.1, .39);
  if (stride.length >= 3 && phrase === 1) b.hit('tek', 2.56, .36);
  if (!stride.length && phrase === 3) return;
  const low = phrase % 2 ? 39 : 38;
  b.n('brass', 0, low, 1.15, .53);
  if (phrase !== 3) {
    b.n('str', 1.22, low + 12, .5, .54);
    b.n('str', 2.45, phrase === 2 ? 48 : 53, .5, .53);
  }
  if (phrase === 0) b.chord('choir', 0, (final ? CH_BOSS_HI : CH_BOSS)[Math.floor(i / 4) % 4], 6, final ? .51 : .42);
  if (final && i % 12 === 5) roadPhrase(b, 'high', .78, -.15);
}

const ARR_CANTOR: Arr = {
  bpm: 78, beats: 5, gain: .68, fadeIn: .45,
  warm: [...VOICE_WARM, ['choir_u', [51, 57, 63]], ['pluck', [63, 66, 69]], ['tek', [0, 1, 2]]],
  bar(b) {
    const phase = b.i % 4;
    if (phase === 2 || b.scene.cantorPhase >= 3 && phase !== 0) return;
    if (phase === 0) b.chord('choir_u', .16, [51, 57, 63], 2.52, .39);
    else if (phase === 1) {
      b.n('pluck', .38, 63, .24, .35);
      b.n('pluck', 1.34, 66, .29, .30);
      b.n('pluck', 2.38, 69, .41, .34);
      b.hit('tek', 3.21, .25);
    } else b.n('pluck', 1.42, 63, .55, .28);
    // The arms own the pitches of their replies and the fifth beat belongs to the room.
  },
};

const ARR: Record<Exclude<MusicState, 'none'>, Arr> = {
  title: {
    bpm: 59, beats: 4, gain: .82, drone: ['drone', .14],
    warm: [['choir_u', [48, 50, 51, 55, 57, 58, 60, 62, 63, 66, 67]], ['lead', notes(62, 86)], ['doum', [0, 1, 2]], ['taiko', [0, 1, 2]], ['bell', notes(74, 93)], ['pluck', notes(45, 74)], ...VOICE_WARM],
    bar(b) {
      const i = b.i;
      const sec = i % 16;
      if (i % 2 === 0) b.chord('choir_u', 0, CH_TITLE[(i / 2) % 4], 6.2, .41);
      if (sec === 0) roadPhrase(b, 'erg', .77, -.14);
      if (sec === 2) playTheme(b, THEME_A, 0, 'lead', .82);
      if (sec === 6) roadPhrase(b, 'glass', .67, .21);
      if (sec === 8) playTheme(b, THEME_B, 0, 'lead', .68);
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
    bpm: 65, beats: 4, gain: .79, drone: ['drone', .08],
    warm: [['pluck', [48, 50, 51, 55, 57, 62, 63, 66, 67, 69]], ['choir_u', [51, 57, 62, 69]], ...VOICE_WARM],
    bar(b) {
      const section = b.i % 8;
      const local = BIOME_VOICE[b.scene.biome];
      const restored = roadVoiceAt(b.scene, b.i);
      if (!section) {
        if (restored) roadPhrase(b, restored, .61, -.14);
        else {
          b.n('pluck', .27, 57, .98, .52);
          b.n('pluck', 1.62, 62, .74, .42, { pan: .2 });
          b.n('pluck', 2.96, 63, .86, .28);
        }
      }
      if (section === 2 || section === 6) {
        const walk = section === 2 ? [55, 57, 63] : [57, 66, 69];
        walk.forEach((m, k) => b.n('pluck', [.29, 1.71, 2.94][k], m, .85, (.43 - .07 * k) * (.9 + b.rnd() * .2), { pan: .18 }));
      }
      if (section === 3 && restored && local !== restored) b.n(voiceInstrument(restored), 1.26, VOICE_PITCH[restored], 1.6, .26);
      if (section === 4) b.chord('choir_u', 0, [51, 57, 69], 4, .28);
      // Room for the other side of a dune, and for a creature before it comes into view.
    },
  },
  town: {
    bpm: 86, beats: 4, gain: .72, drone: ['drone', .1],
    warm: [['pluck', notes(38, 77)], ['lead', notes(62, 81)], ['doum', [0, 1, 2]], ['tek', [0, 1, 2]], ['shaker', [0, 1, 2]]],
    bar(b) {
      const p = b.p;
      if (b.i % 4 === 0) p.mem.ost = Math.floor(b.rnd() * OSTINATI.length);
      const ost = OSTINATI[p.mem.ost ?? 0];
      ost.forEach((d, k) => {
        if (d === null) return;
        b.n('pluck', k * 0.5, deg(d, 50), 0.5, OST_ACC[k] * 0.62, { pan: 0.2 });
      });
      b.n('pluck', 0, 45, 2, .55, { pan: -.15 });
      if (b.rnd() < 0.5) b.n('pluck', 2.5, 45, 1.5, 0.55, { pan: -0.15 });
      for (const [bt, inst, v] of [[0, 'doum', 0.8], [0.5, 'tek', 0.6], [1.5, 'tek', 0.7], [2, 'doum', 0.75], [3, 'tek', 0.7]] as [number, string, number][]) b.hit(inst, bt, v);
      for (let st = 1; st < 16; st += 2) if (b.rnd() < 0.18) b.hit('tek', st * 0.25, 0.25);
      for (const beat of [.5, 1.5, 3]) b.hit('shaker', beat, .38);
      if (b.i % 4 === 2 && b.rnd() < 0.5) playPhrase(b, 'lead', phrase(b.r, 2, 4, 0, 9), 62, HIJAZ, 0.5, 0.15);
    },
  },
  combat: {
    bpm: 118, beats: 4, gain: .84, fadeIn: .34,
    warm: [['doum', [0, 1, 2]], ['tek', [0, 1, 2]], ['taiko', [0, 1, 2]], ['shaker', [0, 1, 2]], ['str', [36, 38, 39, 41, 48, 50, 51, 53]], ['lead', [66, 67, 69, 70]], ['choir_u', [50, 57]], ...VOICE_WARM],
    bar: (b) => combatBar(b, false, 1),
  },
  elite: {
    bpm: 122, beats: 4, gain: .9, fadeIn: .32,
    warm: [['doum', [0, 1, 2]], ['tek', [0, 1, 2]], ['taiko', [0, 1, 2]], ['shaker', [0, 1, 2]], ['str', [36, 38, 39, 41, 48, 50, 51, 53]], ['lead', [66, 67, 69, 70]], ['choir_u', [50, 57]], ['brass', [38, 39, 45, 46, 48, 50, 51]], ...VOICE_WARM],
    bar: (b) => combatBar(b, true, 1.4),
  },
  dungeon: {
    bpm: 56, beats: 5, gain: .78,
    warm: [['choir_u', [51, 57, 63, 69]], ['ping', [63, 69, 75]], ...VOICE_WARM],
    bar(b) {
      const loft = b.scene.room === 'loft' || b.scene.room === 'chamber';
      const reverse = b.scene.room === 'stair';
      if (loft || reverse) {
        if (b.i % (loft ? 3 : 4) !== 0) return;
        ROAD_VOICES.forEach((v, i) => {
          const voice = reverse ? ROAD_VOICES[3 - i] : v;
          b.n(voiceInstrument(voice), i, VOICE_PITCH[voice], loft ? .48 : .74, .44, { pan: (i - 1.5) * .16 });
        });
        if (loft) b.chord('choir_u', 0, [63, 69], 3.18, .28);
        return; // No fifth strike, chord root or low drone.
      }
      if (b.i % 4 === 0) b.chord('choir_u', 0, [51, 57, 63], 3.5, .32);
      if (b.i % 2 === 1) b.n('ping', .27, b.i % 4 === 1 ? 69 : 75, 1, .35, { pan: b.i % 4 === 1 ? -.28 : .33 });
    },
  },
  singer: {
    bpm: 54, beats: 4, gain: .91, drone: ['drone', .12],
    warm: [['choir', [50, 51, 48, 55, 57, 58, 60, 62, 63, 66, 67, 69]], ['choir_u', [38]], ['taiko', [0, 1, 2]], ['doum', [0, 1, 2]], ['lead', [69, 74]], ...VOICE_WARM],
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
      if (b.i % 8 === 3) roadPhrase(b, 'erg', .58, -.17);
      if (b.i % 8 === 7) {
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
    bpm: 60, beats: 4, gain: 0, warm: [], bar() {},
  },
  boss: {
    bpm: 82, beats: 4, gain: .86, fadeIn: .5,
    warm: [['taiko', [0, 1, 2]], ['tek', [0, 1, 2]], ['doum', [0, 1, 2]], ['brass', [38, 39]], ['str', [48, 50, 51, 53]], ['choir', [46, 48, 50, 53, 55, 57, 58, 60, 62, 66]]],
    bar: (b) => bossBar(b, false),
  },
  boss_final: {
    bpm: 89, beats: 4, gain: .88, fadeIn: .43,
    warm: [['taiko', [0, 1, 2]], ['tek', [0, 1, 2]], ['doum', [0, 1, 2]], ['brass', [38, 39]], ['str', [48, 50, 51, 53]], ['choir', [58, 60, 62, 65, 66, 67, 69, 70, 72, 74]], ...VOICE_WARM],
    bar: (b) => bossBar(b, true),
  },
  victory: {
    bpm: 62, beats: 4, gain: .86,
    warm: [['pluck', [45, 50, 54, 57, 62, 66, 69, 71, 74]], ['choir_u', [50, 57, 62, 66, 69]], ['lead', notes(62, 81, MAJOR)],
      ...VOICE_WARM, ['voice_high', [74]]],
    bar(b) {
      const phrase = b.i % 8;
      if (phrase === 0) {
        b.chord('choir_u', .23, [50, 57, 62], 6.5, .54);
        ROAD_VOICES.forEach((voice, i) => {
          b.n(voiceInstrument(voice), [.47, 1.10, 1.93, 2.91][i], [62, 66, 69, 74][i],
            [1.33, .42, 1.45, 1.06][i], [.65, .60, .58, .49][i], { pan: [-.17, .16, -.12, .16][i] });
        });
      }
      if (phrase === 2) {
        [69, 71, 69, 66, 62].forEach((m, i) => b.n('lead', [.17, .98, 1.4, 2.39, 3.2][i], m, [.6, .28, .77, .71, 1.6][i], .57));
      }
      if (phrase === 4) roadPhrase(b, 'glass', .48, .15);
      if (phrase === 6) b.chord('pluck', .18, [50, 54, 57, 62], 2.22, .52);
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
  private arrangement: Arr | null = null;
  private context: Readonly<ScoreScene> = FIRST_SCORE_SCENE;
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

  get scene(): Readonly<ScoreScene> { return this.context; }

  setScene(scene: Readonly<ScoreScene>): void {
    const changedBoss = scene.cantor !== this.context.cantor;
    this.context = scene;
    if (changedBoss && (this.cur === 'boss' || this.cur === 'boss_final')) this.set(this.cur, .55);
  }

  private arrangementFor(state: Exclude<MusicState, 'none'>): Arr {
    return this.scene.cantor && (state === 'boss' || state === 'boss_final') ? ARR_CANTOR : ARR[state];
  }

  /** Queue renders for a state's instruments (so its first bars are not missing notes). */
  prewarm(state: MusicState, prio: number = PRIO.music): void {
    if (state === 'none') return;
    const a = this.arrangementFor(state);
    if (a.drone) this.bank.request('inst', a.drone[0], 0, prio);
    if (state === 'title' && prio <= PRIO.music) {
      for (const midi of [62, 63, 66, 69]) this.bank.request('inst', 'voice_erg', midi, PRIO.now);
    }
    for (const [inst, ms] of a.warm) for (const m of ms) this.bank.request('inst', inst, m, prio);
    if (state === 'singer') for (let v = 0; v < 3; v++) this.bank.request('sfx', 'singer_song', v, prio);
  }

  set(state: MusicState, fade = 2): void {
    const arr = state === 'none' ? null : this.arrangementFor(state);
    if (state === this.cur && arr === this.arrangement) return;
    this.cur = state;
    this.arrangement = arr;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (!Number.isFinite(fade) || fade < 0) fade = 2;
    let T = now + (state === 'title' ? .22 : .07);
    for (const p of this.perfs) {
      if (p.stopAt !== Infinity) continue;
      // Land the change on the outgoing bar line if it is close.
      if (fade >= .5 && p.next > now && p.next - now < 1.5) T = Math.max(T, p.next);
    }
    for (const p of this.perfs) if (p.stopAt === Infinity) this.stopPerf(p, T, fade);
    if (!arr) return;
    this.prewarm(state);
    const out = ctx.createGain();
    const wet = ctx.createGain();
    out.connect(this.out);
    wet.connect(this.verb);
    const fin = Math.max(0.05, Math.min(fade, arr.fadeIn ?? fade));
    for (const [node, level] of [[out, arr.gain], [wet, arr.gain * .36]] as const) {
      node.gain.setValueAtTime(0, now);
      node.gain.setValueAtTime(0, T);
      node.gain.linearRampToValueAtTime(level, T + fin);
    }
    const p = new Perf(state, arr, out, wet, T);
    this.perfs.push(p);
    if (arr.sub) this.startSub(p, arr.sub[0], arr.sub[1], T, fin);
    if (arr.drone) this.startDrone(p, arr.drone[0], arr.drone[1], T, fin);
  }

  private stopPerf(p: Perf, T: number, fade: number): void {
    const now = this.ctx.currentTime;
    p.stopAt = T;
    p.endAt = T + fade + 6;
    for (const g of [p.out.gain, p.wet.gain]) {
      if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(now);
      else {
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value, now);
      }
      g.setTargetAtTime(0, T, Math.max(.021, fade / 3));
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

  /** A pending buffer can still join if it finishes before its scheduled attack. */
  note(p: Perf, inst: string, time: number, midi: number, dur: number, vel: number, o?: NoteOpts): void {
    const info = INSTS[inst];
    if (!info || !(vel > 0) || !Number.isFinite(time)) return;
    if (time >= p.stopAt + 0.01) return;
    const e = this.bank.get(instKey(inst, midi));
    if (!e) {
      this.bank.request('inst', inst, midi, PRIO.music, () => {
        if (time > this.ctx.currentTime + .006 && this.bank.has(instKey(inst, midi))) this.note(p, inst, time, midi, dur, vel, o);
      });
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
