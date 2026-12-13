import * as THREE from 'three';
import { expect, test } from 'vitest';
import { singerFooting, singerFrame } from '../src/mounts/singerFrame';
import { SINGER_TUNING as T, radiusAt } from '../src/mounts/singer';
import { SingerRig } from '../src/render/singerRig';

const iv=T.length/(T.segments-1), k=T.riderSeg;
const v=()=>new THREE.Vector3();
const pose=()=>Array.from({length:T.segments},(_,i)=>{
  const t=(i-k)*.132;
  return {pos:v().set(70+16*Math.sin(t),14+9*Math.cos(t+.52),9+i*iv*.84),
    dir:v().set(-16*Math.cos(t),9*Math.sin(t+.52),-iv*.84/.132).normalize(),
    radius:radiusAt(i/(T.segments-1))};
});

test('the ridge stays directly beneath the normal on rising, turning and vertical segments',()=>{
  const s=pose()[k], mat=new THREE.Matrix4();
  for(const pitch of [0,.42,1.47,Math.PI*.5,-1.13]) for(const bank of [0,.42,-.42]){
    s.dir.set(-.6*Math.cos(pitch),Math.sin(pitch),-.8*Math.cos(pitch));
    singerFrame(s,bank,mat);
    const feet=singerFooting(s,bank,v());
    const line=feet.clone().sub(s.pos);
    expect(line.dot(s.dir)).toBeCloseTo(0,7);
    expect(line.length()).toBeCloseTo(s.radius*.95,7);
    expect(mat.determinant()).toBeCloseTo(1,8);
    expect(v().set(0,0,-1).transformDirection(mat).distanceTo(s.dir)).toBeLessThan(1e-5);
  }
});

test('both Singer meshes keep the rider channel, the open mouth and the tail inside the rendered bounds',()=>{
  const segments=pose();
  const rig=new SingerRig(segments,iv,k,new THREE.MeshBasicMaterial());
  const {mesh}=rig;
  const counts:number[]=[];
  for(const aboard of [false,true]) {
    const bank=aboard?.42:-.38;
    rig.update(segments,bank,1,1.42,v().set(200,150,200),aboard);
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    const sphere=mesh.boundingSphere!.clone().applyMatrix4(mesh.matrixWorld);
    const g=mesh.geometry;
    const pos=g.getAttribute('position');
    counts.push(g.index!.count/3);
    const seat=singerFooting(segments[k],bank,v());
    const p=v(), inv=singerFrame(segments[k],bank,new THREE.Matrix4()).invert();
    let pad=0, worst=0, high=0;
    for(let i=0;i<pos.count;i++){
      mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
      high=Math.max(high,p.distanceTo(sphere.center));
      if(p.distanceTo(seat)>1.3)continue;
      p.applyMatrix4(inv);
      if(Math.abs(p.x)>.325||Math.abs(p.z)>.52)continue;
      const delta=p.y-segments[k].radius*.95;
      if(delta<-.12)continue;
      worst=Math.max(worst,Math.abs(delta));
      pad++;
    }
    expect(high).toBeLessThan(sphere.radius);
    expect(pad).toBeGreaterThan(0);
    expect(worst).toBeLessThan(.012);
  }
  expect(counts[0]).toBeLessThan(counts[1]*.58);
  expect(counts[1]).toBeLessThan(89000);
  if(process.env.SINGER_TRACE)console.log({counts});
});
