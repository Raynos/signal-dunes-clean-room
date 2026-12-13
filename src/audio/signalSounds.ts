import { SIGNAL_BURST } from '../rpg/moves';
import type { Recipe } from './sfx';
import { E } from './synth';
import { ROAD_VOICES, VOICE_PITCH, writeVoice } from './voices';

type SignalBeat = 'gather' | 'burst';

export function signalBurstSound(beat: SignalBeat, radius: number): string {
  const voices = Math.max(1, SIGNAL_BURST.radius.indexOf(radius));
  return `signal_${beat}_${voices}`;
}

function gather(voices: number): Recipe {
  return {
    dur: SIGNAL_BURST.windup, vol: .7, ref: 9, far: 60, focus: .68, send: .15,
    vars: 1, pv: 0, sr: 22050,
    r: (s) => {
      const drawing = E.ahr(.075, .31, .16);
      s.layer({ src: 'pink', bp: E.pts(0, 590, .23, 870, .48, 1800), bq: 1.8, a: drawing });
      s.layer({ src: 'tri', f: E.exp(77, 146, .135), a: (t) => .44 * drawing(t) });
      for (const [i, voice] of ROAD_VOICES.slice(0, voices).entries()) {
        writeVoice(s, voice, VOICE_PITCH[voice] - 12, .023 + i * .08, .37, .33);
      }
      s.fadeOut(.055);
    },
  };
}

function release(voices: number): Recipe {
  const dur = .88 + voices * .18;
  return {
    dur, vol: .78 + voices * .035, ref: 9 + voices * 2, far: 50 + voices * 9, focus: .92, duck: .49,
    send: .2 + voices * .036, vars: 1, pv: 0, sr: 22050,
    r: (s) => {
      const thump = E.perc(.004, .12 + voices * .026);
      s.layer({ src: 'sine', f: E.exp(112, 39, .13), drive: 2.6, a: thump });
      s.layer({ dur: .58 + voices * .08, src: 'pink', bp: E.pts(0, 2680, .12, 1350, .5, 610),
        bq: .87, a: E.ahr(.008, .08, .47 + voices * .08) });
      for (const [i, voice] of ROAD_VOICES.slice(0, voices).entries()) {
        writeVoice(s, voice, VOICE_PITCH[voice], .022 + i * .016, dur - .17, .71 - .09 * i);
      }
      s.fadeOut(.14);
    },
  };
}

export const SIGNAL_SOUNDS: Record<string, Recipe> = Object.fromEntries(SIGNAL_BURST.radius.slice(1).flatMap((radius, i) => [
  [signalBurstSound('gather', radius), gather(i + 1)],
  [signalBurstSound('burst', radius), release(i + 1)],
]));
