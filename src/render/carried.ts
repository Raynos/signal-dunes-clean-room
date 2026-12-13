// A jug and its owner's belt are rigid even when they move to a new
// hand. Submit their own triangles with their live bone transforms.
// First-person, near-camera and conversation gear keep the individual
// materials and cutaways. Reflection still sees the original actors.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makePropMaterial } from '../world/dressing/kit';
import { replaceChunk } from './air';

const limit=40;
type Gate=(camera:THREE.Camera,obj:THREE.Object3D,g:THREE.BufferGeometry)=>boolean;
function transport(mat:THREE.Material,src:THREE.Material,poses:THREE.Matrix4[],lit:boolean){
  const key=src.customProgramCacheKey(),compile=src.onBeforeCompile;
  mat.customProgramCacheKey=()=>key+':palms';
  mat.onBeforeCompile=(shader,r)=>{
    compile.call(src,shader,r);
    shader.uniforms.uCarrier={value:poses};
    shader.vertexShader=replaceChunk(shader.vertexShader,'#include <common>',
      '#include <common>\nattribute float aCarrier;\nuniform mat4 uCarrier['+limit+'];');
    shader.vertexShader=replaceChunk(shader.vertexShader,'#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed=(uCarrier[int(aCarrier)]*vec4(transformed,1.)).xyz;');
    if(lit)shader.vertexShader=replaceChunk(shader.vertexShader,'#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\nobjectNormal=mat3(uCarrier[int(aCarrier)])*objectNormal;');
  };
}

export class Carried {
  private readonly matrices=Array.from({length:limit},()=>new THREE.Matrix4());
  private readonly pieces:THREE.Mesh[]=[];
  private readonly ends:number[]=[];
  private readonly frame=new Set<THREE.Object3D>();
  private readonly lens=new THREE.Frustum();
  private readonly proj=new THREE.Matrix4();
  private readonly pivot=new THREE.Vector3();
  private readonly sphere=new THREE.Sphere();
  private readonly mask=new Uint8Array(limit);
  private source=new Uint32Array();
  private mesh?:THREE.Mesh;
  private rebuild=false;

  constructor(private scene:THREE.Scene,private eye:THREE.Camera,private sun:THREE.Camera,private accept:Gate){}

  /** The source draws are suppressed for exactly these two cameras. */
  readonly draw:Gate=(camera,obj,g)=>
    !((camera===this.eye||camera===this.sun)&&this.frame.has(obj))&&this.accept(camera,obj,g);

  readonly gather=(obj:THREE.Object3D)=>{
    if(!obj.userData.walkerKit)return;
    const tool=obj as THREE.Mesh;
    tool.getWorldPosition(this.pivot);
    if(this.pivot.distanceToSquared(this.eye.position)<12*12)return;
    if(!this.pieces.includes(tool)){
      if(this.pieces.length===limit)return;
      this.pieces.push(tool);
      this.rebuild=true;
    }
    this.frame.add(tool);
  };

  prepare(){
    this.frame.clear();
    for(let i=this.pieces.length-1;i>=0;i--) {
      // Dropped by the streamer. The application can reuse the same
      // material, but the buffers belong to the old walker.
      let root:THREE.Object3D=this.pieces[i];
      while(root.parent)root=root.parent;
      if(root===this.scene)continue;
      this.pieces.splice(i,1);
      this.rebuild=true;
    }
  }

  finish(){
    if(!this.frame.size){if(this.mesh)this.mesh.visible=false;return;}
    if(this.rebuild) {
      const shapes=this.pieces.map(p=>p.geometry);
      const combined=mergeGeometries(shapes);
      const which=new Uint8Array(combined.getAttribute('position').count);
      let start=0,end=0;
      this.ends.length=0;
      for(let i=0;i<shapes.length;i++){
        const n=shapes[i].getAttribute('position').count;
        which.fill(i,start,start+n);
        start+=n;
        end+=shapes[i].index!.count;
        this.ends.push(end);
      }
      this.source=new Uint32Array(combined.index!.array);
      combined.setAttribute('aCarrier',new THREE.BufferAttribute(which,1));
      combined.setIndex(new THREE.BufferAttribute(this.source.slice(),1).setUsage(THREE.DynamicDrawUsage));
      this.mask.fill(2);
      if(!this.mesh){
        const src=makePropMaterial(),lit=src.clone();
        const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
        transport(lit,src,this.matrices,true);
        transport(depth,depth,this.matrices,false);
        const mesh=this.mesh=new THREE.Mesh(combined,lit);
        mesh.name='Travelers · carried goods';
        mesh.customDepthMaterial=depth;
        mesh.matrixAutoUpdate=false;
        mesh.frustumCulled=false;
        mesh.castShadow=mesh.receiveShadow=true;
        mesh.onBeforeRender=(_r,_s,c)=>this.select(c);
        mesh.onBeforeShadow=(_r,_o,_c,c)=>this.select(c);
        this.scene.add(mesh);
      }else{
        this.mesh.geometry.dispose();
        this.mesh.geometry=combined;
      }
      this.rebuild=false;
    }
    this.mesh!.visible=true;
  }

  private select(camera:THREE.Camera){
    const g=this.mesh!.geometry;
    if(camera!==this.eye && camera!==this.sun) {
      // A different lens sees the original actors. Do not draw a second copy.
      g.setDrawRange(0,0);
      this.mask.fill(2);
      return;
    }
    this.lens.setFromProjectionMatrix(this.proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let changed=false;
    for(let i=0;i<this.pieces.length;i++){
      const p=this.pieces[i], geo=p.geometry;
      let on=0;
      if(this.frame.has(p) && (camera!==this.sun || p.castShadow)){
        if(!geo.boundingSphere)geo.computeBoundingSphere();
        this.matrices[i].copy(p.matrixWorld);
        this.sphere.copy(geo.boundingSphere!).applyMatrix4(p.matrixWorld);
        if(this.lens.intersectsSphere(this.sphere)&&this.accept(camera,p,geo))on=1;
      }
      if(this.mask[i]!==on){this.mask[i]=on;changed=true;}
    }
    if(!changed)return;
    let start=0,k=0;
    for(let i=0;i<this.pieces.length;i++){
      const end=this.ends[i];
      if(this.mask[i]){
        g.index!.array.set(this.source.subarray(start,end),k);
        k+=end-start;
      }
      start=end;
    }
    g.setDrawRange(0,k);
    if(k){
      g.index!.clearUpdateRanges();
      g.index!.addUpdateRange(0,k);
      g.index!.needsUpdate=true;
    }
  }
}
