// Buffer bank: owns every rendered AudioBuffer, a prioritised render queue, and the render
// worker. Falls back to time-sliced main-thread rendering if the worker cannot start.

import { renderRecipe } from './sfx';
import { renderInstrument } from './instruments';

export type JobKind = 'sfx' | 'inst';

interface Job {
  key: string;
  kind: JobKind;
  name: string;
  n: number;
  prio: number;
}

export interface BankEntry {
  buf: AudioBuffer;
  loop: boolean;
  /** performance.now() of the last get(), for LRU eviction. */
  used: number;
}

/** Priorities: lower = sooner. */
export const PRIO = { now: 0, music: 1, warm: 2, idle: 3, extra: 4 } as const;

export const sfxKey = (id: string, v: number) => `s:${id}:${v}`;
export const instKey = (name: string, midi: number) => `i:${name}:${midi}`;

const MAX_IN_FLIGHT = 2;
/** Soft memory budget for rendered buffers; least-recently-used ones beyond it are dropped. */
export const BANK_BUDGET = { bytes: 48e6, minIdleMs: 20000 };
/** Main-thread fallback budget per slice (ms). */
const SLICE_MS = 6;

export class BufferBank {
  private ctx: AudioContext;
  private ready = new Map<string, BankEntry>();
  private queued = new Map<string, Job>();
  private inFlight = new Map<string, Job>();
  private waiters = new Map<string, (() => void)[]>();
  private failed = new Set<string>();
  private worker: Worker | null = null;
  private workerOk = false;
  private fallbackTimer = 0;
  /** Bytes held, for stats. */
  bytes = 0;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    try {
      this.worker = new Worker(new URL('./renderWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => this.onResult(e.data);
      this.worker.onerror = (e) => {
        console.warn('[audio] render worker failed, rendering on main thread', e.message);
        e.preventDefault?.();
        this.killWorker();
      };
      this.workerOk = true;
    } catch (err) {
      console.warn('[audio] no render worker, rendering on main thread', err);
      this.workerOk = false;
    }
  }

  get(key: string): BankEntry | undefined {
    const e = this.ready.get(key);
    if (e) e.used = performance.now();
    return e;
  }
  has(key: string): boolean {
    return this.ready.has(key);
  }

  /** Queue a render (or raise its priority). `cb` runs once the buffer exists. */
  request(kind: JobKind, name: string, n: number, prio: number, cb?: () => void): void {
    const key = kind === 'sfx' ? sfxKey(name, n) : instKey(name, n);
    if (this.ready.has(key)) {
      if (cb) cb();
      return;
    }
    if (this.failed.has(key)) return;
    if (cb) {
      const w = this.waiters.get(key);
      if (w) w.push(cb);
      else this.waiters.set(key, [cb]);
    }
    if (this.inFlight.has(key)) return;
    const q = this.queued.get(key);
    if (q) {
      if (prio < q.prio) q.prio = prio;
    } else {
      this.queued.set(key, { key, kind, name, n, prio });
    }
    this.pump();
  }

  /** Render immediately on the main thread (short sounds only: used when a play can't wait). */
  renderNow(kind: JobKind, name: string, n: number): BankEntry | undefined {
    const key = kind === 'sfx' ? sfxKey(name, n) : instKey(name, n);
    const have = this.ready.get(key);
    if (have) return have;
    try {
      const r = kind === 'sfx' ? renderRecipe(name, n) : renderInstrument(name, n);
      if (!r) {
        this.failed.add(key);
        return undefined;
      }
      this.queued.delete(key);
      this.store(key, r.data, r.sr, 'loop' in r ? !!r.loop : false);
      return this.ready.get(key);
    } catch (err) {
      console.warn('[audio] render failed', key, err);
      this.failed.add(key);
      return undefined;
    }
  }

  /** Is anything pending (for idle-warm pacing)? */
  get pending(): number {
    return this.queued.size + this.inFlight.size;
  }

  private takeNext(): Job | null {
    let best: Job | null = null;
    for (const j of this.queued.values()) if (!best || j.prio < best.prio) best = j;
    if (best) this.queued.delete(best.key);
    return best;
  }

  private pump(): void {
    if (this.workerOk && this.worker) {
      while (this.inFlight.size < MAX_IN_FLIGHT) {
        const j = this.takeNext();
        if (!j) break;
        this.inFlight.set(j.key, j);
        this.worker.postMessage({ key: j.key, kind: j.kind, name: j.name, n: j.n });
      }
      return;
    }
    if (!this.fallbackTimer && this.queued.size) {
      this.fallbackTimer = window.setTimeout(() => this.fallbackSlice(), 16) as unknown as number;
    }
  }

  private fallbackSlice(): void {
    this.fallbackTimer = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < SLICE_MS) {
      const j = this.takeNext();
      if (!j) break;
      this.renderNow(j.kind, j.name, j.n);
      this.flush(j.key);
    }
    if (this.queued.size) this.pump();
  }

  private onResult(msg: { key: string; data?: Float32Array; sr?: number; loop?: boolean; error?: string }): void {
    const j = this.inFlight.get(msg.key);
    this.inFlight.delete(msg.key);
    if (msg.data && msg.sr) {
      try {
        this.store(msg.key, msg.data, msg.sr, !!msg.loop);
      } catch (err) {
        console.warn('[audio] buffer create failed', msg.key, err);
        this.failed.add(msg.key);
      }
    } else if (j) {
      console.warn('[audio] render failed', msg.key, msg.error);
      this.failed.add(msg.key);
    }
    this.flush(msg.key);
    this.pump();
  }

  private store(key: string, data: Float32Array, sr: number, loop: boolean): void {
    const buf = this.ctx.createBuffer(1, data.length, sr);
    if (buf.copyToChannel) buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    else buf.getChannelData(0).set(data);
    const previous = this.ready.get(key);
    this.ready.set(key, { buf, loop, used: performance.now() });
    this.bytes += (data.length - (previous?.buf.length ?? 0)) * 4;
    if (this.bytes > BANK_BUDGET.bytes) this.evict();
  }

  /** Drop least-recently-used buffers until under budget (they re-render on demand). */
  private evict(): void {
    const now = performance.now();
    const cands: [string, BankEntry][] = [];
    for (const kv of this.ready) if (now - kv[1].used > BANK_BUDGET.minIdleMs) cands.push(kv);
    cands.sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of cands) {
      if (this.bytes <= BANK_BUDGET.bytes * 0.85) break;
      this.ready.delete(k);
      this.bytes -= e.buf.length * 4;
    }
  }

  private flush(key: string): void {
    const w = this.waiters.get(key);
    if (!w) return;
    this.waiters.delete(key);
    for (const cb of w) {
      try {
        cb();
      } catch (err) {
        console.warn('[audio] waiter threw', err);
      }
    }
  }

  private killWorker(): void {
    this.workerOk = false;
    try {
      this.worker?.terminate();
    } catch {
      /* ignore */
    }
    this.worker = null;
    // Re-queue anything that was in flight.
    for (const j of this.inFlight.values()) this.queued.set(j.key, j);
    this.inFlight.clear();
    this.pump();
  }
}
