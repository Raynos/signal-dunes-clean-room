import { expect,it } from 'vitest';
import { Vector3 } from 'three';
import { SummitDust } from '../src/render/summitDust';

const origin=new Vector3(108,128,-165);
const velocity=new Vector3(22,14,0);
const eye=new Vector3(47,-13,103);

function throwRock(hz:number,where=eye){
  const s=new SummitDust(),g=s.mesh.geometry;
  for(let i=0;i<hz;i++){
    s.trail(origin,velocity,13,4,(i+1)/hz,1/hz);
    s.update(1/hz,where,false);
  }
  const p=g.getAttribute('aCentre');
  return {s,drops:Array.from({length:g.instanceCount},(_,i)=>new Vector3().fromBufferAttribute(p,i))};
}

it('sheds from one arc at three rates and slows in the wind',()=>{
  const a=throwRock(60);
  expect(a.s.mesh.visible).toBe(true);
  expect(a.drops.length).toBeGreaterThan(4);
  for(const b of [throwRock(30),throwRock(120)]){
    expect(b.drops.length).toBe(a.drops.length);
    for(let i=0;i<a.drops.length;i++)expect(a.drops[i].distanceTo(b.drops[i])).toBeLessThan(.001);
  }
  const chip=origin.clone().add(velocity);
  chip.y-=6.5;
  expect(a.drops[0].x).toBeLessThan(chip.x-4);
  expect(a.drops.at(-1)!.distanceTo(chip)).toBeLessThan(1.2);
  for(let k=0;k<120;k++)a.s.update(1/60,eye,false);
  expect(a.s.mesh.visible).toBe(false);
  expect(a.s.mesh.geometry.instanceCount).toBe(0);
});

it('yields to the near lens, the rewind and reduced motion',()=>{
  const a=throwRock(60,origin);
  expect(a.drops).toHaveLength(0);
  const b=throwRock(60);
  b.s.update(1/60,eye,true);
  b.s.update(1/60,eye,false);
  expect(b.s.mesh.visible).toBe(false);
  expect(b.s.mesh.geometry.instanceCount).toBe(0);
});
