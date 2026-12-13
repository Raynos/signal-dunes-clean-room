import { expect, it } from 'vitest';
import { DoubleSide, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { Area, S } from '../src/world/dressing/kit';
import { cairn, PAL } from '../src/world/dressing/furniture';
import { CRADLE_CAIRNS } from '../src/world/cradleDraw';
import { POI } from '../src/world/zone';

const markers = [
  ...CRADLE_CAIRNS,
  ...['first_sight','farseer','pulpit'].map(id=>({x:POI[id].x+1.5,z:POI[id].z,height:1.7})),
];

it.each(markers)('keeps each stone supported at $x, $z and preserves both layout streams',({x,z,height})=>{
  const A = new Area('summit',483);
  const prev = new Area('before',483);
  A.h = ()=>0;
  cairn(A,x,z,height,PAL.indigo);
  const count = height < 1.2 ? 7 : 8;
  for(let i=0; i<count; i++){
    for(let j=0;j<4;j++) prev.rng();
    prev.props.rng();
  }
  expect(A.rng()).toBe(prev.rng());
  expect(A.props.rng()).toBe(prev.props.rng());

  const mat = new MeshBasicMaterial({side:DoubleSide});
  const stones = A.props.build(mat);
  const g = stones.geometry, surf = g.getAttribute('aSurf');
  const ray = new Raycaster(new Vector3(x,4,z),new Vector3(0,-1,0));
  const hits = ray.intersectObject(stones,false).filter(h=>surf.getX(h.face!.a)===S.CHERT);
  expect(hits).toHaveLength(count*2);
  const tops = hits.filter(h=>h.face!.normal.y>0), soles = hits.filter(h=>h.face!.normal.y<0);
  expect(tops).toHaveLength(count);
  expect(soles.at(-1)!.point.y).toBeLessThan(0);
  for(let i=0;i<count-1;i++) expect(soles[i].point.y).toBeLessThanOrEqual(tops[i+1].point.y);
  expect(tops[0].point.y).toBeGreaterThan(height-.08);
  g.dispose();
  mat.dispose();
});
