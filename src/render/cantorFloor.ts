// A single articulated drawing on the floor. Amber strips follow the actual
// hazard front. Aisles of cool light cut through the full depth of the sweep.
import { Vector4, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { G } from '../core/g';
import { HazardField } from '../boss/hazards';
import { handSeal, VOICE_GLYPH } from './voiceGlyph';
import { VOICE_COLOR } from '../dungeon/signals';
import { ANSWERS, AISLE, HALF_AISLE } from '../boss/chorus';
import type { Cantor } from '../boss/cantor';

const N = 2400;
const warm = new Color(1.74,0.41,0.082);
const line = new Color(2.6,1.4,0.55);
const path = new Color(0.16,1.46,1.27);
const seam = new Color(1.43,2.15,1.67);
const voice = new Color();
const recess = new Color(.012,.024,.039);

export class CantorFloor {
  readonly mesh: Mesh<BufferGeometry,MeshBasicMaterial>;
  private readonly pos = new BufferAttribute(new Float32Array(N*4*3),3).setUsage(DynamicDrawUsage);
  private readonly col = new BufferAttribute(new Float32Array(N*4*4),4).setUsage(DynamicDrawUsage);
  private readonly mask = new BufferAttribute(new Uint8Array(N*4),1).setUsage(DynamicDrawUsage);
  private readonly lane = {value:0};
  private readonly alternate = {value:1e5};
  private readonly seal=new Vector4();
  private danger = false;
  private used = 0;

  constructor(parent:Object3D) {
    const g = new BufferGeometry(), indices=[];
    g.setAttribute('position',this.pos);
    g.setAttribute('color',this.col);
    g.setAttribute('danger',this.mask);
    for(let i=0;i<N;i++) {
      const k=i*4;
      indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    g.setIndex(indices);
    this.mesh=new Mesh(g,new MeshBasicMaterial({
      vertexColors:true,transparent:true,depthWrite:false,side:DoubleSide,
      fog:false,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,
    }));
    // Clip the *whole* warning, including wide outer edges, on exactly the
    // same boundaries used by Chorus.safe(). No ghost footprints over shelter.
    this.mesh.material.onBeforeCompile=shader=>{
      shader.uniforms.sdPath=this.lane;
      shader.uniforms.sdOpen=this.alternate;
      const shared='varying vec2 sdMarker;\n';
      shader.vertexShader=shared+'attribute float danger;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nsdMarker=vec2(position.x,danger);');
      const pitch=AISLE.toFixed(4),half=HALF_AISLE.toFixed(4);
      shader.fragmentShader=shared+'uniform float sdPath,sdOpen;\n'+shader.fragmentShader
        .replace('#include <clipping_planes_fragment>',`
          #include <clipping_planes_fragment>
          float offset=sdMarker.x-sdPath;
          float column=offset-floor(offset/${pitch}+0.5)*${pitch};
          if(sdMarker.y>0.5 && min(abs(column),abs(sdMarker.x-sdOpen))<${half})discard;
        `);
    };
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=10;
    this.mesh.name='Cantor • floor';
    parent.add(this.mesh);
  }

  private stroke(x:number,y:number,z:number,tx:number,ty:number,tz:number,w:number,color:Color,alpha:number, vertical=false) {
    if(this.used>=N || alpha<=0)return;
    const dx=tx-x,dz=tz-z, size=0.5*w/Math.max(1e-5,Math.hypot(dx,dz));
    const u=vertical?0:-size*dz,v=vertical?w*0.5:0,l=vertical?0:size*dx;
    const k=4*this.used++;
    this.pos.setXYZ(k,x-u,y-v,z-l);
    this.pos.setXYZ(k+1,x+u,y+v,z+l);
    this.pos.setXYZ(k+2,tx-u,ty-v,tz-l);
    this.pos.setXYZ(k+3,tx+u,ty+v,tz+l);
    for(let j=k;j<k+4;j++){
      this.col.setXYZW(j,color.r,color.g,color.b,alpha);
      this.mask.setX(j,+this.danger);
    }
  }
  private circle(x:number,y:number,z:number,r:number,w:number,color:Color,alpha:number,n=48,dash=0) {
    for(let i=0;i<n;i++) {
      if(dash && i%dash===0)continue;
      const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2;
      this.stroke(x+Math.sin(a)*r,y,z+Math.cos(a)*r,x+Math.sin(b)*r,y,z+Math.cos(b)*r,w,color,alpha);
    }
  }

  // The marks stand in the plane of the shoulders. Turning past the
  // boss foreshortens them just as it does the engravings on the bells.
  private tone(x:number,y:number,z:number,rx:number,rz:number,
    a:number,b:number,c:number,d:number,w:number,color:Color,alpha:number) {
    if(this.used>=N||alpha<=0)return;
    const size=.5*w/Math.max(1e-6,Math.hypot(c-a,d-b));
    const u=(b-d)*size,v=(c-a)*size;
    const k=4*this.used++;
    this.pos.setXYZ(k,x+rx*(a-u),y+b-v,z+rz*(a-u));
    this.pos.setXYZ(k+1,x+rx*(a+u),y+b+v,z+rz*(a+u));
    this.pos.setXYZ(k+2,x+rx*(c-u),y+d-v,z+rz*(c-u));
    this.pos.setXYZ(k+3,x+rx*(c+u),y+d+v,z+rz*(c+u));
    for(let j=k;j<k+4;j++){
      this.col.setXYZW(j,color.r,color.g,color.b,alpha);
      this.mask.setX(j,0);
    }
  }

  private stamp(c:Cantor,j:number,age:number,k:number,quiet:boolean){
    if(j!==c.score.chord-1)return;
    const {x,y,z,w:r}=this.seal;
    if(!r)return;
    const hand=c.score.wrist[j],sign=j%2?-1:1;
    const rx=-Math.cos(c.yaw),rz=Math.sin(c.yaw);
    const out=(x-hand.x)*rx+(z-hand.z)*rz;
    const alpha=Math.min(1,(1-age)*3.6)*(.68+.32*k);
    const offset=quiet?0:age*.52;
    const ink=VOICE_GLYPH[ANSWERS[j]];
    this.tone(x,y,z,rx,rz,-out,hand.y-y,-r*.83*sign,0,.057,voice,.93*alpha);
    const sides=36;
    for(let i=0;i<sides;i++){
      const a=i*Math.PI*2/sides+offset,b=a+Math.PI*2/sides;
      const u=Math.cos(a)*r,v=Math.sin(a)*r,m=Math.cos(b)*r,n=Math.sin(b)*r;
      this.tone(x,y,z,rx,rz,u*.5,v*.5,m*.5,n*.5,r*1.02,recess,.69*alpha);
      this.tone(x,y,z,rx,rz,u,v,m,n,r*.194,voice,.165*alpha);
      this.tone(x,y,z,rx,rz,u,v,m,n,r*.048,voice,.96*alpha);
      if(!quiet&&i%9<5)this.tone(x,y,z,rx,rz,u*1.22,v*1.22,m*1.22,n*1.22,r*.027,voice,.8*alpha);
      if(i%9===0)this.tone(x,y,z,rx,rz,u*.946,v*.946,u*1.28,v*1.28,r*.088,voice,alpha);
    }
    const s=r*.86;
    for(const {pts,width} of ink)for(let i=1;i<pts.length;i++){
      const [a,b]=pts[i-1],[m,n]=pts[i];
      this.tone(x,y,z,rx,rz,a*s,b*s,m*s,n*s,width*s*2.25,voice,alpha);
    }
  }

  // Each voice leaves a thin filament from its moving wrist to the
  // shutter. The pulse travels inwards. Silence clears all four paths.
  private inhale(c:Cantor,k:number) {
    const s=c.score,to=s.chest;
    if(!s.chord || c.silent)return;
    const clock=c.stage===1?(c.pose.progress??0)*4:4+(c.pose.progress??0);
    const withdrawal=Math.min(1,Math.max(0,4.83-clock)*2.6);
    const acrossX=Math.cos(c.yaw),acrossZ=-Math.sin(c.yaw);
    const quiet=!!G.ui?.settings?.reduceMotion;
    handSeal(this.seal,c,quiet);
    for(let j=0;j<s.chord;j++){
      const from=s.wrist[j];
      const age=Math.max(0,clock-j);
      const head=Math.min(1,.05+age*1.44);
      const accent=Math.max(0,1-age*.83);
      const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
      const bowX=(j%2?1:-1)*.24*acrossX,bowZ=(j%2?1:-1)*.24*acrossZ;
      const lift=j<2?.21:-.16;
      voice.setHex(VOICE_COLOR[ANSWERS[j]]).multiplyScalar(.52+1.49*k);
      this.stamp(c,j,age,k,quiet);
      for(let i=0;i<16;i++){
        const a=i/16,b=(i+1)/16;
        const bowA=Math.sin(a*Math.PI),bowB=Math.sin(b*Math.PI);
        const pulse=quiet?accent*.31:Math.max(0,1-Math.abs((a+b)*.5-head)*4.5)*accent;
        const tail=Math.min(1,(a+b)*4,(2-a-b)*5);
        this.stroke(
          from.x+a*dx+bowA*bowX,from.y+a*dy+bowA*lift,from.z+a*dz+bowA*bowZ,
          from.x+b*dx+bowB*bowX,from.y+b*dy+bowB*lift,from.z+b*dz+bowB*bowZ,
          (.029+.046*pulse)*tail,voice,withdrawal*k*(.39+.59*pulse)*tail,true,
        );
      }
    }
  }

  update(c:Cantor|undefined) {
    this.mesh.visible=false;
    if(!c?.alive || !c.engaged)return;
    this.used=0;
    const p=c.pos,s=c.score,f=c.arena.y+0.046,t=G.time.now;
    const k=0.52+0.48*(G.ui?.settings?.flash ?? 1);
    for(const h of c.hazards.list) {
      if(h.shape!=='ring' || h.t<h.delay)continue;
      const r=HazardField.ringR(h);
      this.circle(h.x,f,h.z,r,2*h.w,warm,0.23,104);
      this.circle(h.x,f+0.07,h.z,r+h.w*0.81,0.125,line,0.96*k,104);
      this.circle(h.x,f+0.03,h.z,Math.max(0.2,r-h.w),0.17,warm,0.78,96,4);
    }
    if(c.attack==='hymn_ring' && c.stage===1) {
      const v=1-(c.pose.progress??0);
      this.circle(p.x,f,p.z,1.45+v*5.5,0.08+v*0.18,line,0.66,72,3);
      for(let i=0;i<18;i++) {
        const a=i*2.4,r=1.6+((i*0.618+c.progress*0.43)%1)*6*v;
        this.stroke(p.x+Math.sin(a)*r,f,p.z+Math.cos(a)*r,p.x+Math.sin(a)*(r+0.48*v),f+0.08,p.z+Math.cos(a)*(r+0.48*v),0.074,line,0.48);
      }
    }
    if(c.attack==='hymn_ring' && c.stage>1 && s.baton.y-f<.3) {
      const tip=s.baton;
      this.circle(tip.x,f,tip.z,.84,.108,path,.73,28,4);
      // Delineate the real landing radius around the staff.
      this.circle(tip.x,f,tip.z,2.4,.065,path,c.counter ? .85 : .48,60,3);
    }
    if(c.counter && c.open) {
      const v=1-(c.pose.progress??0);
      this.circle(p.x,f,p.z,1.83+.32*v,.17*v,seam,.85*k,72,4);
    }
    if(s.conducting) {
      const a=c.arena, lo=a.z-a.hd, hi=a.z+a.hd;
      for(let n=-2;n<=3;n++){
        const x=n===3?s.alternate:s.lane+n*AISLE;
        if(!Number.isFinite(x)||Math.abs(x-a.x)>a.hw+HALF_AISLE)continue;
        this.stroke(x,f,lo,x,f,hi,2*HALF_AISLE,path,0.087);
        for(const sign of [-1,1]){
          const edge=x+HALF_AISLE*sign;
          this.stroke(edge,f,lo,edge,f,hi,0.08,path,0.86*k);
          for(let i=0;i<8;i++){
            const z=lo+1+i*2.44;
            this.stroke(edge-sign*0.03,f,z,edge-sign*0.4,f,z+0.28,0.105,path,0.79);
          }
        }
      }
      voice.setHex(s.tint).multiplyScalar(1.54);
      for(let i=0;i<3;i++)this.circle(s.origin.x,f+0.24+((t*2+i)%3),s.origin.z,1.48,0.18,voice,0.88,42);
      // Visible beam stops at the edge of every passage. No red band through
      // an interrupted aisle. Two line weights read separately from the floor.
      this.danger=true;
      this.lane.value=s.lane;
      this.alternate.value=Number.isFinite(s.alternate)?s.alternate:1e5;
      const floorActive=c.stage===2;
      if(s.answering) {
        const j=s.target;
        const left=floorActive ? Math.max(0,2.06*0.58-c.progress) : 2.4+2.06*0.58-c.progress;
        this.circle(j.x,f,j.z,1.85,0.11,warm,0.88,60);
        this.circle(j.x,f,j.z,1.74,0.28,warm,0.51,60,4);
        this.circle(j.x,f+0.03,j.z,1.83*Math.min(1,left/2.76),0.096,line,0.82*k,48,6);
        this.circle(j.x,f,j.z,0.9,1.8,warm,0.14,60);
      }
      for(let side=floorActive?0:-1;side<=1;side+=2) {
        const yaw=floorActive?c.yaw:c.attackingYaw+side*0.5;
        const dx=-Math.sin(yaw),dz=-Math.cos(yaw),step=0.23;
        for(let i=0;i<113;i++){
          const x=p.x+dx*step*i,z=p.z+dz*step*i;
          if(z<lo || z>hi || Math.abs(x-a.x)>a.hw)break;
          const ex=x+step*dx,ez=z+step*dz;
          if(!floorActive){
            if(i%4)this.stroke(x,f,z,ex,f,ez,0.12,warm,0.66);
            continue;
          }
          this.stroke(x,f,z,ex,f,ez,2.2,warm,0.18);
          if(i%6>2)this.stroke(x-dz,f,z+dx,ex-dz,f,ez+dx,0.12,line,0.56);
          const y=f+1.22+0.37*Math.sin(i/113*Math.PI);
          this.stroke(x,y,z,ex,y,ez,0.86,warm,0.37*k,true);
          this.stroke(x,y,z,ex,y,ez,0.17,line,0.98*k,true);
        }
      }
      this.danger=false;
    }
    if(s.chord) {
      this.inhale(c,k);
      for(let i=0;i<s.chord;i++){
        const angle=i*Math.PI/2,pull=c.silent?0:1;
        const dx=Math.sin(angle),dz=Math.cos(angle);
        const r=1.4+pull*0.6;
        this.stroke(p.x+dx*r,f,p.z+dz*r,p.x+dx*(r+0.65),f,p.z+dz*(r+0.65),0.26,c.silent?path:line,0.75);
      }
      if(c.silent){
        const w=c.weak.center,dx=Math.cos(c.yaw),dz=-Math.sin(c.yaw);
        this.stroke(w.x-dx*0.32,w.y,w.z-dz*0.32,w.x+dx*0.32,w.y,w.z+dz*0.32,0.22,seam,k,true);
        this.circle(p.x,f,p.z,1.7,0.08,seam,k*0.8,48,6);
      }
    }
    if(!this.used)return;
    this.mesh.visible=true;
    this.mesh.geometry.setDrawRange(0,this.used*6);
    for(const attr of [this.pos,this.col,this.mask]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,this.used*4*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
}
