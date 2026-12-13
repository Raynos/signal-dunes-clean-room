import { expect, test } from 'vitest';
import { MeshBasicMaterial, Vector3 } from 'three';
import { towClearance } from '../src/entities/cameraArm';
import { callerDish } from '../src/world/dressing/sites';
import { Area } from '../src/world/dressing/kit';

test('a clear shoulder can look over the dune without losing the lower tow line',()=>{
  const foot=new Vector3(7,0,2), eye=new Vector3(7,5,12);
  const dune={heightAt:(_x:number,z:number)=>2.55*Math.max(0,1-Math.abs(z-6)/3)};
  expect(dune.heightAt(7,6)).toBeLessThan(1.82+(5-1.82)*.4);
  expect(dune.heightAt(7,6)).toBeGreaterThan(5*.4);
  const rise=towClearance(foot,eye,dune);
  expect(rise).toBeGreaterThan(.09);
  expect(rise).toBeLessThan(.23);
  expect(Math.tan(Math.atan(.5)+rise)*4).toBeGreaterThan(2.61);
  expect(towClearance(foot,new Vector3(7,7.6,12),dune)).toBe(0);
  expect(towClearance(foot,eye,{heightAt:()=>0})).toBe(0);
  expect(towClearance(foot,foot,dune)).toBe(0);
  expect(towClearance(foot,eye,{heightAt:()=>95})).toBeLessThan(.55);
});

test('the Caller is an inlay with room for the foot on a pitched surface',()=>{
  const a=new Area('pitched',42), mat=new MeshBasicMaterial();
  a.h=(x,z)=>.29*x-.48*z+.015*Math.cos(x*2-z);
  callerDish(a,-196,30);
  const g=a.props.build(mat).geometry;
  const p=g.getAttribute('position'), n=g.getAttribute('normal');
  let low=1,high=-1, tops=0;
  for(let i=0;i<p.count;i++){
    const h=p.getY(i)-a.h(p.getX(i),p.getZ(i));
    low=Math.min(h,low);
    high=Math.max(h,high);
    if(n.getY(i)>.45)tops++;
  }
  expect(low).toBeLessThan(-.025);
  expect(high).toBeLessThan(.08);
  expect(tops/p.count).toBeGreaterThan(.9);
  g.dispose();
  mat.dispose();
});
