import type { Recipe } from './sfx';
import { E, type Synth } from './synth';

const TAU = Math.PI * 2;

function grit(s: Synth, at: number, centre: number, d: number, a: number, rate = 2800) {
  const env = E.perc(.003, d);
  s.layer({ at, dur: d * 7, src: 'crackle', rate, bp: centre, bq: 1.18, a: (t) => a * env(t) });
}

function brush(s: Synth, at: number, d: number, lo: number, hi: number, a: number, q = 1.4) {
  const env = E.ahr(d * .2, d * .12, d * .67);
  s.layer({ at, dur: d, src: 'pink', bp: E.exp(lo, hi, d), bq: q, a: (t) => a * env(t) });
}

function knock(s: Synth, at: number, pitch: number, d: number, a: number) {
  s.modes({ at, f: pitch, ratios: [1, 1.954, 3.27], decays: [d, d * .53, d * .29], amps: [1, .43, .22], attack: .0025, a });
}

function scrape(s: Synth, at: number, length: number, f: number, a: number) {
  const env = E.ad(.016, length - .016, 1.6);
  s.layer({ at, dur: length, src: 'crackle', rate: 1900, bp: E.exp(f, f * .61, length), bq: 2.7, a: (t) => a * env(t) });
  knock(s, at, f * .27, .022, a * .43);
}

function tail(s: Synth, at: number, length: number, count: number, lo: number, hi: number, a: number) {
  s.debris({ at, dur: length, n: count, f: [lo, hi], decay: [.013, .061], a, fall: .72 });
}

function cue(dur: number, ref: number, r: Recipe['r']): Recipe {
  return { dur, r, ref, focus: .62, vol: .74, far: ref * 7, gap: .13, send: .065, sr: 32000, pri: 0, vars: 2 };
}

export const FIELD_SOUNDS: Record<string, Recipe> = {
  tell_axle: cue(.71,7,(s)=>{
    for(const at of [0,.22]){
      knock(s,at,at?632:477,.046,.94);
      grit(s,at+.011,at?2230:1610,.041,.62);
    }
    scrape(s,.285,.24,s.rr(1220,1440),.63);
    brush(s,.284,.38,1840,415,.91);
  }),
  tell_claw: cue(.39, 7, (s) => {
    scrape(s, 0, .102, s.rr(1640, 1900), .98);
    scrape(s, .094, .17, s.rr(1820, 2220), .73);
    brush(s, .04, .27, 1150, 430, .72);
  }),
  tell_shell: cue(.64, 12, (s) => {
    scrape(s, 0, .18, 1790, 1);
    knock(s, .085, 264, .058, .75);
    scrape(s, .168, .21, 1340, .91);
    grit(s, .21, 935, .062, .66);
    brush(s, .21, .4, 940, 280, .69);
  }),
  tell_buckle: cue(.61, 12, (s) => {
    knock(s, 0, 183, .07, .85);
    knock(s, .15, 227, .09, .78);
    brush(s, .045, .49, 440, 2150, .64, 3);
    grit(s, .24, 1410, .065, .45);
  }),
  tell_fin: cue(.72, 11, (s) => {
    const env = E.ahr(.04, .16, .49);
    s.layer({ dur: .71, src: 'tri', f: E.pts(0, 191, .21, 163, .58, 90), a: (t) => .76 * env(t) * (.67 + .33 * Math.cos(TAU * t * 14)) });
    brush(s, 0, .63, 1100, 430, .78);
    grit(s, .08, 650, .091, .74, 1500);
  }),
  tell_hoof: cue(.63, 12, (s) => {
    for (const [i, at] of [0, .174, .236].entries()) {
      knock(s, at, i === 0 ? 246 : 180, .039, i === 0 ? .92 : .61);
      grit(s, at + .006, 730, .032, .52, 2250);
    }
    brush(s, .019, .59, 2300, 1280, .57);
  }),
  tell_saddle: cue(.57, 11, (s) => {
    knock(s, .007, 460, .042, .82);
    scrape(s, 0, .12, 870, .87);
    knock(s, .14, 752, .071, .84);
    brush(s, .19, .34, 1120, 590, .38);
  }),
  tell_rusk_feint: cue(.72, 11, (s) => {
    brush(s, 0, .24, 1630, 385, .95, 2.7);
    scrape(s, .29, .16, 910, .89);
    knock(s, .42, 520, .078, 1);
  }),
  tell_hound: cue(.43, 10, (s) => {
    // A short bark falling into the scrape of the hind feet.
    s.voice({at:0,dur:.29,f0:E.pts(0,194,.043,357,.24,133),a:E.ahr(.014,.053,.21),
      v0:[615,1150,2380],v1:[461,901,1680],vowel:E.lin(0,1,.18),breath:.28,rough:.43});
    brush(s,.089,.25,1630,580,.64);
    grit(s,.145,1020,.036,.6);
  }),
  tell_snort: cue(.59, 10, (s) => {
    const half = E.ahr(.008, .14, .33);
    s.voice({ at: .045, dur: .49, f0: E.pts(0, 156, .09, 189, .38, 117), a: half, v0: [370, 1040, 1850], v1: [580, 1280, 2340], vowel: E.lin(0, .75, .32), breath: .46, rough: .32 });
    scrape(s, 0, .21, 640, .6);
    grit(s, .11, 890, .061, .77);
  }),
  tell_wing: cue(.67, 13, (s) => {
    brush(s, 0, .23, 860, 2700, .94, 2.3);
    brush(s, .18, .39, 2780, 720, .91, 1.73);
    const call = E.perc(.018, .11);
    s.layer({ at: .06, dur: .47, src: 'sine', f: E.pts(0, 1060, .1, 1420, .3, 800), fm: [2, .126], a: (t) => .32 * call(t) });
  }),
  tell_prism: cue(.73, 13, (s) => {
    for (const [i, at] of [0, .13, .36].entries()) {
      const f = 606 + i * 128;
      s.modes({ at, f, ratios: [1, 2.21, 3.77], decays: [.106, .08, .031], amps: [.56, .35, .25], attack: .003 });
      grit(s, at, f * 2.34, .034, .54, 4400);
    }
    brush(s, .11, .56, 480, 3860, .66, 3.4);
  }),
  tell_echo_volley: cue(.62, 12, (s) => {
    const notes = [318, 382, 470];
    const breath = E.ahr(.016, .042, .125);
    for (const [index, f] of notes.entries()) {
      const at = index * .151;
      s.layer({ at, dur: .19, src: 'tri', f: E.exp(f * .93, f, .056), a: (t) => breath(t) * .91 });
      brush(s, at, .18, f * 3.4, f * 2.1, .78, 2.8);
    }
  }),
  tell_echo_ring: cue(.8, 12, (s) => {
    const swell = E.ahr(.072, .29, .4);
    s.layer({ dur: .77, src: 'sine', f: E.exp(266, 152, .61), fm: [1.5, .1], a: (t) => swell(t) * .74 });
    brush(s, .025, .76, 440, 1620, .93, 2.3);
    brush(s, .26, .51, 2570, 1180, .61, 1.5);
  }),
  tell_listener: cue(.74, 15, (s) => {
    knock(s, 0, 198, .14, .91);
    knock(s, .167, 113, .22, .67);
    const drift = E.ahr(.052, .22, .37);
    s.layer({ at: .032, dur: .66, src: 'tri', f: E.exp(126, 147, .37), a: (t) => .42 * drift(t) });
    brush(s, 0, .71, 670, 280, .59, 2.6);
  }),
  tell_glint: cue(.67, 16, (s) => {
    knock(s, 0, 1780, .041, .73);
    knock(s, .044, 1290, .082, .92);
    scrape(s, .142, .16, 2320, .55);
    knock(s, .291, 1905, .061, .79);
  }),
  tell_draw: cue(.62, 13, (s) => {
    scrape(s, 0, .16, 950, .67);
    const pull = E.ahr(.035, .2, .3);
    s.layer({ dur: .58, src: 'tri', f: E.exp(152, 392, .25), bp: 690, bq: 3, a: (t) => .66 * pull(t) });
    knock(s, .31, 430, .061, .79);
  }),
  tell_human: cue(.33, 8, (s) => {
    const breath = E.ahr(.011, .036, .23);
    s.voice({ dur: .28, f0: E.exp(198, 151, .14), a: breath, v0: [630, 1320, 2480], v1: [490, 970, 2240], vowel: E.lin(0, 1, .24), breath: .58, rough: .25 });
    scrape(s, 0, .144, 1390, .5);
  }),
  tell_stone: cue(.61, 10, (s) => {
    knock(s, 0, 167, .113, .78);
    scrape(s, 0, .33, 860, .81);
    knock(s, .19, 252, .066, .69);
    tail(s, .19, .4, 8, 420, 1430, .49);
  }),
  wake_edge: {
    dur: 1.26, loop: .26, vol: .64, ref: 8, far: 110, send: .03, pri: 0, sr: 32000, r: (s) => {
      s.layer({ src: 'pink', bp: 1210, bq: 1.3, a: (t) => .58 + .24 * Math.sin(TAU * s.q(4.1) * t) });
      s.layer({ src: 'crackle', rate: 3750, bp: 2490, bq: .9, a: .34 });
      s.layer({ src: 'pink', lp: 430, a: .39 });
    },
  },
  wake_lee: {
    dur: 1.62, loop: .38, vol: .42, ref: 6, far: 48, send: .035, pri: 1, sr: 22050, r: (s) => {
      s.layer({ src: 'pink', bp: 570, bq: 1.91, a: (t) => .48 + .15 * Math.sin(TAU * s.q(1.45) * t) });
      s.layer({ src: 'brown', lp: 290, a: .38 });
      s.layer({ src: 'crackle', rate: 880, bp: 1050, bq: 1.6, a: .07 });
    },
  },
  // Two rising shell taps in the first tenth of a second. Keep the
  // following space for the effort of jumping away from the sand.
  wake_catch: { ...cue(.255, 7, (s) => {
    knock(s, 0, 622, .034, 1.14);
    brush(s, 0, .156, 810, 3340, .49, 2.7);
    knock(s, .058, 933, .043, .96);
    grit(s, .022, 1850, .025, .28);
  }), vars: 1, send: .027, focus: .46 },
  wake_stop: { dur: .61, vol: .67, ref: 8, far: 86, pv: .08, send: .03, pri: 1, r: (s) => {
    knock(s, 0, 183, .058, .47);
    grit(s, .012, 2130, .064, .95);
    tail(s, .043, .52, 17, 540, 2530, .65);
  } },
  prism_ground: { ...cue(.76, 13, (s) => {
    grit(s, 0, 4600, .028, .94, 7800);
    knock(s, 0, 152, .146, .81);
    knock(s, .039, 1210, .094, .67);
    tail(s, .028, .61, 21, 500, 3290, .58);
  }), focus: 1 },
  listener_answer: { ...cue(.69, 14, (s) => {
    knock(s, 0, 195, .115, .8);
    brush(s, .036, .63, 480, 230, .72, 2.6);
    knock(s, .18, 325, .09, .51);
  }), focus: .49 },
  // A tight fabric crack above the two foot taps. The low answer
  // drags grit along the floor, with no bright metal transient.
  rusk_snap: { ...cue(.34,11,s=>{
    knock(s,0,1148,.037,.92);
    grit(s,0,3680,.022,.8,6600);
    brush(s,.009,.145,2150,5400,.81,2.8);
    knock(s,.058,1567,.041,.45);
  }),focus:.98 },
  rusk_stamp: { ...cue(.36,11,s=>{
    knock(s,0,162,.056,1);
    knock(s,.026,295,.038,.49);
    grit(s,.014,780,.048,.66,1470);
    brush(s,.007,.24,650,243,.93);
  }),focus:.93 },
  rusk_spent: { ...cue(.73,11,s=>{
    scrape(s,0,.234,1090,.84);
    knock(s,.052,254,.046,.72);
    grit(s,.064,860,.033,.81);
    // A loose key on a brass ring, late against the dropped hip.
    s.modes({at:.103,f:800,ratios:[1,1.53,2.14,3.78],decays:[.164,.12,.064,.051],
      amps:[.67,.54,.37,.12],attack:.003});
    knock(s,.167,402,.061,.47);
  }),focus:.97 },
  // Buckle and stirrup part at the saddle. The thump comes from the
  // separate ground contact, even if a hit pauses the fall in between.
  rusk_fall: { ...cue(.42, 11, (s) => {
    knock(s, 0, 763, .043, .72);
    knock(s, .042, 518, .057, .82);
    scrape(s, .055, .116, 1520, .46);
    brush(s, .02, .38, 1140, 390, .81);
  }), focus: .5, vol: .56 },
  rusk_land: { ...cue(.76, 11, (s) => {
    knock(s, 0, 124, .081, .98);
    grit(s, .005, 830, .043, .45);
    knock(s, .032, 218, .071, .55);
    brush(s, .014, .23, 630, 178, .65);
    knock(s, .113, 363, .038, .29);
    tail(s, .042, .55, 9, 680, 2060, .51);
  }), focus: 1.25 },
  armor_sheds: { ...cue(.79, 9, (s) => {
    knock(s, 0, 285, .086, .97);
    scrape(s, .036, .19, 1030, .65);
    tail(s, .1, .65, 21, 580, 2690, .83);
    knock(s, .41, 175, .052, .59);
  }), focus: 1.34 },
};
