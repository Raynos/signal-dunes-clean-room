import * as THREE from 'three';
import { expect, it } from 'vitest';
import { G } from '../src/core/g';
import { Post } from '../src/render/post';

it('uses only the two half-size bloom passes, including on an odd-sized resize or a change of focal length', () => {
  const camera=new THREE.PerspectiveCamera(60,1,.12,6000);
  const scene=new THREE.Scene();
  const surfaces: number[][]=[];
  let target: THREE.WebGLRenderTarget | null=null;
  const renderer={
    setRenderTarget(rt:typeof target) {target=rt;},clear(){},
    render(layer:THREE.Scene) {
      if(layer===scene)return;
      const mesh=layer.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>;
      const u=mesh.material.uniforms;
      if(!u.uContact?.value || !(u.uFirst?.value || u.uLast?.value))return;
      expect(u.tRelief.value).toBe(post.depthTexture);
      const [near,ratio,dx,dy]=u.uRelief.value.toArray();
      expect(near).toBe(camera.near);
      expect(ratio).toBeCloseTo(camera.near/camera.far,10);
      expect(dx).toBeCloseTo(2/(post.sceneTarget.width*camera.projectionMatrix.elements[0]),9);
      expect(dy).toBeCloseTo(2/(post.sceneTarget.height*camera.projectionMatrix.elements[5]),9);
      surfaces.push([target!.width,target!.height,u.uContact.value]);
    },
  };
  const post=new Post(renderer as unknown as THREE.WebGLRenderer);
  const before=G.quality;
  try{
    post.raysEnabled=false;
    G.quality={...before,tier:2};
    post.setSize(402,874);
    post.render(scene,camera,0,0);
    expect(surfaces).toEqual([[201,437,1],[201,437,1]]);
    surfaces.length=0;
    camera.fov=29;
    camera.aspect=885/399;
    camera.near=.09;
    camera.updateProjectionMatrix();
    const old=post.depthTexture;
    post.setSize(885,399);
    expect(post.depthTexture).not.toBe(old);
    post.render(scene,camera,0,0);
    expect(surfaces).toEqual([[442,199,1],[442,199,1]]);
    surfaces.length=0;
    post.contacts='off';
    post.resolve(camera,0,0);
    post.contacts='auto';
    G.quality.tier=1;
    post.resolve(camera,0,0);
    G.quality.tier=0;
    post.resolve(camera,0,0);
    post.contacts='field';
    post.bloomEnabled=false;
    post.resolve(camera,0,0);
    expect(surfaces).toHaveLength(0);
    post.bloomEnabled=true;
    post.resolve(camera,0,0);
    expect(surfaces).toEqual([[442,199,2],[442,199,2]]);
  }finally{
    G.quality=before;
    (post as any).dispose();
  }
});
