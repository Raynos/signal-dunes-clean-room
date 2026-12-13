// Distant actors keep their real skeleton, attachments, and shader. At sub-pixel
// scales the small rings of a boot can share vertices, but feet moving in opposite
// directions cannot. Build an index only, preserving the actual bind-space samples.
import * as THREE from 'three';
import { skipCut } from './visibility';

const steps = [.014, .028, .059, .123, .236];
const GENERAL=2;
const lods = new WeakMap<THREE.BufferGeometry, Array<THREE.BufferGeometry|undefined>>();
interface Pick {source:THREE.BufferGeometry; active:THREE.BufferGeometry; level:number}
const picks = new WeakMap<THREE.SkinnedMesh,Pick>();
const world = new THREE.Vector3();

export function reducedSkin(g:THREE.BufferGeometry, cell:number) {
  const {position,skinIndex:bones,skinWeight:weights} = g.attributes;
  const index = g.index;
  if (!position || !index || !bones || !weights || index.count<1200 || g.groups.length) return g;
  const n=position.count;
  const cluster = new Map<number,number>();
  const reps = new Uint32Array(n);
  const owner = new Uint32Array(n);
  const error = new Float32Array(n);
  for (let i=0; i<n; i++) {
    const x=position.getX(i)/cell,y=position.getY(i)/cell,z=position.getZ(i)/cell;
    const a=Math.round(x),b=Math.round(y),c=Math.round(z);
    const d=(x-a)**2+(y-b)**2+(z-c)**2;
    let j=4*i;
    for(let k=j+1;k<4*i+4;k++) if(weights.array[k]>weights.array[j]) j=k;
    const id=(((bones.array[j]*4096+a)*4096+b)*4096+c);
    let p=cluster.get(id);
    if(p===undefined) {
      cluster.set(id,p=i);
      reps[p]=i; error[p]=d;
    } else if(d<error[p]) {
      reps[p]=i; error[p]=d;
    }
    owner[i]=p;
  }
  const src=index.array;
  const dst=n>65535?new Uint32Array(index.count):new Uint16Array(index.count);
  let k=0;
  for(let i=0;i<src.length;i+=3) {
    const a=reps[owner[src[i]]],b=reps[owner[src[i+1]]],c=reps[owner[src[i+2]]];
    if(a===b||b===c||c===a)continue;
    dst[k++]=a;dst[k++]=b;dst[k++]=c;
  }
  if(k<36||k>index.count*.9)return g;
  const reduced = new THREE.BufferGeometry();
  reduced.name=(g.name||'skin')+' · '+Math.round(cell*1000)+' mm';
  for(const [name,attr] of Object.entries(g.attributes))reduced.setAttribute(name,attr);
  reduced.setIndex(new THREE.BufferAttribute(dst.slice(0,k),1));
  reduced.boundingSphere=g.boundingSphere;
  reduced.boundingBox=g.boundingBox;
  return reduced;
}

function levelFor(g:THREE.BufferGeometry,level:number) {
  if(!level)return g;
  let set=lods.get(g);
  if(!set){
    set=[];lods.set(g,set);
    g.addEventListener('dispose',()=>{
      for(const proxy of set!)if(proxy&&proxy!==g)proxy.dispose();
      lods.delete(g);
    });
  }
  return set[level]??=reducedSkin(g,steps[level-1]);
}

// The local sun atlas covers 68 m with at most 2048 texels. Use the
// 14 mm joint-safe index for sub-texel leather seams and fingers. A
// separate index buffer is sufficient. Keep every live cloth and bone
// sample, and restore the eye index before any visible or physics pass.
function sunDetail(mesh:THREE.SkinnedMesh) {
  if(skipCut('sunSkin'))return;
  let original:THREE.BufferAttribute|null=null;
  mesh.onBeforeShadow=(_r,_o,_c,shadow,g)=>{
    if(!g.index || g.index.count<15000 || !(shadow as THREE.OrthographicCamera).isOrthographicCamera) return;
    const current=picks.get(mesh);
    if(!current || current.source!==g || current.level!==0) return;
    const reduced=levelFor(g,1);
    if(reduced===g || !reduced.index) return;
    original=g.index;
    g.setIndex(reduced.index);
  };
  mesh.onAfterShadow=(_r,_o,_c,_s,g)=>{
    if(!original)return;
    g.setIndex(original);
    original=null;
  };
}

/** Pixel footprint with hysteresis on both transitions. Evaluate once before the shadow
 * and colour passes so they agree. Re-arm if the player changes outfit. */
export function crowdDetail(scene:THREE.Scene,cam:THREE.PerspectiveCamera,height:number) {
  if(skipCut('crowd'))return;
  const footprint=2*Math.tan(cam.fov*Math.PI/360)/height;
  scene.traverseVisible(obj=>{
    const mesh=obj as THREE.SkinnedMesh;
    if(!mesh.isSkinnedMesh||!mesh.frustumCulled)return;
    let pick=picks.get(mesh);
    if(!pick||pick.active!==mesh.geometry){
      if(!pick)sunDetail(mesh);
      pick={source:mesh.geometry,active:mesh.geometry,level:0};
      picks.set(mesh,pick);
    }
    mesh.getWorldPosition(world);
    const dist=world.distanceTo(cam.position);
    // Extra steps for the detailed people in the market. Keep faces
    // complete at conversational distance and the player at full quality.
    const tailored=pick.source.userData.tailored && !skipCut('tailor');
    const minRange=tailored?(pick.level?8.5:10):25;
    const size=dist<minRange?0:dist*footprint/Math.max(.01,mesh.matrixWorld.getMaxScaleOnAxis());
    let level=pick.level;
    while(level<steps.length&&size>steps[level]*.91) level++;
    while(level>0&&size<steps[level-1]*.77) level--;
    if(!tailored && level<=GENERAL)level=0;
    if(level===pick.level)return;
    mesh.geometry=pick.active=levelFor(pick.source,level);
    pick.level=level;
  });
}
