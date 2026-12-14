// The two caravan encounters transfer an existing company onto the rescue line.
// Keep the wheel centre as origin. A broken axle is left with the road crew.
// A saved axle joins the nearest lane facing the direction of travel.
import { angleDelta, clamp, clamp01, smoothstep } from '../core/math';
import type { CaravanIntercept } from '../quests/happenings';
import { TOWN } from '../world/zone';

export type RoadPoint = { x:number; z:number; tx:number; tz:number };
export const DRAWBAR=3.45;
export const TAIL_ROOM=3.5;
export const yardPoint = ():RoadPoint=>({x:0,z:0,tx:0,tz:-1});

export class Escort {
  readonly wheel=yardPoint();
  private readonly start=yardPoint();
  private travel=0;
  private releaseAt=Infinity;
  private x=NaN;
  private z=NaN;
  private readonly last=yardPoint();
  draw=0;
  distance=0;
  speed=0;
  shelter=0;
  released=false;

  constructor(x:number,z:number,heading:number,readonly run:CaravanIntercept|null=null) {
    const s=this.start;
    s.x=x; s.z=z;
    s.tx=-Math.sin(heading);s.tz=-Math.cos(heading);
    Object.assign(this.wheel,s);
  }

  roll(delay:number) {
    this.releaseAt=Math.min(this.releaseAt,delay);
  }

  step(dt:number) {
    if (!this.released) this.releaseAt-=dt;
    this.released=this.releaseAt<=0;
    const s=this.start;
    if(this.run&&!this.released) {
      s.x=this.run.position.x;
      s.z=this.run.position.z;
    }
    if (this.run?.status === 'saved' && Number.isFinite(this.releaseAt) && !this.released) {
      const current = Math.atan2(s.tx, s.tz);
      const town = Math.atan2(TOWN.x - s.x, TOWN.z - s.z);
      const heading = current + clamp(angleDelta(current, town), -dt * 0.66, dt * 0.66);
      s.tx = Math.sin(heading);
      s.tz = Math.cos(heading);
    }
    const low=this.run?.sheltered && !this.released;
    this.shelter=clamp01(this.shelter+dt*(low?2.4:-1.18));
  }

  /** Warp the first 19 m of the normal road centre line into the hitch frame.
   * At 0 m it passes exactly through the interaction or moving intercept. */
  align(out:RoadPoint,along:number) {
    const s=this.start;
    const w=1.-smoothstep(0,19,this.travel);
    const a=this.travel+along+this.draw;
    out.x+=(s.x+s.tx*a-out.x)*w;
    out.z+=(s.z+s.tz*a-out.z)*w;
    out.tx+=(s.tx-out.tx)*w;
    out.tz+=(s.tz-out.tz)*w;
    const l=Math.hypot(out.tx,out.tz)||1;
    out.tx/=l;out.tz/=l;
  }

  axle(dt:number,advance:number) {
    this.travel+=advance;
    this.align(this.wheel,0);
    if(Number.isFinite(this.x)) {
      const dx=this.wheel.x-this.x, dz=this.wheel.z-this.z;
      const d=Math.hypot(dx,dz);
      this.speed=Math.min(3,d/Math.max(.001,dt));
      if (d<.5) this.distance+=dx*this.last.tx+dz*this.last.tz;
    }
    this.x=this.wheel.x;this.z=this.wheel.z;
    Object.assign(this.last,this.wheel);
  }

  get formation(){return 1-smoothstep(1,12,this.travel);}
}
