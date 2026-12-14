import { describe, expect, it, vi } from 'vitest';
import { G } from '../src/core/g';
import { Input } from '../src/core/input';
import { skillGesture, slideGesture } from '../src/core/inputGestures';
import { groundTravelFollow } from '../src/entities/cameraRig';
import { chartDistance, distinctPins, routeInstruction, waypointRange } from '../src/ui/guidance';
import { enqueueNotice, isEssentialPrompt, soundBearing, threatBand, touchPads, type Notice } from '../src/ui/hudPolicy';

const ready = { danger: true, ride: null, singerFight: false, whip: true, bow: true, ranged: false, skill: true, water: true, call: true, context: false } as const;

function withInput(run: (fixture: { input: Input; tick: (ms?: number) => void; connected: (on: boolean) => void;
  trigger: (value: number) => void; key: (name: string, code: string) => void; cancel: ReturnType<typeof vi.fn> }) => void) {
  let time = 0;
  let connected = true;
  const events = new EventTarget();
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = { index: 0, timestamp: 1, connected: true, axes: [0, 0, 0, 0], buttons };
  const combat = G.combat;
  const cancel = vi.fn();
  G.combat = { cancelInput: cancel } as typeof G.combat;
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('Element', class {});
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('addEventListener', events.addEventListener.bind(events));
  vi.stubGlobal('navigator', { getGamepads: () => connected ? [pad] : [] });
  vi.stubGlobal('performance', { now: () => time });
  try {
    const input = new Input({ style: {} } as HTMLCanvasElement);
    const tick = (ms = 16) => { input.endFrame(); time += ms; input.update(ms / 1000); };
    const key = (name: string, code: string) => events.dispatchEvent(Object.assign(new Event(name, { cancelable: true }),
      { code, repeat: false, metaKey: false, ctrlKey: false }));
    run({ input, tick, connected: (on) => { connected = on; }, trigger: (value) => { buttons[7].value = value; }, key, cancel });
  } finally {
    G.combat = combat;
    vi.unstubAllGlobals();
  }
}

describe('interrupted physical input', () => {
  it('cancels a disconnected draw and requires a fresh trigger press on reconnect', () => withInput(({ input, tick, connected, trigger, cancel }) => {
    trigger(.8);
    tick();
    expect(input.held('attack')).toBe(true);
    connected(false);
    tick();
    expect(input.held('attack')).toBe(false);
    expect(input.released('attack')).toBe(false);
    expect(cancel).toHaveBeenCalledTimes(1);

    connected(true);
    for (let i = 0; i < 6; i++) tick(100);
    expect(input.pressed('attack')).toBe(false);
    expect(input.held('attack')).toBe(false);
    trigger(0);
    tick();
    trigger(.8);
    tick();
    expect(input.pressed('attack')).toBe(true);
    trigger(0);
    tick();
    expect(input.released('attack')).toBe(true);
  }));

  it('discards the old and new actions when a held trigger is remapped', () => withInput(({ input, tick, trigger }) => {
    trigger(.8);
    tick();
    input.gamepad.setBindings({ attack: 6, alt: 7 });
    tick();
    expect(input.released('attack')).toBe(false);
    expect(input.pressed('alt')).toBe(false);
    trigger(0);
    tick();
    trigger(.8);
    tick();
    expect(input.pressed('alt')).toBe(true);
  }));

  it('clears a remapped attack after Cmd without completing its charge', () => withInput(({ input, tick, key }) => {
    input.setKeyboardBindings({ attack: 'KeyZ' });
    key('keydown', 'KeyZ');
    tick();
    expect(input.held('attack')).toBe(true);
    key('keyup', 'MetaLeft');
    tick();
    expect(input.held('attack')).toBe(false);
    expect(input.released('attack')).toBe(false);
    key('keydown', 'KeyZ');
    tick();
    expect(input.pressed('attack')).toBe(true);
  }));

  it('requires a fresh keyboard press after a menu interrupts a held draw', () => withInput(({ input, tick, key }) => {
    input.setKeyboardBindings({ attack: 'KeyZ' });
    key('keydown', 'KeyZ');
    tick();
    expect(input.held('attack')).toBe(true);
    input.setGameplayEnabled(false);
    input.setGameplayEnabled(true);
    tick();
    expect(input.held('attack')).toBe(false);
    expect(input.pressed('attack')).toBe(false);
    key('keyup', 'KeyZ');
    tick();
    expect(input.released('attack')).toBe(false);
    key('keydown', 'KeyZ');
    tick();
    expect(input.pressed('attack')).toBe(true);
  }));
});

function withPointerCapture(run: (fixture: {
  input: Input; lock: (granted: boolean) => void; request: ReturnType<typeof vi.fn>;
  mouse: (type: string, x: number, button?: number, onCanvas?: boolean) => void; tick: (dt?: number) => void;
}) => void) {
  const windowEvents = new EventTarget();
  const doc = Object.assign(new EventTarget(), { pointerLockElement: null as Element | null, exitPointerLock: () => lock(false) });
  const request = vi.fn();
  const canvas = { style: {}, requestPointerLock: request } as unknown as HTMLCanvasElement;
  function lock(granted: boolean) {
    doc.pointerLockElement = granted ? canvas : null;
    doc.dispatchEvent(new Event('pointerlockchange'));
  }
  function mouse(type: string, x: number, button = 0, onCanvas = true) {
    const event = Object.assign(new Event(type, { cancelable:true }), { clientX:x, clientY:200, movementX:0, movementY:0, button });
    Object.defineProperty(event, 'target', { value:onCanvas ? canvas : doc });
    (type === 'mousemove' ? doc : windowEvents).dispatchEvent(event);
  }
  let now = 100;
  vi.stubGlobal('location', { search:'' });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Element', class {});
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('addEventListener', windowEvents.addEventListener.bind(windowEvents));
  vi.stubGlobal('navigator', { getGamepads: () => [], userActivation:{ isActive:true } });
  vi.stubGlobal('performance', { now:() => now });
  try {
    const input = new Input(canvas);
    run({ input, lock, request, mouse, tick:(dt = 16) => { input.endFrame(); now += dt; input.update(dt / 1000); } });
  } finally { vi.unstubAllGlobals(); }
}

describe('canvas aim after a menu interrupts capture', () => {
  it('allows free look and normal clicks immediately when the lock request is refused', () => withPointerCapture(({ input, lock, request, mouse, tick }) => {
    input.requestPointerLock();
    lock(true);
    input.setGameplayEnabled(false);
    expect(input.pointerLocked).toBe(false);
    mouse('mousemove', 380);
    input.setGameplayEnabled(true);
    expect(request).toHaveBeenCalledTimes(2);
    document.dispatchEvent(new Event('pointerlockerror'));
    mouse('mousemove', 640);
    expect(input.consumeLook().yaw).toBe(0);
    mouse('mousemove', 700);
    expect(input.consumeLook().yaw).toBeCloseTo(-.132);
    mouse('mousemove', 30, 0, false);
    mouse('mousemove', 500);
    expect(input.consumeLook().yaw).toBe(0);
    mouse('mousedown', 500);
    tick();
    expect(input.pressed('attack')).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    mouse('mouseup', 500);
    tick(1600);
    mouse('mousedown', 500);
    tick();
    expect(input.pressed('attack')).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    mouse('mouseup', 500);
    input.setGameplayEnabled(false);
    input.setGameplayEnabled(true);
    expect(request).toHaveBeenCalledTimes(3);
    tick();
    expect(input.held('attack')).toBe(false);
  }));

  it('releases a late grant while the menu is open and ignores touch compatibility look', () => withPointerCapture(({ input, lock, mouse, tick }) => {
    input.requestPointerLock();
    input.setGameplayEnabled(false);
    lock(true);
    expect(input.pointerLocked).toBe(false);
    input.setGameplayEnabled(true);
    lock(true);
    input.touchActivity();
    expect(input.device).toBe('touch');
    expect(input.pointerLocked).toBe(false);
    mouse('mousemove', 600);
    mouse('mousemove', 640);
    tick();
    expect(input.consumeLook().yaw).toBe(0);
    expect(input.pressed('pause')).toBe(false);
    input.addLook(.35, -.1);
    expect(input.consumeLook()).toEqual({ yaw:.35,pitch:-.1 });
  }));
});

describe('touch action prompts', () => {
  it('keeps a reachable quest action and required talk usable during combat', () => {
    const speaker = { kind: 'npc', prompt: 'Talk to Jun Marrow', group: 'npc', requiredTalk: () => true };
    const conductor = { kind: 'spire_conductor', prompt: 'Set a charged core', group: 'quest' };
    const rest = { kind: 'campfire', prompt: 'Rest at the Saltcutter Camp', group: 'world' };
    const windlass = { kind: 'route', prompt: 'Ride the Banner windlass down', group: 'world' };
    expect(isEssentialPrompt('interact', speaker.prompt, speaker)).toBe(true);
    expect(isEssentialPrompt('interact', conductor.prompt, conductor)).toBe(true);
    expect(isEssentialPrompt('interact', rest.prompt, rest)).toBe(false);
    expect(isEssentialPrompt('interact', rest.prompt, speaker)).toBe(false);
    expect(isEssentialPrompt('jump', 'Climb', rest)).toBe(true);
    expect(isEssentialPrompt('interact', windlass.prompt, windlass)).toBe(true);
  });

  it('keeps marked routes into, back to and out of the Undercroft actionable', () => {
    const routes = [
      { kind: 'dungeon_enter', prompt: 'Climb down into the Sink', group: 'world' },
      { kind: 'dungeon_resume', prompt: 'Return to the reached Undercroft landing', group: 'world' },
      { kind: 'dungeon_exit', prompt: 'Climb the keeper’s supply rope', group: 'dungeon' },
    ];
    for (const route of routes) expect(isEssentialPrompt('interact', route.prompt, route)).toBe(true);
    const clue = { kind: 'read', prompt: 'Read the five sockets', group: 'dungeon' };
    expect(isEssentialPrompt('interact', clue.prompt, clue)).toBe(false);
  });

  it('keeps active caravan work reachable while danger narrows the touch arc', () => {
    const trace = { kind: 'cut', prompt: 'Cut the snagged lead trace', group: 'happening' };
    const wheel = { kind: 'repair', prompt: 'Brace the wheel while Nadi sets the pin', group: 'happening' };
    for (const job of [trace, wheel]) expect(isEssentialPrompt('interact', job.prompt, job)).toBe(true);
    expect(isEssentialPrompt('interact', trace.prompt, { ...trace, group: 'world' })).toBe(false);
    expect(isEssentialPrompt('interact', trace.prompt, wheel)).toBe(false);
  });
});

describe('touch combat and guidance', () => {
  it('keeps an on-foot viewing bearing during a lateral correction or wall glance', () => {
    expect(groundTravelFollow({ x:-1, y:0 }, -.9)).toBe(0);
    expect(groundTravelFollow({ x:.29, y:.95 }, .3)).toBe(0);
    expect(groundTravelFollow({ x:0, y:1 }, .78)).toBe(0);
    expect(groundTravelFollow({ x:.06, y:.95 }, .15)).toBe(1);
    expect(groundTravelFollow({ x:.17, y:.95 }, .32)).toBeGreaterThan(0);
  });
  it('keeps a cue readable through small camera movement and follows a deliberate turn', () => {
    expect(soundBearing(.42, 'ahead')).toBe('ahead');
    expect(soundBearing(.69, 'ahead')).toBe('right');
    expect(soundBearing(.29, 'right')).toBe('right');
    expect(soundBearing(-.97, 'right')).toBe('left');
    expect(soundBearing(-2.4, 'left')).toBe('behind');
    expect(soundBearing(2.04, 'behind')).toBe('behind');
  });
  it('keeps Swap in reach on calling sand below the moving mountain', () => {
    for (const ranged of [false, true]) {
      const pads = touchPads({ ...ready, ranged, singerFight: true, context: true });
      expect([...pads].sort()).toEqual(['alt', 'attack', 'dodge', 'heal', 'jump', 'skill1', 'swap']);
    }
    expect(touchPads({ ...ready, singerFight: true, context: true, bow: false }).has('swap')).toBe(false);
  });
  it('keeps the attack, evasion and jump pads within the seven-pad combat limit', () => {
    expect([...touchPads(ready)].sort()).toEqual(['alt', 'attack', 'dodge', 'heal', 'jump', 'skill1', 'swap']);
    expect(touchPads({ ...ready, context: true }).has('swap')).toBe(false);
    expect([...touchPads({ ...ready, ride: 'singer' })]).toEqual(['dodge', 'jump', 'slide']);
    expect([...touchPads({ ...ready, ride: 'singer', singerFight: true })]).toEqual(['dodge', 'jump', 'slide', 'attack', 'swap', 'heal']);
    expect([...touchPads({ ...ready, ride: 'singer', singerFight: true, ranged: true })]).toEqual(['dodge', 'jump', 'slide', 'attack', 'swap', 'alt', 'heal']);
    expect([...touchPads({ ...ready, ride: 'camel' })]).toEqual(['dodge', 'jump', 'dismount']);
    expect(touchPads({ ...ready, danger: false, bow: false }).has('slide')).toBe(true);
  });

  it('mirrors the skill fan, rejects release outside, and reserves slide for a down flick', () => {
    expect(skillGesture(2, 1, false)).toBe('skill1');
    expect(skillGesture(-24, -32, false)).toBe('skill2');
    expect(skillGesture(24, -32, true)).toBe('skill2');
    expect(skillGesture(26, -24, false)).toBe('skill3');
    expect(skillGesture(0, 32, false)).toBeNull();
    expect(skillGesture(0, -165, false)).toBeNull();
    expect(slideGesture(2, 18)).toBe(true);
    expect(slideGesture(24, 22)).toBe(false);
  });

  it('retains one primary destination where quest markers coincide', () => {
    const side = { x: 0, z: 1, label: 'Vendor', questId: 'side', kind: 'side' };
    const main = { x: 0, z: 2, label: 'Talk to the vendor', questId: 'main', kind: 'main' };
    expect(distinctPins([side, main], 4)).toEqual([main]);
    expect(distinctPins([side, { ...main, y: -12 }], 4)).toHaveLength(2);
  });

  it('reads the distance to the visible turn and gives the descent from the watch-post a name', () => {
    const pin = { x:8, y:-12, z:22, label:'Speak with Brask', questId:'main_02_lastwater', kind:'main' };
    const next = { x:-29, y:12.7, z:-12, name:'Take the sand chute down to Lastwater' };
    const route = { next, final:{ ...pin,name:pin.label,floor:'surface' }, path:[next],distance:65 };
    expect(waypointRange({ x:-28.8,y:8,z:-12.1 }, next)).toBeCloseTo(4.7053, 3);
    expect(routeInstruction(pin, route)).toBe('Take the striped gate to the sand chute');
    expect(routeInstruction(pin, { ...route,blocked:true })).toBeUndefined();
    expect(routeInstruction(pin, { ...route,next:{ ...next,name:'Follow the path' } })).toBeUndefined();
  });

  it('distinguishes a partial way down from the whole road back to Per',()=>{
    const final={x:-16,y:-12.975,z:-6,name:'Speak with Per Onnoway',floor:'surface'};
    const next={x:-145.93,y:47.11,z:160.58,name:'Follow the open ground'};
    const route={final,next,blocked:true,path:[next],distance:44.58};
    const from={x:-171.76,z:193.7};
    expect(chartDistance(route,from)).toBe('253 m away · 45 m mapped');
    expect(chartDistance({...route,path:[],distance:0},from)).toBe('253 m away · No route mapped');
    expect(chartDistance({...route,final:{...final,floor:'loft'}},from)).toBe('45 m mapped');
    expect(chartDistance({...route,distance:303.8,blocked:false},from)).toBe('304 m by route');
  });

  it('folds repeated notices and gives a warning precedence over rewards', () => {
    const queue: Notice[] = [];
    enqueueNotice(queue, { title: 'Horn Bow', kind: 'loot' });
    enqueueNotice(queue, { title: 'Horn Bow', kind: 'loot' });
    enqueueNotice(queue, { title: 'Dodge as the attack comes', kind: 'tip' });
    expect(queue.map((n) => [n.kind, n.count])).toEqual([['tip', undefined], ['loot', 2]]);
    expect(threatBand(-3)).toBe('trivial');
    expect(threatBand(2)).toBe('higher');
    expect(threatBand(3)).toBe('danger');
  });
});
