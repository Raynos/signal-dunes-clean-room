// Archetype -> brain.

import type { EnemyArchetype } from '../../world/cast';
import type { Brain } from '../enemy';
import { bruteBrain } from './brute';
import { burrowerBrain } from './burrower';
import { casterBrain } from './caster';
import { chargerBrain } from './charger';
import { clatterBrain } from './clatter';
import { crawlerBrain } from './crawler';
import { flyerBrain } from './flyer';
import { houndBrain } from './hound';
import { humanoidBrain } from './humanoid';
import { ruskBrain } from './rusk';
import { riderBrain } from './rider';
import { stonesBrain } from './stones';
import { shooterBrain } from './shooter';

export const BRAINS: Record<EnemyArchetype, Brain> = {
  crawler: crawlerBrain,
  hound: houndBrain,
  burrower: burrowerBrain,
  flyer: flyerBrain,
  humanoid: humanoidBrain,
  shooter: shooterBrain,
  rider: riderBrain,
  brute: bruteBrain,
  caster: casterBrain,
  charger: chargerBrain,
};

export function brainFor(arch: EnemyArchetype, id?: string): Brain {
  if (id === 'prism_tyrant' || id === 'heartstone') return stonesBrain;
  if (id === 'captain_rusk') return ruskBrain;
  if (id === 'old_clatter') return clatterBrain;
  return BRAINS[arch] ?? humanoidBrain;
}
