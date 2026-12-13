// Development-only inspection view, enabled with ?survey=tor or G.uzur.survey().
// Static geometry checks at the current instant. No ability, aim or cooldown
// tests and no future pose prediction. See docs/look/combat.md for the key.
import * as THREE from 'three';
import { G } from '../core/g';
import { HERO, isOpenGround } from '../core/openGround';
import { raycastWorld } from '../core/physics';
import { COMBAT_TUNING as T } from '../combat/tuning';
import type { PlayerMotor } from '../entities/playerMotor';
import type { UzurTor } from './uzurTor';
import { LIP_RANGE, type Stratum } from './shoulder';

const CYAN=0x37e4ff, MINT=0x16ff81, GOLD=0xffde3e, RED=0xff3354;
const PALE=0xf8fffa, VIOLET=0xc583ff, BLUE=0x6899ff;
const TAU=Math.PI*2, STEPS=24;
const count=12288;
const a=new THREE.Vector3(), b=new THREE.Vector3(), stop=new THREE.Vector3();
const ray=new THREE.Vector3(), tint=new THREE.Color();
const tail=new THREE.Vector3(), next=new THREE.Vector3();
const origin=new THREE.Vector3();

export class MountainSurvey {
  private readonly positions=new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly colours=new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly geom=new THREE.BufferGeometry();
  private readonly group=new THREE.Group();
  private readonly materials:THREE.LineBasicMaterial[]=[];
  private used=0;
  readonly clear:string[]=[];
  readonly blocked:string[]=[];
  readonly visible:string[]=[];
  constructor(scene:THREE.Scene) {
    this.geom.setAttribute('position',this.positions);
    this.geom.setAttribute('color',this.colours);
    for(const hidden of [true,false]){
      const material=new THREE.LineBasicMaterial({vertexColors:true,fog:false,
        transparent:true,opacity:hidden ? .24 : 1,depthWrite:false,
        depthFunc:hidden?THREE.GreaterDepth:THREE.LessEqualDepth});
      this.materials.push(material);
      const lines=new THREE.LineSegments(this.geom,material);
      lines.frustumCulled=false;
      lines.renderOrder=hidden?38:39;
      this.group.add(lines);
    }
    this.group.name='Survey • shoulder, exits, zones and casts';
    scene.add(this.group);
  }
  dispose(){
    this.group.removeFromParent();
    this.geom.dispose();
    for(const m of this.materials)m.dispose();
  }
  private line(v:THREE.Vector3,w:THREE.Vector3,col:number) {
    if(this.used+1>=count)return;
    tint.setHex(col);
    for(const point of [v,w]){
      this.positions.setXYZ(this.used,point.x,point.y,point.z);
      this.colours.setXYZ(this.used++,tint.r,tint.g,tint.b);
    }
  }
  private circle(v:THREE.Vector3,r:number,col:number,axis=1,tilt?:THREE.Matrix4) {
    for(let i=0;i<=STEPS;i++){
      const x=r*Math.cos(i*TAU/STEPS),y=r*Math.sin(i*TAU/STEPS);
      next.set(axis===0?0:x,axis===1?0:y,axis===1?y:axis===0?x:0);
      next.add(v);
      if(tilt)next.applyMatrix4(tilt);
      if(i)this.line(tail,next,col);
      tail.copy(next);
    }
  }
  private sphere(v:THREE.Vector3,r:number,c:number){
    for(let i=0;i<3;i++)this.circle(v,r,c,i);
  }
  private exit(v:THREE.Vector3,id:string,col:number) {
    const open=isOpenGround(v.x,v.y+.11,v.z);
    if(!open)this.blocked.push(id);
    const c=open?col:RED;
    for(let i=0;i<4;i++){
      const dx=HERO.radius*Math.sin(i*TAU/4),dz=HERO.radius*Math.cos(i*TAU/4);
      a.set(v.x+dx,v.y+.04,v.z+dz);
      b.copy(a); b.y+=2*HERO.feet;
      this.line(a,b,c);
    }
    this.circle(v,HERO.radius,c);
    b.copy(v); b.y+=2*HERO.feet;
    this.circle(b,HERO.radius,c);
  }
  private bed(owner:UzurTor,layer:Stratum) {
    const sh=owner.shoulder;
    const here=layer===sh.support;
    const col=here?PALE:CYAN;
    let prev=layer.top.at(-1)!;
    for(const v of layer.top){
      a.copy(prev).applyMatrix4(sh.matrix);
      b.copy(v).applyMatrix4(sh.matrix);
      this.line(a,b,col);
      prev=v;
    }
    this.circle(layer.base,2.85,VIOLET,2,sh.matrix);
    this.exit(layer.landing,layer.id,col);
    if(here)return;
    const grip=layer.grip;
    const inRange=Math.hypot(grip.x-origin.x,grip.z-origin.z)<=LIP_RANGE &&
        grip.y-origin.y<=(layer.maxRise??T.grappleMaxRise);
    const clear=inRange && layer.visible();
    this.sphere(grip,.58,clear?MINT:inRange?RED:BLUE);
    if(!clear)return;
    this.clear.push(layer.id);
    this.line(origin,grip,MINT);
    // Integrate the pull direction from the actual feet, one metre at
    // a time. Steering, collisions and movement of the target are omitted.
    const tuning=(G.motor as PlayerMotor).tuning;
    if(!tuning)return;
    a.copy(G.motor.pos);
    for(let i=0;i<60;i++){
      ray.subVectors(layer.landing,a);
      const length=ray.length();
      if(length<tuning.grappleArrive)break;
      ray.y+=Math.min(25,length)*tuning.grappleArc;
      b.copy(a).addScaledVector(ray.normalize(),Math.min(length,1));
      this.line(a,b,GOLD);
      a.copy(b);
    }
  }
  private zones(owner:UzurTor) {
    for(const core of owner.cores)if(!core.broken){
      for(const zone of core.zones){
        if(!zone.active && zone!==core.zone)continue;
        const d=ray.subVectors(zone.center,origin).length()-zone.radius;
        ray.normalize();
        const hit=d>0 && raycastWorld(origin.x,origin.y,origin.z,ray.x,ray.y,ray.z,d);
        const solid=hit && hit.hit;
        if(zone.active && !solid)this.visible.push(core.def.id+'/'+zone.id);
        const colour=!zone.active?VIOLET:solid?RED:GOLD;
        this.sphere(zone.center,zone.radius,colour);
        if(solid && zone.active){
          stop.copy(origin).addScaledVector(ray,hit.t);
          this.sphere(stop,.24,RED);
          this.line(stop,zone.center,RED);
        }
      }
    }
  }
  update(owner:UzurTor) {
    this.used=this.clear.length=this.blocked.length=this.visible.length=0;
    this.group.visible=!!G.motor && owner.state!=='dormant';
    if(!this.group.visible)return;
    origin.copy(G.motor.pos);
    origin.y+=T.whipHandHeight;
    for(const bed of owner.shoulder.beds)if(bed.active)this.bed(owner,bed);
    for(let i=0;i<4;i++)this.circle(owner.contacts[i],2.7,owner.planted[i]?MINT:BLUE);
    this.zones(owner);
    this.geom.setDrawRange(0,this.used);
    for(const attr of [this.positions,this.colours]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,this.used*3);
      attr.needsUpdate=true;
    }
  }
}
