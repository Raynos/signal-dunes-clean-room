// Open ground (src/core/openGround.ts) and the designed places the hero is put: in the CURRENT
// world every respawn, checkpoint and the start gate must be open ground. This is the test that
// catches the next remaster dropping a rock on a camp.
import { beforeAll, describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { buildWorld } from './world';
import { G } from '../src/core/g';
import { findOpenGround, groundNear, isOpenGround, onTerrain, spotProblem } from '../src/core/openGround';
import { PLAY_HALF, PLAYER_START, POOL, POI, TOWN } from '../src/world/zone';
import { REST_SITES } from '../src/worldlogic/sites';
import { UNDERCROFT_LAYOUT } from '../src/dungeon/layout';
import { PEN, CAMP_CAMELS } from '../src/mounts/data';
import { respawnSpot, startSpot } from '../src/entities/unstuck';

const surface = (x: number, z: number) => groundNear(x, z, G.terrain.heightAt(x, z))!;

beforeAll(async () => {
  await buildWorld();
}, 120_000);

describe('designed places in the current world are open ground', () => {
  test('the start gate', () => {
    const y = surface(PLAYER_START.x, PLAYER_START.z);
    expect(spotProblem(PLAYER_START.x, y, PLAYER_START.z)).toBeNull();
    const s = startSpot();
    expect(Math.hypot(s.x - PLAYER_START.x, s.z - PLAYER_START.z)).toBeLessThan(0.01);
  });

  test('the town respawn (Lastwater)', () => {
    expect(spotProblem(TOWN.x, surface(TOWN.x, TOWN.z), TOWN.z)).toBeNull();
  });

  test.each(REST_SITES.map((s) => [s.id, s] as const))('rest site %s has open ground within reach', (_id, s) => {
    // The hero rests within the site's radius: there must be open ground there to come back to.
    const f = findOpenGround(s.x, G.terrain.heightAt(s.x, s.z), s.z, s.r + 1);
    expect(f).not.toBeNull();
  });

  test('every Undercroft checkpoint and the entry', () => {
    const L = UNDERCROFT_LAYOUT;
    const pts = [L.points.entry, ...L.rooms.filter((r) => r.checkpoint).map((r) => r.checkpoint!)];
    expect(pts.length).toBeGreaterThan(3);
    for (const p of pts) expect([p, spotProblem(p.x, p.y, p.z)]).toEqual([p, null]);
  });

  test('the camel pen and the camp tethers have open terrain nearby', () => {
    const homes = [{ x: PEN.x, z: PEN.z }, ...CAMP_CAMELS.map((c: { x: number; z: number }) => ({ x: c.x, z: c.z }))];
    for (const h of homes) expect([h, findOpenGround(h.x, G.terrain.heightAt(h.x, h.z), h.z, 6, 0, onTerrain) !== null]).toEqual([h, true]);
  });

  test('with no rest point yet, the respawn is the gate', () => {
    const r = respawnSpot();
    expect(Math.hypot(r.x - PLAYER_START.x, r.z - PLAYER_START.z)).toBeLessThan(1);
  });
});

describe('spotProblem', () => {
  const X = 20, Z = 196;
  let y0 = 0;
  beforeAll(() => {
    y0 = surface(X, Z);
    expect(spotProblem(X, y0, Z)).toBeNull();
  });

  test('NaN, out of the play area, under the terrain', () => {
    expect(spotProblem(NaN, 0, 0)).toBe('nan');
    expect(spotProblem(X, Infinity, Z)).toBe('nan');
    expect(spotProblem(PLAY_HALF + 5, y0, Z)).toBe('bounds');
    expect(spotProblem(X, y0 - 3, Z)).toBe('buried');
    expect(spotProblem(X, -400, Z)).toBe('bounds');
  });

  test('in the air is not standing anywhere', () => {
    expect(spotProblem(X, y0 + 6, Z)).toBe('no-ground');
  });

  test('the hidden water rules out a submerged return, with a dry rest nearby',()=>{
    const {x,z}=POI.mirror_pool,y=surface(x,z);
    expect(spotProblem(x,y,z)).toBe('water');
    const p=findOpenGround(x,y,z);
    expect(p).not.toBeNull();
    expect(G.terrain.surfaceAt(x,z)).toBe('water');
    expect(spotProblem(204,surface(204,-49),-49)).toBeNull();
  });

  test('deep in the Lastwater pool is not a place to put someone', () => {
    const y = surface(POOL.x, POOL.z);
    expect(y).toBeLessThan(POOL.waterY - 0.6);
    expect(spotProblem(POOL.x, y, POOL.z)).toBe('water');
  });

  test('inside a solid box, and inside a closed rock mesh', () => {
    const R = G.RAPIER, W = G.physics;
    const box = W.createCollider(R.ColliderDesc.cuboid(2, 2, 2).setTranslation(X, y0 + 1, Z));
    W.step();
    expect(spotProblem(X, y0, Z)).toBe('solid');
    W.removeCollider(box, false);
    // A boulder: a closed trimesh is hollow to Rapier, a body wholly inside it touches nothing.
    const geo = new THREE.IcosahedronGeometry(3, 1);
    const p = geo.getAttribute('position');
    const pos = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { pos[i * 3] = p.getX(i) + X; pos[i * 3 + 1] = p.getY(i) + y0 + 1; pos[i * 3 + 2] = p.getZ(i) + Z; }
    const idx = new Uint32Array(p.count).map((_, i) => i);
    const rock = W.createCollider(R.ColliderDesc.trimesh(pos, idx));
    W.step();
    expect(spotProblem(X, y0, Z)).toBe('solid');
    // The nearest open ground is just outside it.
    const f = findOpenGround(X, y0, Z, 10)!;
    expect(f).not.toBeNull();
    expect(isOpenGround(f.x, f.y, f.z)).toBe(true);
    expect(Math.hypot(f.x - X, f.z - Z)).toBeGreaterThan(2.5);
    expect(Math.hypot(f.x - X, f.z - Z)).toBeLessThan(6);
    W.removeCollider(rock, false);
    W.step();
    expect(spotProblem(X, y0, Z)).toBeNull();
  });

  test('findOpenGround with minR steps away from an open spot', () => {
    const f = findOpenGround(X, y0, Z, 10, 1.5)!;
    expect(Math.hypot(f.x - X, f.z - Z)).toBeGreaterThanOrEqual(1.5 - 1e-6);
    expect(isOpenGround(f.x, f.y, f.z)).toBe(true);
  });
});
