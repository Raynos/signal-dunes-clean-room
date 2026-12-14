// The skyline can be 300 m from the player. Keep the grit and smoke,
// but carry the slabs' actual broken edges outward in larger, lit blocks.
// The shell remains the source of every release, even if you look away.
import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute,
  InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { mulberry32 } from '../core/math';
import { G } from '../core/g';
import { SummitDust } from './summitDust';
import { atmo } from './atmosphere';

const capacity=124;
const gravity=13;

// A tilted cap, soft bed, and a splinter of the strata under it. The
// flanks have separate normals so the broken faces catch the last sun.
function flake(){
  const p:number[]=[], colors:number[]=[];
  const rim=[[-.93,-.46],[-.32,-.87],[.61,-.69],[1,.01],[.53,.64],[-.37,.89],[-.97,.24]];
  const ring=(h:number,s:number)=>rim.map(([x,z],i)=>
    new Vector3(x*s+h*.28,h+.12*x-.081*z+.094*Math.sin(i*1.61+h),z*s-h*.15));
  const beds=[ring(-.63,.53),ring(-.26,.93),ring(.13,1),ring(.25,.93),ring(.56,.71)];
  const c=new Color();
  const tri=(a:Vector3,b:Vector3,d:Vector3,col:number,k:number)=>{
    c.setHex(col).multiplyScalar(k);
    for(const v of [a,b,d]){p.push(v.x,v.y,v.z);colors.push(c.r,c.g,c.b);}
  };
  const colour=[0x53302b,0x743e2f,0xbe8054,0x995435];
  for(let j=0;j<rim.length;j++){
    const n=(j+1)%rim.length;
    for(let i=0;i<beds.length-1;i++){
      const a=beds[i],b=beds[i+1],k=.89+.15*Math.sin(j*4.13+i);
      tri(a[j],b[j],a[n],colour[i],k);
      tri(b[j],b[n],a[n],colour[i],k*1.13);
    }
    tri(beds[4][n],beds[4][j],new Vector3(.23,.72,-.12),0xcc9463,.81+.06*j);
    tri(beds[0][j],beds[0][n],new Vector3(-.21,-.78,.08),0x382221,1);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(p,3));
  g.setAttribute('color',new Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

class Spall {
  start=new Vector3();
  velocity=new Vector3();
  axis=new Vector3();
  scale=new Vector3();
  angle=0;
  spin=0;
  age=0;
}

export class SummitFall {
  readonly mesh=new InstancedMesh(flake(),atmo(new MeshStandardMaterial({
    vertexColors:true,roughness:.93,metalness:0,
  }),{terrainShadow:false,rim:.29}),capacity);
  readonly dust=new SummitDust();
  private slots=Array.from({length:capacity},()=>new Spall());
  private readonly matrix=new Matrix4();
  private readonly rot=new Quaternion();
  private readonly p=new Vector3();
  private readonly random=mulberry32(91841);
  private used=0;

  constructor(){
    const m=this.mesh;
    m.name='Summit • broken capstone';
    m.visible=false;
    m.count=0;
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    // A single shared bounds sphere would need rebuilding as the edges
    // separate. This batch lives only for the shell's descent.
    m.frustumCulled=false;
  }

  release(x:number,y:number,z:number,dx:number,dz:number,fall:number){
    if(y<48||fall>.62||this.used>=capacity)return;
    const r=this.random;
    // Large pieces fall with the old bedding. Smaller pieces are thrown
    // farther and turn faster. Strongest at the first split in each lip.
    if(fall>.12 && r()>.12)return;
    const count=y>109&&fall<.085 ? 4 : 1;
    for(let i=0;i<count&&this.used<capacity;i++){
      const b=this.slots[this.used++];
      const size=i===0 ? 1.14+Math.pow(r(),2)*4.78 : .54+r()*1.23;
      const speed=5+15/(size+.66)+r()*6;
      const cross=(r()-.5)*17;
      b.age=0;
      b.start.set(x,y,z);
      b.velocity.set(dx*speed-dz*cross,7+r()*17-fall*53, dz*speed+dx*cross);
      b.axis.set(dx+.53-r(),r()-.5,dz-.53+r()).normalize();
      b.angle=(r()-.5)*1.8;
      b.spin=(r()-.5)*5/size;
      b.scale.set(size*(.68+r()*.55),size*(.57+r()*.65),size*(.59+r()*.55));
    }
  }

  update(dt:number){
    const m=this.mesh;
    const reset=!!G.dungeon?.inside || G.uzur?.state==='dormant';
    const quiet=!!G.ui?.settings?.reduceMotion;
    if(reset)this.used=0;
    for(let i=0;i<this.used;){
      const b=this.slots[i],t=b.age+=dt;
      const p=this.p.copy(b.start).addScaledVector(b.velocity,t);
      p.y-=.5*gravity*t*t;
      if(t>8.5 || p.y < G.terrain.heightAt(p.x,p.z)-b.scale.y*1.5){
        this.slots[i]=this.slots[--this.used];
        this.slots[this.used]=b;
        continue;
      }
      if(!quiet)this.dust.trail(b.start,b.velocity,gravity,b.scale.x,t,dt);
      this.rot.setFromAxisAngle(b.axis,b.angle+b.spin*t);
      m.setMatrixAt(i++,this.matrix.compose(p,this.rot,b.scale));
    }
    this.dust.update(dt,G.camera?.position,reset||quiet);
    m.count=this.used;
    m.visible=!!this.used;
    if(m.visible)m.instanceMatrix.needsUpdate=true;
  }
}
