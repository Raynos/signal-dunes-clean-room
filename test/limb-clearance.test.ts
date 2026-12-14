import { beforeAll,afterAll,it,expect } from 'vitest';
import { Quaternion,Scene,Vector3 } from 'three';
import { G } from '../src/core/g';
import { initPhysics } from '../src/core/physics';
import { SleeperRig } from '../src/entities/sleeperRig';
import { UzurTor } from '../src/boss/uzurTor';
import { copyPose,newPose,type FullPose } from '../src/boss/uzurPose';
import { LimbClearance } from '../src/boss/limbClearance';
import poses from './limb-poses.json';
import { KnuckleRoll } from '../src/boss/knuckleRoll';
import { ZONE_HALF } from '../src/world/zone';
import strikes from './knuckle-poses.json';
import vent from './saddle-vent.json';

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

// Frozen instants from actual input pilots. The head at 116.4 s uses
// the midpoint of adjacent recorded poses (the physics step led the
// observer by one frame). All other angles are sampled. Reconstruct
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
  pos.fromArray(s.pos);
  const bone=s.tag.split(' ')[1];
  if(bone==='head')pos.y+=1.6;
  expect(solid(pos,bone)).toBe(bone);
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
  const pass=vent[3];
  const venting={...pass,tag:'vent foreR',pos:pass.p,crest:pass.head};
  for(const s of [...poses,...strikes,venting])for(const axis of ['x','z'] as const)for(const sign of [-1,1]){
    const [pitch,yaw,roll]=s.angles;
    const pose=s.pose as FullPose;
    copyPose(f,pose);
    sk.applyPose(f);
    sk.place(0,0,0,yaw,pitch,roll);
    const offset=new Vector3();
    offset[axis]=sign*(ZONE_HALF-.2-far(axis,sign));
    const translation=offset.clone().sub(new Vector3().fromArray(s.root));
    const pos=new Vector3().fromArray(s.pos).add(translation);
    const arm='bone' in s ? new KnuckleRoll(s.bone.endsWith('R')) : null;
    const crest='crest' in s ? new Vector3().fromArray(s.crest).add(translation) : undefined;
    for(const w of [.25,.5,.75,1]) {
      copyPose(f,pose);
      sk.applyPose(f);
      sk.place(offset.x,offset.y,offset.z,yaw,pitch,roll);
      if(arm) {
        arm.solve(sk,f,pos,-1,.25,!arm.right||s.tag.startsWith('ram'));
      } else {
        lift.weight.fill(w);
        lift.solve(sk,f,pos,crest,0);
      }
      sk.root.updateMatrixWorld(true);
      expect(far(axis,sign),s.tag+' '+axis+' '+sign+' x'+w).toBeLessThan(ZONE_HALF);
    }
  }
},30000);

it.each(strikes)('keeps the knuckle on its mark through $tag',s=>{
  const [x,y,z]=s.root,[pitch,yaw,roll]=s.angles;
  const pos=new Vector3(),v=new Vector3().fromArray(s.vel);
  const right=s.bone.endsWith('R');
  const free=s.tag.startsWith('stagger')||s.tag.startsWith('ram');
  const arm=new KnuckleRoll(right);
  const f=newPose(),sk=u.skel;
  const base=()=>{
    copyPose(f,s.pose as FullPose);
    sk.applyPose(f);
    sk.place(x,y,z,yaw,pitch,roll);
  };
  const step=()=>{
    // Follow the exact transforms sent to the render rig too.
    sk.applyPose(f);
    sk.root.updateMatrixWorld(true);
    u['syncColliders'](1/60);
    G.physics.step();
  };
  base();step();
  expect(solid(pos.fromArray(s.pos),s.bone)).toBe(s.bone);
  const mark=sk.contact(right?'fr':'fl',new Vector3());
  const grip=sk.point('chest',-15,8,-7,new Vector3());
  for(const hz of [30,60,120]){
    arm.reset();
    base();
    arm.plan(sk);
    for(let frame=-hz;frame<=0;frame++){
      base();
      pos.fromArray(s.pos).addScaledVector(v,frame/hz);
      arm.solve(sk,f,pos,s.tag.startsWith('stomp')?-frame/hz:-1,1/hz,free);
    }
    step();
    expect(solid(pos)).toBeUndefined();
    pos.y+=1.6;
    expect(solid(pos)).toBeUndefined();
    if(!free) {
      const k=sk.contact('fr',new Vector3());
      expect(Math.hypot(k.x-mark.x,k.z-mark.z)).toBeLessThan(.001);
      expect(Math.abs(k.y-mark.y)).toBeLessThan(2.25);
    }
    expect(sk.point('chest',-15,8,-7,new Vector3()).distanceTo(grip)).toBeLessThan(.0001);
    for(let i=0;i<hz;i++){
      base();
      arm.solve(sk,f,null,-1,1/hz);
    }
    expect(arm.active).toBe(false);
    expect(f).toEqual(s.pose);
  }
});


// A real approaching wrist at the frame where the shot breaks its
// support. Keep the existing bend while rolling into the walking lift.
it('keeps the wrist moving through break and the next marked wind-up',()=>{
  const s=strikes[1],sk=u.skel,arm=new KnuckleRoll(true);
  const [x,y,z]=s.root,[pitch,yaw,roll]=s.angles;
  const pos=new Vector3().fromArray(s.pos);
  const f=newPose();
  const old=new Vector3(),now=new Vector3();
  for(let i=0;i<150;i++){
    copyPose(f,s.pose as FullPose);
    sk.applyPose(f);
    sk.place(x,y,z,yaw,pitch,roll);
    if(!i)arm.plan(sk);
    arm.solve(sk,f,pos,i<72?-1:(186-i)/60,1/60,i>=36&&i<72);
    sk.point('handR',0,0,0,now);
    if(i===36||i===72)expect(arm.shift.length()).toBeGreaterThan(1);
    if(i>0)expect(now.distanceTo(old)).toBeLessThan(2);
    old.copy(now);
  }
});

// At +153.279 through +153.408 the forearm was fully lifted, but the
// rock silhouette still enclosed the rider for five consecutive frames.
it('clears the lens and both boots when the mountain vents over a rider',()=>{
  const sk=u.skel,f=newPose(),lift=new LimbClearance();
  const p=new Vector3(),head=new Vector3(),eye=new Vector3();
  const dir=new Vector3(),lens=new Vector3();
  let overlap=0,boot=0;
  const sync=()=>{
    sk.root.updateMatrixWorld(true);
    u['syncColliders'](1/60);
    G.physics.step();
  };
  for (const v of vent) {
    const [pitch,yaw,roll]=v.angles;
    const set=(original=true)=>{
      copyPose(f,v.pose as FullPose);
      // The observer saw the finished pose. At full weight the solver
      // replaces both pitches. Start the additive roll at its rest angle.
      if(!original)f.armR[2]=.12;
      sk.applyPose(f);
      sk.place(...v.root as [number,number,number],yaw,pitch,roll);
    };
    set();sync();
    p.fromArray(v.p);head.fromArray(v.head);
    eye.copy(p);eye.y+=1.63;
    dir.set(0,0,-1).applyQuaternion(new Quaternion().fromArray(v.q));
    lens.copy(eye);lens.x+=dir.x*.1;lens.z+=dir.z*.1;
    if(solid(eye,'foreR'))overlap++;
    if(solid(p,'foreR'))boot++;
    const chest=sk.bones.chest.matrixWorld.clone();
    for (const hz of [30,60,120]){
      set(false);
      lift.reset();
      lift.weight[1]=1;
      lift.solve(sk,f,p,head,1/hz);
      sync();
      expect(sk.bones.chest.matrixWorld.equals(chest)).toBe(true);
      expect(solid(p),'boot at '+v.frame).toBeUndefined();
      expect(solid(eye),'eye at '+v.frame).toBeUndefined();
      expect(solid(lens),'lens at '+v.frame).toBeUndefined();
      const closest=G.physics.projectPoint(lens,true,undefined,undefined,undefined,undefined,c=>u['plateOf'].has(c.handle))!;
      expect(lens.distanceTo(new Vector3().copy(closest.point))).toBeGreaterThan(.4);
    }
  }
  expect(overlap).toBe(5);
  expect(boot).toBe(2);
});
