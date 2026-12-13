import { it, expect } from 'vitest';
import * as THREE from 'three';
import { bakeEmber, burnStrength } from '../src/render/firelight';
import { flameGeometry } from '../src/render/firebed';
import { Post } from '../src/render/post';
import { U, mood } from '../src/render/atmosphere';

it('sees a west wall through both sides of the shadow texture seam, and open sky above',()=>{
  const mask=bakeEmber({x:1,y:1,z:2},(x,y,z,dx,dy,dz,reach)=>{
    const t=dx<0?-1/dx:Infinity;
    return {hit:t<reach && y+t*dy<3,t,x,y,z,nx:1,ny:0,nz:0};
  });
  const width=80;
  const equator=(mask.length/width-1)/2*width;
  expect(mask[equator]).toBeCloseTo(38,0);
  expect(mask[equator+width-1]).toBe(mask[equator]);
  expect(mask[equator+width/2]).toBe(255);
  expect(mask.at(-1)).toBe(255);
});

it('keeps the flame bases attached and the ember bed bounded and deterministic',()=>{
  const geo=flameGeometry();
  const stems=geo.getAttribute('aStem');
  const seeds=geo.getAttribute('aSeed');
  for(let i=0;i<stems.count;i++) {
    const r=Math.hypot(stems.getX(i),stems.getY(i));
    if(r+stems.getW(i)>.52 || stems.getZ(i)<=0 || !Number.isFinite(seeds.getY(i)))throw Error('bad tongue '+i);
  }
  expect(geo.index!.count/3).toBeLessThan(2200);
  expect(geo.getAttribute('aSeed').array).toEqual(flameGeometry().getAttribute('aSeed').array);
  for(let i=0;i<120;i++) {
    expect(burnStrength(i/30,120)).toBeGreaterThan(.78);
    expect(burnStrength(i/30,120)).toBeLessThan(1.06);
  }
});

it('uses camera space before projection for shafts, excludes night and the Undercroft',()=>{
  const old=U.uSunDir.value.clone(), interior=U.uUnderground.value, stars=mood.stars;
  const scene=new THREE.Scene();
  const lens=new THREE.PerspectiveCamera(52,1,.2,1200);
  const draws:number[]=[];
  const renderer={clear(){},setRenderTarget(){},render(pass:THREE.Scene) {
    if(pass===scene)return;
    const u=(pass.children[0] as THREE.Mesh<any,THREE.ShaderMaterial>).material.uniforms;
    if(u.uSunUv){
      expect(u.tDepth.value).toBeInstanceOf(THREE.DepthTexture);
      expect(u.uSunUv.value.x).toBeCloseTo(.5,4);
      draws.push(u.uStrength.value);
    }
  }};
  const post=new Post(renderer as any);
  post.setSize(256,256);
  try {
    U.uSunDir.value.set(0,0,-1);
    U.uUnderground.value=mood.stars=0;
    post.render(scene,lens,0,0);
    expect(draws[0]).toBeGreaterThan(0);
    U.uSunDir.value.set(0,0,1);
    post.render(scene,lens,0,0);
    U.uSunDir.value.set(0,0,-1);
    mood.stars=1;
    post.render(scene,lens,0,0);
    mood.stars=0;
    U.uUnderground.value=1;
    post.render(scene,lens,0,0);
    expect(draws).toHaveLength(1);
  }finally{
    U.uSunDir.value.copy(old);
    U.uUnderground.value=interior;
    mood.stars=stars;
    (post as any).dispose();
  }
});
