// Story flags: the one shared key/value store that quests, dialogue, world scripts and cutscenes
// read. Every change is announced on 'story:flag' so the world can react (move an NPC, light a
// spire, open the Sink) without knowing about quests.

import { G } from '../core/g';
import { SIGNAL_BURST } from '../rpg/moves';
import { SPIRE_IDS } from '../world/zone';

export type FlagValue = number | boolean | string;

export class Story {
  private flags = new Map<string, FlagValue>();

  get(flag: string): any {
    return this.flags.get(flag);
  }

  has(flag: string): boolean {
    const v = this.flags.get(flag);
    return v !== undefined && v !== false && v !== 0 && v !== '';
  }

  set(flag: string, value: FlagValue = true): void {
    if (this.flags.get(flag) === value) return;
    this.flags.set(flag, value);
    G.events?.emit('story:flag', { flag, value });
  }

  inc(flag: string, n = 1): number {
    const cur = Number(this.flags.get(flag) ?? 0) || 0;
    const next = cur + n;
    this.set(flag, next);
    return next;
  }

  clear(flag: string): void {
    if (!this.flags.has(flag)) return;
    this.flags.delete(flag);
    G.events?.emit('story:flag', { flag, value: false });
  }

  /** All flags (debug / save inspection). */
  all(): Record<string, FlagValue> {
    return Object.fromEntries(this.flags);
  }

  spireLit(id: string): boolean {
    return this.flags.get(`spire_lit:${id}`) === true || this.flags.get(`${id}_lit`) === true;
  }

  serialize(): unknown {
    return { v: 1, flags: Object.fromEntries(this.flags) };
  }

  /** Restores silently: listeners re-read state after a load, they do not replay history. */
  deserialize(data: unknown): void {
    this.flags.clear();
    const d = data as { flags?: Record<string, FlagValue> } | null;
    if (!d || typeof d !== 'object' || !d.flags) return;
    for (const [k, v] of Object.entries(d.flags)) {
      if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') this.flags.set(k, v);
    }
    if (SPIRE_IDS.some(id => this.spireLit(id))) this.flags.set(SIGNAL_BURST.unlockFlag, true);
  }

  reset(): void {
    this.flags.clear();
  }
}
