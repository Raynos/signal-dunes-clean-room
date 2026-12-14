import { beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { QuestSystem } from '../src/quests/questSystem';
import { Story } from '../src/quests/story';
import { Journey } from '../src/quests/journey';
import { SIDE_QUESTS } from '../src/quests/content/sideQuests';
import { Camels } from '../src/mounts/camels';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120000);

const id='side_dry_run';
const gates=[[-84,62],[-112,110],[-44,72],[16,6]];

function pen(){
  const d=new Duel(20,4);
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
