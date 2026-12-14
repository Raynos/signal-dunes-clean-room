import { Scene } from 'three';
import { afterEach,beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { addStaticBox,initPhysics } from '../src/core/physics';
import { TerrainData } from '../src/world/height';
import { addHazard,hazards,ringRadius } from '../src/enemies/hazards';
import { GroundShock } from '../src/render/groundShock';
import { Duel } from './duel';

let d:Duel;
const x=65,y=-54,z=134;
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(x,y-1,z,43,1,42);
  G.physics.step();
},30000);
afterEach(()=>d.close());

function floor(hz:number) {
  d=new Duel(x,z,12,undefined,hz,42,y);
  d.frame(3);
  return new GroundShock(new Scene());
}

it.each([30,60,120])('jumps a real Echo on the underground floor at %i Hz',hz=>{
  const draw=floor(hz);
  const e=d.spawn({id:'echo',x,z:z-4.9,y,yaw:Math.PI});
  let sparks=0;
  G.events.on('fx:spawn',ev=>{if(ev.kind==='spark')sparks++;});
  e.aggro(false);
  d.until(()=>hazards.length>0);
  const h=hazards[0];
  expect(h.shape).toBe('ring');
  expect(h.floor).toBeCloseTo(y,1);
  d.until(()=>ringRadius(h)>1.75);
  draw.update();
  expect(sparks).toBe(1);
  expect(draw.mesh.visible).toBe(true);
  d.hold('jump',true);
  d.until(()=>!hazards.length);
  draw.update();
  expect(d.received).toBe(0);
  expect(draw.mesh.visible).toBe(false);
});

it('draws both boundaries at the current radius through each Discord turn',()=>{
  const draw=floor(60);
  const e=d.spawn({id:'echo_discord',x,z:z-4.8,y,yaw:Math.PI});
  let marks=0;
  G.events.on('fx:telegraph',tell=>{
    if(!tell.sound)return;
    expect(tell.sound.floor).toBeCloseTo(y,3);
    expect(tell.sound.reverse).toBe(true);
    expect(tell.r).toBeCloseTo(8.2);
    marks++;
  });
  e.aggro(false);
  d.until(()=>e.atk?.id==='ring');
  d.aim.copy(e.pos);
  d.walk(0,-1);
  d.until(()=>hazards.length>0);
  const h=hazards[0];
  expect(h.reverse).toBe(true);
  expect(marks).toBe(1);
  const attrs=draw.mesh.geometry.attributes;
  for(const t of [.11,.60,.64,.78,.92,1.02,1.08,1.35,1.57]){
    d.until(()=>h.t>=t);
    draw.update();
    expect(draw.mesh.visible).toBe(true);
    const radius=(i:number)=>Math.hypot(attrs.position.getX(i)-h.x,attrs.position.getZ(i)-h.z);
    const dir=h.t>=.64 && h.t<1.04 ? -1 : 1;
    expect(radius(0)).toBeCloseTo(ringRadius(h)-dir*h.w,4);
    expect(radius(14)).toBeCloseTo(ringRadius(h)+dir*h.w,4);
    expect(attrs.position.getY(11)).toBeGreaterThan(h.floor!+.12);
  }
  expect(d.received).toBe(0);
});

it('the returning front catches a landing once',()=>{
  floor(60);
  const e=d.spawn({id:'echo_discord',x,z:z-4.8,y,yaw:Math.PI});
  e.aggro(false);
  d.until(()=>hazards.length>0);
  const h=hazards[0];
  d.until(()=>h.t>=.10);
  d.hold('jump',true);
  d.until(()=>d.received>0);
  expect(h.t).toBeGreaterThan(.64);
  expect(h.t).toBeLessThan(1.04);
  expect(hazards).toHaveLength(0);
});

it('interrupting the kite shortens the static and leaving clears it',()=>{
  const draw=floor(60);
  const e=d.spawn({id:'kite_storm',x,z:z-13,y,yaw:Math.PI});
  e.aggro(false);
  d.until(()=>hazards.length>0);
  const h=hazards[0];
  expect(h.shape).toBe('line');
  d.until(()=>h.t>=.36);
  draw.update();
  expect(draw.mesh.visible).toBe(false);
  e.interruptAttack();
  const end=h.r;
  d.frame(28);
  draw.update();
  expect(end).toBeGreaterThan(1);
  expect(end).toBeLessThan(12);
  expect(h.r).toBe(end);
  expect(draw.mesh.visible).toBe(true);
  e.startReturn();
  draw.update();
  expect(draw.mesh.visible).toBe(false);
  expect(d.received).toBe(0);
});

it.each([false,true])('the live static can be crossed by jumping (%s)',jump=>{
  const draw=floor(60);
  const e=d.spawn({id:'kite_storm',x,z:z-17,y,yaw:Math.PI});
  addHazard({src:e,shape:'line',delay:.3,life:1.9,x:x-7,z:z-4.1,r:14,w:1.6,yaw:-Math.PI/2,kind:'shock',jumpable:true,mult:.5,knockback:1,stagger:.2,fxKind:''});
  d.frame(21);
  draw.update();
  expect(draw.mesh.visible).toBe(true);
  d.aim.set(x,y+1,z-8);
  d.walk(0,1);
  d.frame(21);
  d.hold('jump',jump);
  d.frame(48);
  expect(d.received>0).toBe(!jump);
});

it('breaking a Discord stops the wave without the full signal bloom',()=>{
  floor(60);
  const e=d.spawn({id:'echo_discord',x,z:z-4.8,y,yaw:Math.PI});
  e.aggro(false);
  d.until(()=>e.atkPh===1&&e.actT>.71);
  expect(e.pose.beat).toBe('echo_ring');
  expect(e.pose.opening).toBeGreaterThan(.66);
  d.until(()=>hazards.length>0);
  const fx:string[]=[];
  G.events.on('fx:spawn',p=>fx.push(p.kind));
  expect(e.takeDamage({amount:100000,kind:'arrow',attacker:d.player}).killed).toBe(true);
  expect(fx).toContain('echo_break');
  expect(fx).toContain('glass_shards');
  expect(fx).not.toContain('signal');
  d.frame(3);
  expect(hazards).toHaveLength(0);
  expect(d.received).toBe(0);
});
