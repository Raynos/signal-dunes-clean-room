import { beforeEach, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { G } from '../src/core/g';
import { Happenings } from '../src/quests/happenings';
import { EVACUATION_WRECK } from '../src/quests/aftermath';
import { GLASSFALL_LINE, GLASSFALL_PAN, HAPPENING_PACING } from '../src/quests/content/happenings';
import { caravanFlanks } from '../src/quests/caravanEvent';
import { PLAY_HALF, ROADS } from '../src/world/zone';
import { QuestSystem } from '../src/quests/questSystem';
import { Story } from '../src/quests/story';
import { Interactables } from '../src/worldlogic/interact';
import { Routes } from '../src/worldlogic/routes';
import { SideScenes } from '../src/worldlogic/sideScenes';
import { Discovery } from '../src/worldlogic/discovery';
import { QuestGate } from '../src/worldlogic/questGate';
import { Weather } from '../src/worldlogic/weather';
import { WorldScript } from '../src/worldlogic/world';

const SITE = { x: 19, z: 133 };
let events: Happenings;
let quests: QuestSystem;
let interact: Interactables;

beforeEach(() => {
  G.events = new Events();
  G.story = new Story();
  G.dialog = null;
  G.uzur = null;
  G.motor = { pos: { x: -4, y: 0, z: 58 } } as typeof G.motor;
  G.interact = interact = new Interactables();
  quests = G.quests = new QuestSystem();
  events = G.happenings = new Happenings(quests, () => 0);
});

test('joining late preserves a usable wagon with adjustable condition and a saved road', () => {
  expect(events.trigger('caravan_attack', SITE)).toBe(true);
  events.update(50);
  const c = events.caravan!;
  expect(c.condition).toBe(76);
  Object.assign(G.motor.pos, SITE);
  quests.update(0.3);
  events.update(0.3);
  expect(c.arrived).toBe(true);
  expect(interact.use('caravan_snag')).toBe(true);
  expect(interact.use('caravan_snag')).toBe(false);
  expect(interact.use('caravan_wheel')).toBe(true);
  expect(c.condition).toBeGreaterThan(90);
  quests.update(70);
  events.update(0.1);
  expect(events.caravan).toBeNull();
  expect(events.aftermath[0].outcome).toBe('saved');
  expect(G.story.get('caravans_saved')).toBe(1);
  expect(G.story.has('caravan_shade_repaired')).toBe(true);
});

test('reads the smoke from the courier and keeps both rescue prompts usable while watching the road', () => {
  events.trigger('caravan_attack', SITE);
  const c = events.caravan!;
  events.update(50);
  expect(c.guidance).toBe('Reach the smoke · 78 m S');
  Object.assign(G.motor.pos, { x: SITE.x + 26, z: SITE.z });
  expect(c.guidance).toBe('Reach the smoke · 26 m W');
  Object.assign(G.motor.pos, SITE);
  quests.update(.25);
  events.update(.25);
  expect(c.guidance).toContain('Cut the trace');
  const trace = interact.get('caravan_snag')!;
  Object.assign(G.motor.pos, { x: trace.x, z: trace.z - 2 });
  Object.assign(G.motor, { yaw: 0 });
  G.dialog = { isOpen: true };
  expect(interact.pick()).toBeNull();
  expect(interact.use(trace)).toBe(false);
  G.dialog = null;
  expect(interact.pick()).toBe(trace);
  expect(interact.useNearby(trace.id)).toBe(true);
  quests.update(2);
  events.update(2);
  const wheel = interact.get('caravan_wheel')!;
  expect(c.guidance).toContain('Brace the wheel');
  Object.assign(G.motor.pos, { x: wheel.x, z: wheel.z - 2 });
  interact.add({ id: 'bystander', kind: 'npc', x: wheel.x, z: wheel.z - 2.2, radius: 2, prompt: 'Talk' });
  expect(interact.pick()).toBe(wheel);
  expect(interact.useNearby(wheel.id)).toBe(true);
  expect(c.guidance).toBe('Braced 10s');
  expect(interact.pick()?.id).toBe('bystander');
});

test('when a defender chases an attacker away the flag and spawn clocks wait together', () => {
  events.trigger('caravan_attack', SITE);
  const c = events.caravan!;
  const step = (dt: number) => { quests.update(dt); events.update(dt); };
  Object.assign(G.motor.pos, SITE);
  step(.2);
  expect(c.cutTrace()).toBe(true);
  step(13);
  expect(c.timeToWave).toBe(6);
  Object.assign(G.motor.pos, { x: SITE.x + 40 });
  step(10);
  expect(c.timeToWave).toBe(6);
  expect(c.guidance).toBe('Return in 4s · 40 m W');
  Object.assign(G.motor.pos, SITE);
  step(1);
  expect(c.timeToWave).toBe(5);
  expect(c.guidance).toBe('Guard rear wheel · 11 m S');
  Object.assign(G.motor.pos, c.flankPoint);
  step(5);
  expect(c.guidance).toBe('Holding rear wheel · S');
  expect(c.timeToWave).toBe(18);
});

test('lost wagons leave a recoverable trail across a save and credit survivors once', () => {
  events.trigger('caravan_attack', SITE);
  Object.assign(G.motor.pos, SITE);
  quests.update(0.3);
  events.update(0.3);
  G.story.set('happening_caravan_lost', true);
  expect(events.aftermath[0].outcome).toBe('lost');
  expect(events.aftermath[0].markers.filter((m) => m.kind === 'broken_jar')).toHaveLength(3);
  expect(interact.use('after_caravan_attack_0')).toBe(true);
  const data = events.serialize();
  events.deserialize(data);
  expect(interact.use('after_caravan_attack_0')).toBe(false);
  expect(interact.use('after_caravan_attack_1')).toBe(true);
  expect(interact.use('after_caravan_attack_2')).toBe(true);
  expect(interact.use('after_caravan_attack_2')).toBe(false);
  expect(events.aftermath[0].outcome).toBe('rescued');
  expect(G.story.get('caravans_saved')).toBe(1);
});

test.each(ROADS)('a rescue by the $name gate keeps every attack on playable sand', road => {
  const [x, z] = road.pts[2];
  const def = events.list().find(e => e.id === 'caravan_attack')!;
  const p = { x: x * .8, z: z * .8 };
  const site = def.site(p, 12, () => 0)!;
  expect(site).toBeTruthy();
  for (const at of caravanFlanks(site)) {
    expect(Math.max(Math.abs(at.x), Math.abs(at.z)) + 4).toBeLessThanOrEqual(PLAY_HALF);
  }
});

test('Continue keeps the interrupted defense recoverable until the next caravan cycle', () => {
  events.trigger('caravan_attack', SITE);
  Object.assign(G.motor.pos, SITE);
  quests.update(.3);
  events.update(.3);
  const saved = structuredClone(events.serialize());
  quests.deserialize(quests.serialize());
  events.deserialize(saved);
  const clock = events.serialize() as { quiet: number; cooldowns: Record<string, number> };
  expect(clock.cooldowns.caravan_attack).toBeGreaterThan(events.aftermath[0].seconds);
  expect(clock.quiet).toBeGreaterThanOrEqual(HAPPENING_PACING.gap);
  expect(interact.has('caravan_snag')).toBe(false);
  expect(interact.has('after_caravan_attack_0')).toBe(true);
  expect(G.story.has('caravans_saved')).toBe(false);
});

test('a chase during a rush neither extends wagon damage nor spends the brace', () => {
  const previous = G.actors;
  const step = (dt: number) => { quests.update(dt); events.update(dt); };
  try {
    G.actors = { list: [{ alive: true, tag: 'hap_caravan_attack', faction: 'hostile', pos: SITE }] } as unknown as typeof G.actors;
    events.trigger('caravan_attack', SITE);
    step(25);
    Object.assign(G.motor.pos, SITE);
    step(.25);
    step(2);
    const cart = events.caravan!;
    const before = cart.condition;
    G.motor.pos.x += 40;
    step(10);
    expect(cart.condition).toBe(before);
    Object.assign(G.motor.pos, SITE);
    step(1);
    expect(cart.condition).toBeLessThan(before);
    expect(cart.repair()).toBe(true);
    G.motor.pos.x += 40;
    step(10);
    expect(cart.braced).toBe(10);
    Object.assign(G.motor.pos, SITE);
    step(2);
    expect(cart.braced).toBe(8);
  } finally {
    G.actors = previous;
  }
});

test('a missed call resolves once and returns to normal after the road crew’s next shift', () => {
  events.trigger('caravan_attack', SITE);
  quests.update(76);
  expect(events.aftermath[0].outcome).toBe('ignored');
  events.update(174);
  expect(events.aftermath[0].outcome).toBe('resumed');
  expect(G.story.has('caravans_saved')).toBe(false);
});

test('wake diverts the ongoing string through the evacuation and suppresses fresh calls', () => {
  const seen = vi.fn();
  G.events.on('story:cue', seen);
  events.trigger('caravan_attack', SITE);
  G.story.set('sleeper_awake', true);
  expect(events.aftermath[0].outcome).toBe('evacuation');
  expect(events.intercept?.status).toBe('moving');
  expect(events.trigger('caravan_attack', SITE)).toBe(false);
  expect(seen).toHaveBeenCalledWith({ id: 'caravan_intercept', arg: '-22,-86' });
});

test('a protected scene holds the caravan deadline and releases it on return', () => {
  expect(events.trigger('caravan_attack', SITE)).toBe(true);
  G.dialog = { isOpen: true };
  expect(events.frozen).toBe(true);
  quests.update(90);
  events.update(90);
  expect(events.active?.elapsed).toBe(0);
  expect(events.caravan?.condition).toBe(100);
  G.dialog = { isOpen: false };
  expect(events.frozen).toBe(false);
  quests.update(76);
  expect(events.aftermath[0].outcome).toBe('ignored');
  G.dialog = null;
});

test('the wreck leaves a named crew who walk home after the rescue', () => {
  const heard = vi.fn();
  G.events.on('story:cue', heard);
  expect(events.trigger('caravan_attack', SITE)).toBe(true);
  Object.assign(G.motor.pos, SITE);
  quests.update(0.3);
  events.update(0.3);
  G.story.set('happening_caravan_lost', true);
  expect(heard).toHaveBeenCalledWith({ id: 'caravan_grounded', arg: '19,133' });
  const scenes = new SideScenes(interact, new Routes());
  scenes.update(1.3);
  expect(scenes.people.map((a) => a.name)).toEqual(['Salek', 'Nadi']);
  expect(scenes.people.map((a) => a.task)).toEqual(['rest_hurt', 'bind_injury']);
  for (let i = 0; i < 3; i++) expect(interact.use(`after_caravan_attack_${i}`)).toBe(true);
  for (let i = 0; i < 4; i++) scenes.update(1.3);
  expect(scenes.people.every((a) => a.path.moving && !a.targetable)).toBe(true);
  expect(G.story.has('caravan_rescued_once')).toBe(true);
});

test('the final wagon needs a Singer trough at the wheel line', () => {
  G.story.set('sleeper_awake');
  G.events.emit('mount:on', { kind: 'singer', id: 20 });
  const run = events.intercept!;
  Object.assign(G.motor.pos, run.position);
  G.wakes = { sample: vi.fn((_x, _z, out) => Object.assign(out, { sheltered: false })) };
  events.update(0.25);
  expect(run.status).toBe('moving');
  expect(quests.getWaypoints().some((w) => w.questId === 'hap_caravan_intercept')).toBe(true);
  G.wakes.sample.mockImplementation((x: number, _z: number, out: object) => Object.assign(out, { sheltered: x > run.position.x + 4 }));
  events.update(0.25);
  expect(run.status).toBe('saved');
  expect(run.sheltered).toBe(true);
  expect(G.story.has('intercept_saved')).toBe(true);
  expect(G.story.has('intercept_sheltered')).toBe(true);
  expect(quests.getWaypoints().some((w) => w.questId === 'hap_caravan_intercept')).toBe(false);
  events.deserialize(structuredClone(events.serialize()));
  expect(events.intercept?.sheltered).toBe(true);
  G.wakes = null;
});

test('grounding Uzur early lets the final wagon cross on its own', () => {
  G.story.set('sleeper_awake');
  G.uzur = { phase: 2 };
  events.update(16.5);
  const wagon = events.intercept!;
  expect(wagon.status).toBe('moving');
  events.update(0.5);
  expect(wagon.position).toEqual(wagon.site);
  expect(wagon.status).toBe('saved');
  expect(wagon.sheltered).toBe(false);
  expect(G.story.has('intercept_saved')).toBe(true);
  events.deserialize(structuredClone(events.serialize()));
  expect(events.intercept).toMatchObject({ status: 'saved', sheltered: false, returned: false });
  expect(G.story.has('intercept_sheltered')).toBe(false);
  G.story.set('sleeper_defeated');
  expect(events.trigger('caravan_attack', SITE)).toBe(false);
  events.intercept!.returned = true;
  expect(events.trigger('caravan_attack', SITE)).toBe(true);
});

test('an evacuation wreck survives later traffic, an old save and a delayed rescue', () => {
  G.story.set('sleeper_awake');
  events.update(63);
  expect(events.intercept?.status).toBe('missed');
  expect(events.aftermath[0]).toMatchObject({ id: EVACUATION_WRECK, outcome: 'lost' });
  G.story.set('sleeper_defeated');
  events.update(900);
  expect(events.trigger('caravan_attack', SITE)).toBe(true);
  quests.update(76);
  const sample = structuredClone(events.serialize()) as { aftermath: { id: string; name: string }[] };
  const legacy = sample.aftermath.find((a) => a.id === EVACUATION_WRECK)!;
  legacy.id = 'caravan_attack';
  events.deserialize(sample);
  expect(events.aftermath.map((a) => a.id)).toEqual(['caravan_attack', EVACUATION_WRECK]);
  expect(events.aftermath.find((a) => a.id === EVACUATION_WRECK)?.markers.some((m) => m.kind === 'wrecked_wagon')).toBe(true);
  for (let i = 0; i < 3; i++) expect(interact.use(`after_${EVACUATION_WRECK}_${i}`)).toBe(true);
  expect(G.story.has('intercept_rescued')).toBe(true);
  expect(G.story.get('caravans_saved')).toBe(1);
  expect(events.aftermath.find((a) => a.id === EVACUATION_WRECK)?.outcome).toBe('rescued');
});

test('Glassfall warns before a real strike and preserves only cooled, struck glass across Continue', () => {
  const previous = { worldState: G.worldState, player: G.player, physics: G.physics };
  G.physics = null;
  const gate = new QuestGate(), weather = new Weather();
  const world = G.worldState = new WorldScript(interact, gate, weather, new Discovery());
  const warn = vi.fn(), damage = vi.fn();
  G.events.on('fx:telegraph', warn);
  G.player = { alive: true, maxHp: 200, takeDamage: damage } as unknown as typeof G.player;
  try {
    expect(events.trigger('glassfall', GLASSFALL_PAN)).toBe(true);
    expect(world.glassSeeds.map(({ x, z }) => ({ x, z }))).toEqual(GLASSFALL_LINE);
    const [first, second, third] = world.glassSeeds;
    Object.assign(G.motor.pos, GLASSFALL_PAN);
    world.update(1.4);
    expect(first.warned).toBe(true);
    expect(warn).toHaveBeenCalledOnce();
    expect(interact.has(first.id)).toBe(false);
    world.update(1.35);
    expect(damage).not.toHaveBeenCalled();
    G.dialog = { isOpen: true };
    world.update(2);
    expect(first.warned).toBe(false);
    G.dialog = null;
    Object.assign(G.motor.pos, { x: first.x, y: 0, z: first.z });
    world.update(0.2);
    expect(first.warned).toBe(true);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(damage).not.toHaveBeenCalled();
    world.update(1.5);
    expect(damage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ kind: 'shock', amount: 36 }));
    expect(quests.getWaypoints().find(w => w.questId === 'hap_glassfall')).toMatchObject({ x: first.x, z: first.z, near: 2.4 });
    expect(interact.use(first.id)).toBe(true);
    expect(interact.use(first.id)).toBe(false);
    world.update(3);
    expect(second.warned).toBe(true);
    world.update(1.5);
    expect(second.live).toBe(true);
    expect(damage).toHaveBeenCalledOnce();
    expect(third.live).toBe(false);

    events.deserialize(structuredClone(events.serialize()));
    world.update(0.1);
    expect(world.glassSeeds).toHaveLength(0);
    const trace = events.aftermath.find(a => a.id === 'glassfall')!;
    expect(trace.markers.map(({ x, z, kind }) => ({ x, z, kind }))).toEqual([
      { x: first.x, z: first.z, kind: 'glass_scar' }, { x: second.x, z: second.z, kind: 'cool_glass' },
    ]);
    expect(interact.get('after_glassfall')).toMatchObject({ x: second.x, z: second.z });
    expect(interact.use('after_glassfall')).toBe(true);
    events.deserialize(structuredClone(events.serialize()));
    expect(interact.use('after_glassfall')).toBe(false);
    expect(events.aftermath[0].markers.every(m => m.kind === 'glass_scar')).toBe(true);
  } finally {
    world.dispose();
    gate.dispose();
    weather.dispose();
    Object.assign(G, previous);
  }
});

test('the Singer leaves a bank in reach on the inside of the boundary, even after a sprint away', () => {
  Object.assign(G.motor.pos, { x: 238, z: 35 });
  const singer = events.list().find(d => d.id === 'singer_surfaces')!;
  expect(singer.site(G.motor.pos, 12, () => 0)).toBeNull();
  const inward = singer.site(G.motor.pos, 12, () => .5)!;
  expect(inward).toEqual({ x: 212, z: 35 });
  expect(events.trigger(singer.id, inward)).toBe(true);
  G.motor.pos.x = 137;
  quests.update(.5);
  expect(events.aftermath[0]).toMatchObject({ id: singer.id, outcome: 'cleared', site: inward });
  expect(interact.useNearby('after_singer_surfaces')).toBe(false);
  Object.assign(G.motor.pos, inward);
  expect(interact.useNearby('after_singer_surfaces')).toBe(true);
});

test('an interrupted road event cannot impersonate a rescue or create a scale outside the map', () => {
  for (const passing of [
    { id: 'caravan_attack', site: SITE }, { id: 'glassfall', site: SITE },
    { id: 'missing', site: SITE }, { id: 'singer_surfaces', site: { x: 268, z: 33 } },
    { id: 'kite_migration', site: { x: 35, z: NaN } }, { id: 'raider_toll' },
  ]) {
    events.deserialize({ passing });
    expect(events.aftermath).toHaveLength(0);
  }
});
