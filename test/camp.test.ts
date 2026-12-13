import { Scene } from 'three';
import { afterEach,beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { addStaticBox,initPhysics } from '../src/core/physics';
import { PULPIT_HOIST } from '../src/world/pulpitHoist';
import { Dialogue } from '../src/quests/dialogue';
import { Story } from '../src/quests/story';
import { SPAWN_POINTS } from '../src/enemies/spawnTable';
import { validSpawn } from '../src/enemies/util';
import { surveyHeightAt, TerrainData } from '../src/world/height';
import { Duel } from './duel';

// Isolate the service boundary from cover, pack wander and navigation.
// The actual terrain, dressing and streamed packs are in erg-route.
let d:Duel | undefined;
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(190,-1,-2,57,1,42);
  addStaticBox(100,-1,132,44,1,44);
  addStaticBox(-64,-1,-184,60,1,54);
  G.physics.step();
},30000);
afterEach(()=>{d?.close();d=undefined;G.interact=G.happenings=G.story=G.dialog=G.quests=undefined;});

it.each([[98.75,132.84],[104,129]])('a grazing Strider leaves the fire at %s, %s alone',(x,z)=>{
  d=new Duel(x,z,8);
  const e=d.spawn({id:'strider',x:x-8,z,yaw:-Math.PI/2,level:8,pointId:'str_e1'});
  d.frame(120);
  expect(e.mode).toBe('idle');
  expect(d.received).toBe(0);
  d.motor.teleport(89,.1,132);
  d.frame();
  e.aggro(false);
  expect(e.mode).toBe('combat');
},30000);

it('a fire settled east of the original spot follows the live keeper',()=>{
  d=new Duel(111,132,8);
  const e=d.spawn({id:'strider',x:98,z:132,yaw:-Math.PI/2,level:8,pointId:'str_e1'});
  G.interact={get:(id:string)=>id==='rest_saltcutters'?{x:111,z:132,gy:0}:undefined};
  d.frame();
  expect(G.threats.eligible(e)).toBe(false);
  d.motor.teleport(100,.1,132);
  d.frame();
  expect(G.threats.eligible(e)).toBe(true);
},30000);

it('a committed charge loses its attack lease when the courier enters the fire circle',()=>{
  d=new Duel(89,132,8);
  const e=d.spawn({id:'strider',x:78,z:132,yaw:-Math.PI/2,level:8,pointId:'str_e1'});
  d.until(()=>e.atkPh===2 && e.atk?.id==='charge' && e.pos.x>81);
  expect(G.threats.count).toBe(1);
  expect(G.threats.pressing).toBe(true);
  d.motor.teleport(98.75,.1,132.84);
  d.frame();
  expect(e.mode).toBe('return');
  expect(G.threats.count).toBe(0);
  expect(e.hitPlayer(1,'crush',1,1)).toBe(false);
  expect(d.received).toBe(0);
  expect(G.threats.pressing).toBe(false);
  d.frame(210);
  expect(d.combat.inCombat).toBe(false);
  const [quest]=d.spawner.spawnGroup('strider',1,89,132,0,{level:8,tag:'defend',aggro:true});
  expect(quest.mode).toBe('combat');
  expect(G.threats.eligible(e)).toBe(false);
  G.events.emit('combat:shoot',{attacker:d.player,weapon:'bow_horn'});
  expect(G.threats.eligible(e)).toBe(true);
  G.events.emit('world:interact',{id:'rest_saltcutters',kind:'campfire'});
  expect(G.threats.eligible(e)).toBe(false);
},30000);

it('backs the marksman and grazers away from the keepers on suitable terrain',()=>{
  // These three sites are outside the later grade edits. Sample only the
  // survey vertices that contribute to slopeAt there.
  const t=G.terrain;
  try{
    G.terrain=Object.create(t);
    G.terrain.heightAt=surveyHeightAt;
    for(const id of ['mk_narrows','str_glass_2','str_e1']) {
      const p=SPAWN_POINTS.find(({id:slot})=>slot===id)!;
      if(process.env.DUEL_TRACE)console.log(id,p.x,p.z,surveyHeightAt(p.x,p.z),G.terrain.slopeAt(p.x,p.z));
      expect(validSpawn(p.x,p.z),id).toBe(true);
      for(const [x,z] of [[164,74],[168,76],[100,132],[104,129]]){
        expect(Math.hypot(p.x-x,p.z-z)-p.r).toBeGreaterThan(34);
      }
    }
  }finally{G.terrain=t;}
});

it('empties only the idle roost, leaving the event flock and a live attack intact',()=>{
  d=new Duel(-64,-149,9);
  const roost=d.spawner.points.find(o=>o.def.id==='kite_roost')!;
  // Keep the ambient point under study independent of distant encounters.
  for(const p of d.spawner.points)if(p!==roost)p.blockUntil=900;
  d.spawner.suppressed=false;
  d.frame(3);
  expect(roost.members.length).toBe(2);
  const e=roost.members[0];
  e.aggro(false);
  expect(e.mode).toBe('combat');
  G.happenings={active:{id:'kite_migration'}};
  const tag='hap_kite_migration';
  const [flock]=d.spawner.spawnGroup('kite',1,-110,-182,0,{tag});
  d.frame(9);
  expect(e.alive).toBe(true);
  for(const o of roost.members)o.startReturn();
  d.until(()=>roost.members.length===0,1);
  expect(roost.live).toBe(false);
  d.frame(14);
  expect(roost.members).toEqual([]);
  expect(flock.alive).toBe(true);
  expect(roost.remaining).toBe(2);
  expect(d.spawner.stats.killed).toBe(0);
  G.happenings.active=null;
  d.frame(10);
  expect(roost.members.length).toBe(2);
  expect(flock.alive).toBe(true);
},30000);

it('keeps the windlass and Red Gate turns clear of the static Banner patrols',()=>{
  d=new Duel(126,4,10);
  const t=G.terrain;
  try{
    G.terrain=Object.create(t);
    G.terrain.heightAt=surveyHeightAt;
    const foot=PULPIT_HOIST.landing;
    for(const id of ['mk_rw_1','rai_rw_1','rai_narrows','rai_gate','rdr_rd_1','rdr_rw_2','rdr_rw_3']){
      const p=SPAWN_POINTS.find(p=>p.id===id)!;
      if(process.env.DUEL_TRACE)console.log(id,foot,p.x,p.z,validSpawn(p.x,p.z));
      expect(validSpawn(p.x,p.z),id).toBe(true);
      const away=p.enemy==='rider'?36:p.enemy==='marksman'?44:24;
      const clear=(x:number,z:number,r=0)=>{
        expect(Math.hypot(x-foot.x,z-foot.z)-r).toBeGreaterThan(away);
        expect(Math.hypot(x-190,z+2)-r).toBeGreaterThan(20);
      };
      clear(p.x,p.z,p.r);
      if(id.startsWith('mk_'))continue;
      const e=d.spawn({id:p.enemy,x:p.x,z:p.z,pointId:id});
      expect(e.bs.patrol).toBe(true);
      const {ax,az,bx,bz}=e.bs;
      for(let k=0;k<=20;k++)clear(ax+(bx-ax)*k/20,az+(bz-az)*k/20);
    }
  }finally{G.terrain=t;}
});

it('keeps Rusk out of the restored gate without closing his memory or an earlier hunt',()=>{
  G.story=new Story();
  d=new Duel(180,-2,10);
  const point=d.spawner.points.find(o=>o.def.id==='elite:captain_rusk')!;
  for(const p of d.spawner.points)if(p!==point)p.blockUntil=900;
  G.story.set('rusk_defeated');
  d.spawner.suppressed=false;
  d.frame(16);
  expect(point.live).toBe(false);
  expect(d.spawner.spawnElite('captain_rusk')).toBeNull();
  const [memory]=d.spawner.spawnGroup('captain_rusk',1,190,-2,0,{tag:'memory_rusk',rank:'elite',aggro:true});
  d.frame(14);
  expect(memory.alive && memory.inCombat).toBe(true);
  expect(point.members).toHaveLength(0);
  d.spawner.despawnTag('memory_rusk');
  G.story.reset();
  G.story.set('rusk_unseated');
  d.frame(36);
  expect(point.members).toHaveLength(1);
  expect(point.members[0].mounted).toBe(true);
});

it('keeps Jun and the Saltcutters fire quiet against the golem excursion only',()=>{
  d=new Duel(102.75,129.05,9);
  d.frame();
  const [golem,glass]=['golem','glassling'].map(id=>d!.spawner.spawnGroup(id,1,108,135,0,{level:9,tag:'ms06_golems',aggro:true})[0]);
  d.frame(35);
  expect([golem.mode,glass.mode]).toEqual(['idle','idle']);
  d.motor.teleport(104,.1,148);
  d.frame();
  golem.aggro(false);glass.aggro(false);
  expect([golem.mode,glass.mode]).toEqual(['combat','combat']);
  d.motor.teleport(102.75,.1,129.05);
  d.frame();
  expect([golem.mode,glass.mode]).toEqual(['idle','idle']);
  G.events.emit('combat:swing',{attacker:d.player} as any);
  expect(G.threats.eligible(golem)).toBe(true);
});

it('holds pursuit and scripted damage over a chained dialogue, then returns control',()=>{
  d=new Duel(90,136,9);
  const talk=G.dialog=new Dialogue();
  let index=0;
  G.quests={
    pendingTalks:()=>index<2?[{kind:'main',questId:'jun',open:true,direct:true,index,
      obj:{say:{pages:[index?'Storm':'Salt']}}}]:[],
    completeTalk:()=>index++,
    availableAt:()=>[],
  };
  const [current,newcomer]=d.spawner.spawnGroup('jackal',2,86,136,0,{level:9});
  d.frame();
  current.aggro(false);
  current.hp-=8;
  const hp=current.hp;
  expect(talk.start('jun')).toBe(true);
  expect(talk.current?.text).toBe('Salt');
  expect(G.threats.eligible(current)).toBe(false);
  expect(d.player.takeDamage({attacker:null,amount:43,kind:'shock'}).dealt).toBe(0);
  talk.advance();
  expect(talk.current?.text).toBe('Storm');
  d.frame(60);
  newcomer.aggro(false);
  expect(newcomer.mode).toBe('idle');
  expect(current.mode).toBe('combat');
  expect(current.hp).toBe(hp);
  expect(current.hitPlayer(1,'crush',2,1)).toBe(false);
  expect(d.received).toBe(0);
  talk.advance();
  expect(talk.isOpen).toBe(false);
  newcomer.aggro(false);
  expect(newcomer.mode).toBe('combat');
  expect(d.player.takeDamage({attacker:null,amount:43,kind:'shock'}).dealt).toBe(0);
  d.frame(35);
  expect(d.player.takeDamage({attacker:null,amount:43,kind:'shock'}).dealt).toBeGreaterThan(0);
});
