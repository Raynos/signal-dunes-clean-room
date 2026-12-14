import { Bone, Matrix4, Quaternion, Vector3 } from 'three';
import { G } from '../../core/g';
import { Limb, ramp, stepCycle, type V3 } from './beastKit';

const up=new Vector3(0,1,0), pole=new Vector3(), hip=new Vector3();
const invertHip=new Matrix4(), footRotation=new Quaternion(), shin=new Quaternion(), turn=new Quaternion();
const step={f:0,y:0};
export const stoneAnkle=(s:number):V3=>[s*.43,.205,-.054];

/** Ground the ankles independently of the force carried by the arms. */
export class StoneFeet {
  private readonly legs;
  private cycle=0;
  private settle=0;
  constructor(bones:Bone[],private hips:Bone){
    const get=(name:string)=>bones.find(b=>b.name===name)!;
    this.legs=['l','r'].map((tag,i)=>{
      const s=i?1:-1, ankle=stoneAnkle(s);
      const thigh=get('l'+tag+'U'), knee=get('l'+tag+'L'), foot=get('foot_'+tag);
      const ik=new Limb(thigh,knee,null,[s*.4,1.3,0],[s*.42,.66,-.04],ankle);
      return {s,foot,ik,knee,ankle,joint:new Vector3(),normal:new Vector3(),plant:new Vector3(),down:false};
    });
  }
  set(dt:number, speed:number, strafe:number, scale:number) {
    this.hips.updateWorldMatrix(true,false);
    const body=this.hips.parent!.parent!;
    const move=ramp(speed,.045,.67);
    const rate=.83*move+.43*speed/scale;
    this.cycle=(this.cycle+dt*rate)%1;
    const stride=Math.min(1.14,speed*.61/(scale*Math.max(.1,rate)));
    const right=Math.min(1,Math.max(-1,strafe));
    const forward=Math.sqrt(1-right*right);
    body.getWorldQuaternion(turn);
    let sink=0;
    for(const leg of this.legs){
      const {s,ankle,ik,joint,normal,plant}=leg;
      const phase=(this.cycle+(s<0?.5:0))%1;
      stepCycle(phase,.61,step);
      // Carry the sole back at ground speed on both sides of contact.
      // The cubic has the stance derivative at lift and touchdown.
      if(phase>.61){
        const t=(phase-.61)/.39;
        step.f=-.5+((3-2*t)*t*t-.39*t)/.61;
      }
      const offset=step.f*stride;
      joint.set(ankle[0]+right*offset,0,ankle[2]-forward*offset).applyMatrix4(body.matrixWorld);
      const rest=!step.y || !move;
      if(rest && leg.down){
        const radius=Math.hypot(plant.x-joint.x,plant.z-joint.z)/scale;
        if(radius<.44)joint.lerp(plant,1-ramp(radius,.087,.44));
      }
      plant.copy(joint);
      leg.down=rest;
      normal.copy(up);
      if(G.terrain){
        joint.y=G.terrain.heightAt(joint.x,joint.z);
        G.terrain.normalAt(joint.x,joint.z,normal);
      }
      joint.y+=scale*step.y*.184*move;
      joint.addScaledVector(normal,ankle[1]*scale);
      // Lower the pelvis just enough to put both feet inside their
      // reach. The arm, the arc source and the exposed socket follow.
      hip.copy(ik.hip).applyMatrix4(this.hips.matrixWorld).sub(joint);
      const radius=(ik.l1+ik.l2-.003)*scale;
      const room=Math.sqrt(Math.max(0,radius*radius-hip.x*hip.x-hip.z*hip.z));
      sink=Math.max(sink,hip.y-room);
    }
    this.settle=Math.min(.1,Math.max(sink,this.settle*Math.exp(-dt*12)));
    this.hips.position.y-=this.settle/scale;
    this.hips.updateWorldMatrix(false,false);
    invertHip.copy(this.hips.matrixWorld).invert();
    for(const {s,ik,knee,foot,joint,normal} of this.legs){
      joint.applyMatrix4(invertHip);
      ik.solve(joint,pole.set(.34*s,0,-1));
      footRotation.setFromUnitVectors(up,normal).multiply(turn);
      knee.getWorldQuaternion(shin);
      foot.quaternion.copy(shin.invert().multiply(footRotation));
    }
  }
}
