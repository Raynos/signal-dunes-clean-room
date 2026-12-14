import { describe, expect, it } from 'vitest';
import { mountainCue, MOUNTAIN_WARM } from '../src/audio/mountainAudio';
import { SFX, renderRecipe } from '../src/audio/sfx';

describe('Uzur-Tor audio presentation', () => {
  it('answers with the four geographic Voices in order and withholds the Heart', () => {
    const voices = [1, 2, 3, 4].map((i) => mountainCue('uzur_spire', i)?.[0]);
    expect(voices).toEqual(['uzur_spire_erg', 'uzur_spire_marrow', 'uzur_spire_glass', 'uzur_spire_high']);
    expect(mountainCue('uzur_spire', 5)).toBeUndefined();
    expect(mountainCue('uzur_wake')).toBeUndefined();
    expect(mountainCue('uzur_rockfall')).toEqual(['uzur_lift','Stones rise around you']);
    expect(mountainCue('uzur_heart')?.[0]).toBe('voice_heart');
    for (const id of MOUNTAIN_WARM) expect(SFX[id]).toBeTruthy();
  });

  it('distinguishes both sides of the gait and all three core materials', () => {
    const front = mountainCue('uzur_step', 1)!;
    const opposite = mountainCue('uzur_step', 2)!;
    const rear = mountainCue('uzur_step', 4)!;
    expect(front[0]).toBe(opposite[0]);
    expect(front[2]).not.toBe(opposite[2]);
    expect(front[0]).not.toBe(rear[0]);
    const cores = [1, 2, 3, 4, 5, 6].map((i) => mountainCue('uzur_core', i)?.[0]);
    expect(new Set(cores).size).toBe(3);
  });

  it('renders the registered roar, fall and quieter final fragments', () => {
    for (const id of ['boss_roar', 'uzur_fall', 'uzur_settle']) {
      const b = renderRecipe(id, 0)!;
      expect(b.data.every(Number.isFinite)).toBe(true);
      expect(b.data.some((x) => Math.abs(x) > .84)).toBe(true);
      expect(Math.abs(b.data.at(-1)!)).toBeLessThan(.024);
    }
    expect(SFX.uzur_settle.vol).toBeLessThan(SFX.uzur_fall.vol!);
  });
});
