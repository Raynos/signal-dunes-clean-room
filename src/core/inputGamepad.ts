// Gamepad polling (W3C "standard" mapping). Owned by Input; no DOM writes, no per-frame allocations
// beyond the array navigator.getGamepads() itself returns.
//
// Bindings (contracts.ts lists RB for both skill2 and slide, and R3 for both slide and lock, so the
// conflict is resolved here): A jump, B dash (hold = sprint), X interact, Y skill3, LB skill1,
// RB skill2, LT alt, RT attack, L3 slide, R3 lock, D-pad up heal, right swap, down quests,
// left inventory, Select/View map, Start/Menu pause.

import { ALL_ACTIONS } from './contracts';
import { smoothstep } from './math';
import { resolvedPad, type PadOverrides } from './inputBindings';

export interface PadHost {
  readonly settings: { gamepadSensitivity: number; gamepadDeadzone: number; invertY: boolean };
  readonly lookScale: number;
  readonly gameplayEnabled: boolean;
  addLook(yaw: number, pitch: number): void;
  setPadAction(a: number, on: boolean): void;
  cancelPadActions(): void;
  padActivity(): void;
}

export const PAD_TUNING = {
  deadzone: 0.14,
  lookCurve: 1.6,
  /** rad/s at full deflection, before gamepadSensitivity. */
  yawSpeed: 3.2,
  pitchSpeed: 2.2,
  /** After this long pinned at full deflection, turn speed ramps up by `accelBoost` over `accelRamp`. */
  accelDelay: 0.25,
  accelRamp: 0.35,
  accelBoost: 0.55,
  /** Analog trigger hysteresis. */
  triggerOn: 0.35,
  triggerOff: 0.22,
  /** Stick deflection that counts as "the player picked up the pad". */
  activity: 0.4,
};

export class GamepadReader {
  /** Index of the pad currently read (-1 = none). */
  index = -1;
  /** Left stick after radial deadzone: x right, y forward. */
  moveX = 0;
  moveY = 0;
  private want = new Uint8Array(ALL_ACTIONS.length);
  private prevMask = 0;
  private downMask = 0;
  private waitingForSample = false;
  private suppressedMask = 0;
  private map = resolvedPad({}).map((a) => ALL_ACTIONS.indexOf(a));
  bindings: PadOverrides = {};
  private lt = false;
  private rt = false;
  private stickWasActive = false;
  private fullTime = 0;
  private scanIn = 0;

  constructor(private host: PadHost) {
    addEventListener('gamepadconnected', () => { this.scanIn = 0; });
  }

  pressed(button: number): boolean { return !!(this.downMask & (1 << button)); }
  held(button: number): boolean { return !!(this.prevMask & (1 << button)); }
  get pressedButton(): number { return this.downMask ? 31 - Math.clz32(this.downMask) : -1; }

  setBindings(bindings: PadOverrides): void {
    if (this.bindings === bindings) return;
    this.bindings = bindings;
    this.map = resolvedPad(bindings).map((a) => ALL_ACTIONS.indexOf(a));
    if (this.index >= 0) {
      this.cancelButtons();
      this.waitingForSample = true;
    }
  }

  poll(dt: number): void {
    this.downMask = 0;
    if (typeof navigator.getGamepads !== 'function') {
      if (this.index >= 0) this.drop();
      return;
    }
    this.scanIn -= dt;
    if (this.index < 0 && this.scanIn > 0) return;
    this.scanIn = 0.5;
    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    // Most recently touched pad wins (a second controller lying around must not override).
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected && (!pad || p.timestamp > pad.timestamp)) pad = p;
    }
    if (!pad) {
      if (this.index >= 0) this.drop();
      return;
    }
    if (this.index >= 0 && this.index !== pad.index) this.cancelButtons();
    this.index = pad.index;
    const T = PAD_TUNING;
    const b = pad.buttons;
    const want = this.want;
    want.fill(0);
    let mask = 0;
    this.lt = (b[6]?.value ?? 0) > (this.lt ? T.triggerOff : T.triggerOn);
    this.rt = (b[7]?.value ?? 0) > (this.rt ? T.triggerOff : T.triggerOn);
    for (let i = 0; i < this.map.length; i++) {
      if (i === 6 ? this.lt : i === 7 ? this.rt : b[i]?.pressed) mask |= 1 << i;
    }
    if (this.waitingForSample) {
      this.suppressedMask = mask;
      this.waitingForSample = false;
    }
    this.suppressedMask &= mask;
    mask &= ~this.suppressedMask;
    for (let i = 0; i < this.map.length; i++) {
      const action = this.map[i];
      if (action >= 0 && (mask & (1 << i))) want[action] = 1;
    }

    const ax = pad.axes;
    const lx = ax.length > 1 ? ax[0] : 0;
    const ly = ax.length > 1 ? ax[1] : 0;
    const rx = ax.length > 3 ? ax[2] : 0;
    const ry = ax.length > 3 ? ax[3] : 0;
    const deadzone = this.host.settings.gamepadDeadzone;
    const lm = Math.hypot(lx, ly);
    const rm = Math.hypot(rx, ry);

    // Only *new* input claims the device, so a resting pad with drift never steals it from kbm/touch.
    const stickActive = lm > T.activity || rm > T.activity;
    this.downMask = mask & ~this.prevMask;
    if (this.downMask || (stickActive && !this.stickWasActive)) this.host.padActivity();
    this.prevMask = mask;
    this.stickWasActive = stickActive;

    for (let a = 0; a < want.length; a++) this.host.setPadAction(a, want[a] === 1);

    // Move: radial deadzone, rescaled so the edge of the deadzone is 0 (linear: the motor curves it).
    if (lm > deadzone) {
      const n = Math.min(1, (lm - deadzone) / (1 - deadzone)) / lm;
      this.moveX = lx * n;
      this.moveY = -ly * n;
    } else {
      this.moveX = 0;
      this.moveY = 0;
    }

    // Look: radial deadzone + power curve for fine aim, plus a turn boost when pinned at full tilt.
    if (rm > deadzone && this.host.gameplayEnabled) {
      const n = Math.min(1, (rm - deadzone) / (1 - deadzone));
      const c = Math.pow(n, T.lookCurve) / rm;
      this.fullTime = n > 0.97 ? this.fullTime + dt : 0;
      const boost = 1 + T.accelBoost * smoothstep(T.accelDelay, T.accelDelay + T.accelRamp, this.fullTime);
      const k = this.host.settings.gamepadSensitivity * this.host.lookScale * dt * c;
      const inv = this.host.settings.invertY ? -1 : 1;
      // Stick right -> turn right (negative yaw); stick up (negative axis) -> look up.
      this.host.addLook(-rx * T.yawSpeed * boost * k, -ry * T.pitchSpeed * k * inv);
    } else {
      this.fullTime = 0;
    }
  }

  /** Dual-rumble on the active pad (Chrome/Edge/Safari 16.4+ where supported). */
  rumble(strong: number, weak: number, ms: number): void {
    if (this.index < 0 || typeof navigator.getGamepads !== 'function') return;
    const pad = navigator.getGamepads()[this.index] as (Gamepad & { vibrationActuator?: any }) | null;
    const act = pad?.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    try {
      const r = act.playEffect('dual-rumble', {
        startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak,
      });
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch {
      /* unsupported effect type */
    }
  }

  private drop(): void {
    this.index = -1;
    this.moveX = 0;
    this.moveY = 0;
    this.cancelButtons();
    this.waitingForSample = true;
  }

  private cancelButtons(): void {
    this.prevMask = 0;
    this.suppressedMask = 0;
    this.lt = this.rt = false;
    this.stickWasActive = false;
    this.fullTime = 0;
    this.host.cancelPadActions();
  }
}
