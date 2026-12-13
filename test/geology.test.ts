import { beforeAll, expect, test } from 'vitest';
import * as THREE from 'three';
import { prepareGeology,cliffIndices } from '../src/render/geology';
import { tileMesh, propTable, VisibleTiles } from '../src/render/visibility';
import { plateauGeometry } from '../src/render/plateau';
import { panelGrid } from '../src/world/dressing/kit';

beforeAll(prepareGeology);

test('a distant panel keeps its corners, wind samples, both sides and the peg below it',()=>{
  const pos:number[]=[], ids:number[]=[], ends:number[]=[];
  const panels=new Map();
  const face=panelGrid(33,Array.from({length:33},(_,i)=>i),Array.from({length:9},(_,i)=>i));
  const middle=panelGrid(33,[0,16,32],[0,4,8]);
  const far=panelGrid(33,[0,32],[0,8]);
  const n=33*9;
  for(const x of [-12,2,14,28]) {
    const base=pos.length/3;
    for(let side=0;side<2;side++) {
      for(let z=0;z<=8;z++)for(let i=0;i<=32;i++)pos.push(x+i/16,2+.1*Math.sin(i),-221+z/8);
      const start=base+side*n;
      for(let k=0;k<face.length;k+=3) ids.push(start+face[k],start+face[k+1+side],start+face[k+2-side]);
    }
    panels.set(base,{vertices:n,back:true,levels:[middle,far]});
    ends.push(pos.length/3);
    const peg=pos.length/3;
    pos.push(x,.1,-221,x+.04,.1,-221,x,2,-221);
    ids.push(peg,peg+1,peg+2);
    ends.push(pos.length/3);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(ids);
  const table=propTable(g,10,1,ends,panels)!;
  expect(table.tiles.length).toBe(4);
  for(const [i,tile] of table.tiles.entries()) {
    const base=i*(n*2+3), peg=base+n*2;
    expect(tile.end-tile.start).toBe(face.length*2+3);
    expect(tile.cuts!.map(set=>set.length)).toEqual([middle.length*2+3,far.length*2+3,far.length*2+3]);
    const cut=tile.cuts![2];
    expect([...cut.slice(0,3)]).toEqual([peg,peg+1,peg+2]);
    expect([...cut.slice(3,9)]).toEqual(far.map(k=>base+k));
    expect([...cut.slice(9)]).toEqual([0,2,1,3,5,4].map(k=>base+n+far[k]));
  }
  // A thread can leave no shadow while a beveled panel retains its
  // intermediate outline. The pegs must survive on both light and eye.
  const first=0, second=n*2+3;
  panels.set(first,{...panels.get(first),shadowLevel:0,levels:[[]]});
  panels.set(second,{...panels.get(second),shadowLevel:0});
  const shadowTable=propTable(g,10,1,ends,panels)!;
  const source=new VisibleTiles(shadowTable);
  const shadow=new VisibleTiles(shadowTable,true);
  const eye=new THREE.PerspectiveCamera(55,1,.1,320), world=new THREE.Matrix4();
  eye.updateMatrixWorld();
  source.select(eye,world);
  shadow.select(eye,world);
  expect(source.count).toBe(ids.length);
  expect(shadow.count).toBe(4*3+middle.length*2+face.length*4);
  expect(Array.from(shadow.attribute.array.slice(0,3))).toEqual([2*n,2*n+1,2*n+2]);
  expect(Array.from(shadow.attribute.array.slice(3,3+middle.length))).toEqual(middle.map(j=>j+second));
  expect(Array.from(shadow.attribute.array.slice(3+middle.length,6+middle.length)))
    .toEqual([middle[0],middle[2],middle[1]].map(j=>j+second+n));
  expect([...g.index!.array]).toEqual(ids);
});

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

test('a distant sun keeps separate world transforms on shared, indexed and loose faces',()=>{
  const base=new THREE.BufferGeometry();
  base.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 0,0,1],3));
  base.setIndex(new THREE.BufferAttribute(new Uint16Array([0,1,2, 0,2,3]),1));
  const before=base.index;
  const meshes=[new THREE.Mesh(base),new THREE.Mesh(base),new THREE.Mesh(base.toNonIndexed())];
  for(const [i,mesh] of meshes.entries()){
    mesh.position.set(2+i*6,3-i,8);
    mesh.scale.set(2,1+i,.5);
    mesh.rotation.y=.2*i;
    mesh.updateMatrixWorld();
  }
  const g=plateauGeometry(meshes,724/2048)!;
  expect(g.getAttribute('position').count).toBe(4+4+6);
  expect(g.index!.count).toBe(18);
  for (let tri=0;tri<18;tri++){
    const p=new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'),g.index!.getX(tri));
    const q=new THREE.Vector3().fromBufferAttribute(base.getAttribute('position'),before!.getX(tri%6));
    expect(p.distanceTo(q.applyMatrix4(meshes[Math.floor(tri/6)].matrixWorld))).toBeLessThan(.00001);
  }
  expect(base.index).toBe(before);
  expect(meshes[2].geometry.index).toBeNull();
  expect(plateauGeometry([],724/2048)).toBeUndefined();
});

test('far shadow uses the texel in world units and cannot alter eye, local shadow or ray indices',()=>{
  const geometry=new THREE.SphereGeometry(12,96,72);
  const original=geometry.index!, copy=original.array.slice();
  const mesh=new THREE.Mesh(geometry);
  tileMesh(mesh,8,0,'cliff');
  const first=plateauGeometry([mesh],724/2048)!;
  expect(first.index!.count).toBeLessThan(original.count/4);
  expect(first.index!.count).toBeGreaterThan(100);
  expect(first.index!.array.every(i=>i<first.getAttribute('position').count)).toBe(true);
  const points=new Set(Array.from({length:geometry.attributes.position.count},(_,i)=>
    new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,i).toArray().join()));
  for (let i=0;i<first.attributes.position.count;i++)
    expect(points.has(new THREE.Vector3().fromBufferAttribute(first.attributes.position,i).toArray().join())).toBe(true);
  mesh.scale.setScalar(3);
  mesh.updateMatrixWorld();
  const larger=plateauGeometry([mesh],724/2048)!;
  expect(larger.index!.count).toBeGreaterThan(first.index!.count);
  expect(geometry.index).toBe(original);
  expect(geometry.index!.array).toEqual(copy);
  expect(geometry.drawRange.count).toBe(Infinity);
});
