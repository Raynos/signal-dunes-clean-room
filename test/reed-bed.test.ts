import { expect,test } from 'vitest';
import * as THREE from 'three';
import { buildGrove } from '../src/world/dressing/dateGrove';
import { Area } from '../src/world/dressing/kit';
import { reeds } from '../src/world/dressing/furniture';
import { sowBank } from '../src/world/dressing/reedBed';
import { ShoreCopy } from '../src/world/dressing/poolReflection';
import { POOL } from '../src/world/zone';

const ground=(x:number,z:number)=>POOL.waterY+.5*(Math.hypot(x-POOL.x,z-POOL.z)-9.8);

test('a new plant community changes neither the next prop nor the tint of the next wheel',()=>{
  for(const seed of [101,5012,310]){
    const a=new Area('here',seed),old=new Area('there',seed);
    old.h=a.h=ground;
    sowBank(a);
    for(let i=0;i<14;i++){
      const angle=i/14*Math.PI*2+old.rng()*.3;
      if(angle>5.3||angle<.5)continue;
      reeds(old,POOL.x+Math.cos(angle)*(POOL.r+.4),POOL.z+Math.sin(angle)*(POOL.r+.4),9,1.3,1.5);
    }
    expect(a.rng()).toEqual(old.rng());
    expect(a.props.rng()).toEqual(old.props.rng());
  }
});

test('the step stays clear, the wet roots stay fixed and each plant casts and reflects a lighter silhouette',()=>{
  const a=new Area('here',101);
  a.h=ground;
  sowBank(a);
  const mesh=buildGrove([],'bank',a);
  const g=mesh.geometry;
  const stem=g.getAttribute('aPalm'),p=g.getAttribute('position');
  let fixed=0,sunlit=0,wet=0,drift=0,blocked=0;
  const kinds=new Set<number>();
  for(let i=0;i<stem.count;i++){
    kinds.add(stem.getX(i));
    const x=p.getX(i),z=p.getZ(i),h=p.getY(i);
    if(stem.getY(i)===0){
      fixed++;
      if(h<POOL.waterY)wet++;
      if(h>ground(x,z)+.024)drift++;
      if(Math.abs((z-POOL.z)+.144*(x-POOL.x))<1.41 && x>POOL.x+8)blocked++;
    }
    if(stem.getY(i)>.096&&h>POOL.waterY+1)sunlit++;
  }
  expect(kinds).toEqual(new Set([7,8,9]));
  expect(blocked).toBe(0);
  expect(drift).toBe(0);
  expect(wet).toBeGreaterThan(600);
  expect(fixed).toBeGreaterThan(3100);
  expect(sunlit).toBeGreaterThan(600);
  const n=g.index!.count;
  const far=mesh.palmTiles.reduce((sum,t)=>sum+t.cuts![2].length,0);
  expect(far).toBeGreaterThan(n*.025);
  expect(far).toBeLessThan(n*.12);
  const bank=new ShoreCopy(POOL.x,POOL.z,POOL.waterY,12.5);
  bank.read(mesh);
  const {geom}=bank.build();
  const mark=geom.getAttribute('aMark');
  let moving=0;
  for(let i=0;i<mark.count;i++)if(mark.getW(i)>2.01)moving++;
  expect(moving).toBeGreaterThan(110);
  expect(g.index!.count).toBe(n);
  geom.dispose();
  g.dispose();
});
