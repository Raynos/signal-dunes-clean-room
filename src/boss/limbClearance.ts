// Behind the Singer's head the saddle follows the same line a little
// later. A fallen forearm can still close on the rider during that gap.
// Recoil from the crest as it passes and set that limb down behind it.
// The shoulder and pelvis stay put, keeping the chest and grips steady.
import { Vector3 } from 'three';
import { ZONE_HALF } from '../world/zone';
import { clamp,clamp01,smoothstep } from '../core/math';
import { type BossSkeleton } from './skeleton';
import { type FullPose } from './uzurPose';

const chains=[
  ['armL','foreL','handL'],['armR','foreR','handR'],
  ['thighL','shinL','footL'],['thighR','shinR','footR'],
] as const;
const crest=new Vector3(),nearest=new Vector3(),line=new Vector3(),dist=new Vector3(),a=new Vector3(),b=new Vector3();
function distanceToSegment(p:Vector3) {
  line.subVectors(b,a);
  const t=clamp01(dist.subVectors(p,a).dot(line)/Math.max(line.lengthSq(),1e-4));
  return nearest.copy(a).lerp(b,t).distanceTo(p);
}

function span(p:Vector3) { return Math.max(Math.abs(p.x),Math.abs(p.z)); }

// Include the outboard fins of the sole. At the very edge of the zone
// a full lift can arc farther than the braced pose. Preview only the
// affected branch. Keep its motion within the remaining space.
function extent(sk:BossSkeleton,i:number){
  const [,lower,end]=chains[i];
  let far=span(sk.point(lower,0,0,0,a));
  far=Math.max(far,span(sk.point(end,0,0,0,a)));
  return Math.max(far,span(sk.point(end,0,i<2?-13.75:-3,i<2?-5:-10,a)));
}

function lift(sk:BossSkeleton,f:FullPose,i:number,k:number){
  const [upper,lower]=chains[i];
  const p=f[upper][0],q=f[lower][0];
  // A ram folds the chest another twelve metres. Open the elbow to
  // the outside here, or a breaching rider strikes the shoulder itself.
  const fold=1-smoothstep(39,51,f.hipY);
  const dp=(i<2?2.26+fold*.51-p:.53)*k,dq=(i<2?1.4-fold*.45-q:-.87)*k;
  const roll=f[upper][2],dr=i<2?fold*k*(i===0?-.4:.4):0;
  const limit=Math.max(extent(sk,i),ZONE_HALF-(i<2?21:28));
  const u=sk.bones[upper],l=sk.bones[lower];
  let step=1,lo=0,hi=1;
  for(let j=0;j<7;j++){
    u.rotation.x=p+dp*step;
    l.rotation.x=q+dq*step;
    u.rotation.z=roll+dr*step;
    u.updateMatrixWorld(true);
    if(extent(sk,i)<=limit){
      lo=step;
      if(lo===1)break;
    } else hi=step;
    step=(lo+hi)*.5;
  }
  f[upper][0]=p+dp*lo;
  f[lower][0]=q+dq*lo;
  f[upper][2]=roll+dr*lo;
}

export class LimbClearance {
  readonly weight=[0,0,0,0];
  active=false;
  private chin=0;
  reset(){
    this.weight.fill(0);
    this.chin=0;
    this.active=false;
  }

  /** After the unmodified pose has advanced the root and borne its
   * weight. Test that pose each frame so a lift can't cancel itself. */
  solve(sk:BossSkeleton,f:FullPose,rider:Vector3|null,head:Vector3|undefined,dt:number,limbs=15){
    if(head){crest.copy(head);crest.y+=4.5;}
    this.active=false;
    for(let i=0;i<4;i++){
      const [upper,lower,end]=chains[i],front=i<2;
      let target=0;
      if(rider && head && (limbs&(1<<i))){
        sk.point(upper,0,0,0,a);
        sk.point(lower,0,0,0,b);
        let d=Math.min(distanceToSegment(rider),distanceToSegment(crest));
        a.copy(b);
        sk.point(end,0,0,0,b);
        d=Math.min(d,distanceToSegment(rider),distanceToSegment(crest));
        a.copy(b);
        sk.point(end,0,front?-13.75:-3,front?-5:-10,b);
        d=Math.min(d,distanceToSegment(rider),distanceToSegment(crest));
        target=1-smoothstep(16,33,d);
      }
      this.weight[i]+=clamp(target-this.weight[i],-dt,1.55*dt);
      if(!this.weight[i])continue;
      const k=smoothstep(0,1,this.weight[i]);
      this.active=true;
      lift(sk,f,i,k);
    }
    let look=0;
    if(rider && head && limbs===15 && f.hipY<46) {
      sk.point('head',0,18,-12,a);
      look=(1-smoothstep(18,40,Math.min(a.distanceTo(rider),a.distanceTo(crest))))
        *smoothstep(41,55,ZONE_HALF-span(a));
    }
    this.chin+=clamp(look-this.chin,-dt,1.45*dt);
    if(this.chin>0){
      f.head[0]+=.24*this.chin*(1-smoothstep(39,46,f.hipY));
      this.active=true;
    }
    if(this.active)sk.applyPose(f);
  }
}
