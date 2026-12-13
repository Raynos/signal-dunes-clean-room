import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import type { SingerSegment } from '../core/contracts';

const col = new THREE.Color();
export const arc = Math.PI*2;
export type Profile = (u:number,v:number)=>void;

/** Rest space is one straight animal looking down -Z. Paint and growth
 * lines are attached here. Only the spine and four lip hinges move. */
export class SingerSkin {
  private pos:number[]=[];
  private color:number[]=[];
  private scale:number[]=[];
  private skin:number[]=[];
  private weights:number[]=[];
  private index:number[]=[];
  readonly n:number;
  readonly radii:number[];
  constructor(segments:SingerSegment[],readonly interval:number, readonly near:boolean) {
    this.n=segments.length;
    this.radii=segments.map(s=>s.radius);
  }

  radius(k:number) {
    const q=clamp(k,0,this.n-1), i=Math.floor(q);
    return lerp(this.radii[i],this.radii[Math.min(this.n-1,i+1)],q-i);
  }

  /** z is in metres. Optional pinning lets an overlapping plate move with
   * its root, without rubber stretching when it rides over the next one. */
  point(x:number,y:number,z:number,c:number,k=1,rough=.71,voice=0,bone?:number) {
    const t=bone??clamp(z/this.interval,0,this.n-1);
    const a=Math.floor(t), f=t-a;
    this.pos.push(x,y,z);
    this.skin.push(a,f?a+1:a,0,0);
    this.weights.push(1-f,f,0,0);
    col.setHex(c);
    this.color.push(col.r*k,col.g*k,col.b*k);
    this.scale.push(rough,voice);
  }

  /** For a dorsal panel, u increases to the right and v runs aft.
   * Shared vertices within a panel, sharp normals at splits and breaks. */
  panel(w:number,h:number,shape:Profile,reverse=false) {
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++) {
      const a=this.pos.length/3;
      shape(i/w,j/h);
      if(!i||!j)continue;
      const b=a-1,c=a-w-1,d=c-1;
      if(reverse)this.index.push(d,c,b,b,c,a);
      else this.index.push(d,b,c,b,a,c);
    }
  }

  /** Closed curved needles with an elliptical section. */
  tine(start:THREE.Vector3,mid:THREE.Vector3,end:THREE.Vector3,
       w:number,flat:number,dark:number,light:number,bone:number,voice=0) {
    const t=new THREE.Vector3().subVectors(end,start).normalize();
    const side=new THREE.Vector3(1,0,0);
    if(Math.abs(t.x)>.84)side.set(0,1,0);
    side.addScaledVector(t,-t.dot(side)).normalize();
    const cross=new THREE.Vector3().crossVectors(side,t);
    const p=new THREE.Vector3();
    this.panel(this.near?6:4,this.near?5:3,(u,v)=>{
      const r=w*(1-.976*v)*(1+.39*Math.sin(v*Math.PI));
      p.copy(start).multiplyScalar((1-v)*(1-v)).addScaledVector(mid,2*v*(1-v)).addScaledVector(end,v*v)
        .addScaledVector(side,Math.cos(arc*u)*r).addScaledVector(cross,Math.sin(arc*u)*r*flat);
      this.point(p.x,p.y,p.z,v<.48?dark:light,.53+.52*v,.48,voice*v,bone);
    });
  }

  geometry() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.color,3));
    g.setAttribute('aScale',new THREE.Float32BufferAttribute(this.scale,2));
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(this.skin,4));
    g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(this.weights,4));
    g.setIndex(this.index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
