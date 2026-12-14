import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { raycastWorld } from '../src/core/physics';
import type { GrapplePoints } from '../src/combat/grapplePoints';
import { ERG_HAULWAY } from '../src/world/ergHaulway';
import { ERG_KEYWAY } from '../src/world/zone';
import { Routes } from '../src/worldlogic/routes';
import { buildWorld } from './world';
import { Duel, ERG_KIT } from './duel';

let points: GrapplePoints;
const { foot, shelf, deck, transfer, crest, slide } = ERG_HAULWAY;
const goal = { ...ERG_KEYWAY.pry, name:'Expose the buried keyway', near:3.65 };

beforeAll(async () => {
  await buildWorld();
  points = G.grapplePoints;
}, 90_000);

it.each([30, 60, 120])('catches each haulway ring with ordinary Lash at %i Hz', hz => {
  const start = hz === 30 ? foot : { x:-197.8026, z:222.8824 };
  const d = new Duel(start.x, start.z, 4, ERG_KIT, hz);
  G.grapplePoints = points;
  const motor = d.motor;
  const routes = new Routes();
  try {
    for (const [i, { id }] of [shelf, transfer, crest].entries()) {
      const grip = points.list.find(g => g.src === id)!;
      expect(grip, id).toBeDefined();
      d.aim.copy(grip.pos);
      d.frame(2);
      if (process.env.HAUL_TRACE) {
        const hand=motor.pos.clone(); hand.y+=1.45;
        const delta=grip.pos.clone().sub(hand);
        const span=delta.length(); delta.divideScalar(span);
        const hit={ ...raycastWorld(hand.x,hand.y,hand.z,delta.x,delta.y,delta.z,span) };
        console.log('aim',id,motor.pos.toArray(),motor.state,grip.pos.toArray(),d.player.alive,d.rpg.getWeapon('whip')?.grappleRange,d.combat.lashHint,d.combat.grappleCandidate?.toArray(),hit,span);
      }
      expect(routes.routeTo(goal)?.next).toMatchObject({ id, x:grip.pos.x, y:grip.pos.y, z:grip.pos.z });
      d.until(() => d.combat.grappleCandidate === grip.pos, 1);
      d.tap('alt');
      d.until(() => d.latches === i + 1, 1);
      d.until(() => motor.state === 'air', 2);
      // Keep the deck on the compass right through the pop. An early
      // direction change here sent the touch pilot down the wrong bank.
      if (id === transfer.id) {
        const route = routes.routeTo(goal)!;
        expect(route.blocked).toBe(false);
        expect(route.next).toMatchObject({ id:'erg_haul_landing', x: deck.x, z: deck.z });
      }
      const first = motor.pos.clone();
      let peak = first.y;
      const releasedAt = G.time.now;
      for (let k=0; k<hz*2.5 && (!motor.grounded || motor.state !== 'ground'); k++) {
        d.frame();
        peak = Math.max(peak, motor.pos.y);
        if (id === transfer.id && motor.state === 'air') {
          expect(routes.routeTo(goal)?.next.id).toBe('erg_haul_landing');
        }
      }
      if (process.env.HAUL_TRACE) console.log(id, first.toArray(), motor.pos.toArray(), motor.state, d.rpg.hp);
      expect(motor.state).toBe('ground');
      expect(motor.lashDestination).toBeNull();
      expect(motor.pos.y).toBeGreaterThan(grip.pos.y - 6);
      if (id === transfer.id) expect(motor.pos.y).toBeCloseTo(G.terrain.heightAt(deck.x, deck.z) + deck.lift, 1);
      if (id === crest.id) {
        expect(peak - first.y).toBeGreaterThan(1.35);
        expect(G.time.now - releasedAt).toBeGreaterThan(.55);
        expect(Math.hypot(motor.pos.x-goal.x, motor.pos.z-goal.z)).toBeGreaterThan(goal.near);
      }
    }
    expect(routes.routeTo(goal)?.next.id ?? '').not.toMatch(/^erg_haul_/);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
    expect(motor.rescues).toBe(0);
  } finally { d.close(); }
}, 15_000);

it.each([30,60,120])('stays above the wash from both edges of the deck approach at %i Hz', hz => {
  const y = G.terrain.heightAt(deck.x,deck.z) + deck.lift;
  const ring = points.list.find(g => g.src === crest.id)!;
  for (const x of [-184.2,-183.3]) for (const z of [201.6,202.4]) {
    const d = new Duel(x,z,4,ERG_KIT,hz,22,y);
    G.grapplePoints = points;
    try {
      d.aim.copy(ring.pos);
      d.until(() => d.combat.grappleCandidate === ring.pos, 1);
      d.tap('alt');
      d.until(() => d.latches === 1, 1);
      d.until(() => d.motor.state === 'air', 2);
      d.until(() => d.motor.grounded && d.motor.state === 'ground', 2.5);
      // A first touch right on the slip face can turn into a slide.
      d.frame(hz);
      expect(d.motor.state).toBe('ground');
      expect(d.motor.pos.y).toBeGreaterThan(25);
      expect(d.motor.pos.x).toBeGreaterThan(crest.x);
      expect(d.motor.rescues).toBe(0);
    } finally { d.close(); }
  }
},15000);

it('forgets the landing on a cancelled or interrupted pull', () => {
  const d = new Duel(foot.x,foot.z,4,ERG_KIT,60);
  try {
    const motor = d.motor;
    const target = points.list.find(g => g.src === shelf.id)!.pos;
    expect(motor.startGrapple(target)).toBe(true);
    expect(motor.lashDestination?.distanceTo(target)).toBeLessThan(.001);
    motor.cancelGrapple();
    expect(motor.lashDestination).toBeNull();
    expect(motor.startGrapple(target)).toBe(true);
    d.until(() => motor.state === 'air', 2);
    expect(motor.lashDestination?.distanceTo(target)).toBeLessThan(.001);
    motor.teleport(foot.x, G.terrain.heightAt(foot.x,foot.z), foot.z);
    expect(motor.lashDestination).toBeNull();
  } finally { d.close(); }
});

it.each([30, 60])('descends the signed sand face to the wash at %i Hz', hz => {
  const [entry, turn, toe] = slide;
  const d = new Duel(entry.x, entry.z, 4, ERG_KIT, hz);
  G.grapplePoints = points;
  const motor = d.motor;
  try {
    d.walk(0, 1);
    d.hold('slide', true);
    let riding = 0;
    d.until(() => {
      const p = motor.pos;
      const aim = p.z < turn.z - .8 ? turn : toe;
      d.aim.set(aim.x, p.y, aim.z);
      if (motor.state === 'slide') riding += d.dt;
      if (process.env.HAUL_TRACE && G.time.frame%(hz/5)===0) console.log('descent', p.toArray(),motor.speed,motor.state,d.rpg.hp);
      return p.z >= toe.z - 1.15;
    }, 6.0);
    d.hold('slide', false);
    d.walk(0, -1);
    d.until(() => motor.state === 'ground' && motor.grounded, 3);
    d.walk(0, 0);
    expect(riding).toBeGreaterThan(.75);
    expect(motor.pos.y).toBeLessThan(2.5);
    expect(motor.pos.x).toBeGreaterThan(toe.x - 8);
    expect(motor.pos.x).toBeLessThan(toe.x + 8);
    expect(new Routes().routeTo(goal)?.next.id).toBe('erg_haul_foot');
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
    expect(motor.rescues).toBe(0);
  } finally { d.close(); }
}, 12_000);
