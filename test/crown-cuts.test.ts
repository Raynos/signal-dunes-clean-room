import { expect, test } from 'vitest';
import { Group,PerspectiveCamera,ShaderMaterial,Vector3 } from 'three';
import { G } from '../src/core/g';
import { Shoulder } from '../src/boss/shoulder';
import { Fault,Quartz } from '../src/render/shoulderStone';
import { CROWN_CUTS,CROWN_RITE,CROWN_VOICES,crownHeat } from '../src/boss/crown';
import { crownWork } from '../src/render/crownWork';
import { StoneBatch } from '../src/render/stoneBatch';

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

test('the four fitted stones answer the empty socket in order, with clear space for the carried Heart',()=>{
  const {s,cuts}=scene();
  const gap=s.find('gap');
  gap.active=true;
  s.support=gap;
  cuts.update(s,0);
  const g=cuts.mesh.geometry,p=new Vector3();
  expect(gap.base.toArray()).toEqual([CROWN_RITE.x,CROWN_RITE.y,CROWN_RITE.z]);
  expect(CROWN_CUTS[4].onset).toBeCloseTo(CROWN_RITE.strike,6);
  expect(CROWN_VOICES).toEqual(['erg','marrow','glass','high']);
  for(let i=0;i<5;i++){
    const cup=CROWN_CUTS[i];
    let peak=0;
    for(let j=0;j<g.drawRange.count;j++){
      p.fromBufferAttribute(g.attributes.position,j);
      if(Math.hypot(cup.x-p.x,cup.y-p.y)<.14)peak=Math.max(peak,p.z-gap.base.z);
    }
    if(i===4)expect(peak).toBe(0);
    else {
      expect(peak).toBeCloseTo(.326,4);
      expect(cup.onset).toBeCloseTo(CROWN_RITE.strike+(i+1)*CROWN_RITE.delay,6);
    }
  }
});

test('the crown inlay is held by the moving batch but only the solid tread enters its distant shadow',()=>{
  const f=new Fault(new Vector3());
  crownWork(f);
  const start=f.vertices;
  f.triangle(new Vector3(-2,34,29),new Vector3(2,34,29),new Vector3(0,36,29));
  const group=new Group(),m=f.mesh(new ShaderMaterial({vertexShader:'vec3 n = normal;'}));
  m.geometry.userData.firstShadow=start;
  group.add(m);
  const batch=new StoneBatch(group,m.material,'Test crown');
  expect(batch.mesh.geometry.index!.count).toEqual(start+3);
  expect(Array.from(batch.shadow.index!.array)).toEqual([start,start+1,start+2]);
  expect(batch.shadow.drawRange.count).toBe(3);
  expect(Array.from(m.geometry.attributes.aDust.array.slice(0,start)).every(v=>v<0)).toBe(true);
  expect(Array.from(m.geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
});

test('the bright split cools through the strike without relighting on the cut to the fall',()=>{
  expect(crownHeat('heart',0)).toBe(crownHeat('fight',23));
  expect(crownHeat('heart',CROWN_RITE.strike)).toBeCloseTo(.45);
  for(let j=1;j<=430;j++)expect(crownHeat('heart',j/100)).toBeLessThanOrEqual(crownHeat('heart',(j-1)/100));
  expect(crownHeat('heart',4.3)).toBeCloseTo(crownHeat('collapse',0));
});
