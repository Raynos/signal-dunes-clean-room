// Headless world for tests: the same solid geometry the game builds at boot (terrain heightfield,
// mesas and arches, town, sites, set pieces, the Undercroft's rooms, doors and trap plate), with no
// renderer. G is the game's own global, filled just enough for the builders.
//
// buildWorld(): once per test file, on the modules the test file imports.
// freshWorld(): a second, independent build on a fresh module graph (vi.resetModules first), for
// checks that two builds agree. It returns that graph's G and its stampOfWorld.

import * as THREE from 'three';
import { G } from '../src/core/g';

type Gt = typeof G;

async function build(g: Gt): Promise<void> {
  const { Events } = await import('../src/core/events');
  const { initPhysics, buildTerrainCollider } = await import('../src/core/physics');
  const { TerrainData } = await import('../src/world/height');
  const { buildLandforms } = await import('../src/world/landforms');
  const { buildTown } = await import('../src/world/dressing/town');
  const { buildWatchChute } = await import('../src/world/dressing/watchChute');
  const { buildHuntSites } = await import('../src/enemies/huntSites');
  const { WorldScript } = await import('../src/worldlogic/world');
  const { Discovery } = await import('../src/worldlogic/discovery');
  const { Interactables } = await import('../src/worldlogic/interact');
  const { QuestGate } = await import('../src/worldlogic/questGate');
  const { Weather } = await import('../src/worldlogic/weather');
  const { GrapplePoints } = await import('../src/combat/grapplePoints');
  const { buildSites } = await import('../src/world/dressing/sites');
  const { buildSetPieces } = await import('../src/world/dressing/setpieces');
  const { Undercroft } = await import('../src/dungeon/dungeon');
  g.events = new Events();
  g.time = { now: 0, dt: 0, rawDt: 0, real: 0, scale: 1, frame: 0 };
  g.scene = new THREE.Scene();
  const terrain = new TerrainData();
  terrain.build();
  g.terrain = terrain;
  await initPhysics();
  buildTerrainCollider(terrain);
  g.landforms = buildLandforms();
  g.ridge = (await import('../src/world/sleepingGround')).sleepingGround();
  g.physics.step();
  g.grapplePoints = new GrapplePoints().build(terrain);
  buildTown(g.scene);
  buildWatchChute(g.scene);
  buildHuntSites(g.scene);
  g.physics.step();
  // What Undercroft.init() builds before it wires interactions: the rooms, doors, the trap plate.
  const uc = new Undercroft() as any;
  uc.buildColliders();
  const plate = uc.layout.traps.find((t: any) => t.kind === 'collapse');
  if (plate) uc.addBox(`trap_${plate.id}`, plate.x, plate.y - 0.5, plate.z, plate.hx ?? 2, 0.5, plate.hz ?? 2, 0, 0);
  // buildSites reads the *settled* interactables. Without them the test map
  // silently omits the Cradle's standing stones, tents, conductors and Sink.
  const previous = g.interact;
  const interact = g.interact = new Interactables();
  const gate = new QuestGate(), weather = new Weather();
  const script = new WorldScript(interact, gate, weather, new Discovery());
  try {
    buildSites(g.scene);
  } finally {
    script.dispose();
    gate.dispose();
    weather.dispose();
    g.interact = previous;
  }
  buildSetPieces(g.scene);
  g.physics.step();
}

let built: Promise<void> | null = null;

/** Build the world once (idempotent) into this test file's G. */
export function buildWorld(): Promise<void> {
  built ??= build(G);
  return built;
}

/** A separate build on a fresh module graph. Call vi.resetModules() first. */
export async function freshWorld(): Promise<{ G: Gt; stamp: () => string }> {
  const g = (await import('../src/core/g')).G as Gt;
  await build(g);
  const { stampOfWorld } = await import('../src/core/physics');
  return { G: g, stamp: () => stampOfWorld(g.physics) };
}
