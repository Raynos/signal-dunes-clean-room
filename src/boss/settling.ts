// The stone outline drives both the framing of the fall and the places
// where material comes away. Points remain in the coordinate system of their
// original bone until release. None of this draws on the damage RNG.
import { Vector3 as V } from 'three';
import { G } from '../core/g';
import { clamp,clamp01,mulberry32 } from '../core/math';
import { POSE_COLLAPSE,POSE_KNEEL,type BoneName,type Pose } from '../entities/sleeperRig';
import { BONE_NAMES,BossSkeleton } from './skeleton';
import { copyPose,lerpPose,newPose } from './uzurPose';
import type { UzurTor } from './uzurTor';
import { fx } from './util';

const order:BoneName[]=['chest','head','armL','armR','handL','foreR','pelvis'];
const beats=[.31,.73,1.38,1.72,2.34,2.62,3.37];
const point=new V(),eye=new V(),right=new V(),up=new V(),seed=new V(),axis=new V();
const sanctuaries=[
  // Town, Vigil, Pilgrim rest, Sink, the four working spires.
  [-8,14,55],[62,-148,19],[55,-140,12],[64,96,25],
  [-176,196,10],[-128,-118,10],[176,172,10],[142,-52,10],
] as const;

function mirrored(pose:Pose){
  const target=newPose();
  copyPose(target,pose);
  for(const name of BONE_NAMES) {
    const opposite=name.replace(/[LR]$/,s=>s==='R'?'L':'R') as BoneName;
    const [pitch,yaw,roll]=pose[opposite]??[0,0,0];
    target[name]=[pitch,-yaw,-roll];
  }
  return target;
}

// A reaching hand, its mirror, then a folded brace for a tighter landing.
const folded:Pose={...POSE_COLLAPSE,pelvis:[-1.11,0,.18],spine:[-.36,0,.08],
  chest:[-.18,0,.04],armL:[2.19,0,-.45],armR:[2.38,0,.41],
  foreL:[1.82,-.46,.26],foreR:[1.52,.5,-.42]};
const options=[POSE_COLLAPSE,mirrored(POSE_COLLAPSE),folded,mirrored(folded)];

type Corner={bone:BoneName;local:V;world:V};
type Shot={active:boolean;look:V;pos:V;fov:number};

function chip(i:number) {
  const bank=(i/6)|0,index=i%6;
  const rnd=mulberry32(752101+i*721);
  const angle=(rnd()-.5)*1.07+index*.74;
  const radius=index===0?2.06+1.09*rnd():.27+.86*rnd();
  const speed=(11+6*rnd())/(1.1+radius*.16);
  return {
    bone:order[bank],time:beats[bank]+index*.074+.068*rnd(),
    angle,radius,speed,spin:rnd()*2+1.3,offset:rnd()*2,
    v:new V(),pos:new V(),release:new V(),live:false,landed:false,turn:0,size:0,
  };
}

export class Settling {
  readonly corners:Corner[]=[];
  choice=0;
  private trial=new BossSkeleton();
  private sketch=newPose();

  /** Project alternate ways of catching the fall. An arm cannot reach
   * outside the map or come to rest across an occupied stop. */
  choose(root:V,yaw:number):Pose{
    const trial=this.trial;
    let best=Infinity;
    this.choice=0;
    for(let i=0;i<options.length;i++){
      let penalty=i*.001;
      for(const f of [1,.7,.45]){
        lerpPose(this.sketch,POSE_KNEEL,options[i],f);
        trial.applyPose(this.sketch);
        trial.place(root.x,0,root.z,yaw);
        for(const c of this.corners){
          point.copy(c.local).applyMatrix4(trial.bones[c.bone].matrixWorld);
          const {x,z}=point;
          const over=Math.max(Math.abs(x),Math.abs(z))-242;
          if(over>0)penalty+=over*over*1000;
          if(f===1)for(const [px,pz,r] of sanctuaries){
            const dx=x-px,dz=z-pz;
            if(Math.abs(dx)<r && Math.abs(dz)<r)penalty+=Math.max(0,r*r-dx*dx-dz*dz);
          }
        }
        if(penalty>=best)break;
      }
      if(penalty<best){best=penalty;this.choice=i;}
      if(best===0)break;
    }
    return options[this.choice];
  }
  /** Horizontal support planes for the whole descent. A point outside
   * both initial and final poses can still be swept by a moving knuckle.
   * Sample in blend space, with extra space for terrain correction. */
  fallClearance(root:V,yaw:number) {
    const pose=this.choose(root,yaw);
    const sides=Array.from({length:12},(_,i)=>({
      x:Math.sin(i*Math.PI/6),z:Math.cos(i*Math.PI/6),limit:0,
    }));
    for(let step=0;step<=12;step++){
      lerpPose(this.sketch,POSE_KNEEL,pose,step/12);
      this.trial.applyPose(this.sketch);
      this.trial.place(0,0,0,yaw);
      for(const c of this.corners) {
        point.copy(c.local).applyMatrix4(this.trial.bones[c.bone].matrixWorld);
        for(const n of sides)n.limit=Math.max(n.limit,n.x*point.x+n.z*point.z);
      }
    }
    // The entire straight segment must be on the safe side of one
    // plane. Test the route to the town wall as well as the landing.
    return (x:number,z:number,tx=x,tz=z,space=17)=>sides.some(n=>
      n.x*(x-root.x)+n.z*(z-root.z)>n.limit+space &&
      n.x*(tx-root.x)+n.z*(tz-root.z)>n.limit+space);
  }

  readonly fragments=Array.from({length:42},(_,i)=>chip(i));
  readonly aim=new V();
  readonly crown=new V();
  readonly peak=new V();
  private aimed=false;
  private elapsed=0;
  active=false;

  /** Compact the hull while it's being baked. Keep the actual extreme
   * vertices, in place of the empty corners of an enclosing box. */
  add(bone:BoneName,chunks:Float32Array[]){
    for(const p of chunks){
      const chosen=new Set<number>();
      for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
        if(!(x||y||z))continue;
        let best=-Infinity,winner=0;
        for(let i=0;i<p.length;i+=3) {
          const k=x*p[i]+y*p[i+1]+z*p[i+2];
          if(k>best){best=k;winner=i;}
        }
        chosen.add(winner);
      }
      for(const i of chosen)this.corners.push({bone,local:new V().fromArray(p,i),world:new V()});
    }
  }
  reset(){
    this.elapsed=0;
    this.active=this.aimed=false;
    for(const f of this.fragments) {
      f.live=f.landed=false;
      f.turn=f.size=0;
    }
  }
  update(u:UzurTor,dt:number) {
    const falling=u.state==='collapse';
    if(!falling && !(this.active && u.state==='dead'))return;
    if(!this.corners.length)return;
    const shot=(G.cam as any)?.cine as Shot|undefined;
    if(falling){
      u.skel.point('chest',0,42,24,this.crown);
      u.skel.point('chest',0,45.4,66.35,this.peak);
      for(const c of this.corners)c.world.copy(c.local).applyMatrix4(u.skel.bones[c.bone].matrixWorld);
      if(shot?.active)this.frame(shot,dt);
    }
    const time=falling?u.stateT:this.elapsed+dt;
    // Dust leaves the bottom edges in a wave as each bearing face
    // disappears under the loose surface. Suppress the old beats on load.
    if(falling && this.active)for(let i=0;i<4;i++){
      const t=2.2+i*.91;
      if(time<t || this.elapsed>=t)continue;
      const p=u.contacts[i];
      if(!G.terrain || Math.abs(p.x)>240 || Math.abs(p.z)>240)continue;
      const y=G.terrain.heightAt(p.x,p.z);
      if(p.y-y<8)fx('uzur_scree',p.x,y,p.z,3.1);
    }
    if(falling && this.active && time>=5.77 && this.elapsed<5.77) {
      const core=u.skel.point('chest',0,0,0,point);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3+u.yaw;
        const x=core.x+Math.sin(a)*22,z=core.z+Math.cos(a)*22;
        if(Math.abs(x)<240 && Math.abs(z)<240)fx('uzur_scree',x,G.terrain.heightAt(x,z),z,4.16);
      }
    }
    for(let i=0;i<this.fragments.length;i++) {
      const f=this.fragments[i];
      if(time<f.time)continue;
      if(!f.live) {
        // A loaded fall starts on its own beat. Never dump every old
        // fragment into the first new frame.
        if(!falling || time-f.time>1.6)continue;
        const sign=i%2===1?-1:1;
        const yaw=u.yaw+sign*(1+f.angle*.46);
        axis.set(-Math.sin(yaw),.31+.51*Math.sin(f.offset),-Math.cos(yaw));
        let best=-Infinity;
        for(const c of this.corners)if(c.bone===f.bone){
          const score=c.world.dot(axis);
          if(score>best){best=score;seed.copy(c.world);}
        }
        if(!Number.isFinite(best))continue;
        f.release.copy(seed);
        f.pos.copy(seed);
        f.v.copy(axis).multiplyScalar(f.speed);
        f.v.y=3.25+3*f.offset;
        // Aim loose material back down the slope at a rim. It should be
        // able to fall for a full four seconds without crossing the wall.
        f.v.x=clamp(f.v.x,(-241-seed.x)*.23,(241-seed.x)*.23);
        f.v.z=clamp(f.v.z,(-241-seed.z)*.23,(241-seed.z)*.23);
        f.turn=0;
        f.live=true;
        if(i%6===0 && time-f.time<.3)fx('uzur_grit',seed.x,seed.y,seed.z,f.radius);
      }
      const age=time-f.time;
      f.size=f.radius*clamp01(age*6);
      if(!f.landed) {
        f.turn+=f.spin*dt;
        f.pos.addScaledVector(f.v,dt);
        f.v.y-=24*dt;
        const floor=G.terrain.heightAt(f.pos.x,f.pos.z)+.28*f.size;
        if(f.pos.y<floor && f.v.y<0) {
          f.landed=true;
          f.pos.y=floor;
          if(f.radius>.83 && falling)fx('uzur_scree',f.pos.x,floor,f.pos.z,f.radius);
          f.v.y=0;
          f.v.multiplyScalar(.32);
        }
      }else {
        f.v.multiplyScalar(Math.exp(-4*dt));
        f.pos.addScaledVector(f.v,dt);
        f.turn+=f.v.length()*dt*.41;
        f.pos.y=G.terrain.heightAt(f.pos.x,f.pos.z)+(.28-1.91*clamp01((time-7)/3.2))*f.size;
      }
    }
    this.elapsed=time;
    this.active=time<10.7;
  }

  /** Fit the angular outline seen from the selected side. A hand can be
   * over a hundred metres closer to the eye than the elbow. */
  private frame(shot:Shot,dt:number) {
    if(!this.aimed)this.aim.copy(shot.look);
    const aspect=Math.max(.33,G.camera?.aspect??1.6);
    // A second iteration centres the large first cut. Later frames ease.
    for(let pass=this.aimed?1:0;pass<2;pass++){
      const dist=eye.subVectors(this.aim,shot.pos).length();
      eye.normalize();
      right.set(-eye.z,0,eye.x).normalize();
      up.crossVectors(right,eye);
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
      for(const c of this.corners){
        point.subVectors(c.world,shot.pos);
        const z=point.dot(eye);
        if(z<1)continue;
        const x=point.dot(right)/z,y=point.dot(up)/z;
        x0=Math.min(x0,x);x1=Math.max(x1,x);
        y0=Math.min(y0,y);y1=Math.max(y1,y);
      }
      if(!Number.isFinite(x0))return;
      const k=this.aimed?1-Math.exp(-3.7*dt):1;
      const dx=Math.tan((Math.atan(x0)+Math.atan(x1))*.5);
      const dy=Math.tan((Math.atan(y0)+Math.atan(y1))*.5);
      this.aim.addScaledVector(right,dx*dist*k).addScaledVector(up,dy*dist*k);
      const extent=Math.max((x1-x0)/aspect,y1-y0);
      const fov=clamp(Math.atan(.61*extent)*360/Math.PI,44,116);
      shot.fov+=k*(fov-shot.fov);
    }
    shot.look.copy(this.aim);
    this.aimed=true;
  }
}
