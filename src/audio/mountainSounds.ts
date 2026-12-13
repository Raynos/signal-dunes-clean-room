import type { Recipe } from './sfx';
import { E, type Synth } from './synth';
import { ROAD_VOICES, VOICE_PITCH, writeVoice } from './voices';

function roughStone(s: Synth, at: number, dur: number, lo: number, hi: number, strength: number) {
  const env = E.ahr(Math.min(.027, dur * .2), dur * .22, dur * .73);
  s.layer({ at, dur, src: 'crackle', rate: 2860, bp: E.pts(0, hi, dur * .26, hi * .64, dur, lo), bq: 1.12, a: (t) => env(t) * strength });
}

function weight(s: Synth, at: number, hz: number, downTo: number, decay: number, strength: number) {
  const f = E.exp(hz, downTo, decay * 2);
  const env = E.perc(.004, decay);
  s.layer({ at, dur: decay * 7, src: 'sine', f, ph: 0, drive: 2.13, a: (t) => env(t) * strength });
  s.layer({ at, dur: decay * 5, src: 'sine', f: (t) => f(t) * 2.1, ph: 0, a: (t) => env(t) * strength * .24 });
}

function grainFall(s: Synth, at: number, dur: number, n: number, a: number) {
  s.debris({ at, dur, n, f: [390, 2760], decay: [.012, .063], a, fall: .62 });
}

function feet(front: boolean): Recipe {
  return {
    dur: front ? 1.45 : 1.82, vol: front ? .88 : .78, ref: 20, far: 1600, gap: .1, sr: 22050,
    pv: .06, vars: 2, max: 3, send: .18,
    r: (s) => {
      weight(s, 0, front ? 77 : 58, front ? 31 : 26, .23, .86);
      roughStone(s, 0, front ? .31 : .75, 278, front ? 1470 : 2220, .82);
      grainFall(s, .044, front ? .96 : 1.58, front ? 19 : 31, .53);
      if (!front) weight(s, .29, 96, 47, .105, .48);
    },
  };
}

export const MOUNTAIN_SOUNDS: Record<string, Recipe> = {
  ...Object.fromEntries(ROAD_VOICES.map((name) => [`uzur_spire_${name}`, {
    dur: 2.65, ref: 42, far: 2400, pv: 0, focus: .9, vol: .92, send: .39, vars: 1, sr: 22050,
    r: (s: Synth) => {
      writeVoice(s, name, VOICE_PITCH[name], 0, 2.3, .89);
      writeVoice(s, name, VOICE_PITCH[name] + 12, .155, 1.8, .22);
      s.fadeOut(.24);
    },
  } satisfies Recipe])),
  uzur_slab: {
    dur: 3.54, vol: .96, ref: 37, far: 2000, gap: .25, focus: 2, send: .2, vars: 1, sr: 22050, r: (s) => {
      const env = E.ahr(.12, .82, 1.91);
      s.layer({ dur: 3.38, src: 'brown', lp: E.pts(0, 680, .71, 272, 1.3, 940, 3.2, 92), a: env });
      roughStone(s, .014, 1.57, 254, 1370, .96);
      grainFall(s, .15, 2.98, 57, .56);
      weight(s, .39, 72, 34, .23, .58);
      weight(s, 1.13, 58, 18, .31, 1);
      weight(s, 1.57, 64, 25, .22, .48);
    },
  },
  uzur_front: feet(true),
  uzur_rear: feet(false),
  uzur_vent: {
    dur: .96, vol: .76, ref: 22, far: 460, focus: 1.25, vars: 2, send: .14, r: (s) => {
      roughStone(s, 0, .56, 470, 3700, 1);
      const flow = E.ahr(.014, .19, .68);
      s.layer({ dur: .94, src: 'pink', bp: E.exp(2630, 460, .72), bq: 1.17, a: flow });
      s.modes({ at: .16, f: 183, ratios: [1, 2.13, 5.2], decays: [.128, .09, .075], amps: [.72, .46, .21], attack: .005 });
    },
  },
  uzur_charge: {
    dur: .8, vol: .85, ref: 31, far: 1050, focus: 1.12, vars: 2, send: .15, pri: 0, r: (s) => {
      const env = E.ahr(.032, .31, .44);
      s.layer({ dur: .79, src: 'tri', f: E.pts(0, 120, .31, 196, .59, 288, .77, 353), a: env, fm: [2.19, .21], drive: 1.65 });
      s.modes({ f: 679, ratios: [1, 1.99, 3.63], decays: [.22, .1, .049], amps: [.61, .46, .19], attack: .004 });
      roughStone(s, .26, .53, 625, 1890, .61);
    },
  },
  uzur_lift: {
    dur: .77, vol: .82, ref: 15, far: 670, focus: 1.18, vars: 2, send: .13, pri: 0, r: (s) => {
      roughStone(s, 0, .64, 310, 1240, .95);
      s.modes({ at: .019, f: 181, ratios: [1, 1.57, 2.63, 4.15], decays: [.163, .11, .08, .05], amps: [.7, .54, .36, .16], attack: .004 });
      grainFall(s, .085, .65, 7, .55);
      weight(s, .294, 99, 72, .108, .57);
    },
  },
  uzur_braced: {
    dur: .62, vol: .81, ref: 11, far: 200, focus: .72, send: .14, pri: 0, r: (s) => {
      weight(s, 0, 154, 75, .08, .67);
      s.ks({ at: .012, f: 165, dur: .58, t60: .75, bright: .44, pick: .32, a: .72 });
      roughStone(s, .025, .24, 610, 1880, .49);
    },
  },
  uzur_core_front: {
    dur: 2.1, vol: .93, ref: 32, far: 1650, focus: 2, sr: 22050, send: .22, vars: 2, r: (s) => {
      weight(s, 0, 69, 22, .35, 1);
      roughStone(s, 0, .66, 480, 3390, .98);
      grainFall(s, .023, 1.99, 44, .81);
    },
  },
  uzur_core_rear: {
    dur: 2.17, vol: .94, ref: 32, far: 1650, focus: 2, sr: 22050, send: .29, vars: 2, r: (s) => {
      weight(s, 0, 78, 27, .26, .94);
      roughStone(s, .028, 1.42, 290, 1480, .84);
      grainFall(s, .12, 1.92, 25, .67);
      weight(s, .62, 50, 19, .14, .48);
    },
  },
  uzur_core_chest: {
    dur: 2.48, vol: .98, ref: 36, far: 1820, focus: 2.6, sr: 22050, send: .34, vars: 2, r: (s) => {
      weight(s, 0, 82, 26, .33, .81);
      s.modes({ f: 213, ratios: [1, 1.91, 3.13, 5.76, 7.4], decays: [.45, .26, .186, .09, .065], amps: [.71, .61, .43, .29, .18], attack: .002 });
      roughStone(s, .09, .92, 270, 3500, .94);
      grainFall(s, .21, 2.25, 39, .63);
    },
  },
  boss_roar: {
    dur: 3.7, vol: .99, ref: 65, far: 1900, send: .26, focus: 1.8, vars: 1, sr: 22050, r: (s) => {
      const env = E.ahr(.12, 1.16, 2.38);
      const f0 = E.pts(0, 36, .3, 48, 1.13, 54, 1.89, 33, 3.41, 20);
      s.voice({ dur: 3.58, f0, a: env, v0: [297, 480, 883], v1: [382, 717, 1194], vowel: E.pts(0, 0, 1.08, 1, 3.53, .18), breath: .43, rough: .94 });
      s.layer({ dur: 3.6, src: 'tri', f: (t) => f0(t) * 1.99, lp: 630, a: (t) => .66 * env(t), drive: 2.6 });
      s.layer({ dur: 3.68, src: 'brown', bp: E.exp(130, 367, 1.38), bq: 1.13, a: (t) => .48 * env(t) });
      grainFall(s, .12, 3.51, 43, .31);
    },
  },
  uzur_sweep: {
    dur: 2.17, loop: .49, lin: true, vol: .67, ref: 21, far: 620, send: .072, vars: 1, sr: 22050, r: (s) => {
      const flap = s.q(9.1);
      s.layer({ src: 'tri', f: s.q(88), a: (t) => .43 + .22 * Math.cos(2 * Math.PI * flap * t), drive: 1.7 });
      s.layer({ src: 'saw', f: s.q(173), bp: 595, bq: 2.1, a: .28 });
      s.layer({ src: 'pink', bp: 1835, bq: 1.26, a: .55 });
      s.layer({ src: 'crackle', rate: 4130, lp: 3170, a: .38 });
    },
  },
  uzur_fall: {
    dur: 6.45, vol: 1.05, ref: 45, far: 2800, focus: 5.8, send: .21, vars: 1, sr: 22050, r: (s) => {
      const env = E.ahr(.12, 1.38, 4.88);
      s.layer({ dur: 6.42, src: 'brown', lp: E.pts(0, 790, 1.26, 113, 2.46, 530, 6.21, 131), a: env });
      roughStone(s, .03, 2.72, 180, 1900, .68);
      roughStone(s, 2.65, 2.8, 242, 2520, .85);
      grainFall(s, .11, 6.16, 119, .67);
      weight(s, 1.58, 71, 22, .46, .72);
      weight(s, 2.7, 53, 16, .64, 1);
      weight(s, 3.88, 65, 23, .44, .53);
    },
  },
  uzur_settle: {
    dur: 1.84, vol: .65, ref: 28, far: 1450, send: .24, vars: 1, sr: 22050, r: (s) => {
      roughStone(s, .028, .47, 262, 1370, .45);
      weight(s, 0, 49, 19, .21, .61);
      grainFall(s, .08, 1.69, 21, .64);
    },
  },
};
