import type { Recipe } from './sfx';
import { E, mtof, type Synth } from './synth';
import { ROAD_VOICES, VOICE_PITCH, type RoadVoice } from './voices';

function grit(s: Synth, at: number, hz: number, strength: number, length = .10) {
  const env = E.ahr(.002, .014, length - .016);
  s.layer({ at, dur: length, src: 'crackle', rate: 5100, bp: hz, bq: 1.42, a: t => env(t) * strength });
}

function bearing(hz: number, strength: number): Recipe {
  return {
    dur: .69, vol: strength, pv: 0, ref: 14, far: 98, send: .12, vars: 1, pri: 1, sr: 24000,
    r: s => {
      grit(s, 0, hz * 6.7, .63, .065);
      s.modes({ f: hz, ratios: [1, 1.92, 2.72, 5.65], decays: [.22, .153, .078, .044],
        amps: [.58, .52, .29, .16], attack: .002 });
      s.modes({ at: .091, f: hz * 1.008, ratios: [1, 2.08, 3.89], decays: [.17, .12, .065],
        amps: [.34, .26, .15], attack: .005 });
      s.fadeOut(.14);
    },
  };
}

const BELL_BODY: Record<RoadVoice, readonly [number[], number[], number[]]> = {
  erg: [[1, 2.08, 3.47, 5.72], [.27, .13, .082, .030], [.59, .26, .42, .13]],
  marrow: [[1, 1.86, 2.75, 4.51], [.096, .079, .045, .022], [.72, .31, .44, .23]],
  glass: [[1, 2.019, 3.41, 5.54], [.35, .43, .28, .095], [.39, .49, .28, .11]],
  high: [[1, 2.42, 3.84, 6.08], [.32, .21, .14, .073], [.36, .52, .32, .15]],
};

function bell(voice: RoadVoice): Recipe {
  const [ratios, decays, amps] = BELL_BODY[voice];
  return {
    dur: .74, vol: .41, ref: 8, far: 50, gap: .16, pv: 0, send: .16, pri: 1, sr: 32000, vars: 1,
    r: s => {
      const f = mtof(VOICE_PITCH[voice]);
      grit(s, 0, f * 6.85, .44, .052);
      s.modes({ f, ratios, decays, amps, attack: .0017 });
      s.modes({ at: .044, f: f * 1.011, ratios: [1, 2.04, 5.12], decays: [.19, .11, .039],
        amps: [.18, .16, .073], attack: .005 });
      s.fadeOut(.14);
    },
  };
}

function handCue(dur: number, r: Recipe['r']): Recipe {
  return { dur, r, vol: .72, ref: 16, far: 106, focus: .88, gap: .2, send: .13, pri: 1, vars: 1, pv: 0, sr: 32000 };
}

export const RESONANCE_SOUNDS: Record<string, Recipe> = {
  // First tooth, accelerating links, brake and the two bronze stops.
  // The stops arrive with the sounding board at .93 s.
  choir_chain: {
    dur: 1.38, vol: .53, ref: 11, far: 44, gap: .5, pv: 0, send: .18, pri: 1, vars: 1, sr: 24000,
    r: s => {
      const fall = E.ahr(.24, .29, .39);
      s.layer({ dur: .92, src: 'brown', bp: E.pts(0, 107, .46, 242, .92, 103), bq: 1.64, a: t => fall(t) * .56 });
      for (let i = 0; i <= 16; i++) {
        const t = .035 + .895 * Math.acos(1 - i / 8) / Math.PI;
        const f = i % 2 ? 742 : 667;
        grit(s, t, f * 2.6, .28, .044);
        s.modes({ at: t, f, ratios: [1, 2.61], decays: [.024, .015], amps: [.19, .11], attack: .001 });
      }
      for (const at of [.93, .976]) {
        grit(s, at, 1054, .43, .098);
        s.modes({ at, f: at < .95 ? 106 : 142, ratios: [1, 2.2, 6.71],
          decays: [.103, .08, .045], amps: [.64, .34, .12], attack: .003 });
      }
      s.fadeOut(.08);
    },
  },
  ...Object.fromEntries(ROAD_VOICES.map(voice => [`bell_strike_${voice}`, bell(voice)])),
  spire_key_turn: {
    dur: .78, vol: .81, ref: 7, far: 55, send: .06, pri: 1, vars: 1, pv: 0, sr: 32000,
    r: s => {
      for (const [time, frequency, strength] of [[0, 611, .76], [.13, 499, .38], [.37, 438, .36], [.616, 337, .91]]) {
        grit(s, time, frequency * 4.2, strength, .073);
        s.modes({ at: time, f: frequency, ratios: [1, 2.38, 4.63], decays: [.054, .034, .027],
          amps: [strength, strength * .64, strength * .36], attack: .002 });
      }
      const pull = E.ahr(.085, .22, .235);
      s.layer({ at: .051, dur: .56, src: 'pink', bp: E.exp(540, 1375, .51), bq: 1.88, a: t => pull(t) * .62 });
    },
  },
  spire_bearing_low: bearing(128, .58),
  spire_bearing_mid: bearing(173, .50),
  spire_bearing_high: bearing(236, .56),
  clatter_shell_break: {
    dur: 1.28, vol: .86, ref: 10, far: 83, gap: .31, focus: 1.25, send: .045, pri: 1, sr: 32000, vars: 2,
    r: (s, v) => {
      const f = 290 + v * 34;
      for (const [time, strength] of [[0, 1], [.043, .77], [.124, .5]]) {
        grit(s, time, f * 8, strength, .073);
        s.modes({ at: time, f, ratios: [1, 1.76, 2.98, 5.14], decays: [.066, .082, .045, .029],
          amps: [strength * .52, strength * .72, strength * .39, strength * .2], attack: .0016 });
      }
      const fallen = E.perc(.008, .095);
      s.layer({ at: .27, dur: .45, src: 'tri', f: E.exp(162, 65, .17), a: t => fallen(t) * .56 });
      s.debris({ at: .19, dur: 1.04, n: 20, f: [640, 3880], decay: [.018, .072], a: .72, fall: .82 });
      s.fadeOut(.12);
    },
  },
  cantor_baton: {
    dur: .89, vol: .75, ref: 16, far: 110, gap: .23, focus: 1.1, send: .22, pri: 1, vars: 1, pv: 0,
    r: s => {
      grit(s, 0, 2350, .63, .18);
      grit(s, .23, 1590, .44, .22);
      s.modes({ at: .016, f: 168, ratios: [1, 1.77, 3.39, 5.76],
        decays: [.22, .19, .077, .044], amps: [.53, .64, .28, .18], attack: .019 });
      const lifting = E.ahr(.10, .26, .36);
      s.layer({ at: .045, dur: .73, src: 'pink', bp: E.exp(263, 1610, .53), bq: 2.4, a: t => lifting(t) * .42 });
    },
  },
  cantor_sweep: handCue(.56, s => {
    grit(s, 0, 1880, .74, .12);
    const arc = E.ahr(.04, .14, .31);
    s.layer({ at: .035, dur: .49, src: 'pink', bp: E.exp(2220, 795, .42), bq: 1.44, a: t => arc(t) * .91 });
    s.modes({ at: .018, f: 324, ratios: [1, 2.28, 4.71], decays: [.16, .083, .042], amps: [.52, .38, .3], attack: .012 });
  }),
  cantor_blades: handCue(.55, s => {
    for (const [index, at] of [0, .096, .173, .258].entries()) {
      grit(s, at, 1350 + index * 390, .49 + index * .08, .061);
      s.modes({ at, f: 284 + index * 27, ratios: [1, 2.92, 4.453], decays: [.095, .065, .037],
        amps: [.28, .49, .36], attack: .002 });
    }
  }),
  cantor_step: handCue(.57, s => {
    for (const [at, hz] of [[.012, 161], [.20, 128]]) {
      const weight = E.perc(.006, .079);
      s.layer({ at, dur: .27, src: 'tri', f: E.exp(hz, hz * .6, .14), a: t => weight(t) * .75 });
      grit(s, at + .008, hz * 8.6, .58, .10);
    }
    s.debris({ at: .20, dur: .34, n: 10, f: [410, 2230], decay: [.015, .038], a: .36, fall: .82 });
  }),
  cantor_charge: handCue(.79, s => {
    const hum = E.ahr(.045, .27, .455);
    s.layer({ dur: .77, src: 'tri', f: E.exp(211, 378, .54), a: t => hum(t) * .69, fm: [1.49, .135] });
    s.layer({ at: .05, dur: .7, src: 'pink', bp: E.exp(430, 2600, .51), bq: 2.74, a: t => hum(t) * .69 });
    grit(s, .31, 2180, .39, .10);
  }),
  cantor_fall: {
    dur: 2.2, vol: .75, ref: 14, far: 96, focus: 2.2, send: .31, pri: 1, vars: 1, pv: 0,
    r: s => {
      const fall = E.perc(.013, .24);
      s.layer({ at: .28, dur: 1.1, src: 'tri', f: E.exp(86, 43, .36), a: t => fall(t) * .85 });
      grit(s, 0, 1730, .52, .19);
      grit(s, .29, 1020, .84, .37);
      s.modes({ at: .62, f: 337, ratios: [1, 2.08, 3.86], decays: [.35, .23, .1],
        amps: [.45, .28, .18], attack: .015 });
      s.debris({ at: .35, dur: 1.73, n: 23, f: [350, 1689], decay: [.019, .10], a: .61, fall: .81 });
      s.fadeOut(.19);
    },
  },
};
