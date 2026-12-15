// Touch controls bound from HUD DOM (floating move stick, look zones, action buttons) and gyro aim.
// Every pointerId is tracked on its own, so stick + look + several held buttons work at once.
//
// DOM contract (see the report / Input.bindTouch):
//  [data-touch="move"]   floating stick zone. Reads `--stick-radius` (px, default 56). Writes
//                        --ox/--oy (origin px from zone top-left), --kx/--ky (knob offset px),
//                        --mag (0..1) and class `active`, once per frame in update().
//  [data-touch="look"]   drag to turn the camera. Any number of fingers; deltas sum.
//  [data-action="<Action>"]  button: class `down` while held. With `data-look`, dragging the
//                        finger after pressing also aims (fire-while-aiming).

import { ALL_ACTIONS } from './contracts';
import { DEG, smoothstep } from './math';
import { skillGesture, slideGesture, type SkillGesture } from './inputGestures';

export interface TouchTarget {
  readonly locked: boolean;
  select(direction?: number): void;
}

export interface TouchHost {
  readonly settings: { touchSensitivity: number; invertY: boolean; gyroAim: boolean; skillTapMenu: boolean };
  readonly lookScale: number;
  readonly gameplayEnabled: boolean;
  readonly gyroActive: boolean;
  readonly contextAvailable: boolean;
  addLook(yaw: number, pitch: number): void;
  touchDown(a: number): void;
  touchUp(a: number): void;
  touchTap(a: number): void;
  touchCancel(a: number): void;
  targetAt?(x: number, y: number): TouchTarget | null;
  touchActivity(): void;
}

export const TOUCH_TUNING = {
  stickRadius: 56,
  stickDeadzone: 0.1,
  /** Output = n^curve after the deadzone; 1.3 puts half deflection at ~0.35 (a walk). */
  stickCurve: 1.3,
  /** Degrees of yaw for a slow swipe across the viewport's short edge at sensitivity 1. */
  lookDegPerShortEdge: 170,
  pitchRatio: 0.72,
  /** Gain = 1 + accel * smoothstep(v0, v1, speed), speed in short-edges per second. */
  accel: 0.9,
  accelV0: 0.6,
  accelV1: 3.0,
  /** Time constant of the finger-speed estimate (affects gain only, never position: no lag). */
  speedTau: 0.025,
  /** iOS sometimes reports one huge first delta after touchdown; drop it if larger than this (px). */
  firstMoveReject: 40,
};

export const GYRO_TUNING = {
  /** Camera radians per device radian. */
  gain: 1.0,
  /** Soft deadband, deg/s: rates below it are scaled down quadratically (kills hand tremor drift). */
  deadband: 2.0,
  /** enableGyro() resolves false if no motion sample arrives within this long. */
  probeMs: 1200,
};

const ACTION_INDEX = new Map<string, number>();
ALL_ACTIONS.forEach((a, i) => ACTION_INDEX.set(a, i));

const K_STICK = 0;
const K_LOOK = 1;
const K_BUTTON = 2;
const CONTROL_SEL = '[data-touch],[data-action]';
const DASH = ACTION_INDEX.get('dash')!;
const SLIDE = ACTION_INDEX.get('slide')!;
const DODGE_FLICK_MS = 46;
const SLIDE_EXIT_MS = 320;
const CONTEXT_DRAG = 12;
const TAP_SLOP = 12;

class Ptr {
  id = 0;
  kind = K_LOOK;
  action = -1;
  el: HTMLElement | null = null;
  look = false;
  x = 0;
  y = 0;
  t = 0;
  speed = 0;
  first = true;
  startX = 0;
  startY = 0;
  downAt = 0;
  distance = 0;
  target: TouchTarget | null = null;
  gesture: string | undefined;
  timer = 0;
  skill: SkillGesture | null = null;
  /** Short edge of the viewport at touchdown, CSS px. */
  S = 1;
}

const px = (v: number) => v.toFixed(1) + 'px';

function canDragContext(p: Ptr): boolean {
  return p.gesture === 'context-tap' || (p.gesture === 'context' && !!p.el?.classList.contains('context-position'));
}

function isControl(t: EventTarget | null): boolean {
  return t instanceof Element && t.closest(CONTROL_SEL) !== null;
}

export class TouchControls {
  /** Stick output: x right, y forward, length 0..1. */
  stickX = 0;
  stickY = 0;
  private root: HTMLElement | null = null;
  private ac: AbortController | null = null;
  private ptrs = new Map<number, Ptr>();
  private pool: Ptr[] = [];
  private stickEl: HTMLElement | null = null;
  private stickId = -1;
  private R = TOUCH_TUNING.stickRadius;
  private ox = 0;
  private oy = 0;
  private kx = 0;
  private ky = 0;
  private mag = 0;
  private rectL = 0;
  private rectT = 0;
  private dirty = false;
  private slideExit = 0;

  constructor(private host: TouchHost) {}

  bind(root: HTMLElement): void {
    this.unbind();
    this.root = root;
    const ac = new AbortController();
    this.ac = ac;
    const o: AddEventListenerOptions = { signal: ac.signal, passive: false };
    root.querySelectorAll<HTMLElement>(CONTROL_SEL).forEach((el) => {
      const s = el.style;
      s.touchAction = 'none';
      s.userSelect = 'none';
      s.setProperty('-webkit-user-select', 'none');
      s.setProperty('-webkit-touch-callout', 'none');
      s.setProperty('-webkit-tap-highlight-color', 'transparent');
    });
    this.stickEl = root.querySelector<HTMLElement>('[data-touch="move"]');
    this.dirty = true;

    root.addEventListener('pointerdown', this.onDown, o);
    // Moves/ups on window: captured pointers still bubble there, and so do stray ups.
    addEventListener('pointermove', this.onMove, o);
    addEventListener('pointerup', this.onUp, o);
    addEventListener('pointercancel', this.onUp, o);
    // Fires when a captured element is removed (HUD re-render) or the OS steals the touch.
    addEventListener('lostpointercapture', this.onUp, o);
    // Only block browser gestures on controls, so scrollable UI panels under root still work.
    root.addEventListener('touchstart', this.onTouchEvt, o);
    root.addEventListener('touchmove', this.onTouchEvt, o);
    root.addEventListener('touchend', this.onTouchEvt, o);
    root.addEventListener('contextmenu', this.onTouchEvt, o);
    root.addEventListener('selectstart', this.onTouchEvt, o);
    root.addEventListener('dblclick', this.onTouchEvt, o);
    // Safari pinch-zoom of the page.
    document.addEventListener('gesturestart', this.onGesture, o);
    document.addEventListener('gesturechange', this.onGesture, o);
  }

  unbind(): void {
    this.ac?.abort();
    this.ac = null;
    this.releaseAll();
    this.stickEl?.classList.remove('active');
    this.stickEl = null;
    this.root = null;
  }

  /** Orientation, blur and panels discard an interrupted gesture before it can release a move. */
  releaseAll(): void {
    while (this.ptrs.size > 0) {
      const p = this.ptrs.values().next().value as Ptr;
      this.release(p, true);
    }
    if (this.slideExit) {
      clearTimeout(this.slideExit);
      this.slideExit = 0;
      this.host.touchCancel(SLIDE);
    }
  }

  /** Once per frame: write stick visuals (style writes outside event handlers avoid layout churn). */
  update(): void {
    const el = this.stickEl;
    if (!this.dirty || !el) return;
    this.dirty = false;
    const s = el.style;
    s.setProperty('--ox', px(this.ox));
    s.setProperty('--oy', px(this.oy));
    s.setProperty('--kx', px(this.kx));
    s.setProperty('--ky', px(this.ky));
    s.setProperty('--mag', this.mag.toFixed(3));
    el.classList.toggle('active', this.stickId >= 0);
  }

  private onDown = (e: PointerEvent): void => {
    const root = this.root;
    const target = e.target;
    if (!root || !(target instanceof Element)) return;
    const mouse = e.pointerType === 'mouse';

    const btn = target.closest<HTMLElement>('[data-action]');
    if (btn && root.contains(btn)) {
      const a = ACTION_INDEX.get(btn.dataset.action ?? '');
      if (a !== undefined) {
        if (mouse && e.button !== 0) return;
        if (!mouse) {
          e.preventDefault();
          this.host.touchActivity();
        }
        const p = this.add(e, K_BUTTON, btn);
        p.look = !mouse && btn.hasAttribute('data-look');
        p.gesture = mouse ? undefined : btn.dataset.gesture;
        if (!mouse && btn.hasAttribute('data-context-options')) {
          p.gesture = this.host.contextAvailable ? 'context' : btn.classList.contains('context-position') ? 'context-tap' : undefined;
        }
        btn.classList.add('down');
        if (p.gesture === 'skill') {
          p.skill = 'skill1';
          btn.dataset.selection = 'skill1';
        } else if (p.gesture === 'dodge') {
          // The pad itself responds now. A brief window disambiguates the deliberate down flick.
          p.timer = window.setTimeout(() => {
            p.timer = 0;
            p.action = DASH;
            this.host.touchDown(DASH);
          }, DODGE_FLICK_MS);
        } else if (p.gesture === 'context') {
          p.timer = window.setTimeout(() => {
            p.timer = 0;
            p.gesture = 'context-open';
            btn.dispatchEvent(new CustomEvent('signal:context', { bubbles: true }));
          }, 390);
        } else if (p.gesture !== 'context-tap') {
          p.action = a;
          this.host.touchDown(a);
        }
        return;
      }
    }

    // Desktop: the mouse turns the camera through pointer lock, never through the touch zones.
    if (mouse) return;
    const zone = target.closest<HTMLElement>('[data-touch]');
    if (!zone || !root.contains(zone)) return;
    const kind = zone.dataset.touch;
    if (kind !== 'move' && kind !== 'look') return;
    e.preventDefault();
    this.host.touchActivity();

    if (kind === 'move' && this.stickId < 0) {
      this.add(e, K_STICK, zone);
      const r = zone.getBoundingClientRect();
      const cs = parseFloat(getComputedStyle(zone).getPropertyValue('--stick-radius'));
      if (this.stickEl && this.stickEl !== zone) this.stickEl.classList.remove('active');
      this.stickEl = zone;
      this.R = cs > 0 ? cs : TOUCH_TUNING.stickRadius;
      this.rectL = r.left;
      this.rectT = r.top;
      this.ox = e.clientX - r.left;
      this.oy = e.clientY - r.top;
      this.kx = this.ky = this.mag = 0;
      this.stickX = this.stickY = 0;
      this.stickId = e.pointerId;
      this.dirty = true;
    } else {
      // Look zone, or a second finger landing on the move zone: both aim.
      const p = this.add(e, K_LOOK, zone);
      // Pick the actor under the finger now. A crossing runner may be a
      // body width away by release. Only a completed tap can change lock.
      p.target = this.host.targetAt?.(e.clientX, e.clientY) ?? null;
      p.look = !p.target;
    }
  };

  private onMove = (e: PointerEvent): void => {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    if (p.kind === K_STICK) {
      this.stickTo(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    p.distance = Math.max(p.distance, Math.hypot(dx, dy));
    if (p.target && p.distance >= TAP_SLOP) {
      // Reserve a sideways swipe across the brackets for target switching.
      // A vertical drag through the same brackets is still a camera move.
      if (p.target.locked && Math.abs(dx) > Math.abs(dy)) return;
      p.target = null;
      p.look = true;
    }
    if (p.distance >= CONTEXT_DRAG && canDragContext(p)) {
      // A field drag can begin on a newly shown chip. Keep the same contact and turn.
      clearTimeout(p.timer);
      p.timer = 0;
      p.gesture = 'context-look';
      p.look = true;
    }
    if (p.gesture === 'skill') {
      p.skill = skillGesture(dx, dy, this.root?.dataset.lefty === '1');
      if (p.el) p.el.dataset.selection = p.skill ?? 'cancel';
    } else if (p.gesture === 'dodge' && p.action !== SLIDE && slideGesture(dx, dy)) {
      clearTimeout(p.timer);
      p.timer = 0;
      if (p.action === DASH) this.host.touchCancel(DASH);
      if (this.slideExit) {
        clearTimeout(this.slideExit);
        this.slideExit = 0;
        this.host.touchUp(SLIDE);
      }
      p.action = SLIDE;
      this.host.touchDown(SLIDE);
    }
    if (!p.look) return;
    // Coalesced samples keep every sub-frame finger position (120 Hz+ panels) for precise aim.
    if (typeof e.getCoalescedEvents === 'function') {
      const list = e.getCoalescedEvents();
      if (list.length > 0) {
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          this.lookSample(p, c.clientX, c.clientY, c.timeStamp);
        }
        return;
      }
    }
    this.lookSample(p, e.clientX, e.clientY, e.timeStamp);
  };

  private onUp = (e: PointerEvent): void => {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    // Re-targeting capture from the implicit touch target to our element fires lostpointercapture
    // on the old target; only a loss on our element (or the document, when it was removed) counts.
    if (e.type === 'lostpointercapture' && e.target !== p.el && e.target instanceof Element) return;
    if (e.type === 'pointerup' && e.pointerType !== 'mouse' && e.cancelable) e.preventDefault();
    const endedAway = canDragContext(p) && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) >= CONTEXT_DRAG;
    const cancelled = e.type !== 'pointerup' || !this.host.gameplayEnabled || endedAway;
    if (!cancelled && p.target) {
      const dx = e.clientX - p.startX;
      const dy = e.clientY - p.startY;
      if (p.target.locked && Math.abs(dx) >= 22 && Math.abs(dx) > Math.abs(dy)) p.target.select(Math.sign(-dx));
      else if (Math.max(p.distance, Math.hypot(dx, dy)) < TAP_SLOP && e.timeStamp - p.downAt < 400) p.target.select();
    }
    this.release(p, cancelled);
  };

  private onTouchEvt = (e: Event): void => {
    if (e.cancelable && isControl(e.target)) e.preventDefault();
  };

  private onGesture = (e: Event): void => {
    if (this.host.gameplayEnabled) e.preventDefault();
  };

  private add(e: PointerEvent, kind: number, el: HTMLElement): Ptr {
    const stale = this.ptrs.get(e.pointerId);
    if (stale) this.release(stale, true);
    const p = this.pool.pop() ?? new Ptr();
    p.id = e.pointerId;
    p.kind = kind;
    p.action = -1;
    p.el = el;
    p.look = false;
    p.x = e.clientX;
    p.y = e.clientY;
    p.t = p.downAt = e.timeStamp;
    p.startX = p.x;
    p.startY = p.y;
    p.distance = 0;
    p.target = null;
    p.gesture = undefined;
    p.timer = 0;
    p.skill = null;
    p.speed = 0;
    p.first = true;
    p.S = Math.max(1, Math.min(innerWidth, innerHeight));
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already-ended pointer */
    }
    this.ptrs.set(p.id, p);
    return p;
  }

  private release(p: Ptr, cancelled: boolean): void {
    this.ptrs.delete(p.id);
    if (p.kind === K_STICK) {
      this.stickId = -1;
      this.stickX = this.stickY = 0;
      this.kx = this.ky = this.mag = 0;
      this.dirty = true;
    } else if (p.kind === K_BUTTON) {
      clearTimeout(p.timer);
      if (p.action >= 0) {
        if (cancelled) this.host.touchCancel(p.action);
        else if (p.action === SLIDE && p.gesture === 'dodge') {
          this.slideExit = window.setTimeout(() => {
            this.slideExit = 0;
            this.host.touchUp(SLIDE);
          }, SLIDE_EXIT_MS);
        } else this.host.touchUp(p.action);
      } else if (!cancelled && p.gesture === 'dodge') this.host.touchTap(DASH);
      else if (!cancelled && (p.gesture === 'context' || p.gesture === 'context-tap')) this.host.touchTap(ACTION_INDEX.get('interact')!);
      else if (!cancelled && p.skill && p.el?.dataset[p.skill] !== 'off') {
        if (p.skill === 'skill1' && this.host.settings.skillTapMenu) {
          p.el?.dispatchEvent(new CustomEvent('signal:skills', { bubbles: true }));
        } else this.host.touchTap(ACTION_INDEX.get(p.skill)!);
      }
      const el = p.el;
      if (el) {
        let still = false;
        for (const q of this.ptrs.values()) if (q.el === el) still = true;
        if (!still) {
          el.classList.remove('down');
          delete el.dataset.selection;
        }
      }
    }
    p.el = null;
    p.target = null;
    this.pool.push(p);
  }

  private stickTo(x: number, y: number): void {
    const T = TOUCH_TUNING;
    const R = this.R;
    let kx = x - this.rectL - this.ox;
    let ky = y - this.rectT - this.oy;
    const len = Math.hypot(kx, ky);
    if (len > R) {
      // Follow stick: the origin trails the finger so reversing direction is instant.
      const over = (len - R) / len;
      this.ox += kx * over;
      this.oy += ky * over;
      kx *= R / len;
      ky *= R / len;
    }
    this.kx = kx;
    this.ky = ky;
    const m = Math.min(1, len / R);
    this.mag = m;
    if (m <= T.stickDeadzone) {
      this.stickX = this.stickY = 0;
    } else {
      const out = Math.pow((m - T.stickDeadzone) / (1 - T.stickDeadzone), T.stickCurve);
      const kl = Math.hypot(kx, ky);
      this.stickX = (kx / kl) * out;
      this.stickY = (-ky / kl) * out; // finger up the screen = forward
    }
    this.dirty = true;
  }

  private lookSample(p: Ptr, x: number, y: number, t: number): void {
    const T = TOUCH_TUNING;
    const dx = x - p.x;
    const dy = y - p.y;
    const dt = (t - p.t) * 0.001;
    p.x = x;
    p.y = y;
    if (t > p.t) p.t = t;
    if (dx === 0 && dy === 0) return;
    const dist = Math.hypot(dx, dy);
    if (p.first) {
      p.first = false;
      if (dist > T.firstMoveReject) return;
    }
    if (dt > 0) {
      const inst = dist / p.S / dt;
      p.speed += (inst - p.speed) * (1 - Math.exp(-dt / T.speedTau));
    }
    const s = this.host.settings;
    const gain = 1 + T.accel * smoothstep(T.accelV0, T.accelV1, p.speed);
    const k = ((T.lookDegPerShortEdge * DEG) / p.S) * gain * s.touchSensitivity * this.host.lookScale;
    // Drag right = turn right (negative yaw); drag up = look up.
    this.host.addLook(-dx * k, -dy * k * T.pitchRatio * (s.invertY ? -1 : 1));
  }
}

/** Gyro aim: rotationRate (deg/s) mapped to camera yaw/pitch, in the screen's current orientation. */
export class GyroAim {
  private listening = false;
  private lastT = -1;
  private probe: ((ok: boolean) => void) | null = null;

  constructor(private host: TouchHost) {}

  async enable(): Promise<boolean> {
    if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') return false;
    const DME = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof DME.requestPermission === 'function') {
      // iOS: must run inside a user gesture, else it rejects.
      try {
        if ((await DME.requestPermission()) !== 'granted') return false;
      } catch {
        return false;
      }
    }
    if (!this.listening) {
      addEventListener('devicemotion', this.onMotion);
      this.listening = true;
    }
    // Desktop browsers expose the API but never deliver samples; only report success on real data.
    return new Promise<boolean>((resolve) => {
      this.probe = resolve;
      setTimeout(() => {
        if (this.probe !== resolve) return;
        this.probe = null;
        removeEventListener('devicemotion', this.onMotion);
        this.listening = false;
        resolve(false);
      }, GYRO_TUNING.probeMs);
    });
  }

  private onMotion = (e: DeviceMotionEvent): void => {
    const r = e.rotationRate;
    if (!r || (r.beta == null && r.gamma == null)) return;
    if (this.probe) {
      const resolve = this.probe;
      this.probe = null;
      resolve(true);
    }
    const t = e.timeStamp;
    const dt = this.lastT < 0 ? 0 : (t - this.lastT) * 0.001;
    this.lastT = t;
    const h = this.host;
    if (!(dt > 0) || dt > 0.1 || !h.settings.gyroAim || !h.gyroActive || !h.gameplayEnabled) return;
    const beta = r.beta ?? 0; // about device x (screen right in portrait)
    const gamma = r.gamma ?? 0; // about device y (screen up in portrait)
    const ang =
      ((screen.orientation && screen.orientation.angle) ??
        ((window as unknown as { orientation?: number }).orientation ?? 0)) * DEG;
    const sn = Math.sin(ang);
    const cs = Math.cos(ang);
    // Screen-up axis in device coords is (sin a, cos a); screen-right is (cos a, -sin a).
    const yawRate = soft(sn * beta + cs * gamma);
    const pitchRate = soft(cs * beta - sn * gamma);
    const k = DEG * dt * GYRO_TUNING.gain * h.lookScale;
    h.addLook(yawRate * k, pitchRate * k * (h.settings.invertY ? -1 : 1));
  };
}

function soft(v: number): number {
  const a = Math.abs(v);
  const db = GYRO_TUNING.deadband;
  return a < db ? v * (a / db) : v;
}
