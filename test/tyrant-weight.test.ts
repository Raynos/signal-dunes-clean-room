import { beforeAll, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { makeBrute } from '../src/render/creatures/critters';
import { buildWorld } from './world';
import { Duel } from './duel';

beforeAll(buildWorld,120_000);

test.each([30,60,120])('both feet carry the rising arm and the broken stroke at %i Hz',hz=>{
  const d=new Duel(208,217,11,undefined,hz);
  const old=G.visuals;
  const v=makeBrute('golem',{elite:true});
  G.visuals={enemy:()=>v} as typeof G.visuals;
  try {
    const e=d.spawn({id:'prism_tyrant',x:208,z:210,yaw:Math.PI});
    e.aimPoint(d.aim);
    const geo=v.mesh.geometry, indices=geo.getAttribute('skinIndex');
    const feet=[[] as number[],[] as number[]];
    const at=new Vector3();
    const seen=new Set<number>();
    for(let j=0;j<geo.index!.count;j++){
      const k=geo.index!.getX(j);
      if(seen.has(k))continue;
      seen.add(k);
      at.fromBufferAttribute(geo.getAttribute('position'),k);
      const name=v.bones[indices.getX(k)].name;
      if(at.y<.68 && ['llL','lrL','foot_l','foot_r'].includes(name)) feet[+(at.x>0)].push(k);
    }
    expect(feet.every(a=>a.length>15)).toBe(true);
    const report:Record<string,{min:number,max:number,t:number,frames:number}>={};
    let forks=0;
    G.events.on('fx:telegraph',t=>{if(t.shape==='circle')forks++});
    for(let i=0; i<7*hz && forks<2; i++){
      if(e.atkPh===1 && forks===1)d.walk(e.pose.side!,0);else d.walk(0,0);
      d.frame();
      if(e.atkPh===0 || e.pose.speed>.1) continue;
      const id=String(e.atkPh);
      const r=report[id]??={max:-Infinity,min:Infinity,t:0,frames:0};
      r.frames++;
      v.root.updateMatrixWorld(true);
      for(const parts of feet){
        let gap=Infinity;
        for(const k of parts){
          v.mesh.getVertexPosition(k,at).applyMatrix4(v.mesh.matrixWorld);
          gap=Math.min(gap,at.y-G.terrain.heightAt(at.x,at.z));
        }
        if(gap>r.max){r.max=gap;r.t=G.time.now;}
        r.min=Math.min(gap,r.min);
      }
    }
    if(process.env.MEASURE_FEET)console.log('LIFT',hz,JSON.stringify(report));
    expect(Object.keys(report)).toEqual(['1','2','3']);
    for(const score of Object.values(report)){
      expect(score.max).toBeLessThan(.012);
      expect(score.min).toBeGreaterThan(-.012);
    }
  } finally { G.visuals=old;d.close(); }
});

test.each([30,60,120])('each golem crosses the wash with a planted leg at %i Hz',hz=>{
  const rows=[];
  for(const [x,z,rare,elite] of [[182,128,false,false],[150,216,true,false],[208,210,false,true]] as const){
    const v=makeBrute('golem',{rare,elite});
    const h=(x:number,z:number)=>G.terrain.heightAt(x,z);
    const feet=v.bones.filter(b=>b.name.startsWith('foot_'));
    const a=new Vector3(), step=[new Vector3(),new Vector3()],last=[0,0], lifts=[0,0];
    let gap=0,slide=0,high=0;
    const speed=2.27;
    for(let i=-hz;i<4*hz;i++){
      const t=-speed*i/hz;
      v.root.position.set(x,h(x,z+t),z+t);
      v.pose.speed=speed;
      v.update(1/hz);
      v.root.updateMatrixWorld(true);
      let low=Infinity;
      for(const [j,foot] of feet.entries()){
        a.set(0,-.205,0).applyMatrix4(foot.matrixWorld);
        const d=a.y-h(a.x,a.z);
        if(i>0){
          if(d>.06 && last[j]<=.06)lifts[j]++;
          if(Math.abs(last[j])<.009&&Math.abs(d)<.009)slide=Math.max(slide,step[j].distanceTo(a));
          low=Math.min(low,Math.abs(d));
          high=Math.max(high,d);
        }
        step[j].copy(a);
        last[j]=d;
      }
      if(i>0)gap=Math.max(gap,low);
    }
    v.dispose();
    rows.push({x,gap,slide,high,lifts});
  }
  if(process.env.MEASURE_FEET)console.log('LIFT STRIDE',hz,JSON.stringify(rows));
  for(const r of rows){
    expect(r.gap).toBeLessThan(.025);
    expect(r.slide).toBeLessThan(.012);
    expect(r.high).toBeLessThan(.31);
    expect(Math.min(...r.lifts)).toBeGreaterThan(4);
  }
});
