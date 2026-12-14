import { Vector3 as V } from 'three';
import { expect, it } from 'vitest';
import { GATES, SHADES } from '../src/enemies/huntSites';
import { postSpacing, registerTrestles, trestleReach } from '../src/world/trestles';

it.each([...GATES,...SHADES])('keeps the lens clear at both braced ends of the stage at $x, $z',({x,z,h,yaw})=>{
  const world={},y=-4;
  registerTrestles(world,x,y,z,yaw,h);
  const axis=new V(Math.cos(yaw),0,-Math.sin(yaw));
  const depth=new V(Math.sin(yaw),0,Math.cos(yaw));
  for(const side of [-1,1]){
    const pivot=new V(x,y+1.42,z).addScaledVector(axis,4.37*side);
    const direction=axis.clone().multiplyScalar(-side);
    const stop=4.37-postSpacing.halfWidth-.39;
    expect(trestleReach(world,pivot,direction,7)).toBeCloseTo(stop,5);
    expect(trestleReach(world,pivot,direction,1.3)).toBe(1.3);
    expect(trestleReach(world,pivot,axis.clone().multiplyScalar(side),7)).toBe(7);
    expect(trestleReach(world,pivot,depth,7)).toBe(7);
    expect(trestleReach({},pivot,direction,7)).toBe(7);
    expect(trestleReach(world,pivot.clone().add(new V(0,h,0)),direction,7)).toBe(7);
    let prior=stop;
    for(let i=1;i<=60;i++){
      const reach=trestleReach(world,pivot.clone().addScaledVector(depth,.05*i),direction,7);
      expect(reach).toBeGreaterThanOrEqual(prior-1e-6);
      expect(reach-prior).toBeLessThan(.4);
      prior=reach;
    }
    expect(prior).toBe(7);
  }
});

it('stays clear of the actual Red Gate brace on the charge and still passes under the deck',()=>{
  const world={}, {x,z,h,yaw}=GATES[0];
  registerTrestles(world,x,-4,z,yaw,h);
  const pivot=new V(185.37037,-2.70966,-5.51031);
  const delta=new V(182.29580,-1.44568,-7.98372).sub(pivot);
  const length=delta.length();
  const reach=trestleReach(world,pivot,delta.normalize(),length);
  const eye=pivot.clone().addScaledVector(delta,reach);
  const axis=new V(Math.cos(yaw),0,-Math.sin(yaw));
  expect(reach).toBeGreaterThan(2.4);
  expect(Math.abs(eye.sub(new V(x,-4,z)).dot(axis))).toBeGreaterThan(2);
  const center=new V(x,-2.58,z);
  const depth=new V(Math.sin(yaw),0,Math.cos(yaw));
  expect(trestleReach(world,center,depth,6)).toBe(6);
  expect(trestleReach(world,center.addScaledVector(axis,postSpacing.halfWidth-.12),axis,6)).toBe(6);
});
