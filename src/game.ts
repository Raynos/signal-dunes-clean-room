// The game: every system wired onto the stage, in frame order.
import { G } from './core/g';
import { loading } from './core/load';
import type { Stage } from './stage';
import { Input } from './core/input';
import { PLAYER_START } from './world/zone';
import { ActorManager } from './entities/actor';
import { PlayerMotor } from './entities/playerMotor';
import { PlayerRig } from './entities/playerRig';
import { CameraRig } from './entities/cameraRig';
import { titleLens } from './entities/titleLens';
import { Rpg } from './rpg/rpg';
import { registerSave, loadGame, setWorldStamp } from './rpg/save';
import { stampOfWorld } from './core/physics';
import { startSpot } from './entities/unstuck';
import { initQuests } from './quests';
import { bootCombat } from './combat';
import { installAudioDirector, directorUpdate } from './audio/director';
import { Fx } from './render/fx';
import { installVisuals } from './render/visuals';
import { escortVisual } from './render/escortVisual';
import { Tracks } from './render/tracks';
import { PlayerWeapons } from './render/humans';
import { campfires } from './render/firebed';
import { SingerVisual } from './render/singerVisual';
import { buildTown } from './world/dressing/town';
import { buildSites } from './world/dressing/sites';
import { buildSetPieces } from './world/dressing/setpieces';
import { initUI } from './ui';
import { initBosses, updateBosses } from './boss';
import { initDungeon, updateDungeon } from './dungeon';
import { DungeonVisual } from './render/dungeonVisual';
import { initWorldLogic, updateWorldLogic } from './worldlogic';
import { initEnemies } from './enemies';
import { initMounts, updateMounts } from './mounts';

export async function startGame(stage: Stage) {
  await loading(0.51, 'Binding the blue scarf');
  const terrain = stage.terrain;
  G.actors = new ActorManager();
  G.input = new Input(G.canvas);
  G.rpg = new Rpg();

  const motor = new PlayerMotor();
  G.motor = motor;
  motor.teleport(PLAYER_START.x, terrain.heightAt(PLAYER_START.x, PLAYER_START.z), PLAYER_START.z, PLAYER_START.yaw);
  const cam = new CameraRig();
  G.cam = cam;
  cam.snap(PLAYER_START.yaw, -0.06);
  const playerRig = new PlayerRig();
  G.playerRig = playerRig;
  const fx = new Fx();
  G.fx = fx;
  const tracks = new Tracks();
  G.tracks = tracks;
  const weapons = new PlayerWeapons(playerRig);
  const singerVis = new SingerVisual();
  const wagon = escortVisual();

  const quests = initQuests();
  quests.registerSaves(registerSave);
  const { combat, player, projectiles, pickups } = bootCombat();
  installVisuals();
  initMounts();
  await loading(0.60, 'Pitching the market awnings');
  buildTown(G.scene);
  await loading(0.69, 'Opening the market');
  const spawner = initEnemies();
  initWorldLogic();
  initBosses();
  G.physics.step();
  await loading(0.76, 'Descending to the choir');
  initDungeon();
  const dungeonVis = new DungeonVisual(G.scene);
  const sites = buildSites(G.scene);
  await loading(0.84, 'Marking the old roads');
  buildSetPieces(G.scene);
  const hearths=campfires(G.scene);
  installAudioDirector();

  // The world is built: every static collider is in place (terrain, mesas, town, sites, set pieces,
  // the Undercroft with its doors as a new game has them). Stamp it now, before a save is applied,
  // so the stamp never depends on the save or on where the hero stands (docs/SAVES.md).
  setWorldStamp(stampOfWorld());
  await loading(0.89, 'Unfolding the chart');
  // The gate, as open ground in this world (a remaster may have dropped a rock on it).
  const start = startSpot();
  motor.teleport(start.x, start.y, start.z, start.yaw);
  stage.focus.copy(motor.pos);

  // A save from an earlier session continues where it left off (the title screen offers New Game).
  const q = new URLSearchParams(location.search);
  if (!q.has('fresh') && loadGame()) {
    stage.focus.copy(motor.pos);
    cam.snap(motor.yaw, -0.06);
  }
  const ui = initUI({ title: !q.has('fresh') && !q.has('notitle') });

  stage.update.push((dt, rawDt) => {
    G.input.update(rawDt);
    if (dt <= 0) return;
    G.rpg.update(dt);
    combat.update(dt);
    updateWorldLogic(dt);
    updateMounts(dt);
    motor.update(dt, cam.yaw);
    G.physics.step();
    spawner.update(dt);
    updateBosses(dt);
    updateDungeon(dt);
    G.actors.update(dt);
    projectiles.update(dt);
    pickups.update(dt);
    quests.update(dt);
    playerRig.update(dt);
    playerRig.handR.getWorldPosition(fx.whipHand);
    stage.focus.copy(motor.pos);
  });
  // Dialogue: turn to the speaker and bring them into frame over the shoulder.
  let talkTo: { x: number; z: number } | null = null;
  G.events.on('dialog:open', (e) => {
    const n = G.npcs?.list.find((v: { id: string }) => v.id === e.npc);
    const local = G.social?.people?.find((p: { id: string }) => p.id === e.npc);
    talkTo = n?.pos ?? local?.pos ?? null;
    if (talkTo) motor.yaw = Math.atan2(-(talkTo.x - motor.pos.x), -(talkTo.z - motor.pos.z));
  });
  G.events.on('dialog:close', () => { talkTo = null; });
  let titleTime = 0, onTitle = false;
  stage.camera = (_dt, rawDt) => {
    if (G.titleActive) {
      G.input.consumeLook();
      const still = G.ui?.settings?.reduceMotion;
      stage.focus.set(start.x, start.y, start.z);
      if (!still) titleTime += rawDt;
      const facing = titleLens(G.camera, stage.focus, titleTime);
      if (!still || !onTitle) playerRig.title(rawDt, stage.focus, facing - 0.1, titleTime);
      onTitle = true;
      return;
    }
    if (onTitle) {
      stage.focus.copy(motor.pos);
      cam.snap(cam.yaw, cam.pitch);
      onTitle = false;
    }
    if (talkTo) {
      const want = Math.atan2(-(talkTo.x - motor.pos.x), -(talkTo.z - motor.pos.z)) + (G.camera.aspect < 1 ? 0.13 : 0.3);
      let d = (want - cam.yaw) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
      const k = Math.min(1, rawDt * 3.5);
      cam.yaw += d * k;
      cam.pitch += ((G.camera.aspect < 1 ? -0.34 : -0.12) - cam.pitch) * k; // lifts the pair above the dialogue panel
    }
    cam.update(rawDt);
  };
  stage.late.push((dt, rawDt) => {
    fx.update(dt);
    hearths(G.camera.position,G.time.now);
    tracks.update(dt);
    G.terrainMesh.contact(playerRig);
    weapons.update(rawDt);
    playerRig.clearLens();
    fx.updateWeapons?.(dt);
    singerVis.update(dt);
    wagon(dt);
    sites.update(dt);
    dungeonVis.update(dt);
    ui.update(rawDt);
    directorUpdate(rawDt);
  });
  stage.end.push(() => G.input.endFrame());
}
