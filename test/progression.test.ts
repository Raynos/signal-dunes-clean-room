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
import { runAction } from '../src/quests/runtime';
import { SIGNAL_BURST, signalBurst } from '../src/rpg/moves';
import { GLASS_CONDUCTOR_TIP } from '../src/world/spireAccess';
import { POI, SPIRE_IDS } from '../src/world/zone';
import { Discovery } from '../src/worldlogic/discovery';
import { Dialogue } from '../src/quests/dialogue';
import { Interactables } from '../src/worldlogic/interact';
import { QuestGate } from '../src/worldlogic/questGate';
import { ERG_REST, TARGETS, UZUR_SCOUT } from '../src/worldlogic/sites';
import { Targets } from '../src/worldlogic/targets';
import { Weather } from '../src/worldlogic/weather';
import { WorldScript } from '../src/worldlogic/world';
import { Singer } from '../src/mounts/singer';

beforeEach(() => {
  G.events = new Events();
  G.story = new Story();
  G.rpg = new Rpg();
  G.quests = new QuestSystem();
  G.motor = { pos: new THREE.Vector3(20, 0, 4), speed: 0 } as typeof G.motor;
  G.camels = null;
  G.spawner = null;
  G.uzur = null;
  G.combat = null as unknown as typeof G.combat;
});

test('the first Voice teaches Signal Burst before the spire event and later Voices only strengthen it', () => {
  const {story, rpg, quests, events} = G;
  const quest = 'main_03_first_voice';
  const at = POI.spire_erg;
  quests.register(MAIN_QUEST.find(row => row.id === quest)!);
  quests.deserialize({v:2, quests:[{id:quest, status:'active', stepId:'light'}]});
  G.motor.pos.set(at.x, 0, at.z);
  rpg.addItem('voice_key_erg');
  const timeline: string[] = [];
  events.on('story:cue', ({id}) => {
    if (id !== 'signal_burst_learned') return;
    expect(story.get(SIGNAL_BURST.unlockFlag)).toBe(true);
    expect(rpg.skillReady(SIGNAL_BURST.id)).toBe(true);
    expect(rpg.signalBurst).toMatchObject({...signalBurst(1), unlocked:true});
    timeline.push(id);
  });
  events.on('world:spire', ({id}) => {
    const index = SPIRE_IDS.findIndex(spire => spire === id);
    expect(rpg.signalBurst).toMatchObject({...signalBurst(index + 1), unlocked:true});
    timeline.push(id);
  });
  expect(rpg.skillReady(SIGNAL_BURST.id)).toBe(false);
  events.emit('world:interact', {id:at.id, kind:'quest'});
  for (const id of SPIRE_IDS) runAction({do:'spire', id}, {source:'test'});
  expect(timeline).toEqual(['signal_burst_learned', ...SPIRE_IDS]);
  expect(story.get('voices_lit')).toBe(4);
});

test('legacy earned Voice flags restore the Burst silently and a fresh story removes it', () => {
  const {story, rpg, events} = G;
  const cue = vi.fn(), flag = vi.fn();
  events.on('story:cue', cue);
  events.on('story:flag', flag);
  const previous = rpg.serialize();
  story.deserialize({v:1, flags:{voices_lit:4, 'spire_lit:unrecognized':true, 'spire_lit:spire_erg':'false'}});
  rpg.deserialize({...previous, ult:false, spires:['unrecognized']});
  expect(rpg.ultimateUnlocked).toBe(false);

  story.deserialize({v:1, flags:Object.fromEntries(SPIRE_IDS.map(id => [`spire_lit:${id}`, true]))});
  rpg.deserialize({...previous, ult:false, spires:[SPIRE_IDS[0]]});
  expect(story.get(SIGNAL_BURST.unlockFlag)).toBe(true);
  expect(rpg.serialize().ult).toBe(true);
  expect(rpg.signalBurst).toMatchObject({...signalBurst(4), unlocked:true});
  expect(cue).not.toHaveBeenCalled();
  expect(flag).not.toHaveBeenCalled();

  story.reset();
  rpg.reset();
  expect(rpg.spiresLit).toBe(0);
  expect(rpg.ultimateUnlocked).toBe(false);
});

test('the Caller can recover a missed hook or an interrupted voyage after the first planting', () => {
  const terrain = G.terrain;
  G.terrain = { surfaceAt: () => 'sand', heightAt: () => 0, isLooseSand: () => true } as unknown as typeof G.terrain;
  G.motor.pos.set(-196, 0, 30);
  G.rpg.addItem('singer_caller');
  const quest = 'main_05_undertow';
  G.quests.register(MAIN_QUEST.find(q => q.id === quest)!);
  const resume = (stepId: string, prog: number[]) => G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId, prog, status: 'active' }] });
  const singer = new Singer();
  try {
    resume('caller', [0]);
    expect(singer.callerUsableHere()).toBe(false);
    resume('hook', [0, 0]);
    // The ground directly beneath the landing is sand for the whole cast.
    G.motor.pos.y = 30;
    expect(singer.callerUsableHere()).toBe(false);
    expect(singer.useCaller()).toBe(false);
    G.motor.pos.y = 1.45;
    expect(singer.callerUsableHere()).toBe(true);
    G.motor.pos.y = 0;
    expect(singer.callerUsableHere()).toBe(true);
    expect(singer.useCaller()).toBe(true);
    expect(singer.mode).toBe('called');
    expect(singer.callerUsableHere()).toBe(false);

    resume('ride', [2]);
    singer.mode = 'riding';
    singer.dismiss('drop');
    expect(singer.callerUsableHere()).toBe(true);
    expect(singer.useCaller()).toBe(true);
    G.quests.deserialize(G.quests.serialize());
    expect(G.quests.getTracker().find(row => row.questId === quest)?.objectives[0].have).toBe(2);
    singer.dismiss('drop');
    expect(singer.callerUsableHere()).toBe(true);
    expect(G.story.has('unlock:singer_call')).toBe(false);
  } finally {
    singer.dispose();
    G.terrain = terrain;
  }
});

test('the Threadneedle launch pays once after the required slide reaches the arch', () => {
  const quest = 'main_03_first_voice';
  const q = G.quests as QuestSystem;
  q.register(MAIN_QUEST.find(step => step.id === quest)!);
  q.deserialize({ v:2, quests:[{ id:quest, status:'active', stepId:'surf', prog:[0,0,0] }] });
  Object.assign(G.motor,{ state:'slide' });
  G.motor.pos.set(-128,21.85,110.86);
  G.events.emit('player:slide',{ active:true });
  q.update(.25);
  expect(q.currentStep(quest)?.id).toBe('spire_fight');
  const snapshot = () => q.serialize().quests.find(q => q.id === quest)!;
  expect(snapshot().bonus['x:0']).toBeUndefined();
  G.motor.pos.set(-112,20,110);
  q.update(.25);
  expect(snapshot().bonus['x:0']).toBe(true);
  expect(snapshot().xprog[0]).toBe(1);
  const paid = G.rpg.xp;
  q.deserialize(q.serialize());
  q.update(.25);
  expect(G.rpg.xp).toBe(paid);
  const surf = MAIN_QUEST.find(row=>row.id===quest)!.steps.findIndex(step=>step.id==='surf');
  q.deserialize({ v:2, quests:[{ id:quest, status:'active', stepId:'spire_fight', bonus:{[`s${surf}:2`]:true} }] });
  q.update(.25);
  expect(snapshot().xprog[0]).toBe(1);
  expect(G.rpg.xp).toBe(paid);
});

test('the Marrow defense and its next wave wait for an open NPC conversation', () => {
  const previous = G.dialog;
  const dialogue = G.dialog = new Dialogue();
  const quest = 'main_04_bones', q = G.quests as QuestSystem;
  q.register(MAIN_QUEST.find(step => step.id === quest)!);
  q.deserialize({ v:2, quests:[{ id:quest, status:'active', stepId:'hold' }] });
  const at = q.currentStep(quest)?.objectives[0];
  if (at?.type !== 'defend') throw Error('Marrow defense objective is missing');
  G.motor.pos.set(at.at.x,0,at.at.z);
  const cues: string[] = [];
  G.events.on('story:cue', ({id}) => cues.push(id));
  const progress = () => q.serialize().quests.find(row=>row.id===quest)!.prog[0];
  try {
    q.update(1);
    expect(progress()).toBe(1);
    expect(cues).toEqual(['marrow_lee']);
    dialogue.startLocal('ysolde','Kite-Mother Ysolde','Hermit of the Roost','Watch the western ribs.',[{text:'Continue'}]);
    q.update(16);
    expect(progress()).toBe(1);
    expect(cues).toEqual(['marrow_lee']);
    dialogue.close();
    q.update(13);
    expect(progress()).toBe(14);
    expect(cues).toEqual(['marrow_lee','marrow_notch']);
  } finally {
    dialogue.close();
    G.dialog = previous;
  }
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

test('field contract credit needs the evaded opponent or physical support from a hostile wake', () => {
  const previous = { wakes: G.wakes, motor: G.motor };
  const bounties = new Bounties(G.quests, () => 0);
  const ledger = () => (bounties.serialize() as { attempts: Record<string, { clause: boolean }> }).attempts;
  const pos = G.motor.pos;
  const player = { id: 1, kind: 'player', name: 'Courier', pos, level: 12 };
  const raider = { id: 11, kind: 'enemy', enemyId: 'raider', name: 'Raider', pos, level: 11 };
  const other = { ...raider, id: 12 };
  const skitter = { ...raider, id: 13, enemyId: 'skitter', name: 'Sand Skitterer' };
  const strike = (target: typeof raider) => G.events.emit('combat:hit', {
    attacker: player, target, amount: 10, crit: false, kind: 'slash', x: pos.x, y: pos.y, z: pos.z, killed: false,
  });
  bounties.offers = ['r_banner', 'r_skitterers'];
  try {
    expect(bounties.accept('r_banner')).toBe(true);
    G.events.emit('player:dodge', { dirX: 1, dirZ: 0 });
    strike(raider);
    expect(ledger().r_banner.clause).toBe(false);
    G.events.emit('combat:evaded', { attacker: raider });
    strike(other);
    expect(ledger().r_banner.clause).toBe(false);
    bounties.update(1.6);
    strike(raider);
    expect(ledger().r_banner.clause).toBe(false);
    G.events.emit('combat:evaded', { attacker: raider });
    strike(raider);
    expect(ledger().r_banner.clause).toBe(true);

    expect(bounties.accept('r_skitterers')).toBe(true);
    const bank = { id: 4, cut: { kind: 'singer' } };
    G.motor = { pos, state: 'slide', ridingWake: true } as typeof G.motor;
    G.wakes = { list: [bank], sample: (_x: number, _z: number, out: object) => Object.assign(out, { id: bank.id, height: 0.5 }) };
    bounties.update(2);
    strike(skitter);
    expect(ledger().r_skitterers.clause).toBe(false);
    bank.cut.kind = 'shell';
    G.motor = { pos, state: 'slide', ridingWake: false } as typeof G.motor;
    bounties.update(0.1);
    strike(skitter);
    expect(ledger().r_skitterers.clause).toBe(false);
    G.motor = { pos, state: 'slide', ridingWake: true } as typeof G.motor;
    bounties.update(0.1);
    strike(skitter);
    expect(ledger().r_skitterers.clause).toBe(true);
  } finally {
    bounties.dispose();
    Object.assign(G, previous);
  }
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

test.each(['west','east','south'])('Glass waits at the key, saves the %s conductor, and strikes that end after a reload', side => {
  const quest = 'main_06_third_voice';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'strike', status: 'active' }] });
  G.rpg.addItem('voice_key_glass', 1);
  const interact = G.interact = new Interactables();
  const gate = new QuestGate();
  const weather = new Weather();
  const strike = vi.spyOn(weather, 'strike');
  const strokes:number[][]=[];
  G.events.on('fx:spawn',e=>{if(e.kind==='sky_fork')strokes.push([e.x,e.y,e.z]);});
  const world = new WorldScript(interact, gate, weather, new Discovery());
  expect(interact.use('ground_east_conductor')).toBe(false);
  expect(interact.use('spire_glass')).toBe(true);
  world.update(3);
  expect(strike).not.toHaveBeenCalled();
  const handle = interact.get('ground_'+side+'_conductor')!;
  expect(interact.use(handle)).toBe(true);
  expect(interact.use(side==='west'?'ground_south_conductor':'ground_west_conductor')).toBe(false);
  expect(G.story.get('glass_grounded_via')).toBe(['west','east','south'].indexOf(side)+1);
  world.dispose();
  const restored = new WorldScript(interact, gate, weather, new Discovery());
  restored.update(1);
  expect(restored.conduction.from.x).toBe(handle.x);
  expect(strike).not.toHaveBeenCalled();
  restored.update(1.5);
  expect(strike).toHaveBeenCalledExactlyOnceWith(handle.x, handle.z, true);
  const y=G.terrain?.heightAt?.(handle.x,handle.z)??0;
  expect(strokes).toEqual([[handle.x,y+GLASS_CONDUCTOR_TIP,handle.z]]);
  weather.strike(handle.x+2,handle.z,false);
  expect(strokes[1][1]).toBeCloseTo((G.terrain?.heightAt?.(handle.x+2,handle.z)??0)+.12);
  expect(G.quests.status(quest)).toBe('done');
  restored.dispose();
  gate.dispose();
});

test('an open main conversation wins over the counter when both prompts are usable', () => {
  const quest = 'main_02_lastwater';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'practice', status: 'active' }] });
  const interact = new Interactables();
  G.motor.pos.set(0, 0, 0);
  const brask = interact.add({ id: 'npc_brask', kind: 'npc', x: 0.5, z: -2.4, radius: 2.8, prompt: 'Speak with Brask',
    requiredTalk: () => G.quests.hasRequiredTalk('brask') });
  const bench = interact.add({ id: 'shop_brask', kind: 'shop', x: 0, z: -0.1, radius: 2.2, prompt: 'Open the workshop' });
  expect(interact.pick()).toBe(bench);
  for (const id of ['practice_target_1', 'practice_target_2', 'practice_target_3', 'practice_kite_1', 'practice_kite_2']) {
    G.events.emit('world:interact', { id, kind: 'target' });
  }
  expect(interact.pick()).toBe(brask);
  expect(interact.alternatives().map((o) => o.id)).toEqual([brask.id, bench.id]);
  G.motor.pos.set(0.5, 0, -4.19);
  expect(interact.pick()).toBe(brask);
  G.motor.pos.set(2.7, 0, 0);
  expect(interact.pick()).not.toBe(brask);
});

test('the real Rusk defeat and earlier earned gate saves both preserve proof for one bounty', () => {
  const chapter = 'main_07_hollow_banner';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: chapter, stepId: 'rusk', status: 'active' }] });
  new Journey().deserialize(null);
  expect(G.story.has('rusk_defeated')).toBe(false);
  G.events.emit('actor:died', { actor: { id: 91, kind: 'enemy', enemyId: 'captain_rusk', name: 'Captain Rusk', level: 10, pos: G.motor.pos }, killer: null, xp: 0 });
  expect(G.quests.currentStep(chapter)?.id).toBe('gate');
  expect(G.story.has('rusk_defeated')).toBe(true);
  expect(G.rpg.countItem('pulpit_key')).toBe(1);

  G.story.clear('rusk_defeated');
  new Journey().deserialize(null);
  expect(G.story.has('rusk_defeated')).toBe(true);
  G.rpg.grantXp(70_000);
  const bounties = new Bounties(G.quests, () => 0);
  try {
    expect(bounties.accept('captain_rusk')).toBe(true);
    expect(bounties.list().find(b => b.id === 'captain_rusk')?.state).toBe('ready');
    expect(bounties.turnIn('captain_rusk')).toBe(true);
    expect(bounties.turnIn('captain_rusk')).toBe(false);
  } finally {
    bounties.dispose();
  }
});

test('the Mural can be closed or reread and only advances the story once', () => {
  const quest = 'main_08_undercroft';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'mural', status: 'active' }] });
  const dialog = G.dialog = new Dialogue();
  const interact = G.interact = new Interactables();
  const gate = new QuestGate();
  const weather = new Weather();
  const world = new WorldScript(interact, gate, weather, new Discovery());
  expect(interact.use('uc_mural')).toBe(true);
  expect(dialog.current?.text).toContain('the mountain opens its eyes');
  dialog.close();
  expect(G.quests.currentStep(quest)?.id).toBe('mural');
  expect(interact.use('uc_mural')).toBe(true);
  dialog.choose(0);
  expect(G.quests.currentStep(quest)?.id).toBe('heart');
  expect(G.story.has('truth_known')).toBe(true);
  expect(interact.use('uc_mural')).toBe(true);
  dialog.choose(0);
  expect(G.quests.currentStep(quest)?.id).toBe('heart');
  world.dispose();
  gate.dispose();
});

test('reloading an unfinished Erg fight restores only the guards still alive', () => {
  const quest = 'main_03_first_voice';
  const spawn = vi.fn(() => []);
  G.spawner = { spawnGroup: spawn };
  G.motor.pos.set(-176, 33, 196);
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'spire_fight', status: 'active' }] });
  G.quests.update(0.5);
  const types = () => spawn.mock.calls.filter((args: unknown[]) => (args[5] as { tag?: string })?.tag === 'ms03_guard')
    .map((args: unknown[]) => [args[0], args[1]]);
  expect(types()).toContainEqual(['skitter', 4]);
  const skitter = { id: 77, kind: 'enemy', name: 'Sand Skitterer', pos: G.motor.pos, level: 4, enemyId: 'skitter', tag: 'ms03_guard' };
  G.events.emit('actor:died', { actor: skitter, killer: null, xp: 0 });
  const saved = G.quests.serialize();
  spawn.mockClear();
  G.quests.deserialize(saved);
  G.quests.update(0.5);
  expect(types()).toEqual([['skitter', 3], ['jackal', 3], ['burrower', 1]]);
  for (let i = 0; i < 5; i++) G.events.emit('actor:died', { actor: { ...skitter, id: 78 + i }, killer: null, xp: 0 });
  expect(G.quests.objectiveDone(quest, 1)).toBe(true);
  const cleared = G.quests.serialize();
  spawn.mockClear();
  G.quests.deserialize(cleared);
  G.quests.update(0.5);
  expect(types()).toEqual([]);
  expect(G.quests.currentStep(quest)?.id).toBe('spire_fight');
});

test('a Caller planted during the rise keeps credit and an early rider advances after the watch', () => {
  const quest = 'main_09_mountain_walks';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'it_walks', status: 'active' }] });
  G.story.set('sleeper_awake');
  new Journey();
  G.events.emit('singer:hook', { phase: 'call' });
  G.events.emit('mount:on', { kind: 'singer', id: 42 });
  expect(G.story.has('singer_finale_called')).toBe(true);
  expect(G.quests.currentStep(quest)?.id).toBe('it_walks');
  G.quests.update(10.2);
  G.quests.update(0.4);
  expect(G.quests.status(quest)).toBe('done');
  expect(G.quests.currentStep('main_10_long_signal')?.id).toBe('legs');
});

test('the scout returns to the live boss edge only when the way is clear after passage', () => {
  const quest = 'main_10_long_signal';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [
    { id: 'main_01_dead_air', stepId: 'last_well', status: 'done' },
    { id: quest, stepId: 'chest', status: 'active', prog: [1] },
  ] });
  const i = new Interactables();
  G.interact = i;
  const script = new WorldScript(i, new QuestGate(), new Weather(), new Discovery());
  const teleport = vi.fn();
  Object.assign(G.motor, { grounded: true, teleport });
  G.motor.pos.set(UZUR_SCOUT.x, 0, UZUR_SCOUT.z);
  G.uzur = { canResumeAtEdge: false, approachSpot: vi.fn(() => null) };
  expect(i.use('uzur_scout_line')).toBe(false);
  const approach = G.quests.getWaypoints();
  expect(approach[0]).toMatchObject({ x: UZUR_SCOUT.x, z: UZUR_SCOUT.z, label: 'Find Rahe’s scout at the south gate', approach: true });
  G.uzur.canResumeAtEdge = true;
  expect(G.quests.getWaypoints()).toEqual(approach);
  expect(i.use('uzur_scout_line')).toBe(true);
  script.update(0.5);
  expect(teleport).not.toHaveBeenCalled();
  G.uzur.approachSpot.mockReturnValue({ x: -25, y: -8, z: -89, yaw: 0.4 });
  expect(i.use('uzur_scout_line')).toBe(true);
  script.update(0.5);
  expect(teleport).toHaveBeenCalledWith(-25, -8, -89, 0.4);
  expect(G.quests.currentStep(quest)?.id).toBe('chest');
  expect(G.quests.objectiveDone(quest, 0)).toBe(false);
  script.dispose();
});

test('Continue at the crown keeps the scout route through danger changes and omits the parked prompt', () => {
  const quest = 'main_10_long_signal';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [
    { id: 'main_01_dead_air', stepId: 'last_well', status: 'done' },
    { id: quest, stepId: 'crown', status: 'active' },
  ] });
  const i = G.interact = new Interactables();
  const script = new WorldScript(i, new QuestGate(), new Weather(), new Discovery());
  try {
    G.uzur = { canResumeAtEdge: false };
    const crown = i.get('sleeper_crown')!;
    crown.gy = -9999;
    G.motor.pos.set(11.4, -13, 16.7);
    const focus = G.quests.getWaypoints();
    expect(focus).toHaveLength(1);
    expect(focus[0]).toMatchObject({ x: UZUR_SCOUT.x, z: UZUR_SCOUT.z });
    G.uzur.canResumeAtEdge = true;
    expect(G.quests.getWaypoints()).toEqual(focus);
    G.motor.pos.set(48, -2, -58);
    G.uzur.canResumeAtEdge = false;
    expect(G.quests.getWaypoints()).toEqual([]);
    crown.gy = 36;
    expect(G.quests.getWaypoints()[0]).toMatchObject({ y: 36 });
  } finally {
    script.dispose();
  }
});

test('a completed expedition can drive the Heart in its Uzur memory from the reached crown', () => {
  const quest = 'main_10_long_signal';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'epilogue', status: 'done' }] });
  G.story.set('game_complete');
  const previous = { trials:G.trials, uzur:G.uzur };
  const interact = new Interactables();
  const gate = new QuestGate(), weather = new Weather();
  const script = new WorldScript(interact, gate, weather, new Discovery());
  const crown = interact.get('sleeper_crown')!;
  const used = vi.fn();
  G.events.on('world:interact', ({ id }) => { if (id === crown.id) used(); });
  G.motor.pos.set(crown.x, crown.gy, crown.z);
  const reached = vi.fn(() => false);
  G.uzur = { crownReachable:reached };
  try {
    G.trials = { current:null };
    G.rpg.addItem('signal_heart');
    expect(interact.useNearby(crown.id)).toBe(false);
    G.trials.current = { id:'relay', fight:'uzur', stage:'fight' };
    interact.onlyMemory = true;
    expect(interact.useNearby(crown.id)).toBe(false);
    reached.mockReturnValue(true);
    G.rpg.removeItem('signal_heart');
    expect(interact.useNearby(crown.id)).toBe(false);
    G.rpg.addItem('signal_heart');
    G.trials.current.fight = 'cantor';
    expect(interact.useNearby(crown.id)).toBe(false);
    G.trials.current.fight = 'uzur';
    expect(interact.useNearby(crown.id)).toBe(true);
    expect(used).toHaveBeenCalledTimes(1);
    expect(G.quests.status(quest)).toBe('done');
  } finally {
    script.dispose();
    gate.dispose();
    weather.dispose();
    Object.assign(G, previous);
  }
});

test('the victory journal stays on the fall until the mountain settles, then holds the silence', () => {
  const quest = 'main_10_long_signal';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'fall', status: 'active' }] });
  const fall = vi.fn();
  G.events.on('story:cue', ({ id }) => { if (id === 'sleeper_falls') fall(); });
  G.events.emit('story:cue', { id: 'sleeper_falls' });
  G.quests.update(7);
  expect(G.quests.currentStep(quest)?.id).toBe('fall');
  expect(G.story.has('sleeper_defeated')).toBe(false);
  G.events.emit('boss:defeated', {});
  expect(G.quests.currentStep(quest)?.id).toBe('victory');
  expect(G.story.has('sleeper_defeated')).toBe(true);
  expect(fall).toHaveBeenCalledOnce();
  G.quests.update(7.95);
  expect(G.quests.currentStep(quest)?.id).toBe('victory');
  G.quests.update(0.1);
  expect(G.quests.currentStep(quest)?.id).toBe('epilogue');
});

test('the compass can follow a tagged Erg guard pulled out of the spire grounds', () => {
  const quest = 'main_03_first_voice';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id: quest, stepId: 'spire_fight', status: 'active', prog: [1, 5, 0] }] });
  const actor = { id: 49, kind: 'enemy', name: 'Sand Skitterer', pos: new THREE.Vector3(-100, 30, 195),
    level: 4, tag: 'ms03_guard', alive: true };
  G.actors = { list: [actor] } as unknown as typeof G.actors;
  const spot = G.quests.getWaypoints().find((w: { label: string }) => w.label === 'Clear the spire grounds');
  expect(spot).toMatchObject({ x: -100, z: 195, near: 9 });
  G.events.emit('actor:died', { actor, killer: null, xp: 0 });
  expect(G.quests.objectiveDone(quest, 1)).toBe(true);
  G.actors = null as unknown as typeof G.actors;
});

test('arriving from the cairns exposes the Erg fire before the courier runs past it',()=>{
  const id='main_03_first_voice';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({v:2,quests:[{id,stepId:'spire_fight',status:'active',prog:[0,0,0]}]});
  G.motor.pos.set(-143.8,42,156.47);
  G.quests.update(.3);
  expect(G.quests.objectiveDone(id,0)).toBe(false);
  G.motor.pos.set(ERG_REST.x+1,43,ERG_REST.z-1.85);
  G.quests.update(.3);
  expect(G.quests.objectiveDone(id,0)).toBe(true);
  expect(G.quests.objectiveDone(id,1)).toBe(false);
});

test('the Erg fire requires reaching the spire and waiting until the guards lose interest', () => {
  const id = 'main_03_first_voice';
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id, stepId: 'spire_fight', status: 'active', prog: [0, 0, 0] }] });
  const i = new Interactables();
  const world = new WorldScript(i, new QuestGate(), new Weather(), new Discovery());
  G.motor.pos.set(ERG_REST.x, 0, ERG_REST.z);
  G.rpg.setHp(9);
  expect(i.use(ERG_REST.id)).toBe(false);
  G.quests.deserialize({ v: 2, quests: [{ id, stepId: 'spire_fight', status: 'active', prog: [1, 4, 0] }] });
  G.combat = { inCombat: true } as typeof G.combat;
  expect(i.use(ERG_REST.id)).toBe(false);
  G.combat.inCombat = false;
  G.actors = { inRadius: () => [{ faction: 'hostile', alive: true }] } as unknown as typeof G.actors;
  expect(i.use(ERG_REST.id)).toBe(false);
  expect(G.rpg.hp).toBe(9);
  G.actors = null as unknown as typeof G.actors;
  expect(i.use(ERG_REST.id)).toBe(true);
  expect(G.rpg.hp).toBe(G.rpg.maxHp);
  expect(G.quests.serialize().quests.find((q: { id: string }) => q.id === id).prog).toEqual([1, 4, 0]);
  expect(G.quests.currentStep(id)?.id).toBe('spire_fight');
  world.dispose();
});

test.each(['warden','warden_gilded'])('the Loft credits %s once and resumes with the other guard',first=>{
  const id='main_08_undercroft',tag='uc_loft';
  const other=first==='warden'?'warden_gilded':'warden';
  const spawn=vi.fn(()=>[]);
  G.spawner={spawnGroup:spawn};
  G.motor.pos.set(70,-68,155);
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({v:2,quests:[{id,stepId:'loft',status:'active'}]});
  const group=()=>spawn.mock.calls.filter((args:unknown[])=>(args[5] as {tag?:string})?.tag===tag)
    .flatMap((args:unknown[])=>Array(Number(args[1])).fill(args[0])).sort();
  let serial=40;
  const defeat=(enemyId:string)=>{
    const actor={id:serial++,kind:'enemy',tag,name:enemyId,pos:G.motor.pos,level:12,
      enemyId,baseId:enemyId==='warden_gilded'?'warden':enemyId};
    G.events.emit('actor:died',{actor,killer:null,xp:0});
  };
  expect(group()).toEqual(['echo','echo','echo','warden','warden_gilded']);
  defeat(first);
  defeat('echo');
  const saved=G.quests.serialize();
  spawn.mockClear();
  G.quests.deserialize(saved);
  expect(group()).toEqual(['echo','echo',other]);
  defeat('echo');defeat(other);
  expect(G.quests.currentStep(id)?.id).toBe('loft');
  defeat('echo');
  G.quests.update(.12);
  expect(G.quests.currentStep(id)?.id).toBe('chord3');
});

test.each([1,2])('keeps credit for %i plain Loft guards in an older save',count=>{
  const id='main_08_undercroft';
  const spawn=vi.fn(()=>[]);
  G.spawner={spawnGroup:spawn};
  G.motor.pos.set(70,-68,155);
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({v:2,quests:[{id,stepId:'loft',status:'active',prog:[count],fallen:{'uc_loft:warden':count}}]});
  const types=spawn.mock.calls.map((args:unknown[])=>[args[0],args[1]]);
  expect(types.filter(([id]) => id === 'echo')).toEqual([['echo', 1], ['echo', 1], ['echo', 1]]);
  expect(types.some(([id])=>id==='warden')).toBe(false);
  expect(types.some(([id])=>id==='warden_gilded')).toBe(count===1);
});

test('Continue on the Echoing Stair leaves all three regular Echoes when Discord fell first', () => {
  const id = 'main_08_undercroft', tag = 'uc_stair';
  const spawn = vi.fn(() => []);
  G.spawner = { spawnGroup: spawn };
  G.motor.pos.set(58, -54, 134);
  G.quests.register(MAIN_QUEST);
  G.quests.deserialize({ v: 2, quests: [{ id, stepId: 'stair', status: 'active' }] });
  const actor = { id: 83, kind: 'enemy', tag, name: 'Discord', pos: G.motor.pos, level: 12, enemyId: 'echo_discord', baseId: 'echo' };
  G.events.emit('actor:died', { actor, killer: null, xp: 0 });
  const saved = G.quests.serialize();
  spawn.mockClear();
  G.quests.deserialize(saved);
  expect(spawn.mock.calls.filter((args: unknown[]) => (args[5] as { tag?: string })?.tag === tag)
    .map((args: unknown[]) => [args[0], args[1]])).toEqual([['echo', 3]]);
});
