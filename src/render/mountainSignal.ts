// One world-space pass for the four replies on the horizon and the cut that
// crosses the caravan. Ground samples and clock come from SignalSweep itself.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import type { UzurTor } from '../boss/uzurTor';
import type { SignalSweep } from '../boss/signalSweep';
import { G } from '../core/g';
import { clamp01 } from '../core/math';

const N=2048;
const hot=new Color(2.4,.24,.036),heart=new Color(4.1,2.12,.82),coal=new Color(.31,.043,.006);
const voices=[0xeab772,0xffe6b8,0x8fd8ff,0xc7b4ff].map(h=>new Color(h).multiplyScalar(2));
const a=new Vector3(),b=new Vector3(),c=new Vector3();
const dir=new Vector3(),side=new Vector3();

export class MountainSignal {
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>;
  private readonly pos=new BufferAttribute(new Float32Array(N*4*3),3).setUsage(DynamicDrawUsage);
  private readonly col=new BufferAttribute(new Float32Array(N*4*4),4).setUsage(DynamicDrawUsage);
  private readonly calls=voices.map(()=>({p:new Vector3(),age:10}));
  private used=0;
  private gain=1;

  constructor(parent:Object3D) {
    const g=new BufferGeometry(),idx=[];
    g.setAttribute('position',this.pos);
    g.setAttribute('color',this.col);
    for(let i=0;i<N;i++) {
      const k=i*4;
      idx.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    g.setIndex(idx);
    const cross=new Int8Array(4*N);
    for(let i=0;i<cross.length;i++)cross[i]=i%2?1:-1;
    g.setAttribute('sdCross',new BufferAttribute(cross,1));
    this.mesh=new Mesh(g,new MeshBasicMaterial({
      transparent:true,vertexColors:true,depthWrite:false,side:DoubleSide,fog:false,forceSinglePass:true,
    }));
    this.mesh.material.onBeforeCompile=source=>{
      const varying='varying float sdFlank;\n';
      source.vertexShader=varying+'attribute float sdCross;\n'+source.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nsdFlank=sdCross;');
      source.fragmentShader=varying+source.fragmentShader.replace(
        '#include <color_fragment>', `
        #include <color_fragment>
        float sdRidge=max(0.0,1.0-sdFlank*sdFlank);
        diffuseColor.a*=sdRidge*sdRidge;
        diffuseColor.rgb*=0.68+0.52*sdRidge;
        `);
    };
    this.mesh.name='Uzur • signal';
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=9;
    parent.add(this.mesh);
  }
  answer(x:number,y:number,z:number,n:number) {
    const s=this.calls[n-1];
    if(!s)return;
    s.p.set(x,y,z);
    s.age=0;
  }
  private ribbon(p:Vector3,q:Vector3,width:number,w2:number,colour:Color,alpha:number,beta:number,flat:boolean|'upright'=false) {
    if(this.used>=N)return;
    dir.subVectors(q,p);
    if(flat==='upright')side.set(0,1,0);
    else if(flat)side.set(-dir.z,0,dir.x);
    else side.subVectors(G.camera.position,p).cross(dir);
    const scale=.5/Math.max(.0001,side.length());
    const dx=side.x*scale,dy=side.y*scale,dz=side.z*scale;
    const k=4*this.used++;
    this.pos.setXYZ(k,p.x-dx*width,p.y-dy*width,p.z-dz*width);
    this.pos.setXYZ(k+1,p.x+dx*width,p.y+dy*width,p.z+dz*width);
    this.pos.setXYZ(k+2,q.x-dx*w2,q.y-dy*w2,q.z-dz*w2);
    this.pos.setXYZ(k+3,q.x+dx*w2,q.y+dy*w2,q.z+dz*w2);
    for(let i=0;i<4;i++)this.col.setXYZW(k+i,colour.r,colour.g,colour.b,this.gain*(i<2?alpha:beta));
  }
  private arc(p:Vector3,r:number,w:number,colour:Color,alpha:number) {
    for(let i=0;i<35;i++) {
      if(i%7===0)continue;
      const start=i*Math.PI*2/35,end=start+Math.PI*2/35;
      a.set(p.x+Math.cos(start)*r,p.y,p.z+Math.sin(start)*r);
      b.set(p.x+Math.cos(end)*r,p.y,p.z+Math.sin(end)*r);
      this.ribbon(a,b,w,w,colour,alpha,alpha,true);
    }
  }

  private sweep(s:SignalSweep,m:Vector3,t:number) {
    const k=s.progress;
    const warn=clamp01(s.time/s.warn),strike=s.burning;
    const uv=1/64;
    for(let i=0;i<64;i++) {
      const u=i*uv;
      if(u+uv<k)continue;
      for(let sign=-1;sign<=1;sign+=2) {
        const edge=sign*s.halfWidth;
        s.point(u,edge,a);
        s.point(u+uv,edge,b);
        this.ribbon(a,b,.56,.55,coal,.68,.62,true);
        this.ribbon(a,b,.25,.22,hot,.97,.8,true);
        if(i%6===0) {
          s.point(u+uv,edge-sign*2,c);
          this.ribbon(a,c,.26,.18,heart,.9,.23,true);
        }
      }
      if(i%3===1) {
        const light=.38+.48*warn;
        for(let q=-1;q<=1;q+=2) {
          s.point(u,q*1.24,a);s.point(u+uv*.81,0,b);
          this.ribbon(a,b,.57,.64,coal,light*.13,light,true);
          this.ribbon(a,b,.26,.39,hot,light*.18,light,true);
        }
      }
    }
    const aim=s.head;
    this.ribbon(m,aim,3.14,7.6,hot,.17*warn,strike?.42:.13);
    this.ribbon(m,aim,strike?2.5:.46,strike?2.1:.76,hot,.74*warn,strike?.83:.45);
    this.ribbon(m,aim,strike?.81:.16,strike?.88:.31,heart,.96*warn,strike?.93:.42);
    // Split light under load. Three fine arcs grow from the vent, brush
    // the column and join at the same point as the surface fracture.
    for(let j=0;j<3;j++) {
      a.copy(m);
      for(let i=1;i<=42;i++) {
        const v=i/42,phi=v*22.8+t*3.7+j*2.0944;
        const r=(strike?.61:.29)*Math.sin(v*Math.PI)*(1.41+.24*Math.sin(i*7.38+j*4.42+t*8));
        b.lerpVectors(m,aim,v);
        b.x+=r*Math.cos(phi);
        b.y+=r*Math.sin(phi*1.8)*.43;
        b.z+=r*Math.sin(phi);
        this.ribbon(a,b,.17,.09,j===0?heart:hot,(strike?.87:.38)*warn,(strike?.96:.55)*warn);
        a.copy(b);
      }
    }
    if(!strike)return;
    for(let i=0;i<40;i++) {
      const f=2*i/40-1,w=s.halfWidth;
      s.point(k,f*w,a);s.point(k,(f+.05)*w,b);
      a.y+=.68;b.y+=.68;
      a.y+=Math.sin(4.5*i+t*9)*.093;b.y+=Math.sin(4.5*(i+1)+t*9)*.093;
      this.ribbon(a,b,1.88,1.88,hot,.62,.62,'upright');
      this.ribbon(a,b,.35,.35,hot,.91,.91,'upright');
      this.ribbon(a,b,.15,.15,heart,.94,.94,'upright');
      const n=(i*.618+t*2.4)%1;
      c.set(a.x-n*1.7*s.dx,a.y+1.45*n,a.z-n*1.7*s.dz);
      this.ribbon(a,c,.32,.047,hot,.73,0);
      for(let j=0;j<4;j++) {
        const k=(n+j*.215)%1,w=Math.sin(i*8.58-j*4.16)*k;
        b.set(a.x-w*s.dz-5*k*s.dx,a.y+3.16*k*(1-k)+.82*k*w,a.z+w*s.dx-5*k*s.dz);
        c.set(b.x+.47*s.dx,b.y-.39*(1-2*k),b.z+.47*s.dz);
        this.ribbon(b,c,.047,.12,j%2===1?heart:hot,0,.84*(1-k));
      }
    }
  }

  update(u:UzurTor|undefined,dt:number) {
    this.mesh.visible=false;
    if(!u || u.state==='dormant' || u.state==='dead' || G.dungeon?.inside)return;
    this.used=0;
    this.gain=.6+.4*(G.ui?.settings?.flash??1);
    for(let i=0;i<this.calls.length;i++) {
      const reply=this.calls[i];
      if(reply.age>=3.25)continue;
      const age=reply.age+=dt;
      const w=clamp01(age*5)*clamp01((3.25-age)*.78);
      const p=reply.p;
      c.copy(p);c.y+=96*clamp01(2*age);
      this.ribbon(p,c,11,1,voices[i],w*.24,0);
      this.ribbon(p,c,2.65,.65,voices[i],.9*w,.11*w);
      c.y=p.y+age*16;
      this.arc(c,3+age*5,.78,voices[i],.92*w);
    }
    if(u.sweep.active)this.sweep(u.sweep,u.mouth,G.time.now);
    if(!this.used)return;
    this.mesh.visible=true;
    this.mesh.geometry.setDrawRange(0,this.used*6);
    for(const a of [this.pos,this.col]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0,this.used*4*a.itemSize);
      a.needsUpdate=true;
    }
  }
}
