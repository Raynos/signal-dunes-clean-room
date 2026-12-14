// Exercise the same storage envelope and page-hide handler as Continue.
// No explicit save after completing a conversation. Hiding the tab must suffice.
import { Vector3 } from 'three';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { Rpg } from '../src/rpg/rpg';
import { loadGame, registerSave, saveGame, setWorldStamp } from '../src/rpg/save';
import { initQuests } from '../src/quests';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { mainChapterGold } from '../src/quests/xp';
import { hollowStandard, looseEgg } from '../src/world/dressing/roostClutch';
import { SideScenes } from '../src/worldlogic/sideScenes';
import { Interactables } from '../src/worldlogic/interact';
import { Routes } from '../src/worldlogic/routes';

const final = 'main_10_long_signal';
const cast = ['rahe', 'onnoway', 'imra'];
const orders = cast.flatMap(first => cast.filter(id => id !== first).map(second =>
  [first, second, cast.find(id => id !== first && id !== second)!]));
const page = new EventTarget();
const store = new Map<string, string>();
const completed: string[] = [];

beforeAll(() => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', new EventTarget());
  setWorldStamp('lastwater');
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function boot() {
  G.events = new Events();
  G.motor = { pos: new Vector3(-11, 0, 52), speed: 0 } as typeof G.motor;
  G.rpg = new Rpg();
  initQuests().registerSaves(registerSave);
  G.events.on('quest:completed', ({id}) => completed.push(id));
}

function resume() {
  page.dispatchEvent(new Event('pagehide'));
  boot();
  expect(loadGame()).toBe(true);
  expect(G.dialog.isOpen).toBe(false);
}

beforeEach(() => {
  store.clear();
  completed.length = 0;
  boot();
  G.quests.deserialize({ v: 2, quests: MAIN_QUEST.map(q => q.id === final
    ? { id: final, stepId: 'fall', status: 'active' }
    : { id: q.id, stepId: q.steps.at(-1)!.id, status: 'done', runs: 1 }) });
  G.story.set('sleeper_awake');
  G.story.set('boss_active');
  G.story.set('lastwater_evacuating');
});

for (const rescued of [false, true]) {
  it.each(orders.map(order => ({ order })))(
    'continues between every hand-in in $order with ' + (rescued ? 'Old Salt' : 'a borrowed camel'),
    ({ order }) => {
      if (rescued) G.story.set('caravans_return');
      expect(saveGame()).toBe(true);
      resume();
      expect(G.quests.currentStep(final)?.id).toBe('fall');
      G.events.emit('boss:defeated', {});
      expect(G.quests.currentStep(final)?.id).toBe('victory');
      G.quests.update(4);
      resume();
      expect(G.quests.currentStep(final)?.id).toBe('victory');
      expect(G.story.has('boss_active')).toBe(false);
      G.quests.update(2);
      expect(G.quests.currentStep(final)?.id).toBe('victory');
      expect(saveGame()).toBe(true);
      resume();
      G.quests.update(2.1);
      resume();
      expect(G.quests.currentStep(final)?.id).toBe('epilogue');
      expect(G.story.has('lastwater_evacuating')).toBe(false);
      const gold = G.rpg.gold;
      for (const [i, npc] of order.entries()) {
        expect(G.dialog.start(npc)).toBe(true);
        G.dialog.advance();
        if (npc === 'imra') {
          expect(G.dialog.current?.choices.map(c => c.text)).toEqual([
            rescued ? 'Take Old Salt’s lead rope.' : 'Take the other end of the rope.',
          ]);
          G.dialog.choose(0);
          expect(G.dialog.current?.text).toContain(rescued ? 'Old Salt.' : 'Hask lent me');
        }
        // Stop mid-sentence, including after choosing the lead. No unearned credit.
        expect(saveGame()).toBe(true);
        resume();
        expect(G.quests.hasRequiredTalk(npc)).toBe(true);
        expect(G.rpg.gold).toBe(gold);
        expect(G.rpg.countItem('scimitar_longsignal')).toBe(0);
        expect(G.dialog.start(npc)).toBe(true);
        for (let j = 0; j < 6 && G.quests.hasRequiredTalk(npc); j++) G.dialog.advance();
        expect(G.quests.hasRequiredTalk(npc)).toBe(false);
        resume();
        for (const who of cast) expect(G.quests.hasRequiredTalk(who), who).toBe(order.indexOf(who) > i);
        const done = i === 2;
        expect(G.quests.status(final)).toBe(done ? 'done' : 'active');
        expect(G.story.has('game_complete')).toBe(done);
        expect(completed).toEqual(done ? [final] : []);
        expect(G.rpg.gold).toBe(gold + (done ? mainChapterGold(10) : 0));
        expect(G.rpg.countItem('scimitar_longsignal')).toBe(Number(done));
      }
      const earned = G.rpg.serialize();
      for (const who of cast) {
        expect(G.dialog.start(who)).toBe(true);
        G.dialog.close();
      }
      expect(saveGame()).toBe(true);
      resume();
      expect(G.rpg.serialize()).toEqual(earned);
      expect(completed).toEqual([final]);
    });
}

function talkThrough(npc: string, label: string) {
  expect(G.dialog.start(npc)).toBe(true);
  const choice = G.dialog.current!.choices.findIndex(c => c.text === label);
  expect(choice, label).toBeGreaterThanOrEqual(0);
  G.dialog.choose(choice);
  for (let n = 0; n < 10 && G.dialog.current?.choices.length === 1; n++) G.dialog.advance();
  G.dialog.close();
}

for (const after of [false, true]) {
  it('returns four marked eggs and a plain flag across page hides ' + (after ? 'after the fall' : 'before the fall'), () => {
    const eggs = 'side_kite_eggs', flag = 'side_hole_in_flag';
    const sites = ['kite_egg_skull','kite_egg_ribs','kite_egg_hull','kite_egg_den'];
    const objects = sites.map((s,i) => looseEgg(s,2*i,0,0));
    const colors = () => objects.map(show => show().visible);
    const banner = hollowStandard(2,0,1,0);
    const take = (id:string) => G.events.emit('world:interact',{id,kind:'quest'});
    const scenes = () => {
      const actions = new Interactables();
      const side = new SideScenes(actions, new Routes());
      side.update(1);
      return { actions, markers: side.markers.filter(m => [eggs,flag].includes(m.quest) && m.active) };
    };
    G.quests.deserialize({v:2, quests:MAIN_QUEST.filter(q => after || q.id !== final)
      .map(q => ({id:q.id,status:'done',stepId:q.steps.at(-1)!.id,runs:1}))});
    G.story.set('sleeper_defeated', after);
    G.story.set('game_complete', after);
    G.story.set('lastwater_evacuating', false);
    G.story.set('boss_active', false);
    expect(scenes().markers).toHaveLength(0);
    expect(G.quests.start(eggs)).toBe(true);
    expect(G.quests.start(flag)).toBe(true);
    expect(saveGame()).toBe(true);
    const seen = [true,true,true,true];
    for (const i of [2,1,3,0]) {
      expect(colors()).toEqual(seen);
      take(sites[i]);
      seen[i] = false;
      resume();
      expect(colors()).toEqual(seen);
    }
    expect(G.quests.currentStep(eggs)?.id).toBe('return');
    expect(scenes().markers).toHaveLength(0);
    talkThrough('ysolde','Your eggs.');
    resume();
    expect(scenes().markers.map(m=>m.model)).toEqual(['aerie_nest']);
    expect(colors()).toEqual(seen);
    expect(banner().visible).toBe(true);
    G.events.emit('actor:died', {actor:{eliteId:'deadeye_vane',faction:'enemy'}} as never);
    expect(G.quests.currentStep(flag)?.id).toBe('burn');
    take('kestrel_banner');
    resume();
    expect(banner().visible).toBe(false);
    expect(scenes().markers).toHaveLength(1);
    talkThrough('kesh','Here is the knife.');
    resume();
    expect(G.rpg.countItem('brothers_knife')).toBe(0);
    expect(G.dialog.greeting('kesh')).toContain(after ? 'family' : 'brother');
    expect(G.dialog.greeting('ysolde')).toContain(after ? 'tapping' : 'warm shells');
    const {actions,markers} = scenes();
    expect(markers).toHaveLength(2);
    for (const id of ['ysolde_clutch','kesh_hem']) {
      const a = actions.get(id)!;
      G.motor.pos.set(a.x,a.gy,a.z+.9);
      expect(actions.useNearby(id),id).toBe(true);
    }
    expect(completed).toEqual([eggs,flag]);
  });
}
