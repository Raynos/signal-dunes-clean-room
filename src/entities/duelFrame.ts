// The orbit follows the bearing, the lens shares the frame. A fast foe crossing through the
// player's feet is allowed to pass underneath instead of instantly reversing the controls.
import * as THREE from 'three';
import { G } from '../core/g';
import { raycastWorld } from '../core/physics';
import { clamp, angleDelta, damp, smoothstep } from '../core/math';
import { COMBAT_TUNING } from '../combat/tuning';
import type { Enemy } from '../enemies/enemy';

const delta = new THREE.Vector3();
const centre = new THREE.Vector3();
export class DuelFrame {
  weight = 0;
  extra = 0;
  orbit = 0;
  private yawVel = 0;
  private manual = 0;
  private choosing = false;
  private saddleLift = 0;
  private id = -1;
  private aim = new THREE.Vector3();
  private contact?: THREE.Vector3;
  private correction=0;
  private pan = 0;
  private tilt = 0;
  private side = 1;
  private sweep = 0;
  private turnRoom = 0;
  private readonly offset = new THREE.Vector3();

  reset() {
    this.weight = this.manual = this.yawVel = this.extra = this.orbit = 0;
    this.contact=undefined;
    this.correction=this.pan=this.tilt=0;
    this.choosing=false;
    this.saddleLift=0;
    this.sweep=this.turnRoom=0;
    this.offset.set(0,0,0);
    this.id = -1;
  }

  update(camera: {yaw:number; pitch:number}, dt: number, allow: boolean, input: number, reduced: boolean, shoulderSide: number) {
    const c = G.combat;
    const enemy = c?.lockTarget;
    const m = G.motor;
    const enabled = allow && enemy?.alive && !enemy.remove && (enemy.targetable || ('trackable' in enemy && enemy.trackable));
    if (!enabled) {
      this.weight = damp(this.weight,0,12,dt);
      this.extra = damp(this.extra,0,8,dt);
      this.orbit = damp(this.orbit,0,10,dt);
      this.yawVel = 0;
      this.id = -1;
      this.correction=this.pan=this.tilt=0;
      this.contact=undefined;
      return;
    }
    const hold = (c as {aimingLash?:boolean}).aimingLash || m.state === 'grapple';
    const rider=enemy as Partial<Enemy>;
    const shoulder=rider.lashSocket;
    this.choosing=!!hold;
    if (this.id !== enemy.id) {
      this.id = enemy.id;
      this.correction=this.sweep=this.pan=this.tilt=0;
      this.manual = this.yawVel = this.saddleLift = 0;
      this.side = Math.sign(shoulderSide) || 1;
    }
    // While the button is down, leave the shoulder under the reticle.
    // On release follow the falling rider immediately. A real manual
    // correction or grapple still takes priority over the hard lock.
    if (input>.0006 || (hold && (!shoulder || m.state==='grapple'))) this.manual = .32;
    else this.manual = Math.max(0,this.manual-dt);
    // A flick can select another target. Small steering corrections,
    // including the last one on release, start at the visible reticle.
    if (!hold && dt>0 && input>COMBAT_TUNING.lockFlickRate*dt) this.correction=this.pan=this.tilt=0;
    const follow = hold ? 0 : 1-smoothstep(0,.24,this.manual);
    this.weight = damp(this.weight,1,10,dt);
    enemy.aimPoint(this.aim);
    // Frame a mounted catch high. As he drops, start looking toward
    // his landing before the courier's shoulder can hide it.
    const pose=rider.pose;
    const spread=pose?.unseat ? pose.action==='getup' ? 1-smoothstep(.06,.9,pose.actionT) :
      smoothstep(.01,.18,pose.actionT) : 0;
    const low=pose?.action==='down' ? spread*smoothstep(.17,.35,pose.actionT) : spread;
    const lift=low>0 ? -.87*low : shoulder ? clamp(shoulder.y-this.aim.y,0,1.8)*.68 : 0;
    this.saddleLift=damp(this.saddleLift,lift,10,dt);
    this.aim.y-=low*(rider.altitude??0);
    this.aim.y+=this.saddleLift;
    delta.subVectors(this.aim,m.pos);
    const range = Math.hypot(delta.x,delta.z);
    const near = 1-smoothstep(2,8,range);
    this.contact=follow>0 ? rider.castFocus : undefined;
    const width=this.contact ? 1.54*(1-smoothstep(.54,1,G.camera.aspect))*follow : 0;
    // A shoulder fills the view straight through the captain's low step.
    // Close the arm and look across that line once both feet are down.
    // Keep the player's steering yaw, the mounted catch and the fall intact.
    const inside=rider.eliteId==='captain_rusk' && !rider.mounted && !pose?.unseat &&
      c.stance==='melee' ? (1-smoothstep(2.65,5.8,range))*follow : 0;
    const normal=1.12+Math.min(1.8,enemy.radius*.46)+near*.72+width;
    const landscape=smoothstep(.72,1.35,G.camera.aspect);
    this.orbit=damp(this.orbit,inside*shoulderSide*(reduced?.18:.39),reduced?3.6:5,dt);
    this.extra = damp(this.extra,normal-(normal+.65-.61*landscape)*inside,6,dt);
    if (follow<.001) { this.yawVel = 0; return; }
    const land = smoothstep(.72,1.35,G.camera.aspect);
    const flank = shoulderSide*Math.min(.42+.24*spread,Math.atan2(.76+land*.72+(1.56-.72*land)*spread,range*.77+.75));
    const bearing = Math.atan2(-delta.x,-delta.z);
    let gap = angleDelta(camera.yaw,bearing+flank);
    if (Math.abs(gap)>2.85 && this.sweep<=.075) gap = Math.abs(gap)*this.side;
    else if (Math.abs(gap)>.1) this.side = Math.sign(gap);
    const yawMax = reduced ? 3.5 : this.sweep>.075 ? 4.2 : 6.8;
    const motion = smoothstep(.34,1.24,range);
    const rate = clamp(gap*(reduced?6:10),-yawMax,yawMax) * motion;
    this.yawVel = damp(this.yawVel,rate,20,dt);
    camera.yaw += clamp(this.yawVel*dt,-Math.abs(gap),Math.abs(gap))*follow;
    const slope = Math.atan2(delta.y-1.12,Math.max(3,range+1.75));
    let tilt = clamp(slope-.20-.13*near,-.81,.43);
    // Don't level out through a cart lip when automatic tracking returns.
    // Check the low line from the shell back toward the courier's shoulder.
    if (enemy.height <= 1.25 && range < 7 && range > 1 && G.physics) {
      const dy = m.pos.y+1.6-this.aim.y, d = Math.hypot(range,dy);
      const cover = raycastWorld(this.aim.x,this.aim.y,this.aim.z,-delta.x/d,dy/d,-delta.z/d,d-.1).hit;
      if (cover || this.sweep>.075) tilt = Math.min(tilt,-.66);
    }
    camera.pitch += clamp((tilt-camera.pitch)*7,-2.45,2.45)*dt*follow;
  }

  // Orbit a close pair around their midpoint during a sustained turn.
  // Move the end of the boom before its collision sweep. The courier still
  // steers by the exact requested yaw, including turns through a full circle.
  shareTurn(anchor: THREE.Vector3, right: THREE.Vector3, shoulder: number, yaw: number, dt: number, reduced: boolean) {
    const enemy = G.combat?.lockTarget;
    const active = this.id >= 0 && enemy?.id === this.id && !this.choosing &&
      enemy.height <= 1.25 && (G.combat.stance === 'none' || G.combat.stance === 'melee');
    // Releasing the stick can leave the target behind the courier. Give
    // automatic tracking time to finish the reverse turn before moving in.
    const returning = this.sweep > .075 && active &&
      Math.abs(angleDelta(G.cam.yaw,Math.atan2(G.motor.pos.x-this.aim.x,G.motor.pos.z-this.aim.z))) > .67;
    this.sweep = active && (this.manual > 0 || returning) ? Math.min(this.sweep + Math.abs(yaw),.32) : 0;
    delta.set(0,0,0);
    let room = 0;
    if (active && this.sweep) {
      delta.subVectors(this.aim,G.motor.pos);
      delta.y = 0;
      const distance = delta.length();
      const share = smoothstep(.075,.32,this.sweep) *
        smoothstep(1.1,2.9,distance) * (1-smoothstep(5.9,8.2,distance));
      delta.multiplyScalar(.515).addScaledVector(right,-shoulder).multiplyScalar(share);
      room = share * (1-smoothstep(.5,.92,G.camera.aspect)) * smoothstep(2.9,5,distance) * 1.18;
    }
    const ease = 1-Math.exp(-(reduced?5:9)*dt);
    this.turnRoom += (room-this.turnRoom)*ease;
    this.offset.lerp(delta,ease);
    if (this.offset.lengthSq()<1e-8) this.offset.set(0,0,0);
    anchor.add(this.offset);
    return this.turnRoom;
  }

  // Limit the finishing correction by the projected size of the frame. Let the player
  // inspect a hook or pick a different target without the lock stealing the reticle.
  compose(origin: THREE.Vector3, heading: THREE.Vector3, fov: number, dt: number) {
    if (this.id<0) return;
    const m = G.motor;
    const wide = Math.tan(fov*Math.PI/360)*G.camera.aspect;
    const y = Math.atan2(-heading.x,-heading.z);
    const p = Math.asin(clamp(heading.y,-1,1));
    // The lash picks from the displayed sight. Throwing away the current
    // pan on press can move that sight a quarter of a portrait screen in
    // one tick. Freeze its offset, never the heading or the player's input.
    if (this.choosing || this.manual>=.24 || dt<=0) {
      this.correction=0;
      // In a full hand turn the boom moves to the midpoint of the pair.
      // Relax the old shoulder bias as the orbit takes over.
      if (this.sweep>.075 && !this.choosing) {
        this.pan = damp(this.pan,0,9,dt);
        this.tilt = damp(this.tilt,0,9,dt);
      }
      this.applyFrame(heading,y,p);
      return;
    }
    centre.copy(m.pos);
    centre.y+=1.1;
    centre.lerp(this.aim,.38).sub(origin);
    const share = Math.atan(Math.min(.48,wide*.44));
    const pan = clamp(angleDelta(y,Math.atan2(-centre.x,-centre.z)),-share,share);
    const tilt = clamp(Math.atan2(centre.y,Math.hypot(centre.x,centre.z))-p,-.26,.25);
    const factor = this.weight;
    // A sidestep changes the bearing of the charged ground faster than
    // that of the caster. Use the spare side of the frame, never the
    // steering yaw. Release the ground again as the ribs open.
    const base=y+pan*factor;
    let correction=0;
    if(this.contact){
      const dx=this.contact.x-origin.x,dz=this.contact.z-origin.z;
      const bearing=angleDelta(base,Math.atan2(-dx,-dz));
      const margin=Math.atan(wide*.655);
      const share=Math.atan(Math.min(.24,wide*.48));
      correction=clamp(bearing-clamp(bearing,-margin,margin),-share,share)*
        (1-smoothstep(.99,1.42,Math.abs(bearing)));
    }
    this.correction=damp(this.correction,correction,this.contact?13:7,dt);
    // Return on the same curve as the steering lock. Consume just this
    // tick's fraction of the remaining correction at any frame rate.
    const blend = this.manual>0 ? 1-smoothstep(0,.24,this.manual)/smoothstep(0,.24,this.manual+dt) : 1;
    this.pan += ((pan+this.correction)*factor - this.pan)*blend;
    this.tilt += (tilt*factor*.84 - this.tilt)*blend;
    this.applyFrame(heading,y,p);
  }

  private applyFrame(heading: THREE.Vector3, y: number, p: number) {
    const yaw = y+this.pan, pitch = clamp(p+this.tilt,-1.55,1.55);
    heading.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
  }
}
