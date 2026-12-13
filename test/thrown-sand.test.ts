import { BufferAttribute, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { ThrownSand, plough, WASH_COLS, WASH_ROWS, WASH_SIZE } from '../src/render/thrownSand';
import { SINGER_TUNING } from '../src/mounts/singer';

const bed={heightAt:()=>0};
const calm={x:0,z:0};
function stream(n=4200) {
  const sand=new ThrownSand();
  const xyz=new BufferAttribute(new Float32Array(3*n),3);
  const grain=new BufferAttribute(new Float32Array(3*n),3);
  return {sand,xyz,grain,draw:(used=0)=>sand.write(xyz,grain,used,calm)};
}

function ride(y:number) {
  return {
    riding:true,speed:22,tuning:SINGER_TUNING,headDir:new Vector3(0,0,-1),
    segments:Array.from({length:28},(_,i)=>({
      dir:new Vector3(0,0,-1),pos:new Vector3(0,y,3*i),radius:4,
    })),
  };
}

it.each([30,60,120])('sheds both sides of the buried spine and clears the air after leaving it at %i Hz',hz=>{
  const {sand,draw,xyz}=stream();
  const s=ride(-5);
  for(let i=0;i<hz;i++)sand.update(1/hz,s,undefined,bed,.62);
  const used=draw();
  expect(used).toBeGreaterThan(920);
  expect(used).toBeLessThan(1800);
  let left=0,right=0,high=0;
  for(let i=0;i<used;i++){
    if(xyz.getX(i)<-1)left++;
    if(xyz.getX(i)>1)right++;
    high=Math.max(high,xyz.getY(i));
  }
  expect(left).toBeGreaterThan(used*.4);
  expect(right).toBeGreaterThan(used*.4);
  expect(high).toBeGreaterThan(1);
  expect(high).toBeLessThan(4);
  s.riding=false;
  s.segments.forEach(p=>p.pos.x+=80);
  sand.update(.1,s,undefined,bed,1);
  const drift=draw();
  expect(drift).toBeGreaterThan(0);
  for(let i=0;i<drift;i++)expect(Math.abs(xyz.getX(i))).toBeLessThan(9);
  sand.update(.8,s,undefined,bed,1);
  expect(draw()).toBe(0);
});

it('leaves a clear sky at the apex and does not trail an animal far below the surface',()=>{
  const {sand,draw}=stream();
  for(const y of [15,-17]){
    sand.update(1/30,ride(y),undefined,bed,1);
    expect(draw()).toBe(0);
  }
});

it('preserves the attack front when there is only room for part of the boot spray',()=>{
  const {sand,xyz,draw}=stream(13);
  const m={state:'slide',grounded:true,carve:.71,vel:new Vector3(13,-2,0),pos:new Vector3()};
  xyz.setXYZ(9,43,5,11);
  sand.update(1/30,undefined,m,bed,1);
  expect(draw(10)).toBe(13);
  expect(Array.from(xyz.array.slice(27,30))).toEqual([43,5,11]);
  expect(xyz.getX(10)).toBeLessThan(0);
  const paused=xyz.array.slice();
  sand.update(0,undefined,m,bed,1);
  expect(draw(10)).toBe(13);
  expect(xyz.array).toEqual(paused);
  m.grounded=false;
  sand.update(.9,undefined,m,bed,1);
  expect(draw()).toBe(0);
});

it('sends the outside fan with the turn and attenuates the rate on reduced motion',()=>{
  function fan(turn:number,density=1){
    const {sand,draw,xyz}=stream();
    const m={state:'slide',grounded:true,carve:turn,vel:new Vector3(18,-3,0),pos:new Vector3()};
    for(let i=0;i<10;i++)sand.update(1/60,undefined,m,bed,density);
    const n=draw();
    let z=0;
    for(let i=0;i<n;i++)z+=xyz.getZ(i);
    return {n,z:z/n};
  }
  const a=fan(1),b=fan(-1);
  expect(a.z).toBeGreaterThan(.12);
  expect(b.z).toBeLessThan(-.12);
  expect(fan(1,.25).n).toBeLessThan(a.n*.27);
});

it('parts the dune over the buried animal and leaves the skimming line and both ends open',()=>{
  const s=ride(-5);
  const {xyz,grain}=stream(WASH_SIZE+4);
  const slope={heightAt:(x:number,z:number)=>.13*x-.02*z};
  const write=(at=4)=>plough(s,slope,7,xyz,grain,at);
  expect(write(5)).toBe(false);
  expect(write()).toBe(true);
  const height=(i:number,j:number)=>{
    const k=4+i*WASH_COLS+j;
    return xyz.getY(k)-slope.heightAt(xyz.getX(k),xyz.getZ(k));
  };
  const mid=(WASH_COLS-1)/2;
  for(let i=0;i<WASH_ROWS;i++){
    expect(height(i,mid)).toBeLessThan(0);
    expect(height(i,0)).toBeLessThan(0);
    expect(height(i,mid*2)).toBeLessThan(0);
    for(const side of [-1,1]){
      const lip=height(i,mid+side*6);
      if(i===0||i===WASH_ROWS-1)expect(lip).toBeLessThan(0);
      if(i>15&&i<36)expect(lip).toBeGreaterThan(.21);
    }
  }
  s.segments.forEach(seg=>seg.pos.y=19);
  expect(write()).toBe(false);
  s.segments.forEach(seg=>seg.pos.y=-5);
  s.riding=false;
  expect(write()).toBe(false);
});
