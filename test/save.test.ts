// The save envelope (src/rpg/save.ts, docs/SAVES.md): legacy keys go, other versions are dropped,
// a save from another world loads its progress but not its places, places are open ground.
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { buildWorld } from './world';
import { G } from '../src/core/g';
import { stampOfWorld } from '../src/core/physics';
import { groundNear, isOpenGround } from '../src/core/openGround';
import { Camels } from '../src/mounts/camels';
import { UzurTor } from '../src/boss/uzurTor';

class MemStorage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

let ls: MemStorage;
let stamp = '';
type SaveMod = typeof import('../src/rpg/save');
/** A fresh save module (its own handlers, its own one-time legacy nuke). */
async function freshSave(): Promise<SaveMod> {
  vi.resetModules();
  const m = (await import('../src/rpg/save')) as SaveMod;
  m.setWorldStamp(stamp);
  return m;
}

/** What a v1 build (every shipped pin, 031edbe .. 3568c8c) wrote. */
const V1_BLOB = JSON.stringify({
  version: 1, savedAt: 1764460000000,
  sections: {
    rpg: { v: 1, level: 7, xp: 10, gold: 220, hp: 90 },
    mounts: { v: 1, camel: { x: 23, z: 4, yaw: 0 }, singer: { tamed: true } },
    uzur: { broken: [], state: 'dormant', x: 138, z: -178, yaw: 0 },
  },
});

beforeAll(async () => {
  await buildWorld();
  stamp = stampOfWorld();
}, 120_000);

beforeEach(() => {
  ls = new MemStorage();
  (globalThis as any).localStorage = ls;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => {
  delete (globalThis as any).localStorage;
  vi.restoreAllMocks();
});

describe('legacy saves are nuked', () => {
  test('a pre-fix save (old key, no stamp) is removed before anything reads it; no stale Continue', async () => {
    ls.setItem('signal-dunes.save', V1_BLOB);
    ls.setItem('signal-dunes.settings', JSON.stringify({ master: 0.4 }));
    const s = await freshSave();
    expect(s.hasSave()).toBe(false);
    expect(s.saveInfo()).toBeNull();
    expect(s.loadGame()).toBe(false);
    expect(ls.getItem('signal-dunes.save')).toBeNull();
    // Preferences stay.
    expect(ls.getItem('signal-dunes.settings')).toBe(JSON.stringify({ master: 0.4 }));
  });

  test('the v1 blob copied under the new key is dropped too (no envelope, no stamp)', async () => {
    ls.setItem('signal-dunes.save.v2', V1_BLOB);
    const s = await freshSave();
    const load = vi.fn();
    s.registerSave('rpg', { save: () => ({}), load });
    expect(s.loadGame()).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(ls.getItem('signal-dunes.save.v2')).toBeNull();
  });
});

describe('the envelope', () => {
  test('round trip: v, world stamp, sections; same world loads with sameWorld', async () => {
    const s = await freshSave();
    let level = 9;
    const seen: unknown[] = [];
    s.registerSave('rpg', { save: () => ({ level }), load: (d, ctx) => { seen.push(d, ctx); } });
    expect(s.saveGame()).toBe(true);
    const f = JSON.parse(ls.getItem(s.SAVE_KEY)!);
    expect(f).toMatchObject({ v: s.SAVE_VERSION, world: stamp, sections: { rpg: { level: 9 } } });
    level = 1;
    expect(s.loadGame()).toBe(true);
    expect(seen).toEqual([{ level: 9 }, { sameWorld: true }]);
  });

  test('a NEWER build\'s save is left alone: not loaded, not removed, never written over', async () => {
    // An older cached build opened on the same origin must not destroy a newer one's game.
    const newer = JSON.stringify({ v: 99, world: stamp, savedAt: 1, sections: { rpg: { level: 40 } } });
    ls.setItem('signal-dunes.save.v2', newer);
    const s = await freshSave();
    const load = vi.fn();
    s.registerSave('rpg', { save: () => ({ level: 1 }), load });
    expect(s.loadGame()).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(s.hasSave()).toBe(false);
    expect(s.saveInfo()).toBeNull();
    expect(s.newerSaveStored()).toBe(true);
    expect(s.saveGame()).toBe(false);
    s.wipeSave();
    s.newGame();
    expect(ls.getItem('signal-dunes.save.v2')).toBe(newer);
  });

  test('an older or bad schema version is dropped and its key removed', async () => {
    for (const bad of [
      { v: 1, world: stamp, savedAt: 1, sections: { rpg: {} } },
      { v: 2, world: 42, savedAt: 1, sections: { rpg: {} } },
      { v: 2, world: stamp, savedAt: 1, sections: [] },
      'not json {',
    ]) {
      ls.setItem('signal-dunes.save.v2', typeof bad === 'string' ? bad : JSON.stringify(bad));
      const s = await freshSave();
      const load = vi.fn();
      s.registerSave('rpg', { save: () => ({}), load });
      expect(s.loadGame()).toBe(false);
      expect(load).not.toHaveBeenCalled();
      expect(ls.getItem('signal-dunes.save.v2')).toBeNull();
    }
  });

  test('an old world stamp: progress loads, places do not', async () => {
    ls.setItem('signal-dunes.save.v2', JSON.stringify({
      v: 2, world: 'ef705a0a18f9f185', savedAt: 5, sections: { rpg: { level: 7 }, mounts: { camel: { x: 30, z: 10, yaw: 1 } } },
    }));
    const s = await freshSave();
    const got: Record<string, unknown> = {};
    s.registerSave('rpg', { save: () => ({}), load: (d, ctx) => { got.rpg = d; got.ctx = ctx; } });
    expect(s.loadGame()).toBe(true);
    expect(got.rpg).toEqual({ level: 7 });
    expect(got.ctx).toEqual({ sameWorld: false });
  });

  test('a section registered after the load gets the same context', async () => {
    ls.setItem('signal-dunes.save.v2', JSON.stringify({ v: 2, world: 'other', savedAt: 5, sections: { late: { a: 1 } } }));
    const s = await freshSave();
    expect(s.loadGame()).toBe(true);
    const load = vi.fn();
    s.registerSave('late', { save: () => ({}), load });
    expect(load).toHaveBeenCalledWith({ a: 1 }, { sameWorld: false });
  });
});

/** A stand-in for Patience with the bits Camels.saveState / loadState touch. */
function fakeCamels(x: number, z: number) {
  const c = {
    pos: { x, y: G.terrain.heightAt(x, z), z }, yaw: 0.5,
    placed: null as null | { x: number; z: number },
    placeAt(px: number, pz: number, yaw: number) { this.pos.x = px; this.pos.z = pz; this.pos.y = G.terrain.heightAt(px, pz); this.yaw = yaw; this.placed = { x: px, z: pz }; },
    stay() {},
  };
  // Keep the real load methods, including cancellation of a whistle in flight.
  return Object.assign(Object.create(Camels.prototype), {
    owned:c, phase:'none', called:c, recall:{turns:[{x,y:0,z}]}, dismount() {},
  });
}

describe('the owned camel (the place this room saves)', () => {
  const X = 20, Z = 196;
  test('a camel saved inside a solid loads onto open ground nearby', () => {
    const R = G.RAPIER, W = G.physics;
    const y = groundNear(X, Z, G.terrain.heightAt(X, Z))!;
    const box = W.createCollider(R.ColliderDesc.cuboid(1.5, 2, 1.5).setTranslation(X, y + 1, Z));
    W.step();
    try {
      const cs = fakeCamels(0, 0);
      Camels.prototype.loadState.call(cs, { x: X, z: Z, yaw: 1 }, true);
      expect(cs.called).toBeNull();
      expect(cs.recall).toBeNull();
      const p = cs.owned.placed;
      expect(p).not.toBeNull();
      expect(isOpenGround(p.x, G.terrain.heightAt(p.x, p.z), p.z)).toBe(true);
      expect(Math.hypot(p.x - X, p.z - Z)).toBeGreaterThan(1.5);
      expect(Math.hypot(p.x - X, p.z - Z)).toBeLessThan(10);
    } finally {
      W.removeCollider(box, false);
      W.step();
    }
  });

  test('a camel saved in another world stays at her pen', () => {
    const cs = fakeCamels(0, 0);
    Camels.prototype.loadState.call(cs, { x: X, z: Z, yaw: 1 }, false);
    expect(cs.called).toBeNull();
    expect(cs.recall).toBeNull();
    expect(cs.owned.placed).toBeNull();
  });

  test('NaN and junk are ignored', () => {
    const cs = fakeCamels(0, 0);
    Camels.prototype.loadState.call(cs, { x: NaN, z: 3 }, true);
    Camels.prototype.loadState.call(cs, { x: '4', z: 3 } as any, true);
    expect(cs.owned.placed).toBeNull();
  });

  test('save() never writes a buried spot: a camel inside a solid saves as "at home"', () => {
    const R = G.RAPIER, W = G.physics;
    const y = groundNear(X, Z, G.terrain.heightAt(X, Z))!;
    const open = fakeCamels(X, Z);
    expect(Camels.prototype.saveState.call(open)).toEqual({ x: X, z: Z, yaw: 0.5 });
    const box = W.createCollider(R.ColliderDesc.cuboid(1.5, 2, 1.5).setTranslation(X, y + 1, Z));
    W.step();
    try {
      expect(Camels.prototype.saveState.call(fakeCamels(X, Z))).toBeNull();
    } finally {
      W.removeCollider(box, false);
      W.step();
    }
  });
});

describe('the Sleeper', () => {
  test('where it stood loads only in the same world and unknown states stay dormant', () => {
    // The controller can restore a save before actor registration. Use its
    // real pose mixer and all six cores, including the fallen checkpoint.
    const standing = { broken: [], state: 'awake', x: 100, z: -150, yaw: 2 };
    const a = new UzurTor();
    a.restore(standing, true);
    expect([a.root.x, a.root.z, a.yaw, a.state, a.move]).toEqual([100,-150,2,'roam','walk']);
    const b = new UzurTor();
    const initial = [b.root.x,b.root.z,b.yaw];
    b.restore(standing, false);
    expect([b.root.x,b.root.z,b.yaw,b.state,b.move]).toEqual([...initial,'roam','walk']);
    const c = new UzurTor();
    c.restore({ broken: 'x', state: 'bogus', x: 1e9, z: 0 } as any, true);
    expect([c.root.x,c.root.z,c.yaw,c.state]).toEqual([...initial,'dormant']);
    const d = new UzurTor();
    const broken = d.cores.slice(0,4).map(c=>c.def.id);
    d.restore({...standing,broken}, true);
    expect([d.root.x,d.root.z,d.yaw,d.state,d.move,d.brokenLegs]).toEqual([100,-150,2,'roam','none',4]);
  });
});

test.each([true, false])('v2 migration carries forward only provable Lastwater discovery (%s)', async town => {
  const s = await freshSave();
  const sections = {
    worldlogic: { discovery: { found: town ? ['lastwater', 'wreck'] : ['wreck'] } },
    quests: { step: 'warden' }, rpg: { level: 3 },
  };
  const old = JSON.stringify({ v: 2, world: stamp, savedAt: 42, sections });
  ls.setItem(s.SAVE_KEY, old);
  let rest: unknown;
  s.registerSave('rest', { save: () => rest, load: value => { rest = value; } });
  expect(s.loadGame()).toBe(true);
  expect(rest).toEqual({ stop: town ? 'lastwater' : null, town });
  expect(ls.getItem(s.SAVE_KEY)).toBe(old);
  expect(s.saveGame()).toBe(true);
  expect(JSON.parse(ls.getItem(s.SAVE_KEY)!)).toMatchObject({ v: 3, sections: { ...sections, rest } });
});
