import { angleDelta, clamp, clamp01, lerp, smoothstep } from '../core/math';
import type { TerrainData } from '../world/height';
import type { Camel } from './camel';

// Fore left, fore right, hind left, hind right. Walk in four beats, pace
// in lateral pairs, gather the hind legs and reach with the leading fore.
const WALK = [.21,.71,0,.5];
const PACE = [.045,.545,0,.5];
const RUN = [.33,.452,0,.107];
const cycle = (n:number) => n-Math.floor(n);
const sole = () => ({
  // In the mount’s yaw frame, with no pitch or bank. Metres, not model units.
  x:0, y:0, z:0, pitch:0, roll:0, yaw:0, lift:0,
  wx:0, wy:0, wz:0, heading:0,
  fromX:0, fromZ:0, phase:0, contact:false, landed:false, release:.58,
  settle:0, fromLift:0, atRest:false,
});

type Mount = Pick<Camel,'pos'|'yaw'|'yawRate'|'moveYaw'|'speed'|'external'>;
type Ground = Pick<TerrainData,'heightAt'>;
type Lengths = {strideWalk:number;strideTrot:number;strideGallop:number};

/** Simulation owns four persistent points on the terrain. A leg keeps the
 * same point from touchdown to release even if the rider steers. */
export class Hoofbeats {
  readonly pads = [sole(),sole(),sole(),sole()];
  phase = 0;
  run = 0;
  private ready = false;
  private driving = false;
  private previousX = 0;
  private previousZ = 0;

  reset() {this.ready=false;this.driving=false;}

  advance(dt:number, c:Mount, terrain:Ground, size:number, stride:Lengths) {
    const {x,y,z}=c.pos, yaw=c.yaw;
    const cy=Math.cos(yaw), sy=Math.sin(yaw);
    const speed=Math.abs(c.speed);
    const length=(a:number,b:number,d:number)=>lerp(lerp(a,b,pace),d,run);
    const pace=smoothstep(2.45,5.45,speed), run=smoothstep(7.5,10.5,speed);
    this.run=run;
    const moving=clamp01(speed/.85);
    const turn=Math.min(2.8,Math.abs(c.yawRate));
    const rate=Math.max(speed/length(stride.strideWalk,stride.strideTrot,stride.strideGallop),turn*.62);
    const driving=rate>.042;
    const reset=!this.ready || (x-this.previousX)**2+(z-this.previousZ)**2>2.25;
    this.previousX=x;
    this.previousZ=z;
    const stopping=this.driving && !driving && !reset;
    const delta=dt*(driving ? Math.max(rate,.58) : 0);
    this.phase=cycle(this.phase+delta);
    const duty=length(.578,.362,.220);
    const reach=Math.min(.52*size, .5*speed*duty/Math.max(.58,rate));
    const drift=c.external?0:angleDelta(yaw,c.moveYaw);
    const dx=-Math.sin(drift)*Math.sign(c.speed),dz=-Math.cos(drift)*Math.sign(c.speed);
    // Each hip has a different velocity during a turn.
    const arc=clamp(c.yawRate*duty*.46/Math.max(rate,.58),-.49,.49);
    const ca=Math.cos(arc),sa=Math.sin(arc);
    const swing=length(.172,.231,.35);
    let settleSlot=0;
    for(let i=0;i<4;i++){
      const p=this.pads[i], front=i<2;
      const side=i%2?1:-1;
      const restX=side*(front?.185:.19)*size, restZ=(front?-.55:.62)*size;
      const offset=length(WALK[i],PACE[i],RUN[i]);
      const phase=cycle(this.phase-offset);
      const prev=p.phase;
      // Move each foot's timing toward the new pattern over several steps.
      // A rapid change of gait must never run a contact backwards.
      const correction=cycle(phase-prev-delta+.5)-.5;
      p.phase=reset?phase:cycle(prev+delta+clamp(correction,-.38*delta,.38*delta));
      const landing=driving && p.phase<prev && !reset && !p.contact;
      let stance=p.phase<duty;
      p.landed=landing;
      const stepBack=landing?p.phase*speed/Math.max(.58,rate):0;
      const landX=restX*ca+restZ*sa+dx*(reach-stepBack);
      const landZ=restZ*ca-restX*sa+dz*(reach-stepBack);
      const localX=cy*(p.wx-x)-sy*(p.wz-z), localZ=sy*(p.wx-x)+cy*(p.wz-z);
      let px=restX, pz=restZ;
      let rise=0;
      if(driving) {
        p.atRest=false;
        // Once a foot lifts it cannot land again just because the length
        // of the stance grows during a downshift. Let it finish the arc.
        if(!reset && !landing && this.driving) {
          const beyond=Math.hypot(localX-restX,localZ-restZ)>.576*size;
          stance=p.contact && !beyond && (stance || (speed<.8 && turn<.32));
        }
        if (landing) {
          px=landX;
          pz=landZ;
          p.heading=yaw+arc;
        } else if(reset) {
          const at=stance?1-2*p.phase/duty:0;
          px=restX+dx*reach*at;
          pz=restZ+dz*reach*at;
          p.heading=yaw;
          p.fromX=restX-dx*reach;
          p.fromZ=restZ-dz*reach;
          p.release=duty;
        } else if(stance) {
          px=localX;
          pz=localZ;
        } else {
          if(p.contact || !this.driving) {
            p.fromX=clamp(localX,restX-.45,restX+.45);
            p.fromZ=clamp(localZ,restZ-.605,restZ+.605);
            p.release=Math.min(duty,prev);
          }
          const u=clamp01((p.phase-p.release)/(1-p.release));
          const t=smoothstep(0,1,u);
          const arcHeight=Math.sin(Math.PI*u);
          rise=arcHeight*arcHeight;
          px=lerp(p.fromX,landX,t)+side*.046*rise;
          pz=lerp(p.fromZ,landZ,t)+(front?.073:-.036)*rise;
          p.heading=yaw+arc*t;
        }
      } else if(!reset && (stopping || !p.atRest)) {
        if(stopping){
          const offset=Math.hypot(localX-restX,localZ-restZ);
          p.fromX=localX;
          p.fromZ=localZ;
          p.fromLift=p.lift;
          // Keep a stable tripod while gathering each straggling leg.
          // An airborne toe finishes first. A foot already under its own
          // shoulder keeps its mark rather than making a token movement.
          p.atRest=p.contact && offset<.108;
          p.settle=p.contact && !p.atRest?-.163-.184*settleSlot++:0;
        }
        px=localX;
        pz=localZ;
        if(!p.atRest){
          p.settle+=dt;
          const t=clamp01(p.settle/(p.fromLift>.002?.15:.174)),k=smoothstep(0,1,t);
          px=lerp(p.fromX,restX,k);
          pz=lerp(p.fromZ,restZ,k);
          rise=p.fromLift*(1-k)+(p.fromLift>.002?.095:.52)*Math.sin(Math.PI*t);
          p.heading=yaw+angleDelta(yaw,p.heading)*(1-k);
          p.atRest=t>=1;
          p.landed=p.atRest;
        }
        stance=rise<.0001;
      } else {
        p.atRest=true;
        stance=true;
        p.heading=yaw;
        if(!reset) {px=localX; pz=localZ;}
      }
      // A planted toe can only trail so far during a skid, reverse or sudden
      // blocked turn. Drag it toward the hip once the leg runs out of reach.
      const span=Math.hypot(px-restX,pz-restZ);
      if(span>.64*size) {
        const k=.64*size/span;
        px=lerp(restX,px,k);
        pz=lerp(restZ,pz,k);
      }
      p.contact=stance;
      p.x=px;
      p.z=pz;
      p.wx=x+cy*px+sy*pz;
      p.wz=z-sy*px+cy*pz;
      p.wy=terrain.heightAt(p.wx,p.wz);
      p.yaw=angleDelta(yaw,p.heading);
      p.lift=rise;
      p.y=clamp(p.wy-y,-.96,.96)+rise*swing*size*Math.max(.54,moving);
      if(reset || landing || (!p.contact && p.phase>.75)) {
        const ax=.109*Math.cos(p.heading),az=-.109*Math.sin(p.heading);
        const h=(u:number,v:number)=>terrain.heightAt(p.wx+u,p.wz+v);
        p.pitch=clamp(Math.atan((h(az,-ax)-h(-az,ax))/.218),-.8,.8);
        p.roll=clamp(Math.atan((h(ax,az)-h(-ax,-az))/.218),-.65,.65);
      }
    }
    this.ready=true;
    this.driving=driving;
  }
}
