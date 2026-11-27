// Bag + equipment. Pure state container; Rpg wraps it and emits events.

import { EQUIP_SLOTS, ITEMS, RARITY_RANK, type EquipSlot, type ItemDef } from './items';

export const BAG_CAPACITY = 40;

export interface BagSlot {
  id: string;
  count: number;
  /** Unseen since it was added (UI shows a dot; clear with markSeen). */
  isNew: boolean;
}

export type SortMode = 'kind' | 'rarity' | 'level' | 'value';

const KIND_ORDER: Record<string, number> = {
  weapon: 0, garb: 1, charm: 2, consumable: 3, mount: 4, trophy: 5, material: 6, quest: 7,
};

export interface EquipResult {
  ok: boolean;
  reason?: 'unknown' | 'not_equipment' | 'not_owned' | 'level' | 'bag_full';
  slot?: EquipSlot;
  previous?: string | null;
}

export interface CompareResult {
  slot: EquipSlot;
  current: string | null;
  /** Positive = the candidate is better. Keys: damage, dps, crit, reach, defence, maxHp. */
  deltas: Record<string, number>;
}

export class Inventory {
  capacity = BAG_CAPACITY;
  bag: BagSlot[] = [];
  /** Quest/key items: no slot cost, cannot be sold. */
  keyItems: Record<string, number> = {};
  equipped: Record<EquipSlot, string | null> = { melee: null, whip: null, ranged: null, garb: null, charm: null };

  get freeSlots(): number {
    return this.capacity - this.bag.length;
  }

  /** How many of `id` would fit right now. */
  room(id: string): number {
    const d = ITEMS[id];
    if (!d) return 0;
    if (d.key) return Infinity;
    let room = this.freeSlots * d.stack;
    for (const s of this.bag) if (s.id === id) room += d.stack - s.count;
    return room;
  }

  /** Adds up to `count`; returns how many were added. */
  add(id: string, count = 1): number {
    const d = ITEMS[id];
    if (!d || count <= 0) return 0;
    if (d.key) {
      this.keyItems[id] = (this.keyItems[id] ?? 0) + count;
      return count;
    }
    let left = count;
    for (const s of this.bag) {
      if (left <= 0) break;
      if (s.id !== id || s.count >= d.stack) continue;
      const n = Math.min(left, d.stack - s.count);
      s.count += n;
      s.isNew = true;
      left -= n;
    }
    while (left > 0 && this.bag.length < this.capacity) {
      const n = Math.min(left, d.stack);
      this.bag.push({ id, count: n, isNew: true });
      left -= n;
    }
    return count - left;
  }

  /** All-or-nothing removal from bag / key pouch (never strips equipped gear). */
  remove(id: string, count = 1): boolean {
    if (count <= 0) return true;
    if (this.keyItems[id] !== undefined) {
      if (this.keyItems[id] < count) return false;
      this.keyItems[id] -= count;
      if (this.keyItems[id] <= 0) delete this.keyItems[id];
      return true;
    }
    if (this.bagCount(id) < count) return false;
    let left = count;
    // Take from the smallest stacks first so full stacks stay full.
    const idx = this.bag.map((s, i) => [s, i] as const).filter(([s]) => s.id === id).sort((a, b) => a[0].count - b[0].count);
    for (const [s] of idx) {
      const n = Math.min(left, s.count);
      s.count -= n;
      left -= n;
      if (left <= 0) break;
    }
    this.bag = this.bag.filter((s) => s.count > 0);
    return true;
  }

  bagCount(id: string): number {
    let n = 0;
    for (const s of this.bag) if (s.id === id) n += s.count;
    return n;
  }

  /** Bag + key pouch + equipped. */
  count(id: string): number {
    let n = this.bagCount(id) + (this.keyItems[id] ?? 0);
    for (const slot of EQUIP_SLOTS) if (this.equipped[slot] === id) n++;
    return n;
  }

  equip(id: string, playerLevel: number): EquipResult {
    const d = ITEMS[id];
    if (!d) return { ok: false, reason: 'unknown' };
    if (!d.slot) return { ok: false, reason: 'not_equipment' };
    if (this.bagCount(id) < 1) return { ok: false, reason: 'not_owned' };
    if (playerLevel < d.reqLevel) return { ok: false, reason: 'level' };
    const slot = d.slot;
    const prev = this.equipped[slot];
    this.remove(id, 1);
    this.equipped[slot] = id;
    // A slot just freed up, so the previous piece always fits.
    if (prev) this.add(prev, 1);
    if (prev) this.markSeen(prev);
    return { ok: true, slot, previous: prev };
  }

  unequip(slot: EquipSlot): EquipResult {
    const prev = this.equipped[slot];
    if (!prev) return { ok: false, reason: 'not_owned', slot };
    if (this.room(prev) < 1) return { ok: false, reason: 'bag_full', slot };
    this.equipped[slot] = null;
    this.add(prev, 1);
    this.markSeen(prev);
    return { ok: true, slot, previous: prev };
  }

  compare(id: string): CompareResult | null {
    const d = ITEMS[id];
    if (!d?.slot) return null;
    const cur = this.equipped[d.slot];
    const c = cur ? ITEMS[cur] : undefined;
    const deltas: Record<string, number> = {};
    if (d.weapon) {
      const w = d.weapon;
      const cw = c?.weapon;
      deltas.damage = w.damage - (cw?.damage ?? 0);
      deltas.dps = w.dps - (cw?.dps ?? 0);
      deltas.crit = Math.round((w.crit - (cw?.crit ?? 0)) * 100);
      deltas.reach = +(w.reach - (cw?.reach ?? 0)).toFixed(1);
    }
    if (d.garb) {
      deltas.defence = d.garb.defence - (c?.garb?.defence ?? 0);
      deltas.maxHp = d.garb.maxHp - (c?.garb?.maxHp ?? 0);
    }
    return { slot: d.slot, current: cur, deltas };
  }

  /** True if this unequipped item would be a straight upgrade for its slot (for the "up arrow" badge). */
  isUpgrade(id: string): boolean {
    const r = this.compare(id);
    if (!r) return false;
    if (!r.current) return true;
    if (ITEMS[id].weapon) return (r.deltas.dps ?? 0) > 0;
    if (ITEMS[id].garb) return (r.deltas.defence ?? 0) > 0;
    return false;
  }

  markSeen(id?: string) {
    for (const s of this.bag) if (!id || s.id === id) s.isNew = false;
  }

  get newCount(): number {
    return this.bag.reduce((n, s) => n + (s.isNew ? 1 : 0), 0);
  }

  sort(mode: SortMode = 'kind') {
    const def = (s: BagSlot) => ITEMS[s.id] as ItemDef;
    const val = (s: BagSlot) => (def(s)?.sell ?? 0) * s.count;
    const cmp: Record<SortMode, (a: BagSlot, b: BagSlot) => number> = {
      kind: (a, b) => (KIND_ORDER[def(a)?.kind] ?? 9) - (KIND_ORDER[def(b)?.kind] ?? 9)
        || RARITY_RANK[def(b)?.rarity ?? 'common'] - RARITY_RANK[def(a)?.rarity ?? 'common']
        || (def(b)?.level ?? 0) - (def(a)?.level ?? 0) || a.id.localeCompare(b.id) || b.count - a.count,
      rarity: (a, b) => RARITY_RANK[def(b)?.rarity ?? 'common'] - RARITY_RANK[def(a)?.rarity ?? 'common'] || cmp.kind(a, b),
      level: (a, b) => (def(b)?.level ?? 0) - (def(a)?.level ?? 0) || cmp.kind(a, b),
      value: (a, b) => val(b) - val(a) || cmp.kind(a, b),
    };
    // Merge partial stacks first.
    const merged: BagSlot[] = [];
    for (const s of this.bag) {
      const d = ITEMS[s.id];
      const into = d && d.stack > 1 ? merged.find((m) => m.id === s.id && m.count < d.stack) : undefined;
      if (into) {
        const n = Math.min(s.count, d.stack - into.count);
        into.count += n;
        into.isNew ||= s.isNew;
        if (s.count - n > 0) merged.push({ ...s, count: s.count - n });
      } else merged.push({ ...s });
    }
    this.bag = merged.sort(cmp[mode]);
  }

  serialize() {
    return { bag: this.bag.map((s) => ({ ...s })), key: { ...this.keyItems }, eq: { ...this.equipped } };
  }

  /** Tolerant load: drops unknown ids and malformed entries. */
  deserialize(data: any) {
    this.bag = [];
    this.keyItems = {};
    this.equipped = { melee: null, whip: null, ranged: null, garb: null, charm: null };
    if (!data || typeof data !== 'object') return;
    if (Array.isArray(data.bag)) {
      for (const s of data.bag) {
        if (!s || typeof s.id !== 'string' || !ITEMS[s.id]) continue;
        const n = Math.max(0, Math.floor(Number(s.count) || 0));
        if (n > 0 && this.bag.length < this.capacity) this.bag.push({ id: s.id, count: Math.min(n, ITEMS[s.id].stack), isNew: !!s.isNew });
      }
    }
    if (data.key && typeof data.key === 'object') {
      for (const [id, n] of Object.entries(data.key)) if (ITEMS[id] && Number(n) > 0) this.keyItems[id] = Math.floor(Number(n));
    }
    if (data.eq && typeof data.eq === 'object') {
      for (const slot of EQUIP_SLOTS) {
        const id = data.eq[slot];
        if (typeof id === 'string' && ITEMS[id]?.slot === slot) this.equipped[slot] = id;
      }
    }
  }
}
