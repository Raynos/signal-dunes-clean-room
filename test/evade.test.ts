import { Scene } from 'three';
import { afterEach,beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { addStaticBox,initPhysics } from '../src/core/physics';
import { TerrainData } from '../src/world/height';
import { fireAt } from '../src/enemies/shots';
import { addHazard,hazardCount } from '../src/enemies/hazards';
import { hurtPlayer,snapPlayer } from '../src/boss/util';
import { Duel } from './duel';

let d:Duel;
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(96,-1,-2,43,1,42);
  G.physics.step();
},30000);
afterEach(()=>d.close());

function exercise(hz=30){
  d=new Duel(96,-2,10,undefined,hz,42,0);
  const evaded:number[]=[];
  G.events.on('combat:evaded',p=>evaded.push(p.attacker.id));
  d.frame(3);
  return evaded;
}

it.each([30,60,120])('a real roll through a strider counts exactly once at %i Hz',hz=>{
  const evaded=exercise(hz);
  const e=d.spawn({id:'strider',x:96,z:-11,yaw:Math.PI});
  e.aggro(false);
  d.until(()=>e.atkPh===2 && e.tdist<7);
  expect(e.atk!.id).toBe('charge');
  expect(evaded).toEqual([]);
  d.hold('dash',true);
  d.until(()=>e.atkPh===3);
  expect(d.received).toBe(0);
  expect(evaded).toEqual([e.id]);
},30000);

it.each(['through','wide','grace','dry'])('one swept projectile · %s',path=>{
  const evaded=exercise(60);
  const e=d.spawn({id:'marksman',x:96,z:-16,yaw:Math.PI});
  d.hold('dash',true);
  d.until(()=>d.motor.invulnerable,1);
  if(path==='grace')d.player.invulnTime=1;
  G.projectiles.spawn({
    kind:'bolt',owner:e,hostile:true,x:96+(path==='wide'?3:0),y:.97,z:-5.2,
    vx:0,vy:0,vz:19,gravity:0,life:1,radius:.12,
    hit:{attacker:e,kind:'arrow',amount:path==='dry'?0:35},
  });
  d.frame(26);
  expect(d.received).toBe(0);
  expect(evaded).toEqual(path==='through'?[e.id]:[]);
});

it('a single lingering impact cannot strike the ending roll again',()=>{
  const evaded=exercise();
  const e=d.spawn({id:'raider',x:96,z:-12,yaw:Math.PI});
  d.hold('dash',true);
  d.until(()=>d.motor.invulnerable,1);
  addHazard({src:e,shape:'circle',delay:0,life:.77,x:96,z:-5,r:6,kind:'shock',mult:.5,knockback:1,stagger:.2,fxKind:''});
  expect(hazardCount()).toBe(1);
  d.frame(26);
  expect(d.received).toBe(0);
  expect(evaded).toEqual([e.id]);
  expect(hazardCount()).toBe(0);
});

it('reports a rejected boss impact at the contact, independent of cinematic cooldown',()=>{
  const evaded=exercise();
  const e=d.spawn({id:'raider',x:96,z:-12,yaw:Math.PI});
  d.hold('dash',true);
  d.until(()=>d.motor.invulnerable,1);
  d.player.onProjectileDodged();
  expect(evaded).toEqual([]);
  snapPlayer();
  expect(hurtPlayer(e,56,'shock')).toBe(false);
  expect(evaded).toEqual([e.id]);
});

it('the fallback shot clears the same body once, across two collision samples',()=>{
  const evaded=exercise(120);
  const e=d.spawn({id:'marksman',x:96,z:-12,yaw:Math.PI});
  d.hold('dash',true);
  d.until(()=>d.motor.invulnerable,1);
  const save=G.projectiles;
  try {
    G.projectiles=undefined;
    fireAt(e,96,1,-5.2,96,1,-1,{speed:19,gravity:0,mult:1,kind:'bolt',dmgKind:'arrow',life:.39});
  }finally{G.projectiles=save;}
  d.frame(58);
  expect(d.received).toBe(0);
  expect(evaded).toEqual([e.id]);
});

it('the cutting lip carries its source once even as the sand rises beneath the courier',()=>{
  const evaded=exercise();
  const e=d.spawn({id:'burrower',x:96,z:-12,yaw:Math.PI});
  d.hold('dash',true);
  d.until(()=>d.motor.invulnerable,1);
  let hits=0;
  G.wakes.cut({kind:'fin',source:e.id,x:96,z:-6,length:9,width:3,speed:18,height:1.2,
    yaw:Math.PI,crossRoad:true,onContact:()=>hits++});
  d.frame(20);
  expect(hits).toBe(0);
  expect(evaded).toEqual([e.id]);
});
