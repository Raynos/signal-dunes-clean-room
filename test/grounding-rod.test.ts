import { expect, it, vi } from 'vitest';
import { DoubleSide, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { Area, S } from '../src/world/dressing/kit';
import { groundingRod } from '../src/world/dressing/groundingRod';
import { GLASS_CONDUCTOR_TIP } from '../src/world/spireAccess';
import { POI } from '../src/world/zone';
import { QUEST_SITES } from '../src/worldlogic/sites';

it.each(QUEST_SITES.filter(s=>s.kind==='spire_conductor'))('fits the lightning point, open fork and old footing at $id',({x,z})=>{
  const A=new Area('glass',302),y=-14.591;
  A.h=()=>y;
  A.post=vi.fn();
  groundingRod(A,x,z);
  expect(A.post).toHaveBeenCalledExactlyOnceWith(x,y-.5,z,2.5,.9);
  const mat=new MeshBasicMaterial({side:DoubleSide});
  const post=A.props.build(mat),g=post.geometry;
  const pos=g.getAttribute('position'),surface=g.getAttribute('aSurf');
  expect(pos.array.every(Number.isFinite)).toBe(true);
  expect(g.index!.count/3).toBeLessThan(2500);
  g.computeBoundingBox();
  expect(g.boundingBox!.max.y).toBeCloseTo(y+GLASS_CONDUCTOR_TIP,4);
  const top=new Vector3(x,y+GLASS_CONDUCTOR_TIP,z);
  let points=0;
  for(let i=0;i<pos.count;i++)if(Math.abs(pos.getY(i)-top.y)<.0001){
    expect(surface.getX(i)).toBe(S.METAL);
    expect(new Vector3().fromBufferAttribute(pos,i).distanceTo(top)).toBeLessThan(.0001);
    points++;
  }
  expect(points).toBeGreaterThan(0);
  const direction=new Vector3(POI.spire_glass.x-x,0,POI.spire_glass.z-z).normalize();
  const eye=new Vector3(x,y+3.66,z).addScaledVector(direction,-3);
  const ray=new Raycaster(eye.clone(),direction);
  expect(ray.intersectObject(post,false)).toHaveLength(0);
  for(const sign of [1,-1]){
    ray.ray.origin.copy(eye).addScaledVector(new Vector3(-direction.z,0,direction.x),.29*sign);
    const hits=ray.intersectObject(post,false);
    expect(hits.some(h=>surface.getX(h.face!.a)===S.FULGURITE)).toBe(true);
  }
  g.dispose();
  mat.dispose();
});
