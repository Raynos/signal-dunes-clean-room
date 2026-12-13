// Released beds on the moving mountain. Positions are metres in CHEST space.
// With the sternum lowered, +Z is the upper face of the bed. One transform
// feeds the real hulls, drawing, feet, both ends of the cast and the exit.
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Collider, RigidBody } from '@dimforge/rapier3d-compat';
import { G } from '../core/g';
import { GROUPS_STATIC, raycastWorld } from '../core/physics';
import type { PlayerMotor } from '../entities/playerMotor';
import type { Combat } from '../combat/combat';
import { ShoulderStone } from '../render/shoulderStone';
import { smooth } from './uzurPose';
import type { UzurTor } from './uzurTor';

// Anchored in a neighbouring mass, never a floating platform. Steps around the
// front of the neck stay out of the air corridor from the previous grip.
export const LIP_RANGE=27;
const OUTER_REACH=47;
const ROOTS:Record<string,number[]>={
  rib:[24,18,-13],cleft:[34,33,-9],cheek:[10,44,-2],
  brow:[21,29,11],elbow:[39,29,-8],band:[37,24,2],
  shoulder:[31,24,7],saddle:[12,23,12],gap:[0,32,12],
};

const BEDS = [
  // key, prompt, centre, horizontal half extents, grip direction (in the XY plane)
  ['rib','Loose rib',19,23,-29.5,5.6,4.8,0,1],
  ['cleft','Cleft',24,44,-17.5,6,5.3,0,-1],
  ['cheek','Cheek',22,58,4.5,5.2,5.6,0,-1],
  ['brow','Brow',30,45,18.5,6,5.4,0,1],
  ['elbow','Elbow',55,44,-8,5.4,6.4,1,0],
  ['band','Dark band',51,26,12,6.3,6.2,1,0],
  ['shoulder','Shoulder',31,29,24,8.4,5.4,.72,.64],
  ['saddle','Saddle',12,31,26,7.4,5.6,1,0],
  ['gap','The gap',0,34,29,5,5.5,0,0],
] as const;
type BedDef = typeof BEDS[number];
const at=new Vector3(), local=new Vector3(), scale=new Vector3();
const rotation=new Quaternion(), delta=new Vector3();
const outline=[[-1,-.4],[-.69,-.88],[-.16,-1],[.59,-.91],[.96,-.62],[1,.47],[.54,.93],[-.52,1],[-.93,.64]];
const weight=new Vector3();

export class Stratum {
  readonly id:string;
  readonly base=new Vector3();
  readonly gripLocal=new Vector3();
  readonly centre=new Vector3();
  readonly landing=new Vector3();
  readonly footfall=new Vector3();
  readonly grip=new Vector3();
  readonly top:Vector3[]=[];
  readonly baseRing:Vector3[]=[];
  readonly keel:Vector3[]=[];
  readonly joint:Vector3[]=[];
  readonly heel:Vector3[]=[];
  readonly hull:number[]=[];
  readonly anchorHull:number[]=[];
  anchorCol:Collider|null=null;
  col:Collider|null=null;
  active=false;
  remove?:()=>void;
  /** Grip-to-ground height varies by a full dune as the mountain turns.
   * Give the two ground launches the whole already visible length. */
  get maxRise() {
    return this.def[0]==='elbow' || this.def[0]==='rib' ? OUTER_REACH : undefined;
  }
  constructor(readonly index:number,readonly side:number,readonly def:BedDef) {
    const [key,,cx,cy,z,w,h,edge,fore]=def;
    this.id=key+(side<0?'_l':side>0?'_r':'');
    this.base.set(cx*side,cy,z);
    this.gripLocal.set(this.base.x+edge*side*w,this.base.y+fore*h,z+0.38);
    // A hewn face with an irregular, bevelled lower edge. Its simple convex
    // outline matches the physical solid. The full upper area is walkable.
    // The rib hangs from its rear edge. A full-width root would fill the
    // lens when looking across to the heart, and obstruct the diagonal.
    const [ax,ay,az]=ROOTS[key];
    const root=new Vector3(ax*side,ay,az);
    const anchor=this.base.clone();
    const hanging=key==='rib' || key==='cleft';
    if(hanging)anchor.add(key==='rib'?new Vector3(1.7*side,-4.26,-1.4):new Vector3(5.1*side,-.8,-1.4));
    for(let i=0;i<outline.length;i++){
      const [x,y]=outline[i],t=Math.sin(i*5.3+index*3+side);
      const dx=x*w,dy=y*h;
      const a=this.base.clone().add(new Vector3(dx,dy,0));
      const b=this.base.clone().add(new Vector3(dx*0.81-side*0.75,dy*0.83+0.42,-2.35+0.55*t));
      this.top.push(a);
      this.baseRing.push(b);
      const bottom=b.clone().lerp(this.base,.52+.13*t);
      bottom.z=b.z-1.02-.42*t;
      this.keel.push(bottom);
      const j=hanging?b.clone().sub(this.base).multiplyScalar(.26).add(anchor):b.clone().lerp(this.base,.18);
      const foot=b.clone().sub(this.base).multiplyScalar((hanging?.3:.69)+t*.061).add(root);
      this.joint.push(j);
      this.heel.push(foot);
      this.hull.push(a.x,a.y,a.z,b.x,b.y,b.z,bottom.x,bottom.y,bottom.z);
      this.anchorHull.push(j.x,j.y,j.z,foot.x,foot.y,foot.z);
    }
  }
  update(m:Matrix4) {
    this.centre.copy(this.base).applyMatrix4(m);
    this.grip.copy(this.gripLocal).applyMatrix4(m);
    // Pull toward the near edge so a low cast climbs past it instead of
    // catching on the underside. Momentum on release carries over the lip.
    this.landing.lerpVectors(this.gripLocal,this.base,0.37);
    this.footfall.copy(this.landing);
    this.footfall.z=this.base.z;
    this.footfall.applyMatrix4(m);
    this.landing.applyMatrix4(m);
  }
  contains(v:Vector3,slack=0.06) {
    for(let i=0;i<this.top.length;i++) {
      const a=this.top[i],b=this.top[(i+1)%this.top.length];
      if((b.x-a.x)*(v.y-a.y)-(b.y-a.y)*(v.x-a.x)<-slack*Math.hypot(b.x-a.x,b.y-a.y))return false;
    }
    return true;
  }
  visible() {
    const m=G.motor;
    if(!m?.pos)return false;
    at.copy(m.pos);
    at.y+=1.45;
    const d=delta.subVectors(this.grip,at).length();
    if(d<3 || d>OUTER_REACH)return false;
    if(!G.physics)return true;
    delta.multiplyScalar(1/d);
    return !raycastWorld(at.x,at.y,at.z,delta.x,delta.y,delta.z,d-(this.side?3.4:5.75)).hit;
  }
}

export class Shoulder {
  readonly beds:Stratum[]=[];
  private artist?:ShoulderStone;
  fold=0;
  readonly normal=new Vector3(0,1,0);
  readonly velocity=new Vector3();
  readonly feet=new Vector3();
  readonly matrix=new Matrix4();
  readonly inverse=new Matrix4();
  private body:RigidBody|null=null;
  support:Stratum|null=null;
  transfer:Stratum|null=null;
  get braced(){
    const b=this.support;
    if(!b)return false;
    // In the lee of the folding bed, or already under the fork.
    return !b.side || Math.hypot(this.feet.x-b.base.x,this.feet.y-b.base.y)<2.85;
  }
  get escaping(){
    return !!this.transfer && G.motor?.state==='grapple' && (G.motor.stateTime??0)>0.12;
  }
  enabled=false;
  transfers=0;
  releases=0;
  maxStep=0;

  constructor(readonly owner:UzurTor) {
    for(let i=0;i<BEDS.length;i++) {
      for(const side of (i===BEDS.length-1?[0]:[-1,1]))this.beds.push(new Stratum(i,side,BEDS[i]));
    }
  }
  find(id:string) {return this.beds.find(b=>b.id===id)!;}

  init() {
    if(G.sleeperRig?.root?.parent)this.artist=new ShoulderStone(G.sleeperRig,this);
    const world=G.physics,R=G.RAPIER;
    if(R && world)this.body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
    const combat=G.combat as Combat|undefined;
    for(const bed of this.beds){
      if(this.body){
        const hull=R.ColliderDesc.convexHull(new Float32Array(bed.hull));
        if(!hull)throw new Error('Missing bed '+bed.id);
        bed.col=world.createCollider(hull.setCollisionGroups(GROUPS_STATIC),this.body);
        bed.col.setEnabled(false);
        const anchor=R.ColliderDesc.convexHull(new Float32Array(bed.anchorHull));
        if(anchor){
          bed.anchorCol=world.createCollider(anchor.setCollisionGroups(GROUPS_STATIC),this.body);
          bed.anchorCol.setEnabled(false);
        }
      }
      bed.remove=combat?.addAnchor?.({
        id:'uzur_'+bed.id,label:bed.def[1],pos:bed.grip,landing:bed.landing,
        radius:1.27,range:LIP_RANGE,maxRise:bed.maxRise,popUp:0.61,
        available:()=>bed.active && this.support!==bed && this.owner.state==='fight',
        visible:()=>bed.visible(),
        catch:()=>{
          this.transfer=bed;
          this.transfers++;
          G.player?.shelterLanding?.(4.5);
          return false;
        },
      });
    }
  }

  /** Keep tension on the rope when the bed is folding under it. An ordinary
   * pop is relative to the world and the floor can fall faster than the rider. */
  lowering(landing:Vector3|null,committed:boolean) {
    const b=this.transfer,move=this.owner.move;
    if(!b?.active || b.landing!==landing)return null;
    if(committed || move==='shrug' || move==='roar' || move==='enter3')return b.footfall;
    return null;
  }

  private touched() {
    const m=G.motor;
    if (!this.enabled || !m?.grounded || !G.player?.alive || m.state==='external' || m.state==='grapple')return null;
    local.copy(m.pos).applyMatrix4(this.inverse);
    for(const bed of this.beds) {
      if(bed.active && Math.abs(local.z-bed.base.z)<0.24 && bed.contains(local))return bed;
    }
    return null;
  }

  /** Sample contact in last frame's basis, then transport exactly once. Direct
   * kinematic placement is intentional: motor and physics have both ticked.
   * Before the next motor tick its queries must see this new transformation. */
  update(dt:number) {
    const u=this.owner,m=G.motor as PlayerMotor;
    this.fold=u.move==='shrug'?smooth(u.moveT/.96)*smooth((3.9-u.moveT)/1.18):0;
    const on=(u.state==='fight' || u.state==='heart') && u.phase>=2 && (u.move!=='enter2' || u.moveT>6);
    if(!on) {
      if(this.enabled)this.clear();
      return;
    }
    const riding=this.touched();
    this.matrix.copy(u.skel.bones.chest.matrixWorld);
    this.inverse.copy(this.matrix).invert();
    this.normal.set(0,0,1).transformDirection(this.matrix);
    this.matrix.decompose(at,rotation,scale);
    this.body?.setTranslation(at,true);
    this.body?.setRotation(rotation,true);
    for(const b of this.beds) {
      b.update(this.matrix);
      const active=u.phase===3 || (b.index===0 && u.cores[b.side===-1?4:5].broken);
      if(active!==b.active) {
        b.active=active;
        b.col?.setEnabled(active);
        b.anchorCol?.setEnabled(active);
      }
    }
    this.enabled=true;
    G.physics?.propagateModifiedBodyPositionsToColliders?.();
    if(m?.state!=='grapple')this.transfer=null;
    if(riding && riding.active){
      local.z=riding.base.z;
      this.feet.copy(local);
      weight.copy(local).applyMatrix4(this.matrix);
      this.velocity.subVectors(weight,m.pos);
      const dist=this.velocity.length();
      if(dist>5) {
        this.detach();
        return;
      }
      this.maxStep=Math.max(this.maxStep,dist);
      this.velocity.multiplyScalar(1/Math.max(dt,1e-4)).clampLength(0,13);
      this.support=riding;
      m.carryByRock(weight,this.normal);
    }else if(this.support) {
      if(m && !m.grounded && m.state==='air' && G.player?.alive) {
        this.releases++;
        m.impulse(this.velocity.x,this.velocity.y,this.velocity.z);
        G.player.shelterLanding?.(4.5);
      }
      this.support=null;
      this.velocity.set(0,0,0);
    }
    this.artist?.update();
  }
  detach(){
    this.transfer=this.support=null;
    this.velocity.set(0,0,0);
  }
  clear() {
    this.detach();
    this.enabled=false;
    this.artist?.update();
    for(const b of this.beds) {
      if(b.active){b.col?.setEnabled(false); b.anchorCol?.setEnabled(false);}
      b.active=false;
    }
  }
  dispose() {
    this.clear();
    this.artist?.dispose();
    for(const b of this.beds)b.remove?.();
    if(this.body)G.physics?.removeRigidBody(this.body);
    this.body=null;
  }
}
