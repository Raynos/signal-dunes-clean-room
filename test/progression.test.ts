import * as THREE from 'three';
import { beforeEach, expect, test, vi } from 'vitest';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { Story } from '../src/quests/story';
import { QuestSystem } from '../src/quests/questSystem';
import { Rpg } from '../src/rpg/rpg';
import { Bounties } from '../src/quests/bounties';
import { Collectibles } from '../src/quests/collectibles';
import { SIDE_QUESTS } from '../src/quests/content/sideQuests';
import { Journey } from '../src/quests/journey';
import { ITEMS } from '../src/rpg/items';
import { RECIPES } from '../src/rpg/crafting';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { Discovery } from '../src/worldlogic/discovery';
import { Interactables } from '../src/worldlogic/interact';
import { QuestGate } from '../src/worldlogic/questGate';
import { TARGETS } from '../src/worldlogic/sites';
import { Targets } from '../src/worldlogic/targets';
import { Weather } from '../src/worldlogic/weather';
import { WorldScript } from '../src/worldlogic/world';

beforeEach(() => {
  G.events = new Events();
  G.story = new Story();
  G.rpg = new Rpg();
  G.quests = new QuestSystem();
  G.motor = { pos: new THREE.Vector3(20, 0, 4), speed: 0 } as typeof G.motor;
  G.camels = null;
});

test('workshop recipes resolve to registered materials and charge only on a committed craft', () => {
  for (const recipe of RECIPES) {
    expect(ITEMS[recipe.item]).toBeDefined();
    for (const [id] of recipe.materials) expect(ITEMS[id]).toBeDefined();
  }
  const r: Rpg = G.rpg;
  r.grantXp(1800);
  r.addGold(80);
  r.addItem('jackal_fang', 2);
  r.addItem('skitter_plate', 3);
  const wallet = r.gold;
  expect(r.crafting.craft('brask', 'bone_shaft')).toBe(true);
  expect(r.hasItem('spear_bonetip')).toBe(true);
  expect(r.countItem('jackal_fang')).toBe(0);
  expect(r.countItem('skitter_plate')).toBe(0);
  expect(r.gold).toBe(wallet - 30);
  expect(r.crafting.craft('brask', 'bone_shaft')).toBe(false);
  expect(r.gold).toBe(wallet - 30);
});

test('earned gear still equips or waits for pickup with all forty slots full', () => {
  const r: Rpg = G.rpg;
  r.grantXp(90_000);
  const uniqueItems = Object.values(ITEMS).filter((i) => !i.key && i.stack === 1 && !['whip_drover', 'scimitar_longsignal'].includes(i.id));
  for (const d of uniqueItems) r.inventory.add(d.id, 1);
  expect(r.inventory.freeSlots).toBe(0);
  expect(r.rewardItem('whip_drover')).toBe(true);
  expect(r.equipped.whip).toBe('whip_drover');
  expect(r.rewardItem('scimitar_longsignal')).toBe(true);
  expect(r.rewardDeliveries().map((d) => d.id)).toContain('scimitar_longsignal');
  expect(r.shops.sellValue('scimitar_longsignal')).toBe(0);
  r.inventory.remove(r.inventory.bag[0].id, r.inventory.bag[0].count);
  expect(r.claimDelivery('scimitar_longsignal')).toBe(true);
  expect(r.hasItem('scimitar_longsignal')).toBe(true);
});

test('material proof is consumed once and completed repeats cannot print marks', () => {
  G.rpg.grantXp(80_000);
  const b = new Bounties(G.quests, () => 0);
  b.offers = ['r_feathers'];
  G.rpg.addItem('kite_feather', 6);
  expect(b.accept('r_feathers')).toBe(true);
  G.rpg.removeItem('kite_feather', 1);
  expect(b.turnIn('r_feathers')).toBe(false);
  G.rpg.addItem('kite_feather', 1);
  const before = G.rpg.gold;
  expect(b.turnIn('r_feathers')).toBe(true);
  expect(G.rpg.gold).toBeGreaterThan(before);
  expect(G.rpg.countItem('kite_feather')).toBe(0);
  b.offers = ['r_feathers'];
  expect(b.list().find((v) => v.id === 'r_feathers')?.gold).toBe(0);
  G.rpg.addItem('kite_feather', 6);
  expect(b.accept('r_feathers')).toBe(true);
  const first = G.rpg.gold;
  expect(b.turnIn('r_feathers')).toBe(true);
  expect(G.rpg.gold).toBe(first);
  expect(G.rpg.countItem('kite_feather')).toBe(0);
});

test('race checks the start circle, waits for movement and sends a failure to the pen', () => {
  G.quests.register(SIDE_QUESTS);
  const j = new Journey();
  const q: QuestSystem = G.quests;
  q.start('side_dry_run', { force: true });
  G.motor.pos.set(1, 0, 200);
  G.events.emit('mount:on', { kind: 'camel', id: 3 });
  expect(q.currentStep('side_dry_run')?.id).toBe('mount');
  G.motor.pos.set(20, 0, 4);
  q.update(0.3);
  expect(q.currentStep('side_dry_run')?.id).toBe('run');
  q.update(104);
  expect(q.currentStep('side_dry_run')?.id).toBe('run');
  (G.motor as unknown as { speed: number }).speed = 4;
  G.motor.pos.set(40, 0, 20);
  q.update(104);
  expect(q.currentStep('side_dry_run')?.id).toBe('mount');
  const restartRace = vi.fn(() => true);
  G.camels = { restartRace };
  expect(j.retryRace()).toBe(true);
  expect(restartRace).toHaveBeenCalledOnce();
  expect(G.story.has('dry_run_retry')).toBe(false);
});

test('the collectible set keeps all counts and the Pulpit records a path to the Hidden Pool', () => {
  const c = new Collectibles();
  expect(Object.values(c.counts()).map((p) => p.total)).toEqual([40, 12, 8, 20]);
  c.collect('vista_pulpit');
  expect(c.vistaRoutes()[0].name).toBe('The Hidden Pool');
  c.collect('tablet_03');
  expect(c.voices().map((n) => n.learned)).toEqual([true, false, false, false, false]);
});

test('a saved practice score keeps its post out of play and counts the other two once', () => {
  const quest = 'main_02_lastwater';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'practice', status: 'active' }] });
  G.events.emit('world:interact', { id: 'practice_target_1', kind: 'target' });
  const save = G.quests.serialize();
  G.quests.deserialize(save);
  const targets = new Targets(TARGETS);
  targets.update(0.3);
  expect(targets.list.filter((t) => t.up && !t.def.fly).map((t) => t.def.id)).toEqual(['post_2', 'post_3']);
  G.events.emit('world:interact', { id: 'practice_target_1', kind: 'target' });
  G.events.emit('world:interact', { id: 'practice_target_2', kind: 'target' });
  expect(G.quests.objectiveDone(quest, 0)).toBe(false);
  G.events.emit('world:interact', { id: 'practice_target_3', kind: 'target' });
  expect(G.quests.objectiveDone(quest, 0)).toBe(true);
});

test('Glass waits at the key, saves the chosen conductor, and strikes that end after a reload', () => {
  const quest = 'main_06_third_voice';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'strike', status: 'active' }] });
  G.rpg.addItem('voice_key_glass', 1);
  const interact = G.interact = new Interactables();
  const gate = new QuestGate();
  const weather = new Weather();
  const strike = vi.spyOn(weather, 'strike').mockImplementation(() => {});
  const world = new WorldScript(interact, gate, weather, new Discovery());
  expect(interact.use('ground_east_conductor')).toBe(false);
  expect(interact.use('spire_glass')).toBe(true);
  world.update(3);
  expect(strike).not.toHaveBeenCalled();
  const handle = interact.get('ground_east_conductor')!;
  expect(interact.use(handle)).toBe(true);
  expect(interact.use('ground_west_conductor')).toBe(false);
  expect(G.story.get('glass_grounded_via')).toBe(2);
  world.dispose();
  const restored = new WorldScript(interact, gate, weather, new Discovery());
  restored.update(1);
  expect(restored.conduction.from.x).toBe(handle.x);
  expect(strike).not.toHaveBeenCalled();
  restored.update(1.5);
  expect(strike).toHaveBeenCalledExactlyOnceWith(handle.x, handle.z, true);
  expect(G.quests.status(quest)).toBe('done');
  restored.dispose();
  gate.dispose();
});
