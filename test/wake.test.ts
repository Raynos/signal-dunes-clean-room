import { beforeEach, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { G } from '../src/core/g';
import { wakeWarning } from '../src/combat/wakeFootprint';
import { Events } from '../src/core/events';
import { WakeField, wakeSample, type Cut } from '../src/combat/wakes';
import { COLUMNS, LINES } from '../src/render/rollingLip';
import { WakeMesh } from '../src/render/wakeMesh';
import { PlayerMotor, turnFromBank } from '../src/entities/playerMotor';
import { Player } from '../src/entities/player';
import { Rpg } from '../src/rpg/rpg';
import { buildWorld } from './world';

const straight: Cut = { x: -222, z: 134, yaw: 0, kind: 'shell', source: 1, length: 16, speed: 16 };
let field: WakeField;
let motor: PlayerMotor;
const stick = { x: 0, y: 0 };
let slide = false, jump = false;

beforeAll(async () => {
  await buildWorld();
  G.input = {
    move: stick, pressed: (k: string) => k === 'jump' && jump,
    held: (k: string) => (k === 'slide' && slide) || k === 'jump', holdTime: () => 0,
  } as any;
  G.motor = motor = new PlayerMotor();
}, 120_000);
beforeEach(() => {
  G.events = new Events();
  G.rpg = new Rpg();
  G.player = new Player();
  G.wakes = field = new WakeField();
  slide = jump = false;
  stick.x = stick.y = 0;
  motor.teleport(-222, G.terrain.heightAt(-222, 128), 128, 0);
  G.physics.step();
});

function frame(dt: number) {
  G.time.dt = dt; G.time.now += dt; G.time.frame++;
  field.update(dt);
  motor.update(dt, 0);
  G.physics.step();
  jump = false;
}

describe('the visible cut',()=>{
  it('can release a completed Singer trough once and take shelter there',()=>{
    const w=field.prepare({...straight,kind:'singer',width:10,height:1.45,linger:3.8,crossRoad:true})!;
    expect(w.tip).toBe(w.length);
    expect(w.contacted).toBe(true);
    expect(field.launch(w)).toBe(w);
    expect(field.sample(-222,128,wakeSample()).sheltered).toBe(true);
    field.update(4);
    expect(field.list).toHaveLength(0);
    expect(field.launch(w)).toBeNull();
    expect(field.sample(-222,128,wakeSample()).sheltered).toBe(false);
  });
  it('keeps the committed path cold until release and starts its clock exactly once',()=>{
    const w=field.prepare(straight)!;
    for(let i=0;i<60;i++)field.update(1/60);
    expect(w.tip).toBe(0);
    expect(field.list).toHaveLength(0);
    expect(field.launch(w)).toBe(w);
    field.update(.1);
    expect(w.tip).toBeCloseTo(1.6,7);
    expect(field.launch(w)).toBeNull();
    expect(field.list).toHaveLength(1);
  });
  for(const [kind,width] of [['shell',3.15],['fin',2.55],['fin',3.1]] as const){
    it(`shows both edges that can catch a foot, ${kind} at ${width} m`,()=>{
      const mark=wakeWarning(straight.x,straight.z,straight.yaw,straight.length,width);
      for(const sign of [-1,1])for(const step of [-.012,.012]){
        const x=mark.x+sign*(mark.width*.5+step),z=128;
        motor.teleport(x,G.terrain.heightAt(x,z),z,0);
        let hits=0;
        const w=field.cut({...straight,kind,width,onContact:()=>hits++})!;
        for(let i=0;i<66;i++)w.update(1/60);
        expect(hits).toBe(step<0?1:0);
        w.dispose();
      }
    });
  }
  it('extends each end of a rotated run by the same foot contact allowance',()=>{
    for(const a of [-2.54,-1.11,0,.11,Math.PI]){
      const mark=wakeWarning(-125,74,a,11,3.1);
      const dx=-Math.sin(a),dz=-Math.cos(a);
      expect(mark.x+dx*.42).toBeCloseTo(-125,8);
      expect(mark.z+dz*.42).toBeCloseTo(74,8);
      expect(mark.x+dx*mark.length).toBeCloseTo(-125+dx*11.42,8);
      expect(mark.z+dz*mark.length).toBeCloseTo(74+dz*11.42,8);
    }
  });
});

describe('the back of the cut', () => {
  it.each([30, 60, 120])('shares support height and a single front crossing at %i Hz', (hz) => {
    let hits = 0, peak = 0, maxError = 0, planted = 0;
    const w = field.cut({ ...straight, onContact: () => hits++ })!;
    expect(w.length).toBeGreaterThan(10);
    for (let i = 0; i < hz * 5; i++) {
      frame(1 / hz);
      const p = motor.pos;
      const h = field.heightAt(p.x, p.z);
      if (motor.grounded && h > 0.06) {
        peak = Math.max(peak, h);
        maxError = Math.max(maxError, Math.abs(p.y - G.terrain.heightAt(p.x, p.z) - h));
        planted++;
      }
    }
    expect(hits).toBe(1);
    expect(peak).toBeGreaterThan(0.6);
    expect(planted).toBeGreaterThan(hz);
    expect(maxError).toBeLessThan(0.05);
    expect(field.list.length).toBe(0);
  });

  it('places the broken crest at the committed line and advects one stream identically at three rates', () => {
    const scene = new THREE.Scene();
    const renderer = new WakeMesh(scene);
    const spray = scene.getObjectByName('Wake • loose grains') as THREE.Points;
    const shape = renderer.mesh.geometry;
    const apex = 5 * COLUMNS + Math.floor(COLUMNS / 2);
    const lip = new THREE.Vector3();
    const sprayTraces: number[][] = [];
    for (const rate of [30, 60, 120]) {
      const w = field.cut({ ...straight, bend: 0.44, width: 3.15, height: 1.10 })!;
      for(let i = 0; i < rate / 2; ++i) field.update(1 / rate);
      renderer.update(field);
      const pos = shape.attributes.position;
      const i = Math.round(w.tip / w.step);
      lip.fromBufferAttribute(pos, apex);
      const d = lip.x - w.cut.x, e = lip.z - w.cut.z;
      expect(Math.abs(d * w.dx + e * w.dz - w.tip)).toBeLessThan(0.20);
      expect(Math.abs(e * w.dx - d * w.dz - w.shift[i])).toBeLessThan(0.01);
      const y = lip.y - G.terrain.heightAt(lip.x, lip.z);
      expect(Math.abs(y - w.frontHeight)).toBeLessThan(0.18);
      expect(shape.drawRange.count).toBeGreaterThan((LINES - 1) * (COLUMNS - 1) * 6);
      expect(spray.visible).toBe(true);
      expect(spray.geometry.drawRange.count).toBeGreaterThan(1000);
      sprayTraces.push(Array.from(spray.geometry.attributes.position.array.slice(0,72)));
      field.update(w.length / w.speed + 0.02);
      renderer.update(field);
      expect(spray.visible).toBe(false);
      expect(renderer.mesh.visible).toBe(true);
      field.clear();
      renderer.update(field);
      expect(renderer.mesh.visible).toBe(false);
    }
    expect(sprayTraces[0]).toEqual(sprayTraces[1]);
    expect(sprayTraces[1]).toEqual(sprayTraces[2]);
  });

  it('takes the upper strip even where two curved cuts overlap, and preserves the drawn profile through recentering', () => {
    const a = field.cut({ ...straight, bend: 0.6 })!;
    const b = field.cut({ ...straight, bend: -0.55 })!;
    field.update(1.2);
    const mesh = new WakeMesh(new THREE.Scene());
    mesh.update(field);
    const s = wakeSample();
    let covered = 0;
    for (let i = 0; i < (a.rows + 1) * (a.cols + 1); i++) {
      const x = a.base[i * 3], y = a.base[i * 3 + 1], z = a.base[i * 3 + 2];
      if (a.rise[i] < 0.1) continue;
      s.height = 0;
      b.sample(x, z, s);
      expect(mesh.mesh.geometry.attributes.position.getY(i)).toBeCloseTo(y + a.rise[i], 4);
      expect(field.heightAt(x, z)).toBeCloseTo(Math.max(s.height, a.rise[i]), 3);
      covered++;
    }
    expect(covered).toBeGreaterThan(100);
    const h = field.heightAt(-222, 128);
    G.motor.pos.x += 80;
    field.update(0);
    expect(field.heightAt(-222, 128)).toBe(h);
    expect(h).toBeGreaterThan(0.3);
    expect(h).toBeLessThanOrEqual(a.height + 1e-5);
    field.clear();
    expect(field.heightAt(-222, 128)).toBe(0);
  });

  it('allows a running jump, carries forward only once, and cannot boost a reverse entry', () => {
    let hits = 0;
    const w = field.cut({ ...straight, onContact: () => hits++ })!;
    jump = true;
    for (let i = 0; i < 65; i++) frame(1 / 60);
    expect(hits).toBe(0);
    const s = field.sample(-222, 128, wakeSample());
    expect(s.rideable).toBe(true);
    expect(field.catch(s, 0, 9, 0, 1)).toBe(0);
    expect(field.catch(s, 6, -1, 0, -1)).toBeGreaterThan(0);
    expect(field.catch(s, 0, -10, 0, -1)).toBe(0);
    expect(w.spent).toBe(true);
  });

  it('uses a real slide and jump on the bank', () => {
    const w = field.cut({ ...straight, length: 20 })!;
    field.update(1.1);
    stick.y = 1;
    for (let i = 0; i < 22; i++) frame(1 / 60);
    slide = true;
    for (let i = 0; i < 6; i++) frame(1 / 60);
    expect(w.spent).toBe(true);
    expect(motor.vel.z).toBeLessThan(-6);
    expect(motor.canHopWake).toBe(true);
    jump = true;
    frame(1 / 60);
    expect(motor.state).toBe('air');
    expect(motor.vel.y).toBeGreaterThan(5);
    expect(motor.fromWake).toBe(true);
    expect(motor.canHopWake).toBe(false);
    G.time.now+=2;
    expect(motor.fromWake).toBe(false);
  });

  it('hurts on an unprotected 25 m fall and protects one authored mount exit', () => {
    const x = -222, z = 128;
    const fall = () => {
      motor.teleport(x, G.terrain.heightAt(x, z) + 25, z);
      for (let i = 0; i < 120 && !motor.grounded; i++) frame(1 / 60);
      expect(motor.grounded).toBe(true);
    };
    G.events.emit('mount:off', { kind: 'singer', id: 1 });
    fall();
    expect(G.rpg.hp).toBe(G.rpg.maxHp);
    fall();
    expect(G.rpg.hp).toBeLessThan(G.rpg.maxHp);
    expect(G.rpg.hp).toBeGreaterThan(0);
  });

  it('stops before a road, salt, or hard stone', () => {
    const surface = G.terrain.surfaceAt;
    try {
      for (const kind of ['road', 'salt', 'rock'] as const) {
        G.terrain.surfaceAt = (_x: number, z: number) => z > 128 ? 'sand' : kind;
        const w = field.cut(straight)!;
        expect(w.length).toBeLessThanOrEqual(6.01);
        field.update(1.1);
        expect(field.heightAt(-222, 127)).toBe(0);
      }
    } finally { G.terrain.surfaceAt = surface; }
  });
});

describe('the spray above a cut', () => {
  function rig() {
    const scene = new THREE.Scene();
    const renderer = new WakeMesh(scene);
    const stones = scene.getObjectByName('Wake • thrown crust') as THREE.InstancedMesh;
    const mist = scene.getObjectByName('Wake • loose grains') as THREE.Points;
    return { renderer, stones, mist };
  }

  it.each(['shell','fin'] as const)('throws %s grit on both sides at the same instant at three display rates', kind => {
    const { renderer, stones, mist } = rig();
    const sample = [];
    for (const rate of [30,60,120]) {
      const w = field.cut({ ...straight, kind, width: 3.15, height: 1.1 })!;
      for (let j = 0; j < rate / 2; j++) field.update(1 / rate);
      renderer.update(field);
      const sides = [0,0];
      const trace = () => Array.from(stones.instanceMatrix.array.slice(0, 16 * stones.count));
      const m = new THREE.Matrix4(), p = new THREE.Vector3();
      expect(stones.visible).toBe(true);
      for (let i=0;i<stones.count;i++) {
        stones.getMatrixAt(i,m);
        p.setFromMatrixPosition(m);
        expect(p.y).toBeGreaterThan(G.terrain.heightAt(p.x,p.z));
        const dx = p.x - w.cut.x;
        if (Math.abs(dx)>w.frontWidth*.5) sides[Number(dx>0)]++;
      }
      expect(Math.min(...sides)).toBeGreaterThan(6);
      const first = trace();
      expect(first.every(Number.isFinite)).toBe(true);
      sample.push([first,mist.geometry.drawRange.count]);
      renderer.update(field);
      expect(trace()).toEqual(first);
      field.update(.12);
      renderer.update(field);
      expect(trace()).not.toEqual(first);
      field.update(1.4);
      renderer.update(field);
      expect(stones.visible).toBe(false);
      expect(stones.count).toBe(0);
      field.clear();
    }
    expect(sample[0]).toEqual(sample[1]);
    expect(sample[1]).toEqual(sample[2]);
  });

  it('keeps the twin ripple harmless and hides the fans on reduced motion', () => {
    const { renderer, stones, mist } = rig();
    field.cut({...straight,kind:'echo',bend:1.8});
    field.update(.39);
    renderer.update(field);
    expect(stones.visible).toBe(false);
    field.cut(straight);
    field.update(.34);
    renderer.update(field);
    const full = mist.geometry.drawRange.count;
    expect(stones.visible).toBe(true);
    const ui=G.ui;
    try {
      G.ui={settings:{reduceMotion:true}};
      renderer.update(field);
      expect(stones.visible).toBe(false);
      expect(mist.geometry.drawRange.count).toBeLessThan(full*.72);
      expect(renderer.mesh.visible).toBe(true);
      expect(mist.visible).toBe(true);
    } finally { G.ui=ui; }
    field.clear();
    renderer.update(field);
    expect(stones.visible).toBe(false);
    expect(mist.visible).toBe(false);
  });
});

describe('taking off uphill', () => {
  it('converts speed into lift without adding energy or steering toward a target', () => {
    for (const angle of [0, .4, 1.7, -2.3, Math.PI]) {
      const v = new THREE.Vector3(13.79*Math.sin(angle), 9.5, 13.79*Math.cos(angle));
      const launch = v.clone();
      turnFromBank(v, .49);
      const forward = Math.hypot(v.x,v.z);
      expect(v.length()).toBeCloseTo(launch.length(), 9);
      expect(v.y).toBeGreaterThan(launch.y);
      expect((v.y - forward*.49)/Math.hypot(1,.49)).toBeCloseTo(5.4, 8);
      expect(v.x/forward).toBeCloseTo(Math.sin(angle), 9);
      expect(v.z/forward).toBeCloseTo(Math.cos(angle), 9);
    }
  });
  it('preserves downhill, level and steep launches and caps the turn on a wall', () => {
    for (const [run,up,grade] of [[11,9,-.5],[14,5,0],[6,13,.52],[0,7,.9]]) {
      const v = new THREE.Vector3(run,up,0);
      const before = v.clone();
      turnFromBank(v,grade);
      expect(v.equals(before)).toBe(true);
    }
    const v = new THREE.Vector3(14,7,0);
    turnFromBank(v,8);
    expect(Math.atan2(v.y,v.x) - Math.atan2(7,14)).toBeCloseTo(.22, 8);
  });
});
