import { expect, it } from 'vitest';
import { Vector3, Vector4 } from 'three';
import { firstRoar } from '../src/render/roar';

it('keeps the pressure front at the original jaw position even as the courier rides across it',()=>{
  const firstCry=new Vector4(100,153,-145,6.73),eye=new Vector3(13,-5,106),out=new Vector4();
  for(const stateT of [6.73,7.15,8,8.53]){
    eye.x+=6;
    firstRoar(out,{state:'waking',stateT,firstCry},eye,false);
    expect(new Vector3(out.x,out.y,out.z).add(eye).toArray()).toEqual([100,153,-145]);
    expect(out.w).toBeCloseTo(stateT-6.73);
  }
});

it('clears the front outside the first cry, in combat, in quiet play and across load',()=>{
  const firstCry=new Vector4(100,153,-145,6.73),eye=new Vector3(),out=new Vector4();
  const actor={state:'waking' as const,stateT:7,firstCry};
  for(const frame of [undefined,{...actor,state:'fight' as const},{...actor,stateT:6.67},{...actor,stateT:9.1},
    {...actor,firstCry:new Vector4(0,0,0,-1)}]){
    firstRoar(out,actor,eye,false);
    expect(out.w).toBeGreaterThan(0);
    firstRoar(out,frame,eye,false);
    expect(out.w).toBe(-1);
  }
  firstRoar(out,actor,eye,true);
  expect(out.w).toBe(-1);
});
