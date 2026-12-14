import { Scene } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { initPhysics, raycastWorld } from '../src/core/physics';
import { Undercroft } from '../src/dungeon/dungeon';
import { LOFT_GUARDS } from '../src/quests/content/mainQuest';
import { TerrainData } from '../src/world/height';
import { Duel } from './duel';

let dungeon: Undercroft;
beforeAll(async () => {
  G.scene = new Scene();
  G.terrain = new TerrainData();
  await initPhysics();
  dungeon = G.dungeon = new Undercroft();
  (dungeon as any).buildColliders();
  dungeon.inside = true;
  // Test the exposed tread at the head of each flight.
  for (const door of dungeon.layout.doors)
    (dungeon as any).doorCols.get(door.id)?.setEnabled(false);
  G.physics.step();
});

it('keeps the five Loft posts on open stone, away from the ramp and chimes', () => {
  const room = dungeon.layout.rooms.find(r => r.id === 'loft')!;
  expect(room.groups).toEqual(LOFT_GUARDS);
  for (const a of LOFT_GUARDS) {
    for (let i = 0; i < 12; i++) {
      const t = i * Math.PI / 6;
      const x = a.x + Math.cos(t), z = a.z + Math.sin(t);
      expect(raycastWorld(x, a.y + 3, z, 0, -1, 0, 4).y).toBeCloseTo(a.y, 3);
    }
  }
});

it.each([30, 60, 120])('cannot duck under the last flight in the Loft at %i Hz', hz => {
  // The first desktop campaign spent thirty seconds in this gap.
  const d = new Duel(64.9, 155.2, 13, [], hz, 22, -67.98);
  try {
    d.aim.set(64.9, -66.37, 140);
    d.walk(0, 1);
    d.frame(hz);
    const p = d.motor.pos;
    expect(p.z).toBeLessThan(152);
    expect(p.z).toBeGreaterThan(151);
    expect(p.y).toBeCloseTo(-68, 2);
    d.walk(0, -1);
    d.frame(hz);
    expect(p.z).toBeGreaterThan(154);
  } finally {
    d.close();
  }
});

it('supports each descending flight without altering the walking slope', () => {
  for (const r of dungeon.layout.ramps) {
    for (let i = 1; i < 80; i++) {
      const t = i / 80;
      const x = r.x0 + (r.x1 - r.x0) * t, z = r.z0 + (r.z1 - r.z0) * t;
      const y = r.y0 + (r.y1 - r.y0) * t;
      const h = raycastWorld(x, y + .08, z, 0, -1, 0, .15);
      expect(h.hit && h.y, r.id).toBeCloseTo(y, 3);
      const depth = y - r.y1;
      if (depth < 1.8) continue;
      // A floor-level pocket behind the last support or a recess part
      // way up the flight lets a player and an enemy overlap vertically.
      for (let below = .5; below < depth; below += .5)
        expect(raycastWorld(x, y - below, z, 0, -1, 0, .02).hit, r.id + ' at ' + t).toBe(true);
    }
  }
});

it.each([30, 60, 120])('can walk back through the open bronze gate at %i Hz', hz => {
  const d = new Duel(89, 173, 13, [], hz, 22, -76.98);
  try {
    d.aim.set(89, -66.37, 154);
    d.walk(0, 1);
    d.until(() => d.motor.pos.z < 161, 6);
    expect(d.motor.pos.y).toBeCloseTo(-68, 2);
  } finally {
    d.close();
  }
});

it.each([30,60,120])('a missed Loft landing can be climbed back without earning a chord at %i Hz',hz=>{
  const d=new Duel(59.4,175.1,13,[],hz,22,-86);
  const reset=()=>{ (dungeon as any).load({doors:{door1:true,door2:true},chords:[true,true,false],cleared:{hall:true,stair:true,loft:true}}); };
  try{
    reset();
    d.beforeActors=dt=>dungeon.update(dt);
    d.frame(4);
    expect(dungeon.cantor?.engaged).toBe(false);
    expect(dungeon.doorOpen('door3')).toBe(true);
    expect(dungeon.state.doors.door3).toBe(false);
    expect(dungeon.state.chords[2]).toBe(false);
    // The last ramp, gate and return to the stage of the Loft fight.
    d.motor.teleport(89,-76.98,173);
    d.aim.set(89,-66.37,154);
    d.walk(0,1);
    d.until(()=>d.motor.pos.z<160.1,6);
    expect(d.motor.pos.y).toBeCloseTo(-68,2);
    expect(dungeon.doorOpen('door3')).toBe(false);
    d.walk(0,-1);
    d.frame(hz);
    expect(d.motor.pos.z).toBeLessThan(162);
    expect(dungeon.state.chords[2]).toBe(false);
    // An earned descent can still wake the Cantor and seal the arena.
    (dungeon as any).onCue('uc_door','3');
    expect(dungeon.doorOpen('door3')).toBe(true);
    d.walk(0,0);
    d.motor.teleport(64,-86,168);
    d.frame(6);
    expect(dungeon.cantor?.engaged).toBe(true);
    expect(dungeon.doorOpen('door3')).toBe(false);
  }finally{reset();d.close();}
});

it.each([30,60,120])('a drawn bow reaches an Echo across the open gallery at %i Hz', hz => {
  const d = new Duel(58,156,13,['bow_horn'],hz,22,-67.98);
  const impacts: string[] = [];
  try {
    dungeon.inside = true;
    dungeon.room = dungeon.layout.rooms.find(room=>room.id==='loft')!;
    G.events.on('fx:projectileEnd', e=>impacts.push(e.hit));
    const target = d.spawn({ id:'echo', tag:'uc_loft', x:74, y:-68, z:156, level:12 });
    target.startBusy('study','idle',8);
    d.combat.setStance('ranged',true);
    d.frame(5);
    d.hold('attack',true);
    for(let n=0;n<hz*1.1;n++) {
      target.aimPoint(d.aim);
      d.frame();
    }
    d.hold('attack',false);
    d.frame(hz);
    expect(impacts).toEqual(['actor']);
    expect(d.dealt).toBeGreaterThan(0);
  } finally { d.close(); }
});

it('the filled side of the Choir stair still stops a shot below the sand', () => {
  const d = new Duel(58,156,13,['bow_horn'],60,22,-67.98);
  try {
    dungeon.inside = true;
    const stops:{ hit:string; z:number }[] = [];
    G.events.on('fx:projectileEnd', e=>stops.push({hit:e.hit,z:e.z}));
    G.projectiles.spawn({ kind:'arrow',owner:d.player,hostile:false,
      x:58,y:-66.5,z:156,vx:0,vy:0,vz:-52,gravity:9.8,life:1,radius:.08,
      hit:{ attacker:d.player, kind:'arrow', amount:100 } });
    d.frame(20);
    expect(stops).toHaveLength(1);
    expect(stops[0].hit).toBe('world');
    expect(stops[0].z).toBeCloseTo(151,1);
  } finally { d.close(); }
});

it.each([30,60,120])('can cut the inside turn on both passes through the chamber stair at %i Hz',hz=>{
  const d = new Duel(88,174,13,[],hz,22,-76.98);
  try {
    dungeon.inside = true;
    // Press into the inside corner where the courier used to drop nine
    // metres between the landing and the retaining wall.
    d.aim.set(85.39,-75.8,171.4);
    d.walk(0,1);
    d.frame(hz);
    expect(d.motor.pos.y).toBeGreaterThan(-78.5);
    const along = (x:number,z:number,y:number) => {
      d.aim.set(x,y+1.3,z);
      d.walk(0,1);
      d.until(()=>Math.hypot(d.motor.pos.x-x,d.motor.pos.z-z)<.68,6);
      expect(Math.abs(d.motor.pos.y-y)).toBeLessThan(1);
    };
    along(84.4,174,-78.2);
    along(73,174,-86);
    along(84.4,174,-78.2);
    along(88,174,-77);
    along(89,163,-68);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
  } finally { d.close(); }
});
