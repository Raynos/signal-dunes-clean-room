// Input: keyboard+mouse, gamepad, touch and virtual sources merged into logical actions.
//
// Every source raises/lowers a per-(source, action) hold count. When an action's total count goes
// 0 -> 1 or 1 -> 0 an edge is queued; update() applies at most one edge per action per frame, so a
// tap that goes down and up between two frames still reads pressed (frame N) then released (N+1).
//
// Touch DOM contract: see inputTouch.ts. Gamepad bindings: see inputGamepad.ts.

import { G } from './g';
import { ALL_ACTIONS, type Action, type InputApi, type InputDevice } from './contracts';
import { GyroAim, TouchControls, type TouchHost } from './inputTouch';
import { GamepadReader, type PadHost } from './inputGamepad';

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
const A_LOCK = IDX.lock;
const A_SWAP = IDX.swap;
const A_PAUSE = IDX.pause;

/** 1 = gameplay action (suppressed while a menu is open); UI actions keep working. */
const GAMEPLAY = new Uint8Array(NA).fill(1);
for (const a of ['map', 'inventory', 'quests', 'pause', 'interact'] as Action[]) GAMEPLAY[IDX[a]] = 0;

// event.code -> action index (layout independent).
const KEY_ACTIONS = new Map<string, number>([
  ['Space', IDX.jump],
  ['ShiftLeft', IDX.dash], ['ShiftRight', IDX.dash],
  ['ControlLeft', IDX.slide], ['ControlRight', IDX.slide], ['KeyC', IDX.slide],
  ['KeyF', IDX.interact],
  ['KeyQ', IDX.skill1], ['KeyE', IDX.skill2], ['KeyR', IDX.skill3],
  ['Tab', IDX.swap], ['Digit1', IDX.swap], ['Digit2', IDX.swap],
  ['KeyH', IDX.heal], ['Digit4', IDX.heal],
  ['KeyT', IDX.lock],
  ['KeyM', IDX.map],
  ['KeyI', IDX.inventory], ['KeyB', IDX.inventory],
  ['KeyJ', IDX.quests],
  ['Escape', IDX.pause],
]);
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
  };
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
  private pendingRel = new Uint8Array(NA);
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
  private lockFailures = 0;
  private lockEverWorked = false;
  private lastLockFailMs = -1e9;
  private expectUnlock = false;
  private lastEscMs = -1e9;
  private lastUnlockPauseMs = -1e9;

  constructor(private canvas: HTMLCanvasElement) {
    activeInput = this;
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this._device = coarse ? 'touch' : 'kbm';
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
    document.addEventListener('pointerlockerror', () => {
      this.lockFailures++;
      this.lastLockFailMs = performance.now();
    });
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
    for (let a = 0; a < NA; a++) {
      if (!GAMEPLAY[a]) continue;
      if (!on && this.heldF[a]) {
        this.heldF[a] = 0;
        this.pendingRel[a] = 1;
      }
      this.pressedF[a] = 0;
      // Anything still physically down must be let go before it can press again (no phantoms).
      this.latch[a] = this.total(a) > 0 ? 1 : 0;
    }
    this.ly = this.lp = 0;
    if (!on) {
      if (this._locked) {
        this.expectUnlock = true;
        document.exitPointerLock();
      }
    } else if (this._device === 'kbm' && !this._locked) {
      // Closing a menu with a click is a gesture: grab the mouse again right away if we can.
      const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
      if (ua && ua.isActive) this.requestPointerLock();
    }
  }

  bindTouch(root: HTMLElement): void {
    this.touch.bind(root);
  }

  requestPointerLock(): void {
    if (this._locked || !this.lockSupported() || this._device === 'touch') return;
    try {
      const r: unknown = this.canvas.requestPointerLock();
      // Failures are counted via pointerlockerror; just silence the rejected promise.
      if (r instanceof Promise) r.catch(() => {});
    } catch {
      this.lockFailures++;
      this.lastLockFailMs = performance.now();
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
    this.ly += yaw;
    this.lp += pitch;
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
  setPadAction(a: number, on: boolean): void {
    this.setSrc(SRC_PAD, a, on);
  }
  padActivity(): void {
    this.setDevice('gamepad');
  }

  // --- internals -----------------------------------------------------------------------------

  private setDevice(d: InputDevice): void {
    if (d === this._device) return;
    this._device = d;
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
    for (let a = 0; a < NA; a++) {
      if (this.pendingRel[a]) {
        this.pendingRel[a] = 0;
        this.releasedF[a] = 1;
      }
    }
  }

  private dropGameplayEdges(): void {
    const q = this.q;
    let w = 0;
    for (let i = 0; i < this.qLen; i++) if (!GAMEPLAY[q[i] & 255]) q[w++] = q[i];
    this.qLen = w;
  }

  /** Release everything a lost focus could leave stuck. Gamepad re-polls; virtual is the harness's. */
  private clearHeld = (): void => {
    this.keysDown.clear();
    this.moveKeys.fill(0);
    this.mouseBits = 0;
    this.zeroSrc(SRC_KEY);
    this.zeroSrc(SRC_MOUSE);
    this.touch.releaseAll();
    this.zeroSrc(SRC_TOUCH);
  };

  private lockSupported(): boolean {
    if (!('pointerLockElement' in document) || typeof this.canvas.requestPointerLock !== 'function') return false;
    // Lock that never works (sandboxed iframe, headless) falls back to unlocked clicks, retried
    // after a while. Once it has worked, failures are just Chrome's post-Esc cooldown: keep asking.
    if (this.lockEverWorked || this.lockFailures < 2) return true;
    if (performance.now() - this.lastLockFailMs < 5000) return false;
    this.lockFailures = 0;
    return true;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (isEditable(e.target)) return;
    const code = e.code;
    const act = KEY_ACTIONS.get(code);
    const mv = MOVE_KEYS.get(code);
    // Cmd combos belong to the OS (and macOS swallows the keyups), so leave them entirely alone.
    if (e.metaKey) return;
    // Game keys and every Ctrl combo (Ctrl is slide: Ctrl+R / Ctrl+W must not reload / close).
    // With a menu open, Space/arrows/Tab keep their UI meaning (activate, scroll, focus).
    if (this._enabled && (act !== undefined || mv !== undefined || e.ctrlKey)) e.preventDefault();
    if (act === undefined && mv === undefined) return;
    this.setDevice('kbm');
    if (e.repeat || this.keysDown.has(code)) return;
    this.keysDown.add(code);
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
      this.zeroSrc(SRC_KEY);
      return;
    }
    if (!this.keysDown.delete(code)) return;
    const mv = MOVE_KEYS.get(code);
    if (mv !== undefined && this.moveKeys[mv] > 0) this.moveKeys[mv]--;
    const act = KEY_ACTIONS.get(code);
    if (act !== undefined) this.srcUp(SRC_KEY, act);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (performance.now() - this.lastTouchMs < INPUT_TUNING.touchMouseGuardMs) return;
    const b = e.button;
    const a = b === 0 ? A_ATTACK : b === 2 ? A_ALT : b === 1 ? A_LOCK : -1;
    if (!this._locked) {
      const onGame = e.target === this.canvas || inTouchZone(e.target);
      if (!onGame || !this._enabled) return;
      this.setDevice('kbm');
      if (this.lockSupported()) {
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
    const a = b === 0 ? A_ATTACK : b === 2 ? A_ALT : A_LOCK;
    this.srcUp(SRC_MOUSE, a);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this._locked) return;
    if (this.skipMouse > 0) {
      // First event after locking can carry the jump from the old cursor position.
      this.skipMouse--;
      return;
    }
    const dx = e.movementX;
    const dy = e.movementY;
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
    if (locked) {
      this.lockFailures = 0;
      this.lockEverWorked = true;
      this.skipMouse = 1;
      this.lastMouseMag = 0;
      this.setDevice('kbm');
      return;
    }
    this.clearHeld();
    const expected = this.expectUnlock;
    this.expectUnlock = false;
    const t = performance.now();
    if (!expected && this._enabled && INPUT_TUNING.pauseOnUnlock && t - this.lastEscMs > 400) {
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
  if (!inp) return;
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
