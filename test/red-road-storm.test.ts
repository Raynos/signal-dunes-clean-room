import { beforeAll, expect, test } from 'vitest';
import { G } from '../src/core/g';
import { Dialogue } from '../src/quests/dialogue';
import { Story } from '../src/quests/story';
import { QuestSystem } from '../src/quests/questSystem';
import { Happenings } from '../src/quests/happenings';
import { NPC_SCRIPTS } from '../src/quests/content/npcDialogue';
import { PLAY_HALF, POI, ROADS } from '../src/world/zone';
import { LastwaterLife } from '../src/worldlogic/life';
import { Npcs } from '../src/worldlogic/npcs';
import { Routes, type RoutePin } from '../src/worldlogic/routes';
import { Interactables } from '../src/worldlogic/interact';
import { DesertSocial } from '../src/worldlogic/social';
import { Weather } from '../src/worldlogic/weather';
import { WorldScript } from '../src/worldlogic/world';
import { Discovery } from '../src/worldlogic/discovery';
import { QuestGate } from '../src/worldlogic/questGate';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120000);

test.each(ROADS)('the Chart can reach the $name gate without crossing the playable rim', road => {
  const before = G.motor;
  const [x, z] = road.pts[2];
  G.motor = { pos: { x, z, y: G.terrain.heightAt(x, z) } } as typeof G.motor;
  try {
    const gate = POI['gate_' + road.id];
    const route = new Routes().routeTo({ ...gate, id: 'chart-' + gate.id })!;
    expect(route.blocked).toBe(false);
    const end = route.path.at(-1)!;
    expect(Math.hypot(end.x - gate.x, end.z - gate.z)).toBeLessThan(gate.r);
    expect(Math.max(Math.abs(end.x), Math.abs(end.z))).toBeLessThan(PLAY_HALF);
  } finally {
    G.motor = before;
  }
});

test('Adel answers the call, crosses to the next attack and the channel follows a lost crew', () => {
  const previous = { ...G };
  const site = { x: 82, z: 15 };
  const courier = new Duel(site.x, site.z);
  G.spawner = null; // Isolate the runner route from combat against the stationary test player.
  const quests = G.quests = new QuestSystem();
  const calls = G.happenings = new Happenings(quests);
  G.story = new Story();
  const use = G.interact = new Interactables();
  const traffic = G.social = new DesertSocial(use, new Routes());
  const adel = traffic.people.find(p => p.id === 'adel')!;
  try {
    expect(calls.trigger('caravan_attack', site)).toBe(true);
    expect(traffic.messages.at(-1)).toMatchObject({ speaker: 'Adel Flint', site });
    const wagon = calls.caravan!;
    const advance = (seconds: number) => {
      for (let i = 0; i < seconds * 10; i++) {
        quests.update(.1);
        calls.update(.1);
        traffic.update(.1);
        G.actors.update(.1);
      }
    };
    for (const [seconds, flank] of [[13, 'left flank'], [6, 'rear wheel'], [18, 'right flank'], [18, 'lead traces']] as const) {
      advance(seconds);
      expect(wagon.flank).toBe(flank);
      expect(adel.actor.gesture, flank).toBe('hold_flank');
      expect(adel.actor.facing).toBe(wagon.flankPoint);
      expect(Math.hypot(adel.pos.x - wagon.flankPoint.x, adel.pos.z - wagon.flankPoint.z)).toBeLessThan(8.5);
    }
    G.story.set('happening_caravan_lost', true);
    expect(calls.caravan).toBeNull();
    for (let i = 0; i < 3; i++) {
      advance(2);
      expect(traffic.messages.some(m => m.site?.activeId === 'caravan_attack')).toBe(false);
      expect(traffic.reply('event')).toBe(true);
      const marker = use.get('after_caravan_attack_' + i)!;
      expect(traffic.messages.at(-1)?.site).toEqual({ name: marker.prompt, x: marker.x, z: marker.z });
      expect(use.use(marker)).toBe(true);
      advance(1.5);
      expect(traffic.messages.some(m => m.site?.name === marker.prompt)).toBe(false);
    }
    expect(traffic.reply('event')).toBe(true);
    expect(traffic.messages.at(-1)?.site?.name).toBe('Hask’s pen');
  } finally {
    calls.dispose();
    quests.dispose();
    courier.close();
    Object.assign(G, previous);
  }
});

test.each([12, 22])('walks the Red Road both ways in a storm, rests and trades at %i', hour => {
  const previous = { ...G };
  const courier = new Duel(238, POI.gate_east.z);
  G.dungeon = { inside: false };
  const quests = G.quests = new QuestSystem();
  G.story = new Story();
  G.story.set('met_onnoway');
  G.dialog = new Dialogue(NPC_SCRIPTS);
  const weather = G.weather = new Weather();
  weather.hour = hour;
  weather.setEvent('storm', 1);
  const routes = G.routes = new Routes();
  const use = G.interact = new Interactables(), cast = G.npcs = new Npcs(use);
  const town = new LastwaterLife(routes, cast, weather);
  const traffic = G.social = new DesertSocial(use, routes);
  const gate = new QuestGate();
  const world = new WorldScript(use, gate, weather, new Discovery());
  const p = courier.motor.pos;
  const opened: string[] = [];
  G.events.on('shop:open', ({ shop }) => opened.push(shop));
  courier.beforeActors = dt => {
    weather.update(dt);
    cast.update(dt);
    town.update(dt);
    traffic.update(dt);
  };
  const walk = (pin: RoutePin, done: () => boolean) => {
    let next = '';
    for (let i = 0; i < 30 * 72; i++) {
      if (done()) return;
      if (!(i % 5)) {
        const route = routes.routeTo(pin)!;
        const aim = route.next;
        expect(route.blocked, pin.name).toBe(false);
        next = [aim.x, aim.y, aim.z, aim.name].join(',');
        courier.aim.set(aim.x, aim.y + 1.5, aim.z);
        courier.walk(0, 1);
      }
      courier.frame();
    }
    throw Error(JSON.stringify({ pin, p, next, near: use.pick()?.id }));
  };
  try {
    expect(weather.shift).toBe(hour === 12 ? 'heat' : 'night');
    expect(weather.kind).toBe('storm');
    expect(traffic.reply('weather')).toBe(true);
    const stop = traffic.messages.at(-1)!.site!;
    const fire = use.get('rest_camp_red')!;
    expect(stop).toEqual({ name: 'Red Road Camp', x: fire.x, z: fire.z });
    expect(traffic.stormGuidance).toMatch(/^Red Road Camp · \d+ m W$/);
    const trader = cast.get('fenn')!;
    const pin = { x: trader.pos.x, z: trader.pos.z, id: 'chart-fenn', name: trader.name };
    walk({ ...stop, id: 'report' }, () => use.pick()?.id === fire.id);
    expect(traffic.stormGuidance).toBe(stop.name);
    courier.rpg.waterskin.charges = 0;
    expect(use.useNearby(fire.id)).toBe(true);
    expect(courier.rpg.waterskin.charges).toBe(courier.rpg.waterskin.max);
    // The pin was set before the delivery. Fenn is at work by the bank.
    expect(Math.hypot(pin.x - trader.pos.x, pin.z - trader.pos.z)).toBeGreaterThan(3);
    expect(routes.routeTo(pin)!.final).toMatchObject({ x: trader.pos.x, z: trader.pos.z });
    walk(pin, () => use.pick()?.id === 'npc_fenn');
    expect(use.useNearby('npc_fenn')).toBe(true);
    const choice = G.dialog.current!.choices.findIndex(c => c.tag === 'shop' && c.text === 'What are you selling?');
    expect(choice).toBeGreaterThanOrEqual(0);
    G.dialog.choose(choice);
    expect(opened).toEqual(['fenn']);
    expect(traffic.reply('well')).toBe(true);
    expect(traffic.messages.at(-1)?.site?.name).toBe('Kettle House');
    walk({ ...POI.gate_east, id: 'chart-gate_east' }, () => Math.hypot(p.x - POI.gate_east.x, p.z - POI.gate_east.z) < 11);
    expect(weather.kind).toBe('storm');
  } finally {
    world.dispose();
    gate.dispose();
    weather.dispose();
    quests.dispose();
    courier.close();
    Object.assign(G,previous);
  }
}, 45000);
