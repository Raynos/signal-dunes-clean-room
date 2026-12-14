import { Scene, Vector3 } from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { G } from '../src/core/g';
import type { GameEvents } from '../src/core/events';
import { GATE_HALF_WIDTH, gateWidth, gateZ, insideGate } from '../src/combat/gatePass';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { Cantor } from '../src/boss/cantor';
import { seedBoss } from '../src/boss/util';
import { CantorPose, gesture, RuskPose } from '../src/combat/duelPose';
import type { CreaturePose } from '../src/core/contracts';
import { Story } from '../src/quests/story';
import { Camels } from '../src/mounts/camels';
import { makeCamel } from '../src/render/creatures/camel';
import { TerrainData } from '../src/world/height';
import { UNDERCROFT_LAYOUT } from '../src/dungeon/layout';
import { enemies } from '../src/enemies/util';
import { Duel } from './duel';

// The gate and a chamber at different heights, without cover or art.
let d:Duel,c:Cantor|undefined;
const a=UNDERCROFT_LAYOUT.arena;
const trace=(...args:unknown[])=>{if(process.env.DUEL_TRACE)console.log(...args);};
beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(190,-1,-2,43,1,42);
  // Raised stone clear of the local sand layer, for the short slide.
  addStaticBox(222,14,24,7,1,7);
  addStaticBox(a.x,a.y-1,a.z,43,1,42);
  G.physics.step();
},30000);
afterEach(()=>{
  G.camels=G.boss=G.dungeon=undefined;
  c?.dispose();c=undefined;
  d?.close(); d=undefined!;
});

function gate(x:number,z:number,hz=30,y=0) {
  d=new Duel(x,z,10,undefined,hz,42,y);
  G.camels=new Camels();
  const r=d.spawn({id:'captain_rusk',x:190,z:-2,yaw:Math.PI/2});
  d.combat.lockOn(r);
  return r;
}

function choir(phase:1|2|3,x=a.x+2,z=a.z-3,hz=30) {
  seedBoss(922);
  d=new Duel(x,z,12,undefined,hz,72,a.y);
  c=new Cantor(a);
  G.actors.add(c);
  G.dungeon={inside:true,cantor:c};
  G.boss={active:true,id:'cantor'};
  c.checkpointPhase=phase;
  c.awaken();
  c.aimPoint(d.aim);
  d.combat.lockOn(c);
  d.until(()=>c?.stage===1,7);
  return c;
}

describe('Gate and choir support targets',()=>{
  it('keeps the two armoured mounts distinct across a stream out and a lost saddle',()=>{
    const captain=gate(181,-2);
    const gold=d.spawn({id:'rider_gilded',x:180,z:2});
    const banner=d.spawn({id:'rider',x:181,z:3});
    const visuals=G.visuals;
    G.visuals={...visuals,camel:makeCamel};
    try{
      for(const knight of [captain,gold,banner]){
        const c=knight.bs.camel;
        expect(c.armoured).toBe(knight!==banner);
        c.streamBody(2);
        const mesh=c.body.mesh;
        const bounds=mesh.geometry;
        bounds.computeBoundingBox();
        expect(bounds.boundingBox.max.y>3).toBe(knight===captain);
        c.setRider(null);
        c.streamBody(231);
        expect(c.body).toBeNull();
        c.streamBody(4);
        expect(c.body.mesh).not.toBe(mesh);
        expect(c.body.mesh.geometry).toBe(bounds);
        const ordinary=makeCamel({seed:c.seed});
        expect(c.body.body.scale.x).toBe(ordinary.body.scale.x);
        ordinary.dispose();
      }
    } finally { G.visuals=visuals; }
  });

  it('holds focus on the rider when a retreating Banner crosses in front',()=>{
    const r=gate(181,-2);
    d.combat.lockOn(null);
    const other=d.spawn({id:'raider',x:183,z:-2,tag:'hap_caravan_attack'});
    other.aimPoint(d.aim);
    d.until(()=>G.threats.duel===r,3);
    expect(other.alive && other.targetable).toBe(true);
    expect(other.mode).not.toBe('combat');
    d.tap('lock');d.frame();
    expect(d.combat.lockTarget).toBe(r);
    expect(d.combat.grappleCandidate).toBeNull();
    expect(d.combat.switchLock(1)).toBe(false);
    expect(d.combat.switchLock(-1)).toBe(false);
    G.threats.withdraw(1);
    expect(d.combat.lockOn(other)).toBe(true);
  });

  it('keeps a rigid stave and reachable hands through each phrase and handoff',()=>{
    let max=0,low=1e3,high=0,travel=0;
    const pose=new CantorPose();
    const socket=new Vector3();
    for(const beat of ['baton_sweep','quad_slash','hymn_ring','tempo_step','choir_beam','crescendo']){
      for(const side of [-1,1]){
        const p={beat,side} as CreaturePose;
        for(const phase of [1,2,3]){
          if(phase===3 && beat==='crescendo')p.beat='cantor_silence';
          const prev=pose.tip.clone();
          for(let i=0;i<=120;i++){
            gesture(p,phase,i/120);
            pose.solve(p);
            if(!i && phase>1)travel=Math.max(travel,pose.tip.distanceTo(prev));
            for(let j=0;j<4;j++){
              socket.set(j%2 ? .64 : -.64,(j<2?3.10:2.18)-pose.sink,0);
              max=Math.max(max,socket.distanceTo(pose.wrist[j]));
            }
            low=Math.min(low,pose.tip.y);
            high=Math.max(high,pose.tip.y);
            if(Math.abs(pose.tip.distanceTo(pose.wrist[3])-2.1)>1e-6)throw Error('baton length');
          }
        }
      }
    }
    trace('choir',max,low,high,travel);
    expect(max).toBeLessThan(2);
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(.06);
    expect(travel).toBeLessThan(.001);
  });

  it('targets the moving head as the rider leans and turns back through the gate',()=>{
    const r=gate(182,-5);
    const body=new RuskPose();
    const point=new Vector3();
    d.until(()=>r.atk?.id==='rusk_hook' && r.atkPh===1 && r.actT>.4,14);
    const side=r.bs.side;
    body.solve(r.pose);
    expect(Math.sign(body.lean)).toBe(-side*Math.sign(r.fwdX));
    d.until(()=>r.atkPh===2 && !!r.weak?.active);
    body.solve(r.pose);
    r.root.updateMatrixWorld(true);
    point.copy(body.weak).applyMatrix4(r.root.matrixWorld);
    trace('saddle',r.pos,r.root.position,r.bs.tip,point,r.weak?.center);
    expect(point.distanceTo(r.weak!.center)).toBeLessThan(1e-5);
    expect(body.grip.distanceTo(body.tip)).toBeCloseTo(2.65,6);
    expect(r.bs.tip.y).toBeGreaterThan(.6);
    expect(r.bs.tip.y).toBeLessThan(1.7);
    expect(r.bs.tip.distanceTo(point.copy(body.tip).applyMatrix4(r.root.matrixWorld))).toBeLessThan(1e-5);
    expect(r.root.position.distanceTo(r.bs.camel.saddlePoint(point))).toBeLessThan(.001);
  },30000);

  it('keeps the hand in reach during a moving beam after the Echo is interrupted',()=>{
    const boss=choir(2),pose=new CantorPose();
    d.frame(8);
    const e=enemies.find(o=>o.pose.beat==='echo_reply')!;
    e.takeDamage({attacker:d.player,amount:12,kind:'whip'});
    expect(boss.score.interrupts).toBe(1);
    d.until(()=>boss.stage===1 && boss.progress>1.83);
    d.aim.copy(boss.score.arm);
    d.frame(2);
    expect(d.combat.lashHint).toBe('Free arm');
    d.tap('alt');
    const arm=new Vector3();
    let error=0,largest=0;
    const at=boss.score.arm.clone();
    while(boss.stage===1||boss.stage===2) {
      pose.solve(boss.pose);
      expect(pose.anchor).toBe(0);
      boss.root.updateMatrixWorld(true);
      arm.copy(pose.wrist[pose.anchor]).applyMatrix4(boss.root.matrixWorld);
      error=Math.max(error,arm.distanceTo(boss.score.arm));
      largest=Math.max(largest,arm.distanceTo(at));
      d.frame();
    }
    trace('Echo',largest,error,d.latches,d.received);
    expect(error).toBeLessThan(.00001);
    expect(largest).toBeGreaterThan(1.1);
    expect(d.latches).toBe(1);
    expect(d.received).toBe(0);
  },30000);

  it('holds the yard when a knockdown pushes the dismounted captain beyond his old leash',()=>{
    const r=gate(183,-5);
    d.until(()=>r.saddleOpen);
    expect(r.onWhipPull(d.player)).toBe(true);
    d.until(()=>!r.reactA);
    r.takeDamage({attacker:d.player,kind:'slash',amount:180});
    const hp=r.hp;
    // Start a retreating duel 1.2 m beyond his old automatic reset.
    r.pos.set(213.2,0,-2);
    r.vel.set(0,0,0);
    d.motor.teleport(212,.01,-5);
    d.frame(26);
    expect(r.pos.x).toBeLessThan(212);
    expect(r.mode).toBe('combat');
    expect(r.hp).toBe(hp);
    expect(r.mounted).toBe(false);
  });

  it.each([30,60,120])('warns, forgives re-entry, and resets only after departure at %d Hz',hz=>{
    const r=gate(181,-2,hz);
    const calls:string[]=[];
    G.events.on('ui:toast',p=>{if(p.kind==='warn')calls.push(p.text);});
    d.until(()=>r.atkPh===2);
    d.motor.teleport(212.5,.02,-2);
    d.frame(3);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('west');
    d.motor.teleport(220,.02,-2);
    d.frame(Math.floor(3.72*hz));
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain('west');
    expect(r.mode).toBe('combat');
    d.motor.teleport(200,.02,3.14);
    d.frame(hz);
    expect(r.mode).toBe('combat');
    expect(r.bs.outsideT).toBe(0);
    d.motor.teleport(160,.02,-2);
    d.frame(hz*4);
    expect(r.mode).toBe('combat');
    expect(calls).toHaveLength(3);
    expect(calls[2]).toContain('east');
    d.until(()=>r.mode==='return',6);
  },30000);

  it('records Rusk’s lost saddle in the Story save on an actual whip pull',()=>{
    const previous=G.story;
    const story=G.story=new Story();
    try {
      const r=gate(183,-5);
      d.until(()=>r.saddleOpen);
      expect(story.has('rusk_unseated')).toBe(false);
      expect(r.onWhipPull(d.player)).toBe(true);
      expect(r.mounted).toBe(false);
      const restored=new Story();
      restored.deserialize(story.serialize());
      expect(restored.has('rusk_unseated')).toBe(true);
    } finally { G.story=previous; }
  });

  it('hits the planted baton point as the ring reaches the floor',()=>{
    const boss=choir(1);
    d.until(()=>boss.stage===2);
    const planted = boss.score.baton.clone();
    expect(planted.y-a.y).toBeGreaterThan(0);
    expect(planted.y-a.y).toBeLessThan(.06);
    d.hold('jump',true);
    d.until(()=>boss.stage===3 && boss.progress>1.9);
    expect(boss.score.baton.distanceTo(planted)).toBeLessThan(.00001);
    expect(boss.weak.active).toBe(true);
    expect(boss.weak.center.distanceTo(boss.score.chest)).toBeLessThan(.00001);
  },30000);
});

describe.each([30,60,120])('a short run into a tucked slide at %d Hz',hz=>{
  it.each(['hold','release','brake'])('stays low only through a held stride (%s)',finish=>{
    d=new Duel(222,27,11,undefined,hz,42,15.01);
    d.frame(6);
    expect(d.motor.surface).toBe('rock');
    d.walk(0,1);
    d.hold('slide',true);
    d.until(()=>d.motor.state==='slide',.45);
    expect(d.motor.state).toBe('slide');
    const onset=G.time.now;
    if(finish==='brake')d.walk(0,-1);
    if(finish==='release')d.hold('slide',false);
    d.frame();
    if(finish==='release')expect(d.motor.state).toBe('ground');
    while(G.time.now-onset<.24 && d.motor.state==='slide')d.frame();
    trace('tuck',hz,finish,G.time.now-onset,d.motor.speed,d.motor.state);
    expect(d.motor.state).toBe(finish==='hold'?'slide':'ground');
    if(finish==='hold'){
      expect(d.motor.speed).toBeLessThan(2);
      expect(d.motor.invulnerable).toBe(false);
      d.frame(Math.ceil(.12*hz));
      expect(d.motor.state).toBe('ground');
      d.frame(Math.ceil(.3*hz));
      expect(d.motor.state).toBe('ground');
    }
  });
});

describe.each([30,60,120])('the committed heel at %d Hz',hz=>{
  it.each(['leap','slide','cross','still','early'])('responds to %s',answer=>{
    const r=gate(183,-5,hz);
    const ready=()=>{r.aimPoint(d.aim);d.aim.y+=r.mounted ? .72 : 0;d.frame();};
    for(let n=0;n<hz*6 && d.combat.lashHint!=='Unseat';n++)ready();
    expect(d.combat.lashHint).toBe('Unseat');
    d.tap('alt');
    for(let n=0;n<hz*5 && r.reactA!=='getup';n++)ready();
    expect(r.reactA).toBe('getup');
    // Begin each exercise at a known reach in front of the captain.
    const range=answer==='cross'?6.8:answer==='slide'?4:3.6;
    d.motor.teleport(r.pos.x+r.fwdX*range,.02,r.pos.z+r.fwdZ*range);
    if(answer==='leap'||answer==='still')r.bs.steps=1;
    for(let n=0;n<hz*4 && !r.atk;n++)ready();
    expect(r.atk?.id).toBe(answer==='cross'?'rusk_return':answer==='leap'||answer==='still'?'rusk_heel':'rusk_feint');
    const hit=d.received;
    for(let n=0;n<hz*4 && r.atkPh!==3;n++){
      if(r.atkPh===1){
        if(answer==='leap' && r.actT>.86)d.hold('jump',true);
        if(answer==='cross' && r.actT>.81)d.walk(1,0);
        if(answer==='slide' && r.actT>.81){d.walk(0,1);d.hold('slide',true);}
        if(answer==='early' && r.actT>.32)d.hold('dash',true);
      }
      if(r.atkPh===2 && r.atkT>.21 && answer==='cross')d.walk(0,0);
      ready();
    }
    trace(answer,hz,d.received-hit,r.bs.crossing,r.recoverOverride,r.pos,d.motor.pos);
    if(answer==='early'||answer==='still'){
      expect(r.bs.crossing).toBeNull();
      expect(d.received-hit).toBeGreaterThan(0);
    }else{
      expect(d.received).toBe(hit);
      expect(r.bs.crossing).toBe(answer);
      expect(r.recoverOverride).toBeGreaterThan(r.atk!.recover+.7);
      expect(r.weak?.active).toBe(true);
      const dmg=r.takeDamage({attacker:d.player,amount:100,kind:'slash'});
      expect(dmg.dealt).toBe(132);
    }
  },30000);
});

describe.each([30,60,120])('the Cantor’s crossing at %d Hz',hz=>{
  it.each(['baton','far','late'])('extends the opening on the actual landing · %s',path=>{
    const boss=choir(1,a.x+(path==='far'?5:2),a.z-3,hz);
    const tone:string[]=[];
    G.events.on('fx:spawn',p=>{if(p.kind==='cantor_counter')tone.push(p.kind);});
    d.until(()=>path==='far'?boss.stage===2:boss.progress>1.52);
    if(path!=='late')d.hold('jump',true);
    if(path==='baton')d.walk(.25,.78);
    d.until(()=>boss.stage===3);
    d.walk(0,0);
    if(path==='late')d.hold('jump',true);
    const start=G.time.now;
    d.until(()=>boss.progress>1.02);
    d.hold('jump',false);
    trace('beat',hz,path,d.received,boss.counter,d.motor.pos.distanceTo(boss.score.baton),tone.length);
    expect(d.received>0).toBe(path==='late');
    expect(boss.counter).toBe(path==='baton'?'baton':null);
    expect(tone.length).toBe(path==='baton'?1:0);
    d.until(()=>!boss.stage);
    expect(G.time.now-start).toBeCloseTo(path==='baton'?3.72:2.84,1);
    expect(boss.counter).toBeNull();
  },30000);

  it('winds the beam continuously and rewards the completed transfer',()=>{
    const boss=choir(2,a.x+2,a.z-3,hz);
    let largest=0,cast=false;
    const start=d.motor.pos.clone().sub(boss.pos);
    const tick=()=>{
      const old=boss.yaw;
      // Stay locked to the body as the hand travels across the frame.
      boss.aimPoint(d.aim);
      if(!cast && boss.progress>1.82 && d.combat.lashHint==='Free arm'){
        d.tap('alt');cast=true;
      }
      d.frame();
      const change=boss.yaw-old;
      largest=Math.max(largest,Math.abs(Math.atan2(Math.sin(change),Math.cos(change))));
    };
    for(let i=0;i<hz*6 && boss.stage!==3;i++)tick();
    trace('arm',hz,d.received,boss.counter,d.latches,largest,start.dot(d.motor.pos.clone().sub(boss.pos)));
    expect(boss.stage).toBe(3);
    expect(d.latches).toBe(1);
    expect(largest).toBeLessThan(4.6/hz);
    expect(d.received).toBe(0);
    expect(boss.counter).toBe('arm');
    expect(start.dot(d.motor.pos.clone().sub(boss.pos))).toBeLessThan(-1);
    const began=G.time.now;
    expect(boss.takeDamage({attacker:d.player,amount:100,kind:'slash'}).dealt).toBe(128);
    d.until(()=>!boss.stage);
    expect(G.time.now-began).toBeCloseTo(2.38/1.1+.88,1);
  },30000);

  it('plays four live hands into the chest and leaves it silent',()=>{
    const boss=choir(3,a.x+1,a.z-4,hz),q=boss.score;
    const cues:string[]=[];
    expect(q.origin.distanceTo(q.wrist[0])).toBeLessThan(1e-6);
    G.events.on('fx:spawn',p=>{
      if(!p.kind.startsWith('cantor_'))return;
      cues.push(p.kind);
      const w=p.kind==='cantor_silence'?q.chest:q.wrist[q.chord-1];
      expect(Math.hypot(w.x-p.x,w.y-p.y,w.z-p.z)).toBeLessThan(1e-6);
    });
    d.until(()=>boss.silent);
    expect(cues).toEqual(['cantor_marrow','cantor_glass','cantor_high','cantor_silence']);
    expect(q.origin.distanceTo(boss.weak.center)).toBeLessThan(1e-6);
    expect(boss.weak.center.y-a.y).toBeCloseTo(1.56,2);
    expect(d.received).toBe(0);
  },30000);
});

describe.each([30,60,120])('Red Gate at %d Hz',hz=>{
  it.each([-6,2])('rides the committed shoulder facing z=%d',z=>{
    const r=gate(180,z,hz);
    const marks:GameEvents['fx:telegraph'][]=[];
    G.events.on('fx:telegraph',p=>{if(p.pass)marks.push(p);});
    for(let n=0;n<3;n++) {
      d.until(()=>r.atkPh===2,12);
      expect(marks).toHaveLength(n+1);
      const mark=marks[n],path=mark.pass!;
      const {x:sx,z:sz}=mark;
      expect(mark.shape).toBe('line');
      expect(mark.w).toBe(GATE_HALF_WIDTH*2);
      expect(path.bend).toBe(n===1?(z<0?-2.48:2.48):0);

      // Every drape row spans the same perpendicular half-width.
      for(let i=0;i<=32;i++){
        const t=i/32,x=sx+(path.tx-sx)*t;
        const mid=gateZ(sz,path,t),width=gateWidth(sx,sz,path,t);
        for(const sign of [-1,1]){
          const zEdge=mid+sign*width*GATE_HALF_WIDTH;
          expect(insideGate(sx,sz,path,x,zEdge+.01*sign,0)).toBe(false);
          expect(insideGate(sx,sz,path,x,zEdge-.01*sign,0)).toBe(true);
        }
      }
      let drift=0,point=0;
      while(r.atkPh===2){
        const t=(r.pos.x-sx)/(path.tx-sx);
        drift=Math.max(drift,Math.abs(gateZ(sz,path,t)-r.pos.z));
        const k=t+r.fwdX*3.15/(path.tx-sx);
        point=Math.max(point,Math.abs(gateZ(sz,path,k)-r.pos.z-r.fwdZ*3.15));
        d.frame();
      }
      trace('trajectory',hz,n,z,drift,point);
      expect(drift).toBeLessThan(.20);
      expect(point).toBeLessThan(.28);
    }
  });
});
