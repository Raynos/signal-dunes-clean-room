import { Box3, Vector3 } from 'three';
import { expect,it } from 'vitest';
import { behindDune } from '../src/render/duneSight';
import { SINK_MOUTH } from '../src/world/sinkMouth';

it.each([0,1,2,3])('keeps a moving silhouette on the horizon, quadrant %i',k=>{
  const point=(x:number,y:number,z:number)=>[new Vector3(x,y,z),new Vector3(z,y,-x),new Vector3(-x,y,-z),new Vector3(-z,y,x)][k];
  const eye=point(.13,2,.25);
  const bed={heightAt:(x:number,z:number)=>Math.abs(Math.max(Math.abs(x),Math.abs(z))-38)<=2 ? 5:0};
  const actor=new Box3().setFromPoints([point(72,0,3),point(76,3,9)]);
  expect(behindDune(eye,actor,bed)).toBe(true);
  actor.max.y=8;
  expect(behindDune(eye,actor,bed)).toBe(false);
  actor.max.y=3;
  const gap={heightAt:(x:number,z:number)=>Math.min(Math.abs(x),Math.abs(z))===3?0:bed.heightAt(x,z)};
  expect(behindDune(eye,actor,gap)).toBe(false);
  expect(behindDune(point(.13,-1,.25),actor,bed)).toBe(false);
});

it('does not use the withdrawing bed above the Sink as a screen',()=>{
  const {x,z}=SINK_MOUTH;
  const eye=new Vector3(x-38,2,z);
  const actor=new Box3(new Vector3(x+28,1,z-1),new Vector3(x+30,2,z+1));
  expect(behindDune(eye,actor,{heightAt:u=>Math.abs(u-x)<2?10:0})).toBe(false);
});

it('checks every limb even when the lower edge crosses a ring first',()=>{
  const eye=new Vector3(-.2,1.5,0);
  const bed={heightAt:(x:number)=>x>35&&x<40?3:0};
  const span=new Box3(new Vector3(34,-1,-2),new Vector3(55,2,2));
  expect(behindDune(eye,span,bed)).toBe(false);
  span.min.x=43;
  expect(behindDune(eye,span,bed)).toBe(true);
});

it('retains a descending head above the far edge and a hand on a diagonal',()=>{
  const eye=new Vector3(0,12,0);
  const silhouette=new Box3(new Vector3(60,0,-4),new Vector3(80,2,4));
  // At x=38 the top at depth 60 is below the ridge. The back edge at 80 still shows.
  const ridge={heightAt:(x:number)=>x===38?6.5:0};
  expect(behindDune(eye,silhouette,ridge)).toBe(false);
  silhouette.max.x=64;
  expect(behindDune(eye,silhouette,ridge)).toBe(true);
  silhouette.max.x=80;
  silhouette.min.z=36;
  silhouette.max.z=52;
  const shoulder={heightAt:(x:number,z:number)=>x===38&&z<33?12:0};
  expect(behindDune(eye,silhouette,shoulder)).toBe(false);
  silhouette.max.z=49;
  expect(behindDune(eye,silhouette,shoulder)).toBe(true);
});
