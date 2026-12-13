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
