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

  reset(){this.offset=this.turn=0;}

  step(lane:Route, base:number,goods:boolean, speed:number,dt:number) {
    const riding=G.camels?.riding && G.camels.mounted;
    const pos=riding?riding.pos:G.motor?.pos;
    const {tx,tz}=lane;
    const x=lane.x-tz*base,z=lane.z+tx*base;
    let target=0;
    if(pos && (pos.x-x)**2+(pos.z-z)**2<44){
      const fwd=(pos.x-x)*tx+(pos.z-z)*tz;
      const lateral=-(pos.x-x)*tz+(pos.z-z)*tx;
      const width=(goods?1.51:1.05)+(riding ? .56 : 0);
      if(fwd>-4.1 && fwd<6 && Math.abs(lateral)<width &&
         (!G.terrain || Math.abs(pos.y-G.terrain.heightAt(pos.x,pos.z))<1.85)){
        const w=smoothstep(-4.1,-1.26,fwd)*(1-smoothstep(1.76,6,fwd));
        const side=Math.abs(this.offset)>.15?Math.sign(this.offset):(lateral<-.08?1:-1);
        const bend=(sign:number)=>clamp(sign*width-lateral,-width,width);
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
