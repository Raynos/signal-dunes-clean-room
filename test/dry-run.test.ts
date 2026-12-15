import { beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { QuestSystem } from '../src/quests/questSystem';
import { Story } from '../src/quests/story';
import { Journey } from '../src/quests/journey';
import { Dialogue } from '../src/quests/dialogue';
import { SIDE_QUESTS } from '../src/quests/content/sideQuests';
import { Camels } from '../src/mounts/camels';
import { Routes } from '../src/worldlogic/routes';
import { primaryPin } from '../src/ui/guidance';
import { DRY_RUN } from '../src/world/dryRun';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120000);

const id='side_dry_run';
const gates=[[-84,62],[-112,110],[-44,72],[16,6]];

function pen(hz=30){
  const d=new Duel(20,4,5,undefined,hz);
  const story=G.story=new Story();
  const q=G.quests=new QuestSystem();
  q.register(SIDE_QUESTS);
  const j=G.journey=new Journey();
  story.set('unlock:camel');
  expect(q.start(id)).toBe(false);
  story.set('camel_first_ride');
  expect(q.start(id)).toBe(true);
  const c=G.camels=new Camels();
  const state=()=> (q.serialize() as any).quests.find((row:any)=>row.id===id);
  function gate(i:number){
    const [x,z]=gates[i];
    c.mounted!.placeAt(x,z,0);
    c.writeRider(c.mounted!);
    d.motor.vel.x=6;q.update(1);d.motor.vel.x=0;
  }
  const close=()=>{
    c.dispose();q.dispose();d.close();
    G.story=G.quests=G.journey=G.camels=undefined;
  };
  expect(c.restartRace()).toBe(true);
  expect(q.currentStep(id)?.id).toBe('run');
  return {c,j,d,q,state,gate,close};
}

it.each(['timeout','death','dismount','thrown','continue'] as const)('restores Patience at the start after %s without retaining gates',cause=>{
  const {c,j,d,q,state,gate,close}=pen();
  try{
    d.move.y=1;q.update(110);d.move.y=0;
    expect(state().stepTime).toBe(0);
    gate(1);expect(state().prog).toEqual([0]);
    gate(0);gate(1);
    expect(state().prog).toEqual([2]);
    if(cause==='timeout')q.update(101);
    if(cause==='death')G.events.emit('player:died',{});
    if(cause==='dismount')c.dismount('step');
    if(cause==='thrown')c.dismount('thrown',1,0,8);
    if(cause==='continue'){
      const data=JSON.parse(JSON.stringify(q.serialize()));
      c.dismount('step');
      G.story.set('dry_run_retry',false);
      q.deserialize(data);
    }
    expect(q.currentStep(id)?.id).toBe('mount');
    expect(G.story.has('dry_run_retry')).toBe(true);
    expect(j.retryRace()).toBe(true);
    expect(j.retryRace()).toBe(false);
    expect(q.currentStep(id)?.id).toBe('run');
    expect(c.riding).toBe(true);
    expect(c.mounted).toBe(c.owned);
    expect(q.mountedKind).toBe('camel');
    expect(Math.hypot(d.motor.pos.x-20,d.motor.pos.z-4)).toBeLessThan(12);
    q.update(110);
    expect(state().stepTime).toBe(0);
    expect(state().prog).toEqual([0]);
    for(let i=0;i<4;i++)gate(i);
    expect(q.currentStep(id)?.id).toBe('paid');
    expect(j.raceBest).toBeCloseTo(4);
    c.dismount('step');
    q.deserialize(q.serialize());
    expect(q.currentStep(id)?.id).toBe('paid');
    expect(j.retryRace()).toBe(false);
  }finally{close();}
});

it('gives each tracked gate the compass for the duration of the race',()=>{
  const {q,gate,close}=pen();
  const chart={x:-12,z:24,label:'Home',kind:'main',questId:'main_04_bones'};
  const routes=new Routes();
  try{
    for(let i=0;i<4;i++){
      const pin=primaryPin([chart,...q.getWaypoints()]);
      const {name,gate:circle}=DRY_RUN[i];
      expect(pin).toMatchObject({raceGate:i,label:name,x:circle.x,z:circle.z,near:circle.r});
      const route=routes.tracked();
      expect(route?.final.name).toBe(name);
      expect(route?.blocked).toBeFalsy();
      expect(route?.path.some(p=>p.x===circle.x&&p.z===circle.z)).toBe(true);
      gate(i);
    }
    expect(primaryPin([chart,...q.getWaypoints()])).toBe(chart);
  }finally{close();}
});

it.each([30,60,120])('can trot the HUD bends to all four gates on a single mount at %i Hz',hz=>{
  const {d,q,c,j,close}=pen(hz);
  const routes=new Routes(),p=d.motor.pos;
  const visited=new Set<string>();
  try{
    let at=0,goal=routes.tracked()!.next;
    for(;at<100/d.dt && q.currentStep(id)?.id==='run';at++){
      if(at%Math.ceil(.24*hz)===0){
        const path=routes.tracked()!;
        goal=path.next;
        visited.add(path.final.name);
      }
      const dx=goal.x-p.x,dz=goal.z-p.z;
      const scale=1/Math.max(.01,Math.hypot(dx,dz));
      d.move.x=dx*scale;d.move.y=-dz*scale;
      G.time.now+=d.dt;G.time.frame++;
      c.update(d.dt);
      if(!c.mounted)break;
      c.mounted.update(d.dt);
      q.update(d.dt);
    }
    if(process.env.RACE_TRACE)console.log('finish',hz,at/hz,j.raceBest);
    expect(c.riding).toBe(true);
    expect(q.currentStep(id)?.id,JSON.stringify([p,goal,Array.from(visited)])).toBe('paid');
    expect(Array.from(visited)).toEqual(DRY_RUN.map(leg=>leg.name));
    expect(j.raceBest).toBeLessThan(100);
    expect(j.raceBest).toBeGreaterThan(30);
  }finally{close();}
},30000);

it('Hask reads the finished lap after Continue and gives the saddle only once',()=>{
  const {c,d,q,gate,close}=pen();
  const dialog=new Dialogue();
  const lap=(duration:number)=>{
    d.motor.vel.x=6;
    q.update(duration-4);
    for(let i=0;i<4;i++)gate(i);
    c.dismount('step');
    G.story.deserialize(G.story.serialize());
    q.deserialize(q.serialize());
    expect(q.currentStep(id)?.id).toBe('paid');
    expect(dialog.start('hask')).toBe(true);
    const at=dialog.current!.choices.findIndex(choice=>choice.text==='The run is done.');
    expect(at).toBeGreaterThanOrEqual(0);
    dialog.choose(at);
    expect(dialog.current?.text).toContain(duration.toFixed(2));
    const line=dialog.current!.text;
    dialog.advance();
    const prize=dialog.current!.text;
    dialog.advance();
    dialog.close();
    expect(q.status(id)).toBe('done');
    return {line,prize};
  };
  try{
    expect(lap(66.62).prize).toContain('father’s');
    const gold=G.rpg.gold;
    expect(G.rpg.countItem('camel_saddle')).toBe(1);
    expect(q.start(id)).toBe(true);
    expect(c.restartRace()).toBe(true);
    const repeat=lap(72.19);
    expect(repeat.line).toContain('66.62');
    expect(repeat.prize).not.toContain('saddle');
    expect(G.rpg.gold).toBe(gold);
    expect(G.rpg.countItem('camel_saddle')).toBe(1);
    expect(q.completions(id)).toBe(2);
  }finally{close();}
});

it('restores one journal with three contracts and pays the right giver once per hand-in', () => {
  // Stage the travel and drops. Use the live gates, objective events, save
  // handler, dialogue choices, reward transactions and inventory together.
  const { c, d, q, gate, close } = pen();
  const braid = 'side_gut_and_glass', marks = 'side_proving';
  const dialog = new Dialogue();
  const turnIn = (npc: string, prompt: string) => {
    expect(dialog.start(npc)).toBe(true);
    const choice = dialog.current!.choices.findIndex(row => row.text === prompt);
    expect(choice, prompt).toBeGreaterThanOrEqual(0);
    dialog.choose(choice);
    for (let i = 0; i < 8 && dialog.current && dialog.current.choices.length === 1; i++) dialog.advance();
    dialog.close();
  };
  const use = (id: string) => G.events.emit('world:interact', {id, kind:'quest'});
  try {
    expect(q.start(braid, {force:true})).toBe(true);
    expect(q.start(marks, {force:true})).toBe(true);
    q.follow(marks);
    expect(primaryPin(q.getWaypoints(), q.focusId)?.raceGate).toBe(0);
    for (let i = 0; i < 4; i++) gate(i);
    c.dismount('step');
    d.motor.teleport(56,44,-66,0);
    q.update(.4);
    expect(q.currentStep(marks)?.id).toBe('marks');
    for (let i = 1; i <= 3; i++) use('proving_mark_' + i);
    for (let i = 0; i < 4; i++) {
      const actor = { id: 200+i, kind:'enemy', enemyId:'jackal', name:'Jackal', level:3, pos:d.motor.pos };
      G.events.emit('actor:died', {actor, killer:null, xp:0});
    }
    for (let i = 1; i <= 3; i++) use('gut_strand_' + i);
    d.rpg.addItem('kite_sinew',4);
    d.rpg.addItem('strider_horn',2);
    d.motor.teleport(20,1,4,0);
    q.deserialize(q.serialize());
    expect(q.focusId).toBe(marks);
    turnIn('hask', 'The run is done.');
    expect(q.isDone(id)).toBe(true);
    expect(q.focusId).toBe(marks);
    turnIn('brask', 'The jezail is proved.');
    expect(q.isDone(marks)).toBe(true);
    expect(q.focusId).toBeNull();
    q.follow(braid);
    turnIn('nettle', 'I have the makings.');
    expect(q.currentStep(braid)?.id).toBe('filament');
    d.rpg.addItem('storm_filament');
    turnIn('nettle', 'One storm-filament.');
    q.deserialize(q.serialize());
    for (const contract of [id, marks, braid]) expect(q.completions(contract)).toBe(1);
    expect(G.story.get('nettle_tier')).toBe(3);
    expect(G.story.has('unlock:rifle_jezail')).toBe(true);
    expect(d.rpg.countItem('camel_saddle')).toBe(1);
    expect(d.rpg.countItem('whip_ninebraid')).toBe(1);
    expect(d.rpg.countItem('storm_filament')).toBe(0);
  } finally { dialog.close(); close(); }
});
