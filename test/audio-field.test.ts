import { describe, expect, it } from 'vitest';
import { threatTell, wakePoint } from '../src/audio/fieldAudio';
import { FIELD_SOUNDS } from '../src/audio/fieldSounds';
import { crossedBeat } from '../src/audio/lifeAudio';
import { SFX, renderRecipe } from '../src/audio/sfx';
import { signalBurstSound } from '../src/audio/signalSounds';

function activity(data: Float32Array, sampleRate: number) {
  let velocity = 0;
  let pressure = 0;
  for (let i = 1; i < data.length; i++) {
    velocity += Math.abs(data[i] - data[i - 1]);
    pressure += Math.abs(data[i]);
  }
  return velocity * sampleRate / pressure;
}

describe('positional battle audio', () => {
  it('assigns distinct authored tells to hunt decisions and ordinary creatures', () => {
    const ids = ['shell_cut', 'fin_charge', 'rusk_pass', 'rusk_feint', 'stoop', 'charge', 'prism_charge', 'deadeye_glint', 'listener_pulse', 'pulses', 'ring'];
    const tells = ids.map((id) => threatTell(id));
    expect(new Set(tells.map(([sound]) => sound)).size).toBe(ids.length);
    for (const [sound, caption, range] of tells) {
      expect(SFX[sound].focus).toBeGreaterThan(.4);
      expect(SFX[sound].far).toBe(range);
      expect(caption.length).toBeGreaterThan(10);
    }
    expect(threatTell('bite', 'crawler')[0]).toBe('tell_claw');
    expect(threatTell('cut1', 'humanoid')[0]).toBe('tell_human');
    expect(threatTell('pulses', 'caster')[1]).toContain('three notes');
    expect(threatTell('ring', 'caster')[1]).toContain('across the floor');
  });

  it('reads position and height from the actual curved wake geometry', () => {
    const wake = { rows: 1, step: 2, cols: 2,
      base: new Float32Array([0, 0, 0, 5, 1, 2, 0, 0, 0, 0, 0, 0, 6, 4, 3, 0, 0, 0]),
      rise: new Float32Array([0, .5, .2, 0, 1.5, .4]),
    };
    expect(wakePoint(wake, -1)).toEqual({ x: 5, y: 1.5, z: 2 });
    expect(wakePoint(wake, 2)).toEqual({ x: 6, y: 5.5, z: 3 });
    expect(wakePoint(wake, 80)).toEqual(wakePoint(wake, 2));
  });

  it('renders a sharper wake edge than the settled shoulder and finite one-shot cues', () => {
    const edge = renderRecipe('wake_edge', 0)!;
    const lee = renderRecipe('wake_lee', 0)!;
    expect(activity(edge.data, edge.sr)).toBeGreaterThan(activity(lee.data, lee.sr) * 1.7);
    for (const id of Object.keys(FIELD_SOUNDS)) {
      const { data } = renderRecipe(id, 0)!;
      expect(data.some((v) => !Number.isFinite(v))).toBe(false);
      expect(data.some((v) => Math.abs(v) >= .85)).toBe(true);
    }
  });

  it('builds one gathering and release pair for each earned Voice', () => {
    const radii = [8, 10, 12, 15];
    const releaseLengths = radii.map((radius) => {
      const gather = renderRecipe(signalBurstSound('gather', radius), 0)!;
      const burst = renderRecipe(signalBurstSound('burst', radius), 0)!;
      expect(gather.data.length / gather.sr).toBeCloseTo(.55, 3);
      for (const cue of [gather, burst]) {
        expect(cue.data.every(Number.isFinite)).toBe(true);
        expect(cue.data.some((value) => Math.abs(value) >= .85)).toBe(true);
      }
      return burst.data.length / burst.sr;
    });
    expect(new Set(releaseLengths).size).toBe(4);
    expect(releaseLengths).toEqual([...releaseLengths].sort((a, b) => a - b));
  });
});

describe('anchored work', () => {
  it('cues a working pose once on its accented beat, including a phase wrap', () => {
    expect(crossedBeat(.33, .52, .45)).toBe(true);
    expect(crossedBeat(.52, .68, .45)).toBe(false);
    expect(crossedBeat(.45, .45, .45)).toBe(false);
    expect(crossedBeat(.81, .13, .92)).toBe(true);
    expect(crossedBeat(.81, .13, .45)).toBe(false);
  });
});
