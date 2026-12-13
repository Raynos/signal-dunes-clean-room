import { Scene } from 'three';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { MARROW_HOLD } from '../src/enemies/director';
import { enemies } from '../src/enemies/util';
import { releaseToken, retainContact, tokenPeak } from '../src/enemies/tokens';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { TerrainData } from '../src/world/height';
import { Duel } from './duel';

let duel:Duel | undefined;
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  G.terrain.heightAt=()=>0;
  G.terrain.slopeAt=()=>0;
  await initPhysics();
  addStaticBox(-128,-1,-118,65,1,65);
  G.physics.step();
});
afterEach(()=>{duel?.close();duel=undefined;});

it('protects a spent shot and an injured guard during a change of watch',()=>{
  const d=duel=new Duel(-128,-117,6);
  const defenders=d.spawner.spawnGroup('bonepicker',5,-148,-118,0,{level:6,tag:MARROW_HOLD,aggro:true});
  for(const e of defenders){e.sinceAggro=6;e.tdist=20;}
  const shot=retainContact(defenders[0],'ranged')!;
  releaseToken(defenders[0]);
  defenders[1].hp-=20;
  const arrivals=d.spawner.spawnGroup('jackal',3,-105,-108,0,{tag:MARROW_HOLD,aggro:true});
  expect(arrivals.map(e=>e.mode)).toEqual(['combat','combat','combat']);
  expect(defenders.map(e=>e.mode)).toEqual(['combat','combat','return','return','return']);
  expect(shot.live).toBe(true);
  shot.finish();
  for(const e of arrivals){e.sinceAggro=8;e.tdist=20;}
  defenders[2].aggro(false);
  expect(defenders[2].mode).toBe('return');
});

it.each([[false,false],[true,false],[true,true]])('keeps each wave in play, reverse %s, first Voice %s',(react,burst)=>{
  const d=duel=new Duel(-125,-123,6);
  let firstHits=0,casts=0;
  if(burst) {
    G.events.emit('story:flag',{flag:'ult_signal_burst',value:true});
    G.events.emit('world:spire',{id:'spire_erg',lit:true});
    G.events.on('combat:hit',e=>{if(e.attacker===d.player)firstHits++;});
    G.events.on('fx:spawn',e=>{if(e.kind==='signal_burst')casts++;});
  }
  const step=MAIN_QUEST.find(q=>q.id==='main_04_bones')!.steps.find(s=>s.id==='hold')!;
  const obj=step.objectives[0];
  if(obj.type!=='defend')throw Error('No defence');
  expect(MARROW_HOLD).toBe('main_04_bones:hold');
  const waves=obj.waves!;
  const entered=new Set<number>(),attacked=new Map<string,number>();
  const alive=new Map<number,number>();
  const ring=Array.from({length:10},(_,i)=>({x:-128+17*Math.sin(i*Math.PI/5),z:-118+17*Math.cos(i*Math.PI/5)}));
  let index=4,wave=0,peak=0,side=1,turns=0,nextTurn=0,far=0;
  const tells=new Set<object>();
  for(let i=0;i<75*30;i++){
    const p=d.motor.pos;
    while(wave<waves.length&&waves[wave].at<=i/30){
      const w=waves[wave++];
      const actors=d.spawner.spawnGroup(w.enemy,w.count,w.origin!.x,w.origin!.z,w.r,{level:6,rank:w.rank,tag:MARROW_HOLD,aggro:true});
      for(const a of actors)alive.set(a.id,w.at);
    }
    if(burst&&i%15===0&&(casts>0||enemies.some(e=>e.alive&&e.pos.distanceTo(p)<5)))d.tap('skill3');
    const danger=G.threats.warnings.find((w:{kind:string,remaining:number})=>
      ['dive','charge','javelin','leap'].includes(w.kind)&&w.remaining<.28);
    if(react&&danger&&i>=nextTurn){
      side*=-1;turns++;nextTurn=i+50;
      index=ring.reduce((k,q,n)=>Math.hypot(p.x-q.x,p.z-q.z)<Math.hypot(p.x-ring[k].x,p.z-ring[k].z)?n:k,0);
      d.hold('dash',false);
    }
    if(Math.hypot(p.x-ring[index].x,p.z-ring[index].z)<3.7)index=(index+ring.length+side)%ring.length;
    far=Math.max(far,Math.hypot(p.x+128,p.z+118));
    d.aim.set(ring[index].x,.9,ring[index].z);
    d.hold('dash',true);
    d.walk(0,1);
    d.frame();
    const chasing=enemies.filter(e=>e.mode==='combat'&&e.alive);
    peak=Math.max(peak,chasing.length);
    for(const e of chasing)entered.add(alive.get(e.id)!);
    for(const w of G.threats.warnings)if(!tells.has(w)){
      tells.add(w);attacked.set(w.kind,(attacked.get(w.kind)??0)+1);
    }
    if(!d.player.alive)break;
  }
  if(process.env.DUEL_TRACE)console.log('Pressure',peak,d.received,d.rpg.hp,entered,attacked,G.time.now,turns,far);
  if(burst) {
    expect(casts).toBe(1);
    expect(firstHits).toBeGreaterThan(0);
    expect(d.rpg.skillReady('signal_burst')).toBe(false);
    if(process.env.DUEL_TRACE)console.log('First Voice',firstHits,d.rpg.cooldownLeft('signal_burst'),d.rpg.counters.kills);
  }
  expect(peak).toBe(5);
  expect(tokenPeak.total).toBe(2);
  expect(entered).toEqual(new Set(waves.map(w=>w.at)));
  expect(attacked.has('charge')).toBe(true);
  if(react){
    expect(turns).toBeGreaterThan(3);
    expect(d.player.alive).toBe(true);
    expect(far).toBeLessThan(24);
  }else expect(d.received).toBeGreaterThan(0);
});
