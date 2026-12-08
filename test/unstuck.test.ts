// The runtime unstuck facility: the motor's safety net (src/entities/playerMotor.ts) and the
// player's Unstuck button (src/entities/unstuck.ts), driven headlessly on the real world.
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { buildWorld } from './world';
import { G } from '../src/core/g';
import { groundNear, isOpenGround } from '../src/core/openGround';
import { PlayerMotor } from '../src/entities/playerMotor';
import { resetUnstuck, unstuck, UNSTUCK_REPEAT_S } from '../src/entities/unstuck';
import { PLAY_HALF, PLAYER_START } from '../src/world/zone';

const X = 20, Z = 196;
let y0 = 0;
let motor: PlayerMotor;
const stick = { x: 0, y: 0 };
const extra: any[] = [];

function fakeInput() {
  return {
    move: stick,
    pressed: () => false, held: () => false, holdTime: () => 0,
  };
}

/** Run the motor for `s` seconds at 60 fps (the frame order game.ts uses: motor, then a world step). */
function run(s: number) {
  for (let i = 0; i < Math.round(s * 60); i++) {
    motor.update(1 / 60, 0);
    G.physics.step();
  }
}

function addBox(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, rotZ = 0) {
  const R = G.RAPIER;
  const desc = R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz)
    .setRotation({ x: 0, y: 0, z: Math.sin(rotZ / 2), w: Math.cos(rotZ / 2) });
  const c = G.physics.createCollider(desc);
  extra.push(c);
  G.physics.step();
  return c;
}

const atOpen = () => isOpenGround(motor.pos.x, motor.pos.y, motor.pos.z);

beforeAll(async () => {
  await buildWorld();
  G.input = fakeInput() as any;
  motor = new PlayerMotor();
  G.motor = motor;
  y0 = groundNear(X, Z, G.terrain.heightAt(X, Z))!;
}, 120_000);

beforeEach(() => {
  stick.x = stick.y = 0;
  resetUnstuck();
  motor.teleport(X, y0 + 0.02, Z, 0);
  run(0.3);
  motor.rescues = 0;
  motor.lastRescue = null;
});
afterEach(() => {
  for (const c of extra.splice(0)) G.physics.removeCollider(c, false);
  G.physics.step();
});

describe('the safety net', () => {
  test('standing on open ground, nothing happens; the last safe spot is that ground', () => {
    run(1);
    expect(motor.rescues).toBe(0);
    expect(motor.state).toBe('ground');
    expect(isOpenGround(motor.lastSafe.x, motor.lastSafe.y, motor.lastSafe.z)).toBe(true);
  });

  test.each([['standing still', 0], ['pushing the stick', -1]])('buried (%s): a body inside a solid ends on open ground', (_n, push) => {
    const sx = X + 15;
    const sy = groundNear(sx, Z, G.terrain.heightAt(sx, Z))!;
    addBox(sx, sy + 1.2, Z, 4, 2, 4);
    // A teleport goes through open ground: it never leaves the hero in the box.
    motor.teleport(sx, sy, Z);
    expect(atOpen()).toBe(true);
    expect(Math.hypot(motor.pos.x - sx, motor.pos.z - Z)).toBeGreaterThan(3.5);
    // A solid grown round the hero (placed as is): that spot never becomes the safe spot.
    motor.placeUnchecked(sx, sy, Z);
    stick.y = push;
    run(1.5);
    if (push === 0) {
      expect(motor.rescues).toBe(1);
      expect(motor.lastRescue).toBe('buried');
    }
    // Pushing, the controller may also walk it out of the box by itself; either way it ends free.
    expect(atOpen()).toBe(true);
    expect(Math.hypot(motor.pos.x - sx, motor.pos.z - Z)).toBeLessThan(10);
    expect(motor.safeOk).toBe(true);
    expect(isOpenGround(motor.lastSafe.x, motor.lastSafe.y, motor.lastSafe.z)).toBe(true);
  });

  test('wedged in a V-notch the stick cannot climb out of', () => {
    // Two rock slabs at 62 degrees (steeper than the 50 degree walk limit) meeting in a V, high
    // enough that the hero hangs in the crease and never reaches the sand.
    const cx = X - 12, cz = Z;
    const gy = groundNear(cx, cz, G.terrain.heightAt(cx, cz))!;
    const a = (62 * Math.PI) / 180;
    const base = gy + 3;
    addBox(cx - Math.cos(a) * 2, base + Math.sin(a) * 2, cz, 2.2, 0.3, 3, -a);
    addBox(cx + Math.cos(a) * 2, base + Math.sin(a) * 2, cz, 2.2, 0.3, 3, a);
    motor.teleport(cx, base + 2.5, cz);
    stick.x = 1; // pushing into the right slab
    run(3);
    expect(motor.rescues).toBeGreaterThanOrEqual(1);
    expect(motor.lastRescue).toBe('wedged');
    expect(atOpen()).toBe(true);
  });

  test('out of the play area: back to the last safe spot', () => {
    run(0.5);
    const safe = motor.lastSafe.clone();
    motor.placeUnchecked(PLAY_HALF + 30, 0, Z);
    run(0.1);
    expect(motor.lastRescue).toBe('bounds');
    expect(Math.hypot(motor.pos.x - safe.x, motor.pos.z - safe.z)).toBeLessThan(0.5);
    expect(atOpen()).toBe(true);
  });

  test('fallen through the ground: back to the last safe spot', () => {
    run(0.5);
    const safe = motor.lastSafe.clone();
    motor.placeUnchecked(X + 30, G.terrain.heightAt(X + 30, Z) - 8, Z);
    run(1.5);
    expect(motor.lastRescue).toBe('fell');
    expect(Math.hypot(motor.pos.x - safe.x, motor.pos.z - safe.z)).toBeLessThan(0.5);
    expect(atOpen()).toBe(true);
  });

  test('below the kill floor', () => {
    motor.placeUnchecked(X, -300, Z);
    run(0.1);
    expect(motor.lastRescue).toBe('fell');
    expect(atOpen()).toBe(true);
  });

  test('a NaN position goes to the designed respawn', () => {
    motor.vel.x = NaN;
    stick.y = -1;
    run(0.1);
    expect(motor.lastRescue).toBe('nan');
    expect(Number.isFinite(motor.pos.x + motor.pos.y + motor.pos.z)).toBe(true);
    expect(Math.hypot(motor.pos.x - PLAYER_START.x, motor.pos.z - PLAYER_START.z)).toBeLessThan(1);
  });
});

describe('the Unstuck button', () => {
  test('first press: nearest open ground; again within a few seconds: the respawn', () => {
    const sx = X + 15;
    const sy = groundNear(sx, Z, G.terrain.heightAt(sx, Z))!;
    addBox(sx, sy + 1.2, Z, 4, 2, 4);
    motor.placeUnchecked(sx, sy, Z);
    expect(unstuck(100)).toBe('moved');
    expect(atOpen()).toBe(true);
    const d = Math.hypot(motor.pos.x - sx, motor.pos.z - Z);
    expect(d).toBeGreaterThan(1.5);
    expect(d).toBeLessThan(10);
    expect(unstuck(100 + UNSTUCK_REPEAT_S / 2)).toBe('respawned');
    expect(Math.hypot(motor.pos.x - PLAYER_START.x, motor.pos.z - PLAYER_START.z)).toBeLessThan(1);
    expect(atOpen()).toBe(true);
  });

  test('pressed on open ground it still moves the hero a step', () => {
    expect(unstuck(200)).toBe('moved');
    const d = Math.hypot(motor.pos.x - X, motor.pos.z - Z);
    expect(d).toBeGreaterThanOrEqual(1.4);
    expect(atOpen()).toBe(true);
  });

  test('not while riding or dead', () => {
    motor.setExternal(true);
    expect(unstuck(300)).toBe('busy');
    motor.setExternal(false);
    motor.setDead(true);
    expect(unstuck(310)).toBe('busy');
    motor.setDead(false);
  });
});
