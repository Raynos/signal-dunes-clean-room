/**
 * The trailer soundtrack, rendered offline from the game's own audio code: its
 * score, its effect recipes and its mix, on an OfflineAudioContext. Nothing
 * recorded, nothing from outside the game: src/audio's AudioEngine (buses,
 * reverb, compressor, limiter), its Music (the score's states and their
 * arrangements) and its effect recipes (src/audio/sfx.ts), rendered by its own
 * BufferBank.
 *
 * Served by a Vite dev server as /tools/media/trailer/audio.html;
 * trailer/render.mjs calls `renderEdit('trailer-30', postUrl)` and the page posts a
 * 48 kHz 16-bit stereo WAV to serve.mjs. The edit (tempo, score states and
 * effect cues by beat) is trailer/cuts.json.
 *
 * The engine builds its own AudioContext on unlock, ticks its score from a
 * setInterval and renders its samples in a worker. All of that is wall-clock
 * or asynchronous, so from this page only (nothing in src changes): the
 * engine is handed a proxy of the offline context whose currentTime is wound
 * by hand and whose state reads 'running'; the interval is not started; the
 * worker is refused and every sample the bank lacks is rendered on the spot.
 */
import { AudioEngine } from '../../../src/audio/audio';
import { BufferBank } from '../../../src/audio/bank';
import { SFX } from '../../../src/audio/sfx';
import type { MusicState } from '../../../src/core/contracts';

const SR = 48000;
/** a score state takes this long to start after it is set: switch this much early */
const LEAD = 0.06;

interface Cue { at: number; sfx: string; gain?: number; pm?: number }
/**
 * a score state from beat `at`; `bpm` re-times its arrangement, so its bars sit on the edit's grid; `bed` lays a
 * low pulse under it on every beat (the fight music leaves open ground between its blows, which in a cut reads as
 * the sound dropping out)
 */
interface Music { at: number; state: string; bpm?: number; bed?: boolean }
interface Edit { beats: number; bpm?: number; music: Music[]; cues: Cue[] }

/** the parts of the score's bar and arrangement this page plays on */
interface Bar { i: number; hit(drum: string, beat: number, vel: number): void; n(inst: string, beat: number, midi: number, len: number, vel: number): void }
interface Arrangement { bpm: number; bar(b: Bar): void }
/** the bed: a drum on every beat, the low strings in eighths under it, on the score's own tonic */
const pulse = (b: Bar): void => {
  for (let k = 0; k < 8; k++) b.n('str', k / 2, b.i % 4 === 3 && k > 5 ? 39 : 38, 0.48, k % 2 ? 0.36 : 0.5);
  for (let k = 0; k < 4; k++) { b.hit('taiko', k, k ? 0.3 : 0.42); b.hit('tek', k + 0.5, 0.16); }
};

/** what the game's audio code must offer the renderer */
interface Sound {
  /** play effect `name` at `when` seconds on the context clock; false when it does not exist */
  cue(name: string, when: number, opts: { gain: number; pm: number }): boolean;
  /** switch the score to `state` now, and render it ahead until `until` seconds */
  music(m: Music, until: number): void;
}

// the bank renders on the main thread, at once: a sample asked for is a sample there
const bankGet = BufferBank.prototype.get;
BufferBank.prototype.get = function (this: BufferBank, key: string) {
  const have = bankGet.call(this, key);
  if (have) return have;
  const [k, name, n] = key.split(':');
  return this.renderNow(k === 's' ? 'sfx' : 'inst', name, Number(n));
};
BufferBank.prototype.request = function (this: BufferBank, kind: 'sfx' | 'inst', name: string, n: number, _prio: number, cb?: () => void) {
  this.renderNow(kind, name, n);
  if (cb) cb();
};

/**
 * The game's own mix on `ctx`, at trailer levels: the score a little louder
 * and the effects a little under it (in game the score sits under the world).
 */
function buildSound(ctx: OfflineAudioContext): Sound {
  let t = 0;
  const clock = new Proxy(ctx, {
    get(target, k) {
      if (k === 'currentTime') return t;
      if (k === 'state') return 'running';
      if (k === 'resume' || k === 'suspend') return () => Promise.resolve();
      const v = Reflect.get(target, k, target);
      return typeof v === 'function' ? v.bind(target) : v;
    },
    set(target, k, v) {
      if (k === 'onstatechange') return true;
      return Reflect.set(target, k, v, target);
    },
  });
  const w = window as unknown as Record<string, unknown>;
  const saved = { AudioContext: w.AudioContext, Worker: w.Worker, setInterval: w.setInterval };
  w.AudioContext = function () { return clock; };
  w.Worker = function () { throw new Error('no worker offline'); };
  w.setInterval = () => 0;
  const eng = new AudioEngine();
  try { eng.unlock(); } finally { Object.assign(w, saved); }
  eng.volumes = { master: 0.95, music: 0.8, sfx: 0.7 };
  eng.applyVolumes();
  const score = (eng as unknown as { score: { tick(): void; arrangementFor(state: string): Arrangement } }).score;
  // an edit may pin a state's tempo to its cut grid: this page's score only
  const tempo: Record<string, number> = {}, beds = new Set<string>();
  const arrangementFor = score.arrangementFor.bind(score);
  score.arrangementFor = (state) => {
    const arr = arrangementFor(state);
    if (!tempo[state] && !beds.has(state)) return arr;
    const bar = arr.bar;
    return {
      ...arr, ...(tempo[state] ? { bpm: tempo[state] } : {}),
      ...(beds.has(state) ? { bar(b: Bar) { bar.call(arr, b); pulse(b); } } : {}),
    };
  };
  // in play an effect pulls the score down to let it speak (to a third, for a bell); under a cut it only leans on it
  const duck = eng.duckMusic.bind(eng);
  eng.duckMusic = (amount, hold = 0.15) => duck(Math.min(amount, 0.3), Math.min(hold, 0.15));
  return {
    cue(name, when, o) {
      if (!(name in SFX)) return false;
      t = when;
      eng.play(name, { vol: o.gain, pitch: o.pm });
      return true;
    },
    music(m, until) {
      t = ctx.currentTime;
      if (m.bpm) tempo[m.state] = m.bpm;
      if (m.bed) beds.add(m.state);
      eng.setMusic(m.state as MusicState, 0.8);
      for (; t < until; t += 0.05) score.tick();
    },
  };
}

async function renderEdit(id: string, post: string): Promise<string> {
  const cuts = await (await fetch('./cuts.json')).json();
  const e: Edit = cuts.edits[id], beat = 60 / (e.bpm ?? cuts.bpm), len = e.beats * beat;
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * len), SR);
  const snd = buildSound(ctx);
  const missing: string[] = [];
  for (const c of e.cues) if (!snd.cue(c.sfx, Math.max(0, c.at * beat), { gain: c.gain ?? 1, pm: c.pm ?? 1 })) missing.push(c.sfx);
  // the score: each state from its beat to the next, switched on the audio clock
  const music = [...e.music].sort((a, b) => a.at - b.at);
  for (let i = 0; i < music.length; i++) {
    const m = music[i], at = Math.max(0, m.at * beat - LEAD), until = i + 1 < music.length ? music[i + 1].at * beat - LEAD : len;
    const go = (): void => snd.music(m, Math.max(until, at + 0.01));
    if (at <= 0) go();
    else void ctx.suspend((Math.round((at * SR) / 128) * 128) / SR).then(() => { go(); void ctx.resume(); });
  }
  const buf = await ctx.startRendering();
  // 16-bit PCM WAV
  const n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1);
  const out = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o: number, s: string): void => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, SR, true);
  out.setUint32(28, SR * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 4, true);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, L[i])), r = Math.max(-1, Math.min(1, R[i]));
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    out.setInt16(44 + i * 4, l * 32767, true); out.setInt16(46 + i * 4, r * 32767, true);
  }
  await fetch(post, { method: 'POST', body: new Blob([out.buffer]) });
  return JSON.stringify({ seconds: len, peakDb: Math.round(200 * Math.log10(peak + 1e-9)) / 10, missing });
}

(window as unknown as { renderEdit: typeof renderEdit }).renderEdit = renderEdit;
