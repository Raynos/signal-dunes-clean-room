// The game: every system wired onto the stage, in frame order.
import { G } from './core/g';
import type { Stage } from './stage';
import { Input } from './core/input';
import { PLAYER_START } from './world/zone';
import { ActorManager } from './entities/actor';
import { PlayerMotor } from './entities/playerMotor';
import { PlayerRig } from './entities/playerRig';
import { CameraRig } from './entities/cameraRig';

export async function startGame(stage: Stage) {
  const terrain = stage.terrain;
  G.actors = new ActorManager();
  G.input = new Input(G.canvas);
  const motor = new PlayerMotor();
  G.motor = motor;
  motor.teleport(PLAYER_START.x, terrain.heightAt(PLAYER_START.x, PLAYER_START.z), PLAYER_START.z, PLAYER_START.yaw);
  const cam = new CameraRig();
  G.cam = cam;
  cam.snap(PLAYER_START.yaw, -0.06);
  const playerRig = new PlayerRig();
  G.playerRig = playerRig;

  stage.update.push((dt, rawDt) => {
    G.input.update(rawDt);
    if (dt <= 0) return;
    motor.update(dt, cam.yaw);
    G.physics.step();
    G.actors.update(dt);
    playerRig.update(dt);
    stage.focus.copy(motor.pos);
  });
  stage.camera = (_dt, rawDt) => cam.update(rawDt);
  stage.end.push(() => G.input.endFrame());
}
