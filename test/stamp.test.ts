// The world stamp (src/core/worldStamp.ts, docs/SAVES.md): derived from the built geometry, so it
// is the same for every build of this world and changes by itself when the world changes.
import { describe, expect, test, vi } from 'vitest';
import { freshWorld } from './world';

describe('world stamp', () => {
  test('two independent builds of the world give the same stamp', async () => {
    vi.resetModules();
    const a = await freshWorld();
    const sa = a.stamp();
    expect(sa).toMatch(/^[0-9a-f]{16}$/);
    vi.resetModules();
    const b = await freshWorld();
    expect(b.G).not.toBe(a.G);
    expect(b.stamp()).toBe(sa);
  }, 120_000);

  test('a static collider added, moved or removed changes it; the hero and actors do not', async () => {
    vi.resetModules();
    const { G, stamp } = await freshWorld();
    const R = G.RAPIER;
    const W = G.physics;
    const s0 = stamp();

    // A new rock on the road.
    const rock = W.createCollider(R.ColliderDesc.cuboid(1, 1, 1).setTranslation(6, 0, 200));
    const s1 = stamp();
    expect(s1).not.toBe(s0);
    // The same rock half a metre over.
    rock.setTranslation({ x: 6.5, y: 0, z: 200 });
    expect(stamp()).not.toBe(s1);
    expect(stamp()).not.toBe(s0);
    W.removeCollider(rock, false);
    expect(stamp()).toBe(s0);

    // The hero's capsule (kinematic body) and an actor capsule with no body move freely.
    const { PlayerMotor } = await import('../src/entities/playerMotor');
    const { GROUPS_ACTOR } = await import('../src/core/physics');
    const motor = new PlayerMotor();
    motor.teleport(6, G.terrain.heightAt(6, 226), 226);
    const mob = W.createCollider(R.ColliderDesc.capsule(0.5, 0.4).setCollisionGroups(GROUPS_ACTOR).setTranslation(10, 0, 210));
    expect(stamp()).toBe(s0);
    motor.teleport(20, G.terrain.heightAt(20, 200), 200);
    mob.setTranslation({ x: 30, y: 0, z: 190 });
    for (let i = 0; i < 10; i++) motor.update(1 / 60, 0);
    expect(stamp()).toBe(s0);
  }, 120_000);
});
