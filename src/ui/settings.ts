import { ALL_ACTIONS } from '../core/contracts';
import { PAD_DEFAULTS, canBindKey, type KeyOverrides, type PadOverrides } from '../core/inputBindings';

export interface UISettings {
  sens: number;
  aimSensitivity: number;
  aimAssist: number;
  deadzone: number;
  controlScale: number;
  textScale: number;
  invertY: boolean;
  lefty: boolean;
  gyro: boolean;
  pointerLock: boolean;
  skillTapMenu: boolean;
  hints: boolean;
  haptics: boolean;
  subtitles: boolean;
  dialogueInstant: boolean;
  contrast: boolean;
  reduceMotion: boolean;
  flash: number;
  shake: number;
  quality: number;
  master: number;
  music: number;
  sfx: number;
  mono: boolean;
  protectPeaks: boolean;
  playInSilentMode: boolean;
  keyBindings: KeyOverrides;
  padBindings: PadOverrides;
}

export const SETTINGS_KEY = 'signal-dunes.settings';

export function settingsDefaults(): UISettings {
  return {
    sens: 1, aimSensitivity: 1, aimAssist: 1, deadzone: 0.14, controlScale: 1, textScale: 1,
    invertY: false, lefty: false, gyro: false, pointerLock: true, skillTapMenu: false, hints: true,
    haptics: true, subtitles: true, dialogueInstant: false, contrast: false,
    reduceMotion: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    flash: 1, shake: 1, quality: -1, master: 0.9, music: 0.55, sfx: 0.9, mono: false, protectPeaks: false, playInSilentMode: false,
    keyBindings: {}, padBindings: {},
  };
}

export const NUMBER_RANGES: Partial<Record<keyof UISettings, readonly [number, number]>> = {
  sens: [0.3, 2.5], aimSensitivity: [0.3, 2.5], aimAssist: [0, 1], deadzone: [0.04, 0.4],
  controlScale: [0.85, 1.2], textScale: [0.9, 1.3], flash: [0, 1], shake: [0, 1], quality: [-1, 3],
  master: [0, 1], music: [0, 1], sfx: [0, 1],
};

export function normalizeSettings(raw: unknown): UISettings {
  const s = settingsDefaults();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
  const saved = raw as Record<string, unknown>;
  for (const key of Object.keys(s) as (keyof UISettings)[]) {
    const value = saved[key];
    if (typeof s[key] === 'boolean' && typeof value === 'boolean') (s as unknown as Record<string, boolean>)[key] = value;
    const range = NUMBER_RANGES[key];
    if (range && typeof value === 'number' && Number.isFinite(value)) (s as unknown as Record<string, number>)[key] = Math.min(range[1], Math.max(range[0], value));
  }
  s.quality = Math.round(s.quality);
  const keys = saved.keyBindings;
  if (keys && typeof keys === 'object' && !Array.isArray(keys)) {
    for (const action of ALL_ACTIONS) {
      const code = (keys as KeyOverrides)[action];
      if (action !== 'pause' && typeof code === 'string' && canBindKey(code)) s.keyBindings[action] = code;
    }
  }
  const pads = saved.padBindings;
  if (pads && typeof pads === 'object' && !Array.isArray(pads)) {
    const used = new Set<number>();
    const overrides: PadOverrides = {};
    for (const action of ALL_ACTIONS) {
      const rawButton = (pads as PadOverrides)[action];
      const button = typeof rawButton === 'number' && Number.isInteger(rawButton) && rawButton >= 0 && rawButton < 16 ? rawButton : PAD_DEFAULTS[action];
      used.add(button);
      if (button !== PAD_DEFAULTS[action]) overrides[action] = button;
    }
    if (used.size === ALL_ACTIONS.length) s.padBindings = overrides;
  }
  return s;
}

export function readSettings(): UISettings {
  try { return normalizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')); }
  catch { return settingsDefaults(); }
}
