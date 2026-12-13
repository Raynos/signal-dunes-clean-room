// The three cracked leaves at each heel and the stones that rise from a
// sniper's old footprint use the sleeper's palette and shadow transform path.
import * as THREE from 'three';
import { G } from '../core/g';
import { clamp01, mulberry32 } from '../core/math';
import { makeRockMaterial, ROCK_PALETTES } from '../world/rocks';
import type { SleeperRig } from '../entities/sleeperRig';
import type { UzurTor } from '../boss/uzurTor';
import { Fault } from './shoulderStone';
import { StoneBatch } from './stoneBatch';

const V=THREE.Vector3,TAU=Math.PI*2;
function chip(mat:THREE.ShaderMaterial,i:number,plate=false) {
  const rng=mulberry32(7571+i*52);
  const flake=new Fault(new V(32*rng(),41*rng(),34*rng()));
  const r=plate?1:i%6===0?1.15:.16+rng()*.33;
  const rx=plate?1.55:r*(.71+rng()*.38),rz=plate?6.2:r*(.62+rng()*.75);
  const h=plate?1.12:r*.68;
  const n=plate?7:5;
  const base:THREE.Vector3[]=[],top:THREE.Vector3[]=[],band:THREE.Vector3[]=[];
  for(let j=0;j<n;j++){
    const a=TAU*(j+rng()*.32)/n;
    const x=Math.cos(a)*rx,z=Math.sin(a)*rz;
    const y=h*(.52+rng()*.41);
    const lip=1.02+rng()*.34;
    base.push(new V(.74*x,-y*.87,z*.83));
    band.push(new V(x*lip,rng()*.14,z*lip));
    top.push(new V(x*.82,y,z));
  }
  flake.join(top,band,.44);
  flake.join(band,base,.21);
  flake.close(top,true,.72);
  flake.close(base);
  return flake.mesh(mat);
}

/** The shaft used to rest on the temporary lip. A permanent shoulder
 * connects it to the ridge underneath that lip, also in its fallen pose. */
export function crownSeat(rig:SleeperRig) {
  const bed=new THREE.Group();
  bed.name='Uzur • crown roots';
  const rng=mulberry32(32922);
  for(let i=-1;i<=1;i++) {
    const layer=new Fault(new V(16+i,41,20));
    const ring=(h:number,r:number,k:number)=>{
      const pts:THREE.Vector3[]=[];
      for(let n=0;n<10;n++){
        const a=TAU*(n+rng()*.15)/10;
        const width=(i===0?8.6:5.2)*r*(.85+rng()*.24);
        const x=i*(6.1+k*1.37)+Math.cos(a)*width;
        const y=41.7-11.3*k+Math.sin(a)*width*.91;
        pts.push(new V(x,y,h+rng()*1.4));
      }
      return pts;
    };
    const top=ring(i===0?25.6:24,.75,0);
    const lip=ring(22,.94,.23),heel=ring(14,1.21,.75),inner=ring(6,.95,1.2);
    layer.close(top,false,.47);
    layer.join(top,lip,.32);
    layer.join(lip,heel,.13);
    layer.join(heel,inner,.05);
    layer.close(inner,true);
    const m=layer.mesh(rig.material);
    m.userData.rock=true;
    bed.add(m);
  }
  rig.bones.chest.add(bed);
  return bed;
}

export class StrideStone {
  private readonly group=new THREE.Group();
  private readonly fan:THREE.Mesh[]=[];
  private readonly stone:THREE.Mesh[]=[];
  private readonly mat=makeRockMaterial({...ROCK_PALETTES.sleeper,dark:0x45332d,light:0x946450,dustAmount:.72,strata:2.4},{groundShadow:false,side:THREE.DoubleSide});
  private readonly batch:StoneBatch;

  constructor(private rig:SleeperRig,seat:THREE.Group) {
    for(const root of seat.children)(root as THREE.Mesh).material=this.mat;
    this.group.name='Uzur • loose plates';
    this.group.matrixAutoUpdate=false;
    this.mat.uniforms.uLocalTex.value=1;
    this.mat.uniforms.uVeinGlow.value=.08;
    for(let i=0;i<6;i++)this.fan.push(chip(this.mat,i,true));
    for(let i=0;i<7*6;i++)this.stone.push(chip(this.mat,i));
    this.group.add(...this.fan,...this.stone);
    this.group.visible=false;
    rig.root.add(this.group);
    this.batch=new StoneBatch(rig.root,this.mat,'Uzur • heel and fall');
    rig.stone.push(this.batch);
  }

  update(u:UzurTor) {
    this.group.visible=false;
    if(u.state!=='fight' && !u.settling.active)return;
    let used=0;
    for(let i=0;i<this.fan.length;i++) {
      const f=u.bearing.feet[i<3?2:3],m=this.fan[i];
      m.visible=u.phase===1 && f.flare>.06;
      if(!m.visible)continue;
      const a=u.contacts[f.index],k=f.flare;
      const leaf=i%3-1;
      const yaw=Math.atan2(f.dx,f.dz)+leaf*(.14+.27*k);
      const v=m.position;
      v.lerpVectors(a,f.heel,.58);
      v.x+=f.dz*leaf*1.54*k;
      v.z-=f.dx*leaf*1.54*k;
      v.y-=1.52*(1-k);
      v.y+=leaf===0?.38:0;
      const slope=Math.atan2(a.y-f.heel.y,Math.hypot(a.x-f.heel.x,a.z-f.heel.z));
      m.rotation.set(slope+(1-k)*.53,yaw,leaf*.36,'YXZ');
      m.scale.set(k,.45+k*.62,.78+.36*k);
      this.group.visible=true;
    }
    if(u.settling.active)for(const f of u.settling.fragments){
      if(!f.live || !f.size)continue;
      const m=this.stone[used++];
      m.visible=true;
      m.position.copy(f.pos);
      m.rotation.set(f.turn+f.offset,f.angle+f.turn*.42,f.angle+.51*f.turn);
      const radius=(used-1)%6===0?1.15:.36;
      const s=f.size/radius;
      m.scale.set(s,.85*s,1.14*s);
    }
    for(const h of u.hazards.list){
      if(h.fxKind!=='stone_chips' || h.active || used>=this.stone.length)continue;
      const p=clamp01(h.t/h.delay);
      for(let i=0;i<6;i++){
        const m=this.stone[used++];
        m.visible=true;
        const a=TAU*i/5+.18*p;
        const crag=i===0;
        const r=crag?0:h.r*.74+Math.sin(i*.31+h.x);
        const rise=clamp01(p/.68);
        const drop=clamp01((p-.72)/.28);
        const y=(.42+(crag?8.64:2.37+.92*Math.sin(i))*rise*(2-rise))*(1-drop*drop);
        const x=h.x+Math.sin(a)*r,z=h.z+Math.cos(a)*r;
        m.position.set(x,G.terrain.heightAt(x,z)+y,z);
        m.rotation.set(.4*p+a,p*3+2*i,2.8*p+a);
        m.scale.setScalar(clamp01(p*6));
      }
    }
    for(let i=used;i<this.stone.length;i++)this.stone[i].visible=false;
    if(used)this.group.visible=true;
    if(this.group.visible) {
      // The contact and the suspended fall live in world space even as
      // the mountain turns above them. The depth pass sees this matrix.
      this.rig.root.updateWorldMatrix(true,false);
      this.group.matrix.copy(this.rig.root.matrixWorld).invert();
      this.group.matrixWorldNeedsUpdate=true;
    }
  }

  dispose() {
    this.group.removeFromParent();
    for(const m of this.group.children as THREE.Mesh[])m.geometry.dispose();
    const index=this.rig.stone.indexOf(this.batch);
    if(index!==-1)this.rig.stone.splice(index,1);
    this.batch.mesh.removeFromParent();
    this.batch.texture.dispose();
    this.batch.mesh.geometry.dispose();
    this.batch.shadow.dispose();
    this.mat.dispose();
  }
}
