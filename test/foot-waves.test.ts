import { expect,it } from 'vitest';
import { Object3D,Vector3 } from 'three';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { FootWaves,coupleWaves } from '../src/world/dressing/footWaves';
import { MIRROR_RADIUS,WELL_RADIUS } from '../src/world/waterLevel';
import { renderRecipe } from '../src/audio/sfx';

const floor={heightAt:(x:number,z:number)=>x<0?-1:1};

it('keeps the bank dry and skips uploads on still and paused water',()=>{
  const w=new FootWaves(0,0,WELL_RADIUS,0,floor);
  expect(w.tap(1,-1,0,.21,.07)).toBe(false);
  expect(w.tap(-1,.4,0,.21,.07)).toBe(false);
  expect(w.tap(-1,-7,0,.21,.07)).toBe(false);
  expect(w.tap(-15,-1,0,.21,.07)).toBe(false);
  w.update(1/30);
  expect(w.active).toBe(false);
  expect(w.map.version).toBe(0);
  expect(w.tap(-.25,-1,0,.33,.12)).toBe(true);
  w.update(0);
  expect(w.map.version).toBe(0);
  w.update(1/60);
  expect(w.map.version).toBe(1);
  w.update(0);
  expect(w.map.version).toBe(1);
  const data=w.map.image.data!;
  let wet=0,dry=0;
  for(let j=0;j<128;j++)for(let i=0;i<128;i++){
    const k=4*(i+j*128);
    const slope=Math.abs(data[k]-128)+Math.abs(data[k+1]-128);
    if(i<64)wet+=slope;
    else dry+=slope+data[k+2]+data[k+3];
  }
  expect(wet).toBeGreaterThan(100);
  expect(dry).toEqual(0);
  for(let i=0;i<90;i++)w.update(1/30);
  expect(w.active).toBe(false);
  const version=w.map.version;
  w.update(1/30);
  expect(w.map.version).toBe(version);
});

it.each([WELL_RADIUS,MIRROR_RADIUS])('the same tread at 30, 60 and 120 Hz sends a wave across the %s m basin',r=>{
  const run=(hz:number)=>{
    const w=new FootWaves(0,0,r,0,{heightAt:()=>-1});
    w.tap(0,-.3,0,.23,.159);
    for(let i=0;i<hz/2;i++)w.update(1/hz);
    const a=w.map.image.data!;
    let annulus=0,outside=0,saturated=0;
    for(let k=0;k<a.length;k+=4){
      const d=Math.hypot((k/4)%128-63.5,Math.floor(k/512)-63.5)*r/64;
      const slope=Math.abs(a[k]-128)+Math.abs(a[k+1]-128);
      if(d>1.22&&d<2.64)annulus+=slope;
      if(d>3.72)outside+=slope;
      if(slope>=126)saturated++;
    }
    expect(annulus).toBeGreaterThan(80);
    expect(outside).toBe(0);
    expect(saturated).toBe(0);
    return Buffer.from(a as Uint8Array);
  };
  const base=run(60);
  expect(base.equals(run(30))).toBe(true);
  expect(base.equals(run(120))).toBe(true);
});

it('gives the wet landing a separate falling tail',()=>{
  const step=renderRecipe('step_water',0)!,land=renderRecipe('land_water',0)!;
  expect(land.data.length/land.sr).toBeGreaterThan(step.data.length/step.sr+.22);
  expect(land.data.every(Number.isFinite)).toBe(true);
  expect(land.data.some(a=>Math.abs(a)>.85)).toBe(true);
  expect(land.data.subarray(Math.round(.35*land.sr)).some(a=>Math.abs(a)>.015)).toBe(true);
});

it('kicks the surface before the foot reaches the bed, then admits a hand and a wet hoof',()=>{
  const old={stage:G.stage,motor:G.motor,time:G.time,playerRig:G.playerRig,events:G.events};
  const w=new FootWaves(0,0,WELL_RADIUS,0,floor),wet={value:0};
  const events=new Events(),pos=new Vector3(-4,.15,2),vel=new Vector3(0,-5,0);
  const handL=new Object3D(),handR=new Object3D(),time={now:0};
  handL.position.set(-4,.28,2);
  handR.position.set(-4,.19,2.32);
  const late:((dt:number)=>void)[]=[];
  const land=()=>events.emit('player:land',{surface:'water',impact:8});
  const frame=()=>{time.now+=1/60;for(const tick of late)tick(1/60);};
  const signals:string[]=[];
  events.on('fx:spawn',({kind,y})=>signals.push(kind+' at '+y));
  try{
    Object.assign(G,{events,stage:{late},motor:{pos,vel,yaw:0},time,playerRig:{handL,handR}});
    coupleWaves(w,wet);
    frame();
    expect(w.hits).toBe(0);
    pos.y=-.047;
    frame();
    expect(signals).toEqual(['pool_entry at 0']);
    expect(w.hits).toBe(2);
    for(let i=0;i<5;i++)frame();
    pos.y=-1;
    land();
    expect(w.hits).toBe(2);
    handR.position.y=-.04;
    frame();
    expect(w.brushes).toEqual(1);
    events.emit('camel:step',{x:-4,y:-1,z:3,surface:'water',foot:0,yaw:1,strength:.7,skid:false});
    expect(w.hits).toEqual(4);
    for(let i=0;i<181;i++)frame();
    expect(wet.value).toBe(0);
    expect(w.hits).toEqual(4);
    expect(signals).toHaveLength(1);
    land();
    expect(signals).toHaveLength(2);
    expect(w.ready).toBe(false);
    frame();
    expect(w.ready).toBe(true);
  }finally{
    Object.assign(G,old);
  }
});
