import * as THREE from 'three';
import type { SingerSegment } from '../core/contracts';
import { singerFrame } from '../mounts/singerFrame';
import { lipAxis, singerShell } from './singerShell';

const origin=new THREE.Vector3(), delta=new THREE.Vector3();

/** Pose the entire body, including the throat and valves, in one skinned
 * draw. Rest-space slopes, pigments and normals never need re-uploading. */
export class SingerRig {
  readonly mesh:THREE.SkinnedMesh;
  private readonly spine:THREE.Bone[]=[];
  private readonly lips:THREE.Bone[]=[];
  private readonly axes:THREE.Vector3[]=[];
  private readonly low:THREE.BufferGeometry;
  private readonly high:THREE.BufferGeometry;

  constructor(segments:SingerSegment[], readonly spacing:number, readonly seat:number, mat:THREE.Material) {
    const low=this.low=singerShell(segments,spacing,seat,false);
    this.high=singerShell(segments,spacing,seat,true);
    const mesh=this.mesh=new THREE.SkinnedMesh(low,mat);
    mesh.name='singer';
    mesh.castShadow=mesh.receiveShadow=true;
    for(let i=0;i<segments.length;i++){
      const b=new THREE.Bone();
      b.name='vertebra_'+i;
      b.position.z=i*spacing;
      b.updateMatrix();
      b.matrixAutoUpdate=false;
      mesh.add(b);
      this.spine.push(b);
    }
    for(let i=0;i<4;i++){
      const b=new THREE.Bone(), a=new THREE.Vector3();
      b.name='valve_'+i;
      lipAxis(i,segments[0].radius,a,b.position);
      this.axes.push(a);
      this.spine[0].add(b);
      this.lips.push(b);
    }
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton([...this.spine,...this.lips]));
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(),spacing*Math.ceil(segments.length/2)+12);
  }

  update(segments:SingerSegment[],bank:number,mouth:number,time:number,eye:THREE.Vector3,aboard:boolean) {
    const mesh=this.mesh;
    origin.copy(segments[segments.length>>1].pos);
    mesh.position.copy(origin);
    let gap=Infinity, radius=0;
    for(let i=0;i<segments.length;i++){
      const b=this.spine[i], s=segments[i];
      const roll=bank*Math.max(0,1-Math.max(i-this.seat,0)/(segments.length*.61));
      delta.subVectors(s.pos,origin);
      radius=Math.max(radius,delta.length()+s.radius+7);
      singerFrame(s,roll,b.matrix).setPosition(delta);
      b.matrixWorldNeedsUpdate=true;
      gap=Math.min(gap,eye.distanceToSquared(s.pos));
    }
    mesh.boundingSphere!.radius=radius;
    mesh.geometry=aboard||gap<(mesh.geometry===this.high?55:44)**2?this.high:this.low;
    for(let i=0;i<4;i++){
      const lag=1-.044*(1+Math.sin(time*2+i*1.54));
      const breath=.026+.015*Math.sin(time*1.3+i*.36);
      this.lips[i].quaternion.setFromAxisAngle(this.axes[i],breath+.83*mouth*lag);
    }
  }
}
