import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { sinkColumn } from '../src/world/dressing/sink';

it('keeps every chipped lip above its collar and every fluted shaft inside the old footing',()=>{
  const p=new Vector3();
  for(let i=0;i<9;i++){
    const h=2.5+((i*7)%4)*1.3;
    const g=sinkColumn(i,h);
    const a=g.attributes.position;
    let minStep=Infinity,maxWidth=0;
    for(let j=0;j<a.count-1;j++){
      p.fromBufferAttribute(a,j);
      maxWidth=Math.max(maxWidth,Math.hypot(p.x,p.z));
      if(j>=16)minStep=Math.min(minStep,p.y-a.getY(j-16));
    }
    expect(maxWidth).toBeLessThan(.95);
    expect(minStep).toBeGreaterThan(0);
    expect(g.userData.panelLevels[0].length).toBeLessThanOrEqual(60*3);
    g.dispose();
  }
});
