import { expect, test } from 'vitest';
import { MeshBasicMaterial } from 'three';
import { weaving } from '../src/render/weaving';
import { Area, S } from '../src/world/dressing/kit';
import { campfire, lanternBody, rug, tent } from '../src/world/dressing/furniture';
import { oilLantern } from '../src/world/dressing/lastwaterFixtures';

function slope(){
  const a=new Area('narrows',47);
  a.h=(x,z)=>.14*x-.21*z+.048*Math.cos(x*2.71-z*1.24);
  return a;
}

test('the weave stores three disjoint dye masks for each cloth and filters to yarn coverage',()=>{
  const cloth=weaving();
  expect(weaving()).toBe(cloth);
  expect(cloth.generateMipmaps).toBe(true);
  const {width,height,data}=cloth.image;
  for(let i=0;i<2;i++){
    const count=[0,0,0];
    let plain=0,lo=255,hi=0;
    for(let y=0;y<height;y++)for(let x=0;x<width/2;x++) {
      const p=4*(x+i*width/2+y*width);
      const sum=data[p]+data[p+1]+data[p+2];
      if(sum>255)throw Error('double dyed thread');
      if(!sum)plain++;
      for(let k=0;k<3;k++)count[k]+=data[p+k]/255;
      lo=Math.min(lo,data[p+3]);
      hi=Math.max(hi,data[p+3]);
    }
    expect(hi-lo).toBeGreaterThan(75);
    expect(plain).toBeGreaterThan(width*height*.08);
    expect(Math.min(...count)).toBeGreaterThan(width*height*.015);
  }
});

test('shelter cloth preserves every subsequent site roll and each knot of a rug sits above sloping ground',()=>{
  const a=slope(),control=slope();
  rug(a,4,7,1.4,2.2,2.51,[0xa54424,0x322520]);
  tent(a,5,10,1.76);
  control.rng(); // Original shelter used one roll for the sleeping mat.
  expect(a.rng()).toBe(control.rng());
  expect(a.props.rng()).toBe(control.props.rng());
  const material=new MeshBasicMaterial();
  const mesh=a.props.build(material);
  const g=mesh.geometry, p=g.getAttribute('position'), surface=g.getAttribute('aSurf');
  let lo=10,hi=-10,knots=0,fly=0;
  for(let i=0;i<p.count;i++){
    const kind=surface.getX(i)%16;
    if(kind===S.RUG) {
      const lift=p.getY(i)-a.h(p.getX(i),p.getZ(i));
      lo=Math.min(lo,lift);
      hi=Math.max(hi,lift);
      knots++;
    }
    if(kind===S.FLY)fly++;
  }
  expect(knots).toBe(2*9*13);
  expect(lo).toBeGreaterThan(.019);
  expect(hi).toBeLessThan(.078);
  expect(fly).toBeGreaterThan(850);
  expect([...g.index!.array].every(i=>i<p.count)).toBe(true);
  expect([...p.array].every(Number.isFinite)).toBe(true);
  mesh.geometry.dispose();
  material.dispose();
});

test.each([true,false])('a hearth keeps the site stream and grounds each piece of wood, burning=%s',lit=>{
  const a=slope(), control=slope();
  campfire(a,4,7,lit);
  for(let i=0;i<36+(lit?16:0);i++)control.rng();
  for(let i=0;i<9;i++)control.props.rng();
  expect(a.rng()).toBe(control.rng());
  expect(a.props.rng()).toBe(control.props.rng());
  expect(a.hearths).toHaveLength(lit?1:0);
  if(lit)expect(a.hearths[0].y).toBe(a.h(4,7));
  const material=new MeshBasicMaterial(), g=a.props.build(material).geometry;
  const p=g.getAttribute('position'), kind=g.getAttribute('aSurf');
  let logs=0,min=5,max=-5;
  for(let i=0;i<p.count;i++) {
    if(kind.getX(i)%16!==(lit?S.CARBON:S.WOOD))continue;
    logs++;
    const h=p.getY(i)-a.h(p.getX(i),p.getZ(i));
    min=Math.min(min,h);
    max=Math.max(max,h);
  }
  expect(logs).toBeGreaterThan(200);
  expect(min).toBeLessThan(.055);
  expect(min).toBeGreaterThan(-.175);
  expect(max).toBeGreaterThan(.166);
  expect(max).toBeLessThan(.427);
  expect(g.index!.count/3).toBeLessThan(2000);
  g.dispose();
  material.dispose();
});

test('the courier can see through a whole lamp overhead while exterior metal stays solid',()=>{
  const a=slope(),b=a.props;
  lanternBody(b,0,2.5,0);
  oilLantern(b,2,2.7,0,1,true);
  const end=b.count;
  b.box(3,0,4,.3,.2,.3,{surf:S.METAL});
  b.cyl(5,0,3,.08,.11,.18,{surf:S.GLASS,glow:4});
  const mesh=b.build(new MeshBasicMaterial()),paint=mesh.geometry.getAttribute('aSurf');
  let glass=0,brass=0,wrong=0;
  for(let i=0;i<paint.count;i++){
    const surf=paint.getX(i);
    if((surf>=16)!==(i<end))wrong++;
    if(surf===16+S.GLASS&&paint.getY(i)>0)glass++;
    if(surf===16+S.METAL)brass++;
  }
  expect(wrong).toEqual(0);
  expect(glass).toBeGreaterThan(36);
  expect(brass).toBeGreaterThan(glass);
  mesh.geometry.dispose();
});
