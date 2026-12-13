import { beforeAll, expect, test } from 'vitest';
import * as THREE from 'three';
import { prepareGeology,cliffIndices } from '../src/render/geology';
import { tileMesh } from '../src/render/visibility';

beforeAll(prepareGeology);

test('a whole rim simplifies while retaining the actual survey vertices',()=>{
  const g = new THREE.SphereGeometry(17,112,72);
  const original = g.index!.array.slice();
  const [mid, far] = cliffIndices(g);
  expect(mid.length).toBeLessThan(original.length*.6);
  expect(far.length).toBeLessThan(mid.length);
  for(const cut of [mid,far]) {
    expect(cut.length%3).toBe(0);
    expect(cut.every(i=>i<g.getAttribute('position').count)).toBe(true);
  }
  expect(g.index!.array).toEqual(original);
});

test('the near eye and sun see the full cliff, the far eye switches once, and physics never changes',()=>{
  const g = new THREE.SphereGeometry(17,112,72);
  const original = g.index!;
  const m = new THREE.Mesh(g);
  tileMesh(m,8,0,'cliff');
  const eye=new THREE.PerspectiveCamera(66,1,.1,2000);
  const sun=new THREE.OrthographicCamera(-40,40,40,-40,.1,2000);
  const fake={getRenderTarget:()=>({height:500})} as THREE.WebGLRenderer;
  const scene=new THREE.Scene(), group={} as THREE.Group;
  function count(z:number, camera:THREE.Camera = eye) {
    camera.position.z=z; camera.updateMatrixWorld();
    m.onBeforeRender(fake, scene, camera, g, m.material, group);
    const n=g.drawRange.count;
    m.onAfterRender(fake, scene, camera, g, m.material, group);
    expect(g.index).toBe(original);
    expect(g.drawRange.count).toBe(Infinity);
    return n;
  }
  expect(count(55)).toBe(original.count);
  const far=count(205);
  expect(far).toBeLessThan(.4*original.count);
  expect(count(205,sun)).toBe(original.count);
  expect(count(203)).toBe(far);
  expect(count(57)).toBe(original.count);
});
