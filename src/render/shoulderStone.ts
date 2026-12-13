// The released beds carry the same stone grain and depth pass as the rest of
// the mountain. The open blue edge is a fresh break through that old stone.
import * as THREE from 'three';
import { G } from '../core/g';
import { mulberry32, smoothstep } from '../core/math';
import type { Combat } from '../combat/combat';
import type { SleeperRig } from '../entities/sleeperRig';
import type { Shoulder, Stratum } from '../boss/shoulder';
import { makeRockMaterial, ROCK_PALETTES } from '../world/rocks';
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
  f.close(b.top,false,.82);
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
  const slope=b.top.map((p,i)=>p.clone().lerp(bottom[i],0.16+rng()*.11));
  f.join(b.top,slope,.24);
  const lower=slope.map((p,i)=>p.clone().lerp(bottom[i],.24+rng()*.28));
  f.join(slope,lower);
  f.join(lower,bottom,.11);
  // Stagger the keel. The fresh face has a great deal of visible relief
  // from the sand, where this often eclipses the entire sun.
  const {keel,joint,heel}=b;
  f.join(bottom,keel,.13);
  f.close(keel,true);
  for(let i=0;i<keel.length;i+=2){
    const a=keel[i],c=keel[(i+1)%keel.length];
    const tooth=a.clone().lerp(c,.36);
    tooth.z-=.5+rng()*.71;
    const lip=a.clone().lerp(bottom[i],.71);
    f.triangle(a,tooth,c);
    f.triangle(tooth,lip,c);
    f.triangle(tooth,a,lip,.37);
  }
  const out=joint.map((p,i)=>p.clone().lerp(heel[i],.48));
  for(let i=0;i<out.length;i++){
    out[i].x+=(rng()-.5)*1.1;
    out[i].z+=(rng()-.5)*1.46;
  }
  f.join(joint,out);
  f.join(out,heel);
  f.close(heel,true);
  // Weathered broken laminae under the lip.
  for(let i=0;i<b.top.length;i++) {
    const k=(i+1)%b.top.length;
    const a=lower[i],c=lower[k];
    const s=rng()*.72;
    const edge=a.clone().lerp(c,s);
    const end=a.clone().lerp(c,s+.23);
    const point=edge.clone().addScaledVector(edge.clone().sub(centre),.056);
    point.z-=.17;
    const foot=point.clone().lerp(bottom[i],.4);
    foot.z-=rng()*.5;
    f.triangle(edge,end,point,.26);
    f.triangle(edge,point,foot);
    f.triangle(point,end,foot);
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
class Quartz {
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
    const owner=s.owner;
    for(const b of s.beds) {
      if(!b.active)continue;
      const grip=b.gripLocal,q=b.base;
      const swell=b===s.transfer || b.grip===(G.combat as Combat)?.grappleCandidate;
      const pulse=.85+.15*Math.sin(3*t+b.index);
      const k=(swell?1.72:1)*pulse;
      const bloom=gripBloom(G.motor.pos.distanceTo(b.grip),G.camera.position.distanceTo(b.grip));
      // A bright wedge inside an irregular cluster, seen from above and below.
      // Reaching the summit uncovers the fifth cut. Retract the distant
      // beacon so the socket and the player's hand remain visible.
      const opened=!b.side && (s.support===b || owner.state==='heart');
      if(!opened && bloom>.015)for(let i=-2;i<=2;i++) {
        const r=i*.24;
        const j=s.fold*Math.sin(37*t+i)*.065;
        const h=(1.44-.43*Math.abs(i)+.08*Math.sin(i*3.7))*bloom;
        this.chip(grip,r+j,-r*.53,h,k,i*.68);
      }
      const summit=!b.side;
      if(!summit && b!==s.support && b!==s.transfer)continue;
      const r=summit?1.34:2.81;
      const n=summit?48:32;
      const weight=(opened?.46:1)*((s.braced && b===s.support?1.6:.6)+s.fold*.48);
      for(let i=0;i<n;i++) {
        if(summit?i%10>=8:i%4===0)continue;
        const a=T*i/n,d=T*(i+.84)/n,dx=Math.cos(a),dy=Math.sin(a),ex=Math.cos(d),ey=Math.sin(d);
        const w=summit?.064:.12;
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
