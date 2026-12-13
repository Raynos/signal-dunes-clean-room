import { beforeAll, afterEach, describe, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { buildHuntSites } from '../src/enemies/huntSites';
import { Duel } from './duel';
import { buildWorld } from './world';

let d: Duel;
beforeAll(async () => { await buildWorld(); buildHuntSites(G.scene); G.physics.step(); }, 120_000);
afterEach(() => d?.close());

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
