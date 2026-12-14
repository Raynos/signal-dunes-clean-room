import { MeshBasicMaterial, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Area, Batch, S } from '../src/world/dressing/kit';
import { bundles, KITCHEN, gateKitchen } from '../src/world/dressing/gateKitchen';
import { waterCourt } from '../src/world/dressing/lastwaterCourt';
import { TerrainData } from '../src/world/height';
import { POOL } from '../src/world/zone';
import { crate } from '../src/world/dressing/furniture';

it('keeps a stacked case seated at any heading without changing the town tint sequence',()=>{
  for(const scale of [.5,.6,.85]) {
    const b=new Batch(101), expected=new Batch(101);
    b.frame(7,2,6,.621,()=>crate(b,0,0,0,scale,-.14));
    expected.rng();
    expect(b.rng()).toBe(expected.rng());
    expect(b.icount/3).toBeLessThan(370);
    const material=new MeshBasicMaterial(), mesh=b.build(material);
    try {
      const {geometry:g}=mesh;
      const {position:p,aUv:uv,aSurf:surface}=g.attributes;
      expect(g.boundingBox!.min.y).toBeCloseTo(2,5);
      expect(g.boundingBox!.max.y).toBeCloseTo(2+.84*scale,5);
      const high = [];
      let lid=0, boards=0;
      for(let i=0;i<p.count;i++){
        if(uv.getX(i)>2047){
          expect(surface.getX(i)%16).toBe(S.WOOD);
          if(uv.getX(i)>2049)lid++;
          else boards++;
        }
        if(p.getY(i)>2+.839*scale)high.push(i);
      }
      expect(lid).toBe(8);
      expect(boards).toBe(16);
      expect(high.length).toBeGreaterThanOrEqual(8);
      expect(high.every(i=>Math.abs(p.getZ(i)-6)<scale)).toBe(true);
    }finally{mesh.geometry.dispose();material.dispose();}
  }
});

it('beds the four radial paths in the land above the steps and below the feet',()=>{
  const b=new Batch(101), terrain=new TerrainData();
  const h=(x:number,z:number)=>terrain.heightAt(x,z);
  waterCourt({h},b);
  const material=new MeshBasicMaterial(), mesh=b.build(material);
  const a=new Vector3(), d=new Vector3(), c=new Vector3();
  try{
    const {geometry:g}=mesh;
    expect(g.index!.count/3).toBeLessThan(9500);
    const {position:p,aUv:uv}=g.attributes;
    const count=[0,0];
    let maxLift=0, minLift=0, gap=100;
    for(let i=0;i<p.count;i++){
      a.fromBufferAttribute(p,i);
      const lift=a.y-h(a.x,a.z);
      gap=Math.min(gap,Math.hypot(a.x-POOL.x,a.z-POOL.z));
      maxLift=Math.max(lift,maxLift);
      minLift=Math.min(lift,minLift);
      count[+(uv.getX(i)>1031)]++;
    }
    let flipped=0;
    for(let i=0;i<g.index!.count;i+=3) {
      a.fromBufferAttribute(p,g.index!.getX(i));
      d.fromBufferAttribute(p,g.index!.getX(i+1)).sub(a);
      c.fromBufferAttribute(p,g.index!.getX(i+2)).sub(a);
      if(d.cross(c).y<=0)flipped++;
    }
    expect(flipped).toBe(0);
    expect(minLift).toBeGreaterThan(-.039);
    expect(maxLift).toBeLessThan(.04);
    expect(gap).toBeGreaterThan(11.78);
    expect(count[0]).toBeGreaterThan(2600);
    expect(count[1]).toBeGreaterThan(640);
    expect(b.rng()).toBe(new Batch(101).rng());
  }finally{mesh.geometry.dispose();material.dispose();}
});

it('keeps the three loads beyond the fire stones on their own ground',()=>{
  const terrain=new TerrainData();
  const A=new Area('cook',101,0xfff), expected=new Batch(101);
  const feet: number[][]=[];
  A.h=(x,z)=>{ feet.push([x,z]);return terrain.heightAt(x,z); };
  gateKitchen(A);
  for(const a of bundles){
    expected.rng();
    expect(feet).toContainEqual([a.x,a.z]);
    expect(Math.hypot(a.x-KITCHEN.x,a.z-KITCHEN.z)-a.scale*.36).toBeGreaterThan(1.03);
    for(const b of bundles)if(b!==a){
      expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeGreaterThan((a.scale+b.scale)*.36);
    }
  }
  expect(A.props.rng()).toBe(expected.rng());
  expect(A.props.icount/3).toBeLessThan(2400);
});
