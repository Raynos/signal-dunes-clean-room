import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { TerrainData } from '../src/world/height';
import { Camel } from '../src/mounts/camel';
import { Camels } from '../src/mounts/camels';

beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(0,1,-4,20,1,.1);
  G.physics.step();
},30000);

beforeEach(()=>{
  G.events=new Events();
  G.camels={onImpact:Camels.prototype.onImpact,throwRider:vi.fn()};
});

function ride(x=0,z=20,dx=0,dz=-1){
  const c=new Camel({seed:7001,x,z,yaw:Math.atan2(-dx,-dz),role:'owned',name:'Patience'});
  c.playerRiding=true;
  c.state='player';
  G.camels.mounted=c;
  return c;
}

it.each([30,60,120])('outruns a runner at a trot and gathers into a gallop without changing road traffic at %i Hz',hz=>{
  for(const player of [true,false]){
    const c=ride(35,38);
    c.playerRiding=player;
    c.state=player?'player':'enemy';
    c.steer(0,-1,2);
    for(let i=0;i<hz*3;i++)c.update(1/hz);
    expect(c.speed).toBeCloseTo(player?7.5:5.5,5);
    expect(c.gait).toBe(2);
    expect(c.stamina).toBe(1);
    c.steer(0,-1,3);
    c.update(1/hz);
    expect(c.gather).toBeGreaterThan(0);
    for(let i=0;i<hz*2;i++)c.update(1/hz);
    expect(c.speed).toBeCloseTo(11.5,5);
    expect(c.stamina).toBeLessThan(1);
    expect(c.gait).toBe(3);
  }
});

it.each([30,60,120])('keeps the tangential velocity along a rail at %i Hz',hz=>{
  const c=ride(-17,1,.976,-.218);
  c.speed=11.5;
  c.steer(.976,-.218,3);
  let min=12;
  for(let i=0;i<2.6*hz;i++){
    c.update(1/hz);
    min=Math.min(min,c.speed);
    expect(c.pos.z).toBeGreaterThan(-3.34);
  }
  if(process.env.ROAD_TRACE)console.log('rail',hz,c.pos.toArray(),c.lastImpact,min);
  expect(c.lastImpact).toBeGreaterThan(2);
  expect(min).toBeGreaterThan(10);
  expect(c.pos.x).toBeGreaterThan(10);
  expect(G.camels.throwRider).not.toHaveBeenCalled();
});

it.each([30,60,120])('braces at a wall, turns away and reserves the unseat for a heavy combat hit at %i Hz',hz=>{
  const c=ride(0,6);
  c.speed=11.5;
  c.steer(0,-1,3);
  for(let i=0;i<hz*4;i++)c.update(1/hz);
  expect(c.lastImpact).toBeGreaterThan(10);
  expect(c.pos.z).toBeGreaterThan(-3.34);
  expect(c.pos.z).toBeLessThan(-2.12);
  expect(c.currentAction).not.toBe('stagger');
  c.steer(0,1,2);
  for(let i=0;i<3*hz;i++)c.update(1/hz);
  if(process.env.ROAD_TRACE)console.log('wall',hz,c.pos.toArray(),c.lastImpact,c.speed);
  expect(c.pos.z).toBeGreaterThan(3);
  expect(c.speed).toBeCloseTo(7.5,5);
  c.takeDamage({attacker:null,amount:1,kind:'blunt'});
  expect(G.camels.throwRider).not.toHaveBeenCalled();
  c.takeDamage({attacker:null,amount:41,kind:'blunt'});
  expect(G.camels.throwRider).toHaveBeenCalledTimes(1);
});
