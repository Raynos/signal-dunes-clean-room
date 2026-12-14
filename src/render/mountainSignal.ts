// One world-space pass for the four replies on the horizon and the cut that
// crosses the caravan. Ground samples and clock come from SignalSweep itself.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import type { UzurTor } from '../boss/uzurTor';
import { CROWN_RITE, CROWN_CUTS, CROWN_VOICES } from '../boss/crown';
import { VOICE_COLOR } from '../dungeon/signals';
import { HazardField } from '../boss/hazards';
import type { SignalSweep } from '../boss/signalSweep';
import { G } from '../core/g';
import { clamp01 } from '../core/math';

const N=2048;
const hot=new Color(2.4,.24,.036),heart=new Color(4.1,2.12,.82),coal=new Color(.31,.043,.006);
const vein=new Color(.19,1.86,2.31);
const white=new Color(2.18,3.41,3.9);
const voices=CROWN_VOICES.map(key=>new Color(VOICE_COLOR[key]).multiplyScalar(2));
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

  private footholds(u:UzurTor,t:number) {
    for(let j=0;j<2;j++) {
      const core=u.cores[j],v=core.split;
      if(!v.active)continue;
      // The seam opens on the field side of the wrist, opposite the
      // forward crystal. A shorter, fainter pulse marks this lesser hit.
      const q=v.center;
      const r=core.loaded?1:.58;
      const bone=u.skel.bones[j===0?'foreL':'foreR'].matrixWorld.elements;
      const dx=bone[0],dy=bone[1],dz=bone[2];
      const ex=bone[4],ey=bone[5],ez=bone[6];
      a.set(q.x-6*ex,q.y-6*ey,q.z-6*ez);
      for(let i=0;i<10;i++){
        const e=(i-4)*1.21;
        const d=.52*Math.sin(i*2.36+t*.035+j)+.72*Math.sin(i*7.9+j);
        b.set(q.x+dx*d+ex*e,q.y+dy*d+ey*e,q.z+dz*d+ez*e);
        this.ribbon(a,b,3.6,3.25,vein,.49*r,.61*r);
        this.ribbon(a,b,.93,.77,vein,r,.92*r);
        this.ribbon(a,b,.34,.23,white,.72*r,.93*r);
        if(i%2===0) {
          c.copy(b);
          c.x+=dx*3.22+ex*2;c.y+=dy*3.22+ey*2;c.z+=dz*3.22+ez*2;
          this.ribbon(b,c,.59,.09,vein,r,.17);
        }
        a.copy(b);
      }
    }
    for(let j=2;j<=3;j++) {
      const f=u.bearing.feet[j];
      const k=f.flare;
      if(k<.13)continue;
      const p=f.heel;
      const ct=u.contacts[j];
      // A fan of exposed seams runs up through the shin. The blue
      // mineral is at the measured boot-height target on the middle leaf.
      for(let leaf=-1;leaf<=1;leaf++) {
        const x=p.x+leaf*f.dz*4.21,z=p.z-leaf*f.dx*4.21;
        a.lerpVectors(ct,p,.38);
        a.y+=1.62;
        for(let i=0;i<7;i++){
          const q=(i+1)/7;
          b.set(x,p.y+1.12+Math.sin(i*2+leaf*4)*.52,z).lerp(ct,.59*(1-q));
          b.x+=Math.sin(i*4.3)*f.dz*.67;
          b.z-=Math.sin(i*4.3)*f.dx*.67;
          this.ribbon(a,b,.81,.64,vein,k*.62,k*.84);
          this.ribbon(a,b,.28,.12,white,k*.86,k*.72);
          a.copy(b);
        }
      }
      for(let i=-4;i<=4;i++){
        a.copy(p);
        a.x+=i*f.dz*.41;
        a.z-=i*f.dx*.41;
        b.copy(a);
        b.y+=3.6-.47*Math.abs(i)+.28*Math.sin(4*t+i);
        b.x+=i*.27*f.dz;
        b.z-=i*.27*f.dx;
        this.ribbon(a,b,1.78,.92,vein,k*.71,k*.16);
        this.ribbon(a,b,.52,.075,i%3===0?white:vein,k*.93,k*.82);
      }
    }
  }

  private impact(u:UzurTor) {
    for(const h of u.hazards.list){
      if(h.shape!=='ring'||h.t<h.delay)continue;
      const r=HazardField.ringR(h);
      // Do not waste floor probes on the far side of a travelling ring.
      // Capping the count still samples the lip every ~2.5 m at full size.
      const count=Math.min(304,Math.max(48,Math.ceil(r*2.62)));
      const px=G.camera.position.x,pz=G.camera.position.z;
      for(let i=0;i<count;i++) {
        const s=i*Math.PI*2/count,q=(i+1)*Math.PI*2/count;
        const x=h.x+Math.sin(s)*r,z=h.z+Math.cos(s)*r;
        if((px-x)**2+(pz-z)**2>91*91)continue;
        const tx=h.x+Math.sin(q)*r,tz=h.z+Math.cos(q)*r;
        a.set(x,G.terrain.heightAt(x,z)+.24,z);
        b.set(tx,G.terrain.heightAt(tx,tz)+.24,tz);
        this.ribbon(a,b,h.w*2.12,h.w*2.12,hot,.68,.68,true);
        this.ribbon(a,b,.31,.31,heart,.92,.92,true);
        if(i%2===0) {
          c.copy(a);
          c.y+=.61+.23*Math.sin(i*1.227+G.time.now*5);
          this.ribbon(a,c,2.13,.69,hot,.64,0);
        }
      }
    }
  }

  private vent(u:UzurTor,t:number) {
    const cores=u.cores;
    const sweep=u.sweep;
    const moving=sweep.active;
    const k=moving?clamp01(sweep.time/sweep.warn):Math.min(1,5*u.moveT);
    for(let j=4;j<=5;j++) {
      if(cores[j].broken)continue;
      const centre=cores[j].center;
      const open=cores[j].exposed;
      if(!open && !moving)continue;
      const warm=moving && sweep.source===j;
      const color=warm?heart:vein;
      if(open){
        // Dust wicks out along fractures, then drops faster than the
        // vapour holding it up. Let the shower die with the light front.
        const vent=u.ventPressure;
        for(let i=0;i<48;i++){
          const seed=i*2.39996+j*1.8,spread=Math.sin(i*4.32-j*7.7);
          const q=(i*.618+t*(.59+.23*spread))%1;
          const lift=1-q,arc=4*lift*q;
          const theta=seed+.11*Math.sin(1.7*t+seed)*arc;
          const dx=Math.sin(theta),dz=Math.cos(theta);
          const r=2.76+spread*1.87+q*(3.4+1.18*Math.cos(seed));
          const opacity=vent*arc*(.46+.29*Math.sin(seed*1.42));
          const drop=1.36*q+q*q*(10.4+spread*3.7);
          const tail=.14+q*(.84+.36*spread);
          a.set(centre.x+dx*r+q*q*2,centre.y-2.17-drop,centre.z+dz*r);
          b.set(a.x-dx*.17-q*.14,a.y+tail,a.z-dz*.17);
          this.ribbon(a,b,.095+.051*spread,.018,i%5?vein:white,opacity,0);
          c.set(a.x+dx*.027,a.y-.067,a.z+dz*.027);
          this.ribbon(c,a,.012,.093,white,0,opacity);
          if(i%3===0){
            c.set(b.x-dx*.71-.55*arc,b.y+tail+1,b.z-dz*.55);
            this.ribbon(a,c,1.51,2.83,vein,opacity*.115,0);
          }
        }
      }else if(warm){
        // The flow reverses towards the live socket on the next draw.
        for(let i=0;i<32;i++){
          const q=(i*.763+t*.92)%1,theta=i*2.39996+.84*q;
          const r=4+q*(6+1.7*Math.sin(i*4.82));
          a.set(centre.x+Math.sin(theta)*r,centre.y-2.68-q*2,centre.z+Math.cos(theta)*r);
          b.copy(a).lerp(centre,.14+.19*q);
          this.ribbon(a,b,.012,.19,color,0,.82*k*Math.sin(q*Math.PI));
        }
        this.ribbon(centre,u.mouth,2.36,.86,hot,.51*k,.92*k);
        this.ribbon(centre,u.mouth,.52,.28,color,.89*k,.91*k);
      }
    }
  }

  private voice(u:UzurTor){
    const t=u.stateT-CROWN_RITE.strike;
    if(t<=0)return;
    const frame=u.shoulder.matrix;
    // The five cuts take the note in sequence. Each sheds a thread which
    // curves in to the same empty axis. The ring expands across the stone.
    for(let i=0;i<5;i++){
      const {angle,x,y,onset}=CROWN_CUTS[(i+4)%5];
      const p=clamp01((u.stateT-onset)*1.6);
      const color=i===0?white:voices[i-1];
      const r=CROWN_RITE.radius;
      if(!p)continue;
      a.set(x,y,CROWN_RITE.z+.25).applyMatrix4(frame);
      b.set(x,y,CROWN_RITE.z+.74+.07*Math.sin(4*t+i)).applyMatrix4(frame);
      this.ribbon(a,b,.59,.19,color,p*.45,0);
      for(let j=0;j<18;j++){
        const q=j/18;
        if(q>p)break;
        const k=1-q,theta=angle+.72*q;
        b.set(CROWN_RITE.x+r*k*Math.sin(theta),CROWN_RITE.y+r*k*Math.cos(theta),CROWN_RITE.z+.25+q*(.98-.54*q)).applyMatrix4(frame);
        this.ribbon(a,b,.028,.028,color,.87,.72);
        this.ribbon(a,b,.18,.16,color,.25,.15);
        a.copy(b);
      }
    }
    const strike=clamp01((t-.69)*2.1);
    if(strike<=0)return;
    a.set(0,34,29.45).applyMatrix4(frame);
    b.set(0,34,29.45+strike*9).applyMatrix4(frame);
    this.ribbon(a,b,.42,.12,white,.91,.14);
    this.ribbon(a,b,1.78,.47,vein,.54,0);
    for(let j=0;j<36;j++){
      const theta=j*2*Math.PI/36;
      const s=(t*1.9+j*.37)%1;
      const life=Math.sin(Math.PI*s)*strike;
      const r=(1.4-s)*(.31+.42*Math.sin(j));
      const x=r*Math.sin(theta+s),y=r*Math.cos(theta+s);
      a.set(x,34+y,29.58+s*3.7).applyMatrix4(frame);
      b.set(x,34+y,29.68+s*3.7).applyMatrix4(frame);
      this.ribbon(a,b,.026,.013,heart,.97*life,.47*life);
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
    if(u.state==='heart')this.voice(u);
    if(u.state==='collapse') {
      const t=u.stateT,k=clamp01((4.6-t)/1.76),lip=u.settling.peak;
      if(k>0){
        a.copy(lip);a.y-=1.65;
        b.copy(lip);b.y+=7;
        c.set(lip.x,Math.min(248,lip.y+141),lip.z);
        this.ribbon(a,b,1.22,2.41,white,k*.78,k*.9);
        this.ribbon(a,b,4,13,vein,0,k*.34);
        this.ribbon(b,c,2.41,.23,white,k*.9,0);
        this.ribbon(b,c,13,2.5,vein,k*.34,0);
        for(let i=0;i<5;i++){
          const p=clamp01((t-i*.22)*.42);
          if(p>0 && p<1)this.arc(lip,4+66*p,1.84,voices[i]??white,k*(1-p));
        }
      }
    }
    if(u.state==='fight') {
      if(u.phase===1)this.footholds(u,G.time.now);
      if(u.phase===2)this.vent(u,G.time.now);
      this.impact(u);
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
