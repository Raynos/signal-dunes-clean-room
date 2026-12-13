import { expect,it } from 'vitest';
import * as THREE from 'three';
import { mulberry32 } from '../src/core/math';
import type { Area } from '../src/world/dressing/kit';
import { palm,finishGrove,buildGrove } from '../src/world/dressing/dateGrove';
import { dateAtlas,frondCharts,bladeWidth,bladeLength } from '../src/world/dressing/pinnae';

it('keeps three old roots, collision heights, reeds and market tint sequence',()=>{
  const fixed=mulberry32(109),paint=mulberry32(503);
  const posts:number[][]=[];
  const A={rng:mulberry32(109),props:{rng:mulberry32(503)},post:(...args:number[])=>posts.push(args),
    h:(x:number,z:number)=>x-z} as unknown as Area;
  for(let i=0;i<3;i++){
    palm(A,i+1,i+3,6.5,.2,.1);
    const n=11+Math.floor(fixed()*4);
    for(let j=0;j<n;j++){
      fixed();
      const dry=j%3===2&&fixed()<.45;
      fixed(); fixed(); fixed(); fixed();
      if(!dry)fixed();
      paint();
    }
    for(let j=0;j<3;j++){fixed();paint();}
  }
  expect(A.rng()).toBe(fixed());
  expect(A.props.rng()).toBe(paint());
  expect(posts).toEqual([[1,-2,3,5.2,.24],[2,-2,4,5.2,.24],[3,-2,5,5.2,.24]]);
  const group=new THREE.Group();
  finishGrove(A,group);
  finishGrove(A,group);
  expect(group.children).toHaveLength(1);
});

it('keeps openings in every pinnate spray and filtering gutters between them',()=>{
  const image=dateAtlas().image;
  for(let i=0;i<frondCharts;i++){
    let inside=0,bleed=0;
    for(let j=0;j<bladeLength;j++)for(let k=0;k<bladeWidth;k++){
      const a=image.data[4*(j*image.width+i*bladeWidth+k)+3];
      if(a>90)inside++;
      if(k===0||k===bladeWidth-1)bleed+=a;
    }
    expect(bleed).toBe(0);
    expect(inside/(bladeWidth*bladeLength)).toBeGreaterThan(.21);
    expect(inside/(bladeWidth*bladeLength)).toBeLessThan(.65);
  }
});

it('keeps the wood, hanging fruit and frond on their own surfaces in a single canopy draw',()=>{
  const tree={x:0,y:0,z:-8,h:7.8,yaw:.38,lean:.17,seed:14};
  const mesh=buildGrove([tree],'test');
  const geometry=mesh.geometry;
  const mode=geometry.attributes.aPalm;
  const p=geometry.attributes.position;
  expect(mode.count).toEqual(p.count);
  const count=geometry.index!.count;
  const scene=new THREE.Scene();
  const renderer={getRenderTarget:()=>({height:800})} as unknown as THREE.WebGLRenderer;
  const camera=new THREE.PerspectiveCamera(60,1.7,.1,750);
  const sample=(distance:number)=>{
    camera.position.set(0,6,distance-8);
    camera.lookAt(0,5,-8);
    camera.updateMatrixWorld();
    mesh.onBeforeRender(renderer,scene,camera,geometry,mesh.material,null!);
    const n=geometry.drawRange.count,index=geometry.index!.array;
    let invalid=0;
    for(let i=0;i<n;i+=3){
      const a=mode.getX(index[i]),b=mode.getX(index[i+1]),c=mode.getX(index[i+2]);
      if(a!==b||b!==c||a===undefined)invalid++;
    }
    expect(invalid).toBe(0);
    mesh.onAfterRender(renderer,scene,camera,geometry,mesh.material,null!);
    expect(geometry.index!.count).toEqual(count);
    expect(geometry.drawRange.count).toBe(Infinity);
    return n;
  };
  const full=sample(7),medium=sample(22),far=sample(110);
  expect(full).toBeGreaterThan(medium);
  expect(medium).toBeGreaterThan(far);
  expect(far).toBeGreaterThan(0);
  expect(sample(7)).toEqual(full);
  expect(mesh.customDepthMaterial).toBeDefined();
  expect(mesh.castShadow).toBe(true);
  geometry.dispose();
});

it('exchanges a near frond once for individual, rolled blades and keeps the sun proxy',()=>{
  const tree={x:0,y:0,z:0,h:7.8,yaw:.38,lean:.17,seed:14};
  const mesh=buildGrove([tree],'near');
  const eye=new THREE.Vector3(0,7.83,.63);
  const far=new THREE.Vector3(-13,1.6,19);
  mesh.closeFronds.select(far);
  expect(mesh.children.length).toBe(0);
  mesh.closeFronds.select(eye);
  const near=mesh.children[0] as THREE.Mesh;
  expect(near.visible).toBe(true);
  expect(near.castShadow).toBe(false);
  expect(near.receiveShadow).toBe(true);
  expect(near.material).toBe(mesh.material);
  const {position:p,aPalm:mode,normal}=near.geometry.attributes;
  const count=near.geometry.drawRange.count;
  const idx=near.geometry.index!;
  expect(count/3).toBeGreaterThan(20000);
  expect(count/3).toBeLessThanOrEqual(42*(136*18+48));
  const v=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),n=new THREE.Vector3();
  let wrong=0,degenerate=0,flip=0;
  for(let i=0;i<count;i+=3){
    const start=idx.getX(i),mid=idx.getX(i+1),end=idx.getX(i+2);
    if(Math.max(start,mid,end)>=p.count || mode.getX(start)!==4)wrong++;
    v.fromBufferAttribute(p,start);
    a.fromBufferAttribute(p,mid).sub(v);
    b.fromBufferAttribute(p,end).sub(v);
    n.fromBufferAttribute(normal,start);
    if(!(Math.abs(n.length()-1)<.00001) || !Number.isFinite(v.length()))wrong++;
    v.crossVectors(a,b);
    if(v.lengthSq()<1e-17)degenerate++;
    if(v.dot(n)<0)flip++;
  }
  expect(wrong).toBe(0);
  expect(degenerate).toBe(0);
  expect(flip/count*3).toBeLessThan(.05);
  const version=idx.version;
  mesh.closeFronds.select(eye);
  expect(idx.version).toBe(version);
  mesh.closeFronds.select(far);
  expect(near.visible).toBe(false);
  expect(near.geometry.drawRange.count).toBe(0);
  mesh.closeFronds.select(eye);
  expect(mesh.children).toHaveLength(1);
  expect(near.geometry.drawRange.count).toBe(count);
  near.geometry.dispose();
  mesh.geometry.dispose();
});

it('separates the fruit on near strands and restores the light hull across the water',()=>{
  const tree={x:0,y:-1,z:0,h:7.2,yaw:0,lean:0,seed:211};
  const mesh=buildGrove([tree],'dates');
  const geo=mesh.geometry,scene=new THREE.Scene();
  const kind=geo.getAttribute('aPalm'),p=geo.getAttribute('position');
  const camera=new THREE.PerspectiveCamera(76,1.6,.12,100);
  const renderer={getRenderTarget:()=>({height:800})} as unknown as THREE.WebGLRenderer;
  const shot=(range:number)=>{
    camera.position.set(0,5.25,range);
    camera.lookAt(0,5.25,0);
    camera.updateMatrixWorld();
    mesh.onBeforeRender(renderer,scene,camera,geo,mesh.material,null!);
    const count=geo.drawRange.count;
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    let solid=0,hull=0,bad=0;
    for(let i=0;i<count;i+=3){
      const q=geo.index!,j=q.getX(i),mode=kind.getX(j);
      if(mode===3)hull++;
      if(mode!==6)continue;
      solid++;
      a.fromBufferAttribute(p,j);
      b.fromBufferAttribute(p,q.getX(i+1));
      c.fromBufferAttribute(p,q.getX(i+2));
      if(!(a.y>3.7&&a.y<6.2&&a.distanceTo(b)<.096&&b.distanceTo(c)<.096))bad++;
    }
    mesh.onAfterRender(renderer,scene,camera,geo,mesh.material,null!);
    expect(bad).toBe(0);
    return {solid,hull};
  };
  const near=shot(2.5),far=shot(11);
  expect(near.solid).toBeGreaterThan(2400);
  expect(near.hull).toEqual(0);
  expect(far.solid).toEqual(0);
  expect(far.hull).toBeGreaterThan(0);
  expect(shot(2.5)).toEqual(near);
  geo.dispose();
});
