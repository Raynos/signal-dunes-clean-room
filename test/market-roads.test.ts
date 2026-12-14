// Drive the player motor from either shoulder of every road to each trader.
// Only reset the starting position. The market, trading shifts and clocks keep running.
import { beforeAll, expect, test } from 'vitest';
import { G } from '../src/core/g';
import { Dialogue } from '../src/quests/dialogue';
import { Story } from '../src/quests/story';
import { QuestSystem } from '../src/quests/questSystem';
import { NPC_SCRIPTS } from '../src/quests/content/npcDialogue';
import { ROADS } from '../src/world/zone';
import { LastwaterLife } from '../src/worldlogic/life';
import { Npcs } from '../src/worldlogic/npcs';
import { Routes } from '../src/worldlogic/routes';
import { Interactables } from '../src/worldlogic/interact';
import { DesertSocial } from '../src/worldlogic/social';
import { Weather } from '../src/worldlogic/weather';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120000);

const shops = [
  ['fenn', 'What are you selling?'], ['brask', 'Let me see the racks.'],
  ['nettle', 'Show me your lashes.'], ['hask', 'I need a camel.'],
] as const;

for (const night of [false, true]) test.each(ROADS)('enter from both sides of $name and trade at ' + (night ? 'night' : 'noon'), road => {
  const previous = { ...G };
  const [x,z] = road.pts.at(-2)!, [tx,tz] = road.pts.at(-1)!;
  const courier = new Duel(x,z);
  G.quests = new QuestSystem();
  G.story = new Story();
  G.story.set('met_onnoway');
  G.dialog = new Dialogue(NPC_SCRIPTS);
  const weather = G.weather = new Weather();
  weather.hour = night ? 22 : 12;
  weather.night = night ? 1 : 0;
  expect(weather.shift).toBe(night ? 'night' : 'heat');
  const routes = G.routes = new Routes();
  const use = G.interact = new Interactables(), cast = G.npcs = new Npcs(use);
  const town = new LastwaterLife(routes, cast, weather);
  const traffic = new DesertSocial(use, routes);
  const opened: string[] = [];
  const failures: string[] = [];
  G.events.on('shop:open', ({shop}) => opened.push(shop));
  let moving = 0, atWork = 0;
  courier.beforeActors = dt => {
    cast.update(dt);
    town.update(dt);
    traffic.update(dt);
    if (town.people.some(a => a.path.moving)) moving++;
    if (shops.some(([npc]) => cast.get(npc)!.path.moving)) atWork++;
  };
  try {
    for (const side of [-1, 1]) {
      const shift = side * 1.45 / Math.hypot(tx-x,tz-z);
      const a = x - (tz-z)*shift, b = z + (tx-x)*shift;
      for (const [id,label] of shops) {
        const p = courier.motor.pos, stop = cast.get(id)!, key = 'npc_' + id;
        courier.motor.teleport(a, G.terrain.heightAt(a,b), b, 0);
        G.physics.step();
        const start = moving;
        let next = '', ok = false;
        for (let i=0; i<30*33; i++) {
          if (use.pick()?.id === key) {
            expect(use.useNearby(key)).toBe(true);
            expect(G.dialog.npcId).toBe(id);
            const choice = G.dialog.current!.choices.findIndex(c => c.text === label && c.tag === 'shop');
            expect(choice, id).toBeGreaterThanOrEqual(0);
            G.dialog.choose(choice);
            expect(opened.splice(0)).toEqual([id]);
            expect(G.dialog.isOpen).toBe(false);
            expect(moving).toBeGreaterThan(start);
            ok = true;
            break;
          }
          if (!(i%5)) {
            const route = routes.routeTo({x:stop.pos.x,z:stop.pos.z,name:id,near:2.6})!;
            const aim = route.next;
            next = [aim.x,aim.z].map(v=>v.toFixed(2)).join(',');
            courier.aim.set(aim.x,aim.y+1.5,aim.z);
            courier.walk(0, 1);
          }
          courier.frame();
        }
        if (!ok) failures.push([road.id,side,id,[p.x,p.z].map(v=>v.toFixed(2)),next,[stop.pos.x,stop.pos.z].map(v=>v.toFixed(2)),use.pick()?.id].join(' / '));
      }
    }
    expect(failures).toEqual([]);
    expect(atWork).toBeGreaterThan(60);
  } finally {
    weather.dispose();
    G.quests.dispose();
    courier.close();
    Object.assign(G,previous);
  }
}, 90000);
