// Debug jumps and cheats (`G.cheat`, also handy from the browser console):
//   G.cheat.jump('main_06_glass:cores')  or  G.cheat.jump('cores')   start at any main/side step
//   G.cheat.tp(x, z)  G.cheat.toObjective()  G.cheat.complete()  G.cheat.level(12)  G.cheat.gear()
//   G.cheat.spires()  G.cheat.sink()  G.cheat.mounts()  G.cheat.discoverAll()

import { G } from '../core/g';
import { POIS } from '../world/zone';
import { ITEMS, EQUIP_SLOTS, type ItemDef } from '../rpg/items';
import { totalXpForLevel } from '../rpg/stats';
import { runAction } from '../quests/runtime';
import type { QuestDef } from '../quests/types';
import type { Discovery } from './discovery';
import { groundY } from './util';

const SPIRES = ['spire_erg', 'spire_wormgrave', 'spire_glass', 'spire_redwall'];

export interface Cheats {
  jump(step: string): boolean;
  tp(x: number, z: number, y?: number): void;
  toObjective(): boolean;
  complete(questId?: string): boolean;
  level(n: number): void;
  gear(): void;
  spires(): void;
  sink(): void;
  mounts(): void;
  discoverAll(): void;
  give(item: string, n?: number): boolean;
}

/** Find a quest + step by 'quest:step', 'step' (first match, main quests first) or 'quest'. */
export function findStep(ref: string): { def: QuestDef; index: number } | null {
  const q = G.quests;
  if (!q) return null;
  const defs: QuestDef[] = [...q.allDefs()].sort((a: QuestDef, b: QuestDef) => (a.kind === 'main' ? 0 : 1) - (b.kind === 'main' ? 0 : 1) || (a.chapter ?? 0) - (b.chapter ?? 0));
  const [qa, sa] = ref.includes(':') ? ref.split(':') : [null, ref];
  for (const d of defs) {
    if (qa && d.id !== qa) continue;
    if (!qa && d.id === ref) return { def: d, index: 0 };
    const i = d.steps.findIndex((s) => s.id === sa);
    if (i >= 0) return { def: d, index: i };
  }
  return null;
}

/**
 * Put the game at a quest step: every earlier main chapter completed (their items, flags and
 * rewards granted through the real quest actions), the quest started, earlier steps advanced.
 * Enemies spawned by skipped steps are cleared.
 */
export function debugJump(ref: string): boolean {
  const q = G.quests;
  const hit = findStep(ref);
  if (!q || !hit) {
    console.warn(`[worldlogic] debugJump: no step '${ref}'`);
    return false;
  }
  const { def, index } = hit;
  if (def.kind === 'main' && def.chapter) {
    const mains = q.allDefs().filter((d: QuestDef) => d.kind === 'main' && (d.chapter ?? 0) < def.chapter!).sort((a: QuestDef, b: QuestDef) => a.chapter! - b.chapter!);
    for (const m of mains) {
      if (q.status(m.id) === 'done') continue;
      if (q.status(m.id) !== 'active') q.start(m.id, { force: true, silent: true });
      q.complete(m.id);
    }
  }
  if (q.status(def.id) === 'active' && q.stepIndex(def.id) > index) q.abandon?.(def.id);
  if (q.status(def.id) !== 'active') q.start(def.id, { force: true, silent: true });
  let guard = 60;
  while (q.status(def.id) === 'active' && q.stepIndex(def.id) < index && guard-- > 0) q.advance(def.id);
  // Skipped steps' spawns (the current step's own spawn is kept).
  const keep = new Set<string>();
  for (const a of def.steps[index]?.onStart ?? []) if (a.do === 'spawn' && a.tag) keep.add(a.tag);
  for (const d of q.allDefs() as QuestDef[]) {
    for (const s of d.steps) for (const a of s.onStart ?? []) {
      if (a.do === 'spawn' && a.tag && !keep.has(a.tag) && (d.id !== def.id || q.status(d.id) !== 'active')) G.spawner?.despawnTag?.(a.tag);
    }
  }
  G.events?.emit('story:jump', {});
  G.events?.emit('ui:toast', { text: `Jumped to ${def.title}: ${def.steps[index]?.id ?? ''}`, kind: 'info' });
  return q.status(def.id) === 'active' && q.stepIndex(def.id) === index;
}

export function makeCheats(discovery: Discovery): Cheats {
  const tp = (x: number, z: number, y?: number) => {
    const m = G.motor;
    const gy = y ?? groundY(x, z) + 0.3;
    if (m && typeof m.teleport === 'function') m.teleport(x, gy, z);
    else if (m?.pos) m.pos.set(x, gy, z);
  };
  return {
    jump: debugJump,
    tp,
    toObjective() {
      const w = G.quests?.getWaypoints?.() ?? [];
      const main = w.find((p: any) => p.kind === 'main') ?? w[0];
      if (!main) return false;
      tp(main.x, main.z, main.y !== undefined ? main.y + 0.3 : undefined);
      return true;
    },
    complete(questId?: string) {
      const q = G.quests;
      if (!q) return false;
      const id = questId ?? q.active().find((d: QuestDef) => d.kind === 'main')?.id ?? q.active()[0]?.id;
      if (!id) return false;
      q.advance(id);
      return true;
    },
    level(n: number) {
      const r = G.rpg;
      if (!r) return;
      const need = totalXpForLevel(n) - totalXpForLevel(r.level) - r.xp;
      if (need > 0) r.grantXp(need / (r.stats?.xpMult || 1) + 1, 'cheat');
    },
    gear() {
      const r = G.rpg;
      if (!r) return;
      const lvl = r.level;
      for (const slot of EQUIP_SLOTS) {
        let best: ItemDef | null = null;
        for (const it of Object.values(ITEMS)) {
          if (it.slot !== slot || it.reqLevel > lvl || it.kind === 'quest') continue;
          if (!best || it.level > best.level || (it.level === best.level && rank(it) > rank(best))) best = it;
        }
        if (best) {
          if (!r.hasItem(best.id)) r.addItem(best.id);
          r.equip(best.id);
        }
      }
    },
    spires() {
      for (const id of SPIRES) if (!G.story?.has?.(`spire_lit:${id}`)) runAction({ do: 'spire', id } as any, {} as any);
    },
    sink() {
      G.story?.set?.('sink_open', true);
      G.story?.set?.('four_voices', true);
    },
    mounts() {
      G.story?.set?.('unlock:camel', true);
      G.story?.set?.('has_camel', true);
      G.story?.set?.('unlock:singer_call', true);
      if (!G.rpg?.hasItem?.('singer_caller')) G.rpg?.addItem?.('singer_caller');
    },
    discoverAll() {
      for (const p of POIS) discovery.discover(p, true);
      discovery.reveal(0, 0, 400);
    },
    give(item: string, n = 1) {
      return !!G.rpg?.addItem?.(item, n);
    },
  };
}

const RANK: Record<string, number> = { common: 0, fine: 1, rare: 2, epic: 3, legendary: 4 };
function rank(it: ItemDef): number {
  return RANK[it.rarity] ?? 0;
}
