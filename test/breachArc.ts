// Reconstruct local passes from the controls run. The launch uses the
// posture at takeoff. For the crossing, hold the obstructing pose and
// follow the measured XZ path in plan, integrating the current vertical
// physics, flight, spine and forearm reaction. No navigation prediction.
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { KnuckleRoll } from '../src/boss/knuckleRoll';
import { copyPose,type FullPose } from '../src/boss/uzurPose';
import type { UzurTor } from '../src/boss/uzurTor';
import type { Singer } from '../src/mounts/singer';
import cases from './breach-poses.json';
export const arcs=cases;
type Arc=typeof arcs[number];

export function pose(u:UzurTor,f:Arc['fromPose']){
  const [x,y,z]=f.root,[pitch,yaw,roll]=f.angles;
  u.root.set(x,y,z);u.yaw=yaw;u.pitch=pitch;u.roll=roll;
  copyPose(u.final,f.pose as FullPose);
  const sk=u.skel;
  sk.applyPose(u.final);
  sk.place(x,y,z,yaw,pitch,roll);
  sk.contact('fl',u.contacts[0]);sk.contact('fr',u.contacts[1]);
  u['syncColliders'](1/60);
  G.physics.step();
}

export function launch(u:UzurTor,s:Singer,f:Arc){
  const [x,y,z,yaw]=f.track[0];
  s['placeHead'](x,z,yaw,false);
  s.headPos.set(x,y,z);
  s.mode='riding';
  s.speed=f.speed;
  s['hasDesire']=true;s['desiredYaw']=f.want;
  s['vy']=f.vy;s['ramCd']=0;
  s['depthGoal']=f.dive?'dive':'surface';
  u.limbWeak[0]=true;
  u.limbWeak[1]=f.bone!=='foreR';
  pose(u,f.fromPose);
  const t=s.tuning;
  const height=f.dive?t.diveLaunch:t.rideBreachRiderApex-s.segments[t.riderSeg].radius;
  s['startBreach'](height,true);
  return s['breachKick'];
}

export function arc(u:UzurTor,s:Singer,f:Arc,hz:number){
  u.phase=f.phase;
  const kick=launch(u,s,f);
  const h=s.headPos,feet=new Vector3();
  const n=f.track.length-1,frames=Math.ceil(f.t*hz),dt=f.t/frames;
  pose(u,f.toPose);
  const arm=new KnuckleRoll(true),bearing=u['bearing'];
  bearing.reset();
  const count=u.log.rams;
  const hitPoint=new Vector3();
  let lead=0,gap=Infinity,lostSpeed=0;
  const atSeat=()=>s['backPoint'](s.tuning.riderSeg,feet);
  for(let j=1;j<=frames;j++){
    const k=j*n/frames,i=Math.min(Math.floor(k),n-1);
    const value=(axis:number)=>f.track[i][axis]+(k-i)*(f.track[i+1][axis]-f.track[i][axis]);
    const dx=value(0)-h.x,dz=value(2)-h.z;
    s.heading=Math.atan2(-dx,-dz);
    s.speed=s['targetSpeed']=Math.hypot(dx,dz)/dt;
    s.bank=value(4);
    s['moveHead'](dt);
    s['pushTrail']();
    s['layoutSegments'](dt);
    if(f.bone==='foreR'){
      if(!lead) {
        const speed=s.speed;
        bearing.update(dt,[0,0,0,0]);
        if(u.log.rams>count) {
          if(u.wristContact(1,h,s.segments[0].radius,hitPoint))gap=h.distanceTo(hitPoint)-s.segments[0].radius;
          lostSpeed=speed-s.speed;
          lead=f.t-j*dt;
        }
      }
      if(lead){
        copyPose(u.final,f.toPose.pose as FullPose);
        u.skel.applyPose(u.final);
        u.skel.root.updateMatrixWorld(true);
        arm.solve(u.skel,u.final,atSeat(),-1,dt,bearing.feet[1].recoil>0);
      }
    }
    if(!s['ballistic'])s['depthGoal']='surface';
  }
  if(f.bone==='foreR'){
    u['syncColliders'](dt);
    G.physics.step();
  }
  atSeat();
  const ground=G.terrain.heightAt(feet.x,feet.z);
  feet.y=Math.max(ground+.05,feet.y);
  return {feet,ground,lead,gap,lostSpeed,kick,impacts:u.log.rams-count};
}
