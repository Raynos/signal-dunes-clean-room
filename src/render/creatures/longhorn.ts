import { Quaternion, Vector3 } from 'three';
import { G } from '../../core/g';
import { Geo, R, type RigDef, type V3, mixc, sstep } from './beastKit';
import { QB, Quad } from './quad';

const left=QB.bagR+1, right=left+1;
const ochre=0xab642d, horn=0xe9c481, dark=0x39272a, white=0xffe9bf;
function arc(s:number,t:number):V3 {
  const a=t*Math.PI*.82;
  return [s*(.073+.694*Math.sin(a)),1.633+.82*(1-Math.cos(a))+.121*t,
    -.998+.097*Math.sin(a)-.87*t*t];
}
const joint=6;
const radius=(i:number)=>.143*(1-.966*(i/16)**1.6)*(i%2?1:.926);

// Both hooked tips are intact until one strikes a pillar. Keep the exposed
// cross section and the broken piece in the same skin as the animal.
export function saltHorns(g:Geo,rig:RigDef) {
  for(const s of [-1,1]){
    const seam=arc(s,joint/16);
    const tip=rig.bone(s<0?'westTip':'eastTip',QB.head,seam);
    for(const part of [0,1]){
      const first=part?joint:0,count=part?16-joint:joint;
      const rings=Array.from({length:count+1},(_,j)=>{
        const i=first+j,t=i/16,r=radius(i);
        const col=i===joint?white:mixc(i%2?horn:ochre,dark,sstep(.5,.99,t));
        return R(arc(s,t),r,r*.79,col,part?tip:QB.head,0,2.6);
      });
      g.tube(rings,{radial:12,cap0:.04,cap1:part?1:.05,
        shade:(i,a)=>.91+.094*Math.cos(a*4+i*.13)});
    }
    for(let j=1;j<15;j++){
      const t=j/16,r=radius(j),col=j===joint?white:j%2?0x785236:horn;
      const rings=[-.014,0,.012].map((u,i)=>R(arc(s,t+u),r*(i===1?1.09:.965),r*.86,i===0?dark:col,
        j>joint?tip:QB.head));
      g.tube(rings,{radial:12,cap0:-1,cap1:-1});
    }
    for(let i=0;i<6;i++){
      const a=i*1.047;
      const p:V3=[seam[0]+s*Math.cos(a)*.052,seam[1]-.029,seam[2]+Math.sin(a)*.055];
      g.shard(p,[p[0]+s*.027,p[1]+.09+(i%3)*.026,p[2]-.035],.029,ochre,QB.head,{sides:5,col1:white});
    }
    // A salt-crusted ridge follows each shoulder back from the cheek.
    for(let j=0;j<6;j++){
      const t=j/5,z=-.56+t*.58;
      g.shard([s*.157,1.764,z],[s*(.418-.085*t),1.938-t*.26,z+.19],.105,dark,QB.chest,
        {col1:j%2?0xdcb976:white,flatX:.7,sides:6});
    }
  }
  for(const s of [-1,1]){
    const seamBone=rig.bone(s<0?'leftSeam':'rightSeam',QB.chest,[s*.307,1.693,-.33]);
    for(let i=-1;i<=1;i++) {
      const z=-.33+i*.093;
      g.limb([[s*.255,1.846,z-.055],[s*.351,1.71,z],[s*.305,1.513,z+.093]],.051,.023,
        0x732a19,seamBone,{radial:6,col1:0xffce64,glow:()=>.32});
    }
  }
}

const fall=new Vector3(),inv=new Quaternion(),axis=new Vector3(),pivot=new Vector3();
export class Longhorn extends Quad {
  private side=0;
  private age=0;
  private start=new Vector3();
  private from=new Quaternion();
  private turn=new Quaternion();
  private release=new Quaternion();
  private travel=new Vector3();
  private resting=new Vector3();
  private settled=new Quaternion();
  private landed=-1;

  protected override animate(dt:number){
    const bit=this.pose.broken;
    const side=bit===1?-1:bit===2?1:0;
    if(side)this.fallDir=side; // Roll away from the new opening.
    super.animate(dt);
    for(const s of [-1,1]){
      const glint=this.bones[right+(s<0?1:2)];
      glint.scale.setScalar(s===side&&this.pose.opening ? 1 : .001);
    }
    if(!side){this.side=0;return;}
    const tip=this.bones[side<0?left:right];
    const head=this.bones[QB.head];
    // Turn the chin as the chest rolls. On its side the remaining crescent
    // needs to clear the salt under the cheek.
    const roll=this.bones[QB.body].rotation.z;
    this.bones[QB.neck3].rotation.z-=roll*.46;
    head.rotation.z-=roll*.36;
    head.updateWorldMatrix(true,false);
    if(this.side!==side){
      this.side=side;this.age=0;this.landed=-1;
      tip.getWorldPosition(this.start);
      tip.getWorldQuaternion(this.from);
      this.root.getWorldQuaternion(this.release);
      this.travel.set(-side*2.37,0,-.25).applyQuaternion(this.release);
      // Set the broad face down, using three points along the curved ridge.
      const a=new Vector3(...arc(side,joint/16));
      const normal=new Vector3(...arc(side,.6875)).sub(a).cross(new Vector3(...arc(side,1)).sub(a)).normalize();
      this.settled.setFromUnitVectors(normal,axis.set(0,1,0)).premultiply(this.release);
    }
    if(this.age>=1.28){
      tip.quaternion.copy(head.getWorldQuaternion(inv).invert()).multiply(this.turn);
      head.worldToLocal(tip.position.copy(this.resting));
      return;
    }
    this.age+=dt;
    // A short curved fragment tumbles about its balance point. Limit the
    // descent at the lowest sampled ring and let the bounce die away.
    const age=this.age,t=Math.min(1.28,age);
    const spin=1-(1-t/1.28)**2;
    axis.set(.76,side*.26,-side*.69).normalize().applyQuaternion(this.release);
    this.turn.setFromAxisAngle(axis,spin*5.42).multiply(this.from);
    this.turn.slerp(this.settled,sstep(.48,1.22,t));
    const p=arc(side,joint/16),c=arc(side,.68);
    const local=pivot.set(c[0]-p[0],c[1]-p[1],c[2]-p[2]).multiplyScalar(this.scale);
    const where=tip.position.copy(this.start).addScaledVector(this.travel,spin);
    where.add(fall.copy(local).applyQuaternion(this.from)).sub(local.applyQuaternion(this.turn));
    where.y+=t*1.33-9.81*t*t;
    let gap=Infinity;
    for(let i=joint;i<=16;i++){
      const q=arc(side,i/16);
      fall.set(q[0]-p[0],q[1]-p[1],q[2]-p[2]).multiplyScalar(this.scale).applyQuaternion(this.turn).add(where);
      const floor=G.terrain?.heightAt(fall.x,fall.z)??this.root.position.y;
      gap=Math.min(gap,fall.y-floor-this.scale*radius(i));
    }
    if(gap<0){
      if(this.landed<0)this.landed=t;
      const u=Math.min(1,(t-this.landed)/.26);
      where.y+=.64*u*(1-u)-gap;
    }
    this.resting.copy(where);
    tip.quaternion.copy(head.getWorldQuaternion(inv).invert()).multiply(this.turn);
    head.worldToLocal(where);
  }
  override point(name:string,out:Vector3){
    if(name!=='flank_l'&&name!=='flank_r')return super.point(name,out);
    this.bones[right+(name==='flank_l'?1:2)].getWorldPosition(out);
    return true;
  }
}
