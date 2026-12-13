// The UI root: one `.sd-ui` element over the canvas, three layouts (portrait / landscape phone,
// desktop), player settings, and the three parts that live in it: the HUD (hud.ts), world-anchored
// UI (world.ts) and the screens (screens.ts).
//
//   const ui = initUI({ title: true });          // after G.input, G.rpg, G.quests, G.combat exist
//   stage.late.push(() => ui.update(G.time.rawDt));   // after the camera is final
//
// 1rem = 10px x layout scale: everything in ui.css is in rem, so one number resizes the whole UI.

import './ui.css';
import './signal.css';
import './folio.css';
import { G } from '../core/g';
import { ZoneMap } from './zoneMap';
import { el } from './dom';
import { Hud } from './hud';
import { WorldUI } from './world';
import { Screens, type Panel } from './screens';
import { readSettings, SETTINGS_KEY, type UISettings } from './settings';
import type { Input } from '../core/input';
import type { Pin } from './guidance';
import type { AudioEngine } from '../audio/audio';

export type { UISettings } from './settings';

export type Layout = 'portrait' | 'landscape' | 'desktop';

export class UI {
  readonly root: HTMLElement;
  readonly fxLayer: HTMLElement;
  readonly worldLayer: HTMLElement;
  readonly touchLayer: HTMLElement;
  readonly hudLayer: HTMLElement;
  readonly screenLayer: HTMLElement;
  /** Above the screens: toasts stay readable while a menu is open. */
  readonly topLayer: HTMLElement;
  layout: Layout = 'portrait';
  /** px per rem / 10. */
  scale = 1;
  w = 0;
  h = 0;
  settings: UISettings;
  chartPin: Pin | null = null;
  get chatUnread(): number { return this.panel === 'chat' ? 0 : G.social?.unread ?? 0; }
  readonly zoneMap = new ZoneMap();
  readonly hud: Hud;
  readonly world: WorldUI;
  readonly screens: Screens;
  private forced: Layout | null = null;
  private fogT = 0;
  private fogVersion = -1;

  constructor() {
    this.settings = readSettings();
    const host = G.uiRoot ?? document.body;
    const root = (this.root = el('sd-ui'));
    this.fxLayer = el('sd-layer sd-fx');
    this.worldLayer = el('sd-layer sd-world');
    this.touchLayer = el('sd-layer sd-touch');
    this.hudLayer = el('sd-layer sd-hud');
    this.screenLayer = el('sd-layer sd-screens');
    this.topLayer = el('sd-layer sd-top');
    root.append(this.fxLayer, this.worldLayer, this.touchLayer, this.hudLayer, this.screenLayer, this.topLayer);
    host.appendChild(root);

    this.hud = new Hud(this);
    this.world = new WorldUI(this);
    this.screens = new Screens(this);

    this.relayout();
    this.applySettings(false);
    G.input?.bindTouch(root);

    addEventListener('resize', () => this.relayout());
    addEventListener('orientationchange', () => setTimeout(() => this.relayout(), 260));
    window.visualViewport?.addEventListener('resize', () => this.relayout());
    const ev = G.events;
    ev.on('game:resize', () => this.relayout());
    ev.on('input:device', () => this.relayout());
    ev.on('world:discover', (p) => this.zoneMap.discover(p.poi));
  }

  /** Dev: pin a layout regardless of the viewport (null = automatic). */
  forceLayout(l: Layout | null) {
    this.forced = l;
    this.relayout();
  }

  relayout() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const device = G.input?.device ?? 'kbm';
    const small = Math.min(w, h) < 520;
    const layout: Layout = this.forced ?? (device === 'touch' || small ? (h >= w ? 'portrait' : 'landscape') : 'desktop');
    // Design sizes: 402 wide portrait, 402 tall landscape, 810 tall desktop.
    let scale = layout === 'portrait' ? w / 402 : layout === 'landscape' ? Math.min(h / 402, w / 760) : Math.min(h / 810, w / 1280);
    scale = Math.max(0.8, Math.min(layout === 'desktop' ? 1.6 : 1.45, scale));
    const changed = layout !== this.layout || this.w === 0;
    if (w === this.w && h === this.h && !changed && scale === this.scale) return;
    this.w = w;
    this.h = h;
    this.scale = scale;
    this.layout = layout;
    document.documentElement.style.fontSize = (10 * scale).toFixed(2) + 'px';
    this.root.dataset.layout = layout;
    this.hud.onLayout();
    this.world.onLayout();
    this.screens.onLayout();
    // Held fingers belong to the old layout.
    if (changed) G.input?.bindTouch(this.root);
    else (G.input as Input | undefined)?.touch?.releaseAll();
  }

  // ---- settings -----------------------------------------------------------------------------

  applySettings(save = true) {
    const s = this.settings;
    const inp = G.input as Input | undefined;
    if (inp?.settings) {
      inp.settings.touchSensitivity = s.sens;
      inp.settings.mouseSensitivity = s.sens;
      inp.settings.gamepadSensitivity = s.sens;
      inp.settings.invertY = s.invertY;
      inp.settings.gyroAim = s.gyro;
      inp.settings.aimAssist = s.aimAssist;
      inp.settings.aimSensitivity = s.aimSensitivity;
      inp.settings.gamepadDeadzone = s.deadzone;
      inp.settings.pointerLock = s.pointerLock && new URLSearchParams(location.search).get('pointer') !== 'free';
      inp.settings.skillTapMenu = s.skillTapMenu;
      inp.settings.haptics = s.haptics;
      inp.setKeyboardBindings?.(s.keyBindings);
      inp.gamepad?.setBindings(s.padBindings);
    }
    const au = G.audio as AudioEngine | undefined;
    if (au?.volumes) {
      au.volumes.master = s.master;
      au.volumes.music = s.music;
      au.volumes.sfx = s.sfx;
      au.applyVolumes?.();
      au.setMono?.(s.mono);
      au.setPeakProtection?.(s.protectPeaks);
      au.setPlayInSilentMode?.(s.playInSilentMode);
    }
    if (this.root.dataset.lefty !== (s.lefty ? '1' : '0')) inp?.touch?.releaseAll();
    this.root.dataset.lefty = s.lefty ? '1' : '0';
    this.root.dataset.motion = s.reduceMotion ? 'reduced' : 'full';
    this.root.dataset.contrast = s.contrast ? 'high' : 'normal';
    this.root.dataset.flash = s.flash <= 0 ? 'none' : 'enabled';
    this.root.style.setProperty('--flash-amount', String(s.flash));
    this.root.style.setProperty('--control-scale', String(s.controlScale));
    this.root.style.setProperty('--text-scale', String(s.textScale));
    if (save) {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
      } catch { /* private mode */ }
    }
  }

  // ---- frame --------------------------------------------------------------------------------

  update(_dt?: number) {
    const raw = G.time?.rawDt ?? _dt ?? 0.016;
    this.fogT -= raw;
    if (this.fogT <= 0) {
      this.fogT = 0.5;
      this.syncFog();
    }
    this.screens.update(raw);
    this.hud.update(raw);
    this.world.update(raw);
  }

  /** The chart's fog follows worldlogic's Discovery when it exists; otherwise it lifts around the player. */
  private syncFog() {
    const d = G.discovery;
    if (d && typeof d.seenCell === 'function') {
      if (d.version !== this.fogVersion) {
        this.fogVersion = d.version;
        this.zoneMap.syncFrom((cx, cz) => !!d.seenCell(cx, cz), d.found);
      }
    } else if (G.motor) {
      this.zoneMap.reveal(G.motor.pos.x, G.motor.pos.z, 46);
    }
  }

  // ---- facade -------------------------------------------------------------------------------

  open(panel: Panel, arg?: string) {
    this.screens.open(panel, arg);
  }
  close() {
    this.screens.close();
  }
  get panel(): Panel {
    return this.screens.cur;
  }
  showTitle() {
    this.screens.open('title');
  }
  toast(text: string, kind: 'info' | 'warn' | 'loot' | 'quest' | 'xp' = 'info') {
    this.hud.toast(text, kind);
  }
}

export function initUI(opts: { title?: boolean } = {}): UI {
  const ui = new UI();
  G.ui = ui;
  if (opts.title) ui.showTitle();
  return ui;
}
