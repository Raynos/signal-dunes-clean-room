import { Vector3, Matrix4, Bone, Quaternion } from 'three';
import { G } from '../../core/g';
import { Beast, Limb, bump, cachedModel, clamp, damp, lerp, ramp, stepCycle } from './beastKit';
import { shellBody, suffix, armOf, legOf } from './shellBody';
import { ShedPlate } from './shedPlate';

const world = new Vector3(), target = new Vector3(), pole = new Vector3();
const parentInv = new Matrix4(), axis = new Quaternion();
const {sin, cos, abs, atan2, max, min, PI} = Math;
const step = { f:0, y:0 };

function joint(bones: Record<string,Bone>, side: number) {
  const s = suffix(side);
  const {root,joint,palm} = armOf(side);
  return {
    side, arm:new Limb(bones['shoulder_'+s],bones['elbow_'+s],null,root,joint,palm),
    hand:bones['hand_'+s], thumb:bones['thumb_'+s], plate:bones['shield_'+s], gill:bones['gill_'+s],
    jaw:bones['jaw_'+s], feeler:bones['feeler_'+s],
    legs:[0,1,2].map(i=>{
      const {root,knee,foot} = legOf(side,i);
      return {
        ik:new Limb(bones['upper_'+s+i],bones['shin_'+s+i],null,root,knee,foot),
        index:i, foot, down:false, plant:new Vector3(),
      };
    }),
  };
}

/** The hands and shoulders used for targeting live on the rendered skeleton. Refresh
 * it immediately after posing. Combat queries both before the next render traversal. */
export class Clatter extends Beast {
  private readonly bone: Record<string,Bone>;
  private readonly arms: ReturnType<typeof joint>[];
  private readonly valves: {plate:ShedPlate; bind:Matrix4; mask:number}[];
  private pitch = 0;
  private roll = 0;
  private sleep = 0;
  private readonly inverse = new Matrix4();
  constructor(scale=1,seed=18) {
    super(cachedModel('clatter',shellBody),scale,seed);
    this.bone = Object.fromEntries(this.bones.map(b=>[b.name,b]));
    this.arms = [joint(this.bone,-1),joint(this.bone,1)];
    this.valves = this.arms.map(({plate,side})=>{
      const loose=new ShedPlate(this.model,plate,side);
      loose.attach(this.root);
      const bind=this.mesh.skeleton.boneInverses[this.bones.indexOf(plate)];
      return {plate:loose,bind,mask:side>0?2:1};
    });
    this.sinkDepth = 2.15;
    this.mesh.name='Old Clatter · nacre';
  }

  private sample(x:number,z:number) {
    if (!G.terrain) return 0;
    world.set(x,0,z).applyMatrix4(this.root.matrixWorld);
    const y = G.terrain.heightAt(world.x,world.z);
    return clamp(y - world.y,-1.34,1.34);
  }

  protected animate(dt:number) {
    const p=this.pose, b=this.bone, t=p.actionT, run=min(1,this.spd/3.85);
    this.root.updateWorldMatrix(true,false);
    this.inverse.copy(this.root.matrixWorld).invert();
    const elapsed = this.t, breath = sin(elapsed*2.25);
    const rest = p.action==='sit';
    this.sleep = this.ticked ? damp(this.sleep,rest?1:0,5,dt) : +rest;
    const rake=p.beat==='shell_rake', cut=p.beat==='shell_cut', slam=p.beat==='shell_buckle';
    const windup=p.action==='windup', recovering=p.action==='block';
    const sweep=rake && p.action==='attack2', impact=slam && p.action==='slam';
    const dp = p.dead>=0 ? ramp(p.dead,0,.64) : 0;
    const breakK = p.action==='down' ? 1-ramp(t,.55,.985) : p.action==='getup' ? 1-ramp(t,0,.5) : 0;
    const tap = rake && windup ? bump(t,0,.16,.32)+bump(t,.4,.55,.75) : 0;
    const raised = slam && windup ? ramp(t,0,.83) : impact ? 1-ramp(t,.012,.455) : 0;
    const hammer = impact ? bump(t,.26,.45,1) : 0;
    const lift = cut && p.action==='emerge' ? bump(t,0,.148,.465) : 0;
    const buried = p.buried;
    const dive = cut ? ramp(buried,.35,.98) : 0;
    const side = p.side || 1;
    const locked = rake && recovering ? 1-ramp(t,.83,.995) : 0;
    const front = this.sample(0,-1.2), back = this.sample(0,1.2);
    const right = this.sample(1.2,0), left = this.sample(-1.2,0);
    const px = atan2(front-back,2.4), rz = atan2(right-left,2.4);
    this.pitch = this.ticked?damp(this.pitch,px,15,dt):px;
    this.roll = this.ticked?damp(this.roll,rz,15,dt):rz;

    const strideRate= .81+min(this.spd,7)*.174;
    this.phase=(this.phase+dt*strideRate*min(1,this.spd/.4))%1;
    const rock=sin(this.phase*2*PI)*run;
    b.keel.position.y += .042*breath + .09*rock*rock - .121*Math.abs(this.roll) + .51*raised
      - .16*locked - .46*breakK - .3*hammer - .52*this.sleep - .78*dp - 2.23*buried - .72*dive + .215*lift - .063*tap;
    b.keel.rotation.set(this.pitch*.81 + .269*raised - .096*locked - .294*buried + .26*dive - .14*hammer - .127*breakK,
      .037*rock + (sweep ? (ramp(t,0,.58)-.55)*side*.174 : 0),
      this.roll*.81+.05*rock - side*(.153*breakK+.057*locked) + dp*.232, 'ZXY');
    b.mantle.rotation.x = .033*breath + .074*lift - .11*hammer + .132*raised;
    b.mask.rotation.y = p.aimYaw*.28;
    b.mask.rotation.x = p.aimPitch*.27 + .04*sin(elapsed*1.66) - .21*buried + .094*tap - dp*.37;
    b.tail.rotation.x = -.04*breath + .18*raised + .18*buried;
    this.mesh.updateWorldMatrix(true,true);
    this.boneSpace(b.keel,parentInv);

    for(const arm of this.arms) {
      const s=arm.side, selected=s===side, broken=!!((p.broken??0)&(s>0?2:1));
      const vent = broken?1:selected?(p.opening||0):0;
      arm.feeler.rotation.set(.045*sin(elapsed*5+s) - .28*buried, .051*s*cos(elapsed*2.8), s*.07*breath);
      arm.jaw.rotation.y = -s*(.096+.08*cos(elapsed*6+s)+.27*raised+.13*tap);
      arm.gill.scale.set(1+.82*vent+.052*breath,.78+.32*vent,.88+.15*vent);
      arm.plate.rotation.z=s*(.021+.029*breath+1.4*vent+.12*raised);
      arm.plate.rotation.x= -.059*vent;
      if(broken) {
        arm.plate.scale.setScalar(.0001);
        arm.plate.position.set(0,0,0);
      }
      for (const leg of arm.legs) {
        const duty = clamp(.66-.17*run,.35,.67);
        const stride = min(1.36, this.spd*duty/strideRate);
        const ph = (this.phase + ((s>0?1:0)+leg.index)*.5)%1;
        stepCycle(ph,duty,step);
        const sideways=clamp(p.strafe,-1,1);
        const reach = stride*step.f;
        const x = leg.foot[0]*(1-.28*dp-.27*buried)+sideways*reach;
        const z = leg.foot[2] - reach*Math.sqrt(1-sideways*sideways);
        target.set(x,0,z).applyMatrix4(this.root.matrixWorld);
        const plant=ph<duty && !dp && !buried && !raised;
        if(plant && leg.down && leg.plant.distanceToSquared(target)<.54) target.copy(leg.plant);
        else leg.plant.copy(target);
        leg.down=plant;
        target.applyMatrix4(this.inverse);
        const h = this.sample(target.x,target.z);
        target.y=h+.025+.405*run*step.y+dp*.34+(leg.index===0?.675:0)*raised-2.6*dive;
        target.applyMatrix4(parentInv);
        leg.ik.solve(target,pole.set(.585*s,1,leg.index*.27-.27));
      }

      let x=1.522, z=-1.851, h=.713 + .049*breath + .083*s*rock, curl=.0, gape=.087;
      if(selected && rake) {
        if(windup) {
          const high=ramp(t,.575,.93);
          x+=.538*high;
          h+=.207*ramp(t,0,.12) - .548*tap + .776*high;
          z+=.421*high;
          curl=.083-.44*tap+.434*high;
          gape=.328+.128*high-.226*tap;
        } else if (sweep) {
          const f=ramp(t,0,.51);
          x=lerp(2.06,1.45,f)-.766*bump(t,.03,.44,.92);
          z=lerp(-1.429,-1.998,f)-.437*bump(t,.062,.46,.82);
          h=lerp(1.696,.443,ramp(t,.053,.306))-.108*bump(t,.304,.51,.708);
          curl=lerp(.515,-.245,f);
          gape=.441-.409*f;
        } else if (recovering) {
          x=lerp(x,1.45,locked);
          z=lerp(z,-1.998,locked);
          h=lerp(h,.443,locked)+.029*sin(t*48)*locked;
          curl=-.245*locked;
          gape=.064;
        }
      }
      x+=.41*raised-.57*buried;
      z+=.383*raised+.329*dp+.322*this.sleep;
      h+=1.2*raised-.326*hammer-.272*breakK-.267*this.sleep-.326*dp-.361*buried-2.44*dive;
      target.set(s*x, h+this.sample(s*x,z),z).applyMatrix4(parentInv);
      arm.arm.solve(target,pole.set(s,-.382,.435));
      // Undo the elbow's rotation before placing the broad scratching hand in the
      // local tangent plane. Its grip follows the posed surface through the lock.
      arm.hand.quaternion.copy(arm.arm.up.quaternion).multiply(arm.arm.lo.quaternion).invert();
      arm.hand.quaternion.multiply(axis.setFromAxisAngle(pole.set(1,0,0),curl+.34*raised));
      arm.hand.rotateY(s*(.074+.226*buried-.09*raised));
      arm.thumb.rotation.y=s*(gape+.081*breath+.191*raised);
    }
    this.mesh.updateWorldMatrix(true,true);
    for (const v of this.valves) {
      if((p.broken??0)&v.mask) v.plate.step(dt);
      else v.plate.follow(v.bind);
    }
  }

  override dispose() {
    for(const v of this.valves)v.plate.dispose();
    super.dispose();
  }
}
