import { expect, test } from 'vitest';
import { Vector3 } from 'three';
import { sandRunPitch } from '../src/entities/cameraRig';

test('only downhill travel tips the view and a flat traverse recovers the horizon',()=>{
  for (const rate of [30,60,120]) for(const reduced of [false,true]) {
    let pitch=-.2;
    const step=(v:Vector3)=>{
      const previous=pitch;
      pitch=sandRunPitch(previous,v,1/rate,reduced);
      expect(Math.abs(pitch-previous)*rate).toBeLessThanOrEqual((reduced?.99:1.75)+1e-6);
    };
    const contour=new Vector3(14,0,-2), run=new Vector3(14,-13,-2);
    step(contour);
    expect(pitch).toBeCloseTo(-.2,6);
    for(let i=0;i<rate;i++)step(run);
    expect(pitch).toBeCloseTo(reduced?-.59:-.79,1);
    for(let i=0;i<rate*2;i++)step(contour);
    expect(pitch).toBeCloseTo(-.2,1);
  }
});
