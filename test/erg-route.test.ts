import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { SPAWN_POINTS } from '../src/enemies/spawnTable';
import { ARCHES, POOL, POI } from '../src/world/zone';
import { Mesh, Raycaster, Vector3 } from 'three';
import type { GrapplePoints } from '../src/combat/grapplePoints';
import { raycastWorld, stampOfWorld } from '../src/core/physics';
import { inWater, validSpawn } from '../src/enemies/util';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { ERG_REST } from '../src/worldlogic/sites';
import { Routes } from '../src/worldlogic/routes';
import { THREADNEEDLE_TRAVERSE } from '../src/world/razorTrail';
import { Camels } from '../src/mounts/camels';
import { Story } from '../src/quests/story';
import { PULPIT_HOIST } from '../src/world/pulpitHoist';
import { Duel } from './duel';
import { buildWorld } from './world';

const points=[[-128,116],[-126,125],[-128,133],[-130.7,141.9],[-138,150],[-149,162],[-164,179],[-174,194]];
beforeAll(async()=>{await buildWorld()},90_000);

it('keeps every corner of the worn Threadneedle throat facing its neighbours',()=>{
  const geo=(G.scene.getObjectByName('threadneedle') as Mesh).geometry;
  const p=geo.attributes.position,n=geo.attributes.normal,index=geo.index!;
  let least=1;
  const x=new Vector3(),a=new Vector3(),b=new Vector3(),normal=new Vector3();
  for(let i=0;i<index.count;i+=3){
    x.fromBufferAttribute(p,index.getX(i));
    a.fromBufferAttribute(p,index.getX(i+1)).sub(x);
    b.fromBufferAttribute(p,index.getX(i+2)).sub(x);
    a.cross(b).normalize();
    for(let j=0;j<3;j++){
      least=Math.min(least,a.dot(normal.fromBufferAttribute(n,index.getX(i+j))));
    }
  }
  expect(least).toBeGreaterThan(0);
});

for(const {id} of ARCHES) it(`shows the same ${id} landing the whip hits`,()=>{
  const mesh=G.scene.getObjectByName(id) as Mesh;
  const grip=(G.grapplePoints as GrapplePoints).list.find(a=>a.src===id)!.pos;
  // Rendering drops back faces. Physics also sees a crown wound inside out.
  const eye=grip.clone();
  eye.y+=5;
  const visible=new Raycaster(eye,new Vector3(0,-1,0)).intersectObject(mesh,false)[0];
  const hit=raycastWorld(eye.x,eye.y,eye.z,0,-1,0,8);
  if(process.env.DUEL_TRACE)console.log(id,stampOfWorld(),hit.t-5,hit.ny,visible?.distance);
  expect(hit.hit).toBe(true);
  expect(hit.surface).toBe('rock');
  expect(visible.distance).toBeCloseTo(hit.t,4);
  expect(visible.face!.normal.y).toBeGreaterThan(.7);
  expect(hit.ny).toBeGreaterThan(.7);
  expect(hit.t-5).toBeGreaterThan(.05);
  expect(hit.t-5).toBeLessThan(1.5);
});

it('Continue and Jun remain quiet when ordinary packs stream into Saltcutter Camp',()=>{
  const d=new Duel(98.75,132.84,8,[],30,513);
  const p=SPAWN_POINTS.find(s=>s.id==='str_e1')!;
  const aggro:string[]=[];
  G.events.on('actor:aggro',e=>aggro.push((e.actor as any).packId));
  try{
    expect(validSpawn(p.x,p.z)).toBe(true);
    d.player.restSave().load({stop:'rest_saltcutters',town:true},{sameWorld:true} as any);
    expect(Math.hypot(d.motor.pos.x-100,d.motor.pos.z-132)).toBeLessThanOrEqual(6);
    d.spawner.suppressed=false;
    d.frame(240);
    d.motor.teleport(104,G.terrain.heightAt(104,129)+.12,129);
    d.frame(300);
    expect(aggro).toEqual([]);
    expect(d.received).toBe(0);
    expect(G.threats.count).toBe(0);
  }finally{d.close();}
},30000);

it('a live charge stops at the fire, while a quest defender can still fight',()=>{
  const d=new Duel(89,132,8);
  try{
    const e=d.spawn({id:'strider',x:78,z:132,yaw:-Math.PI/2,level:8,pointId:'str_e1'});
    e.aimPoint(d.aim);
    d.until(()=>e.atkPh===2 && e.atk?.id==='charge' && e.pos.x>81);
    expect(G.threats.count).toBe(1);
    d.motor.teleport(98.75,G.terrain.heightAt(98.75,132.84)+.1,132.84);
    d.frame();
    expect(e.mode).toBe('return');
    expect(G.threats.count).toBe(0);
    expect(e.hitPlayer(1,'crush',1,1)).toBe(false);
    expect(d.received).toBe(0);
    const [quest]=d.spawner.spawnGroup('strider',1,89,132,0,{level:8,tag:'defend',aggro:true});
    expect(quest.mode).toBe('combat');
    expect(G.threats.eligible(e)).toBe(false);
    G.events.emit('combat:shoot',{attacker:d.player,weapon:'bow_horn'});
    expect(G.threats.eligible(e)).toBe(true);
    G.events.emit('world:interact',{id:'rest_saltcutters',kind:'campfire'});
    expect(G.threats.eligible(e)).toBe(false);
  }finally{d.close();}
},30000);

it('keeps the optional nests on valid ground including the guaranteed rare',()=>{
  for(const id of ['sk_erg_2','jk_erg_1','jk_erg_2','ray_razor','ray_erg_2','bur_erg_2','bur_erg_4']) {
    const p=SPAWN_POINTS.find(s=>s.id===id)!;
    expect(validSpawn(p.x,p.z,{sand:p.enemy==='burrower',flyer:p.enemy==='duneray'}),id).toBe(true);
    if(id==='sk_erg_2')expect(p.rare).toBe(true);
  }
});

it.each([5,55,159,162,275,551,817])('takes the high road without waking the nests, seed %i',seed=>{
  const d=new Duel(-128,116,3,[],30,seed);
  d.spawner.suppressed=false;
  const set=new Set<string>();
  G.events.on('actor:aggro',e=>set.add(e.actor.packId));
  try{
    d.motor.teleport(-156,G.terrain.heightAt(-156,78)+.1,78);
    d.frame(93);
    d.motor.teleport(-128,G.terrain.heightAt(-128,116)+.1,116);
    for(const [x,z] of points){
      d.aim.set(x,21,z);
      d.walk(0,1);
      d.until(()=>Math.hypot(d.motor.pos.x-x,d.motor.pos.z-z)<1.3 || !d.player.alive,8);
      if(!d.player.alive)break;
    }
    expect(d.received).toBe(0);
    expect(Array.from(set)).toEqual([]);
  }finally{d.close();}
},30000);

it('checks both water lines for spawn, fallback and pursuit, and leaves the nearby nest intact',()=>{
  const {x,z}=POI.mirror_pool;
  const d=new Duel(218,-28,11,[],30,222);
  try {
    const p=SPAWN_POINTS.find(p=>p.id==='rai_pool')!;
    const unit=d.spawn({id:p.enemy,x:p.x,z:p.z,level:11});
    expect(inWater(p.x,p.z)).toBe(false);
    for(const water of [POOL,POI.mirror_pool]) {
      expect(inWater(water.x,water.z)).toBe(true);
      expect(validSpawn(water.x,water.z)).toBe(false);
      expect(unit.canStand(water.x,water.z,water.x,water.z)).toBe(false);
    }
    expect(d.spawner.spawnGroup(p.enemy,1,x,z,0)).toHaveLength(0);
    expect(d.spawner.spawnGroup(p.enemy,1,p.x,p.z,0)).toHaveLength(1);
  }finally{d.close();}
});

it.each([5, 55, 817])('the fire stays outside actual guard and roaming aggro, seed %i', seed => {
  const { x, z } = ERG_REST;
  const duel = new Duel(x, z, 4, [], 30, seed);
  duel.spawner.suppressed = false;
  const alerted = new Set<string>();
  G.events.on('actor:aggro', ({ actor }) => alerted.add(actor.packId));
  const guardStep = MAIN_QUEST.find(q => q.id === 'main_03_first_voice')!.steps.find(s => s.id === 'spire_fight')!;
  try {
    const guards = guardStep.onStart!.flatMap(a => a.do === 'spawn'
      ? duel.spawner.spawnGroup(a.enemy, a.count, a.x, a.z, a.r, { tag: a.tag, level: a.level, aggro: a.aggro ?? true }) : []);
    expect(guards).toHaveLength(8);
    duel.frame(220);
    expect(Array.from(alerted)).toEqual([]);
    expect(duel.received).toBe(0);
    expect(duel.motor.grounded).toBe(true);
  } finally { duel.close(); }
}, 30000);

it('the earned windlass stop survives both patrol turns after Continue',()=>{
  const {landing:p,lowerStop}=PULPIT_HOIST;
  const d=new Duel(p.x,p.z,13,[],30,498);
  const story=G.story;
  try{
    G.camels=new Camels();
    G.story=new Story();
    G.story.set('rusk_defeated');
    G.story.set('spire_lit:spire_redwall');
    const aggro:string[]=[];
    G.events.on('actor:aggro',e=>aggro.push((e.actor as any).packId));
    d.player.restSave().load({stop:lowerStop,town:true},{sameWorld:true} as any);
    expect(d.player.restSave().save()).toMatchObject({stop:lowerStop});
    d.spawner.suppressed=false;
    let closest=Infinity,who='';
    const active=new Set<string>();
    for(let i=0;i<90;i++){
      d.frame(30);
      for(const actor of G.actors.list) {
        if(!actor.alive || actor.faction!=='hostile')continue;
        const dist=actor.pos.distanceTo(d.player.pos);
        const pack=(actor as any).packId;
        active.add(pack);
        if(dist<closest){closest=dist;who=pack;}
      }
    }
    if(process.env.DUEL_TRACE)console.log('windlass',d.motor.pos,who,closest,aggro,[...active]);
    expect(active.has('rdr_rd_1')||active.has('rdr_rw_3')).toBe(true);
    expect(active.has('elite:captain_rusk')).toBe(false);
    expect(closest,who).toBeGreaterThan(14);
    expect(aggro).toEqual([]);
    expect(d.received).toBe(0);
  }finally{
    d.close();G.camels=undefined;G.story=story;
  }
},30_000);


it.each([[-112.35,119.06],[-113.0,117.7],[-107.9,117.6],[-117.95,103.1]])('recovers from the actual Threadneedle slip on foot at (%f,%f)', (x,z) => {
  const previous = { dungeon:G.dungeon, camels:G.camels };
  const d = new Duel(x,z,3,[],60);
  G.dungeon = { inside:false };
  G.camels = { riding:false };
  const routes = new Routes(), p = d.motor.pos;
  const purpose = { x: -176, z: 196, name:'Clear the spire grounds', near:25 };
  try {
    expect(G.terrain.isLooseSand(-113.0,113.0)).toBe(true);
    expect(G.terrain.isLooseSand(-114.0,119.55)).toBe(false);
    let used = false;
    for(let i=0; i<60*13 && Math.hypot(p.x+126,p.z-125)>2; i++) {
      const course = routes.routeTo(purpose)!;
      expect(course.blocked, p.toArray().join(',')).toBe(false);
      const next = course.next;
      used ||= next.id === 'threadneedle_traverse';
      d.aim.set(next.x,p.y+1.55,next.z);
      d.walk(0,1);
      d.frame();
    }
    expect(used).toBe(true);
    expect(Math.hypot(p.x+126,p.z-125),p.toArray().join(',')).toBeLessThan(2.5);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
  } finally {
    d.close();
    Object.assign(G, previous);
  }
},30_000);

it('walks back down the stone traverse without taking away the nearby slide', () => {
  const [x,z] = THREADNEEDLE_TRAVERSE.at(-1)!;
  const d = new Duel(x,z,3,[],60), p = d.motor.pos;
  try {
    for(const [tx,tz] of [...THREADNEEDLE_TRAVERSE].reverse().slice(1)) {
      d.aim.set(tx,p.y+1.55,tz);
      d.walk(0,1);
      d.until(() => Math.hypot(p.x-tx,p.z-tz) < .92,5);
      expect(d.motor.grounded).toBe(true);
      expect(d.motor.state).toBe('ground');
    }
    expect(G.terrain.isLooseSand(-114,113)).toBe(true);
    expect(G.terrain.isLooseSand(-116,120)).toBe(false);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
  } finally { d.close(); }
},30_000);

it.each([[-100.57,112.80],[-102.14,115.62],[-102.87,106.2]])('walks around the far arch pier and reaches the Erg runout from (%f,%f)', (x,z) => {
  const previous = { dungeon:G.dungeon, camels:G.camels };
  const d = new Duel(x,z,3,[],60);
  G.dungeon = { inside:false };
  G.camels = { riding:false };
  const routes = new Routes(), p = d.motor.pos;
  const purpose = { x:-176, z:196, name:'Clear the spire grounds', near:25 };
  const stations = new Set<string>();
  try {
    for (let i=0; i<60*16 && Math.hypot(p.x+126,p.z-125)>2; i++) {
      const route = routes.routeTo(purpose)!;
      expect(route.blocked,p.toArray().join(',')).toBe(false);
      const next = route.next;
      if (next.id) stations.add(next.id);
      d.aim.set(next.x,p.y+1.55,next.z);
      d.walk(0,1);
      d.frame();
    }
    expect([...stations]).toEqual(['threadneedle_arc','threadneedle_traverse']);
    expect(Math.hypot(p.x+126,p.z-125),p.toArray().join(',')).toBeLessThan(2.5);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
  } finally {
    d.close();
    Object.assign(G,previous);
  }
},30_000);
