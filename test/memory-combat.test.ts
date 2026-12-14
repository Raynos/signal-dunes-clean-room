import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { initPhysics, raycastWorld } from '../src/core/physics';
import { Events } from '../src/core/events';
import { UzurTor } from '../src/boss/uzurTor';
import { Projectiles } from '../src/combat/projectiles';
import { Singer } from '../src/mounts/singer';
import { Story } from '../src/quests/story';
import { Memories } from '../src/rpg/trials';
import { setWorldStamp, wipeSave } from '../src/rpg/save';
import { isOpenGround } from '../src/core/openGround';
import { Duel } from './duel';
import { buildWorld } from './world';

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

describe('entering a mountain memory', () => {
  // Keep world construction outside the timed combat and save checks.
  beforeAll(buildWorld, 90_000);

  it('starts the mountain memory on supported sand within reach of the summoned broadside', () => {
    const d = new Duel(-14.65, -7.05, 15);
    const snap = vi.fn();
    G.cam.snap = snap;
    const storage = new Map<string,string>();
    vi.stubGlobal('localStorage', { getItem:(key:string)=>storage.get(key) ?? null,
      setItem:(key:string,value:string)=>storage.set(key,value), removeItem:(key:string)=>storage.delete(key) });
    setWorldStamp('mountain-memory-test');
    G.story = new Story();
    G.story.set('game_complete');
    const t = G.trials = new Memories();
    const singer = G.singer = new Singer();
    singer.nav.build();
    const u = G.uzur = new UzurTor();
    u.restore({ state:'dead', broken:u.cores.map(c=>c.def.id) });
    const original = u.serialize();
    try {
      expect(t.start('uzur')).toBe(true);
      const {x,y,z} = d.motor.pos;
      expect(isOpenGround(x,y,z)).toBe(true);
      expect(G.singer).not.toBe(singer);
      expect(G.singer.canCallAt(x,z)).toBe(true);
      expect(G.singer.callerSpot).toMatchObject({x,z});
      const lane = G.singer.previewPass(x, z)!;
      const [yaw, pitch] = snap.mock.lastCall!;
      const near = Math.atan2(x - lane.x + lane.dx * 28, z - lane.z + lane.dz * 28);
      expect(Math.cos(yaw - near)).toBeGreaterThan(.86);
      expect(d.motor.yaw).toBeCloseTo(yaw);
      const look = new Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      expect(raycastWorld(x, y + 1.6, z, look.x, look.y, look.z, 14).hit).toBe(false);
      expect(d.rpg.countItem('signal_heart')).toBe(1);
      expect(t.exit()).toBe(true);
      expect(d.rpg.countItem('signal_heart')).toBe(0);
      expect(G.singer).toBe(singer);
      expect(u.serialize()).toEqual(original);
    } finally {
      t.exit();
      singer.dispose();
      d.close();
      wipeSave();
      vi.unstubAllGlobals();
    }
  }, 30000);
});
