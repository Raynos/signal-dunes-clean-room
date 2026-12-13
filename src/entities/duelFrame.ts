// The orbit follows the bearing, the lens shares the frame. A fast foe crossing through the
// player's feet is allowed to pass underneath instead of instantly reversing the controls.
import * as THREE from 'three';
import { G } from '../core/g';
import { clamp, angleDelta, damp, smoothstep } from '../core/math';

const delta = new THREE.Vector3();
const centre = new THREE.Vector3();
export class DuelFrame {
  weight = 0;
  extra = 0;
  private yawVel = 0;
  private manual = 0;
  private id = -1;
  private aim = new THREE.Vector3();
  private side = 1;

  reset() {
    this.weight = this.manual = this.yawVel = this.extra = 0;
    this.id = -1;
  }

  update(camera: {yaw:number; pitch:number}, dt: number, allow: boolean, input: number, reduced: boolean) {
    const c = G.combat;
    const enemy = c?.lockTarget;
    const m = G.motor;
    const enabled = allow && enemy?.alive && !enemy.remove && (enemy.targetable || ('trackable' in enemy && enemy.trackable));
    if (!enabled) {
      this.weight = damp(this.weight,0,12,dt);
      this.extra = damp(this.extra,0,8,dt);
      this.yawVel = 0;
      this.id = -1;
      return;
    }
    const hold = (c as {aimingLash?:boolean}).aimingLash || m.state === 'grapple';
    if (this.id !== enemy.id) {
      this.id = enemy.id;
      this.manual = this.yawVel = 0;
      this.side = 1;
    }
    if (input>.0006 || hold) this.manual = .32;
    else this.manual = Math.max(0,this.manual-dt);
    const follow = hold ? 0 : 1-smoothstep(0,.24,this.manual);
    this.weight = damp(this.weight,1,10,dt);
    enemy.aimPoint(this.aim);
    delta.subVectors(this.aim,m.pos);
    const range = Math.hypot(delta.x,delta.z);
    const near = 1-smoothstep(2,8,range);
    this.extra = damp(this.extra,1.12+Math.min(1.8,enemy.radius*.46)+near*.72,6,dt);
    if (follow<.001) { this.yawVel = 0; return; }
    const land = smoothstep(.72,1.35,G.camera.aspect);
    const flank = Math.min(.42,Math.atan2(.76+land*.72,range*.77+.75));
    const bearing = Math.atan2(-delta.x,-delta.z);
    let gap = angleDelta(camera.yaw,bearing+flank);
    if (Math.abs(gap)>2.85) gap = Math.abs(gap)*this.side;
    else if (Math.abs(gap)>.1) this.side = Math.sign(gap);
    const yawMax = reduced ? 3.5 : 6.8;
    const motion = smoothstep(.34,1.24,range);
    const rate = clamp(gap*(reduced?6:10),-yawMax,yawMax) * motion;
    this.yawVel = damp(this.yawVel,rate,20,dt);
    camera.yaw += clamp(this.yawVel*dt,-Math.abs(gap),Math.abs(gap))*follow;
    const slope = Math.atan2(delta.y-1.12,Math.max(3,range+1.75));
    const tilt = clamp(slope-.20-.13*near,-.81,.43);
    camera.pitch += clamp((tilt-camera.pitch)*7,-2.45,2.45)*dt*follow;
  }

  // Limit the finishing correction by the projected size of the frame. Let the player
  // inspect a hook or pick a different target without the lock stealing the reticle.
  compose(origin: THREE.Vector3, heading: THREE.Vector3, fov: number, dt: number) {
    if (this.id<0 || this.manual>0 || dt<=0) return;
    const m = G.motor;
    const wide = Math.tan(fov*Math.PI/360)*G.camera.aspect;
    const y = Math.atan2(-heading.x,-heading.z);
    const p = Math.asin(clamp(heading.y,-1,1));
    centre.copy(m.pos);
    centre.y+=1.1;
    centre.lerp(this.aim,.38).sub(origin);
    const share = Math.atan(Math.min(.48,wide*.44));
    const pan = clamp(angleDelta(y,Math.atan2(-centre.x,-centre.z)),-share,share);
    const tilt = clamp(Math.atan2(centre.y,Math.hypot(centre.x,centre.z))-p,-.26,.25);
    const factor = this.weight * (1-smoothstep(0,.32,this.manual));
    const yaw = y+pan*factor;
    const pitch = p+tilt*factor*.84;
    heading.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
  }
}
