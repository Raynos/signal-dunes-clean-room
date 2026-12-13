import * as THREE from 'three';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { Story } from '../src/quests/story';
import { Dialogue } from '../src/quests/dialogue';
import { Memories } from '../src/rpg/trials';
import { Rpg } from '../src/rpg/rpg';
import { SAVE_KEY, loadGame, saveGame, setWorldStamp, wipeSave } from '../src/rpg/save';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { totalXpForLevel } from '../src/rpg/stats';
import { mainChapterXp, mainStepXp } from '../src/quests/xp';

let projectiles: { clear: ReturnType<typeof vi.fn>; mark: ReturnType<typeof vi.fn> };
let storage: Map<string, string>;
let t: Memories;

beforeEach(() => {
  storage = new Map();
  (globalThis as any).localStorage = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) };
  setWorldStamp('trial-test');
  G.events = new Events();
  G.story = new Story();
  G.story.set('game_complete');
  G.rpg = new Rpg();
  G.rpg.grantXp(totalXpForLevel(15));
  const m = { pos: new THREE.Vector3(-15, 0, -7), yaw: 0, teleport(x: number, y: number, z: number, yaw: number) { this.pos.set(x, y, z); this.yaw = yaw; } };
  G.motor = m as typeof G.motor;
  G.terrain = { heightAt: () => 0 } as typeof G.terrain;
  G.spawner = { spawnGroup: () => [{ id: 37 }], despawnTag: vi.fn(), setSuppressed: vi.fn() };
  G.projectiles = projectiles = { mark: vi.fn(() => 14), clear: vi.fn() };
  G.trials = t = new Memories();
});

afterEach(() => {
  t.exit();
  wipeSave();
  delete (globalThis as any).localStorage;
});

test('memory saves the living world and restores exact inventory and resources after a win', () => {
  G.rpg.waterskin.charges = 1;
  G.rpg.setHp(217);
  G.rpg.addGold(500);
  const wallet = G.rpg.gold;
  expect(t.start('rusk')).toBe(true);
  expect(G.rpg.waterskin.charges).toBe(3);
  const saved = storage.get(SAVE_KEY)!;
  expect(JSON.parse(saved).sections.rpg.ws).toBe(1);
  expect(JSON.parse(saved).sections.memories.returnOnReload.x).toBe(-15);
  expect(JSON.parse(saved).sections.memories.records.rusk).toMatchObject({ attempts: 1, clears: 0 });
  G.rpg.waterskin.charges--;
  G.rpg.addGold(700);
  G.rpg.addItem('warden_rivet', 10);
  G.story.set('rusk_unseated');
  expect(saveGame()).toBe(false);
  expect(storage.get(SAVE_KEY)).toBe(saved);
  t.update(25);
  G.events.emit('actor:died', { actor: { id: 37, kind: 'enemy', name: 'Captain Rusk', pos: G.motor.pos, level: 12 }, xp: 0, killer: null });
  t.update(3.1);
  expect(t.last).toMatchObject({ id: 'rusk', outcome: 'cleared', waterUsed: 1, elapsed: 25 });
  expect(t.records.rusk).toMatchObject({ attempts: 1, clears: 1, best: 25 });
  expect(G.rpg.gold).toBe(wallet);
  expect(G.rpg.countItem('warden_rivet')).toBe(0);
  expect(G.rpg.hp).toBe(217);
  expect(G.rpg.waterskin.charges).toBe(1);
  expect(G.story.has('rusk_unseated')).toBe(false);
  expect(G.motor.pos.x).toBe(-15);
  expect(projectiles.clear).toHaveBeenCalledWith(14);
});

test('Continue after an interrupted memory retains its attempt and reopens the rubbing in the real world', () => {
  G.rpg.setHp(217);
  G.rpg.waterskin.charges = 1;
  expect(t.start('rusk')).toBe(true);
  const beforeFight = storage.get(SAVE_KEY)!;
  t.exit();

  G.motor.teleport(2, 0, 8, 1);
  G.rpg.setHp(19);
  G.rpg.waterskin.charges = 0;
  t = G.trials = new Memories();
  storage.set(SAVE_KEY, beforeFight);
  expect(loadGame()).toBe(true);
  expect(t.current).toBeNull();
  expect(t.records.rusk).toMatchObject({ attempts: 1, clears: 0 });
  expect(G.motor.pos.toArray()).toEqual([-15, 0, -7]);
  expect(G.rpg.hp).toBe(217);
  expect(G.rpg.waterskin.charges).toBe(1);
  expect(G.story.has('game_complete')).toBe(true);
});

test('an unavailable arena neither credits an attempt nor saves a memory return', () => {
  G.spawner.spawnGroup = () => [];
  expect(t.start('rusk')).toBe(false);
  expect(t.current).toBeNull();
  expect(t.records.rusk).toBeUndefined();
  const data = JSON.parse(storage.get(SAVE_KEY)!).sections.memories;
  expect(data.records.rusk).toBeUndefined();
  expect(data.returnOnReload).toBeNull();
  expect(G.motor.pos.x).toBe(-15);
});

test('an active road event explains the closed rubbing, including a stale choice', () => {
  const old = { dialog:G.dialog, happenings:G.happenings };
  const dialogue = G.dialog = new Dialogue();
  const toll = { id:'raider_toll', name:'Raider Toll' }, toasts: string[] = [];
  G.happenings = { active:null };
  G.events.on('ui:toast', ({ text })=>toasts.push(text));
  try {
    expect(t.menu()).toBe(true);
    expect(dialogue.current?.choices.some(choice=>choice.text.includes('Captain Rusk'))).toBe(true);
    G.happenings.active = toll;
    dialogue.choose(0);
    expect(t.current).toBeNull();
    expect(t.records.rusk).toBeUndefined();
    expect(toasts.at(-1)).toContain('Raider Toll');
    expect(t.menu()).toBe(true);
    expect(dialogue.current?.text).toContain('Raider Toll');
    expect(dialogue.current?.choices.map(choice=>choice.text)).toEqual(['Put the rubbing down.']);
    dialogue.close();
    G.happenings.active = null;
    expect(t.menu()).toBe(true);
    dialogue.choose(0);
    expect(t.records.rusk?.attempts).toBe(1);
  } finally {
    dialogue.close();
    Object.assign(G,old);
  }
});

test('memory defeat restores the real expedition without a loot duplicate', async () => {
  expect(t.start('rusk')).toBe(true);
  G.rpg.setHp(0);
  expect(G.rpg.onEnemyKilled('captain_rusk', 12, 'elite')).toEqual({ xp: 0, coin: 0, drops: [] });
  G.events.emit('player:died', {});
  await Promise.resolve();
  expect(t.current).toBeNull();
  expect(t.last?.outcome).toBe('lost');
  expect(G.story.has('game_complete')).toBe(true);
  expect(G.rpg.hp).toBeGreaterThan(0);
  expect(G.rpg.countItem('trophy_captain_rusk')).toBe(0);
});

test('all nine pre-finale campaign chapters pay for level 15 through completed objectives', () => {
  const first = MAIN_QUEST.slice(0, 9);
  const earned = first.reduce((sum, chapter) => sum + mainChapterXp(chapter.chapter!) + chapter.steps.length * mainStepXp(chapter.chapter!, chapter.steps.length), 0);
  expect(earned).toBeGreaterThanOrEqual(totalXpForLevel(15));
});
