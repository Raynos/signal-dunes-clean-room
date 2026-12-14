// The first jump is a reaction to the dive. The second is a reaction to
// gaining speed on the bank. The stick stays down as the camera turns.
// No reticle, player position, footing, attack or launch is set in flight.
import { beforeAll, expect, test } from 'vitest';
import { PerspectiveCamera } from 'three';
import { G } from '../src/core/g';
import { CameraRig } from '../src/entities/cameraRig';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120_000);

function crossing(hz:number, aspect:number, jumpDelay:number, slideDelay:number, hopDelay:number, early=false) {
  const d = new Duel(-222,136,5,undefined,hz);
  const ui=G.ui, camera=G.camera, paused=G.paused;
  try {
    G.camera = new PerspectiveCamera(55,aspect,.12,6000);
    G.ui = { settings:{ shake:1 } };
    G.paused = false;
    G.input.consumeLook = () => ({ yaw:0, pitch:0 });
    const rig = G.cam = new CameraRig();
    rig.snap(0,-.23);
    const c = d.spawn({ id:'old_clatter', x:-222, z:128, yaw:Math.PI });
    d.combat.lockOn(c);
    const t=G.time, m=d.motor, dt=d.dt;
    let dive=Infinity, boost=Infinity, hop=Infinity, hint=Infinity, cast=Infinity, strike=Infinity;
    let released=Infinity, clearance=0, offered=0;
    let catches=0, jumps=0, travel=0, start=0, extent=0;
    G.events.on('player:wakeCatch', ({gain})=>{
      expect(gain).toBeGreaterThan(0);
      catches++;
    });
    G.events.on('player:grapple', ({phase})=>{ if (phase==='release') released=t.now; });
    G.events.on('player:jump', () => jumps++);
    for (let i=0; i<5.6*hz; i++) {
      if (c.atk?.id==='shell_cut' && c.atkPh===2) dive=Math.min(t.now,dive);
      const rel=t.now-dive;
      d.hold('jump', rel>=jumpDelay && rel<jumpDelay+(early ? .27 : .32));
      const slide=rel>=jumpDelay+slideDelay && t.now<hop;
      d.hold('slide',slide);
      const steer=early && rel>=jumpDelay+.18 && rel<jumpDelay+.27;
      d.walk(0,(slide || steer) && boost===Infinity ? -1 : 0);
      if (m.fromWake && boost===Infinity) { boost=t.now; start=m.pos.z; }
      if (t.now-boost>=hopDelay && hop===Infinity) { d.tap('jump'); hop=t.now; }
      if (t.now>hop && cast===Infinity) clearance=Math.max(clearance,m.pos.y-G.terrain.heightAt(m.pos.x,m.pos.z));
      if (d.combat.lashHint==='Shell seam' && jumps===2 && hop<Infinity && cast===Infinity) {
        hint=Math.min(t.now,hint);
        const point=c.weak!.center.clone().project(G.camera);
        extent=Math.max(extent, Math.abs(point.x), Math.abs(point.y), point.z>1 ? 3 : 0);
        offered+=dt;
        if (t.now-hint>=(early ? .216 : .12)) { d.hold('alt',true); cast=t.now; }
      } else if (cast===Infinity) { hint=Infinity; offered=0; }
      if (t.now-cast>=(early ? .081 : 0))d.hold('alt',false);
      const answer=early ? t.now-released>=.15 : t.now-cast>.49;
      if (cast<Infinity && answer && strike===Infinity) { strike=t.now; d.tap('attack'); }
      t.now+=dt; t.real+=dt; t.frame++;
      d.rpg.update(dt);
      d.combat.update(dt);
      m.update(dt,rig.yaw);
      G.physics.step();
      d.spawner.update(dt);
      G.actors.update(dt);
      G.projectiles.update(dt);
      rig.update(dt);
      d.up.clear(); d.down.clear();
      if (t.now>hop && cast===Infinity) travel=Math.max(travel,m.pos.z-start);
    }
    return { hz, early, offered, clearance, aspect, jumpDelay, slideDelay, hopDelay, hits:d.received, catches, jumps, extent, travel,
      boost:boost<Infinity, hint:hint<Infinity, cast:cast<Infinity, latches:d.latches, breaks:c.pose.broken };
  } finally {
    d.close();
    G.ui=ui; G.camera=camera; G.paused=paused;
  }
}

test.each([[30,.46],[60,.46],[120,2.17]])('carry speed through the seam at %i Hz, aspect %f', (hz,aspect)=>{
  const grid=!!process.env.MASTERY_GRID;
  const results=[];
  for (const jump of [.083,.133,.183]) for (const slide of grid ? [.24,.3,.36,.42] : [.24,.42]) {
    for (const release of grid ? [.117,.183,.25] : [.117]) {
      const row=crossing(hz,aspect,jump,slide,release);
      results.push(row);
      if (grid) console.log('Mastery',JSON.stringify(row));
      expect(row.hits).toBe(0);
      expect(row.catches).toBe(row.boost ? 1 : 0);
      expect(row.cast).toBe(row.boost);
      if (row.cast) {
        expect(row.extent).toBeLessThan(1);
        expect(row.jumps).toBe(2);
        expect(row.travel).toBeGreaterThan(.5);
        expect(row.latches).toBe(1);
        expect(row.breaks).toBe(2);
      }
      // Late slide entries reach the falling flank after the useful crest.
      expect(row.boost).toBe(jump<.183 || slide<.36);
    }
  }
  expect(results.filter(r=>r.breaks).length).toBe(grid ? 30 : 5);
}, 60_000);

test.each([[30,.46],[60,.46],[120,2.17]])('higher speed launch at %i Hz, aspect %f', (hz,aspect)=>{
  const grid=!!process.env.MASTERY_GRID;
  // A second thumb steers in midair. Allow 216 ms to react, hold Lash
  // through landing for 81 ms and strike 150 ms after the cord goes slack.
  for (const jump of grid ? [.117,.15,.183] : [.15,.183]) for (const slide of grid ? [.3,.35,.39] : [.3]) {
    for (const release of grid ? [.15,.183,.217,.25] : [.15,.217]) {
      const row=crossing(hz,aspect,jump,slide,release,true);
      if (grid) console.log('Climb',JSON.stringify(row));
      expect(row.hits).toBe(0);
      expect(row.jumps).toBe(2);
      expect(row.catches).toBe(1);
      expect(row.extent).toBeLessThan(1);
      expect(row.clearance).toBeGreaterThan(.68);
      expect(row.offered).toBeGreaterThanOrEqual(.216);
      expect(row.latches).toBe(1);
      expect(row.breaks).toBe(2);
    }
  }
}, 60_000);
