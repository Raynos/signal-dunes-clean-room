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

function town(after: boolean) {
  // An earned-equivalent journal before the Sink, or one just past the credits.
  G.quests.deserialize({v:2, quests:MAIN_QUEST.filter(q => after || q.chapter! <= 7)
    .map(q => ({id:q.id,status:'done',stepId:q.steps.at(-1)!.id,runs:1}))});
  G.rpg.level = after ? 15 : 13;
  G.story.set('sleeper_awake', after);
  G.story.set('sleeper_defeated', after);
  G.story.set('game_complete', after);
  G.story.set('imra_at_lastwater');
  G.story.set('lastwater_evacuating', false);
  G.story.set('boss_active', false);
  expect(saveGame()).toBe(true);
  resume();
}

function site(id: string) {
  G.events.emit('world:interact', { id,kind:'quest' });
}
function guard(enemyId: string, tag: string, x: number, z: number) {
  G.events.emit('actor:died', { actor:{ enemyId, tag, faction:'enemy', pos:new Vector3(x,0,z) } } as never);
}
function visit() {
  const actions = new Interactables();
  const side = new SideScenes(actions,new Routes());
  side.update(1);
  return {
    use(id:string) {
      const a = actions.get(id)!;
      G.motor.pos.set(a.x,a.gy,a.z+.9);
      expect(actions.useNearby(id),id).toBe(true);
    },
    people: side.people,
    markers: side.markers.filter(m => m.active).map(m => m.id),
  };
}
function accept(npc:string, title:string) {
  expect(G.dialog.start(npc)).toBe(true);
  const pick = G.dialog.current!.choices.findIndex(c => c.text === title);
  expect(pick,title).toBeGreaterThanOrEqual(0);
  G.dialog.choose(pick);
  const pages = [G.dialog.current!.text];
  for (let i=0;i<8 && G.dialog.current!.choices[0].text === 'Continue';i++) {
    G.dialog.advance();
    pages.push(G.dialog.current!.text);
  }
  G.dialog.choose(0);
  G.dialog.close();
  return pages.join(' ');
}

for (const after of [false,true]) {
  const when = after ? 'after the fall' : 'before the fall';
  it('brings water, two workers and a whole string home ' + when,() => {
    town(after);
    const water = 'side_water_run', cutters = 'side_cutters', string = 'side_lost_string';
    expect(visit().markers).toEqual([]);
    accept('fenn','Water Runs Downhill');
    expect(G.rpg.countItem('water_cask')).toBe(1);
    G.motor.pos.set(-52,0,-110);
    G.quests.update(.5);
    site('hull_cistern');
    expect(G.quests.currentStep(water)?.id).toBe('ambush');
    expect(G.rpg.countItem('water_cask')).toBe(0);
    guard('bonepicker',water,-46,-116);
    resume();
    expect(visit().markers).toContain('hull_full_cistern');
    for (const e of ['bonepicker','strider','bonepicker']) guard(e,water,-46,-116);
    talkThrough('fenn','The Hull family moved on.');
    resume();
    G.rpg.waterskin.charges=0;
    visit().use('hull_water');
    expect(G.rpg.waterskin.charges).toBe(G.rpg.waterskin.max);
    expect(G.dialog.greeting('fenn')).toContain(after ? 'seedlings' : 'Dry Sister');

    accept('jun','Count the Cutters');
    visit();
    site('cutter_suni');
    site('cutter_ilo');
    for (let i=0;i<3;i++) guard('glassling',cutters,96,170);
    resume();
    visit();
    site('cutter_bram');
    for (let i=0;i<3;i++) guard('glassling',cutters,132,180);
    expect(G.quests.currentStep(cutters)?.id).toBe('tally');
    talkThrough('jun','I found your cutters.');
    resume();
    const group = visit().people;
    expect(group.map(a=>a.def.id)).toEqual(['bram','suni','luma','enn']);
    for (const a of group.slice(0,2)) {
      expect(a.pos.z).toBeCloseTo(131);
      expect(a.gesture).toBe('work_salt');
    }
    for (const a of group.slice(2)) {
      expect(a.pos.x).toBeLessThan(-75);
      expect(a.gesture).toBe('pour_cups');
    }
    expect(G.dialog.greeting('jun')).toContain(after ? 'three cups' : 'Ilo');

    accept('imra','The Lost String');
    for(const animal of ['ash','brine','salteye','thistle','oldsalt']) {
      site('lost_camel_'+animal);
      resume();
    }
    expect(G.quests.currentStep(string)?.id).toBe('home');
    expect(G.story.has('caravans_return')).toBe(false);
    talkThrough('imra','Your camels are home.');
    // A closed tab between the hand-in and Imra's response used to swallow it.
    resume();
    expect(G.story.has('caravans_return')).toBe(true);
    expect(G.dialog.greeting('imra')).toContain(after ? 'Old Salt' : 'Five camels');
    const cues:string[]=[];
    const listen = () => G.events.on('story:cue',e=>cues.push(e.id));
    const previous = {input:G.input,npcs:G.npcs};
    G.input = {} as typeof G.input;
    G.npcs = {get:(id:string) => id==='imra' ? {pos:new Vector3(-12,0,52)} : undefined} as unknown as typeof G.npcs;
    listen();
    G.motor.pos.set(-8,0,14);
    G.journey.update(.2);
    expect(cues).toEqual([]);
    G.motor.pos.set(-11,0,52);
    G.journey.update(.2);
    G.journey.update(.2);
    resume();
    listen();
    G.journey.update(.2);
    Object.assign(G,previous);
    expect(cues).toEqual(after ? ['old_salt_reunion'] : []);
    expect(visit().markers).toEqual(['hull_full_cistern','imra_lead_rope','jun_tally']);
    expect(completed).toEqual([water,cutters,string]);
    for(const id of ['charm_wellstone','spear_saltcutter','charm_caravan_coin']) expect(G.rpg.countItem(id),id).toBe(1);
  });
}
