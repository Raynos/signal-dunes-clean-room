import { Matrix4, Quaternion, Vector3 } from 'three';
import { afterEach, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { SummitFall } from '../src/render/summitFall';

const prior={terrain:G.terrain,dungeon:G.dungeon,uzur:G.uzur};
afterEach(()=>{Object.assign(G,prior);});

it.each([30,60,120])('opens a moving lip into one finite fall at %i Hz',hz=>{
  G.terrain={heightAt:()=>0} as typeof G.terrain;
  const cap=new SummitFall(), mesh=cap.mesh;
  expect(mesh.visible).toBe(false);
  cap.release(113,132,-172,1,0,.03);
  const m=new Matrix4(),q=new Quaternion(),scale=new Vector3();
  const point=()=>{
    const p=new Vector3();
    mesh.getMatrixAt(0,m);
    m.decompose(p,q,scale);
    return p;
  };
  const step=()=>{for(let i=0;i<hz/2;i++)cap.update(1/hz);return point();};
  const a=new Vector3(113,132,-172);
  const b=step();
  expect(mesh.count).toBe(4);
  const before=q.clone();
  const c=step();
  expect(c.x).toBeGreaterThan(b.x);
  expect(b.y).toBeGreaterThan(a.y);
  expect(c.y-2*b.y+a.y).toBeCloseTo(-13*.25,3);
  expect(q.angleTo(before)).toBeGreaterThan(.001);
  for(let i=0;i<8*hz;i++)cap.update(1/hz);
  expect(mesh.count).toBe(0);
  expect(mesh.visible).toBe(false);
  cap.release(113,132,-172,1,0,0);
  cap.update(1/hz);
  expect(mesh.visible).toBe(true);
  G.uzur={state:'dormant'} as typeof G.uzur;
  cap.update(1/hz);
  expect(mesh.count).toBe(0);
});

it('keeps the whole visible burst in one bounded mesh',()=>{
  G.terrain={heightAt:()=>0} as typeof G.terrain;
  const cap=new SummitFall();
  for(let i=0;i<900;i++)cap.release(113,132,-172,.8,.6,0);
  cap.update(1/30);
  const m=cap.mesh;
  expect(m.count).toBe(m.instanceMatrix.count);
  expect(m.count*m.geometry.getAttribute('position').count/3).toBeLessThan(9000);
  expect(m.geometry.groups.length).toBe(0);
});
