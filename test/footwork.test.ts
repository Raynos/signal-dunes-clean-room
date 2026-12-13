// A level court separates transit and timing from the grade of the desert.
// Same input driver, cooldowns, capsule, target selection and combat rolls
// as the open-world tests. One wall and one drop catch air hits.
import { Scene } from 'three';
import { afterEach,beforeAll,describe,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { addStaticBox,initPhysics } from '../src/core/physics';
import { Actor } from '../src/entities/actor';
import { TerrainData } from '../src/world/height';
import { Duel } from './duel';

class Post extends Actor {
  kind='enemy';
  level=13;
  hp=12000;
  maxHp=12000;
  update() {}
}
let d:Duel;
const trace=(...args:unknown[])=>{if(process.env.DUEL_TRACE) console.log(...args);};
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(-140,-1,20,42,1,44);
  addStaticBox(-157,2,17,.84,2,.28);
  addStaticBox(-125,18,23,3,18,1.7);
  G.physics.step();
},30000);
afterEach(()=>{d?.close()});

function ready(kit:string,hz:number,range:number,x=-140,y=0,z=20) {
  d=new Duel(x,z,13,[kit],hz,22,y);
  d.frame(4);
  const p=new Post();
  p.pos.set(x,y,z-range);
  G.actors.add(p);
  p.aimPoint(d.aim);
  d.combat.lockOn(p);
  const contacts:number[]=[];
  const clock:number[]=[];
  const rings:number[][]=[];
  const start=d.motor.pos.clone();
  G.events.on('combat:hit',h=>{
    if(h.attacker!==d.player || h.target!==p)return;
    contacts.push(start.z-d.motor.pos.z);
    clock.push(G.time.now);
  });
  G.events.on('fx:spawn',e=>{
    if(e.kind==='shock')rings.push([e.y,d.motor.pos.y,+d.motor.grounded,G.time.now,d.motor.pos.z]);
  });
  return {p,contacts,clock,rings,start};
}

describe.each([30,60,120])('footwork at %d Hz',hz=>{
  it.each(['spear_bonetip','maul_glass'])('%s lands on support before dealing damage',kit=>{
    const spear=kit.startsWith('spear');
    const {p,rings,contacts,start}=ready(kit,hz,4);
    d.tap(spear?'skill2':'skill1');
    d.frame();
    let peak=0,air=0;
    for(let i=0;i<hz*1.8;i++){
      d.frame();
      if(!d.motor.grounded){
        air++;peak=Math.max(peak,d.motor.pos.y-start.y);
        expect(contacts).toHaveLength(0);
        expect(rings).toHaveLength(0);
      }
    }
    trace(kit,hz,'travel',start.z-d.motor.pos.z,'air',air/hz,'peak',peak,'ring',rings,contacts);
    expect(peak).toBeGreaterThan(spear?1.5:.56);
    expect(air/hz).toBeLessThan(.75);
    expect(contacts).toHaveLength(1);
    expect(rings).toHaveLength(1);
    expect(rings[0][0]).toBeCloseTo(rings[0][1],3);
    expect(rings[0][2]).toBe(1);
    expect(contacts[0]).toBeCloseTo(start.z-rings[0][4],3);
    if(spear)expect(rings[0][4]).toBeLessThan(p.pos.z-p.radius);
    else expect(rings[0][4]).toBeGreaterThan(p.pos.z+p.radius);
    expect(d.combat.action).toBeNull();
  });

  it.each(['scimitar_saltsteel','daggers_kris'])('%s follows the actual crossing',kit=>{
    const {contacts,p,clock}=ready(kit,hz,4);
    const dag=kit.startsWith('daggers');
    d.tap(dag?'skill1':'skill2');
    d.frame(hz);
    trace('pass',kit,hz,contacts,clock,d.motor.pos,p.pos);
    expect(contacts).toHaveLength(dag?2:1);
    expect(contacts[0]).toBeGreaterThan(2);
    if(dag)expect(contacts[1]).toBeGreaterThan(contacts[0]);
    expect(d.motor.pos.z).toBeLessThan(p.pos.z-p.radius);
  });

  it('carries four turning cuts over the authored three metres',()=>{
    const {contacts}=ready('scimitar_saltsteel',hz,2);
    d.tap('skill1');
    d.frame(hz*2);
    trace('turn',hz,contacts,d.motor.pos);
    expect(contacts).toHaveLength(4);
    expect(contacts[0]).toBeCloseTo(0,1);
    expect(contacts[3]).toBeGreaterThan(2.5);
    // The capsule sweeps along a solid surface and may spend some
    // travel getting past its contact margin, especially at 120 Hz.
    expect(Math.abs(d.motor.pos.z-17)).toBeLessThan(.21);
  });
});

it('a wall cuts the travelling edges short',()=>{
  const {contacts}=ready('daggers_kris',60,4,-157);
  d.tap('skill1');
  d.frame(60);
  expect(contacts).toHaveLength(0);
  expect(d.motor.pos.z).toBeGreaterThan(17.26);
});

it('a slide carries the maul to a distant plate and through a second launch',()=>{
  const {rings,contacts,start}=ready('maul_glass',60,8);
  d.motor.impulse(0,0,-13);
  d.hold('slide',true);
  d.frame(4);
  expect(d.motor.state).toBe('slide');
  d.tap('skill1');
  d.until(()=>rings.length>0,1.4);
  const distance=start.z-rings[0][4];
  trace('carried',distance,rings,contacts,d.motor.vel);
  expect(distance).toBeGreaterThan(6);
  expect(contacts).toHaveLength(1);
  expect(d.motor.state).toBe('slide');
  d.tap('jump');
  d.frame(2);
  expect(d.motor.state).toBe('air');
  expect(d.motor.vel.z).toBeLessThan(-5);
});

it('a vault off a high drop spends the move and loses protection before it lands',()=>{
  const {rings,contacts}=ready('spear_bonetip',60,5,-125,36,23);
  d.tap('skill2');
  d.frame(56);
  trace('high',d.combat.action,d.motor.state,d.motor.pos);
  expect(d.motor.state).toBe('air');
  expect(d.combat.iframes).toBe(false);
  d.frame(50);
  expect(d.combat.action).toBeNull();
  expect(rings).toHaveLength(0);
  expect(contacts).toHaveLength(0);
});

it.each(['brace','away','late','wrong kit'])('charging Longhorn meets %s',choice=>{
  d=new Duel(-140,20,13,[choice==='wrong kit'?'scimitar_saltsteel':'spear_bonetip'],60);
  const e=d.spawn({id:'old_longhorn',x:-140,z:9,yaw:Math.PI});
  e.aimPoint(d.aim);
  d.until(()=>e.atk?.id==='charge'&&e.atkPh===1);
  if(choice==='away')d.motor.yaw=Math.PI;
  else d.combat.lockOn(e);
  if(choice==='late')d.until(()=>e.atkPh===2 && e.tdist<5);
  d.hold('attack',true);
  d.until(()=>e.bs.braced || d.received>0 || e.atkPh===3,4);
  d.frame(5);
  trace(choice,e.bs,e.atkPh,e.exposedT,d.dealt,d.received,d.motor.pos,d.combat.action);
  if(choice==='brace'){
    expect(e.bs.braced).toBe(true);
    expect(e.bs.snapped).toBe(false);
    expect(d.received).toBe(0);
    expect(d.dealt).toBeGreaterThan(0);
    expect(e.exposedT).toBeGreaterThan(1);
    expect(e.exposedT).toBeLessThan(2);
    expect(d.motor.pos.z).toBeGreaterThan(19);
  }else{
    expect(e.bs.braced).toBe(false);
    expect(d.received).toBeGreaterThan(0);
  }
});
