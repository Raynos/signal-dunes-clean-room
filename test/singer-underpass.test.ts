import { afterAll,beforeAll,expect,it } from 'vitest';
import { MeshBasicMaterial,Vector3 } from 'three';
import { G } from '../src/core/g';
import { initPhysics } from '../src/core/physics';
import { Shoulder } from '../src/boss/shoulder';
import { BossSkeleton } from '../src/boss/skeleton';
import type { FullPose } from '../src/boss/uzurPose';
import { Singer } from '../src/mounts/singer';
import { SingerUnderpass } from '../src/mounts/singerUnderpass';
import { SingerRig } from '../src/render/singerRig';
import frames from './right-rib.json';

const singer=new Singer(),segs=singer.segments;
const span=singer.tuning.length/(segs.length-1);
const skin=new SingerRig(segs,span,singer.tuning.riderSeg,new MeshBasicMaterial());
const shoulder=new Shoulder({} as never),sk=new BossSkeleton();
const b=shoulder.find('rib_r');
const bend=new SingerUnderpass(segs.length);
type Frame=typeof frames[number];

beforeAll(async()=>{
  await initPhysics();
  shoulder.enabled=true;b.active=true;
  b.col=G.physics.createCollider(G.RAPIER.ColliderDesc.convexHull(new Float32Array(b.hull))!);
});
afterAll(()=>G.physics.free());

// Six observed instants around the right rib. The eye and actor made
// the transfer but the trailing armoured comb came through their floor.
function setBed(f:Frame) {
  const [pitch,yaw,roll]=f.angles,{x,y,z}=f.root;
  sk.applyPose(f.pose as FullPose);sk.place(x,y,z,yaw,pitch,roll);
  shoulder.matrix.copy(sk.bones.chest.matrixWorld);
  shoulder.inverse.copy(shoulder.matrix).invert();
  shoulder.normal.set(0,0,1).transformDirection(shoulder.matrix);
  b.update(shoulder.matrix);
}
function setBack(f:Frame,dt:number,turn:boolean) {
  segs.forEach((s,i)=>s.pos.fromArray(f.loc[i]));
  bend.apply(segs,span,shoulder,turn,dt);
  segs[0].dir.fromArray(f.head);
  for(let i=1;i<segs.length;i++)segs[i].dir.subVectors(segs[i-1].pos,segs[i].pos).normalize();
}
function checkSkin(f:Frame,near:boolean) {
  const eye=near?new Vector3().copy(f.e):new Vector3(200,170,200);
  skin.update(segs,f.bank,0,f.t,eye,false);
  const {mesh}=skin,p=new Vector3();
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
  const mat=shoulder.inverse.clone().multiply(mesh.matrixWorld);
  let high=-Infinity,inside=0;
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,p).applyMatrix4(mat);
    const z=p.z-b.base.z;
    if(z< -6 || !b.contains(p))continue;
    high=Math.max(high,z);
    if(b.col!.containsPoint(p))inside++;
  }
  return {high,inside};
}

it('keeps both combs beneath the moving rib, in both levels of detail',()=>{
  const first=frames[0];
  bend.reset();setBed(first);setBack(first,1,false);
  const before=checkSkin(first,true);
  expect(before.high).toBeGreaterThan(4.5);
  expect(before.inside).toBeGreaterThan(0);
  for(const f of frames){
    setBed(f);bend.reset();bend.release();
    setBack(f,f.t-110.929,true);
    for(const near of [true,false]) {
      const {high,inside}=checkSkin(f,near);
      expect(inside,String(f.t)).toBe(0);
      expect(high).toBeLessThan(f===first?-5.5:-3);
    }
  }
});

it.each([30,60,120])('keeps the turn in plan and returns smoothly for another climb at %i Hz',hz=>{
  const f=frames[0];
  bend.reset();setBed(f);
  setBack(f,1,true);
  const grip=b.grip.clone(),landing=b.landing.clone();
  expect(segs.map(s=>s.pos.toArray())).toEqual(f.loc);
  bend.release();
  const previous=segs.map(s=>s.pos.y);
  let speed=0,longest=0,deepest=0,lateral=0;
  for(let frame=0;frame<hz*2;frame++){
    setBack(f,1/hz,frame<hz);
    for(let i=0;i<segs.length;i++){
      const p=segs[i].pos;
      speed=Math.max(speed,Math.abs(p.y-previous[i])*hz);
      if(i>0)longest=Math.max(longest,segs[i-1].pos.distanceTo(p));
      lateral=Math.max(lateral,Math.abs(p.x-f.loc[i][0]),Math.abs(p.z-f.loc[i][2]));
      deepest=Math.max(deepest,f.loc[i][1]-p.y);
      previous[i]=p.y;
    }
    expect(segs[0].pos.toArray()).toEqual(f.loc[0]);
  }
  expect(lateral).toBe(0);
  expect(deepest).toBeGreaterThan(8);
  expect(speed).toBeLessThan(34);
  expect(longest).toBeLessThan(span*1.14);
  expect(segs.map(s=>s.pos.toArray())).toEqual(f.loc);
  expect(b.grip.equals(grip)).toBe(true);
  expect(b.landing.equals(landing)).toBe(true);
});
