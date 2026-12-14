// The head can dive while the previous bend of the spine is still cresting.
// Swing the view over the back without changing the bearing used to steer.
import { Matrix4, Vector3, type PerspectiveCamera } from 'three';
import type { Singer } from '../mounts/singer';
import { singerComb, singerFooting, singerFrame, topOfSection } from '../mounts/singerFrame';
import { clamp, damp, smoothstep } from '../core/math';

const pose=new Matrix4(),point=new Vector3(),future=new Vector3();
export class SingerView {
  private clearance=-1.5;
  private release=0;
  private comb?:ReturnType<typeof singerComb>;
  private sx=0;
  private sz=1;
  private arm=0;

  reset(){
    this.release=0;
    this.clearance=-1.5;
  }

  // Project a section into the plane of the arm. The upper tangent
  // gives the minimum safe elevation of the ray to the rider's trunk.
  private angle(p:Vector3,feet:Vector3,radius:number,extraReach=0) {
    return topOfSection(p.x-feet.x,p.y-feet.y-1.3,p.z-feet.z,this.sx,this.sz,radius,this.arm+extraReach);
  }

  pitch(p:number,yaw:number,feet:Vector3,s:Singer|undefined,reach:number,dt:number,crossing?:Vector3) {
    // The passing flank can already fill the boom while the courier
    // is on foot, before the first hook. Preserve her steering bearing.
    if(s?.hasPlayer || s?.mode==='called' || s?.mode==='boss' || crossing)this.release=.72;
    else this.release=Math.max(0,this.release-dt);
    const neck=s?.segments;
    if(!s||!neck?.length||!s.tuning){this.clearance=-1.5;return p;}
    if(!this.release){
      this.clearance=Math.max(-1.5,this.clearance-dt*2.9);
      return Math.min(p,-this.clearance);
    }
    this.sx=Math.sin(yaw);
    this.sz=Math.cos(yaw);
    this.arm=reach+2;
    const comb=this.comb??=singerComb(s);
    const seat=s.tuning.riderSeg;
    const anticipate=s.riding||!!crossing;
    // A descending rider can clear the fins before the boom does. Ease
    // over the far side using the endpoint of the actual moving rope.
    const lead=crossing ? crossing.distanceTo(feet)*.032 : .24;
    if(crossing)future.copy(crossing);
    else if(s.riding)singerFooting(neck[seat-1],s.bank,future);
    let clearance=-1.5,forecast=-1.5;
    for(let i=0;i<neck.length;i++){
      const seg=neck[i];
      if(seg.pos.distanceToSquared(feet)>(reach+16)**2)continue;
      const radius=seg.radius*1.075+.1;
      clearance=Math.max(clearance,this.angle(seg.pos,feet,radius));
      // The next scale will pass under the saddle within a fraction
      // of a second. Start easing into the slope before it arrives.
      if(anticipate)forecast=Math.max(forecast,this.angle(seg.pos,future,radius+(crossing ? .61 : 0))-lead);
      const roll=s.bank*Math.max(0,1-Math.max(i-seat,0)/(neck.length*.61));
      singerFrame(seg,roll,pose);
      for(const p of comb[i]){
        point.copy(p).applyMatrix4(pose);
        clearance=Math.max(clearance,this.angle(point,feet,.84));
        if(crossing)forecast=Math.max(forecast,this.angle(point,future,1.08)-lead);
        // A tip can enter the far end or graze the side of the boom in
        // one frame. Let the camera approach its tangent a little early.
        else if(s.riding)forecast=Math.max(forecast,this.angle(point,feet,.96,.8)-.02);
      }
    }
    // Keep the slope independent of manual pitch, including the handoff
    // to a leap. A player looking down cannot flip the camera upside down.
    // Limit anticipation only. The present frame still has to clear.
    if(anticipate)forecast=Math.min(forecast,Math.max(-p,this.clearance)+2.18*dt);
    const target=clamp(Math.max(clearance,forecast),-1.5,1.445);
    this.clearance=Math.max(target,damp(this.clearance,target,3.1,dt));
    return Math.min(p,-this.clearance);
  }
}

const direction=new Vector3(),to=new Vector3();

/**
 * The head and the tail can close over the rider during a breach. Test
 * the plates and both rows of fins in the actual first-person lens. All
 * layers of the ridden skin fade together to avoid exposing the inside
 * of the body. Leave the world, rider's hands and aim origin untouched.
 */
export class SaddleSight {
  private comb?:ReturnType<typeof singerComb>;
  private hold=0;
  private blend=0;

  private blocks(s:Singer,cam:PerspectiveCamera) {
    const comb=this.comb??=singerComb(s),eye=cam.position,seat=s.tuning.riderSeg;
    cam.getWorldDirection(direction);
    const hit=(p:Vector3,r:number)=>{
      to.subVectors(p,eye);
      const t=to.dot(direction);
      if(t<=0 || t>37)return false;
      return to.lengthSq()-t*t<(r+.09*t)**2;
    };
    for(let i=0;i<s.segments.length;i++){
      const seg=s.segments[i];
      if(seg.pos.distanceToSquared(eye)>43**2)continue;
      if(hit(seg.pos,seg.radius*1.055))return true;
      const roll=s.bank*Math.max(0,1-Math.max(i-seat,0)/(s.segments.length*.61));
      singerFrame(seg,roll,pose);
      for(const p of comb[i])if(hit(point.copy(p).applyMatrix4(pose),.72))return true;
    }
    return false;
  }

  update(s:Singer,cam:PerspectiveCamera,fp:number,dt:number) {
    if(fp<=.47){this.hold=this.blend=0;return 0;}
    if(s.riding && this.blocks(s,cam))this.hold=.22;
    else this.hold=s.riding?Math.max(0,this.hold-dt):0;
    // Brief gaps between two plates should not cause a flicker.
    this.blend=clamp(this.blend+dt*(this.hold?11:-6),0,1);
    return smoothstep(.47,.93,fp)*smoothstep(0,1,this.blend);
  }
}
