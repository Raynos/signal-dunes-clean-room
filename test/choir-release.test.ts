import { afterEach, expect, it, vi } from 'vitest';
import { G } from '../src/core/g';
import { Undercroft } from '../src/dungeon/dungeon';

const previous = { audio: G.audio, spawner: G.spawner, ui: G.ui };
afterEach(() => { Object.assign(G, previous); });

it.each(['hall', 'stair', 'loft'])('lowers the %s chimes once on the last defeat and settles on Continue', room => {
  const d = new Undercroft();
  const index = ['hall', 'stair', 'loft'].indexOf(room);
  const play = vi.fn(), caption = vi.fn();
  let alive = 3;
  G.audio = { play } as any;
  G.ui = { hud: { caption } } as any;
  G.spawner = { countAlive: (tag: string) => tag === 'uc_' + room ? alive : 0 } as any;
  d.room = d.layout.rooms.find(r => r.id === room)!;
  d.state.spawned[room] = true;
  const step = (n: number) => {
    for (let i = 0; i < n; i++) {
      d.signals.update(1 / 60, d.state.chords);
      (d as any).updateRooms();
    }
  };
  const height = () => d.signals.rackHeight(index, !!d.state.cleared[room]);
  step(2);
  const raised = height();
  expect(raised).toBeGreaterThan(3.8);
  expect(raised + 6.474).toBeLessThan(d.room.ceilY - d.room.floorY);
  alive = 1;
  step(4);
  expect(d.chimeEnabled(index)).toBe(false);
  expect(height()).toBe(raised);
  expect(play).not.toHaveBeenCalled();
  alive = 0;
  step(1);
  expect(d.chimeEnabled(index)).toBe(true);
  expect(height()).toBe(raised);
  step(29);
  expect(height()).toBeCloseTo(raised / 2, 1);
  step(27);
  expect(height()).toBe(0);
  expect(play).toHaveBeenCalledExactlyOnceWith('choir_chain', expect.objectContaining({ y: d.room.floorY + 3.17 }));
  expect(caption).toHaveBeenCalledOnce();
  const save = d.state;
  (d as any).load(null);
  expect(height()).toBe(raised);
  (d as any).load(save);
  step(1);
  expect(height()).toBe(0);
  expect(play).toHaveBeenCalledOnce();
});
