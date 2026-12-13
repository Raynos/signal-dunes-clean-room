import { test, expect } from 'vitest';
import * as THREE from 'three';
import { SunReach } from '../src/render/visibility';
import { mulberry32 } from '../src/core/math';

test('retains an offscreen caster which shadows the lens but rejects one pointing away',()=>{
  const camera=new THREE.PerspectiveCamera(50,1,.12,230);
  const light=new THREE.OrthographicCamera(-34,34,34,-34,1,260);
  light.position.set(10,0,0);light.lookAt(0,0,0);light.updateMatrixWorld();
  const reach=new SunReach().set(camera,light,new THREE.Matrix4());
  const box=new THREE.Box3(new THREE.Vector3(8,0,-5),new THREE.Vector3(10,1,-4));
  expect(reach.reaches(box)).toBe(true);
  expect(reach.reaches(box.translate(new THREE.Vector3(-18,0,0)))).toBe(false);
  expect(reach.reaches(box.translate(new THREE.Vector3(18,5,0)))).toBe(false);
});

test('arbitrary eye, sunset and local parent still include every sampled caster between a visible point and the sun',()=>{
  const rng=mulberry32(77643);
  const camera=new THREE.PerspectiveCamera(66,1,.12,230);
  const light=new THREE.OrthographicCamera(-34,34,34,-34,1,260);
  const world=new THREE.Matrix4(), inv=new THREE.Matrix4(), box=new THREE.Box3(), reach=new SunReach();
  const toward=new THREE.Vector3(), sample=new THREE.Vector3(), size=new THREE.Vector3();
  let misses=0;
  for(let i=0;i<100;i++) {
    camera.aspect=i%2?.46:2.17;camera.updateProjectionMatrix();
    camera.position.set(rng()*102,rng()*160-80,rng()*310);
    camera.rotation.set((rng()-.5)*3,rng()*6.28,rng()-.5);
    camera.updateMatrixWorld();
    toward.set(rng()-.5,rng()*.87,rng()-.5).normalize();
    light.position.copy(toward).multiplyScalar(130);light.lookAt(0,0,0);light.updateMatrixWorld();
    world.makeRotationY(2*Math.PI*rng()).scale(size.set(.5+2*rng(),.72+2*rng(),.65+2*rng()));
    world.setPosition(rng()*105,-34,15);
    inv.copy(world).invert();
    reach.set(camera,light,world);
    for(let k=0;k<100;k++) {
      sample.set(2*rng()-1,2*rng()-1,2*(1-rng()**5)-1).unproject(camera);
      sample.addScaledVector(toward,255*rng()).applyMatrix4(inv);
      size.set(rng(),rng(),rng());
      box.setFromCenterAndSize(sample,size);
      if(!reach.reaches(box)) misses++;
    }
  }
  expect(misses).toBe(0);
});
