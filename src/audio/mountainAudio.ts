import { ROAD_VOICES } from './voices';

type Cue = readonly [sound: string, caption?: string, pitch?: number, volume?: number];

export function mountainCue(kind: string, scale = 1): Cue | undefined {
  const index = Number.isFinite(scale) ? Math.max(1, Math.floor(scale)) : 1;
  const side = index % 2 === 1 ? .94 : 1.04;
  switch (kind) {
    case 'uzur_slab': return ['uzur_slab', 'A slab shears away'];
    case 'uzur_spire': {
      const voice = ROAD_VOICES[index - 1];
      return voice ? [`uzur_spire_${voice}`, 'A spire answers across the dunes'] : undefined;
    }
    case 'uzur_step': return [index <= 2 ? 'uzur_front' : 'uzur_rear', undefined, side, .89];
    case 'uzur_core': return [index <= 2 ? 'uzur_core_front' : index <= 4 ? 'uzur_core_rear' : 'uzur_core_chest', 'A core breaks and fragments fall', side];
    case 'uzur_charge': return ['uzur_charge', 'The chest begins to charge', side];
    case 'uzur_vent': return ['uzur_vent', 'Pressure escapes through the seam'];
    case 'uzur_rockfall': return ['uzur_lift', 'Stones rise around you'];
    case 'uzur_lift': return ['uzur_lift', 'Stone lifts underfoot'];
    case 'uzur_roar': return ['boss_roar', 'Uzur-Tor draws breath and roars'];
    case 'uzur_braced': return ['uzur_braced', 'The line takes your weight'];
    case 'uzur_heart': return ['voice_heart', 'The Heart sounds the fifth Voice'];
    case 'uzur_fall': return ['uzur_fall', 'The mountain falls'];
    case 'uzur_settle': return ['uzur_settle'];
    default: return undefined;
  }
}

export const MOUNTAIN_WARM = [
  'uzur_slab', 'uzur_front', 'uzur_rear', 'uzur_fall', 'uzur_settle', 'voice_heart', 'boss_roar', 'uzur_sweep',
  'uzur_core_front', 'uzur_core_rear', 'uzur_core_chest', ...ROAD_VOICES.map((voice) => `uzur_spire_${voice}`),
];
