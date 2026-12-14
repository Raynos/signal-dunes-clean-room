import { beforeEach, beforeAll, afterEach, describe, expect, it } from 'vitest';
import { G } from '../src/core/g';
import type { Enemy } from '../src/enemies/enemy';
import { Duel } from './duel';
import { buildWorld } from './world';

let d: Duel;
let c: Enemy;
beforeAll(buildWorld, 120_000);
beforeEach(() => {
  d = new Duel(-222, 136);
  c = d.spawn({ id: 'old_clatter', x: -222, z: 128, yaw: Math.PI });
  c.aimPoint(d.aim);
  d.combat.lockOn(c);
});
afterEach(() => d?.close());

describe('Old Clatter at the Razor', () => {
  it('takes the mark off the sand when the dive is interrupted before release', () => {
    const marked: number[] = [], removed: number[] = [];
    G.events.on('fx:telegraph', t => { if (t.wake) marked.push(t.wake); });
    G.events.on('fx:cutInterrupted', t => removed.push(t.id));
    d.until(() => marked.length > 0);
    const prepared = c.bs.wake;
    expect(G.wakes.list).toHaveLength(0);
    expect(prepared.id).toBe(marked[0]);
    c.interruptAttack();
    expect(removed).toEqual(marked);
    expect(c.bs.wake).toBeNull();
    expect(G.wakes.launch(prepared)).toBeNull();
    expect(G.wakes.list).toHaveLength(0);
    expect(d.received).toBe(0);
  });

  it('tracks a runner, then locks the exact edge and only hits once', () => {
    const marks:{x:number;z:number;r:number;w?:number;yaw?:number}[]=[];
    G.events.on('fx:telegraph',t=>{if(t.wake)marks.push(t);});
    d.until(() => c.atkPh === 1);
    expect(c.atk?.id).toBe('shell_cut');
    d.until(() => c.atkT > 0.61);
    const locked = c.atkYaw;
    d.until(() => c.atkPh === 2);
    expect(c.atkYaw).toBe(locked);
    const w = G.wakes.list[0];
    expect(w.length).toBeGreaterThan(10);
    expect(marks).toHaveLength(1);
    expect(marks[0].yaw).toBe(locked);
    expect(marks[0].w).toBeCloseTo(w.frontWidth+.56,6);
    expect(marks[0].r).toBeCloseTo(w.length+.84,6);
    expect(Math.hypot(marks[0].x-w.cut.x,marks[0].z-w.cut.z)).toBeCloseTo(.42,6);
    d.until(() => c.atkPh === 3);
    expect(d.received).toBeGreaterThan(0);
    const amount = d.received;
    d.frame(28);
    expect(d.received).toBe(amount);
    expect(c.weak?.active).toBe(true);
  });

  it('clears the cutting face by jumping, then runs up a temporary shoulder', () => {
    d.until(() => c.atkPh === 2);
    d.hold('jump', true);
    d.until(() => c.atkPh === 3);
    d.hold('jump', false);
    expect(d.received).toBe(0);
    expect(G.wakes.heightAt(d.motor.pos.x, d.motor.pos.z)).toBeGreaterThan(0.55);
    d.aim.copy(c.weak!.center);
    d.frame(3);
    expect(d.combat.lashHint).toBe('Shell seam');
    d.tap('alt');
    d.frame(20);
    expect(d.latches).toBe(1);
    expect(d.motor.pos.distanceTo(c.pos)).toBeLessThan(3.3);
    const audio = G.audio;
    const fracture: { id: string; pos: { x: number; y: number; z: number } }[] = [];
    G.audio = { play: (id: string, pos: { x: number; y: number; z: number }) => fracture.push({ id, pos }) } as typeof G.audio;
    try {
      d.tap('attack');
      d.frame(13);
      d.frame(15);
    } finally {
      G.audio = audio;
    }
    expect(c.pose.broken).toBe(2);
    expect(c.reactA).toBe('down');
    const cues = fracture.filter(cue => cue.id === 'clatter_shell_break');
    expect(cues).toHaveLength(1);
    expect(Math.hypot(cues[0].pos.x - c.pos.x, cues[0].pos.z - c.pos.z)).toBeLessThan(2.5);
    expect(fracture.map(cue => cue.id)).not.toContain('rock_break');
  });

  it('holds the embedded claw for a lash and retracts the grip on return', () => {
    d.until(() => c.atkPh === 3);
    d.until(() => {
      c.aimPoint(d.aim);
      d.walk(0, c.tdist > 3.3 ? 1 : 0);
      return c.atk?.id === 'shell_rake' && c.atkPh === 1;
    }, 18);
    d.walk(0, 0);
    d.until(() => c.actT > 0.86);
    const before = d.received;
    d.hold('jump', true);
    d.until(() => c.atkPh === 3);
    d.hold('jump', false);
    expect(d.received).toBe(before);
    expect(c.bs.taps).toBe(2);
    d.aim.copy(c.bs.claw);
    d.frame(3);
    expect(d.combat.lashHint).toBe('Caught claw');
    d.tap('alt');
    d.frame(9);
    expect(c.bs.hooked).toBe(true);
    c.startReturn();
    d.frame(3);
    expect(d.combat.lashHint).not.toBe('Caught claw');
  });

  it.each(['feet', 'lash', 'bow'])('can finish with %s', route => {
    const bow = route === 'bow', lash = route === 'lash';
    if (bow) d.combat.setStance('ranged', true);
    const patterns: Record<string,number> = {};
    let frames = 0;
    let valid = true;
    while (d.player.alive && c.alive && G.time.now < 150) {
      frames++;
      if (c.atkPh === 1 && c.atkT === 0) patterns[c.atk!.id] = (patterns[c.atk!.id] || 0) + 1;
      if (c.mode === 'return') valid = false;
      const dist = d.motor.pos.distanceTo(c.pos);
      const attack = c.atk;
      const anticipate = c.atkPh === 1 && attack;
      const rake = attack?.id === 'shell_rake';
      const rise = attack?.id === 'shell_cut';
      c.aimPoint(d.aim);
      if (bow) {
        const z = c.zones.find(z => z.active);
        if (z) d.aim.copy(z.center);
        d.hold('attack', frames % 46 < 34);
        d.hold('alt', true);
        d.walk(0, Math.min(1, Math.max(-1, (dist - 8) / 1.8)));
      } else {
        d.walk(0, dist > 3.1 ? 1 : 0);
        if (dist < 3.85 && (lash || c.atkPh === 3 || c.reactA || (c.atkPh === 0 && c.inCombat)) && frames % (lash ? 4 : 6) === 0) d.tap('attack');
      }
      if (anticipate && rise && c.actT > 0.5) {
        d.walk(lash ? 0 : 1, 0);
        if (lash && c.actT > 0.88) d.hold('jump',true);
      } else if (anticipate && c.actT > 0.41) {
        d.walk(0, -1);
      } else if (!bow && attack && c.atkPh === 2) {
        d.walk(0, 0);
      }
      // Archers look before backing off the lip. Re-enter across the line at the rim.
      const p = d.motor.pos;
      const x = c.home.x - p.x, z = c.home.z - p.z;
      if (bow && Math.hypot(x, z) > 14) {
        const dx = d.aim.x - p.x, dz = d.aim.z - p.z;
        d.walk(-x * dz + z * dx, x * dx + z * dz);
      }
      if (!anticipate && c.atkPh !== 2) d.hold('jump', false);
      if (lash && c.atkPh === 3 && c.atkT < 0.47 && (rise || rake)) {
        d.aim.copy(rake ? c.bs.claw : c.weak!.center);
        if (c.atkT > 0.11 && c.atkT < 0.14 && ['Caught claw','Shell seam'].includes(d.combat.lashHint)) d.tap('alt');
      }
      if (d.rpg.hp < d.rpg.maxHp * 0.52 && frames % 40 === 0) d.tap('heal');
      d.frame();
    }
    if (process.env.DUEL_TRACE) console.log(route, G.time.now.toFixed(2), d.rpg.hp, c.hp, valid, patterns, d.dealt,d.received,d.weakHits,d.blocks,d.latches,d.motor.pos,c.pos);
    expect(d.player.alive).toBe(true);
    expect(c.alive).toBe(false);
    expect(valid).toBe(true);
    expect(d.weakHits).toBeGreaterThan(4);
    if (lash) expect(d.latches).toBeGreaterThanOrEqual(1);
    if (route === 'feet') expect(d.received).toBe(0);
    expect(Object.keys(patterns).sort()).toEqual(['shell_buckle', 'shell_cut', 'shell_rake']);
  }, 20000);
});
