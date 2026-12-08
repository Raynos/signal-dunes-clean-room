// The way out (docs/SAVES.md): where the hero goes when the world holds them, and the player's
// Unstuck button (pause menu).
//
// The motor's safety net (playerMotor.ts) catches the stuck states by itself (buried in a solid,
// wedged in a crease, out of the play area, fallen through the ground, a NaN) and calls back
// here for the designed respawn when there is no open ground nearby. The button is the escape
// for whatever the net misses: the first press moves the hero to the nearest open ground, a second
// press within a few seconds (or nothing open nearby) goes to the respawn point.

import { G } from '../core/g';
import { findOpenGround, isOpenGround, reachFrom, type Spot } from '../core/openGround';
import { PLAYER_START } from '../world/zone';

export type Placed = Spot & { yaw: number };

/** Seconds within which a second Unstuck press goes straight to the respawn point. */
export const UNSTUCK_REPEAT_S = 8;

/** The gate where a new game starts, as open ground in the current world. */
export function startSpot(): Placed {
  const { x, z, yaw } = PLAYER_START;
  const th = G.terrain ? G.terrain.heightAt(x, z) : 0;
  const s = G.physics ? findOpenGround(x, th, z, 20) : null;
  return s ? { ...s, yaw } : { x, y: th, z, yaw };
}

/**
 * The designed respawn, resolved to open ground in the current world: the Undercroft checkpoint
 * while inside it, else the rest point (the last campfire / bed, the town once reached), else the gate.
 */
export function respawnSpot(): Placed {
  const d = G.dungeon;
  if (d?.inside && d.checkpoint) {
    const c = d.checkpoint;
    const s = findOpenGround(c.x, c.y, c.z, 6);
    if (s) return { ...s, yaw: c.yaw ?? 0 };
  }
  const p = G.player;
  const rp = p?.respawnPoint;
  if (rp && G.terrain && Number.isFinite(rp.x + rp.z)) {
    const s = findOpenGround(rp.x, G.terrain.heightAt(rp.x, rp.z), rp.z, 10);
    if (s) return { ...s, yaw: p.respawnYaw ?? 0 };
  }
  return startSpot();
}

let lastPress = -Infinity;

export type UnstuckResult = 'moved' | 'respawned' | 'busy';

/** The Unstuck button. `now`: seconds (unscaled game time by default). */
export function unstuck(now: number = G.time?.real ?? 0): UnstuckResult {
  const m = G.motor;
  if (!m) return 'busy';
  // Dead: the death screen's Rise does this. Riding / a scripted shot / mid-grapple: not ours to move.
  if (m.state === 'dead' || m.state === 'external' || m.state === 'grapple') return 'busy';
  const again = now - lastPress < UNSTUCK_REPEAT_S;
  lastPress = now;
  if (!again) {
    const p = m.pos;
    // Standing on open ground and still pressing it: step at least a body-width away.
    const open = isOpenGround(p.x, p.y, p.z);
    // Only ground the hero can get to from here: never through a wall, a gate or a shell.
    const s = findOpenGround(p.x, p.y, p.z, 10, open ? 1.5 : 0, reachFrom(p));
    if (s) {
      m.teleport(s.x, s.y, s.z);
      return 'moved';
    }
  }
  const r = respawnSpot();
  m.teleport(r.x, r.y, r.z, r.yaw);
  (G.cam as any)?.snap?.(r.yaw, -0.06);
  return 'respawned';
}

/** Tests: forget the last press. */
export function resetUnstuck(): void {
  lastPress = -Infinity;
}
