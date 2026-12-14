import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { G } from '../core/g';
import { clamp01, mulberry32 } from '../core/math';

// One active Tyrant. Two discharges, 0.31 s apart. Each leaves its own
// cooled seam only AFTER the corresponding hit test has gone through.
const M=28, BRANCH=8, B=6, CUT=7, RIM=19, SECTIONS=7, TEETH=14;
const V=2*((M+1+BRANCH*(B+1))*CUT+(RIM+1)*SECTIONS+TEETH*6);
const W=[-1,-.54,-.29,0,.27,.52,1];
const H=[0,.013,.046,.011,.034,.016,0];
const STONE=[0,.025,.089,.032,.16,.051,0];
const HEAT=[0,.021,.23,1,.314,.032,0];
const LIP=[0,.14,.27,.32,.41,.61,.94];
const LIFT=[.009,.015,.038,.177,.113,.029,0];

export class FusedSalt {
  private readonly pos=new BufferAttribute(new Float32Array(3*V),3).setUsage(DynamicDrawUsage);
  private readonly col=new BufferAttribute(new Float32Array(4*V),4).setUsage(DynamicDrawUsage);
  private readonly idx=new BufferAttribute(new Uint16Array(6*V),1).setUsage(DynamicDrawUsage);
  private readonly cold=new Float32Array(V);
  private readonly heat=new Float32Array(V);
  private readonly alpha=new Float32Array(V);
  private count=0;
  private length=0;
  private split=0;
  private age=0;
  private forkAge=0;
  private u=0;
  private v=0;
  private x=0;
  private z=0;
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>;

  constructor(parent:Object3D){
    const g=new BufferGeometry();
    g.setAttribute('position',this.pos);
    g.setAttribute('color',this.col);
    g.setIndex(this.idx);
    g.setDrawRange(0,0);
    this.mesh=new Mesh(g,new MeshBasicMaterial({
      transparent:true,vertexColors:true,side:DoubleSide,forceSinglePass:true,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,fog:false
    }));
    this.mesh.name='fused salt';
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=9;
    this.mesh.visible=false;
    parent.add(this.mesh);
  }

  private put(x:number,z:number,lift:number,stone:number,heat:number,coverage:number){
    // The curled lips and little fractures must fit the smaller
    // of the two warning capsules (1.27 m either side).
    const t=clamp01(((x-this.x)*this.u+(z-this.z)*this.v)/Math.max(.001,this.u*this.u+this.v*this.v));
    const dx=x-this.x-this.u*t,dz=z-this.z-this.v*t;
    const length=Math.hypot(dx,dz);
    if(length>1.21){x-=dx*(1-1.21/length);z-=dz*(1-1.21/length);}
    const k=this.count++;
    this.pos.setXYZ(k,x,G.terrain.heightAt(x,z)+.018+lift,z);
    this.cold[k]=stone;
    this.heat[k]=heat;
    this.alpha[k]=coverage;
  }

  private join(n:number){
    const a=this.idx.array;
    for(let j=1;j<n;j++){
      const i=this.count-2*n+j-1;
      a[this.length++]=i; a[this.length++]=i+n; a[this.length++]=i+1;
      a[this.length++]=i+1; a[this.length++]=i+n; a[this.length++]=i+n+1;
    }
  }

  // The inner wall catches the light. Keep its centre well below an
  // ankle – the damaged salt is safe to walk back across.
  private hole(x:number,z:number,radius:number,r:()=>number){
    const phase=r()*6.28;
    for(let i=0;i<=RIM;i++){
      const a=i/RIM*2*Math.PI+phase;
      const f=.902+.137*Math.cos(5*a)+.076*Math.cos(9*a+.56);
      const spike=Math.pow(.5+.5*Math.sin(8*a+phase),4);
      for(let j=0;j<SECTIONS;j++){
        const y=LIFT[j]*radius*(.48+spike*1.99+.24*Math.sin(3*a));
        const d=LIP[j]*radius*f;
        const cold=j===3?.205+.141*Math.cos(a-.38):j===4?.052:j===2?.104:.017;
        const heat=j===1?1.47:j===2?.87:j===3?.76:j===4?.23:.036;
        this.put(x+d*Math.cos(a),z+d*Math.sin(a),y,cold,heat,j===6?0:.97);
      }
      if(i)this.join(SECTIONS);
    }
    // Short obsidian teeth lean away from the crater. A glint stays
    // on a chipped edge when the hotter centre goes black.
    for(let j=0;j<TEETH;j++){
      const a=j/TEETH*Math.PI*2+.26*r(),c=Math.cos(a),s=Math.sin(a);
      const height=radius*(.067+.43*r()**2);
      const d=radius*(.217+.221*r()),w=radius*(.028+.053*r());
      const px=x+d*c,pz=z+d*s;
      const top=d+height*(.23+.44*r());
      this.put(px-s*w,pz+c*w,.014,.016,.021,.81);
      this.put(px+c*w,pz+s*w,.038,.089,.18,.98);
      this.put(px+s*w,pz-c*w,.013,.017,.021,.88);
      this.put(x+c*top-s*w*.24,z+s*top+c*w*.24,height*.87,.061,.086,.83);
      this.put(x+c*top,z+s*top,height,.45+.16*c,.31,.99);
      this.put(x+c*top+s*w*.42,z+s*top-c*w*.42,height*.69,.063,.11,.94);
      this.join(3);
    }
  }

  add(returning:boolean,x:number,z:number,tx:number,tz:number){
    if(!G.terrain)return;
    if(!returning || !this.count || this.count!==this.split || Math.hypot(x-this.x,z-this.z)>.02){
      this.split=this.length=this.count=0;
      this.x=x; this.z=z;
      this.age=0;
    }
    this.forkAge=0;
    const u=this.u=tx-this.x,v=this.v=tz-this.z;
    const r=mulberry32(Math.trunc((x*973+z*217+u*41+v*159)*1024));
    const w=returning?.294:.381;
    const start=this.count;
    this.seam(x,z,u,v,w,r,true);
    const angle=Math.atan2(v,u);
    for(let i=0;i<BRANCH && this.count>start;i++){
      const row=Math.floor(M*(i+.21+r()*.53)/BRANCH);
      const k=start+row*CUT+3;
      const t=row/M;
      const a=angle+(i%2?-1:1)*(.46+r()*1.01);
      const d=(.74+r()*.98)*(1-.44*t)*(returning?.86:1);
      this.seam(this.pos.getX(k),this.pos.getZ(k),d*Math.cos(a),d*Math.sin(a),w*(.27+.24*r()),r,false);
    }
    if(returning)this.hole(tx,tz,.66,r);
    else this.hole(x,z,1.1,r);
    if(!this.split)this.split=this.count;
    this.mesh.geometry.setDrawRange(0,this.length);
    this.pos.clearUpdateRanges();
    this.idx.clearUpdateRanges();
    this.pos.addUpdateRange(0,this.count*3);
    this.idx.addUpdateRange(0,this.length);
    this.pos.needsUpdate=this.idx.needsUpdate=true;
  }

  update(dt:number){
    if(!this.count)return;
    this.age+=dt;
    this.forkAge+=dt;
    const fade=clamp01((5.31-this.age)/1.62);
    if(!fade){
      this.count=this.split=this.length=0;
      this.mesh.visible=false;
      this.mesh.geometry.setDrawRange(0,0);
      return;
    }
    const flare=G.ui?.settings?.reduceMotion ? 0 : G.ui?.settings?.flash??1;
    const power=.052+2.19*flare;
    const warm=power*Math.exp(-this.age*4.23);
    const next=power*Math.exp(-this.forkAge*4.23);
    for(let i=0;i<this.count;i++){
      const a=this.cold[i],b=this.heat[i]*(i<this.split?warm:next);
      this.col.setXYZW(i,a*.71+.32*b,a*.89+.96*b,a*1.4+.021+2.53*b,this.alpha[i]*fade);
    }
    this.col.clearUpdateRanges();
    this.col.addUpdateRange(0,this.count*4);
    this.col.needsUpdate=true;
    this.mesh.visible=true;
  }

  private seam(x:number,z:number,u:number,v:number,width:number,r:()=>number,root:boolean){
    const n=root?M:B;
    const len=Math.hypot(u,v);
    if(len<.01)return;
    const nx=-v/len,nz=u/len;
    let shift=0;
    for(let i=0;i<=n;i++){
      const t=i/n, tip=1-t;
      shift=shift*.54+(r()-.5)*width*1.37;
      const bend=shift*Math.sin(t*Math.PI);
      const cx=x+t*u+nx*bend, cz=z+t*v+nz*bend;
      const w=width*(.68+.54*r())*(root?1-.48*t:tip);
      const hot=(root?1:.71)*(.7+.5*r())*(1-.38*t);
      for(let j=0;j<CUT;j++){
        const d=w*W[j], spec=.35+1.41*r();
        this.put(cx+nx*d,cz+nz*d,H[j]*(root?1:.55)*spec,STONE[j]*spec,HEAT[j]*hot,
          j===0||j===CUT-1?0:j===1||j===5?.71:.96);
      }
      if(i)this.join(CUT);
    }
  }
}
