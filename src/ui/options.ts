import { G } from '../core/g';
import { ALL_ACTIONS, type Action } from '../core/contracts';
import { ACTION_NAMES, KEY_DEFAULTS, PAD_DEFAULTS, PAD_LABELS, keyLabel } from '../core/inputBindings';
import { esc } from './dom';
import { icon } from './icons';
import { NUMBER_RANGES, type UISettings } from './settings';

export type OptionPage = 'controls' | 'picture' | 'audio' | 'access' | 'bindings';
export type BindingKind = 'keys' | 'pad';
export interface PendingBind { kind: BindingKind; action: Action }

const TABS: [OptionPage, string, string][] = [
  ['controls', 'Controls', 'ads'], ['picture', 'Picture', 'sun'], ['audio', 'Audio', 'speaker'],
  ['access', 'Accessibility', 'eye'], ['bindings', 'Bindings', 'settings'],
];
const GRADES = ['Auto', 'Low', 'Medium', 'High', 'Ultra'];
const PERCENT = (v: number) => `${Math.round(v * 100)}%`;
const MULT = (v: number) => `${v.toFixed(2)}×`;
export function settingValue(key: string, value: number): string {
  return key === 'sens' || key === 'aimSensitivity' || key === 'textScale' || key === 'controlScale' ? MULT(value) : PERCENT(value);
}

export function optionsBody(s: UISettings, page: OptionPage, bindingKind: BindingKind, pending: PendingBind | null, status: string) {
  const tabs = TABS.map(([id, label, glyph]) => `<button type="button" data-act="option-page" data-arg="${id}" aria-pressed="${page === id}">${icon(glyph)}<span>${label}</span></button>`).join('');
  const group = (label: string, inputs: string) => `<section class="option-group"><h3>${label}</h3>${inputs}</section>`;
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
      body = group('Aiming', range('sens', 'Look sensitivity') + range('aimSensitivity', 'Ranged sensitivity') + range('aimAssist', 'Aim assist', 'Camera friction and shot alignment') +
        toggle('invertY', 'Invert vertical look') + toggle('gyro', 'Motion aiming')) +
        group('Handling', toggle('lefty', 'Left-handed layout', 'Mirror the stick and the action arc') + range('controlScale', 'Touch control size') +
          toggle('skillTapMenu', 'Tap to open the skill tray', 'Choose a skill by name') + range('deadzone', 'Gamepad dead zone') +
          toggle('pointerLock', 'Capture mouse on desktop', 'Turn off for free-cursor aiming'));
      break;
    case 'picture': {
      const params = new URLSearchParams(location.search);
      const q = params.has('q') ? G.quality?.tier ?? -1 : -1;
      const quality = `<div class="option-row option-quality"><span><strong>Rendering quality</strong><small>Currently ${GRADES[(G.quality?.tier ?? -1) + 1] ?? 'Auto'}</small></span><div class="option-grades">${GRADES.map((name, i) => `<button type="button" data-act="quality" data-arg="${i - 1}" aria-pressed="${s.quality === i - 1}">${name}</button>`).join('')}</div></div>${q !== s.quality ? '<button type="button" class="bt gold option-restart" data-act="reload">Restart to apply</button>' : ''}`;
      body = group('Image', quality) + group('Motion', range('shake', 'Camera shake') + range('flash', 'Effect flash') +
        toggle('reduceMotion', 'Reduce motion', 'Calmer transitions and cinematic camera'));
      break;
    }
    case 'audio':
      body = group('Levels', range('master', 'Master volume') + range('music', 'Score') + range('sfx', 'Sound effects')) +
        group('Playback', toggle('mono', 'Mono mix', 'Send both channels to each output') + stereoDiagram() +
          toggle('protectPeaks', 'Reduce loud peaks', 'Soften the loudest strikes and explosions') +
          ('audioSession' in navigator ? toggle('playInSilentMode', 'Play in silent mode') : '') +
          toggle('subtitles', 'Sound captions', 'Include direction for important sounds') + toggle('haptics', 'Haptic feedback'));
      break;
    case 'access':
      body = group('Reading', toggle('contrast', 'High contrast interface') + range('textScale', 'Reading size') +
        toggle('dialogueInstant', 'Show all dialogue text immediately') + toggle('subtitles', 'Sound captions')) +
        group('Interaction', toggle('hints', 'Contextual tutorials') + toggle('lefty', 'Left-handed layout') +
          toggle('skillTapMenu', 'Tap to open the skill tray') + toggle('reduceMotion', 'Reduce motion'));
      break;
    case 'bindings': {
      const row = (action: Action) => {
        const value = bindingKind === 'keys' ? keyLabel(s.keyBindings[action] ?? KEY_DEFAULTS[action][0]) : PAD_LABELS[s.padBindings[action] ?? PAD_DEFAULTS[action]];
        const waiting = pending?.action === action && pending.kind === bindingKind;
        const label = waiting ? (pending.kind === 'keys' ? 'Press a key or mouse button' : 'Press a gamepad button') : value;
        return `<div class="option-row"><strong>${ACTION_NAMES[action]}</strong><button type="button" class="binding-key${waiting ? ' pending' : ''}" data-act="bind" data-arg="${action}"${action === 'pause' && bindingKind === 'keys' ? ' disabled' : ''}>${label}</button></div>`;
      };
      const devices = `<div class="binding-top"><button type="button" data-act="bind-device" data-arg="keys" aria-pressed="${bindingKind === 'keys'}">Keyboard + mouse</button><button type="button" data-act="bind-device" data-arg="pad" aria-pressed="${bindingKind === 'pad'}">Gamepad</button><button type="button" data-act="bind-reset">Restore defaults</button></div><div class="binding-status" role="status">${esc(status)}</div>`;
      body = `<div class="option-bindings">${devices}${group('Actions', ALL_ACTIONS.map(row).join(''))}</div>`;
      break;
    }
  }
  return `<div class="options-folio"><nav class="option-tabs" aria-label="Settings pages">${tabs}</nav><div class="option-body">${page === 'bindings' ? body : `<div class="option-groups">${body}</div>`}</div></div>`;
}

function stereoDiagram() {
  return `<div class="option-stereo" aria-hidden="true"><svg viewBox="0 0 240 92" fill="none">
    <text x="10" y="15">Left</text><text x="10" y="82">Right</text>
    <text x="230" y="15" text-anchor="end">Left output</text><text x="230" y="82" text-anchor="end">Right output</text>
    <g class="stereo-wiring"><path d="M21 28H216M21 64H216"/><circle cx="21" cy="28" r="4"/><circle cx="21" cy="64" r="4"/><circle cx="216" cy="28" r="4"/><circle cx="216" cy="64" r="4"/></g>
    <g class="mono-wiring"><path d="M21 28h45l22 18h64l22-18h42M21 64h45l22-18m64 0 22 18h42"/><circle cx="21" cy="28" r="4"/><circle cx="21" cy="64" r="4"/><circle cx="216" cy="28" r="4"/><circle cx="216" cy="64" r="4"/><text x="120" y="36" text-anchor="middle">Mix</text></g>
  </svg></div>`;
}
