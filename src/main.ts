// Boot sequence. Filled in slice by slice.
import * as THREE from 'three';
import { G } from './core/g';
import { Events } from './core/events';
import { initPhysics, buildTerrainCollider } from './core/physics';
import { TerrainData } from './world/height';
import { initRenderer } from './render/renderer';
import { makeNoiseTexture } from './render/textures';
import { TerrainMesh, TerrainShadowBaker } from './world/terrainMesh';
import { PLAYER_START } from './world/zone';
import { buildLandforms } from './world/landforms';
import { SleeperRig } from './entities/sleeperRig';
import { SLEEPER } from './world/zone';
import { setMood, mood, MOODS, U } from './render/atmosphere';

async function boot() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  G.canvas = canvas;
  G.uiRoot = document.getElementById('ui')!;
  G.events = new Events();
  G.time = { now: 0, dt: 0, rawDt: 0, real: 0, scale: 1, frame: 0 };
  G.paused = false;

  const t0 = performance.now();
  const terrain = new TerrainData();
  terrain.build();
  G.terrain = terrain;
  console.log(`[boot] terrain ${(performance.now() - t0).toFixed(0)} ms, y ${terrain.minY.toFixed(1)}..${terrain.maxY.toFixed(1)}`);

  await initPhysics();
  buildTerrainCollider(terrain);

  const rs = initRenderer(canvas);
  G.render = rs;
  const noise = makeNoiseTexture(256);
  const tmesh = new TerrainMesh(terrain, noise);
  G.scene.add(tmesh.group);
  const shadowBaker = new TerrainShadowBaker(tmesh.textures.height);
  G.terrainMesh = tmesh;
  const t1 = performance.now();
  G.landforms = buildLandforms();
  console.log(`[boot] landforms ${(performance.now() - t1).toFixed(0)} ms`);
  const t2 = performance.now();
  const sleeper = new SleeperRig();
  sleeper.root.position.set(SLEEPER.x, terrain.heightAt(SLEEPER.x, SLEEPER.z), SLEEPER.z);
  sleeper.root.rotation.y = Math.atan2(-(PLAYER_START.x - SLEEPER.x), -(PLAYER_START.z - SLEEPER.z)) + 0.5;
  G.scene.add(sleeper.root);
  G.sleeperRig = sleeper;
  console.log(`[boot] sleeper ${(performance.now() - t2).toFixed(0)} ms`);

  // Temporary look-around camera until the player rig lands.
  const cam = G.camera;
  const start = PLAYER_START;
  const view = { x: start.x, z: start.z, yaw: start.yaw, pitch: -0.02, h: 2.2 };
  G.view = view;
  // Debug helper: stand at (x,z) `h` metres up and look at a world point.
  G.look = (x: number, z: number, h: number, tx: number, ty: number, tz: number, fov = 62) => {
    const y = terrain.heightAt(x, z) + h;
    const dx = tx - x, dy = ty - y, dz = tz - z;
    view.x = x; view.z = z; view.h = h;
    view.yaw = Math.atan2(-dx, -dz);
    view.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    cam.fov = fov; cam.updateProjectionMatrix();
  };
  G.setMood = setMood;
  G.mood = mood;
  G.MOODS = MOODS;
  G.U = U;
  G.THREE = THREE;

  let last = performance.now();
  function frame(nowMs: number) {
    const rawDt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    const tm = G.time;
    tm.rawDt = rawDt;
    tm.dt = rawDt * tm.scale;
    tm.now += tm.dt;
    tm.real += rawDt;
    tm.frame++;

    cam.position.set(view.x, terrain.heightAt(view.x, view.z) + view.h, view.z);
    cam.rotation.set(view.pitch, view.yaw, 0);
    cam.updateMatrixWorld();
    sleeper.update(tm.dt, tm.now);
    tmesh.update(cam.position);
    rs.shadowFocus.copy(cam.position);
    shadowBaker.update(G.renderer);
    rs.render(tm.dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  (window as any).__ready = true;
}

boot().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;color:#f88;padding:20px;white-space:pre-wrap">${String(e?.stack || e)}</pre>`);
});
