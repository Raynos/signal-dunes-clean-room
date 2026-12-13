// Each foot transfers load to the other three. Front knuckles plough a
// rideable bank out to the side. At the back a fresh face unfolds at boot
// height when the shin bears weight. A strike there belongs to that core.
import { Vector3 } from 'three';
import { G } from '../core/g';
import { clamp01, damp } from '../core/math';
import type { HitZone } from '../entities/actor';
import type { UzurTor } from './uzurTor';
import { type FullPose, SWING_LIMB } from './uzurPose';
import { fx, shakeAt } from './util';

const ramPoint=new Vector3();

class Foot {
  readonly at=new Vector3();
  readonly heel=new Vector3();
  readonly edge:HitZone={id:'heel',center:this.heel,radius:3.38,mult:2.64,active:false};
  armed=false;
  age=10;
  recoil=0;
  down=0;
  flare=0;
  strikes=0;
  banks=0;
  dx=0;
  dz=0;
  fall=0;
  constructor(readonly index:number){}
}

export class Bearing {
  readonly feet=[0,1,2,3].map(i=>new Foot(i));
  private sway=0;
  private brace=0;
  private impactWait=0;
  constructor(private readonly u:UzurTor){}
  init(){
    for(const f of this.feet)if(f.index>=2)this.u.cores[f.index].zones.push(f.edge);
  }
  reset() {
    this.sway=this.brace=this.impactWait=0;
    for(const f of this.feet) {
      f.age=10;
      f.recoil=0;
      f.fall=f.flare=f.down=0;
      f.armed=f.edge.active=false;
    }
  }

  /** Leave a broken support down longer and hurry through its lift. */
  cadence(gait:number) {
    const i=SWING_LIMB[Math.floor(gait)],weak=this.u.limbWeak;
    if(weak[i])return 1.38;
    if(weak[i^1])return .79;
    return 1;
  }

  pose(p:FullPose,dt:number) {
    const w=this.u.limbWeak;
    const left=Number(w[0])+Number(w[2]);
    const right=Number(w[1])+Number(w[3]);
    const front=Number(w[0])+Number(w[1]);
    const back=Number(w[2])+Number(w[3]);
    this.sway=damp(this.sway,(right-left)*.034,2.74,dt);
    this.brace=damp(this.brace,(front-back)*.037,2.74,dt);
    p.pelvis[2]+=this.sway;
    p.spine[2]+=this.sway*.57;
    p.chest[2]-=this.sway*.36;
    p.spine[0]-=this.brace;
    p.hipY-=(left+right)*.57;
  }

  update(dt:number,lift:number[]) {
    const u=this.u;
    if(u.state!=='fight' || u.phase!==1) {
      for(const f of this.feet) f.edge.active=false;
      return;
    }
    this.impactWait=Math.max(0,this.impactWait-dt);
    const walking=u.move==='walk';
    for(const f of this.feet) {
      const i=f.index,side=(i&1)?1:-1;
      const c=u.cores[i],a=u.contacts[i];
      const ground=G.terrain.heightAt(a.x,a.z);
      f.age+=dt;
      f.recoil=Math.max(0,f.recoil-dt);
      if(walking && lift[i]>(c.broken?.22:.52))f.armed=true;
      if(!walking)f.armed=false;
      if(walking && f.armed && lift[i]<.18 && f.age>.8 && a.y-ground<4.2) {
        f.armed=false;
        this.land(f);
      }
      f.fall=clamp01(1-(a.y-ground-1)/8);
      if(i>=2) {
        // The surface directly behind the heel moves from the stride to
        // the ground and remains visible as the other three feet pass.
        const low=lift[i]<.15 && f.fall>.43 && !c.broken;
        f.flare=damp(f.flare,low?1:0,low?5.7:7.5,dt);
        const b=u.yaw+side*.88;
        f.dx=Math.sin(b);
        f.dz=Math.cos(b);
        const x=a.x+f.dx*(8+f.flare*10),z=a.z+f.dz*(8+f.flare*10);
        const y=G.terrain.heightAt(x,z);
        f.heel.set(x,y+2.17+Math.max(0,a.y-ground)*.29,z);
        f.edge.active=c.exposed && f.flare>.47;
      }
      const pressure=(f.age<2.12 && f.fall>.48) || f.edge.active;
      c.loaded=pressure;
      if(pressure)f.down+=dt;
      if(!c.broken && f.fall>.44 && this.impactWait<=0)this.ram(f);
      if(u.phase!==1)return;
    }
  }

  land(f:Foot) {
    const u=this.u;
    const i=f.index;
    const a=u.contacts[i],g=G.terrain.heightAt(a.x,a.z);
    f.age=0;
    f.strikes++;
    f.at.set(a.x,g,a.z);
    fx('uzur_step',a.x,g,a.z,i+1);
    fx('sand_burst',a.x,g,a.z,u.limbWeak[i]?1.61:3.54);
    shakeAt(u.limbWeak[i]?.19:.33,a.x,a.z,146,.63);
    if(i<2)this.push(i,a.x,a.z,u.limbWeak[i]?.57:1);
  }

  push(i:number,x:number,z:number,k:number) {
    const u=this.u;
    const yaw=u.yaw+(i===0?1:-1)*1.12;
    const dx=-Math.sin(yaw),dz=-Math.cos(yaw);
    for(const r of [9,14,19]) {
      const w=G.wakes?.cut({kind:'stomp',source:u.body.id,x:x+dx*r,z:z+dz*r,yaw,
        height:1.69*k,width:8.24,length:32,speed:18,linger:4.51,bend:i===0?-2.82:2.82,crossRoad:true});
      if(w) {this.feet[i].banks++;break;}
    }
  }

  private ram(f:Foot) {
    const s=G.singer;
    if(!s?.hasPlayer || !s.ramTarget)return;
    const u=this.u,i=f.index,c=u.cores[i];
    const a=u.contacts[i];
    ramPoint.set(a.x,G.terrain.heightAt(a.x,a.z)+5.42,a.z);
    const ground=s.ramTarget(ramPoint,13.4);
    if(!ground) {
      const head=s.segments?.[0];
      if(i>=2 || !s.riding || !head || !u.wristContact(i,head.pos,head.radius,ramPoint))return;
      if(!s.ramTarget(ramPoint,0))return;
    }
    this.impactWait=2.33;
    f.recoil=3.3;
    u.log.rams++;
    const speed=clamp01(((s.lastRamSpeed||18)-12)/16);
    c.forceDamage(c.maxHp*(.17+.079*speed+(c.loaded?.048:0)));
    if(ground)fx('stone_chips',a.x,a.y+3,a.z,5);
    else fx('stone_chips',ramPoint.x,ramPoint.y,ramPoint.z,5);
    shakeAt(.83,a.x,a.z,154,.82);
  }
}
