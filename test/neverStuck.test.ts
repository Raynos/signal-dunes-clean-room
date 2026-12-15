// Never stuck (docs/SAVES.md; Jake, 2026-12-08: "we should never be stuck in the terrain. It should
// be an unstuck facility ... find a permanent fix"). The holes an adversarial review of the first fix
// found, each held here on the world the game builds (test/world.ts):
//  - the safety net probed with a capsule, which never hits the heightfield, and saw no mesh inside:
//    feet 0.4-0.5 m under the sand got no rescue; it now uses balls, the land's own height and the
//    inside test;
//  - a closed mesh is seen from inside; an open one (no bottom, single-sided walls) never is;
//  - the no-progress watch frees a trap no geometric test sees, and never moves a hero who pushes
//    into a wall, a corner or jumps at one;
//  - a rescue never crosses a wall; lastSafe is never a trap;
//  - every teleport, the camel's step-off and a death at Kesh's fire go through open ground, and
//    every designed spot is open ground at the very height the hero is put.
import * as THREE from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { buildWorld } from './world';
import { G } from '../src/core/g';
import { NO_PROGRESS } from '../src/core/unstuck';
import { GROUP, groups } from '../src/core/physics';
import {
  FEET_R, FEET_UP, groundNear, isOpenGround, landAt, meshAround, spotProblem, UNDER_LAND,
} from '../src/core/openGround';
import { PlayerMotor } from '../src/entities/playerMotor';
import { resetUnstuck, respawnSpot, startSpot, unstuck } from '../src/entities/unstuck';
import { Player } from '../src/entities/player';
import { Camels, stepOffSpot } from '../src/mounts/camels';
import { Discovery } from '../src/worldlogic/discovery';
import { Interactables } from '../src/worldlogic/interact';
import { Story } from '../src/quests/story';
import { Journey } from '../src/quests/journey';
import { Events } from '../src/core/events';
import { endingBody, creditsBody } from '../src/ui/presentation';
import { PULPIT_HOIST } from '../src/world/pulpitHoist';
import { CAMEL_HERDS, CAMP_CAMELS, PEN, ROAD_CAMPS } from '../src/mounts/data';
import { UNDERCROFT_LAYOUT } from '../src/dungeon/layout';
import { ERG_REST, REST_SITES } from '../src/worldlogic/sites';

const X = 20, Z = 196;
let y0 = 0;
let motor: PlayerMotor;
const stick = { x: 0, y: 0 };
let jumpNow = false, dashNow = false;
const extra: any[] = [];

/** Run the motor for `s` seconds at 60 fps (motor, then a world step, as game.ts does). */
function run(s: number, each?: (i: number) => void) {
  for (let i = 0; i < Math.round(s * 60); i++) {
    each?.(i);
    motor.update(1 / 60, 0);
    G.physics.step();
    jumpNow = dashNow = false;
  }
}
function addBox(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, rotY = 0) {
  const R = G.RAPIER;
  const c = G.physics.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz)
    .setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) }));
  extra.push(c);
  G.physics.step();
  return c;
}
function addMesh(geo: THREE.BufferGeometry, x: number, y: number, z: number) {
  const g = geo.index ? geo : geo;
  const p = g.getAttribute('position');
  const pos = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { pos[i * 3] = p.getX(i) + x; pos[i * 3 + 1] = p.getY(i) + y; pos[i * 3 + 2] = p.getZ(i) + z; }
  const idx = g.index ? new Uint32Array(g.index.array) : new Uint32Array(p.count).map((_, i) => i);
  const c = G.physics.createCollider(G.RAPIER.ColliderDesc.trimesh(pos, idx));
  extra.push(c);
  G.physics.step();
  return c;
}
/** A box's faces as a mesh, leaving out the faces named (an open bottom, an open top). */
function openBox(w: number, h: number, d: number, leave: ('top' | 'bottom')[]) {
  const geo = new THREE.BoxGeometry(w, h, d);
  // BoxGeometry groups: +x, -x, +y (top), -y (bottom), +z, -z; 6 indices per face.
  const keep: number[] = [];
  const idx = geo.index!.array;
  for (let f = 0; f < 6; f++) {
    if ((f === 2 && leave.includes('top')) || (f === 3 && leave.includes('bottom'))) continue;
    for (let k = 0; k < 6; k++) keep.push(idx[f * 6 + k]);
  }
  geo.setIndex(keep);
  return geo;
}
const ground = (x: number, z: number) => groundNear(x, z, G.terrain.heightAt(x, z))!;
const atOpen = () => isOpenGround(motor.pos.x, motor.pos.y, motor.pos.z);

beforeAll(async () => {
  await buildWorld();
  G.input = { move: stick, pressed: (k: string) => (k === 'jump' && jumpNow) || (k === 'dash' && dashNow), held: () => false, holdTime: () => 0 } as any;
  motor = new PlayerMotor();
  G.motor = motor;
  y0 = ground(X, Z);
}, 120_000);

beforeEach(() => {
  stick.x = stick.y = 0;
  jumpNow = dashNow = false;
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

describe('the heightfield: balls and the land\'s own height, never a capsule', () => {
  test('Rapier 0.21: a capsule half sunk in the heightfield touches nothing; a ball does', () => {
    const R = G.RAPIER, W = G.physics, ID = { x: 0, y: 0, z: 0, w: 1 };
    const q = groups(0xffff, GROUP.TERRAIN), x = X + 40;
    const th = landAt(x, Z);
    const cap = W.intersectionWithShape({ x, y: th + 0.2, z: Z }, ID, new R.Capsule(0.51, 0.38), undefined, q);
    const ball = W.intersectionWithShape({ x, y: th + 0.1, z: Z }, ID, new R.Ball(0.3), undefined, q);
    // (if this ever changes, the capsule may come back; the ball and height tests stay correct)
    expect(cap).toBeNull();
    expect(ball).not.toBeNull();
  });

  // The review's spots: feet sunk 0.4-0.5 m got no rescue (verdict, sd4).
  test.each([[-90, 98, 0.4], [-90, 98, 0.5], [90, -58, 0.4], [90, -58, 0.5], [-60, 72, 0.4]])(
    'feet sunk under the sand at (%s, %s) by %s m: freed within a second, stick or not', (x, z, d) => {
      const th = landAt(x, z);
      expect(spotProblem(x, th - d, z)).toBe('buried');
      for (const push of [0, -1]) {
        motor.placeUnchecked(x, th - d, z);
        motor.rescues = 0;
        stick.y = push;
        run(1);
        // Out: rescued, or risen by the controller; never left under the sand.
        expect(motor.pos.y).toBeGreaterThan(landAt(motor.pos.x, motor.pos.z) - UNDER_LAND);
        expect(['buried', 'solid']).not.toContain(spotProblem(motor.pos.x, motor.pos.y, motor.pos.z));
      }
    });

  test('under the land is judged by the collider itself (bilinear heightAt is off by up to 0.22 m)', () => {
    // A hero standing on the sand anywhere in the zone is never under the land.
    let n = 0;
    for (let x = -200; x <= 200; x += 37) for (let z = -200; z <= 200; z += 41) {
      const g = landAt(x, z);
      expect(spotProblem(x, g + 0.01, z)).not.toBe('buried');
      n++;
    }
    expect(n).toBeGreaterThan(100);
  });
});

describe('meshes: a closed one is seen from inside, an open one never', () => {
  test('a hollow boulder (closed trimesh): not open ground; a body in it is freed outside it', () => {
    const sx = X + 15, gy = ground(sx, Z);
    addMesh(new THREE.IcosahedronGeometry(3, 1), sx, gy + 1, Z);
    expect(meshAround(sx, gy + 0.9, Z)).not.toBeNull();
    expect(spotProblem(sx, gy, Z)).toBe('solid');
    motor.placeUnchecked(sx, gy, Z);
    run(1.5);
    expect(motor.rescues).toBeGreaterThanOrEqual(1);
    expect(motor.lastRescue).toBe('buried');
    expect(atOpen()).toBe(true);
    expect(meshAround(motor.pos.x, motor.pos.y + 0.9, motor.pos.z)).toBeNull();
  });

  test('a roofless room of single-sided walls, and a rock with no bottom: never read as inside', () => {
    const sx = X + 15, gy = ground(sx, Z);
    // An open-topped room 6 x 6, 3 m walls: the hero walks round in it, nothing fires.
    addMesh(openBox(6, 3, 6, ['top', 'bottom']), sx, gy + 1.5, Z);
    expect(meshAround(sx, gy + 0.9, Z)).toBeNull();
    expect(spotProblem(sx, gy + 0.02, Z)).toBeNull();
    motor.teleport(sx, gy + 0.02, Z);
    expect(Math.hypot(motor.pos.x - sx, motor.pos.z - Z)).toBeLessThan(0.01);
    for (const [mx, my] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { stick.x = mx; stick.y = my; run(1.5); }
    stick.x = stick.y = 0;
    run(1);
    expect(motor.rescues).toBe(0);
    // Its bottomless twin, a rock sat in the sand: outside it, open ground; its faces count for nothing.
    const rx = X - 15, rg = ground(rx, Z);
    addMesh(openBox(3, 3, 3, ['bottom']), rx, rg + 1.3, Z);
    expect(meshAround(rx + 2.5, rg + 0.9, Z)).toBeNull();
    expect(meshAround(rx, rg + 0.9, Z)).toBeNull();
  });
});

describe('the no-progress watch', () => {
  /** A cage of posts no geometric test sees as a solid round the hero: gaps too narrow to pass. */
  function cage(cx: number, cz: number, gy: number) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      addBox(cx + Math.cos(a) * 0.62, gy + 3, cz + Math.sin(a) * 0.62, 0.08, 3, 0.08);
    }
  }

  test('a trap the open-ground check cannot see: freed when the stick swings back, never kept as safe', () => {
    const sx = X + 15, gy = ground(sx, Z);
    cage(sx, Z, gy);
    expect(spotProblem(sx, gy + 0.02, Z)).toBeNull(); // the posts are clear of the body
    motor.placeUnchecked(sx, gy + 0.02, Z);
    run(0.3);
    stick.x = 1; run(1);
    expect(motor.rescues).toBe(0); // one dead push is a wall, not a trap
    stick.x = -1; run(1.5);
    expect(motor.rescues).toBe(1);
    expect(motor.lastRescue).toBe('trapped');
    expect(Math.hypot(motor.pos.x - sx, motor.pos.z - Z)).toBeGreaterThan(0.8);
    expect(atOpen()).toBe(true);
    // The cage was never the safe spot.
    if (motor.safeOk) expect(Math.hypot(motor.lastSafe.x - sx, motor.lastSafe.z - Z)).toBeGreaterThan(0.8);
  });

  test('a lid over the same cage, jumped at: freed by the opposite dead pushes, not by the dead jump', () => {
    const sx = X + 15, gy = ground(sx, Z);
    cage(sx, Z, gy);
    addBox(sx, gy + 1.9, Z, 1, 0.05, 1); // a lid just over the head: a jump rises 2 cm
    motor.placeUnchecked(sx, gy + 0.02, Z);
    run(0.3);
    stick.x = 1;
    run(2.5, (i) => { if (i % 30 === 0) jumpNow = true; });
    expect(motor.rescues).toBe(0); // dead jumps one way: a wall, not a trap
    stick.x = -1;
    run(1.5, (i) => { if (i % 30 === 0) jumpNow = true; });
    expect(motor.rescues).toBeGreaterThanOrEqual(1);
    expect(Math.hypot(motor.pos.x - sx, motor.pos.z - Z)).toBeGreaterThan(0.8);
  });

  // Break-it round three (lane C): a hero who is not stuck was teleported. The stick is in world
  // space here (stick.y is -z at camera yaw 0). Each pushes 6 s into real rock: no rescue, and he
  // still walks away.
  const S = Math.SQRT1_2;
  const lean = (d: number, x: number, z: number) => {
    const a = (d * Math.PI) / 180;
    return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)] as const;
  };
  test.each([
    ['dodge, then jump in the dodge (refused)', -104.97, 10.74, -214.52, -S, -S, true],
    ['dodge, then jump in the dodge (refused)', -98.18, -5.77, -182.28, 0, -1, true],
    ['dodge, then jump in the dodge (refused)', -22.15, -12.96, 1.54, 0.9239, -0.3827, true],
    ['one jump at a leaning rock, 20 degrees off', 45.06, -11.8, -74.05, ...lean(20, -S, -S), false],
  ] as const)('%s at (%s, %s, %s): never moved, and he walks away', (_n, x, y, z, dx, dz, dodge) => {
    motor.teleport(x, y, z, 0);
    run(0.5);
    motor.rescues = 0;
    const at = motor.pos.clone();
    stick.x = dx; stick.y = -dz;
    run(6, (i) => {
      if (dodge && i === 18) dashNow = true;
      if (i === (dodge ? 22 : 18)) jumpNow = true;
    });
    expect(motor.rescues).toBe(0);
    expect(Math.hypot(motor.pos.x - at.x, motor.pos.z - at.z)).toBeLessThan(0.5);
    stick.x = -dx; stick.y = dz;
    run(1);
    expect(motor.rescues).toBe(0);
    expect(Math.hypot(motor.pos.x - at.x, motor.pos.z - at.z)).toBeGreaterThan(3);
  });

  test('10 s pushing into a wall never moves the hero', () => {
    addBox(X, y0 + 2, Z + 1.5, 4, 2, 0.3);
    stick.y = -1; // the stick up, the camera looking down -z... and the motor's +z: into the wall
    run(10);
    expect(motor.rescues).toBe(0);
    expect(Math.hypot(motor.pos.x - X, motor.pos.z - Z)).toBeLessThan(1.5);
  });

  test('a corner, pushed into both ways and along each wall, and jumped at: never moved', () => {
    // (stick x -1 is -x, stick y -1 is +z for the motor at camera yaw 0)
    addBox(X, y0 + 2, Z + 1.2, 3, 2, 0.3);
    addBox(X - 1.2, y0 + 2, Z, 0.3, 2, 3);
    const at = motor.pos.clone();
    for (const [mx, my, s] of [[-0.7, -0.7, 4], [0, -1, 3], [-1, 0, 3], [-0.7, -0.7, 3]] as const) {
      stick.x = mx; stick.y = my; run(s);
    }
    stick.x = -0.7; stick.y = -0.7;
    run(4, (i) => { if (i % 30 === 0) jumpNow = true; });
    expect(motor.rescues).toBe(0);
    expect(Math.hypot(motor.pos.x - at.x, motor.pos.z - at.z)).toBeLessThan(2);
  });

  test('the watch\'s numbers are the brief\'s: 1.5 s, 5 cm', () => {
    expect(NO_PROGRESS.hold).toBe(1.5);
    expect(NO_PROGRESS.move).toBe(0.05);
  });
});

describe('feet sunk in a prop', () => {
  test.each([0.15, 0.3, 0.45])('feet %s m into a slab: not open ground, freed standing still', (d) => {
    const sx = X + 15, gy = ground(sx, Z);
    addBox(sx, gy + 0.5, Z, 3, 0.5, 3); // a slab 1 m tall, its top at gy + 1
    const top = gy + 1;
    expect(spotProblem(sx, top - d, Z)).toBe('solid');
    motor.placeUnchecked(sx, top - d, Z);
    run(2);
    expect(atOpen()).toBe(true);
    expect(Math.abs(motor.pos.y - top) < 0.1 || Math.hypot(motor.pos.x - sx, motor.pos.z - Z) > 3).toBe(true);
  });

  test('the feet ball sits inside the capsule: on flat ground it touches nothing', () => {
    expect(FEET_UP - FEET_R).toBeGreaterThan(0.05);
    expect(FEET_R).toBeLessThan(0.38);
  });
});

describe('rescues reach: never over a wall', () => {
  /** A yard: four walls 8 m tall round a 6 x 6 square, filled by a block 4 m tall (too tall to climb). */
  function yard(cx: number, cz: number, gy: number) {
    addBox(cx, gy + 4, cz - 3.3, 3.6, 4, 0.3);
    addBox(cx, gy + 4, cz + 3.3, 3.6, 4, 0.3);
    addBox(cx - 3.3, gy + 4, cz, 0.3, 4, 3.6);
    addBox(cx + 3.3, gy + 4, cz, 0.3, 4, 3.6);
    addBox(cx, gy + 2, cz, 2.95, 2, 2.95);
  }

  test('buried in a walled yard: back to the last safe spot, not over the wall', () => {
    const sx = X + 15, gy = ground(sx, Z);
    yard(sx, Z, gy);
    stick.x = 1; run(0.6); stick.x = 0; run(0.4); // walk a little so a safe spot is kept
    const safe = motor.safeSpot!;
    expect(safe).not.toBeNull();
    motor.placeUnchecked(sx, gy + 0.02, Z);
    run(1.5);
    expect(motor.rescues).toBeGreaterThanOrEqual(1);
    expect(Math.hypot(motor.pos.x - sx, motor.pos.z - Z)).toBeGreaterThan(8);
    expect(atOpen()).toBe(true);
  });

  test('the Unstuck button from there: never over the wall either', () => {
    const sx = X + 15, gy = ground(sx, Z);
    yard(sx, Z, gy);
    motor.placeUnchecked(sx, gy + 0.02, Z);
    const r = unstuck(500);
    expect(r).toBe('respawned');
    expect(Math.hypot(motor.pos.x - sx, motor.pos.z - Z)).toBeGreaterThan(8);
    expect(atOpen()).toBe(true);
  });
});

describe('every teleport goes through open ground', () => {
  test('a teleport into a solid lands on open ground beside it; the last safe spot is the new spot', () => {
    const sx = X + 15, gy = ground(sx, Z);
    addBox(sx, gy + 1.2, Z, 2, 2, 2);
    motor.teleport(sx, gy, Z);
    expect(atOpen()).toBe(true);
    expect(motor.safeOk).toBe(true);
    expect(Math.hypot(motor.lastSafe.x - motor.pos.x, motor.lastSafe.z - motor.pos.z)).toBeLessThan(0.01);
    run(1);
    expect(motor.rescues).toBe(0);
  });

  test('every designed spot is open ground at the very height the hero is put, and he stands there', () => {
    const spots: { what: string; x: number; y: number; z: number }[] = [];
    const s0 = startSpot();
    spots.push({ what: 'the gate', ...s0 });
    // Rest sites: the respawn as Player.respawn resolves it (respawnSpot) from the site's point.
    const fake = { respawnPoint: new THREE.Vector3(), respawnYaw: 0 };
    const saved = G.player;
    (G as any).player = fake;
    try {
      for (const r of REST_SITES) {
        fake.respawnPoint.set(r.x, 0, r.z);
        const s = respawnSpot();
        spots.push({ what: r.id, x: s.x, y: s.y, z: s.z });
      }
    } finally { (G as any).player = saved; }
    // The Undercroft: its checkpoints and entry, at the +0.1 the dungeon teleports them to.
    for (const room of UNDERCROFT_LAYOUT.rooms) {
      const c = room.checkpoint;
      if (c) spots.push({ what: `checkpoint ${room.id}`, x: c.x, y: c.y + 0.1, z: c.z });
    }
    const e = UNDERCROFT_LAYOUT.points.entry;
    spots.push({ what: 'undercroft entry', x: e.x, y: e.y + 0.1, z: e.z });
    const bad: string[] = [];
    for (const s of spots) {
      const p = spotProblem(s.x, s.y, s.z);
      if (p) { bad.push(`${s.what}: ${p}`); continue; }
      motor.teleport(s.x, s.y, s.z);
      // (the feet are written onto the ground under them: a centimetre or two)
      if (Math.hypot(motor.pos.x - s.x, motor.pos.z - s.z) > 0.01 || Math.abs(motor.pos.y - s.y) > 0.05) { bad.push(`${s.what}: moved by the teleport`); continue; }
      motor.rescues = 0;
      run(1);
      if (motor.rescues) bad.push(`${s.what}: rescued (${motor.lastRescue})`);
      if (!motor.grounded) bad.push(`${s.what}: not standing`);
    }
    expect(bad).toEqual([]);
    expect(spots.length).toBeGreaterThan(15);
  });

  test('a death at Kesh\'s fire respawns at the fire, not 52 m up on the rock', () => {
    const p = new Player();
    const saved = G.player;
    (G as any).player = p;
    try {
      const kesh = REST_SITES.find((r) => r.id === 'rest_kesh')!;
      for (const [dx, dz] of [[0, 0], [1.3, 0], [0, 1.3], [-1.3, -1.3]]) {
        const x = kesh.x + dx, z = kesh.z + dz;
        const stand = groundNear(x, z, G.terrain.heightAt(x, z))!;
        if (spotProblem(x, stand, z)) continue;
        p.setRespawn(x, z, 0);
        motor.setDead(true);
        p.respawn();
        expect(motor.pos.y - stand).toBeLessThan(1);
        expect(Math.hypot(motor.pos.x - x, motor.pos.z - z)).toBeLessThan(10);
        expect(atOpen()).toBe(true);
      }
    } finally { (G as any).player = saved; }
  });
});

describe('camels: mount, ride and step off', () => {
  test('step-off from every camel\'s home, every way she faces: open ground, reachable, at the height put', () => {
    const homes: [number, number][] = [
      ...PEN.slots.map(([x, z]) => [x, z] as [number, number]),
      ...CAMEL_HERDS.map((h) => [h.x, h.z] as [number, number]),
      ...ROAD_CAMPS.map((c) => [c.x + 3, c.z + 2] as [number, number]),
      ...CAMP_CAMELS.map((c) => [c.x, c.z] as [number, number]),
    ];
    const bad: string[] = [];
    const cam = { pos: new THREE.Vector3(), yaw: 0 };
    for (const [x, z] of homes) for (let k = 0; k < 8; k++) {
      cam.pos.set(x, G.terrain.heightAt(x, z), z);
      cam.yaw = (k / 8) * Math.PI * 2;
      const s = stepOffSpot(cam);
      if (!s) { bad.push(`(${x},${z}) none`); continue; }
      const p = spotProblem(s.x, s.y, s.z);
      if (p) bad.push(`(${x},${z}) yaw ${k}: ${p}`);
    }
    expect(bad).toEqual([]);
  });

  test('a camel against a rock: the rider steps off on open ground, never into the rock', () => {
    const sx = X + 15, gy = ground(sx, Z);
    // A rock filling both of her sides (her left and right at 1.5 m), with room ahead and behind.
    addBox(sx, gy + 2, Z, 4, 2, 0.4, 0); // a wall across z = Z: her left/right if she faces +-x
    const cam = { pos: new THREE.Vector3(sx, gy, Z + 1.5), yaw: Math.PI / 2 };
    const s = stepOffSpot(cam)!;
    expect(s).not.toBeNull();
    expect(spotProblem(s.x, s.y, s.z)).toBeNull();
    expect(s.z).toBeGreaterThan(Z + 0.4); // her side of the wall
  });

  test('the Dry Run restart settles Patience and rider on clear ground, facing Dry Sister', () => {
    const camels = new Camels();
    try {
      const c = camels.owned!;
      c.placeAt(X, Z);
      motor.teleport(X, y0 + 0.02, Z);
      c.stamina = 0;
      c.exhausted = true;
      c.speed = 12;
      const count: number[] = [];
      const off = G.events.on('mount:on', () => count.push(motor.pos.x));
      try {
        for (let tries = 1; tries <= 2; tries++) {
          expect(camels.restartRace()).toBe(true);
          expect(count.length).toBe(tries);
          expect(count.at(-1)).toBeCloseTo(motor.pos.x);
          expect(spotProblem(c.pos.x, c.pos.y, c.pos.z)).toBeNull();
          expect(Math.hypot(c.pos.x - PEN.x, c.pos.z - PEN.z)).toBeLessThan(6);
          expect(Math.sin(c.yaw)).toBeGreaterThan(0.8);
          expect(camels.phase).toBe('riding');
          expect(c.saddlePoint(new THREE.Vector3()).distanceTo(motor.pos)).toBeLessThan(0.001);
          expect(c.stamina).toBe(1);
          expect(motor.vel.length()).toBe(0);
        }
      } finally { off(); }
    } finally { camels.dismount('none'); camels.dispose(); }
  });

  test('mount, ride and step off a real camel by a wall: the rider lands on open ground', () => {
    const camels = new Camels();
    try {
      const c = camels.list.find((k) => k.role === 'owned')!;
      expect(c).toBeTruthy();
      const sx = X + 15, gy = ground(sx, Z);
      c.placeAt(sx, Z + 1.0, Math.PI / 2);
      addBox(sx, gy + 2, Z - 0.5, 4, 2, 0.4);
      motor.teleport(sx + 2, gy + 0.02, Z + 1.0);
      expect(camels.startMount(c)).toBe(true);
      for (let i = 0; i < 60; i++) { camels.update(1 / 60); motor.update(1 / 60, 0); G.physics.step(); }
      expect(camels.riding).toBe(true);
      expect(motor.state).toBe('external');
      camels.dismount('step');
      expect(motor.state).not.toBe('external');
      expect(atOpen()).toBe(true);
      run(1);
      expect(motor.rescues).toBe(0);
      // A leap off with the saddle in a rock: the rider is never left in it.
      motor.teleport(sx + 2, gy + 0.02, Z + 1.0);
      expect(camels.startMount(c)).toBe(true);
      for (let i = 0; i < 60; i++) { camels.update(1 / 60); motor.update(1 / 60, 0); G.physics.step(); }
      const sp = new THREE.Vector3();
      c.saddlePoint(sp);
      addBox(sp.x, sp.y, sp.z, 1, 1, 1);
      camels.dismount('leap');
      expect(spotProblem(motor.pos.x, motor.pos.y, motor.pos.z)).not.toBe('solid');
    } finally { camels.dispose(); }
  });
});

describe('Continue from a known stop', () => {
  test('arrival at town and every actual bed and fire return to open ground, including after a temporary retry', () => {
    const player = new Player(), h = player.restSave();
    G.events.emit('world:discover', { poi: 'lastwater', name: 'Lastwater', kind: 'town', xp: 0 });
    const town = h.save();
    expect(town).toEqual({ stop: 'lastwater', town: true });
    h.reset!();
    h.load(town, { sameWorld: true });
    expect(atOpen()).toBe(true);
    expect(motor.pos.x).toBeCloseTo(-8, 1);
    expect(motor.pos.z).toBeCloseTo(14, 1);
    const previous = G.worldState;
    G.worldState = { ergRestReached: true };
    for (const site of REST_SITES.filter(site => site.kind === 'bed' || site.kind === 'campfire')) {
      G.events.emit('world:interact', { id: site.id, kind: site.kind });
      player.setRespawn(138, -178, 1);
      const data = h.save();
      expect(data).toEqual({ stop: site.id, town: true });
      h.reset!();
      motor.teleport(X, y0 + 0.02, Z);
      h.load(data, { sameWorld: true });
      const distance = Math.hypot(motor.pos.x - site.x, motor.pos.z - site.z);
      expect(distance, site.id).toBeLessThanOrEqual(6.01);
      if (site.kind === 'campfire') expect(distance).toBeGreaterThan(1.45);
      if (site.id === 'rest_lastwater') {
        expect(distance).toBeGreaterThan(2);
        expect(distance).toBeLessThanOrEqual(site.r!);
        expect(Math.cos(player.respawnYaw)).toBeLessThan(-.8);
      }
      expect(atOpen(), site.id).toBe(true);
      expect(player.respawnPoint.x).toBeCloseTo(motor.pos.x);
      run(0.5);
      expect(motor.grounded, site.id).toBe(true);
      expect(motor.rescues, site.id).toBe(0);
      G.events.emit('world:discover', { poi: 'lastwater', name: 'Lastwater', kind: 'town', xp: 0 });
      expect(h.save()).toEqual(data);
    }
    G.worldState = previous;
  });

  test('Imra replaces the windlass once, and a later camp survives the ledger and Continue', () => {
    const before = { events: G.events, story: G.story, journey: G.journey };
    G.events = new Events();
    G.story = new Story();
    try {
      const player = new Player(), h = player.restSave();
      const journey = G.journey = new Journey();
      G.events.emit('world:discover', { poi: 'lastwater', name: 'Lastwater', kind: 'town', xp: 0 });
      G.events.emit('world:interact', { id: PULPIT_HOIST.lowerStop, kind: 'rest' });
      expect(h.save()).toEqual({ stop: PULPIT_HOIST.lowerStop, town: true });
      motor.teleport(-11.5, ground(-11.5, 52.4), 52.4, 0);
      const finish = () => G.events.emit('quest:completed', { id: 'main_10_long_signal', title: 'The Long Signal', kind: 'main' });
      finish();
      expect(player.respawnPoint.x).toBe(-8);
      expect(h.save()).toEqual({ stop: 'lastwater', town: true });
      const ledger = journey.serialize();
      const resume = () => {
        const rest = h.save();
        h.reset!();
        motor.teleport(X, y0, Z);
        journey.deserialize(ledger);
        h.load(rest, { sameWorld: true });
        expect(atOpen()).toBe(true);
        expect(h.save()).toEqual(rest);
      };
      resume();
      expect(motor.pos.x).toBeCloseTo(-8, 1);
      expect(motor.pos.z).toBeCloseTo(14, 1);
      for (const html of [endingBody(), creditsBody(false)]) expect(html).toContain('Return to Lastwater');
      const camp = REST_SITES.find(site => site.id === 'rest_saltcutters')!;
      motor.teleport(camp.x, ground(camp.x, camp.z), camp.z);
      G.events.emit('world:interact', { id: camp.id, kind: camp.kind });
      finish();
      expect(h.save()).toEqual({ stop: camp.id, town: true });
      resume();
      expect(Math.hypot(motor.pos.x - camp.x, motor.pos.z - camp.z)).toBeLessThanOrEqual(6.01);
      for (const html of [endingBody(), creditsBody(true)]) expect(html).toContain('Resume journey');
      expect(journey.serialize()).toEqual(ledger);
    } finally { Object.assign(G, before); }
  });

  test('unknown stops, tampered coordinates and changed worlds leave the safe start in place', () => {
    const player = new Player(), h = player.restSave();
    const start = startSpot();
    motor.teleport(start.x, start.y, start.z);
    for (const [stop, sameWorld] of [['sleeper_crown', true], [ERG_REST.id, true], ['rest_kesh', false], [null, true]] as const) {
      h.load({ stop, town: true, x: 138, y: 70, z: -178 }, { sameWorld });
      expect(h.save()).toEqual({ stop: null, town: false });
      expect(motor.pos.x).toBeCloseTo(start.x);
      expect(motor.pos.z).toBeCloseTo(start.z);
    }
  });

  test('an earlier Roost save needs a reached summit and the current safe camp even across stamps', () => {
    const before = { story: G.story, discovery: G.discovery, interact: G.interact, quests: G.quests, actors: G.actors };
    const story = G.story = new Story();
    const discovery = G.discovery = new Discovery();
    const interact = G.interact = new Interactables();
    const def = REST_SITES.find(site => site.id === 'rest_roost')!;
    const fire = interact.add({ ...def, x: def.x - 0.7, radius: def.r! });
    const player = new Player(), h = player.restSave();
    const ctx = { sameWorld: false };
    const data = { stop: fire.id, town: true, x: 138, y: 70, z: -178 };
    const start = startSpot();
    const returnsToStart = () => {
      expect(h.save()).toEqual({ stop: null, town: false });
      expect(motor.pos.x).toBeCloseTo(start.x);
      expect(motor.pos.z).toBeCloseTo(start.z);
    };
    let stage = 'roost';
    G.quests = { currentStep: () => ({ id: stage }), isDone: () => false };
    try {
      discovery.found.add('kite_roost');
      discovery.found.add('lastwater');
      motor.teleport(start.x, start.y, start.z);
      h.load(data, ctx);
      returnsToStart();

      stage = 'marrow';
      expect(story.has('visited_rest:rest_roost')).toBe(false);
      h.load(data, ctx);
      expect(h.save()).toEqual({ stop: fire.id, town: true });
      expect(Math.hypot(motor.pos.x - fire.x, motor.pos.z - fire.z)).toBeLessThan(fire.radius);
      expect(motor.pos.y).toBeGreaterThan(31);
      run(.5);
      expect(motor.grounded && atOpen()).toBe(true);
      expect(motor.rescues).toBe(0);

      motor.teleport(start.x, start.y, start.z);
      G.actors = { list: [{ alive: true, faction: 'neutral', pos: { x: fire.x, y: fire.gy, z: fire.z }, radius: 4, height: 2 }] } as typeof G.actors;
      h.load(data, ctx);
      returnsToStart();
      G.actors = before.actors;
      const obstruction = addBox(fire.x, fire.gy + 1, fire.z, 3.1, 1.5, 3.1);
      h.load(data, ctx);
      returnsToStart();
      G.physics.removeCollider(obstruction, false);
      extra.splice(extra.indexOf(obstruction), 1);
      G.physics.step();

      interact.remove(fire.id);
      h.load(data, ctx);
      returnsToStart();
      h.load({ stop: { id: fire.id }, town: true }, ctx);
      returnsToStart();
    } finally {
      Object.assign(G, before);
    }
  });

  test('a road camp crosses stamps only after an actual rest there', () => {
    const before = { story: G.story, interact: G.interact };
    G.story = new Story();
    const interact = G.interact = new Interactables();
    const def = REST_SITES.find(site => site.id === 'rest_camp_salt')!;
    const fire = interact.add({ ...def, radius: def.r! });
    const player = new Player(), h = player.restSave();
    const ctx = { sameWorld: false };
    const rest = { stop: fire.id, town: false };
    try {
      h.load(rest, ctx);
      expect(h.save()).toEqual({ stop: null, town: false });
      const x = fire.x + 1.5, y = ground(x, fire.z);
      motor.teleport(x, y, fire.z, Math.PI / 2);
      expect(interact.useNearby(fire.id)).toBe(true);
      expect(h.save()).toEqual(rest);
      expect(G.story.get('visited_rest:rest_camp_salt')).toBe(true);
      h.load(rest, ctx);
      expect(h.save()).toEqual(rest);
      expect(atOpen()).toBe(true);
    } finally {
      Object.assign(G, before);
    }
  });
});
