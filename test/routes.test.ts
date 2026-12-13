import { beforeAll, describe, expect, test } from 'vitest';
import { G } from '../src/core/g';
import { Routes } from '../src/worldlogic/routes';
import { NPC } from '../src/world/cast';
import { buildWorld } from './world';

beforeAll(async () => {
  await buildWorld();
}, 120_000);

const place = (x: number, z: number, y = G.terrain.heightAt(x, z)) => {
  G.motor = { pos: { x, z, y } } as typeof G.motor;
};

describe('route service', () => {
  test('approaches Nettle from outside the town wall', () => {
    const routes = new Routes();
    place(-4, 68);
    const view = routes.routeTo({ x: NPC.nettle.x, z: NPC.nettle.z, name: 'Old Nettle' })!;
    expect(view.final.name).toBe('Old Nettle');
    expect(view.blocked).toBe(false);
    expect(view.path.length).toBeGreaterThan(1);
    expect(view.next.z).toBeGreaterThan(33);
  });

  test('windward rider route avoids the wall and deep pool', () => {
    const routes = new Routes();
    place(-4, 68);
    const view = routes.routeTo({ x: -36, z: -14, y: 14, name: 'West lookout' })!;
    expect(view.path.length).toBeGreaterThan(1);
    expect(view.path[0]).not.toEqual(view.final);
  });

  test('routes from the Hall through the correct door and gallery to the Stair', () => {
    const routes = new Routes();
    place(62, 108, -38);
    G.dungeon = { doorOpen: () => true };
    const view = routes.routeTo({ x: 58, z: 134, y: -54, name: 'Echoing Stair' })!;
    expect(view.final.floor).toBe('stair');
    expect(view.path.map((p) => p.name)).toContain('Hall door');
    expect(view.path.map((p) => p.name)).toContain('Head down the Echoing Stair');
    G.dungeon = { doorOpen: (d: string) => d !== 'door1' };
    const blocked = routes.routeTo({ x: 58, z: 134, y: -54, name: 'Echoing Stair' })!;
    expect(blocked.blocked).toBe(true);
    expect(blocked.path.at(-1)?.name).toBe('Hall door');
  });
});

test('the watch-post has a supported gentle-enough descent and a path to Brask', async () => {
  const { watchChuteSpine } = await import('../src/world/dressing/watchChute');
  const { groundBelow, findOpenGround } = await import('../src/core/openGround');
  place(-27.8, -11.6, 13.7);
  const r = new Routes().routeTo({ x: NPC.brask.x, z: NPC.brask.z, name: 'Brask' })!;
  expect(r.blocked).toBe(false);
  expect(r.next.name).toMatch(/chute/i);
  expect(r.path.at(-1)?.name).toBe('Brask');
  const spine = watchChuteSpine();
  for (const p of spine) {
    const solid = groundBelow(p.x, p.y + 1, p.z, 1.5);
    expect([p, solid?.y]).toEqual([p, expect.any(Number)]);
    expect(Math.abs(p.y - solid!.y)).toBeLessThan(0.32);
    expect(solid!.ny).toBeGreaterThan(0.64);
  }
  const end = spine.at(-1)!;
  expect(findOpenGround(end.x, end.y + 0.3, end.z, 2)).not.toBeNull();
});
