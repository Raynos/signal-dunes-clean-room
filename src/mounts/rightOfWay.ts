// Walk the same arc length as the string. Move over a step or two for
// somebody in the lane. Check the shoulders, keep the chosen side until
// the rear bags pass and turn the body into the change of course.
import type { Capsule } from '@dimforge/rapier3d-compat';
import { G } from '../core/g';
import { GROUP,groups } from '../core/physics';
import { clamp,damp,smoothstep } from '../core/math';

const posts=groups(0xffff,GROUP.STATIC);
const p={x:0,y:0,z:0},v={x:0,y:0,z:0},q={x:0,y:0,z:0,w:1};
let pack:Capsule|undefined, walker:Capsule|undefined;
type Route={x:number; z:number; tx:number; tz:number};

/** Sweep from the planned lane to the chosen shoulder, including the
 * slope. A bridge pier, pen or short wall can force the other side. */
function room(x:number,z:number,dx:number,dz:number,d:number,goods:boolean){
  const ter=G.terrain;
  if(!ter || !d)return true;
  const y=ter.heightAt(x,z);
  const rise=ter.heightAt(x+d*dx,z+d*dz)-y;
  if(Math.abs(rise)>.12+.51*Math.abs(d))return false;
  if(!G.physics || !G.RAPIER)return true;
  const shape=goods ? pack??=new G.RAPIER.Capsule(.57,.61) : walker??=new G.RAPIER.Capsule(.5,.36);
  p.x=x;p.y=y+(goods?1.26:.92);p.z=z;
  v.x=dx*d;v.y=rise;v.z=dz*d;
  return !G.physics.castShape(p,q,v,shape,.02,1,true,undefined,posts);
}

export class RightOfWay {
  offset=0;
  turn=0;
  private overtake=0;

  reset(){this.offset=this.turn=this.overtake=0;}

  step(lane:Route, base:number,goods:boolean, speed:number,dt:number) {
    const riding=G.camels?.riding && G.camels.mounted;
    const pos=riding?riding.pos:G.motor?.pos;
    const {tx,tz}=lane;
    const x=lane.x-tz*base,z=lane.z+tx*base;
    let target=0;
    this.overtake=Math.max(0,this.overtake-dt);
    if(pos && (pos.x-x)**2+(pos.z-z)**2<135){
      const fwd=(pos.x-x)*tx+(pos.z-z)*tz;
      const lateral=-(pos.x-x)*tz+(pos.z-z)*tx;
      const width=(goods?1.51:1.05)+(riding ? .56 : 0);
      // Someone running up from behind closes the last few metres in
      // less than a stride. Give the neck time to turn before the bags
      // pass, then hold the line until the runner is clear of the nose.
      const v=G.motor?.vel;
      const gain=goods && v ? v.x*tx+v.z*tz-speed : 0;
      const cross=v ? -v.x*tz+v.z*tx : 0;
      // A short step across the road isn't a promise to keep cutting
      // across it. Limit anticipation to one stride.
      const passAt=lateral+clamp(cross*clamp(-fwd/Math.max(1.7,gain),0,1.43),-1.08,1.08);
      if(gain>1.7 && fwd>-7.2 && fwd<1.5 && Math.abs(passAt)<width)this.overtake=2.25;
      const lead=this.overtake>0;
      const approach=lead?-7.2:-4.1;
      const release=lead?10.8:6;
      if(fwd>approach && fwd<release && (lead || Math.abs(lateral)<width) &&
         (!G.terrain || Math.abs(pos.y-G.terrain.heightAt(pos.x,pos.z))<1.85)){
        const w=smoothstep(approach,-1.26,fwd)*(1-smoothstep(lead?6.9:1.76,release,fwd));
        // Choose the side at closest approach, including a runner cutting
        // across the road. Hold that side as their bearing swings past.
        const at=lead?passAt:lateral;
        const side=Math.abs(this.offset)>.15?Math.sign(this.offset):(at<-.08?1:-1);
        const bend=(sign:number)=>lead ? sign*(width+.64) : clamp(sign*width-lateral,-width,width);
        const near=clamp(fwd,-.48,3.75);
        for(let i=0;i<2;i++){
          if(i && (Math.abs(this.offset)>.15 || Math.abs(lateral)>.32))break;
          const d=bend(i?-side:side);
          if(!room(x,z,-tz,tx,w*d,goods))continue;
          if(!room(x+tx*near,z+tz*near,-tz,tx,d,goods))continue;
          target=d*w;
          break;
        }
      }
    }
    // No sideways drift at a rest stop. Approaching and rejoining use
    // the measured walking pace, even in the last fraction of a stride.
    const cap=Math.min(1.36,speed*.86)*dt;
    const delta=clamp(damp(this.offset,target,6,dt)-this.offset,-cap,cap);
    this.offset+=delta;
    if(Math.abs(this.offset)<.001 && !target)this.offset=0;
    this.turn=damp(this.turn,-Math.atan2(delta,Math.max(.001,dt*speed)),8,dt);
    return this.offset;
  }
}
