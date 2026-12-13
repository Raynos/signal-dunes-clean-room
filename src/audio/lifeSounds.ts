import type { Recipe } from './sfx';
import { E, type Synth } from './synth';

function air(s: Synth, at: number, dur: number, lo: number, hi: number, amp: number, attack = .28) {
  const e = E.ahr(dur * attack, dur * .09, dur * (.9 - attack));
  s.layer({ at, dur, src: 'pink', bp: E.exp(lo, hi, dur), bq: 1.32, a: (t) => amp * e(t) });
}

function bump(s: Synth, at: number, hz: number, a: number, d = .062) {
  s.modes({ at, f: hz, ratios: [1, 1.48, 2.83, 4.3], amps: [1, .51, .25, .12], decays: [d, d * .52, d * .36, d * .21], attack: .0016, a });
}

function thread(s: Synth, at: number, rate: number, f: number, a: number) {
  const e = E.ahr(.007, .032, .105);
  s.layer({ at, dur: .15, src: 'crackle', rate, bp: f, bq: 1.45, a: (t) => a * e(t) });
}

function close(dur: number, vol: number, r: Recipe['r'], far = 35): Recipe {
  return { dur, vol, r, far, ref: 3.9, gap: .17, vars: 2, sr: 32000, send: .095 };
}

export const LIFE_SOUNDS: Record<string, Recipe> = {
  work_ceramic: close(.56, .42, (s) => {
    const f = s.rr(878, 1090);
    s.modes({ f, ratios: [1, 1.89, 2.93, 4.51], decays: [.18, .094, .052, .033], amps: [.7, .37, .22, .21], attack: .0015 });
    bump(s, .13, f * .58, .5, .042);
    thread(s, .116, 1880, 1660, .35);
  }),
  work_pour: close(1.38, .62, (s) => {
    const flow = E.ahr(.09, .72, .53);
    s.layer({ dur: 1.38, src: 'noise', lp: 2750, hp: 280, a: (t) => .56 * flow(t) });
    s.layer({ dur: 1.36, src: 'crackle', rate: 2430, bp: E.pts(0, 1430, .42, 2560, 1.19, 1080), bq: 1.4, a: (t) => .65 * flow(t) });
    for (let i = 0; i < 24; i++) {
      const at = s.rr(.07, 1.31), f = s.rr(530, 1630), e = E.perc(.003, s.rr(.009, .037));
      s.layer({ at, dur: .09, src: 'sine', f: E.exp(f, f * 1.32, .053), a: (t) => .17 * e(t) * flow(at) });
    }
    bump(s, .044, 328, .35, .083);
  }),
  work_skin: close(.81, .45, (s) => {
    air(s, 0, .4, 770, 490, .78);
    air(s, .28, .5, 1180, 550, .61);
    bump(s, .074, 163, .34, .07);
    thread(s, .28, 1560, 1220, .58);
    bump(s, .39, 117, .44, .115);
  }),
  work_rope: close(.67, .43, (s) => {
    for (const [i, at] of [0, .11, .32].entries()) {
      thread(s, at, 2400 - i * 180, 1100 + i * 440, .96 - i * .17);
      bump(s, at + .053, 385 + i * 82, .31, .029);
    }
    air(s, .12, .53, 550, 980, .52);
  }),
  work_brush: close(.76, .39, (s) => {
    air(s, 0, .32, 1100, 2370, .76, .21);
    air(s, .29, .44, 2440, 760, .85, .16);
    thread(s, .05, 1650, 2420, .48);
    thread(s, .36, 1440, 2190, .38);
  }),
  work_quill: close(.48, .33, (s) => {
    thread(s, 0, 2600, 2960, .86);
    thread(s, .10, 2710, 2670, .73);
    thread(s, .23, 2170, 3180, .57);
    air(s, .016, .39, 2100, 1500, .54);
  }, 18),
  work_reel: close(.83, .46, (s) => {
    for (let i = 0, at = .03; i < 6; at += .037 + i++ * .018) bump(s, at, 817 + i * 47, .55 * (1 - i * .068), .025);
    air(s, .16, .59, 2690, 730, .68);
    thread(s, .44, 2150, 1660, .45);
  }, 42),
  work_lamp: close(.49, .4, (s) => {
    s.modes({ f: s.rr(1580, 2065), ratios: [1, 1.95, 2.83], amps: [.73, .44, .22], decays: [.085, .071, .026], attack: .004 });
    thread(s, .09, 2300, 2000, .77);
    air(s, .16, .3, 770, 490, .62);
  }),
  work_anvil: close(1.09, .52, (s) => {
    const f = s.rr(740, 820);
    s.modes({ f, ratios: [1, 1.29, 2.67, 3.79, 5.43], amps: [.84, .54, .28, .24, .13], decays: [.31, .24, .16, .08, .04], attack: .001 });
    bump(s, .004, 178, .58, .079);
    thread(s, .09, 790, 3320, .43);
  }, 95),
  land_erg: close(1.72, .52, (s) => {
    air(s, 0, 1.7, 1050, 465, .79);
    const envelope = E.ahr(.21, .31, 1.15);
    s.layer({ dur: 1.7, src: 'sine', f: E.pts(0, 505, .53, 662, .8, 494, 1.56, 321), a: (t) => .35 * envelope(t), vib: [3.72, .12] });
    thread(s, .3, 1370, 1720, .29);
  }, 75),
  land_marrow: close(1.29, .48, (s) => {
    bump(s, .052, 377, .72, .12);
    bump(s, .18, 280, .79, .1);
    bump(s, .429, 562, .48, .12);
    air(s, .006, 1.25, 467, 155, .72);
  }, 76),
  land_glass: close(1.58, .43, (s) => {
    const f = s.rr(766, 892);
    s.modes({ at: .08, f, ratios: [1, 2.19, 2.21, 3.71], amps: [.45, .71, .4, .21], decays: [.63, .5, .48, .35], attack: .078 });
    air(s, .02, 1.52, 3100, 1670, .41);
  }, 71),
  land_high: close(1.39, .5, (s) => {
    air(s, 0, 1.36, 630, 1490, .83);
    const strain = E.ahr(.27, .1, .98);
    s.layer({ at: .032, dur: 1.35, src: 'tri', f: E.pts(0, 311, .43, 340, 1.34, 275), lp: 920, a: (t) => .42 * strain(t) });
    thread(s, .35, 1570, 2150, .33);
  }, 82),
  hoof_hard: { ...close(.31, .48, (s) => {
    bump(s, 0, s.rr(159, 237), 1, .042);
    bump(s, .019, 425, .44, .022);
    thread(s, .015, 2480, 1890, .65);
  }, 74), vars: 4, gap: .035, pri: 0 },
  hoof_soft: { ...close(.3, .54, (s) => {
    bump(s, 0, s.rr(105, 142), .92, .061);
    thread(s, .027, 3620, 1240, .5);
    air(s, .005, .19, 1060, 510, .55, .09);
  }, 74), vars: 4, gap: .035, pri: 0 },
  camel_whistle: { ...close(.77, .58, (s) => {
    const lips = E.ahr(.032, .079, .16);
    const slides = [E.pts(0, 1550, .043, 1660, .25, 1460), E.pts(0, 1810, .046, 1930, .25, 1690)];
    slides.forEach((f, i) => s.layer({ at: i * .31, dur: .27, src: 'sine', f, a: lips, vib: [6.2, .08] }));
    air(s, .019, .64, 3210, 2050, .31);
  }, 130), ref: 8 },
  hero_effort: { ...close(.42, .32, (s) => {
    const breath = E.ahr(.013, .025, .24), f = s.rr(168, 216);
    s.voice({ dur: .33, f0: E.pts(0, f * 1.09, .11, f, .26, f * .72), a: breath, v0: [654, 1440, 2630], v1: [417, 972, 2280], vowel: E.lin(0, 1, .26), breath: .7, rough: .26 });
    air(s, .06, .34, 2700, 876, .58);
  }, 13), vars: 4, pri: 0 },
  kit_fastener: close(.54, .42, (s) => {
    thread(s, 0, 1630, 1100, .81);
    bump(s, .11, 551, .47, .043);
    thread(s, .13, 2390, 1510, .68);
    bump(s, .31, 820, .58, .045);
  }, 19),
  kit_metal: close(.63, .45, (s) => {
    thread(s, 0, 2320, 1890, .73);
    s.modes({ at: .099, f: 1710, ratios: [1, 1.28, 2.9], amps: [.87, .4, .25], decays: [.132, .09, .07], attack: .005 });
    bump(s, .381, 560, .71, .035);
  }, 24),
  kit_glass: close(.69, .39, (s) => {
    air(s, 0, .21, 1900, 1230, .56);
    s.modes({ at: .12, f: 747, ratios: [1, 2.03, 2.78, 4.9], decays: [.32, .21, .13, .07], amps: [.81, .62, .26, .18], attack: .007 });
    thread(s, .35, 1630, 2200, .46);
  }, 24),
  singer_surge: { ...close(.8, .74, (s) => {
    air(s, 0, .79, 403, 1980, .85, .14);
    const strain = E.ahr(.07, .19, .48);
    s.layer({ dur: .75, src: 'tri', f: E.pts(0, 62, .35, 116, .67, 89), a: strain, fm: [2.01, .14], drive: 1.7 });
    thread(s, .16, 3070, 1160, .48);
  }, 245), ref: 14, focus: .8 },
};
