// Weather and time of day. Quests announce `world:weather` and `world:timeOfDay`; this turns them
// (plus the main-quest chapter) into one blended atmosphere mood: a private entry in MOODS that is
// rewritten when anything changes and handed to setMood, so the sky eases between states. Also
// throws lightning strikes (fx + thunder) while the weather is 'lightning'.
//
//   chapter base: I dawn -> II-III noon -> IV-VI golden -> VII dusk -> VIII golden -> IX-X boss
//   overrides:    quest mood 'night' (the Vigil), 'dread' (the Sleeper wakes), 'dawn' (victory)
//   weather:      storm blends toward MOODS.storm by intensity; lightning partly; wind lifts wind

import { G } from '../core/g';
import { MOODS, setMood, type Mood } from '../render/atmosphere';

export type WeatherKind = 'clear' | 'wind' | 'storm' | 'lightning';

const MOOD_KEY = 'worldlogic';

const CHAPTER_MOOD: Record<number, string> = {
  1: 'dawn', 2: 'noon', 3: 'noon', 4: 'golden', 5: 'golden', 6: 'golden', 7: 'dusk', 8: 'golden', 9: 'boss', 10: 'boss',
};

/** Quest mood names -> atmosphere moods. 'day' clears the override. */
const ALIAS: Record<string, string | null> = { day: null, dread: 'boss', dawn: 'dawn', night: 'night', dusk: 'dusk', noon: 'noon', golden: 'golden', storm: 'storm', boss: 'boss' };

export class Weather {
  kind: WeatherKind = 'clear';
  intensity = 0;
  /** Quest mood override (atmosphere mood name) or null. */
  override: string | null = null;
  /** Resolved base mood name (before weather). */
  base = 'dawn';
  private readonly mix: Mood;
  private emitting = false;
  private strikeT = 3;
  private sig = '';
  private offs: (() => void)[] = [];
  /** Extra lightning target (the Glassfall site) or null. */
  strikeSite: { x: number; z: number } | null = null;

  constructor() {
    this.mix = structuredClone(MOODS.golden);
    MOODS[MOOD_KEY] = this.mix;
    const ev = G.events;
    if (ev) {
      this.offs.push(ev.on('world:weather', (p) => {
        if (this.emitting) return;
        this.set(p.kind, p.intensity);
      }));
      this.offs.push(ev.on('world:timeOfDay', (p) => {
        if (this.emitting) return;
        const a = ALIAS[p.mood];
        this.override = a === undefined ? (MOODS[p.mood] ? p.mood : null) : a;
        this.apply(12);
      }));
      const re = () => this.apply(10);
      this.offs.push(ev.on('quest:started', re));
      this.offs.push(ev.on('quest:completed', re));
      this.offs.push(ev.on('story:flag', (p) => {
        if (p.flag === 'sleeper_awake' || p.flag === 'sleeper_defeated' || p.flag === 'game_complete') re();
      }));
    }
    this.apply(0);
  }

  dispose(): void {
    for (const f of this.offs) f();
    this.offs.length = 0;
  }

  set(kind: WeatherKind, intensity: number, blend = 8): void {
    this.kind = kind;
    this.intensity = Math.max(0, Math.min(1, intensity));
    if (kind === 'lightning') this.strikeT = 1.5;
    this.apply(blend);
  }

  /** Main chapter currently active (or the last finished one). */
  private chapter(): number {
    const q = G.quests;
    if (!q || typeof q.allDefs !== 'function') return 1;
    let best = 0;
    let done = 0;
    for (const d of q.allDefs()) {
      if (d.kind !== 'main' || !d.chapter) continue;
      const s = q.status(d.id);
      if (s === 'active') best = Math.max(best, d.chapter);
      else if (s === 'done') done = Math.max(done, d.chapter);
    }
    return best || Math.min(10, done + 1) || 1;
  }

  /** Recompute the blended target mood and ease toward it over `seconds`. */
  apply(seconds = 8): void {
    const s = G.story;
    const complete = !!s?.has?.('game_complete');
    let base = complete ? 'golden' : (CHAPTER_MOOD[this.chapter()] ?? 'golden');
    if (s?.has?.('sleeper_awake') && !s?.has?.('sleeper_defeated')) base = 'boss';
    let ov = this.override;
    if (ov === 'dawn' && complete) ov = null;
    if (ov && MOODS[ov]) base = ov;
    this.base = base;
    const sig = `${base}|${this.kind}|${this.intensity.toFixed(2)}`;
    if (sig === this.sig && seconds > 0) return;
    const first = this.sig === '';
    this.sig = sig;
    const b = MOODS[base] ?? MOODS.golden;
    const st = MOODS.storm;
    const i = this.intensity;
    const k = this.kind === 'storm' ? i : this.kind === 'lightning' ? 0.55 * i : this.kind === 'wind' ? 0.12 * i : 0;
    blendMood(this.mix, b, st, k);
    if (this.kind === 'wind') this.mix.wind = Math.max(b.wind, 0.4 + 0.6 * i);
    if (this.kind === 'lightning') {
      this.mix.wind = Math.max(this.mix.wind, 0.6);
      this.mix.storm = Math.max(this.mix.storm, 0.35 * i);
    }
    setMood(MOOD_KEY, first ? 0 : seconds);
    if (!first) {
      this.emitting = true;
      try {
        G.events?.emit('world:timeOfDay', { mood: base });
      } finally {
        this.emitting = false;
      }
    }
  }

  update(dt: number): void {
    if (this.kind !== 'lightning' || this.intensity <= 0) return;
    this.strikeT -= dt;
    if (this.strikeT > 0) return;
    this.strikeT = (3 + Math.random() * 6) / (0.5 + this.intensity);
    const m = G.motor;
    if (!m || !m.pos) return;
    const site = this.strikeSite;
    let x: number, z: number;
    const near = Math.random() < 0.35 * this.intensity;
    if (site && Math.random() < 0.6) {
      const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 26;
      x = site.x + Math.sin(a) * r;
      z = site.z + Math.cos(a) * r;
    } else {
      const a = Math.random() * Math.PI * 2, r = near ? 25 + Math.random() * 35 : 80 + Math.random() * 160;
      x = m.pos.x + Math.sin(a) * r;
      z = m.pos.z + Math.cos(a) * r;
    }
    this.strike(x, z, near);
  }

  /** One lightning strike at (x, z): flash, shockwave, thunder (audio listens to world:weather). */
  strike(x: number, z: number, near: boolean): void {
    const y = G.terrain?.heightAt?.(x, z) ?? 0;
    const ev = G.events;
    if (!ev) return;
    ev.emit('fx:spawn', { kind: 'spark', x, y: y + 1, z, scale: 6, color: 0xcfe6ff });
    ev.emit('fx:spawn', { kind: 'shock', x, y, z, scale: near ? 1.6 : 1 });
    if (near) ev.emit('camera:shake', { amount: 0.25, duration: 0.4, x, y, z });
    this.emitting = true;
    try {
      ev.emit('world:weather', { kind: 'lightning', intensity: near ? 0.9 : 0.35 });
    } finally {
      this.emitting = false;
    }
  }

  serialize(): unknown {
    return { kind: this.kind, intensity: this.intensity, override: this.override };
  }

  deserialize(d: any): void {
    const k = d?.kind;
    this.kind = k === 'wind' || k === 'storm' || k === 'lightning' ? k : 'clear';
    this.intensity = Math.max(0, Math.min(1, Number(d?.intensity) || 0));
    const ov = typeof d?.override === 'string' ? d.override : null;
    this.override = ov && MOODS[ov] ? ov : null;
    this.sig = '';
    this.apply(0);
  }

  reset(): void {
    this.deserialize(null);
  }
}

const L = (a: number, b: number, t: number) => a + (b - a) * t;
const L3 = (o: [number, number, number], a: [number, number, number], b: [number, number, number], t: number) => {
  o[0] = L(a[0], b[0], t);
  o[1] = L(a[1], b[1], t);
  o[2] = L(a[2], b[2], t);
};

function blendMood(o: Mood, a: Mood, b: Mood, t: number): void {
  let dAz = b.sunAz - a.sunAz;
  while (dAz > Math.PI) dAz -= Math.PI * 2;
  while (dAz < -Math.PI) dAz += Math.PI * 2;
  o.sunAz = a.sunAz + dAz * t;
  o.sunEl = L(a.sunEl, b.sunEl, t);
  L3(o.sun, a.sun, b.sun, t);
  o.sunIntensity = L(a.sunIntensity, b.sunIntensity, t);
  L3(o.zenith, a.zenith, b.zenith, t);
  L3(o.horizon, a.horizon, b.horizon, t);
  L3(o.fog, a.fog, b.fog, t);
  L3(o.fogSun, a.fogSun, b.fogSun, t);
  o.fogDensity = L(a.fogDensity, b.fogDensity, t);
  L3(o.ambSky, a.ambSky, b.ambSky, t);
  L3(o.ambGround, a.ambGround, b.ambGround, t);
  o.exposure = L(a.exposure, b.exposure, t);
  o.saturation = L(a.saturation, b.saturation, t);
  o.contrast = L(a.contrast, b.contrast, t);
  L3(o.tint, a.tint, b.tint, t);
  o.bloom = L(a.bloom, b.bloom, t);
  o.stars = L(a.stars, b.stars, t);
  o.wind = L(a.wind, b.wind, t);
  o.storm = L(a.storm, b.storm, t);
}
