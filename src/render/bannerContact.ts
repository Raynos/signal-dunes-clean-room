// Low light under the falling captain. The road is heightfield sand,
// so drape small overlapping shadows onto it instead of tilting a
// single board through the heels on a bank.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Object3D, Vector3 } from 'three';
import { G } from '../core/g';
import { smoothstep } from '../core/math';
import { enemies } from '../enemies/util';
import type { HumanVisual } from './humans';

const points = [
  // Joint, x radius, z radius, clearance, strength.
  ['head', .32,.35,.16,.57],
  ['chest',.53,.56,.21,.60],
  ['hips', .46,.51,.18,.62],
  ['footL',.19,.26,.09,.59],
  ['footR',.19,.26,.09,.59],
  ['shinL',.235,.37,.11,.42],
  ['shinR',.235,.37,.11,.42],
  ['handL',.17,.21,.07,.48],
  ['handR',.17,.21,.07,.48],
] as const;
const rings=[1,.87,.43,.093,0];
const slices=12;
const stride=1+(rings.length-1)*slices;
const count=points.length*stride;

export class BannerContact {
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>;
  private readonly verts=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  private readonly ink=new BufferAttribute(new Float32Array(count*4),4).setUsage(DynamicDrawUsage);
  private readonly v=new Vector3();

  constructor(parent:Object3D){
    const geo=new BufferGeometry(),indices:number[]=[];
    geo.setAttribute('position',this.verts);
    geo.setAttribute('color',this.ink);
    for(let j=0;j<points.length;j++){
      const k=j*stride;
      for(let i=0;i<slices;i++){
        const a=k+1+i,b=k+1+(i+1)%slices;
        indices.push(k,b,a);
        for(let h=0;h<rings.length-2;h++){
          const u=a+h*slices,v=b+h*slices;
          indices.push(u,v,v+slices, u,v+slices,u+slices);
        }
      }
    }
    geo.setIndex(indices);
    this.mesh=new Mesh(geo,new MeshBasicMaterial({
      transparent:true,vertexColors:true,depthWrite:false,fog:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    }));
    this.mesh.name='Captain · contact';
    this.mesh.visible=this.mesh.frustumCulled=false;
    this.mesh.renderOrder=8;
    parent.add(this.mesh);
  }

  update(){
    const mesh=this.mesh;
    mesh.visible=false;
    for(const e of enemies){
      if(e.eliteId!=='captain_rusk'||e.mounted||e.remove||e.sleeping||!e.alive||!e.visual)continue;
      const body=(e.visual as HumanVisual).body;
      if(!body)continue;
      mesh.visible=true;
      body.bones.root.updateWorldMatrix(true,true);
      const C=Math.cos(e.yaw), S=Math.sin(e.yaw);
      let k=0;
      for(const [joint,w,l,clear,weight] of points){
        const v=this.v.setFromMatrixPosition(body.bones[joint].matrixWorld);
        const air=Math.max(0,v.y-G.terrain.heightAt(v.x,v.z)-clear);
        const strength=weight*(1-smoothstep(0,.57,air));
        const size=1+Math.min(air,.57);
        for(let r=0;r<rings.length;r++){
          const n=r===0?1:slices;
          for(let j=0;j<n;j++){
            const t=j*Math.PI*2/slices;
            const u=size*r/(rings.length-1);
            const dx=w*Math.cos(t)*u,dz=l*Math.sin(t)*u;
            const x=v.x+C*dx+S*dz,z=v.z-S*dx+C*dz;
            this.verts.setXYZ(k,x,G.terrain.heightAt(x,z)+.012,z);
            this.ink.setW(k++,rings[r]*strength);
          }
        }
      }
      this.verts.needsUpdate=this.ink.needsUpdate=true;
      return;
    }
  }
}
