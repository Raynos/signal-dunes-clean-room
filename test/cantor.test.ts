import { beforeAll, afterEach, describe, expect, it } from 'vitest';
import { Scene, Vector4 } from 'three';
import { CantorFloor } from '../src/render/cantorFloor';
import { handSeal, VOICE_GLYPH } from '../src/render/voiceGlyph';
import { seedBoss } from '../src/boss/util';
import { SPIRE_IDS } from '../src/world/zone';
import { G } from '../src/core/g';
import { CANTOR } from '../src/rpg/enemyStats';
import { Cantor } from '../src/boss/cantor';
import { UNDERCROFT_LAYOUT as L } from '../src/dungeon/layout';
import { enemies } from '../src/enemies/util';
import { Duel } from './duel';
import { buildWorld } from './world';

let d:Duel,c:Cantor;
const a=L.arena;
const trace=(...p:any[])=>{if(process.env.DUEL_TRACE)console.log(...p);};
beforeAll(buildWorld,120000);
function begin(phase:1|2|3=1,x=a.x,z=a.z-3,hz=30,kit?:string[]) {
  seedBoss(922);
  d=new Duel(x,z,12,kit,hz,72,a.y);
  c=new Cantor(a);
  c.pos.set(L.points.cantor.x,a.y,L.points.cantor.z);
  G.actors.add(c);
  G.dungeon={inside:true,cantor:c};
  G.boss={active:true,id:'cantor'};
  c.checkpointPhase=phase;
  c.awaken();
  c.aimPoint(d.aim);
  d.combat.lockOn(c);
  d.until(()=>c.stage===1,7);
  trace('start',G.time.now,d.player.pos,c.pos,c.attack,c.hp,c.maxHp,c.checkpointPhase,G.threats.count);
}
afterEach(()=>{
  G.dungeon=G.boss=undefined;
  c?.dispose();
  d?.close();
});

describe('The Cantor',()=>{
  it.each([1,3] as const)('holds the phase %i threshold against the four-Voice release',phase=>{
    begin(phase);
    for(const tag of SPIRE_IDS)G.events.emit('world:spire',{id:tag,lit:true});
    d.rpg.unlockUltimate();
    const cut=Math.ceil(c.maxHp*CANTOR.phases[1].at);
    if(phase===1)c.hp=cut+5;
    const hp=c.hp;
    d.tap('skill3');
    d.frame(27);
    expect(d.rpg.cooldownLeft('signal_burst')).toBeGreaterThan(0);
    if(phase===1){
      expect(c.hp).toBe(cut-1);
      expect(c.checkpointPhase).toBe(2);
    }else{
      expect(c.hp).toBe(hp);
      expect(d.blocks).toBeGreaterThan(0);
    }
  });

  it.each([true,false])('opens on the travelling hymn at floor height, jump = %s', leap=>{
    begin();
    expect(c.attack).toBe('hymn_ring');
    d.until(()=>c.stage===2);
    if(leap)d.hold('jump',true);
    expect(c.hazards.list.length).toBe(1);
    d.frame(17);
    d.hold('jump',false);
    d.until(()=>c.hazards.list.length===0);
    trace('hymn',d.received,c.stage,d.motor.pos);
    expect(c.stage).toBe(3);
    expect(c.weak.active).toBe(true);
    expect(d.received===0).toBe(leap);
    d.until(()=>c.stage===0);
    expect(G.threats.count).toBe(0);
  });

  it('answers the reverse Stair and reserves a usable walking route through the response',()=>{
    begin(2);
    let peak=0;
    for(let i=0;i<2400 && c.score.history.length<4 && d.player.alive;i++) {
      c.aimPoint(d.aim);
      peak=Math.max(peak,G.threats.count);
      if(c.score.conducting){
        const p=d.motor.pos;
        const goal=c.score.lane;
        const dx=d.aim.x-p.x,dz=d.aim.z-p.z;
        const side = Math.sign(goal-p.x);
        if(Math.abs(goal-p.x)>0.6)d.walk(-side*dz,side*dx);else d.walk(0,0);
        if(c.stage===2 && c.progress>0.45)expect(c.score.safe(p.x)).toBe(true);
      }else{
        d.walk(0,0);
        if(c.stage===1 && c.progress>0.97)d.tap('dash');
      }
      if(d.player.hp<d.player.maxHp*0.7 && i%28===0)d.tap('heal');
      d.frame();
    }
    trace(c.score.history,d.received,G.time.now,d.player.pos);
    expect(c.score.history).toEqual(['erg','marrow','glass','high']);
    expect(peak).toBe(2);
  });

  it('interrupts the glowing Echo, changes the next lane and keeps the first lane safe',()=>{
    begin(2);
    d.frame(8);
    const e=enemies.find(e=>e.pose.beat==='echo_reply')!;
    expect(e).toBeDefined();
    const before=c.score.lane, old=e.pos.x;
    expect(c.score.channel).toBe(true);
    e.takeDamage({attacker:d.player,amount:12,kind:'whip'});
    expect(c.score.safe(old)).toBe(true);
    expect(c.score.safe(before)).toBe(true);
    expect(c.score.interrupts).toBe(1);
    expect(c.score.channel).toBe(false);
    d.until(()=>c.score.turn===2,18);
    expect(c.score.lane).toBe(before);
  });

  it('a real lash catches the unattended arm and lands above the beam',()=>{
    begin(2);
    d.until(()=>c.stage===1 && c.progress>1.85);
    d.aim.copy(c.score.arm);
    d.frame(3);
    trace('hand',c.score.arm,c.score.landing,d.motor.pos,d.combat.lashHint);
    expect(d.combat.lashHint).toBe('Free arm');
    d.tap('alt');
    let peak=0;
    d.until(()=>{
      peak=Math.max(peak,d.motor.pos.y-a.y);
      return c.stage===3;
    });
    trace('hand done',peak,c.score.swings,d.latches,d.motor.pos,d.received);
    expect(c.score.swings).toBe(1);
    expect(peak).toBeGreaterThan(1.8);
    expect(d.received).toBe(0);
  });

  it.each([30,60,120])('lights only the answering wrist and clears the paving before the opening at %i Hz',hz=>{
    begin(3,a.x,a.z-3,hz);
    const floor=new CantorFloor(new Scene()),geo=floor.mesh.geometry,point=new Vector4();
    const order:string[]=[];
    for(let n=0;n<4*hz&&!c.silent;n++){
      floor.update(c);
      handSeal(point,c,false);
      if(point.w>0){
        const voice=c.score.voice;
        if(order.at(-1)!==voice)order.push(voice);
        const {x,y,z}=c.score.wrist[c.score.chord-1];
        const side=(point.x-x)*-Math.cos(c.yaw)+(point.z-z)*Math.sin(c.yaw);
        expect(Math.sign(side)).toBe(c.score.chord%2?1:-1);
        expect(Math.abs(side)).toBeGreaterThan(point.w);
        expect(Math.sign(point.y-y)).toBe(c.score.chord<3?1:-1);
        expect(c.weak.active).toBe(false);
        expect(VOICE_GLYPH[voice].length).toBeGreaterThan(1);
        handSeal(point,c,true);
        expect(point.w).toBeCloseTo(.534);
      }
      expect(geo.drawRange.count).toBeLessThan(geo.index!.count);
      d.frame();
    }
    expect(order).toEqual(['erg','marrow','glass','high']);
    expect(c.silent).toBe(true);
    handSeal(point,c,false);
    expect(point.w).toBe(0);
    floor.update(c);
    expect(geo.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(geo.attributes.danger.array.some(Boolean)).toBe(false);
    expect(c.weak.active).toBe(true);
    geo.dispose();
    floor.mesh.material.dispose();
  });

  it('opens the chest only on the missing beat, and preserves the last movement on retry',()=>{
    begin(3);
    const cues:string[]=[];
    G.events.on('fx:spawn',p=>{if(p.kind.startsWith('cantor_'))cues.push(p.kind);});
    const hit=()=>c.takeDamage({attacker:d.player,amount:100,kind:'slash'});
    const hp=c.hp;
    while(!c.silent && c.progress<3.6) {
      expect(c.weak.active).toBe(false);
      expect(hit().blocked).toBe(true);
      d.frame();
    }
    expect(c.hp).toBe(hp);
    expect(cues).toEqual(['cantor_marrow','cantor_glass','cantor_high','cantor_silence']);
    expect(c.pose.beat).toBe('cantor_silence');
    expect(c.pose.broken).toBe(4);
    expect(c.weak.active).toBe(true);
    expect(hit().weak).toBe(true);
    d.frame(155);
    expect(c.silent).toBe(true);
    d.frame(25);
    expect(c.silent).toBe(false);
    c.reset();
    c.awaken();
    expect(c.phase).toBe(3);
    expect(c.hp).toBe(hp);
    expect(c.hazards.list).toHaveLength(0);
  });
});

describe('the full song',()=>{
  it('can be cleared on one life through walking lanes and timed melee',()=>{
    begin(1,a.x,a.z-3,30,['scimitar_duskfang','bow_horn','whip_drover','garb_saltcutter']);
    let f=0,damage=0;
    while(c.alive && d.player.alive && G.time.now<300){
      f++;
      c.aimPoint(d.aim);
      const p=d.motor.pos;
      const dx=c.pos.x-p.x,dz=c.pos.z-p.z;
      const dist=Math.hypot(dx,dz);
      const sweep=c.attack==='quad_slash' || c.attack==='baton_sweep';
      const avoid=sweep && ((c.stage===1 && c.progress>0.03)||c.stage===2);
      d.walk(0,avoid?-1:dist>2.2?1:0);
      if(c.score.conducting) {
        const sign=Math.sign(c.score.lane-p.x);
        if(Math.abs(c.score.lane-p.x)>0.6)d.walk(-sign*dz,sign*dx);
        else d.walk(0,0);
      }
      if (c.attack==='tempo_step' && (c.progress>0.48 && c.stage===1 || c.stage===2))d.walk(1,0);
      d.hold('jump',c.attack==='hymn_ring'&&((c.stage===1&&c.progress>1.42)||c.stage===2));
      if(c.state==='fight' && dist<3.5 && !avoid && c.stage!==1 && !c.score.conducting && (c.phase<3||c.silent) && f%5===0)d.tap('attack');
      if(d.player.hp<d.player.maxHp*0.5 && f%22===1)d.tap('heal');
      d.frame();
      if(damage!==d.received){trace('hit',G.time.now.toFixed(1),c.attack,c.stage,c.progress,dist,d.received-damage);damage=d.received;}
    }
    trace('finish',G.time.now.toFixed(1),c.log,c.score.history,c.hp,d.player.hp,d.received,d.weakHits,d.player.pos,c.pos);
    expect(d.player.alive).toBe(true);
    expect(c.alive).toBe(false);
    expect(c.log.phases).toEqual([1,2,3]);
    expect(c.score.history.length).toBeGreaterThan(0);
    expect(G.threats.count).toBe(0);
  },30_000);
});
