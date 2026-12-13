import { describe, expect, it } from 'vitest';
import { renderInstrument } from '../src/audio/instruments';
import { FIRST_SCORE_SCENE, roadVoiceAt } from '../src/audio/music';
import { SFX, renderRecipe } from '../src/audio/sfx';
import { ROAD_PHRASES, ROAD_VOICES, VOICE_PITCH, VOICE_SPIRE, spireVoice, voiceInstrument } from '../src/audio/voices';

function rms(data: Float32Array, rate: number, from: number, to: number) {
  const start = Math.round(from * rate);
  const end = Math.min(data.length, Math.round(to * rate));
  let energy = 0;
  for (let i = start; i < end; i++) energy += data[i] * data[i];
  return Math.sqrt(energy / (end - start));
}

describe('the four Voices and the Heart', () => {
  it('registers distinct spatial strikes and a score instrument for each restored spire', () => {
    for (const voice of ROAD_VOICES) {
      expect(spireVoice(VOICE_SPIRE[voice])).toBe(voice);
      expect(new Set(ROAD_PHRASES[voice].map((n) => (n[1] - 62) % 12))).toEqual(new Set([0, 1, 4, 7]));
      expect(renderInstrument(voiceInstrument(voice), VOICE_PITCH[voice])).not.toBeNull();
      expect(SFX[voiceInstrument(voice)].ui).toBeUndefined();
      expect(SFX[`voice_call_${voice}`].far).toBeGreaterThan(1000);
    }
    expect(SFX.voice_fifth).toBeUndefined();
    expect(VOICE_PITCH.heart).toBe(38);
  });

  it('leaves an unrestored region out of the shared recitation', () => {
    expect(roadVoiceAt({ ...FIRST_SCORE_SCENE, biome: 'glass' }, 0)).toBeUndefined();
    expect(roadVoiceAt({ ...FIRST_SCORE_SCENE, biome: 'glass', voices: 1 }, 0)).toBe('erg');
    expect(roadVoiceAt({ ...FIRST_SCORE_SCENE, biome: 'glass', voices: 5 }, 0)).toBe('glass');
    expect(roadVoiceAt({ ...FIRST_SCORE_SCENE, biome: 'road', voices: 5 }, 8)).toBe('glass');
  });

  it('gives the bone a fast strike and glass a long ringing tail even at the same pitch', () => {
    const bone = renderInstrument('voice_marrow', 69)!;
    const glass = renderInstrument('voice_glass', 69)!;
    const boneAttack = rms(bone.data, bone.sr, 0, .022);
    const glassAttack = rms(glass.data, glass.sr, 0, .022);
    const boneTail = rms(bone.data, bone.sr, .88, 1);
    const glassTail = rms(glass.data, glass.sr, .88, 1);
    expect(boneAttack).toBeGreaterThan(glassAttack * 2);
    expect(glassTail).toBeGreaterThan(boneTail * 2);
  });

  it('renders deterministically and lets the actual Heart pitch emerge after the socket rub', () => {
    const a = renderRecipe('voice_heart', 0)!;
    const b = renderRecipe('voice_heart', 0)!;
    expect(a.data.some((v) => !Number.isFinite(v))).toBe(false);
    expect(a.data.every((v, i) => v === b.data[i])).toBe(true);
    expect(rms(a.data, a.sr, .5, 1.3)).toBeGreaterThan(.08);
    expect(rms(a.data, a.sr, 2, 3)).toBeGreaterThan(.02);
  });
});
