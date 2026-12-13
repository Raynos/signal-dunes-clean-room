import * as THREE from 'three';
import { beforeAll, expect, test } from 'vitest';
import { buildWorld } from './world';
import { G } from '../src/core/g';
import { ActorManager } from '../src/entities/actor';
import { LastwaterLife } from '../src/worldlogic/life';
import { DesertSocial } from '../src/worldlogic/social';
import { Npcs } from '../src/worldlogic/npcs';
import { Weather, DAY_SECONDS } from '../src/worldlogic/weather';
import { Interactables } from '../src/worldlogic/interact';
import { Routes } from '../src/worldlogic/routes';
import { RoadAftermaths, EVACUATION_WRECK } from '../src/quests/aftermath';
import { Story } from '../src/quests/story';
import { standNear } from '../src/worldlogic/walkers';
import { BRASK_ANVIL, BRASK_FURNACE, BRASK_STANCE } from '../src/world/townTrades';
import { SmithingContact } from '../src/worldlogic/smithingContact';
import type { Npc } from '../src/worldlogic/npcs';

beforeAll(async () => { await buildWorld(); }, 120_000);

test('Lastwater receives a water delivery while four workers each travel over five metres', () => {
  G.actors = new ActorManager();
  G.motor = { pos: new THREE.Vector3(-5, -13, 28) } as typeof G.motor;
  const interact = new Interactables();
  const weather = new Weather();
  const npcs = new Npcs(interact);
  const w = new LastwaterLife(new Routes(), npcs, weather);
  const seen = new Set<string>();
  for (let i = 0; i < 1200; i++) {
    w.update(0.05);
    npcs.update(0.05);
    G.actors.update(0.05);
    if (w.delivery.visible) seen.add(w.delivery.state);
  }
  expect(w.people.filter((p) => p.distance >= 5).length).toBeGreaterThanOrEqual(4);
  expect([...seen]).toEqual(expect.arrayContaining(['receiving', 'carrying', 'pouring']));
});

test('Bayu meets Rahe and guides toward Nettle, and a continued conversation recovers the guide', () => {
  const previous = { quests: G.quests, actors: G.actors, motor: G.motor };
  G.actors = new ActorManager();
  G.motor = { pos: new THREE.Vector3(-6, -13, 8) } as typeof G.motor;
  let visit: string | undefined;
  let arrival: string | undefined = 'first_sight';
  G.quests = { currentStep: (id: string) => {
    const step = id === 'main_02_lastwater' ? visit : id === 'main_01_dead_air' ? arrival : undefined;
    return step ? { id: step } : undefined;
  } };
  const weather = new Weather(), npcs = new Npcs(new Interactables());
  const life = new LastwaterLife(new Routes(), npcs, weather);
  const [bayu] = life.people;
  const tick = (s: number) => {
    for (let i = 0; i < s * 10; i++) {
      life.update(0.1);
      npcs.update(0.1);
      G.actors.update(0.1);
    }
  };
  try {
    tick(17);
    expect(bayu.task).toBe('meet_warden');
    expect(bayu.pos.distanceTo(npcs.get('rahe')!.pos)).toBeLessThan(5.6);
    expect(bayu.distance).toBeGreaterThan(25);
    arrival = undefined;
    visit = 'warden';
    tick(.5);
    expect(bayu.path.moving).toBe(false);
    G.events.emit('story:cue', { id: 'rahe_counts' });
    visit = 'nettle';
    tick(2);
    expect(life.opening.counting).toBe(true);
    expect(life.opening.raheTarget.y - npcs.get('rahe')!.pos.y).toBeCloseTo(1.14);
    tick(18);
    const nettle = npcs.get('nettle')!;
    expect(bayu.pos.distanceTo(nettle.pos)).toBeLessThan(6);
    expect(life.opening.directing).toBe(true);
    expect(life.opening.bayuTarget).toMatchObject({ x: nettle.pos.x, z: nettle.pos.z });

    life.reset();
    expect(bayu.task).toBe('meet_warden');
    expect(bayu.pos.distanceTo(npcs.get('rahe')!.pos)).toBeLessThan(5.6);
    expect(bayu.distance).toBe(0);
    tick(5);
    visit = 'load';
    expect(bayu.path.moving).toBe(true);
    tick(4);
    expect(life.opening.directing).toBe(true);
    expect(bayu.task).toBe('show_workshop');
    expect(bayu.distance).toBeGreaterThan(18);
    tick(3);
    expect(life.opening.directing).toBe(false);
  } finally {
    weather.dispose();
    Object.assign(G, previous);
  }
});

test('Brask teaches from his counter and physically returns there from the anvil', () => {
  const previous = { actors: G.actors, motor: G.motor, story: G.story };
  const weather = new Weather();
  G.actors = new ActorManager();
  G.story = new Story();
  G.motor = { pos: new THREE.Vector3(15, -13, 32) } as typeof G.motor;
  const npcs = new Npcs(new Interactables());
  const life = new LastwaterLife(new Routes(), npcs, weather);
  const smith = npcs.get('brask')!;
  const tick = (seconds: number) => {
    for (let i = 0; i < seconds * 20; i++) {
      life.update(.05);
      npcs.update(.05);
      G.actors.update(.05);
    }
  };
  try {
    tick(6);
    expect(smith.pos.distanceTo(smith.home)).toBeLessThan(.05);
    expect(smith.workTarget).toBeNull();
    G.story.set('met_onnoway');
    tick(10);
    expect(smith.workTarget).toBe(BRASK_ANVIL);
    expect(smith.path.moving).toBe(false);
    expect(smith.task).toBe('tend_forge');
    expect(Math.hypot(smith.pos.x - BRASK_STANCE.x, smith.pos.z - BRASK_STANCE.z)).toBeLessThan(.3);
    tick(15);
    expect(smith.workTarget).toBeNull();
    expect(smith.pos.distanceTo(smith.home)).toBeLessThan(.2);
  } finally {
    weather.dispose();
    Object.assign(G, previous);
  }
});

test('only a descending hammer face over the raised billet emits an anvil strike', () => {
  const floor = G.terrain.heightAt(BRASK_FURNACE.x, BRASK_FURNACE.z) + BRASK_ANVIL.surface;
  const hand = new THREE.Vector3(BRASK_ANVIL.strikeX, floor + .21, BRASK_ANVIL.strikeZ);
  const actor = {
    task: 'tend_forge', path: { moving: false }, def: { id: 'brask' },
    body: { point: (_name: string, out: THREE.Vector3) => { out.copy(hand); return true; } },
  } as unknown as Npc;
  const forge = new SmithingContact();
  let strokes = 0;
  const unsubscribe = G.events.on('story:cue', ({ id }) => { if (id === 'brask_strike') strokes++; });
  const move = (above: number) => {
    hand.y = floor + above;
    forge.update(actor);
  };
  try {
    move(.21);
    move(.025);
    move(.012);
    move(.053);
    move(.014);
    expect(strokes).toBe(1);

    hand.x += .45;
    move(.22);
    move(.013);
    expect(strokes).toBe(1);

    hand.x = BRASK_ANVIL.strikeX;
    move(.24);
    move(.016);
    expect(strokes).toBe(2);

    actor.task = 'hold_flank';
    move(.27);
    move(.004);
    expect(strokes).toBe(2);
  } finally {
    unsubscribe();
  }
});

test('clock advances behind an authored hold and fades back to the correct daylight state', () => {
  const weather = new Weather();
  weather.lock('night', 12);
  expect(weather.base).toBe('night');
  weather.update(13);
  expect(weather.hour).toBeGreaterThan(6);
  expect(weather.base).toBe('dawn');
  weather.update(DAY_SECONDS / 4);
  expect(weather.base).toBe('noon');
  weather.preview = { mood: 'night', kind: 'storm', intensity: 0.6 };
  weather.apply(0);
  expect([weather.base, weather.kind, weather.intensity]).toEqual(['night', 'storm', 0.6]);
});

test('local adventurers travel, report real positions and give six named contextual answers', () => {
  G.actors = new ActorManager();
  G.motor = { pos: new THREE.Vector3(-3, -13, 57) } as typeof G.motor;
  const social = new DesertSocial(new Interactables(), new Routes());
  const history = new Set<number>();
  for (let i = 0; i < 1800; i++) {
    social.update(0.5);
    G.actors.update(0.5);
    for (const r of social.messages) if (r.site && r.kind === 'report') history.add(r.id);
  }
  expect(history.size).toBeGreaterThanOrEqual(4);
  expect(social.people.filter((p) => p.known).length).toBeGreaterThanOrEqual(3);
  for (const reply of social.replies) {
    social.update(1.5);
    expect(social.reply(reply.id)).toBe(true);
    expect(social.messages.at(-1)?.speaker).toBeTruthy();
    expect(social.messages.at(-1)?.site).toBeTruthy();
  }
});


test('Jem points at the live marks and drops each report when the trace moves', () => {
  const previous = { actors: G.actors, motor: G.motor, story: G.story, interact: G.interact, dungeon: G.dungeon, combat: G.combat };
  G.actors = new ActorManager();
  G.story = new Story();
  G.dungeon = { inside: false };
  G.combat = null as unknown as typeof G.combat;
  const interact = G.interact = new Interactables();
  const aftermath = new RoadAftermaths(), social = new DesertSocial(interact, new Routes());
  try {
    aftermath.add(EVACUATION_WRECK, 'Evacuation Wagon', { x: -22, z: -86 }, 'lost', false);
    const jars = interact.get('after_caravan_intercept_0')!;
    const nearby = standNear(jars.x - 3, jars.z + 2, 1);
    G.motor = { pos: nearby.clone(), yaw: 0 } as typeof G.motor;
    social.deserialize({ met: ['jem'], companions: ['jem'] });
    const jem = social.party[0];
    jem.pos.copy(nearby).add(new THREE.Vector3(1.2, 0, 0));
    social.update(.4);
    expect(jem.actor.gesture).toBe('point_trail');
    expect(jem.actor.facing).toMatchObject({ x: jars.x, z: jars.z });
    expect(social.reply('marks')).toBe(true);
    expect(social.messages.at(-1)).toMatchObject({
      speaker: jem.name, kind: 'reply', site: { x: jars.x, z: jars.z, name: jars.prompt },
    });

    G.motor.pos.copy(standNear(jars.x, jars.z, .8));
    expect(interact.use(jars.id)).toBe(true);
    const trace = interact.get('after_caravan_intercept_1')!;
    social.update(.4);
    expect(social.messages.some(m => m.site?.name === jars.prompt)).toBe(false);
    expect(social.messages.at(-1)).toMatchObject({
      speaker: jem.name, kind: 'report', site: { x: trace.x, z: trace.z, name: trace.prompt },
    });
    expect(jem.actor.facing).toMatchObject({ x: trace.x, z: trace.z });
    G.dungeon.silence = true;
    const count = social.messages.length;
    social.update(60);
    expect(social.reply('marks')).toBe(false);
    expect(social.messages).toHaveLength(count);
  } finally {
    aftermath.reset();
    Object.assign(G, previous);
  }
});
