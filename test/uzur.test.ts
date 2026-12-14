// One full solid world and one bone-for-bone rig. Tests share neither the
// combat controller nor player input. Every lift/strike uses the public tick.
import { PerspectiveCamera, Vector3 } from 'three';
import { CameraRig } from '../src/entities/cameraRig';
import { beforeAll, afterEach, describe, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { angleDelta } from '../src/core/math';
import { raycastWorld } from '../src/core/physics';
import { TOWN } from '../src/world/zone';
import { isOpenGround } from "../src/core/openGround";
import { HazardField } from '../src/boss/hazards';
import { Singer } from '../src/mounts/singer';
import { Story } from '../src/quests/story';
import { bossStats, seedBoss, snapPlayer } from '../src/boss/util';
import { UzurTor, UZUR_CORES } from '../src/boss/uzurTor';
import { SleeperRig } from '../src/entities/sleeperRig';
import { ridgeYaw } from '../src/entities/ridge';
import { surveyBody } from './mountainEnvelope';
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

function start(cores:string[]=ids.slice(0,5),site=west,hz=30,kit?:string[]){
  seedBoss(112);
  d=new Duel(-112,-142,15,kit,hz);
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
  it('opens on the measured bone, rejects a sealed hit and keeps spent sockets on reload',()=>{
    start([]);
    const rig=G.sleeperRig as SleeperRig;
    const tick=()=>{
      d.frame();
      rig.update(d.dt,G.time.now);
    };
    tick();
    for(let i=0;i<6;i++){
      expect(rig.corePos(i,new Vector3()).distanceTo(u.cores[i].center)).toBeLessThan(.001);
      expect(rig.cores[i].open).toBe(i<4);
    }
    const hit=(j:number,amount:number)=>u.cores[j].takeDamage({attacker:d.player,kind:'pierce',zone:'core',amount});
    expect(hit(4,15000).blocked).toBe(true);
    expect(hit(1,2000).dealt).toBeGreaterThan(0);
    tick();
    expect(rig.cores[4].glow.w).toBe(0);
    expect(rig.cores[1].glow.w).toBeGreaterThan(.9);
    expect(hit(0,30000).dealt).toBeGreaterThan(0);
    tick();
    expect(rig.cores[0].pieces.every(p=>p.age===d.dt)).toBe(true);
    const saved=u.serialize();
    expect(saved.broken).toEqual(['leg_fl']);
    u.restore(saved);
    tick();
    expect(rig.cores[0].pieces.every(p=>p.age===Infinity)).toBe(true);
    expect(rig.cores[0].glow.y).toBe(0);
    expect(rig.cores[1].glow.z).toBe(0);
    expect(rig.cores[1].pieces.every(p=>p.age===-1)).toBe(true);
  });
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
  // The near edge of the far breastplate used to take every high
  // release from the left rib. Test the living hull, including the lift
  // a player can add by hand on top of the touch profile's correction.
  it.each([[-1,30],[1,30],[-1,60],[1,60],[-1,120],[1,120]])('clears both lines of the chest opening from rib %i at %i Hz',(sign,hz)=>{
    start([...ids.slice(0,4),sign<0?'chest_l':'chest_r'],west,hz);
    const rib=approach(sign),core=u.cores[sign<0?5:4];
    G.input.device='touch';
    d.combat.setStance('ranged',true);
    d.tap('alt');
    const ends:string[]=[];
    G.events.on('fx:projectileEnd',e=>ends.push(e.hit));
    const period=Math.round(1.35*hz);
    for(let i=0;i<7*period;i++){
      d.aim.copy(core.center);
      if(Math.floor(i/period)%2===0)d.aim.y+=1.1;
      d.hold('attack',i%period<.9*hz);
      d.frame();
      if(i%period===hz){
        expect(u.supportId).toBe(rib.id);
        expect(core.exposed).toBe(true);
        expect(d.combat.aim.target?.id).toBe(core.id);
      }
    }
    d.frame(Math.ceil(.22*hz));
    expect(ends).toEqual(Array(7).fill('actor'));
    expect(d.weakHits).toBe(7);
    expect(core.taken).toBe(d.dealt);
  },30000);
  it.each([4,5])('drains before closing, then feeds the sweep from surviving core %i',live=>{
    start([...ids.slice(0,4),ids[9-live]]);
    const rig=G.sleeperRig as SleeperRig;
    const crystal=rig.cores[live],spent=rig.cores[9-live];
    const charges:number[]=[];
    G.events.on('fx:spawn',e=>{if(e.kind==='uzur_charge')charges.push(e.scale!);});
    const opening=()=>{
      d.until(()=>u.move==='vent'&&u.moveT>2,18);
      expect(crystal.pressure.x).toBe(1);
      expect(spent.pressure.x).toBe(0);
      d.until(()=>u.moveT>13,12);
      expect(crystal.open).toBe(true);
      expect(crystal.pressure.x).toBeCloseTo(.5,1);
      d.until(()=>u.moveT>13.87);
      expect(crystal.open).toBe(true);
      expect(crystal.pressure.x).toBeLessThan(.07);
      d.until(()=>u.move==='beam_aim',10);
      expect(crystal.open).toBe(false);
      expect(crystal.pressure.x).toBe(0);
      d.until(()=>u.sweep.active && u.sweep.time>1);
      expect(u.sweep.source).toBe(live);
      expect(crystal.pressure.y).toBeGreaterThan(.5);
      expect(spent.pressure.y).toBe(0);
      d.until(()=>u.move==='beam_end');
      expect(crystal.pressure.toArray()).toEqual([1,0]);
    };
    opening();
    opening();
    expect(charges).toEqual([live+1,live+1]);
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
  it.each([30,60])('dives through a planted ring without dodge credit, then breaches into a new hit at %i Hz', hz=>{
    const previous={singer:G.singer,story:G.story};
    d=new Duel(31,109.95,15,[],hz);
    u=G.uzur=new UzurTor();
    u.init();
    const singer=G.singer=new Singer(),story=G.story=new Story(),field=new HazardField();
    let ready=false,evades=0;
    G.events.on('ui:prompt',e=>{if(e.action==='alt'&&e.text==='Hook the Singer')ready=true;});
    G.events.on('combat:evaded',()=>evades++);
    const contact=()=>d.player.takeDamage({attacker:u.body,amount:24,kind:'crush'}).dealt;
    const band=(shape:'circle'|'ring')=>{
      const {x,y,z}=d.motor.pos;
      return field.add({shape,src:u.body,x:x+3,z,floorY:y,r:6,r0:3,w:3,delay:0,
        life:.8,dmg:.18,percent:true,kind:'shock',jumpable:true});
    };
    try {
      d.rpg.addItem('singer_hook');
      d.rpg.addItem('singer_caller');
      story.set('sleeper_awake');
      expect(singer.useCaller()).toBe(true);
      d.until(()=>ready,17);
      d.tap('alt');
      d.frame(Math.ceil(hz*.45));
      d.tap('jump');
      d.until(()=>singer.riding,4);
      expect(contact()).toBeGreaterThan(0);
      d.tap('slide');
      d.frame();
      expect(singer.riderInvulnerable).toBe(true);
      const hp=d.player.hp, before=bossStats.dodged;
      expect(contact()).toBe(0);
      d.frame(Math.floor(hz*1.4));
      expect(singer.riderInvulnerable).toBe(true);
      snapPlayer();
      const ring=band('ring'), slam=band('circle');
      field.update(d.dt);
      expect([ring.hit,slam.hit]).toEqual([true,true]);
      d.until(()=>!singer.riderInvulnerable,.2);
      expect(singer.riderDucked).toBe(true);
      snapPlayer();
      field.update(d.dt);
      expect(field.hits).toBe(0);
      expect(d.player.hp).toBe(hp);
      expect(bossStats.dodged).toBe(before);
      expect(evades).toBe(0);
      d.tap('slide');
      d.frame();
      expect(singer.riderInvulnerable).toBe(false);
      snapPlayer();
      band('circle');
      field.update(d.dt);
      expect(field.hits).toBe(1);
      expect(d.player.hp).toBeLessThan(hp);
      expect(contact()).toBeGreaterThan(0);
    } finally {
      singer.dispose();
      Object.assign(G,previous);
    }
  },30000);
  it.each(['hit','lee','dive','back','dodge'])('a call facing out queues all four answers and the first sweep, response %s',how=>{
    const rig=G.sleeperRig as SleeperRig;
    rig.root.position.set(138,G.terrain.heightAt(138,-178),-178);
    rig.root.rotation.y=ridgeYaw;
    rig.setShellIntact(true);
    d=new Duel(-22,-86,15);
    d.aim.set(-22,0,-55);
    u=G.uzur=new UzurTor();
    u.init();
    const pass=how==='lee'?surveyBody(u):null;
    let airborne=0,landed=0;
    if(pass){
      const faces=rig.shell.reduce((n,c)=>n+c.mesh.geometry.index!.count,0);
      rig.update(0,0);
      expect(rig.stone[1].mesh.geometry.drawRange.count).toBe(faces);
      G.events.on('fx:spawn',e=>{
        if(e.kind==='uzur_shale')airborne++;
        if(e.kind==='uzur_scree')landed++;
      });
    }
    d.beforeActors=dt=>{u.update(dt);pass?.sample()};
    G.boss={active:true,id:'sleeper'};
    const replies:string[]=[];
    const cry:number[][]=[];
    G.events.on('fx:spawn',e=>{
      if(e.kind==='uzur_roar'){
        expect([e.x,e.y,e.z]).toEqual(u.mouth.toArray());
        cry.push([e.x,e.y,e.z,u.stateT]);
      }
    });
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
    expect(cry).toEqual([u.firstCry.toArray()]);
    expect(u.firstCry.w).toBeCloseTo(6.73,1);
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
    if(pass){
      trace('wakeBounds',pass.samples,pass.maxima,pass.worst,pass.slip,airborne,landed);
      expect(airborne).toBeGreaterThan(100);
      expect(landed).toBeGreaterThan(4);
      expect(pass.slip.gone).toBe(rig.shell.length);
      expect(pass.slip.atLast).toBeLessThan(-5.99);
      expect(pass.slip.lateral).toBeLessThan(2.5);
      expect(pass.slip.drop).toBeLessThan(5.5);
      expect(pass.maxima.shell).toBeGreaterThan(0);
      expect(pass.inside,JSON.stringify(pass.worst)).toBe(true);
    }
  },30000);
});
describe('stride',()=>{
  it.each([[0,false],[0,true],[4,true]] as const)('a stationary archer can land hits but dies on the southern sand, %i cores broken, Banner bow %s',(broken,banner)=>{
    // Level and loadout from the second New campaign. No supplied healing.
    start(ids.slice(0,broken),west,30,banner?['scimitar_shamshir','bow_banner','whip_thundercrack','garb_bannerbreaker']:undefined);
    d.motor.teleport(-75,G.terrain.heightAt(-75,-81)+.12,-81);
    d.combat.setStance('ranged',true);
    d.hold('alt',true);
    let prev=d.dealt,last=d.received;
    for(let f=0;f<90*30 && d.player.alive;f++){
      const c=u.cores.filter(x=>x.exposed&&!x.broken).sort((a,b)=>d.motor.pos.distanceTo(a.center)-d.motor.pos.distanceTo(b.center))[0]??u.cores[0];
      const dist=d.motor.pos.distanceTo(c.center);
      d.aim.copy(c.center);
      d.aim.y+=dist*dist*(banner ? .00095 : .0014);
      d.hold('attack',banner?f%29<21:f%46<33);
      d.frame();
      if(prev!==d.dealt || last!==d.received){
        trace('strike',G.time.now.toFixed(1),u.move,c.index,Math.round(dist),d.dealt-prev,d.received-last,d.player.hp,d.weakHits);
        prev=d.dealt;
        last=d.received;
      }
    }
    expect(d.dealt).toBeGreaterThan(banner?5000:500);
    expect(u.cores.slice(broken,broken?6:4).some(c=>!c.broken)).toBe(true);
    if(!broken)expect(u.bearing.feet[0].banks+u.bearing.feet[1].banks).toBeGreaterThan(0);
    else expect(u.log.attacks.rockfall).toBeGreaterThan(0);
    expect(d.player.alive).toBe(false);
  },30000);
});
describe('stride reactions',()=>{
  it('turns a stranded final wrist off the plateau onto reachable sand',()=>{
    // Interrupted westward pursuit, turned back along the side of the
    // plateau. The old stance kept the only surviving arm on its rim.
    start(ids.slice(1,4),{x:16.730762,z:-128.599266,yaw:-1.957});
    d.motor.teleport(39.79,G.terrain.heightAt(39.79,-117.59)+.1,-117.59);
    const wrist=u.contacts[0];
    let seconds=0,low=0,high=0,change=0;
    for(let i=0;i<30*29 && d.player.alive;i++){
      const yaw=u.yaw;
      d.frame();
      change=Math.max(change,Math.abs(angleDelta(yaw,u.yaw))/d.dt);
      if(wrist.y>9)high++;
      if(u.move==='walk' || wrist.y>G.terrain.heightAt(wrist.x,wrist.z)+5.2 ||
         !G.terrain.isLooseSand(wrist.x,wrist.z))continue;
      if(!seconds)seconds=G.time.now;
      if(++low>=45)break;
    }
    trace('replant',seconds,change,point(wrist),low);
    expect(high).toBeGreaterThan(40);
    expect(change).toBeLessThan(.16);
    expect(low).toBeGreaterThanOrEqual(45);
    expect(seconds).toBeLessThan(25);
    expect(G.terrain.slopeAt(wrist.x,wrist.z)).toBeLessThan(.55);
    expect(d.motor.rescues).toBe(0);
  },30000);

  it.each([true,false])('the fall waits at the old footprint, archer moved %s',moving=>{
    start([]);
    d.motor.teleport(-4,G.terrain.heightAt(-4,-64)+.15,-64);
    d.aim.set(-4,6,-127);
    d.combat.setStance('ranged',true);
    d.hold('attack',true);
    d.frame();
    expect(u.planted.some(Boolean)).toBe(true);
    d.until(()=>u.hazards.list.some(h=>h.fxKind==='stone_chips'),7);
    const h=u.hazards.list.find(h=>h.fxKind==='stone_chips')!;
    const x=h.x,z=h.z;
    trace('lost',moving,G.time.now,point(d.motor.pos),x,z,h.delay);
    d.hold('attack',false);
    if(moving)d.walk(1,0);
    d.frame(41);
    expect(h.x).toBe(x);
    expect(h.z).toBe(z);
    expect(d.received).toBe(0);
    d.frame(12);
    trace('lost',moving,G.time.now,point(d.motor.pos),d.received,u.log);
    expect(d.received>0).toBe(!moving);
  });
  it('credits a shot below the rear shin and pushes a rideable bank at the front',()=>{
    start([]);
    d.motor.teleport(-6,G.terrain.heightAt(-6,-86)+.15,-86);
    d.combat.setStance('ranged',true);
    d.hold('alt',true);
    const f=u.bearing.feet[2];
    d.until(()=>f.edge.active && G.time.now>1.87);
    let shot='';
    G.events.on('combat:hit',h=>{if(h.target===u.cores[2])shot=String(h.weak);});
    for(let i=0;i<56;i++){
      d.aim.copy(f.heel);
      d.aim.y+=.77;
      d.hold('attack',i<33);
      d.frame();
    }
    trace('lost',shot,G.time.now,point(f.heel),u.cores[2].taken,u.bearing.feet[0].banks);
    expect(shot).toBe('true');
    expect(u.cores[2].taken).toBeGreaterThan(170);
    expect(u.bearing.feet[0].banks).toBeGreaterThan(0);
    expect(G.wakes.list.some(w=>w.cut.kind==='stomp' && w.length>6)).toBe(true);
  });
});

describe('stride with the Singer',()=>{
  it('uses the front segments and approach speed, then leaves recoil time',async()=>{
    start([]);
    const c=u.cores[2];
    d.until(()=>u.bearing.feet[2].edge.active);
    const {Singer}=await import('../src/mounts/singer');
    const singer=G.singer=new Singer();
    try {
      const p=u.contacts[2];
      singer.segments[0].pos.set(p.x,G.terrain.heightAt(p.x,p.z)+5,p.z);
      singer.speed=22;
      u.update(d.dt);
      expect(c.hp).toBe(c.maxHp);
      singer.mode='riding';
      singer.speed=1;
      u.update(d.dt);
      expect(c.hp).toBe(c.maxHp);
      singer.speed=22;
      u.update(d.dt);
      expect(c.hp).toBeLessThan(c.maxHp*.78);
      expect(singer.lastRamSpeed).toBe(22);
      expect(u.bearing.feet.map(f=>f.recoil>0)).toEqual([false,false,true,false]);
      expect(singer.speed).toBeLessThan(12);
      singer.speed=22;
      u.update(d.dt);
      expect(u.log.rams).toBe(1);
    } finally {
      singer.dispose();
      G.singer=undefined;
    }
  });
});
describe('Scouts at the edge',()=>{
  it('banks intermediate core breaks after the objective and phase have advanced',()=>{
    start([]);
    let events=0;
    const seen:string[]=[];
    G.events.on('boss:core',p=>{if(p.broken)events++;});
    d.rpg.requestSave=()=>{seen.push([events,u.phase,u.serialize().broken.length].join('/'));};
    for(const index of [0,2,3,1,5,4]){
      const c=u.cores[index];
      c.forceDamage(c.maxHp);
      c.forceDamage(c.maxHp);
    }
    expect(seen).toEqual(['1/1/1','2/1/2','3/1/3','4/2/4','5/2/5','6/3/6']);
  });
  it('can leave the town scout when a dormant fist rests above the road after Continue',()=>{
    const site={x:5.308921270062311,z:-129.59428494251287,yaw:-3.0397422367257296};
    start(ids,site);
    G.quests={currentStep:()=>({id:'crown'})};
    try {
      d.motor.teleport(-5.7751,G.terrain.heightAt(-5.7751,49.8175)+.12,49.8175);
      u.restore({state:'awake',broken:ids,...site});
      d.frame(20);
      trace('scout crown',u.state,u.root,u.yaw,u.contacts);
      expect(u.state).toBe('roam');
      expect(Math.hypot(d.motor.pos.x-u.contacts[1].x,d.motor.pos.z-u.contacts[1].z)).toBeLessThan(31);
      expect(u.canResumeAtEdge).toBe(true);
      const edge=u.approachSpot()!;
      expect(edge).not.toBeNull();
      for(const f of u.contacts)expect(Math.hypot(edge.x-f.x,edge.z-f.z)).toBeGreaterThanOrEqual(31);
    }finally{G.quests=undefined;}
  });

  it('stays clear of Lastwater while its patrol comes within the usual range',()=>{
    start(['leg_fl'],{x:-12,z:-117,yaw:Math.PI/2});
    G.quests={currentStep:()=>({id:'legs'})};
    try {
      d.motor.teleport(8.5,G.terrain.heightAt(8.5,-5.6)+.15,-5.6);
      d.frame(8);
      expect(u.state).toBe('roam');
      expect(Math.hypot(d.player.pos.x-u.root.x,d.player.pos.z-u.root.z)).toBeLessThan(150);
      expect(u.hazards.list.length).toBe(0);
      expect(u.serialize().broken).toEqual(['leg_fl']);
      expect(u.canResumeAtEdge).toBe(true);
      const p=u.approachSpot()!;
      d.motor.teleport(p.x,p.y,p.z,p.yaw);
      d.frame(8);
      expect(u.state).toBe('fight');
      expect(u.brokenLegs).toBe(1);
    }finally{G.quests=undefined;}
  });

  it.each([[133,-175],[69,-156],[50.7,-150],[-39,-144]])('finds sand with room to dodge at the real checkpoint %i %i',async(x,z)=>{
    start(['leg_fl'],{x,z,yaw:Math.PI/2});
    const saved=u.serialize();
    G.quests={currentStep:()=>({id:'legs'})};
    const {Singer}=await import('../src/mounts/singer');
    const singer=G.singer=new Singer();
    try{
      d.motor.teleport(-6.05,G.terrain.heightAt(-6.05,50.3)+.12,50.3);
      u.restore(saved);
      d.frame(2);
      const p=u.approachSpot()!;
      trace('runout',x,z,p.x,p.z,singer.canCallAt(p.x,p.z));
      expect(p).not.toBeNull();
      expect(G.terrain.isLooseSand(p.x,p.z)).toBe(true);
      expect(Math.hypot(p.x+8,p.z-14)).toBeGreaterThanOrEqual(68);
      for(let i=0;i<12;i++){
        const a=p.yaw+i*Math.PI/6;
        const h=G.terrain.heightAt(p.x+13*Math.sin(a),p.z+13*Math.cos(a));
        expect(Math.abs(h-p.y)).toBeLessThan(7.5);
      }
      d.motor.teleport(p.x,p.y,p.z,p.yaw);
      d.frame(2);
      expect(u.state).toBe('fight');
      const first=singer.callerSpot!;
      trace('pass',p.x,p.z,first);
      expect(singer.canCallAt(p.x,p.z)).toBe(true);
      expect(Math.hypot(first.x-p.x,first.z-p.z)).toBeLessThan(.12);
      d.player.takeDamage({attacker:u.body,kind:'crush',amount:1e5});
      expect(d.player.alive).toBe(false);
      d.player.respawn();
      d.frame(2);
      const next=singer.callerSpot!;
      trace('respawn',d.motor.pos,next);
      expect(Math.hypot(next.x-d.motor.pos.x,next.z-d.motor.pos.z)).toBeLessThan(17.1);
      expect(u.brokenLegs).toBe(1);
    }finally{singer.dispose();G.quests=G.singer=undefined;}
  },30000);

  it('can lash a returning Singer before the first rockfall',async()=>{
    start(['leg_fl'],{x:50.7,z:-150,yaw:Math.PI/2});
    const {Singer}=await import('../src/mounts/singer');
    const singer=G.singer=new Singer();
    G.quests={currentStep:()=>({id:'legs'})};
    let prompt=0;
    G.events.on('ui:prompt',e=>{if(e.text==='Hook the Singer' && e.action==='alt')prompt=G.time.now;});
    try{
      d.rpg.addItem('singer_hook');
      d.motor.teleport(-6.05,G.terrain.heightAt(-6.05,50.3)+.12,50.3);
      const saved=u.serialize();
      u.restore(saved);
      d.frame(228); // Time in the wild during the walk from Lastwater
      u.restore(saved);
      d.frame(2);
      const p=u.approachSpot()!;
      const at=G.time.now;
      const line=singer.previewPass(p.x,p.z)!;
      // Both the approaching head and the mountain fit the narrow view
      // while the first segment presents its flank.
      const across=Math.atan2(p.x-line.x-8*line.dx,p.z-line.z-8*line.dz);
      expect(Math.abs(angleDelta(p.viewYaw,across))).toBeLessThan(.22);
      expect(Math.abs(angleDelta(p.viewYaw,p.yaw))).toBeLessThan(.22);
      expect(p.pitch).toBeGreaterThan(.12);
      const ray=u.root.clone().sub(new Vector3(p.x,p.y+1.58,p.z));
      ray.y+=23;
      ray.normalize();
      expect(raycastWorld(p.x,p.y+1.58,p.z,ray.x,ray.y,ray.z,38).hit).toBe(false);
      d.motor.teleport(p.x,p.y,p.z,p.yaw);
      d.until(()=>prompt>0,25);
      trace('caught',p,prompt-at,d.received,u.log.attacks.rockfall);
      expect(prompt-at).toBeLessThan(10);
      d.frame(10); // A third of a second to read the prompt
      d.tap('alt');
      d.frame();
      expect(singer.mode).toBe('hooked');
      d.frame(14);
      d.tap('jump');
      d.until(()=>singer.riding,4);
      expect(u.log.attacks.rockfall??0).toBe(0);
      expect(d.received).toBe(0);
    }finally{singer.dispose();G.quests=G.singer=undefined;}
  },30000);

  it('can Rise clear of the west edge after the long pursuit',async()=>{
    start(ids.slice(2,4),{x:-127.084895,z:-89.680307,yaw:Math.PI/2});
    const {Singer}=await import('../src/mounts/singer');
    const singer=G.singer=new Singer();
    try{
      d.motor.teleport(-203.339045,-4.137876,-68.814011);
      d.frame(2);
      singer.summonForBoss(u.root.x,u.root.z);
      d.player.takeDamage({attacker:u.body,kind:'crush',amount:1e5});
      expect(d.player.alive).toBe(false);
      d.player.respawn();
      d.frame(5);
      const next=singer.callerSpot!;
      const p=d.motor.pos.clone();
      trace('west',p,next);
      expect(Math.max(Math.abs(p.x),Math.abs(p.z))).toBeLessThanOrEqual(216);
      expect(d.motor.grounded).toBe(true);
      expect(Math.hypot(next.x-p.x,next.z-p.z)).toBeLessThan(17.1);
      expect(u.brokenLegs).toBe(2);
      expect(u.hazards.list.length).toBe(0);
      d.aim.copy(u.root);
      d.walk(1,0);
      d.tap('dash');
      d.frame(1);
      expect(d.motor.state).toBe('dodge');
      d.frame(29);
      trace('escaped',d.motor.pos);
      expect(d.motor.pos.distanceTo(p)).toBeGreaterThan(4);
      expect(d.player.hp).toBe(d.player.maxHp);
      expect(G.terrain.slopeAt(d.motor.pos.x,d.motor.pos.z)).toBeLessThan(.6);
    }finally{singer.dispose();G.singer=undefined;}
  },30000);

  it.each([0,2,4,5,6])('rejoins a loaded route with %i broken',n=>{
    start(ids.slice(0,n));
    const saved=u.serialize();
    const step=n<4?'legs':n<6?'chest':'crown';
    try {
      G.quests={currentStep:()=>({id:step})};
      d.motor.teleport(10,G.terrain.heightAt(10,24)+.15,24);
      u.restore({...saved,passage:21});
      d.frame(3);
      expect(u.approachSpot()).toBeNull();
      u.restore(saved);
      d.frame(3);
      expect(u.state).toBe('roam');
      const p=u.approachSpot()!;
      trace('scout',n,p);
      expect(p).not.toBeNull();
      expect(isOpenGround(p.x,p.y,p.z)).toBe(true);
      expect(Math.hypot(p.x-u.root.x,p.z-u.root.z)).toBeCloseTo(134,-1);
      expect(G.wakes.heightAt(p.x,p.z)).toBe(0);
      d.motor.teleport(p.x,p.y,p.z,p.yaw);
      d.frame(6);
      expect(u.state).toBe('fight');
      expect(u.phase).toBe(n===6?3:n>=4?2:1);
      expect(u.serialize().broken).toEqual(ids.slice(0,n));
      expect(d.motor.rescues).toBe(0);
    }finally{G.quests=undefined;}
  },30000);

  it.each([4,5,6])('keeps %i broken joints down at a reached checkpoint',n=>{
    const site={x:16.321177,z:-131.692923,yaw:2.042112};
    start(ids.slice(0,n),site);
    const saved=u.serialize();
    try {
      G.quests={currentStep:()=>({id:n===6?'crown':'chest'})};
      d.motor.teleport(8.5,G.terrain.heightAt(8.5,-5.6)+.1,-5.6);
      u.restore(saved);
      d.frame(122);
      expect(u.state).toBe('roam');
      expect(u.move).toBe('none');
      expect(u.serialize()).toMatchObject(site);
      const p=u.approachSpot()!;
      trace('low',n,p);
      expect(Math.abs(angleDelta(p.yaw,site.yaw+Math.PI))).toBeLessThan(1);
      d.motor.teleport(p.x,p.y,p.z,p.yaw);
      d.frame(6);
      expect(u.state).toBe('fight');
      expect(u.phase).toBe(n===6?3:2);
      d.motor.teleport(8.5,G.terrain.heightAt(8.5,-5.6)+.1,-5.6);
      d.frame(8);
      expect(u.move).toBe('none');
      const unengaged=u.serialize();
      d.frame(74);
      expect(u.serialize()).toMatchObject(unengaged);
      u.restore(saved,false);
      d.frame(4);
      expect(u.serialize()).toMatchObject({...west,broken:ids.slice(0,n)});
    }finally{G.quests=undefined;}
  },30000);
});

describe('Ending',()=>{
  // Desk run 1797182051491. At +5 s the rising mass of the forearm
  // shoved the courier eight metres off an initially clear spot into
  // the rock wall of Wormgrave. Verify the whole route back to control.
  it.each([[30,'heart'],[60,'heart'],[60,'collapse']] as const)('can set out for Lastwater unaided after the fall at Wormgrave at %i Hz from %s',(hz,beat)=>{
    const site={x:-32.04536116527244,z:-127.26648348015785,yaw:2.2659626552096412};
    start(ids,site,hz);
    u.restore({state:'dead',finish:{beat,t:beat==='heart'?.1:3.73},broken:ids,...site});
    d.frame();
    d.until(()=>u.state==='collapse',5);
    const p=d.motor.pos;
    const first=p.clone();
    d.until(()=>u.state==='dead',8);
    d.frame(8*hz);
    trace('after fall',point(first),point(p),u.settling.choice,d.motor.state,d.motor.rescues);
    expect(p.distanceTo(first)).toBeLessThan(.25);
    expect(d.motor.state).toBe('ground');
    expect(isOpenGround(p.x,p.y,p.z)).toBe(true);
    const distance=()=>Math.hypot(p.x-TOWN.x,p.z-TOWN.z);
    const before=distance();
    d.aim.set(TOWN.x,p.y+1,TOWN.z);
    d.walk(0,1);
    d.frame(2*hz);
    trace('two seconds toward town',point(p),before-distance(),d.motor.rescues);
    expect(before-distance()).toBeGreaterThan(8);
    expect(d.motor.rescues).toBe(0);
    expect(d.player.hp).toBe(d.player.maxHp);
  },30000);
  it.each(['continuous','heart','collapse','quiet','memory','legacy'])('pays after silence with %s',from=>{
    start(ids);
    const log:{event:string;at:number}[]=[];
    const note=(event:string)=>log.push({event,at:+G.time.now.toFixed(2)});
    const events=()=>log.map(x=>x.event);
    const palm:{t:number;dist:number;offset:number}[]=[];
    G.events.on('fx:spawn',e=>{
      if(e.kind==='uzur_heart')palm.push({t:u.stateT,dist:u.ritual.palm.distanceTo(new Vector3(e.x,e.y,e.z)),offset:u.ritual.palm.clone().sub(u.ritual.feet).dot(u.shoulder.normal)});
    });
    G.events.on('boss:defeated',()=>note('defeat'));
    G.events.on('story:cue',c=>{if(c.id.startsWith('sleeper_'))note(c.id);});
    G.events.on('actor:died',c=>{if(c.actor===u.body)note('paid');});
    try {
      if(from==='memory')G.trials={current:{fight:'uzur'}};
      if(from==='legacy') {
        G.quests={currentStep:()=>({id:events().includes('defeat')?'victory':'fall'})};
        u.restore({...west,state:'dead',broken:ids});
        d.frame();
      }else {
        d.until(()=>u.move==='kneel'&&u.moveT>1.38,25);
        const gap=u.shoulder.find('gap');
        d.motor.teleport(gap.centre.x,gap.centre.y+.1,gap.centre.z,u.yaw);
        d.frame(5);
        expect(u.crownReachable()).toBe(true);
        d.tap('interact');
        d.frame();
        expect(u.state).toBe('heart');
        if(from==='heart'){
          d.frame(36);
          const snapshot=u.serialize();
          expect(snapshot.finish?.beat).toBe('heart');
          d.motor.teleport(14,-12,4);
          u.restore(snapshot);
          d.frame(6);
          expect(u.supportId).toBe('gap');
        }
        d.hold('jump',true);
        d.walk(0,1);
        d.until(()=>u.stateT>2.8,5);
        expect(u.supportId).toBe('gap');
        expect(d.motor.pos.distanceTo(u.ritual.feet)).toBeLessThan(.001);
        expect(d.motor.yaw).toBeCloseTo(u.ritual.yaw);
        expect(palm).toHaveLength(1);
        expect(palm[0].t).toBeCloseTo(1.26,1);
        expect(palm[0].dist).toBeLessThan(.001);
        expect(palm[0].offset).toBeCloseTo(.32,2);
        d.walk(0,0);d.hold('jump',false);
        d.until(()=>u.state==='collapse',6);
        expect(events()).toEqual(from==='memory'?[]:['sleeper_falls']);
        if(from==='collapse'){
          d.frame(81);
          const snapshot=u.serialize();
          expect(snapshot.finish?.beat).toBe('collapse');
          d.motor.teleport(14,-12,4);
          u.restore(snapshot);
          d.frame(6);
          expect(u.stateT).toBeCloseTo(2.9,1);
        }
        d.until(()=>u.state==='dead',8);
        trace('landing',from,point(d.motor.pos),d.motor.rescues);
        expect(d.motor.rescues).toBe(0);
        expect(d.player.alive).toBe(true);
      }
      expect(d.rpg.countItem('trophy_sleeper')).toBe(0);
      if(from==='memory'){
        d.frame(270);
        expect(events()).toEqual(['defeat']);
        expect(d.rpg.countItem('trophy_sleeper')).toBe(0);
        u.endMemory();
        expect(G.spawner.suppressed).toBe(false);
        return;
      }
      if(from==='quiet') {
        d.frame(93);
        const snapshot=u.serialize();
        expect(snapshot.finish?.beat).toBe('quiet');
        u.restore(snapshot);
      }else d.frame(93);
      d.frame(146);
      expect(d.rpg.countItem('trophy_sleeper')).toBe(0);
      expect(G.spawner.suppressed).toBe(true);
      d.frame(5);
      trace(from,log);
      expect(events()).toEqual([...(from!=='legacy'?['sleeper_falls']:[]),'sleeper_settled','defeat','paid']);
      expect(log.at(-1)!.at-log.at(-2)!.at).toBeGreaterThanOrEqual(7.99);
      expect(d.rpg.countItem('trophy_sleeper')).toBe(1);
      expect(d.rpg.countItem('scimitar_longsignal')).toBe(0);
      u.restore(u.serialize());
      d.frame(268);
      expect(d.rpg.countItem('trophy_sleeper')).toBe(1);
      expect(events().filter(s=>s==='defeat')).toHaveLength(1);
    }finally{G.trials=G.quests=undefined;}
  },30000);
});

describe('Loose plates',()=>{
  it.each([[-1,.46],[1,1.6]])('frames both ends of the fall side %i at aspect %s',(side,aspect)=>{
    const x=-25*side,z=-137,yaw=Math.PI/2*side;
    start(ids,{x,z,yaw});
    const eye={active:false,look:new Vector3(),pos:new Vector3(),fov:50};
    (G.cam as any).cine=eye;
    G.camera={aspect} as any;
    G.events.on('boss:cine',e=>{
      eye.active=true;
      eye.pos.set(e.x,e.y,e.z);
      eye.look.set(e.tx,e.ty,e.tz);
      eye.fov=e.fov??50;
    });
    const front=new Vector3(),right=new Vector3(),up=new Vector3(),v=new Vector3();
    let extent=0,reach=0,shot=0,stones=0;
    try{
      u.restore({state:'dead',finish:{beat:'collapse',t:0},broken:ids,x,z,yaw});
      for(let i=0;i<215;i++){
        d.frame();
        if(!eye.active || u.state!=='collapse' || u.stateT<.5)continue;
        front.subVectors(eye.look,eye.pos).normalize();
        right.set(-front.z,0,front.x).normalize();
        up.crossVectors(right,front);
        const tangent=Math.tan(Math.PI*eye.fov/360);
        for(const c of u.settling.corners){
          const p=c.world;
          extent=Math.max(extent,Math.abs(p.x),Math.abs(p.z),Math.abs(p.y));
          v.subVectors(p,eye.pos);
          const dx=v.dot(right),dy=v.dot(up),dz=v.dot(front);
          if(dz<=.1)throw new Error('Lens behind the mountain');
          shot=Math.max(shot,Math.abs(dx)/(aspect*dz*tangent),Math.abs(dy)/(dz*tangent));
        }
        for(const f of u.settling.fragments){
          if(!f.live)continue;
          const p=f.pos;
          reach=Math.max(reach,p.distanceTo(f.release));
          stones=Math.max(stones,Math.abs(p.x)+f.size,Math.abs(p.z)+f.size,Math.abs(p.y)+f.size);
        }
      }
      const count=u.settling.fragments.filter(f=>f.landed).length;
      trace('fallen',{side,aspect,pose:u.settling.choice,extent,shot,reach,count,stones,sites:u.contacts.map(point)});
      expect(count).toBe(42);
      expect(reach).toBeGreaterThan(40);
      expect(shot).toBeLessThan(.99);
      expect(extent).toBeLessThan(250);
      expect(stones).toBeLessThan(250);
      expect(u.root.y).toBeCloseTo(G.terrain.heightAt(x,z)-6.4,0);
      d.frame(125);
      expect(u.settling.active).toBe(false);
    }finally{G.camera=undefined as any;}
  },20000);
});

describe('Survey',()=>{
  it('marks the released face as reachable and leaves actual casts unchanged',()=>{
    start(ids.slice(0,5));
    d.until(()=>u.move==='vent' && u.moveT>.8);
    const b=u.shoulder.find('rib_l');
    const p=u.skel.point('chest',-19,42,-29.5,new Vector3());
    d.motor.teleport(p.x,G.terrain.heightAt(p.x,p.z)+.15,p.z);
    const n=G.scene.children.length;
    const view=u.survey()!;
    const contacts:string[]=[];
    G.events.on('player:land',e=>contacts.push(e.surface));
    d.aim.copy(b.grip);
    d.frame(6);
    trace('surveyBefore',view.clear,view.blocked,view.visible);
    expect(view.clear).toEqual(['rib_l']);
    expect(view.blocked).toEqual([]);
    expect(d.combat.lashHint).toBe('Loose rib');
    d.tap('alt');
    d.until(()=>{d.aim.copy(b.grip);return u.onBoard;},4);
    expect(contacts.at(-1)).toBe('rock');
    expect(d.motor.surface).toBe('rock');
    trace('surveyAfter',view.clear,view.blocked,view.visible);
    expect(view.clear).toEqual([]);
    expect(view.visible).toContain('chest_r/core');
    u.survey(false);
    expect(G.scene.children.length).toBe(n);
  },30_000);
});

describe('Break away',()=>{
  it('lets go through teleport, jump and release without a second carry',()=>{
    start();
    const rib=approach(-1);
    d.frame(10);
    const carried=u.shoulder.velocity.clone();
    trace('breakAway',point(carried));
    expect(carried.length()).toBeGreaterThan(.4);
    d.tap('jump');
    d.frame();
    trace('breakAwayJump',u.shoulder.releases,u.supportId,d.motor.state,point(d.motor.vel));
    expect(u.shoulder.releases).toBe(1);
    expect(d.motor.vel.x).toBeCloseTo(carried.x,2);
    expect(d.motor.vel.z).toBeCloseTo(carried.z,2);
    expect(u.supportId).toBeUndefined();
    d.frame(4);
    expect(u.shoulder.releases).toBe(1);
    const stand=rib.centre;
    d.motor.teleport(stand.x,stand.y+.12,stand.z);
    d.until(()=>u.onBoard);
    d.motor.teleport(-98,G.terrain.heightAt(-98,-152)+.12,-152);
    const reset=d.motor.pos.clone();
    expect(u.onBoard).toBe(false);
    expect(u.shoulder.transfer).toBeNull();
    expect(u.shoulder.velocity.length()).toBe(0);
    d.frame(2);
    expect(d.motor.pos.distanceTo(reset)).toBeLessThan(.55);
    expect(u.shoulder.releases).toBe(1);
  },30_000);

  it('returns from every shelf to the edge of the same kneel',()=>{
    start(ids);
    d.until(()=>u.move==='kneel' && u.moveT>1,26);
    for(const b of u.shoulder.beds){
      const p=b.centre;
      d.motor.teleport(p.x,p.y+.11,p.z);
      d.frame(8);
      trace('shelf',b.id,u.move,point(b.centre),point(d.motor.pos),u.supportId);
      expect(u.supportId,b.id).toBe(b.id);
      d.rpg.setHp(0);
      d.frame();
      expect(d.player.alive).toBe(false);
      expect(u.shoulder.support).toBeNull();
      expect(u.shoulder.transfer).toBeNull();
      d.until(()=>d.player.alive,6);
      const {x,y,z}=d.motor.pos;
      trace('return',b.id,u.move,point(d.motor.pos),Math.hypot(x-u.root.x,z-u.root.z));
      expect(isOpenGround(x,y,z),b.id).toBe(true);
      expect(Math.hypot(x-u.root.x,z-u.root.z)).toBeCloseTo(125,-1);
      expect(u.serialize().broken).toEqual(ids);
      expect(u.phase).toBe(3);
      expect(u.onBoard).toBe(false);
      expect(d.motor.rescues).toBe(0);
    }
  },30_000);

  it.each([-1,1])('can leave one saddle across the gap to the other saddle from side %i',side=>{
    start(ids);
    d.until(()=>u.move==='kneel'&&u.moveT>1.01,26);
    const from=u.shoulder.find('saddle_'+(side<0?'l':'r'));
    const to=u.shoulder.find('saddle_'+(side<0?'r':'l'));
    d.motor.teleport(from.centre.x,from.centre.y+.11,from.centre.z);
    d.frame(7);
    expect(u.supportId).toBe(from.id);
    for(const b of [u.shoulder.find('gap'),to]) {
      d.aim.copy(b.grip);
      d.frame(8);
      trace('saddle',side,b.id,d.combat.lashHint,b.visible(),point(d.motor.pos),point(b.grip));
      expect(d.combat.lashHint).toBe(b.def[1]);
      d.tap('alt');
      d.until(()=>{d.aim.copy(b.grip);return u.supportId===b.id},3.4);
      expect(u.supportId).toBe(b.id);
    }
    expect(d.motor.rescues).toBe(0);
  },30_000);

  // The first keyboard run reached Brow at the end of enter3. As
  // the roar begins the Shoulder moves away almost as fast as the rope.
  it.each([[30,0],[60,0],[120,0],[60,.094]])('keeps the shoulder catch through the first roar from Brow at %i Hz, held %f s',(hz,hold)=>{
    start(ids,{x:-32.04536116527244,z:-127.26648348015785,yaw:2.2659626552096412},hz);
    const from=u.shoulder.find('brow_l'),to=u.shoulder.find('shoulder_l');
    d.until(()=>u.move==='enter3' && u.moveT>=6.21,12);
    const p=from.footfall;
    d.motor.teleport(p.x,p.y+.16,p.z);
    d.until(()=>{d.aim.copy(to.grip);return u.move==='roar'&&u.moveT>=.05;},12);
    expect(u.supportId).toBe(from.id);
    expect(d.combat.lashHint).toBe('Shoulder');
    trace('brow',hz,point(d.motor.pos),point(to.grip),u.moveT);
    d.hold('alt',true);
    for(let i=0;i<hz*hold;i++){d.aim.copy(to.grip);d.frame();}
    d.hold('alt',false);
    let high=0,latched=false;
    for(let i=0;i<3.5*hz && u.supportId!==to.id;i++){
      d.aim.copy(to.grip);d.frame();
      if(d.motor.state==='grapple')latched=true;
      high=Math.max(high,d.motor.pos.y);
      if(i%Math.ceil(hz*.10)===0)trace('lift',hz,i,d.motor.state,point(d.motor.pos),point(to.landing),+d.motor.pos.distanceTo(to.landing).toFixed(2));
    }
    expect(latched).toBe(true);
    expect(u.supportId).toBe(to.id);
    expect(high).toBeGreaterThan(55);
    expect(d.motor.rescues).toBe(0);
    d.frame(hz);
    expect(u.supportId).toBe(to.id);
  },30000);

  it.each([-1,1])('can cast across the lift at side %i',sign=>{
    start(ids);
    d.until(()=>u.move==='kneel' && u.moveT>1.6,30);
    const side=sign===-1?'l':'r';
    const from=u.shoulder.find('band_'+side),to=u.shoulder.find('shoulder_'+side);
    const p=from.landing;
    d.motor.teleport(p.x,p.y+.12,p.z);
    d.until(()=>u.move==='shrug' && u.moveT>1.06,32);
    expect(u.supportId).toBe(from.id);
    expect(u.shoulder.braced).toBe(false);
    d.aim.copy(to.grip);
    d.frame(2);
    trace('cast',side,d.combat.lashHint,u.move,u.moveT);
    expect(d.combat.lashHint).toBe('Shoulder');
    const damage=d.received;
    d.tap('alt');
    d.until(()=>{d.aim.copy(to.grip);return u.moveT>1.60;},1);
    trace('across',d.motor.state,u.shoulder.escaping,u.shoulder.transfer?.id,u.moveT,point(d.motor.pos));
    expect(u.shoulder.escaping).toBe(true);
    expect(d.received).toBe(damage);
    d.until(()=>u.supportId===to.id,3.4);
    d.frame(12);
    expect(u.supportId).toBe(to.id);
    expect(d.motor.rescues).toBe(0);
  },30_000);
});

describe('Envelope',()=>{
  it.each([10,60])('checks all 24 limb orders with both first chest sides at %i Hz',hz=>{
    start([]);
    const bounds=surveyBody(u);
    const orderings=(xs:number[]):number[][]=>xs.length?
      xs.flatMap(x=>orderings(xs.filter(y=>y!==x)).map(seq=>[x,...seq])):[[]];
    const limbs=orderings([0,1,2,3]);
    const legs=new Set<string>();
    const ang=Math.PI/2;
    const run=(done:()=>boolean,limit=300)=>{
      let i=0;
      // Same time budget, with a fine pass for the tips of the
      // vertically accelerating knuckles on the last windup frames.
      while(!done()&&i++<limit*hz/10){
        G.time.now+=1/hz;
        G.time.frame++;
        G.time.dt=1/hz;
        if(i%hz===0)G.physics.step();
        u.update(1/hz);
        bounds.sample();
      }
      if(!done())throw new Error([u.state,u.move,u.moveT,point(u.root)].join(' '));
    };
    try{
      G.trials={current:{fight:'uzur'}};
      d.player.invulnTime=10000;
      for(const order of limbs)for(const first of [4,5]){
        u.endMemory();
        const side=first===4?-1:1;
        const site={x:side*25,z:-137,yaw:-side*ang};
        const px=side*126,pz=-156+order[0]*18;
        d.motor.teleport(px,G.terrain.heightAt(px,pz)+.15,pz);
        d.motor.setExternal(true);
        u.restore({state:'awake',broken:[],...site});
        u.startFight();
        const take=(i:number)=>{
          const c=u.cores[i];
          expect(c.exposed).toBe(true);
          c.forceDamage(c.maxHp);
          expect(c.broken).toBe(true);
        };
        for(const id of order){
          const broken=u.brokenLegs;
          const next=u.fightT+(broken===0?7.4:12.6)+id*.23;
          run(()=>u.fightT>=next);
          take(id);
          legs.add(u.serialize().broken.join());
          expect(u.brokenLegs).toBe(broken+1);
        }
        expect(u.phase).toBe(2);
        run(()=>u.move==='vent'&&u.moveT>=.9);
        take(first);
        run(()=>u.move==='beam',365);
        run(()=>u.move==='vent'&&u.moveT>=.9);
        expect(u.shoulder.beds.filter(b=>b.active).map(b=>b.id)).toEqual([first===4?'rib_l':'rib_r']);
        take(9-first);
        run(()=>u.move==='kneel'&&u.moveT>=1.6);
        expect(u.shoulder.beds.filter(b=>b.active)).toHaveLength(17);
        run(()=>u.move==='shrug',365);
        run(()=>u.move==='kneel'&&u.moveT>=1.6);
        expect(u.serialize().broken).toEqual(ids);
        u.driveHeart();
        run(()=>u.state==='dead'&&u.stateT>=.5);
        // The fall can cover ground that was clear when the courier
        // placed the Heart. Verify the exit against every final pose.
        const seat=d.motor.pos,where=[...order,first,point(u.root),point(seat)].join(' ');
        G.physics.step();
        expect(isOpenGround(seat.x,seat.y,seat.z),where).toBe(true);
        expect(Math.hypot(seat.x-u.root.x,seat.z-u.root.z),where).toBeGreaterThan(100);
        trace('sequence',...order,first,bounds.maxima.rock.toFixed(2),bounds.worst.rock,point(u.root));
      }
      trace('survey',bounds.samples,bounds.maxima,bounds.worst,bounds.limbs,bounds.phases);
      expect(legs.size).toBe(15);
      expect(bounds.inside,JSON.stringify([bounds.worst,bounds.maxima])).toBe(true);
      for(const frames of bounds.limbs)expect(frames).toBeGreaterThan(0);
      for(const phase of ['walk','stomp','slam','vent','beam','roar','kneel','shrug','heart','collapse'])expect(bounds.phases.has(phase),phase).toBe(true);
    }finally{G.trials=undefined;}
  },180_000);
});

it('prefers a loose rib to a second Singer hook at the same input edge',async()=>{
  const site={x:16.321177,z:-131.692923,yaw:2.042112};
  start(ids.slice(0,5),site);
  const {Singer}=await import('../src/mounts/singer');
  d.rpg.addItem('singer_hook');
  const singer=G.singer=new Singer();
  let prompt:string|null=null;
  G.events.on('ui:prompt',e=>{prompt=e.text;});
  try{
    d.until(()=>u.move==='vent' && u.moveT>.4);
    const rib=u.shoulder.find('rib_l');
    const p=u.skel.point('chest',-19,42,-29.5,new Vector3());
    const foot=G.terrain.heightAt(p.x,p.z);
    d.motor.teleport(p.x,foot+.07,p.z);
    d.aim.copy(rib.grip);
    d.frame(3);
    trace('start grip',point(d.motor.pos),point(rib.grip),singer.canCallAt(p.x,p.z),d.combat.lashHint);
    expect(d.combat.lashHint).toBe('Loose rib');
    singer.summonForBoss(u.root.x,u.root.z,d.motor.pos);
    trace('pass',singer.callerSpot,singer.previewPass(p.x,p.z));
    d.aim.copy(d.motor.pos);
    d.aim.z-=15;
    d.until(()=>prompt==='Hook the Singer',9);
    trace('found',point(d.motor.pos),point(rib.grip),u.move);
    d.aim.copy(rib.grip);
    d.frame(3);
    expect(d.combat.lashHint).toBe('Loose rib');
    expect(prompt).not.toBe('Hook the Singer');
    d.hold('alt',true);
    d.frame(3);
    d.hold('alt',false);
    d.frame();
    expect(singer.hasPlayer).toBe(false);
    d.until(()=>u.onBoard,4);
    expect(u.supportId).toBe('rib_l');
    // The same pass can be within reach when the player raises the bow.
    // Even with no targeted grip the held secondary belongs to the bow.
    d.combat.setStance('ranged',true);
    d.aim.copy(u.cores[5].center);
    d.frame(2);
    expect(d.combat.aimedAtGrip).toBe(false);
    // Measured sixth segment offset from the rider on the rib. Put it
    // on the last stable frame of this pass and press without advancing.
    const segment=singer.segments[6];
    segment.pos.copy(d.motor.pos).add(new Vector3(-4.26,.15,11.74));
    expect(singer.surfaced).toBeGreaterThan(.05);
    d.hold('alt',true);
    singer['updatePrompt']();
    expect(singer.hasPlayer).toBe(false);
    expect(prompt).not.toBe('Hook the Singer');
    expect(d.down.has('alt')).toBe(true);
    expect(u.supportId).toBe('rib_l');
    u.shoulder.detach();
    singer['updatePrompt']();
    expect(singer.hasPlayer).toBe(true);
    expect(d.down.has('alt')).toBe(false);
  }finally{singer.dispose();G.singer=undefined;}
},30000);

// After the fifth ram on the desktop memory the right-hand anchor
// was at Y .93 and the sand at the end of its pull was at Y 2.97.
// Let the previous walking pitch carry into that same slump. Recreate
// the airborne cast at the approach velocity, then ride the rising bed.
it.each([30,60,120])('bears on the rib before the folding shoulder buries a cast at %i Hz',hz=>{
  const site={x:61.8593919182058,z:-155.40209916582896,yaw:1.7729985265654844};
  start(ids.filter((_,i)=>i!==4),site,hz,['garb_bannerbreaker','whip_thundercrack']);
  u.pitch=-.17914369812694167;u.roll=.08330128774419057;
  u['startMove']('slump');
  const b=u.shoulder.find('rib_r');
  d.frame(Math.round(6.4*hz));
  const clearance=(p:Vector3)=>p.y-G.terrain.heightAt(p.x,p.z);
  const margin=Math.min(clearance(b.footfall),clearance(b.grip));
  d.motor.teleport(-1.08,12.19,-171.64);
  d.motor.vel.set(-3.78,-19.81,6.95);
  d.aim.copy(b.grip);
  d.frame(Math.max(1,Math.round(hz/30)));
  d.tap('alt');
  let caught=false,low=Infinity;
  for(let i=0;i<2.2*hz;i++){
    d.aim.copy(b.grip);d.frame();
    caught ||= d.motor.state==='grapple';
    low=Math.min(low,clearance(d.motor.pos));
  }
  trace('slump',hz,'grip',margin,'boots',low,u.supportId,d.motor.lastRescue);
  expect(caught).toBe(true);
  expect(d.motor.rescues).toBe(0);
  expect(margin).toBeGreaterThan(.25);
  expect(low).toBeGreaterThan(0);
  expect(u.supportId).toBe('rib_r');
},30000);

// An earned rematch turned the left Brow through the 44 m pinnacle at
// (56, -66). Sample both routes during the whole turn, including the
// ascent from the last broken rib while the weight comes off the hands.
it.each([['l',30],['r',60]] as const)('keeps the %s route above Farseer at %i Hz',(side,hz)=>{
  const site={x:72.85997962691707,z:-158.73190391791698,yaw:1.9485778286349047};
  start(ids,site,hz);
  const rib=u.shoulder.find('rib_'+side);
  let margin=Infinity;
  d.beforeActors=dt=>{
    u.update(dt);
    for(const bed of u.shoulder.beds) {
      const p=bed.footfall;
      margin=Math.min(margin,p.y-G.terrain.heightAt(p.x,p.z));
    }
  };
  d.frame();
  const p=rib.centre;
  d.motor.teleport(p.x,p.y+.1,p.z);
  d.until(()=>u.supportId===rib.id,1);
  for(const key of ['cleft','cheek','brow']){
    const to=u.shoulder.find(key+'_'+side);
    d.aim.copy(to.grip);
    d.frame(Math.round(.14*hz));
    trace('Farseer',side,key,u.move,u.moveT,d.combat.lashHint,point(d.motor.pos),point(to.grip),margin);
    expect(d.combat.lashHint).toBe(to.def[1]);
    d.tap('alt');
    d.until(()=>{d.aim.copy(to.grip);return u.supportId===to.id},3.2);
  }
  d.until(()=>u.move==='kneel',17);
  trace('Farseer',side,margin,u.yaw,u.supportId);
  expect(margin).toBeGreaterThan(2);
  expect(u.supportId).toBe('brow_'+side);
  expect(d.motor.rescues).toBe(0);
},30000);

it.each([-1,1])('reaches the outer elbow after a crowned eastern retry at side %i',sign=>{
  start(ids,{x:16.759464,z:-131.916284,yaw:2.042179});
  d.until(()=>u.move==='kneel' && u.moveT>1.75,24);
  const stand=u.skel.point('chest',sign*77,44,-15,new Vector3());
  const b=u.shoulder.find(sign<0?'elbow_l':'elbow_r');
  d.motor.teleport(stand.x,G.terrain.heightAt(stand.x,stand.z)+.08,stand.z);
  d.aim.copy(b.grip);
  d.frame(5);
  trace('east elbow',sign,point(d.motor.pos),point(b.grip),u.yaw,b.visible(),d.combat.lashHint);
  expect(d.combat.lashHint).toBe('Elbow');
  d.tap('alt');
  for(let i=0;i<100 && !u.onBoard;i++) {
    d.aim.copy(b.grip);
    d.frame();
  }
  trace('east stand',u.supportId,point(d.motor.pos),u.move);
  expect(u.supportId).toBe(b.id);
  expect(d.motor.rescues).toBe(0);
},30000);

it.each([30,60,120])('lands as the eastern elbow rises for the first roar at %i Hz',hz=>{
  start(ids,{x:16.759464,z:-131.916284,yaw:2.042179},hz);
  const b=u.shoulder.find('elbow_r');
  d.until(()=>u.move==='enter3' && u.moveT>=5.22,16);
  d.motor.teleport(-83.97,G.terrain.heightAt(-83.97,-169.86)+.08,-169.86);
  d.aim.copy(b.grip);
  d.frame(Math.round(.18*hz));
  trace('early cast',hz,point(d.motor.pos),point(b.grip),u.move,u.moveT,b.visible(),d.combat.lashHint);
  expect(d.combat.lashHint).toBe('Elbow');
  const startHeight=b.landing.y;
  // Duel supplies an aim ray for gameplay. Follow the very same motor,
  // events, collision world and lifting bed with a separate player camera.
  const prior=G.camera;
  G.camera=new PerspectiveCamera(55,hz===30?.46:hz===60?1.6:2.16,.12,6000);
  const look={yaw:0,pitch:0};
  G.input.consumeLook=()=>look;
  const rig=new CameraRig();
  rig.snap(G.cam.yaw,G.cam.pitch);
  rig.update(d.dt);
  let shortest=Infinity,near=Infinity,samples=0;
  try {
    d.tap('alt');
    for(let i=0;i<4*hz && !u.onBoard;i++){
      d.aim.copy(b.grip);
      d.frame();
      const m=d.motor;
      look.pitch=m.state==='grapple' && samples===0 ? .026 : 0;
      rig.update(d.dt);
      if(m.state==='grapple'){
        samples++;
        const camera=G.camera.position;
        const edge=camera.clone().sub(m.pos);
        edge.y-=Math.min(1.72,Math.max(edge.y,.22));
        near=Math.min(near,edge.length());
        shortest=Math.min(shortest,rig.boom);
        if(rig.boom<1 || i%Math.floor(hz/12)===0)
          trace('moving arm',hz,i,point(m.pos),point(camera),+(b.landing.y-m.pos.y).toFixed(2),+rig.pitch.toFixed(2),+rig.boom.toFixed(2),+edge.length().toFixed(2));
      }
    }
    expect(samples).toBeGreaterThan(hz);
    trace('clearance',hz,shortest,near,rig.pitch);
    expect(near).toBeGreaterThan(.47);
    expect(rig.pitch).toBeLessThan(.56);
  } finally { G.camera=prior; }
  expect(b.landing.y-startHeight).toBeGreaterThan(18);
  expect(u.supportId).toBe('elbow_r');
  expect(d.motor.rescues).toBe(0);
},30000);

it.each([30,60,120])('opens the fist above Lastwater, with each visible piece on its moving hull at %i Hz',hz=>{
  start(ids,{x:-128,z:-183,yaw:-2.816},hz);
  const rig=G.sleeperRig as SleeperRig;
  const joints=u['fingers'];
  expect(joints).toHaveLength(16);
  expect(joints.every(p=>!p.cols[0].isEnabled())).toBe(true);
  d.until(()=>u.move==='enter3'&&u.moveT>=3.3,6);
  const band=u.shoulder.find('band_l');
  d.motor.teleport(band.centre.x,band.centre.y+.1,band.centre.z);
  const fingertip=new Vector3(),centre=new Vector3(),wrist=new Vector3();
  let peak=0,mismatch=0,reach=0,spread=0,minGap=Infinity,minHeight=Infinity,town=Infinity,opened=0;
  const bounds=surveyBody(u);
  for(let i=0;i<Math.floor(hz*3.14);i++){
    d.frame();
    rig.root.updateMatrixWorld(true);
    const active=joints.filter(j=>j.part.mesh.visible);
    bounds.sample();
    if(!active.length)continue;
    peak=Math.max(peak,active.length);
    const left=active.filter(j=>j.bone==='handL');
    if(left.length===8){
      opened++;
      const a=fingertip.setFromMatrixPosition(left[1].part.mesh.matrixWorld);
      const b=centre.setFromMatrixPosition(left[7].part.mesh.matrixWorld);
      spread=Math.max(spread,a.distanceTo(b));
    }
    for(const j of active){
      const mesh=j.part.mesh;
      if(!j.cols[0].isEnabled())throw Error('Missing finger hull');
      centre.setFromMatrixPosition(mesh.matrixWorld);
      mismatch=Math.max(mismatch,centre.distanceTo(j.body.nextTranslation()));
      minGap=Math.min(minGap,centre.distanceTo(d.motor.pos));
      wrist.setFromMatrixPosition(u.skel.bones[j.bone].matrixWorld);
      const pt=j.part.points;
      for(let k=0;k<pt.length;k+=27){
        fingertip.fromArray(pt,k).applyMatrix4(mesh.matrixWorld);
        reach=Math.max(reach,wrist.distanceTo(fingertip));
        town=Math.min(town,Math.hypot(fingertip.x-TOWN.x,fingertip.z-TOWN.z));
        if(j.bone==='handL')minHeight=Math.min(minHeight,fingertip.y-G.terrain.heightAt(fingertip.x,fingertip.z));
      }
    }
  }
  trace('grasp',{hz,peak,mismatch,reach,spread,opened,minGap,minHeight,town});
  expect(peak).toBe(16);
  expect(minHeight).toBeGreaterThan(5);
  expect(town).toBeGreaterThan(TOWN.r+5);
  expect(mismatch).toBeLessThan(.002);
  expect(opened/hz).toBeGreaterThan(1.4);
  expect(reach).toBeLessThan(43);
  expect(spread).toBeGreaterThan(28);
  expect(minGap).toBeGreaterThan(40);
  expect(bounds.inside).toBe(true);
  expect(u.supportId).toBe('band_l');
  expect(joints.every(p=>!p.cols[0].isEnabled()&&!p.part.mesh.visible)).toBe(true);
},30000);

it('keeps a fist shut beside the courier for the entire heave and clears the other on exit',()=>{
  start(ids,{x:-128,z:-183,yaw:-2.816});
  d.until(()=>u.move==='enter3'&&u.moveT>=3.46,6);
  const wrist=u.skel.point('handL',0,0,0,new Vector3());
  d.motor.teleport(wrist.x-24,G.terrain.heightAt(wrist.x-24,wrist.z)+.1,wrist.z);
  d.until(()=>u.moveT>=3.72,.5);
  const band=u.shoulder.find('band_l');
  d.motor.teleport(band.centre.x,band.centre.y+.1,band.centre.z);
  d.until(()=>u.moveT>=4.76,1.3);
  const joints=u['fingers'];
  for(const j of joints){
    expect(j.part.mesh.visible).toBe(j.bone==='handR');
    expect(j.cols[0].isEnabled()).toBe(j.bone==='handR');
  }
  u.restore({state:'awake',broken:ids,...west});
  d.frame();
  expect(joints.every(p=>!p.cols[0].isEnabled()&&!p.part.mesh.visible)).toBe(true);
},30000);
