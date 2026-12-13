// Boot wiring for the player combat layer. Call once after G.events, G.terrain, physics (plus one
// world.step so ray queries see the terrain), G.input, G.motor, G.rpg, G.actors (and G.scene) exist.
// G.cam, G.visuals, G.audio, G.ui are optional.
//
// Per frame, in this order:
//   G.input.update(rawDt)
//   G.combat.update(dt)          reads input, sets motor.moveScale/strafe/aimYaw, lunges, hit tests
//   G.motor.update(dt, G.cam.yaw)
//   G.actors.update(dt)          includes G.player (mirrors motor + rpg, respawn timer)
//   G.projectiles.update(dt)
//   G.pickups.update(dt)
//   G.cam.update(dt)             (optionally G.combat.noteLook(look.yaw, look.pitch, dt))
//   G.input.endFrame()
// dt is the scaled game dt (hit stop freezes combat with the world).

import { G } from '../core/g';
import { Player } from '../entities/player';
import { WakeField } from './wakes';
import { Combat } from './combat';
import { GrapplePoints } from './grapplePoints';
import { Pickups } from './pickups';
import { Projectiles } from './projectiles';
import { COMBAT_TUNING } from './tuning';
import { AIM_ASSIST } from './aimAssist';
import { PICKUP_TUNING } from './pickups';
import { PROJECTILE_TUNING } from './projectiles';
import { GRAPPLE_TUNING } from './grapplePoints';

export function bootCombat() {
  G.wakes = new WakeField();
  const grapplePoints = new GrapplePoints().build(G.terrain);
  G.grapplePoints = grapplePoints;
  const projectiles = new Projectiles();
  G.projectiles = projectiles;
  const pickups = new Pickups();
  G.pickups = pickups;
  const player = new Player();
  G.player = player;
  G.actors.add(player);
  const combat = new Combat();
  G.combat = combat;
  // Live tuning from the console.
  G.combatTuning = COMBAT_TUNING;
  G.aimAssistTuning = AIM_ASSIST;
  G.pickupTuning = PICKUP_TUNING;
  G.projectileTuning = PROJECTILE_TUNING;
  G.grappleTuning = GRAPPLE_TUNING;
  return { combat, player, projectiles, pickups, grapplePoints };
}
