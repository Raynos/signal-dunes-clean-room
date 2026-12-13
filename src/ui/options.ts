import { G } from '../core/g';
import { ALL_ACTIONS, type Action } from '../core/contracts';
import { ACTION_NAMES, KEY_DEFAULTS, PAD_DEFAULTS, PAD_LABELS, keyLabel } from '../core/inputBindings';
import { esc } from './dom';
import { NUMBER_RANGES, type UISettings } from './settings';

export type OptionPage = 'controls' | 'picture' | 'audio' | 'access' | 'bindings';
export type BindingKind = 'keys' | 'pad';
export interface PendingBind { kind: BindingKind; action: Action }

const TABS: [OptionPage, string][] = [['controls', 'Controls'], ['picture', 'Picture'], ['audio', 'Audio'], ['access', 'Accessibility'], ['bindings', 'Bindings']];
const GRADES = ['Auto', 'Low', 'Medium', 'High', 'Ultra'];
const PERCENT = (v: number) => `${Math.round(v * 100)}%`;
const MULT = (v: number) => `${v.toFixed(2)}×`;
export function settingValue(key: string, value: number): string {
  return key === 'sens' || key === 'aimSensitivity' || key === 'textScale' || key === 'controlScale' ? MULT(value) : PERCENT(value);
}

export function optionsBody(s: UISettings, page: OptionPage, bindingKind: BindingKind, pending: PendingBind | null, status: string) {
  const tabs = TABS.map(([id, label]) => `<button type="button" data-act="option-page" data-arg="${id}" aria-pressed="${page === id}">${label}</button>`).join('');
  const range = (id: keyof UISettings, label: string, hint = '') => {
    const [min, max] = NUMBER_RANGES[id]!;
    const value = Number(s[id]);
    return `<label class="option-row" for="opt-${id}"><span><strong>${label}</strong>${hint ? `<small>${hint}</small>` : ''}</span><span class="option-range"><input id="opt-${id}" type="range" min="${min}" max="${max}" step="0.01" value="${value}" data-setting="${id}" /><output for="opt-${id}">${settingValue(id, value)}</output></span></label>`;
  };
  const toggle = (id: keyof UISettings, label: string, hint = '') =>
    `<label class="option-row option-switch" for="opt-${id}"><span><strong>${label}</strong>${hint ? `<small>${hint}</small>` : ''}</span><input id="opt-${id}" type="checkbox" data-setting="${id}"${s[id] ? ' checked' : ''} /></label>`;
  let body = '';
  switch (page) {
    case 'controls':
      body = range('sens', 'Look sensitivity') + range('aimSensitivity', 'Ranged sensitivity') + range('aimAssist', 'Aim assist', 'Camera friction and shot alignment') +
        toggle('invertY', 'Invert vertical look') + toggle('pointerLock', 'Capture mouse on desktop', 'Turn off for free-cursor aiming') +
        toggle('lefty', 'Left-handed layout', 'Mirror the stick and the action arc') + range('controlScale', 'Touch control size') +
        toggle('skillTapMenu', 'Tap to open the skill tray', 'Choose a skill by name') + toggle('gyro', 'Motion aiming') + range('deadzone', 'Gamepad dead zone');
      break;
    case 'picture': {
      const params = new URLSearchParams(location.search);
      const q = params.has('q') ? G.quality?.tier ?? -1 : -1;
      body = `<div class="option-row"><span><strong>Rendering quality</strong><small>Currently ${GRADES[(G.quality?.tier ?? -1) + 1] ?? 'Auto'}</small></span><div class="option-grades">${GRADES.map((name, i) => `<button type="button" data-act="quality" data-arg="${i - 1}" aria-pressed="${s.quality === i - 1}">${name}</button>`).join('')}</div></div>${q !== s.quality ? '<button type="button" class="bt gold option-restart" data-act="reload">Restart to apply</button>' : ''}` +
        range('shake', 'Camera shake') + range('flash', 'Effect flash') + toggle('reduceMotion', 'Reduce motion', 'Calmer transitions and cinematic camera');
      break;
    }
    case 'audio':
      body = range('master', 'Master volume') + range('music', 'Score') + range('sfx', 'Sound effects') +
        toggle('mono', 'Mono mix') + toggle('subtitles', 'Sound captions', 'Include direction for important sounds') + toggle('haptics', 'Haptic feedback');
      break;
    case 'access':
      body = toggle('contrast', 'High contrast interface') + range('textScale', 'Reading size') + toggle('dialogueInstant', 'Show all dialogue text immediately') + toggle('hints', 'Contextual tutorials') +
        toggle('lefty', 'Left-handed layout') + toggle('skillTapMenu', 'Tap to open the skill tray') + toggle('subtitles', 'Sound captions') + toggle('reduceMotion', 'Reduce motion');
      break;
    case 'bindings': {
      const row = (action: Action) => {
        const value = bindingKind === 'keys' ? keyLabel(s.keyBindings[action] ?? KEY_DEFAULTS[action][0]) : PAD_LABELS[s.padBindings[action] ?? PAD_DEFAULTS[action]];
        const waiting = pending?.action === action && pending.kind === bindingKind;
        const label = waiting ? (pending.kind === 'keys' ? 'Press a key or mouse button' : 'Press a gamepad button') : value;
        return `<div class="option-row"><strong>${ACTION_NAMES[action]}</strong><button type="button" class="binding-key${waiting ? ' pending' : ''}" data-act="bind" data-arg="${action}"${action === 'pause' && bindingKind === 'keys' ? ' disabled' : ''}>${label}</button></div>`;
      };
      body = `<div class="binding-top"><button type="button" data-act="bind-device" data-arg="keys" aria-pressed="${bindingKind === 'keys'}">Keyboard + mouse</button><button type="button" data-act="bind-device" data-arg="pad" aria-pressed="${bindingKind === 'pad'}">Gamepad</button><button type="button" data-act="bind-reset">Restore defaults</button></div><div class="binding-status" role="status">${esc(status)}</div>${ALL_ACTIONS.map(row).join('')}`;
      break;
    }
  }
  return `<nav class="option-tabs" aria-label="Settings pages">${tabs}</nav><div class="option-body">${body}</div>`;
}
