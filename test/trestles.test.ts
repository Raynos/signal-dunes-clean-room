import { Vector3 as V, Vector4 } from 'three';
import { Batch } from '../src/world/dressing/kit';
import { stageDeck } from '../src/world/dressing/redStandard';
import { OilSpill, FIRE_LIGHT } from '../src/render/firelight';
import { expect, it } from 'vitest';
import { GATES, SHADES } from '../src/enemies/huntSites';
import { onShadeRug, shadeEdge, shadeEntry, postSpacing, registerTrestles, trestleReach } from '../src/world/trestles';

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

it.each(GATES)('keeps the two pools fixed as the road darkens at $x',({x,z,yaw,h})=>{
  const b=new Batch();
  b.frame(x,0,z,yaw,()=>stageDeck(b,h,()=>.5,true));
  const wicks=b.oilWicks!;
  expect(wicks).toHaveLength(2);
  const origin=new V(x,0,z);
  for(const [k,w] of wicks.entries()){
    const local=new V(w.x,w.y,w.z).sub(origin).applyAxisAngle(new V(0,1,0),-yaw);
    expect(local.x).toBeCloseTo(k===0?-1.36:2.12);
    expect(local.z).toBeCloseTo(-1.30);
    expect(local.y).toBeGreaterThan(2.34);
    expect(local.y).toBeLessThan(h-.6);
    expect(Math.abs(w.z+2)).toBeGreaterThan(3);
  }
  // Sort the smaller wall cup into the nearest slot, then past both
  // gate lamps. Only the energy should change at the start of dusk.
  const lamp=new OilSpill([...wicks,new Vector4(x+8,2,z,1.71)],(x,y,z,_a,_b,_c,t)=>
    ({x,y,z,t,nx:0,ny:1,nz:0,hit:false}));
  const cup=new V(x+8,2,z);
  for(let k=0;k<3;k++)lamp.update(cup,k,1);
  const spread=()=>FIRE_LIGHT.uOilSpread.value.toArray().slice(0,FIRE_LIGHT.uOilCount.value);
  expect(spread()).toEqual([0,1,1]);
  lamp.update(origin,3,1);
  const p=FIRE_LIGHT.uHearth.value[2].w;
  expect(spread()).toEqual([1,1,0]);
  lamp.update(origin,3,.15);
  expect(spread()).toEqual([1,1,0]);
  expect(FIRE_LIGHT.uHearth.value[2].w).toBeCloseTo(.15*p);
  lamp.update(origin,3,0);
  expect(spread()).toEqual([]);
});

it.each(SHADES)('stops every approach at the last stitch under the shade at $x',roof=>{
  const {x,z,yaw}=roof;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const {halfWidth:w,halfDepth:h}=shadeEdge;
  expect(onShadeRug(roof,x+w*c-.001*c,z-w*s+.001*s)).toBe(true);
  expect(onShadeRug(roof,x+(w+.001)*c,z-(w+.001)*s)).toBe(false);
  expect(onShadeRug(roof,x+(h+.001)*s,z+(h+.001)*c)).toBe(false);
  expect(shadeEntry(roof,x,z,x,z)).toBe(0);
  for(let i=0;i<36;i++){
    const a=i*Math.PI/18;
    const ox=x+11*Math.sin(a),oz=z+11*Math.cos(a);
    const tx=x+.75*Math.sin(2*a),tz=z-.38*Math.cos(3*a);
    const len=Math.hypot(tx-ox,tz-oz),entry=shadeEntry(roof,ox,oz,tx,tz);
    const inside=(d:number)=>onShadeRug(roof,ox+(tx-ox)*d/len,oz+(tz-oz)*d/len);
    expect(inside(entry-.006)).toBe(false);
    expect(inside(entry+.006)).toBe(true);
  }
});
