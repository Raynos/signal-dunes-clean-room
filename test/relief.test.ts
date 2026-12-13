import { test, expect } from 'vitest';
import { Box3,Vector3 } from 'three';
import { ReliefBounds } from '../src/render/reliefBounds';
import { mulberry32 } from '../src/core/math';

test('every displaced clipmap point including the 40 m horizon blend and the last survey row is inside its cell', () => {
  const rng = mulberry32(512);
  const zone = Float32Array.from({length:1025**2}, () => rng()*67-43);
  const far = Float32Array.from({length:384**2}, () => rng()*160+10);
  const relief = new ReliefBounds(zone,far,250,1536);
  function sample(a: Float32Array, half: number, x: number, z: number) {
    const n=Math.sqrt(a.length);
    const t=(v:number)=>Math.min(n-1.001,Math.max(0,(v+half)*(n-1)/(half*2)));
    const u=t(x), v=t(z), i=Math.floor(u), j=Math.floor(v), f=u-i, g=v-j;
    const row=(z:number)=>a[z*n+i]*(1-f)+a[z*n+i+1]*f;
    return row(j)*(1-g)+row(j+1)*g;
  }
  const box = new Box3();
  let margin=Infinity;
  for (const cell of [.5,1,2,4,8,16,32]) for (let k=0;k<330;k++) {
    const cx = (rng()-.5)*530, cz=(rng()-.5)*530;
    const tx = 10*Math.floor((rng()-.5)*12), tz=10*Math.floor((rng()-.5)*12);
    box.min.set(tx-1.1,0,tz-1.1);
    box.max.set(tx+11.1,0,tz+11.1);
    relief.fit(box,cx,cz,cell);
    for (let u=tx;u<=tx+10;u++) for(let v=tz;v<=tz+10;v++) {
      const k = Math.min(1,Math.max(0,(Math.max(Math.abs(u),Math.abs(v))-50)/9.5));
      const morph=(i:number)=>i+(2*Math.floor(i/2+.5)-i)*k;
      const x=cx+morph(u)*cell, z=cz+morph(v)*cell;
      const w=Math.min(1,Math.max(0,(Math.max(Math.abs(x),Math.abs(z))-250)/40));
      const mix=w*w*(3-2*w);
      const h=sample(zone,250,x,z)*(1-mix)+sample(far,1536,x,z)*mix;
      margin=Math.min(margin,h-.008-box.min.y,box.max.y-h);
    }
  }
  expect(margin).toBeGreaterThanOrEqual(0);
});

test('snapping a ring replaces the old bounds and keeps a sharp peak on the perimeter', () => {
  const zone = new Float32Array(129*129).fill(-7), far = new Float32Array(81*81).fill(3);
  zone[129*129-1]=93;
  const relief=new ReliefBounds(zone,far,250,1536);
  const b=new Box3(new Vector3(-1,0,-1),new Vector3(1,0,1));
  relief.fit(b,255,255,1);
  expect(b.max.y).toBeGreaterThanOrEqual(93);
  relief.fit(b,-22,5,1);
  expect(b.max.y).toBeCloseTo(-6.95);
  expect(b.min.y).toBeCloseTo(-7.05);
  relief.fit(b,2300,2240,32);
  expect(b.max.y).toBeCloseTo(3.05);
});
