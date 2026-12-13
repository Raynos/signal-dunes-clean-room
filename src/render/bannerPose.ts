// Rusk's shoulders, grip and eye all live in actor metres (RuskPose).
// The human rig works in model metres. Fit the torso around the midpoint
// of those shoulders, then solve the limbs after the support has moved.
import * as THREE from 'three';
import { RuskPose } from '../combat/duelPose';
import { smoothstep, clamp, lerp } from '../core/math';
import type { CreaturePose } from '../core/contracts';
import type { HumanoidBody } from '../entities/humanoidBody';
import type { HumanoidAnimator } from '../entities/humanoidAnim';

export class BannerPose {
  private readonly pose=new RuskPose();
  private readonly torso=new THREE.Quaternion();
  private readonly hipBack=new THREE.Quaternion();
  private readonly axes=new THREE.Matrix4();
  private readonly v=new THREE.Vector3();
  private readonly w=new THREE.Vector3();
  private readonly center=new THREE.Vector3();
  private readonly pivot=new THREE.Vector3();
  private readonly across=new THREE.Vector3();
  private readonly along=new THREE.Vector3();
  private readonly down=new THREE.Vector3();
  private readonly hand=new THREE.Vector3();
  private readonly footL=new THREE.Vector3();
  private readonly footR=new THREE.Vector3();
  private readonly e=new THREE.Euler(0,0,0,'ZXY');

  update(p:CreaturePose,body:HumanoidBody,anim:HumanoidAnimator,prop:THREE.Mesh,actor:THREE.Group,k:number) {
    const b=body.bones;
    b.armR.position.set(.195,.185,0);
    const fall=p.dead>=0||!p.mounted&&!p.gesture&&(
      p.action==='stagger'||p.action==='down'||p.action==='getup'||p.action==='hit'
    );
    if(fall){
      if(prop.parent!==b.handR){
        b.handR.add(prop);
        prop.position.set(0,-.075,-.02);
        prop.quaternion.identity();
        prop.scale.setScalar(1);
      }
      return;
    }
    const u=1/k, s=this.pose.solve(p);
    const center=this.center.copy(s.shoulderL).lerp(s.shoulderR,.5).multiplyScalar(u);
    const t=p.progress??0;
    const back=p.gesture==='recover', drive=p.gesture==='active', ready=p.gesture==='windup';
    const plant=ready?smoothstep(.03,.61,t):drive?1:back?1-smoothstep(.15,.96,t):0;
    const stride=drive?smoothstep(.06,.54,t):back?1-smoothstep(.06,.88,t):0;
    const move=(!p.mounted&&!p.gesture)?smoothstep(.12,2,p.speed):0;
    b.root.position.set(0,0,0);
    b.root.quaternion.identity();
    const q=this.torso.setFromEuler(this.e.set(s.bow,0,s.lean));
    const v=this.v,w=this.w;
    b.hips.rotation.set(s.bow*.24,-.14*plant,s.lean*.2);
    b.spine.rotation.set(.47*s.bow,.08*plant,.54*s.lean);
    const hipBack=this.hipBack.copy(b.hips.quaternion).multiply(b.spine.quaternion);
    b.chest.quaternion.copy(hipBack).invert().multiply(q);
    // Keep live stride under a walking torso. At rest the camel's
    // saddle is already at the actor origin, not below the actor's feet.
    const pivot=this.pivot.copy(center)
      .sub(v.copy(b.spine.position).applyQuaternion(b.hips.quaternion))
      .sub(v.copy(b.chest.position).applyQuaternion(hipBack))
      .sub(v.set(0,b.armR.position.y,0).applyQuaternion(q));
    if(p.mounted){
      pivot.y=clamp(pivot.y,.1,.146);
      this.footL.set(-.381,-.562,-.263);
      this.footR.set(.381,-.562,-.226);
    } else {
      const walk=b.hips.position;
      pivot.y=lerp(.943-.043*plant-.044*stride,walk.y,move);
      pivot.x+=move*walk.x;
      pivot.z+=move*walk.z;
      const time=(p.beat==='rusk_feint'?1.66:p.beat==='rusk_heel'?1.2:1.22)*t;
      const l=ready?Math.sin(Math.PI*smoothstep(.11,.223,time)):0;
      const r=ready?Math.sin(Math.PI*smoothstep(.47,.612,time)):0;
      this.footL.set(-.156-.081*plant,l*.054,-.112-.123*plant-.112*stride);
      this.footR.set(.152+.074*plant,r*.058,.073+.073*plant+.046*stride);
    }
    // Move the shoulder blade with the crossing arm. Without this travel
    // the glove slips off the stock at the end of a sideways feint.
    b.armR.position.set(.212,.189+(p.mounted?0:.026*plant+.021*stride),-.051*stride*(p.mounted?0:1));
    b.hips.position.copy(pivot);
    if(move<.53)anim.plantFeet(this.footL,this.footR,p.mounted?-.21:0,p.mounted?-.16:0);
    b.neck.rotation.set(-s.bow*.34,p.aimYaw*.17,-s.lean*.24);
    b.head.rotation.set(-s.bow*.52+p.aimPitch*.24,p.aimYaw*.37,-s.lean*.41);

    const along=this.along.subVectors(s.tip,s.grip).normalize();
    const across=this.across.set(-along.z,0,along.x).normalize();
    const down=this.down.crossVectors(along,across);
    if(prop.parent!==actor)actor.add(prop);
    prop.position.copy(s.grip);
    prop.scale.setScalar(s.grip.distanceTo(s.tip)/prop.userData.reach);
    prop.quaternion.setFromRotationMatrix(this.axes.makeBasis(across,v.copy(down).negate(),w.copy(along).negate()));

    // On the long reach the right palm slides up the stock. Preserve
    // the arm lengths, even at the far edge of the false return.
    const hand=this.hand.copy(s.grip).multiplyScalar(u).addScaledVector(down,-.075).addScaledVector(along,-.02);
    const from=v.copy(b.armR.position).applyQuaternion(q)
      .add(w.copy(b.chest.position).applyQuaternion(hipBack))
      .add(w.copy(b.spine.position).applyQuaternion(b.hips.quaternion)).add(pivot);
    const delta=w.subVectors(hand,from), d=delta.dot(along);
    const excess=delta.lengthSq()-.531**2;
    if(excess>0&&d>0)hand.addScaledVector(along,-Math.min(.216,d-Math.sqrt(Math.max(0,d*d-excess))));
    anim.reachHand(1,hand,along,down,1);
    if(p.mounted){
      hand.set(-.113,.36-.085*plant,-.408-.057*stride);
      along.set(0,-.31,-.95);
      down.set(.93,-.35,.12);
      anim.reachHand(0,hand,along,down,.94);
    } else {
      hand.copy(center).add(v.set(-.218-.115*stride,-.249-.165*(1-plant),-.244-.066*plant));
      along.set(.33,.22,-.91);
      down.set(.85,-.52,.04);
      anim.reachHand(0,hand,along,down,.24+.61*plant);
    }
  }
}
