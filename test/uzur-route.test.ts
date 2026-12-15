// One continuous flight without a reload. The test driver supplies look and
// logical buttons. It cannot move the player or the mountain after setup.
import { Vector3 } from 'three';
import { beforeAll, afterEach, expect, it } from 'vitest';
import { raycastWorld } from '../src/core/physics';
import { G } from '../src/core/g';
import { seedBoss } from '../src/boss/util';
import { HazardField } from '../src/boss/hazards';
import { UzurTor } from '../src/boss/uzurTor';
import { SleeperRig } from '../src/entities/sleeperRig';
import { Duel } from './duel';
import { buildWorld } from './world';

const trace=(...a:any[])=>{if (process.env.DUEL_TRACE)console.log(...a);};
function point(v:Vector3) {return [v.x,v.y,v.z].map(x=>Math.round(x*10)/10).join(',');}
let d:Duel,u:UzurTor;
beforeAll(async()=>{
  await buildWorld();
  G.sleeperRig=new SleeperRig();
},120000);
afterEach(()=>{
  u?.dispose();d?.close();
  G.uzur=G.boss=undefined;
});
const spare=new Vector3();
function toward(w:Vector3,speed=1) {
  const p=d.motor.pos;
  const dx=d.aim.x-p.x,dz=d.aim.z-p.z;
  const ix=w.x-p.x,iz=w.z-p.z;
  const k=speed/Math.max(1,Math.hypot(dx,dz)*Math.hypot(ix,iz));
  d.walk((iz*dx-ix*dz)*k,(ix*dx+iz*dz)*k);
}
function visible(p:Vector3) {
  const x=d.motor.pos;
  spare.copy(p).sub(x);spare.y-=1.55;
  const r=spare.length();spare.normalize();
  return !raycastWorld(x.x,x.y+1.55,x.z,spare.x,spare.y,spare.z,r-4.4).hit;
}
function avoid() {
  const p=d.motor.pos;
  let jump=false,run=false;
  for(const h of u.hazards.list) {
    const r=Math.hypot(p.x-h.x,p.z-h.z);
    if(h.shape==='circle' && r<h.r+1.3)run=true;
    if(h.shape==='ring' && h.delay<=h.t && r-HazardField.ringR(h)<10.7 && r-HazardField.ringR(h)>-1)jump=true;
  }
  if(run){
    if(d.motor.grounded && d.motor.speed<.7)d.walk(-1,0);
    else d.walk(1,0);
    d.hold('alt',false);
    if(d.motor.grounded && u.hazards.list.some(h=>h.shape==='circle' && h.delay-h.t>.82 && h.delay-h.t<1.08))d.tap('dash');
  }
  const s=u.sweep;
  if(s.active && s.burning){
    const r=(p.x-s.head.x)*s.dx+(p.z-s.head.z)*s.dz;
    const approach=(2*s.halfLength/s.travel)-(d.motor.vel.x*s.dx+d.motor.vel.z*s.dz);
    if(r<approach*.31+.44&&r>-1.6)jump=true;
    if(r<approach*.12+.44&&r>.4 && d.motor.grounded)d.tap('dash');
  }
  d.hold('jump',jump);
}

it.each(['bow_choirstring','rifle_torkiller'])('from Pilgrim to the Heart with %s, on one life',ranged=>{
  seedBoss(112);
  const rig=G.sleeperRig as SleeperRig;
  rig.root.position.set(138,G.terrain.heightAt(138,-178),-178);
  rig.root.rotation.y=Math.atan2(132,-404)+0.5;
  d=new Duel(-22,-86,15,['scimitar_duskfang',ranged,'whip_drover','garb_signalkeeper']);
  u=G.uzur=new UzurTor();
  u.init();
  // The left rib used to sink through the sand on both descents after
  // the sixth break. The first dip was too quick to fire the safety net.
  let ribClearance=Infinity;
  d.beforeActors=dt=>{
    u.update(dt);
    if(u.phase===3 && u.supportId?.startsWith('rib_')){
      const p=d.motor.pos;
      ribClearance=Math.min(ribClearance,p.y-G.terrain.heightAt(p.x,p.z));
    }
  };
  G.boss={active:true,id:'sleeper'};
  d.tap('swap');d.frame(2);
  expect(d.combat.stance).toBe('ranged');
  G.events.emit('story:cue',{id:'sleeper_wakes'});
  d.frame(69);
  G.events.emit('story:cue',{id:'boss_start'});
  G.events.on('combat:hit',e=>{if(e.attacker===d.player)trace('blow',G.time.now.toFixed(1),e.target?.name,e.amount,e.weak,e.crit);});
  let next=0,now=0,shots=0,prev=0,quiet=0;
  G.events.on('boss:phase',e=>trace('phase',G.time.now,e.phase));
  G.events.on('combat:hit',e=>{if(e.target===d.player)trace('hit',G.time.now.toFixed(1),e.attacker?.name,u.move,e.amount,d.player.hp);});
  for(let f=0;f<30*575 && d.player.alive;f++){
    const p=d.motor.pos;
    const choices=u.cores.filter(x=>!x.broken && x.def.phase===u.phase).sort((a,b)=>p.distanceTo(a.center)-p.distanceTo(b.center));
    const c=choices.find(v=>visible(v.aimPoint(d.aim)))??choices[0];
    const add=!u.onBoard && G.actors.list.filter(a=>a.kind==='enemy' && a.alive && p.distanceTo(a.pos)<55).sort((a,b)=>p.distanceTo(a.pos)-p.distanceTo(b.pos))[0];
    now=G.time.now;
    d.walk(0,0);
    if(u.phase===2 && u.brokenChest===1 && !u.onBoard) {
      d.hold('attack',false);
      d.hold('alt',false);
      if(d.combat.stance==='ranged') d.tap('swap');
      const sign=u.cores[4].broken?-1:1;
      const b=u.shoulder.find(sign<0?'rib_l':'rib_r');
      d.aim.copy(b.grip);
      const w=u.skel.point('chest',sign*19,42,-29.5,spare);
      if(Math.hypot(p.x-w.x,p.z-w.z)>3 && d.motor.grounded)toward(w);
      if(d.motor.grounded && d.combat.lashHint==='Loose rib' && f%8===1)d.tap('alt');
      if(d.motor.grounded)avoid();
      if(f%90===0)trace('board',now.toFixed(2),u.move,point(p),point(w),point(b.grip),d.motor.state,d.combat.stance,d.combat.lashHint,b.visible());
    } else if(c && u.phase<=2) {
      c.aimPoint(d.aim);
      const dist=p.distanceTo(d.aim);
      if(add)add.aimPoint(d.aim);
      if(now>64){
        if(!visible(d.aim) && !add && u.phase===1 && now-next>6){
          spare.set(c.center.x-Math.sin(u.yaw)*44,p.y,c.center.z-Math.cos(u.yaw)*44);
          toward(spare);
        }else if(dist>72)toward(c.center);
        else d.walk(1,dist<39?-.52:dist>58?.39:0);
      }
      let crossing=false;
      if(!u.onBoard && u.phase===2 && u.move!=='enter2' && !add) {
        const side=c.index===4?-1:1;
        const clear=visible(d.aim);
        const w=u.skel.point('chest',side*16,40,-29.5,spare);
        const gap=Math.hypot(p.x-w.x,p.z-w.z);
        if(now-next>5.6 && !clear && ranged.startsWith('bow')) {
          d.walk(-1,.34);
          crossing=true;
          if(f%41===0 && d.motor.grounded)d.tap('dash');
        }else if(gap>5.5){
          toward(w);
          crossing=gap>21;
          if(crossing&&d.motor.speed<.65 && f%34===0)d.tap('dash');
        }else d.walk(0,0);
      }
      if(u.onBoard) {
        d.hold('jump',false);
        d.walk(0,0);
        if(d.combat.stance!=='ranged')d.tap('swap');
        crossing=false;
      }
      d.hold('alt',!crossing);
      if(ranged.startsWith('bow')) {
        d.aim.y+=.000945*p.distanceToSquared(d.aim);
        d.hold('attack',!crossing && now>=61 && !!(c.exposed||add) && f%36<24);
      } else if(now>=61 && (c.exposed||add) && f%5===0)d.tap('attack');
      if(d.player.hp<d.player.maxHp*.54 && f%28===1)d.tap('heal');
      if(!u.onBoard)avoid();
      if(u.phase===2 && f%240===0)trace('path',now.toFixed(1),point(p),point(spare),visible(d.aim),u.move);
    }
    if(u.phase>=3)break;
    const rescued=d.motor.rescues;
    const x0=p.x,y0=p.y,z0=p.z;
    d.frame();
    if(d.motor.rescues!==rescued)trace('lost',now.toFixed(1),d.motor.lastRescue,[x0,y0,z0].map(Math.round),point(p),u.move,u.contacts.map(point));
    if(d.dealt!==prev){shots++;if(next>0)quiet=Math.max(quiet,now-next);next=now;prev=d.dealt;}
    if(f%300===0)trace('travel',Math.round(now),u.phase,u.move,point(p),c?.index,c?point(c.center):'',add?.name,d.player.hp,d.combat.stance,Math.round(d.dealt),u.cores.map(c=>c.hp).join(','));
  }
  trace('result',u.supportId,d.motor.rescues,now,d.player.hp,d.received,point(d.motor.pos),u.log,shots,quiet);
  expect(d.player.alive).toBe(true);
  expect(u.phase).toBe(3);
  expect(u.onBoard).toBe(true);
  d.hold('alt',false);
  d.hold('attack',false);
  d.hold('jump',false);
  d.walk(0,0);
  d.tap('swap');d.frame();
  const side=u.supportId!.endsWith('l')?'_l':'_r';
  d.until(()=>u.move==='kneel'&&u.moveT>1.64,25);
  for(const id of ['cleft','cheek','brow','shoulder','saddle','gap']) {
    const b=u.shoulder.find(id==='gap'?id:id+side);
    if(id==='saddle'){
      const shoulder=u.shoulder.find('shoulder'+side);
      d.aim.copy(shoulder.centre);d.walk(0,1);
      d.until(()=>{d.aim.copy(shoulder.centre);return u.shoulder.braced},1.5);
      d.walk(0,0);
      d.until(()=>u.move==='shrug'||u.move==='roar');
      d.until(()=>u.move==='kneel'&&u.moveT>1.52,10);
    }
    d.aim.copy(b.grip);d.frame(3);
    trace('climb',id,G.time.now.toFixed(1),point(d.motor.pos),point(b.grip),b.visible(),u.move,u.moveT.toFixed(1),d.combat.lashHint,u.supportId);
    expect(d.combat.lashHint).toBe(b.def[1]);
    d.tap('alt');
    d.until(()=>{d.aim.copy(b.grip);return u.supportId===b.id;},4.22);
    d.frame(6);
  }
  expect(u.crownReachable()).toBe(true);
  d.tap('interact');d.frame();
  trace('finish',G.time.now,d.player.hp,d.received,d.motor.rescues,u.state);
  trace('rib clearance',ribClearance);
  expect(Number.isFinite(ribClearance)).toBe(true);
  expect(ribClearance).toBeGreaterThan(.1);
  expect(d.motor.rescues).toBe(0);
  expect(u.log.coreBreaks).toHaveLength(6);
  expect(u.state).toBe('heart');
  d.until(()=>u.state==='dead',15);
  expect(d.player.alive).toBe(true);
},120_000);
