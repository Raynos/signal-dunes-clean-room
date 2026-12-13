// The Choir court is isolated from dungeon scenery so these checks can
// sample both sides of the conductor and every sub-step of a passing skill.
import { Scene } from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { Cantor } from '../src/boss/cantor';
import { UNDERCROFT_LAYOUT as L } from '../src/dungeon/layout';
import { HERO } from '../src/core/openGround';
import { TerrainData } from '../src/world/height';
import { Duel } from './duel';

let d:Duel, c:Cantor;
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(64,-87,166,29,1,29);
  G.physics.step();
});
afterEach(()=>{
  G.dungeon=G.boss=undefined;
  c.dispose();
  d.close();
});

function enter(hz:number,kit='scimitar_duskfang') {
  d=new Duel(64,169,13,[kit],hz,22,-86);
  c=new Cantor(L.arena);
  c.pos.set(64,-86,166);
  G.actors.add(c);
  G.dungeon={inside:true,cantor:c};
  G.boss={active:true,id:'cantor'};
  c.awaken();
  c.aimPoint(d.aim);
  d.combat.lockOn(c);
  d.until(()=>c.state==='fight');
}

function gap() {
  return Math.hypot(c.pos.x-d.motor.pos.x,c.pos.z-d.motor.pos.z)-HERO.radius-c.radius;
}

describe.each([30,60,120])('foot contact in the Choir at %d Hz',hz=>{
  it('keeps all four close Dervish cuts and a held advance outside the planted feet',()=>{
    enter(hz);
    let cuts=0;
    G.events.on('combat:hit',p=>{if(p.attacker===d.player && p.target===c)cuts++;});
    d.tap('skill1');
    d.walk(0,1);
    let closest=Infinity;
    for(let i=0;i<hz*1.5;i++){
      d.frame();
      closest=Math.min(closest,gap());
    }
    expect(cuts).toBe(4);
    expect(closest).toBeGreaterThan(-.015);
    expect(gap()).toBeLessThan(.06);
    const x=d.motor.pos.x;
    d.walk(1,0);
    d.frame(Math.round(.42*hz));
    expect(Math.abs(d.motor.pos.x-x)).toBeGreaterThan(.8);
  });

  it.each(['scimitar_duskfang','daggers_kris','spear_bonetip'])('preserves a deliberate crossing with %s',kit=>{
    enter(hz,kit);
    d.tap(kit==='daggers_kris'?'skill1':'skill2');
    d.frame(hz*1.2);
    expect(d.motor.pos.z).toBeLessThan(c.pos.z-1.6);
    expect(d.dealt).toBeGreaterThan(0);
  });

  it('leaves a near-centre crossing at a bounded pace',()=>{
    enter(hz);
    d.motor.teleport(c.pos.x,-86,c.pos.z+.25,0);
    let prev=d.motor.pos.clone();
    for(let i=0;i<hz*.4;i++){
      d.frame();
      expect(prev.distanceTo(d.motor.pos)*hz).toBeLessThan(6.15);
      prev.copy(d.motor.pos);
    }
    expect(gap()).toBeGreaterThan(-.015);
  });
});
