import { beforeAll,expect,test } from 'vitest';
import { TerrainData,surveyHeightAt } from '../src/world/height';
import { POOL, POI } from '../src/world/zone';
import { immersion, MIRROR_RADIUS, WELL_RADIUS, waterLevel } from '../src/world/waterLevel';
import { GarmentWear,hideGrain } from '../src/entities/garmentWear';

const floor=new TerrainData();
beforeAll(()=>floor.build(),40_000);
test('both pools have dry rims, wet centres, shallows and the same surface label on submerged rock',()=>{
  for(const p of [POOL,POI.mirror_pool]) {
    const r=p===POOL?WELL_RADIUS:MIRROR_RADIUS;
    const y=waterLevel(p.x,p.z,floor);
    expect(Number.isFinite(y)).toBe(true);
    if(p===POI.mirror_pool)expect(y).toBeCloseTo(surveyHeightAt(p.x,p.z)+1.25,5);
    expect(immersion(p.x,floor.heightAt(p.x,p.z),p.z,floor)).toBeGreaterThan(1);
    expect(immersion(p.x,y+.001,p.z,floor)).toBe(0);
    expect(immersion(p.x,y-9,p.z,floor)).toBe(0);
    let shallow=0,deep=0;
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24;
      const dx=Math.cos(a),dz=Math.sin(a);
      expect(floor.heightAt(p.x+r*dx,p.z+r*dz)).toBeGreaterThan(y);
      expect(floor.heightAt(p.x+r*dx,p.z+r*dz)).toBeCloseTo(surveyHeightAt(p.x+r*dx,p.z+r*dz),4);
      for(let j=0;j<30;j++){
        const x=p.x+r*j*dx/30,z=p.z+r*j*dz/30;
        const height=floor.heightAt(x,z);
        expect(floor.surfaceAt(x,z)==='water').toBe(height<y);
        if(y>height && y-height<.28)shallow++;
        deep=Math.max(deep,y-height);
      }
    }
    expect(shallow).toBeGreaterThan(36);
    expect(deep, p===POOL?'market well':'mesa pool').toBeLessThan(1.37);
  }
});

test.each([30,60,120])('dust gathers over distance, washes out up to the waterline and dries at %i Hz',hz=>{
  const w=new GarmentWear();
  for(let i=0;i<5*hz;i++)w.cross(1/hz,6,'sand',false,false,0);
  expect(w.state.x).toBe(.13);
  for(let i=0;i<5*hz;i++)w.cross(1/hz,6,'sand',true,false,0);
  expect(w.state.x).toBeCloseTo(1-.87*Math.exp(-.36),5);
  for(let i=0;i<hz;i++)w.cross(1/hz,9,'sand',true,true,0);
  expect(w.state.x).toBeGreaterThan(.56);
  for(let i=0;i<hz;i++)w.cross(1/hz,1,'water',true,false,.573);
  expect(w.state.z).toBeCloseTo(.599,5);
  expect(w.state.x).toBeLessThan(.01);
  for(let i=0;i<hz;i++)w.cross(1/hz,0,'road',true,false,0);
  expect(w.state.w).toBe(0);
  expect(w.state.y).toBeGreaterThan(.88);
  for(let i=0;i<60*hz;i++)w.cross(1/hz,0,'road',true,false,0);
  expect(w.state.z).toBe(0);
  expect(w.state.y).toBe(0);
});

test('the grain is shared and filtered and has a neutral mean slope',()=>{
  const texture=hideGrain(),{data,width,height}=texture.image;
  expect(texture).toBe(hideGrain());
  expect(texture.generateMipmaps).toBe(true);
  const n=width*height;
  for(let j=0;j<2;j++){
    let v=0;
    for(let i=0;i<n;i++)v+=data[i*4+j];
    expect(Math.abs(v/n-127.5)).toBeLessThan(.3);
  }
});
