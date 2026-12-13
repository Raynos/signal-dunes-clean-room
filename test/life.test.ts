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
  let step = 'warden';
  G.quests = { currentStep: () => ({ id: step }) };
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
    tick(30);
    expect(bayu.task).toBe('meet_warden');
    expect(bayu.pos.distanceTo(npcs.get('rahe')!.pos)).toBeLessThan(8);
    expect(bayu.distance).toBeGreaterThan(25);
    G.events.emit('story:cue', { id: 'rahe_counts' });
    step = 'nettle';
    tick(2);
    expect(life.opening.counting).toBe(true);
    expect(life.opening.raheTarget.y - npcs.get('rahe')!.pos.y).toBeCloseTo(1.14);
    tick(18);
    const nettle = npcs.get('nettle')!;
    expect(bayu.pos.distanceTo(nettle.pos)).toBeLessThan(6);
    expect(life.opening.directing).toBe(true);
    expect(life.opening.bayuTarget).toMatchObject({ x: nettle.pos.x, z: nettle.pos.z });

    life.reset();
    tick(34);
    expect(life.opening.directing).toBe(true);
    expect(bayu.task).toBe('show_workshop');
    step = 'load';
    tick(1);
    expect(life.opening.directing).toBe(false);
  } finally {
    weather.dispose();
    Object.assign(G, previous);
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
