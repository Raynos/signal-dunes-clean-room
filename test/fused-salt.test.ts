import { afterEach, expect, test } from 'vitest';
import { Scene } from 'three';
import { G } from '../src/core/g';
import { segClosest } from '../src/core/math';
import { FusedSalt } from '../src/render/fusedSalt';

const saved={terrain:G.terrain,ui:G.ui};
const heightAt=(x:number,z:number)=>-.13*x+.041*z+.126*Math.cos(x+.1*z);
afterEach(()=>Object.assign(G,saved));
function make(reduceMotion=false,flash=1){
  Object.assign(G,{terrain:{heightAt},ui:{settings:{reduceMotion,flash}}});
  const salt=new FusedSalt(new Scene()), mesh=salt.mesh, geo=mesh.geometry;
  const pos=geo.attributes.position,color=geo.attributes.color;
  const peak=()=>Math.max(...color.array);
  return {salt,mesh,pos,geo,color,peak};
}

test('the two cooled branches stay in the marked lanes and reach the salt on a grade',()=>{
  const {salt,pos,geo,mesh}=make();
  let max=0,min=99,above=0,low=0,high=0;
  expect(mesh.visible).toBe(false);
  for(let i=0;i<48;i++){
    const a=i*1.377,x=i*.18,z=i*.78;
    let j=0;
    for(const back of [false,true]){
      const s=back?5.59:2.35+(i%12), y=a+(back?.824:0);
      const tx=x+s*Math.cos(y),tz=z+s*Math.sin(y);
      salt.add(back,x,z,tx,tz);
      salt.update(.31);
      expect(mesh.visible).toBe(true);
      expect(geo.drawRange.count).toBeGreaterThan(j);
      expect(geo.drawRange.count).toBeLessThanOrEqual(geo.index!.count);
      let reach=Infinity;
      for(;j<geo.drawRange.count;j++){
        const n=geo.index!.getX(j);
        high=Math.max(high,n);
        const px=pos.getX(n), pz=pos.getZ(n), h=pos.getY(n)-heightAt(px,pz);
        reach=Math.min(reach,Math.hypot(px-tx,pz-tz));
        max=Math.max(max,segClosest(px,pz,x,z,tx,tz).d);
        min=Math.min(min,h);
        above=Math.max(above,h);
      }
      low=Math.max(low,reach);
    }
  }
  expect(max).toBeLessThan(1.27);
  expect(low).toBeLessThan(.001);
  expect(min).toBeGreaterThan(.012);
  expect(above).toBeLessThan(.59);
  expect(high).toBeLessThan(pos.count);
  expect(geo.drawRange.count/3).toBeLessThan(2500);
});

test.each([[false,1],[true,1],[false,0]] as const)('cool each impact separately with motion reduced %s and flash %i',(reduced,flash)=>{
  const {salt,peak,geo,color,mesh}=make(reduced,flash);
  salt.add(false,208,217,206,211);
  salt.update(.014);
  const first=peak();
  expect(first>1).toBe(!reduced&&flash>0);
  const count=geo.drawRange.count;
  salt.update(.31);
  const snapshot=color.array.slice(0,229);
  salt.add(true,208,217,204,221);
  salt.update(0);
  expect(color.array.slice(0,229)).toEqual(snapshot);
  expect(geo.drawRange.count).toBe(2*count);
  expect(peak()>1).toBe(!reduced&&flash>0);
  salt.update(3.1);
  expect(peak()).toBeLessThan(1);
  expect(mesh.visible).toBe(true);
  salt.update(2);
  expect(mesh.visible).toBe(false);
  expect(geo.drawRange.count).toBe(0);
});
