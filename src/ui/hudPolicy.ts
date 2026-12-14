import type { Action } from '../core/contracts';
import type { InteractDef } from '../worldlogic/interact';

export type TouchPad = 'attack' | 'alt' | 'dodge' | 'jump' | 'swap' | 'heal' | 'skill1' | 'slide' | 'mount' | 'dismount';
export interface TouchState {
  danger: boolean;
  ride: 'camel' | 'singer' | null;
  singerFight: boolean;
  whip: boolean;
  bow: boolean;
  ranged: boolean;
  skill: boolean;
  water: boolean;
  call: boolean;
  context: boolean;
}

/** One place decides which slots may enter the lower arc. Dodge and jump are always in it. */
export function touchPads(state: TouchState): ReadonlySet<TouchPad> {
  const pads = new Set<TouchPad>(['dodge', 'jump']);
  if (state.ride) {
    if (state.ride === 'camel') pads.add('dismount');
    else {
      pads.add('slide');
      if (state.singerFight) {
        pads.add('attack');
        if (state.bow) pads.add('swap');
        if (state.ranged) pads.add('alt');
        if (state.water) pads.add('heal');
      }
    }
    return pads;
  }
  pads.add('attack');
  if (state.whip || state.ranged) pads.add('alt');
  // The Caller occupies the separate prompt over the arc. After a fall
  // it can be offered on the very patch of sand used to shoot a core.
  if (state.bow && (!state.context || state.singerFight)) pads.add('swap');
  if (state.water) pads.add('heal');
  if (state.skill && (state.danger || state.ranged)) pads.add('skill1');
  else if (!state.danger) pads.add('slide');
  if (state.call && !state.danger && !state.context && pads.size < 7) pads.add('mount');
  return pads;
}

const EXPEDITION_ROUTES = new Set(['route', 'dungeon_enter', 'dungeon_resume', 'dungeon_exit']);
const ROAD_DEFENSE = new Set(['cut', 'repair']);

export function isEssentialPrompt(action: Action, text: string, site?: Pick<InteractDef, 'kind' | 'prompt' | 'group' | 'requiredTalk'> | null): boolean {
  if (!text) return false;
  if (action !== 'interact' || /caller|crown|heart|hook|hold on|mount|dismount|leap off/i.test(text)) return true;
  return site?.prompt === text && (EXPEDITION_ROUTES.has(site.kind) || site.group === 'quest'
    || (site.group === 'happening' && ROAD_DEFENSE.has(site.kind)) || site.requiredTalk?.() === true);
}

export function threatBand(delta: number): 'trivial' | 'lower' | 'even' | 'higher' | 'danger' {
  if (delta <= -3) return 'trivial';
  if (delta < 0) return 'lower';
  if (delta === 0) return 'even';
  return delta < 3 ? 'higher' : 'danger';
}

export type SoundBearing = 'ahead' | 'left' | 'right' | 'behind';

/** A narrow turn near the edge of a sector should not keep rereading a caption. */
export function soundBearing(angle: number, previous?: SoundBearing): SoundBearing {
  const turn = Math.abs(angle);
  const side = angle < 0 ? 'left' : 'right';
  if (previous === 'ahead' && turn <= .51) return 'ahead';
  if (previous === 'behind' && turn >= 1.96) return 'behind';
  if (previous === side && turn >= .25 && turn <= 2.23) return side;
  if (turn > 2.1) return 'behind';
  return turn > .38 ? side : 'ahead';
}

export interface Notice {
  title: string;
  sub?: string;
  kind?: string;
  count?: number;
}

export const NOTICE_DURATION = 2.5;
const PRIORITY: Record<string, number> = { warn: 5, tip: 5, boss: 4, quest: 3, level: 3, discover: 2, area: 1, info: 1, loot: 0, xp: 0 };
export function noticePriority(notice: Notice): number { return PRIORITY[notice.kind ?? 'info'] ?? 1; }

/** Fold repetitions, keep pending warnings ahead of rewards, and bound the number of stale lines. */
export function enqueueNotice(queue: Notice[], notice: Notice) {
  const repeat = queue.find((p) => p.title === notice.title && p.kind === notice.kind);
  if (repeat) {
    repeat.count = (repeat.count ?? 1) + 1;
    return;
  }
  const priority = noticePriority(notice);
  const index = queue.findIndex((p) => noticePriority(p) < priority);
  queue.splice(index < 0 ? queue.length : index, 0, notice);
  if (queue.length > 5) queue.length = 5;
}
