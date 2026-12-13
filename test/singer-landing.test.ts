import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { groundYBelow } from '../src/core/physics';
import { Singer } from '../src/mounts/singer';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120_000);

// Real Cradle, real settled ring, prompt-driven catch. Approach from both
// ends of the circle, the west lip and the same mark as proof/undertow.
const catches = [
  [ -190.8, 30.38, 60, 0 ], [ -196, 30, 30, 0 ], [ -200, 29, 30, 1.5 ],
  [ -194, 27, 60, 1.9 ], [ -197, 34, 30, 2.1 ], [ -196, 25.4, 30, .2 ],
  [ -200.9, 30, 60, 0 ], [ -196, 30, 120, 4.1 ], [ -196, 30, 30, -1 ],
];
it.each(catches)('boards from (%f,%f) at %i Hz with %f s delay', (x,z,hz,delay) => {
  const d = new Duel(x,z,6,undefined,hz);
  const s = G.singer = new Singer();
  const p = d.motor.pos;
  let prompted = false;
  const phases:string[] = [];
  G.events.on('ui:prompt', e => {
    if (e.action === 'alt' && e.text === 'Hook the Singer') prompted = true;
  });
  G.events.on('singer:hook', e => phases.push(e.phase));
  try {
    d.rpg.addItem('singer_hook');
    d.frame(2);
    G.events.emit('story:cue', { id:'singer_call', arg:'singers_cradle' });
    d.until(() => prompted, 20);
    expect(G.time.now).toBeGreaterThan(10);
    if (delay < 0) {
      // Let the complete first pass go. It should return within reach.
      prompted = false;
      d.until(() => prompted, 50);
    } else d.frame(Math.round(delay*hz));
    d.tap('alt');
    d.frame();
    expect(s.mode).toBe('hooked');
    let worst = -Infinity, speed = 0;
    for (let i = 0; i < 4.2*hz; i++) {
      const was = p.y;
      if (i === hz/2 && delay === 0) d.tap('jump');
      d.frame();
      const floor = groundYBelow(p.x,p.z,G.terrain.heightAt(p.x,p.z)+8);
      worst = Math.max(worst,floor-p.y);
      speed = Math.max(speed,Math.abs(p.y-was)*hz);
    }
    expect(phases).toEqual(['call','hooked','climb','riding']);
    expect(s.mode).toBe('riding');
    expect(worst).toBeLessThan(.01);
    expect(speed).toBeLessThan(26);
    expect(s.headPos.z).toBeGreaterThan(50);
  } finally {
    s.dispose();
    G.singer = undefined;
    d.close();
  }
}, 30_000);
