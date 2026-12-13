// Enemy layer boot. Call `initEnemies()` once after G.terrain / G.actors / G.events exist (and
// after G.camels if riders should use real camels). Then every frame call
// `G.spawner.update(dt)` (streaming, hazards, fallback projectiles); the enemies themselves are
// Actors and are updated by `G.actors.update(dt)`.

import { G } from '../core/g';
import { buildHuntSites } from './huntSites';
import { Spawner } from './spawner';

export { Enemy, enemies, ENEMY_TUNING, BODY_SIZE } from './enemy';
export { Spawner, SPAWNER_TUNING } from './spawner';
export { SPAWN_POINTS, ELITE_POINTS } from './spawnTable';
export { TOKEN_MAX } from './tokens';

export function initEnemies(): Spawner {
  if (G.physics && G.terrain && G.scene) buildHuntSites(G.scene);
  const sp = new Spawner();
  G.spawner = sp;
  return sp;
}
