import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { initPhysics } from '../src/core/physics';
import { Events } from '../src/core/events';
import { UzurTor } from '../src/boss/uzurTor';
import { Projectiles } from '../src/combat/projectiles';

describe('leaving a combat memory', () => {
  it('releases the current volley without losing shots from before the mark', () => {
    G.events = new Events();
    const p = new Projectiles();
    const ended: number[] = [];
    G.events.on('fx:projectileEnd', ({ id }) => ended.push(id));
    const shoot = () => p.spawn({
      kind: 'arrow', owner: null, hostile: false, x: 0, y: 2, z: 0, vx: 1, vy: 0, vz: 0,
      hit: { attacker: null, kind: 'arrow', amount: 2 },
    });
    const a = shoot(), mark = p.mark(), b = shoot(), c = shoot();
    p.clear(mark);
    expect(ended).toEqual([b, c]);
    expect(p.live).toBe(1);
    p.clear();
    expect(ended).toEqual([b, c, a]);
  });

  it('leaves a replay without a victory or a fight state leaking into the old world', async () => {
    await initPhysics();
    G.terrain = { heightAt: () => 0 } as any;
    G.events = new Events();
    let suppress = false, victories = 0, anchoring = true;
    G.events.on('boss:defeated', () => victories++);
    G.spawner = { setSuppressed: (s: boolean) => suppress = s };
    G.motor = { cancelGrapple: () => anchoring = false } as any;
    G.player = { respawnPoint: new Vector3(2, 1, 3), respawnYaw: 0.7, setRespawn(x: number, z: number, yaw?: number) {
      this.respawnPoint.set(x, 0, z); this.respawnYaw = yaw;
    } };
    const u = new UzurTor();
    u.restore({ state: 'dead', broken: u.cores.map(c => c.def.id) });
    const saved = u.serialize();
    u.restore({ state: 'awake', broken: [] });
    u.startFight();
    expect(suppress).toBe(true);
    expect(u.active).toBe(true);
    G.player.setRespawn(24, 30, 0.2);
    u.hazards.add({ shape: 'circle', x: 0, z: 0, r: 4, delay: 1, life: 0, src: u.body, dmg: 2 });
    u.endMemory();
    u.restore(saved);
    expect(suppress || anchoring || u.active).toBe(false);
    expect(u.serialize()).toEqual(saved);
    expect(u.hazards.list).toHaveLength(0);
    expect(G.player.respawnYaw).toBe(0.7);
    expect(G.player.respawnPoint.x).toBe(2);
    expect(victories).toBe(0);
  });
});
