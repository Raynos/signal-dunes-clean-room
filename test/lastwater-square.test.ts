import { MeshBasicMaterial, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Area, Batch, S } from '../src/world/dressing/kit';
import { bundles, KITCHEN, gateKitchen } from '../src/world/dressing/gateKitchen';
import { signs, townSign } from '../src/world/dressing/streetSigns';
import { noticeLabel, noticePages } from '../src/world/dressing/notices';
import { ELITE_BOUNTIES } from '../src/quests/content/bounties';
import { waterCourt } from '../src/world/dressing/lastwaterCourt';
import { TerrainData } from '../src/world/height';
import { POOL } from '../src/world/zone';
import { bunting, crate } from '../src/world/dressing/furniture';
import { courtLamp, shadeMast, streetLamp } from '../src/world/dressing/lastwaterFixtures';

it('keeps a stacked case seated at any heading without changing the town tint sequence',()=>{
  for(const scale of [.5,.6,.85]) {
    const b=new Batch(101), expected=new Batch(101);
    b.frame(7,2,6,.621,()=>crate(b,0,0,0,scale,-.14));
    expected.rng();
    expect(b.rng()).toBe(expected.rng());
    expect(b.icount/3).toBeLessThan(370);
    const material=new MeshBasicMaterial(), mesh=b.build(material);
    try {
      const {geometry:g}=mesh;
      const {position:p,aUv:uv,aSurf:surface}=g.attributes;
      expect(g.boundingBox!.min.y).toBeCloseTo(2,5);
      expect(g.boundingBox!.max.y).toBeCloseTo(2+.84*scale,5);
      const high = [];
      let lid=0, boards=0;
      for(let i=0;i<p.count;i++){
        if(uv.getX(i)>2047){
          expect(surface.getX(i)%16).toBe(S.WOOD);
          if(uv.getX(i)>2049)lid++;
          else boards++;
        }
        if(p.getY(i)>2+.839*scale)high.push(i);
      }
      expect(lid).toBe(8);
      expect(boards).toBe(16);
      expect(high.length).toBeGreaterThanOrEqual(8);
      expect(high.every(i=>Math.abs(p.getZ(i)-6)<scale)).toBe(true);
    }finally{mesh.geometry.dispose();material.dispose();}
  }
});

it('beds the four radial paths in the land above the steps and below the feet',()=>{
  const b=new Batch(101), terrain=new TerrainData();
  const h=(x:number,z:number)=>terrain.heightAt(x,z);
  waterCourt({h},b);
  const material=new MeshBasicMaterial(), mesh=b.build(material);
  const a=new Vector3(), d=new Vector3(), c=new Vector3();
  try{
    const {geometry:g}=mesh;
    expect(g.index!.count/3).toBeLessThan(9500);
    const {position:p,aUv:uv}=g.attributes;
    const count=[0,0];
    let maxLift=0, minLift=0, gap=100;
    for(let i=0;i<p.count;i++){
      a.fromBufferAttribute(p,i);
      const lift=a.y-h(a.x,a.z);
      gap=Math.min(gap,Math.hypot(a.x-POOL.x,a.z-POOL.z));
      maxLift=Math.max(lift,maxLift);
      minLift=Math.min(lift,minLift);
      count[+(uv.getX(i)>1031)]++;
    }
    let flipped=0;
    for(let i=0;i<g.index!.count;i+=3) {
      a.fromBufferAttribute(p,g.index!.getX(i));
      d.fromBufferAttribute(p,g.index!.getX(i+1)).sub(a);
      c.fromBufferAttribute(p,g.index!.getX(i+2)).sub(a);
      if(d.cross(c).y<=0)flipped++;
    }
    expect(flipped).toBe(0);
    expect(minLift).toBeGreaterThan(-.039);
    expect(maxLift).toBeLessThan(.04);
    expect(gap).toBeGreaterThan(11.78);
    expect(count[0]).toBeGreaterThan(2600);
    expect(count[1]).toBeGreaterThan(640);
    expect(b.rng()).toBe(new Batch(101).rng());
  }finally{mesh.geometry.dispose();material.dispose();}
});

it('keeps the three loads beyond the fire stones on their own ground',()=>{
  const terrain=new TerrainData();
  const A=new Area('cook',101,0xfff), expected=new Batch(101);
  const feet: number[][]=[];
  A.h=(x,z)=>{ feet.push([x,z]);return terrain.heightAt(x,z); };
  gateKitchen(A);
  for(const a of bundles){
    expected.rng();
    expect(feet).toContainEqual([a.x,a.z]);
    expect(Math.hypot(a.x-KITCHEN.x,a.z-KITCHEN.z)-a.scale*.36).toBeGreaterThan(1.03);
    for(const b of bundles)if(b!==a){
      expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeGreaterThan((a.scale+b.scale)*.36);
    }
  }
  expect(A.props.rng()).toBe(expected.rng());
  expect(A.props.icount/3).toBeLessThan(2400);
});

it('drops two working lamps above the court and releases the whole mast at the near lens',()=>{
  const a=new Area('court',101), expected=new Area('court',101);
  a.h=()=>-13;
  a.post=()=>{};
  const b=a.props;
  const p=shadeMast(a,3.6,7.2,7.6,2.2,0x33557a);
  const q=shadeMast(a,3.8,19.4,5.6,1.2,0xac432b);
  const r=shadeMast(a,-9.2,21.8,6.6,1.6,0x33557a);
  const s=shadeMast(a,-10.6,5.4,5.4,1,0xac432b);
  streetLamp(a,-8.6,26.4,3.2,1.2);
  const end=b.count;
  for(const [i,j,y,v] of [[p,r,2.2,1.6],[q,s,1.2,1]] as const){
    const line=[i.x,i.y-y,i.z,j.x,j.y-v,j.z] as const;
    bunting(b,...line,a.rng,{ knot:18,hang:courtLamp });
    bunting(expected.props,...line,expected.rng,true);
  }
  expect(a.rng()).toBe(expected.rng());
  expect(b.rng()).toBe(expected.props.rng());
  const mat=new MeshBasicMaterial(), mesh=b.build(mat);
  try{
    const surf=mesh.geometry.getAttribute('aSurf');
    let blocked=0;
    for(let i=0;i<end;i++) if(surf.getX(i)<16)blocked++;
    expect(blocked).toBe(0);
    const wicks=b.oilWicks!;
    expect(wicks).toHaveLength(3);
    for(const w of wicks.slice(1)){
      expect(w.y+13).toBeGreaterThan(2.6);
      expect(w.y+13).toBeLessThan(3.94);
      expect(Math.hypot(w.x+4.67,w.z-14.32)).toBeLessThan(4.5);
    }
    expect(b.icount/3).toBeLessThan(15000);
  }finally{mesh.geometry.dispose();mat.dispose();}
});

it('pins every elite on both faces, above the wood and inside the rails',()=>{
  const a=new Area('street',101), old=new Area('street',101);
  const g=noticePages(a);
  try{
    const {position:p,normal:n,uv}=g.attributes;
    const seen=[new Set<number>(),new Set<number>()];
    let width=0, bottom=3, top=0, clearance=1, facing=1;
    for(let i=0;i<p.count;i++){
      const side=p.getZ(i)>0?1:0;
      const col=Math.floor(uv.getX(i)*3), row=Math.floor((1-uv.getY(i))*3);
      seen[side].add(col+row*3);
      width=Math.max(width,Math.abs(p.getX(i)));
      bottom=Math.min(bottom,p.getY(i));
      top=Math.max(top,p.getY(i));
      clearance=Math.min(clearance,Math.abs(p.getZ(i)));
      facing=Math.min(facing,n.getZ(i)*(2*side-1));
    }
    const all=new Set(ELITE_BOUNTIES.map((_,i)=>i));
    expect(all.size).toBe(9);
    expect(seen).toEqual([all,all]);
    expect(width).toBeLessThan(1.09);
    expect(bottom).toBeGreaterThan(.79);
    expect(top).toBeLessThan(2.165);
    expect(clearance).toBeGreaterThan(.052);
    expect(facing).toBeGreaterThan(.67);
    expect(g.index!.count/3).toBe(1728);
    for(let i=0;i<45;i++)old.rng();
    expect(a.rng()).toBe(old.rng());
    expect(a.props.rng()).toBe(old.props.rng());
  }finally{g.dispose();}
});

it('prints the unlock requirement until the hunt opens, then the payment state',()=>{
  const b=ELITE_BOUNTIES.find(r=>r.id==='old_clatter')!;
  expect(noticeLabel('locked',b.minLevel)).toBe('LV 2');
  expect(noticeLabel('offered',b.minLevel)).toBe('OPEN');
  expect(noticeLabel('active',b.minLevel)).toBe('TAKEN');
  expect(noticeLabel('ready',b.minLevel)).toBe('CLAIM');
  expect(noticeLabel('done',b.minLevel)).toBe('PAID');
});

it('aims the enamel arms at their stops and reads correctly from both directions',()=>{
  const a=new Area('court',101);
  a.h=(x,z)=>.1*x+.02*z;
  a.post=()=>{};
  const origin={x:2,y:a.h(2,12),z:12};
  const g=noticePages(a,origin), old=new Batch(101);
  try{
    townSign(a);
    const {position:p,uv,normal:n}=g.attributes;
    const start=p.count-signs.length*8;
    expect(uv.getY(start-1)).toBeGreaterThan(1/7);
    expect(new Set(signs.map(s=>s.text))).toEqual(new Set(['WELL','MARKET','PENS','WARDEN']));
    for(const [i,s] of signs.entries())for(const side of [1,-1]){
      const k=start+i*8+(side===1?0:4);
      expect(uv.getY(k)).toBeLessThan(1/7);
      expect(uv.getX(k+1)).toBeGreaterThan(uv.getX(k));
      const dx=(p.getX(k+1)-p.getX(k))*side, dz=(p.getZ(k+1)-p.getZ(k))*side;
      const tx=s.target.x+1.2,tz=s.target.z-9.2;
      expect(dx*tx+dz*tz).toBeGreaterThan(0);
      expect(Math.abs(dx*tz-dz*tx)).toBeLessThan(.00001);
      expect(n.getZ(k)*dx-n.getX(k)*dz).toBeCloseTo(side*.916);
    }
    for(let i=0;i<4;i++)old.rng();
    expect(a.props.rng()).toBe(old.rng());
  }finally{g.dispose();}
});
