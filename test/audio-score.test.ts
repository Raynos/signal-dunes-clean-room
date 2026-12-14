import { beforeEach, expect, test, vi } from 'vitest';
import type { MusicState } from '../src/core/contracts';

// Use the real action dispatcher and director. Comparing just its proposed
// score misses an engine still pinned by an earlier chapter.
beforeEach(() => { vi.resetModules(); });
async function room() {
  const { G } = await import('../src/core/g');
  const { Events } = await import('../src/core/events');
  const { AudioEngine } = await import('../src/audio/audio');
  const { installAudioDirector, directorUpdate, director } = await import('../src/audio/director');
  const { runAction } = await import('../src/quests/runtime');
  const events = G.events = new Events();
  const audio = G.audio = new AudioEngine();
  const pos = {x: -222, y: 4, z: 128};
  Object.assign(G, { motor: {pos}, paused: true });
  installAudioDirector();
  director.refresh();
  const step = (state: MusicState) => runAction({ do: 'music', state }, { source: 'main' });
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 4; i++) directorUpdate(.25);
    expect(director.state.warned.size).toBe(0);
  };
  return { G, events, audio, pos, step, wait, director };
}

test('an unfinished report and an exploration cue both yield to the actual hunt', async () => {
  const { events, audio, pos, step, wait } = await room();
  expect(audio.music).toBe('explore');
  step('singer');
  expect(audio.music).toBe('singer');
  events.emit('combat:state', { inCombat: true });
  events.emit('actor:aggro', { actor: {id: 17, name: 'Old Clatter', kind: 'skitter', level: 5, pos} });
  expect(audio.music).toBe('elite');
  step('explore');
  expect(audio.music).toBe('elite');
  events.emit('combat:state', { inCombat: false });
  Object.assign(pos, {x:-8, z:14});
  wait(5);
  expect(audio.music).toBe('town');
  step('singer');
  wait(13);
  expect(audio.music).toBe('town');
  events.emit('mount:on', { kind:'singer', id:4 });
  step('explore');
  expect(audio.music).toBe('singer');
  events.emit('mount:off', { kind:'singer', id:4 });
  expect(audio.music).toBe('town');
});

test('a skipped chapter leaves no scheduled spire strikes or unplayed introductory phrase', async () => {
  const { events, audio, step, director } = await room();
  step('singer');
  events.emit('world:spire', { id:'spire_erg', lit:true });
  expect(director.state.spireCues.length).toBeGreaterThan(0);
  events.emit('story:jump', {});
  expect(audio.music).toBe('explore');
  expect(director.state.spireCues).toHaveLength(0);
  events.emit('world:spire', { id:'spire_erg', lit:true });
  expect(director.state.spireCues.length).toBeGreaterThan(0);
});

test('the chamber and the mountain conduct the score through real phase changes and Continue', async () => {
  const { G, events, audio, pos, step, wait } = await room();
  G.dungeon = {cantor:{engaged:true,phase:2}};
  step('boss');
  expect(audio.music).toBe('boss');
  G.dungeon.cantor.phase = 3;
  wait(1);
  expect(audio.music).toBe('boss_final');
  G.dungeon = null;
  G.boss = { id:'sleeper', active:true, phase:1 };
  wait(1);
  expect(audio.music).toBe('boss');
  G.boss.phase = 2;
  wait(1);
  expect(audio.music).toBe('boss_final');
  events.emit('fx:spawn', {kind:'uzur_heart', ...pos});
  expect(audio.music).toBe('none');
  G.boss.active = false;
  events.emit('fx:spawn', {kind:'uzur_settle', ...pos});
  events.emit('boss:defeated', {});
  step('victory');
  wait(7);
  expect(audio.music).toBe('none');
  wait(2);
  expect(audio.music).toBe('victory');
  events.emit('combat:state', { inCombat:true });
  expect(audio.music).toBe('combat');
  events.emit('combat:state', { inCombat:false });
  wait(61);
  expect(audio.music).toBe('explore');
});

test('a deliberate playback pin survives a quest action until explicitly released', async () => {
  const { director, audio, step } = await room();
  director.pinMusic('title');
  step('combat');
  expect(audio.music).toBe('title');
  director.pinMusic(null);
  expect(audio.music).toBe('combat');
});
