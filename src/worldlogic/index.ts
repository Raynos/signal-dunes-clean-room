// World logic: the non-visual layer between the player and the story. Interactables (G.interact),
// the cast as NPC actors (G.npcs), discovery and the map fog (G.discovery), weather and time of day
// (G.weather), training targets (G.targets), scripted world objects and happenings (G.worldState),
// and debug jumps (G.cheat / debugJump).
//
// Boot (game.ts), after initQuests, combat, visuals, mounts and enemies, before loadGame():
//   initWorldLogic();
// Per frame (stage update), after quests.update(dt) and updateMounts (mounts consume interact first):
//   updateWorldLogic(dt);

import { G } from '../core/g';
import { registerSave } from '../rpg/save';
import { Interactables } from './interact';
import { QuestGate } from './questGate';
import { Npcs } from './npcs';
import { Discovery } from './discovery';
import { Weather } from './weather';
import { Targets } from './targets';
import { WorldScript } from './world';
import { TARGETS } from './sites';
import { debugJump, makeCheats, type Cheats } from './cheat';
import { Routes } from './routes';
import { LastwaterLife } from './life';
import { DesertSocial } from './social';
import { Memories } from '../rpg/trials';
import { SideScenes } from './sideScenes';
import { buildPracticeDressing } from '../world/dressing/practice';
import { buildStoryWork } from '../world/dressing/storyWork';
import { buildRoadStory } from '../world/dressing/roadStory';
import { buildWatchChute } from '../world/dressing/watchChute';

export { debugJump } from './cheat';
export type { InteractDef, Interactable } from './interact';
export type { NpcView, NpcMarker } from './npcs';

/** Hold this long (no interactable in reach, on loose sand, carrying it) to plant the Singer Caller. */
const CALLER_HOLD = 0.7;
const CALLER_PROMPT = 'Hold to plant the Caller';
const CALLER_RELEASE_PROMPT = 'Release to plant the Caller';

export interface WorldLogic {
  interact: Interactables;
  gate: QuestGate;
  npcs: Npcs;
  discovery: Discovery;
  weather: Weather;
  targets: Targets;
  world: WorldScript;
  routes: Routes;
  life: LastwaterLife;
  social: DesertSocial;
  trials: Memories;
  sideScenes: SideScenes;
  cheat: Cheats;
}

let wl: WorldLogic | null = null;
let panel: string | null = null;
let shopOpen = false;
let callerHeld = 0;
let dressPractice: ((dt: number) => void) | null = null;
let dressStoryWork: ((dt: number) => void) | null = null;
let dressRoadStory: ((dt: number) => void) | null = null;

export function initWorldLogic(): WorldLogic {
  if (wl) return wl;
  if (G.physics && G.scene && G.terrain) buildWatchChute(G.scene);
  const interact = new Interactables();
  const gate = new QuestGate();
  const discovery = new Discovery();
  const weather = new Weather();
  const world = new WorldScript(interact, gate, weather, discovery);
  const npcs = new Npcs(interact);
  const targets = new Targets(TARGETS);
  const cheat = makeCheats(discovery);
  const routes = new Routes();
  const life = new LastwaterLife(routes, npcs, weather);
  if (G.scene && G.terrain) {
    dressPractice = buildPracticeDressing(G.scene, targets, life);
    dressStoryWork = buildStoryWork(G.scene, life, world);
  }
  const social = new DesertSocial(interact, routes);
  const trials = new Memories();
  const sideScenes = new SideScenes(interact, routes);
  if (G.scene && G.terrain) dressRoadStory = buildRoadStory(G.scene, G.happenings ?? null, sideScenes, world);
  wl = { interact, gate, npcs, discovery, weather, targets, world, routes, life, social, trials, sideScenes, cheat };

  G.interact = interact;
  G.npcs = npcs;
  G.discovery = discovery;
  G.weather = weather;
  G.targets = targets;
  G.worldState = world;
  G.routes = routes;
  G.life = life;
  G.social = social;
  G.trials = trials;
  G.sideScenes = sideScenes;
  G.cheat = cheat;
  G.debugJump = debugJump;

  const ev = G.events;
  if (ev) {
    ev.on('ui:open', (p) => { panel = p.panel; });
    ev.on('shop:open', () => { shopOpen = true; });
    ev.on('shop:close', () => { shopOpen = false; });
    ev.on('player:respawn', () => { callerHeld = 0; });
  }

  registerSave('worldlogic', {
    save: () => ({ discovery: discovery.serialize(), weather: weather.serialize(), social: social.serialize() }),
    load: (d: any) => {
      discovery.deserialize(d?.discovery);
      weather.deserialize(d?.weather);
      gate.invalidate();
      life.reset();
      sideScenes.reset();
      social.deserialize(d?.social);
      // The story is loaded by now (sections load in registration order; quests register first).
      queueMicrotask(() => {
        npcs.resync();
        weather.apply(0);
      });
    },
    reset: () => {
      discovery.reset();
      weather.reset();
      life.reset();
      sideScenes.reset();
      social.reset();
      gate.invalidate();
      npcs.resync();
    },
  });
  return wl;
}

/** Can the player use things right now? */
function canAct(): boolean {
  if (G.dialog?.isOpen || shopOpen || (panel !== null && panel !== undefined)) return false;
  const m = G.motor;
  if (!m || m.state === 'dead' || m.state === 'external' || m.state === 'grapple') return false;
  if (G.player?.deadTimer > 0 || G.player?.alive === false) return false;
  if (G.combat?.action) return false;
  return true;
}

let lastCamel: unknown = null;

/** The camel system's prompt text for its target (mirrors mounts/camels.ts setPrompt). */
function camelPrompt(c: any): string {
  return c.role === 'lost' ? `Calm ${c.displayName}` : `Ride ${c.role === 'owned' ? c.displayName : 'camel'}`;
}

export function updateWorldLogic(dt: number): void {
  const w = wl;
  if (!w) return;
  const inp = G.input;
  // Mounts run their own prompts and interact handling. While riding, stay out of the way; a camel
  // in reach wins only when it is closer than our best pick. (Run this BEFORE updateMounts so a
  // closer NPC / object can claim the press; run after, and camels always win it.)
  const camel = G.camels?.target ?? null;
  const camelChanged = camel !== lastCamel;
  lastCamel = camel;
  const mountBusy = !!(G.camels?.riding || G.singer?.hasPlayer || G.singer?.riding);
  const act = canAct() && !mountBusy;
  w.interact.active = act;
  w.interact.onlyMemory = !!w.trials.current;
  let best = w.interact.pick();
  const m = G.motor;
  if (best && camel && m && !best.requiredTalk?.()) {
    const dc = Math.hypot(camel.pos.x - m.pos.x, camel.pos.z - m.pos.z);
    const db = Math.hypot(best.x - m.pos.x, best.z - m.pos.z);
    if (dc <= db) best = w.interact.nearest = null;
  }

  // The Singer Caller: hold interact on loose sand when nothing else is in reach.
  let extra: string | null = null;
  if (act && !best && !camel && G.singer?.callerUsableHere?.()) {
    // Planted on release: while the key is held callerUsableHere() stays true, so the camels'
    // hold-to-whistle leaves it alone (planting mid-hold would whistle Patience a frame later).
    extra = callerHeld >= CALLER_HOLD ? CALLER_RELEASE_PROMPT : CALLER_PROMPT;
    if (inp?.held('interact')) {
      callerHeld = inp.holdTime('interact');
    } else if (callerHeld >= CALLER_HOLD) {
      callerHeld = 0;
      G.singer.useCaller();
    } else callerHeld = 0;
  } else if (!inp?.held('interact')) callerHeld = 0;
  if (!best && camel && act) w.interact.yieldPrompt(camelChanged ? null : camelPrompt(camel));
  else if (mountBusy) w.interact.yieldPrompt(null);
  else w.interact.syncPrompt(extra);

  if (act && best && inp?.pressed('interact')) {
    inp.consume('interact');
    w.interact.use(best);
  }

  if (w.trials.current) { w.trials.update(dt); w.weather.update(dt); return; }
  w.npcs.update(dt);
  w.life.update(dt);
  w.social.update(dt);
  w.sideScenes.update(dt);
  w.targets.update(dt);
  w.discovery.update(dt);
  w.weather.update(dt);
  w.world.update(dt);
  dressPractice?.(dt);
  dressStoryWork?.(dt);
  dressRoadStory?.(dt);
}

/** Alias for stage code that prefers the short name. */
export const update = updateWorldLogic;

export function worldLogic(): WorldLogic | null {
  return wl;
}
