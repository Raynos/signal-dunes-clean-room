import { ALL_ACTIONS, type Action } from './contracts';

export const KEY_DEFAULTS: Record<Action, readonly string[]> = {
  attack: ['Mouse0'], alt: ['Mouse2'], jump: ['Space'], dash: ['ShiftLeft', 'ShiftRight'],
  slide: ['KeyC', 'ControlLeft', 'ControlRight'], interact: ['KeyF'],
  skill1: ['KeyQ'], skill2: ['KeyE'], skill3: ['KeyR'], swap: ['Tab', 'Digit1', 'Digit2'],
  heal: ['KeyH', 'Digit4'], lock: ['KeyT', 'Mouse1'], map: ['KeyM'],
  inventory: ['KeyI', 'KeyB'], quests: ['KeyJ'], pause: ['Escape'],
};

export const PAD_DEFAULTS: Record<Action, number> = {
  jump: 0, dash: 1, interact: 2, skill3: 3, skill1: 4, skill2: 5, alt: 6, attack: 7,
  map: 8, pause: 9, slide: 10, lock: 11, heal: 12, quests: 13, inventory: 14, swap: 15,
};

export const PAD_LABELS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→'];

export const ACTION_NAMES: Record<Action, string> = {
  attack: 'Attack / draw', alt: 'Lash / aim', jump: 'Jump / leap', dash: 'Dodge / sprint',
  slide: 'Slide / dive', interact: 'Interact', skill1: 'First skill', skill2: 'Second skill',
  skill3: 'Signal Burst', swap: 'Swap / holster', heal: 'Drink', lock: 'Lock on',
  map: 'Chart', inventory: 'Pack', quests: 'Journal', pause: 'Menu',
};

export type KeyOverrides = Partial<Record<Action, string>>;
export type PadOverrides = Partial<Record<Action, number>>;

const RESERVED_KEYS = new Set(['Escape', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyL', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'BracketLeft', 'BracketRight']);
const KEY_NAMES: Record<string, string> = {
  Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Escape: 'Esc', Space: 'Space',
  ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl',
  Backquote: '`', Minus: '−', Equal: '=', Semicolon: ';', Quote: '’', Comma: ',', Period: '.', Slash: '/?', Backslash: '\\',
};

export function keyLabel(code: string): string {
  return KEY_NAMES[code] ?? code.replace(/^(Key|Digit|Numpad)/, '');
}

export function canBindKey(code: string): boolean {
  return !RESERVED_KEYS.has(code) && !/^F\d+$/.test(code) && /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Space|Tab|Shift(?:Left|Right)|Control(?:Left|Right)|Backquote|Minus|Equal|Semicolon|Quote|Comma|Period|Slash|Backslash|Mouse[012])$/.test(code);
}

export function resolvedKeys(overrides: KeyOverrides): Map<string, Action> {
  const keys = new Map<string, Action>();
  for (const action of ALL_ACTIONS) {
    const override = overrides[action];
    for (const code of override ? [override] : KEY_DEFAULTS[action]) keys.set(code, action);
  }
  return keys;
}

export function resolvedPad(overrides: PadOverrides): Action[] {
  const pad = new Array<Action>(16);
  for (const action of ALL_ACTIONS) pad[overrides[action] ?? PAD_DEFAULTS[action]] = action;
  return pad;
}
