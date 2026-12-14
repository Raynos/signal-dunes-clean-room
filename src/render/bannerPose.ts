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
    const u=1/k, s=this.pose.solve(p);
    const fall=p.dead>=0||!s.falling&&!p.mounted&&!p.gesture&&(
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
    const center=this.center.copy(s.shoulderL).lerp(s.shoulderR,.5).multiplyScalar(u);
    const t=p.progress??0;
    const back=p.gesture==='recover', drive=p.gesture==='active', ready=p.gesture==='windup';
    const plant=ready?smoothstep(.03,.61,t):drive?1:back?1-smoothstep(.15,.96,t):0;
    const stride=drive?smoothstep(.06,.54,t):back?1-smoothstep(.06,.88,t):0;
    const move=(!s.falling&&!p.mounted&&!p.gesture)?smoothstep(.12,2,p.speed):0;
    const flat=s.falling?s.flat:0;
    b.root.position.set(0,0,0);
    b.root.quaternion.identity();
    const q=this.torso.setFromEuler(this.e.set(s.bow,0,s.lean));
    const v=this.v,w=this.w;
    b.hips.rotation.set(s.bow*(.24+.74*flat),-.14*plant,s.lean*.2);
    b.spine.rotation.set(.47*s.bow*(1-flat),.08*plant,.54*s.lean);
    const hipBack=this.hipBack.copy(b.hips.quaternion).multiply(b.spine.quaternion);
    b.chest.quaternion.copy(hipBack).invert().multiply(q);
    // Keep live stride under a walking torso. At rest the camel's
    // saddle is already at the actor origin, not below the actor's feet.
    const pivot=this.pivot.copy(center)
      .sub(v.copy(b.spine.position).applyQuaternion(b.hips.quaternion))
      .sub(v.copy(b.chest.position).applyQuaternion(hipBack))
      .sub(v.set(0,b.armR.position.y,0).applyQuaternion(q));
    let left=0,right=0;
    if(s.falling){
      // Unhook his feet from the stirrups in sequence. The left heel
      // lands first. Draw the right under the knee as he pushes up.
      const a=s.flight,r=s.rise;
      const l=smoothstep(0,1,a),h=smoothstep(.22,1,a);
      const set=smoothstep(0,.58,r),up=smoothstep(.16,1,r);
      const spring=Math.sin(Math.PI*set);
      const root=1.04*u;
      this.footL.set(lerp(-.381,-.24,l),lerp(root-.562,.06,l),lerp(-.263,-.70,l));
      this.footR.set(lerp(.381,.214,h),lerp(root-.562,.062,h)+.27*Math.sin(Math.PI*h),lerp(-.226,-.54,h));
      this.footL.x=lerp(this.footL.x,-.156,up);
      this.footL.y*=1-up;
      this.footL.z=lerp(this.footL.z,-.112,up);
      this.footR.x=lerp(this.footR.x,.152,set);
      this.footR.y=this.footR.y*(1-set)+.067*spring;
      this.footR.z=lerp(this.footR.z,.073,set);
      left=lerp(-.21,1.12,l)*(1-up);
      right=lerp(-.16,.95,h)*(1-set);
    }else if(p.mounted){
      pivot.y=clamp(pivot.y,.1,.146);
      this.footL.set(-.381,-.562,-.263);
      this.footR.set(.381,-.562,-.226);
      left=-.21;right=-.16;
    } else {
      const walk=b.hips.position;
      pivot.y=lerp(.943-.043*plant-.044*stride-s.drop*u,walk.y,move);
      pivot.x+=move*walk.x;
      pivot.z+=move*walk.z;
      const time=(p.beat==='rusk_feint'?1.66:p.beat==='rusk_heel'?1.2:1.22)*t;
      const l=ready?Math.sin(Math.PI*smoothstep(.11,.223,time)):0;
      const r=ready?Math.sin(Math.PI*smoothstep(.47,.612,time)):0;
      this.footL.set(-.156-.081*plant-.053*s.brace,l*.054,-.112-.123*plant-.112*stride-.126*s.brace);
      this.footR.set(.152+.074*plant,r*.058,.073+.073*plant+.046*stride+.083*s.brace);
      right=-.28*s.brace;
    }
    // Move the shoulder blade with the crossing arm. Without this travel
    // the glove slips off the stock at the end of a sideways feint.
    b.armR.position.set(.212,.189+(p.mounted?0:.026*plant+.021*stride),-.051*stride*(p.mounted?0:1));
    b.hips.position.copy(pivot);
    if(move<.53)anim.plantFeet(this.footL,this.footR,left,right);
    if(s.falling){
      b.neck.rotation.copy(s.neck);
      b.head.rotation.copy(s.head);
    }else{
      b.neck.rotation.set(-s.bow*.34,p.aimYaw*.17,-s.lean*.24);
      b.head.rotation.set(-s.bow*.52+p.aimPitch*.24,p.aimYaw*.37,-s.lean*.41);
    }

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
    if(s.falling){
      const a=smoothstep(0,.9,s.flight),r=smoothstep(.13,1,s.rise);
      const brace=Math.sin(Math.PI*r);
      hand.set(lerp(-.113,-.52,a),lerp((1.40-.085)*u,.133,a),lerp(-.465,.46,a));
      hand.lerp(v.copy(center).add(w.set(-.218,-.249,-.244)),r);
      hand.y-=.34*brace;
      along.set(-.27*flat,-.31+.36*flat,-.95);
      down.set(.93,-.35,.12);
      anim.reachHand(0,hand,along,down,.94-.85*a+.15*r);
    }else if(p.mounted){
      hand.set(-.113,.36-.085*plant,-.408-.057*stride);
      along.set(0,-.31,-.95);
      down.set(.93,-.35,.12);
      anim.reachHand(0,hand,along,down,.94);
    } else {
      hand.copy(center).add(v.set(-.218-.115*stride,-.249-.165*(1-plant),-.244-.066*plant));
      hand.x-=.24*Math.max(0,s.signal);
      hand.y-=.156*Math.abs(s.signal);
      hand.lerp(v.set(-.238,.409,-.473),s.brace);
      along.set(.33,.22-.98*s.brace,-.91);
      down.set(.85,-.52,.04);
      anim.reachHand(0,hand,along,down,Math.max(.24+.61*plant,s.brace));
    }
  }
}
