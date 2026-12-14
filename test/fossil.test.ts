import { expect,it } from 'vitest';
import { curve } from '../src/world/dressing/kit';
import { blade,fang,palate,socketBrow,vertebra } from '../src/world/dressing/fossil';

it('retains the rim, grain, fracture and canal at the two distant levels',()=>{
  for(const g of [blade(19,13,8,1.25,0),blade(21,10,6.9,.8,8),blade(80,15,8.5,2.4,16,true),vertebra(-2),
    fang(1,2.44),fang(2,3.32),palate(),socketBrow(curve([[4.7,-1.4,-.8],[3.25,8,-.13],[0,10.4,.3],[-3.25,8,-.13],[-4.7,-1.4,-.8]],26))]) {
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

it('leaves open sand and a visible inner rim beneath the Skull',()=>{
  const g=palate(), position=g.getAttribute('position'), normal=g.getAttribute('normal');
  let exposed=0;
  for(let k=0;k<position.count;k++){
    const x=position.getX(k),y=position.getY(k),z=position.getZ(k);
    expect(Math.hypot(x,z)).toBeGreaterThan(.9);
    if(y>.22&&normal.getY(k)>.5)exposed++;
  }
  expect(exposed).toBeGreaterThan(70);
  g.dispose();
});
