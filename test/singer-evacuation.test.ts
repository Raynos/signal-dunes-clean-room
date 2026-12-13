import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { Singer } from '../src/mounts/singer';
import { Story } from '../src/quests/story';
import { QuestSystem } from '../src/quests/questSystem';
import { Happenings } from '../src/quests/happenings';
import { Routes } from '../src/worldlogic/routes';
import { NAV_CELL } from '../src/mounts/singerNav';
import { TOWN } from '../src/world/zone';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120_000);

const FIRST_DESKTOP = { x:17.8569, z:80.80212, yaw:.865665, speed:9 };
const SUPPLY_CONTINUE = { x:22.32542, z:83.21994, yaw:.520653, speed:7.76656 };
const APPROACHES = [
  { name:'west Caller', hz:30, x:30.9, z:110.03, head:null },
  { name:'west Caller', hz:60, x:31, z:109.95, head:null },
  { name:'first desktop expedition', hz:30, x:31.824, z:109.56, head:FIRST_DESKTOP },
  { name:'first desktop expedition', hz:60, x:31.824, z:109.56, head:FIRST_DESKTOP },
  { name:'resumed supply rope', hz:30, x:33.12787, z:108.17429, head:SUPPLY_CONTINUE },
  { name:'resumed supply rope', hz:60, x:33.12787, z:108.17429, head:SUPPLY_CONTINUE },
];

it.each(APPROACHES)('guides a real Singer wake past the wagon from $name at $hz Hz', ({hz, x, z, head}) => {
  const previous = { singer: G.singer, happenings: G.happenings, quests: G.quests, story: G.story, dungeon: G.dungeon };
  const d = new Duel(x, z, 15, [], hz);
  const singer = G.singer = new Singer(), p = d.motor.pos;
  const quests = G.quests = new QuestSystem(), events = G.happenings = new Happenings(quests);
  const story = G.story = new Story(), routes = new Routes();
  G.dungeon = { inside: false };
  const REVEAL_SECONDS = 10;
  let prompted = false;
  G.events.on('ui:prompt', e => { if (e.action === 'alt' && e.text === 'Hook the Singer') prompted = true; });
  try {
    d.rpg.addItem('singer_hook');
    d.rpg.addItem('singer_caller');
    story.set('sleeper_awake');
    expect(singer.useCaller()).toBe(true);
    d.until(() => prompted, 17);
    d.tap('alt');
    d.frame(Math.ceil(hz * .45));
    d.tap('jump');
    d.until(() => singer.riding, 4);
    if (head) {
      // Begin with the first mounted frame recorded during the corresponding expedition.
      const placed = singer as unknown as { placeHead(x: number, z: number, yaw: number, deep: boolean): void; speed: number };
      placed.placeHead(head.x, head.z, head.yaw, false);
      placed.speed = head.speed;
      singer.summonForBoss(137.95, -177.99);
    } else singer.summonForBoss(52, -149);
    events.update(G.time.now + REVEAL_SECONDS);
    expect(quests.getTracker().find(w => w.questId === 'hap_caravan_intercept')?.timeLeft).toBeGreaterThan(40);

    const wagon = events.intercept!;
    const watched = quests.getWaypoints().find(w => w.questId === 'hap_caravan_intercept')!;
    const pin = { ...watched, id: watched.questId, name: watched.label };
    let clearance = Infinity, townMargin = Infinity;
    const legs = new Set<string>();
    d.walk(0, 1);
    const initial = routes.routeTo(pin)!;
    expect(initial.final).toMatchObject(wagon.site);
    let next = initial.next;
    for (let frame = 0; frame < hz * 44 && wagon.status === 'moving'; frame++) {
      if (frame % Math.ceil(hz * .24) === 0) {
        const route = routes.routeTo(pin)!;
        expect(route.blocked).toBe(false);
        next = route.next;
        legs.add(next.name);
      }
      d.aim.set(next.x, p.y + 1.55, next.z);
      d.frame();
      G.wakes.update(d.dt);
      events.update(d.dt);
      clearance = Math.min(clearance, singer.nav.rideClear(singer.headPos.x, singer.headPos.z));
      townMargin = Math.min(townMargin, Math.hypot(singer.headPos.x - TOWN.x, singer.headPos.z - TOWN.z) - TOWN.r);
    }
    expect(wagon).toMatchObject({ status: 'saved', sheltered: true });
    expect(story.has('intercept_sheltered')).toBe(true);
    expect(G.time.now + REVEAL_SECONDS, `minimum ride clearance ${clearance}`).toBeLessThan(52);
    expect(singer.riding).toBe(true);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
    expect(clearance).toBeGreaterThanOrEqual(-NAV_CELL);
    expect(townMargin).toBeGreaterThan(10);
    expect(legs.has('Cross the Bone Road')).toBe(true);
    expect(quests.getTracker().some(w => w.questId === 'hap_caravan_intercept')).toBe(false);
  } finally {
    events.dispose();
    quests.dispose();
    singer.dispose();
    d.close();
    Object.assign(G, previous);
  }
}, 30_000);

it('keeps the evacuation route ahead after passing Bone Road wide', () => {
  const previous = { singer:G.singer, motor:G.motor, happenings:G.happenings };
  const h = {x:-113, y:0, z:23};
  G.singer = { id:74, riding:true, nav:{built:true}, headPos:h };
  G.motor = { pos:{x:-114, y:0, z:31} } as typeof G.motor;
  G.happenings = { intercept:{ status:'moving' } };
  const target = { x:-22, z:-86, name:'Shelter the wagon', id:'hap_caravan_intercept' };
  const routes = new Routes();
  try {
    expect(routes.routeTo(target)?.next.name).toBe('Cross the Bone Road');
    Object.assign(h, {x:-97,z:-55});
    Object.assign(G.motor.pos,{x:-98,z:-47});
    const onward = routes.routeTo(target)!;
    expect(onward.next.name).toBe('Aim across the wagon’s trough');
    expect(onward.next.z).toBeLessThan(G.motor.pos.z);
  } finally { Object.assign(G, previous); }
});
