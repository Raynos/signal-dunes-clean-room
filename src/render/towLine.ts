import * as THREE from 'three';
import { type Singer, SINGER_TUNING as T } from '../mounts/singer';
import { singerFrame } from '../mounts/singerFrame';
import { clamp01, lerp, smoothstep } from '../core/math';
import { atmo } from './atmosphere';

const span=32, braid=7;
const mat=new THREE.Matrix4(), a=new THREE.Vector3(), b=new THREE.Vector3();
const left=new THREE.Vector3(), up=new THREE.Vector3(), t=new THREE.Vector3();
const p=new THREE.Vector3(), q=new THREE.Vector3(), hook=new THREE.Vector3();
const end=new THREE.Vector3();

/** The line pulls over the hard edge of the hooked plate, goes slack
 * at the top of the vault and shortens into a handhold as the rider lands. */
export class TowLine {
  private readonly points=new THREE.BufferAttribute(new Float32Array((span+1)*braid*3),3);
  readonly mesh:THREE.Mesh;
  constructor(){
    const g=new THREE.BufferGeometry();
    const colors:number[]=[], idx:number[]=[];
    const pigment=new THREE.Color();
    for(let i=0;i<=span;i++)for(let j=0;j<braid;j++){
      const v=i*braid+j, w=i*braid+(j+1)%braid;
      if(i)idx.push(v-braid,w-braid,v,v,w-braid,w);
      pigment.setHex(i>=span-3?0xd9a75c:i<3?0x402321:(i+j)%4?0xb87239:0x774126);
      colors.push(pigment.r,pigment.g,pigment.b);
    }
    g.setAttribute('position',this.points.setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setIndex(idx);
    this.mesh=new THREE.Mesh(g,atmo(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));
    this.mesh.name='Singer • gold tow line';
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
  }

  follow(s:Singer,hand?:THREE.Object3D){
    this.mesh.visible=s.hasPlayer&&!!hand&&!s.riderDucked;
    if(!this.mesh.visible||!hand)return;
    const start=s.towSegment;
    const reach=smoothstep(.21,.84,s.climbProgress);
    const k=lerp(start,T.riderSeg,reach);
    const j=Math.floor(k),f=k-j;
    const anchor=(index:number,out:THREE.Vector3)=>{
      const seg=s.segments[index], r=seg.radius, a=lerp(.94,.21,reach);
      const roll=s.bank*Math.max(0,1-Math.max(index-T.riderSeg,0)/(s.segments.length*.61));
      out.set(s.towSide*r*1.075*Math.sin(a),r*1.047*Math.cos(a),lerp(.74,-1.36,reach));
      out.applyMatrix4(singerFrame(seg,roll,mat));
    };
    anchor(j,hook);
    if(f>0){anchor(j+1,end);hook.lerp(end,f);}
    hand.getWorldPosition(a);
    b.copy(hook);
    t.subVectors(b,a).normalize();
    left.set(t.z,0,-t.x);
    if(left.lengthSq()<1e-6)left.set(1,0,0);
    left.normalize();
    up.crossVectors(t,left);
    const sag=(.041+.21*Math.sin(Math.PI*reach))*Math.min(4.1,a.distanceTo(b));
    for(let i=0;i<=span;i++){
      const u=i/span;
      p.lerpVectors(a,b,u);
      p.y-=4*sag*u*(1-u);
      const w=lerp(.023,.041,clamp01(a.distanceTo(b)*.14));
      const width=i===span?.018:i>span-3?w*2:w;
      for(let j=0;j<braid;j++){
        const angle=j*2*Math.PI/braid;
        q.copy(p).addScaledVector(left,Math.cos(angle)*width).addScaledVector(up,Math.sin(angle)*width);
        this.points.setXYZ(i*braid+j,q.x,q.y,q.z);
      }
    }
    this.points.needsUpdate=true;
    this.mesh.geometry.computeVertexNormals();
  }
}
