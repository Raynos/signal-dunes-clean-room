import { beforeAll, expect, test } from 'vitest';
import * as THREE from 'three';
import { prepareGeology,cliffIndices } from '../src/render/geology';
import { tileMesh, propTable, VisibleTiles } from '../src/render/visibility';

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

test('dressing keeps every near part whole and avoids joins between distant cells',()=>{
  const part = new THREE.SphereGeometry(1,30,20), pos:number[] = [], indices:number[] = [], ends:number[] = [];
  const points=part.getAttribute('position');
  const centre=[-4,4,-4,4];
  for(let j=0;j<4;j++) {
    const base=pos.length/3;
    for(let i=0;i<points.count;i++) {
      pos.push(centre[j]+points.getX(i),points.getY(i),points.getZ(i)-(j<2?18:200));
    }
    for(const n of part.index!.array)indices.push(n+base);
    ends.push(pos.length/3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(indices);
  const table=propTable(g,10,.2,ends)!;
  expect(table.tiles.length).toBe(4);
  const camera=new THREE.PerspectiveCamera(65,2,.2,1000);
  const selection=new VisibleTiles(table);
  selection.select(camera, new THREE.Matrix4(),camera.position,.0021);
  const count=part.index!.count;
  expect(selection.count).toBeLessThan(3*count);
  expect(selection.count).toBeGreaterThan(2*count);
  const buffer=selection.attribute.array;
  const near=buffer.slice(0,count*2);
  expect(near).toEqual(g.index!.array.slice(0,2*count));
  const owner=(id:number)=>Math.floor(id/points.count);
  let welded=false;
  for(let i=0;i<selection.count;i+=3) {
    if(owner(buffer[i])!==owner(buffer[i+1])||owner(buffer[i])!==owner(buffer[i+2]))welded=true;
  }
  expect(welded).toBe(false);
  const sun=new VisibleTiles(table);
  sun.select(camera,new THREE.Matrix4());
  expect(sun.count).toBe(4*count);
});

test('the far silhouette includes the complete indices of each narrow overhead flag',()=>{
  const body = new THREE.SphereGeometry(.5,26,16);
  const flag = new THREE.PlaneGeometry(3,.13,4,2);
  const pos:number[]=[], ids:number[]=[], ends:number[]=[], pennants:number[][]=[];
  for(const x of [-12,2,14,28]) {
    for(const geo of [body,flag]) {
      const base=pos.length/3;
      const p=geo.getAttribute('position');
      for(let i=0;i<p.count;i++) pos.push(p.getX(i)+x,2+p.getY(i),-221+p.getZ(i));
      const list=Array.from(geo.index!.array,i=>i+base);
      ids.push(...list);
      if(geo===flag)pennants.push(list);
      ends.push(pos.length/3);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('aSurf',new THREE.BufferAttribute(new Uint8Array(pos.length/3*4),4));
  g.setIndex(ids);
  const table=propTable(g,8,1,ends)!;
  expect(table.tiles.length).toBe(4);
  for(let i=0;i<4;i++){
    const cuts=table.tiles[i].cuts!;
    expect(cuts.length).toBe(3);
    for(const cut of cuts)expect([...cut.slice(-pennants[i].length)]).toEqual(pennants[i]);
  }
});
