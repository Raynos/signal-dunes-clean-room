import { MeshBasicMaterial } from 'three';
import { expect, it } from 'vitest';
import { Batch, S } from '../src/world/dressing/kit';
import { crate } from '../src/world/dressing/furniture';

it('keeps a stacked case seated at any heading without changing the town tint sequence',()=>{
  for(const scale of [.5,.6,.85]) {
    const b=new Batch(101), expected=new Batch(101);
    b.frame(7,2,6,.621,()=>crate(b,0,0,0,scale,-.14));
    expected.rng();
    expect(b.rng()).toBe(expected.rng());
    expect(b.icount/3).toBeLessThan(370);
    const material=new MeshBasicMaterial(), mesh=b.build(material);
    try {
      const {geometry:g}=mesh;
      const {position:p,aUv:uv,aSurf:surface}=g.attributes;
      expect(g.boundingBox!.min.y).toBeCloseTo(2,5);
      expect(g.boundingBox!.max.y).toBeCloseTo(2+.84*scale,5);
      const high = [];
      let lid=0, boards=0;
      for(let i=0;i<p.count;i++){
        if(uv.getX(i)>2047){
          expect(surface.getX(i)%16).toBe(S.WOOD);
          if(uv.getX(i)>2049)lid++;
          else boards++;
        }
        if(p.getY(i)>2+.839*scale)high.push(i);
      }
      expect(lid).toBe(8);
      expect(boards).toBe(16);
      expect(high.length).toBeGreaterThanOrEqual(8);
      expect(high.every(i=>Math.abs(p.getZ(i)-6)<scale)).toBe(true);
    }finally{mesh.geometry.dispose();material.dispose();}
  }
});
