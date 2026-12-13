import { it, expect } from 'vitest';
import * as THREE from 'three';
import { bakeEmber, burnStrength, FIRE_LIGHT, HearthLight, OilSpill } from '../src/render/firelight';
import { Batch } from '../src/world/dressing/kit';
import { oilLantern } from '../src/world/dressing/lastwaterFixtures';
import { flameGeometry } from '../src/render/firebed';
import { Post } from '../src/render/post';
import { U, mood } from '../src/render/atmosphere';

it('places a light at the centre of the shade after a turned frame and keeps a single shadow through LODs',()=>{
  const batch=new Batch();
  batch.frame(-19.5,-13,1,-Math.PI/2,()=>{
    for(const near of [true,false])oilLantern(batch,1,2.314,2.535,.98,near);
  });
  const mat=new THREE.MeshBasicMaterial();
  const mesh=batch.build(mat);
  const w=mesh.userData.oilWicks as THREE.Vector4[];
  expect(w).toHaveLength(2);
  expect(w[0].x).toBeCloseTo(-22.035);
  expect(w[0].y).toBeCloseTo(-13+2.314+.127*.98);
  expect(w[0].z).toBeCloseTo(2);
  const eye=new THREE.Vector3(w[0].x,w[0].y,w[0].z);
  let casts=0;
  const lamps=new OilSpill(w,(x,y,z,_a,_b,_c,t)=>{
    casts++;
    return {hit:false,t,x,y,z,nx:0,ny:1,nz:0};
  });
  lamps.update(eye,0,0);
  expect(casts).toBe(0);
  lamps.update(eye,1,1);
  expect(FIRE_LIGHT.uOilCount.value).toBe(1);
  expect(casts).toBe(80*23);
  const power=FIRE_LIGHT.uHearth.value[2].w;
  expect(power).toBeGreaterThan(1);
  lamps.update(new THREE.Vector3(90,0,0),2,1);
  expect(FIRE_LIGHT.uOilCount.value).toBe(0);
  lamps.update(eye,3,.23);
  expect(casts).toBe(80*23);
  expect(FIRE_LIGHT.uHearth.value[2].w).toBeLessThan(.27*power);
  lamps.update(eye,4,0);
  mesh.geometry.dispose();
  mat.dispose();
});

it('fits a crowded street around two camps with one new radial bake per frame and no pop at the handoff',()=>{
  const eye=new THREE.Vector3();
  const lamps=[-14,-8,2,10,14].map(x=>new THREE.Vector4(x,2,0,1));
  let casts=0;
  const empty=(x:number,y:number,z:number)=>{
    casts++;
    return {hit:false,t:6.8,x,y,z,nx:0,ny:1,nz:0};
  };
  const oil=new OilSpill(lamps,empty);
  const wood=new HearthLight([{x:5,y:0,z:5},{x:-3,y:0,z:0}],empty);
  wood.update(eye,1);
  const camps=FIRE_LIGHT.uHearth.value.slice(0,2).map(p=>p.clone());
  casts=0;
  eye.x=-.01;
  for(let n=1;n<=4;n++){
    oil.update(eye,1,1);
    expect(FIRE_LIGHT.uOilCount.value).toBe(n);
    expect(casts).toBe(n*80*23);
  }
  const outer=FIRE_LIGHT.uHearth.value[5];
  expect(outer.x).toBe(-14);
  expect(outer.w).toBeLessThan(.002);
  eye.x=.01;
  oil.update(eye,1,1);
  expect(outer.x).toBe(14);
  expect(outer.w).toBeLessThan(.002);
  expect(FIRE_LIGHT.uHearthCount.value).toBe(2);
  expect(FIRE_LIGHT.uHearth.value.slice(0,2)).toEqual(camps);
  eye.z=999;
  oil.update(eye,1,1);
  wood.update(eye,1);
});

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
