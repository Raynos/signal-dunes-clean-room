import { afterAll, beforeAll, expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three';
import { G } from '../src/core/g';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { BreakFragments } from '../src/render/breakFragments';

beforeAll(async()=>{
  G.scene=new Scene();
  G.camera=new PerspectiveCamera();
  G.camera.position.set(0,1,7);
  await initPhysics();
  addStaticBox(0,-1,0,20,1,20);
  addStaticBox(1,2,0,.017,3,9);
  G.physics.step();
});

afterAll(()=>G.physics.free());

it.each([30,60,120])('sweeps through the step and settles once on firm ground at %i Hz',hz=>{
  const debris=new BreakFragments();
  debris.release('chitin',0,1.5,0,1.9,1,1,0);
  const m=debris.mesh;
  const dt=1/hz, mat=new Matrix4(), p=new Vector3();
  let peak=0, foot=Infinity, far=0, settled=0;
  const previous=Array.from({length:44},()=>new Vector3());
  for(let k=0; k<hz; k++){
    debris.update(dt);
    expect(m.visible).toBe(true);
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,mat);
      p.setFromMatrixPosition(mat);
      peak=Math.max(peak,p.y);
      foot=Math.min(foot,p.y);
      far=Math.max(far,p.x);
      if(p.y<.065 && p.distanceToSquared(previous[i])<1e-10) settled++;
      previous[i].copy(p);
    }
  }
  expect(far).toBeGreaterThan(.72);
  expect(far).toBeLessThan(1);
  expect(peak).toBeGreaterThan(2.2);
  expect(foot).toBeGreaterThan(0);
  expect(foot).toBeLessThan(.06);
  expect(settled).toBeGreaterThan(0);
  for(let k=0;k<hz;k++)debris.update(dt);
  expect(m.count).toBe(0);
  expect(m.visible).toBe(false);
});

it('distinguishes the narrow splinter from a broad shell and a thicker wedge of stone',()=>{
  const shape = (kind:Parameters<BreakFragments['release']>[0])=>{
    const f=new BreakFragments(), m=new Matrix4();
    f.release(kind,0,1,0,2);
    f.update(1/60);
    f.mesh.getMatrixAt(0,m);
    return new Vector3().setFromMatrixScale(m);
  };
  const glass=shape('glass_shards'), shell=shape('chitin'), earth=shape('stone_chips');
  expect(glass.z/glass.x).toBeLessThan(.6);
  expect(shell.z/shell.x).toBeGreaterThan(1);
  expect(earth.y/earth.x).toBeGreaterThan(2*shell.y/shell.x);
});

it('limits stacked events and clears on reduced motion, including in the middle of a fall',()=>{
  const original=G.ui;
  try {
    const f=new BreakFragments();
    f.release('chitin',0,1,0,.8);
    f.release('stone_chips',0,1,-100,4);
    f.update(1/30);
    expect(f.mesh.visible).toBe(false);
    for(let i=0; i<20; i++) f.release('glass_shards',0,1,0,1.2);
    f.update(1/60);
    expect(f.mesh.count).toBe(f.mesh.instanceMatrix.count);
    G.ui={settings:{reduceMotion:true}};
    f.update(1/60);
    expect(f.mesh.count).toBe(0);
    f.release('chitin',0,1,0,2);
    f.update(1/60);
    expect(f.mesh.visible).toBe(false);
  } finally { G.ui=original; }
});
