// Mounts boot. Call `initMounts()` once after G.terrain, G.events, G.actors (and ideally G.story,
// G.motor) exist. Then, every frame, call `updateMounts(dt)` AFTER input.update and BEFORE
// G.actors.update (camels, caravan members and the Singer are Actors; the manager moves them).

import { G } from '../core/g';
import { registerSave } from '../rpg/save';
import { Camels } from './camels';
import { Caravans } from './caravans';
import { Singer } from './singer';

export { Camel, CAMEL_TUNING, CAMEL_HOOF } from './camel';
export { Camels, CAMELS_TUNING } from './camels';
export { Caravans, Caravan, CARAVAN_TUNING, CARAVAN_DEFS } from './caravans';
export { Singer, SINGER_TUNING } from './singer';
export { PEN, CAMEL_HERDS, ROAD_CAMPS, CAMP_CAMELS, LOST_CAMELS } from './data';

export interface MountsSave {
  v: 1;
  camel: { x: number; z: number; yaw: number } | null;
  singer: { tamed: boolean };
}

export function initMounts(): { camels: Camels; caravans: Caravans; singer: Singer } {
  const camels = new Camels();
  const caravans = new Caravans();
  const singer = new Singer();
  G.camels = camels;
  G.caravans = caravans;
  G.singer = singer;
  registerSave('mounts', {
    save: (): MountsSave => ({ v: 1, camel: camels.saveState(), singer: singer.saveState() }),
    load: (d: unknown, ctx) => {
      const s = d as Partial<MountsSave> | null;
      if (!s || typeof s !== 'object') return;
      camels.loadState(s.camel ?? null, ctx.sameWorld);
      singer.loadState(s.singer ?? null);
    },
    reset: () => {
      camels.resetState();
      singer.loadState({ tamed: false });
    },
  });
  return { camels, caravans, singer };
}

/** Per frame, before G.actors.update(dt). */
export function updateMounts(dt: number): void {
  G.camels?.update(dt);
  G.caravans?.update(dt);
  // Without an actor manager (headless tools) the Singer is driven here.
  if (!G.actors) G.singer?.update(dt);
}
