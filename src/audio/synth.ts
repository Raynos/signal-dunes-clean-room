// Offline DSP: pure-JS sample synthesis. Every sound effect and every music note is rendered
// once into a Float32Array by these primitives, then wrapped in an AudioBuffer and simply
// replayed. Pure JS (no WebAudio) so it is deterministic, testable in Node, and the phone
// only pays the synthesis cost once per variation instead of per play.

import { mulberry32 } from '../core/math';
import type { Rng } from '../core/math';

/** A parameter: constant or a function of seconds since the layer started. */
export type P = number | ((t: number) => number);

export type Src = 'sine' | 'tri' | 'saw' | 'sq' | 'noise' | 'pink' | 'brown' | 'crackle';

export interface Layer {
  /** Start time (s) inside the buffer. */
  at?: number;
  /** Length (s); default runs to the end of the buffer. */
  dur?: number;
  src: Src;
  /** Oscillator frequency (Hz). */
  f?: P;
  /** Pulse width for 'sq' (0..1), default 0.5. */
  pw?: number;
  /** Amplitude. */
  a?: P;
  /** State-variable filters, in series: high-pass, band-pass, low-pass cutoffs (Hz). */
  hp?: P;
  bp?: P;
  lp?: P;
  /** Resonance for lp/hp (default 0.707) and band-pass Q (default 2). */
  q?: number;
  bq?: number;
  /** Cascade the low-pass twice (24 dB/oct) for darker rumbles. */
  lp4?: boolean;
  /** Vibrato [rate Hz, depth semitones]. */
  vib?: [number, number];
  /** Frequency modulation [modulator ratio, index]: f * (1 + index * sin(ratio * phase)). */
  fm?: [number, P];
  /** tanh drive amount applied before the amplitude envelope. */
  drive?: number;
  /** Crackle: impulses per second. */
  rate?: number;
  /** Initial oscillator phase 0..1 (random by default so variations differ). */
  ph?: number;
}

const TAU = Math.PI * 2;

/** Topology-preserving-transform state variable filter (stable under fast modulation). */
export class SVF {
  private ic1 = 0;
  private ic2 = 0;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private k = 1.414;
  private sr: number;
  constructor(sr: number) {
    this.sr = sr;
  }
  set(fc: number, q: number) {
    const nyq = this.sr * 0.49;
    if (!(fc > 10)) fc = 10;
    else if (fc > nyq) fc = nyq;
    const g = Math.tan((Math.PI * fc) / this.sr);
    this.k = 1 / (q > 0.05 ? q : 0.05);
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  /** mode 0 = lp, 1 = bp (unity peak), 2 = hp */
  tick(v0: number, mode: number): number {
    const v3 = v0 - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    if (mode === 0) return v2;
    if (mode === 1) return v1 * this.k;
    return v0 - this.k * v1 - v2;
  }
}

const isFn = (p: P | undefined): p is (t: number) => number => typeof p === 'function';
const val = (p: P | undefined, t: number, d: number) => (p === undefined ? d : typeof p === 'number' ? p : p(t));

function polyblep(t: number, dt: number): number {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

// ---------------------------------------------------------------------------------------------
// Envelopes / curves. Each returns t -> value.
// ---------------------------------------------------------------------------------------------

export const E = {
  /** Linear attack `a`, exponential decay with time constant `d`. */
  perc: (a: number, d: number) => (t: number) => (t < a ? t / a : Math.exp(-(t - a) / d)),
  /** Linear attack, then decay that reaches exactly 0 after `d` (curved by `p`). */
  ad: (a: number, d: number, p = 2) => (t: number) => {
    if (t < a) return t / a;
    const x = 1 - (t - a) / d;
    return x > 0 ? Math.pow(x, p) : 0;
  },
  /** Attack, hold, release (raised cosine edges): a soft gate. */
  ahr: (a: number, h: number, r: number) => (t: number) => {
    if (t < a) return 0.5 - 0.5 * Math.cos((Math.PI * t) / a);
    if (t < a + h) return 1;
    const x = (t - a - h) / r;
    return x < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * x) : 0;
  },
  /** Piecewise linear through [t0, v0, t1, v1, ...]; holds the ends. */
  pts: (...tv: number[]) => (t: number) => {
    if (t <= tv[0]) return tv[1];
    for (let i = 2; i < tv.length; i += 2) {
      if (t <= tv[i]) {
        const t0 = tv[i - 2];
        const v0 = tv[i - 1];
        return v0 + ((tv[i + 1] - v0) * (t - t0)) / (tv[i] - t0 || 1);
      }
    }
    return tv[tv.length - 1];
  },
  /** Exponential glide v0 -> v1 over T, then hold. */
  exp: (v0: number, v1: number, T: number) => (t: number) => v0 * Math.pow(v1 / v0, t < T ? t / T : 1),
  lin: (v0: number, v1: number, T: number) => (t: number) => (t < T ? v0 + ((v1 - v0) * t) / T : v1),
  mul: (f: (t: number) => number, g: (t: number) => number) => (t: number) => f(t) * g(t),
  /** Sine LFO around 1 with the given depth (for tremolo / wobble). */
  lfo: (rate: number, depth: number, ph = 0) => (t: number) => 1 + depth * Math.sin(TAU * (rate * t + ph)),
};

/** MIDI note -> Hz. */
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ---------------------------------------------------------------------------------------------
// Synth: one render target.
// ---------------------------------------------------------------------------------------------

export class Synth {
  readonly buf: Float32Array;
  readonly sr: number;
  /** Seeded RNG: variations differ, but a given (id, variation) always renders identically. */
  readonly r: Rng;
  /** Seconds. */
  readonly dur: number;
  /** For loop recipes: final loop length (s). Use `q()` to snap periodic things to it. */
  loopLen = 0;

  constructor(len: number, sr: number, seed: number) {
    this.sr = sr;
    this.buf = new Float32Array(Math.max(1, Math.round(len * sr)));
    this.dur = this.buf.length / sr;
    this.r = mulberry32(seed);
  }

  /** Random in [a, b). */
  rr(a: number, b: number) {
    return a + (b - a) * this.r();
  }
  /** Snap a frequency so it completes a whole number of cycles in the loop (seamless loops). */
  q(f: number) {
    if (!this.loopLen) return f;
    return Math.max(1, Math.round(f * this.loopLen)) / this.loopLen;
  }

  /** Add one source -> filters -> envelope layer into the buffer. */
  layer(L: Layer): this {
    const sr = this.sr;
    const buf = this.buf;
    const at = L.at ?? 0;
    const i0 = Math.max(0, Math.round(at * sr));
    const len = L.dur !== undefined ? Math.round(L.dur * sr) : buf.length - i0;
    const i1 = Math.min(buf.length, i0 + len);
    if (i1 <= i0) return this;
    const r = this.r;
    const src = L.src;
    const fP = L.f ?? 440;
    const fConst = !isFn(fP);
    let f = val(fP, 0, 440);
    const aP = L.a ?? 1;
    const aConst = !isFn(aP);
    const aK = aConst ? (aP as number) : 0;
    const pw = L.pw ?? 0.5;
    const q = L.q ?? 0.707;
    const bq = L.bq ?? 2;
    const hp = L.hp !== undefined ? new SVF(sr) : null;
    const bp = L.bp !== undefined ? new SVF(sr) : null;
    const lp = L.lp !== undefined ? new SVF(sr) : null;
    const lpb = L.lp4 && lp ? new SVF(sr) : null;
    const vib = L.vib;
    const fm = L.fm;
    const drive = L.drive ?? 0;
    const dn = drive > 0 ? Math.tanh(drive) : 1;
    const rate = (L.rate ?? 200) / sr;
    let ph = L.ph ?? r();
    let mph = 0;
    // pink / brown state
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, br = 0;
    let crk = 0;
    const setFilters = (t: number) => {
      if (hp) hp.set(val(L.hp, t, 20), q);
      if (bp) bp.set(val(L.bp, t, 1000), bq);
      if (lp) {
        const c = val(L.lp, t, 20000);
        lp.set(c, q);
        if (lpb) lpb.set(c, 0.707);
      }
    };
    setFilters(0);
    const filtersDynamic = isFn(L.hp) || isFn(L.bp) || isFn(L.lp);
    for (let i = i0; i < i1; i++) {
      const n = i - i0;
      const t = n / sr;
      if (filtersDynamic && (n & 15) === 0) setFilters(t);
      let x = 0;
      if (src === 'noise' || src === 'pink' || src === 'brown' || src === 'crackle') {
        const w = r() * 2 - 1;
        if (src === 'noise') x = w;
        else if (src === 'pink') {
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          x = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        } else if (src === 'brown') {
          br = (br + 0.02 * w) / 1.02;
          x = br * 3.5;
        } else {
          // Sparse impulses with a 2-sample decay: grit, crackle, sand grains.
          if (r() < rate) crk = (r() < 0.5 ? -1 : 1) * (0.3 + 0.7 * r());
          x = crk;
          crk *= 0.35;
        }
      } else {
        if (!fConst) f = (fP as (t: number) => number)(t);
        let fi = f;
        if (vib) fi *= Math.pow(2, (vib[1] * Math.sin(TAU * vib[0] * t)) / 12);
        if (fm) {
          mph += (fi * fm[0]) / sr;
          if (mph >= 1) mph -= Math.floor(mph);
          fi *= 1 + val(fm[1], t, 0) * Math.sin(TAU * mph);
        }
        const dt = Math.abs(fi) / sr;
        ph += fi / sr;
        if (ph >= 1 || ph < 0) ph -= Math.floor(ph);
        if (src === 'sine') x = Math.sin(TAU * ph);
        else if (src === 'tri') x = 1 - 4 * Math.abs(ph - 0.5);
        else if (src === 'saw') x = 2 * ph - 1 - polyblep(ph, dt);
        else {
          x = ph < pw ? 1 : -1;
          x += polyblep(ph, dt);
          let p2 = ph - pw;
          if (p2 < 0) p2 += 1;
          x -= polyblep(p2, dt);
        }
      }
      if (hp) x = hp.tick(x, 2);
      if (bp) x = bp.tick(x, 1);
      if (lp) {
        x = lp.tick(x, 0);
        if (lpb) x = lpb.tick(x, 0);
      }
      if (drive > 0) x = Math.tanh(x * drive) / dn;
      buf[i] += x * (aConst ? aK : (aP as (t: number) => number)(t));
    }
    return this;
  }

  /** Karplus-Strong plucked string. `t60` = seconds to decay 60 dB; `bright` 0..1. */
  ks(o: { at?: number; f: number; dur: number; a?: number; t60?: number; bright?: number; pick?: number }): this {
    const sr = this.sr;
    const P = sr / o.f;
    const N = Math.max(2, Math.floor(P - 0.5));
    const frac = P - 0.5 - N;
    const C = (1 - frac) / (1 + frac);
    const g = Math.pow(0.001, 1 / (o.f * (o.t60 ?? 2)));
    const bright = o.bright ?? 0.6;
    const line = new Float32Array(N + 2);
    // Excitation: one period of noise, low-passed by brightness, comb-filtered by pick position.
    let lpS = 0;
    const lpK = 0.15 + 0.85 * bright;
    for (let i = 0; i < N; i++) {
      lpS += lpK * (this.r() * 2 - 1 - lpS);
      line[i] = lpS;
    }
    const pick = Math.floor(N * (o.pick ?? 0.13));
    if (pick > 0) for (let i = N - 1; i >= pick; i--) line[i] -= line[i - pick] * 0.9;
    let mean = 0;
    for (let i = 0; i < N; i++) mean += line[i];
    mean /= N;
    for (let i = 0; i < N; i++) line[i] -= mean;
    const buf = this.buf;
    const i0 = Math.round((o.at ?? 0) * sr);
    const i1 = Math.min(buf.length, i0 + Math.round(o.dur * sr));
    const amp = o.a ?? 1;
    let idx = 0;
    let prev = 0;
    let apX = 0;
    let apY = 0;
    // Damping: blend of 2-point average (classic KS) weighted by brightness.
    const s = 0.5 - 0.15 * bright;
    for (let i = i0; i < i1; i++) {
      const cur = line[idx];
      const avg = (1 - s) * cur + s * prev;
      prev = cur;
      // Fractional delay all-pass for accurate tuning.
      const y = C * avg + apX - C * apY;
      apX = avg;
      apY = y;
      line[idx] = y * g;
      idx++;
      if (idx >= N) idx = 0;
      buf[i] += cur * amp;
    }
    return this;
  }

  /** Sum of exponentially decaying sine partials: bells, glass, metal, chimes. */
  modes(o: { at?: number; f: number; ratios: number[]; decays: number[] | number; amps?: number[]; a?: number; dur?: number; attack?: number }): this {
    const sr = this.sr;
    const i0 = Math.round((o.at ?? 0) * sr);
    const i1 = Math.min(this.buf.length, i0 + Math.round((o.dur ?? this.dur) * sr));
    const att = o.attack ?? 0.001;
    for (let k = 0; k < o.ratios.length; k++) {
      const fk = o.f * o.ratios[k];
      if (fk >= sr * 0.48) continue;
      const d = Array.isArray(o.decays) ? o.decays[k] ?? o.decays[o.decays.length - 1] : o.decays / (1 + k * 0.5);
      const ak = (o.amps ? o.amps[k] ?? 0.3 : 1 / (1 + k)) * (o.a ?? 1);
      const w = (TAU * fk) / sr;
      const decayK = Math.exp(-1 / (d * sr));
      let env = ak;
      let ph = this.r() * TAU;
      // Recursive oscillator would drift; plain sin is fine offline.
      for (let i = i0; i < i1; i++) {
        const n = i - i0;
        const atk = n < att * sr ? n / (att * sr) : 1;
        this.buf[i] += Math.sin(ph) * env * atk;
        ph += w;
        env *= decayK;
        if (env < 1e-5) break;
      }
    }
    return this;
  }

  /**
   * Formant voice: glottal saw (+ breath) through three parallel band-passes. `vowel` returns
   * 0..1 blending between vowels `v0` and `v1` ([F1, F2, F3] each).
   */
  voice(o: {
    at?: number; dur: number; f0: P; a: P; v0: number[]; v1?: number[]; vowel?: P;
    breath?: number; rough?: number; vib?: [number, number]; bw?: number;
  }): this {
    const sr = this.sr;
    const i0 = Math.round((o.at ?? 0) * sr);
    const i1 = Math.min(this.buf.length, i0 + Math.round(o.dur * sr));
    const fs = [new SVF(sr), new SVF(sr), new SVF(sr)];
    const gains = [1, 0.55, 0.25];
    const v1 = o.v1 ?? o.v0;
    const breath = o.breath ?? 0.1;
    const rough = o.rough ?? 0;
    const bw = o.bw ?? 1;
    let ph = this.r();
    let jit = 0;
    for (let i = i0; i < i1; i++) {
      const n = i - i0;
      const t = n / sr;
      if ((n & 15) === 0) {
        const m = val(o.vowel, t, 0);
        for (let k = 0; k < 3; k++) {
          const F = o.v0[k] + (v1[k] - o.v0[k]) * m;
          fs[k].set(F, (F / (60 + 40 * k)) / bw);
        }
        if (rough > 0) jit = (this.r() * 2 - 1) * rough;
      }
      let f0 = val(o.f0, t, 120) * (1 + jit * 0.06);
      if (o.vib) f0 *= Math.pow(2, (o.vib[1] * Math.sin(TAU * o.vib[0] * t)) / 12);
      const dt = f0 / sr;
      ph += dt;
      if (ph >= 1) ph -= Math.floor(ph);
      const glott = 2 * ph - 1 - polyblep(ph, dt);
      const x = glott + (this.r() * 2 - 1) * breath;
      let y = 0;
      for (let k = 0; k < 3; k++) y += fs[k].tick(x, 1) * gains[k];
      this.buf[i] += y * val(o.a, t, 1) * 0.5;
    }
    return this;
  }

  /** Many tiny knocks scattered over a window: gravel, debris, rattles, grains. */
  debris(o: { at?: number; dur: number; n: number; f: [number, number]; a?: number; decay?: [number, number]; fall?: number; sine?: boolean }): this {
    const a = o.a ?? 1;
    const at = o.at ?? 0;
    const [d0, d1] = o.decay ?? [0.006, 0.03];
    for (let k = 0; k < o.n; k++) {
      // Bias toward the start (things fall, then settle) unless fall is 0.
      const u = Math.pow(this.r(), 1 + (o.fall ?? 1));
      const t = at + u * o.dur;
      const f = o.f[0] * Math.pow(o.f[1] / o.f[0], this.r());
      const d = this.rr(d0, d1);
      const amp = a * (0.3 + 0.7 * this.r()) * (1 - 0.6 * u);
      if (o.sine) {
        const env = E.perc(0.0005, d);
        this.layer({ at: t, dur: d * 6, src: 'sine', f, a: (x) => env(x) * amp, ph: 0 });
        this.layer({ at: t, dur: d * 6, src: 'sine', f: f * 1.51, a: (x) => env(x) * amp * 0.3, ph: 0 });
      } else this.layer({ at: t, dur: d * 6, src: 'noise', bp: f, bq: 4, a: E.mul(E.perc(0.0003, d), () => amp) });
    }
    return this;
  }

  // ------------------------------------------------------------------------------------------
  // Whole-buffer processing
  // ------------------------------------------------------------------------------------------

  filter(mode: 'lp' | 'hp' | 'bp', f: number, q = 0.707): this {
    const s = new SVF(this.sr);
    s.set(f, q);
    const m = mode === 'lp' ? 0 : mode === 'bp' ? 1 : 2;
    const b = this.buf;
    for (let i = 0; i < b.length; i++) b[i] = s.tick(b[i], m);
    return this;
  }

  /** Feedback echo with a darkening low-pass in the loop. */
  echo(time: number, fb: number, mix: number, lp = 3000): this {
    const sr = this.sr;
    const D = Math.max(1, Math.round(time * sr));
    const line = new Float32Array(D);
    const k = 1 - Math.exp((-TAU * lp) / sr);
    let s = 0;
    let idx = 0;
    const b = this.buf;
    for (let i = 0; i < b.length; i++) {
      const d = line[idx];
      s += k * (d - s);
      line[idx] = b[i] + s * fb;
      b[i] += s * mix;
      idx++;
      if (idx >= D) idx = 0;
    }
    return this;
  }

  /** Discrete reflections: [delay s, gain, low-pass Hz] each, from the dry signal. Desert slapback. */
  taps(list: [number, number, number][]): this {
    const sr = this.sr;
    const src = this.buf.slice();
    const b = this.buf;
    for (const [t, g, lp] of list) {
      const D = Math.round(t * sr);
      const k = 1 - Math.exp((-TAU * lp) / sr);
      let s1 = 0;
      let s2 = 0;
      for (let i = D; i < b.length; i++) {
        s1 += k * (src[i - D] - s1);
        s2 += k * (s1 - s2);
        b[i] += s2 * g;
      }
    }
    return this;
  }

  /** Short all-pass smear: turns clean taps into a diffuse tail. */
  diffuse(g = 0.6): this {
    const sr = this.sr;
    const b = this.buf;
    for (const ms of [4.7, 7.3, 11.9, 17.1]) {
      const D = Math.max(1, Math.round((ms / 1000) * sr));
      const line = new Float32Array(D);
      let idx = 0;
      for (let i = 0; i < b.length; i++) {
        const d = line[idx];
        const x = b[i];
        const y = -g * x + d;
        line[idx] = x + g * y;
        b[i] = y;
        idx++;
        if (idx >= D) idx = 0;
      }
    }
    return this;
  }

  drive(k: number): this {
    const n = Math.tanh(k);
    const b = this.buf;
    for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k) / n;
    return this;
  }

  dcblock(): this {
    let x1 = 0;
    let y1 = 0;
    const R = 1 - (TAU * 12) / this.sr;
    const b = this.buf;
    for (let i = 0; i < b.length; i++) {
      const x = b[i];
      const y = x - x1 + R * y1;
      x1 = x;
      y1 = y;
      b[i] = y;
    }
    return this;
  }

  fadeOut(sec: number): this {
    const b = this.buf;
    const n = Math.min(b.length, Math.round(sec * this.sr));
    for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n;
    return this;
  }

  fadeIn(sec: number): this {
    const b = this.buf;
    const n = Math.min(b.length, Math.round(sec * this.sr));
    for (let i = 0; i < n; i++) b[i] *= i / n;
    return this;
  }

  reverse(): this {
    this.buf.reverse();
    return this;
  }

  peak(): number {
    let p = 0;
    const b = this.buf;
    for (let i = 0; i < b.length; i++) {
      const v = Math.abs(b[i]);
      if (v > p) p = v;
    }
    return p;
  }

  normalize(target = 0.89): this {
    const p = this.peak();
    if (p > 1e-9 && Number.isFinite(p)) {
      const g = target / p;
      const b = this.buf;
      for (let i = 0; i < b.length; i++) b[i] *= g;
    }
    return this;
  }

  /** Replace any NaN / Inf with silence: a bad recipe must never poison the mix. */
  sanitize(): this {
    const b = this.buf;
    for (let i = 0; i < b.length; i++) if (!Number.isFinite(b[i])) b[i] = 0;
    return this;
  }
}

/**
 * Turn an over-long render into a seamless loop of length (len - x) by crossfading the last
 * `x` seconds over the start. Linear for correlated (tonal/periodic) content, equal power for noise.
 */
export function crossfadeLoop(buf: Float32Array, sr: number, x: number, linear: boolean): Float32Array {
  const X = Math.min(Math.round(x * sr), Math.floor(buf.length / 2));
  const L = buf.length - X;
  const out = buf.slice(0, L);
  for (let i = 0; i < X; i++) {
    const u = i / X;
    const fin = linear ? u : Math.sin((u * Math.PI) / 2);
    const fout = linear ? 1 - u : Math.cos((u * Math.PI) / 2);
    out[i] = buf[i] * fin + buf[L + i] * fout;
  }
  return out;
}

/** Shared xorshift for runtime noise (ambience timers etc). */
export function seedFrom(str: string, v: number): number {
  let h = 2166136261 ^ v;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h ^ (v * 0x9e3779b1)) >>> 0;
}
