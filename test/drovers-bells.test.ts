import { expect, it } from 'vitest';
import { Group, Mesh, MeshBasicMaterial, Scene, Vector3 } from 'three';
import { renderRecipe } from '../src/audio/sfx';
import { G } from '../src/core/g';
import { buildArchGeometry } from '../src/world/rocks';
import { ARCHES } from '../src/world/zone';
import { buildDroversBells, NeedlePass } from '../src/world/dressing/droversBells';

const at = (u: number, v: number, y = 15) => {
  const l = Math.hypot(14,18);
  return new Vector3(-111+(14*u-18*v)/l,y,109+(18*u+14*v)/l);
};

it.each([30,60,120])('responds once to a pass in either direction at %i Hz', hz => {
  const dt = 1/hz;
  for (const direction of [-1,1]) {
    const pass = new NeedlePass();
    const hits = [];
    for(let f=0; f<=hz; f++){
      const {x,y,z} = at(direction*3, direction*18*(.498-f*dt));
      const speed = pass.sample(x,y,z,dt,33);
      if(speed) hits.push(speed);
    }
    expect(hits).toHaveLength(1);
    expect(hits[0]).toBeCloseTo(18*direction,6);
  }
});

it('stays quiet on foot, outside the pier, on top of the arch, during Continue and on a quick reversal',()=>{
  const pass = new NeedlePass();
  const read = (p:Vector3) => pass.sample(p.x,p.y,p.z,1/60,33);
  for (const p of [at(0,.05),at(0,-.05),at(13,.12),at(13,-.12),
    at(0,.12,34),at(0,-.12,34),at(0,15),at(0,-15),at(0,.16)]) expect(read(p)).toBe(0);
  expect(read(at(0,-.16))).toBeGreaterThan(18);
  expect(read(at(0,.16))).toBe(0);
});

it('rings two distinct bells on the measured span, then settles both swings on the same pins',()=>{
  const save = {scene:G.scene,terrain:G.terrain,motor:G.motor,audio:G.audio};
  try {
    const def = ARCHES.find(a=>a.id==='threadneedle')!;
    G.scene = new Scene();
    G.terrain = {heightAt:(x:number)=>x===def.ax?10.740195393371579:15.835640528381346} as typeof G.terrain;
    const mesh = new Mesh(buildArchGeometry(def,G.terrain),new MeshBasicMaterial());
    mesh.name = def.id;
    G.scene.add(mesh);
    const group = new Group();
    const tick = buildDroversBells(group)!;
    const calls: any[] = [];
    G.audio = {play:(...args: any[])=>calls.push(args)} as unknown as typeof G.audio;
    const pos = at(.32,.2);
    G.motor = {pos} as typeof G.motor;
    const pair = group.children.slice(1);
    const start = pair.map(b=>b.position.clone());
    expect(pair).toHaveLength(2);
    const cloth = (group.children[0] as Mesh).geometry;
    expect(cloth.attributes.position.array.every(Number.isFinite)).toBe(true);
    tick(1/60);
    pos.copy(at(.35,-.15));
    for(let i=0; i<18; i++) tick(1/60);
    expect(calls.map(c=>c[0])).toEqual(['drover_bell','drover_bell']);
    expect(calls[0][1].delay).toBe(0);
    expect(calls[1][1].delay).toBeGreaterThan(.1);
    expect(calls[1][1].pitch).toBeGreaterThan(calls[0][1].pitch);
    for (let i=0; i<2; i++) {
      const {x,y,z} = calls[i][1];
      expect(x).toBeCloseTo(start[i].x);
      expect(z).toBeCloseTo(start[i].z);
      expect(y).toBeLessThan(start[i].y-2.5);
      expect(pair[i].rotation.x).toBeGreaterThan(.05);
    }
    for(let i=0; i<410; i++) tick(1/60);
    pair.forEach((p,i)=>{
      expect(p.position.equals(start[i])).toBe(true);
      expect(Math.hypot(p.rotation.x,p.rotation.z)).toBe(0);
    });
    expect(calls).toHaveLength(2);
  } finally { Object.assign(G,save); }
});

it('renders a brass attack that dies away cleanly',()=>{
  const {data,sr} = renderRecipe('drover_bell',0)!;
  const energy = (from:number,to:number) => {
    const a = data.slice(Math.round(from*sr),Math.round(to*sr));
    return Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length);
  };
  expect(data.every(Number.isFinite)).toBe(true);
  expect(energy(0,.1)).toBeGreaterThan(.04);
  expect(energy(.3,.4)).toBeGreaterThan(energy(2.1,2.2)*4);
  expect(Math.abs(data.at(-1)!)).toBeLessThan(.001);
});
