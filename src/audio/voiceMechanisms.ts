import type { Vec3Like } from '../core/events';
import { ERG_ACCESS, SPIRE_ACCESSES, spireBase } from '../world/spireAccess';
import { spireVoice, type RoadVoice } from './voices';

const ACCESS = [ERG_ACCESS, ...SPIRE_ACCESSES];
const RINGS = [14.6, 19.271, 24.4] as const;
const BEARINGS = ['low', 'mid', 'high'] as const;

export type VoiceCue = Vec3Like & { sound: string; at: number; text?: string; volume?: number };
type Note = Vec3Like & { id: string; muted: boolean };

export const voiceName = (voice: RoadVoice) => voice[0].toUpperCase() + voice.slice(1);

/** Wheel contact follows the actual light front in resonator.ts. The phrase lifts off the crown. */
export function spireMechanism(id: string, ground: number): VoiceCue[] {
  const access = ACCESS.find(entry => entry.centre.id === id);
  const voice = spireVoice(id);
  if (!access || !voice) return [];
  const { x, z } = access.centre;
  const base = spireBase(access, ground) + .4;
  const riseAt = (height: number) => (height - 2.562) / 16;
  return [
    { x: x + Math.sin(access.face) * 3.632, y: base + 2.844, z: z + Math.cos(access.face) * 3.632,
      at: 0, sound: 'spire_key_turn', text: 'The key turns in the spire' },
    ...RINGS.map((height, i) => ({ x, y: base + height, z, at: riseAt(height), sound: `spire_bearing_${BEARINGS[i]}` })),
    { x, y: base + 31.57, z, at: riseAt(31.57), sound: `voice_call_${voice}`, text: `${voiceName(voice)} answers from the spire`, volume: 1.23 },
  ];
}

/** Reuses the actual strike state for player taps and the physical replay, including the hollow. */
export function bellStrike(note: Note): VoiceCue | undefined {
  const voice = /^uc_chime_[1-3]_(erg|marrow|glass|high|fifth)$/.exec(note.id)?.[1];
  if (!voice) return undefined;
  const { x, y, z } = note;
  if (voice === 'fifth' || note.muted) return { x, y, z, at: 0, sound: '', text: 'The empty socket stays silent' };
  return { x, y: y + 1.19, z, at: 0, sound: `bell_strike_${voice}`, text: `${voiceName(voice as RoadVoice)} chime rings` };
}

/** Decisions that are not already announced by the actual hymn or four hands. */
export function cantorDecision(attack: string): readonly [sound: string, text: string] | undefined {
  switch (attack) {
    case 'baton_sweep': return ['cantor_sweep', 'The baton sweeps across the chamber'];
    case 'quad_slash': return ['cantor_blades', 'Four stone hands draw back'];
    case 'tempo_step': return ['cantor_step', 'Stone feet gather under the Cantor'];
    case 'beam': return ['cantor_charge', 'A high tone gathers at the raised hand'];
    default: return undefined;
  }
}
