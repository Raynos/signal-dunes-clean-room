import * as THREE from 'three';
import type { CombatApi } from '../core/contracts';
import { clamp, lerp, smoothstep } from '../core/math';
import { G } from '../core/g';
import { LashKnots } from './lashKnots';
import { atmo } from './atmosphere';

const sides=7, span=48;
const along=new THREE.Vector3(), left=new THREE.Vector3(), up=new THREE.Vector3();
const x=new THREE.Vector3(), y=new THREE.Vector3(), p=new THREE.Vector3();
const axis=new THREE.Vector3();
const tau=2*Math.PI;

/** A tapered hide braid. Parallel transport the cross-section instead of
 * billboarding through the camera, which goes edge-on on the high cast. */
export class LashLine {
  private readonly spine=Array.from({length:span+1},()=>new THREE.Vector3());
  private readonly skin=new THREE.BufferAttribute(new Float32Array((span+1)*sides*3),3)
    .setUsage(THREE.DynamicDrawUsage);
  private readonly normals=new THREE.BufferAttribute(new Float32Array((span+1)*sides*3),3)
    .setUsage(THREE.DynamicDrawUsage);
  readonly mesh:THREE.Mesh;
  private readonly knots:LashKnots;
  constructor(){
    const g=new THREE.BufferGeometry();
    const indices:number[]=[], color:number[]=[];
    const dye=new THREE.Color();
    for(let j=0;j<=span;j++)for(let i=0;i<sides;i++){
      const a=j*sides+i,b=j*sides+(i+1)%sides;
      if (j) indices.push(a-sides,b-sides,a,a,b-sides,b);
      if (j===1 || j===span-2 || j===span-4) dye.setHex(0xf6be61);
      else if (j===span-3) dye.setHex(0x78eadb);
      else if (j<4 || j===span-1) dye.setHex(0x43231b);
      else dye.setHex((j+i)%7===0 ? 0xf4b459 : (j-i)%3 ? 0x925027 : 0x552a1e);
      color.push(dye.r,dye.g,dye.b);
    }
    for(let k=2;k<sides;k++)indices.push(0,k,k-1,span*sides,span*sides+k-1,span*sides+k);
    g.setAttribute('position',this.skin);
    g.setAttribute('normal',this.normals);
    g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    g.setIndex(indices);
    const mat=atmo(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62}),{rim:.43});
    this.mesh=new THREE.Mesh(g,mat);
    this.knots=new LashKnots(mat);
    this.mesh.add(this.knots.mesh);
    this.mesh.frustumCulled=false;
    this.mesh.name='Courier • ochre lash';
    this.mesh.visible=false;
  }

  update(h:THREE.Vector3,grip:CombatApi['whip']|undefined,cam:THREE.Vector3,now:number) {
    this.mesh.visible=false;
    if(!grip?.active)return;
    const tip=grip.tip;
    const length=tip.distanceTo(h);
    if(length<.03)return;
    this.mesh.visible=true;
    const latched=grip.phase==='latched', release=grip.phase==='recover';
    const fade=release?1-smoothstep(.67,1,grip.t):1;
    along.subVectors(tip,h).normalize();
    left.set(-along.z,0,along.x);
    if(left.lengthSq()<.0001)left.set(1,0,0);
    left.normalize();
    const rise=Math.hypot(along.x,along.z);
    const slack=latched?.008:release?.07:.049;
    // Gravitational sag depends on horizontal reach. The moving end
    // sends a short travelling bend down the line when the catch lets go.
    const sag=Math.min(length,16)*slack*rise;
    const slackening=release ? Math.sin(grip.t*Math.PI) : 0;
    const spread=latched?.016:clamp(length*.052,.015,.37);
    for(let j=0;j<=span;j++){
      const u=j/span;
      const env=4*u*(1-u);
      const wave=spread*Math.sin(u*(latched?11:6)-now*(latched?25:19));
      const draw=slackening*Math.min(.73,length*.28)*(1.1-u);
      const v=this.spine[j].lerpVectors(h,tip,u);
      v.addScaledVector(left,(wave+draw)*env);
      v.y+=(.46*draw-sag)*env;
    }
    x.copy(left);
    for(let j=0;j<=span;j++){
      const v=this.spine[j];
      axis.subVectors(this.spine[Math.min(j+1,span)],this.spine[Math.max(0,j-1)]).normalize();
      up.crossVectors(axis,x);
      if(up.lengthSq()<.0001)up.crossVectors(axis,Math.abs(axis.y)<.9?y.set(0,1,0):y.set(1,0,0));
      up.normalize();
      x.crossVectors(up,axis);
      const range=Math.min(52,cam.distanceTo(v));
      const radius=(lerp(.018,.007,j/span)+.00065*range)*fade;
      const binding=j===1?1.34:j===span-2||j===span-4?1.73:j===span-3?1.35:1;
      for(let k=0;k<sides;k++){
        const a=tau*k/sides+.21*j,i=j*sides+k;
        p.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
        this.normals.setXYZ(i,p.x,p.y,p.z);
        p.multiplyScalar(radius*binding).add(v);
        this.skin.setXYZ(i,p.x,p.y,p.z);
      }
    }
    this.knots.update(this.spine,cam,now,fade,G.bounties?.records);
    this.normals.needsUpdate=this.skin.needsUpdate=true;
  }
}
