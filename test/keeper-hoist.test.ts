import { expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { keepersRest } from '../src/render/keepersRest';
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

it('leaves the blue dust just in sight at the front of the pillow without resting the flame on the bed',()=>{
  const bed=L.shapes.find(s=>s.id==='keeper_blanket'),bowl=L.shapes.find(s=>s.id==='keeper_bowl');
  const lamp=L.lights.find(l=>l.room==='supply'&&l.kind==='brazier')!;
  if(bed?.kind!=='box'||bowl?.kind!=='cyl')throw Error('Missing supply bed');
  const geo=keepersRest(bed,bowl,lamp);
  const mesh=new Mesh(geo,new MeshBasicMaterial());
  const mat=geo.attributes.aMat, pos=geo.attributes.position;
  const eye=new Vector3(bowl.cx+.12,bowl.cy+2.61,bowl.cz+4.71);
  const dust=new Vector3(bowl.cx,bed.cy+bed.hy+.182,bowl.cz+.141);
  const hits=new Raycaster(eye,dust.sub(eye).normalize()).intersectObject(mesh);
  expect(mat.getX(hits[0].face!.a)).toBe(M.dust);
  const v=new Vector3();
  let high=-Infinity,light=Infinity;
  for(let j=0;j<pos.count;j++){
    v.fromBufferAttribute(pos,j);
    if(v.y<bed.cy+.8)high=Math.max(high,v.y);
    else light=Math.min(light,v.y);
  }
  expect(light-high).toBeGreaterThan(.68);
  expect(geo.index!.count/3).toBeLessThan(7500);
  expect(pos.array.every(Number.isFinite)).toBe(true);
  geo.dispose();
  mesh.material.dispose();
});
