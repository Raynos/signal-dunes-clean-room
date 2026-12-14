// A smaller piece of the same banner as the saddle. Keep the aperture
// open on both sides, including the shadow. The simulation follows nine
// points in world space. The woven border follows the moving centreline.
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Matrix4,
  Mesh, MeshStandardMaterial, Vector3, type Object3D,
} from 'three';
import { U, atmo } from './atmosphere';
import { lerp, clamp } from '../core/math';

const N=9, span=.754, step=span/N;
const rings=[0,.043,.061,.124,.142,.198,.224,.31,.45,.57,.69,.795,.831,.858,.944,.96,1];
const ox=0x451920,red=0xb82b1c,rust=0x852119,gold=0xffc267;
const dyes=[ox,ox,gold,gold,ox,rust,red,red,red,red,red,rust,ox,gold,gold,ox,rust];
const sides=48;
const n=rings.length*sides;
const width=.446;
const thread=new Vector3(),rib=new Vector3(),cross=new Vector3(),v=new Vector3(),velocity=new Vector3();

export class GatePennant {
  private readonly pos=new BufferAttribute(new Float32Array(3*n),3).setUsage(DynamicDrawUsage);
  private readonly sheet=new Float32Array(2*n);
  private readonly mid=Array.from({length:N+1},()=>new Vector3());
  private readonly old=this.mid.map(()=>new Vector3());
  private readonly pole=new Vector3();
  private readonly pin=new Vector3();
  private readonly inverse=new Matrix4();
  private started=false;
  private time=0;
  readonly mesh:Mesh<BufferGeometry,MeshStandardMaterial>;

  constructor(private root:Object3D,private staff:Mesh) {
    const geo=new BufferGeometry(),c=new Color(),col=new BufferAttribute(new Float32Array(3*n),3);
    const index=[];
    // Connect two closed perimeters. Each ray starts on the diamond.
    for(let i=0;i<rings.length;i++)for(let j=0;j<sides;j++){
      const k=i*sides+j,f=j*4/sides;
      const x=f<=1?f:f<=2?1:f<=3?3-f:0;
      const y=f<=1?0:f<=2?f-1:f<=3?1:4-f;
      const a=x-.5,b=y-.397;
      const r=1/(Math.abs(a)/.229+Math.abs(b)/.147);
      let t=rings[i],dye=dyes[i];
      if(i===5 && j%2===0){t+=.085;dye=gold;}
      if(i===12 && j%2===0){t-=.084;dye=0xec6b2d;}
      const d=lerp(r,1,t),u=.5+d*a;
      let w=.397+d*b;
      // Both selvages finish well beyond the cleft.
      w-=Math.pow(w,5)*(.322-.625*Math.abs(u-.5));
      this.sheet[k*2]=u;
      this.sheet[k*2+1]=w;
      c.set(dye).multiplyScalar(.87+.13*Math.sin(i*9.11+j*3.12));
      col.setXYZ(k,c.r,c.g,c.b);
      if(i>0) {
        const next=i*sides+(j+1)%sides;
        index.push(k-sides,k,next,next,next-sides,k-sides);
      }
    }
    geo.setAttribute('position',this.pos);
    geo.setAttribute('color',col);
    geo.setIndex(index);
    const material=atmo(new MeshStandardMaterial({
      side:DoubleSide,vertexColors:true,roughness:.94,metalness:0,
    }),{rim:.26});
    const mesh=this.mesh=new Mesh(geo,material);
    mesh.name='Red Gate · the cut end';
    mesh.frustumCulled=false;
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    root.add(mesh);
  }

  update(dt:number,mounted:boolean) {
    if(this.started && dt<=0)return;
    this.staff.updateWorldMatrix(true,false);
    const world=this.staff.matrixWorld;
    this.inverse.copy(this.root.matrixWorld).invert();
    this.pin.set(0,0,-1.632).applyMatrix4(world);
    this.pole.set(0,0,-1).transformDirection(world);
    const floor=this.root.matrixWorld.elements[13]-(mounted?1.94:0)+.029;
    const w=U.uWind.value;
    const wind=2.5+4*w.y+6*w.w;
    if(!this.started || dt>.125 || this.pin.distanceToSquared(this.mid[0])>3.8) {
      const down=v.set(w.x*.35,-1,w.z*.35);
      down.addScaledVector(this.pole,-.81*down.dot(this.pole)).normalize();
      for(let i=0;i<=N;i++)this.old[i].copy(this.mid[i].copy(this.pin).addScaledVector(down,i*step));
      this.started=true;
    }
    // Interpolate the pin, even on a rapid reversal or a long display
    // frame. A length constraint on each section bounds the free end.
    const ticks=Math.max(1,Math.ceil(Math.min(.1,dt)*120)),h=Math.min(.1,dt)/ticks;
    const drag=Math.exp(-6.4*h);
    for(let tick=0;tick<ticks;tick++){
      this.time+=h;
      this.mid[0].lerp(this.pin,1/(ticks-tick));
      for(let i=1;i<=N;i++){
        const a=this.mid[i-1],b=this.mid[i],u=i/N;
        velocity.subVectors(b,this.old[i]).multiplyScalar(drag);
        if(velocity.lengthSq()>.04)velocity.setLength(.2);
        this.old[i].copy(b);
        const gust=Math.sin(this.time*12.4-u*7.6);
        b.add(velocity);
        b.x+=w.x*wind*h*h;
        b.y+=(-13.7+gust*3.2*u)*h*h;
        b.z+=w.z*wind*h*h;
        thread.subVectors(b,a);
        thread.addScaledVector(this.pole,-(.73-.49*u)*thread.dot(this.pole));
        if(thread.lengthSq()<1e-9)thread.set(0,-1,0);
        b.copy(a).addScaledVector(thread,step/thread.length());
        b.y=Math.max(floor,b.y);
      }
    }
    for(let k=0;k<n;k++){
      const u=this.sheet[2*k]-.5,w=clamp(this.sheet[2*k+1],0,1);
      const i=Math.min(N-1,Math.floor(w*N)),f=w*N-i;
      const a=this.mid[i],b=this.mid[i+1];
      thread.subVectors(b,a).normalize();
      // Bias the free end into the fold without pulling the pins
      // away from the two seams on the pole.
      cross.crossVectors(thread,this.pole).normalize();
      rib.copy(this.pole).addScaledVector(thread,-w*thread.dot(this.pole)).normalize();
      const billow=.044*w*Math.sin(16*w+u*4.6-this.time*10.2);
      const pleat=Math.min(1,6*w)*.019*Math.sin(u*18.85+w*7.8+this.time*2.6);
      v.copy(a).lerp(b,f).addScaledVector(rib,u*width*(1-.13*w))
        .addScaledVector(cross,billow+pleat);
      v.y=Math.max(floor,v.y);
      v.applyMatrix4(this.inverse);
      this.pos.setXYZ(k,v.x,v.y,v.z);
    }
    this.pos.needsUpdate=true;
    this.mesh.geometry.computeVertexNormals();
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
