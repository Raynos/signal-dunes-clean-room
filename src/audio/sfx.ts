// Sound recipes: id -> offline synthesis recipe. Each recipe is rendered (per variation) into a
// mono buffer once, then replayed by the engine. Everything is layered transient + body + tail;
// heavy things get a driven sub so the weight survives on a phone speaker (harmonics of the sub
// sit in the 100-300 Hz range the speaker can actually reproduce).

import { E, Synth, crossfadeLoop, mtof, seedFrom } from './synth';
import type { P } from './synth';
import { ROAD_PHRASES, ROAD_VOICES, VOICE_DUR, VOICE_PITCH, voiceInstrument, writeVoice, type VoiceName } from './voices';
import { FIELD_SOUNDS } from './fieldSounds';
import { LIFE_SOUNDS } from './lifeSounds';
import { MOUNTAIN_SOUNDS } from './mountainSounds';
import { SIGNAL_SOUNDS } from './signalSounds';
import { RESONANCE_SOUNDS } from './resonanceSounds';

export interface Recipe {
  /** Rendered length in seconds (for loops: the final loop length). */
  dur: number;
  /** Writes layers into the synth. `v` is the variation index. */
  r: (s: Synth, v: number) => void;
  /** Playback gain (buffers are peak-normalised, so this is the relative loudness). */
  vol?: number;
  /** Number of pre-rendered variations (default from duration). */
  vars?: number;
  /** Render sample rate. */
  sr?: number;
  /** Loop recipe: crossfade length (s). */
  loop?: number;
  /** Linear crossfade (tonal / periodic loops). */
  lin?: boolean;
  /** Max audible distance (m). Default 120. Huge sounds carry far. */
  far?: number;
  /** Individual reference radius (m) for cues that must read before their source closes. */
  ref?: number;
  /** Per-id concurrent voice cap and min retrigger interval (s). */
  max?: number;
  gap?: number;
  /** Random pitch spread (fraction), default 0.04. */
  pv?: number;
  /** Reverb send, default 0.12. */
  send?: number;
  /** Music duck amount 0..1 when this plays loud. */
  duck?: number;
  /** A critical sound protects this many seconds of the mix and gets voice-stealing priority. */
  focus?: number;
  /** UI sounds skip spatialisation and reverb. */
  ui?: boolean;
  /** Warm-up priority (lower renders first). */
  pri?: number;
}

const HI = 44100;
const MID = 32000;
const LO = 22050;

// ---------------------------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------------------------

type Fn = (t: number) => number;
const sc = (f: Fn, a: number): Fn => (t) => f(t) * a;
const perc = (a: number, d: number, amp = 1) => sc(E.perc(a, d), amp);
const ahr = (a: number, h: number, r: number, amp = 1) => sc(E.ahr(a, h, r), amp);

const GLASS = [1, 2.32, 4.25, 6.63, 9.38];
const METAL = [1, 2.76, 5.4, 8.93, 1.47, 3.61];
const WOOD = [1, 2.57, 4.21];
const BELL = [1, 2, 2.42, 3.01, 4.1, 5.43];
const CRYSTAL = [1, 2.0, 3.0, 4.18, 5.4];

const V_A = [730, 1090, 2440];
const V_O = [570, 840, 2410];
const V_U = [300, 870, 2240];
const V_E = [530, 1840, 2480];
const V_GROWL = [420, 820, 2200];

/** Pitched sine drop with drive: the weight under every impact. */
function thump(s: Synth, at: number, f0: number, f1: number, d: number, a = 1, drive = 1.8) {
  s.layer({ at, dur: d * 7, src: 'sine', f: E.exp(f0, f1, d * 2), a: perc(0.0015, d, a), drive, ph: 0 });
  s.layer({ at, dur: d * 5, src: 'sine', f: E.exp(f0 * 2, f1 * 2, d * 2), a: perc(0.001, d * 0.6, a * 0.25), ph: 0 });
}
/** Razor transient. */
function click(s: Synth, at: number, a = 1, hp = 2500, d = 0.003) {
  s.layer({ at, dur: d * 10 + 0.002, src: 'noise', hp, a: perc(0.0002, d, a) });
}
function burst(s: Synth, at: number, d: number, a: number, f: { lp?: P; hp?: P; bp?: P; bq?: number }, atk = 0.001) {
  s.layer({ at, dur: d * 7 + atk, src: 'noise', ...f, a: perc(atk, d, a) });
}
function whoosh(s: Synth, at: number, dur: number, f0: number, f1: number, a = 1, bq = 1.2, peak = 0.5) {
  s.layer({ at, dur, src: 'noise', bp: E.exp(f0, f1, dur), bq, a: ahr(dur * peak, 0, dur * (1 - peak), a) });
}
function grit(s: Synth, at: number, d: number, a: number, rate = 3000, bp = 2500) {
  s.layer({ at, dur: d * 7, src: 'crackle', rate, bp, bq: 0.8, a: perc(0.002, d, a) });
}
function bell(s: Synth, at: number, f: number, a = 1, decay = 1, ratios = BELL, amps?: number[]) {
  s.modes({ at, f, ratios, decays: ratios.map((_, k) => decay / (1 + k * 0.7)), amps: amps ?? ratios.map((_, k) => 1 / (1 + k * 0.9)), a, attack: 0.0015 });
}
/** Glass / crystal scatter. */
function tinkle(s: Synth, at: number, dur: number, n: number, a: number, lo = 2500, hi = 8000) {
  s.debris({ at, dur, n, f: [lo, hi], a, decay: [0.03, 0.2], sine: true, fall: 0.6 });
}
/** Detuned saw stack through a low-pass: brass. */
function brass(s: Synth, at: number, f: number, dur: number, a = 1, bright = 2200) {
  const env = ahr(0.04, dur - 0.2, 0.35, a);
  const cut = E.pts(0, 250, 0.06, bright, dur * 0.6, bright * 0.55, dur + 0.3, 300);
  for (const d of [1, 1.006, 0.995]) s.layer({ at, dur: dur + 0.4, src: 'saw', f: f * d, lp: cut, q: 1.2, a: sc(env, 0.33), drive: 1.4 });
}
/** Breath-glottal voice with standard defaults. */
function vox(s: Synth, at: number, dur: number, f0: P, a: P, v0: number[], v1?: number[], vowel?: P, breath = 0.2, rough = 0.2, vib?: [number, number]) {
  s.voice({ at, dur, f0, a, v0, v1, vowel, breath, rough, vib });
}

function step(kind: string) {
  return (s: Synth) => {
    switch (kind) {
      case 'sand':
        grit(s, 0, 0.035, 0.8, 2600, 2600);
        burst(s, 0.002, 0.04, 0.6, { lp: 700 }, 0.004);
        thump(s, 0, 95, 55, 0.03, 0.5, 1.2);
        burst(s, 0.02, 0.06, 0.18, { bp: E.exp(1600, 800, 0.08), bq: 1 }, 0.01);
        break;
      case 'rock':
        click(s, 0, 0.6, 3000);
        s.modes({ f: s.rr(900, 1400), ratios: [1, 1.8, 2.9], decays: [0.02, 0.012, 0.008], a: 0.5 });
        thump(s, 0, 125, 70, 0.025, 0.7);
        grit(s, 0.004, 0.02, 0.25, 1500, 3500);
        break;
      case 'salt':
        s.layer({ dur: 0.2, src: 'crackle', rate: 6000, hp: 3000, a: perc(0.002, 0.03) });
        burst(s, 0, 0.02, 0.4, { bp: 5000, bq: 1 });
        thump(s, 0, 100, 60, 0.02, 0.4, 1.2);
        break;
      case 'road':
        burst(s, 0, 0.03, 0.8, { lp: 1200 }, 0.002);
        thump(s, 0, 110, 60, 0.03, 0.8);
        grit(s, 0.003, 0.03, 0.3, 1200, 2000);
        break;
      case 'soil':
        burst(s, 0, 0.04, 0.8, { lp: 600 }, 0.004);
        thump(s, 0, 80, 50, 0.04, 0.8, 1.2);
        s.layer({ dur: 0.2, src: 'crackle', rate: 500, lp: 1500, a: perc(0.003, 0.04, 0.2) });
        break;
      case 'water':
        s.layer({ dur: 0.3, src: 'noise', bp: E.exp(2500, 700, 0.12), bq: 1, a: sc(E.ad(0.005, 0.15), 0.7) });
        s.layer({ dur: 0.3, src: 'noise', lp: 400, a: ahr(0.02, 0.02, 0.12, 0.5) });
        for (let i = 0; i < 4; i++) {
          s.layer({ at: s.rr(0.01, 0.09), dur: 0.05, src: 'sine', f: E.exp(s.rr(500, 900), s.rr(1200, 2200), 0.03), a: perc(0.002, 0.015, 0.25) });
        }
        break;
      case 'ash':
        burst(s, 0, 0.05, 0.8, { lp: 500 }, 0.006);
        s.layer({ dur: 0.15, src: 'pink', lp: 1500, a: perc(0.003, 0.03, 0.3) });
        thump(s, 0, 70, 45, 0.03, 0.4, 1.2);
        break;
      default: // scree
        s.debris({ dur: 0.12, n: 9, f: [1500, 4500], a: 0.7, decay: [0.004, 0.015] });
        burst(s, 0, 0.08, 0.3, { bp: 1800, bq: 1 }, 0.005);
        thump(s, 0, 100, 60, 0.025, 0.5);
    }
  };
}

// ---------------------------------------------------------------------------------------------
// Recipes
// ---------------------------------------------------------------------------------------------

const STEP: Partial<Recipe> = { vol: 0.32, vars: 4, gap: 0.05, max: 4, pv: 0.08, send: 0.04, pri: 0, sr: MID };

function voiceStrike(voice: VoiceName): Recipe {
  return {
    dur: VOICE_DUR[voice], vol: voice === 'heart' ? 1 : .73, far: voice === 'heart' ? 480 : 95,
    gap: .18, pv: 0, send: .24, focus: 1.1, pri: 0, vars: 1, sr: LO,
    r: (s) => {
      writeVoice(s, voice, VOICE_PITCH[voice]);
      s.fadeOut(.12);
    },
  };
}

export const SFX: Record<string, Recipe> = {
  ...FIELD_SOUNDS,
  ...LIFE_SOUNDS,
  ...MOUNTAIN_SOUNDS,
  ...SIGNAL_SOUNDS,
  ...RESONANCE_SOUNDS,
  ...Object.fromEntries(ROAD_VOICES.map((voice) => [voiceInstrument(voice), voiceStrike(voice)])),
  voice_heart: voiceStrike('heart'),
  ...Object.fromEntries(ROAD_VOICES.map((voice) => [`voice_call_${voice}`, {
    dur: 5.2, vol: .95, far: 2600, gap: 1.2, pv: 0, send: .34, duck: 1, pri: 1, vars: 1, sr: LO,
    r: (s: Synth) => {
      for (const [beat, midi, length, strength] of ROAD_PHRASES[voice]) {
        writeVoice(s, voice, midi, .05 + beat * .86, .27 + length * .92, strength);
      }
      s.fadeOut(.28);
    },
  } satisfies Recipe])),
  // --- movement -----------------------------------------------------------------------------
  step_sand: { ...STEP, dur: 0.22, r: step('sand') },
  step_rock: { ...STEP, dur: 0.2, r: step('rock'), vol: 0.35 },
  step_salt: { ...STEP, dur: 0.2, r: step('salt'), vol: 0.3 },
  step_road: { ...STEP, dur: 0.2, r: step('road') },
  step_soil: { ...STEP, dur: 0.22, r: step('soil') },
  step_water: { ...STEP, dur: 0.32, r: step('water'), vol: 0.34 },
  step_ash: { ...STEP, dur: 0.22, r: step('ash'), vol: 0.3 },
  step_scree: { ...STEP, dur: 0.25, r: step('scree'), vol: 0.34 },
  jump: {
    dur: 0.3, vol: 0.35, pri: 0, r: (s) => {
      whoosh(s, 0, 0.2, 600, 1500, 0.6, 1.5, 0.2);
      grit(s, 0, 0.03, 0.35, 2000, 2200);
      thump(s, 0, 80, 55, 0.025, 0.3, 1.2);
    },
  },
  land_water: {
    dur:.75,vol:.59,pri:0,r:(s)=>{
      thump(s,0,99,47,.081,.68);
      s.layer({dur:.35,src:'noise',bp:E.exp(1840,390,.19),bq:.67,a:sc(E.ad(.006,.17),.57)});
      s.layer({dur:.58,src:'noise',lp:E.exp(3400,550,.3),a:ahr(.026,.026,.32,.53)});
      for(let i=0;i<11;i++){
        const start=s.rr(.019,.48);
        const f=s.rr(410,980);
        s.layer({at:start,dur:.083,src:'sine',f:E.exp(f,f*s.rr(1.31,2.46),.056),
          a:perc(.002,.019,s.rr(.08,.21)*(1.-start))});
      }
    },
  },
  land_soft: {
    dur: 0.4, vol: 0.45, pri: 0, r: (s) => {
      thump(s, 0, 90, 50, 0.05, 1);
      burst(s, 0, 0.08, 0.7, { lp: 900 }, 0.003);
      grit(s, 0.003, 0.05, 0.3);
      whoosh(s, 0, 0.15, 900, 500, 0.2);
    },
  },
  land_hard: {
    dur: 0.8, vol: 0.75, duck: 0.2, pri: 0, r: (s) => {
      thump(s, 0, 70, 32, 0.12, 1, 2.4);
      burst(s, 0, 0.15, 0.9, { lp: 600 }, 0.002);
      s.debris({ at: 0.01, dur: 0.3, n: 12, f: [800, 3000], a: 0.4 });
      grit(s, 0.002, 0.08, 0.4, 4000, 3000);
    },
  },
  dodge: {
    dur: 0.38, vol: 0.5, pri: 0, r: (s) => {
      whoosh(s, 0, 0.2, 400, 2200, 0.8, 1.2, 0.3);
      s.layer({ dur: 0.18, src: 'noise', bp: 900, bq: 1.5, a: E.mul(ahr(0.02, 0.05, 0.1, 0.4), E.lfo(s.rr(22, 32), 0.6)) });
      burst(s, 0.22, 0.05, 0.4, { lp: 1500 }, 0.003);
      grit(s, 0.22, 0.04, 0.25);
    },
  },
  slide_start: {
    dur: 0.5, vol: 0.55, r: (s) => {
      whoosh(s, 0, 0.35, 800, 2200, 0.9, 1, 0.2);
      s.layer({ dur: 0.45, src: 'crackle', rate: 5000, bp: E.exp(2000, 3500, 0.3), bq: 0.8, a: ahr(0.05, 0.1, 0.25, 0.6) });
      thump(s, 0, 75, 45, 0.05, 0.5, 1.2);
    },
  },
  slide_loop: {
    dur: 3, loop: 0.4, vars: 1, vol: 0.5, r: (s) => {
      const w = s.q(1.33);
      const w2 = s.q(0.67);
      s.layer({ src: 'noise', bp: (t) => 1800 + 300 * Math.sin(6.283 * w2 * t), bq: 0.7, a: (t) => 0.7 * (1 + 0.25 * Math.sin(6.283 * w * t)) });
      s.layer({ src: 'crackle', rate: 4000, bp: 3500, bq: 0.8, a: 0.5 });
      s.layer({ src: 'brown', lp: 300, a: 0.5 });
      s.layer({ src: 'crackle', rate: 9000, hp: 6000, a: 0.15 });
    },
  },
  launch: {
    dur: 1.1, vol: 0.7, duck: 0.15, r: (s) => {
      whoosh(s, 0, 0.9, 300, 2500, 1, 1, 0.45);
      s.layer({ dur: 1, src: 'brown', lp: E.exp(200, 900, 0.7), a: ahr(0.3, 0.1, 0.5, 0.8) });
      s.layer({ dur: 0.7, src: 'crackle', rate: 6000, hp: 3000, a: ahr(0.05, 0.1, 0.4, 0.5) });
      thump(s, 0, 70, 40, 0.08, 0.6);
    },
  },
  grapple_zip: {
    dur: 0.6, vol: 0.55, r: (s) => {
      s.layer({ dur: 0.5, src: 'noise', bp: E.exp(1200, 3500, 0.45), bq: 3, a: ahr(0.05, 0.2, 0.2, 0.7) });
      s.layer({ dur: 0.5, src: 'saw', f: E.exp(90, 170, 0.45), lp: 1200, a: E.mul(ahr(0.05, 0.2, 0.2, 0.25), E.lfo(40, 0.6)) });
      whoosh(s, 0, 0.5, 400, 1400, 0.5);
    },
  },
  grapple_land: {
    dur: 0.5, vol: 0.6, r: (s) => {
      thump(s, 0, 90, 45, 0.07, 1);
      burst(s, 0, 0.08, 0.6, { lp: 1500 });
      s.modes({ f: s.rr(500, 700), ratios: WOOD, decays: 0.05, a: 0.3 });
      s.layer({ dur: 0.2, src: 'noise', bp: 900, bq: 1.4, a: E.mul(ahr(0.01, 0.05, 0.1, 0.3), E.lfo(26, 0.6)) });
    },
  },
  cloth: {
    dur: 0.3, vol: 0.3, vars: 4, gap: 0.05, r: (s) => {
      s.layer({ dur: 0.28, src: 'noise', bp: E.exp(700, 1400, 0.2), bq: 1.3, a: E.mul(ahr(0.04, 0.05, 0.15, 0.7), E.lfo(s.rr(18, 30), 0.6)) });
      s.layer({ dur: 0.25, src: 'noise', hp: 3000, a: ahr(0.03, 0.03, 0.12, 0.2) });
    },
  },
  draw_blade: {
    dur: 0.5, vol: 0.4, r: (s) => {
      s.layer({ dur: 0.35, src: 'noise', bp: E.exp(3000, 6000, 0.3), bq: 4, a: ahr(0.05, 0.15, 0.12, 0.5) });
      s.modes({ at: 0.28, f: s.rr(2200, 2600), ratios: METAL, decays: 0.35, a: 0.4 });
      click(s, 0.28, 0.5);
    },
  },
  holster: {
    dur: 0.35, vol: 0.35, r: (s) => {
      s.layer({ dur: 0.2, src: 'noise', bp: 1100, bq: 1.2, a: E.mul(ahr(0.03, 0.04, 0.1, 0.4), E.lfo(24, 0.5)) });
      s.modes({ at: 0.15, f: s.rr(700, 900), ratios: WOOD, decays: 0.04, a: 0.4 });
      thump(s, 0.15, 140, 90, 0.02, 0.4, 1.2);
    },
  },

  // --- melee --------------------------------------------------------------------------------
  swing_light: {
    dur: 0.28, vol: 0.5, vars: 4, max: 4, gap: 0.04, pri: 0, r: (s) => {
      const f0 = s.rr(500, 700);
      const f1 = s.rr(2000, 2800);
      whoosh(s, 0, 0.2, f0, f1, 1, 2, 0.35);
      s.layer({ dur: 0.2, src: 'noise', bp: E.exp(f0 * 1.6, f1 * 1.4, 0.2), bq: 9, a: ahr(0.07, 0, 0.12, 0.3) });
      s.layer({ dur: 0.2, src: 'noise', lp: 500, a: ahr(0.06, 0, 0.12, 0.3) });
    },
  },
  swing_heavy: {
    dur: 0.5, vol: 0.7, vars: 3, pri: 0, r: (s) => {
      whoosh(s, 0, 0.42, 250, 1600, 1, 1.4, 0.4);
      s.layer({ dur: 0.42, src: 'brown', lp: E.exp(150, 500, 0.3), a: ahr(0.15, 0, 0.25, 0.7) });
      s.layer({ dur: 0.4, src: 'noise', bp: E.exp(500, 2400, 0.35), bq: 8, a: ahr(0.16, 0, 0.2, 0.25) });
    },
  },
  swing_spear: {
    dur: 0.28, vol: 0.5, vars: 3, pri: 0, r: (s) => {
      whoosh(s, 0, 0.13, 900, 3000, 1, 2.5, 0.25);
      s.layer({ dur: 0.1, src: 'noise', bp: 1500, bq: 1.5, a: E.mul(ahr(0.01, 0.03, 0.05, 0.3), E.lfo(30, 0.6)) });
      s.modes({ f: s.rr(200, 250), ratios: [1, 2.7], decays: 0.06, a: 0.15 });
    },
  },
  swing_daggers: {
    dur: 0.16, vol: 0.38, vars: 4, gap: 0.02, max: 6, pri: 0, r: (s) => {
      whoosh(s, 0, 0.09, 1500, 4500, 1, 3, 0.3);
      s.modes({ at: 0.005, f: s.rr(3000, 4000), ratios: [1, 1.5, 2.4], decays: 0.07, a: 0.12 });
    },
  },
  swing_maul: {
    dur: 0.65, vol: 0.75, vars: 3, pri: 0, r: (s) => {
      whoosh(s, 0, 0.58, 150, 900, 1, 1, 0.45);
      s.layer({ dur: 0.6, src: 'brown', lp: 300, a: ahr(0.25, 0, 0.3, 0.9) });
      s.layer({ dur: 0.5, src: 'sine', f: E.exp(60, 90, 0.4), a: ahr(0.25, 0, 0.2, 0.3), drive: 2 });
    },
  },
  hit_flesh: {
    dur: 0.28, vol: 0.75, duck: 0.1, max: 6, gap: 0.02, vars: 4, pri: 0, r: (s) => {
      thump(s, 0, 120, 60, 0.05, 1, 2);
      burst(s, 0, 0.04, 0.9, { lp: 1800 });
      s.layer({ dur: 0.15, src: 'noise', bp: E.exp(1200, 500, 0.08), bq: 3, a: perc(0.002, 0.05, 0.5) });
      click(s, 0, 0.4, 3000);
    },
  },
  hit_chitin: {
    dur: 0.32, vol: 0.75, duck: 0.1, max: 6, gap: 0.02, vars: 4, pri: 0, r: (s) => {
      click(s, 0, 0.8, 2500);
      s.layer({ dur: 0.2, src: 'crackle', rate: 8000, hp: 1500, a: perc(0.001, 0.03, 0.8) });
      s.modes({ f: s.rr(700, 1000), ratios: [1, 2.3, 3.9], decays: 0.04, a: 0.5 });
      thump(s, 0, 140, 70, 0.04, 0.7);
      burst(s, 0, 0.03, 0.4, { bp: 3000, bq: 1.5 });
    },
  },
  hit_stone: {
    dur: 0.5, vol: 0.8, duck: 0.15, max: 5, gap: 0.02, vars: 3, pri: 0, r: (s) => {
      thump(s, 0, 100, 50, 0.07, 1, 2);
      s.modes({ f: s.rr(300, 450), ratios: [1, 2.1, 3.4], decays: 0.06, a: 0.6 });
      s.debris({ at: 0.005, dur: 0.3, n: 10, f: [600, 2500], a: 0.5 });
      click(s, 0, 0.6);
    },
  },
  hit_glass: {
    dur: 0.9, vol: 0.7, max: 5, gap: 0.02, vars: 3, pri: 1, send: 0.2, r: (s) => {
      click(s, 0, 0.8, 4000);
      s.modes({ f: s.rr(1800, 2600), ratios: GLASS, decays: [0.25, 0.18, 0.12, 0.08, 0.05], amps: [0.6, 0.5, 0.4, 0.3, 0.2], a: 1 });
      tinkle(s, 0.01, 0.4, 10, 0.3, 3000, 7000);
      thump(s, 0, 160, 80, 0.03, 0.5);
    },
  },
  hit_armor: {
    dur: 0.7, vol: 0.75, max: 5, gap: 0.02, vars: 3, pri: 0, r: (s) => {
      click(s, 0, 0.8);
      s.modes({ f: s.rr(400, 600), ratios: METAL, decays: [0.25, 0.15, 0.1, 0.06, 0.2, 0.08], a: 0.7 });
      burst(s, 0, 0.03, 0.5, { bp: 3000, bq: 1 });
      thump(s, 0, 120, 60, 0.05, 0.7);
    },
  },
  hit_crit: {
    dur: 0.55, vol: 0.8, duck: 0.2, vars: 3, pri: 0, r: (s) => {
      click(s, 0, 1, 5000, 0.002);
      s.layer({ dur: 0.3, src: 'noise', bp: E.exp(6000, 2000, 0.1), bq: 1.2, a: perc(0.001, 0.06, 0.6) });
      s.layer({ dur: 0.5, src: 'sine', f: E.exp(2400, 1800, 0.3), a: perc(0.002, 0.18, 0.25) });
      thump(s, 0, 80, 35, 0.12, 1, 2.5);
    },
  },
  block: {
    dur: 0.8, vol: 0.7, vars: 3, gap: 0.03, pri: 0, r: (s) => {
      s.modes({ f: s.rr(700, 900), ratios: [1, 2.42, 3.98, 5.9, 1.51], decays: [0.3, 0.2, 0.12, 0.08, 0.25], a: 0.8 });
      click(s, 0, 1, 3000);
      burst(s, 0, 0.02, 0.6, { bp: 4000, bq: 1 });
      thump(s, 0, 150, 90, 0.03, 0.5);
    },
  },
  parry: {
    dur: 1.3, vol: 0.75, duck: 0.2, send: 0.3, vars: 2, pri: 1, r: (s) => {
      s.modes({ f: s.rr(1200, 1400), ratios: [1, 2.0, 2.76, 4.1, 5.4], decays: [0.9, 0.6, 0.4, 0.25, 0.15], a: 0.8 });
      click(s, 0, 1, 3000);
      s.layer({ dur: 0.5, src: 'sine', f: E.exp(2000, 3200, 0.3), a: ahr(0.005, 0.05, 0.4, 0.15) });
      thump(s, 0, 120, 70, 0.04, 0.4);
    },
  },
  slam: {
    dur: 1.5, vol: 0.95, duck: 0.4, far: 180, vars: 2, pri: 1, r: (s) => {
      thump(s, 0, 60, 28, 0.25, 1, 2.6);
      s.layer({ dur: 1.4, src: 'noise', lp: E.exp(1500, 200, 0.4), a: perc(0.002, 0.3, 0.9) });
      s.debris({ at: 0.01, dur: 0.8, n: 30, f: [500, 3000], a: 0.4 });
      s.layer({ dur: 0.8, src: 'crackle', rate: 2000, bp: 2000, a: perc(0.003, 0.2, 0.3) });
      whoosh(s, 0, 0.7, 400, 150, 0.4, 1, 0.1);
    },
  },

  // --- whip ---------------------------------------------------------------------------------
  whip_throw: {
    dur: 0.32, vol: 0.5, vars: 3, pri: 0, r: (s) => {
      whoosh(s, 0, 0.28, 300, 1200, 0.9, 1.5, 0.45);
      s.layer({ dur: 0.28, src: 'noise', bp: 700, bq: 1.5, a: E.mul(ahr(0.1, 0.05, 0.12, 0.3), E.lfo(35, 0.5)) });
    },
  },
  whip_crack: {
    // The iconic one: a supersonic N-wave snap, a hard body crack, then the desert slaps it back.
    dur: 0.65, vol: 0.9, duck: 0.2, send: 0.25, sr: HI, vars: 4, max: 3, gap: 0.05, pri: 0, r: (s) => {
      s.layer({ dur: 0.0009, src: 'sq', f: 1100, ph: 0, a: 1 });
      s.layer({ at: 0.0009, dur: 0.0007, src: 'sq', f: 1400, ph: 0.5, a: -0.6 });
      s.layer({ dur: 0.04, src: 'noise', hp: 1800, a: perc(0.0001, 0.005, 0.95) });
      s.layer({ dur: 0.1, src: 'noise', bp: s.rr(3000, 4200), bq: 1, a: perc(0.0004, 0.018, 0.7) });
      thump(s, 0, 420, 160, 0.008, 0.5, 2);
      s.drive(2.2);
      s.taps([[s.rr(0.075, 0.095), 0.35, 5000], [s.rr(0.17, 0.21), 0.18, 3000], [s.rr(0.3, 0.36), 0.08, 2000]]);
    },
  },
  whip_latch: {
    dur: 0.4, vol: 0.5, r: (s) => {
      s.layer({ dur: 0.25, src: 'noise', bp: E.exp(2000, 600, 0.15), bq: 2, a: perc(0.002, 0.1, 0.6) });
      s.layer({ dur: 0.3, src: 'saw', f: E.exp(140, 110, 0.2), lp: 900, a: perc(0.01, 0.12, 0.3) });
      thump(s, 0, 160, 90, 0.03, 0.5);
    },
  },
  whip_pull: {
    dur: 0.55, vol: 0.55, r: (s) => {
      s.layer({ dur: 0.45, src: 'saw', f: 90, vib: [14, 0.6], bp: 700, bq: 3, a: ahr(0.05, 0.15, 0.15, 0.5) });
      whoosh(s, 0, 0.4, 1500, 400, 0.6, 1.2, 0.4);
      thump(s, 0.3, 110, 60, 0.05, 0.5);
    },
  },

  // --- ranged -------------------------------------------------------------------------------
  bow_draw: {
    dur: 0.7, vol: 0.45, vars: 2, r: (s) => {
      s.layer({ dur: 0.65, src: 'sq', f: E.exp(22, 70, 0.6), pw: 0.08, bp: 900, bq: 6, a: ahr(0.1, 0.35, 0.15, 0.5) });
      s.layer({ dur: 0.65, src: 'sq', f: E.exp(24, 66, 0.6), pw: 0.06, bp: 2400, bq: 5, a: ahr(0.1, 0.35, 0.15, 0.25) });
      s.layer({ dur: 0.65, src: 'sine', f: E.exp(180, 260, 0.6), a: ahr(0.1, 0.4, 0.1, 0.05) });
      s.layer({ dur: 0.4, src: 'noise', bp: 1200, bq: 1.2, a: ahr(0.05, 0.1, 0.2, 0.2) });
    },
  },
  bow_release: {
    dur: 0.45, vol: 0.6, vars: 3, pri: 1, r: (s) => {
      s.modes({ f: s.rr(160, 200), ratios: [1, 2, 3, 4.1], decays: [0.15, 0.1, 0.07, 0.05], a: 0.7 });
      s.layer({ dur: 0.2, src: 'noise', bp: E.exp(3000, 800, 0.08), bq: 1.2, a: perc(0.001, 0.05, 1) });
      thump(s, 0, 110, 70, 0.03, 0.5);
      click(s, 0, 0.4);
    },
  },
  arrow_fly: {
    dur: 0.6, vol: 0.35, r: (s) => {
      s.layer({ dur: 0.55, src: 'noise', bp: E.exp(2500, 1600, 0.5), bq: 6, a: E.mul(ahr(0.05, 0.1, 0.35, 0.5), E.lfo(s.rr(40, 60), 0.3)) });
      whoosh(s, 0, 0.5, 900, 600, 0.3);
    },
  },
  arrow_hit: {
    dur: 0.4, vol: 0.6, vars: 3, pri: 1, r: (s) => {
      thump(s, 0, 160, 80, 0.04, 1);
      click(s, 0, 0.7, 2000);
      s.modes({ f: s.rr(250, 320), ratios: [1, 2.6], decays: [0.12, 0.06], a: 0.3 });
      burst(s, 0, 0.04, 0.4, { lp: 1500 });
    },
  },
  arrow_stick: {
    dur: 0.55, vol: 0.45, vars: 3, r: (s) => {
      burst(s, 0, 0.04, 0.8, { lp: 1200 });
      thump(s, 0, 140, 90, 0.03, 0.6);
      s.layer({ dur: 0.45, src: 'sine', f: s.rr(130, 160), a: E.mul(perc(0.003, 0.15, 0.4), E.lfo(26, 0.8)) });
      grit(s, 0, 0.04, 0.3);
    },
  },
  rifle_shot: {
    // Crack + body boom + a long rolling echo off the dunes and mesas.
    dur: 3.6, vol: 1, duck: 0.6, far: 900, send: 0.12, vars: 3, max: 3, sr: MID, pri: 1, r: (s) => {
      s.layer({ dur: 0.0012, src: 'sq', f: 800, ph: 0, a: 1 });
      s.layer({ dur: 0.05, src: 'noise', hp: 2000, a: perc(0.0001, 0.004, 1) });
      thump(s, 0, 95, 38, 0.12, 1.2, 2.8);
      s.layer({ dur: 0.9, src: 'noise', lp: E.exp(4000, 300, 0.2), a: perc(0.001, 0.12, 1) });
      s.layer({ dur: 1.4, src: 'brown', lp: 400, a: perc(0.003, 0.35, 0.8) });
      s.drive(1.8);
      const j = () => s.rr(0.9, 1.15);
      const echoes: [number, number, number][] = [
        [0.32 * j(), 0.34, 1800], [0.55 * j(), 0.27, 1300], [0.84 * j(), 0.22, 1000],
        [1.2 * j(), 0.16, 800], [1.62 * j(), 0.1, 600], [2.1 * j(), 0.06, 500],
      ];
      const dry = s.buf.slice();
      s.taps(echoes);
      for (let i = 0; i < dry.length; i++) s.buf[i] -= dry[i];
      s.diffuse(0.55);
      for (let i = 0; i < dry.length; i++) s.buf[i] += dry[i];
      s.layer({ at: 0.2, dur: 3.2, src: 'brown', lp: 120, a: ahr(0.3, 0.5, 2.2, 0.25) });
    },
  },
  rifle_bolt: {
    dur: 0.45, vol: 0.45, vars: 2, r: (s) => {
      s.modes({ f: 2500, ratios: [1, 1.7, 2.9], decays: 0.02, a: 0.6 });
      click(s, 0, 0.6, 3000);
      s.layer({ at: 0.05, dur: 0.12, src: 'noise', bp: 3000, bq: 2, a: ahr(0.03, 0.04, 0.04, 0.25) });
      s.modes({ at: 0.18, f: 1900, ratios: [1, 1.8, 3.1], decays: 0.03, a: 0.7 });
      click(s, 0.18, 0.7, 2500);
      thump(s, 0.18, 200, 120, 0.02, 0.3, 1.2);
    },
  },
  rifle_reload: {
    dur: 1.15, vol: 0.45, vars: 1, r: (s) => {
      for (const t of [0, 0.25, 0.55, 0.82]) {
        s.modes({ at: t, f: s.rr(1600, 2600), ratios: [1, 1.8, 3.1], decays: 0.025, a: 0.6 });
        click(s, t, 0.6, 3000);
      }
      s.layer({ at: 0.3, dur: 0.22, src: 'noise', bp: 2600, bq: 2, a: ahr(0.05, 0.1, 0.06, 0.25) });
      thump(s, 0.82, 180, 100, 0.03, 0.4, 1.2);
    },
  },
  repeater_shot: {
    dur: 0.5, vol: 0.6, gap: 0.03, max: 4, vars: 4, pri: 1, r: (s) => {
      thump(s, 0, 140, 80, 0.03, 0.8);
      s.layer({ dur: 0.15, src: 'noise', bp: 2500, bq: 1, a: perc(0.001, 0.03, 1) });
      s.modes({ f: s.rr(280, 320), ratios: [1, 2, 3], decays: 0.08, a: 0.4 });
      click(s, 0.02, 0.5, 3000);
      s.taps([[0.09, 0.15, 3000], [0.21, 0.07, 2000]]);
    },
  },
  repeater_reload: {
    dur: 0.75, vol: 0.45, vars: 1, r: (s) => {
      let t = 0;
      for (let i = 0; i < 6; i++) {
        s.modes({ at: t, f: s.rr(2200, 2800), ratios: [1, 2.2], decays: 0.015, a: 0.5 });
        click(s, t, 0.4, 3500);
        t += 0.05 + i * 0.012;
      }
      s.modes({ at: 0.6, f: 1200, ratios: METAL, decays: 0.05, a: 0.6 });
      thump(s, 0.6, 180, 100, 0.03, 0.4);
    },
  },
  ricochet: {
    dur: 0.65, vol: 0.5, vars: 4, r: (s) => {
      s.layer({ dur: 0.6, src: 'sine', f: E.exp(s.rr(3000, 4200), s.rr(1200, 1800), 0.5), fm: [0.03, 0.02], a: ahr(0.002, 0.02, 0.5, 0.4) });
      click(s, 0, 0.8, 3000);
      s.layer({ dur: 0.3, src: 'noise', bp: E.exp(5000, 2000, 0.3), bq: 2, a: perc(0.001, 0.06, 0.3) });
    },
  },
  dryfire: {
    dur: 0.12, vol: 0.4, ui: true, r: (s) => {
      s.modes({ f: 3000, ratios: [1, 2.2], decays: 0.015, a: 0.7 });
      click(s, 0, 0.5, 4000);
    },
  },

  // --- creatures ----------------------------------------------------------------------------
  skitter_chitter: {
    dur: 0.5, vol: 0.5, vars: 3, max: 3, gap: 0.1, r: (s) => {
      const n = 10 + Math.floor(s.r() * 8);
      const rate = s.rr(25, 35);
      for (let i = 0; i < n; i++) {
        const t = i / rate + s.rr(0, 0.006);
        const env = Math.sin((Math.PI * i) / n);
        burst(s, t, 0.004, env, { bp: s.rr(3000, 5000), bq: 3 }, 0.0003);
      }
      s.layer({ dur: n / rate, src: 'sq', f: s.rr(28, 34), pw: 0.1, bp: 2200, bq: 4, a: ahr(0.05, n / rate - 0.15, 0.1, 0.3) });
    },
  },
  skitter_attack: {
    dur: 0.38, vol: 0.6, vars: 3, r: (s) => {
      s.layer({ dur: 0.2, src: 'noise', hp: 3000, a: ahr(0.02, 0.05, 0.1, 0.6) });
      s.modes({ at: 0.12, f: 1800, ratios: [1, 2.3], decays: 0.02, a: 0.6 });
      s.modes({ at: 0.16, f: 1650, ratios: [1, 2.3], decays: 0.02, a: 0.6 });
      whoosh(s, 0.05, 0.15, 800, 2000, 0.4);
    },
  },
  skitter_die: {
    dur: 0.8, vol: 0.65, vars: 3, r: (s) => {
      s.layer({ dur: 0.15, src: 'crackle', rate: 9000, hp: 1500, a: perc(0.001, 0.04) });
      thump(s, 0, 130, 70, 0.04, 0.7);
      s.layer({ dur: 0.4, src: 'saw', f: E.exp(1400, 500, 0.3), bp: 1800, bq: 4, a: ahr(0.01, 0.05, 0.3, 0.3) });
      s.debris({ at: 0.15, dur: 0.6, n: 8, f: [2500, 5000], a: 0.3, decay: [0.003, 0.008] });
    },
  },
  jackal_growl: {
    dur: 1.15, vol: 0.55, vars: 2, r: (s) => {
      vox(s, 0, 1.1, E.pts(0, 85, 0.5, 95, 1, 80), ahr(0.15, 0.6, 0.3), V_GROWL, V_O, E.lfo(3, 0.5), 0.4, 0.8);
      s.layer({ dur: 1.1, src: 'brown', bp: 300, bq: 2, a: E.mul(ahr(0.15, 0.6, 0.3, 0.5), E.lfo(30, 0.7)) });
    },
  },
  jackal_yip: {
    dur: 0.28, vol: 0.55, vars: 3, gap: 0.08, r: (s) => {
      vox(s, 0, 0.25, E.exp(s.rr(800, 1000), 600, 0.12), ahr(0.01, 0.04, 0.1), [800, 1400, 2800], [500, 1000, 2500], E.lin(0, 1, 0.15), 0.2, 0.1);
      burst(s, 0, 0.04, 0.3, { bp: 2000, bq: 1 });
    },
  },
  jackal_howl: {
    dur: 2.7, vol: 0.6, far: 300, send: 0.4, vars: 2, r: (s) => {
      const k = s.rr(0.9, 1.1);
      vox(s, 0, 2.3, E.pts(0, 420 * k, 0.4, 680 * k, 1.4, 720 * k, 2.0, 520 * k), ahr(0.25, 1.2, 0.6), [350, 800, 2600], [700, 1200, 2600], E.pts(0, 0, 0.6, 1, 1.6, 0.3), 0.15, 0.05, [5.5, 0.3]);
      s.echo(0.25, 0.3, 0.3, 2500);
    },
  },
  jackal_die: {
    dur: 0.95, vol: 0.6, vars: 2, r: (s) => {
      vox(s, 0, 0.6, E.exp(1000, 350, 0.5), ahr(0.01, 0.1, 0.4), [800, 1300, 2700], V_O, E.lin(0, 1, 0.5), 0.3, 0.3);
      thump(s, 0.35, 90, 50, 0.05, 0.6);
      burst(s, 0.35, 0.06, 0.4, { lp: 900 });
    },
  },
  burrower_rumble: {
    dur: 3, loop: 0.5, vars: 1, vol: 0.7, far: 150, sr: LO, r: (s) => {
      s.layer({ src: 'brown', lp: 180, lp4: true, a: 0.9 });
      s.layer({ src: 'noise', bp: 600, bq: 0.8, a: (t) => 0.3 * (1 + 0.6 * Math.sin(6.283 * s.q(7) * t)) });
      s.layer({ src: 'crackle', rate: 1500, bp: 2500, a: 0.3 });
      s.layer({ src: 'sine', f: s.q(42), a: (t) => 0.3 * (1 + 0.5 * Math.sin(6.283 * s.q(1.33) * t)), drive: 2 });
    },
  },
  burrower_erupt: {
    dur: 1.5, vol: 0.85, duck: 0.3, far: 200, vars: 2, r: (s) => {
      thump(s, 0, 70, 30, 0.15, 1, 2.4);
      s.layer({ dur: 1.4, src: 'noise', lp: E.exp(3000, 500, 0.4), a: perc(0.003, 0.3) });
      s.layer({ dur: 1.4, src: 'crackle', rate: 6000, hp: 2000, a: ahr(0.01, 0.1, 0.6, 0.6) });
      s.debris({ at: 0.1, dur: 1.2, n: 20, f: [800, 2500], a: 0.25, fall: 0 });
      vox(s, 0.05, 0.9, E.exp(160, 90, 0.8), ahr(0.08, 0.4, 0.4, 0.5), V_GROWL, V_A, 0.5, 0.4, 1);
    },
  },
  burrower_die: {
    dur: 1.6, vol: 0.7, vars: 2, r: (s) => {
      vox(s, 0, 1.0, E.exp(500, 200, 0.8), ahr(0.02, 0.3, 0.6), V_A, V_U, E.lin(0, 1, 0.8), 0.4, 0.9);
      s.layer({ at: 0.2, dur: 1.3, src: 'noise', lp: 800, a: ahr(0.1, 0.2, 0.8, 0.7) });
      thump(s, 0.3, 70, 35, 0.12, 0.8);
    },
  },
  kite_screech: {
    dur: 0.85, vol: 0.6, far: 260, send: 0.3, vars: 3, r: (s) => {
      const k = s.rr(0.9, 1.15);
      const f0 = E.pts(0, 1400 * k, 0.15, 1800 * k, 0.6, 1300 * k);
      s.voice({ dur: 0.75, f0, a: ahr(0.03, 0.3, 0.3), v0: [900, 1700, 3200], breath: 0.5, rough: 0.5, bw: 1.5 });
      s.layer({ dur: 0.75, src: 'noise', bp: 3000, bq: 3, a: ahr(0.03, 0.3, 0.3, 0.4) });
      s.layer({ dur: 0.75, src: 'saw', f: f0, fm: [1.5, 0.3], bp: 2600, bq: 2, a: ahr(0.03, 0.3, 0.3, 0.2) });
    },
  },
  kite_dive: {
    dur: 1.5, vol: 0.6, far: 200, vars: 2, r: (s) => {
      s.layer({ dur: 1.4, src: 'noise', bp: E.exp(800, 3000, 1.2), bq: 4, a: ahr(0.6, 0.2, 0.4, 0.7) });
      whoosh(s, 0, 1.4, 300, 1200, 0.6, 1, 0.75);
      s.layer({ at: 1.0, dur: 0.4, src: 'noise', lp: 600, a: E.mul(ahr(0.05, 0.1, 0.2, 0.6), E.lfo(9, 0.9)) });
    },
  },
  kite_die: {
    dur: 1.3, vol: 0.6, vars: 2, r: (s) => {
      s.voice({ dur: 0.6, f0: E.exp(1700, 700, 0.5), a: ahr(0.01, 0.1, 0.4), v0: [900, 1700, 3200], breath: 0.5, rough: 0.6, bw: 1.5 });
      s.layer({ at: 0.2, dur: 0.7, src: 'noise', lp: 700, a: E.mul(ahr(0.05, 0.3, 0.3, 0.5), E.lfo(11, 0.9)) });
      thump(s, 0.9, 90, 45, 0.07, 0.8);
      burst(s, 0.9, 0.1, 0.5, { lp: 1000 });
    },
  },
  ray_cry: {
    // Thin rising keen: a narrow formant whistle that climbs, with airy breath.
    dur: 1.0, vol: 0.5, far: 260, send: 0.35, vars: 3, gap: 0.2, r: (s) => {
      const k = s.rr(0.9, 1.12);
      const f0 = E.pts(0, 900 * k, 0.6, 1500 * k, 0.85, 1600 * k);
      s.layer({ dur: 0.9, src: 'sine', f: f0, vib: [9, 0.25], a: ahr(0.15, 0.45, 0.25, 0.5) });
      s.layer({ dur: 0.9, src: 'saw', f: f0, bp: (t) => (f0 as Fn)(t) * 2, bq: 6, a: ahr(0.15, 0.45, 0.25, 0.25) });
      s.layer({ dur: 0.9, src: 'noise', bp: (t) => (f0 as Fn)(t) * 2.5, bq: 5, a: ahr(0.1, 0.5, 0.25, 0.2) });
      s.echo(0.21, 0.25, 0.25, 3000);
    },
  },
  ray_swoop: {
    // Air-ripping pass: a fast rising-then-falling band of noise with flutter from the wing edge.
    dur: 1.2, vol: 0.65, far: 220, duck: 0.15, vars: 3, r: (s) => {
      s.layer({ dur: 1.1, src: 'noise', bp: E.pts(0, 500, 0.55, 2600, 1.1, 700), bq: 2, a: ahr(0.5, 0.05, 0.5) });
      s.layer({ dur: 1.1, src: 'noise', bp: E.pts(0, 1200, 0.55, 4500, 1.1, 1500), bq: 5, a: E.mul(ahr(0.5, 0.05, 0.5, 0.35), E.lfo(s.rr(30, 45), 0.5)) });
      s.layer({ dur: 1.1, src: 'brown', lp: 500, a: ahr(0.45, 0.1, 0.5, 0.6) });
      s.layer({ dur: 1.1, src: 'crackle', rate: 4000, hp: 3000, a: ahr(0.5, 0.05, 0.4, 0.25) });
    },
  },
  ray_die: {
    dur: 1.4, vol: 0.6, vars: 2, r: (s) => {
      s.layer({ dur: 0.7, src: 'sine', f: E.exp(1700, 500, 0.6), vib: [12, 0.4], a: ahr(0.01, 0.15, 0.45, 0.5) });
      s.layer({ dur: 0.7, src: 'noise', bp: E.exp(3000, 800, 0.6), bq: 4, a: ahr(0.01, 0.15, 0.45, 0.3) });
      s.layer({ at: 0.15, dur: 0.6, src: 'noise', lp: 700, a: E.mul(ahr(0.05, 0.25, 0.3, 0.45), E.lfo(8, 0.9)) });
      thump(s, 0.9, 85, 42, 0.08, 0.8, 2);
      burst(s, 0.9, 0.12, 0.6, { lp: 1100 });
      grit(s, 0.9, 0.08, 0.35);
    },
  },
  strider_snort: {
    dur: 0.7, vol: 0.55, far: 160, vars: 3, gap: 0.3, r: (s) => {
      s.layer({ dur: 0.35, src: 'noise', bp: E.exp(1800, 700, 0.3), bq: 1.5, a: ahr(0.01, 0.08, 0.25) });
      s.layer({ dur: 0.35, src: 'brown', bp: 260, bq: 2, a: E.mul(ahr(0.01, 0.08, 0.25, 0.6), E.lfo(28, 0.8)) });
      vox(s, 0.3, 0.35, E.exp(110, 85, 0.3), ahr(0.03, 0.12, 0.18, 0.5), V_GROWL, undefined, undefined, 0.5, 0.9);
    },
  },
  strider_paw: {
    // The charge telegraph: two heavy hoof-scrapes that throw sand. Must read clearly.
    dur: 1.1, vol: 0.7, far: 180, vars: 3, r: (s) => {
      for (const t of [0, 0.48]) {
        thump(s, t, 95, 50, 0.06, 0.8, 2);
        s.layer({ at: t, dur: 0.35, src: 'noise', bp: E.exp(700, 2400, 0.25), bq: 1, a: ahr(0.02, 0.1, 0.2, 0.7) });
        s.layer({ at: t, dur: 0.4, src: 'crackle', rate: 6000, bp: 3000, a: ahr(0.02, 0.1, 0.25, 0.5) });
        s.debris({ at: t + 0.05, dur: 0.3, n: 8, f: [1200, 3500], a: 0.25 });
      }
    },
  },
  strider_charge: {
    // ~1.6 s of galloping thunder building to full stride (4 legs, fast double beats).
    dur: 1.7, vol: 0.85, far: 260, duck: 0.25, vars: 2, sr: LO, r: (s) => {
      let t = 0;
      let k = 0;
      while (t < 1.55) {
        const a = Math.min(1, 0.4 + t * 0.6);
        thump(s, t, s.rr(70, 85), 38, 0.07, a, 2.4);
        burst(s, t, 0.05, a * 0.5, { lp: 1200 });
        grit(s, t, 0.05, a * 0.35);
        t += k % 2 === 0 ? 0.09 : Math.max(0.16, 0.3 - t * 0.08);
        k++;
      }
      s.layer({ dur: 1.7, src: 'brown', lp: 300, a: ahr(0.6, 0.6, 0.4, 0.5) });
      vox(s, 0.05, 0.8, E.pts(0, 120, 0.4, 160, 0.8, 120), ahr(0.1, 0.4, 0.3, 0.45), V_GROWL, V_A, E.lin(0, 1, 0.5), 0.4, 1.2);
    },
  },
  strider_hit: {
    // Horn impact: bony crack + heavy body slam.
    dur: 0.8, vol: 0.9, duck: 0.35, far: 180, vars: 3, r: (s) => {
      click(s, 0, 1, 2000);
      s.modes({ f: s.rr(450, 600), ratios: [1, 2.3, 3.9, 5.1], decays: 0.07, a: 0.6 });
      thump(s, 0, 75, 32, 0.14, 1, 2.6);
      burst(s, 0, 0.1, 0.8, { lp: 1600 });
      s.layer({ dur: 0.2, src: 'crackle', rate: 7000, hp: 1500, a: perc(0.001, 0.04, 0.6) });
    },
  },
  strider_die: {
    dur: 2.0, vol: 0.75, far: 200, vars: 2, r: (s) => {
      vox(s, 0, 1.1, E.pts(0, 170, 0.2, 200, 1.0, 90), ahr(0.04, 0.4, 0.6), V_A, V_U, E.lin(0, 1, 1), 0.4, 1.1);
      thump(s, 0.9, 70, 32, 0.18, 1, 2.4);
      burst(s, 0.9, 0.2, 0.7, { lp: 900 });
      s.debris({ at: 0.95, dur: 0.6, n: 12, f: [700, 2500], a: 0.3 });
      thump(s, 1.25, 80, 40, 0.08, 0.5, 1.8);
    },
  },
  human_grunt: {
    dur: 0.3, vol: 0.5, vars: 4, gap: 0.1, r: (s) => {
      const k = s.rr(0.85, 1.2);
      vox(s, 0, 0.28, E.exp(150 * k, 110 * k, 0.2), ahr(0.01, 0.08, 0.12), [600, 1100, 2500], undefined, undefined, 0.35, 0.3);
    },
  },
  human_shout: {
    dur: 0.65, vol: 0.6, far: 200, vars: 3, gap: 0.2, r: (s) => {
      const k = s.rr(0.85, 1.2);
      vox(s, 0, 0.6, E.pts(0, 190 * k, 0.1, 240 * k, 0.4, 180 * k), ahr(0.03, 0.25, 0.2), [750, 1200, 2600], V_A, 0, 0.25, 0.25, [6, 0.2]);
    },
  },
  human_die: {
    dur: 1.25, vol: 0.6, vars: 3, r: (s) => {
      const k = s.rr(0.85, 1.2);
      vox(s, 0, 0.85, E.exp(260 * k, 140 * k, 0.7), ahr(0.02, 0.35, 0.45), [700, 1150, 2500], [400, 800, 2400], E.lin(0, 1, 0.7), 0.3, 0.4);
      thump(s, 0.55, 90, 50, 0.06, 0.7);
      s.layer({ at: 0.5, dur: 0.25, src: 'noise', bp: 900, bq: 1.4, a: E.mul(ahr(0.02, 0.05, 0.12, 0.3), E.lfo(25, 0.6)) });
    },
  },
  golem_groan: {
    dur: 1.7, vol: 0.7, far: 200, vars: 2, sr: LO, r: (s) => {
      s.layer({ dur: 1.6, src: 'saw', f: E.pts(0, 48, 0.8, 55, 1.5, 44), lp: 400, drive: 2, a: ahr(0.2, 0.8, 0.5) });
      s.layer({ dur: 1.6, src: 'crackle', rate: 600, bp: 1200, a: ahr(0.2, 0.8, 0.5, 0.5) });
      s.modes({ f: 220, ratios: GLASS, decays: 1, a: 0.2 });
    },
  },
  golem_slam: {
    dur: 1.6, vol: 0.95, duck: 0.4, far: 220, vars: 2, r: (s) => {
      thump(s, 0, 55, 25, 0.3, 1, 2.6);
      s.layer({ dur: 1.2, src: 'noise', lp: E.exp(2000, 250, 0.4), a: perc(0.002, 0.25, 0.9) });
      tinkle(s, 0.02, 0.8, 18, 0.3);
      s.layer({ dur: 0.5, src: 'noise', bp: 4000, bq: 2, a: E.mul(perc(0.002, 0.15, 0.35), E.lfo(60, 1)) });
      s.debris({ at: 0.01, dur: 0.8, n: 20, f: [400, 2500], a: 0.35 });
    },
  },
  golem_shatter: {
    dur: 2.3, vol: 0.9, duck: 0.4, far: 250, vars: 2, r: (s) => {
      thump(s, 0, 70, 30, 0.2, 1, 2.4);
      s.layer({ dur: 0.6, src: 'noise', hp: 1500, a: perc(0.001, 0.12) });
      tinkle(s, 0, 1.6, 40, 0.5, 2000, 8000);
      s.debris({ at: 0, dur: 1.4, n: 30, f: [400, 3000], a: 0.5 });
      s.layer({ dur: 0.9, src: 'noise', bp: 3500, bq: 2, a: E.mul(ahr(0.01, 0.2, 0.6, 0.3), E.lfo(50, 1)) });
    },
  },
  glass_tinkle: {
    dur: 0.9, vol: 0.4, vars: 3, gap: 0.08, send: 0.25, r: (s) => {
      tinkle(s, 0, 0.5, 6 + Math.floor(s.r() * 5), 0.7, 3000, 7000);
      s.modes({ f: s.rr(2500, 3500), ratios: GLASS, decays: 0.4, a: 0.3 });
    },
  },
  glass_shatter: {
    dur: 1.6, vol: 0.75, vars: 3, send: 0.2, r: (s) => {
      s.layer({ dur: 0.8, src: 'noise', hp: 2000, a: perc(0.001, 0.15) });
      s.layer({ dur: 0.8, src: 'crackle', rate: 8000, hp: 3000, a: ahr(0.002, 0.1, 0.4, 0.6) });
      tinkle(s, 0.005, 1, 35, 0.6, 2000, 9000);
      thump(s, 0, 120, 60, 0.05, 0.5);
    },
  },
  warden_clank: {
    dur: 1.0, vol: 0.75, far: 160, vars: 3, r: (s) => {
      s.modes({ f: s.rr(180, 240), ratios: [1, 2.76, 5.4, 1.47], decays: [0.4, 0.25, 0.12, 0.5], a: 0.7 });
      thump(s, 0, 70, 40, 0.1, 1, 2.2);
      click(s, 0, 0.6);
      s.debris({ at: 0.03, dur: 0.3, n: 8, f: [2000, 5000], a: 0.25, sine: true });
    },
  },
  warden_charge: {
    dur: 1.6, vol: 0.75, far: 180, vars: 2, r: (s) => {
      s.layer({ dur: 1.4, src: 'saw', f: E.exp(80, 320, 1.2), lp: E.exp(400, 2500, 1.2), a: ahr(0.3, 0.7, 0.2, 0.5) });
      s.layer({ dur: 1.4, src: 'sine', f: E.exp(160, 640, 1.2), a: ahr(0.3, 0.7, 0.2, 0.3) });
      for (const t of [0.1, 0.4, 0.7]) s.modes({ at: t, f: s.rr(300, 400), ratios: METAL, decays: 0.15, a: 0.35 });
      thump(s, 1.2, 80, 40, 0.1, 0.9);
    },
  },
  echo_pulse: {
    dur: 1.7, vol: 0.6, send: 0.5, vars: 2, r: (s) => {
      s.layer({ dur: 1.2, src: 'sine', f: 440, fm: [1.5, E.exp(3, 0.2, 0.8)], a: perc(0.005, 0.4) });
      s.modes({ f: 330, ratios: [1, 1.5, 2, 3], decays: 0.8, a: 0.4 });
      s.echo(0.12, 0.5, 0.5, 4000);
    },
  },
  torspawn_grind: {
    dur: 1.05, vol: 0.65, vars: 2, sr: LO, r: (s) => {
      s.layer({ dur: 1, src: 'brown', bp: E.pts(0, 300, 0.6, 450, 1.0, 250), bq: 2, a: ahr(0.1, 0.5, 0.4, 0.8) });
      s.layer({ dur: 1, src: 'crackle', rate: 900, lp: 2500, a: ahr(0.1, 0.5, 0.4, 0.6) });
      s.layer({ dur: 1, src: 'saw', f: 40, lp: 200, a: ahr(0.1, 0.5, 0.4, 0.4) });
    },
  },
  rock_break: {
    dur: 1.25, vol: 0.75, vars: 3, r: (s) => {
      thump(s, 0, 90, 45, 0.08, 1, 2.2);
      burst(s, 0, 0.08, 0.8, { lp: 2500 });
      s.debris({ at: 0.005, dur: 0.9, n: 25, f: [500, 4000], a: 0.7, decay: [0.005, 0.03] });
      click(s, 0, 0.6);
    },
  },
  camel_grunt: {
    dur: 0.95, vol: 0.55, vars: 3, gap: 0.3, r: (s) => {
      const k = s.rr(0.9, 1.1);
      vox(s, 0, 0.9, E.pts(0, 95 * k, 0.3, 110 * k, 0.7, 80 * k), ahr(0.05, 0.4, 0.3), [450, 800, 2200], [600, 1000, 2400], E.lfo(4, 0.5), 0.3, 1);
      s.layer({ dur: 0.9, src: 'brown', bp: 250, bq: 2, a: E.mul(ahr(0.05, 0.4, 0.3, 0.5), E.lfo(22, 0.8)) });
    },
  },
  camel_bellow: {
    dur: 2.0, vol: 0.65, far: 250, vars: 2, r: (s) => {
      vox(s, 0, 1.9, E.pts(0, 110, 0.4, 140, 1.0, 150, 1.6, 95), ahr(0.15, 1, 0.5), [500, 850, 2300], [700, 1100, 2500], E.pts(0, 0, 0.5, 1, 1.5, 0.4), 0.3, 1.2, [3, 0.5]);
      s.layer({ dur: 1.8, src: 'brown', bp: 220, bq: 2, a: E.mul(ahr(0.15, 1, 0.5, 0.5), E.lfo(18, 0.8)) });
    },
  },
  camel_gallop: {
    dur: 1.8, loop: 0.3, vars: 1, vol: 0.55, r: (s) => {
      // Three-beat gallop, period 0.45 s, placed across the whole render so the crossfade lines up.
      const P = 0.45;
      for (let c = 0; c * P < s.dur; c++) {
        for (const off of [0, 0.075, 0.15]) {
          const t = c * P + off + s.rr(-0.004, 0.004);
          if (t >= s.dur) continue;
          thump(s, t, s.rr(90, 110), 55, 0.04, 0.8 * s.rr(0.8, 1));
          burst(s, t, 0.03, 0.5, { lp: 1000 });
          grit(s, t, 0.03, 0.3);
        }
        s.debris({ at: c * P + 0.2, dur: 0.1, n: 2, f: [3000, 5000], a: 0.08, sine: true });
      }
    },
  },
  camel_step: {
    dur: 0.28, vol: 0.45, vars: 4, gap: 0.08, r: (s) => {
      thump(s, 0, 80, 50, 0.05, 1);
      burst(s, 0, 0.04, 0.6, { lp: 700 });
      grit(s, 0, 0.03, 0.3);
    },
  },

  // --- the Singer ---------------------------------------------------------------------------
  singer_rumble: {
    dur: 4, loop: 1, lin: true, vars: 1, vol: 0.9, far: 600, sr: LO, r: (s) => {
      s.layer({ src: 'sine', f: s.q(32), a: (t) => 0.6 * (1 + 0.3 * Math.sin(6.283 * s.q(0.5) * t)), drive: 2.5 });
      s.layer({ src: 'sine', f: s.q(45), a: 0.3, drive: 1.5 });
      s.layer({ src: 'brown', lp: 120, lp4: true, a: 0.8 });
      s.layer({ src: 'noise', bp: 250, bq: 0.7, a: (t) => 0.25 * (1 + 0.7 * Math.sin(6.283 * s.q(0.75) * t)) });
      s.layer({ src: 'saw', f: s.q(38), lp: 150, a: 0.2 });
    },
  },
  singer_song: {
    // The animal bends the first Voice's four notes into one breath through armor and sand.
    dur: 4.4, vol: .86, far: 1200, ref: 17, duck: .64, send: .36, vars: 3, sr: LO, r: (s, v) => {
      const k = [1, 1.012, .985][v % 3];
      const hz = (n: number) => mtof(n) * k;
      const f0 = E.pts(0, hz(50) * .79, .43, hz(50), .91, hz(51), 1.25, hz(51), 1.68, hz(54), 2.24, hz(54), 2.62, hz(57), 3.43, hz(57) * .78, 3.88, hz(50) * .79);
      const env = ahr(.24, 2.24, 1.66);
      s.voice({ dur: 4.1, f0, a: env, v0: [291, 671, 1890], v1: [520, 1040, 2670], vowel: E.pts(0, 0, 1.45, .58, 2.65, 1, 3.88, .1), breath: .22, rough: .19, vib: [3.4, .13] });
      s.layer({ dur: 4.1, src: 'sine', f: f0, fm: [1.002, .34], a: sc(env, .43), drive: 1.4 });
      s.layer({ at: .13, dur: 3.87, src: 'tri', f: (t) => f0(t) * .499, lp: 560, a: sc(env, .32) });
      s.layer({ at: .39, dur: 2.9, src: 'sine', f: (t) => f0(t) * 2.98, a: ahr(.3, 1.38, 1.18, .11) });
      whoosh(s, 0, 1.69, 780, 350, .31, 2.3, .31);
      s.echo(0.42, 0.35, 0.35, 1500);
    },
  },
  singer_breach: {
    dur: 4.6, vol: 1, far: 1500, duck: 0.7, send: 0.3, vars: 2, sr: LO, pri: 3, r: (s) => {
      thump(s, 0, 45, 20, 0.6, 1, 3);
      s.layer({ dur: 4.5, src: 'brown', lp: E.exp(800, 150, 2), a: ahr(0.02, 0.3, 2.5) });
      s.layer({ dur: 3.5, src: 'noise', lp: E.exp(5000, 600, 1.5), a: ahr(0.01, 0.2, 2, 0.8) });
      s.layer({ dur: 3.5, src: 'crackle', rate: 5000, hp: 2500, a: ahr(0.05, 0.5, 2, 0.5) });
      s.debris({ at: 0.5, dur: 3.5, n: 60, f: [500, 3000], a: 0.25, fall: 0.3 });
      s.voice({ at: 0.1, dur: 3.2, f0: E.pts(0, 60, 0.5, 85, 2, 55), a: ahr(0.4, 1.2, 1.2, 0.9), v0: [400, 700, 2000], breath: 0.3, rough: 1.5 });
      s.layer({ dur: 3.5, src: 'sine', f: 30, a: ahr(0.2, 1.5, 1.5, 0.8), drive: 2.5 });
    },
  },
  singer_dive: {
    dur: 3.3, vol: 0.9, far: 1000, duck: 0.5, vars: 2, sr: LO, r: (s) => {
      s.layer({ dur: 3.2, src: 'noise', lp: E.exp(3000, 300, 2), a: ahr(0.2, 0.5, 1.8) });
      thump(s, 0.4, 50, 22, 0.5, 0.9, 2.6);
      s.voice({ dur: 2.4, f0: E.exp(80, 45, 2.2), a: ahr(0.2, 0.8, 1.2, 0.6), v0: V_U, breath: 0.3, rough: 1 });
      s.layer({ at: 0.6, dur: 2.6, src: 'crackle', rate: 5000, bp: 2500, a: ahr(0.3, 0.6, 1.5, 0.4) });
    },
  },
  singer_hook: {
    dur: 1.6, vol: 0.8, duck: 0.2, vars: 2, r: (s) => {
      thump(s, 0, 120, 60, 0.05, 1);
      s.modes({ f: 400, ratios: [1, 2.3, 3.7], decays: 0.2, a: 0.5 });
      click(s, 0, 0.7);
      s.layer({ at: 0.1, dur: 1.4, src: 'saw', f: 70, vib: [12, 0.8], bp: E.exp(500, 900, 0.8), bq: 4, a: ahr(0.2, 0.5, 0.4, 0.6) });
      s.layer({ at: 0.1, dur: 1.4, src: 'sine', f: E.exp(300, 420, 1.2), a: ahr(0.2, 0.6, 0.4, 0.08) });
      s.layer({ at: 0.1, dur: 1.3, src: 'crackle', rate: 400, bp: 1500, a: ahr(0.2, 0.5, 0.4, 0.3) });
    },
  },
  caller_thump: {
    dur: 1.1, vol: 0.85, far: 500, duck: 0.2, vars: 3, sr: LO, r: (s) => {
      thump(s, 0, 70, 40, 0.15, 1, 2.4);
      s.modes({ f: 110, ratios: [1, 2.7, 4.2], decays: [0.6, 0.3, 0.2], a: 0.4 });
      burst(s, 0, 0.05, 0.5, { lp: 800 });
    },
  },

  // --- world --------------------------------------------------------------------------------
  spire_hum: {
    dur: 4, loop: 0.5, lin: true, vars: 1, vol: 0.5, far: 90, send: 0.3, r: (s) => {
      s.layer({ src: 'sine', f: s.q(55), a: 0.5, drive: 1.5 });
      s.layer({ src: 'sine', f: s.q(110), a: 0.3 });
      s.layer({ src: 'sine', f: s.q(330), a: 0.12 });
      s.layer({ src: 'sine', f: s.q(330.5), a: 0.12 });
      s.layer({ src: 'sine', f: s.q(495), a: (t) => 0.06 * (1 + Math.sin(6.283 * s.q(0.25) * t)) });
      s.layer({ src: 'noise', bp: 2200, bq: 6, a: (t) => 0.08 * (1 + 0.8 * Math.sin(6.283 * s.q(0.5) * t)) });
    },
  },
  spire_charge: {
    dur: 3.3, vol: 0.8, far: 400, duck: 0.3, send: 0.35, vars: 1, r: (s) => {
      const env = (t: number) => Math.pow(Math.min(1, t / 3), 2);
      s.layer({ dur: 3.2, src: 'sine', f: E.exp(55, 220, 3), a: sc(env, 0.6), drive: 1.6 });
      s.layer({ dur: 3.2, src: 'sine', f: E.exp(110, 440, 3), a: sc(env, 0.3) });
      s.layer({ dur: 3.2, src: 'noise', bp: E.exp(400, 4000, 3), bq: 3, a: (t) => env(t) * 0.5 * (1 + 0.5 * Math.sin(6.283 * (4 + 6 * t) * t)) });
      s.layer({ dur: 3.2, src: 'crackle', rate: 2000, hp: 3000, a: sc(env, 0.25) });
      s.fadeOut(0.05);
    },
  },
  spire_ignite: {
    // Set piece: deep boom, a Hijaz chord blooming open, then a long shimmering tail.
    dur: 6.5, vol: 1, far: 1500, duck: 0.5, send: 0.45, vars: 1, pri: 4, r: (s) => {
      thump(s, 0, 50, 25, 0.8, 1, 2.8);
      s.layer({ dur: 3, src: 'brown', lp: 300, a: ahr(0.01, 0.3, 2, 0.8) });
      const chord = [50, 57, 62, 66, 69, 74];
      chord.forEach((m, i) => {
        const f = mtof(m);
        const at = 0.05 + i * 0.06;
        s.layer({ at, dur: 5.5, src: 'saw', f, lp: E.exp(300, 3000, 1.5), a: ahr(0.3, 1.5, 3, 0.12) });
        s.layer({ at, dur: 5.5, src: 'saw', f: f * 1.004, lp: E.exp(300, 2500, 1.7), a: ahr(0.3, 1.5, 3, 0.1) });
        s.layer({ at, dur: 5.5, src: 'sine', f, a: ahr(0.2, 1.8, 3, 0.15) });
      });
      bell(s, 0.3, mtof(86), 0.4, 3, CRYSTAL);
      bell(s, 0.45, mtof(93), 0.25, 2.5, CRYSTAL);
      tinkle(s, 0.3, 4, 30, 0.2, 2000, 6000);
      s.layer({ at: 0.3, dur: 5, src: 'noise', hp: 5000, a: ahr(0.5, 1, 3, 0.12) });
      s.echo(0.37, 0.35, 0.3, 2500);
      s.fadeOut(0.6);
    },
  },
  signal_ping: {
    dur: 1.3, vol: 0.5, send: 0.4, vars: 2, r: (s) => {
      s.layer({ dur: 0.9, src: 'sine', f: 1320, a: perc(0.002, 0.3) });
      s.layer({ dur: 0.6, src: 'sine', f: 1980, a: perc(0.002, 0.15, 0.3) });
      s.echo(0.18, 0.4, 0.4, 4000);
    },
  },
  shard_pickup: {
    dur: 1.7, vol: 0.55, ui: true, vars: 2, send: 0.3, r: (s) => {
      bell(s, 0, mtof(81), 0.7, 1.0, CRYSTAL);
      bell(s, 0.07, mtof(88), 0.5, 0.8, CRYSTAL);
      tinkle(s, 0.05, 0.6, 8, 0.15, 4000, 8000);
    },
  },
  cache_open: {
    dur: 1.9, vol: 0.6, ui: true, vars: 1, r: (s) => {
      s.layer({ dur: 0.5, src: 'sq', f: E.exp(30, 60, 0.5), pw: 0.08, bp: 700, bq: 5, a: ahr(0.05, 0.35, 0.1, 0.5) });
      s.modes({ f: 1600, ratios: [1, 1.8], decays: 0.02, a: 0.4 });
      thump(s, 0.5, 120, 70, 0.05, 0.6);
      s.modes({ at: 0.5, f: 900, ratios: WOOD, decays: 0.08, a: 0.3 });
      [74, 78, 81, 86].forEach((m, i) => bell(s, 0.6 + i * 0.09, mtof(m), 0.35, 0.9));
    },
  },
  discover: {
    dur: 2.5, vol: 0.6, ui: true, vars: 1, r: (s) => {
      [74, 81, 86].forEach((m, i) => bell(s, i * 0.14, mtof(m), 0.45, 1.5, [1, 2, 3.01, 4.1]));
      s.layer({ dur: 2.2, src: 'sine', f: mtof(62), a: ahr(0.1, 0.5, 1.2, 0.25) });
      s.layer({ dur: 2.2, src: 'sine', f: mtof(69), a: ahr(0.15, 0.5, 1.2, 0.2) });
    },
  },
  thunder_near: {
    dur: 5, vol: 1, far: 3000, duck: 0.5, send: 0.2, vars: 3, sr: LO, pri: 4, r: (s) => {
      s.layer({ dur: 0.3, src: 'noise', hp: 1500, a: perc(0.0005, 0.05) });
      s.layer({ dur: 0.8, src: 'crackle', rate: 3000, hp: 1000, a: ahr(0.002, 0.1, 0.5, 0.8) });
      thump(s, 0.02, 60, 25, 0.4, 1, 2.5);
      s.layer({ dur: 4.8, src: 'brown', lp: E.exp(800, 100, 3), a: ahr(0.05, 0.5, 3.5) });
      for (let i = 0; i < 4; i++) {
        const at = s.rr(0.3, 2.5);
        s.layer({ at, dur: 2, src: 'brown', lp: 400, a: ahr(0.1, 0.2, 1.2, s.rr(0.3, 0.6)) });
      }
    },
  },
  thunder_far: {
    dur: 6, vol: 0.8, far: 3000, send: 0.25, vars: 3, sr: LO, pri: 4, r: (s) => {
      s.layer({ dur: 6, src: 'brown', lp: E.exp(500, 90, 4), a: ahr(0.6, 1, 3.5) });
      for (let i = 0; i < 5; i++) {
        const at = s.rr(0.2, 3);
        s.layer({ at, dur: 2.5, src: 'brown', lp: 300, a: ahr(0.2, 0.3, 1.5, s.rr(0.3, 0.7)) });
      }
    },
  },
  lightning_strike: {
    dur: 1.5, vol: 1, far: 2000, duck: 0.5, vars: 3, sr: HI, pri: 4, r: (s) => {
      s.layer({ dur: 0.1, src: 'noise', hp: 2000, a: perc(0.0003, 0.02) });
      s.layer({ dur: 0.6, src: 'crackle', rate: 12000, hp: 2000, a: ahr(0.001, 0.15, 0.3, 0.8) });
      s.layer({ dur: 0.5, src: 'saw', f: 120, fm: [0.5, 2], lp: 4000, a: perc(0.002, 0.2, 0.4) });
      thump(s, 0, 80, 35, 0.15, 0.8, 2.2);
      s.layer({ dur: 1.4, src: 'noise', hp: 4000, a: perc(0.01, 0.5, 0.3) });
    },
  },
  sand_gust: {
    dur: 2.1, vol: 0.45, vars: 3, send: 0.05, r: (s) => {
      s.layer({ dur: 2, src: 'noise', bp: E.pts(0, 500, 0.8, 1200, 1.8, 600), bq: 1.2, a: ahr(0.6, 0.3, 0.9) });
      s.layer({ dur: 2, src: 'crackle', rate: 5000, hp: 3000, a: ahr(0.6, 0.3, 0.9, 0.4) });
      s.layer({ dur: 2, src: 'brown', lp: 300, a: ahr(0.6, 0.3, 0.9, 0.4) });
    },
  },
  sand_pour: {
    dur: 3, loop: 0.5, vars: 1, vol: 0.6, r: (s) => {
      s.layer({ src: 'noise', bp: 1300, bq: 0.6, a: 0.7 });
      s.layer({ src: 'crackle', rate: 6000, bp: 3000, a: 0.5 });
      s.layer({ src: 'brown', lp: 250, a: (t) => 0.5 * (1 + 0.3 * Math.sin(6.283 * s.q(1) * t)) });
      s.layer({ src: 'pink', lp: 4000, a: 0.3 });
    },
  },
  door_grind: {
    dur: 2.7, vol: 0.75, vars: 1, sr: LO, r: (s) => {
      s.layer({ dur: 2.2, src: 'brown', bp: E.pts(0, 220, 1, 300, 2, 240), bq: 3, drive: 2, a: ahr(0.2, 1.6, 0.4) });
      s.layer({ dur: 2.2, src: 'crackle', rate: 1500, lp: 3000, a: ahr(0.2, 1.6, 0.4, 0.5) });
      s.layer({ dur: 2.2, src: 'saw', f: 38, lp: 160, a: ahr(0.2, 1.6, 0.4, 0.5) });
      thump(s, 2.2, 70, 35, 0.12, 1, 2.2);
      s.debris({ at: 2.2, dur: 0.4, n: 10, f: [600, 2500], a: 0.3 });
    },
  },
  switch_click: {
    dur: 0.28, vol: 0.5, vars: 2, r: (s) => {
      s.modes({ f: 1800, ratios: [1, 2.4], decays: 0.03, a: 0.6 });
      click(s, 0, 0.5);
      thump(s, 0.03, 200, 120, 0.02, 0.5, 1.2);
    },
  },
  fire_loop: {
    dur: 3, loop: 0.5, vars: 1, vol: 0.5, far: 40, r: (s) => {
      s.layer({ src: 'crackle', rate: 40, bp: 2000, bq: 0.7, a: 1 });
      s.layer({ src: 'crackle', rate: 600, hp: 1500, a: 0.3 });
      s.layer({ src: 'brown', lp: 300, a: 0.5 });
      s.layer({ src: 'noise', bp: 500, bq: 1, a: (t) => 0.2 * (1 + 0.5 * Math.sin(6.283 * s.q(0.67) * t)) });
    },
  },
  water_loop: {
    dur: 4, loop: 0.6, vars: 1, vol: 0.45, far: 40, r: (s) => {
      s.layer({ src: 'noise', lp: 900, a: (t) => 0.5 * Math.max(0, Math.sin(6.283 * s.q(0.75) * t) + 0.5 * Math.sin(6.283 * s.q(1.25) * t + 1)) + 0.1 });
      for (let i = 0; i < 14; i++) {
        s.layer({ at: s.rr(0, s.dur - 0.06), dur: 0.06, src: 'sine', f: E.exp(s.rr(400, 800), s.rr(900, 1800), 0.04), a: perc(0.003, 0.015, 0.15) });
      }
      s.layer({ src: 'pink', lp: 3000, a: 0.15 });
    },
  },
  rockfall: {
    dur: 2.9, vol: 0.85, far: 400, duck: 0.2, vars: 2, sr: LO, r: (s) => {
      s.debris({ dur: 2, n: 50, f: [300, 3000], a: 0.8, decay: [0.01, 0.06] });
      for (let i = 0; i < 4; i++) thump(s, s.rr(0, 1.5), s.rr(70, 90), 40, 0.08, s.rr(0.5, 1), 2);
      s.layer({ dur: 2.5, src: 'brown', lp: 400, a: ahr(0.05, 0.5, 1.5, 0.6) });
      s.layer({ at: 0.3, dur: 2.5, src: 'noise', hp: 3000, a: ahr(0.3, 0.5, 1.5, 0.08) });
    },
  },
  drip: {
    dur: 0.6, vol: 0.35, vars: 4, send: 0.8, r: (s) => {
      s.layer({ dur: 0.08, src: 'sine', f: E.exp(s.rr(900, 1400), s.rr(2000, 3000), 0.04), a: perc(0.001, 0.02) });
      click(s, 0, 0.2, 3000);
    },
  },
  drover_bell: {
    dur: 2.36, vol: .63, vars: 2, send: .31, r: (s) => {
      // A leather tongue against hammered brass, with one softer return.
      const f = mtof(73);
      for (const [at,amp] of [[0,1],[.319,.19]]) {
        click(s,at,.21*amp,1670);
        s.modes({at,f,ratios:[1,1.006,1.61,2.37,3.12,4.84],decays:[.72,.61,.45,.37,.24,.11],
          amps:[1,.54,.32,.41,.22,.16],a:amp});
      }
    },
  },
  town_chime: {
    dur: 2.2, vol: 0.3, vars: 3, send: 0.3, r: (s) => {
      const notes = [74, 77, 81, 82, 86];
      for (let i = 0; i < 3; i++) bell(s, i * s.rr(0.15, 0.4), mtof(notes[Math.floor(s.r() * notes.length)]), 0.4, 1.2, [1, 2.76, 5.4]);
    },
  },
  town_hammer: {
    dur: 1.4, vol: 0.4, vars: 2, r: (s) => {
      for (let i = 0; i < 3; i++) {
        const t = i * 0.42;
        s.modes({ at: t, f: s.rr(900, 1100), ratios: METAL, decays: 0.25, a: 0.6 });
        click(s, t, 0.5);
      }
    },
  },
  happening_horn: {
    dur: 3.2, vol: 0.6, far: 600, send: 0.5, vars: 1, r: (s) => {
      const f = E.pts(0, mtof(48), 0.3, mtof(50), 2.2, mtof(50), 2.8, mtof(49));
      s.voice({ dur: 2.9, f0: f, a: ahr(0.3, 1.8, 0.7), v0: V_O, v1: V_A, vowel: E.pts(0, 0, 1, 1, 2.5, 0.6), breath: 0.1, rough: 0.15 });
      s.layer({ dur: 2.9, src: 'saw', f, lp: 900, a: ahr(0.3, 1.8, 0.7, 0.3) });
      s.echo(0.5, 0.3, 0.3, 1500);
    },
  },
  wind_loop: {
    dur: 6, loop: 1, vars: 1, vol: 0.5, sr: LO, r: (s) => {
      s.layer({ src: 'pink', lp: 900, a: (t) => 0.6 * (1 + 0.3 * Math.sin(6.283 * s.q(0.17) * t)) });
      s.layer({ src: 'noise', bp: 400, bq: 0.5, a: 0.3 });
    },
  },
  storm_loop: {
    dur: 4, loop: 1, vars: 1, vol: 0.7, sr: LO, r: (s) => {
      s.layer({ src: 'brown', lp: 600, a: (t) => 0.8 * (1 + 0.25 * Math.sin(6.283 * s.q(0.5) * t) + 0.15 * Math.sin(6.283 * s.q(1.25) * t)) });
      s.layer({ src: 'noise', lp: 1500, a: 0.4 });
      s.layer({ src: 'crackle', rate: 9000, hp: 2500, a: 0.3 });
    },
  },

  // --- boss: the walking mountain ----------------------------------------------------------
  boss_wake: {
    dur: 6.5, vol: 1, far: 3000, duck: 0.8, send: 0.3, vars: 1, sr: LO, pri: 5, r: (s) => {
      s.layer({ dur: 6.4, src: 'sine', f: E.exp(24, 34, 6), a: ahr(1.5, 3, 1.5), drive: 3 });
      s.layer({ dur: 6.4, src: 'brown', lp: 140, lp4: true, a: ahr(1, 3.5, 1.5) });
      s.layer({ dur: 6.4, src: 'saw', f: E.pts(0, 28, 3, 36, 6, 30), lp: 200, drive: 2, a: ahr(1.5, 2.5, 2, 0.6) });
      for (let i = 0; i < 8; i++) {
        const at = s.rr(0.5, 5.5);
        burst(s, at, s.rr(0.05, 0.2), s.rr(0.4, 0.8), { lp: 2500 });
        s.layer({ at, dur: 0.6, src: 'crackle', rate: 4000, hp: 1200, a: perc(0.002, 0.15, 0.4) });
      }
      s.debris({ dur: 6, n: 80, f: [300, 2500], a: 0.4, fall: 0 });
      for (let i = 0; i < 4; i++) thump(s, s.rr(1, 5), 60, 28, 0.4, s.rr(0.5, 0.9), 2.5);
    },
  },
  boss_step: {
    dur: 2.8, vol: 1, far: 2500, duck: 0.6, send: 0.25, vars: 3, max: 3, sr: LO, pri: 5, r: (s) => {
      thump(s, 0, 50, 18, 0.5, 1, 3);
      s.layer({ dur: 2.6, src: 'brown', lp: E.exp(600, 80, 1.2), a: ahr(0.01, 0.2, 1.5) });
      s.debris({ at: 0.05, dur: 2.2, n: 40, f: [200, 2500], a: 0.5 });
      burst(s, 0, 0.1, 0.7, { lp: 2000 });
      s.drive(1.5);
    },
  },
  boss_groan: {
    dur: 4.2, vol: 0.95, far: 2500, duck: 0.5, send: 0.35, vars: 2, sr: LO, pri: 5, r: (s) => {
      const f = E.pts(0, 36, 1, 41, 2.5, 38, 3.5, 32);
      const env = ahr(0.6, 2, 1.2);
      for (const d of [1, 1.008, 0.993, 2.004]) {
        s.layer({ dur: 4, src: 'saw', f: (t) => f(t) * d, lp: E.pts(0, 200, 1, 700, 2.5, 500, 3.5, 200), q: 2, a: sc(env, d > 2 ? 0.15 : 0.3), drive: 1.5 });
      }
      s.voice({ dur: 4, f0: f, a: sc(env, 0.5), v0: [500, 900, 2300], v1: V_U, vowel: E.pts(0, 0, 2, 1, 4, 0.3), breath: 0.3, rough: 1.2 });
      s.layer({ dur: 4, src: 'sine', f: (t) => f(t) * 0.5, a: sc(env, 0.5), drive: 2.5 });
    },
  },
  boss_beam_charge: {
    dur: 2.7, vol: 0.85, far: 1500, duck: 0.4, vars: 1, pri: 5, r: (s) => {
      const env = (t: number) => Math.pow(Math.min(1, t / 2.5), 1.5);
      s.layer({ dur: 2.6, src: 'sine', f: E.exp(80, 800, 2.5), fm: [2, 0.5], a: sc(env, 0.5) });
      s.layer({ dur: 2.6, src: 'saw', f: E.exp(40, 200, 2.5), lp: E.exp(300, 3000, 2.5), a: sc(env, 0.4) });
      s.layer({ dur: 2.6, src: 'noise', bp: E.exp(300, 5000, 2.5), bq: 2, a: (t) => env(t) * 0.4 * (1 + 0.6 * Math.sin(6.283 * (3 + 10 * t) * t)) });
      s.layer({ dur: 2.6, src: 'crackle', rate: 3000, hp: 2500, a: sc(env, 0.4) });
      s.fadeOut(0.05);
    },
  },
  boss_beam: {
    dur: 2, loop: 0.3, lin: true, vars: 1, vol: 0.9, far: 1500, duck: 0.3, r: (s) => {
      s.layer({ src: 'saw', f: s.q(55), lp: 1500, drive: 2, a: 0.4 });
      s.layer({ src: 'saw', f: s.q(55.5), lp: 1500, drive: 2, a: 0.4 });
      s.layer({ src: 'saw', f: s.q(110.5), lp: 2000, a: 0.2 });
      s.layer({ src: 'noise', bp: 2000, bq: 0.8, a: 0.5 });
      s.layer({ src: 'crackle', rate: 3000, hp: 3000, a: 0.4 });
      s.layer({ src: 'sine', f: s.q(220), a: (t) => 0.25 * (1 + Math.sin(6.283 * s.q(8) * t)) });
    },
  },
  boss_core_hit: {
    dur: 1.25, vol: 0.9, duck: 0.3, far: 600, vars: 3, pri: 5, r: (s) => {
      s.modes({ f: s.rr(500, 600), ratios: GLASS, decays: [0.5, 0.35, 0.25, 0.15, 0.1], a: 0.7 });
      thump(s, 0, 80, 40, 0.15, 1, 2.4);
      click(s, 0, 0.8);
      s.layer({ dur: 0.4, src: 'noise', bp: 3500, bq: 2, a: E.mul(perc(0.002, 0.12, 0.35), E.lfo(55, 1)) });
    },
  },
  boss_core_break: {
    dur: 3.6, vol: 1, far: 2000, duck: 0.7, send: 0.35, vars: 1, pri: 5, r: (s) => {
      thump(s, 0, 50, 22, 0.5, 1, 3);
      s.layer({ dur: 3, src: 'noise', lp: E.exp(6000, 400, 1), a: perc(0.001, 0.5) });
      tinkle(s, 0, 2, 60, 0.5, 1500, 9000);
      s.modes({ f: 440, ratios: GLASS, decays: 1.5, a: 0.5 });
      s.modes({ f: 660, ratios: GLASS, decays: 1.2, a: 0.4 });
      s.echo(0.3, 0.3, 0.3, 2500);
    },
  },
  boss_fall: {
    dur: 6, vol: 1, far: 3000, duck: 0.8, send: 0.3, vars: 1, sr: LO, pri: 5, r: (s) => {
      s.layer({ dur: 6, src: 'brown', lp: E.exp(300, 80, 6), a: ahr(0.3, 2, 3) });
      s.debris({ dur: 5, n: 100, f: [300, 2500], a: 0.5, fall: 0 });
      s.layer({ dur: 2.5, src: 'saw', f: E.exp(36, 26, 2.4), lp: 180, drive: 2, a: ahr(0.5, 1.5, 0.5, 0.6) });
      thump(s, 2.4, 50, 15, 0.8, 1, 3);
      burst(s, 2.4, 0.3, 0.8, { lp: 1500 });
    },
  },
  boss_death: {
    dur: 9, vol: 1, far: 3000, duck: 0.9, send: 0.4, vars: 1, sr: LO, pri: 5, r: (s) => {
      const f = E.pts(0, 42, 1.5, 46, 4, 30, 6, 22);
      const env = ahr(0.4, 4, 2);
      for (const d of [1, 1.01, 0.99]) s.layer({ dur: 6.5, src: 'saw', f: (t) => f(t) * d, lp: E.pts(0, 300, 1.5, 800, 4, 300, 6, 120), drive: 1.6, a: sc(env, 0.3) });
      s.voice({ dur: 6, f0: f, a: sc(env, 0.5), v0: V_A, v1: V_U, vowel: E.lin(0, 1, 5), breath: 0.3, rough: 1.4 });
      s.debris({ at: 1, dur: 7, n: 120, f: [300, 3000], a: 0.4, fall: 0.2 });
      s.layer({ at: 1, dur: 7.8, src: 'brown', lp: 200, lp4: true, a: ahr(1, 3, 3.5) });
      thump(s, 4.5, 45, 15, 1, 1, 3);
      tinkle(s, 2, 5, 40, 0.15, 1500, 6000);
      // Resolution: a low D under it all, the mountain finally at rest.
      s.layer({ at: 5, dur: 4, src: 'sine', f: mtof(38), a: ahr(1.2, 0.8, 2, 0.3) });
      s.layer({ at: 5, dur: 4, src: 'sine', f: mtof(45), a: ahr(1.5, 0.6, 1.9, 0.15) });
      s.fadeOut(1);
    },
  },

  // --- UI / feedback ------------------------------------------------------------------------
  ui_click: { dur: 0.06, vol: 0.35, ui: true, pri: 0, gap: 0.02, r: (s) => { s.layer({ src: 'sine', f: 1800, a: perc(0.001, 0.015, 0.6) }); click(s, 0, 0.3, 4000); } },
  ui_open: {
    dur: 0.3, vol: 0.35, ui: true, pri: 0, r: (s) => {
      s.layer({ src: 'sine', f: E.exp(600, 900, 0.08), a: perc(0.003, 0.08) });
      s.layer({ at: 0.05, src: 'sine', f: 1350, a: perc(0.002, 0.08, 0.4) });
      whoosh(s, 0, 0.2, 1500, 3000, 0.15);
    },
  },
  ui_close: {
    dur: 0.3, vol: 0.32, ui: true, pri: 0, r: (s) => {
      s.layer({ src: 'sine', f: E.exp(900, 600, 0.08), a: perc(0.003, 0.08) });
      s.layer({ at: 0.05, src: 'sine', f: 600, a: perc(0.002, 0.08, 0.4) });
      whoosh(s, 0, 0.2, 3000, 1500, 0.15);
    },
  },
  ui_tab: { dur: 0.1, vol: 0.3, ui: true, pri: 0, gap: 0.03, r: (s) => { s.layer({ src: 'sine', f: 1200, a: perc(0.001, 0.03) }); s.layer({ src: 'sine', f: 2400, a: perc(0.001, 0.015, 0.2) }); } },
  ui_equip: {
    dur: 0.38, vol: 0.45, ui: true, pri: 0, r: (s) => {
      click(s, 0, 0.6);
      s.modes({ f: 1400, ratios: [1, 2.6, 4.1], decays: 0.1, a: 0.5 });
      s.layer({ dur: 0.25, src: 'noise', bp: 1000, bq: 1.2, a: E.mul(ahr(0.02, 0.05, 0.12, 0.3), E.lfo(24, 0.5)) });
      thump(s, 0, 160, 100, 0.03, 0.4, 1.2);
    },
  },
  ui_buy: {
    dur: 0.65, vol: 0.45, ui: true, r: (s) => {
      s.modes({ f: 2900, ratios: [1, 2.71, 5.15, 1.43], decays: [0.3, 0.15, 0.08, 0.25], a: 0.5 });
      s.modes({ at: 0.08, f: 3300, ratios: [1, 2.71, 5.15, 1.43], decays: [0.3, 0.15, 0.08, 0.25], a: 0.4 });
      bell(s, 0.12, mtof(86), 0.3, 0.5);
    },
  },
  ui_sell: {
    dur: 0.75, vol: 0.45, ui: true, r: (s) => {
      for (let i = 0; i < 3; i++) s.modes({ at: i * 0.07 + s.rr(0, 0.02), f: s.rr(2600, 3400), ratios: [1, 2.71, 5.15, 1.43], decays: [0.25, 0.12, 0.06, 0.2], a: 0.5 });
      thump(s, 0.2, 200, 140, 0.03, 0.3, 1.2);
    },
  },
  ui_error: {
    dur: 0.32, vol: 0.4, ui: true, gap: 0.1, r: (s) => {
      s.layer({ dur: 0.1, src: 'sq', f: 130, lp: 900, a: ahr(0.005, 0.07, 0.02) });
      s.layer({ at: 0.13, dur: 0.12, src: 'sq', f: 110, lp: 800, a: ahr(0.005, 0.09, 0.02) });
    },
  },
  ui_hover: { dur: 0.04, vol: 0.18, ui: true, gap: 0.03, pri: 0, r: (s) => { s.layer({ src: 'sine', f: 2400, a: perc(0.001, 0.008, 0.3) }); } },
  coin: {
    dur: 0.7, vol: 0.45, ui: true, max: 6, gap: 0.03, vars: 4, pri: 0, r: (s) => {
      const f = s.rr(2600, 3200);
      s.modes({ f, ratios: [1, 2.71, 5.15, 1.43], decays: [0.35, 0.2, 0.1, 0.3], a: 0.6 });
      click(s, 0, 0.4, 4000);
      s.modes({ at: 0.09, f: f * 1.02, ratios: [1, 2.71, 5.15], decays: [0.2, 0.1, 0.05], a: 0.25 });
    },
  },
  loot_common: {
    dur: 0.8, vol: 0.45, ui: true, pri: 1, r: (s) => {
      s.ks({ f: mtof(74), dur: 0.8, t60: 0.8, bright: 0.7, a: 0.6 });
      s.ks({ at: 0.07, f: mtof(81), dur: 0.7, t60: 0.7, bright: 0.7, a: 0.5 });
      tinkle(s, 0.05, 0.3, 4, 0.1, 5000, 8000);
    },
  },
  loot_rare: {
    dur: 1.5, vol: 0.55, ui: true, send: 0.3, pri: 1, r: (s) => {
      [74, 78, 81, 86].forEach((m, i) => bell(s, i * 0.08, mtof(m), 0.45, 1.1));
      tinkle(s, 0.2, 0.8, 10, 0.12, 4000, 9000);
    },
  },
  loot_epic: {
    dur: 2.5, vol: 0.7, ui: true, duck: 0.3, send: 0.35, pri: 1, r: (s) => {
      thump(s, 0, 70, 40, 0.2, 0.7, 2);
      [62, 66, 69, 74].forEach((m) => s.layer({ dur: 2.2, src: 'sine', f: mtof(m), vib: [5, 0.08], a: ahr(0.2, 0.6, 1.2, 0.15) }));
      [74, 78, 81, 86, 90, 93, 98].forEach((m, i) => bell(s, 0.1 + i * 0.07, mtof(m), 0.35, 1.0));
      tinkle(s, 0.5, 1.6, 20, 0.12, 4000, 9000);
    },
  },
  xp_tick: { dur: 0.1, vol: 0.22, ui: true, gap: 0.03, pv: 0.12, pri: 0, r: (s) => { const f = s.rr(1700, 1900); s.layer({ src: 'sine', f, a: perc(0.001, 0.03) }); s.layer({ src: 'sine', f: f * 2, a: perc(0.001, 0.015, 0.2) }); } },
  level_up: {
    dur: 2.7, vol: 0.85, ui: true, duck: 0.7, send: 0.35, pri: 1, r: (s) => {
      thump(s, 0, 80, 40, 0.2, 0.8, 2);
      for (const m of [50, 57, 62, 66]) brass(s, 0, mtof(m), 0.35, 0.4, 2500);
      for (const m of [50, 57, 62, 66, 69]) brass(s, 0.45, mtof(m), 1.8, 0.45, 2800);
      [74, 78, 81, 86, 90].forEach((m, i) => bell(s, 0.05 + i * 0.08, mtof(m), 0.3, 1.4));
      tinkle(s, 0.45, 1.8, 24, 0.12, 4000, 9000);
      s.fadeOut(0.3);
    },
  },
  quest_accept: {
    dur: 1.1, vol: 0.55, ui: true, send: 0.3, pri: 1, r: (s) => {
      brass(s, 0, mtof(62), 0.3, 0.6, 1600);
      brass(s, 0.28, mtof(69), 0.6, 0.6, 1800);
      s.layer({ dur: 0.3, src: 'noise', bp: 2500, bq: 1, a: E.mul(ahr(0.03, 0.1, 0.15, 0.15), E.lfo(30, 0.6)) });
    },
  },
  quest_progress: { dur: 0.75, vol: 0.45, ui: true, pri: 1, r: (s) => { bell(s, 0, mtof(81), 0.5, 0.7); bell(s, 0.1, mtof(86), 0.5, 0.8); } },
  quest_complete: {
    // Fanfare: D A D' rising, a borrowed-chord lift, then a bright D major arrival.
    dur: 3.1, vol: 0.85, ui: true, duck: 0.8, send: 0.35, pri: 1, r: (s) => {
      brass(s, 0, mtof(62), 0.2, 0.6, 2200);
      brass(s, 0.18, mtof(69), 0.2, 0.6, 2400);
      brass(s, 0.36, mtof(74), 0.5, 0.7, 2600);
      for (const m of [58, 65, 70]) brass(s, 0.6, mtof(m), 0.35, 0.35, 2200);
      for (const m of [50, 62, 66, 69, 74]) brass(s, 1.0, mtof(m), 1.5, 0.4, 3000);
      for (const t of [0, 0.36, 1.0]) thump(s, t, 90, 50, 0.15, 0.6, 2);
      [74, 78, 81, 86].forEach((m, i) => bell(s, 1.0 + i * 0.06, mtof(m), 0.25, 1.4));
      tinkle(s, 1.0, 1.6, 20, 0.1, 4000, 9000);
      s.fadeOut(0.4);
    },
  },
  heal_drink: {
    dur: 1.3, vol: 0.5, ui: true, r: (s) => {
      for (const t of [0, 0.28, 0.56]) {
        s.layer({ at: t, dur: 0.15, src: 'sine', f: E.exp(320, 200, 0.08), a: perc(0.005, 0.04, 0.6) });
        burst(s, t, 0.05, 0.3, { bp: 400, bq: 2 }, 0.005);
      }
      vox(s, 0.75, 0.35, E.exp(180, 150, 0.3), ahr(0.05, 0.1, 0.2, 0.4), V_A, undefined, undefined, 0.6, 0.1);
      bell(s, 0.8, mtof(86), 0.2, 0.6);
    },
  },
  player_hurt: {
    dur: 0.38, vol: 0.7, ui: true, max: 2, gap: 0.08, vars: 4, pri: 0, r: (s) => {
      thump(s, 0, 110, 55, 0.06, 1, 2);
      burst(s, 0, 0.05, 0.8, { lp: 1500 });
      vox(s, 0.005, 0.3, E.exp(s.rr(160, 185), 130, 0.15), ahr(0.01, 0.08, 0.1, 0.7), [600, 1000, 2500], undefined, undefined, 0.4, 0.3);
    },
  },
  player_death: {
    dur: 3.3, vol: 0.85, ui: true, duck: 0.9, send: 0.4, r: (s) => {
      vox(s, 0, 1.0, E.exp(200, 110, 0.9), ahr(0.02, 0.4, 0.5), V_A, V_U, E.lin(0, 1, 0.9), 0.4, 0.4);
      thump(s, 0.7, 80, 40, 0.1, 0.9, 2);
      burst(s, 0.7, 0.1, 0.5, { lp: 900 });
      thump(s, 1.3, 60, 40, 0.08, 0.6, 1.6);
      thump(s, 1.55, 60, 40, 0.08, 0.5, 1.6);
      thump(s, 2.3, 60, 40, 0.08, 0.35, 1.6);
      s.layer({ at: 0.8, dur: 2.5, src: 'sine', f: mtof(38), a: ahr(0.8, 0.6, 1.1, 0.4) });
      s.layer({ at: 0.8, dur: 2.5, src: 'sine', f: mtof(45), a: ahr(0.9, 0.5, 1.1, 0.2) });
      s.layer({ at: 0.8, dur: 2.5, src: 'sine', f: mtof(51), a: ahr(1, 0.4, 1.1, 0.12) });
    },
  },
  respawn: {
    dur: 2.3, vol: 0.6, ui: true, send: 0.4, r: (s) => {
      s.layer({ dur: 1.05, src: 'noise', bp: E.exp(300, 3000, 1), bq: 2, a: ahr(1, 0, 0.05, 0.4) });
      s.layer({ dur: 1.05, src: 'sine', f: E.exp(147, 294, 1), a: ahr(1, 0, 0.05, 0.3) });
      bell(s, 1.0, mtof(74), 0.4, 1.2);
      bell(s, 1.06, mtof(81), 0.35, 1.2);
      tinkle(s, 1.0, 1, 12, 0.12, 4000, 9000);
    },
  },
  hit_marker: { dur: 0.06, vol: 0.35, ui: true, gap: 0.02, pv: 0.03, pri: 0, r: (s) => { click(s, 0, 0.6, 3000, 0.002); s.layer({ src: 'sine', f: 2200, a: perc(0.001, 0.02, 0.4) }); } },
  kill_confirm: {
    dur: 0.45, vol: 0.5, ui: true, pri: 0, r: (s) => {
      click(s, 0, 0.6, 3000, 0.002);
      thump(s, 0, 120, 60, 0.05, 0.6, 1.6);
      s.layer({ at: 0.03, dur: 0.4, src: 'sine', f: 1760, a: perc(0.002, 0.12, 0.35) });
      s.layer({ at: 0.03, dur: 0.4, src: 'sine', f: 2640, a: perc(0.002, 0.08, 0.15) });
    },
  },

  // --- ambience beds (looped by the ambience layer) -----------------------------------------
  amb_whistle: {
    dur: 5, loop: 1, vars: 1, vol: 0.4, sr: LO, r: (s) => {
      const w = s.q(0.2);
      s.layer({ src: 'noise', bp: (t) => 900 * (1 + 0.15 * Math.sin(6.283 * w * t)), bq: 14, a: 0.6 });
      s.layer({ src: 'noise', bp: (t) => 1400 * (1 + 0.1 * Math.sin(6.283 * w * 2 * t + 2)), bq: 16, a: 0.4 });
    },
  },
  amb_grit: {
    dur: 4, loop: 1, vars: 1, vol: 0.4, sr: MID, r: (s) => {
      s.layer({ src: 'crackle', rate: 9000, hp: 2500, a: 0.6 });
      s.layer({ src: 'noise', hp: 4000, a: (t) => 0.3 * (1 + 0.5 * Math.sin(6.283 * s.q(0.5) * t)) });
    },
  },
  amb_town: {
    dur: 6, loop: 1, vars: 1, vol: 0.4, sr: LO, r: (s) => {
      // Distant babble: many short formant syllables + soft clatter, all low-passed.
      const vowels = [V_A, V_O, V_U, V_E, [400, 1600, 2500]];
      for (let i = 0; i < 46; i++) {
        const at = s.rr(0, s.dur - 0.3);
        const v0 = vowels[Math.floor(s.r() * vowels.length)];
        const v1 = vowels[Math.floor(s.r() * vowels.length)];
        const f0 = s.rr(110, 240);
        s.voice({ at, dur: 0.3, f0: E.exp(f0, f0 * s.rr(0.8, 1.2), 0.25), a: ahr(0.03, s.rr(0.05, 0.15), 0.06, s.rr(0.2, 0.6)), v0, v1, vowel: E.lin(0, 1, 0.25), breath: 0.3, rough: 0.2 });
      }
      for (let i = 0; i < 6; i++) s.modes({ at: s.rr(0, s.dur - 0.3), f: s.rr(600, 1400), ratios: WOOD, decays: 0.05, a: 0.2 });
      s.filter('lp', 1600);
      s.layer({ src: 'pink', lp: 700, a: 0.1 });
    },
  },
  amb_cave: {
    dur: 6, loop: 1.5, lin: true, vars: 1, vol: 0.5, sr: LO, r: (s) => {
      s.layer({ src: 'sine', f: s.q(41), a: 0.4, drive: 1.8 });
      s.layer({ src: 'sine', f: s.q(61.5), a: (t) => 0.2 * (1 + 0.5 * Math.sin(6.283 * s.q(0.17) * t)) });
      s.layer({ src: 'brown', lp: 100, a: 0.5 });
      s.layer({ src: 'noise', bp: 300, bq: 4, a: (t) => 0.12 * (1 + 0.8 * Math.sin(6.283 * s.q(0.33) * t)) });
    },
  },
  amb_water: {
    dur: 6, loop: 1, vars: 1, vol: 0.4, sr: LO, r: (s) => {
      s.layer({ src: 'noise', lp: 700, a: (t) => 0.4 * Math.pow(Math.max(0, Math.sin(6.283 * s.q(0.67) * t)), 2) + 0.2 * Math.pow(Math.max(0, Math.sin(6.283 * s.q(0.5) * t + 2)), 2) + 0.05 });
      for (let i = 0; i < 10; i++) s.layer({ at: s.rr(0, s.dur - 0.06), dur: 0.06, src: 'sine', f: E.exp(s.rr(300, 600), s.rr(700, 1200), 0.04), a: perc(0.004, 0.02, 0.12) });
    },
  },
  amb_night: {
    dur: 6, loop: 1, vars: 1, vol: 0.35, sr: MID, r: (s) => {
      // Two or three crickets at different pitches and rhythms over a soft night breeze.
      for (let c = 0; c < 3; c++) {
        const f = s.rr(3800, 5200);
        const period = s.rr(0.45, 0.8);
        const amp = s.rr(0.2, 0.5);
        for (let t = s.rr(0, period); t < s.dur; t += period * s.rr(0.95, 1.05)) {
          const pulses = 3 + Math.floor(s.r() * 2);
          for (let p = 0; p < pulses; p++) s.layer({ at: t + p * 0.03, dur: 0.025, src: 'sine', f, a: ahr(0.004, 0.012, 0.008, amp) });
        }
      }
      s.layer({ src: 'pink', lp: 500, a: 0.15 });
    },
  },
  amb_heat: {
    dur: 5, loop: 1, vars: 1, vol: 0.18, sr: MID, r: (s) => {
      s.layer({ src: 'noise', bp: 7000, bq: 2, a: (t) => 0.3 * (1 + 0.6 * Math.sin(6.283 * s.q(0.2) * t)) });
      s.layer({ src: 'sine', f: s.q(5200), a: (t) => 0.05 * (1 + Math.sin(6.283 * s.q(0.4) * t)) });
      s.layer({ src: 'sine', f: s.q(5230), a: 0.04 });
      s.layer({ src: 'sine', f: s.q(6810), a: (t) => 0.03 * (1 + Math.sin(6.283 * s.q(0.6) * t + 1)) });
    },
  },
};

/** Every sound id that exists. */
export const SFX_IDS: readonly string[] = Object.keys(SFX);

/** Default variation count by length: short sounds get more (they repeat more). */
export function varCount(R: Recipe): number {
  if (R.vars) return R.vars;
  if (R.loop) return 1;
  return R.dur <= 0.6 ? 3 : R.dur <= 1.3 ? 2 : 1;
}

/** Render one variation. Pure JS; returns peak-normalised mono samples. */
export function renderRecipe(id: string, v: number): { data: Float32Array; sr: number } | null {
  const R = SFX[id];
  if (!R) return null;
  const sr = R.sr ?? MID;
  const X = R.loop ?? 0;
  const s = new Synth(R.dur + X, sr, seedFrom(id, v));
  if (X) s.loopLen = R.dur;
  R.r(s, v);
  s.sanitize();
  s.dcblock();
  let data: Float32Array;
  if (X) {
    data = crossfadeLoop(s.buf, sr, X, !!R.lin);
  } else {
    s.fadeOut(Math.min(0.01, R.dur * 0.1));
    data = s.buf;
  }
  let p = 0;
  for (let i = 0; i < data.length; i++) {
    const a = Math.abs(data[i]);
    if (a > p) p = a;
  }
  if (p > 1e-9) {
    const g = 0.89 / p;
    for (let i = 0; i < data.length; i++) data[i] *= g;
  }
  return { data, sr };
}
