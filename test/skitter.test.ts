import { beforeAll,expect,test } from 'vitest';
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { makeCrawler } from '../src/render/creatures/critters';
import { cheeks,legs } from '../src/render/creatures/skitterBody';
import { TerrainData } from '../src/world/height';

beforeAll(()=>{
  G.terrain=new TerrainData();
  G.terrain.build();
},60000);

test('the four supporting feet stay planted while the jaws pick at the wreck',()=>{
  const pos=new Vector3(), n=new Vector3();
  const h=(x:number,z:number)=>G.terrain.heightAt(x,z);
  const runs=[];
  for(const [x,z] of [[8.6,216.5],[3.3,213],[11,211.5],[6.2,207.5]]) {
    const a=makeCrawler('skitter',{seed:72+x});
    const yaw=Math.atan2(x-6,z-226);
    a.root.position.set(x,h(x,z),z);
    a.root.rotation.y=yaw;
    const dx=-Math.sin(yaw)*.5, dz=-Math.cos(yaw)*.5;
    a.pose.pitch=.8*Math.atan(h(x+dx,z+dz)-h(x-dx,z-dz));
    const geo=a.mesh.geometry;
    const skin=geo.getAttribute('skinIndex');
    const jaw:number[]=[];
    for(let i=0;i<skin.count;i++){
      if(cheeks.some(c=>c.jaw===skin.getX(i)))jaw.push(i);
    }
    const r={x,z,triangles:geo.index!.count/3,low:Infinity,high:-Infinity,foot:0,rest:0};
    a.pose.action='work';
    for(let i=-30;i<=75;i++){
      a.pose.actionT=((i+75)%75)/75;
      a.update(1/60);
      a.root.updateMatrixWorld(true);
      if(i<0)continue;
      for(const l of legs){
        if(l.pair===0)continue;
        pos.set(...l.foot).sub(n.set(...l.knee)).applyMatrix4(a.bones[l.lower].matrixWorld);
        r.foot=Math.max(r.foot,Math.abs(pos.y-h(pos.x,pos.z)));
      }
      let low=Infinity;
      for(const j of jaw) {
        a.mesh.getVertexPosition(j,pos).applyMatrix4(a.mesh.matrixWorld);
        low=Math.min(low,pos.y-h(pos.x,pos.z));
      }
      r.low=Math.min(r.low,low);
      r.high=Math.max(r.high,low);
    }
    a.pose.action='windup';
    for(let i=0;i<=36;i++){
      a.pose.actionT=i/36;
      a.update(1/60);
      a.root.updateMatrixWorld(true);
    }
    r.rest=Infinity;
    for(const j of jaw){
      a.mesh.getVertexPosition(j,pos).applyMatrix4(a.mesh.matrixWorld);
      r.rest=Math.min(r.rest,pos.y-h(pos.x,pos.z));
    }
    a.dispose();
    runs.push(r);
  }
  if(process.env.MEASURE_JAW)console.log(JSON.stringify(runs));
  for(const r of runs) {
    expect(r.triangles).toBeLessThan(5400);
    expect(r.foot).toBeLessThan(.011);
    expect(r.low).toBeGreaterThan(-.011);
    expect(r.low).toBeLessThan(.018);
    expect(r.high).toBeGreaterThan(r.low+.057);
    expect(r.rest).toBeGreaterThan(.32);
  }
});

test.each([30,60,120])('the committed skitter raises both forelegs beyond the alert, then hides the whole body at %i Hz',hz=>{
  const a=makeCrawler('skitter',{seed:3});
  const x=-207,z=130;
  const h=(x:number,z:number)=>G.terrain.heightAt(x,z);
  a.root.position.set(x,h(x,z),z);
  const n=G.terrain.normalAt(x,z,new Vector3());
  a.root.quaternion.setFromUnitVectors(new Vector3(0,1,0),n);
  const advance=(beat:'idle'|'alert'|'windup'|'burrow')=>{
    a.pose.action=beat;
    for(let i=0;i<=.6*hz;i++){
      a.pose.actionT=i/(.6*hz);
      if(beat==='burrow')a.pose.buried=a.pose.actionT;
      a.update(1/hz);
    }
    a.root.updateMatrixWorld(true);
    return legs.map(l=>{
      const p=new Vector3(...l.foot).sub(new Vector3(...l.knee)).applyMatrix4(a.bones[l.lower].matrixWorld);
      return p.y-h(p.x,p.z);
    });
  };
  expect(advance('idle').every(y=>Math.abs(y)<.011)).toBe(true);
  const alert=advance('alert'), commit=advance('windup');
  for(const i of [0,1])expect(commit[i]-alert[i]).toBeGreaterThan(.17);
  expect(commit.slice(2).every(y=>Math.abs(y)<.011)).toBe(true);
  advance('burrow');
  const p=new Vector3();
  let highest=-Infinity;
  for(let i=0;i<a.mesh.geometry.getAttribute('position').count;i++){
    a.mesh.getVertexPosition(i,p).applyMatrix4(a.mesh.matrixWorld);
    highest=Math.max(highest,p.y-h(p.x,p.z));
  }
  expect(highest).toBeLessThan(-.045);
  a.dispose();
});
