import { beforeAll,afterAll,it,expect } from 'vitest';
import { Scene,Vector3 } from 'three';
import { G } from '../src/core/g';
import { initPhysics } from '../src/core/physics';
import { SleeperRig } from '../src/entities/sleeperRig';
import { UzurTor } from '../src/boss/uzurTor';
import { copyPose,newPose,type FullPose } from '../src/boss/uzurPose';
import { LimbClearance } from '../src/boss/limbClearance';
import poses from './limb-poses.json';

let u:UzurTor;
beforeAll(async()=>{
  G.scene=new Scene();
  await initPhysics();
  G.sleeperRig=new SleeperRig();
  u=G.uzur=new UzurTor();
  u.state='fight';u.phase=2;
  u['buildColliders']();
},30000);
afterAll(()=>{
  u.dispose();
  G.physics.free();
});

const solid=(p:Vector3,bone?:string)=>u['plates'].find(k=>(!bone||bone===k.bone)&&k.cols.some(c=>c.isEnabled()&&c.containsPoint(p)))?.bone;

// Frozen instants at actual contacts in two input pilots. Reconstruct
// the lines on their tangents and present a crossing at the recorded
// height and pose. Baseline must penetrate the exact solid first.
it.each(poses)('clears $tag while supporting the same moving chest',s=>{
  const [x,y,z]=s.root,[pitch,yaw,roll]=s.angles;
  const pos=new Vector3(),crest=new Vector3(),v=new Vector3().fromArray(s.vel);
  const pose=s.pose as FullPose;
  const f=newPose(),sk=u.skel;
  const lift=new LimbClearance();
  const apply=()=>{
    sk.applyPose(f);
    sk.place(x,y,z,yaw,pitch,roll);
  };
  const step=(dt:number)=>{
    sk.root.updateMatrixWorld(true);
    u['syncColliders'](dt);
    G.physics.step();
  };
  copyPose(f,pose);
  apply();step(1/60);
  expect(solid(pos.fromArray(s.pos),s.tag.split(' ')[1])).toBe(s.tag.split(' ')[1]);
  const chest=sk.bones.chest.matrixWorld.clone();
  for(const hz of [30,60,120]){
    lift.reset();
    for(let frame=-hz;frame<=0;frame++){
      copyPose(f,pose);
      apply();
      pos.fromArray(s.pos).addScaledVector(v,frame/hz);
      crest.fromArray(s.crest).addScaledVector(v,frame/hz);
      lift.solve(sk,f,pos,crest,1/hz);
    }
    step(1/hz);
    expect(sk.bones.chest.matrixWorld.equals(chest)).toBe(true);
    expect(solid(pos)).toBeUndefined();
    pos.y+=1.6;
    expect(solid(pos)).toBeUndefined();
    for(let j=0;j<hz+1;j++){
      copyPose(f,pose);apply();
      lift.solve(sk,f,null,undefined,1/hz);
    }
    expect(lift.active).toBe(false);
    expect(f).toEqual(pose);
  }
});

// Slide each whole encounter until stone nearly touches each world
// boundary. Include individual outboard vertices, not capsule centres.
it('keeps the lifting rock inside the zone on either flank',()=>{
  const lift=new LimbClearance(),sk=u.skel;
  const f=newPose();
  const rocks=u['plates'].map(pl=>({bone:pl.bone,sets:G.sleeperRig!.rockPoints(pl.bone)}));
  const point=new Vector3();
  function far(axis:'x'|'z',sign:number){
    let d=-Infinity;
    for(const {bone,sets} of rocks) {
      const m=sk.bones[bone].matrixWorld;
      for(const pts of sets)for(let k=0;k<pts.length;k+=3) {
        d=Math.max(d,sign*point.fromArray(pts,k).applyMatrix4(m)[axis]);
      }
    }
    return d;
  }
  for(const s of poses)for(const axis of ['x','z'] as const)for(const sign of [-1,1]){
    const [pitch,yaw,roll]=s.angles;
    const pose=s.pose as FullPose;
    copyPose(f,pose);
    sk.applyPose(f);
    sk.place(0,0,0,yaw,pitch,roll);
    const offset=new Vector3();
    offset[axis]=sign*(249.8-far(axis,sign));
    const translation=offset.clone().sub(new Vector3().fromArray(s.root));
    const pos=new Vector3().fromArray(s.pos).add(translation);
    const crest=new Vector3().fromArray(s.crest).add(translation);
    for(const w of [.25,.5,.75,1]) {
      copyPose(f,pose);
      sk.applyPose(f);
      sk.place(offset.x,offset.y,offset.z,yaw,pitch,roll);
      lift.weight.fill(w);
      lift.solve(sk,f,pos,crest,0);
      sk.root.updateMatrixWorld(true);
      expect(far(axis,sign),s.tag+' '+axis+' '+sign+' x'+w).toBeLessThan(250);
    }
  }
},30000);
