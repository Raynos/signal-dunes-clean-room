// The Listener's answering note and the Tyrant's discharge share one
// bounded mesh. The contact centres are the ones used by the encounter.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import { G } from '../core/g';
import { FIRE_LIGHT } from './firelight';
import type { Vec3Like } from '../core/events';

const MAX=12, STEPS=32, FORKS=4, TAIL=8;
const ROWS=STEPS+1+FORKS*(TAIL+1+5);
const V=6*ROWS*MAX;
const axis=new Vector3(),side=new Vector3(),across=new Vector3(),up=new Vector3();
const mid=new Vector3(),twig=new Vector3();
const path=Array.from({length:STEPS+1},()=>new Vector3());
const echoOffsets=[-2.5,-.55,.55,2.5];
const halo=[-8,-2.21,-.57,.57,2.21,8];
const spur=new Vector3(),fork=new Vector3();

class Thread {
  readonly from=new Vector3();
  readonly to=new Vector3();
  readonly bend=new Float32Array(STEPS+1);
  readonly lift=new Float32Array(STEPS+1);
  conductor?:Readonly<Vec3Like>;
  echo=false;
  storm=false;
  life=0;
  duration=0;
  phase=0;

  // Subdivide the channel once at ignition. A large bend has smaller
  // elbows inside it. The bolt does not change path when the eye turns.
  shape(){
    let gain=1;
    for(let half=STEPS/2;half>=1;half/=2){
      for(let i=half;i<STEPS;i+=half*2){
        const phase=this.phase*1.31+i*11.28+half*1.46;
        this.bend[i]=(this.bend[i-half]+this.bend[i+half])*.5+gain*Math.cos(phase);
        this.lift[i]=(this.lift[i-half]+this.lift[i+half])*.5+gain*Math.sin(phase*4.27);
      }
      gain*=.595;
    }
  }
}

export class StrikeLines {
  private readonly threads=Array.from({length:MAX},()=>new Thread());
  private readonly pos=new BufferAttribute(new Float32Array(V*3),3).setUsage(DynamicDrawUsage);
  private readonly col=new BufferAttribute(new Float32Array(V*4),4).setUsage(DynamicDrawUsage);
  private readonly idx=new BufferAttribute(new Uint16Array(ROWS*MAX*5*6),1).setUsage(DynamicDrawUsage);
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>;
  private vertices=0;
  private indices=0;

  constructor(parent:Object3D) {
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',this.pos);
    geometry.setAttribute('color',this.col);
    geometry.setIndex(this.idx);
    this.mesh=new Mesh(geometry,new MeshBasicMaterial({
      transparent:true,vertexColors:true,depthWrite:false,fog:false,side:DoubleSide,forceSinglePass:true,
    }));
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=12;
    this.mesh.name='conductor';
    parent.add(this.mesh);
  }

  add(echo:boolean,x:number,y:number,z:number,tx:number,ty:number,tz:number,conductor?:Readonly<Vec3Like>) {
    let best=this.threads[0];
    for(const t of this.threads)if(t.life<best.life)best=t;
    best.from.set(x,y,z);
    best.to.set(tx,ty,tz);
    best.echo=echo;
    best.storm=false;
    best.life=best.duration=echo ? .52:.28;
    best.phase=(G.time.now*83)%13+x+ty;
    best.conductor=echo?undefined:conductor;
    if(!echo)best.shape();
    return best;
  }

  /** A distant weather stroke has a long, leaning channel. Never let
   * a sky fork replace the hand or circle of a live encounter. */
  weather(x:number,y:number,z:number){
    if((G.ui?.settings?.flash??1)<=0||!this.threads.some(t=>t.life<=0))return;
    const a=x*.17+z*.24+G.time.now*.28;
    const t=this.add(false,x+17*Math.sin(a),y+112,z+16*Math.cos(a),x,y,z);
    t.storm=true;
    t.life=t.duration=.38;
  }

  private join(width:number){
    const a=this.idx.array;
    for(let i=0;i<width-1;i++){
      const k=this.vertices-width*2+i;
      a[this.indices++]=k; a[this.indices++]=k+1; a[this.indices++]=k+width;
      a[this.indices++]=k+width; a[this.indices++]=k+1; a[this.indices++]=k+width+1;
    }
  }

  // The Listener carries a wider amber note along the seven seats.
  private answer(t:Thread,now:number,pulse:number,flash:number){
    const bloom=1+.9*flash*(1-now);
    for(let i=0;i<=18;i++){
      const u=i/18;
      mid.lerpVectors(t.from,t.to,u);
      const h=G.terrain?.heightAt(mid.x,mid.z);
      if(Number.isFinite(h)&&Math.abs(h!-mid.y)<3)mid.y=Math.max(mid.y,h!+.42);
      mid.y+=Math.sin(Math.PI*u)*(.22+Math.sin(20*u-now*8)*.22);
      const note=Math.max(0,1-Math.abs(u-now*1.5)*3);
      const w=(.063+note*.101)*(.36+pulse*.62);
      for(let j=0;j<4;j++){
        const r=echoOffsets[j]*w;
        this.pos.setXYZ(this.vertices,mid.x+side.x*r,mid.y+side.y*r,mid.z+side.z*r);
        const a=j===0||j===3?0:pulse;
        this.col.setXYZW(this.vertices++,1.28*bloom,.48*bloom+note*.42,.18+note*.68,a*.88);
      }
      if(i)this.join(4);
    }
  }

  private section(p:Vector3,w:number,alpha:number,glow:number,first:boolean){
    for(let j=0;j<6;j++){
      const r=halo[j]*w;
      this.pos.setXYZ(this.vertices,p.x+side.x*r,p.y+side.y*r,p.z+side.z*r);
      if(j===2||j===3)this.col.setXYZW(this.vertices++,2.32*glow,3.14*glow,4.23*glow,alpha);
      else this.col.setXYZW(this.vertices++,.225,.57*glow,1.8*glow,(j===0||j===5)?0:alpha*.318);
    }
    if(!first)this.join(6);
  }

  private arc(t:Thread,d:number,now:number,pulse:number,flash:number,reduced:boolean){
    const sky=t.from.y-t.to.y>11;
    const ground=!t.conductor&&!sky;
    const swing=(t.storm?10.84:sky ? 1.43 : Math.min(.46,d*.072))*(reduced ? .46 : 1)*(.79+.21*pulse);
    const glow=1+flash*(sky?1.28:.74)*(1-now);
    const span=t.storm?Math.min(1,Math.max(.16,t.to.distanceTo(G.camera?.position??G.motor.pos)/155)):1;
    const width=(t.storm ? .12*span : sky||ground ? .026 : .019)*(.54+.46*pulse);
    const pool=FIRE_LIGHT.uDischarge.value;
    if(sky&&flash>0){
      const power=(t.storm?5.7:8.6)*flash*(1-now)**1.83;
      if(power>pool.w)pool.set(t.to.x,t.to.y+.83,t.to.z,power);
    }
    // Two axes fixed to the path. Only the width faces the camera.
    if(Math.abs(axis.y)>.94)across.set(-axis.y,axis.x,0);
    else across.set(-axis.z,0,axis.x);
    across.normalize();
    up.crossVectors(across,axis).normalize();
    if(up.y<0)up.negate();
    for(let i=0;i<=STEPS;i++){
      // Concentrate the sky samples near the final few metres so the
      // channel keeps its elbows all the way down to the bronze cap.
      const f=i/STEPS,u=t.storm?f*(2-f):f,p=path[i];
      p.lerpVectors(t.from,t.to,u);
      const bend=t.storm?swing*(1-f)**.57:sky?swing*(1-.34*u):swing;
      p.addScaledVector(across,bend*t.bend[i]);
      p.addScaledVector(up,bend*t.lift[i]*(sky?1.14:.68));
      if(ground&&i&&i<STEPS){
        const h=G.terrain?.heightAt(p.x,p.z);
        if(Number.isFinite(h))p.y=Math.max(h!+.045,p.y+.157*Math.sin(u*Math.PI));
      }
      const heat=Math.max(0,1-Math.abs(u-now*1.76)*4.8);
      const r=width*(1+.19*Math.sin(i*9+t.phase)+heat*.41);
      this.section(p,r,pulse,glow*(1+.4*heat*flash),i===0);
    }
    if(reduced)return;
    for(let k=0;k<FORKS;k++){
      // Short offshoots taper in the air. The only full-strength channel
      // crosses the marked joint. Keep the open flank dark.
      const phase=t.phase+k*7.23;
      const root=path[5+6*k+Math.round(Math.cos(phase)*2)];
      const height=t.storm?Math.min(1,Math.max(0,(root.y-t.to.y)/32)):1;
      const ahead=sky ? (t.storm?9*height:1)*(1.52+Math.cos(phase)) : Math.min(1.58,d*(.11+.057*Math.cos(phase)));
      const spread=(k&1?-1:1)*swing*(1.44+.59*Math.sin(phase*1.78))*height;
      const rise=swing*(ground?1.14:(sky?1.8:.87)*Math.sin(phase))*height;
      for(let i=0;i<=TAIL;i++){
        const u=i/TAIL,fray=Math.sin(u*3.14159);
        twig.copy(root).addScaledVector(axis,ahead*(u+.089*fray*Math.sin(phase+7.52*i)))
          .addScaledVector(across,spread*(u+.128*fray*Math.sin(phase+9.9*i)))
          .addScaledVector(up,rise*u+swing*.23*fray*Math.cos(i*7.88+phase));
        if(i===4)fork.copy(twig);
        this.section(twig,width*(.68-.47*u),pulse*(1-u*u)*.97,glow,i===0);
      }
      if(sky)for(let j=0;j<5;j++){
        const u=j/4;
        spur.copy(fork).addScaledVector(axis,-u*(.25+.22*k)*(t.storm?8:1))
          .addScaledVector(across,.41*spread*u+.094*Math.sin(j*8)*u)
          .addScaledVector(up,-rise*.52*u+.24*Math.sin(j*4.3));
        this.section(spur,width*(.43-.31*u),pulse*(1-u),glow,j===0);
      }
    }
  }

  update(dt:number){
    this.vertices=this.indices=0;
    FIRE_LIGHT.uDischarge.value.w=0;
    const reduced=!!G.ui?.settings?.reduceMotion;
    const flash=reduced?0:(G.ui?.settings?.flash??1);
    const view=G.camera?.position??G.motor?.pos;
    if(!view)return;
    for(const t of this.threads){
      if(t.life<=0)continue;
      const now=1-t.life/t.duration;
      t.life-=dt;
      if(t.conductor)t.from.copy(t.conductor);
      axis.subVectors(t.to,t.from);
      const d=axis.length();
      if(d<.1)continue;
      axis.multiplyScalar(1/d);
      side.subVectors(view,t.from).cross(axis);
      if(side.lengthSq()<1e-9){
        if(Math.abs(axis.y)>.94)side.set(-axis.y,axis.x,0);
        else side.set(-axis.z,0,axis.x);
      }
      side.normalize();
      const pulse=Math.min(1,(1-now)*1.58);
      if(t.echo)this.answer(t,now,pulse,flash);
      else this.arc(t,d,now,pulse,flash,reduced);
    }
    this.mesh.visible=this.indices>0;
    this.mesh.geometry.setDrawRange(0,this.indices);
    if(!this.indices)return;
    this.upload(this.pos,this.vertices*3);
    this.upload(this.col,this.vertices*4);
    this.upload(this.idx,this.indices);
  }

  private upload(attribute:BufferAttribute,count:number){
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,count);
    attribute.needsUpdate=true;
  }
}
