// Input: keyboard+mouse, gamepad, touch and virtual sources merged into logical actions.
//
// Every source raises/lowers a per-(source, action) hold count. When an action's total count goes
// 0 -> 1 or 1 -> 0 an edge is queued; update() applies at most one edge per action per frame, so a
// tap that goes down and up between two frames still reads pressed (frame N) then released (N+1).
//
// Touch DOM contract: see inputTouch.ts. Gamepad bindings: see inputGamepad.ts.

import { G } from './g';
import { ALL_ACTIONS, type Action, type InputApi, type InputDevice } from './contracts';
import { GyroAim, TouchControls, type TouchHost, type TouchTarget } from './inputTouch';
import { GamepadReader, type PadHost } from './inputGamepad';
import { KEY_DEFAULTS, PAD_DEFAULTS, PAD_LABELS, keyLabel, resolvedKeys, type KeyOverrides } from './inputBindings';

const NA = ALL_ACTIONS.length;
const SRC_KEY = 0;
const SRC_MOUSE = 1;
const SRC_TOUCH = 2;
const SRC_PAD = 3;
const SRC_VIRTUAL = 4;
const NSRC = 5;

const IDX = {} as Record<Action, number>;
ALL_ACTIONS.forEach((a, i) => (IDX[a] = i));
const A_ATTACK = IDX.attack;
const A_ALT = IDX.alt;
const A_SWAP = IDX.swap;
const A_PAUSE = IDX.pause;

/** 1 = gameplay action (suppressed while a menu is open); UI actions keep working. */
const GAMEPLAY = new Uint8Array(NA).fill(1);
for (const a of ['map', 'inventory', 'quests', 'pause'] as Action[]) GAMEPLAY[IDX[a]] = 0;

// event.code -> 0 up, 1 down, 2 left, 3 right.
const MOVE_KEYS = new Map<string, number>([
  ['KeyW', 0], ['ArrowUp', 0], ['KeyS', 1], ['ArrowDown', 1],
  ['KeyA', 2], ['ArrowLeft', 2], ['KeyD', 3], ['ArrowRight', 3],
]);

export const INPUT_TUNING = {
  /** Radians per raw mouse count at mouseSensitivity 1. */
  mouseRadPerCount: 0.0022,
  /** Mouse deltas larger than this (|dx|+|dy|) that come out of nowhere are a known browser glitch. */
  mouseSpike: 500,
  /** Wheel distance (px) that counts as one swap. */
  wheelStep: 40,
  /** After a wheel swap, the wheel must go quiet this long before it can swap again (trackpad momentum). */
  wheelQuietMs: 200,
  /** Ignore mouse events this long after a touch (iOS synthesizes compat mouse events). */
  touchMouseGuardMs: 800,
  /** Losing pointer lock unexpectedly (Esc, alt-tab) taps `pause`, like a PC game. */
  pauseOnUnlock: true,
  lockReplyMs: 750,
};

function isEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function inTouchZone(t: EventTarget | null): boolean {
  return t instanceof Element && t.closest('[data-touch]') !== null;
}

let activeInput: Input | null = null;

export class Input implements InputApi, TouchHost, PadHost {
  readonly move = { x: 0, y: 0 };
  lookScale = 1;
  settings = {
    mouseSensitivity: 1,
    touchSensitivity: 1,
    gamepadSensitivity: 1,
    invertY: false,
    gyroAim: false,
    aimSensitivity: 1,
    aimAssist: 1,
    gamepadDeadzone: 0.14,
    pointerLock: true,
    skillTapMenu: false,
    haptics: true,
  };
  private keyActions = this.buildKeyActions({});
  private keyOverrides: KeyOverrides = {};
  private lastMouseClientX = Number.NaN;
  private lastMouseClientY = Number.NaN;
  private contextKey = '';
  private contextTimer = 0;
  private padContext = false;
  private padContextTimer = 0;

  get aimAssist(): number { return this.settings.aimAssist; }
  /** Set by the camera while in first person; gyro aim only applies when this is true. */
  gyroActive = false;

  readonly touch: TouchControls;
  readonly gamepad: GamepadReader;
  private gyro: GyroAim;

  private _device: InputDevice;
  private _enabled = true;
  private _locked = false;

  private cnt = new Int16Array(NSRC * NA);
  private heldF = new Uint8Array(NA);
  private pressedF = new Uint8Array(NA);
  private releasedF = new Uint8Array(NA);
  private touched = new Uint8Array(NA);
  /** Gameplay action still physically held across a menu toggle: ignore until it is let go. */
  private latch = new Uint8Array(NA);
  private holdStart = new Float64Array(NA);
  // Edge queue: actionIndex | (down << 8).
  private q = new Uint16Array(1024);
  private qLen = 0;

  private now = 0;
  private lastNow = -1;
  private ly = 0;
  private lp = 0;
  private lookOut = { yaw: 0, pitch: 0 };

  private keysDown = new Set<string>();
  private moveKeys = new Uint8Array(4);
  private mouseBits = 0;
  private lastMouseMag = 0;
  private skipMouse = 0;
  private vMoveOn = false;
  private vmx = 0;
  private vmy = 0;
  private wheelAcc = 0;
  private lastWheelMs = -1e9;
  private wheelLatched = false;
  private lastTouchMs = -1e9;
  private lockRequestedAt = -Infinity;
  private lockFailedForPlay = false;
  private expectUnlock = false;
  private lastEscMs = -1e9;
  private lastUnlockPauseMs = -1e9;

  constructor(private canvas: HTMLCanvasElement) {
    activeInput = this;
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const query = new URLSearchParams(location.search);
    this._device = coarse || query.get('input') === 'touch' ? 'touch' : 'kbm';
    if (query.get('pointer') === 'free') this.settings.pointerLock = false;
    this.touch = new TouchControls(this);
    this.gamepad = new GamepadReader(this);
    this.gyro = new GyroAim(this);

    canvas.style.touchAction = 'none';
    const np: AddEventListenerOptions = { passive: false };
    addEventListener('keydown', this.onKeyDown, np);
    addEventListener('keyup', this.onKeyUp, np);
    addEventListener('mousedown', this.onMouseDown, np);
    addEventListener('mouseup', this.onMouseUp, np);
    document.addEventListener('mousemove', this.onMouseMove);
    addEventListener('wheel', this.onWheel, np);
    addEventListener('contextmenu', this.onContextMenu, np);
    addEventListener('blur', this.clearHeld);
    addEventListener('focus', () => { this.lockFailedForPlay = false; });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clearHeld();
    });
    document.addEventListener('pointerlockchange', this.onLockChange);
    // Any touch anywhere (menus included) makes touch the active device.
    addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch' || e.pointerType === 'pen') this.touchActivity();
      },
      { capture: true, passive: true },
    );
    document.addEventListener('pointerlockerror', () => this.noteLockFailure());
  }

  // --- InputApi ------------------------------------------------------------------------------

  get device(): InputDevice {
    return this._device;
  }
  get gameplayEnabled(): boolean {
    return this._enabled;
  }
  get pointerLocked(): boolean {
    return this._locked;
  }

  consumeLook(): { yaw: number; pitch: number } {
    const o = this.lookOut;
    if (this._enabled) {
      o.yaw = this.ly;
      o.pitch = this.lp;
    } else {
      o.yaw = o.pitch = 0;
    }
    this.ly = this.lp = 0;
    return o;
  }

  held(a: Action): boolean {
    return this.heldF[IDX[a]] === 1;
  }
  pressed(a: Action): boolean {
    return this.pressedF[IDX[a]] === 1;
  }
  released(a: Action): boolean {
    return this.releasedF[IDX[a]] === 1;
  }
  holdTime(a: Action): number {
    const i = IDX[a];
    return this.heldF[i] === 1 ? Math.max(0, this.now - this.holdStart[i]) : 0;
  }
  consume(a: Action): void {
    this.pressedF[IDX[a]] = 0;
  }

  setGameplayEnabled(on: boolean): void {
    if (on === this._enabled) return;
    this._enabled = on;
    this.dropGameplayEdges();
    if (!on) {
      clearTimeout(this.contextTimer);
      clearTimeout(this.padContextTimer);
      this.contextTimer = 0;
      this.padContextTimer = 0;
      this.touch.releaseAll();
      this.cancelCombat();
    }
    for (let a = 0; a < NA; a++) {
      if (!GAMEPLAY[a]) continue;
      if (!on) this.heldF[a] = 0;
      this.pressedF[a] = this.releasedF[a] = 0;
      // Anything still physically down must be let go before it can press again (no phantoms).
      this.latch[a] = this.total(a) > 0 ? 1 : 0;
    }
    this.ly = this.lp = 0;
    this.resetMouseMotion();
    if (!on) {
      this.releasePointerLock();
    } else if (this._device === 'kbm' && !this._locked) {
      this.lockFailedForPlay = false;
      // Closing a menu with a click is a gesture: grab the mouse again right away if we can.
      const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
      if (ua && ua.isActive) this.requestPointerLock();
    }
  }

  bindTouch(root: HTMLElement): void {
    // A rotation may land between a pointer sample and the next camera
    // update. Discard that last delta in the old screen coordinates too.
    if (this._device === 'touch') this.ly = this.lp = 0;
    this.touch.bind(root);
  }

  requestPointerLock(): void {
    if (!this._enabled || this._locked || this._device !== 'kbm' || !this.canRequestLock()) return;
    const requested = this.lockRequestedAt = performance.now();
    try {
      this.canvas.requestPointerLock()?.catch(() => {
        if (requested === this.lockRequestedAt) this.noteLockFailure();
      });
    } catch {
      this.noteLockFailure();
    }
  }

  update(_dt: number): void {
    // Real time, not the game's scaled dt: hit-stop / slow-mo must not slow the camera or holds.
    const t = performance.now() * 0.001;
    const dt = this.lastNow < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, t - this.lastNow));
    this.lastNow = t;
    this.now = t;

    this.gamepad.poll(dt);
    this.applyEdges(t);

    let mx = 0;
    let my = 0;
    if (this._enabled) {
      if (this.vMoveOn) {
        mx = this.vmx;
        my = this.vmy;
      } else {
        const mk = this.moveKeys;
        let kx = (mk[3] > 0 ? 1 : 0) - (mk[2] > 0 ? 1 : 0);
        let ky = (mk[0] > 0 ? 1 : 0) - (mk[1] > 0 ? 1 : 0);
        if (kx !== 0 && ky !== 0) {
          kx *= Math.SQRT1_2;
          ky *= Math.SQRT1_2;
        }
        mx = kx + this.touch.stickX + this.gamepad.moveX;
        my = ky + this.touch.stickY + this.gamepad.moveY;
      }
      const l = Math.hypot(mx, my);
      if (l > 1) {
        mx /= l;
        my /= l;
      }
    }
    this.move.x = mx;
    this.move.y = my;

    this.touch.update();
  }

  endFrame(): void {
    this.pressedF.fill(0);
    this.releasedF.fill(0);
  }

  virtualPress(a: Action, down: boolean): void {
    const i = IDX[a];
    if (i !== undefined) this.setSrc(SRC_VIRTUAL, i, down);
  }

  virtualMove(x: number | null, y?: number): void {
    if (x === null) {
      this.vMoveOn = false;
      this.vmx = this.vmy = 0;
      return;
    }
    this.vMoveOn = true;
    this.vmx = x;
    this.vmy = y ?? 0;
  }

  virtualLook(yaw: number, pitch: number): void {
    this.addLook(yaw, pitch);
  }

  // --- extras --------------------------------------------------------------------------------

  /**
   * Ask for motion-sensor access (iOS: call from a tap). Resolves true once real gyro samples
   * arrive. Gyro then applies while `settings.gyroAim && gyroActive`.
   */
  enableGyro(): Promise<boolean> {
    return this.gyro.enable();
  }

  // --- host hooks for the touch / gamepad helpers --------------------------------------------

  addLook(yaw: number, pitch: number): void {
    if (!this._enabled) return;
    const sens = G.combat?.stance === 'ranged' ? this.settings.aimSensitivity : 1;
    this.ly += yaw * sens;
    this.lp += pitch * sens;
  }
  touchDown(a: number): void {
    this.srcDown(SRC_TOUCH, a);
  }
  touchUp(a: number): void {
    this.srcUp(SRC_TOUCH, a);
  }
  touchActivity(): void {
    this.lastTouchMs = performance.now();
    this.setDevice('touch');
  }
  touchTap(a: number): void {
    if (this._enabled || !GAMEPLAY[a]) this.tap(a);
  }
  touchCancel(a: number): void {
    const key = SRC_TOUCH * NA + a;
    if (this.cnt[key] <= 0) return;
    this.cnt[key]--;
    if (this.total(a) !== 0) return;
    this.discardAction(a);
    if (a === A_ATTACK || a === A_ALT || a === A_SWAP) this.cancelCombat();
  }
  targetAt(x: number, y: number): TouchTarget | null {
    // First person has no hard lock. Even a one-pixel correction over the
    // target should move the reticle without waiting for the tap threshold.
    if (G.combat?.stance === 'ranged') return null;
    const world = G.ui?.world;
    const actor = world?.targetAt?.(x, y);
    if (!actor) return null;
    const original = G.combat?.lockTarget;
    return {
      locked: actor === original,
      select(direction = 0) {
        // A second tap, a death, or automatic lock loss may already have
        // changed the brackets while this finger was down.
        if (G.combat?.lockTarget !== original || !actor.alive || actor.remove || !actor.targetable) return;
        if (direction) (G.combat as any)?.switchLock?.(direction);
        else world.tapTarget(actor);
      },
    };
  }

  setKeyboardBindings(overrides: KeyOverrides): void {
    if (this.keyOverrides === overrides) return;
    this.clearHeld();
    this.keyOverrides = overrides;
    this.keyActions = this.buildKeyActions(overrides);
  }
  controlHint(action: Action): string {
    if (this.device === 'gamepad') return PAD_LABELS[this.gamepad.bindings[action] ?? PAD_DEFAULTS[action]];
    return keyLabel(this.keyOverrides[action] ?? KEY_DEFAULTS[action][0]);
  }
  keyOwner(code: string): Action | undefined {
    const a = this.keyActions.get(code);
    return a === undefined ? undefined : ALL_ACTIONS[a];
  }
  private buildKeyActions(bindings: KeyOverrides): Map<string, number> {
    return new Map([...resolvedKeys(bindings)].map(([key, action]) => [key, IDX[action]]));
  }
  get contextAvailable(): boolean { return !!G.ui?.hud?.contextAvailable; }
  setPadAction(a: number, on: boolean): void {
    if (a === IDX.interact) {
      if (this.padContext) {
        if (!on) {
          this.padContext = false;
          if (this.padContextTimer) {
            clearTimeout(this.padContextTimer);
            this.padContextTimer = 0;
            if (this._enabled) this.tap(a);
          }
        }
        return;
      }
      if (on && this._enabled && this.cnt[SRC_PAD * NA + a] === 0 && this.contextAvailable) {
        this.padContext = true;
        this.padContextTimer = window.setTimeout(() => {
          this.padContextTimer = 0;
          if (this._enabled) G.ui?.hud?.openContext();
        }, 390);
        return;
      }
    }
    this.setSrc(SRC_PAD, a, on);
  }
  cancelPadActions(): void {
    clearTimeout(this.padContextTimer);
    this.padContextTimer = 0;
    this.padContext = false;
    this.cancelSource(SRC_PAD);
  }
  padActivity(): void {
    this.setDevice('gamepad');
  }

  // --- internals -----------------------------------------------------------------------------

  private setDevice(d: InputDevice): void {
    if (d === this._device) return;
    this._device = d;
    if (d !== 'kbm') this.releasePointerLock();
    G.events?.emit('input:device', { device: d });
  }

  private total(a: number): number {
    let s = 0;
    for (let src = 0; src < NSRC; src++) s += this.cnt[src * NA + a];
    return s;
  }

  private srcDown(src: number, a: number): void {
    const before = this.total(a);
    this.cnt[src * NA + a]++;
    if (before === 0) this.push(a, 1);
  }

  private srcUp(src: number, a: number): void {
    const k = src * NA + a;
    if (this.cnt[k] <= 0) return;
    this.cnt[k]--;
    if (this.total(a) === 0) this.push(a, 0);
  }

  /** Level-style source (gamepad buttons, virtual): on/off, never counts above 1. */
  private setSrc(src: number, a: number, on: boolean): void {
    const c = this.cnt[src * NA + a];
    if (on && c === 0) this.srcDown(src, a);
    else if (!on && c > 0) this.srcUp(src, a);
  }

  private zeroSrc(src: number): void {
    for (let a = 0; a < NA; a++) {
      const k = src * NA + a;
      if (this.cnt[k] > 0) {
        this.cnt[k] = 0;
        if (this.total(a) === 0) this.push(a, 0);
      }
    }
  }

  private cancelSource(src: number): void {
    let combat = false;
    for (let a = 0; a < NA; a++) {
      const k = src * NA + a;
      if (this.cnt[k] === 0) continue;
      this.cnt[k] = 0;
      if (this.total(a) !== 0) continue;
      this.discardAction(a);
      combat ||= a === A_ATTACK || a === A_ALT || a === A_SWAP;
    }
    if (combat) this.cancelCombat();
  }

  /** Down + up edge for sources with no hold (wheel, lock-loss pause). */
  private tap(a: number): void {
    if (this.total(a) !== 0) return;
    this.push(a, 1);
    this.push(a, 0);
  }

  private push(a: number, down: number): void {
    if (this.qLen >= this.q.length) {
      // update() has not run for a very long time: collapse to the current level state.
      this.qLen = 0;
      for (let i = 0; i < NA; i++) if ((this.total(i) > 0 ? 1 : 0) !== this.heldF[i]) this.q[this.qLen++] = i | (this.heldF[i] ? 0 : 256);
      return;
    }
    this.q[this.qLen++] = a | (down << 8);
  }

  private applyEdges(t: number): void {
    const q = this.q;
    this.touched.fill(0);
    let w = 0;
    for (let i = 0; i < this.qLen; i++) {
      const ev = q[i];
      const a = ev & 255;
      const down = ev >> 8;
      if (!this._enabled && GAMEPLAY[a]) continue;
      if (this.latch[a]) {
        if (!down) this.latch[a] = 0;
        continue;
      }
      // One edge per action per frame; later ones wait so a quick tap is seen as press then release.
      if (this.touched[a]) {
        q[w++] = ev;
        continue;
      }
      if (down) {
        if (!this.heldF[a]) {
          this.heldF[a] = 1;
          this.pressedF[a] = 1;
          this.holdStart[a] = t;
          this.touched[a] = 1;
        }
      } else if (this.heldF[a]) {
        this.heldF[a] = 0;
        this.releasedF[a] = 1;
        this.touched[a] = 1;
      }
    }
    this.qLen = w;
  }

  private dropGameplayEdges(): void {
    const q = this.q;
    let w = 0;
    for (let i = 0; i < this.qLen; i++) if (!GAMEPLAY[q[i] & 255]) q[w++] = q[i];
    this.qLen = w;
  }

  private discardAction(action: number): void {
    let kept = 0;
    for (let i = 0; i < this.qLen; i++) if ((this.q[i] & 255) !== action) this.q[kept++] = this.q[i];
    this.qLen = kept;
    this.heldF[action] = this.pressedF[action] = this.releasedF[action] = this.latch[action] = 0;
  }

  private cancelCombat(): void {
    (G.combat as any)?.cancelInput?.();
  }

  /** Physical holds cannot be re-fired just because a background tab regains focus. */
  private clearHeld = (): void => {
    clearTimeout(this.contextTimer);
    clearTimeout(this.padContextTimer);
    this.contextTimer = 0;
    this.padContextTimer = 0;
    this.contextKey = '';
    this.keysDown.clear();
    this.moveKeys.fill(0);
    this.mouseBits = 0;
    this.lastMouseClientX = this.lastMouseClientY = Number.NaN;
    this.touch.releaseAll();
    this.zeroSrc(SRC_KEY);
    this.zeroSrc(SRC_MOUSE);
    this.zeroSrc(SRC_TOUCH);
    for (let a = 0; a < NA; a++) {
      const held = this.total(a) > 0;
      this.discardAction(a);
      if (held) this.latch[a] = 1;
    }
    this.ly = this.lp = 0;
    this.cancelCombat();
  };

  private noteLockFailure(): void {
    if (!Number.isFinite(this.lockRequestedAt)) return;
    this.lockRequestedAt = -Infinity;
    this.lockFailedForPlay = true;
  }

  private canRequestLock(): boolean {
    const now = performance.now();
    return !this.lockFailedForPlay && this.settings.pointerLock && 'pointerLockElement' in document &&
      typeof this.canvas.requestPointerLock === 'function' && now - this.lockRequestedAt >= INPUT_TUNING.lockReplyMs;
  }

  private releasePointerLock(): void {
    if (!this._locked || this.expectUnlock) return;
    this.expectUnlock = true;
    document.exitPointerLock();
  }

  private resetMouseMotion(): void {
    this.lastMouseClientX = this.lastMouseClientY = Number.NaN;
    this.lastMouseMag = 0;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (isEditable(e.target)) return;
    const code = e.code;
    const act = this.keyActions.get(code);
    const mv = MOVE_KEYS.get(code);
    // Cmd combos belong to the OS (and macOS swallows the keyups), so leave them entirely alone.
    if (e.metaKey || e.defaultPrevented) return;
    if (this._enabled && !e.repeat && (code === 'BracketLeft' || code === 'BracketRight')) {
      e.preventDefault();
      (G.combat as any)?.switchLock?.(code === 'BracketLeft' ? 1 : -1);
      return;
    }
    // Game keys and every Ctrl combo (Ctrl is slide: Ctrl+R / Ctrl+W must not reload / close).
    // With a menu open, Space/arrows/Tab keep their UI meaning (activate, scroll, focus).
    if (this._enabled && (act !== undefined || mv !== undefined || e.ctrlKey)) e.preventDefault();
    if (act === undefined && mv === undefined) return;
    this.setDevice('kbm');
    if (e.repeat || this.keysDown.has(code)) return;
    this.keysDown.add(code);
    if (this._enabled && act === IDX.interact && this.contextAvailable) {
      this.contextKey = code;
      this.contextTimer = window.setTimeout(() => {
        this.contextTimer = 0;
        if (this._enabled) G.ui?.hud?.openContext();
      }, 390);
      return;
    }
    if (mv !== undefined) this.moveKeys[mv]++;
    if (act !== undefined) {
      if (act === A_PAUSE) {
        const t = performance.now();
        this.lastEscMs = t;
        // Esc under pointer lock also unlocks, which already tapped pause: don't toggle twice.
        if (t - this.lastUnlockPauseMs < 400) return;
      }
      this.srcDown(SRC_KEY, act);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    // macOS drops keyups of keys released while Cmd was down; clear on Cmd release.
    if (code === 'MetaLeft' || code === 'MetaRight') {
      this.keysDown.clear();
      this.moveKeys.fill(0);
      clearTimeout(this.contextTimer);
      this.contextTimer = 0;
      this.contextKey = '';
      this.cancelSource(SRC_KEY);
      return;
    }
    if (!this.keysDown.delete(code)) return;
    if (code === this.contextKey) {
      this.contextKey = '';
      if (this.contextTimer) {
        clearTimeout(this.contextTimer);
        this.contextTimer = 0;
        if (this._enabled) this.tap(IDX.interact);
      }
      return;
    }
    const mv = MOVE_KEYS.get(code);
    if (mv !== undefined && this.moveKeys[mv] > 0) this.moveKeys[mv]--;
    const act = this.keyActions.get(code);
    if (act !== undefined) this.srcUp(SRC_KEY, act);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (performance.now() - this.lastTouchMs < INPUT_TUNING.touchMouseGuardMs) return;
    const b = e.button;
    const a = this.keyActions.get('Mouse' + b) ?? -1;
    if (!this._locked) {
      const onGame = e.target === this.canvas || inTouchZone(e.target);
      if (!onGame || !this._enabled) return;
      this.setDevice('kbm');
      if (b === 0 && this.canRequestLock()) {
        // This click only grabs the mouse; it must not also swing.
        e.preventDefault();
        this.requestPointerLock();
        return;
      }
      if (b === 1) e.preventDefault(); // no autoscroll
    } else {
      e.preventDefault();
      this.setDevice('kbm');
    }
    if (a < 0) return;
    const bit = 1 << b;
    if (this.mouseBits & bit) return;
    this.mouseBits |= bit;
    this.srcDown(SRC_MOUSE, a);
  };

  private onMouseUp = (e: MouseEvent): void => {
    const b = e.button;
    const bit = 1 << b;
    if (!(this.mouseBits & bit)) return;
    this.mouseBits &= ~bit;
    const a = this.keyActions.get('Mouse' + b);
    if (a !== undefined) this.srcUp(SRC_MOUSE, a);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this._enabled || performance.now() - this.lastTouchMs < INPUT_TUNING.touchMouseGuardMs) return;
    if (!this._locked && e.target !== this.canvas && !inTouchZone(e.target)) {
      this.resetMouseMotion();
      return;
    }
    if (this.skipMouse > 0) {
      // First event after locking can carry the jump from the old cursor position.
      this.skipMouse--;
      return;
    }
    const dx = this._locked ? e.movementX : e.clientX - this.lastMouseClientX;
    const dy = this._locked ? e.movementY : e.clientY - this.lastMouseClientY;
    this.lastMouseClientX = e.clientX;
    this.lastMouseClientY = e.clientY;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const m = Math.abs(dx) + Math.abs(dy);
    if (m > INPUT_TUNING.mouseSpike && m > 6 * this.lastMouseMag + 40) return;
    this.lastMouseMag = m;
    if (m > 2) this.setDevice('kbm');
    const s = this.settings;
    const k = s.mouseSensitivity * INPUT_TUNING.mouseRadPerCount * this.lookScale;
    // Mouse right -> turn right (negative yaw); mouse up (negative movementY) -> look up.
    this.addLook(-dx * k, -dy * k * (s.invertY ? -1 : 1));
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this._locked && e.target !== this.canvas && !inTouchZone(e.target)) return;
    e.preventDefault(); // also blocks Ctrl+wheel page zoom over the game
    if (!this._enabled) return;
    const t = performance.now();
    const quiet = t - this.lastWheelMs;
    this.lastWheelMs = t;
    if (quiet > INPUT_TUNING.wheelQuietMs) {
      this.wheelLatched = false;
      this.wheelAcc = 0;
    }
    if (this.wheelLatched) return;
    this.wheelAcc += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    if (Math.abs(this.wheelAcc) >= INPUT_TUNING.wheelStep) {
      this.wheelLatched = true;
      this.wheelAcc = 0;
      this.setDevice('kbm');
      this.tap(A_SWAP);
    }
  };

  private onContextMenu = (e: Event): void => {
    const t = e.target;
    if (this._locked || t === this.canvas || (t instanceof Element && t.closest('[data-touch],[data-action]'))) {
      e.preventDefault();
    }
  };

  private onLockChange = (): void => {
    const locked = document.pointerLockElement === this.canvas;
    if (locked === this._locked) return;
    this._locked = locked;
    this.lockRequestedAt = -Infinity;
    this.resetMouseMotion();
    if (locked) {
      if (!this._enabled || this._device !== 'kbm') {
        this.releasePointerLock();
        return;
      }
      this.skipMouse = 1;
      return;
    }
    const expected = this.expectUnlock;
    this.expectUnlock = false;
    this.skipMouse = 0;
    if (expected) {
      this.mouseBits = 0;
      this.cancelSource(SRC_MOUSE);
      return;
    }
    this.clearHeld();
    const t = performance.now();
    if (this._enabled && INPUT_TUNING.pauseOnUnlock && t - this.lastEscMs > 400) {
      this.lastUnlockPauseMs = t;
      this.tap(A_PAUSE);
    }
  };
}

const HAPTICS = {
  //        vibrate ms, strong, weak, rumble ms
  light: [8, 0.0, 0.35, 60],
  medium: [16, 0.35, 0.6, 110],
  heavy: [30, 0.85, 1.0, 180],
} as const;

/**
 * Feedback pulse on the active device: gamepad dual-rumble, or navigator.vibrate on touch
 * (Android; iOS Safari has no vibrate API so it is a silent no-op there).
 */
export function haptic(kind: 'light' | 'medium' | 'heavy'): void {
  const inp = activeInput;
  if (!inp?.settings.haptics) return;
  const h = HAPTICS[kind];
  if (inp.device === 'gamepad') {
    inp.gamepad.rumble(h[1], h[2], h[3]);
  } else if (inp.device === 'touch' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(h[0]);
    } catch {
      /* blocked without user activation */
    }
  }
}
