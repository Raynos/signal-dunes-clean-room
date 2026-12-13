// Committed travel and its clock. The motor sweeps the capsule through the
// world as usual. A plunge needs actual support and a passing edge can cut
// only what the motor carried it past, even if a wall cut travel short.
import { Vector3 } from 'three';
import { G } from '../core/g';
import { clamp01,lerp } from '../core/math';
import { COMBAT_TUNING as T } from './tuning';
import type { Actor } from '../entities/actor';

interface Beat {
  id:string;
  windup:number;
  active:number;
  t:number;
  yaw:number;
  iframes:boolean;
}

export class Footwork {
  readonly previous=new Vector3();
  readonly from=new Vector3();
  leap=false;
  crossing=false;
  distance=0;
  private launched=false;
  private flight=0;
  private timeUp=0;
  private timeDown=0;

  reset(){
    this.leap=this.crossing=this.launched=false;
    this.distance=this.flight=0;
  }

  /** Defer the distance moves to the foot or hand that starts them. */
  prepare(id:string,travel:number,target:Actor|null) {
    const m=G.motor;
    const d=target?Math.hypot(m.pos.x-target.pos.x,m.pos.z-target.pos.z):Infinity;
    const r=target?.radius??0;
    this.leap=id==='spear_vault'||id==='maul_slam';
    this.crossing=id==='scim_mirage'||id==='dag_shadowcut';
    if(this.leap){
      // The spear clears the guard. Keep the heavy landing on the near
      // side of the plate so the head of the maul comes down on it.
      const stop=id==='spear_vault'?d+r+1.42:Math.max(0,d-r-1.07);
      this.distance=Math.min(travel,stop);
      return true;
    }
    if(this.crossing){
      this.distance=Math.min(travel,d+r+1.38);
      return true;
    }
    if(id==='scim_dervish'){
      this.distance=travel;
      return true;
    }
    return false;
  }

  release(a:Beat) {
    if(this.leap || this.distance<=0)return;
    this.previous.copy(G.motor.pos);
    G.motor.lunge(a.yaw,this.distance,a.active*(this.crossing?.84:1));
  }

  /** Return the length of the swept line. The left hand follows the right.
   * The second edge is a little behind the hip, even at 30 Hz. */
  sweep(a:Beat,edge:number){
    const p=G.motor.pos,q=this.previous;
    const x=-Math.sin(a.yaw),z=-Math.cos(a.yaw);
    const offset=a.id==='scim_mirage'?-.62:edge?-1.26:.35;
    this.from.set(q.x+x*offset,q.y,q.z+z*offset);
    const along=(p.x-q.x)*x+(p.z-q.z)*z;
    return Math.max(0,along)+(a.id==='scim_mirage'?1.18:.72);
  }

  /** Hold the clip in its aerial section across a dip in the ground.
   * Never extend the authored protection or strike the air on a fall. */
  plunge(a:Beat,dt:number):'waiting'|'land'|'abort' {
    const m=G.motor;
    const vault=a.id==='spear_vault';
    const launch=a.windup*(vault?.53:.42);
    if(!this.launched){
      if(a.t+dt<launch){a.t+=dt;return 'waiting';}
      this.launched=true;
      a.t=launch;
      const up=vault?T.leapUp:T.slamUp;
      const gu=m.tuning.gravityUp,gd=m.tuning.gravityDown;
      this.timeUp=up/gu;
      this.timeDown=up/Math.sqrt(gu*gd);
      const flight=this.timeUp+this.timeDown;
      const speed=this.distance/flight;
      const v=m.vel;
      if(m.grounded){
        // Banked speed carries into a committed dive. An ordinary plant
        // sheds run speed and can be aimed at a particular joint.
        const keep=m.state==='slide'?Math.min(.62,10/Math.max(1,m.speed)):0;
        m.impulse(-Math.sin(a.yaw)*speed-v.x*(1-keep),Math.max(2.1,up-v.y),
          -Math.cos(a.yaw)*speed-v.z*(1-keep));
      } else {
        // Leaping off a lip first trades the launch for the existing arc.
        // This never buys a second jump or cancels a dangerous fall.
        this.flight=Math.max(0,this.timeUp-Math.max(0,v.y)/gu);
      }
      return 'waiting';
    }
    this.flight+=dt;
    if(this.flight+launch>=a.windup+a.active)a.iframes=false;
    if(this.flight>1.28 || m.state==='external')return 'abort';
    const end=a.windup+a.active*(vault?.985:.70);
    if(m.grounded){
      a.t=end;
      return 'land';
    }
    // In the spear clip the pole is upright at 1.5. In the maul clip
    // the high grip is at 1.0 and ground contact at 1.7.
    const apex=a.windup+a.active*(vault?.5:0);
    if(this.flight<this.timeUp)a.t=lerp(launch,apex,this.flight/this.timeUp);
    else a.t=lerp(apex,end-a.active*.13,clamp01((this.flight-this.timeUp)/this.timeDown));
    return 'waiting';
  }
}
