import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { groundBelow, isOpenGround } from '../src/core/openGround';
import { ROOST_LEE_AZIMUTH, ROOST_LEE_DECKS, ROOST_LEE_LIP, ROOST_LEE_TOE } from '../src/world/roostDescent';
import { POI } from '../src/world/zone';
import { Routes } from '../src/worldlogic/routes';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 90_000);

it.each([30, 60])('crosses the real west hoist decks from the Roost at %i Hz', hz => {
  const origin = { x: -90.24, z: -194.16 };
  const y = groundBelow(origin.x, 36, origin.z, 3)!.y;
  const duel = new Duel(origin.x, origin.z, 6, [], hz, 22, y);
  const turns = new Routes();
  const rib = { x: POI.rib_walk.x, z: POI.rib_walk.z, name: 'Rib Walk', near: 12 };
  const landings: { y: number; impact: number }[] = [];
  G.events.on('player:land', ({ impact }) => landings.push({ y: duel.motor.pos.y, impact }));
  try {
    const route = turns.routeTo(rib)!;
    expect(route.blocked).toBe(false);
    expect(route.next).toMatchObject({ ...ROOST_LEE_LIP, name: 'Take the marked west descent' });
    for (const deck of ROOST_LEE_DECKS) {
      for (const lateral of [-1.6, 0, 1.6]) {
        const x = deck.x + Math.cos(ROOST_LEE_AZIMUTH) * lateral;
        const z = deck.z - Math.sin(ROOST_LEE_AZIMUTH) * lateral;
        expect(groundBelow(x, deck.y + 0.4, z, 0.8)?.y).toBeCloseTo(deck.y, 2);
        expect(isOpenGround(x, deck.y + 0.02, z)).toBe(true);
      }
    }
    const course = [...route.path.slice(0, 5)];
    for (const target of course) {
      duel.aim.set(target.x, target.y + 1.1, target.z);
      duel.walk(0, 1);
      duel.until(() => (Math.hypot(duel.motor.pos.x - target.x, duel.motor.pos.z - target.z) < 0.92 &&
        Math.abs(duel.motor.pos.y - target.y) < 1.5 && duel.motor.grounded) || !duel.player.alive, 14);
      expect(duel.player.alive).toBe(true);
    }
    expect(duel.rpg.hp).toBe(duel.rpg.maxHp);
    for (const { y } of ROOST_LEE_DECKS) expect(landings.some(land => Math.abs(land.y - y) < 1)).toBe(true);
    expect(landings.some(land => land.y < 0 && land.impact > 10)).toBe(true);
    expect(duel.motor.pos.distanceTo({ ...ROOST_LEE_TOE, y: G.terrain.heightAt(ROOST_LEE_TOE.x, ROOST_LEE_TOE.z) })).toBeLessThan(2);
    expect(turns.routeTo(rib)?.blocked).toBe(false);
  } finally {
    duel.close();
  }
}, 30_000);
