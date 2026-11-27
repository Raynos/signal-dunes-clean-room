// Drop tables. rollDrops() for kills, rollCache() for chests. Pure given an Rng: the caller
// (Rpg.onEnemyKilled / the world) decides what to spawn or grant.

import { ELITES, ENEMIES } from '../world/cast';
import { rngInt, type Rng } from '../core/math';
import { coinBase, clampLevel } from './curves';
import { enemyStats, resolveEnemy, type Rank } from './enemyStats';
import { ITEMS, gearPool, type Rarity } from './items';

export interface Drop {
  itemId: string;
  count: number;
}

export interface LootRoll {
  drops: Drop[];
  coin: number;
}

/** [itemId, chance, min, max] */
type Entry = [string, number, number, number];

/** Per base enemy: normal-rank materials, and the rare variant's guaranteed material. */
const TABLES: Record<string, { mats: Entry[]; rare: string; extra?: Entry[] }> = {
  skitter: { mats: [['skitter_plate', 0.6, 1, 2]], rare: 'gilded_plate' },
  duneray: { mats: [['ray_skin', 0.6, 1, 2]], rare: 'sunback_skin' },
  strider: { mats: [['strider_horn', 0.55, 1, 1], ['jackal_fang', 0.1, 1, 1]], rare: 'ironhorn' },
  jackal: { mats: [['jackal_fang', 0.55, 1, 2]], rare: 'pale_pelt' },
  burrower: { mats: [['finback_fin', 0.6, 1, 1], ['singer_barb', 0.1, 1, 1]], rare: 'gilt_fin' },
  kite: { mats: [['kite_feather', 0.6, 1, 2]], rare: 'storm_feather' },
  bonepicker: { mats: [['singer_barb', 0.5, 1, 2], ['kite_feather', 0.1, 1, 1]], rare: 'elder_totem' },
  glassling: { mats: [['glass_shard', 0.6, 1, 3]], rare: 'prism_shard' },
  golem: { mats: [['fulgurite_core', 0.8, 1, 1], ['glass_shard', 0.5, 1, 3]], rare: 'stormheart_core' },
  raider: { mats: [['banner_token', 0.6, 1, 1]], rare: 'duelist_sash', extra: [['repeater_hornet', 0.015, 1, 1]] },
  marksman: { mats: [['banner_token', 0.5, 1, 1], ['black_powder', 0.5, 1, 2]], rare: 'deadeye_lens', extra: [['repeater_hornet', 0.015, 1, 1]] },
  rider: { mats: [['banner_token', 0.6, 1, 2]], rare: 'gilded_spur' },
  warden: { mats: [['warden_rivet', 0.7, 1, 2]], rare: 'gilded_rivet' },
  echo: { mats: [['echo_shard', 0.6, 1, 2]], rare: 'discord_shard' },
  torspawn: { mats: [['tor_stone', 0.6, 1, 2]], rare: 'heartstone_shard', extra: [] },
};

/** Rare-variant extras keyed by rare id. */
const RARE_EXTRA: Record<string, Entry[]> = {
  torspawn_heart: [['charm_heartstone', 0.08, 1, 1]],
  bonepicker_elder: [['garb_bonepicker', 0.1, 1, 1]],
  raider_duelist: [['scimitar_tulwar', 0.12, 1, 1]],
};

/** Elite signature drops: named rares from cast.ts `source: 'elite:<id>'`, else a named charm. */
export const ELITE_SIGNATURE: Record<string, string> = Object.fromEntries(
  ELITES.map((e) => {
    const sig = Object.values(ITEMS).find((d) => d.source === `elite:${e.id}`);
    return [e.id, sig ? sig.id : ''];
  }),
);

const FOOD: Entry[] = [['date_bread', 0.04, 1, 2], ['kite_jerky', 0.025, 1, 1], ['salt_cake', 0.02, 1, 1]];

const NORMAL_GEAR_CHANCE = 0.025;

function rollEntries(rng: Rng, entries: Entry[], out: Drop[], countMult = 1) {
  for (const [id, chance, lo, hi] of entries) {
    if (!ITEMS[id]) continue;
    if (rng() < chance) push(out, id, Math.max(1, Math.round(rngInt(rng, lo, hi) * countMult)));
  }
}

function push(out: Drop[], itemId: string, count: number) {
  if (!ITEMS[itemId] || count <= 0) return;
  const ex = out.find((d) => d.itemId === itemId);
  if (ex && ITEMS[itemId].stack > 1) ex.count += count;
  else out.push({ itemId, count });
}

/** Pick a random gear piece near `level` with rarity in range; widens the level window if empty. */
export function rollGear(rng: Rng, level: number, minRarity: Rarity, maxRarity: Rarity, rareChance = 0.25): string | null {
  for (const spread of [[-3, 1], [-5, 2], [-15, 15]] as [number, number][]) {
    let pool = gearPool(level, minRarity, maxRarity, spread);
    if (!pool.length) continue;
    // Prefer the higher rarity with `rareChance`, if present.
    const hiRank = pool.filter((d) => d.rarity === maxRarity);
    const loRank = pool.filter((d) => d.rarity !== maxRarity);
    if (hiRank.length && loRank.length) pool = rng() < rareChance ? hiRank : loRank;
    return pool[Math.floor(rng() * pool.length)].id;
  }
  return null;
}

function rollCoin(rng: Rng, range: [number, number], mult: number): number {
  return Math.max(0, Math.round(rngInt(rng, range[0], range[1]) * mult));
}

/**
 * Loot for a kill. `rank` lets a spawner pass base id + 'rare'. Never throws; unknown ids get a
 * level-appropriate generic roll.
 */
export function rollDrops(enemyId: string, level: number, rng: Rng, rank?: Rank, goldFind = 1): LootRoll {
  const drops: Drop[] = [];
  const lvl = clampLevel(level);
  if (enemyId === 'cantor') return rollBoss('cantor', rng, goldFind);
  if (enemyId === 'sleeper') return rollBoss('sleeper', rng, goldFind);
  const r = resolveEnemy(enemyId, rank);
  const st = enemyStats(enemyId, lvl, r.rank);
  const baseId = r.def?.id ?? '';
  const t = TABLES[baseId];
  let coin = rollCoin(rng, st.coin, goldFind);

  if (r.rank === 'elite') {
    const eliteId = ELITES.some((e) => e.id === enemyId) ? enemyId : '';
    const sig = ELITE_SIGNATURE[eliteId];
    if (sig) push(drops, sig, 1);
    if (eliteId) push(drops, `trophy_${eliteId}`, 1);
    if (t) rollEntries(rng, t.mats.map(([id, , lo, hi]) => [id, 1, lo, hi] as Entry), drops, 3);
    if (t) push(drops, t.rare, 1);
    if (rng() < 0.5) {
      const g = rollGear(rng, lvl, 'fine', 'rare', 0.4);
      if (g) push(drops, g, 1);
    }
    push(drops, 'salt_cake', 1);
    return { drops, coin };
  }

  if (t) rollEntries(rng, t.mats, drops);
  if (t?.extra) rollEntries(rng, t.extra, drops);
  rollEntries(rng, FOOD, drops);

  if (r.rank === 'rare') {
    if (t) push(drops, t.rare, 1);
    const rareId = r.def?.rare.id ?? '';
    if (RARE_EXTRA[rareId]) rollEntries(rng, RARE_EXTRA[rareId], drops);
    // Guaranteed fine-or-better gear.
    const g = rollGear(rng, lvl, 'fine', 'rare', 0.25);
    if (g) push(drops, g, 1);
    if (rareId === 'skitter_gilded') coin *= 2;
  } else if (rng() < NORMAL_GEAR_CHANCE) {
    const g = rollGear(rng, lvl, 'common', 'fine', 0.35);
    if (g) push(drops, g, 1);
  }
  return { drops, coin };
}

function rollBoss(id: 'cantor' | 'sleeper', rng: Rng, goldFind: number): LootRoll {
  const st = enemyStats(id);
  const drops: Drop[] = [];
  if (id === 'cantor') {
    push(drops, 'signal_heart', 1);
    push(drops, 'maul_torbreaker', 1);
    push(drops, 'garb_signalkeeper', 1);
    push(drops, 'trophy_cantor', 1);
    push(drops, 'echo_shard', rngInt(rng, 3, 5));
    push(drops, 'discord_shard', 1);
  } else {
    push(drops, 'scimitar_longsignal', 1);
    push(drops, 'trophy_sleeper', 1);
    push(drops, 'heartstone_shard', rngInt(rng, 2, 3));
    push(drops, 'tor_stone', rngInt(rng, 5, 8));
  }
  return { drops, coin: rollCoin(rng, st.coin, goldFind) };
}

// ---------------------------------------------------------------------------------------------
// Caches
// ---------------------------------------------------------------------------------------------

/**
 *  small     clay pot / dead traveller's satchel: coin, food, maybe a material
 *  buried    dug-up cache: more coin, consumables, 35% fine gear
 *  ornate    vista / secret chest: guaranteed fine+ gear (25% rare)
 *  vault     dungeon / elite-guarded: guaranteed rare gear, charm chance
 *  reliquary the Undercroft reliquary: Choirstring + Echo Bell (place exactly one)
 */
export type CacheTier = 'small' | 'buried' | 'ornate' | 'vault' | 'reliquary';

const CACHE_COIN: Record<CacheTier, number> = { small: 2, buried: 4, ornate: 7, vault: 10, reliquary: 14 };

export function rollCache(tier: CacheTier, rng: Rng, level = 5, goldFind = 1): LootRoll {
  const lvl = clampLevel(level);
  const drops: Drop[] = [];
  const base = coinBase(lvl) * (CACHE_COIN[tier] ?? 2);
  const coin = Math.round(base * (0.8 + rng() * 0.4) * goldFind);
  const food: Entry[] = [['date_bread', 0.6, 1, 2], ['kite_jerky', 0.4, 1, 2], ['salt_cake', 0.35, 1, 1],
    ['bitter_coffee', lvl >= 4 ? 0.2 : 0, 1, 1], ['grit_salve', lvl >= 6 ? 0.2 : 0, 1, 1], ['fire_oil', lvl >= 8 ? 0.15 : 0, 1, 1]];
  const matsNear = Object.values(ITEMS).filter((d) => d.kind === 'material' && d.rarity === 'common' && Math.abs(d.level - lvl) <= 2);
  const mat = () => matsNear.length ? matsNear[Math.floor(rng() * matsNear.length)].id : 'skitter_plate';
  switch (tier) {
    case 'small':
      rollEntries(rng, food.slice(0, 3).map(([id, c, lo, hi]) => [id, c * 0.6, lo, hi] as Entry), drops);
      if (rng() < 0.3) push(drops, mat(), rngInt(rng, 1, 2));
      break;
    case 'buried':
      rollEntries(rng, food, drops);
      push(drops, mat(), rngInt(rng, 1, 3));
      if (rng() < 0.35) { const g = rollGear(rng, lvl, 'fine', 'fine'); if (g) push(drops, g, 1); }
      break;
    case 'ornate': {
      rollEntries(rng, food, drops);
      const g = rollGear(rng, lvl, 'fine', 'rare', 0.25);
      if (g) push(drops, g, 1);
      break;
    }
    case 'vault': {
      rollEntries(rng, food, drops, 2);
      const g = rollGear(rng, lvl, 'rare', 'rare', 1) ?? rollGear(rng, lvl, 'fine', 'rare', 1);
      if (g) push(drops, g, 1);
      if (rng() < 0.3) { const c = rollGear(rng, lvl, 'fine', 'rare', 0.5); if (c) push(drops, c, 1); }
      break;
    }
    case 'reliquary':
      push(drops, 'bow_choirstring', 1);
      push(drops, 'charm_echo_bell', 1);
      rollEntries(rng, food, drops, 2);
      break;
  }
  return { drops, coin };
}

/** All ids referenced by tables (for a sanity test). */
export function referencedItemIds(): string[] {
  const ids = new Set<string>();
  for (const t of Object.values(TABLES)) {
    t.mats.forEach((e) => ids.add(e[0]));
    ids.add(t.rare);
    t.extra?.forEach((e) => ids.add(e[0]));
  }
  for (const e of Object.values(RARE_EXTRA)) e.forEach((x) => ids.add(x[0]));
  for (const e of ELITES) ids.add(`trophy_${e.id}`);
  for (const e of ENEMIES) if (!TABLES[e.id]) ids.add(`missing_table:${e.id}`);
  return [...ids];
}
