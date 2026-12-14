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

it('pays a single bounded knot draw while casting, keeping the knots on the hand side and clear of the hook',async()=>{
  const {G}=await import('../src/core/g');
  const {THREADS}=await import('../src/quests/content/bounties');
  const {Mesh}=await import('three');
  const old=G.bounties;
  const line=new LashLine();
  const cam=new Vector3(0,3,7),hand=new Vector3(1.7,1.2,.27),tip=hand.clone();
  const knot=line.mesh.getObjectByName('Lastwater • mastery knots')!;
  if(!(knot instanceof Mesh))throw Error('knots must travel with the lash');
  const records=Object.fromEntries(Object.keys(THREADS).map(id=>[id,{stamps:1,best:12}]));
  const cast=(x:number,y:number,z:number)=>{
    tip.set(x,y,z).add(hand);
    line.update(hand,{active:true,phase:'latched',t:.5,tip},cam,1);
    return knot.geometry.drawRange.count;
  };
  try{
    G.bounties={records:{}};
    expect(cast(7,0,0)).toBe(0);
    G.bounties.records=records;
    const eight=cast(7,0,0);
    expect(eight).toBeGreaterThan(0);
    expect(eight/3).toBeLessThan(2100);
    const a=new Vector3(),b=new Vector3();
    for(const v of [[0,-8,0],[0,12,0],[10,9,6],[-1,-3,5]]){
      expect(cast(v[0],v[1],v[2])).toBe(eight);
      const {position,normal}=knot.geometry.attributes;
      let near=Infinity,far=0,err=0;
      for(let i=0;i<position.count*8/12;i++){
        a.fromBufferAttribute(position,i);
        near=Math.min(near,a.distanceTo(hand));
        far=Math.max(far,a.distanceTo(hand));
        err=Math.max(err,Math.abs(1-b.fromBufferAttribute(normal,i).length()));
      }
      expect(near).toBeGreaterThan(.17);
      expect(far).toBeLessThan(2.9);
      expect(err).toBeLessThan(.00001);
    }
    records.r_rays.stamps=400;
    expect(cast(0,10,0)).toBe(1.5*eight);
    expect(cast(.1,.01,0)).toBe(0);
    expect(knot.visible).toBe(false);
  }finally{G.bounties=old;}
});
