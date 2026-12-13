import { beforeAll, afterEach, describe, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { Camels } from '../src/mounts/camels';
import { buildHuntSites, addHuntGrips } from '../src/enemies/huntSites';
import { ELITES } from '../src/world/cast';
import { huntApproach } from '../src/enemies/director';
import { isOpenGround } from '../src/core/openGround';
import { Duel } from './duel';
import { buildWorld } from './world';

let d: Duel;
beforeAll(async () => { await buildWorld(); buildHuntSites(G.scene); G.physics.step(); }, 120_000);
afterEach(() => { d?.close(); G.camels = undefined; });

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
    const e = d.spawn({ id: 'greyfin', x: -64, z: 196, yaw: Math.PI });
    e.aimPoint(d.aim);
    d.until(() => G.wakes.list.length > 0);
    const echo = G.wakes.list[0];
    d.until(() => e.atkPh === 3);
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

function gate(x = 181, z = -2, tag?: string) {
  d = new Duel(x, z, 10);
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
    d.tap('alt');
    until(()=>!r.mounted, 35);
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
