// The ordinary logical action goes through the buffered button, timeline,
// live hit shape, attack roll, actor armour and cooldown. No direct strike.
import { Scene } from 'three';
import { afterEach,beforeAll,describe,expect,it } from 'vitest';
import { SPIRE_IDS } from '../src/world/zone';
import { G } from '../src/core/g';
import { addStaticBox,initPhysics } from '../src/core/physics';
import { Actor } from '../src/entities/actor';
import { SignalChord } from '../src/render/signalChord';
import { TerrainData } from '../src/world/height';
import { UzurCore,UZUR_CORES } from '../src/boss/uzurTor';
import { SIGNAL_BURST as B } from '../src/rpg/moves';
import { Duel } from './duel';

class Post extends Actor {
  kind='enemy';
  level=13;
  radius=.31;
  hp=20000;
  maxHp=20000;
  update() {}
}
let d:Duel;
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(-140,-1,20,42,1,44);
  addStaticBox(-143,2,20,.25,2,1.7);
  G.physics.step();
},30000);
afterEach(()=>d?.close());

function ready(voices:number,hz=60) {
  d=new Duel(-140,20,15,['scimitar_tulwar','bow_banner'],hz,208,0);
  if(voices)G.events.emit('story:flag',{flag:B.unlockFlag,value:true});
  for(const id of SPIRE_IDS.slice(0,voices)){
    G.events.emit('world:spire',{id,lit:true});
  }
  d.frame(4);
  const cues:{kind:string;r:number|undefined;dt:number}[]=[];
  const start=G.time.now;
  G.events.on('fx:spawn',e=>{
    if(e.kind==='signal_burst'||e.kind==='signal_gather')cues.push({kind:e.kind,r:e.scale,dt:G.time.now-start});
  });
  return cues;
}

function post(x:number,z:number,y=0){
  const p=new Post();
  p.pos.set(-140+x,y,20+z);
  G.actors.add(p);
  return p;
}

describe('Signal Burst',()=>{
  it('does not charge or launch on the unearned button',()=>{
    const cues=ready(0);
    const p=post(2,0);
    d.tap('skill3');
    d.frame(70);
    expect(cues).toEqual([]);
    expect(d.rpg.cooldownLeft(B.id)).toBe(0);
    expect(p.hp).toBe(p.maxHp);
  });
  it.each([1,2,3,4])('draws and strikes at the distance of %i Voices',n=>{
    const hz=[0,30,60,120,60][n],cues=ready(n,hz);
    const r=B.radius[n];
    const start=d.motor.pos.clone();
    const left=post(0,-r+.1),right=post(0,r-.1);
    const beyond=post(0,r+.6),shielded=post(-6,0),onFloorAbove=post(0,3,6);
    const hits:number[]=[];
    const values:number[][]=[];
    const roll=d.rpg.rollHit.bind(d.rpg);
    d.rpg.rollHit=(slot,move,stats,opts)=>{
      values.push([move,opts?.mult??1,opts?.moveStagger??0]);
      return roll(slot,move,stats,opts);
    };
    G.events.on('combat:hit',e=>{if(e.attacker===d.player)hits.push(e.target.id);});
    left.aimPoint(d.aim);
    d.combat.lockOn(left);
    d.tap('skill3');
    d.frame(Math.floor(hz*.45));
    expect(d.combat.iframes).toBe(true);
    expect(hits).toEqual([]);
    expect(d.rpg.cooldownLeft(B.id)+.45).toBeCloseTo(B.cooldown*d.rpg.stats.skillCooldownMult,0);
    d.frame(hz*2);
    expect(d.combat.iframes).toBe(false);
    expect(cues.map(c=>c.kind)).toEqual(['signal_gather','signal_burst']);
    expect(cues.map(c=>c.r)).toEqual([r,r]);
    expect(Math.abs(cues[1].dt-B.windup)).toBeLessThan(1.01/hz);
    expect(hits).toEqual([left.id,right.id]);
    expect(values).toEqual([[B.dmg[n],1,B.stagger[n]],[B.dmg[n],1,B.stagger[n]]]);
    expect(left.hp).toBeLessThan(left.maxHp);
    for(const p of [beyond,shielded,onFloorAbove])expect(p.hp).toBe(p.maxHp);
    expect(d.motor.pos.distanceTo(start)).toBeLessThan(.1);
    d.tap('skill3');
    d.frame(hz);
    expect(hits).toHaveLength(2);
    expect(cues).toHaveLength(2);
    expect(d.rpg.skillReady(B.id)).toBe(false);
  });
  it.each([1,4])('lights a measured edge, drops a cancelled cast with %i Voices',n=>{
    ready(n);
    const fx=new SignalChord(G.scene);
    G.events.on('fx:spawn',e=>{
      if(e.kind==='signal_gather'||e.kind==='signal_burst')fx.emit(e.kind==='signal_gather',e.x,e.y,e.z,e.scale!);
    });
    d.tap('skill3');
    d.frame(9);
    fx.update(1/60);
    expect(fx.mesh.visible).toBe(true);
    const geo=fx.mesh.geometry;
    const pos=geo.attributes.position;
    const p=d.motor.pos;
    const radii=new Set<number>();
    let finite=true;
    for(let i=0;i<geo.drawRange.count;i++) {
      const k=geo.index!.getX(i);
      finite=finite&&Number.isFinite(pos.getY(k));
      radii.add(Math.round(Math.hypot(pos.getX(k)-p.x,pos.getZ(k)-p.z)*100));
    }
    expect(finite).toBe(true);
    expect(Math.max(...radii)).toBe(B.radius[n]*100);
    expect(geo.drawRange.count).toBe((n+2)*1280*3);
    d.tap('dash');
    d.frame(2);
    fx.update(1/60);
    expect(fx.mesh.visible).toBe(false);
    expect(d.rpg.skillReady(B.id)).toBe(false);
    fx.mesh.geometry.dispose();
    fx.mesh.material.dispose();
    fx.mesh.removeFromParent();
  });
  it('keeps the core multiplier separate from shock armour, and respects a shut vent',()=>{
    ready(4);
    const leg=new UzurCore(UZUR_CORES[0],0);
    leg.pos.set(-136,-8,20);
    leg.height=14;
    leg.center.set(-136,2,20);
    leg.targetable=leg.exposed=leg.zone.active=true;
    const chest=new UzurCore(UZUR_CORES[4],4);
    chest.pos.set(-136,0,22);
    chest.center.set(-136,2,22);
    chest.targetable=true; // One sample of stale selection while the vent closes.
    G.actors.add(leg);
    G.actors.add(chest);
    const calls:number[][]=[];
    const roll=d.rpg.rollHit.bind(d.rpg);
    d.rpg.rollHit=(slot,move,stats,opts)=>{
      const result=roll(slot,move,stats,opts);
      calls.push([move,opts?.mult??1,opts?.moveStagger??0,result?.amount??0]);
      return result;
    };
    d.tap('skill3');
    d.frame(80);
    expect(calls[0].slice(0,3)).toEqual([10,1.5,4]);
    expect(leg.taken).toBe(Math.min(leg.maxHp-1,Math.round(calls[0][3]*1.25)));
    expect(chest.hp).toBe(chest.maxHp);
    expect(chest.broken).toBe(false);
  });
});
