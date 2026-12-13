import * as THREE from 'three';
import type { CreatureVisual } from '../core/contracts';
import { smoothstep } from '../core/math';
import { atmo } from '../render/atmosphere';

const base=new THREE.Vector3(), across=new THREE.Vector3(), up=new THREE.Vector3(), aft=new THREE.Vector3();
const a=new THREE.Vector3(), b=new THREE.Vector3(), point=new THREE.Vector3(), v=new THREE.Vector3();

/** The origin rides the crown of the cushion. Scale stays in the basis
 * so small and tall animals use the same local support profile. */
export function saddleFrame(visual:CreatureVisual, frame:THREE.Matrix4) {
  visual.root.updateWorldMatrix(true,true);
  if(!visual.point('saddle',base)||!visual.point('across',across)||!visual.point('upright',up))return false;
  across.sub(base);
  up.sub(base);
  aft.crossVectors(across,up).setLength(across.length());
  frame.makeBasis(across,up,aft).setPosition(base);
  return true;
}

/** Upper envelope of the cushion, rear horn, rail and bedroll, in the
 * body bone frame. Soft edges let the corners hang over either flank. */
export function saddleHeight(x:number,z:number,bare:boolean) {
  x=Math.abs(x);
  const fall=smoothstep(.156,.35,x);
  const seat=.015-fall*.16-.081*smoothstep(.07,.42,z);
  if(bare||z<.15||z>.72)return seat;
  const rail=(.185-.066*smoothstep(.008,.17,x))*(1-smoothstep(.14,.253,x));
  const roll=.058-.114*smoothstep(.305,.408,x);
  return Math.max(seat,
    -.12+(.12+rail)*(1-smoothstep(.035,.177,Math.abs(z-.369))),
    -.145+(.145+roll)*(1-smoothstep(.01,.136,Math.abs(z-.518))));
}

const bands=12, edges=6;
const left=new THREE.Vector3(), right=new THREE.Vector3();

/** Two loops through the pommel. When both hands are busy the long
 * part of each rein remains secured to the horn on the animal. */
export class Reins {
  readonly mesh:THREE.Mesh;
  private p=new THREE.BufferAttribute(new Float32Array(2*(bands+1)*edges*3),3).setUsage(THREE.DynamicDrawUsage);
  constructor(){
    const geo=new THREE.BufferGeometry();
    const colors:number[]=[], index:number[]=[];
    const tint=new THREE.Color();
    for(let k=0;k<2;k++)for(let i=0;i<=bands;i++)for(let j=0;j<edges;j++){
      const base=(k*(bands+1)+i)*edges, id=base+j, next=base+(j+1)%edges;
      if(i)index.push(id-edges,next-edges,id,next-edges,next,id);
      tint.setHex(i===2||i===bands-2?0xbd8643:(j+i)%3===0?0x492219:0x72422b);
      colors.push(tint.r,tint.g,tint.b);
    }
    geo.setAttribute('position',this.p);
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(index);
    this.mesh=new THREE.Mesh(geo,atmo(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));
    this.mesh.name='Saddle · hand loops';
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    this.mesh.castShadow=this.mesh.receiveShadow=true;
  }

  take(frame:THREE.Matrix4,l:THREE.Object3D,r:THREE.Object3D,speed:number) {
    this.mesh.visible=true;
    const slack=.039-.024*smoothstep(1,10,speed);
    for(let k=0;k<2;k++){
      const side=k?1:-1;
      a.set(side*.028,.09,-.572).applyMatrix4(frame);
      (k?r:l).getWorldPosition(b);
      left.setFromMatrixColumn(frame,0);
      v.subVectors(b,a).normalize();
      right.crossVectors(v,left);
      if(right.lengthSq()<.001)right.setFromMatrixColumn(frame,2);
      right.normalize();
      left.crossVectors(right,v).normalize();
      for(let i=0;i<=bands;i++){
        const t=i/bands;
        point.lerpVectors(a,b,t);
        point.y-=4*t*(1-t)*slack;
        for(let j=0;j<edges;j++){
          const u=j*2*Math.PI/edges, rib=i===2||i===bands-2?1.34:1;
          v.copy(point).addScaledVector(left,.008*rib*Math.cos(u)).addScaledVector(right,.012*rib*Math.sin(u));
          this.p.setXYZ((k*(bands+1)+i)*edges+j,v.x,v.y,v.z);
        }
      }
    }
    this.p.needsUpdate=true;
    this.mesh.geometry.computeVertexNormals();
  }
}
