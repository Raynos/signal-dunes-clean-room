import { describe, expect, it } from 'vitest';
import { Group, Vector3 } from 'three';
import { CoreMineral } from '../src/render/coreMineral';
import { growQuartz, QUARTZ_PALETTE } from '../src/render/quartz';
import { SLEEPER_CORES } from '../src/entities/sleeperRig';

describe('Signal quartz',()=>{
  it('starts with closed, consistently wound cuts on all six joints',()=>{
    for(let joint=0;joint<SLEEPER_CORES.length;joint++){
      const {cuts,geometry:g}=growQuartz(joint,SLEEPER_CORES[joint].radius);
      const {position:p,aPiece:id}=g.attributes;
      const edges=cuts.map(()=>new Map<string,number>());
      expect(cuts.length).toBeLessThan(QUARTZ_PALETTE);
      const key=(i:number)=>[p.getX(i),p.getY(i),p.getZ(i)].join('/');
      for(let i=0;i<p.count;i+=3){
        const j=id.getX(i);
        if(j===0)continue;
        const e=edges[j-1];
        for(let k=0;k<3;k++){
          const a=key(i+k),b=key(i+(k+1)%3);
          const step=a<b?1:-1,link=a<b?a+'|'+b:b+'|'+a;
          e.set(link,(e.get(link)??0)+step);
        }
      }
      for(const [j,counts] of edges.entries()){
        expect(counts.size).toBeGreaterThan(0);
        expect([...counts.values()].every(n=>n===0),'joint '+joint+' cut '+j).toBe(true);
      }
    }
  });

  it.each([30,60,120])('breaks from the moving socket and cools independently at %i Hz',hz=>{
    const left=new CoreMineral(SLEEPER_CORES[0],0),bone=new Group();
    const dt=1/hz;
    let t=0;
    bone.add(left.mesh);
    bone.position.set(0,62,0);
    const tick=(frames=1)=>{
      for(let i=0;i<frames;i++){
        bone.position.x+=dt;
        bone.updateMatrixWorld(true);
        left.update(dt,t+=dt,1,1);
      }
    };
    left.open=true;
    tick(hz);
    const tip=left.pieces[2];
    expect(left.glow.x).toBeGreaterThan(.93);
    left.impact(.37);
    tick();
    expect(left.glow.w).toBeGreaterThan(.9);
    expect(left.pieces.filter(p=>p.age>=0).length).toBe(3);
    expect(tip.age).toBe(-1);
    tick(hz/2);
    left.alive=false;
    left.impact(0);
    tick();
    const absolute=()=>{
      const m=tip.pose.clone();
      m.elements[3]=0;
      return tip.cut.centre.clone().applyMatrix4(m).applyMatrix4(left.mesh.matrixWorld);
    };
    const from=absolute();
    // Pull the bone away after release. A world-space fragment should
    // not follow the skinned geometry on the sudden return stroke.
    bone.position.z+=30;
    tick();
    const to=absolute();
    expect(to.z).toBeLessThan(from.z);
    expect(to.distanceTo(from)).toBeLessThan(.82);
    let prev=to;
    for(let i=0;i<hz;i++){
      tick();
      const at=absolute();
      expect(at.distanceTo(prev)).toBeLessThan(1.42);
      prev=at;
    }
    expect(prev.y).toBeLessThan(to.y-3);
    expect(left.glow.y).toBe(0);
    tick(6*hz);
    expect(left.pieces.every(p=>p.age===Infinity)).toBe(true);
    left.reset(true);
    left.impact(.24);
    left.update(dt,t,1,0);
    expect(left.glow.w).toBe(0);
    expect(left.bed.w).toBeCloseTo(1/left.def.radius);
    left.reset(false);
    left.update(dt,t,1,1);
    expect(left.glow.x).toBe(0);
    expect(left.pieces.every(p=>p.age===Infinity)).toBe(true);
    left.reset(true);
    tick();
    expect(left.pieces.every(p=>p.age===-1)).toBe(true);
    expect(left.mesh.getWorldPosition(new Vector3()).distanceTo(new Vector3(...left.def.pos).add(bone.position))).toBeLessThan(.001);
  });
});
