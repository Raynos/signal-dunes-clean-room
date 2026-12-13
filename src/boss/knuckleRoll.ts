// A passing crest at the edge of a descending wrist cannot drag a
// committed impact across the ground. Roll the mass of the forearm
// away instead. Keep the length of each link and the marked X/Z.
import { Quaternion,Vector3,type Group } from 'three';
import { clamp01,smoothstep } from '../core/math';
import { ZONE_HALF } from '../world/zone';
import type { BossSkeleton } from './skeleton';
import { LIFTS,addPose,type FullPose } from './uzurPose';

const q=new Quaternion(),parent=new Quaternion(),world=new Quaternion();
const a=new Vector3(),b=new Vector3(),target=new Vector3(),wrist=new Vector3(),end=new Vector3();
function turn(bone:Group,rotation:Quaternion) {
  bone.parent!.getWorldQuaternion(parent);
  world.copy(parent).invert().multiply(rotation).multiply(parent);
  bone.quaternion.premultiply(world);
  bone.updateMatrixWorld(true);
}

class Reach {
  readonly shoulder=new Vector3();
  readonly wrist=new Vector3();
  readonly knuckle=new Vector3();
  read(sk:BossSkeleton,right:boolean){
    sk.point(right?'armR':'armL',0,0,0,this.shoulder);
    sk.point(right?'handR':'handL',0,0,0,this.wrist);
    sk.contact(right?'fr':'fl',this.knuckle);
  }
  steer(rider:Vector3){
    this.at(rider.y+.97);
    target.sub(rider);
    const distance=target.length();
    const weight=1-smoothstep(15.5,26,distance);
    const d=Math.max(.1,Math.hypot(target.x,target.z));
    target.setY(0).multiplyScalar(12*weight/d);
    return distance;
  }
  private at(y:number) {
    const {shoulder:s,wrist:w,knuckle:k}=this;
    return y>w.y
      ?target.copy(w).lerp(s,clamp01((y-w.y)/Math.max(.1,s.y-w.y)))
      :target.copy(k).lerp(w,clamp01((y-k.y)/Math.max(.1,w.y-k.y)));
  }
}
const segment=new Reach();

export class KnuckleRoll {
  private readonly atImpact=new Reach();
  readonly shift=new Vector3();

  private weight=0;
  constructor(readonly right:boolean) {}
  get active(){return this.weight>0 || this.shift.lengthSq()>.0001;}
  reset(){
    this.weight=0;
    this.shift.set(0,0,0);
  }

  plan(sk:BossSkeleton) {
    this.atImpact.read(sk,this.right);
  }

  solve(sk:BossSkeleton,f:FullPose,rider:Vector3|null,countdown:number,dt:number,free=false){
    const arm=this.right?'armR':'armL',hand=this.right?'handR':'handL';
    segment.read(sk,this.right);
    const {shoulder:s,wrist:w,knuckle:k}=segment;
    const far=Math.max(Math.abs(w.x),Math.abs(w.z),Math.abs(k.x),Math.abs(k.z));
    let wanted=0;
    if(rider){
      const preview=countdown>=0 && countdown<.82?this.atImpact:segment;
      const d=preview.steer(rider);
      if(free)wanted=1-smoothstep(18,31,d);
    }else target.set(0,0,0);
    this.weight+=Math.max(-dt*1.5,Math.min(dt*1.8,wanted-this.weight));
    // A broken arm without a committed blow can lift with the stride.
    // Recompute the wrist line from that reach. Keep the existing roll
    // through the handoff so a break cannot snap it back onto the rider.
    if(this.weight>0){
      const room=smoothstep(47,67,ZONE_HALF-far);
      addPose(f,LIFTS[Number(this.right)],this.weight*.87*room);
      sk.applyPose(f);
      sk.root.updateMatrixWorld(true);
      segment.read(sk,this.right);
      if(rider)segment.steer(rider);
    }
    this.shift.add(a.subVectors(target,this.shift).clampLength(0,dt*28));
    if(this.shift.lengthSq()<.0001)return;
    const reach=s.distanceToSquared(w),length=w.distanceToSquared(k);
    const strength=smoothstep(8,26,s.y-w.y)*smoothstep(7,16,w.y-k.y)
      *smoothstep(28,43,ZONE_HALF-far);
    if(!strength)return;
    // For a given sideways movement, solve both heights by the two
    // fixed radii. Stop before the curl can lift the fist off its mark.
    // In the vertical plane of the shift the two links trace two
    // semicircles. Their deepest combined reach is where their slopes
    // cancel. Stop on the near side of this point when it would sink
    // too far. Otherwise an apparently valid far arc causes a jump.
    const step=this.shift.length();
    const dx=this.shift.x/step,dz=this.shift.z/step;
    const ps=(s.x-w.x)*dx+(s.z-w.z)*dz,pk=(k.x-w.x)*dx+(k.z-w.z)*dz;
    const rs=Math.hypot(ps,s.y-w.y),rk=Math.hypot(pk,w.y-k.y);
    const low=Math.max(0,Math.min(step*strength,(rk*ps+rs*pk)/(rs+rk)));
    const fall=s.y-k.y-Math.sqrt(Math.max(0,rs*rs-(ps-low)**2))-Math.sqrt(Math.max(0,rk*rk-(pk-low)**2));
    const cap=low/step+(strength-low/step)*smoothstep(-2.24,-1.87,fall);
    let lo=0,hi=cap,t=hi;
    for(let j=0;j<8;j++){
      const x=w.x+t*this.shift.x,z=w.z+t*this.shift.z;
      const h=reach-(x-s.x)**2-(z-s.z)**2;
      const d=length-(x-k.x)**2-(z-k.z)**2;
      const y=s.y-Math.sqrt(Math.max(0,h)),toe=y-Math.sqrt(Math.max(0,d));
      if(h>64 && d>49 && Math.abs(toe-k.y)<2.24){
        wrist.set(x,y,z);
        end.set(k.x,toe,k.z);
        lo=t;
        if(t===cap)break;
      }else hi=t;
      t=(lo+hi)*.5;
    }
    if(!lo)return;
    q.setFromUnitVectors(a.subVectors(w,s).normalize(),b.subVectors(wrist,s).normalize());
    turn(sk.bones[arm],q);
    a.subVectors(k,w).normalize().applyQuaternion(q);
    q.setFromUnitVectors(a,b.subVectors(end,wrist).normalize());
    turn(sk.bones[hand],q);
    const rp=sk.bones[arm].rotation,rh=sk.bones[hand].rotation;
    f[arm][0]=rp.x;f[arm][1]=rp.y;f[arm][2]=rp.z;
    f[hand][0]=rh.x;f[hand][1]=rh.y;f[hand][2]=rh.z;
  }
}
