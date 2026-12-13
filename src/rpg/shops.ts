// Vendors: Brask (arms & garb), Nettle (whips + whip upgrades), Fenn (provisions, waterskin
// upgrades, charms), Hask (camels). Every vendor buys anything sellable; sold items go to a
// buyback list. Gating is by player level and optionally a story flag (read via G.story, with a
// level fallback so nothing is ever locked forever if a flag is never set).

import { G } from '../core/g';
import { ITEMS } from './items';
import type { Rpg } from './rpg';

export type ShopId = 'brask' | 'nettle' | 'fenn' | 'hask';

export interface ShopEntry {
  /** Item id, or upgrade id when kind === 'upgrade'. */
  id: string;
  kind: 'item' | 'upgrade';
  /** Overrides the item's list price. */
  price?: number;
  minLevel?: number;
  /** Story flag that unlocks this early; also unlocks at `flagFallbackLevel` regardless. */
  flag?: string;
  flagFallbackLevel?: number;
  /** Limited stock for the whole game (undefined = unlimited). */
  stock?: number;
}

export interface ShopDef {
  id: ShopId;
  name: string;
  npc: string;
  greeting: string;
  entries: ShopEntry[];
}

/** One-time purchases that change rules rather than adding a bag item. */
export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  track: 'waterskin' | 'whip';
  tier: number;
  price: number;
}

export const UPGRADES: Record<string, UpgradeDef> = {
  waterskin_1: { id: 'waterskin_1', name: 'Goat-Hide Waterskin', desc: '+1 waterskin charge (4).', icon: 'up_waterskin', track: 'waterskin', tier: 1, price: 80 },
  waterskin_2: { id: 'waterskin_2', name: 'Double-Stitched Waterskin', desc: '+1 waterskin charge (5).', icon: 'up_waterskin', track: 'waterskin', tier: 2, price: 320 },
  waterskin_3: { id: 'waterskin_3', name: "Caravaner's Water-Bladder", desc: '+1 waterskin charge (6).', icon: 'up_waterskin', track: 'waterskin', tier: 3, price: 800 },
  whip_popper: { id: 'whip_popper', name: 'Braided Popper', desc: 'Any whip: +10% damage.', icon: 'up_whip', track: 'whip', tier: 1, price: 120 },
  whip_weighted: { id: 'whip_weighted', name: 'Weighted Fall', desc: 'Any whip: +10% damage, +2 m grapple and pull range.', icon: 'up_whip', track: 'whip', tier: 2, price: 420 },
  whip_stormfall: { id: 'whip_stormfall', name: 'Storm-Wire Cracker', desc: 'Any whip: +10% damage, +25% stagger.', icon: 'up_whip', track: 'whip', tier: 3, price: 950 },
};

export const SHOPS: Record<ShopId, ShopDef> = {
  brask: {
    id: 'brask', name: 'Arms & Edge', npc: 'brask', greeting: 'Steel, strings and long guns. Pick one that fits your hand.',
    entries: [
      { id: 'scimitar_caravan', kind: 'item', minLevel: 2 },
      { id: 'spear_reed', kind: 'item', minLevel: 2 },
      { id: 'maul_mallet', kind: 'item', minLevel: 2 },
      { id: 'garb_saltcutter', kind: 'item', minLevel: 3 },
      { id: 'daggers_sister', kind: 'item', minLevel: 3 },
      { id: 'scimitar_saltsteel', kind: 'item', minLevel: 4 },
      { id: 'repeater_scorpion', kind: 'item', minLevel: 4 },
      { id: 'maul_mason', kind: 'item', minLevel: 5 },
      { id: 'rifle_jezail', kind: 'item', minLevel: 5 },
      { id: 'garb_bonepicker', kind: 'item', minLevel: 6 },
      { id: 'bow_kitewing', kind: 'item', minLevel: 7 },
      { id: 'repeater_stinger', kind: 'item', minLevel: 7 },
      { id: 'spear_saltcutter', kind: 'item', minLevel: 8 },
      { id: 'garb_bannerbreaker', kind: 'item', minLevel: 9, flag: 'redwall_open', flagFallbackLevel: 10 },
      { id: 'scimitar_shamshir', kind: 'item', minLevel: 11 },
      { id: 'daggers_kris', kind: 'item', minLevel: 11 },
      { id: 'bow_horn', kind: 'item', minLevel: 3, price: 110 },
    ],
  },
  nettle: {
    id: 'nettle', name: "Nettle's Lashes", npc: 'nettle', greeting: 'A good whip is a rope that listens. Most of these are good listeners.',
    entries: [
      { id: 'whip_drover', kind: 'item', minLevel: 2, price: 60 },
      { id: 'whip_popper', kind: 'upgrade', minLevel: 3 },
      { id: 'whip_ninebraid', kind: 'item', minLevel: 5 },
      { id: 'whip_weighted', kind: 'upgrade', minLevel: 7 },
      { id: 'whip_singergut', kind: 'item', minLevel: 9, flag: 'unlock:nettle_singergut', flagFallbackLevel: 11 },
      { id: 'whip_stormfall', kind: 'upgrade', minLevel: 11 },
      { id: 'whip_thundercrack', kind: 'item', minLevel: 12, flag: 'unlock:nettle_thundercrack', flagFallbackLevel: 13 },
    ],
  },
  fenn: {
    id: 'fenn', name: 'Water & Salt', npc: 'fenn', greeting: 'Water first. Everything else is a luxury, and I sell those too.',
    entries: [
      { id: 'date_bread', kind: 'item' },
      { id: 'kite_jerky', kind: 'item' },
      { id: 'salt_cake', kind: 'item' },
      { id: 'bitter_coffee', kind: 'item', minLevel: 4 },
      { id: 'grit_salve', kind: 'item', minLevel: 6 },
      { id: 'fire_oil', kind: 'item', minLevel: 8 },
      { id: 'waterskin_1', kind: 'upgrade', minLevel: 2 },
      { id: 'waterskin_2', kind: 'upgrade', minLevel: 6 },
      { id: 'waterskin_3', kind: 'upgrade', minLevel: 10 },
      { id: 'charm_caravan_coin', kind: 'item', stock: 1 },
      { id: 'charm_sandglass', kind: 'item', minLevel: 2, stock: 1 },
      { id: 'charm_drovers_knot', kind: 'item', minLevel: 3, stock: 1 },
      { id: 'charm_wellstone', kind: 'item', minLevel: 4, stock: 1 },
    ],
  },
  hask: {
    id: 'hask', name: "Hask's Stable", npc: 'hask', greeting: 'They bite. They are worth it.',
    entries: [
      { id: 'camel_writ', kind: 'item' },
      { id: 'camel_feed', kind: 'item' },
      { id: 'camel_whistle', kind: 'item', minLevel: 3, stock: 1 },
      { id: 'camel_saddle', kind: 'item', minLevel: 8, stock: 1 },
    ],
  },
};

export interface ShopResult {
  ok: boolean;
  reason?: 'unknown' | 'locked' | 'level' | 'gold' | 'bag_full' | 'sold_out' | 'owned' | 'cannot_sell' | 'not_owned' | 'requires_previous';
  gold?: number;
}

export interface ListingRow {
  entry: ShopEntry;
  name: string;
  desc: string;
  icon: string;
  rarity: string;
  price: number;
  /** Visible but not yet buyable (level/flag) -> greyed with `lockedReason`. */
  locked: boolean;
  lockedReason?: string;
  affordable: boolean;
  /** Upgrades/one-of-a-kind already bought. */
  owned: boolean;
  remaining?: number;
}

export interface BuybackRow {
  id: string;
  count: number;
  price: number;
}

const BUYBACK_MAX = 12;
const STORY_GEAR = new Set([
  'scimitar_worn', 'whip_drover', 'bow_horn', 'scimitar_longsignal', 'maul_torbreaker', 'garb_signalkeeper',
  'listening_bell', 'surveyors_glass',
]);

function flagSet(flag: string): boolean {
  try {
    return !!G.story?.get(flag);
  } catch {
    return false;
  }
}

export class Shops {
  /** Purchases of limited-stock entries, keyed `${shop}:${id}`. */
  bought: Record<string, number> = {};
  buybackList: BuybackRow[] = [];

  constructor(private rpg: Rpg) {}

  private price(e: ShopEntry): number {
    if (e.kind === 'upgrade') return e.price ?? UPGRADES[e.id]?.price ?? 0;
    return e.price ?? ITEMS[e.id]?.price ?? 0;
  }

  private lockReason(e: ShopEntry): string | undefined {
    const lvl = this.rpg.level;
    if (e.flag && !flagSet(e.flag) && lvl < (e.flagFallbackLevel ?? 99)) return 'Not yet available.';
    if (e.minLevel && lvl < e.minLevel) return `Requires level ${e.minLevel}`;
    if (e.kind === 'upgrade') {
      const u = UPGRADES[e.id];
      if (u && u.tier > 1 && this.rpg.upgradeTier(u.track) < u.tier - 1) return 'Requires the previous upgrade';
    }
    return undefined;
  }

  private remaining(shop: ShopId, e: ShopEntry): number | undefined {
    if (e.stock === undefined) return undefined;
    return Math.max(0, e.stock - (this.bought[`${shop}:${e.id}`] ?? 0));
  }

  private owned(e: ShopEntry): boolean {
    if (e.kind === 'upgrade') return !!this.rpg.upgrades[e.id];
    const d = ITEMS[e.id];
    // Key items (whistle, saddle) are one-per-player.
    return !!d?.key && this.rpg.countItem(e.id) > 0;
  }

  listing(shop: ShopId): ListingRow[] {
    const def = SHOPS[shop];
    if (!def) return [];
    return def.entries.map((e) => {
      const isUp = e.kind === 'upgrade';
      const u = isUp ? UPGRADES[e.id] : undefined;
      const d = isUp ? undefined : ITEMS[e.id];
      const price = this.price(e);
      const reason = this.lockReason(e);
      return {
        entry: e,
        name: u?.name ?? d?.name ?? e.id,
        desc: u?.desc ?? d?.desc ?? '',
        icon: u?.icon ?? d?.icon ?? 'unknown',
        rarity: d?.rarity ?? (u ? (['common', 'fine', 'rare', 'epic'][u.tier] ?? 'fine') : 'common'),
        price,
        locked: !!reason,
        lockedReason: reason,
        affordable: this.rpg.gold >= price,
        owned: this.owned(e),
        remaining: this.remaining(shop, e),
      };
    });
  }

  buy(shop: ShopId, id: string, count = 1): ShopResult {
    const e = SHOPS[shop]?.entries.find((x) => x.id === id);
    if (!e) return { ok: false, reason: 'unknown' };
    if (this.lockReason(e)) {
      const lvlLocked = !!e.minLevel && this.rpg.level < e.minLevel;
      return { ok: false, reason: lvlLocked ? 'level' : e.kind === 'upgrade' ? 'requires_previous' : 'locked' };
    }
    if (this.owned(e)) return { ok: false, reason: 'owned' };
    const n = e.kind === 'upgrade' || ITEMS[e.id]?.key ? 1 : Math.max(1, Math.floor(count));
    const rem = this.remaining(shop, e);
    if (rem !== undefined && rem < n) return { ok: false, reason: 'sold_out' };
    const cost = this.price(e) * n;
    if (this.rpg.gold < cost) return { ok: false, reason: 'gold' };
    if (e.kind === 'item' && this.rpg.inventory.room(e.id) < n) return { ok: false, reason: 'bag_full' };
    if (!this.rpg.spendGold(cost)) return { ok: false, reason: 'gold' };
    if (e.kind === 'upgrade') this.rpg.applyUpgrade(e.id);
    else this.rpg.addItem(e.id, n);
    if (e.stock !== undefined) this.bought[`${shop}:${e.id}`] = (this.bought[`${shop}:${e.id}`] ?? 0) + n;
    this.rpg.requestSave();
    return { ok: true, gold: -cost };
  }

  sellValue(itemId: string, count = 1): number {
    const d = ITEMS[itemId];
    if (!d || d.key || d.sell <= 0 || STORY_GEAR.has(itemId)) return 0;
    const reserved = this.rpg.reservedMaterialCount(itemId);
    if (reserved > 0 && this.rpg.inventory.bagCount(itemId) - count < reserved) return 0;
    return d.sell * count;
  }

  /** Sell from the bag (never equipped gear). */
  sell(itemId: string, count = 1): ShopResult {
    const d = ITEMS[itemId];
    if (!d) return { ok: false, reason: 'unknown' };
    const n = Math.max(1, Math.floor(count));
    const value = this.sellValue(itemId, n);
    if (value <= 0) return { ok: false, reason: 'cannot_sell' };
    if (this.rpg.inventory.bagCount(itemId) < n) return { ok: false, reason: 'not_owned' };
    if (!this.rpg.removeItem(itemId, n)) return { ok: false, reason: 'not_owned' };
    this.rpg.addGold(value);
    const ex = this.buybackList.find((b) => b.id === itemId && d.stack > 1);
    if (ex) {
      ex.count += n;
      ex.price += value;
    } else {
      this.buybackList.unshift({ id: itemId, count: n, price: value });
      if (this.buybackList.length > BUYBACK_MAX) this.buybackList.length = BUYBACK_MAX;
    }
    this.rpg.requestSave();
    return { ok: true, gold: value };
  }

  /** Sell every material + trophy in the bag ("sell junk"). Returns marks earned. */
  sellAllMaterials(): number {
    let total = 0;
    for (const s of [...this.rpg.inventory.bag]) {
      const d = ITEMS[s.id];
      if (d && (d.kind === 'material' || d.kind === 'trophy') && d.sell > 0) {
        const count = this.rpg.inventory.bagCount(s.id) - this.rpg.reservedMaterialCount(s.id);
        if (count <= 0) continue;
        const r = this.sell(s.id, count);
        if (r.ok) total += r.gold ?? 0;
      }
    }
    return total;
  }

  buyback(index: number): ShopResult {
    const row = this.buybackList[index];
    if (!row) return { ok: false, reason: 'unknown' };
    if (this.rpg.gold < row.price) return { ok: false, reason: 'gold' };
    if (this.rpg.inventory.room(row.id) < row.count) return { ok: false, reason: 'bag_full' };
    if (!this.rpg.spendGold(row.price)) return { ok: false, reason: 'gold' };
    this.rpg.addItem(row.id, row.count);
    this.buybackList.splice(index, 1);
    this.rpg.requestSave();
    return { ok: true, gold: -row.price };
  }

  serialize() {
    return { bought: { ...this.bought }, buyback: this.buybackList.map((b) => ({ ...b })) };
  }

  deserialize(data: any) {
    this.bought = {};
    this.buybackList = [];
    if (!data || typeof data !== 'object') return;
    if (data.bought && typeof data.bought === 'object') {
      for (const [k, v] of Object.entries(data.bought)) if (Number(v) > 0) this.bought[k] = Math.floor(Number(v));
    }
    if (Array.isArray(data.buyback)) {
      for (const b of data.buyback) {
        if (b && ITEMS[b.id] && Number(b.count) > 0 && Number(b.price) >= 0) {
          this.buybackList.push({ id: b.id, count: Math.floor(b.count), price: Math.floor(b.price) });
        }
      }
    }
  }
}
