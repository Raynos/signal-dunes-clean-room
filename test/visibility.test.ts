import { test, expect } from 'vitest';
import { BufferGeometry, Float32BufferAttribute, Matrix4, PerspectiveCamera } from 'three';
import { tilesFor, VisibleTiles } from '../src/render/visibility';

test('selects complete primitives for different passes and reuses a stable list', () => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([
    -1, 0, -3, 1, 0, -3, 0, 1, -3,
    -1, 0, 3, 1, 0, 3, 0, 1, 3,
    -1, 0, -4, 80, 0, -4, 20, 1, -4,
  ], 3));
  g.setIndex([0,1,2,3,4,5,6,7,8]);
  const table = tilesFor(g, 2, 0.1);
  const eye = new VisibleTiles(table), sun = new VisibleTiles(table);
  const world = new Matrix4(), c = new PerspectiveCamera(50,1,.1,100);
  c.updateMatrixWorld();
  eye.select(c,world);
  expect([...eye.attribute.array.slice(0,eye.count)]).toEqual([0,1,2,6,7,8]);
  const v = eye.attribute.version;
  eye.select(c,world);
  expect(eye.attribute.version).toBe(v);
  c.rotation.y = Math.PI;
  c.updateMatrixWorld();
  sun.select(c,world);
  expect([...sun.attribute.array.slice(0,sun.count)]).toEqual([3,4,5]);
  expect(eye.count).toBe(6);
  eye.select(c,world.makeTranslation(0,0,-20));
  expect(eye.count).toBe(0);
  expect(g.index!.count).toBe(9);
});
