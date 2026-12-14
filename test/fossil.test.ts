import { expect,it } from 'vitest';
import { blade,vertebra } from '../src/world/dressing/fossil';

it('retains the rim, grain, fracture and canal at the two distant levels',()=>{
  for(const g of [blade(19,13,8,1.25,0),blade(21,10,6.9,.8,8),blade(80,15,8.5,2.4,16,true),vertebra(-2)]) {
    const p=g.getAttribute('position');
    for(const a of Object.values(g.attributes))expect(a.array.every(Number.isFinite)).toBe(true);
    const near=g.index!.array,levels=g.userData.panelLevels;
    expect(levels).toHaveLength(2);
    let count=near.length;
    for (const indices of levels){
      expect(indices.length%3).toBe(0);
      expect(indices.every((i:number)=>i>=0&&i<p.count)).toBe(true);
      expect(indices).toContain(p.count-1);
      expect(indices.length).toBeLessThan(count);
      count=indices.length;
    }
    g.dispose();
  }
});

it('holds the original post and folds the intact tip over the walk',()=>{
  const g=blade(24,13,8,1.2,0);
  const p=g.getAttribute('position');
  let crown=-Infinity,reach=-Infinity;
  for(let k=0;k<p.count;k++){
    if(p.getY(k)>crown)crown=p.getY(k);
    if(p.getY(k)>10)reach=Math.max(reach,p.getX(k));
  }
  expect(crown).toBeGreaterThan(12);
  expect(reach).toBeGreaterThan(8);
  expect(Math.abs(p.getX(3*21)+p.getX(3*21+10))).toBeLessThan(1);
  g.dispose();
});
