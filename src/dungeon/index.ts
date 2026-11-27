// Undercroft entry. game.ts: `initDungeon()` once after physics (+ one world step), actors,
// spawner, quests and worldlogic (G.interact) exist; `updateDungeon(dt)` every frame after the
// spawner and before `G.actors.update` (same slot as `updateBosses`).
//
// G.dungeon = the Undercroft: { inside, room, layout, state, update(dt), enter(force?), exit(),
// doorOpen(id), chimeEnabled(n), plateState(), lightLevel(i), cantor, checkpoint, under }.

import { G } from '../core/g';
import { Undercroft } from './dungeon';

let uc: Undercroft | null = null;

export function initDungeon(): Undercroft {
  if (uc) return uc;
  uc = new Undercroft();
  uc.init();
  G.dungeon = uc;
  return uc;
}

export function updateDungeon(dt: number): void {
  if (!uc) return;
  try {
    uc.update(dt);
  } catch (err) {
    console.error('[dungeon] update failed', err);
  }
}

export { Undercroft } from './dungeon';
export { UNDERCROFT_LAYOUT, roomAt } from './layout';
export type { UndercroftLayout, Room, Shape, BoxShape, CylShape, Ramp, DoorSlot, ChimeSlot, LightDef, TrapDef, ChestDef } from './layout';
