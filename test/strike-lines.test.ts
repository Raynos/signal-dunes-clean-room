import { afterEach, expect, it } from 'vitest';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { G } from '../src/core/g';
import { FIRE_LIGHT } from '../src/render/firelight';
import { StrikeLines } from '../src/render/strikeLines';

const saved={camera:G.camera,ui:G.ui,time:G.time};
const light=FIRE_LIGHT.uDischarge.value;
afterEach(()=>{Object.assign(G,saved);light.set(0,0,0,0);});
function setup(reduceMotion=false,flash=1){
  Object.assign(G,{time:{now:.6},ui:{settings:{reduceMotion,flash}},camera:new PerspectiveCamera()});
  G.camera.position.set(2,6,12);
  const lines=new StrikeLines(new Scene());
  const geo=lines.mesh.geometry,index=geo.index!,pos=geo.attributes.position;
  const at=(i:number)=>new Vector3().fromBufferAttribute(pos,i);
  const centre=(row:number)=>at(row*6+2).lerp(at(row*6+3),.5);
  return {lines,geo,index,pos,at,centre};
}

it('the same marked joint receives the moving fist as the camera passes around the discharge',()=>{
  const {lines,centre}=setup();
  const fist=new Vector3(2,4,-3),joint=new Vector3(5,.18,1);
  lines.add(false,2,4,-3,5,.18,1,fist);
  lines.update(0);
  const original=Array.from({length:33},(_,i)=>centre(i));
  G.camera.position.set(-17,.8,-8);
  lines.update(0);
  for(let i=0;i<=32;i++)expect(centre(i).distanceTo(original[i])).toBeLessThan(1e-5);
  expect(centre(0).distanceTo(fist)).toBeLessThan(1e-5);
  expect(centre(32).distanceTo(joint)).toBeLessThan(1e-5);
  expect(centre(16).distanceTo(fist.clone().lerp(joint,.5))).toBeGreaterThan(.09);
  fist.add(new Vector3(2,-1,-.8));
  lines.update(1/60);
  expect(centre(0).distanceTo(fist)).toBeLessThan(1e-5);
  expect(centre(32).distanceTo(joint)).toBeLessThan(1e-5);
  expect(light.w).toBe(0);
});

it('lights only the contact and expires after a stroke, even along the viewing direction',()=>{
  const {lines,geo,centre,at}=setup();
  G.camera.position.set(2,22,2);
  lines.add(false,2,12,2,2,.18,2);
  lines.update(.15);
  expect(geo.drawRange.count).toBeGreaterThan(32*30);
  expect(centre(32).distanceTo(new Vector3(2,.18,2))).toBeLessThan(1e-5);
  expect(at(0).distanceTo(at(5))).toBeGreaterThan(.1);
  const peak=light.w;
  expect(peak).toBeGreaterThan(0);
  expect([light.x,light.z]).toEqual([2,2]);
  lines.update(.15);
  expect(light.w).toBeLessThan(peak);
  lines.update(.01);
  expect(light.w).toBe(0);
  expect(geo.drawRange.count).toBe(0);
  expect(lines.mesh.visible).toBe(false);
});

it.each([[true,1],[false,0]] as const)('respects reduced motion %s and flash %i while retaining the channel', (reduced,flash)=>{
  const {lines,geo}=setup(reduced,flash);
  lines.add(false,2,12,2,2,.18,2);
  lines.update(.01);
  expect(geo.drawRange.count).toBeGreaterThan(0);
  if(reduced)expect(geo.drawRange.count).toBe(32*30);
  expect(light.w).toBe(0);
});

it('bounds simultaneous branches, then reuses the same geometry for a Listener answer',()=>{
  const {lines,index,geo,pos}=setup();
  for(let i=0;i<27;i++)lines.add(false,i,12,2,i,.18,2);
  lines.update(.34);
  const count=geo.drawRange.count;
  expect(count).toBeLessThanOrEqual(index.count);
  expect(Math.max(...index.array.slice(0,count))).toBeLessThan(pos.count);
  expect(pos.array.every(Number.isFinite)).toBe(true);
  lines.add(true,0,8,0,0,.18,0);
  lines.update(.01);
  expect(lines.mesh.geometry).toBe(geo);
  expect(geo.drawRange.count).toBe(18*18);
  expect(light.w).toBe(0);
});

it('connects a distant weather stroke without displacing a live palm from a full pool',()=>{
  const {lines,centre}=setup();
  lines.weather(47,1.23,-50);
  lines.update(.4);
  expect(centre(32).distanceTo(new Vector3(47,1.23,-50))).toBeLessThan(1e-4);
  lines.update(.01);
  for(let i=0;i<12;i++)lines.add(false,4,4,-2,5,.18,0,new Vector3(4,4,-2));
  lines.weather(12,3,64);
  lines.update(.01);
  expect(light.w).toBe(0);
  expect(centre(0).x).toBeCloseTo(4);
});

it('leaves off the weather flash when flashing light is disabled',()=>{
  const {lines}=setup(false,0);
  lines.weather(20,0,110);
  lines.update(.01);
  expect(lines.mesh.visible).toBe(false);
  expect(light.w).toBe(0);
});
