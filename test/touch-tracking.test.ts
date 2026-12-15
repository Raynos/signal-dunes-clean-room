import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../src/core/input';
import { G } from '../src/core/g';
import { Chart } from '../src/ui/chart';

// Drive the real bound pointer handlers without a browser or an emulated clock.
class Pad extends EventTarget {
  dataset: Record<string, string>;
  style = { setProperty() {} };
  classList = { add() {}, remove() {}, toggle() {} };
  constructor(touch: string, action = '') {
    super();
    this.dataset = { touch, action };
  }
  closest(selector: string) {
    return selector === '[data-action]' ? (this.dataset.action ? this : null) : this;
  }
  hasAttribute(name: string) { return name === 'data-look' && this.dataset.action === 'attack'; }
  getBoundingClientRect() { return { left: 0, top: 0 }; }
  setPointerCapture() {}
}

const original = { ui: G.ui, combat: G.combat };
afterEach(() => {
  Object.assign(G, original);
  vi.unstubAllGlobals();
});

function controls() {
  const windowEvents = new EventTarget();
  const stick = new Pad('move');
  const look = new Pad('look');
  const attack = new Pad('', 'attack');
  const root = Object.assign(new EventTarget(), {
    querySelectorAll: () => [stick, look, attack],
    querySelector: () => stick,
    contains: () => true,
  });
  vi.stubGlobal('location', { search: '?input=touch' });
  vi.stubGlobal('innerWidth', 360);
  vi.stubGlobal('innerHeight', 740);
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('Element', Pad);
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '56' }));
  vi.stubGlobal('addEventListener', windowEvents.addEventListener.bind(windowEvents));
  vi.stubGlobal('navigator', { getGamepads: () => [] });
  const runner = { alive: true, remove: false, targetable: true };
  const second = { ...runner };
  const targetAt = vi.fn(() => runner);
  const tapTarget = vi.fn();
  const switchLock = vi.fn();
  G.ui = { world: { targetAt, tapTarget } };
  G.combat = { lockTarget: null, switchLock, cancelInput: vi.fn() } as unknown as typeof G.combat;
  const input = new Input({ style: {} } as HTMLCanvasElement);
  input.bindTouch(root as unknown as HTMLElement);
  function send(type: string, target: Pad, pointerId: number, x = 100, y = 120, pointerType = 'touch') {
    const e = Object.assign(new Event(type, { cancelable: true }), { pointerType, pointerId, clientX: x, clientY: y });
    Object.defineProperty(e, 'target', { value: target });
    (type === 'pointerdown' ? root : windowEvents).dispatchEvent(e);
  }
  return { input, root, stick, attack, look, runner, second, targetAt, tapTarget, switchLock, send };
}

describe('touch lock under moving enemies', () => {
  it('ignores mouse contacts on the look surface and discards taps after capture loss', () => {
    const { targetAt, tapTarget, send, look } = controls();
    send('pointerdown', look, 1, 100, 100, 'mouse');
    send('pointerup', look, 1, 100, 100, 'mouse');
    expect(targetAt).not.toHaveBeenCalled();
    send('pointerdown', look, 2);
    send('lostpointercapture', look, 2);
    send('pointerup', look, 2);
    expect(targetAt).toHaveBeenCalledTimes(1);
    expect(tapTarget).not.toHaveBeenCalled();
  });

  it('keeps the runner at touchdown while a second enemy crosses and small thumb drift stays still', () => {
    const { input, runner, second, targetAt, tapTarget, send, look } = controls();
    send('pointerdown', look, 4);
    targetAt.mockReturnValue(second);
    send('pointermove', look, 4, 105, 115);
    send('pointerup', look, 4, 105, 115);
    expect(input.consumeLook()).toEqual({ yaw: 0, pitch: 0 });
    expect(tapTarget).toHaveBeenCalledExactlyOnceWith(runner);
    expect(targetAt).toHaveBeenCalledTimes(1);
  });

  it('does not hand an interrupted tap to another enemy or commit a stale switch', () => {
    const { runner, second, tapTarget, switchLock, send, look } = controls();
    send('pointerdown', look, 1);
    runner.alive = false;
    send('pointerup', look, 1);
    runner.alive = true;
    send('pointerdown', look, 2);
    send('pointercancel', look, 2);
    send('pointerdown', look, 3);
    send('pointerup', look, 3, 130);
    Object.assign(G.combat, { lockTarget: runner });
    send('pointerdown', look, 4);
    Object.assign(G.combat, { lockTarget: second });
    send('pointerup', look, 4, 62);
    expect(tapTarget).not.toHaveBeenCalled();
    expect(switchLock).not.toHaveBeenCalled();
  });

  it('aims vertically through brackets and reserves a horizontal swipe for switching', () => {
    const { runner, input, tapTarget, switchLock, send, look } = controls();
    Object.assign(G.combat, { lockTarget: runner });
    send('pointerdown', look, 9);
    send('pointermove', look, 9, 100, 100);
    send('pointerup', look, 9, 100, 100);
    expect(input.consumeLook().pitch).toBeGreaterThan(0);
    send('pointerdown', look, 10);
    send('pointermove', look, 10, 65);
    send('pointerup', look, 10, 65);
    expect(input.consumeLook().yaw).toBe(0);
    expect(switchLock).toHaveBeenCalledExactlyOnceWith(1);
    expect(tapTarget).not.toHaveBeenCalled();
  });

  it('keeps fine first-person aim live even over an enemy', () => {
    const { input, targetAt, send, look } = controls();
    Object.assign(G.combat, { stance: 'ranged' });
    send('pointerdown', look, 1);
    send('pointermove', look, 1, 101, 121);
    send('pointerup', look, 1, 101, 121);
    expect(input.consumeLook().yaw).toBeLessThan(0);
    expect(targetAt).not.toHaveBeenCalled();
  });

  it('keeps stick and drag aim independent, then cancels all three fingers on rotation', () => {
    const { input, root, tapTarget, send, look, stick, attack } = controls();
    send('pointerdown', stick, 4);
    send('pointerdown', look, 5);
    send('pointerdown', attack, 6);
    send('pointermove', stick, 4, 100, 70);
    send('pointermove', attack, 6, 120);
    input.update(.016);
    expect(input.move.y).toBeGreaterThan(.5);
    expect(input.held('attack')).toBe(true);
    expect(input.consumeLook().yaw).toBeLessThan(0);
    input.endFrame();
    send('pointermove', attack, 6, 133);
    input.bindTouch(root as unknown as HTMLElement);
    send('pointerup', stick, 4);
    send('pointerup', look, 5);
    send('pointerup', attack, 6);
    input.update(.016);
    expect(input.consumeLook()).toEqual({ yaw: 0, pitch: 0 });
    expect(input.move.y).toBe(0);
    expect(input.held('attack')).toBe(false);
    expect(input.released('attack')).toBe(false);
    expect(tapTarget).not.toHaveBeenCalled();
  });
});

function chartFixture() {
  const canvas = { setPointerCapture() {}, getBoundingClientRect: () => ({ left: 20, top: 50 }) };
  const wrap = { clientWidth: 360, clientHeight: 320 };
  const chart = new Chart({} as never);
  Object.assign(chart, { canvas, wrap, w: 360, h: 320, scale: 1, minScale: .5 });
  const point = (pointerId: number, clientX: number, clientY = 210) => ({
    button: 0, pointerId, clientX, clientY, type: 'pointerup',
  } as PointerEvent);
  return { chart, point, wrap };
}

describe('survey gestures', () => {
  it('recovers from missing capture and releases a cancelled drag without selecting', () => {
    const { chart, point } = chartFixture();
    vi.spyOn(chart['canvas']!, 'setPointerCapture').mockImplementationOnce(() => { throw new Error('inactive'); });
    chart['down'](point(3, 180));
    expect(chart['pointers'].size).toBe(0);
    chart['down'](point(4, 200));
    chart['up']({ ...point(4, 200), type: 'lostpointercapture' } as PointerEvent);
    expect(chart['pointers'].size).toBe(0);
    chart['down'](point(5, 200));
    chart['move'](point(5, 217));
    expect(chart['x']).toBeCloseTo(-17);
  });

  it('separates a preview from a tracked place and remembers the active marker after reopening', () => {
    const ui = { chartPin: null, zoneMap: { version: 0, visiblePois: () => [], discovered: new Set() } };
    const chart = new Chart(ui as never);
    const detail = { innerHTML: '' };
    Object.assign(chart, {
      root: { querySelector: (selector: string) => selector === '.chart-detail' ? detail : null },
      places: [
        { id: 'lastwater', name: 'Lastwater', x: -8, z: 14, floor: 'surface' },
        { id: 'fenn', name: 'Fenn', x: -10, z: 10, floor: 'surface' },
      ],
    });
    chart.select('lastwater');
    expect(ui.chartPin).toBeNull();
    expect(detail.innerHTML).toContain('Track this place');
    chart.track();
    expect(detail.innerHTML).toContain('Tracking');
    expect(detail.innerHTML).not.toContain('Track this place');
    chart.enter();
    expect(chart['selectedId']()).toBe('lastwater');
    chart.select('fenn');
    expect(detail.innerHTML).toContain('Replace map pin');
    expect(detail.innerHTML).toContain('Clear pin · Lastwater');
    expect(ui.chartPin).toMatchObject({ questId: 'chart-lastwater' });
    chart.track();
    expect(ui.chartPin).toMatchObject({ questId: 'chart-fenn' });
    chart.clear();
    expect(ui.chartPin).toBeNull();
    expect(chart['selectedId']()).toBeUndefined();
  });

  it('zooms on the first moving sample and keeps the landmark under the moving midpoint', () => {
    const { chart, point } = chartFixture();
    chart['down'](point(1, 180));
    chart['down'](point(2, 260));
    chart['move'](point(2, 300));
    expect(chart['scale']).toBeCloseTo(1.5);
    expect(chart['px'](20)).toBeCloseTo(220);
    chart['move'](point(1, 140));
    expect(chart['scale']).toBeCloseTo(2);
    expect(chart['px'](20)).toBeCloseTo(200);
  });

  it('never selects an unseen marker, a two-finger tap or a contact from before rotation', () => {
    const { chart, point, wrap } = chartFixture();
    const select = vi.spyOn(chart, 'select').mockImplementation(() => {});
    const hidden = { id: 'hidden', x: 0, z: 0 };
    const shown = { id: 'shown', x: 4, z: 0 };
    Object.assign(chart, { visiblePlaces: [shown], places: [hidden, shown] });
    chart['down'](point(1, 200));
    chart['down'](point(2, 204));
    chart['up'](point(1, 200));
    chart['up'](point(2, 204));
    chart['down'](point(3, 200));
    vi.stubGlobal('devicePixelRatio', 1);
    wrap.clientWidth = 400;
    chart['resize']();
    chart['up'](point(3, 220));
    expect(select).not.toHaveBeenCalled();
    chart['down'](point(4, 220));
    chart['up'](point(4, 220));
    expect(select).toHaveBeenCalledExactlyOnceWith('shown', false);
  });
});
