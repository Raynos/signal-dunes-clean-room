import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { makeStrider } from '../src/render/creatures/jackalStrider';

for(const side of [-1,1])it.each([30,60,120])('keeps the other horn above the salt and leaves the piece behind at %i Hz on side '+side,hz=>{
  const v=makeStrider({elite:true,seed:7});
  const joint=(name:string)=>v.bones.find(b=>b.name===name)!;
  const loose=joint(side<0?'westTip':'eastTip'),other=joint(side<0?'eastTip':'westTip');
  const seam=joint(side<0?'leftSeam':'rightSeam');
  const advance=(count:number)=>{
    for(let i=0;i<count;i++)v.update(1/hz);
    v.root.updateMatrixWorld(true);
  };
  const bounds=(idx:number)=>{
    const skin=v.mesh.geometry.getAttribute('skinIndex'),q=new Vector3();
    let low=Infinity,high=-Infinity;
    for(let i=0;i<skin.count;i++){
      if(skin.getX(i)!==idx)continue;
      v.mesh.getVertexPosition(i,q).applyMatrix4(v.mesh.matrixWorld);
      low=Math.min(low,q.y);high=Math.max(high,q.y);
    }
    return {low,high};
  };
  v.root.rotation.y=2.8;
  advance(1);
  const rest=loose.position.clone(),fixed=other.position.clone();
  expect(seam.scale.x).toBeLessThan(.01);
  Object.assign(v.pose,{action:'down',actionT:1,broken:side<0?1:2,opening:1});
  advance(2*hz);
  expect(seam.scale.x).toBe(1);
  const raised=new Vector3(),low=new Vector3();
  expect(v.point(side<0?'flank_l':'flank_r',raised)).toBe(true);
  v.point(side<0?'flank_r':'flank_l',low);
  expect(raised.y).toBeGreaterThan(low.y+.65);
  const fallen=bounds(v.bones.indexOf(loose));
  expect(fallen.low).toBeGreaterThan(-.04);
  expect(fallen.low).toBeLessThan(.07);
  expect(fallen.high).toBeLessThan(.53);
  expect(bounds(v.bones.indexOf(other)).low).toBeGreaterThan(-.02);
  expect(other.position.equals(fixed)).toBe(true);
  const at=loose.getWorldPosition(new Vector3());
  v.pose.action='idle';
  v.root.position.set(5,1,7);
  v.root.rotation.y=-.9;
  advance(hz);
  expect(loose.getWorldPosition(low).distanceTo(at)).toBeLessThan(.0001);
  v.pose.broken=0;
  advance(1);
  expect(loose.position.equals(rest)).toBe(true);
  expect(seam.scale.x).toBeLessThan(.01);
  v.dispose();
});

it('keeps the grazing and iron variants on the shared rig',()=>{
  for(const rare of [false,true]){
    const v=makeStrider({rare});
    expect(v.bones.map(b=>b.name)).not.toContain('westTip');
    v.dispose();
  }
});
