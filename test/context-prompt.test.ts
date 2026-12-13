import { describe, expect, test, vi } from 'vitest';
import { chooseContextPosition, type PromptPoint, type ScreenBox } from '../src/ui/contextPrompt';
import { TouchControls } from '../src/core/inputTouch';

const box = (left: number, top: number, width: number, height: number): ScreenBox => ({ left, top, right:left + width, bottom:top + height });
const prompt = (p: PromptPoint, w: number, h: number) => box(p.x - w / 2, p.y, w, h);
const touches = (a: ScreenBox, b: ScreenBox) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe('on-foot context prompts', () => {
  test('clears the west-road courier and both action sides', () => {
    const view = box(9,9,856,384);
    const courier = box(343,188,91,175);
    const ui = [box(16,76,218,32), box(68,238,117,117), box(648,155,220,235), box(346,18,194,40)];
    const p = chooseContextPosition(view, 196, 48, courier, ui, false);
    expect([courier,...ui].some(item => touches(prompt(p,196,48),item))).toBe(false);
    const move = box(345,188,91,175);
    expect(chooseContextPosition(view,196,48,move,ui,false,p)).toBe(p);
  });

  test('spares the narrow portrait pads and cutouts with a two-line label', () => {
    const view = box(9,56,342,641);
    const courier = box(119,350,129,264);
    const ui = [box(9,56,226,103), box(235,56,103,131), box(16,562,115,120), box(234,509,109,160), box(45,202,259,33)];
    const p = chooseContextPosition(view, 199, 62, courier, ui, true);
    const badge = prompt(p,199,62);
    expect([courier,...ui].some(item => touches(badge,item))).toBe(false);
    expect(badge.left).toBeGreaterThanOrEqual(view.left);
    expect(badge.right).toBeLessThanOrEqual(view.right);
    expect(badge.top).toBeGreaterThanOrEqual(view.top);
    expect(badge.bottom).toBeLessThanOrEqual(view.bottom);
  });

  test('moves when the previous slot becomes obstructed in short landscape', () => {
    const view = box(56,9,528,321);
    const courier = box(260,154,94,166);
    const left = box(56,196,168,124);
    const right = box(439,188,143,139);
    const inventory = box(56,9,60,58);
    const p = chooseContextPosition(view, 212, 56, courier, [left, right, inventory], true, { x:304, y:210 });
    expect([courier,left,right,inventory].some(item => touches(prompt(p,212,56),item))).toBe(false);
  });

  test('uses the gap above a speaker’s name if the stick and pads fill the lower lane', () => {
    const view = box(9,9,342,722);
    const courier = box(100,433,85,160);
    const ui = [box(12,12,48,48), box(82,14,190,49), box(66,333,162,51), box(34,577,104,104),
      box(165,597,48,48), box(201,651,51,48), box(240,493,113,154), box(121,390,78,141)];
    const p = chooseContextPosition(view,202,57,courier,ui,false);
    expect(p.y + 57).toBeLessThanOrEqual(333);
    expect([courier,...ui].some(item => touches(prompt(p,202,57),item))).toBe(false);
  });
});

test('a touch hold uses the live choices even while the ellipsis has an old state', () => {
  class Button extends EventTarget {
    dataset: Record<string, string> = { action:'interact' };
    ordinary = true;
    classList = { add:vi.fn(), remove:vi.fn(), contains:(name: string) => name === 'context-position' && this.ordinary };
    closest() { return this; }
    hasAttribute(name: string) { return name === 'data-context-options'; }
  }
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout });
  vi.stubGlobal('Element', Button);
  vi.stubGlobal('innerWidth', 360);
  vi.stubGlobal('innerHeight', 740);
  try {
    const btn = new Button(), opens = vi.fn();
    btn.addEventListener('signal:context', opens);
    const host = {
      settings:{ touchSensitivity:1, invertY:false, gyroAim:false, skillTapMenu:false },
      lookScale:1, gameplayEnabled:true, gyroActive:false, contextAvailable:true,
      addLook:vi.fn(), touchDown:vi.fn(), touchUp:vi.fn(), touchTap:vi.fn(), touchCancel:vi.fn(),
      lockedAt:() => false, selectTarget:vi.fn(), touchActivity:vi.fn(),
    };
    const touch = new TouchControls(host) as unknown as {
      root: object; onDown(e: PointerEvent): void; onMove(e: PointerEvent): void; onUp(e: PointerEvent): void;
    };
    touch.root = { contains:(el: Button) => el === btn };
    const event = { target:btn, clientX:50, clientY:50, pointerId:2, pointerType:'touch', timeStamp:0, preventDefault:vi.fn() };
    const down = { ...event, type:'pointerdown' } as unknown as PointerEvent;
    const up = { ...event, type:'pointerup', timeStamp:420 } as unknown as PointerEvent;
    touch.onDown(down);
    vi.advanceTimersByTime(400);
    touch.onUp(up);
    expect(opens).toHaveBeenCalledTimes(1);
    expect(host.touchDown).not.toHaveBeenCalled();
    expect(host.touchTap).not.toHaveBeenCalled();

    btn.dataset.gesture = 'context';
    host.contextAvailable = false;
    touch.onDown(down);
    expect(host.touchTap).not.toHaveBeenCalled();
    touch.onUp(up);
    vi.advanceTimersByTime(400);
    expect(opens).toHaveBeenCalledTimes(1);
    expect(host.touchTap).toHaveBeenCalledTimes(1);
    expect(host.touchDown).not.toHaveBeenCalled();

    for (const choices of [false,true]) {
      host.contextAvailable = choices;
      touch.onDown(down);
      touch.onMove({ ...event, type:'pointermove', clientX:68, timeStamp:30 } as unknown as PointerEvent);
      touch.onMove({ ...event, type:'pointermove', clientX:78, timeStamp:60 } as unknown as PointerEvent);
      vi.advanceTimersByTime(400);
      touch.onUp(up);
    }
    expect(host.addLook).toHaveBeenCalled();
    expect(host.touchTap).toHaveBeenCalledTimes(1);
    expect(opens).toHaveBeenCalledTimes(1);

    touch.onDown(down);
    touch.onUp({ ...up, clientX:80 } as PointerEvent);
    expect(host.touchTap).toHaveBeenCalledTimes(1);

    btn.ordinary = false;
    host.contextAvailable = false;
    touch.onDown(down);
    expect(host.touchDown).toHaveBeenCalledTimes(1);
    touch.onUp(up);
    expect(host.touchUp).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
