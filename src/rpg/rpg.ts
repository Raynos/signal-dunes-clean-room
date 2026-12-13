// The RPG facade, assigned to `G.rpg`. Owns level/xp/gold/hp, the bag and equipment, the
// waterskin, consumable buffs, skill cooldowns and the 'rpg' save section. No rendering.
//
// hp is authoritative here; the combat system mirrors it onto the player Actor and calls
// damage()/heal(). Kill loot: onEnemyKilled() grants xp AND coin (auto-looted) and returns the
// item drops for the world to spawn as pickups, which then call addItem().

import { G } from '../core/g';
import { hashString, mulberry32, type Rng } from '../core/math';
import type { GameEvents } from '../core/events';
import { SPIRE_IDS } from '../world/zone';
import { MAX_LEVEL, xpDeltaMult } from './curves';
import { rollEnemyHit, rollPlayerHit, type HitRoll } from './combatMath';
import { enemyStats, type Rank } from './enemyStats';
import { Inventory, type CompareResult, type SortMode } from './inventory';
import { Crafting } from './crafting';
import { EQUIP_SLOTS, ITEMS, type EquipSlot, type ItemDef, type StatMods, type WeaponStats } from './items';
import { rollDrops, type Drop } from './loot';
import { MOVESETS, SIGNAL_BURST, SKILLS, signalBurst, type Moveset } from './moves';
import { registerSave, requestSave } from './save';
import { Shops, UPGRADES } from './shops';
import {
  REGEN_DELAY, REGEN_RATE, WATERSKIN_HEAL, WATERSKIN_TIME, computeStats, xpToNext, type PlayerStats,
} from './stats';

export type WeaponSlotId = 'melee' | 'whip' | 'ranged';

/** A weapon with upgrades and player stats folded in, ready for the combat system. */
export interface ResolvedWeapon extends WeaponStats {
  id: string;
  name: string;
  rarity: string;
  level: number;
  icon: string;
  moveset: Moveset;
  /** Average damage of a dmg-1.0 move before crit/defence (= damage x stats.attack). */
  hitDamage: number;
}

interface Buff {
  id: string;
  name: string;
  remaining: number;
  duration: number;
  mods: StatMods;
  tags: string[];
}

interface HealOverTime {
  perSec: number;
  remaining: number;
}

const START = {
  gold: 30,
  equipped: { melee: 'scimitar_worn', garb: 'garb_wraps' } as Partial<Record<EquipSlot, string>>,
  bag: [['date_bread', 3], ['salt_cake', 1]] as [string, number][],
};

export class Rpg {
  level = 1;
  xp = 0;
  xpToNext = xpToNext(1);
  gold = 0;
  hp = 1;
  readonly inventory = new Inventory();
  readonly shops: Shops;
  readonly crafting: Crafting;
  private deliveries: Record<string, number> = {};
  stats: PlayerStats;
  readonly waterskin = { charges: 3, max: 3 };
  /** One-time upgrades bought from vendors (waterskin_1, whip_popper ...). */
  upgrades: Record<string, boolean> = {};
  buffs: Buff[] = [];
  /** Lifetime counters (character sheet, achievements). */
  counters = { kills: 0, deaths: 0, goldEarned: 0 };
  /** Seconds since the player last took damage (drives out-of-combat regen). */
  sinceHurt = 99;
  inCombat = false;

  private hots: HealOverTime[] = [];
  private cds = new Map<string, { remaining: number; total: number }>();
  private ultUnlocked = false;
  private litSpires = new Set<string>();
  private weaponCache: Partial<Record<WeaponSlotId, ResolvedWeapon | null>> = {};
  private rng: Rng = mulberry32(hashString('signal-dunes') ^ Date.now());

  constructor() {
    this.shops = new Shops(this);
    this.crafting = new Crafting(this);
    this.stats = computeStats(1, {});
    this.reset();
    registerSave('rpg', {
      save: () => this.serialize(),
      load: (d) => this.deserialize(d),
      reset: () => this.reset(),
    });
    const ev = G.events;
    if (ev) {
      ev.on('combat:state', (p) => { this.inCombat = p.inCombat; });
      ev.on('player:respawn', () => {
        this.counters.deaths++;
        this.hots.length = 0;
        this.hp = this.maxHp;
        this.refillWaterskin();
      });
      ev.on('world:spire', (p) => {
        if (p.lit) this.litSpires.add(p.id); else this.litSpires.delete(p.id);
        this.requestSave();
      });
      ev.on('story:flag', (p) => {
        if (p.flag === SIGNAL_BURST.unlockFlag && p.value) this.unlockUltimate();
      });
    }
  }

  // -------------------------------------------------------------------------------------------
  // Basics
  // -------------------------------------------------------------------------------------------

  get maxHp(): number {
    return this.stats.maxHp;
  }

  get equipped(): Record<EquipSlot, string | null> {
    return this.inventory.equipped;
  }

  /** Fresh character (new game). */
  reset() {
    this.level = 1;
    this.xp = 0;
    this.xpToNext = xpToNext(1);
    this.gold = START.gold;
    this.upgrades = {};
    this.deliveries = {};
    this.buffs = [];
    this.hots = [];
    this.cds.clear();
    this.ultUnlocked = false;
    this.litSpires.clear();
    this.counters = { kills: 0, deaths: 0, goldEarned: 0 };
    this.inventory.deserialize(null);
    for (const [slot, id] of Object.entries(START.equipped)) this.inventory.equipped[slot as EquipSlot] = id;
    for (const [id, n] of START.bag) this.inventory.add(id, n);
    this.inventory.markSeen();
    this.shops.deserialize(null);
    this.recompute(false);
    this.hp = this.maxHp;
    this.waterskin.charges = this.waterskin.max;
    this.emitAll();
  }

  setHp(n: number) {
    this.hp = Math.max(0, Math.min(this.maxHp, Math.round(n)));
  }

  /** Subtract already-mitigated damage (see rollIncoming). Returns hp left. */
  damage(n: number): number {
    if (n <= 0) return this.hp;
    this.hp = Math.max(0, this.hp - Math.round(n));
    this.sinceHurt = 0;
    return this.hp;
  }

  heal(n: number): number {
    if (n <= 0 || this.hp <= 0) return this.hp;
    this.hp = Math.min(this.maxHp, this.hp + n);
    return this.hp;
  }

  get dead(): boolean {
    return this.hp <= 0;
  }

  // -------------------------------------------------------------------------------------------
  // XP and gold
  // -------------------------------------------------------------------------------------------

  grantXp(amount: number, source?: string): void {
    if (!(amount > 0) || this.level >= MAX_LEVEL) return;
    const gained = Math.max(1, Math.round(amount * this.stats.xpMult));
    this.xp += gained;
    const levels: number[] = [];
    while (this.level < MAX_LEVEL && this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = xpToNext(this.level);
      levels.push(this.level);
    }
    if (this.level >= MAX_LEVEL) {
      this.xp = 0;
      this.xpToNext = 0;
    }
    this.emit('rpg:xp', { amount: gained, total: this.xp, toNext: this.xpToNext });
    if (levels.length) {
      this.recompute();
      this.hp = this.maxHp;
      this.refillWaterskin();
      for (const l of levels) this.emit('rpg:levelup', { level: l });
      this.wearWhatFits();
    }
    void source;
    this.requestSave();
  }

  addGold(n: number): void {
    const v = Math.round(n);
    if (!v) return;
    this.gold = Math.max(0, this.gold + v);
    if (v > 0) this.counters.goldEarned += v;
    this.emit('rpg:gold', { amount: v, total: this.gold });
    this.requestSave();
  }

  spendGold(n: number): boolean {
    const v = Math.round(n);
    if (v < 0 || this.gold < v) return false;
    if (v === 0) return true;
    this.gold -= v;
    this.emit('rpg:gold', { amount: -v, total: this.gold });
    this.requestSave();
    return true;
  }

  // -------------------------------------------------------------------------------------------
  // Items
  // -------------------------------------------------------------------------------------------

  /** Adds to the bag (or key pouch). False if unknown or not all of it fit (what fit is kept). */
  addItem(itemId: string, count = 1): boolean {
    const d = ITEMS[itemId];
    if (!d) {
      console.warn(`[rpg] addItem: unknown item "${itemId}"`);
      return false;
    }
    const n = Math.max(1, Math.floor(count));
    const added = this.inventory.add(itemId, n);
    if (added > 0) {
      this.emit('rpg:loot', { itemId, count: added, rarity: d.rarity, name: d.name });
      this.emit('rpg:inventory', {});
      this.requestSave();
      // Gear that beats what is worn goes straight on: the lash Nettle hands you is in your
      // hand, not at the bottom of a pack you have not opened yet.
      this.wearIfBetter(itemId);
    }
    if (added < n) this.emit('ui:toast', { text: 'Your pack is full.', kind: 'warn' });
    return added === n;
  }

  /** The camp retains earned gear if the pack cannot receive it. An empty gear slot needs no space. */
  rewardItem(itemId: string, count = 1): boolean {
    const item = ITEMS[itemId];
    if (!item) return false;
    const slot = item.slot;
    const fit = Math.min(count, this.inventory.room(itemId));
    if (fit >= count) return this.addItem(itemId, count);
    let remaining = count;
    if (slot && !this.equipped[slot] && this.level >= item.reqLevel) {
      this.equipped[slot] = itemId;
      remaining--;
      this.afterEquipChange(slot, itemId);
    }
    const added = Math.min(remaining, fit);
    if (added) this.addItem(itemId, added);
    remaining -= added;
    if (remaining > 0) {
      this.deliveries[itemId] = (this.deliveries[itemId] ?? 0) + remaining;
      this.emit('ui:toast', { text: `${item.name} is with Fenn for pickup when you have room.`, kind: 'loot' });
      this.requestSave();
    }
    return true;
  }

  rewardDeliveries(): { id: string; name: string; count: number }[] {
    return Object.entries(this.deliveries).map(([id, count]) => ({ id, count, name: ITEMS[id]?.name ?? id }));
  }

  claimDelivery(id: string): boolean {
    const count = Math.min(this.deliveries[id] ?? 0, this.inventory.room(id));
    if (!count) return false;
    const remain = this.deliveries[id] - count;
    if (remain) this.deliveries[id] = remain;
    else delete this.deliveries[id];
    return this.addItem(id, count);
  }

  reservedMaterialCount(id: string): number {
    const q = G.quests;
    if (id === 'singer_barb' && q?.currentStep('main_04_bones')?.id === 'barbs') return 6;
    if (id === 'fulgurite_core' && ['cores', 'rig', 'conductors'].includes(q?.currentStep('main_06_third_voice')?.id ?? '')) return 3;
    if (id === 'strider_horn' && q?.currentStep('side_gut_and_glass')?.id === 'makings') return 2;
    return 0;
  }

  finishCraft(draft: Inventory, itemId: string, count: number, price: number): void {
    const item = ITEMS[itemId];
    this.inventory.deserialize(draft.serialize());
    this.gold -= price;
    this.emit('rpg:gold', { amount: -price, total: this.gold });
    this.emit('rpg:loot', { itemId, count, rarity: item.rarity, name: item.name });
    this.emit('rpg:inventory', {});
    this.wearIfBetter(itemId);
    this.requestSave();
  }

  /**
   * Gear that outclasses what is worn goes straight on: an empty slot, or a higher item level in
   * the same slot and, for weapons, the same kind (a spear is never swapped for a sword). What
   * it replaces stays in the pack. A thumb on a phone should not have to manage a wardrobe to
   * keep up with the road.
   */
  wearIfBetter(itemId: string): boolean {
    const d = ITEMS[itemId];
    if (!d?.slot || this.level < d.reqLevel || this.inventory.bagCount(itemId) < 1) return false;
    const cur = ITEMS[this.inventory.equipped[d.slot] ?? ''];
    if (cur && (cur.level >= d.level || (d.weapon && cur.weapon && cur.weapon.cls !== d.weapon.cls))) return false;
    if (!this.equip(itemId)) return false;
    this.emit('ui:toast', { text: `${d.name} equipped.`, kind: 'info' });
    return true;
  }

  /** On a new level: anything in the pack that was waiting on it and beats what is worn. */
  private wearWhatFits(): void {
    const ids = this.inventory.bag.map((b) => b.id).filter((id) => ITEMS[id]?.slot);
    ids.sort((a, b) => ITEMS[a].level - ITEMS[b].level);
    for (const id of ids) this.wearIfBetter(id);
  }

  removeItem(itemId: string, count = 1): boolean {
    const ok = this.inventory.remove(itemId, Math.max(1, Math.floor(count)));
    if (ok) {
      this.emit('rpg:inventory', {});
      this.requestSave();
    }
    return ok;
  }

  hasItem(itemId: string, count = 1): boolean {
    return this.inventory.count(itemId) >= count;
  }

  countItem(itemId: string): number {
    return this.inventory.count(itemId);
  }

  /** Room for `count` more of an item? (World can leave a pickup on the ground if not.) */
  canCarry(itemId: string, count = 1): boolean {
    return this.inventory.room(itemId) >= count;
  }

  equip(itemId: string): boolean {
    const r = this.inventory.equip(itemId, this.level);
    if (!r.ok) {
      if (r.reason === 'level') this.emit('ui:toast', { text: `Requires level ${ITEMS[itemId]?.reqLevel}.`, kind: 'warn' });
      return false;
    }
    this.afterEquipChange(r.slot!, itemId);
    return true;
  }

  unequip(slot: string): boolean {
    if (!EQUIP_SLOTS.includes(slot as EquipSlot)) return false;
    const r = this.inventory.unequip(slot as EquipSlot);
    if (!r.ok) {
      if (r.reason === 'bag_full') this.emit('ui:toast', { text: 'Your pack is full.', kind: 'warn' });
      return false;
    }
    this.afterEquipChange(slot as EquipSlot, null);
    return true;
  }

  private afterEquipChange(slot: EquipSlot, itemId: string | null) {
    this.recompute();
    this.emit('rpg:equip', { slot, itemId });
    if (slot === 'melee' || slot === 'whip' || slot === 'ranged') {
      this.emit('rpg:weapon', { itemId, holstered: false, ranged: slot === 'ranged' });
    }
    this.emit('rpg:inventory', {});
    this.requestSave();
  }

  compare(itemId: string): CompareResult | null {
    return this.inventory.compare(itemId);
  }

  sortBag(mode: SortMode = 'kind') {
    this.inventory.sort(mode);
    this.emit('rpg:inventory', {});
  }

  markSeen(itemId?: string) {
    this.inventory.markSeen(itemId);
    this.emit('rpg:inventory', {});
  }

  /** Use a consumable / mount item from the bag. */
  useItem(itemId: string): boolean {
    const d = ITEMS[itemId];
    const u = d?.use;
    if (!d || !u || this.inventory.count(itemId) < 1 || this.level < d.reqLevel) return false;
    switch (u.type) {
      case 'heal':
        if (this.hp >= this.maxHp) return false;
        this.heal(Math.round(this.maxHp * u.pct * this.stats.healMult));
        break;
      case 'regen':
        this.hots.push({ perSec: (this.maxHp * u.pct * this.stats.healMult) / u.duration, remaining: u.duration });
        break;
      case 'buff':
        this.addBuff(u.buff, d.name, u.duration, u.mods, u.tags ?? []);
        break;
      case 'mount':
        // The mount system listens for this and decides whether a camel can come.
        this.emit('world:interact', { id: itemId, kind: 'mount_item' });
        break;
    }
    if (!d.key) this.removeItem(itemId, 1);
    return true;
  }

  /** Add or refresh a timed buff (consumables, skills like Juggernaut). */
  addBuff(id: string, name: string, duration: number, mods: StatMods, tags: string[] = []) {
    const ex = this.buffs.find((b) => b.id === id);
    if (ex) {
      ex.remaining = ex.duration = duration;
      ex.mods = mods;
      ex.tags = tags;
    } else this.buffs.push({ id, name, remaining: duration, duration, mods, tags });
    this.recompute();
  }

  hasTag(tag: string): boolean {
    return this.stats.tags.includes(tag);
  }

  // -------------------------------------------------------------------------------------------
  // Weapons and stats
  // -------------------------------------------------------------------------------------------

  getWeapon(slot: WeaponSlotId): ResolvedWeapon | null {
    if (slot in this.weaponCache) return this.weaponCache[slot] ?? null;
    const id = this.inventory.equipped[slot];
    const d: ItemDef | undefined = id ? ITEMS[id] : undefined;
    let out: ResolvedWeapon | null = null;
    if (d?.weapon) {
      const w = { ...d.weapon, procs: d.weapon.procs.slice() };
      if (slot === 'whip') {
        const t = this.upgradeTier('whip');
        w.damage = Math.round(w.damage * (1 + 0.1 * t));
        w.dps = Math.round(w.dps * (1 + 0.1 * t));
        if (t >= 2) {
          w.grappleRange = (w.grappleRange ?? 14) + 2;
          w.pullRange = (w.pullRange ?? 9) + 2;
        }
        if (t >= 3) w.stagger *= 1.25;
        w.grappleRange = Math.round((w.grappleRange ?? 14) * this.stats.whipRangeMult * 10) / 10;
        w.pullRange = Math.round((w.pullRange ?? 9) * this.stats.whipRangeMult * 10) / 10;
      }
      out = {
        ...w, id: d.id, name: d.name, rarity: d.rarity, level: d.level, icon: d.icon,
        moveset: MOVESETS[w.cls], hitDamage: Math.round(w.damage * this.stats.attack),
      };
    }
    this.weaponCache[slot] = out;
    return out;
  }

  /** Recompute derived stats (gear, level, buffs). Keeps hp sensible when maxHp changes. */
  recompute(emit = true) {
    const prevMax = this.stats?.maxHp ?? 0;
    const mods = this.buffs.map((b) => b.mods);
    const tags = this.buffs.flatMap((b) => b.tags);
    this.stats = computeStats(this.level, this.inventory.equipped, mods, this.upgradeTier('waterskin'), tags);
    this.weaponCache = {};
    if (prevMax > 0 && this.stats.maxHp > prevMax && this.hp > 0) this.hp += this.stats.maxHp - prevMax;
    this.hp = Math.min(this.hp, this.stats.maxHp);
    const prevWs = this.waterskin.max;
    this.waterskin.max = this.stats.waterskinMax;
    if (this.waterskin.max > prevWs && prevWs > 0) this.waterskin.charges += this.waterskin.max - prevWs;
    this.waterskin.charges = Math.min(this.waterskin.charges, this.waterskin.max);
    if (emit) this.emit('rpg:stats', {});
  }

  /** Roll a player hit with the weapon in `slot` (convenience over combatMath.rollPlayerHit). */
  rollHit(
    slot: WeaponSlotId, moveMult: number,
    target: { level: number; defence?: number },
    opts: { moveStagger?: number; weakMult?: number; critBonus?: number; forceCrit?: boolean; mult?: number } = {},
  ): HitRoll | null {
    const w = this.getWeapon(slot);
    if (!w) return null;
    return rollPlayerHit(this.rng, {
      weapon: w, stats: this.stats, moveMult, targetLevel: target.level, targetDefence: target.defence, ...opts,
    });
  }

  /** Roll an incoming enemy hit against the player's defence. Does not apply it (call damage()). */
  rollIncoming(enemyDamage: number, enemyLevel: number, mult = 1, critChance = 0): HitRoll {
    return rollEnemyHit(this.rng, {
      damage: enemyDamage, enemyLevel, mult, playerLevel: this.level, playerDefence: this.stats.defence, critChance,
    });
  }

  // -------------------------------------------------------------------------------------------
  // Waterskin
  // -------------------------------------------------------------------------------------------

  /** Sip: heals 45% max hp over 1.2 s. False if empty, full or dead. */
  drink(): boolean {
    if (this.waterskin.charges <= 0 || this.hp <= 0 || this.hp >= this.maxHp) return false;
    this.waterskin.charges--;
    const total = this.maxHp * WATERSKIN_HEAL * this.stats.healMult;
    this.hots.push({ perSec: total / WATERSKIN_TIME, remaining: WATERSKIN_TIME });
    this.emit('rpg:stats', {});
    return true;
  }

  refillWaterskin() {
    if (this.waterskin.charges === this.waterskin.max) return;
    this.waterskin.charges = this.waterskin.max;
    this.emit('rpg:stats', {});
  }

  /** True while a heal-over-time is running (for the HUD's green pulse). */
  get healing(): boolean {
    return this.hots.length > 0;
  }

  // -------------------------------------------------------------------------------------------
  // Upgrades
  // -------------------------------------------------------------------------------------------

  upgradeTier(track: 'waterskin' | 'whip'): number {
    let t = 0;
    for (const u of Object.values(UPGRADES)) if (u.track === track && this.upgrades[u.id]) t = Math.max(t, u.tier);
    return t;
  }

  applyUpgrade(id: string) {
    if (!UPGRADES[id]) return;
    this.upgrades[id] = true;
    this.recompute();
    this.emit('ui:toast', { text: `${UPGRADES[id].name}: ${UPGRADES[id].desc}`, kind: 'loot' });
    this.requestSave();
  }

  // -------------------------------------------------------------------------------------------
  // Skills
  // -------------------------------------------------------------------------------------------

  skillReady(id: string): boolean {
    if (id === SIGNAL_BURST.id && !this.ultimateUnlocked) return false;
    const c = this.cds.get(id);
    return !c || c.remaining <= 0;
  }

  /** Start a cooldown (defaults to the skill's cooldown x stats.skillCooldownMult). */
  triggerCooldown(id: string, seconds?: number) {
    const base = seconds ?? (SKILLS[id]?.cooldown ?? 1) * this.stats.skillCooldownMult;
    this.cds.set(id, { remaining: base, total: base });
  }

  /** 1 = just triggered, 0 = ready. */
  cooldownFrac(id: string): number {
    const c = this.cds.get(id);
    if (!c || c.remaining <= 0 || c.total <= 0) return 0;
    return c.remaining / c.total;
  }

  cooldownLeft(id: string): number {
    return Math.max(0, this.cds.get(id)?.remaining ?? 0);
  }

  /** Shave time off every running cooldown (Redwall Shamshir kills, etc.). */
  reduceCooldowns(seconds: number) {
    for (const c of this.cds.values()) c.remaining = Math.max(0, c.remaining - seconds);
  }

  /** The two skills for the current stance's weapon (melee or ranged), or []. */
  skillsFor(slot: 'melee' | 'ranged') {
    const w = this.getWeapon(slot);
    const m = w?.moveset;
    return m && 'skills' in m ? m.skills : [];
  }

  get ultimateUnlocked(): boolean {
    if (this.ultUnlocked) return true;
    try {
      return !!G.story?.get(SIGNAL_BURST.unlockFlag);
    } catch {
      return false;
    }
  }

  unlockUltimate() {
    if (this.ultUnlocked) return;
    this.ultUnlocked = true;
    this.requestSave();
  }

  /** Unique earned Voices from the story and previously observed spire activations. */
  get spiresLit(): number {
    let count = 0;
    for (const id of SPIRE_IDS) if (this.litSpires.has(id) || G.story?.spireLit?.(id)) count++;
    return count;
  }

  /** Signal Burst numbers right now. */
  get signalBurst() {
    return { ...signalBurst(this.spiresLit), cooldown: SIGNAL_BURST.cooldown, unlocked: this.ultimateUnlocked };
  }

  // -------------------------------------------------------------------------------------------
  // Kills
  // -------------------------------------------------------------------------------------------

  onEnemyKilled(enemyId: string, level: number, rank: Rank = 'normal'): { xp: number; coin: number; drops: Drop[] } {
    if (G.trials?.current) return { xp: 0, coin: 0, drops: [] };
    try {
      const st = enemyStats(enemyId, level, rank);
      const xp = Math.max(1, Math.round(st.xp * xpDeltaMult(st.level, this.level)));
      this.counters.kills++;
      this.grantXp(xp, `kill:${enemyId}`);
      const loot = rollDrops(enemyId, st.level, this.rng, st.rank, this.stats.goldFind);
      if (loot.coin > 0) this.addGold(loot.coin);
      return { xp: Math.round(xp * this.stats.xpMult), coin: loot.coin, drops: loot.drops };
    } catch (err) {
      console.error('[rpg] onEnemyKilled failed', err);
      return { xp: 0, coin: 0, drops: [] };
    }
  }

  // -------------------------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) return;
    for (const c of this.cds.values()) if (c.remaining > 0) c.remaining -= dt;
    if (this.hots.length) {
      for (const h of this.hots) {
        const t = Math.min(dt, h.remaining);
        h.remaining -= t;
        if (this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + h.perSec * t);
      }
      this.hots = this.hots.filter((h) => h.remaining > 0);
      if (!this.hots.length) this.hp = Math.round(this.hp);
    }
    if (this.buffs.length) {
      let expired = false;
      for (const b of this.buffs) {
        b.remaining -= dt;
        if (b.remaining <= 0) expired = true;
      }
      if (expired) {
        this.buffs = this.buffs.filter((b) => b.remaining > 0);
        this.recompute();
      }
    }
    this.sinceHurt += dt;
    if (!this.inCombat && this.sinceHurt > REGEN_DELAY && this.hp > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * REGEN_RATE * dt);
    }
  }

  // -------------------------------------------------------------------------------------------
  // Save
  // -------------------------------------------------------------------------------------------

  requestSave() {
    requestSave();
  }

  serialize() {
    return {
      v: 1, level: this.level, xp: this.xp, gold: this.gold, hp: Math.round(this.hp),
      inv: this.inventory.serialize(), ws: this.waterskin.charges, up: { ...this.upgrades },
      deliveries: { ...this.deliveries }, ult: this.ultUnlocked, spires: [...this.litSpires], shops: this.shops.serialize(), counters: { ...this.counters },
    };
  }

  captureMemory() {
    return {
      hero: this.serialize(),
      buffs: structuredClone(this.buffs), hots: structuredClone(this.hots),
      cooldowns: structuredClone([...this.cds]), sinceHurt: this.sinceHurt,
    };
  }

  restoreMemory(saved: ReturnType<Rpg['captureMemory']>): void {
    this.deserialize(saved.hero);
    this.buffs = saved.buffs;
    this.hots = saved.hots;
    this.cds = new Map(saved.cooldowns);
    this.sinceHurt = saved.sinceHurt;
    this.recompute(false);
  }

  deserialize(d: any) {
    if (!d || typeof d !== 'object') {
      this.reset();
      return;
    }
    const num = (v: any, lo: number, hi: number, def: number) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : def);
    this.level = Math.floor(num(d.level, 1, MAX_LEVEL, 1));
    this.xpToNext = xpToNext(this.level);
    this.xp = Math.floor(num(d.xp, 0, Math.max(0, this.xpToNext - 1), 0));
    this.gold = Math.floor(num(d.gold, 0, 1e7, START.gold));
    this.inventory.deserialize(d.inv);
    this.upgrades = {};
    this.deliveries = {};
    for (const [id, n] of Object.entries(d.deliveries ?? {})) if (ITEMS[id] && Number.isFinite(n) && Number(n) > 0) this.deliveries[id] = Math.min(999, Math.floor(Number(n)));
    if (d.up && typeof d.up === 'object') for (const k of Object.keys(d.up)) if (UPGRADES[k] && d.up[k]) this.upgrades[k] = true;
    this.litSpires = new Set(SPIRE_IDS.filter(id => Array.isArray(d.spires) && d.spires.includes(id)));
    this.ultUnlocked = d.ult === true || this.spiresLit > 0;
    this.shops.deserialize(d.shops);
    if (d.counters && typeof d.counters === 'object') {
      this.counters = {
        kills: Math.floor(num(d.counters.kills, 0, 1e9, 0)), deaths: Math.floor(num(d.counters.deaths, 0, 1e9, 0)),
        goldEarned: Math.floor(num(d.counters.goldEarned, 0, 1e12, 0)),
      };
    }
    this.buffs = [];
    this.hots = [];
    this.cds.clear();
    this.stats = computeStats(1, {});
    this.recompute(false);
    this.hp = Math.floor(num(d.hp, 1, this.maxHp, this.maxHp));
    this.waterskin.charges = Math.floor(num(d.ws, 0, this.waterskin.max, this.waterskin.max));
    this.emitAll();
  }

  // -------------------------------------------------------------------------------------------

  private emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]) {
    G.events?.emit(type, payload);
  }

  private emitAll() {
    this.emit('rpg:stats', {});
    this.emit('rpg:inventory', {});
    this.emit('rpg:gold', { amount: 0, total: this.gold });
    for (const slot of EQUIP_SLOTS) this.emit('rpg:equip', { slot, itemId: this.inventory.equipped[slot] });
  }
}
