import { E, mtof, type Synth } from './synth';

export const ROAD_VOICES = ['erg', 'marrow', 'glass', 'high'] as const;
export type RoadVoice = typeof ROAD_VOICES[number];
export type VoiceName = RoadVoice | 'heart';
export type VoiceInstrument = `voice_${VoiceName}`;

type RoadNote = readonly [beat: number, midi: number, length: number, strength: number];

/** Each material answers the same D–E♭–F♯–A cell, with its own space between the notes. */
export const ROAD_PHRASES: Record<RoadVoice, readonly RoadNote[]> = {
  erg: [[0, 62, 1.12, .84], [1.35, 63, .27, .53], [1.75, 66, .85, .9], [3.1, 69, .74, .64]],
  marrow: [[.1, 66, .22, .86], [.59, 62, .16, .51], [1.48, 63, .24, .72], [2.26, 69, .68, .91]],
  glass: [[.1, 69, 1.74, .79], [.93, 66, 1.15, .57], [2.28, 75, .47, .55], [3.0, 74, .95, .73]],
  high: [[.15, 63, .26, .56], [.62, 66, .69, .84], [1.76, 69, 1.14, .85], [3.18, 74, .68, .48]],
};

export const VOICE_PITCH: Record<VoiceName, number> = { erg: 62, marrow: 66, glass: 69, high: 75, heart: 38 };
export const VOICE_DUR: Record<VoiceName, number> = { erg: 1.48, marrow: 1.06, glass: 2.48, high: 1.72, heart: 4.8 };

export const VOICE_SPIRE: Record<RoadVoice, string> = { erg: 'spire_erg', marrow: 'spire_wormgrave', glass: 'spire_glass', high: 'spire_redwall' };
export const BIOME_VOICE: Record<string, RoadVoice> = { erg: 'erg', wormgrave: 'marrow', glass: 'glass', redwall: 'high' };

const SPIRE_VOICE = new Map<string, RoadVoice>(ROAD_VOICES.map((voice) => [VOICE_SPIRE[voice], voice]));
export const spireVoice = (id: string | undefined) => id ? SPIRE_VOICE.get(id) : undefined;
export const voiceInstrument = (name: VoiceName): VoiceInstrument => `voice_${name}`;

const shaped = (a: number, h: number, r: number, gain: number) => {
  const e = E.ahr(a, h, r);
  return (t: number) => gain * e(t);
};

/** The same material source sounds in the score, the physical sockets and the spires. */
export function writeVoice(s: Synth, name: VoiceName, midi: number, at = 0, length = VOICE_DUR[name], gain = 1): void {
  const f = mtof(midi);
  const dur = Math.min(VOICE_DUR[name], Math.max(.19, length));
  if (name === 'erg') {
    // The breath begins before the pipe speaks. The hollow neck favors odd harmonics.
    const root = E.exp(f * .986, f, .21);
    s.layer({ at, dur, src: 'pink', bp: E.exp(910, 510, .25), bq: 1.8, a: shaped(.026, dur * .26, dur * .65, gain * .46) });
    for (const [ratio, strength] of [[1, .79], [2, .14], [3, .21], [5, .052]]) {
      s.layer({ at: at + .046, dur, src: 'sine', f: (t) => root(t) * ratio, vib: [4.7, .085], a: shaped(.095, dur * .46, dur * .47, gain * strength) });
    }
    return;
  }
  if (name === 'marrow') {
    // Two hard contacts on one small cavity. The scrape is physically shorter than the tone.
    s.layer({ at, dur: .076, src: 'crackle', rate: 1600, bp: 1640, bq: 1.25, a: shaped(.002, .011, .045, gain * .36) });
    s.modes({ at, f, ratios: [1, 1.995, 2.51, 3.92], decays: [.4, .081, .049, .025].map((d) => d * Math.min(1, dur * 2.25)), amps: [.84, .44, .23, .14], a: gain, attack: .0014 });
    return;
  }
  if (name === 'glass') {
    // Soft fingers leave two beating partials in the wall long after the contact.
    s.modes({ at, f, ratios: [1, 2.015, 2.992, 3.992, 5.43], decays: [.62, .78, .49, .23, .09].map((d) => d * Math.min(1, dur)), amps: [.66, .31, .19, .09, .07], a: gain, attack: .042 });
    s.layer({ at: at + .039, dur, src: 'sine', f: f * 2.0215, a: shaped(dur * .22, dur * .27, dur * .44, gain * .31) });
    s.layer({ at, dur: .12, src: 'noise', bp: f * 5.43, bq: 6, a: shaped(.012, .021, .075, gain * .13) });
    return;
  }
  if (name === 'high') {
    // Bow noise and strain lead the speaking string. The loose neighboring string answers late.
    const root = E.exp(f * 1.021, f, .18);
    s.layer({ at, dur, src: 'saw', f: root, lp: E.exp(3700, 1350, .47), vib: [4.52, .11], a: shaped(.09, dur * .39, dur * .5, gain * .61) });
    s.layer({ at: at + .031, dur, src: 'tri', f: (t) => root(t) * 1.0027, lp: 1660, a: shaped(.08, dur * .41, dur * .42, gain * .49) });
    s.layer({ at, dur: .25, src: 'pink', bp: 2450, bq: 1.4, a: shaped(.012, .046, .17, gain * .54) });
    s.ks({ at: at + .12, f: f / 2, dur, t60: .9, bright: .17, pick: .68, a: gain * .22 });
    return;
  }
  // Only the returned Heart gets a stable, unbending low D. Its octave carries on small speakers.
  s.modes({ at, f, ratios: [1, 2, 3, 4, 5.81], decays: [2.4, 2.05, 1.19, .65, .12], amps: [.82, .56, .33, .18, .08], a: gain, attack: .08 });
  s.layer({ at, dur: .77, src: 'brown', bp: 380, bq: 2.1, a: shaped(.016, .12, .63, gain * .62) });
}
