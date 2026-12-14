// A single transverse cut. Its bearing is chosen before the tell and never
// follows the player. The mouth can sway. The strip on the ground cannot.
import { Vector3 } from 'three';
import { evaded } from '../combat/evade';
import { G } from '../core/g';
import { clamp, clamp01 } from '../core/math';
import { wakeSample } from '../combat/wakes';
import { P, fx, hurtPlayerPercent, shakeAt } from './util';
import type { UzurTor } from './uzurTor';
import { UZUR_TOR } from '../rpg/enemyStats';

export class SignalSweep {
  private readonly sample=wakeSample();
  readonly start=new Vector3();
  readonly centre=new Vector3();
  readonly end=new Vector3();
  readonly head=new Vector3();
  dx=0;
  dz=0;
  halfWidth=12;
  halfLength=34;
  time=0;
  warn=0;
  travel=0;
  caravan=false;
  active=false;
  /** The surviving crystal that sounds and feeds this cut. Its side
   * can differ from the direction of travel after the first break. */
  source=4;
  private crossed=false;
  private started=false;
  private lastU=0;
  result:'clear'|'dive'|'back'|'lee'|'dodge'|'hit'='clear';

  constructor(private u:UzurTor){}

  open(x:number,z:number,dx:number,dz:number,windup:number,travel:number,caravan=false) {
    this.clear();
    this.warn=windup;
    this.travel=travel;
    this.halfLength=caravan?34:46;
    this.halfWidth=caravan?13:10;
    this.dx=dx;
    this.dz=dz;
    this.time=this.lastU=0;
    this.result='clear';
    this.active=true;
    this.started=this.crossed=false;
    this.caravan=caravan;
    this.centre.set(x,G.terrain.heightAt(x,z),z);
    this.point(0,0,this.start);
    this.point(1,0,this.end);
    this.head.copy(this.start);
    const first=dx*Math.cos(this.u.yaw)-dz*Math.sin(this.u.yaw)>0?4:5;
    this.source=this.u.cores[first].broken?9-first:first;
    const c=this.u.cores[this.source];
    fx('uzur_charge',c.center.x,c.center.y,c.center.z,c.index+1);
    G.events?.emit('combat:swing',{attacker:this.u.body,weapon:'signal_beam',combo:0,heavy:true});
  }

  point(u:number,side:number,out:Vector3) {
    const d=this.halfLength*(2*u-1);
    const x=clamp(this.centre.x+this.dx*d-this.dz*side,-246,246);
    const z=clamp(this.centre.z+this.dz*d+this.dx*side,-246,246);
    out.set(x,G.terrain.heightAt(x,z)+.13,z);
    return out;
  }

  /** A load within the opening warning must not start the road timer again. */
  resumeRoad(elapsed:number) {
    this.open(-22,-86,0,1,1.9,2.8,true);
    this.time=elapsed;
    this.lastU=this.progress;
    if(this.time>this.warn)this.started=true;
    if(elapsed>=3.3)this.crossed=true;
  }

  get burning(){return this.active && this.time>=this.warn;}
  get progress(){return clamp01((this.time-this.warn)/this.travel);}

  update(dt:number) {
    if(!this.active)return;
    this.time+=dt;
    const m=this.u.mouth;
    this.u.skel.point('head',0,8.44,-11.25,m);
    if(!this.burning)return;
    const k=this.progress;
    const h=this.point(k,0,this.head);
    this.u.beamHit.copy(h);
    if(!this.started){
      this.started=true;
      G.wakes?.cut({
        kind:'sweep',source:this.u.body.id,x:this.start.x,z:this.start.z,
        length:this.halfLength*2,width:7.2,height:1.76,linger:5.4,
        speed:2*this.halfLength/this.travel,yaw:Math.atan2(-this.dx,-this.dz),crossRoad:true,
      });
      shakeAt(.18,h.x,h.z,88,.6);
    }
    G.events?.emit('boss:beam',{on:true,x:m.x,y:m.y,z:m.z,tx:h.x,ty:h.y,tz:h.z,w:2*this.halfWidth});
    this.contact(k);
    this.lastU=k;
    if(k>=1)this.clear();
  }

  private contact(u:number) {
    if(this.crossed || !P.alive || this.u.onBoard)return;
    const x=P.x-this.centre.x,z=P.z-this.centre.z;
    const side=Math.abs(z*this.dx-x*this.dz);
    const along=x*this.dx+z*this.dz;
    if(side>this.halfWidth || along < (this.lastU*2-1)*this.halfLength-.54 ||
      along > (u*2-1)*this.halfLength+.54)return;
    this.crossed=true;
    if(P.diving){this.result='dive';return;}
    const bank=G.wakes?.sample(P.x,P.z,this.sample);
    const rise=P.y-G.terrain.heightAt(P.x,P.z);
    if(rise< -1.1)return;
    if(!G.singer?.riding) {
      if(bank?.sheltered && rise<1.14){this.result='lee';return;}
      if(rise>1.24){this.result='back';return;}
    }
    if(P.invulnerable){evaded(this.u.body);this.result='dodge';return;}
    const damage=UZUR_TOR.attacks.signal_beam*(this.caravan?.7:1.1);
    if(hurtPlayerPercent(this.u.body,damage,'shock',this.u.body.level,
      {dirX:this.dx,dirZ:this.dz,knockback:5,stagger:.36}))this.result='hit';
  }

  clear() {
    if(!this.active)return;
    this.active=false;
    G.events?.emit('boss:beam',{on:false,x:0,y:0,z:0,tx:0,ty:0,tz:0,w:0});
  }
}
