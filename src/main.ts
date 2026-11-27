// Boot sequence and the frame loop.
import * as THREE from 'three';
import { G } from './core/g';
import { Events } from './core/events';
import { Input } from './core/input';
import { initPhysics, buildTerrainCollider } from './core/physics';
import { TerrainData } from './world/height';
import { initRenderer } from './render/renderer';
import { makeNoiseTexture } from './render/textures';
import { TerrainMesh, TerrainShadowBaker } from './world/terrainMesh';
import { PLAYER_START, SLEEPER } from './world/zone';
import { buildLandforms } from './world/landforms';
import { SleeperRig } from './entities/sleeperRig';
import { ActorManager } from './entities/actor';
import { PlayerMotor } from './entities/playerMotor';
import { PlayerRig } from './entities/playerRig';
import { CameraRig } from './entities/cameraRig';
import { setMood, mood, MOODS, U } from './render/atmosphere';

async function boot() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  G.canvas = canvas;
  G.uiRoot = document.getElementById('ui')!;
  G.events = new Events();
  G.time = { now: 0, dt: 0, rawDt: 0, real: 0, scale: 1, frame: 0 };
  G.paused = false;

  // ---- time control: impact frames and slow motion ----
  let stopLeft = 0;
  let slowLeft = 0;
  let slowScale = 1;
  G.hitStop = (s: number) => {
    stopLeft = Math.max(stopLeft, s);
  };
  G.slowMo = (scale: number, s: number) => {
    slowScale = scale;
    slowLeft = Math.max(slowLeft, s);
  };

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
  const sleeper = new SleeperRig();
  sleeper.root.position.set(SLEEPER.x, terrain.heightAt(SLEEPER.x, SLEEPER.z), SLEEPER.z);
  sleeper.root.rotation.y = Math.atan2(-(PLAYER_START.x - SLEEPER.x), -(PLAYER_START.z - SLEEPER.z)) + 0.5;
  G.scene.add(sleeper.root);
  G.sleeperRig = sleeper;

  // Colliders only exist for queries after a step.
  G.physics.step();

  // ---- player ----
  G.actors = new ActorManager();
  G.input = new Input(canvas);
  const motor = new PlayerMotor();
  G.motor = motor;
  motor.teleport(PLAYER_START.x, terrain.heightAt(PLAYER_START.x, PLAYER_START.z), PLAYER_START.z, PLAYER_START.yaw);
  const cam = new CameraRig();
  G.cam = cam;
  cam.snap(PLAYER_START.yaw, -0.06);
  const playerRig = new PlayerRig();
  G.playerRig = playerRig;

  // ---- debug handles ----
  const view = { on: false, x: PLAYER_START.x, z: PLAYER_START.z, yaw: PLAYER_START.yaw, pitch: -0.02, h: 2.2 };
  G.view = view;
  /** Free look-dev camera: stand at (x,z) `h` metres up and look at a world point. `G.view.on = false` to return. */
  G.look = (x: number, z: number, h: number, tx: number, ty: number, tz: number, fov = 62) => {
    const y = terrain.heightAt(x, z) + h;
    const dx = tx - x, dy = ty - y, dz = tz - z;
    view.on = true;
    view.x = x; view.z = z; view.h = h;
    view.yaw = Math.atan2(-dx, -dz);
    view.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    G.camera.fov = fov; G.camera.updateProjectionMatrix();
  };
  /** Look-dev: orbit the free camera around the player. */
  G.lookP = (dist = 3, ang = 0, h = 1.2, fov = 45) => {
    const p = motor.pos;
    const a = motor.yaw + ang;
    G.look(p.x + Math.sin(a) * dist, p.z + Math.cos(a) * dist, 0, p.x, p.y + 1.0, p.z, fov);
    view.h = p.y + h - terrain.heightAt(view.x, view.z);
    view.pitch = Math.atan2(p.y + 1.0 - (p.y + h), dist);
  };
  G.setMood = setMood;
  G.mood = mood;
  G.MOODS = MOODS;
  G.U = U;
  G.THREE = THREE;

  let last = performance.now();
  function frame(nowMs: number) {
    const rawDt = Math.min(0.05, Math.max(0.0001, (nowMs - last) / 1000));
    last = nowMs;
    const tm = G.time;
    tm.rawDt = rawDt;
    tm.real += rawDt;
    tm.frame++;
    // time scale: hit-stop wins, then slow-mo
    let scale = 1;
    if (stopLeft > 0) {
      stopLeft -= rawDt;
      scale = 0.02;
    } else if (slowLeft > 0) {
      slowLeft -= rawDt;
      scale = slowScale;
    }
    if (G.paused) scale = 0;
    tm.scale = scale;
    const dt = rawDt * scale;
    tm.dt = dt;
    tm.now += dt;

    const camera = G.camera;
    G.input.update(rawDt);
    if (dt > 0) {
      motor.update(dt, cam.yaw);
      G.physics.step();
      G.actors.update(dt);
      playerRig.update(dt);
    }
    if (view.on) {
      G.input.consumeLook();
      camera.position.set(view.x, terrain.heightAt(view.x, view.z) + view.h, view.z);
      camera.rotation.set(view.pitch, view.yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
    } else {
      cam.update(rawDt);
    }
    sleeper.update(dt, tm.now);
    tmesh.update(camera.position);
    rs.shadowFocus.copy(view.on ? camera.position : motor.pos);
    shadowBaker.update(G.renderer);
    rs.render(dt);
    G.input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  (window as any).__ready = true;
  G.events.emit('game:ready', {});
}

boot().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;color:#f88;padding:20px;white-space:pre-wrap">${String(e?.stack || e)}</pre>`);
});
