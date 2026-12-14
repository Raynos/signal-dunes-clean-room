import { Matrix4, Vector3 } from 'three';
import { G } from '../../core/g';
import { clamp, damp } from '../../core/math';
import { Beast, Limb, bump, cachedModel, hash, ramp, stepCycle } from './beastKit';
import { cheeks, chest, head, legs, skitterBody, tail, type ShellColour } from './skitterBody';

const tip=new Vector3(), pole=new Vector3(), toChest=new Matrix4();
const step={f:0,y:0};

// A feeding skitter saws twice with the mandibles. It lifts the head to
// listen, then raises the whole front pair only to commit an attack.
export class Skitter extends Beast {
  private readonly gait=legs.map(({side,pair,hip,knee,foot,upper,lower})=>({
    ik:new Limb(this.bones[upper],this.bones[lower],null,hip,knee,foot),
    side,pair,foot,plant:new Vector3(),down:false,
  }));
  private feed=0;
  private brace=0;
  private bite=0;
  private listen=0;
  private dig=0;

  constructor(v:ShellColour,scale:number,seed:number){
    super(cachedModel('skitter:'+v,()=>skitterBody(v)),scale,seed);
    this.phase=hash(seed*2.3);
    this.mesh.name='Skitter · rust shell';
  }

  protected animate(dt:number){
    const {pose:p,bones:b,t:T}=this;
    const a=p.action, t=p.actionT;
    const load=a==='windup', striking=a==='attack'||a==='attack2'||a==='leap';
    // The rush has two separate jaw closures. At the second click the
    // back tips up, both front claws spread and the rear four feet brace.
    const rush=load && p.beat==='axle_cut';
    const snap=rush ? bump(t,0,.027,.117)+bump(t,.18,.241,.35) : 0;
    const fan=rush ? bump(t,.14,.46,1.055) : 0;
    const fallen=p.dead>=0?ramp(p.dead,0,.38):a==='down'?1:0;
    const move=ramp(this.spd,.07,1.2);
    const pitch=p.pitch*(1-p.buried);
    const speed=.76+Math.min(this.spd,7)*1.07;
    this.phase=(this.phase+dt*speed*move)%1;
    this.feed=damp(this.feed,a==='work'?1:0,22,dt);
    this.listen=damp(this.listen,a==='alert'?1:0,16,dt);
    this.brace=damp(this.brace,load?ramp(t,0,.43):0,striking?42:18,dt);
    this.bite=damp(this.bite,striking?bump(t,0,.26,.95):0,32,dt);
    this.dig=damp(this.dig,a==='burrow'?1:0,17,dt);
    const phase=t%1;
    const chew=this.feed*(bump(phase,.07,.19,.34)+bump(phase,.35,.49,.65));
    const feed=this.feed*(.22+.78*bump(phase,.02,.38,.92));
    const sway=.025*Math.sin(T*2.23)+.046*move*Math.sin(this.phase*6.28);
    const dip=a==='hit'||a==='stagger'?1-t:0;
    const push=this.brace, strike=this.bite, look=this.listen;
    const tilt=pitch+sway+.085*fan-.061*snap+.18*look+.57*push-.27*strike-.136*feed-.21*this.dig;
    const body=b[chest];
    body.position.y+=.009*Math.sin(T*2.1)+.029*look+.09*push-.008*feed+.022*chew
      +.045*strike-.086*dip-.066*fallen;
    body.position.z+=.066*push-.139*strike+.062*dip;
    body.rotation.set(tilt,.034*chew,Math.PI*.9*fallen+.046*Math.sin(6.28*this.phase)*move);
    b[head].rotation.set(.084*fan-.136*snap+.18*look-.065*push-.072*feed+.12*chew+.12*p.aimPitch,
      .35*p.aimYaw+.131*this.feed*Math.sin(t*6.28),-.04*chew);
    b[tail].rotation.set(-.34*fan-.42*(tilt-pitch)-.14*push+.045*Math.sin(2.37*T),sway*.86,0);
    for(const {side:s,jaw,whisker} of cheeks) {
      const opening=.111+.28*fan-.45*snap+.039*Math.sin(T*4.1)+.23*look+.58*push+.19*feed-.36*chew-.13*strike;
      b[jaw].rotation.set(.063*chew,-s*opening,.033*s*feed);
      b[whisker].rotation.set(.16*Math.sin(6.35*T+s*4)+.341*look+.12*feed-.31*push,
        s*(.135*Math.cos(4.3*T+s)+.27*feed-.17*look+.32*push),.07*s);
    }
    this.body.position.y-=p.buried*this.height*1.48;
    this.root.updateWorldMatrix(true,true);
    toChest.copy(body.matrixWorld).invert();
    const duty=.61-.13*move;
    const stride=Math.min(.57,this.spd*duty/(this.scale*speed));
    const right=clamp(p.strafe,-1,1), forward=Math.sqrt(1-right*right);
    for(const leg of this.gait){
      const {pair,side,foot,ik}=leg;
      stepCycle(this.phase+.5*(pair+(side>0?1:0)),duty,step);
      const front=pair===0;
      const reach=front?.26*strike-.082*push:0;
      const lift=front?.34*push+.17*fan+.081*look+.071*chew+.114*strike:0;
      tip.set(foot[0]+(front?.20*fan*side:0)+right*step.f*stride,0,foot[2]-forward*step.f*stride-reach)
        .applyMatrix4(this.body.matrixWorld);
      const plant=!lift && !step.y && !p.buried && !fallen && !strike;
      if(plant && leg.down && tip.distanceToSquared(leg.plant)<.052*this.scale*this.scale)tip.copy(leg.plant);
      else leg.plant.copy(tip);
      leg.down=plant;
      // Let the tarsi follow the descending thorax. Keeping the goal
      // on the surface after diving folds the knees out of the sand.
      if(G.terrain && p.buried<1){
        const ground=G.terrain.heightAt(tip.x,tip.z);
        tip.y+=clamp(ground-tip.y,-.294*this.scale,.294*this.scale)*(1-ramp(p.buried,0,.5));
      }
      tip.y+=this.scale*(step.y*.136*move+lift-.006);
      tip.applyMatrix4(toChest);
      if(fallen)tip.lerp(pole.set(.325*side,-.12,foot[2]*.65),fallen);
      ik.solve(tip,pole.set(side*.62,1,(pair-1)*.21));
    }
    body.updateWorldMatrix(false,true);
  }
}
