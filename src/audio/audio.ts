// AudioEngine: the one AudioContext, the bus graph, one-shot voices with cheap manual spatialisation
// (distance gain + equal-power pan + distance low-pass), keyed loops, ambience and the score.
//
// Graph:
//   voices ─┬─> sfxBus ──┐
//           └─> verbSend ┼─> world ─> pauseLP ─> master ─> comp ─> limiter ─> out
//   ambience ─> ambBus ──┤
//   score ─> musicDuck ─> musicBus ┘          uiBus ─> master (skips pause filter)
//   verbSend ─> smallIn ─> convolver(small) ─┐
//            └> largeIn ─> convolver(large) ─┴─> verbReturn ─> world
//
// Nothing is created until unlock() (iOS requires a user gesture). Every public method is
// exception-safe: audio must never break the game loop.

import type { AudioApi, LoopHandle, MusicState, PlayOpts } from '../core/contracts';
import { BufferBank, PRIO, sfxKey } from './bank';
import { SFX, SFX_IDS, varCount } from './sfx';
import type { Recipe } from './sfx';
import { FIRST_SCORE_SCENE, Music, type ScoreScene } from './music';
import { Ambience } from './ambience';
import type { AmbLayer } from './ambience';
import { AudioPlayback } from './playback';

export type ReverbSpace = 'open' | 'canyon' | 'cave';

/** Tunables (change at runtime from the console via G.audio.tune). */
export const AUDIO_TUNE = {
  maxVoices: 28,
  /** Normal sounds: full gain inside this radius (m). */
  refDist: 2.5,
  /** Ambience bus relative to the sfx volume. */
  ambience: 0.8,
  /** iOS: 'playback' plays through the silent switch; 'ambient' respects it. */
  session: 'ambient' as 'playback' | 'ambient' | 'auto',
  /** Wait for a long sound's first render at most this long before dropping the play (s). */
  lateLimit: 0.35,
};

/** Sounds that travel at the speed of sound (heard later the farther away). */
const SOS = new Set(['rifle_shot', 'thunder_near', 'thunder_far']);
const NOTIFICATION = new Set(['coin', 'xp_tick', 'level_up', 'loot_common', 'loot_rare', 'loot_epic',
  'quest_accept', 'quest_progress', 'quest_complete', 'discover', 'happening_horn']);

const SPACES: Record<ReverbSpace, [number, number, number]> = {
  // [small-room in, large-space in, overall send]
  open: [0.9, 0.0, 0.9],
  canyon: [0.4, 0.75, 1.1],
  cave: [0.15, 1.2, 1.4],
};

// Unity gain through the quiet part of the mix. A soft knee rounds loud transients
// without a DynamicsCompressor's automatic make-up gain lifting the whole soundfield.
function quietPeakCurve(): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: 2049 }, (_, i) => {
    const sample = i / 1024 - 1;
    const level = Math.abs(sample);
    const knee = .225, room = .30;
    return level <= knee ? sample : Math.sign(sample) * (knee + room * (1 - Math.exp(-(level - knee) / room)));
  });
}

interface Voice {
  id: string;
  src: AudioBufferSourceNode;
  head: GainNode;
  nodes: AudioNode[];
  gain: number;
  priority: number;
  start: number;
  end: number;
  done: boolean;
  needsFocus: boolean;
  position?: VoicePosition;
}

interface VoicePosition {
  x: number;
  y: number;
  z: number;
  level: number;
  pan?: StereoPannerNode;
  filter?: BiquadFilterNode;
  lastPan?: number;
  lastCutoff?: number;
}

class LoopVoice implements LoopHandle {
  readonly id: string;
  readonly key: string;
  vol = 1;
  pitch = 1;
  x = 0;
  y = 0;
  z = 0;
  spatial = false;
  alive = true;
  src: AudioBufferSourceNode | null = null;
  g: GainNode | null = null;
  pn: StereoPannerNode | null = null;
  f: BiquadFilterNode | null = null;
  send: GainNode | null = null;
  lastG = -1;
  lastPan = 9;
  lastLp = -1;
  lastRate = -1;
  requested = false;
  private eng: AudioEngine;

  constructor(eng: AudioEngine, id: string, key: string) {
    this.eng = eng;
    this.id = id;
    this.key = key;
  }
  set(vol: number, pitch?: number): void {
    if (Number.isFinite(vol)) this.vol = vol < 0 ? 0 : vol;
    if (pitch !== undefined && Number.isFinite(pitch) && pitch > 0.05) this.pitch = Math.min(4, pitch);
  }
  setPos(x: number, y: number, z: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    this.x = x;
    this.y = y;
    this.z = z;
    this.spatial = true;
  }
  stop(fade = 0.3): void {
    if (!this.alive) return;
    this.alive = false;
    this.eng._stopLoop(this, Number.isFinite(fade) ? Math.max(0.01, fade) : 0.3);
  }
}

const NOOP_LOOP: LoopHandle = { set() {}, setPos() {}, stop() {} };

export class AudioEngine implements AudioApi {
  volumes = { master: 0.9, music: 0.55, sfx: 0.9 };
  readonly tune = AUDIO_TUNE;

  private ctx: AudioContext | null = null;
  private bank: BufferBank | null = null;
  private score: Music | null = null;
  private amb: Ambience | null = null;
  private playback: AudioPlayback | null = null;

  private master!: GainNode;
  private peakDry!: GainNode;
  private peakWet!: GainNode;
  private world!: GainNode;
  private pauseLP!: BiquadFilterNode;
  private sfxBus!: GainNode;
  private uiBus!: GainNode;
  private notices!: GainNode;
  private ambBus!: GainNode;
  private musicBus!: GainNode;
  private musicDuck!: GainNode;
  private musicWetBus!: GainNode;
  private musicWetDuck!: GainNode;
  private sfxWetBus!: GainNode;
  private ambWetBus!: GainNode;
  private ambFocus!: GainNode;
  private ambWetFocus!: GainNode;
  private uiFocus!: GainNode;
  private roomResonance!: GainNode;
  private verbSend!: GainNode;
  private smallIn!: GainNode;
  private largeIn!: GainNode;
  private hasPanner = true;

  private voices: Voice[] = [];
  private lastPlay = new Map<string, number>();
  private loops = new Map<string, LoopVoice>();
  private loopList: LoopVoice[] = [];
  private warned = new Set<string>();
  private lis = { x: 0, y: 0, z: 0, yaw: 0 };
  private ambTarget: Partial<Record<AmbLayer, number>> = {};
  private space: ReverbSpace = 'open';
  private paused = false;
  private mono = false;
  private silent = false;
  private quietRoom = false;
  private pageVisible = true;
  private protectPeaks = false;
  private playInSilentMode = false;
  private timer = 0;
  private lastUpdate = -1e9;
  private nextSpatialUpdate = 0;

  // Music: a director drives `auto`; a direct setMusic pins until released.
  private autoMusic: MusicState | null = null;
  private pin: MusicState | null = null;
  private lastFade = 2;
  private scoreScene: Readonly<ScoreScene> = FIRST_SCORE_SCENE;
  private musicDip = 1;
  private musicRestoreAt = 0;
  private focusRestoreAt = 0;

  // Scratch spatial result (no per-play allocation for the math).
  private _g = 0;
  private _pan = 0;
  private _lp = 20000;
  private _d = 0;

  constructor() {
    if (typeof window === 'undefined') return;
    const gesture = (event: Event) => {
      if (!event.isTrusted || (event.type === 'pointerdown' && (event as PointerEvent).pointerType === 'touch')) return;
      if (event.type === 'keydown' && (event as KeyboardEvent).repeat) return;
      if (!this.ctx || this.ctx.state !== 'running') this.unlock();
    };
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
      window.addEventListener(ev, gesture, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => this.updateVisibility());
    window.addEventListener('pagehide', () => {
      this.pageVisible = false;
      this.updateVisibility();
    });
    window.addEventListener('pageshow', () => {
      this.pageVisible = true;
      this.updateVisibility();
    });
  }

  // -------------------------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------------------------

  get unlocked(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  unlock(): void {
    try {
      if (!this.pageVisible || document.hidden) return;
      const fresh = !this.ctx;
      if (fresh) this.create();
      const ctx = this.ctx;
      if (!ctx) return;
      const prime = this.playback?.gesture();
      if (!fresh && !prime) return;
      // iOS: starting any source inside the gesture is what actually unlocks output.
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.onended = () => s.disconnect();
      s.start(0);
    } catch (err) {
      this.warnOnce('unlock', err);
    }
  }

  private create(): void {
    const AC: typeof AudioContext | undefined = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) {
      this.warnOnce('noctx', 'WebAudio unavailable');
      return;
    }
    this.applySessionMode();
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.playback = new AudioPlayback(ctx);
    this.hasPanner = typeof ctx.createStereoPanner === 'function';

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.005;
    comp.release.value = 0.25;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.1;
    this.peakDry = ctx.createGain();
    this.peakWet = ctx.createGain();
    const shape = ctx.createWaveShaper();
    shape.curve = quietPeakCurve();
    comp.connect(this.peakDry);
    comp.connect(shape);
    shape.connect(this.peakWet);
    this.peakDry.connect(lim);
    this.peakWet.connect(lim);
    this.applyPeakProtection(true);
    this.master = ctx.createGain();
    // Mix once, downstream of spatial audio, music, stereo impulses and UI.
    this.master.channelCountMode = 'explicit';
    this.master.channelInterpretation = 'speakers';
    this.master.channelCount = this.mono ? 1 : 2;
    this.master.connect(comp);
    lim.connect(ctx.destination);

    this.pauseLP = ctx.createBiquadFilter();
    this.pauseLP.type = 'lowpass';
    this.pauseLP.frequency.value = this.paused ? 900 : 20000;
    this.pauseLP.Q.value = 0.5;
    this.pauseLP.connect(this.master);
    this.world = ctx.createGain();
    this.world.gain.value = this.worldLevel();
    this.world.connect(this.pauseLP);
    this.roomResonance = ctx.createGain();
    this.roomResonance.gain.value = this.quietRoom ? 0 : 1;
    this.roomResonance.connect(this.world);

    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.world);
    this.ambBus = ctx.createGain();
    this.ambFocus = ctx.createGain();
    this.ambBus.connect(this.ambFocus);
    this.ambFocus.connect(this.roomResonance);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.roomResonance);
    this.musicDuck = ctx.createGain();
    this.musicDuck.connect(this.musicBus);
    this.uiBus = ctx.createGain();
    this.notices = ctx.createGain();
    this.notices.gain.value = this.silent || this.quietRoom ? 0 : 1;
    this.notices.connect(this.uiBus);
    this.uiFocus = ctx.createGain();
    this.uiBus.connect(this.uiFocus);
    this.uiFocus.connect(this.master);

    // Reverb: two generated impulses, crossfaded by space.
    this.verbSend = ctx.createGain();
    this.sfxWetBus = ctx.createGain();
    this.ambWetBus = ctx.createGain();
    this.ambWetFocus = ctx.createGain();
    this.musicWetBus = ctx.createGain();
    this.musicWetDuck = ctx.createGain();
    this.sfxWetBus.connect(this.verbSend);
    this.ambWetBus.connect(this.ambWetFocus);
    this.ambWetFocus.connect(this.verbSend);
    this.musicWetDuck.connect(this.musicWetBus);
    this.musicWetBus.connect(this.verbSend);
    this.smallIn = ctx.createGain();
    this.largeIn = ctx.createGain();
    const ret = ctx.createGain();
    ret.gain.value = 0.7;
    ret.connect(this.roomResonance);
    this.verbSend.connect(this.smallIn);
    this.verbSend.connect(this.largeIn);
    try {
      const small = ctx.createConvolver();
      small.buffer = makeImpulse(ctx, 1.1, 0.28, 0.008, 9000, 2500, [[0.045, 0.35], [0.09, 0.2]]);
      this.smallIn.connect(small);
      small.connect(ret);
      const large = ctx.createConvolver();
      large.buffer = makeImpulse(ctx, 2.8, 0.85, 0.02, 6000, 900, [[0.07, 0.5], [0.14, 0.35], [0.23, 0.28], [0.36, 0.2], [0.52, 0.12]]);
      this.largeIn.connect(large);
      large.connect(ret);
    } catch (err) {
      this.warnOnce('verb', err);
    }
    this.applySpace(0.01);
    this.applyVolumes();

    this.bank = new BufferBank(ctx);
    this.score = new Music(ctx, this.musicDuck, this.musicWetDuck, this.bank);
    this.score.setScene(this.scoreScene);
    this.amb = new Ambience(ctx, this.ambBus, this.bank, (id, vol, pan, dist) => this.playAmbient(id, vol, pan, dist));
    this.amb.set(this.ambTarget);

    ctx.onstatechange = () => this.playback?.stateChanged();
    // Scheduler + iOS 'interrupted' recovery; independent of the game loop's update().
    this.timer = window.setInterval(() => {
      try {
        if (ctx.state === 'running') this.score?.tick();
        else this.playback?.poll();
      } catch (err) {
        this.warnOnce('tick', err);
      }
    }, 100);

    this.applyMusic(this.lastFade);
    this.warm();
  }

  private updateVisibility(): void {
    this.playback?.visibility(this.pageVisible && !document.hidden);
  }

  /** Warm one critical variation per sound. Unheard long effects stay outside the title's bank. */
  private warm(): void {
    const bank = this.bank;
    if (!bank) return;
    const ids = [...SFX_IDS].sort((a, b) => (SFX[a].pri ?? 3) - (SFX[b].pri ?? 3));
    for (const id of ids) {
      if ((SFX[id].pri ?? 3) <= 1) bank.request('sfx', id, 0, PRIO.warm);
    }
    this.prewarmSounds(['wind_loop', 'amb_whistle', 'singer_song']);
    this.score?.prewarm('explore', PRIO.idle);
  }

  prewarmSounds(ids: readonly string[], priority: number = PRIO.warm): void {
    for (const id of ids) if (SFX[id]) this.bank?.request('sfx', id, 0, priority);
  }

  // -------------------------------------------------------------------------------------------
  // Mix
  // -------------------------------------------------------------------------------------------

  applyVolumes(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volumes;
      const c = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1.5, x)) : 1);
      this.master.gain.setTargetAtTime(c(v.master), now, 0.03);
      for (const bus of [this.musicBus, this.musicWetBus]) bus.gain.setTargetAtTime(c(v.music), now, .03);
      for (const bus of [this.sfxBus, this.sfxWetBus]) bus.gain.setTargetAtTime(c(v.sfx), now, .03);
      this.uiBus.gain.setTargetAtTime(c(v.sfx), now, 0.03);
      for (const bus of [this.ambBus, this.ambWetBus]) bus.gain.setTargetAtTime(c(v.sfx) * AUDIO_TUNE.ambience, now, .03);
    } catch (err) {
      this.warnOnce('vol', err);
    }
  }

  /** Crossfade the shared reverb between open desert, canyon and cave. */
  setSpace(space: ReverbSpace, fade = 2): void {
    if (space === this.space || !SPACES[space]) return;
    this.space = space;
    this.applySpace(fade);
  }
  get reverbSpace(): ReverbSpace {
    return this.space;
  }
  private applySpace(fade: number): void {
    if (!this.ctx) return;
    const [s, l, send] = SPACES[this.space];
    const now = this.ctx.currentTime;
    const tc = Math.max(0.01, fade / 3);
    this.smallIn.gain.setTargetAtTime(s, now, tc);
    this.largeIn.gain.setTargetAtTime(l, now, tc);
    this.verbSend.gain.setTargetAtTime(send, now, tc);
  }

  /** Also valid before the first user gesture creates the audio graph. */
  setMono(on: boolean): void {
    this.mono = on;
    if (this.master) this.master.channelCount = on ? 1 : 2;
  }

  setPeakProtection(on: boolean): void {
    if (on === this.protectPeaks) return;
    this.protectPeaks = on;
    this.applyPeakProtection(false);
  }

  private applyPeakProtection(immediate: boolean): void {
    if (!this.ctx || !this.peakDry || !this.peakWet) return;
    const wet = this.protectPeaks ? 1 : 0;
    const now = this.ctx.currentTime;
    const change = (control: AudioParam, value: number) => {
      if (immediate) control.value = value;
      else control.setTargetAtTime(value, now, .045);
    };
    change(this.peakDry.gain, 1 - wet);
    change(this.peakWet.gain, wet);
  }

  setPlayInSilentMode(on: boolean): void {
    if (this.playInSilentMode === on) return;
    this.playInSilentMode = on;
    if (this.ctx) this.applySessionMode();
  }

  private applySessionMode(): void {
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = this.playInSilentMode ? 'playback' : AUDIO_TUNE.session;
    } catch { /* optional browser capability */ }
  }

  private worldLevel() {
    return this.silent ? 0 : this.paused ? 0.6 : 1;
  }

  /** A missing fifth note cuts the room, including reverb tails. Leave menu feedback live. */
  setSilence(on: boolean): void {
    if (on === this.silent) return;
    this.silent = on;
    if (this.ctx) {
      this.world.gain.setTargetAtTime(this.worldLevel(), this.ctx.currentTime, on ? .012 : .14);
      this.updateNotices();
    }
  }

  /** A still room can lose its reverberance and air while the player's dry contacts remain audible. */
  setQuietRoom(on: boolean): void {
    if (on === this.quietRoom) return;
    this.quietRoom = on;
    if (this.ctx) {
      this.roomResonance.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, on ? .018 : .22);
      this.updateNotices();
    }
  }

  private updateNotices(): void {
    const quiet = this.silent || this.quietRoom;
    this.notices.gain.setTargetAtTime(quiet ? 0 : 1, this.ctx!.currentTime, quiet ? .009 : .14);
  }

  /** Muffle the world (not UI) while a menu/pause is up. */
  setPaused(p: boolean): void {
    if (p === this.paused) return;
    this.paused = p;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.pauseLP.frequency.setTargetAtTime(p ? 900 : 20000, now, p ? 0.08 : 0.2);
    this.world.gain.setTargetAtTime(this.worldLevel(), now, 0.1);
  }

  /** Dip the music briefly under a loud moment (0..1). */
  duckMusic(amount: number, hold = 0.15): void {
    if (!this.ctx || !(amount > 0)) return;
    const now = this.ctx.currentTime;
    const dip = 1 - .69 * Math.min(1, amount);
    this.musicDip = now < this.musicRestoreAt ? Math.min(this.musicDip, dip) : dip;
    this.musicRestoreAt = Math.max(this.musicRestoreAt, now + hold + amount * .25);
    this.duck([this.musicDuck, this.musicWetDuck], this.musicDip, now, this.musicRestoreAt);
  }

  /** One decision wins over wind, trade sounds and the notification layer. */
  focusCue(hold: number): void {
    if (!this.ctx || !(hold > 0)) return;
    const now = this.ctx.currentTime;
    this.focusRestoreAt = Math.max(this.focusRestoreAt, now + Math.min(8, hold));
    this.duckMusic(1, hold);
    this.duck([this.ambFocus, this.ambWetFocus], .39, now, this.focusRestoreAt);
    this.duck([this.uiFocus], .52, now, this.focusRestoreAt);
  }

  private duck(nodes: GainNode[], target: number, now: number, restoreAt: number) {
    for (const { gain } of nodes) {
      if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now);
      else {
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(gain.value, now);
      }
      gain.setTargetAtTime(target, now, .019);
      gain.setTargetAtTime(1, restoreAt, .27);
    }
  }

  setListener(x: number, y: number, z: number, yaw: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(yaw)) return;
    const L = this.lis;
    L.x = x;
    L.y = y;
    L.z = z;
    L.yaw = yaw;
  }

  get listener(): Readonly<{ x: number; y: number; z: number; yaw: number }> {
    return this.lis;
  }

  // -------------------------------------------------------------------------------------------
  // Music / ambience
  // -------------------------------------------------------------------------------------------

  get music(): MusicState {
    return this.pin ?? this.autoMusic ?? 'none';
  }

  /** Direct call pins a state; 'none' releases the pin back to the director (or silence). */
  setMusic(state: MusicState, fade = 2): void {
    if (state === 'none' && this.autoMusic !== null) this.pin = null;
    else this.pin = state;
    this.lastFade = fade;
    this.applyMusic(fade);
  }

  /** Director: pin (or with null, release) regardless of 'none' semantics. */
  pinMusic(state: MusicState | null, fade = 2): void {
    this.pin = state;
    this.lastFade = fade;
    this.applyMusic(fade);
  }

  /** Director's automatically resolved state (lower priority than a pin). */
  setAutoMusic(state: MusicState, fade = 2): void {
    if (state === this.autoMusic) return;
    this.autoMusic = state;
    this.lastFade = fade;
    this.applyMusic(fade);
  }

  setScoreScene(scene: Readonly<ScoreScene>): void {
    this.scoreScene = scene;
    this.score?.setScene(scene);
  }

  private applyMusic(fade: number): void {
    try {
      this.score?.set(this.music, fade);
    } catch (err) {
      this.warnOnce('music', err);
    }
  }

  setAmbience(a: Partial<{ wind: number; storm: number; town: number; cave: number; water: number; night: number; heat: number }>): void {
    Object.assign(this.ambTarget, a);
    this.amb?.set(a);
  }

  // -------------------------------------------------------------------------------------------
  // One-shots
  // -------------------------------------------------------------------------------------------

  play(id: string, o?: PlayOpts): void {
    try {
      const R = SFX[id];
      if (!R) {
        this.warnOnce('id:' + id, `unknown sound id "${id}"`);
        return;
      }
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running' || !this.bank) return;
      const notice = !!R.ui && NOTIFICATION.has(id);
      if (notice && (this.silent || this.quietRoom)) return;
      const bus = notice ? this.notices : R.ui ? this.uiBus : this.sfxBus;
      const now = ctx.currentTime;
      const last = this.lastPlay.get(id);
      if (last !== undefined && now - last < (R.gap ?? 0.025)) return;

      const level = (o?.vol ?? 1) * (R.vol ?? 1) * (1 + (Math.random() * 2 - 1) * .08);
      let g = level;
      let pan = 0;
      let lp = 20000;
      let position: VoicePosition | undefined;
      let delay = o?.delay && o.delay > 0 && Number.isFinite(o.delay) ? Math.min(o.delay, 10) : 0;
      if (!R.ui && o && o.x !== undefined && o.z !== undefined) {
        const y = o.y ?? this.lis.y;
        this.spatial(R, o.x, y, o.z);
        g *= this._g;
        pan = this._pan;
        lp = this._lp;
        if (R.dur >= 1.4 && this._g > 0) position = { x: o.x, y, z: o.z, level };
        if (SOS.has(id) && this._d > 30) delay += Math.min(2.5, this._d / 343);
      }
      if (!(g > 0.003)) return;
      const rate = (o?.pitch && Number.isFinite(o.pitch) ? Math.max(0.1, Math.min(4, o.pitch)) : 1) * (1 + (Math.random() * 2 - 1) * (R.pv ?? 0.04));

      const n = varCount(R);
      let v = Math.floor(Math.random() * n);
      let e = this.bank.get(sfxKey(id, v));
      if (!e) {
        this.bank.request('sfx', id, v, PRIO.extra);
        for (let k = 0; k < n && !e; k++) {
          e = this.bank.get(sfxKey(id, k));
          if (e) v = k;
        }
      }
      if (!e) {
        if (R.dur <= 0.8) e = this.bank.renderNow('sfx', id, 0);
        else {
          const t0 = now;
          this.bank.request('sfx', id, 0, PRIO.now, () => {
            const c = this.ctx;
            if (!c || c.currentTime - t0 > Math.max(AUDIO_TUNE.lateLimit, delay)) return;
            const e2 = this.bank?.get(sfxKey(id, 0));
            if (e2) this.startVoice(id, R, e2.buf, g, pan, lp, rate, Math.max(0, t0 + delay - c.currentTime), R.ui ? 0 : R.send ?? 0.12, bus, position);
          });
          return;
        }
      }
      if (!e) return;
      this.lastPlay.set(id, now);
      this.startVoice(id, R, e.buf, g, pan, lp, rate, delay, R.ui ? 0 : R.send ?? 0.12, bus, position);
    } catch (err) {
      this.warnOnce('play:' + id, err);
    }
  }

  /** Ambience one-shot at a fake bearing/distance around the listener (no world position). */
  private playAmbient(id: string, vol: number, pan: number, dist: number): void {
    const R = SFX[id];
    const ctx = this.ctx;
    if (!R || !ctx || ctx.state !== 'running' || !this.bank) return;
    const e = this.bank.get(sfxKey(id, Math.floor(Math.random() * varCount(R)))) ?? this.bank.get(sfxKey(id, 0));
    if (!e) {
      this.bank.request('sfx', id, 0, PRIO.warm);
      return;
    }
    const lp = Math.max(900, 16000 * Math.exp(-dist / 40));
    this.startVoice(id, R, e.buf, vol * (R.vol ?? 1), pan, lp, 1 + (Math.random() - 0.5) * 0.08, 0, 0.35, this.ambBus);
  }

  private startVoice(id: string, R: Recipe, buf: AudioBuffer, g: number, pan: number, lp: number, rate: number, delay: number, send: number, bus: AudioNode, position?: VoicePosition): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const priority = R.focus ? 2 : R.ui || bus === this.ambBus ? -1 : 0;
    if (!this.makeRoom(id, R, g, priority, now)) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const head = ctx.createGain();
    head.gain.value = g;
    src.connect(head);
    const nodes: AudioNode[] = [head];
    let tail: AudioNode = head;
    if (lp < 15000 || position) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      f.Q.value = 0.4;
      tail.connect(f);
      tail = f;
      nodes.push(f);
      if (position) { position.filter = f; position.lastCutoff = lp; }
    }
    if ((pan !== 0 || position) && this.hasPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      tail.connect(p);
      tail = p;
      nodes.push(p);
      if (position) { position.pan = p; position.lastPan = pan; }
    }
    tail.connect(bus);
    if (send > 0.001) {
      const s = ctx.createGain();
      s.gain.value = send;
      tail.connect(s);
      s.connect(bus === this.ambBus ? this.ambWetBus : this.sfxWetBus);
      nodes.push(s);
    }
    const t = now + delay;
    const voice: Voice = { id, src, head, nodes, gain: g, priority, start: t, end: t + buf.duration / rate, done: false, needsFocus: delay >= .1 && !!(R.focus || R.duck), position };
    src.onended = () => {
      voice.done = true;
    };
    src.start(t);
    this.voices.push(voice);
    if (delay < .1) this.protectVoice(R, g);
  }

  private protectVoice(R: Recipe, gain: number) {
    if (R.focus && gain > .055) this.focusCue(R.focus);
    else if (R.duck && gain > .17) this.duckMusic(R.duck * Math.min(1, gain));
  }

  private moveVoice(voice: Voice, now: number): void {
    const p = voice.position;
    if (!p || voice.done || voice.end <= now) return;
    this.spatial(SFX[voice.id], p.x, p.y, p.z);
    const level = this._g * p.level;
    if (Math.abs(level - voice.gain) > .004) {
      voice.gain = level;
      voice.head.gain.setTargetAtTime(level, now, .06);
    }
    if (level < .004) return;
    if (p.pan && Math.abs(this._pan - (p.lastPan ?? 0)) > .025) {
      p.lastPan = this._pan;
      p.pan.pan.setTargetAtTime(this._pan, now, .045);
    }
    if (p.filter && Math.abs(this._lp - (p.lastCutoff ?? 0)) > 250) {
      p.lastCutoff = this._lp;
      p.filter.frequency.setTargetAtTime(this._lp, now, .07);
    }
  }

  /** Voice limiting: per-id cap, then global cap stealing the quietest / most-finished voice. */
  private makeRoom(id: string, R: Recipe, g: number, priority: number, now: number): boolean {
    const vs = this.voices;
    const cap = R.max ?? 4;
    let count = 0;
    let oldest: Voice | null = null;
    let active = 0;
    let weakest: Voice | null = null;
    let weakScore = Infinity;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (v.done || v.end < now) continue;
      active++;
      if (v.id === id) {
        count++;
        if (!oldest || v.start < oldest.start) oldest = v;
      }
      const remain = (v.end - now) / Math.max(0.05, v.end - v.start);
      const score = v.gain * Math.min(1, remain * 1.5);
      if (!weakest || v.priority < weakest.priority || (v.priority === weakest.priority && score < weakScore)) {
        weakScore = score;
        weakest = v;
      }
    }
    if (count >= cap && oldest) {
      if (g < oldest.gain * 0.5) return false;
      this.steal(oldest, now);
      active--;
    }
    if (active >= AUDIO_TUNE.maxVoices) {
      if (!weakest || weakest.priority > priority || (weakest.priority === priority && weakScore > g)) return false;
      this.steal(weakest, now);
    }
    return true;
  }

  private steal(v: Voice, now: number): void {
    try {
      v.head.gain.cancelScheduledValues(now);
      v.head.gain.setValueAtTime(v.head.gain.value, now);
      v.head.gain.linearRampToValueAtTime(0, now + 0.03);
      v.src.stop(now + 0.04);
    } catch {
      /* ignore */
    }
    v.end = now + 0.04;
    v.done = true;
  }

  /** Distance gain / pan / low-pass for a world position into the scratch fields. */
  private spatial(R: Recipe | undefined, x: number, y: number, z: number): void {
    const L = this.lis;
    const dx = x - L.x;
    const dy = y - L.y;
    const dz = z - L.z;
    const dh = Math.sqrt(dx * dx + dz * dz);
    const d = Math.sqrt(dh * dh + dy * dy);
    this._d = d;
    const far = R?.far ?? 120;
    if (!Number.isFinite(d) || d >= far) {
      this._g = 0;
      return;
    }
    const huge = far >= 300;
    const ref = R?.ref ?? (huge ? 12 : AUDIO_TUNE.refDist);
    let g = d <= ref ? 1 : Math.pow(ref / d, huge ? 0.65 : 1);
    const f0 = far * 0.7;
    if (d > f0) {
      const t = (d - f0) / (far - f0);
      g *= 1 - t * t * (3 - 2 * t);
    }
    const sy = Math.sin(L.yaw);
    const cy = Math.cos(L.yaw);
    let pan = 0;
    let front = 1;
    if (dh > 0.01) {
      pan = ((dx * cy - dz * sy) / dh) * Math.min(1, dh / 3) * 0.9;
      front = (-dx * sy - dz * cy) / dh;
    }
    let lp = 20000 * Math.exp(-d / (far * 0.4));
    if (front < 0) {
      lp *= 1 + 0.4 * front;
      g *= 1 + 0.12 * front;
    }
    this._g = g;
    this._pan = pan;
    this._lp = lp < 700 ? 700 : lp;
  }

  // -------------------------------------------------------------------------------------------
  // Loops
  // -------------------------------------------------------------------------------------------

  loop(id: string, key: string, o?: PlayOpts): LoopHandle {
    try {
      if (!SFX[id]) {
        this.warnOnce('id:' + id, `unknown loop id "${id}"`);
        return NOOP_LOOP;
      }
      let l = this.loops.get(key);
      if (!l || !l.alive || l.id !== id) {
        if (l && l.alive) l.stop(0.2);
        l = new LoopVoice(this, id, key);
        this.loops.set(key, l);
        this.loopList.push(l);
      }
      if (o) {
        if (o.vol !== undefined || o.pitch !== undefined) l.set(o.vol ?? l.vol, o.pitch);
        if (o.x !== undefined && o.z !== undefined) l.setPos(o.x, o.y ?? this.lis.y, o.z);
      }
      return l;
    } catch (err) {
      this.warnOnce('loop:' + id, err);
      return NOOP_LOOP;
    }
  }

  /** Internal: called by LoopHandle.stop. */
  _stopLoop(l: LoopVoice, fade: number): void {
    if (this.loops.get(l.key) === l) this.loops.delete(l.key);
    const ctx = this.ctx;
    if (!ctx || !l.src || !l.g) return;
    const now = ctx.currentTime;
    try {
      l.g.gain.cancelScheduledValues(now);
      l.g.gain.setValueAtTime(l.g.gain.value, now);
      l.g.gain.setTargetAtTime(0, now, fade / 3);
      l.src.stop(now + fade * 1.5 + 0.05);
    } catch {
      /* ignore */
    }
  }

  private startLoop(l: LoopVoice): void {
    const ctx = this.ctx!;
    const e = this.bank!.get(sfxKey(l.id, 0));
    if (!e) {
      if (!l.requested) {
        l.requested = true;
        this.bank!.request('sfx', l.id, 0, PRIO.now);
      }
      return;
    }
    const R = SFX[l.id];
    const src = ctx.createBufferSource();
    src.buffer = e.buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 20000;
    src.connect(g);
    g.connect(f);
    let tail: AudioNode = f;
    if (this.hasPanner) {
      const p = ctx.createStereoPanner();
      tail.connect(p);
      tail = p;
      l.pn = p;
    }
    tail.connect(this.sfxBus);
    if ((R.send ?? 0.12) > 0.001) {
      const s = ctx.createGain();
      s.gain.value = R.send ?? 0.12;
      tail.connect(s);
      s.connect(this.sfxWetBus);
      l.send = s;
    }
    const nodes: AudioNode[] = [g, f];
    if (l.pn) nodes.push(l.pn);
    if (l.send) nodes.push(l.send);
    src.onended = () => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* ignore */
        }
      }
    };
    src.start(ctx.currentTime + 0.01, Math.random() * e.buf.duration);
    l.src = src;
    l.g = g;
    l.f = f;
  }

  private updateLoops(now: number): void {
    const list = this.loopList;
    for (let i = list.length - 1; i >= 0; i--) {
      const l = list[i];
      if (!l.alive) {
        list.splice(i, 1);
        continue;
      }
      if (!l.src) this.startLoop(l);
      if (!l.src || !l.g) continue;
      const R = SFX[l.id];
      let g = l.vol * (R.vol ?? 1);
      let pan = 0;
      let lp = 20000;
      if (l.spatial) {
        this.spatial(R, l.x, l.y, l.z);
        g *= this._g;
        pan = this._pan;
        lp = this._lp;
      }
      if (Math.abs(g - l.lastG) > 0.003) {
        l.g.gain.setTargetAtTime(g, now, 0.06);
        l.lastG = g;
      }
      if (l.pn && Math.abs(pan - l.lastPan) > 0.02) {
        l.pn.pan.setTargetAtTime(pan, now, 0.05);
        l.lastPan = pan;
      }
      if (l.f && Math.abs(lp - l.lastLp) > l.lastLp * 0.05) {
        l.f.frequency.setTargetAtTime(lp, now, 0.1);
        l.lastLp = lp;
      }
      if (Math.abs(l.pitch - l.lastRate) > 0.004) {
        l.src.playbackRate.setTargetAtTime(l.pitch, now, 0.08);
        l.lastRate = l.pitch;
      }
    }
  }

  // -------------------------------------------------------------------------------------------
  // Per frame
  // -------------------------------------------------------------------------------------------

  update(dt: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    // directorUpdate() already calls this; a second call in the same frame is ignored.
    const wall = performance.now();
    if (wall - this.lastUpdate < 2) return;
    this.lastUpdate = wall;
    try {
      const now = ctx.currentTime;
      this.score?.tick();
      this.amb?.update(dt);
      this.updateLoops(now);
      // Reap finished voices in place.
      const vs = this.voices;
      const moveSources = now >= this.nextSpatialUpdate;
      if (moveSources) this.nextSpatialUpdate = now + .05;
      let w = 0;
      for (let i = 0; i < vs.length; i++) {
        const v = vs[i];
        if (moveSources && v.position) this.moveVoice(v, now);
        if (v.needsFocus && !v.done && v.start <= now + .025 && v.end > now) {
          this.protectVoice(SFX[v.id], v.gain);
          v.needsFocus = false;
        }
        if (v.done || v.end < now - 0.2) {
          if (v.end < now + 0.01) {
            for (const n of v.nodes) {
              try {
                n.disconnect();
              } catch {
                /* ignore */
              }
            }
            continue;
          }
        }
        vs[w++] = v;
      }
      vs.length = w;
    } catch (err) {
      this.warnOnce('update', err);
    }
  }

  /** Debug snapshot. */
  stats() {
    return {
      state: this.ctx?.state ?? 'none',
      voices: this.voices.length,
      loops: this.loopList.length,
      music: this.music,
      space: this.space,
      bufferMB: this.bank ? +(this.bank.bytes / 1e6).toFixed(1) : 0,
      pending: this.bank?.pending ?? 0,
      ambience: this.amb ? { ...this.amb.cur } : null,
    };
  }

  private warnOnce(key: string, err: unknown): void {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn('[audio]', key, err);
  }
}

/**
 * Stereo impulse built once from decaying noise that darkens over time, with optional discrete
 * early reflections (the canyon walls). Left/right use different noise for width.
 */
function makeImpulse(
  ctx: BaseAudioContext, seconds: number, tau: number, pre: number, lpStart: number, lpEnd: number, early: [number, number][],
): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.round(seconds * sr);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let s = 0;
    const p0 = Math.round(pre * sr);
    for (let i = p0; i < len; i++) {
      const t = (i - p0) / sr;
      const fc = lpEnd + (lpStart - lpEnd) * Math.exp(-t / (tau * 0.8));
      const k = 1 - Math.exp((-2 * Math.PI * fc) / sr);
      s += k * (Math.random() * 2 - 1 - s);
      d[i] = s * Math.exp(-t / tau) * (i - p0 < 64 ? (i - p0) / 64 : 1);
    }
    for (const [t, g] of early) {
      const i = Math.round((t * (ch ? 1.07 : 1) + pre) * sr);
      for (let k = 0; k < 24 && i + k < len; k++) d[i + k] += g * (Math.random() * 2 - 1) * (1 - k / 24);
    }
    const fade = Math.round(0.05 * sr);
    for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
  }
  return buf;
}
