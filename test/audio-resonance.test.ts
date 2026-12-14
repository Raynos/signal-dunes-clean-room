import { describe, expect, it } from 'vitest';
import { remainingStride } from '../src/audio/music';
import { renderRecipe, SFX } from '../src/audio/sfx';
import { bellStrike, cantorDecision, spireMechanism } from '../src/audio/voiceMechanisms';
import { ROAD_VOICES, VOICE_SPIRE } from '../src/audio/voices';
import { ERG_ACCESS, HIGH_ACCESS, PULPIT_TOP } from '../src/world/spireAccess';

const rms = (data: Float32Array, sr: number, start: number, end: number) => {
  const wave = data.slice(Math.round(sr * start), Math.round(sr * end));
  return Math.sqrt(wave.reduce((sum, level) => sum + level * level, 0) / wave.length);
};

describe('physical strike cues', () => {
  it('puts the single key, three wheel contacts, and rising answer on the actual spire', () => {
    for (const voice of ROAD_VOICES) {
      const cues = spireMechanism(VOICE_SPIRE[voice], 18);
      expect(cues.map(cue => cue.sound)).toEqual([
        'spire_key_turn', 'spire_bearing_low', 'spire_bearing_mid', 'spire_bearing_high', `voice_call_${voice}`,
      ]);
      expect(cues.every(cue => Boolean(SFX[cue.sound]))).toBe(true);
      expect(cues.map(cue => cue.at)).toEqual(cues.map(cue => cue.at).sort((a, b) => a - b));
      expect(cues.slice(1).every((cue, i) => cue.y > cues[i].y)).toBe(true);
      expect(cues[4].at - cues[3].at).toBeGreaterThan(.4);
    }
    const erg = spireMechanism(VOICE_SPIRE.erg, 18);
    expect(erg[0].x).toBeCloseTo(ERG_ACCESS.centre.x + Math.sin(ERG_ACCESS.face) * 3.632);
    const high = spireMechanism(VOICE_SPIRE.high, 18);
    expect(high[4]).toMatchObject({ x: HIGH_ACCESS.centre.x, y: PULPIT_TOP + .4 + 31.57, z: HIGH_ACCESS.centre.z });
  });

  it('gives each real chime one positional rim strike and leaves the empty socket silent', () => {
    const point = { x: 72, y: -68, z: 152 };
    const family = [];
    for (const voice of ROAD_VOICES) {
      const bell = bellStrike({ ...point, id: `uc_chime_3_${voice}`, muted: false });
      expect(bell).toMatchObject({ x: 72, y: -66.81, z: 152, at: 0, sound: `bell_strike_${voice}` });
      family.push(renderRecipe(bell!.sound, 0)!.data);
    }
    expect(family.every((signal, i) => family.slice(i + 1).every(other => !signal.every((v, j) => other[j] === v)))).toBe(true);
    const muted = bellStrike({ ...point, id: 'uc_chime_3_fifth', muted: true });
    expect(muted).toMatchObject({ sound: '', text: 'The empty socket stays silent' });
    expect(SFX.bell_strike_fifth).toBeUndefined();
    expect(bellStrike({ ...point, id: 'unrelated', muted: false })).toBeUndefined();
  });

  it('lets falling shell fragments follow the fracture under a protected dry mix', () => {
    const sound = renderRecipe('clatter_shell_break', 0)!;
    expect(SFX.clatter_shell_break.focus).toBeGreaterThan(1);
    expect(SFX.clatter_shell_break.send).toBeLessThan(.1);
    expect(rms(sound.data, sound.sr, .001, .15)).toBeGreaterThan(rms(sound.data, sound.sr, .58, .98));
    expect(rms(sound.data, sound.sr, .60, 1.1)).toBeGreaterThan(.006);
  });

  it('voices each Cantor decision once without masking the hymn or physical hand strikes', () => {
    const cues = ['baton_sweep', 'quad_slash', 'tempo_step', 'beam'].map(cantorDecision);
    expect(new Set(cues.map(cue => cue?.[0])).size).toBe(4);
    expect(cues.every(cue => cue && (SFX[cue[0]].focus ?? 0) > .8)).toBe(true);
    expect(cantorDecision('hymn_ring')).toBeUndefined();
    expect(cantorDecision('crescendo')).toBeUndefined();
  });

  it('leaves the actual broken foot spaces in the mountain score', () => {
    expect(remainingStride(0)).toEqual([0, .93, 1.86, 2.83]);
    expect(remainingStride(0b1010)).toEqual([0, 1.86]);
    expect(remainingStride(0b0111)).toEqual([2.83]);
    expect(remainingStride(0b1111)).toEqual([]);
  });
});

it('hears the chain in motion, then the two lower stops as the rail arrives', () => {
  const { data, sr } = renderRecipe('choir_chain', 0)!;
  expect(data.every(Number.isFinite)).toBe(true);
  expect(rms(data, sr, .14, .77)).toBeGreaterThan(.01);
  expect(rms(data, sr, .93, 1.06)).toBeGreaterThan(rms(data, sr, .75, .92));
  expect(rms(data, sr, .93, 1.06)).toBeGreaterThan(10 * rms(data, sr, 1.28, 1.37));
});
