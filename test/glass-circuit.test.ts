import { afterEach, expect, it } from 'vitest';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { G } from '../src/core/g';
import { GroundWire } from '../src/render/groundWire';
import { circuitPoint, LEVER_DURATION, CORE_DURATION } from '../src/world/glassCircuit';
import { GLASS_CONDUCTOR_TIP } from '../src/world/spireAccess';
import { POI } from '../src/world/zone';
import { QUEST_SITES } from '../src/worldlogic/sites';

const env={camera:G.camera,ui:G.ui};
afterEach(()=>{Object.assign(G,env);});
it.each(QUEST_SITES.filter(s=>s.kind==='spire_conductor'))('follows $id from the core to the sleeve and up both arms',({x,z})=>{
  const camera=new PerspectiveCamera(),settings={reduceMotion:false,flash:1};
  Object.assign(G,{camera,ui:{settings}});
  const wire=new GroundWire(new Scene());
  const mesh=wire.mesh,geo=mesh.geometry,pos=geo.attributes.position;
  const from=new Vector3(x,1.6,z),to=new Vector3(POI.spire_glass.x,3.03,POI.spire_glass.z);
  camera.position.copy(from).addScaledVector(from.clone().sub(to),.72);
  const c={from,to,active:true,age:CORE_DURATION};
  const point=(vertex:number)=>new Vector3().fromBufferAttribute(pos,vertex);
  const at=(strand:number,row:number)=>{
    const i=4*(strand*33+row);
    return point(i+1).lerp(point(i+2),.5);
  };
  wire.update(c,false);
  const installed=geo.drawRange.count;
  expect(at(0,0).distanceTo(from)).toBeLessThan(.0001);
  expect(at(0,32).distanceTo(to)).toBeCloseTo(1.75,4);
  for(const f of [.15,.5,.94,1]){
    c.age=f*LEVER_DURATION;
    wire.update(c,true);
    expect(geo.drawRange.count).toBeGreaterThan(installed);
    const head=circuitPoint(new Vector3(),c,f);
    for(let s=0;s<3;s++)expect(at(s,32).distanceTo(head)).toBeLessThan(.0001);
    if(f===.5)expect(at(3,32).distanceTo(at(4,32))).toBeGreaterThan(.6);
  }
  const tip=new Vector3(x,GLASS_CONDUCTOR_TIP,z);
  for(const s of [3,4])expect(at(s,32).distanceTo(tip)).toBeLessThan(.0001);
  settings.reduceMotion=true;
  wire.update(c,true);
  expect(geo.drawRange.count).toBe(installed);
  expect(at(2,32).distanceTo(tip)).toBeLessThan(.0001);
  expect(pos.array.every(Number.isFinite)).toBe(true);
  c.active=false;
  wire.update(c,true);
  expect(mesh.visible).toBe(false);
  geo.dispose();
  mesh.material.dispose();
});
