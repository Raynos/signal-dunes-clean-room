import { beforeEach, afterEach, describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { ActorManager } from '../src/entities/actor';
import { Player } from '../src/entities/player';
import { Enemy } from '../src/enemies/enemy';
import { Spawner } from '../src/enemies/spawner';
import { ctx, enemies, refreshCtx, seedEnemies } from '../src/enemies/util';
import { WRECK } from '../src/enemies/director';
import { attack } from '../src/enemies/brains/common';
import { addHazard, clearHazards, hazardCount } from '../src/enemies/hazards';
import { fireAt } from '../src/enemies/shots';
import { Projectiles } from '../src/combat/projectiles';
import { abortToken, releaseToken, resetTokens, retainContact, tokensHeld, tokenPeak, tryToken } from '../src/enemies/tokens';

const dt = 1 / 30;
let sp: Spawner;
let player: Player;
let shots: Projectiles;
beforeEach(() => {
  G.scene = new THREE.Scene();
  G.events = new Events();
  G.time = { now: 0, dt, rawDt: dt, real: 0, scale: 1, frame: 0 };
  G.actors = new ActorManager();
  G.motor = { pos: new THREE.Vector3(-102, 0, 173), vel: new THREE.Vector3(), yaw: 0, state: 'ground' } as any;
  G.rpg = { hp: 120, maxHp: 120, level: 1, rollIncoming: (amount: number) => ({ amount }), damage: (amount: number) => G.rpg.hp -= amount };
  G.singer = { mode: 'wild', hasPlayer: false };
  G.player = player = new Player();
  G.actors.add(player);
  G.projectiles = shots = new Projectiles();
  seedEnemies(22);
  G.spawner = sp = new Spawner();
  sp.suppressed = true;
  ctx.frame = -1;
  refreshCtx();
});
afterEach(() => {
  for (const e of [...enemies]) e.dispose();
  clearHazards();
  resetTokens();
});

function tick(frames: number) {
  for (let i = 0; i < frames; i++) {
    G.time.frame++;
    G.time.now += dt;
    sp.update(dt);
    G.actors.update(dt);
    shots.update(dt);
  }
}
function make(id = 'skitter') {
  return new Enemy({ id, x: -105, z: 173 });
}

describe('one threat budget', () => {
  it('counts a volley and delayed areas until the last live contact, even while the source recovers', () => {
    const a = make(), b = make(), c = make();
    expect(tryToken(a, 'melee')).toBe(true);
    expect(tryToken(b, 'ranged')).toBe(true);
    const area = retainContact(a, 'melee')!;
    const bolt = retainContact(b, 'ranged')!, second = retainContact(b, 'ranged')!;
    releaseToken(a); releaseToken(b);
    expect(tokensHeld()).toBe(2);
    expect(tryToken(c, 'melee')).toBe(false);
    bolt.finish();
    expect(tokensHeld()).toBe(2);
    area.finish();
    expect(tryToken(c, 'melee')).toBe(true);
    second.finish();
    expect(tokensHeld()).toBe(1);
    expect(tokenPeak.total).toBe(2);
  });

  it('cancels stale contacts without releasing a newer turn', () => {
    const a = make();
    tryToken(a, 'melee');
    const old = retainContact(a, 'melee')!;
    abortToken(a);
    expect(old.live).toBe(false);
    tryToken(a, 'ranged');
    old.finish();
    expect(tokensHeld('ranged')).toBe(1);
    a.despawn();
    expect(tokensHeld()).toBe(0);
  });

  it('allows no hostile action against the Singer from call through handback', () => {
    const a = make('marksman');
    tryToken(a, 'ranged');
    fireAt(a, -108, 1, 173, -102, 1, 173, { kind: 'bolt', speed: 20, gravity: 0, mult: 1, dmgKind: 'pierce' });
    addHazard({ src: a, shape: 'circle', x: -102, z: 173, r: 4, delay: 0.3, life: 1, mult: 1, kind: 'shock', knockback: 0, stagger: 0, fxKind: 'shock' });
    expect(hazardCount()).toBe(1);
    expect(shots.live).toBe(1);
    for (const mode of ['called','hooked','climb','riding','lost']) {
      G.singer.mode = mode;
      G.singer.hasPlayer = mode === 'riding';
      a.aggro();
      sp.spawnGroup('raider', 1, -105, 174, 1, { aggro: true });
      tick(15);
      player.takeDamage({ attacker: a, amount: 20, kind: 'shock' });
      expect(enemies.every(e => !e.inCombat)).toBe(true);
      expect(G.rpg.hp).toBe(120);
    }
    expect(hazardCount()).toBe(0);
    expect(shots.live).toBe(0);
  });

  it('keeps the four feeding skitters passive until the axle and never lets two commit', () => {
    G.motor.pos.set(6, 0, 226);
    const pack = sp.spawnGroup('skitter', 4, 9, 208, 9, { level: 1, tag: WRECK, aggro: true });
    tick(120 * 30);
    expect(pack).toHaveLength(4);
    expect(pack.every(e => e.targetable && e.mode === 'idle')).toBe(true);
    expect(tokenPeak.total).toBe(0);
    expect(G.rpg.hp).toBe(120);
    G.motor.pos.z = 217;
    tick(45);
    expect(pack.some(e => e.inCombat)).toBe(true);
    expect(tokenPeak.total).toBe(1);
    expect(G.threats.warnings.length).toBeLessThanOrEqual(1);
  });

  it('preserves visible anticipation on accelerated enemies', () => {
    const a = make(), b = make('old_clatter');
    a.atkSpeed = b.atkSpeed = 3;
    const bite = attack({ id: 'bite', windup: 0.45, active: 0.2, recover: 0.6 });
    expect(a.windupDur(bite)).toBeGreaterThanOrEqual(0.6);
    expect(b.windupDur(bite)).toBeGreaterThanOrEqual(1.2);
    G.rpg.maxHp = 1000;
    expect(b.windupDur(bite)).toBeGreaterThanOrEqual(1);
    expect(a.startAttack(bite)).toBe(true);
    expect(G.threats.warnings[0].duration).toBe(a.windupDur(bite));
    a.interruptAttack();
    expect(G.threats.warnings).toHaveLength(0);
  });
});
