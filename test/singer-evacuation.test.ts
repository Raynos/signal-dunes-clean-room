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

it.each([[30, 30.9, 110.03], [60, 31, 109.95]])('guides a real Singer wake past the evacuation wagon at %i Hz', (hz, x, z) => {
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
    singer.summonForBoss(52, -149);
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
