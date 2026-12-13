import { expect,it } from 'vitest';
import * as THREE from 'three';
import { tilesFor } from '../src/render/visibility';
import { skipEmptyBatches } from '../src/render/facing';
import { mulberry32 } from '../src/core/math';

it('only omits complete back-facing groups, even near a silhouette or inside a hollow face',()=>{
  const geometry=new THREE.TorusKnotGeometry(34,6,132,17,2,3);
  const table=tilesFor(geometry,36,0,undefined,true);
  const random=mulberry32(721);
  const eye=new THREE.Vector3(),a=eye.clone(),b=eye.clone(),c=eye.clone();
  const pos=geometry.attributes.position;
  let dropped=0,kept=0,front=0;
  for(let i=0;i<90;i++){
    const r=i<30?38:198;
    eye.set((random()-.5)*r, (random()-.5)*r, (random()-.5)*r);
    for(const t of table.tiles){
      if(!t.facing?.away(eye)){kept+=t.end-t.start;continue;}
      dropped+=t.end-t.start;
      for(let j=t.start;j<t.end;j+=3) {
        a.fromBufferAttribute(pos,table.source[j]);
        b.fromBufferAttribute(pos,table.source[j+1]).sub(a);
        c.fromBufferAttribute(pos,table.source[j+2]).sub(a);
        if(b.cross(c).dot(a.subVectors(eye,a))>0)front++;
      }
    }
  }
  expect(front).toBe(0);
  expect(dropped).toBeGreaterThan((kept+dropped)*.18);
  geometry.dispose();
});

it('skips an empty index or draw range but allows a full draw immediately after it',()=>{
  let submitted=0;
  const renderer={renderBufferDirect:()=>submitted++} as unknown as THREE.WebGLRenderer;
  skipEmptyBatches(renderer);
  const mesh=new THREE.Mesh(new THREE.BoxGeometry());
  const call=()=>renderer.renderBufferDirect(new THREE.Camera(),new THREE.Scene(),mesh.geometry,mesh.material,mesh,null!);
  call();
  mesh.geometry.setDrawRange(0,0); call();
  mesh.geometry.setDrawRange(0,Infinity); call();
  mesh.geometry.setIndex([]); call();
  expect(submitted).toBe(2);
  mesh.geometry.dispose();
  mesh.material.dispose();
});
