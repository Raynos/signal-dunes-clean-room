// World logic: the non-visual layer between the player and the story. Interactables (G.interact),
// the cast as NPC actors (G.npcs), discovery and the map fog (G.discovery), weather and time of day
// (G.weather), training targets (G.targets), scripted world objects and happenings (G.worldState),
// and debug jumps (G.cheat / debugJump).
//
// Boot (game.ts), after initQuests, combat, visuals, mounts and enemies, before loadGame():
//   initWorldLogic();
// Per frame (stage update), before updateMounts consumes the chosen camel interaction:
//   updateWorldLogic(dt);

import { G } from '../core/g';
import { registerSave } from '../rpg/save';
import { fieldFinds } from './finds';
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
import { buildKiteMigration } from '../world/dressing/kiteMigration';
import { buildStoryWork } from '../world/dressing/storyWork';
import { buildRoadStory } from '../world/dressing/roadStory';
import { buildSleeperScar } from '../world/dressing/sleeperScar';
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
let dressKiteMigration: (() => void) | null = null;
let finds:ReturnType<typeof fieldFinds>|null=null;
let dressSleeperScar: ((dt: number) => void) | null = null;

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
    G.stage?.late?.push(function drawStoryWork(dt: number) {
      if (G.trials?.current) return;
      life.sampleWorkProps();
      dressStoryWork?.(dt);
    });
    dressKiteMigration = buildKiteMigration(G.scene);
  }
  if (G.terrainMesh) dressSleeperScar = buildSleeperScar(G.terrainMesh);
  const social = new DesertSocial(interact, routes);
  const sideScenes = new SideScenes(interact, routes);
  if (G.scene && G.terrain) dressRoadStory = buildRoadStory(G.scene, G.happenings ?? null, sideScenes, world);

  G.interact = interact;
  G.npcs = npcs;
  G.discovery = discovery;
  G.weather = weather;
  G.targets = targets;
  G.worldState = world;
  G.routes = routes;
  G.life = life;
  G.social = social;
  G.sideScenes = sideScenes;
  G.cheat = cheat;
  G.debugJump = debugJump;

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
  // Continue resolves a named stop after discovery. The memory can then override arrival.
  const rest = G.player?.restSave?.();
  if (rest) registerSave('rest', rest);
  const trials = new Memories();
  G.trials = trials;
  wl = { interact, gate, npcs, discovery, weather, targets, world, routes, life, social, trials, sideScenes, cheat };

  const ev = G.events;
  if (ev) {
    ev.on('ui:open', (p) => { panel = p.panel; });
    ev.on('shop:open', () => { shopOpen = true; });
    ev.on('shop:close', () => { shopOpen = false; });
    ev.on('player:respawn', () => { callerHeld = 0; });
  }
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

export function updateWorldLogic(dt: number): void {
  const w = wl;
  if (!w) return;
  const inp = G.input;
  // Resolve one prompt before mount input. A required conversation has priority. At Hask’s
  // gate Patience gets priority over optional conversation while her first ride is tracked.
  const camel = G.camels?.target ?? null;
  const mountBusy = !!(G.camels?.riding || G.singer?.hasPlayer || G.singer?.riding);
  const act = canAct() && !mountBusy;
  // The completed world, including the underground rooms, gets its
  // first physics step before resolving high shelves or buried finds.
  if(!finds&&G.collectibles?.list&&G.physics&&G.terrain)
    finds=fieldFinds(G.collectibles,w.interact);
  finds?.(dt);
  w.interact.active = act;
  w.interact.onlyMemory = !!w.trials.current;
  let best = w.interact.pick();
  const m = G.motor;
  if (best && camel && m && !best.requiredTalk?.()) {
    const dc = Math.hypot(camel.pos.x - m.pos.x, camel.pos.z - m.pos.z);
    const db = Math.hypot(best.x - m.pos.x, best.z - m.pos.z);
    const firstRide = camel.role === 'owned' && G.quests?.currentStep('main_03_first_voice')?.id === 'mount';
    if (firstRide || dc <= db) best = w.interact.nearest = null;
  }

  // The Singer Caller: hold interact on loose sand when nothing else is in reach.
  let extra: string | null = null;
  if (act && !best && !camel && !G.uzur?.onBoard && !G.combat?.aimedAtGrip && G.singer?.callerUsableHere?.()) {
    // Planted on release: while the key is held callerUsableHere() stays true, so the camels'
    // hold-to-whistle leaves it alone (planting mid-hold would whistle Patience a frame later).
    extra = callerHeld >= CALLER_HOLD ? CALLER_RELEASE_PROMPT : CALLER_PROMPT;
    if (inp?.held('interact')) {
      callerHeld = inp.holdTime('interact');
    } else if (callerHeld >= CALLER_HOLD) {
      callerHeld = 0;
      G.singer.useCaller();
    } else callerHeld = 0;
  } else callerHeld = 0;
  w.interact.syncPrompt(!best && camel && act ? G.camels.promptFor(camel) : extra);

  if (act && best && inp?.pressed('interact')) {
    inp.consume('interact');
    w.interact.use(best);
  }

  dressSleeperScar?.(dt);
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
  if (!G.stage?.late) {
    w.life.sampleWorkProps();
    dressStoryWork?.(dt);
  }
  dressRoadStory?.(dt);
  dressKiteMigration?.();
}

/** Alias for stage code that prefers the short name. */
export const update = updateWorldLogic;

export function worldLogic(): WorldLogic | null {
  return wl;
}
