// Sweep to the rendered centre, not from a shoulder embedded in the wall. Try an upward arc
// before compressing the arm. The last cast is authoritative even during eased transitions.
import * as THREE from 'three';
import type { Ball } from '@dimforge/rapier3d-compat';
import { G } from '../core/g';
import { trestleReach } from '../world/trestles';
import { QUERY_WORLD } from '../core/physics';
import { clamp, damp, smoothstep } from '../core/math';

const vertical=new THREE.Vector3(0,1,0);
const rotation = {x:0,y:0,z:0,w:1};
const vec = new THREE.Vector3(), candidate = new THREE.Vector3();
const tries = [[1,.15],[0,0],[1,.3],[0,.22],[1,.48],[0,.47],[0,.73]];

/** A pull can descend a dune while the high shoulder ray still sees
 * open sky. Measure the highest angle from the boots to the sand under
 * the desired arm. Leave room for the metal set flush in the Caller. */
export function towClearance(feet:THREE.Vector3, eye:THREE.Vector3,
  terrain:{heightAt(x:number,z:number):number}) {
  const dx=eye.x-feet.x,dz=eye.z-feet.z;
  const span=Math.hypot(dx,dz);
  if(span<1)return 0;
  const y=feet.y+.062;
  const angle=Math.atan2(eye.y-y,span);
  const count=Math.min(48,Math.ceil(span/.32));
  let slope=0;
  for(let j=1;j<=count;j++) {
    const t=j/count;
    const ground=terrain.heightAt(feet.x+dx*t,feet.z+dz*t);
    slope=Math.max(slope,(ground-y)/(t*span));
  }
  if(slope<=0)return 0;
  return clamp((Math.atan(slope)+.044-angle)*1.08,0,.54);
}

/** Time at the present horizontal velocity that covers the remaining
 * eased roll over the next probe interval. Do not assume a further
 * step after the player can change direction again. */
export function rollLead(speed:number,left:number,span:number,end:number,power:number) {
  if(left<=0||speed<=0)return 0;
  const t=Math.min(span,left);
  const coast=Math.min(1,end/speed);
  return coast*t+(1-coast)*left*(1-(1-t/left)**(power+1))/(power+1);
}

export class CameraArm {
  private lens?: Ball;
  private shoulder = 1;
  private raise = 0;
  private length = 0;
  private lastClear = new THREE.Vector3();
  private haveClear = false;
  private near = .22;
  private readonly start = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  private readonly aheadStart = new THREE.Vector3();
  private clearance = 0;

  reset() {
    this.haveClear = false;
    this.raise = 0;
    this.shoulder = 1;
    this.length = 0;
  }

  private free(start: THREE.Vector3, goal: THREE.Vector3) {
    const delta = vec.subVectors(goal,start);
    const dist = delta.length();
    if (dist<.0001 || !this.lens) return dist;
    delta.multiplyScalar(1/dist);
    const hit = G.physics.castShape(start,rotation,delta,this.lens,.012,dist,false,undefined,QUERY_WORLD);
    const solid=hit ? Math.max(0,hit.time_of_impact-.04) : dist;
    return trestleReach(G.physics,start,delta,solid);
  }

  private blocked(p: THREE.Vector3) {
    return this.lens && !!G.physics.intersectionWithShape(p,rotation,this.lens,undefined,QUERY_WORLD);
  }

  private place(out: THREE.Vector3, scale: number, tilt: number) {
    this.side.copy(this.offset);
    if (tilt) this.side.applyAxisAngle(this.right,-tilt);
    out.copy(this.anchor).add(this.side).addScaledVector(this.right,scale*this.clearance);
    return out;
  }

  solve(origin: THREE.Vector3, anchor: THREE.Vector3, forward: THREE.Vector3, right: THREE.Vector3,
    shoulder: number, reach: number, dt: number, out: THREE.Vector3, tow = 0, duel = 0) {
    const c = G.camera;
    const corners = c.near * Math.hypot(1,Math.tan(c.fov*Math.PI/360)*Math.hypot(1,c.aspect));
    const r = Math.max(.22,Math.ceil(corners*20)/20);
    if (G.RAPIER && (!this.lens || this.near!==r)) {
      this.lens = new G.RAPIER.Ball(r);
      this.near = r;
    }
    this.start.copy(origin);
    this.anchor.copy(anchor);
    const turn=Math.atan2(this.right.z*right.x-this.right.x*right.z,this.right.dot(right));
    this.right.copy(right);
    this.clearance = shoulder;
    this.offset.copy(forward).multiplyScalar(-reach);
    const start = this.start;
    this.place(out,1,0);
    const overBank=tow>0&&G.motor&&G.terrain ? tow*towClearance(G.motor.pos,out,G.terrain) : 0;
    // At a low lock the lens is looking down over the hood. A cast
    // directly from the sternum grazes a waist-high rail at the start
    // of its sweep and retracts the entire arm. Travel to the eye first.
    // The short vertical leg must clear the same ball as the orbit.
    const lift=duel*smoothstep(.12,.42,-forward.y)*Math.min(.49,r+.2);
    if(lift>.001 && reach>2 && !this.blocked(start)) {
      candidate.copy(start);
      candidate.y+=lift;
      start.y+=this.free(start,candidate);
    }
    const full = start.distanceTo(out);
    let best = this.free(start,out);
    let tilt = 0, side = 1;
    const up = smoothstep(-.15,.085,forward.y);
    if (best < full-.1 && reach > 1.) {
      for (const [s,t] of tries) {
        if (t > .73*(1-up)) continue;
        this.place(candidate,s,t);
        const safe = this.free(start,candidate);
        const value = safe - reach*(t*.24 + (1-s)*.07);
        if (value <= best+.06) continue;
        best = value;
        side = s;
        tilt = t;
        if (safe >= candidate.distanceTo(start)-.015) break;
      }
    }
    const init = this.length<=0;
    if(tow>0 && !init) {
      // Gain the ridge quickly, then relax through the leap. The head
      // ray is still authoritative if a wall requires an earlier lift.
      const target=overBank*(1-up);
      tilt=Math.max(tilt,damp(this.raise,target,target>this.raise?29:7.5,dt));
    } else tilt=Math.max(tilt,overBank*(1-up));
    this.shoulder = init ? side : damp(this.shoulder,side,11,dt);
    this.raise = init ? tilt : this.raise + clamp(tilt-this.raise,-1.65*dt,2.5*dt);
    this.place(out,this.shoulder,this.raise);
    // A short uphill cast would shrink the shoulder to almost zero, placing
    // the grip behind the courier's head. Retain lateral clearance by moving
    // the goal before the final sweep, so no untested offset can touch a wall.
    if (up > 0 && reach > 1) {
      // Looking up, the sand cuts a straight boom to less than a metre.
      // Swing the camera out behind the casting arm. Construct the offset
      // in the lens plane so a shorter sweep still clears the lower centre,
      // with the player's aim ray parallel to the original one.
      const present = init ? best : Math.min(best, this.length + 3.8*dt);
      const short = up*(1-smoothstep(1.55,3.7,present));
      if(short>0 && shoulder!==0) {
        const halfH=Math.tan(c.fov*Math.PI/360);
        const side=clamp(halfH*c.aspect*.72,.205,.72)*clamp(shoulder/.32,-1,1);
        const low=halfH*(.33+.23*smoothstep(.34,.92,forward.y));
        vec.crossVectors(this.right,forward);
        candidate.copy(start).addScaledVector(forward,-reach)
          .addScaledVector(this.right,side*reach).addScaledVector(vec,low*reach);
        out.lerp(candidate,short);
      }
    }
    const dist = start.distanceTo(out);
    let limit = this.free(start,out);
    // A corner can cut a four-metre orbit to 15 cm in a single input
    // sample. Probe roughly a fifth of a second ahead (a quarter in a roll), then
    // budget the approach to that wall across the preceding frames.
    // Keep the current authoritative cast, including during reversals.
    if(!init && dt>0 && Math.abs(turn)>.002 && reach<8 && up<.52 && limit>1.05) {
      const physical=limit;
      const roll=G.motor?.state==='dodge' ? G.motor : undefined;
      const cap=roll?6.8:3.9;
      const speed=clamp(turn/dt,-cap,cap);
      const horizon=roll ? .264 : .198;
      for (let i=1;i<=6;i++) {
        const ease=i/6, ahead=ease*horizon;
        candidate.subVectors(out,start).applyAxisAngle(vertical,speed*ahead).add(start);
        // During a roll the orbit can move several metres before it
        // finishes turning. Include the decaying horizontal velocity in
        // the probe. The authoritative cast above still starts at the body.
        const probe=this.aheadStart.copy(start);
        if(roll) {
          const {x,z}=roll.vel,T=roll.tuning;
          const time=rollLead(Math.hypot(x,z),T.dodgeTime-roll.stateTime,ahead,T.dodgeEndSpeed,T.dodgeEase);
          candidate.x+=x*time; candidate.z+=z*time;
          probe.x+=x*time; probe.z+=z*time;
        }
        const predicted=this.free(probe,candidate);
        const allowance=ahead*(roll?12:18)+ease*ease*Math.max(0,reach-3.3)*(roll ? .33 : 1);
        limit=Math.min(limit,predicted+allowance);
      }
      // Ease a new prediction over several frames, never a current collision.
      if(roll)limit=Math.min(physical,Math.max(limit,this.length-21*dt));
    }
    const back = reach > 10 ? 11 : 3.8;
    this.length = init ? limit : Math.min(limit,this.length+back*dt,damp(this.length,limit,5,dt));
    out.lerpVectors(start,out,clamp(this.length/Math.max(.0001,dist),0,1));
    return this.raise;
  }

  // Also cover a first-person blend and a scripted shot, whose end need not be on the arm.
  validate(out: THREE.Vector3) {
    if (this.blocked(out)) {
      const d = this.start.distanceTo(out);
      const free = this.free(this.start,out);
      out.lerpVectors(this.start,out,Math.min(free/Math.max(.001,d),1));
      if (this.blocked(out)) {
        if (this.haveClear && this.lastClear.distanceToSquared(this.start)<36 && !this.blocked(this.lastClear)) {
          out.copy(this.lastClear);
        } else {
          out.copy(this.start);
          for (let i=0;i<12 && this.blocked(out);i++) out.y+=.25;
        }
      }
    }
    this.lastClear.copy(out);
    this.haveClear = true;
  }

  get reach() { return this.length; }
}
