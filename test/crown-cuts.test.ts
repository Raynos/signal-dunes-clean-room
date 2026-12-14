import { expect, test } from 'vitest';
import { PerspectiveCamera,Vector3 } from 'three';
import { G } from '../src/core/g';
import { Shoulder } from '../src/boss/shoulder';
import { Quartz } from '../src/render/shoulderStone';

function scene(){
  const s=new Shoulder({state:'fight',stateT:0} as any);
  G.camera=new PerspectiveCamera();
  G.camera.position.set(0,50,107);
  G.motor={pos:new Vector3(0,74,103)} as any;
  G.ui={settings:{flash:1}};
  G.combat={grappleCandidate:null} as any;
  for(const bed of s.beds)bed.update(s.matrix);
  return {s,cuts:new Quartz()};
}

test('all lips and the crown can shine at once within the shared draw',()=>{
  const {s,cuts}=scene();
  for(const bed of s.beds)bed.active=true;
  cuts.update(s,0);
  const g=cuts.mesh.geometry,n=g.drawRange.count;
  expect(n).toBeLessThanOrEqual(g.attributes.position.count);
  expect(n).toBeGreaterThan(0);
  for(const a of [g.attributes.position,g.attributes.color]){
    expect(Array.from(a.array.slice(0,n*3)).every(Number.isFinite)).toBe(true);
  }
});

test('each grip grows out of the ledge and its cap goes gold only while targeted',()=>{
  const {s,cuts}=scene(),p=new Vector3();
  const g=cuts.mesh.geometry,col=g.attributes.color;
  const warm=()=>{
    for(let i=0;i<g.drawRange.count;i++) if(col.getX(i)>col.getZ(i))return true;
    return false;
  };
  for(const b of s.beds){
    if(!b.side)continue;
    b.active=true;
    cuts.update(s,1);
    let roots=0;
    for(let i=0;i<g.drawRange.count;i++) {
      p.fromBufferAttribute(g.attributes.position,i);
      if(p.z<b.base.z-.2 && b.contains(p))roots++;
    }
    expect(roots,b.id).toBeGreaterThanOrEqual(5);
    expect(warm()).toBe(false);
    s.transfer=b;
    cuts.update(s,1);
    expect(warm()).toBe(true);
    s.transfer=null;
    const at=G.camera.position.clone();
    G.camera.position.copy(b.grip);
    cuts.update(s,1);
    expect(cuts.mesh.visible).toBe(false);
    G.camera.position.copy(at);
    b.active=false;
  }
});

test('the light stays with a committed cast while the reticle sweeps toward a new grip',()=>{
  const {s,cuts}=scene();
  const from=s.find('shoulder_l'),to=s.find('saddle_l');
  from.active=to.active=true;
  G.combat.grappleCandidate=to.grip;
  s.transfer=from;
  cuts.update(s,1);
  expect(cuts.beacon.toArray()).toEqual([...from.grip.toArray(),1]);
  s.transfer=null;
  cuts.update(s,1.1);
  expect(cuts.beacon.toArray()).toEqual([...to.grip.toArray(),1]);
  G.motor.pos.copy(to.grip);
  cuts.update(s,1.2);
  expect(cuts.beacon.w).toBe(0);
});
