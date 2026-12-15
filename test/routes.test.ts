import { beforeAll, describe, expect, test } from 'vitest';
import { G } from '../src/core/g';
import { Routes } from '../src/worldlogic/routes';
import { routeInstruction } from '../src/ui/guidance';
import { Discovery } from '../src/worldlogic/discovery';
import { Interactables } from '../src/worldlogic/interact';
import { Npcs } from '../src/worldlogic/npcs';
import { DesertSocial } from '../src/worldlogic/social';
import { raycastWorld } from '../src/core/physics';
import { QuestGate } from '../src/worldlogic/questGate';
import { Weather } from '../src/worldlogic/weather';
import { WorldScript } from '../src/worldlogic/world';
import { GLASSFALL_LINE, GLASSFALL_PAN } from '../src/quests/content/happenings';
import { Happenings } from '../src/quests/happenings';
import { QuestSystem } from '../src/quests/questSystem';
import { NPC } from '../src/world/cast';
import { climbFoot, PULPIT_GATE } from '../src/world/climbs';
import { ERG_KEYWAY, LASTWATER_REST, POI } from '../src/world/zone';
import { RAZOR_TRAIL } from '../src/world/razorTrail';
import { waterLevel } from '../src/world/waterLevel';
import { IMRA_WRECK_APPROACH } from '../src/world/wreckOpening';
import { NPC_SCRIPTS } from '../src/quests/content/npcDialogue';
import { evalCond } from '../src/quests/runtime';
import { buildWorld } from './world';
import { Undercroft } from '../src/dungeon/dungeon';
import { UNDERCROFT_LAYOUT } from '../src/dungeon/layout';
import { SingerNav } from '../src/mounts/singerNav';
import { Story } from '../src/quests/story';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { Duel } from './duel';

beforeAll(async () => {
  await buildWorld();
}, 120_000);

const place = (x: number, z: number, y = G.terrain.heightAt(x, z)) => {
  G.motor = { pos: { x, z, y } } as typeof G.motor;
};

describe('route service', () => {
  test('keeps the people off the opening fight line and guides the courier back to Imra', () => {
    const previous = { ...G };
    const id = 'main_01_dead_air';
    const quests = G.quests = new QuestSystem(MAIN_QUEST.filter(q => q.id === id));
    G.story = new Story();
    const registry = new Interactables();
    const routes = new Routes();
    const imra = new Npcs(registry).get('imra')!;
    const social = new DesertSocial(registry, routes);
    const outrider = social.people.find(row => row.id === 'orun')!;
    const lookout = outrider.pos.clone();
    try {
      quests.deserialize({v:2, quests:[{id,status:'active',stepId:'wreck'}]});
      place(9, 210);
      for (let i = 0; i < 24; i++) social.update(.34);
      expect(imra.pos.x).toBeLessThan(3);
      expect(outrider.pos.toArray()).toEqual(lookout.toArray());
      expect(outrider.actor.path.moving).toBe(false);

      const barks = () => NPC_SCRIPTS.find(script => script.npc === 'imra')!.barks.filter(v => evalCond(v.when)).flatMap(v => v.lines);
      expect(barks()).toContain('Mind the claws.');
      expect(barks()).not.toContain('I will follow.');
      quests.deserialize({v:2, quests:[{id,status:'active',stepId:'imra'}]});
      expect(barks()).not.toContain('I will follow.');
      const prompt = registry.get('npc_imra')!;
      const pin = quests.getWaypoints().find(w => w.label === 'Speak with Imra Voss')!;
      expect(pin).toMatchObject(IMRA_WRECK_APPROACH);
      const result = routes.routeTo({...pin,name:pin.label})!;
      expect(result.blocked).toBe(false);
      const end = result.path.at(-1)!;
      const d = Math.hypot(imra.pos.x - end.x, imra.pos.z - end.z);
      expect(d).toBeGreaterThan(1.2);
      expect(d).toBeLessThan(2.8);
      expect(registry.score(prompt, end.x, end.y, end.z, (imra.pos.x-end.x)/d, (imra.pos.z-end.z)/d)).toBeGreaterThanOrEqual(0);
      for (let i = 0; i < 5; i++) social.update(.34);
      expect(outrider.actor.path.moving).toBe(true);
      expect(outrider.pos.x).toBeLessThan(0);
      quests.deserialize({v:2, quests:[{id,status:'active',stepId:'first_sight'}]});
      expect(barks()).toContain('I will follow.');
    } finally {
      quests.dispose();
      Object.assign(G, previous);
    }
  });

  test('approaches Nettle from outside the town wall', () => {
    const routes = new Routes();
    place(-4, 68);
    const view = routes.routeTo({ x: NPC.nettle.x, z: NPC.nettle.z, name: 'Old Nettle' })!;
    expect(view.final.name).toBe('Old Nettle');
    expect(view.blocked).toBe(false);
    expect(view.path.length).toBeGreaterThan(1);
    expect(view.next.z).toBeGreaterThan(33);
  });

  test('routes from the Lastwater checkpoint to the Kettle House threshold', async () => {
    const { REST_SITES } = await import('../src/worldlogic/sites');
    const { findOpenGround } = await import('../src/core/openGround');
    const bed = REST_SITES.find((p) => p.id === 'rest_lastwater')!;
    expect(bed).toMatchObject(LASTWATER_REST);
    place(-8, 14);
    const view = new Routes().routeTo({ x: bed.x, z: bed.z, near: bed.r, name: bed.prompt })!;
    const arrival = view.path.at(-1)!;
    expect(view.blocked).toBe(false);
    expect(Math.hypot(arrival.x - bed.x, arrival.z - bed.z)).toBeLessThan(bed.r!);
    expect(findOpenGround(bed.x, G.terrain.heightAt(bed.x, bed.z) + 0.25, bed.z, 0.4)).not.toBeNull();
  });

  test('the reached Kesh camp leads to a visible, ground-level conversation', () => {
    const routes = new Routes();
    const registry = new Interactables();
    const actor = new Npcs(registry).get('kesh')!;
    const {x, y, z} = actor.pos;
    expect(raycastWorld(x, 65, z, 0, -1, 0, 90).y).toBeCloseTo(y, 1);
    // The exact standing point of an earned Continue, at the south edge of the shoulder.
    place(170.35492, 87.53667, -14.14803);
    const target = {x, y, z, near: 2.65, name: 'Talk to Kesh'};
    const view = routes.routeTo(target)!;
    expect(view.blocked).toBe(false);
    expect(Math.hypot(view.next.x-x, view.next.z-z)).toBeLessThan(2.8);
    const a = {x: 171.29, z: 82.868, y: G.terrain.heightAt(171.29, 82.868)};
    expect(routes.walk(G.motor.pos, a)).toHaveLength(1);
    const dx = x - a.x, dz = z - a.z, length = Math.hypot(dx, dz);
    const prompt = registry.get('npc_kesh')!;
    expect(length > .1 && registry.score(prompt, a.x, a.y, a.z, dx/length, dz/length) >= 0).toBe(true);
  });

  test('the Pilgrim can be reached from the approach and the fire outside the Heartstone ring', () => {
    const registry = new Interactables();
    const actor = new Npcs(registry).get('pilgrim')!;
    const {x,y,z} = actor.pos;
    expect(Math.hypot(x - 62, z + 148)).toBeGreaterThan(14);
    expect(Math.hypot(x - 62.8, z + 139)).toBeLessThan(8);
    expect(raycastWorld(x,40,z,0,-1,0,65).y).toBeCloseTo(y,1);
    const route = new Routes();
    for (const [ax,az] of [[60,-129],[62.8,-139]]) {
      place(ax,az);
      const view = route.routeTo({ x,y,z, near:2.35, name:'The Listening Pilgrim' })!;
      expect(view.blocked).toBe(false);
      expect(view.path.length).toBeGreaterThan(0);
    }
    const prompt = registry.get('npc_pilgrim')!;
    const az = z + 1.9;
    expect(registry.score(prompt, x, G.terrain.heightAt(x,az), az, 0, -1)).toBeGreaterThanOrEqual(0);
  });

  test.each([
    [-143, -117, 60, undefined],
    [-175.7, -9.9, 60, undefined],
    [-164.512639, 4.590981, 30, undefined],
    [-164.512639, 4.590981, 60, undefined],
    [-128.99, -115.87, 30, -2.36],
    [-125.7, -118.4, 60, -2.37],
    [-121.9, -127.2, 60, -6.83],
  ] as const)('walks from %s, %s to the real first Caller socket at %s Hz', (x, z, hz, y) => {
    const previous = {...G};
    const d = new Duel(x, z, 7, [], hz, 22, y);
    G.story = new Story();
    const routes = G.routes = new Routes();
    const registry = G.interact = new Interactables();
    const quest = 'main_05_undertow';
    const quests = G.quests = new QuestSystem();
    quests.register(MAIN_QUEST.find(row => row.id === quest)!);
    quests.deserialize({v:2, quests:[{id:quest, status:'active', stepId:'cradle'}]});
    d.rpg.addItem('singer_caller');
    const gate = new QuestGate(), weather = new Weather();
    const world = new WorldScript(registry, gate, weather, new Discovery());
    try {
      let slide = 0, longestSlide = 0;
      for (let i=0; i<hz*42 && quests.currentStep(quest)?.id !== 'hook'; i++) {
        quests.update(d.dt);
        if (registry.useNearby('cradle_caller')) break;
        const view = routes.tracked()!;
        if (view.blocked) throw Error('Cradle route blocked at ' + d.motor.pos.toArray().join(', '));
        const next = view.next;
        d.aim.set(next.x, next.y + 1.55, next.z);
        d.walk(0, 1);
        d.frame();
        slide = d.motor.state === 'slide' ? slide + d.dt : 0;
        longestSlide = Math.max(longestSlide, slide);
      }
      expect(quests.currentStep(quest)?.id).toBe('hook');
      expect(d.rpg.hp).toBe(d.rpg.maxHp);
      expect(longestSlide).toBeLessThan(.6);
    } finally {
      world.dispose();
      gate.dispose();
      weather.dispose();
      d.close();
      Object.assign(G, previous);
    }
  }, 30000);

  test('the scout’s cord is on open ground off the evacuation lane', async () => {
    const { UZUR_SCOUT } = await import('../src/worldlogic/sites');
    const { findOpenGround } = await import('../src/core/openGround');
    const { x, z, radius } = UZUR_SCOUT;
    place(-8, 14);
    expect(new Routes().routeTo({ x, z, near: radius, name: 'Scout’s cord' })?.blocked).toBe(false);
    for (const [a, b] of [[x, z], [x + 0.9, z], [x - 0.8, z + 1], [x, z - 1]]) {
      expect(findOpenGround(a, G.terrain.heightAt(a, b) + 0.2, b, 0.3)).toMatchObject({ x: a, z: b });
    }
  });

  test('windward rider route avoids the wall and deep pool', () => {
    const routes = new Routes();
    place(-4, 68);
    const view = routes.routeTo({ x: -36, z: -14, y: 14, name: 'West lookout' })!;
    expect(view.path.length).toBeGreaterThan(1);
    expect(view.path[0]).not.toEqual(view.final);
  });

  test('keeps the watch-post uphill until reached and then guides the courier down to Brask', () => {
    const previous = { quests: G.quests, motor: G.motor, camels: G.camels };
    const id = 'main_02_lastwater';
    const quests = G.quests = new QuestSystem(MAIN_QUEST.filter(q => q.id === id));
    G.camels = null;
    const routes = new Routes();
    try {
      quests.deserialize({ v: 2, quests: [{ id, status: 'active', stepId: 'rock', prog: [1, 0] }] });
      const watch = quests.getWaypoints().find(p => p.questId === id)!;
      expect(watch.y).toBeGreaterThan(12);
      expect(watch.near).toBe(9);
      const final = { ...watch, name: watch.label, id };
      place(-34, 4);
      expect(routes.routeTo(final)?.path.map(p => p.name)).toContain('Reach the Lastwater Rock lash ledges');
      place(-29, -8.7, 13.6);
      const onRock = routes.routeTo(final)!;
      expect(onRock.blocked).toBe(false);
      expect(onRock.distance).toBeLessThan(12);
      expect(onRock.path.map(p => p.name).join(' ')).not.toContain('chute');
      const olderPin = routes.routeTo({ ...final, y: 8 })!;
      expect(olderPin.path.map(p => p.name).join(' ')).not.toContain('chute');
      place(-27.7, -9.8, 13.6);
      const lips = routes.routeTo(final)!;
      expect(lips.blocked).toBe(false);
      expect(lips.next.y).toBeGreaterThan(12);
      expect(lips.distance).toBeLessThan(6);
      place(-29, -8.7, 13.6);
      const brask = routes.routeTo({ ...NPC.brask, name: 'Speak with Brask', near: 2.65 });
      expect(brask?.path.map(p => p.name)).toContain('Take the sand chute down to Lastwater');
    } finally {
      quests.dispose();
      Object.assign(G, previous);
    }
  });

  test.each([['roost', 'kite_roost'], ['pulpit', 'spire_redwall']] as const)(
    '%s guidance advances from the marked foot through the real timber decks and rim', (id, poi) => {
      const previous = { story: G.story, camels: G.camels };
      const routes = new Routes();
      const foot = climbFoot(id);
      const destination = { ...POI[poi], y: foot.m.top };
      const stages = G.grapplePoints.list.filter(p => p.kind === 'stage' && p.src.startsWith(`${id}_`));
      const rims = G.grapplePoints.list.filter(p => p.kind === 'rim' && p.massif?.id === foot.m.id);
      G.story = new Story();
      try {
        if (id === 'pulpit') {
          place(PULPIT_GATE.x + 4, PULPIT_GATE.z + 8);
          const locked = routes.routeTo(destination)!;
          expect(locked.path.at(-1)?.name).toBe('Unlock the Pulpit gate');
          expect(locked.path.every(p => p.y < 12)).toBe(true);
          G.story.set('pulpit_gate_open');
        }
        expect(stages.length).toBeGreaterThan(1);
        place(foot.x, foot.z);
        G.camels = { riding: true };
        expect(routes.routeTo(destination)?.next.name).toBe('Dismount for the lash climb');
        G.camels = { riding: false };
        for (let i = 0; i < stages.length; i++) {
          const grip = stages[i].pos;
          const view = routes.routeTo(destination)!;
          expect(view.blocked).toBe(false);
          expect(view.next).toMatchObject({ x: grip.x, y: grip.y, z: grip.z, name: 'Lash to the next timber deck' });
          expect(view.path.at(-1)?.name).toBe(destination.name);
          place(grip.x - foot.dx * 1.7, grip.z - foot.dz * 1.7, grip.y - 0.35);
        }
        const ledge = routes.routeTo(destination)!.next;
        expect(ledge.name).toBe('Lash over the rim');
        expect(rims.some(({ pos }) => pos.x === ledge.x && pos.y === ledge.y && pos.z === ledge.z)).toBe(true);
      } finally {
        Object.assign(G, previous);
      }
    },
  );

  test('a Hidden Pool chart pin leads to reachable shore and a walking route avoids the flooded floor', () => {
    const routes = new Routes();
    place(204, -49);
    const { x, z } = POI.mirror_pool;
    const view = routes.routeTo({ x, z, name: 'Hidden Pool' })!;
    expect(view.final).toMatchObject({ x, z });
    expect(view.blocked).toBe(false);
    const shore = view.path.at(-1)!;
    expect(shore.name).toBe('Reach the shore');
    expect(waterLevel(shore.x, shore.z, G.terrain) - shore.y).toBeLessThanOrEqual(0.4);
    expect(routes.walk(G.motor.pos, { x, z })).toEqual([]);
  });

  test('finale Caller guidance from the Sink finds a reachable patch wide enough for a pass', () => {
    const previous = { singer: G.singer, dungeon: G.dungeon };
    const nav = new SingerNav();
    nav.build();
    G.singer = { nav };
    G.dungeon = { inside: false };
    try {
      const start = UNDERCROFT_LAYOUT.surface;
      place(start.x, start.z);
      const routes = new Routes();
      const call = routes.callerGround()!;
      expect(call).toBeTruthy();
      expect(G.terrain.isLooseSand(call.x, call.z)).toBe(true);
      expect(nav.sandClear(call.x, call.z)).toBeGreaterThanOrEqual(7);
      expect(routes.walk(G.motor.pos, call).length).toBeGreaterThan(0);
      expect(routes.routeTo(call)?.blocked).toBe(false);
    } finally {
      Object.assign(G, previous);
    }
  });

  test('routes from the Hall through the correct door and gallery to the Stair', () => {
    const routes = new Routes();
    place(62, 108, -38);
    G.dungeon = { doorOpen: () => true };
    const view = routes.routeTo({ x: 58, z: 134, y: -54, name: 'Echoing Stair' })!;
    expect(view.final.floor).toBe('stair');
    expect(view.path.map((p) => p.name)).toContain('Hall door');
    expect(view.path.map((p) => p.name)).toContain('Head down the Echoing Stair');
    G.dungeon = { doorOpen: (d: string) => d !== 'door1' };
    const blocked = routes.routeTo({ x: 58, z: 134, y: -54, name: 'Echoing Stair' })!;
    expect(blocked.blocked).toBe(true);
    expect(blocked.path.at(-1)?.name).toBe('Hall door');
  });

  test('keeps a forward door or ramp target after walking past the previous stone turn', () => {
    const previous = G.dungeon;
    G.dungeon = { inside: true, doorOpen: () => true };
    try {
      const routes = new Routes();
      const floor = { x: 58, y: -54, z: 134, name: 'Echoing Stair' };
      for (const [x, z] of [[74, 119.7], [76, 122.3], [77.2, 123.7]]) {
        place(x, z, -38);
        const view = routes.routeTo(floor)!;
        expect(view.blocked).toBe(false);
        expect(view.next.name).toBe('Hall door');
        expect(view.path.some(p => p.name === 'East side of the Hall')).toBe(false);
      }
      place(84, 130, -38);
      expect(routes.routeTo(floor)?.next.name).toBe('Echoing Stair gallery');
      place(78, 141.3, -38);
      expect(routes.routeTo(floor)?.next.name).toBe('Head down the Echoing Stair');
      place(64, 144, -46);
      expect(routes.routeTo(floor)?.next.name).toBe('Echoing Stair floor');
      const choir = { x: 68, y: -68, z: 154, name: 'The Choir Loft' };
      place(44.72, 146.29, -54);
      expect(routes.routeTo(choir)?.next.name).toBe('Head down to the Choir Loft');
      // Within 1.7 m of the lip and already aligned inside the 4 m ramp approach.
      place(47.04, 147.79, -54);
      expect(routes.routeTo(choir)?.next).toMatchObject({ name: 'Choir Loft floor', x: 70, y: -68, z: 149 });
      place(74, 156, -68);
      const court = { x: 64, y: -86, z: 166, name: 'The Cantor' };
      expect(routes.routeTo(court)?.next.name).toBe('Choir balcony');
      for (const [x,z,y] of [[88.89,163.40,-69.26],[88.81,165.49,-71.14],[89,168,-73.4]]) {
        place(x,z,y);
        const view = routes.routeTo(court)!;
        expect(view.blocked).toBe(false);
        expect(view.next).toMatchObject({ name: 'Stair turn', x: 89, z: 172, y: -77 });
      }
    } finally {
      G.dungeon = previous;
    }
  });

  test('surface guidance reaches the real Sink prompt and uses a reached Cantor landing after Continue', () => {
    const previous = { story: G.story, dungeon: G.dungeon, interact: G.interact, camels: G.camels };
    const story = G.story = new Story(), dungeon = G.dungeon = new Undercroft();
    const interact = G.interact = new Interactables();
    const gate = new QuestGate(), weather = new Weather();
    const world = new WorldScript(interact, gate, weather, new Discovery());
    G.camels = null;
    try {
      const routes = new Routes();
      const hall = { x: 64, y: -38, z: 106, name: 'Descend the stair' };
      const entry = interact.get('sink_descend')!;
      place(59, 77);
      expect(routes.routeTo(hall)?.blocked).toBe(true);
      story.set('sink_open');
      const view = routes.routeTo(hall)!;
      const approach = view.path.filter(p => p.floor === 'surface').at(-1)!;
      expect(view.blocked).toBe(false);
      const angle = Math.atan2(entry.z - approach.z, entry.x - approach.x);
      expect(interact.score(entry, approach.x, approach.y, approach.z, Math.cos(angle), Math.sin(angle))).toBeGreaterThanOrEqual(0);
      place(approach.x, approach.z, approach.y);
      expect(routes.routeTo(hall)?.next.name).toBe(entry.prompt);
      G.camels = { riding: true };
      expect(routes.routeTo(hall)?.next.name).toBe('Dismount to enter the Sink');
      G.camels = null;

      Object.assign(dungeon.state.doors, { door1: true, door2: true, door3: true });
      dungeon.state.cantorPhase = 2;
      const resume = interact.get('sink_resume')!;
      place(resume.x, resume.z, resume.gy);
      const fight = routes.routeTo({ x: 64, y: -86, z: 166, name: 'The Cantor' })!;
      expect(fight.next).toMatchObject({ x: resume.x, y: resume.gy, z: resume.z, near: resume.radius, name: resume.prompt });
      expect(fight.path.some(p => p.floor === 'cantor' && p.y === -77)).toBe(true);
      expect(fight.path.some(p => p.name === 'Hall door')).toBe(false);
      expect(routes.routeTo(hall)?.next.name).toBe(entry.prompt);
    } finally {
      world.dispose();
      gate.dispose();
      weather.dispose();
      Object.assign(G, previous);
    }
  });

  test('a reached escape Continue returns to the supply room and wakes the Sleeper only on leaving it', () => {
    const previous = {...G};
    const d = new Duel(57.7, 73.1, 15, [], 60);
    const story = G.story = new Story(), dungeon = G.dungeon = new Undercroft();
    const routes = G.routes = new Routes(), interact = G.interact = new Interactables();
    const gate = new QuestGate(), weather = new Weather();
    const world = new WorldScript(interact, gate, weather, new Discovery());
    const id = 'main_09_mountain_walks';
    const quests = G.quests = new QuestSystem(MAIN_QUEST.filter(q => q.id === id));
    const beats: string[] = [];
    G.events.on('story:cue', e => { if (e.id === 'sleeper_wakes') beats.push(e.id); });
    try {
      (dungeon as unknown as { registerInteracts(): void }).registerInteracts();
      dungeon.state.cantorDead = true;
      story.set('sink_open');
      story.set('truth_known');
      d.rpg.addItem('signal_heart');
      quests.deserialize({ v:2, quests:[{ id, status:'active', stepId:'climb_out', prog:[0] }] });
      quests.update(1);
      expect(quests.currentStep(id)?.id).toBe('climb_out');
      expect(story.has('sleeper_awake')).toBe(false);
      expect(beats).toEqual([]);
      const route = routes.tracked()!;
      expect(route.blocked).toBe(false);
      expect(route.path.some(p => /reached Undercroft landing/i.test(p.name))).toBe(true);
      const pin = quests.getWaypoints().find(p => p.questId === id)!;
      expect(routeInstruction(pin,route)).toBe('Return to the Sink');
      const { x, y, z } = UNDERCROFT_LAYOUT.points.exit_shortcut;
      expect(route.final).toMatchObject({ x, y, z, floor:'cantor' });
      const resumed = interact.get('sink_resume')!;
      d.motor.teleport(resumed.x,resumed.gy,resumed.z,0);
      expect(routeInstruction(pin,routes.tracked()!)).toBe(resumed.prompt);
      expect(interact.useNearby('sink_resume')).toBe(true);
      d.beforeActors = dt => { dungeon.update(dt); quests.update(dt); };
      d.frame(90);
      expect(dungeon.room?.id).toBe('supply');
      expect(routeInstruction(pin,routes.tracked()!)).toBeUndefined();
      expect(d.motor.pos.y).toBeCloseTo(-86, 1);
      expect(story.has('sleeper_awake')).toBe(false);
      const rope = interact.get('uc_shortcut')!;
      d.aim.set(rope.x,rope.gy + 1.55,rope.z);
      d.walk(0,1);
      d.until(() => interact.alternatives().some(p => p.id === rope.id), 4);
      d.walk(0,0);
      expect(interact.useNearby(rope.id)).toBe(true);
      expect(quests.currentStep(id)?.id).toBe('climb_out');
      d.until(() => !dungeon.inside, 2);
      const surface = dungeon.surface();
      expect(d.motor.pos.x).toBeCloseTo(surface.x, 1);
      expect(d.motor.pos.z).toBeCloseTo(surface.z, 1);
      expect(quests.currentStep(id)?.id).toBe('it_walks');
      expect(story.has('sleeper_awake')).toBe(true);
      expect(beats).toEqual(['sleeper_wakes']);
    } finally {
      quests.dispose();
      world.dispose();
      gate.dispose();
      weather.dispose();
      dungeon.dispose();
      d.close();
      Object.assign(G, previous);
    }
  }, 30_000);

  test('the seven Glassfall strikes connect on real salt and leave a walkable way between the circles', () => {
    const previous = { happenings: G.happenings, quests: G.quests, interact: G.interact, dialog: G.dialog, dungeon: G.dungeon };
    const quests = G.quests = new QuestSystem(), happenings = G.happenings = new Happenings(quests);
    const interact = G.interact = new Interactables(), gate = new QuestGate(), weather = new Weather();
    const world = new WorldScript(interact, gate, weather, new Discovery());
    G.dialog = G.dungeon = null;
    try {
      place(GLASSFALL_PAN.x, GLASSFALL_PAN.z);
      expect(happenings.trigger('glassfall', GLASSFALL_PAN)).toBe(true);
      expect(world.glassSeeds).toHaveLength(GLASSFALL_LINE.length);
      const routes = new Routes();
      for (let i = 0; i < world.glassSeeds.length; i++) {
        const s = world.glassSeeds[i], last = world.glassSeeds[i - 1] ?? GLASSFALL_PAN;
        expect(G.terrain.surfaceAt(s.x, s.z)).toBe('salt');
        expect(routes.walk({ ...last, y: G.terrain.heightAt(last.x, last.z) }, s).length).toBeGreaterThan(0);
        if (i > 0) expect(Math.hypot(last.x - s.x, last.z - s.z)).toBeGreaterThan(5.5);
      }
    } finally {
      world.dispose();
      gate.dispose();
      weather.dispose();
      happenings.dispose();
      quests.dispose();
      Object.assign(G, previous);
    }
  });

  test('Patience can use the west gate both ways and leaves on the walkable side of the Razor', () => {
    const routes = new Routes();
    const ground = (x: number, z: number) => ({ x, y: G.terrain.heightAt(x, z), z });
    const yard = ground(21.4, 4), plaza = ground(17.2, 4);
    expect(routes.walk(yard, plaza, true)).toHaveLength(1);
    expect(routes.walk(plaza, yard, true)).toHaveLength(1);
    G.camels = { riding: true };
    place(24.86, 7.45, G.terrain.heightAt(24.86, 7.45) + 2.0);
    const crest = { ...POI.razor_crest, name: 'The Razor’s Edge' };
    const route = routes.routeTo(crest)!;
    expect(route.blocked).toBe(false);
    expect(route.next).toMatchObject({ x: 21.5, z: 4, name: 'Line up with Hask’s gate' });
    expect(route.path.map((p) => p.name)).toContain('Ride to the windward shoulder');
    expect(route.path.map((p) => p.name)).toContain('Climb the windward shoulder');
    expect(route.final).toMatchObject({ floor: 'surface', name: crest.name });
    place(...RAZOR_TRAIL[0]);
    expect(routes.routeTo(crest)?.next.name).toBe('Dismount and climb the windward shoulder');
    place(-152.4, 75.4);
    const erg = { x: POI.spire_erg.x, z: POI.spire_erg.z, near: 40, name: 'Erg Spire' };
    expect(routes.routeTo(erg)?.next.name).toBe('Dismount and climb the windward shoulder');
    expect(routes.routeTo(crest)?.next.name).toBe('Dismount and climb the windward shoulder');
    place(-150.1,75.75);
    expect(routes.routeTo(crest)?.next.name).not.toMatch(/Dismount/);
    G.camels = { riding: false };
    expect(routes.routeTo(crest)?.next.name).not.toMatch(/Dismount/);
    expect(routes.routeTo(crest)?.next).toMatchObject({x:-149,z:70,name:'Circle the loose toe of the Razor'});
    for (let i = 1; i < RAZOR_TRAIL.length; i++) {
      const [ax, az] = RAZOR_TRAIL[i - 1], [bx, bz] = RAZOR_TRAIL[i];
      const n = Math.ceil(Math.hypot(ax - bx, az - bz));
      for (let j = 0; j <= n; j++) {
        const x = ax + (bx - ax) * j / n, z = az + (bz - az) * j / n;
        expect([x, z, G.terrain.isLooseSand(x, z)]).toEqual([x, z, false]);
        expect(G.terrain.slopeAt(x, z)).toBeLessThan(50 * Math.PI / 180);
      }
    }
    expect(G.terrain.isLooseSand(-168, 134)).toBe(true);
    place(-152.9, 76.5);
    expect(routes.routeTo(crest)?.next).toMatchObject({ x: -152, z: 78 });
    for (const [x, z] of [[-152.9, 76.5], [-151.3, 77], [-150.4, 80]]) {
      expect(G.terrain.isLooseSand(x, z)).toBe(false);
    }
    G.camels = null;
  });

  test('an Erg approach keeps the spire centre on the chart and routes to its usable radius', () => {
    const routes = new Routes();
    place(-120.4, 117.9);
    const spire = POI.spire_erg;
    const view = routes.routeTo({ x: spire.x, z: spire.z, name: 'Reach the Erg Spire', near: 40 })!;
    const arrival = view.path.at(-1)!;
    expect(view.blocked).toBe(false);
    expect(view.final).toMatchObject({ x: spire.x, z: spire.z });
    expect(Math.hypot(arrival.x - spire.x, arrival.z - spire.z)).toBeLessThan(40);
    expect(Math.hypot(arrival.x - spire.x, arrival.z - spire.z)).toBeGreaterThan(6);
  });

  test('the Threadneedle runout avoids unwalkable loose slopes on the way to Erg', () => {
    const routes = new Routes();
    place(-128, 116);
    const { x, z } = POI.spire_erg;
    const view = routes.routeTo({ x, z, name: 'Erg Spire', near: 40 })!;
    expect(view.blocked).toBe(false);
    expect(view.next).toMatchObject({ x: -126, z: 125 });
    const contour = [{ x: -128, z: 116 }, ...view.path.filter((v) => v.name.includes('shallow runout'))];
    expect(contour).toHaveLength(7);
    for (let i = 1; i < contour.length; i++) {
      const a = contour[i - 1], b = contour[i];
      const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
      for (let j = 0; j <= count; j++) {
        const t = j / count, px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t;
        expect(G.terrain.slopeAt(px, pz)).toBeLessThan(34 * Math.PI / 180);
      }
    }
    place(-146.3, 137.4);
    expect(routes.routeTo({ x, z, name: 'Erg Spire', near: 40 })?.next).toMatchObject({ x: -130.7, z: 141.9 });
    place(-131.9, 112.67, 23.26);
    const landing = routes.routeTo({ x, z, name: 'Erg Spire', near: 40 })!;
    expect(landing.blocked).toBe(false);
    expect(landing.next).toMatchObject({ x: -128, z: 116 });
    place(-117.95,103.1);
    const overshoot = routes.routeTo({ x, z, name: 'Erg Spire', near: 40 })!;
    expect(overshoot.blocked).toBe(false);
    expect(overshoot.path.some(turn => turn.id === 'threadneedle_traverse')).toBe(true);
    expect(overshoot.next.x).toBeGreaterThan(-118);
    for (const [sx, sy, sz] of [[-159.46, 39.33, 129.55], [-147.6, 32, 124]]) {
      place(sx, sz, sy);
      expect(routes.routeTo({ ...ERG_KEYWAY.pry, name: 'Erg keyway', near: 3.65 })?.next)
        .toMatchObject({ x: -128, z: 116, name: 'Slide off toward Threadneedle’s runout' });
    }
  });

  test('a return from the south gate toward Erg does not pin the gate underfoot', () => {
    const routes = new Routes();
    const x = -0.63, z = 62.07, spire = POI.spire_erg;
    place(x, z);
    const view = routes.routeTo({ x: spire.x, z: spire.z, name: 'Erg guards', near: 18 })!;
    expect(Math.hypot(view.next.x - x, view.next.z - z)).toBeGreaterThan(5);
    expect(Math.hypot(view.next.x - spire.x, view.next.z - spire.z)).toBeLessThan(Math.hypot(x - spire.x, z - spire.z));
  });

  test('the two retry routes to Erg reconnect to the proven windward trail', () => {
    const routes = new Routes();
    const spire = POI.spire_erg;
    const goal = { x: spire.x, z: spire.z, name: 'Erg guards', near: 18 };
    for (const [x, z] of [[6, 226], [-31.6, 163.4], [-0.63, 62.07]]) {
      place(x, z);
      const view = routes.routeTo(goal)!;
      expect(view.final).toMatchObject(goal);
      expect(view.blocked).toBe(false);
      expect(view.path.some((v) => v.name === 'Climb the windward shoulder')).toBe(true);
      expect(Math.hypot(view.path.at(-1)!.x - goal.x, view.path.at(-1)!.z - goal.z)).toBeLessThan(18);
    }
  });

  test('a toll diverts the Red Road until the acting crew leaves', () => {
    const routes = new Routes();
    const p = { x: 62, y: G.terrain.heightAt(62, 14), z: 14 }, goal = { x: 103, z: 15 };
    const site = { x: 82, z: 15 };
    const before = routes.walk(p, goal);
    G.happenings = { active: { site }, roadBlocked: (road: string) => road === 'east' };
    const during = routes.walk(p, goal);
    expect(during.length).toBeGreaterThan(before.length);
    expect(during.some((q) => Math.abs(q.z - site.z) > 8.4)).toBe(true);
    G.happenings = null;
    expect(routes.walk(p, goal)).toEqual(before);
  });

  test('the chamber route turns around a metronome pillar on the same floor', () => {
    const routes = new Routes();
    const floor = -86;
    G.dungeon = { inside: true };
    place(46, 156, floor);
    const view = routes.routeTo({ x: 55, y: floor, z: 156, name: 'Far side of the pillar' })!;
    expect(view.blocked).toBe(false);
    expect(view.path.length).toBeGreaterThan(1);
    expect(view.path.slice(0, -1).some((v) => Math.abs(v.z - 156) > 1.3)).toBe(true);
    expect(view.path.every((v) => v.floor === 'cantor')).toBe(true);
  });

  test('next turn faces the Signal Heart once the raised pedestal is in actual interaction reach', () => {
    const previous = G.dungeon;
    G.dungeon = { inside: true };
    try {
      place(63.3, 171.8, -86);
      const heart = { x: 64, y: -86, z: 170, near: 2.6, name: 'Take the Signal Heart' };
      const view = new Routes().routeTo(heart)!;
      expect(view.blocked).toBe(false);
      expect(view.next).toMatchObject(heart);
    } finally {
      G.dungeon = previous;
    }
  });
});

test('the watch-post has a supported gentle-enough descent and a path to Brask', async () => {
  const { watchChuteSpine } = await import('../src/world/dressing/watchChute');
  const { groundBelow, findOpenGround } = await import('../src/core/openGround');
  place(-27.8, -11.6, 13.7);
  const r = new Routes().routeTo({ x: NPC.brask.x, z: NPC.brask.z, name: 'Brask' })!;
  expect(r.blocked).toBe(false);
  expect(r.next.name).toMatch(/chute/i);
  expect(r.path.at(-1)?.name).toBe('Brask');
  const spine = watchChuteSpine();
  for (const p of spine) {
    const solid = groundBelow(p.x, p.y + 1, p.z, 1.5);
    expect([p, solid?.y]).toEqual([p, expect.any(Number)]);
    expect(Math.abs(p.y - solid!.y)).toBeLessThan(0.32);
    expect(solid!.ny).toBeGreaterThan(0.64);
  }
  const end = spine.at(-1)!;
  expect(findOpenGround(end.x, end.y + 0.3, end.z, 2)).not.toBeNull();
});

test('the whole sand run stays open between the weathered sandstone shoulders', async () => {
  const { watchChuteSpine } = await import('../src/world/dressing/watchChute');
  const { groundBelow } = await import('../src/core/openGround');
  const rock = G.scene.getObjectByName('lastwater-sand-chute:rocks') as import('three').Mesh;
  const pos = rock.geometry.getAttribute('position'), dust = rock.geometry.getAttribute('aDust');
  const hollows = rock.geometry.getAttribute('aHollow');
  expect(dust.count).toBe(pos.count);
  expect(hollows.count).toBe(pos.count);
  const path = watchChuteSpine();
  for (let j = 0; j < path.length-1; j++) {
    const a = path[j], b = path[j+1];
    const length = Math.hypot(b.x-a.x,b.z-a.z);
    for (let step=0; step<8; step++) for (const offset of [-.88,0,.88]) {
      const x=a.x+(b.x-a.x)*step/8+offset*(b.z-a.z)/length;
      const z=a.z+(b.z-a.z)*step/8-offset*(b.x-a.x)/length;
      const y=a.y+(b.y-a.y)*step/8;
      const hit=groundBelow(x,y+1.6,z,2.2);
      expect(hit, 'blocked ascent at '+[x,z]).toBeTruthy();
      const key = `span ${j}, sample ${step}, offset ${offset} m at (${x.toFixed(2)}, ${z.toFixed(2)})`;
      expect.soft(Math.abs(hit!.y-y),key).toBeLessThan(.44);
      expect.soft(hit!.ny,key).toBeGreaterThan(.61);
      if (step>0 && offset===0) expect.soft(raycastWorld(x,y+1.6,z,0,-1,0,2.2).surface,key).toBe('sand');
    }
  }
});

test('an Undercroft return uses reached stone and preserves the Cantor’s unfinished movement', async () => {
  const { findOpenGround } = await import('../src/core/openGround');
  const dungeon = new Undercroft();
  G.story = new Story();
  G.story.set('sink_open');
  dungeon.state.visited.hall = true;
  expect(dungeon.resumePoint()).toBeNull();
  dungeon.state.cleared.hall = true;
  expect(dungeon.resumePoint()?.y).toBe(-38);
  dungeon.state.cantorPhase = 2;
  const landing = dungeon.resumePoint()!;
  expect(landing.y).toBe(-77);
  const safe = findOpenGround(landing.x, landing.y + 0.25, landing.z, 0.3)!;
  expect(safe).toMatchObject({ x: landing.x, z: landing.z });
  expect(safe.y).toBeCloseTo(landing.y + 0.02, 3);
});
