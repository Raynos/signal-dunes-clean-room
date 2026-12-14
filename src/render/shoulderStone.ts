// The released beds carry the same stone grain and depth pass as the rest of
// the mountain. The open blue edge is a fresh break through that old stone.
import * as THREE from 'three';
import { G } from '../core/g';
import { mulberry32, smoothstep } from '../core/math';
import type { Combat } from '../combat/combat';
import type { SleeperRig } from '../entities/sleeperRig';
import type { Shoulder, Stratum } from '../boss/shoulder';
import { makeRockMaterial, ROCK_PALETTES } from '../world/rocks';
import { releasedShale } from './faultStone';
import { StoneBatch } from './stoneBatch';

type V=THREE.Vector3;
const v=(x:number,y:number,z=0)=>new THREE.Vector3(x,y,z);
const T=Math.PI*2;

export class Fault {
  private pos:number[]=[];
  private dust:number[]=[];
  private grain:number[]=[];
  constructor(private offset:V) {}
  triangle(a:V,b:V,c:V,dust=0) {
    for(const p of [a,b,c]) {
      this.pos.push(p.x,p.y,p.z);
      this.grain.push(this.offset.x,this.offset.y,this.offset.z);
      this.dust.push(dust);
    }
  }
  join(top:V[],bottom:V[],dust=0) {
    for(let i=0;i<top.length;i++) {
      const k=(i+1)%top.length;
      this.triangle(top[i],bottom[i],top[k],dust);
      this.triangle(bottom[i],bottom[k],top[k],dust);
    }
  }
  close(a:V[],reverse=false,dust=0) {
    for(let i=2;i<a.length;i++)this.triangle(a[0],reverse?a[i]:a[i-1],reverse?a[i-1]:a[i],dust);
  }
  mesh(mat:THREE.Material) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('aTexOff',new THREE.Float32BufferAttribute(this.grain,3));
    g.setAttribute('aDust',new THREE.Float32BufferAttribute(this.dust,1));
    g.computeVertexNormals();
    return new THREE.Mesh(g,mat);
  }
}

function stratum(b:Stratum,mat:THREE.Material) {
  const rng=mulberry32(777+b.index*43+b.side*392);
  const f=new Fault(v(71*rng(),23*rng(),46*rng()));
  const centre=b.base;
  const bottom=b.baseRing;
  if(!b.side){
    // Five chisel-cut mouths at the end of the long call. The bevel lies
    // proud of the stone by a palm's width and breaks the line of the sun.
    for(let i=0;i<5;i++) {
      const a=i*T/5,cx=1.32*Math.sin(a),cy=1.32*Math.cos(a);
      const ring=(r:number,h:number)=>Array.from({length:10},(_,j)=>{
        const d=j*T/10+a;
        return v(cx+r*Math.sin(d),cy+r*Math.cos(d),h).add(centre);
      });
      const bands=[ring(.29,-.02),ring(.25,.08),ring(.193,.092),ring(.15,.04),ring(.134,.018)];
      for(let k=1;k<bands.length;k++)f.join(bands[k-1],bands[k],k===2?.34:0);
      f.close(bands[4]);
    }
    // Thin fractured channels carry light away from the sockets.
    const tracks=(r:number,z:number)=>Array.from({length:60},(_,i)=>{
      const angle=i*T/60;
      return v(r*Math.sin(angle),r*Math.cos(angle),z).add(centre);
    });
    f.join(tracks(1.54,.01),tracks(1.37,.032));
    f.join(tracks(1.08,.01),tracks(1.17,.032));
  }
  // The lip is narrow and chipped. Keep the whole usable centre level
  // and always return to the original collision perimeter at its corners.
  const cut=mulberry32(3109+139*b.side+593*b.index);
  const coping:V[]=[],edge:V[]=[],breaks:V[]=[],neck:V[]=[],fault:V[]=[],toe:V[]=[],root:V[]=[];
  for(let i=0;i<b.top.length;i++) {
    const k=(i+1)%b.top.length;
    for(let j=0;j<4;j++) {
      const fraction=j===0?0:(j-.16+cut()*.32)/4;
      const a=b.top[i].clone().lerp(b.top[k],fraction);
      const c=bottom[i].clone().lerp(bottom[k],fraction);
      const axis=v(a.x-centre.x,a.y-centre.y).normalize();
      const crush=cut()**2;
      const saw=j===0 ? 0 : (cut()-.59)*.16;
      const t=.27+.063*Math.cos(i+j*.45)+.035*cut();
      const p=a.clone().lerp(c,t);
      const hard=p.clone().addScaledVector(axis,.08+cut()*.19);
      const soft=p.clone().lerp(c,.089).addScaledVector(axis,-.04-.16*crush);
      const chip=a.clone().addScaledVector(axis,saw);
      chip.z-=.024+.088*crush;
      coping.push(a.clone().addScaledVector(axis,-.17-.21*crush));
      edge.push(chip);
      breaks.push(a.clone().lerp(c,.087+cut()*.05).addScaledVector(axis,.092*cut()));
      neck.push(hard);
      fault.push(soft);
      toe.push(soft.clone().lerp(c,.09+cut()*.19).addScaledVector(axis,.09+.09*cut()));
      root.push(c);
    }
  }
  for(let i=0;i<coping.length;i++)f.triangle(centre,coping[i],coping[(i+1)%coping.length],.42);
  f.join(coping,edge,.22);
  f.join(edge,breaks,.14);
  f.join(breaks,neck,.26);
  f.join(neck,fault);
  f.join(fault,toe,.33);
  f.join(toe,root,.12);
  const {keel,joint,heel}=b;
  // The undercut splits along the whole circumference. Join the lower
  // shelves to a closed rind so no fragments look suspended in air.
  const talus:V[]=[], step:V[]=[], shale:V[]=[], ridge:V[]=[];
  for(let i=0;i<keel.length;i++) {
    const k=(i+1)%keel.length;
    for(let j=0;j<3;j++) {
      const u=j===0?0:(j-.23+cut()*.45)/3;
      const a=bottom[i].clone().lerp(bottom[k],u);
      const b=keel[i].clone().lerp(keel[k],u);
      const inner=b.clone().sub(a);
      const heave=.11+rng()*.32;
      const slope=a.clone().lerp(b,.48+cut()*.28);
      const shaly=slope.clone().addScaledVector(inner,.16+cut()*.18);
      slope.z-=heave;
      shaly.z-=heave*.18;
      talus.push(a);step.push(slope);shale.push(shaly);ridge.push(b);
    }
  }
  f.join(talus,step,.11);
  f.join(step,shale);
  f.join(shale,ridge,.17);
  const middle=centre.clone();
  middle.z-=3.67;
  for(let i=0;i<ridge.length;i++)f.triangle(middle,ridge[(i+1)%ridge.length],ridge[i]);
  const out=joint.map((p,i)=>p.clone().lerp(heel[i],.48));
  for(let i=0;i<out.length;i++){
    out[i].x+=(rng()-.5)*1.1;
    out[i].z+=(rng()-.5)*1.46;
  }
  f.join(joint,out);
  f.join(out,heel);
  f.close(heel,true);
  // Fallen splinters collect outside the safe engraved area. Each pair
  // rises by a few centimetres, with a buried end and an exposed edge.
  for(let i=0;i<edge.length;i+=2) {
    const a=edge[i].clone().lerp(centre,.06+cut()*.16);
    if (a.distanceTo(centre)<3.4 || a.distanceTo(b.gripLocal)<1.1)continue;
    for(let j=0;j<2;j++) {
      const phi=T*cut(),s=(.08+cut()*.25)/(1+j*1.4);
      const p=a.clone().add(v(j*.29*Math.sin(phi),j*.27*Math.cos(phi)));
      p.z=centre.z-.043;
      const ring=Array.from({length:5},(_,k)=>v(s*Math.cos(phi+k*T/5),.61*s*Math.sin(phi+k*T/5)).add(p));
      const cap=ring.map(q=>q.clone().lerp(p,.16+cut()*.47).add(v(.024,0,.052+s*(.08+cut()*.2))));
      f.join(cap,ring,.19);
      f.close(cap,false,.31);
    }
  }
  return f.mesh(mat);
}

function flake(b:Stratum,mat:THREE.Material) {
  const f=new Fault(v(1,1,1).add(b.base));
  const front=[v(-2.7,0,0),v(2.6,0,0),v(2.27,.36,2.85),v(.36,.45,3.96),v(-2.48,.32,3.43)];
  const back=front.map(p=>v(p.x*.89,p.y+.84,p.z*.94));
  f.join(front,back);
  f.close(front);
  f.close(back,true);
  const m=f.mesh(mat);
  m.position.copy(b.base);
  m.position.y-=3.47;
  m.position.z-=.31;
  return m;
}

// One coloured vein pass for all reachable lips, the sheltered centres and
// the interrupted circle of the last socket. The outline moves with the bone.
// Stand high enough to find from the sand. When a climber nears the hook
// the shards settle flush with the bed, even if its lip is behind their head.
// Camera distance covers crossing in front of a second hook on the way past.
export function gripBloom(foot:number,lens:number) {
  return smoothstep(2.9,13,foot)*smoothstep(2.25,10,lens);
}
const N=7800;
export class Quartz {
  readonly mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  private readonly pos=new THREE.BufferAttribute(new Float32Array(N*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly col=new THREE.BufferAttribute(new Float32Array(N*3),3).setUsage(THREE.DynamicDrawUsage);
  private used=0;
  constructor() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',this.pos);
    g.setAttribute('color',this.col);
    this.mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,fog:false,side:THREE.DoubleSide}));
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.name='Uzur • cut quartz';
  }
  private vertex(x:number,y:number,z:number,k:number,warm=0) {
    const i=this.used++;
    this.pos.setXYZ(i,x,y,z);
    this.col.setXYZ(i,(.29+1.46*warm)*k,(1.75-.86*warm)*k,(2.23-2*warm)*k);
  }
  private chip(p:V,x:number,y:number,h:number,k:number,a:number,warm=0) {
    const px=p.x+x,py=p.y+y,z=p.z;
    const r=.145*h,dx=.14*h*Math.sin(a),dy=.085*h*Math.cos(a);
    // A pair of unlike terminations, with a sharp value change across
    // the fractured waist. Only one facet carries the hot inner light.
    for (let j=0;j<5;j++) {
      const u=a+T*j/5,w=a+T*(j+1)/5;
      const ax=px+r*Math.cos(u),ay=py+r*Math.sin(u),az=z+.065*h*Math.sin(2*u);
      const bx=px+r*Math.cos(w),by=py+r*Math.sin(w),bz=z+.065*h*Math.sin(2*w);
      const gain=k*(.18+.16*Math.cos(u+.36)+.58*+(j===2));
      this.vertex(ax,ay,az,.12*gain,warm);
      this.vertex(bx,by,bz,1.14*gain,warm);
      this.vertex(px+dx,py+dy,z+h,.83*k,warm);
      this.vertex(bx,by,bz,.18*gain,warm);
      this.vertex(ax,ay,az,.85*gain,warm);
      this.vertex(px-.5*dx,py-.5*dy,z-.76*h,.38*k,warm);
    }
  }
  readonly beacon=new THREE.Vector4(0,0,0,0);
  private readonly camera=v(0,0);
  private readonly view=v(0,0);
  // Five intergrown prisms. Their buried ends all converge inside the
  // coping and the waist crosses the actual lash point. Below the edge
  // the central spur remains visible when its tip hides behind the bed.
  private grip(b:Stratum,bloom:number,k:number,swell:boolean,flash:number) {
    const p=b.gripLocal;
    const a=Math.atan2(p.y-b.base.y,p.x-b.base.x);
    const nx=Math.cos(a),ny=Math.sin(a);
    const eye=this.view.subVectors(this.camera,p).normalize();
    const m=bloom;
    for(let i=-2;i<=2;i++){
      const bias=Math.sin(i*4.78+b.index*18.3);
      const s=(.28*i+.036*bias)*m;
      const f=(.08+.135*bias)*m-.45*(1-m);
      const h=(1.55-.42*Math.abs(i)+.201*bias)*m;
      const r=(.252-.042*Math.abs(i)+.049*bias)*m;
      const x=p.x+nx*f-ny*s,y=p.y+ny*f+nx*s;
      const z=b.base.z+.38*m;
      const lean=(.18+.085*bias)*h;
      const dx=lean*nx-ny*s*.74,dy=lean*ny+nx*s*.74;
      const topX=x+dx*.89+s*.08,topY=y+dy*.95+s*.13;
      const rootX=x-nx*1.09+ny*s*.38,rootY=y-ny*1.09-nx*s*.38;
      const hot=swell&&i===0;
      for(let j=0;j<6;j++){
        const u=a+.94*i+T*j/6,w=u+T/6;
        const ax=r*Math.cos(u),ay=r*Math.sin(u),bx=r*Math.cos(w),by=r*Math.sin(w);
        const x0=x+ax,y0=y+ay,z0=z-h*(.31+.12*Math.sin(2*u));
        const x1=x+bx,y1=y+by,z1=z-h*(.31+.12*Math.sin(2*w));
        const x2=topX+.76*ax,y2=topY+.76*ay,z2=z+h*(.68+.10*Math.cos(u));
        const x3=topX+.76*bx,y3=topY+.76*by,z3=z+h*(.68+.10*Math.cos(w));
        const dot=eye.x*Math.cos(u+T/12)+eye.y*Math.sin(u+T/12);
        const glint=flash*smoothstep(.88,.991,dot+.24*eye.z);
        const face=k*(.138+.42*Math.sin(u+1.23)**2+.42*glint);
        const light=k*(.65+.31*glint);
        const warm=hot?.87:0;
        this.vertex(rootX,rootY,b.base.z-.43,.07*k);
        this.vertex(x1,y1,z1,.34*face);
        this.vertex(x0,y0,z0,.86*face);
        this.vertex(x0,y0,z0,.48*face);
        this.vertex(x1,y1,z1,.21*face);
        this.vertex(x2,y2,z2,1.53*face);
        this.vertex(x2,y2,z2,1.53*face);
        this.vertex(x1,y1,z1,.21*face);
        this.vertex(x3,y3,z3,.72*face);
        // The cut cap picks up gold on the grip the lash has selected.
        this.vertex(x3,y3,z3,.67*face,warm);
        this.vertex(x2,y2,z2,1.47*face,warm);
        this.vertex(x+dx,y+dy,z+h,1.8*light,warm);
      }
    }
  }
  private jewel(q:V,i:number,h:number,k:number) {
    const phi=T*i/5;
    const px=q.x+Math.sin(phi)*1.32,py=q.y+Math.cos(phi)*1.32;
    const color=i===4?.2:.86;
    for(let j=0;j<6;j++) {
      const a=phi+j*T/6,b=a+T/6;
      const ax=px+.118*Math.sin(a),ay=py+.118*Math.cos(a),bx=px+.118*Math.sin(b),by=py+.118*Math.cos(b);
      const az=q.z+.052+.31*h,bz=az+.016*Math.sin(2*a);
      const gain=k*(.74+.23*Math.sin(7*a));
      this.vertex(ax,ay,az,.8*gain,color);
      this.vertex(bx,by,bz,gain,color);
      this.vertex(px,py,q.z+h,1.42*k,color);
      this.vertex(ax,ay,az,gain,color);
      this.vertex(bx,by,bz,.48*gain,color);
      this.vertex(px,py,q.z-.08,.13*gain,color);
    }
  }
  update(s:Shoulder,t:number) {
    this.used=0;
    const owner=s.owner,flash=G.ui?.settings?.flash??1;
    this.camera.copy(G.camera.position).applyMatrix4(s.inverse);
    this.beacon.w=0;
    const selected=s.transfer?.grip??(G.combat as Combat)?.grappleCandidate;
    for(const b of s.beds) {
      if(!b.active)continue;
      const q=b.base;
      const swell=b.grip===selected;
      const pulse=.86+.14*flash*Math.sin(3*t+b.index);
      const k=(swell?1.47:.89)*pulse;
      const bloom=gripBloom(G.motor.pos.distanceTo(b.grip),G.camera.position.distanceTo(b.grip));
      // A bright wedge inside an irregular cluster, seen from above and below.
      // Reaching the summit uncovers the fifth cut. Retract the distant
      // beacon so the socket and the player's hand remain visible.
      const opened=!b.side && (s.support===b || owner.state==='heart');
      if(!opened && bloom>.015){
        this.grip(b,bloom,k,swell,flash);
        if(swell)this.beacon.set(b.grip.x,b.grip.y,b.grip.z,bloom);
      }
      const summit=!b.side;
      if(!summit)continue;
      const r=1.34;
      const n=48;
      const weight=(opened?.46:1)*((s.braced && b===s.support?1.6:.6)+s.fold*.48);
      for(let i=0;i<n;i++) {
        if(i%10>=8)continue;
        const a=T*i/n,d=T*(i+.84)/n,dx=Math.cos(a),dy=Math.sin(a),ex=Math.cos(d),ey=Math.sin(d);
        const w=.064;
        this.vertex(q.x+dx*r,q.y+dy*r,q.z+.032,weight);
        this.vertex(q.x+ex*r,q.y+ey*r,q.z+.032,weight);
        this.vertex(q.x+dx*(r-w),q.y+dy*(r-w),q.z+.032,weight*.39);
        this.vertex(q.x+ex*r,q.y+ey*r,q.z+.032,weight);
        this.vertex(q.x+ex*(r-w),q.y+ey*(r-w),q.z+.032,weight*.58);
        this.vertex(q.x+dx*(r-w),q.y+dy*(r-w),q.z+.032,weight*.39);
      }
      if(summit) {
        for(let i=0;i<4;i++){
          if(opened || bloom<.26)this.jewel(q,i,.31,.72+.13*Math.cos(t+i));
          else this.chip(q,1.32*Math.sin(T*i/5),1.32*Math.cos(T*i/5),.66,1.17,T*i/5,.88);
        }
        // PlayerRig carries the physical fifth stone into this empty cut.
      }
    }
    this.mesh.visible=!!this.used;
    this.mesh.geometry.setDrawRange(0,this.used);
    for(const a of [this.pos,this.col]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0,this.used*3);
      a.needsUpdate=true;
    }
  }
}

export class ShoulderStone {
  private readonly group=new THREE.Group();
  private readonly sleeves:THREE.Mesh[]=[];
  private readonly flakes:THREE.Mesh[]=[];
  private readonly quartz=new Quartz();
  private readonly mat=makeRockMaterial({...ROCK_PALETTES.sleeper,dark:0x65534a,light:0xaf9079,dust:0xbb926b,dustAmount:.51,strata:1.78,vein:0x94eadf},{groundShadow:false,side:THREE.DoubleSide});
  private readonly batch:StoneBatch;
  constructor(private rig:SleeperRig,private traversal:Shoulder) {
    this.group.name='Uzur • released beds';
    rig.bones.chest.add(this.group);
    this.mat.defines.RELEASED_BED=1;
    this.mat.uniforms.uBeds.value=releasedShale();
    this.mat.uniforms.uGrip={value:this.quartz.beacon};
    this.mat.uniforms.uRefuge={value:new THREE.Vector4(0,0,0,0)};
    this.mat.uniforms.uLocalTex.value=1;
    this.mat.uniforms.uFacet.value=.48;
    this.mat.uniforms.uVeinGlow.value=.12;
    for(const b of traversal.beds) {
      const m=stratum(b,this.mat),f=flake(b,this.mat);
      m.name='Uzur • '+b.id;
      this.sleeves.push(m);
      this.flakes.push(f);
      this.group.add(m,f);
    }
    this.group.add(this.quartz.mesh);
    this.group.visible=false;
    rig.root.updateMatrixWorld(true);
    this.batch=new StoneBatch(rig.root,this.mat,'Uzur • walking band');
    this.batch.mesh.receiveShadow=true;
    rig.stone.push(this.batch);
  }

  update() {
    const s=this.traversal;
    this.group.visible=s.enabled;
    if(!s.enabled)return;
    for(let i=0;i<s.beds.length;i++) {
      const b=s.beds[i],f=this.flakes[i];
      this.sleeves[i].visible=b.active;
      f.visible=b.active && s.fold>0 && b.side!==0;
      f.rotation.x=1.85-1.69*s.fold;
    }
    // Compression lifts the light through the cracks with the fold.
    // The grip and brace remain the brightest blue on the quiet bed.
    this.mat.uniforms.uVeinGlow.value=.12+.075*s.fold*(G.ui?.settings?.flash??1);
    const ledge=s.support ?? s.transfer;
    const refuge=this.mat.uniforms.uRefuge.value as THREE.Vector4;
    if (ledge?.side) {
      const c=ledge.centre;
      refuge.set(c.x,c.y,c.z,(s.braced?1.57:.64)+s.fold*.53);
    } else refuge.w=0;
    this.quartz.update(s,G.time.now);
  }

  dispose(){
    this.group.removeFromParent();
    this.group.traverse(o=>{if((o as THREE.Mesh).isMesh)(o as THREE.Mesh).geometry.dispose();});
    const i=this.rig.stone.indexOf(this.batch);
    if(i!==-1)this.rig.stone.splice(i,1);
    this.batch.mesh.removeFromParent();
    this.batch.texture.dispose();
    this.batch.mesh.geometry.dispose();
    this.batch.shadow.dispose();
    this.mat.dispose();
    this.quartz.mesh.material.dispose();
  }
}
