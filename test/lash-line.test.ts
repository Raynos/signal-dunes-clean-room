import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { LashLine } from '../src/render/lashLine';

it('keeps the casting fist and the moving hook at the centre of the braid on every axis',()=>{
  const line=new LashLine();
  const cam=new Vector3(3,7,9);
  const hand=new Vector3(-42,27,-55);
  const tip=new Vector3();
  const pos=line.mesh.geometry.getAttribute('position');
  const normals=line.mesh.geometry.getAttribute('normal');
  const a=new Vector3(), mean=new Vector3();
  function centre(start:number){
    mean.setScalar(0);
    for(let i=start;i<start+7;i++)mean.add(a.fromBufferAttribute(pos,i));
    return mean.multiplyScalar(1/7);
  }
  const axes=[[0,41,0],[0,-8,0],[.013,16,-.001],[16,0,0],[0,0,16],[.13,-.8,.1],[.1,.02,0]];
  let distance=0,error=0;
  for(const phase of ['throw','latched','recover'] as const)for(const [x,y,z] of axes){
    tip.set(x,y,z).add(hand);
    const saved=tip.clone();
    for(let n=0;n<21;n++){
      line.update(hand,{active:true,phase,t:n/21,tip},cam,n/50);
      expect(line.mesh.visible).toBe(true);
      distance=Math.max(distance,centre(0).distanceTo(hand),centre(pos.count-7).distanceTo(tip));
      for(let i=0;i<pos.count;i++){
        error=Math.max(error,Math.abs(1-a.fromBufferAttribute(normals,i).length()));
      }
    }
    expect(saved.equals(tip)).toBe(true);
  }
  expect(distance).toBeLessThan(.00001);
  expect(error).toBeLessThan(.00001);
  line.update(hand,undefined,cam,1);
  expect(line.mesh.visible).toBe(false);
  line.update(hand,{active:true,phase:'recover',t:1,tip:hand},cam,1);
  expect(line.mesh.visible).toBe(false);
});
