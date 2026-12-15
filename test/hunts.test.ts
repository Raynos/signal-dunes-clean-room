import { beforeAll, afterEach, describe, expect, it } from 'vitest';
import { addStaticBox, raycastWorld } from '../src/core/physics';
import { G } from '../src/core/g';
import { Vector3, ShaderMaterial } from 'three';
import { Area } from '../src/world/dressing/kit';
import { gateSpalls } from '../src/world/dressing/redStandard';
import { listenerVoice } from '../src/world/listenerSeats';
import { makeCrawler, makeBrute } from '../src/render/creatures/critters';
import { Actor } from '../src/entities/actor';
import { SIGNAL_BURST } from '../src/rpg/moves';
import { SPIRE_IDS } from '../src/world/zone';
import { Story } from '../src/quests/story';
import { Camels } from '../src/mounts/camels';
import { GATES, buildHuntSites, addHuntGrips } from '../src/enemies/huntSites';
import { ELITES } from '../src/world/cast';
import { huntApproach } from '../src/enemies/director';
import { isOpenGround } from '../src/core/openGround';
import { Duel } from './duel';
import { buildWorld } from './world';

let d: Duel;
beforeAll(async () => { await buildWorld(); buildHuntSites(G.scene); G.physics.step(); }, 120_000);
afterEach(() => { d?.close(); G.story = undefined; d=undefined!; G.camels = undefined; });

describe('Greyfin and the real wake', () => {
  it('a false twin ripple carries no weight or hit, the real fin does both', () => {
    d = new Duel(-56, 196, 7);
    const e = d.spawn({ id: 'greyfin', x: -64, z: 196, yaw: -Math.PI / 2 });
    e.aimPoint(d.aim);
    d.until(() => G.wakes.list.length > 0);
    const echo = G.wakes.list[0];
    expect(echo.cut.kind).toBe('echo');
    d.tap('lock');
    d.frame();
    expect(d.combat.lockTarget).toBe(e);
    expect(e.targetable).toBe(false);
    d.until(() => echo.tip >= echo.length);
    expect(Math.max(...echo.rise)).toBeGreaterThan(0.2);
    expect(G.wakes.heightAt(echo.cut.x + 5, echo.cut.z + 2)).toBe(0);
    expect(d.received).toBe(0);
    d.until(() => e.atkPh === 3);
    if(process.env.DUEL_TRACE) console.log('grey',d.motor.pos,e.pos,e.atkYaw,e.bs.turn,G.wakes.list.map((w:any)=>[w.cut.kind,w.length,w.clipped,w.contacted]));
    expect(d.received).toBeGreaterThan(0);
    expect(e.bs.turn).toBe(false);
    expect(G.wakes.list.find((w:any) => w.cut.kind === 'fin')?.length).toBeGreaterThan(8);
  });

  it('the projected echo goes over a hard strip while the true fin turns and opens its jaw', () => {
    d = new Duel(-64, 203, 7);
    const marks: { r: number; w?: number; wake?: number }[] = [];
    G.events.on('fx:telegraph', t => { if (t.wake) marks.push(t); });
    const e = d.spawn({ id: 'greyfin', x: -64, z: 196, yaw: Math.PI });
    e.aimPoint(d.aim);
    d.until(() => G.wakes.list.length > 0);
    const echo = G.wakes.list[0];
    expect(marks).toHaveLength(1);
    expect(marks[0].r).toBeLessThan(echo.length - 2);
    expect(G.wakes.list).toHaveLength(1);
    d.until(() => e.atkPh === 3);
    const front = G.wakes.list.find((w: { cut: { kind: string } }) => w.cut.kind === 'fin');
    expect(front.clipped).toBe(true);
    expect(marks[0].wake).toBe(front.id);
    expect(marks[0].r).toBeCloseTo(front.length + .84, 7);
    expect(marks[0].w).toBeCloseTo(front.frontWidth + .56, 7);
    if(process.env.DUEL_TRACE) console.log('turn',d.motor.pos,e.pos,e.atkYaw,e.bs.turn,G.wakes.list.map((w:any)=>[w.cut.kind,w.length,w.clipped,w.contacted]));
    expect(e.bs.turn).toBe(true);
    expect(echo.length).toBeGreaterThan(8);
    expect(d.motor.pos.z - e.pos.z).toBeGreaterThan(e.radius);
    d.frame(14);
    expect(d.received).toBe(0);
    expect(e.weak?.active).toBe(true);
    expect(e.atkPh).toBe(3);
    const hp = e.hp;
    d.walk(0, 1);
    d.tap('attack');
    d.frame(12);
    expect(e.hp).toBeLessThan(hp);
    expect(d.weakHits).toBe(1);
  });

  it('the gilt return shows a fork and keeps a single attack slot through both charges', () => {
    d = new Duel(-56, 196, 6);
    const e = d.spawn({ id: 'burrower_gilt', x: -64, z: 196, yaw: -Math.PI / 2 });
    e.aimPoint(d.aim);
    d.until(() => e.atkPh === 1);
    d.until(() => {
      expect(G.threats.count).toBe(1);
      return e.atk?.id === 'fin_return' && e.atkT > 0.58;
    });
    expect(G.wakes.list.filter((w:any) => w.cut.kind === 'echo')).toHaveLength(2);
    d.until(() => e.atkPh === 3);
    expect(e.atk?.id).toBe('fin_return');
  });

  it('a real guard passing the Erg keyway uncovers the footing exactly once', () => {
    d = new Duel(-172, 193, 4, []);
    const e = d.spawn({ id: 'burrower', x: -164, z: 193, yaw: Math.PI/2, tag: 'ms03_guard' });
    let crossed = 0;
    G.events.on('world:interact', ({ id }) => { if (id === 'erg_foundation') crossed++; });
    d.until(() => e.atkPh === 3);
    d.frame(10);
    if(process.env.DUEL_TRACE) console.log('guard',d.motor.pos,e.pos,e.atkYaw,e.bs.turn,G.wakes.list.map((w:any)=>[w.cut.kind,w.length,w.clipped,w.contacted]));
    expect(crossed).toBe(1);
  });
});

function gate(x = 181, z = -2, tag?: string, hz=30) {
  d = new Duel(x, z, 10,undefined,hz);
  G.story = new Story();
  G.camels = new Camels();
  addHuntGrips();
  const r = d.spawn({ id: 'captain_rusk', x: 190, z: -2, yaw: Math.PI / 2, tag });
  d.combat.lockOn(r);
  const flags: boolean[] = [];
  G.events.on('story:flag', p => { if (p.flag === 'rusk_unseated') flags.push(p.value === true); });
  const tick = () => {
    r.aimPoint(d.aim);
    d.aim.y += r.mounted ? 0.72 : 0;
    d.frame();
  };
  const until = (f:()=>boolean, max=720) => {
    while (!f() && max-- > 0) tick();
    if (process.env.DUEL_TRACE) console.log('gate', G.time.now.toFixed(2), r.mode,r.atk?.id,r.atkPh, r.mounted,r.pos, r.yaw,r.bs.pass,r.saddleOpen, d.player.pos,d.combat.lashHint,d.received);
    expect(f()).toBe(true);
  };
  return { r, flags, tick, until };
}

describe('Captain Rusk, his camel and the Red Gate', () => {
  it('keeps the split stone at the posts out of the path of the charge',()=>{
    const a=new Area('test:shoes',36908);
    gateSpalls(a);
    const mat=new ShaderMaterial();
    const mesh=a.rocks.build(mat);
    const p=mesh.geometry.getAttribute('position');
    let rise=-Infinity,near=Infinity;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      rise=Math.max(rise,p.getY(i)-G.terrain.heightAt(x,z));
      near=Math.min(near,Math.abs(z+2));
    }
    expect(p.count).toBeGreaterThan(0);
    expect(mesh.geometry.getIndex()!.count/3).toBeLessThan(5200);
    expect(near).toBeGreaterThan(2.7);
    expect(rise).toBeLessThan(.19);
    mesh.geometry.dispose();mat.dispose();
  });
  it('keeps both passes inside the gate and takes a visible outside line on the return', () => {
    const {r,until,tick} = gate();
    until(()=>r.atkPh===2);
    expect(r.atk?.id).toBe('rusk_pass');
    expect(r.bs.camel.rider).toBe(r);
    until(()=>r.atkPh===3);
    expect(Math.abs(r.pos.z + 2)).toBeLessThan(1.2);
    expect(r.pos.x).toBeLessThan(182);
    expect(d.received).toBeGreaterThan(0);
    until(()=>r.atk?.id==='rusk_hook' && r.atkPh===2);
    let widest = 0;
    for (let i=0; i<155 && r.atkPh===2; i++) {
      tick();
      widest = Math.max(widest, Math.abs(r.pos.z + 2));
      expect(Math.hypot(r.pos.x - 190, r.pos.z + 2)).toBeLessThan(21);
    }
    expect(widest).toBeGreaterThan(1.6);
    expect(r.atkPh).toBe(3);
  });

  it('a crack into the guard cannot claim the saddle, the framed catch can', () => {
    const {r,flags,until,tick} = gate(184, -2);
    until(()=>r.atkPh===1 && d.combat.lashHint==='Guarded');
    d.tap('alt');
    for(let i=0;i<17;i++) tick();
    expect(r.mounted).toBe(true);
    expect(flags).toEqual([]);
    until(()=>r.atkPh===2);
    d.walk(1,0);
    for(let i=0;i<10;i++) tick();
    d.walk(0,0);
    until(()=>d.combat.lashHint==='Unseat');
    expect(d.combat.catchReady).toBe(true);
    d.tap('alt');
    until(()=>!r.mounted, 35);
    expect(G.story.has('rusk_unseated')).toBe(true);
    expect(r.bs.stray.rider).toBeNull();
    expect(r.reactA).toBe('down');
    expect(flags).toEqual([true]);
    until(()=>r.atkPh===1, 240);
    expect(['rusk_return','rusk_feint']).toContain(r.atk?.id);
    until(()=>r.atkPh===3, 130);
    expect(r.bs.heel).toBe(2);
    expect(r.pose.opening).toBe(1);
    expect(flags).toHaveLength(1);
  });

  it.each([30,60,120])('the dropped camel clears Rusk’s first opening at %i Hz',hz=>{
    const {r,until,tick}=gate(180.68,-6.52,undefined,hz);
    G.story?.set('unlock:camel',true);
    until(()=>d.combat.lashHint==='Unseat');
    d.tap('alt');
    until(()=>!r.mounted,hz);
    const camel=r.bs.stray;
    expect(camel.role).toBe('stray');
    expect(camel.rider).toBeNull();
    expect(camel.state).toBe('flee');
    const start=camel.pos.clone();
    for(let i=0;i<1.45*hz;i++)tick();
    if(process.env.DUEL_TRACE)console.log('stray',start,camel.pos,r.pos,camel.home);
    expect(camel.pos.distanceTo(start)).toBeGreaterThan(6);
    expect(camel.pos.distanceTo(r.pos)).toBeGreaterThan(5);
    expect(camel.remove).toBeFalsy();
    until(()=>camel.state!=='flee',5*hz);
    expect(G.camels!.canRide(camel)).toBe(true);
  });

  it.each([30,60,120])('sheds sand only once at the landed unseat at %i Hz',hz=>{
    const {r,until,tick}=gate(181.04,-6.43,'memory_rusk',hz);
    const order:string[]=[];
    let release=0,land=0,y=0,ground=0;
    G.events.on('fx:spawn',ev=>{
      if(ev.kind==='rusk_fall') release=G.time.now;
      if(ev.kind==='rusk_land') {
        land=G.time.now;y=ev.y;ground=r.groundY;
        expect(Math.hypot(ev.dx!,ev.dz!)).toBeCloseTo(1,5);
      }
      if(release&&['rusk_fall','sand_burst','rusk_land'].includes(ev.kind))order.push(ev.kind);
    });
    until(()=>d.combat.lashHint==='Unseat',6*hz);
    d.tap('alt');
    until(()=>!r.mounted,hz);
    expect(r.altitude).toBeGreaterThan(.25);
    for(let j=0;j<hz;j++)tick();
    expect(order).toEqual(['rusk_fall','rusk_land']);
    expect(land-release).toBeGreaterThan(.18);
    expect(land-release).toBeLessThan(.69);
    expect(y).toBeCloseTo(ground,5);
  });

  it.each([30,60,120])('hands off an early mount loss without granting a pull at %i Hz',hz=>{
    const {r,flags,until}=gate(181,-6.2,undefined,hz);
    until(()=>r.atk?.id==='rusk_pass' && r.atkPh===1 && r.atkT>.24);
    const camel=r.bs.camel,arm=r.lashSocket!.clone();
    const calls:string[]=[];
    G.events.on('fx:spawn',p=>{if(p.kind==='rusk_land'||p.kind==='rusk_fall')calls.push(p.kind);});
    camel.takeDamage({attacker:d.player,amount:camel.maxHp+1,kind:'arrow'});
    expect(r.mounted).toBe(false);
    d.frame();
    expect(r.pose.action).toBe('down');
    expect(r.pose.unseat?.pressure).toBeLessThan(.56);
    expect(arm.distanceTo(r.lashSocket!)).toBeLessThan(.45);
    until(()=>r.altitude===0,hz);
    expect(r.pose.actionT).toBeCloseTo(.35,1);
    expect(calls).toEqual(['rusk_fall','rusk_land']);
    expect(flags).toEqual([]);
    until(()=>!r.pose.unseat && !r.reactA,3*hz);
    expect(r.lashSocket).toBeUndefined();
  });

  it('sees the falling captain and his trailing arm from the west unseat',()=>{
    // Actual first-person eye after tabbing out of a whip pull. Sample
    // a fan across the unseated rider and the shelf side of his saddle.
    const x=180.94123,y=-2.48725,z=-6.35977;
    for(let i=0;i<=18;i++) {
      const dx=176.61-x,dz=-5.28+.15*i-z,dy=-3.63-y;
      const d=Math.hypot(dx,dy,dz);
      const ray=raycastWorld(x,y,z,dx/d,dy/d,dz/d,d);
      expect(ray.hit,`arm at ${z+dz} clipped by ${ray.x},${ray.z}`).toBe(false);
    }
  });

  it('both shelf lips and the standing room above are exposed to the road',()=>{
    // Each arch foot flares well beyond the painted butte on the map.
    // A hook point inside an overhang can be in range but wholly invisible.
    for(const p of GATES){
      const y=G.terrain.heightAt(p.x,p.z)+p.h;
      for(const dx of [-1.3,0,1.3])for(const dy of [.18,1.28,2.03]){
        const x=p.x+dx;
        const z=-2;
        const dir=Math.sign(p.z-z);
        const hit=raycastWorld(x,y+dy,z,0,0,dir,Math.abs(p.z-z)+.45);
        expect(hit.hit,`${x} ${y+dy} ${hit.z}`).toBe(false);
      }
    }
  });

  it.each([30,60,120])('rides the shelf and intercepts from above before the return at %i Hz',hz=>{
    const {r,flags}=gate(176.9,-1.1,undefined,hz);
    const high=G.grapplePoints.list.find((p:any)=>p.src==='pass' && p.pos.z<0);
    const prints:number[]=[];
    G.events.on('fx:spawn',ev=>{if(ev.kind==='rusk_skid')prints.push(ev.z);});
    d.combat.lockOn(null);
    d.aim.copy(high.pos);
    d.frame(3);
    expect(d.combat.lashHint).toBe('Ledge');
    d.tap('alt');
    d.until(()=>d.latches===1);
    d.until(()=>d.motor.grounded,3);
    if(process.env.DUEL_TRACE)console.log('post',high.pos,d.motor.pos,G.time.now,r.bs.pass,r.atkPh,d.received);
    expect(Math.hypot(d.motor.pos.x-GATES[0].x,d.motor.pos.z-GATES[0].z)).toBeLessThan(1.2);
    expect(d.motor.pos.y).toBeCloseTo(high.pos.y-.16,2);
    d.until(()=>r.atk?.id==='rusk_hook' && r.atkPh===2,11);
    expect(prints.length).toBe(12);
    expect(prints[11]).toBeLessThan(prints[0]-1.3);
    d.combat.lockOn(r);
    d.aim.copy(r.lashSocket!);
    let before=0;
    for(let i=0;i<3*hz && r.mounted;i++) {
      d.aim.copy(r.lashSocket!);
      if(r.tdist<7.4){d.walk(-.92,.60);d.hold('jump',true);}
      if(!d.motor.grounded && d.combat.lashHint==='Unseat' && !before && r.tdx*r.fwdX+r.tdz*r.fwdZ>1){
        before=r.tdx*r.fwdX+r.tdz*r.fwdZ;
        d.tap('alt');
      }
      d.frame();
    }
    if(process.env.DUEL_TRACE)console.log('turn',before,G.time.now,d.motor.pos,r.bs.crossing,r.pos,r.mounted,d.received);
    expect(before).toBeGreaterThan(3);
    expect(r.bs.crossing).toBe('gate');
    expect(r.mounted).toBe(false);
    expect(r.reactDur).toBeGreaterThan(2.4);
    expect(flags).toEqual([true]);
    expect(r.pose.unseat).toBeDefined();
    d.until(()=>r.altitude===0,1);
    expect(r.pose.actionT).toBeCloseTo(.35,1);
    expect(d.received).toBe(0);
  },30000);

  it('returns home on the camel and resets the pattern when the player leaves', () => {
    const {r,until} = gate();
    until(()=>r.atkPh===3);
    d.motor.teleport(157, G.terrain.heightAt(157,-2), -2);
    until(()=>r.mode==='return');
    until(()=>r.mode==='idle');
    d.frame(4);
    expect(r.mounted).toBe(true);
    expect(r.bs.pass).toBe(0);
    expect(r.pos.x).toBeCloseTo(190,0);
    expect(r.pos.z).toBeCloseTo(-2,0);
  });

  it('removes the memory camel without crediting the real gate', () => {
    const {r,flags,until} = gate(185, -5, 'memory_rusk');
    until(()=>d.combat.lashHint==='Unseat');
    d.tap('alt');
    until(()=>!r.mounted, 35);
    expect(G.story.has('rusk_unseated')).toBe(false);
    expect(r.bs.stray.remove).toBe(true);
    expect(flags).toEqual([]);
    expect(huntApproach(r)).toBeUndefined();
  });

  it('resets the mounted opener after death and faces the player into the pass from safe ground', () => {
    const {r,until} = gate(184, -2);
    const fire = d.player.respawnPoint.clone();
    until(()=>r.atkPh===2);
    r.seenAttack = true;
    d.player.takeDamage({kind:'pierce',amount:1e5,attacker:r});
    expect(d.player.alive).toBe(false);
    expect(G.deathHint).toContain('saddle');
    until(()=>d.player.alive);
    d.frame(128);
    expect(r.mode).toBe('idle');
    expect(r.bs.pass).toBe(0);
    expect(d.player.respawnPoint).toEqual(fire);
    expect(d.player.pos.x).toBeCloseTo(170,-1);
    expect(d.player.hp).toBe(d.player.maxHp);
  });

  it('gives a short quiet interval to collect the gate key unless the player chooses to fight', () => {
    const {r,until} = gate();
    until(()=>r.atkPh===3);
    r.takeDamage({kind:'arrow',amount:1e6,attacker:d.player});
    expect(r.alive).toBe(false);
    const e = d.spawn({id:'jackal', x:d.motor.pos.x, z:d.motor.pos.z-3, yaw:Math.PI});
    d.frame(150);
    expect(e.mode).toBe('idle');
    e.takeDamage({kind:'slash',amount:2,attacker:d.player});
    expect(e.mode).toBe('combat');
  });
});

describe('one-use hunt retries', () => {
  it.each(ELITES)('$name has a collision-checked return beyond aggro range', def => {
    d = new Duel(def.x, def.z, 9);
    const e = d.spawn({id:def.id, x:def.x, z:def.z});
    const p = huntApproach(e)!;
    if(process.env.DUEL_TRACE) console.log(def.id,e.aggroR,p);
    expect(p).toBeDefined();
    expect(isOpenGround(p.x,p.y,p.z)).toBe(true);
    expect(Math.hypot(p.x - e.home.x, p.z - e.home.z)).toBeGreaterThan(e.aggroR + 1);
  });
});

describe('two answers at the Red Gate', () => {
  it.each(['saddle','bow'])('can beat the captain by %s', route => {
    const {r, flags} = gate(182, -4.7);
    const ranged = route === 'bow';
    if (ranged) d.combat.setStance('ranged', true);
    let f=0, passes=0, hooks=0, feints=0, heels=0;
    while(d.player.alive && r.alive && G.time.now < 190){
      f++;
      r.aimPoint(d.aim);
      const dist = d.motor.pos.distanceTo(r.pos);
      if(r.mounted) d.aim.y+=0.72;
      if(r.atk && !r.atkT && process.env.PASS_TRACE) console.log('pass',f,G.time.now.toFixed(1),r.atkPh,r.atk.id,r.pos.x.toFixed(1),r.pos.z.toFixed(1),r.yaw.toFixed(2),r.bs.camel.speed,r.bs.tx?.toFixed(1),r.bs.tz?.toFixed(1),r.hp);
      if(r.atkPh===1 && !r.atkT){
        if(r.atk?.id==='rusk_pass') passes++;
        if(r.atk?.id==='rusk_hook') hooks++;
        if(r.atk?.id==='rusk_heel') heels++;
        if(r.atk?.id==='rusk_feint') feints++;
      }
      if(ranged){
        if(r.atkPh===3) expect(Math.abs(r.pos.x - r.home.x)).toBeGreaterThan(10);
        if(r.weak?.active)d.aim.copy(r.weak.center);
        d.hold('alt', true);
        d.hold('attack', f%47 < 33);
        if(r.atk?.id==='rusk_hook' && r.atkPh===1 && r.actT>0.45) {
          // After the outside line is committed head for the other shoulder.
          const dx=d.aim.x-d.motor.pos.x,dz=d.aim.z-d.motor.pos.z;
          const side = Math.sign(-2 - d.motor.pos.z);
          d.walk(side*dx, side*dz);
        } else if (r.atkPh===2 && r.atk?.id==='rusk_hook' && Math.abs(d.motor.pos.z+2)<3.65) {
          const dx=d.aim.x-d.motor.pos.x,dz=d.aim.z-d.motor.pos.z;
          d.walk(-r.bs.side*dx, -r.bs.side*dz);
        } else d.walk(0,0);
      } else if(r.mounted){
        if(d.combat.lashHint==='Unseat')d.tap('alt');
      } else {
        const evading=r.atkPh===1 && r.actT>0.52;
        d.walk(0,evading?-1:dist>2.2?1:0);
        if(r.atkPh!==1 && f%4===0 && dist<3.6)d.tap('attack');
        d.hold('dash',r.atkPh===1 && r.actT>0.93);
      }
      if(d.player.hp < d.player.maxHp*0.58 && f%24===1)d.tap('heal');
      d.frame();
    }
    if(process.env.DUEL_TRACE) console.log('result',route,G.time.now.toFixed(2),r.hp,r.maxHp,r.mode, d.player.hp,d.received,passes,hooks,feints,heels,d.weakHits,d.motor.pos,r.pos);
    expect(d.player.alive).toBe(true);
    expect(r.alive).toBe(false);
    expect(flags).toEqual(ranged?[]:[true]);
    expect(passes).toBeGreaterThan(0);
    if(ranged) expect(hooks).toBeGreaterThan(0);
    else expect(Math.min(heels,feints)).toBeGreaterThan(0);
  },20000);
});

describe('the answering howl', () => {
  it('a rib splits one flank and the player cuts the answer short with the lash', () => {
    d = new Duel(-202.5,-196,8);
    const e = d.spawn({id:'marrowjaw',x:-206,z:-206,yaw:Math.PI});
    e.aimPoint(d.aim);
    d.until(()=>e.busy==='howl',3.2);
    expect(e.bs.listeners).toHaveLength(2);
    expect(e.canStand(-206,-199.5,-206,-201)).toBe(false);
    const pack = e.bs.listeners.slice();
    d.frame(7);
    d.aim.copy(e.weak!.center);
    d.frame(4);
    if(process.env.DUEL_TRACE) console.log('howl',G.time.now,e.pose.beat,e.pos,d.motor.pos,d.combat.lashHint,d.aim,pack.map((p:any)=>[p.mode,p.pos]));
    expect(e.pose.beat).toBe('pack_call');
    expect(d.combat.lashHint).toBe('Silence');
    d.tap('alt');
    d.frame(10);
    expect(e.reactA).toBe('down');
    expect(e.exposedT).toBeGreaterThan(2.7);
    expect(pack.every((h:any)=>h.bs.backoff>2)).toBe(true);
    d.frame(50);
    expect(e.buffT).toBeLessThanOrEqual(0);
    expect(d.received).toBe(0);
    e.startReturn();
    d.frame(2);
    expect(pack.every((h:any)=>!h.alive)).toBe(true);
  });

  it.each([30,60,120])('the open flank answers first while its partner waits at %i Hz',hz=>{
    d=new Duel(-202.5,-196,8,undefined,hz);
    const e=d.spawn({id:'marrowjaw',x:-206,z:-206,yaw:Math.PI});
    e.aimPoint(d.aim);
    d.until(()=>e.busy==='howl',3.2);
    const [west,east]=e.bs.listeners;
    expect(e.bs.answer).toBe(east);
    d.frame(Math.ceil(hz*.9));
    expect(east.pose.beat).toBe('pack_answer');
    expect(west.pose.beat).not.toBe('pack_answer');
    expect(e.pose.side).toBe(-1);
    d.until(()=>e.buffT>0);
    expect(west.cooldown).toBeGreaterThan(1);
    expect(e.bs.answer).toBeUndefined();
    d.until(()=>!!(east.atk||west.atk),2.5);
    expect(east.atk?.id).toBe('leap');
    expect(west.atk).toBeFalsy();
  });

  it('a completed Pale Howler call gives two real answers under the same attack cap', () => {
    d = new Duel(-209,-201,8);
    const e = d.spawn({id:'jackal_pale',x:-206,z:-206,yaw:Math.PI});
    d.until(()=>e.pose.beat==='pack_call');
    d.until(()=>e.buffT>0);
    const pack = G.actors.list.filter((a:any)=>a.summoned && a.packId===e.packId);
    expect(pack).toHaveLength(2);
    let peak=0;
    for(let i=0;i<180;i++){ d.frame(); peak=Math.max(peak,G.threats.count); }
    expect(peak).toBe(2);
  });
});

describe('the shadow through the Skull', () => {
  it.each([30,60,120])('leaves room at the socket, then sets a fixed descent at %i Hz',hz=>{
    d=new Duel(-182,-157,9,undefined,hz);
    const e=d.spawn({id:'mother_carrion',x:-182,z:-172});
    const start=e.pos.clone(),last=e.pos.clone();
    let speed=0;
    d.until(()=>{
      speed=Math.max(speed,Math.hypot(e.pos.x-last.x,e.pos.z-last.z)*hz);
      last.copy(e.pos);
      return e.bs.cast.alpha>.22;
    });
    expect(speed).toBeLessThan(9);
    expect(Math.abs(start.x-e.pos.x)).toBeGreaterThan(3);
    expect(e.pos.z-start.z).toBeGreaterThan(2.71);
    expect(e.pose.flight?.fold).toBe(0);
    const mark={...e.bs.cast};
    const from=e.pos.clone();
    d.until(()=>{
      if(e.atkPh!==1)return true;
      expect(e.pos.distanceTo(from)).toBeLessThan(.01);
      expect(e.bs.cast.x).toBeCloseTo(mark.x,4);
      expect(e.bs.cast.z).toBeCloseTo(mark.z,4);
      return false;
    });
    d.until(()=>e.atkPh===3);
    expect(d.received).toBeGreaterThan(0);
  });

  it.each([true,false])('keeps the committed outline on the landing while the player swings = %s', swing => {
    d = new Duel(-182,-157,9);
    addHuntGrips();
    const socket = G.grapplePoints.list.find((p:any)=>p.src==='skull_eye')!;
    const e = d.spawn({id:'mother_carrion',x:-182,z:-172});
    d.aim.copy(socket.pos);
    d.until(()=>e.bs.cast.alpha>0.22);
    const spot = {...e.bs.cast};
    expect(Math.hypot(d.motor.pos.x-spot.x,d.motor.pos.z-spot.z)).toBeLessThan(0.25);
    expect(d.combat.lashHint).toBe('Eye socket');
    if(swing)d.tap('alt');
    let high = 0;
    d.until(()=>{
      high=Math.max(high,d.motor.pos.y-G.terrain.heightAt(d.motor.pos.x,d.motor.pos.z));
      if(e.atkPh===1)expect(e.bs.cast.z).toBe(spot.z);
      return e.atkPh===3;
    });
    if(process.env.DUEL_TRACE)console.log('swing',swing,high,d.received,d.motor.pos,d.latches,e.pos);
    expect(e.bs.cast.alpha).toBe(0);
    expect(e.weak?.active).toBe(true);
    if(swing){
      expect(d.latches).toBe(1);
      expect(high).toBeGreaterThan(5.6);
      expect(d.received).toBe(0);
    } else expect(d.received).toBeGreaterThan(0);
    d.until(()=>e.atk?.id==='dive');
    d.until(()=>e.atkPh===3);
    expect(e.bs.passes).toBe(2);
  });
});

describe('Old Longhorn at the salt columns', () => {
  it.each([-1,1])('a late sidestep snaps the horn on side %s and leaves the other flank guarded', side => {
    d = new Duel(118+side*1.7,94.5,10);
    const e=d.spawn({id:'old_longhorn',x:118,z:84,yaw:Math.PI});
    e.aimPoint(d.aim);
    d.until(()=>e.atkPh===2);
    d.walk(side,0);
    d.until(()=>e.atkPh===3);
    if(process.env.DUEL_TRACE) console.log('horn',side,e.pose.broken,e.pos,d.player.pos,e.bs,e.atk?.id);
    expect(d.received).toBe(0);
    expect(e.pose.side).toBe(side);
    expect(e.pose.broken).toBe(side<0?1:2);
    expect(e.exposedT).toBeGreaterThan(4);
    expect(e.weak!.active).toBe(true);
    d.walk(0,0);
    d.frame(4);
    const strike = (sign:number) => {
      const x=e.pos.x-e.fwdZ*sign*2.2,z=e.pos.z+e.fwdX*sign*2.2;
      d.motor.teleport(x,G.terrain.heightAt(x,z),z);
      d.frame(2);
      return e.takeDamage({amount:100,kind:'slash',attacker:d.player});
    };
    expect(strike(side).dealt).toBeGreaterThan(strike(-side).dealt);
    d.frame(57);
    expect(e.atkPh).toBe(3);
    expect(e.bs.charges).toBe(1);
  });
});

describe('lightning glass and the Listeners', () => {
  it.each([false,true])('the Tyrant grounds its fork through the committed point, change side = %s', move => {
    d=new Duel(208,217,11);
    const e=d.spawn({id:'prism_tyrant',x:208,z:210,yaw:Math.PI});
    e.aimPoint(d.aim);
    const lines:any[]=[];
    G.events.on('fx:telegraph',p=>lines.push(p));
    d.until(()=>lines.length===3);
    expect(lines[0].shape).toBe('circle');
    const side=e.pose.side!;
    if(move)d.walk(side,0);
    d.until(()=>e.atkPh===2);
    d.walk(0,0);
    d.until(()=>e.atkPh===3);
    const strike=e.takeDamage({kind:'arrow',amount:100,attacker:d.player});
    if(process.env.DUEL_TRACE)console.log('prism',d.player.pos,e.pos,side,strike,d.received);
    expect(d.received===0).toBe(move);
    if(move)expect(strike.weak).toBe(true);
    d.until(()=>e.atkPh===1);
    expect(e.pose.side).toBe(-side);
    expect(e.weak!.active).toBe(false);
  });

  it.each([30,60,120])('charges from the moving fist, keeps its mark and opens the far ribs at %i Hz',hz=>{
    d=new Duel(208,217,11,undefined,hz);
    const old=G.visuals;
    const visual=makeBrute('golem',{elite:true});
    G.visuals={enemy:()=>visual} as typeof G.visuals;
    try{
      const e=d.spawn({id:'prism_tyrant',x:208,z:210,yaw:Math.PI});
      e.aimPoint(d.aim);
      const p=new Vector3();
      const point=(name:string)=>{
        expect(visual.point(name,p),name).toBe(true);
        return p.clone();
      };
      let commit:Vector3|undefined, arcs=0;
      G.events.on('fx:telegraph',t=>{if(t.shape==='circle')commit=e.bs.origin.clone();});
      G.events.on('fx:spawn',t=>{
        if(t.kind!=='prism_arc'||!t.conductor)return;
        expect(t.conductor).toBe(e.bs.hand);
        expect(t.tx).toBe(e.bs.joint.x);
        expect(t.tz).toBe(e.bs.joint.z);
        arcs++;
      });
      d.until(()=>!!commit);
      const side=e.pose.side!, lit=side>0?'r':'l', far=side>0?'l':'r';
      const hand=point('conductor_'+lit);
      expect(hand.distanceTo(e.bs.hand)).toBeLessThan(.001);
      expect(e.castFocus).toBe(e.bs.joint);
      expect(hand.y).toBeGreaterThan(point('conductor_'+far).y+1);
      const seam=()=>point('lip_l').distanceTo(point('lip_r'));
      const closed=seam();
      d.walk(side,0);
      d.until(()=>e.atkPh===2);
      d.walk(0,0);
      d.until(()=>e.atkPh===3);
      expect(e.bs.origin.distanceTo(commit!)).toBeLessThan(.001);
      expect(e.castFocus).toBeUndefined();
      expect(arcs).toBeGreaterThan(1);
      expect(e.bs.hand.distanceTo(hand)).toBeGreaterThan(1);
      expect(d.received).toBe(0);
      d.frame(Math.ceil(hz*.45));
      expect(seam()).toBeGreaterThan(closed+.48);
      expect(e.weak!.active).toBe(true);
      expect(e.weak!.center.distanceTo(point('branch_'+far))).toBeLessThan(.001);
      expect(e.weak!.center.distanceTo(point('branch_'+lit))).toBeGreaterThan(1);
      expect(e.takeDamage({kind:'slash',amount:100,attacker:d.player}).weak).toBe(true);
      d.until(()=>e.atkPh===1);
      expect(e.pose.side).toBe(-side);
      expect(e.weak!.active).toBe(false);
      expect(seam()).toBeLessThan(closed+.06);
    }finally{G.visuals=old;}
  });

  it.each([30,60,120])('raises and retires each vane in the order heard across three chords at %i Hz',hz=>{
    d=new Duel(70,-148,14,undefined,hz);
    const old=G.visuals;
    const visual=makeCrawler('torspawn',{elite:true});
    G.visuals={enemy:()=>visual} as typeof G.visuals;
    try{
      const e=d.spawn({id:'heartstone',x:62,z:-148,yaw:-Math.PI/2});
      const points:Vector3[]=[];
      G.events.on('fx:spawn',h=>{if(h.kind==='listener_eye')points.push(new Vector3(h.x,h.y,h.z));});
      const bone=(name:string)=>visual.bones.find(b=>b.name===name)!;
      const bells=()=>[0,1,2].map(i=>bone('bell'+i).scale.y>.1);
      for(const order of [[0,1,2],[6,4,3],[2,3,4]]){
        d.until(()=>e.atkPh===1);
        expect(e.bs.order).toEqual(order);
        expect(bells()).toEqual([false,false,false]);
        expect(bone('heart').scale.y).toBeLessThan(.01);
        for(const j of [0,1,2]){
          d.until(()=>e.bs.stage===j+1);
          expect(bells()).toEqual([0,1,2].map(i=>i<=j));
          const id=order[j],p=e.bs.posts[id];
          expect(p.fallen).toBe(false);
          expect(points.shift()!.distanceTo(listenerVoice(id,p.y).eye)).toBeLessThan(.001);
        }
        for(const j of [0,1,2]){
          d.until(()=>e.bs.fired===j+1);
          expect(bells()).toEqual([0,1,2].map(i=>i>j));
          const id=order[j];
          expect(points.shift()!.distanceTo(listenerVoice(id,e.bs.posts[id].y).cup)).toBeLessThan(.001);
          expect(e.weak?.active).toBe(false);
        }
        d.until(()=>e.atkPh===3);
        d.frame(Math.round(hz*.3));
        const core=bone('heart').getWorldPosition(new Vector3());
        expect(bone('heart').scale.y).toBe(1);
        expect(e.weak?.active).toBe(true);
        expect(core.distanceTo(e.weak!.center)).toBeLessThan(.001);
        d.rpg.heal(d.rpg.maxHp);
      }
      expect(points).toHaveLength(0);
    }finally{G.visuals=old;}
  });

  it('three different Listeners return a single marked chord and the stone opens', () => {
    d=new Duel(64,-140,14);
    const e=d.spawn({id:'heartstone',x:62,z:-148,yaw:Math.PI});
    // The Pilgrim's fire shelters the old approach. The pulse should
    // still reach the exposed shoulder of the ring once we leave cover.
    d.frame(105);
    expect(e.inCombat).toBe(false);
    expect(d.received).toBe(0);
    d.motor.teleport(70,G.terrain.heightAt(70,-148),-148);
    d.frame(2);
    const lines:any[]=[];
    G.events.on('fx:telegraph',p=>lines.push(p));
    d.until(()=>e.atkPh===2);
    if(process.env.DUEL_TRACE)console.log('heart',d.player.pos,e.pos,lines);
    expect(lines).toHaveLength(3);
    expect(new Set(lines.map(t=>t.x)).size).toBe(3);
    d.until(()=>e.atkPh===3);
    expect(e.bs.fired).toBe(3);
    expect(e.weak!.active).toBe(true);
    expect(d.received).toBeGreaterThan(0);
    const old=G.quests;
    try{
      G.quests={currentStep:()=>({id:'hold'})};
      d.frame(3);
      expect(e.inCombat).toBe(false);
      expect(G.threats.count).toBe(0);
    } finally{G.quests=old;}
  });
});

describe('Deadeye Vane above the Kestrel rim', () => {
  it.each([true,false])('uses two glints and a finite crossing window, in shade = %s', covered => {
    d=new Duel(covered?208:214,68,12);
    addHuntGrips();
    const e=d.spawn({id:'deadeye_vane',x:214,z:60});
    e.aimPoint(d.aim);
    let glints=0,bells=0;
    const lines:number[]=[];
    G.events.on('fx:telegraph',t=>{if(t.shape==='line')lines.push(t.r);});
    G.events.on('fx:spawn',p=>{
      if(p.kind==='glint')glints++;
      if(p.kind==='shade_chime')bells++;
    });
    d.until(()=>e.atkPh===3);
    d.frame(4);
    if(process.env.DUEL_TRACE)console.log('rim',covered,e.pos,d.player.pos,glints,d.received,e.bs);
    expect(e.atk?.id).toBe('deadeye_glint');
    expect(glints).toBe(2);
    expect(bells).toBe(covered?1:0);
    expect(lines).toHaveLength(1);
    if(covered)expect(lines[0]).toBeLessThan(9);
    else expect(lines[0]).toBeGreaterThan(9);
    expect(e.weak!.active).toBe(true);
    expect(e.bs.shots).toBe(covered?0:1);
    expect(d.received===0).toBe(covered);
    d.until(()=>e.bs.relocT>0);
    d.frame(22);
    expect(e.pos.x).toBeLessThan(212.5);
    expect(e.weak!.active).toBe(true);
  });

  it('swings over the solid shade roof during the release', () => {
    d=new Duel(208,73,12);
    addHuntGrips();
    const e=d.spawn({id:'deadeye_vane',x:214,z:60});
    const hook=G.grapplePoints.list.find((p:any)=>p.src==='rim_shade')!;
    d.aim.copy(hook.pos);
    d.until(()=>e.atkPh===1 && e.actT>0.65);
    if(process.env.DUEL_TRACE)console.log('rim grip',d.motor.pos,e.pos,hook.pos,d.combat.lashHint);
    expect(d.combat.lashHint).toBe('Ledge');
    d.tap('alt');
    let peak=0;
    d.until(()=>{
      peak=Math.max(peak,d.motor.pos.y);
      return e.atkPh===3;
    });
    expect(d.latches).toBe(1);
    expect(peak).toBeGreaterThan(hook.pos.y);
    expect(d.received).toBe(0);
  });
});

describe('the gilded shield', () => {
  it('aims the animated fan along the live block direction and the weak volume at the opened socket',()=>{
    d=new Duel(208,217,11);
    const old=G.visuals;
    const visual=makeBrute('warden',{rare:true});
    G.visuals={enemy:()=>visual} as typeof G.visuals;
    try{
      const e=d.spawn({id:'warden_gilded',x:208,z:210,yaw:Math.PI});
      const point=(name:string)=>{
        const q=new Vector3();
        expect(visual.point(name,q)).toBe(true);
        return q;
      };
      d.until(()=>e.pose.beat==='ward_guard');
      d.motor.teleport(212,G.terrain.heightAt(212,215),215);
      d.frame(6);
      const yaw=e.yaw+e.pose.side!;
      const guard=point('guard').sub(e.pos).setY(0).normalize();
      expect(guard.dot(new Vector3(-Math.sin(yaw),0,-Math.cos(yaw)))).toBeGreaterThan(.9999);
      expect(point('grip').distanceTo(point('handL'))).toBeLessThan(.02);
      d.motor.teleport(208,G.terrain.heightAt(208,207),207);
      d.until(()=>e.atkPh===3 && e.atk?.id==='slam',30);
      d.frame(9);
      expect(e.weak?.active).toBe(true);
      const core=point('weak');
      expect(core.distanceTo(e.weak!.center)).toBeLessThan(.001);
      expect(core.distanceTo(e.pos)).toBeLessThan(2.75);
      expect(point('guard').y).toBeLessThan(core.y-.4);
      expect(point('grip').distanceTo(point('handL'))).toBeLessThan(.017);
    }finally{
      G.visuals=old;
    }
  });

  it('stops the frontal approach, allows the rear approach and drops after a slam', () => {
    d=new Duel(208,217,11);
    const e=d.spawn({id:'warden_gilded',x:208,z:210,yaw:Math.PI});
    d.until(()=>e.pose.beat==='ward_guard');
    const strike=()=>e.takeDamage({kind:'arrow',amount:100,attacker:d.player});
    expect(strike().blocked).toBe(true);
    d.motor.teleport(208,G.terrain.heightAt(208,207),207);
    d.frame(2);
    expect(strike().dealt).toBe(100);
    d.until(()=>e.atkPh===3 && e.atk?.id==='slam',30);
    expect(e.pose.opening).toBe(1);
    expect(e.weak?.active).toBe(true);
  });
});

// The live first-Voice cast at +599.66 of the desktop campaign.
// Freeze just the bodies at the strike. The ground and queries are real.
it.each([false,true])('Marrow shock follows open sand, wall present %s',wall=>{
  d=new Duel(-117.74,-105.6,6,undefined,60);
  G.events.emit('story:flag',{flag:SIGNAL_BURST.unlockFlag,value:true});
  G.events.emit('world:spire',{id:SPIRE_IDS[0],lit:true});
  class Guard extends Actor {
    kind='enemy'; hp=2000; maxHp=2000;
    update(){}
  }
  const enemies=[[-121.17,-105.07],[-121.19,-104.45],[-123.13,-105.08]].map(([x,z])=>{
    const target=new Guard();
    target.pos.set(x,G.terrain.heightAt(x,z),z);
    G.actors.add(target);
    return target;
  });
  const overhead=new Guard();
  overhead.pos.copy(enemies[0].pos);
  overhead.pos.y+=.56;
  G.actors.add(overhead);
  const shield=wall&&addStaticBox(-119,-5,-105,.11,2.2,1.55);
  try{
    d.frame(4);
    const cast=d.motor.pos.clone();
    expect(enemies[0].pos.y-cast.y).toBeGreaterThan(2.3);
    d.tap('skill3');
    d.frame(90);
    for(const p of enemies){
      expect(cast.distanceTo(p.pos)).toBeLessThan(SIGNAL_BURST.radius[1]);
      expect(p.hp<p.maxHp).toBe(!wall);
    }
    expect(overhead.hp).toBe(overhead.maxHp);
  }finally{
    if(shield)G.physics.removeCollider(shield,true);
  }
});
