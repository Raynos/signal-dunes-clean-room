import { beforeEach, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Events } from '../src/core/events';
import { G } from '../src/core/g';
import { QuestSystem } from '../src/quests/questSystem';
import { Story } from '../src/quests/story';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { SIDE_QUESTS } from '../src/quests/content/sideQuests';
import { Rpg } from '../src/rpg/rpg';
import { chartDistance, primaryPin, routeInstruction, routeTo } from '../src/ui/guidance';
import { QuestGate } from '../src/worldlogic/questGate';
import { Interactables } from '../src/worldlogic/interact';
import { QUEST_SITES, TARGETS } from '../src/worldlogic/sites';
import { Targets } from '../src/worldlogic/targets';
import { Routes } from '../src/worldlogic/routes';

const main = 'main_02_lastwater', braid = 'side_gut_and_glass', marks = 'side_proving';
let q: QuestSystem;
const current = () => primaryPin(q.getWaypoints(), q.focusId);
const use = (id: string) => G.events.emit('world:interact', {id, kind: 'quest'});
beforeEach(() => {
  G.events = new Events();
  G.story = new Story();
  G.rpg = new Rpg();
  G.motor = { pos: new Vector3(20, 1, 4), speed: 0 } as typeof G.motor;
  G.routes = new Routes();
  G.interact = new Interactables();
  q = G.quests = new QuestSystem();
  q.register([...MAIN_QUEST,...SIDE_QUESTS]);
  q.deserialize({v:2, quests:[{id:main, status:'active', stepId:'practice'}]});
});

it('keeps the chosen side journey through Continue and unrelated jobs, then resumes the chapter', () => {
  expect(q.start(braid, {force:true})).toBe(true);
  expect(current()?.questId).toBe(main);
  expect(q.follow(braid)).toBe(true);
  for (const def of SIDE_QUESTS.filter(d => d.id !== braid).slice(0, 4)) q.start(def.id, {force:true});
  expect(current()?.questId).toBe(braid);
  q.deserialize(q.serialize());
  expect(current()?.questId).toBe(braid);
  const chart = { x:4, z:0, kind:'side' as const, questId:'chart', label:'Map pin' };
  expect(primaryPin(q.getWaypoints(), q.focusId, chart)).toBe(chart);
  expect(q.follow(main)).toBe(true);
  expect(current()?.questId).toBe(main);
  q.follow(braid);
  q.abandon(braid);
  expect(q.follow(braid)).toBe(false);
  expect(current()?.questId).toBe(main);
});

it('leads to uncut strands, retains each cut on load, then switches to both Nettle hand-ins', () => {
  const gate = new QuestGate();
  const strands = QUEST_SITES.filter(s => s.id.startsWith('gut_strand_'));
  for (const s of strands) G.interact.add({...s, radius: s.r ?? 2.4});
  q.start(braid,{force:true});
  q.follow(braid);
  G.motor.pos.set(-156,0,-154);
  const first = strands[0];
  expect(current()).toMatchObject({x:first.x,z:first.z});
  use(first.id);
  const save = q.serialize();
  use(strands[1].id);
  q.deserialize(save);
  gate.invalidate();
  expect(gate.wants(first.id)).toBe(false);
  expect(gate.wants(strands[1].id)).toBe(true);
  expect(current()).not.toMatchObject({x:first.x,z:first.z});
  use(first.id);
  use(strands[1].id);
  expect(q.objectiveDone(braid,0)).toBe(false);
  use(strands[2].id);
  expect(gate.wants(strands[3].id)).toBe(false);
  G.rpg.addItem('kite_sinew',4);
  G.rpg.addItem('strider_horn',2);
  expect(q.completeTalk(braid,3)).toBe(true);
  expect(G.rpg.countItem('whip_ninebraid')).toBe(1);
  expect(q.focusId).toBe(braid);
  G.rpg.addItem('storm_filament');
  expect(q.completeTalk(braid,1)).toBe(true);
  expect(G.story.get('nettle_tier')).toBe(3);
  expect(current()?.questId).toBe(main);
  gate.dispose();
});

it('returns to the lookout after a fall and never routes down to an already scored mark', () => {
  q.deserialize({quests:[{id:marks,status:'active',stepId:'marks'}]});
  q.follow(marks);
  expect(current()).toMatchObject({x:56,z:-66,y:44});
  G.motor.pos.set(56,44,-66);
  const pin = current()!;
  const route = routeTo(pin)!;
  expect(route.next).toMatchObject({x:92,z:-96,sightline:true});
  expect(routeInstruction(pin,route)).toBe('Hit the near mark');
  expect(chartDistance(route)).toContain('from the lookout');
  expect(G.routes.tracked()).toEqual(route);
  use('proving_mark_1');
  q.deserialize(q.serialize());
  const targets = new Targets(TARGETS);
  targets.update(.3);
  expect(targets.list.filter(t => t.up).map(t => t.def.id)).toEqual(['mark_2','mark_3']);
  expect(current()?.label).toBe('Hit the far mark');
  G.motor.pos.y = 4;
  expect(current()?.label).toContain('Farseer');
  G.motor.pos.y = 44;
  use('proving_mark_2');
  use('proving_mark_3');
  expect(q.currentStep(marks)?.id).toBe('teeth');
  expect(current()).toBeUndefined();
  const old = G.spawner;
  try {
    const points = ['skitter', 'jackal', 'strider'].map((enemy,i) =>
      ({def: {enemy, x:60+i*10, z:-66, r:5}, remaining:1}));
    G.spawner = {points};
    expect(current()).toMatchObject({x:70, z:-66, near:8});
    points[1].remaining = 0;
    expect(current()).toMatchObject({x:80, z:-66, near:8});
  } finally { G.spawner = old; }
});
