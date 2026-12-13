// Lift the third-person boom above a low opponent in front of the
// courier's legs. These offsets never steer movement or acquire a lock.
import { G } from '../core/g';
import { angleDelta, clamp, smoothstep } from '../core/math';

export class LowMelee {
  yaw=0;
  pitch=0;
  private manual=0;
  private settle=0;
  reset(){ this.yaw=this.pitch=this.manual=this.settle=0; }

  update(camera:{yaw:number;pitch:number},dt:number,allow:boolean,input:number,reduced:boolean){
    const c=G.combat,m=G.motor,a=c?.softTarget;
    if(G.paused||dt<=0)return;
    this.manual=input>.0006 ? .21 : Math.max(0,this.manual-dt);
    this.settle=Math.max(0,this.settle-dt);
    let yaw=0,pitch=0;
    const near=allow&&c?.stance==='melee'&&!c.lockTarget&&
      !(c as {aimingLash?:boolean}).aimingLash&&
      (m.state==='ground'||m.state==='dodge'||m.state==='stagger');
    if(near&&a?.alive&&a.targetable&&!a.remove&&a.kind==='enemy'&&a.height<1.33){
      const x=a.pos.x-m.pos.x,z=a.pos.z-m.pos.z;
      const range=Math.hypot(x,z);
      const bearing=angleDelta(camera.yaw,Math.atan2(-x,-z));
      const forward=1-smoothstep(.18,.7,Math.abs(bearing));
      const low=1-smoothstep(.93,1.55,a.pos.y-m.pos.y+a.height*.55);
      const weight=(1-smoothstep(2.3,4.8,range))*forward*low*
        (1-smoothstep(.12,.44,camera.pitch));
      if(weight>.55)this.settle=.2;
      yaw=.39*weight;
      pitch=clamp(-.65-camera.pitch,-.57,0)*weight;
    }
    // During a cut or a turn across the pack, keep a steady shoulder.
    // Manual look then moves exactly the angle requested, even on impact.
    if(near&&this.settle>0&&(this.manual>0||yaw<this.yaw*.65))return;
    const rate=reduced?1.6:2.25;
    this.yaw+=clamp((yaw-this.yaw)*11,-rate,rate)*dt;
    this.pitch+=clamp((pitch-this.pitch)*11,-rate,rate)*dt;
  }
}
