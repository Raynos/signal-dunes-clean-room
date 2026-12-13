import { expect, test } from 'vitest';
import * as THREE from 'three';
import { Carried } from '../src/render/carried';
import { Batch, makePropMaterial } from '../src/world/dressing/kit';

const item=(x:number,z:number)=>{
  const b=new Batch();
  b.box(0,0,0,.33,.41,.28);
  const p=b.build(makePropMaterial());
  p.userData.walkerKit=true;
  p.matrixAutoUpdate=true;
  p.position.set(x,0,z);
  return p;
};
test('a carried object changes hands, keeps a shadow and becomes independent at conversation distance',()=>{
  const scene=new THREE.Scene(),eye=new THREE.PerspectiveCamera(60,1,.1,100);
  const mirror=eye.clone(),sun=new THREE.OrthographicCamera(-43,43,43,-43,.1,100);
  const kit=new Carried(scene,eye,sun,()=>true);
  const hand=new THREE.Group(),hip=new THREE.Group();
  hand.position.set(28,0,-15);hip.position.set(-1,0,-15);
  const cloth=item(1,-18), prop=item(0,0);
  scene.add(hand,hip,cloth);
  hand.add(prop);
  function step(){
    kit.prepare();scene.traverseVisible(kit.gather);kit.finish();scene.updateMatrixWorld(true);
    return scene.getObjectByName('Travelers · carried goods') as THREE.Mesh;
  }
  const mesh=step(),g=mesh.geometry;
  const see=()=>mesh.onBeforeRender({} as THREE.WebGLRenderer,scene,eye,g,mesh.material as THREE.Material,new THREE.Group());
  const shade=()=>mesh.onBeforeShadow({} as THREE.WebGLRenderer,mesh,eye,sun,g,mesh.customDepthMaterial!,new THREE.Group());
  const n=cloth.geometry.index!.count;
  expect(kit.draw(eye,prop,prop.geometry)).toBe(false);
  expect(kit.draw(sun,prop,prop.geometry)).toBe(false);
  expect(kit.draw(mirror,prop,prop.geometry)).toBe(true);
  see();expect(g.drawRange.count).toBe(n);
  shade();expect(g.drawRange.count).toBe(n*2);
  mesh.onBeforeRender({} as THREE.WebGLRenderer,scene,mirror,g,mesh.material as THREE.Material,new THREE.Group());
  expect(g.drawRange.count).toBe(0);
  see();expect(g.drawRange.count).toBe(n);
  hip.add(prop);
  expect(step().geometry).toBe(g);
  see();expect(g.drawRange.count).toBe(n*2);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.lambert.vertexShader,fragmentShader:THREE.ShaderLib.lambert.fragmentShader} as any;
  (mesh.material as THREE.Material).onBeforeCompile(shader,{} as THREE.WebGLRenderer);
  expect(shader.uniforms.uCarrier.value[0].elements[14]).toBe(-15);
  expect(shader.vertexShader).toContain('uCarrier[int(aCarrier)]');
  hip.position.z=-4;
  step();see();
  expect(kit.draw(eye,prop,prop.geometry)).toBe(true);
  expect(g.drawRange.count).toBe(n);
  prop.removeFromParent();
  const remaining=step();
  expect(remaining.geometry).not.toBe(g);
  expect(remaining.geometry.index!.count).toBe(n);
  cloth.visible=false;
  expect(step().visible).toBe(false);
  expect(kit.draw(eye,cloth,cloth.geometry)).toBe(true);
});

test('a crowd over the transform limit keeps a regular draw for every overflow item',()=>{
  const scene=new THREE.Scene(),eye=new THREE.PerspectiveCamera(),sun=new THREE.OrthographicCamera();
  const kit=new Carried(scene,eye,sun,()=>true);
  const row=Array.from({length:51},(_,i)=>item(0,-13-i));
  scene.add(...row);
  kit.prepare();scene.traverseVisible(kit.gather);kit.finish();
  expect(row.filter(m=>kit.draw(eye,m,m.geometry))).toEqual(row.slice(40));
});
