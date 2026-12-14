import { Scene } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { initPhysics, raycastWorld } from '../src/core/physics';
import { Undercroft } from '../src/dungeon/dungeon';
import { LOFT_GUARDS } from '../src/quests/content/mainQuest';
import { TerrainData } from '../src/world/height';
import { Duel } from './duel';

let dungeon: Undercroft;
beforeAll(async () => {
  G.scene = new Scene();
  G.terrain = new TerrainData();
  await initPhysics();
  dungeon = G.dungeon = new Undercroft();
  (dungeon as any).buildColliders();
  dungeon.inside = true;
  // Test the exposed tread at the head of each flight.
  for (const door of dungeon.layout.doors)
    (dungeon as any).doorCols.get(door.id)?.setEnabled(false);
  G.physics.step();
});

it('keeps the five Loft posts on open stone, away from the ramp and chimes', () => {
  const room = dungeon.layout.rooms.find(r => r.id === 'loft')!;
  expect(room.groups).toEqual(LOFT_GUARDS);
  for (const a of LOFT_GUARDS) {
    for (let i = 0; i < 12; i++) {
      const t = i * Math.PI / 6;
      const x = a.x + Math.cos(t), z = a.z + Math.sin(t);
      expect(raycastWorld(x, a.y + 3, z, 0, -1, 0, 4).y).toBeCloseTo(a.y, 3);
    }
  }
});

it.each([30, 60, 120])('cannot duck under the last flight in the Loft at %i Hz', hz => {
  // The first desktop campaign spent thirty seconds in this gap.
  const d = new Duel(64.9, 155.2, 13, [], hz, 22, -67.98);
  try {
    d.aim.set(64.9, -66.37, 140);
    d.walk(0, 1);
    d.frame(hz);
    const p = d.motor.pos;
    expect(p.z).toBeLessThan(152);
    expect(p.z).toBeGreaterThan(151);
    expect(p.y).toBeCloseTo(-68, 2);
    d.walk(0, -1);
    d.frame(hz);
    expect(p.z).toBeGreaterThan(154);
  } finally {
    d.close();
  }
});

it('supports each descending flight without altering the walking slope', () => {
  for (const r of dungeon.layout.ramps) {
    for (let i = 1; i < 80; i++) {
      const t = i / 80;
      const x = r.x0 + (r.x1 - r.x0) * t, z = r.z0 + (r.z1 - r.z0) * t;
      const y = r.y0 + (r.y1 - r.y0) * t;
      const h = raycastWorld(x, y + .08, z, 0, -1, 0, .15);
      expect(h.hit && h.y, r.id).toBeCloseTo(y, 3);
      const depth = y - r.y1;
      if (depth < 1.8) continue;
      // A floor-level pocket behind the last support or a recess part
      // way up the flight lets a player and an enemy overlap vertically.
      for (let below = .5; below < depth; below += .5)
        expect(raycastWorld(x, y - below, z, 0, -1, 0, .02).hit, r.id + ' at ' + t).toBe(true);
    }
  }
});

it.each([30, 60, 120])('can walk back through the open bronze gate at %i Hz', hz => {
  const d = new Duel(89, 173, 13, [], hz, 22, -76.98);
  try {
    d.aim.set(89, -66.37, 154);
    d.walk(0, 1);
    d.until(() => d.motor.pos.z < 161, 6);
    expect(d.motor.pos.y).toBeCloseTo(-68, 2);
  } finally {
    d.close();
  }
});
