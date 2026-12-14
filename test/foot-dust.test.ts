import { expect, it } from 'vitest';
import { CHIP, SCUFF, kickDust, soleSide } from '../src/render/footDust';
import { mulberry32 } from '../src/core/math';
import type { SurfaceKind } from '../src/world/height';

function kick(surface:SurfaceKind,roll=false,reduced=false,effort=1,dx=0,dz=-1){
  const grains:number[][]=[];
  kickDust({add(...a){grains.push(a as number[]);return grains.length-1;}},surface,
    0,0,0,dx,dz,effort,-1,roll,reduced,mulberry32(317));
  return grains;
}

it('starts inside the alternating boot mark and casts heavier grit behind the heel',()=>{
  expect(soleSide(0)).toBe(-soleSide(1));
  for(const [dx,dz] of [[0,1],[1,0],[-.8,-.6]]){
    const grains=kick('sand',false,false,1,dx,dz);
    expect(grains.some(p=>p[13]===CHIP)).toBe(true);
    expect(grains.some(p=>p[13]===SCUFF)).toBe(true);
    for(const [x,y,z,vx,vy,vz,,,,,,,,type,gravity] of grains){
      expect(Math.abs(z*dx-x*dz)).toBeLessThan(Math.abs(soleSide(0))*.5);
      expect(y).toBeGreaterThan(0);
      expect(vx*dx+vz*dz).toBeLessThan(0);
      if(type===CHIP)expect(y+vy*vy/(2*gravity)).toBeLessThan(.15);
    }
  }
});

it('keeps the path clearer on crust and road than in loose sand',()=>{
  const veil=(s:SurfaceKind,k=1)=>kick(s,false,false,k).reduce((sum,p)=>sum+(p[13]===SCUFF?p[8]*p[12]:0),0);
  expect(veil('sand')).toBeGreaterThan(veil('road'));
  expect(veil('road')).toBeGreaterThan(veil('salt'));
  expect(veil('sand',.22)).toBeLessThan(veil('sand'));
  expect(kick('ash')[0][10]).toBeLessThan(kick('sand')[0][10]);
  expect(kick('rock')).toEqual([]);
  expect(kick('water')).toEqual([]);
});

it('bounds a dash and leaves one thin veil without flying grains in reduced motion',()=>{
  const roll=kick('sand',true);
  expect(roll.length).toBeLessThanOrEqual(20);
  expect(roll.length).toBeGreaterThan(kick('sand').length);
  for(const d of [false,true]){
    const reduced=kick('sand',d,true);
    expect(reduced).toHaveLength(1);
    expect(reduced[0][13]).toBe(SCUFF);
    expect(reduced[0][12]).toBeLessThan(kick('sand',d)[0][12]);
  }
});
