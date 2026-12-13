// The four failed joints still bear weight, in pairs. During a forearm shuffle
// the opposite forearm stays down while the hind foot takes up the slack.
// A shared distance drives the root and both halves of each two-link chain.
import { clamp } from '../core/math';
import { DIM } from '../entities/sleeperRig';
import { smooth, type FullPose } from './uzurPose';

const STEP = 7.2;
const SWING = 0.235;
const TURN = [0,0.5,0.75,0.25]; // front left, back right, front right, back left

export class BrokenStride {
  distance=0;
  private start=0;
  private pressure=0;
  sign=1;
  readonly lifted=[0,0,0,0];

  reset() {
    this.sign=1;
    this.start=this.pressure=this.distance=0;
    this.lifted.fill(0);
  }

  advance(dt:number, pace:number) {
    this.pressure += (pace-this.pressure)*(1-Math.exp(-4*dt));
    const stride=this.pressure*dt;
    this.distance+=this.sign*stride;
    this.start=Math.min(1,this.start+dt*0.72);
    return this.sign*stride;
  }

  apply(p:FullPose, gains:number[],weight:number) {
    const k=smooth(this.start)*weight;
    const rhythm=this.distance/STEP;
    p.hipY+=k*(0.38*Math.cos(rhythm*4*Math.PI)-0.2);
    // A beam pans from the neck. Rolling the entire chest through a quarter
    // turn upends the face one has just been invited to climb.
    const turn=p.spine[1]+p.chest[1];
    p.spine[1]*=0.05;
    p.chest[1]*=0.07;
    p.head[1]+=turn*0.91;
    p.chest[2]+=k*0.018*Math.sin(rhythm*Math.PI*2);
    const forward=p.pelvis[0]+p.spine[0]+p.chest[0];
    for(let i=0;i<4;i++){
      const u=((rhythm-TURN[i])%1+1)%1;
      const swing=Math.min(u/SWING,1);
      const high=Math.sin(Math.PI*swing);
      gains[i]=this.lifted[i]=k*high*high;
      const drag=k*STEP*(u-smooth(swing)+(1-SWING)*0.5);
      const arm=i<2;
      const a=arm?(i===0?p.armL:p.armR):(i===2?p.thighL:p.thighR);
      const b=arm?(i===0?p.foreL:p.foreR):(i===2?p.shinL:p.shinR);
      const end=arm?(i===0?p.handL:p.handR):(i===2?p.footL:p.footR);
      const base=arm?forward:p.pelvis[0];
      const A=base+a[0],B=A+b[0];
      const l=(arm?DIM.upperArm:DIM.thigh)*Math.cos(a[2]);
      const m=(arm?DIM.forearm:DIM.shin)*Math.cos(b[2]);
      const v=l*Math.cos(A)+m*Math.cos(B)-(arm?3.85:2.72)*gains[i];
      const z=l*Math.sin(A)+m*Math.sin(B)-drag;
      const elbow=(arm?1:-1)*Math.acos(clamp((v*v+z*z-l*l-m*m)/(2*l*m),-1,1));
      const hip=Math.atan2(z,v)-Math.atan2(m*Math.sin(elbow),l+m*Math.cos(elbow));
      a[0]=hip-base;
      b[0]=elbow;
      end[0]+=B-hip-elbow;
    }
  }
}
