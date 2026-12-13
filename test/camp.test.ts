import { Scene } from 'three';
import { afterEach,beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { addStaticBox,initPhysics } from '../src/core/physics';
import { TerrainData } from '../src/world/height';
import { Duel } from './duel';

// Isolate the service boundary from cover, pack wander and navigation.
// The actual terrain, dressing and streamed packs are in erg-route.
let d:Duel;
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(100,-1,132,44,1,44);
  G.physics.step();
},30000);
afterEach(()=>{d?.close();G.interact=undefined;});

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
  d.motor.teleport(98.75,.1,132.84);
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
},30000);
