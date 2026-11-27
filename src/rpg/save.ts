// Versioned localStorage save. Systems register a section; the whole game saves as one blob.
// Never throws: storage may be missing (private mode, node), full, or hold corrupt/old data.

import { G } from '../core/g';

export interface SaveHandler {
  save(): unknown;
  load(data: unknown): void;
  /** Called by newGame() (and when a section is missing from a loaded save, if provided). */
  reset?(): void;
}

export const SAVE_KEY = 'signal-dunes.save';
export const SAVE_VERSION = 1;
/** Autosave at most this often. */
export const AUTOSAVE_INTERVAL = 5;

interface SaveFile {
  version: number;
  savedAt: number;
  sections: Record<string, unknown>;
}

const handlers = new Map<string, SaveHandler>();
/** Sections from the last load whose handler had not registered yet (applied on register). */
let pending: Record<string, unknown> | null = null;
let lastSave = -Infinity;
let timer: ReturnType<typeof setTimeout> | null = null;
let hooked = false;
/** Set by requestSave(); page-hide only saves when something changed, so a title screen
 *  sitting on default state never overwrites a real save. */
let dirty = false;

function storage(): Storage | null {
  try {
    const s = (globalThis as any).localStorage as Storage | undefined;
    return s ?? null;
  } catch {
    return null;
  }
}

const nowSec = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

/** Register (or replace) a save section. If a save was already loaded, its data is applied now. */
export function registerSave(key: string, handler: SaveHandler): void {
  handlers.set(key, handler);
  hookPageEvents();
  if (pending && key in pending) {
    const data = pending[key];
    delete pending[key];
    safeLoad(key, handler, data);
  }
}

export function unregisterSave(key: string): void {
  handlers.delete(key);
}

function safeLoad(key: string, h: SaveHandler, data: unknown) {
  try {
    h.load(data);
  } catch (err) {
    console.warn(`[save] section "${key}" failed to load; resetting it`, err);
    try { h.reset?.(); } catch { /* ignore */ }
  }
}

/** Write every section now. Returns false if storage is unavailable or full. */
export function saveGame(): boolean {
  const st = storage();
  if (!st) return false;
  const sections: Record<string, unknown> = {};
  // Keep sections from a loaded save whose system has not registered (yet), so they survive.
  if (pending) Object.assign(sections, pending);
  for (const [key, h] of handlers) {
    try {
      sections[key] = h.save();
    } catch (err) {
      console.warn(`[save] section "${key}" failed to save`, err);
    }
  }
  const file: SaveFile = { version: SAVE_VERSION, savedAt: Date.now(), sections };
  try {
    st.setItem(SAVE_KEY, JSON.stringify(file));
    lastSave = nowSec();
    dirty = false;
    try { G.events?.emit('game:saved', {}); } catch { /* ignore */ }
    return true;
  } catch (err) {
    console.warn('[save] write failed', err);
    return false;
  }
}

function readFile(): SaveFile | null {
  const st = storage();
  if (!st) return null;
  try {
    const raw = st.getItem(SAVE_KEY);
    if (!raw) return null;
    const f = JSON.parse(raw);
    if (!f || typeof f !== 'object' || typeof f.version !== 'number' || !f.sections || typeof f.sections !== 'object') return null;
    return migrate(f);
  } catch {
    return null;
  }
}

/** Upgrade older save files in place. Newer-than-us files are refused rather than mangled. */
function migrate(f: SaveFile): SaveFile | null {
  if (f.version > SAVE_VERSION) return null;
  // v1 is the first version; future migrations go here: if (f.version === 1) { ...; f.version = 2; }
  return f;
}

/** Load the save into every registered section. Returns false if there is no usable save. */
export function loadGame(): boolean {
  const f = readFile();
  if (!f) return false;
  pending = { ...f.sections };
  for (const [key, h] of handlers) {
    if (key in pending) {
      const data = pending[key];
      delete pending[key];
      safeLoad(key, h, data);
    }
  }
  return true;
}

export function hasSave(): boolean {
  return readFile() !== null;
}

/** Info for a title-screen "Continue" button. */
export function saveInfo(): { savedAt: number; sections: string[] } | null {
  const f = readFile();
  return f ? { savedAt: f.savedAt, sections: Object.keys(f.sections) } : null;
}

/** Delete the save from storage (does not touch live state; see newGame). */
export function wipeSave(): void {
  pending = null;
  dirty = false;
  if (timer) { clearTimeout(timer); timer = null; }
  try { storage()?.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

/** Reset every registered section to a fresh game and wipe storage. */
export function newGame(): void {
  wipeSave();
  for (const [key, h] of handlers) {
    try { h.reset?.(); } catch (err) { console.warn(`[save] reset "${key}" failed`, err); }
  }
}

/** Debounced autosave: saves now if the last save was >= 5 s ago, else once when 5 s have passed. */
export function requestSave(): void {
  dirty = true;
  if (timer) return;
  const wait = Math.max(0, AUTOSAVE_INTERVAL - (nowSec() - lastSave));
  if (wait <= 0) {
    // Defer a tick so a burst of state changes in the same frame lands in one save.
    timer = setTimeout(flush, 50);
  } else {
    timer = setTimeout(flush, wait * 1000);
  }
}

function flush() {
  timer = null;
  saveGame();
}

function hookPageEvents() {
  if (hooked || typeof document === 'undefined' || typeof window === 'undefined') return;
  hooked = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && dirty) {
      if (timer) { clearTimeout(timer); timer = null; }
      saveGame();
    }
  });
  window.addEventListener('pagehide', () => { if (dirty) saveGame(); });
}
