import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { groundYBelow } from '../src/core/physics';
import { Singer } from '../src/mounts/singer';
import { Story } from '../src/quests/story';
import { QuestSystem } from '../src/quests/questSystem';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { Routes } from '../src/worldlogic/routes';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120_000);

// Real Cradle, real settled ring, prompt-driven catch. Approach from both
// ends of the circle, the west lip and the same mark as proof/undertow.
const catches = [
  [ -190.8, 30.38, 60, 0 ], [ -196, 30, 30, 0 ], [ -200, 29, 30, 1.5 ],
  [ -194, 27, 60, 1.9 ], [ -197, 34, 30, 2.1 ], [ -196, 25.4, 30, .2 ],
  [ -200.9, 30, 60, 0 ], [ -196, 30, 120, 4.1 ], [ -196, 30, 30, -1 ],
];
it('credits the actual first climb when the rider lands outside the old Cradle marker', () => {
  const d = new Duel(-192.495,27.326,7,undefined,60);
  const previous = { quests:G.quests, singer:G.singer };
  const s = G.singer = new Singer();
  const q = G.quests = new QuestSystem();
  const quest = 'main_05_undertow';
  let prompted = false, boarded = 0;
  G.events.on('ui:prompt', e => { if (e.action === 'alt' && e.text === 'Hook the Singer') prompted = true; });
  G.events.on('mount:on', e => {
    if (e.kind === 'singer') boarded = Math.hypot(d.motor.pos.x + 196, d.motor.pos.z - 30);
  });
  try {
    q.register(MAIN_QUEST.find(m => m.id === quest)!);
    q.deserialize({ v:2, quests:[{ id:quest, status:'active', stepId:'hook', prog:[0,0] }] });
    d.rpg.addItem('singer_hook');
    d.frame(2);
    G.events.emit('story:cue', { id:'singer_call', arg:'singers_cradle' });
    d.until(() => prompted, 20);
    d.tap('alt');
    d.frame(8);
    expect(s.mode).toBe('hooked');
    d.tap('jump');
    d.until(() => s.riding, 4);
    expect(boarded).toBeGreaterThan(12);
    expect(q.currentStep(quest)?.id).toBe('ride');
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
  } finally {
    q.dispose();
    s.dispose();
    d.close();
    Object.assign(G,previous);
  }
},30_000);

it.each(catches)('boards from (%f,%f) at %i Hz with %f s delay', (x,z,hz,delay) => {
  const d = new Duel(x,z,6,undefined,hz);
  const s = G.singer = new Singer();
  const p = d.motor.pos;
  let prompted = false;
  const phases:string[] = [];
  G.events.on('ui:prompt', e => {
    if (e.action === 'alt' && e.text === 'Hook the Singer') prompted = true;
  });
  G.events.on('singer:hook', e => phases.push(e.phase));
  try {
    d.rpg.addItem('singer_hook');
    d.frame(2);
    G.events.emit('story:cue', { id:'singer_call', arg:'singers_cradle' });
    d.until(() => prompted, 20);
    expect(G.time.now).toBeGreaterThan(10);
    if (delay < 0) {
      // Let the complete first pass go. It should return within reach.
      prompted = false;
      d.until(() => prompted, 50);
    } else d.frame(Math.round(delay*hz));
    d.tap('alt');
    d.frame();
    expect(s.mode).toBe('hooked');
    let worst = -Infinity, speed = 0;
    for (let i = 0; i < 4.2*hz; i++) {
      const was = p.y;
      if (i === hz/2 && delay === 0) d.tap('jump');
      d.frame();
      const floor = groundYBelow(p.x,p.z,G.terrain.heightAt(p.x,p.z)+8);
      worst = Math.max(worst,floor-p.y);
      speed = Math.max(speed,Math.abs(p.y-was)*hz);
    }
    expect(phases).toEqual(['call','hooked','climb','riding']);
    expect(s.mode).toBe('riding');
    expect(worst).toBeLessThan(.01);
    expect(speed).toBeLessThan(26);
    expect(s.headPos.z).toBeGreaterThan(50);
  } finally {
    s.dispose();
    G.singer = undefined;
    d.close();
  }
}, 30_000);

it.each([30, 60])('the finale Caller leads from the actual Sink exit to a quick, safe broadside at %i Hz', hz => {
  const exit = { x: 46.65, z: 100.57 };
  const previous = { story: G.story, dungeon: G.dungeon, singer: G.singer };
  const d = new Duel(exit.x, exit.z, 15, [], hz);
  const s = G.singer = new Singer(), story = G.story = new Story();
  G.dungeon = { inside: false };
  const p = d.motor.pos;
  let prompted = false;
  const phases: string[] = [];
  G.events.on('ui:prompt', e => { if (e.action === 'alt' && e.text === 'Hook the Singer') prompted = true; });
  G.events.on('singer:hook', e => phases.push(e.phase));
  try {
    story.set('sleeper_awake');
    if (hz === 60) story.set('intercept_missed');
    d.rpg.addItem('singer_hook');
    d.rpg.addItem('singer_caller');
    expect(G.terrain.isLooseSand(p.x, p.z)).toBe(true);
    expect(s.callerUsableHere()).toBe(false);
    expect(s.useCaller()).toBe(false);
    const routes = new Routes(), patch = routes.callerGround()!;
    expect(routes.routeTo(patch)?.blocked).toBe(false);
    expect(s.canCallAt(patch.x, patch.z)).toBe(true);
    d.aim.set(patch.x, p.y + 1.1, patch.z);
    d.walk(0, 1);
    d.until(() => Math.hypot(p.x - patch.x, p.z - patch.z) < 1.1, 8);
    d.walk(0, 0);
    d.frame(5);
    expect(s.callerUsableHere(), JSON.stringify({ feet: p, patch, mode: s.mode, field: s.nav.sandClear(p.x, p.z), canCall: s.canCallAt(p.x, p.z),
      hasCaller: d.rpg.countItem('singer_caller') })).toBe(true);
    const start = G.time.now;
    expect(s.useCaller()).toBe(true);
    if (hz === 60) {
      const called = { ...s.callerSpot };
      s.summonForBoss(-22, -86, p);
      expect(s.callerSpot).toEqual(called);
    }
    d.until(() => prompted, 16);
    expect(G.time.now - start).toBeLessThan(16);
    d.tap('alt');
    d.frame();
    expect(s.mode).toBe('hooked');
    d.frame(Math.ceil(hz * 0.45));
    d.tap('jump');
    d.until(() => s.riding, 4);
    expect(phases).toEqual(['call', 'hooked', 'climb', 'riding']);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
    const north = { x: 118, z: -156 };
    s.summonForBoss(north.x, north.z);
    const leash = (s as unknown as { leash: { x: number; z: number; r: number } }).leash;
    for (const point of [s.headPos, north]) expect(Math.hypot(point.x - leash.x, point.z - leash.z)).toBeLessThan(leash.r);
    G.events.emit('story:cue', { id: 'sleeper_settled' });
    expect((s as unknown as { leash: unknown }).leash).toBeNull();
  } finally {
    s.dispose();
    d.close();
    Object.assign(G, previous);
  }
}, 30_000);

it('restores the original Singer and its exact course after the memory Singer is retired', () => {
  const previous = G.singer;
  const d = new Duel(30.3, 110.3, 15);
  const original = G.singer = new Singer();
  let returnFromMemory: (() => void) | undefined;
  try {
    original.tamed = true;
    original.callTo(30.3, 110.3, { boss: true });
    const oldCall = { ...original.callerSpot }, oldHead = original.headPos.clone();
    returnFromMemory = original.forkMemory();
    const copy = G.singer as Singer;
    expect(copy).not.toBe(original);
    expect(copy.tamed).toBe(true);
    expect(copy.nav).toBe(original.nav);
    copy.summonForBoss(-22, -86);
    d.frame(90);
    copy.tamed = false;
    expect(original.headPos.equals(oldHead)).toBe(true);
    returnFromMemory();
    returnFromMemory = undefined;
    expect(G.singer).toBe(original);
    expect(original.callerSpot).toEqual(oldCall);
    expect(original.tamed).toBe(true);
    d.frame(15);
    expect(original.headPos.equals(oldHead)).toBe(false);
    expect(G.actors.get(copy.id)).toBeUndefined();
  } finally {
    returnFromMemory?.();
    original.dispose();
    d.close();
    G.singer = previous;
  }
});

// Actual scout landings surveyed from four saved mountain positions.
const scoutArrivals = [  [50.7, -150, 74.67, -18.16],
  [133, -175, 94.44, -46.67],
  [69, -156, 82.15, -22.65],
  [-39, -144, -164, -95.76],
];
it.each(scoutArrivals)('preserves a verified landing through a summon with the Sleeper at (%f,%f)', (x, z, lx, lz) => {
  const landing = { x: lx, z: lz };
  const previous = G.singer;
  const d = new Duel(lx, lz, 15), s = G.singer = new Singer();
  try {
    expect(s.canCallAt(lx, lz)).toBe(true);
    s.summonForBoss(x, z, landing);
    expect(s.canCallAt(lx, lz)).toBe(true);
    expect(s.callerSpot).toEqual(landing);
  } finally {
    s.dispose();
    d.close();
    G.singer = previous;
  }
});

it('re-centres the pass after a moved scout arrives beyond lash reach', () => {
  const previous = G.singer;
  const first = { x: 82.15, z: -22.65 };
  const d = new Duel(first.x, first.z, 15), s = G.singer = new Singer();
  try {
    s.summonForBoss(69, -156, first);
    expect(s.callerSpot).toEqual(first);
    d.frame();
    const dx = -Math.sin(s.heading), dz = -Math.cos(s.heading);
    const side = Math.sign((first.x - s.headPos.x) * dz - (first.z - s.headPos.z) * dx);
    const shift = [4, 6, 8].map(m => ({ x: first.x + dz * side * m, z: first.z - dx * side * m }))
      .find(p => s.canCallAt(p.x, p.z));
    expect(shift).toBeDefined();
    s.summonForBoss(69, -156, shift);
    expect(s.callerSpot).toEqual(shift);
  } finally {
    s.dispose();
    d.close();
    G.singer = previous;
  }
});

it('brings a distant offscreen Singer onto the checked scout pass before the first contact', () => {
  const previous = G.singer;
  const land = { x: 74.67, z: -18.16 };
  const d = new Duel(land.x, land.z, 15), s = G.singer = new Singer();
  const phases: string[] = [];
  let prompted = false;
  G.events.on('singer:hook', e => phases.push(e.phase));
  G.events.on('ui:prompt', e => { if (e.action === 'alt' && e.text === 'Hook the Singer') prompted = true; });
  try {
    d.rpg.addItem('singer_hook');
    // The initial Erg body can be visible far above its own sand, out of the arrival lens.
    s.headPos.set(-205.9, 33.7, 105.6);
    s.segments[3].pos.set(-216, 34, 107);
    s.summonForBoss(50.7, -150, land);
    d.until(() => prompted, 11);
    d.tap('alt');
    d.frame(15);
    d.tap('jump');
    d.until(() => s.riding, 4);
    expect(phases).toEqual(['call', 'hooked', 'climb', 'riding']);
  } finally {
    s.dispose();
    d.close();
    G.singer = previous;
  }
});

it('clears the Singer’s own strike during a voluntary leap while outside damage still applies', () => {
  const previous = { story:G.story, dungeon:G.dungeon, singer:G.singer };
  const d = new Duel(31.824,109.56,15,[],60);
  G.cam.punch = () => {};
  const singer = G.singer = new Singer();
  const story = G.story = new Story();
  G.dungeon = { inside:false };
  let hook = false;
  G.events.on('ui:prompt', prompt => { if (prompt.text === 'Hook the Singer') hook = true; });
  try {
    d.rpg.addItem('singer_hook');
    d.rpg.addItem('singer_caller');
    story.set('sleeper_awake');
    expect(singer.useCaller()).toBe(true);
    d.until(() => hook, 17);
    d.tap('alt');
    d.frame(29);
    d.tap('jump');
    d.until(() => singer.riding, 4);
    story.set('boss_active');
    singer.summonForBoss(137.95,-177.99);
    d.hold('jump',true);
    d.until(() => !singer.riding, 1.5);
    d.hold('jump',false);
    expect(d.motor.state).not.toBe('external');

    // Bring a shallow moving segment to the former rider, as on the live rib transfer.
    const hitbox = singer as unknown as { segGround: number[]; speed: number; plough(dt: number): void };
    const overlap = () => {
      const head = singer.segments[0];
      head.pos.copy(d.motor.pos);
      hitbox.segGround[0] = head.pos.y;
      hitbox.speed = 12;
      hitbox.plough(d.dt);
    };
    const before = d.rpg.hp;
    overlap();
    expect(d.rpg.hp).toBe(before);
    d.player.takeDamage({ attacker: null, kind:'fall', amount: 17, premitigated:true });
    expect(d.rpg.hp).toBe(before - 17);
    d.frame(127);
    overlap();
    expect(d.rpg.hp).toBeLessThan(before - 17);
  } finally {
    singer.dispose();
    d.close();
    Object.assign(G, previous);
  }
}, 30_000);

it.each([30, 60])('follows all four Undertow marks from the recorded desktop mount at %i Hz', hz => {
  const previous = { singer:G.singer, story:G.story, quests:G.quests, dungeon:G.dungeon };
  const d = new Duel(-192.495,27.326,8,['whip_drover'],hz);
  const singer = G.singer = new Singer();
  G.story = new Story();
  const id = 'main_05_undertow';
  const quests = G.quests = new QuestSystem(MAIN_QUEST.filter(q => q.id === id));
  G.dungeon = { inside:false };
  const routes = new Routes(), hero = d.motor.pos;
  let hook = false;
  G.events.on('ui:prompt', p => { if(p.text==='Hook the Singer')hook=true; });
  try {
    quests.deserialize({ v:2, quests:[{ id, status:'active', stepId:'hook', prog:[0,0] }] });
    d.rpg.addItem('singer_hook');
    d.frame(2);
    G.events.emit('story:cue', { id:'singer_call', arg:'singers_cradle' });
    d.until(() => hook,20);
    d.tap('alt');
    d.frame(Math.ceil(.45*hz));
    d.tap('jump');
    d.until(() => singer.riding,6);
    expect(quests.currentStep(id)?.id).toBe('ride');
    const recorded = singer as unknown as { placeHead(x: number,z: number,yaw: number,deep: boolean): void; speed: number };
    recorded.placeHead(-183.50,48.549,Math.PI,false);
    recorded.speed = 8;
    const headings = new Set<string>();
    let clearance = Infinity;
    const start = G.time.now;
    d.walk(0,1);
    for(let i=0; i<45*hz && quests.currentStep(id)?.id==='ride'; i++) {
      const route = routes.tracked()!;
      expect(route.blocked).toBe(false);
      const next = route.next;
      headings.add(next.name);
      d.aim.set(next.x,hero.y+1.55,next.z);
      d.frame();
      quests.update(d.dt);
      clearance = Math.min(clearance,singer.nav.rideClear(singer.headPos.x,singer.headPos.z));
    }
    expect(quests.currentStep(id)?.id).toBe('saltcutters');
    expect(singer.riding).toBe(true);
    expect(headings.has('Turn east beyond the Razor')).toBe(true);
    expect(G.time.now-start).toBeLessThan(27);
    expect(clearance).toBeGreaterThan(12);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
  } finally {
    quests.dispose();
    singer.dispose();
    d.close();
    Object.assign(G, previous);
  }
},30_000);
