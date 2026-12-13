// One full solid world and one bone-for-bone rig. Tests share neither the
// combat controller nor player input. Every lift/strike uses the public tick.
import { Vector3 } from 'three';
import { beforeAll, afterEach, describe, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { seedBoss } from '../src/boss/util';
import { UzurTor, UZUR_CORES } from '../src/boss/uzurTor';
import { SleeperRig } from '../src/entities/sleeperRig';
import { Duel } from './duel';
import { buildWorld } from './world';

const west={x:-25,z:-137,yaw:Math.PI/2};
const ids=UZUR_CORES.map(d=>d.id);
const trace=(...a:any[])=>{if (process.env.DUEL_TRACE)console.log(...a);};
function point(v:Vector3) {return [v.x,v.y,v.z].map(x=>Math.round(x*100)/100).join(',');}
let d:Duel,u:UzurTor;
beforeAll(async()=>{
  await buildWorld();
  G.sleeperRig=new SleeperRig();
},120000);

function start(cores:string[]=ids.slice(0,5),site=west,hz=30){
  seedBoss(112);
  d=new Duel(-112,-142,15,undefined,hz);
  u=G.uzur=new UzurTor();
  u.init();
  u.restore({state:'awake',broken:cores,...site});
  u.startFight();
  G.boss={active:true,id:'sleeper',phase:u.phase};
  d.beforeActors=dt=>u.update(dt);
}
afterEach(()=>{
  u?.dispose();
  d?.close();
  G.uzur=G.boss=undefined;
});

function approach(sign:number) {
  d.until(()=>u.move==='vent' && u.moveT>1);
  const slab=u.shoulder.find(sign<0?'rib_l':'rib_r');
  const p=u.skel.point('chest',19*sign,42,-29.5,new Vector3());
  d.motor.teleport(p.x,G.terrain.heightAt(p.x,p.z)+0.1,p.z);
  d.aim.copy(slab.grip);
  d.frame(8);
  trace('launch',point(slab.grip),point(slab.centre),point(d.motor.pos),slab.visible(),d.combat.lashHint,point(u.cores[sign<0?5:4].center));
  expect(d.combat.lashHint).toBe('Loose rib');
  d.tap('alt');
  for(let i=0;i<d.dt**-1*4 && !u.onBoard;i++) {
    d.aim.copy(slab.grip);
    d.frame();
    if(i%6===0 || u.onBoard) trace('climbing',i,d.latches,d.motor.state,point(d.motor.pos),point(d.motor.pos.clone().applyMatrix4(u.shoulder.inverse)),+d.motor.grounded,u.supportId);
  }
  expect(u.supportId).toBe(slab.id);
  return slab;
}
describe('Uzur-Tor',()=>{
  it.each([[-1,30],[1,30],[-1,60],[1,120]])('boards the first fallen rib as the four feet stagger, side %i at %i Hz',(sign,hz)=>{
    start([...ids.slice(0,4),sign<0?'chest_l':'chest_r'],west,hz);
    const slab=approach(sign);
    const first=slab.centre.clone();
    const core=u.cores[sign<0?5:4];
    d.combat.setStance('ranged',true);
    d.hold('alt',true);
    let error=0,travel=0;
    for(let i=0;i<18/d.dt;i++){
      d.aim.copy(core.center);
      d.aim.y+=1.4;
      d.hold('attack',i<3*hz && (i/hz)%1.47<1.1);
      d.frame();
      error=Math.max(error,Math.abs(d.motor.pos.clone().applyMatrix4(u.shoulder.inverse).z-slab.base.z));
      travel=Math.max(travel,slab.centre.distanceTo(first));
      if(i%60===0 || !u.onBoard)trace('ride',i,d.motor.state,point(d.motor.pos),point(u.shoulder.feet),+d.motor.grounded,u.supportId,error,travel);
      if(!u.onBoard)break;
    }
    trace('diagonal',hz,core.taken,d.weakHits,d.received,travel,error,u.shoulder.maxStep);
    expect(core.taken).toBeGreaterThan(0);
    expect(d.weakHits).toBeGreaterThan(0);
    expect(error).toBeLessThan(.05);
    expect(travel).toBeGreaterThan(7);
    expect(u.onBoard).toBe(true);
  },30000);
});

describe('Kneel',()=>{
  it.each([[-1,false],[1,false],[-1,true],[1,true]] as const)('climbs to the gap, side %i low route %s',(sign,low)=>{
    start([...ids.slice(0,4),sign<0?'chest_l':'chest_r']);
    const rib=low?null:approach(sign);
    const core=u.cores[sign<0?5:4];
    if(low)d.until(()=>u.move==='vent');
    core.forceDamage(core.maxHp);
    expect(u.phase).toBe(3);
    d.until(()=>u.move==='kneel' && u.moveT>1.75,24);
    if(low){
      const stand=u.skel.point('chest',sign*77,44,-15,new Vector3());
      d.motor.teleport(stand.x,G.terrain.heightAt(stand.x,stand.z)+.18,stand.z);
      d.frame(9);
    }else{
      expect(u.supportId).toBe(rib?.id);
    }
    const route=low ? ['elbow','band','shoulder','saddle','gap'] : ['cleft','cheek','brow','shoulder','saddle','gap'];
    for(const id of route) {
      if(id==='saddle') {
        const bed=u.shoulder.support!;
        d.aim.copy(bed.centre);
        d.walk(0,1);
        d.until(()=>{d.aim.copy(bed.centre);return u.shoulder.braced},1.5);
        d.walk(0,0);
        d.until(()=>u.move==='shrug');
        d.until(()=>u.move==='kneel'&&u.moveT>1.75);
        expect(u.supportId).toBe(bed.id);
      }
      const b=u.shoulder.find(id+(id==='gap'?'':sign<0?'_l':'_r'));
      d.aim.copy(b.grip);
      d.frame(3);
      trace('try',id,b.visible(),d.combat.lashHint,point(d.motor.pos),point(b.grip),d.motor.pos.distanceTo(b.grip));
      expect(d.combat.lashHint).toBe(b.def[1]);
      d.tap('alt');
      for(let i=0;i<120 && u.supportId!==b.id;i++) {
        d.aim.copy(b.grip);
        d.frame();
        if(i%12===0)trace('step',id,i,u.move,d.motor.state,point(d.motor.pos.clone().applyMatrix4(u.shoulder.inverse)),u.supportId);
      }
      expect(u.supportId).toBe(b.id);
      d.frame(6);
    }
    expect(u.crownReachable()).toBe(true);
  },30000);
});
describe('Pilgrim',()=>{
  it.each(['hit','lee','dive','back','dodge'])('a call facing out queues all four answers and the first sweep, response %s',how=>{
    const rig=G.sleeperRig as SleeperRig;
    rig.root.position.set(138,G.terrain.heightAt(138,-178),-178);
    rig.root.rotation.y=Math.atan2(132,-404)+0.5;
    d=new Duel(-22,-86,15);
    d.aim.set(-22,0,-55);
    u=G.uzur=new UzurTor();
    u.init();
    d.beforeActors=dt=>u.update(dt);
    G.boss={active:true,id:'sleeper'};
    const replies:string[]=[];
    let shots=0;
    G.events.on('story:cue',c=>{if(c.id==='sleeper_answer')replies.push(c.arg);});
    G.events.on('boss:cine',()=>shots++);
    G.events.emit('story:cue',{id:'sleeper_wakes'});
    d.frame(69);
    u.startFight();
    expect(u.state).toBe('waking');
    d.until(()=>u.state==='fight');
    expect(G.time.now).toBeCloseTo(10,1);
    expect(shots).toBe(0);
    expect(replies).toEqual(['spire_erg','spire_wormgrave','spire_glass','spire_redwall']);
    let nearest=1e4,cross=0,target=new Vector3();
    try {
      for(let i=0;i<30*57;i++) {
        d.frame();
        if(G.time.now<=62)for(const f of u.contacts)nearest=Math.min(nearest,Math.hypot(f.x+22,f.z+86));
        const s=u.sweep;
        if(!s.active)continue;
        if(!target.length())target.copy(s.centre);
        expect(target.equals(s.centre)).toBe(true);
        if(s.time>=2.31&&s.time<2.31+d.dt) {
          if(how==='lee')expect(G.wakes.cut({kind:'singer',source:555,x:-29,z:-86,length:14,yaw:-Math.PI/2,speed:24,width:10,height:1.45,linger:3.8,crossRoad:true})).not.toBeNull();
          if(how==='dive')G.singer={riding:true,riderInvulnerable:true} as any;
        }
        if(how==='back'&&s.time>=2.92&&s.time<2.92+d.dt)d.hold('jump',true);
        if(how==='dodge'&&s.time>=3.16&&s.time<3.16+d.dt)d.tap('dash');
        if(s.result!=='clear'){cross=G.time.now;break;}
      }
    }finally{G.singer=undefined;}
    trace('saw',how,u.sweep.result,nearest,cross,point(d.motor.pos),d.player.hp);
    expect(u.phase).toBe(1);
    expect(nearest).toBeGreaterThan(22);
    expect(cross).toBeCloseTo(62,0);
    expect(u.sweep.result).toBe(how);
  },30000);
});
