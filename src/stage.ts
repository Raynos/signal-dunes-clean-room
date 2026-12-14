// The stage: world, renderer and frame loop. The game (or a look-dev page) plugs its systems in.
import * as THREE from 'three';
import { G } from './core/g';
import { Events } from './core/events';
import { loading } from './core/load';
import { initPhysics, buildTerrainCollider } from './core/physics';
import { TerrainData } from './world/height';
import { initRenderer } from './render/renderer';
import { makeNoiseTexture } from './render/textures';
import { TerrainMesh, TerrainShadowBaker } from './world/terrainMesh';
import { sinkDraw,sinkOpen } from './world/sinkMouth';
import { PLAYER_START } from './world/zone';
import { prepareGeology } from './render/geology';
import { buildLandforms } from './world/landforms';
import { sleepingGround } from './world/sleepingGround';
import { SleeperRig } from './entities/sleeperRig';
import { SunDepth } from './render/sunDepth';
import { updateAtmosphere, setMood, mood, MOODS, U } from './render/atmosphere';

type Fn = (dt: number, rawDt: number) => void;

export interface Stage {
  terrain: TerrainData;
  sleeper: SleeperRig;
  noise: THREE.Texture;
  /** Free look-dev camera; `on` replaces the game camera. */
  view: { on: boolean; x: number; z: number; yaw: number; pitch: number; h: number };
  /** Game logic, in order. Runs with scaled dt (0 while paused: check before stepping). */
  update: Fn[];
  /** The game camera (skipped while the free camera is on). */
  camera: Fn | null;
  /** After the camera is final, before render: effects, nameplates, HUD. */
  late: Fn[];
  /** After render. */
  end: Fn[];
  /** World-space point the near shadow follows. */
  focus: THREE.Vector3;
  start(): void;
}

export async function bootStage(): Promise<Stage> {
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
  // Download / instantiate the physics module while constructing the heightfield.
  const physics = initPhysics();
  const geology = prepareGeology();
  const terrain = new TerrainData();
  terrain.build();
  G.terrain = terrain;

  await loading(0.24, 'Finding firm ground');
  await physics;
  buildTerrainCollider(terrain);

  await loading(0.30, 'Catching the light');
  const rs = initRenderer(canvas);
  G.render = rs;
  const noise = makeNoiseTexture(256);
  G.noiseTex = noise;
  const tmesh = new TerrainMesh(terrain, noise);
  G.scene.add(tmesh.group);
  const shadowBaker = new TerrainShadowBaker(tmesh.textures.height);
  const sunDepth = new SunDepth();
  G.sunDepth = sunDepth;
  G.terrainMesh = tmesh;
  await loading(0.38, 'Cutting the canyon');
  await geology;
  G.landforms = buildLandforms();
  await loading(0.44, 'Raising the Sleeper');
  const sleeper = new SleeperRig();
  const ridge=G.ridge=sleepingGround();
  sleeper.ground=ridge;
  sleeper.root.position.set(ridge.x,ridge.y,ridge.z);
  sleeper.root.rotation.y=ridge.yaw;
  G.scene.add(sleeper.root);
  G.sleeperRig = sleeper;
  console.log(`[boot] world ${(performance.now() - t0).toFixed(0)} ms`);

  // Colliders only exist for queries after a step.
  G.physics.step();

  // ---- debug handles ----
  const view = { on: false, x: PLAYER_START.x, z: PLAYER_START.z, yaw: PLAYER_START.yaw, pitch: -0.02, h: 2.2 };
  G.view = view;
  /** Free look-dev camera: stand at (x,z) `h` metres above the ground and look at a world point. */
  G.look = (x: number, z: number, h: number, tx: number, ty: number, tz: number, fov = 62) => {
    const y = terrain.heightAt(x, z) + h;
    const dx = tx - x, dy = ty - y, dz = tz - z;
    view.on = true;
    view.x = x; view.z = z; view.h = h;
    view.yaw = Math.atan2(-dx, -dz);
    view.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    G.camera.fov = fov; G.camera.updateProjectionMatrix();
  };
  /** Look-dev: orbit the free camera around a point (default: the player). `ang` 0 = from behind. */
  G.lookAt = (px: number, py: number, pz: number, dist = 3, ang = 0, h = 1.2, fov = 45, yaw = 0) => {
    const a = yaw + ang;
    const x = px + Math.sin(a) * dist, z = pz + Math.cos(a) * dist;
    G.look(x, z, py + h - terrain.heightAt(x, z), px, py + Math.min(h, 1.0), pz, fov);
  };
  G.lookP = (dist = 3, ang = 0, h = 1.2, fov = 45) => {
    const m = G.motor;
    G.lookAt(m.pos.x, m.pos.y, m.pos.z, dist, ang, h, fov, m.yaw);
  };
  G.setMood = setMood;
  G.mood = mood;
  G.MOODS = MOODS;
  G.U = U;
  G.THREE = THREE;

  const stage: Stage = {
    terrain, sleeper, noise, view, update: [], camera: null, late: [], end: [],
    focus: new THREE.Vector3(PLAYER_START.x, terrain.heightAt(PLAYER_START.x, PLAYER_START.z), PLAYER_START.z),
    start() {
      requestAnimationFrame(frame);
      (window as any).__ready = true;
      G.events.emit('game:ready', {});
    },
  };
  G.stage = stage;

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
    for (let i = 0; i < stage.update.length; i++) stage.update[i](dt, rawDt);
    if (view.on || !stage.camera) {
      G.input?.consumeLook();
      camera.position.set(view.x, terrain.heightAt(view.x, view.z) + view.h, view.z);
      camera.rotation.set(view.pitch, view.yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
    } else {
      stage.camera(dt, rawDt);
    }
    sleeper.update(dt, tm.now);
    const sinkAge=tm.now-(G.fx?.sinkStart??-Infinity);
    tmesh.update(camera.position,sinkDraw(sinkOpen(),sinkAge,G.ui?.settings?.reduceMotion));
    rs.shadowFocus.copy(view.on || !stage.camera ? camera.position : stage.focus);
    updateAtmosphere(dt,tm.now);
    shadowBaker.update(G.renderer);
    sunDepth.update(U.uSunDir.value);
    for (let i = 0; i < stage.late.length; i++) stage.late[i](dt, rawDt);
    rs.render(dt);
    for (let i = 0; i < stage.end.length; i++) stage.end[i](dt, rawDt);
    requestAnimationFrame(frame);
  }
  return stage;
}
