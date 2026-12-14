import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { UNDERCROFT_LAYOUT as L } from '../src/dungeon/layout';
import { apertures } from '../src/render/galleryLight';
import { keeperHoist } from '../src/render/keeperHoist';
import { MAT_ID as M } from '../src/render/undercroftStone';

it.each([L.points.exit_rope,L.points.exit_shortcut])('the taut line reaches from $id to its own ceiling',p=>{
  const room=L.rooms.find(r=>r.id===p.room)!;
  const geo=keeperHoist(p,room.ceilY),pos=geo.attributes.position;
  const n=geo.attributes.normal,mat=geo.attributes.aMat;
  const v=new Vector3();
  let top=-Infinity,low=Infinity,nmin=1,drift=0,clear=Infinity;
  expect(geo.index!.count/3).toBeLessThan(10500);
  for(let i=0;i<pos.count;i++){
    nmin=Math.min(nmin,v.fromBufferAttribute(n,i).length());
    v.fromBufferAttribute(pos,i);
    const dist=Math.hypot(v.x-p.x,v.z-p.z);
    if(dist<.082&&mat.getX(i)===M.hemp){
      top=Math.max(top,v.y);
      low=Math.min(low,v.y);
      drift=Math.max(drift,dist);
    }
    // The arc of the final approach must remain clear of the frame.
    const approach=(v.x-p.x)*Math.sin(p.yaw)+(v.z-p.z)*Math.cos(p.yaw);
    if(approach>.26&&v.y>p.y+.12)clear=Math.min(clear,v.y-p.y);
  }
  expect(top).toBeCloseTo(room.ceilY,4);
  expect(low).toBeCloseTo(p.y+.33,4);
  expect(drift).toBeGreaterThan(.074);
  expect(nmin).toBeGreaterThan(.99);
  expect(clear).toBeGreaterThan(2.55);
  if(p.id==='exit_shortcut')expect(apertures.some(({base:[x,y,z,h],slope:[a,b]})=>
    Math.hypot(x+a*h-p.x,z+b*h-p.z,y+h-room.ceilY)<.001)).toBe(true);
  geo.dispose();
});
