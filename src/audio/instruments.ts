// Music instruments, rendered per (instrument, MIDI note) into buffers by the same offline DSP as
// the sound effects. The score then only schedules buffer playback, so the music costs a handful
// of BufferSource + Gain nodes per bar and no live synthesis.

import { E, Synth, crossfadeLoop, mtof, seedFrom } from './synth';
import { ROAD_VOICES, VOICE_DUR, voiceInstrument, writeVoice } from './voices';

export interface InstRender {
  data: Float32Array;
  sr: number;
  /** Seamless loop buffer (sustained instruments). */
  loop?: boolean;
}

const MID = 32000;
const LO = 22050;

type Fn = (t: number) => number;
const sc = (f: Fn, a: number): Fn => (t) => f(t) * a;
const perc = (a: number, d: number, amp = 1) => sc(E.perc(a, d), amp);
const ahr = (a: number, h: number, r: number, amp = 1) => sc(E.ahr(a, h, r), amp);

function thump(s: Synth, at: number, f0: number, f1: number, d: number, a = 1, drive = 1.8) {
  s.layer({ at, dur: d * 7, src: 'sine', f: E.exp(f0, f1, d * 2), a: perc(0.0015, d, a), drive, ph: 0 });
  s.layer({ at, dur: d * 5, src: 'sine', f: E.exp(f0 * 2, f1 * 2, d * 2), a: perc(0.001, d * 0.6, a * 0.25), ph: 0 });
}

function finish(s: Synth, fade = 0.05): InstRender {
  s.sanitize();
  s.dcblock();
  s.fadeOut(fade);
  s.normalize(0.89);
  return { data: s.buf, sr: s.sr };
}

/** Render a seamless loop: optional pre-roll (so decaying events reach steady state) + crossfade. */
function loopRender(len: number, x: number, pre: number, sr: number, seed: number, lin: boolean, fn: (s: Synth) => void): InstRender {
  const s = new Synth(pre + len + x, sr, seed);
  s.loopLen = len;
  fn(s);
  s.sanitize();
  s.dcblock();
  const body = s.buf.subarray(Math.round(pre * sr));
  const data = crossfadeLoop(body, sr, x, lin);
  let p = 0;
  for (let i = 0; i < data.length; i++) p = Math.max(p, Math.abs(data[i]));
  if (p > 1e-9) for (let i = 0; i < data.length; i++) data[i] *= 0.89 / p;
  return { data, sr, loop: true };
}

const smooth01 = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

const INST: Record<string, (m: number, seed: number) => InstRender> = {
  ...Object.fromEntries(ROAD_VOICES.map((voice) => [voiceInstrument(voice), (m: number, seed: number) => {
    const s = new Synth(VOICE_DUR[voice], LO, seed);
    writeVoice(s, voice, m);
    return finish(s, .12);
  }])),
  /** Oud-ish: paired courses (slightly detuned) plucked with a plectrum click. */
  pluck: (m, seed) => {
    const f = mtof(m);
    const s = new Synth(1.8, LO, seed);
    const t60 = Math.max(0.8, Math.min(2.4, 2.4 - (m - 40) * 0.04));
    s.ks({ f, dur: 1.8, t60, bright: 0.5, pick: 0.2, a: 1 });
    s.ks({ f: f * 1.0025, dur: 1.8, t60: t60 * 0.9, bright: 0.45, pick: 0.23, a: 0.5 });
    s.layer({ dur: 0.03, src: 'noise', bp: 2500, bq: 1, a: perc(0.0005, 0.006, 0.25) });
    s.filter('hp', 70);
    return finish(s, 0.25);
  },
  /** Duduk / ney-like lead: reedy saw+pulse through nasal formants, delayed vibrato, breath. */
  lead: (m, seed) => {
    const f = mtof(m);
    const s = new Synth(2.6, LO, seed);
    const vibD = (t: number) => 0.24 * smooth01((t - 0.35) / 0.6);
    const fr: Fn = (t) => f * Math.pow(2, (vibD(t) * Math.sin(6.2832 * 5.2 * t)) / 12);
    const env: Fn = (t) => E.ahr(0.1, 2.0, 0.45)(t) * (1 + 0.08 * Math.sin(6.2832 * 0.7 * t));
    s.layer({ src: 'saw', f: fr, lp: 2200, a: sc(env, 0.45) });
    s.layer({ src: 'sq', pw: 0.35, f: fr, lp: 1400, a: sc(env, 0.3) });
    s.layer({ src: 'saw', f: fr, bp: 700, bq: 2.5, a: sc(env, 0.35) });
    s.layer({ src: 'saw', f: fr, bp: 1500, bq: 3, a: sc(env, 0.18) });
    s.layer({ src: 'noise', bp: Math.min(f * 2, 4000), bq: 4, a: sc(env, 0.07) });
    s.layer({ src: 'noise', hp: 2500, a: sc(env, 0.02) });
    return finish(s, 0.2);
  },
  /** Formant choir, 'ah'. Sustained loop; the score shapes attack/release. */
  choir: (m, seed) => choir(m, seed, [730, 1090, 2440]),
  /** Formant choir, 'oo' (darker). */
  choir_u: (m, seed) => choir(m, seed, [330, 800, 2300]),
  /** Tanpura-like drone: cycling plucks with buzzy jawari, steady-state loop. */
  drone: (_m, seed) => drone([57, 62, 57, 50], seed),
  drone_low: (_m, seed) => drone([43, 44, 48, 51], seed),
  doum: (v, seed) => {
    const s = new Synth(0.6, MID, seed + v);
    thump(s, 0, 82, 55, 0.12, 1, 1.6);
    s.layer({ dur: 0.4, src: 'noise', lp: 300, a: perc(0.002, 0.08, 0.4) });
    s.layer({ dur: 0.5, src: 'sine', f: 112, a: perc(0.002, 0.15, 0.3) });
    return finish(s);
  },
  tek: (v, seed) => {
    const s = new Synth(0.25, MID, seed + v);
    s.layer({ dur: 0.2, src: 'noise', bp: 2200 + v * 150, bq: 1.2, a: perc(0.0005, 0.025) });
    s.layer({ dur: 0.2, src: 'sine', f: 420 + v * 20, a: perc(0.001, 0.03, 0.3) });
    s.layer({ dur: 0.01, src: 'noise', hp: 4000, a: perc(0.0002, 0.002, 0.5) });
    return finish(s);
  },
  slap: (v, seed) => {
    const s = new Synth(0.3, MID, seed + v);
    s.layer({ dur: 0.25, src: 'noise', bp: 900, bq: 1, a: perc(0.0008, 0.04) });
    thump(s, 0, 180, 120, 0.03, 0.6, 1.3);
    return finish(s);
  },
  taiko: (v, seed) => {
    const s = new Synth(1.6, LO, seed + v);
    thump(s, 0, 62, 38, 0.35, 1, 2.2);
    s.layer({ dur: 0.8, src: 'noise', lp: 700, a: perc(0.002, 0.12, 0.6) });
    s.layer({ dur: 1.5, src: 'sine', f: E.exp(92, 70, 0.5), a: perc(0.002, 0.4, 0.35) });
    return finish(s, 0.2);
  },
  shaker: (v, seed) => {
    const s = new Synth(0.12, MID, seed + v);
    s.layer({ src: 'noise', hp: 4500, a: ahr(0.008, 0.015, 0.05) });
    s.layer({ src: 'crackle', rate: 4000, hp: 5000, a: ahr(0.008, 0.015, 0.05, 0.4) });
    return finish(s, 0.01);
  },
  /** Low brass: detuned saw stack, filter envelope, a little growl. */
  brass: (m, seed) => {
    const f = mtof(m);
    const s = new Synth(1.6, LO, seed);
    const env = ahr(0.03, 1.0, 0.5);
    const cut = E.pts(0, 250, 0.05, 2000, 0.4, 1100, 1.5, 500);
    for (const d of [1, 1.007, 0.994]) s.layer({ src: 'saw', f: f * d, vib: [5.5, 0.04], lp: cut, q: 1.3, a: sc(env, 0.33), drive: 1.6 });
    s.layer({ src: 'sine', f: f * 0.5, a: sc(env, 0.25), drive: 1.4 });
    return finish(s, 0.1);
  },
  /** Low spiccato strings for pulses. */
  str: (m, seed) => {
    const f = mtof(m);
    const s = new Synth(0.55, LO, seed);
    for (const d of [1, 1.006]) s.layer({ src: 'saw', f: f * d, lp: E.exp(2600, 600, 0.2), a: perc(0.005, 0.12, 0.45) });
    s.layer({ src: 'noise', bp: f * 4, bq: 3, a: perc(0.003, 0.04, 0.08) });
    return finish(s, 0.05);
  },
  /** Dungeon metal: inharmonic struck plate. */
  ping: (m, seed) => {
    const f = mtof(m);
    const s = new Synth(2.5, LO, seed);
    s.modes({ f, ratios: [1, 2.76, 5.4, 8.93, 1.47], decays: [1.8, 1.0, 0.6, 0.3, 1.3], amps: [1, 0.5, 0.25, 0.12, 0.3], attack: 0.002 });
    s.layer({ dur: 0.02, src: 'noise', bp: f * 3, bq: 2, a: perc(0.0005, 0.004, 0.3) });
    return finish(s, 0.3);
  },
  bell: (m, seed) => {
    const f = mtof(m);
    const s = new Synth(2.2, LO, seed);
    s.modes({ f, ratios: [1, 2, 2.42, 3.01, 4.1], decays: [1.5, 1.0, 0.9, 0.6, 0.4], amps: [1, 0.5, 0.3, 0.25, 0.15], attack: 0.002 });
    return finish(s, 0.3);
  },
  /** Storm: a dissonant semitone cluster that swells and breaks off. */
  swell_storm: (_m, seed) => {
    const s = new Synth(7, LO, seed);
    const env: Fn = (t) => Math.pow(Math.min(1, t / 6), 2) * (t < 6.2 ? 1 : Math.max(0, 1 - (t - 6.2) / 0.6));
    for (const m of [38, 39, 45, 46, 51]) s.layer({ src: 'saw', f: mtof(m), vib: [4 + m * 0.03, 0.08], lp: E.exp(200, 2500, 6), a: sc(env, 0.2) });
    s.layer({ src: 'noise', bp: E.exp(300, 3000, 6), bq: 1.5, a: sc(env, 0.4) });
    return finish(s, 0.1);
  },
  /** The mountain wakes: one long rising swell of awe and horror that cuts to silence. */
  swell_wake: (_m, seed) => {
    const s = new Synth(10, LO, seed);
    const T = 8.2;
    const env: Fn = (t) => (t < T ? Math.pow(t / T, 2.2) : Math.max(0, 1 - (t - T) / 0.08));
    for (const [m, a] of [[26, 0.5], [38, 0.4], [39, 0.3], [45, 0.25], [50, 0.2], [51, 0.18], [57, 0.12]] as [number, number][]) {
      s.layer({ src: 'saw', f: E.exp(mtof(m) * 0.94, mtof(m), T), vib: [3 + m * 0.05, 0.1], lp: E.exp(150, 3500, T), a: sc(env, a * 0.3), drive: 1.3 });
    }
    s.voice({ dur: T + 0.1, f0: E.exp(mtof(50) * 0.97, mtof(50), T), a: sc(env, 0.6), v0: [330, 800, 2300], v1: [730, 1090, 2440], vowel: E.lin(0, 1, T), breath: 0.3, vib: [5, 0.15] });
    s.layer({ src: 'noise', bp: E.exp(200, 5000, T), bq: 1.2, a: sc(env, 0.35) });
    s.layer({ src: 'sine', f: E.exp(24, 36, T), a: sc(env, 0.5), drive: 2.5 });
    // The silence after keeps a faint, low aftershock so it does not sound like a glitch.
    s.layer({ at: T + 0.05, dur: 1.7, src: 'brown', lp: 120, a: perc(0.01, 0.6, 0.15) });
    return finish(s, 0.2);
  },
  /** Gentle choir+air swell used for title and victory transitions. */
  swell_soft: (_m, seed) => {
    const s = new Synth(5, LO, seed);
    const env = ahr(3, 0.5, 1.4);
    for (const m of [50, 57, 62, 66]) s.voice({ dur: 5, f0: mtof(m), a: sc(env, 0.4), v0: [330, 800, 2300], v1: [730, 1090, 2440], vowel: E.lin(0, 1, 3), breath: 0.25, vib: [4.5 + m * 0.02, 0.12] });
    s.layer({ src: 'noise', bp: E.exp(500, 3000, 3), bq: 1, a: sc(env, 0.15) });
    return finish(s, 0.3);
  },
};

function choir(m: number, seed: number, vowel: number[]): InstRender {
  const f = mtof(m);
  return loopRender(2.2, 0.7, 0, LO, seed, false, (s) => {
    [-9, -3, 4, 10].forEach((cents, k) => {
      s.voice({ dur: s.dur, f0: f * Math.pow(2, cents / 1200), a: 1, v0: vowel, breath: 0.25, rough: 0.05, vib: [4.6 + k * 0.37, 0.12] });
    });
    s.filter('lp', 3500);
  });
}

function drone(notes: number[], seed: number): InstRender {
  const step = 1.5;
  const L = step * notes.length;
  return loopRender(L, 1.5, L, LO, seed, true, (s) => {
    let k = 0;
    for (let t = 0; t < s.dur; t += step, k++) {
      s.ks({ at: t, f: mtof(notes[k % notes.length]), dur: Math.min(6, s.dur - t), t60: 5.5, bright: 0.85, pick: 0.1, a: 0.7 });
    }
    s.drive(1.6);
    s.layer({ src: 'sine', f: s.q(mtof(notes[3])), a: 0.12 });
  });
}

export const INSTRUMENT_NAMES: readonly string[] = Object.keys(INST);

export function renderInstrument(name: string, midi: number): InstRender | null {
  const fn = INST[name];
  if (!fn) return null;
  return fn(midi, seedFrom(name, midi));
}
