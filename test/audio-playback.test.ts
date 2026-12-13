import { describe, expect, it } from 'vitest';
import { AudioPlayback } from '../src/audio/playback';

function context() {
  let now = 0;
  const resolve: (() => void)[] = [];
  const ctx = {
    state: 'suspended', resumes: 0, suspends: 0,
    resume() { this.resumes++; return new Promise<void>(done => resolve.push(done)); },
    async suspend() { this.suspends++; this.state = 'suspended'; },
  };
  const gate = new AudioPlayback(ctx, () => now);
  const wait = async (ms: number) => {
    now += ms;
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    gate.poll();
  };
  return { gate, ctx, wait, resolve };
}

describe('audio output activation', () => {
  it('waits for a gesture and coalesces duplicate events from the same touch', async () => {
    const { gate, ctx, wait } = context();
    await wait(4000);
    expect(ctx.resumes).toBe(0);
    expect(gate.gesture()).toBe(true);
    expect(gate.gesture()).toBe(false);
    expect(ctx.resumes).toBe(1);
    await wait(2300);
    expect(ctx.resumes).toBe(1);
    expect(gate.gesture()).toBe(true);
    expect(ctx.resumes).toBe(2);
  });

  it('suspends hidden output even when an older resume resolves late', async () => {
    const { gate, ctx, wait, resolve } = context();
    gate.gesture();
    gate.visibility(false);
    ctx.state = 'running';
    resolve.shift()!();
    await wait(400);
    expect(ctx.state).toBe('suspended');
    expect(ctx.suspends).toBe(1);
    expect(ctx.resumes).toBe(1);
    gate.visibility(true);
    expect(ctx.resumes).toBe(2);
  });

  it('backs off repeated interruption and starts fresh after output restores', async () => {
    const { gate, ctx, wait, resolve } = context();
    gate.gesture();
    resolve.shift()!();
    await wait(100);
    expect(ctx.resumes).toBe(1);
    await wait(120);
    expect(ctx.resumes).toBe(2);
    resolve.shift()!();
    await wait(219);
    expect(ctx.resumes).toBe(2);
    await wait(221);
    expect(ctx.resumes).toBe(3);
    ctx.state = 'running';
    gate.stateChanged();
    resolve.shift()!();
    await wait(1);
    ctx.state = 'interrupted';
    gate.stateChanged();
    expect(ctx.resumes).toBe(4);
  });
});
