import { test, expect } from 'vitest';
import { Box3, BufferGeometry, Float32BufferAttribute, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { G } from '../src/core/g';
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

test('a static tile can disappear behind a dune and keep its shadow and distance level', () => {
  const old=G.camera, terrain=G.terrain;
  const c=G.camera=new PerspectiveCamera(60,2,.1,600);
  // The prop is at a transformed district origin on the far western bank.
  c.position.set(-234,2,5);
  c.lookAt(-154,2,5);
  c.updateMatrixWorld();
  let ridge=0;
  G.terrain={heightAt:(x:number)=>x>-201&&x<-193?ridge:0} as typeof G.terrain;
  const transform=new Matrix4().makeTranslation(-154,0,5);
  const local=c.position.clone().sub(new Vector3(-154,0,5));
  const bounds=new Box3(new Vector3(-1,0,-2),new Vector3(1,3,2));
  const source=new Uint16Array(1020);
  const table={fixed:true,source, tiles:[{bounds,start:0,end:source.length,cuts:[source.slice(0,420)]}]};
  const eye=new VisibleTiles(table);
  const sun=new VisibleTiles(table,true);
  try {
    eye.select(c,transform,local,.001);
    expect(eye.count).toBe(420);
    ridge=5;
    eye.select(c,transform,local,.00066);
    expect(eye.count).toBe(0);
    sun.select(c,transform);
    expect(sun.count).toBe(1020);
    const mirror=c.clone();
    eye.select(mirror,transform,local,.00066);
    expect(eye.count).toBe(420);
    eye.select(c,transform,local,.00066);
    expect(eye.count).toBe(0);
    // A flag that clears the top of the bank restores the whole cell.
    bounds.max.y=11;
    eye.select(c,transform,local,.00066);
    expect(eye.count).toBe(420);
    bounds.max.y=3;
    table.fixed=false;
    eye.select(c,transform,local,.00066);
    expect(eye.count).toBe(420);
    table.fixed=true;
    c.near=1;
    eye.select(c,transform,local,.00066);
    expect(eye.count).toBe(420);
  } finally {
    G.camera=old;
    G.terrain=terrain;
  }
});
