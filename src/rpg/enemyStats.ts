// Enemy balance: hp / damage / defence / poise / speeds / radii / xp / coin for every enemy id in
// world/cast.ts (base, rare, elite) and both bosses, as functions of level so spawners can pick
// any level inside a def's range.
//
// hp is expressed in multiples of curves.power(level) (= one basic hit from a same-level player
// with a level-appropriate weapon), damage in multiples of trashHit(level) (= 1/6 of a same-level
// player's hp after their expected garb). That keeps TTK and danger constant across the zone.

import { BOSSES, ELITES, ENEMIES, ENEMY, type EnemyArchetype, type EnemyDef } from '../world/cast';
import { clampLevel, coinBase, defenceReduction, expectedGarbTier, killXpBase, playerBaseHp, power } from './curves';
import { ITEMS } from './items';

export type Rank = 'normal' | 'rare' | 'elite' | 'boss';

export interface ArchetypeBalance {
  /** hp in power() units (basic hits to kill, before defence). */
  hp: number;
  /** damage per standard attack in trashHit() units. */
  dmg: number;
  /** Fraction of incoming damage ignored (weak-point hits bypass it). */
  defence: number;
  /** Stagger needed to interrupt (moves deal 0.1..2 stagger). */
  poise: number;
  walk: number;
  run: number;
  aggro: number;
  leash: number;
  attackRange: number;
  attackCooldown: number;
  xp: number;
  coin: number;
  /** Damage multiplier when the attack lands on the archetype's weak zone (head, core, wings...). */
  weakMult: number;
  weakZone: string;
  /** Window after a missed charge (chargers): poise drops and it takes extra damage. */
  exposed?: { seconds: number; poise: number; damageTaken: number };
  /** Charge attack: run speed and the distance at which it commits (chargers, riders). */
  charge?: { speed: number; triggerRange: number; dmg: number };
}

export const ARCHETYPE: Record<EnemyArchetype, ArchetypeBalance> = {
  crawler: { hp: 2.5, dmg: 1.0, defence: 0, poise: 0.25, walk: 3.2, run: 5.8, aggro: 14, leash: 35, attackRange: 1.6, attackCooldown: 1.6, xp: 0.8, coin: 0.7, weakMult: 1.5, weakZone: 'belly' },
  hound: { hp: 3.5, dmg: 0.85, defence: 0, poise: 0.35, walk: 4, run: 8.5, aggro: 20, leash: 45, attackRange: 2.0, attackCooldown: 1.4, xp: 1.0, coin: 0.8, weakMult: 1.5, weakZone: 'head' },
  burrower: { hp: 4, dmg: 1.3, defence: 0.05, poise: 0.6, walk: 3, run: 9, aggro: 18, leash: 40, attackRange: 2.6, attackCooldown: 2.4, xp: 1.2, coin: 1.0, weakMult: 1.75, weakZone: 'maw' },
  flyer: { hp: 3, dmg: 1.1, defence: 0, poise: 0.3, walk: 6, run: 14, aggro: 26, leash: 60, attackRange: 2.5, attackCooldown: 3.0, xp: 1.1, coin: 0.9, weakMult: 1.5, weakZone: 'wing' },
  humanoid: { hp: 6, dmg: 1.15, defence: 0.1, poise: 0.7, walk: 3.5, run: 6, aggro: 18, leash: 40, attackRange: 2.2, attackCooldown: 1.8, xp: 1.3, coin: 1.4, weakMult: 1.5, weakZone: 'head' },
  shooter: { hp: 4.5, dmg: 1.3, defence: 0.05, poise: 0.5, walk: 3.5, run: 5.5, aggro: 40, leash: 60, attackRange: 35, attackCooldown: 3.0, xp: 1.25, coin: 1.5, weakMult: 2, weakZone: 'head' },
  rider: { charge: { speed: 12, triggerRange: 25, dmg: 1.5 }, hp: 6.5, dmg: 1.5, defence: 0.1, poise: 1.0, walk: 5, run: 12, aggro: 30, leash: 70, attackRange: 3, attackCooldown: 3.5, xp: 1.5, coin: 1.6, weakMult: 1.5, weakZone: 'head' },
  brute: { hp: 11.5, dmg: 2.1, defence: 0.25, poise: 2.0, walk: 2.4, run: 4, aggro: 16, leash: 35, attackRange: 3.2, attackCooldown: 3.2, xp: 2.2, coin: 2.2, weakMult: 2.0, weakZone: 'core' },
  // Charge hit = 1.8 trash hits (~30% hp); the body blow in melee is lighter (dmg 1.0).
  charger: { hp: 9, dmg: 1.0, defence: 0.15, poise: 1.6, walk: 3.5, run: 7, aggro: 24, leash: 50, attackRange: 2.8, attackCooldown: 4, xp: 1.8, coin: 1.6, weakMult: 1.75, weakZone: 'flank',
    exposed: { seconds: 2.2, poise: 0.3, damageTaken: 1.3 }, charge: { speed: 13, triggerRange: 18, dmg: 1.8 } },
  caster: { hp: 5, dmg: 1.2, defence: 0.05, poise: 0.5, walk: 2.5, run: 4, aggro: 28, leash: 45, attackRange: 22, attackCooldown: 2.6, xp: 1.3, coin: 1.2, weakMult: 1.75, weakZone: 'core' },
};

/** Rank multipliers on top of the archetype. */
export const ELITE_MIN_HP = 90;
/** Elite attacks never exceed this many trash hits (~40% of a same-level player's bar). */
export const ELITE_MAX_DMG = 2.4;

export const RANK = {
  normal: { hp: 1, dmg: 1, xp: 1, coin: 1, poise: 0, defence: 0 },
  rare: { hp: 1.8, dmg: 1.3, xp: 3, coin: 2.5, poise: 0.3, defence: 0 },
  /** Elite hp = max(6 x archetype hp, ELITE_MIN_HP) so even a crawler elite is a ~60 s duel. */
  elite: { hp: 6, dmg: 1.6, xp: 10, coin: 5, poise: 1.0, defence: 0.05 },
  boss: { hp: 1, dmg: 1, xp: 1, coin: 1, poise: 0, defence: 0 },
} as const;

/** Health a same-level player has with the garb tier the balance expects. */
export function expectedPlayerHp(level: number): number {
  return playerBaseHp(level) + garbTier(expectedGarbTier(level)).maxHp;
}
export function expectedPlayerDefence(level: number): number {
  return garbTier(expectedGarbTier(level)).defence;
}
function garbTier(tier: number): { defence: number; maxHp: number } {
  for (const d of Object.values(ITEMS)) if (d.garb && d.garb.tier === tier) return d.garb;
  return { defence: 0, maxHp: 0 };
}

/** Raw damage that removes 1/6 of a same-level, expectedly-geared player's hp. */
export function trashHit(level: number): number {
  const l = clampLevel(level);
  // A trash hit takes about a ninth of the bar; the first levels are gentler still.
  return expectedPlayerHp(l) / (9 + Math.max(0, 4 - l) * 2) / (1 - defenceReduction(expectedPlayerDefence(l), l));
}

export interface EnemyStats {
  id: string;
  baseId: string;
  name: string;
  archetype: EnemyArchetype;
  rank: Rank;
  level: number;
  hp: number;
  /** Raw damage of a standard attack (feed to rollEnemyHit; heavier moves multiply it). */
  damage: number;
  defence: number;
  poise: number;
  walk: number;
  run: number;
  aggroRadius: number;
  leashRadius: number;
  attackRange: number;
  attackCooldown: number;
  /** Base kill xp before the level-difference scaling (Rpg.onEnemyKilled applies it). */
  xp: number;
  coin: [number, number];
  weakMult: number;
  weakZone: string;
  /** Charger/rider: charge numbers (dmg already in absolute damage) and the post-miss window. */
  charge?: { speed: number; triggerRange: number; damage: number };
  exposed?: { seconds: number; poise: number; damageTaken: number };
  /** Rare variant trick text from cast.ts, for nameplates/AI. */
  trick?: string;
}

export function rankOf(id: string): Rank {
  if (id === BOSSES.cantor.id || id === BOSSES.sleeper.id) return 'boss';
  if (ELITES.some((e) => e.id === id)) return 'elite';
  if (ENEMIES.some((e) => e.rare.id === id)) return 'rare';
  return 'normal';
}

/** Resolve the base EnemyDef and canonical rank for any id (base, rare id, elite id). */
export function resolveEnemy(id: string, rank?: Rank): { def: EnemyDef | undefined; rank: Rank; name: string; level?: number } {
  const elite = ELITES.find((e) => e.id === id);
  if (elite) return { def: ENEMY[elite.base], rank: 'elite', name: elite.name, level: elite.level };
  const rare = ENEMIES.find((e) => e.rare.id === id);
  if (rare) return { def: rare, rank: rank === 'elite' ? 'elite' : 'rare', name: rare.rare.name };
  const base = ENEMY[id];
  if (base) {
    const r = rank ?? 'normal';
    return { def: base, rank: r === 'boss' ? 'normal' : r, name: r === 'rare' ? base.rare.name : base.name };
  }
  return { def: undefined, rank: rank ?? rankOf(id), name: id };
}

/**
 * Stats for any enemy id at a level. `level` defaults to the middle of the def's range (or the
 * elite's fixed level). Unknown ids (scripted adds) fall back to a humanoid of that level.
 * Bosses return their phase-1 / "body" stats; see CANTOR and UZUR_TOR for fight data.
 */
export function enemyStats(id: string, level?: number, rank?: Rank): EnemyStats {
  if (id === BOSSES.cantor.id) return cantorStats(level ?? BOSSES.cantor.level);
  if (id === BOSSES.sleeper.id) return sleeperStats();
  const r = resolveEnemy(id, rank);
  const def = r.def;
  const arch = def?.archetype ?? 'humanoid';
  const a = ARCHETYPE[arch];
  const lvl = clampLevel(level ?? r.level ?? (def ? Math.round((def.levels[0] + def.levels[1]) / 2) : 1));
  const k = RANK[r.rank];
  const hpUnits = r.rank === 'elite' ? Math.max(a.hp * k.hp, ELITE_MIN_HP) * (ELITES.find((e) => e.id === id)?.hp ?? 1) : a.hp * k.hp;
  const dmgUnits = r.rank === 'elite' ? Math.min(a.dmg * k.dmg, ELITE_MAX_DMG) : a.dmg * k.dmg;
  const coinMid = coinBase(lvl) * a.coin * k.coin;
  return {
    id, baseId: def?.id ?? id, name: r.name, archetype: arch, rank: r.rank, level: lvl,
    hp: Math.round(hpUnits * power(lvl)),
    damage: Math.round(trashHit(lvl) * dmgUnits),
    defence: Math.min(0.6, a.defence + k.defence),
    poise: a.poise + k.poise,
    walk: a.walk, run: a.run * (r.rank === 'rare' ? 1.1 : 1),
    aggroRadius: a.aggro * (r.rank === 'elite' ? 1.3 : 1), leashRadius: a.leash * (r.rank === 'elite' ? 1.5 : 1),
    attackRange: a.attackRange * (r.rank === 'elite' ? 1.25 : 1), attackCooldown: a.attackCooldown * (r.rank === 'elite' ? 0.85 : 1),
    xp: Math.round(killXpBase(lvl) * a.xp * k.xp),
    coin: [Math.max(1, Math.round(coinMid * 0.6)), Math.max(1, Math.round(coinMid * 1.4))],
    weakMult: a.weakMult, weakZone: a.weakZone,
    charge: a.charge ? { speed: a.charge.speed, triggerRange: a.charge.triggerRange, damage: Math.round(trashHit(lvl) * (r.rank === 'elite' ? Math.min(a.charge.dmg * k.dmg, ELITE_MAX_DMG * 1.2) : a.charge.dmg * k.dmg)) } : undefined,
    exposed: a.exposed,
    trick: r.rank === 'rare' ? def?.rare.trick : undefined,
  };
}

// ---------------------------------------------------------------------------------------------
// The Cantor (Undercroft boss): one hp bar, three phases. Target: a 3-4 minute fight at L12-13.
// ---------------------------------------------------------------------------------------------

export const CANTOR = {
  id: BOSSES.cantor.id,
  level: BOSSES.cantor.level,
  /** hp = power(12) * 135: ~110 s for an L13 player with L12 gear at ~45% uptime, about four
   *  minutes for someone who came down the story at L10 with a level-10 blade. Played without
   *  cheat heals (tools/fightplay.js + survive.js) 190 and 160 could not be done on one waterskin. */
  hpUnits: 135,
  defence: 0.15,
  poise: 6,
  /** Phase starts at this hp fraction. */
  phases: [
    { phase: 1, name: 'Overture', at: 1.0 },
    { phase: 2, name: 'Four Hands', at: 0.66 },
    { phase: 3, name: 'The Fifth Voice', at: 0.33 },
  ],
  /** Attack damage in trashHit(level) units (2.0 = a third of the player's bar). */
  attacks: {
    baton_sweep: 1.4, quad_slash: 0.75, hymn_ring: 1.5, choir_beam: 0.4 /* per tick, 0.25 s ticks */, crescendo: 2.6,
  } as Record<string, number>,
  /** While singing in phase 3 its chest opens: weak point. */
  weakMult: 2.0,
  xpUnits: 35,
  coin: [380, 520] as [number, number],
};

function cantorStats(level: number): EnemyStats {
  const l = clampLevel(level);
  return {
    id: CANTOR.id, baseId: CANTOR.id, name: BOSSES.cantor.name, archetype: 'brute', rank: 'boss', level: l,
    hp: Math.round(CANTOR.hpUnits * power(l)), damage: Math.round(trashHit(l) * 1.4), defence: CANTOR.defence,
    poise: CANTOR.poise, walk: 3, run: 6, aggroRadius: 40, leashRadius: 999, attackRange: 4.5, attackCooldown: 2.2,
    xp: Math.round(killXpBase(l) * CANTOR.xpUnits), coin: CANTOR.coin, weakMult: CANTOR.weakMult, weakZone: 'chest',
  };
}

// ---------------------------------------------------------------------------------------------
// Uzur-Tor (final boss). No plain hp: five signal cores, broken in order across three phases.
// The body is immune (hits show "resisted"); only exposed cores take damage. Weak/core
// multipliers from weapons (Torbreaker 2x, Tor-Killer 1.5x) and Signal Burst (1.5x) apply.
// ---------------------------------------------------------------------------------------------

export interface SignalCore {
  id: string;
  name: string;
  hp: number;
  /** Phase in which this core is exposed. */
  phase: number;
  /** Where it sits (for the boss system's hit zones). */
  site: string;
}

export const UZUR_TOR = {
  id: BOSSES.sleeper.id,
  level: BOSSES.sleeper.level,
  /** Each core ~40-50 s of focused damage from an L15 player at ~50% uptime. */
  cores: [
    { id: 'core_foreleg_l', name: 'Left Foreleg Core', hp: 9000, phase: 1, site: 'left foreleg' },
    { id: 'core_foreleg_r', name: 'Right Foreleg Core', hp: 9000, phase: 1, site: 'right foreleg' },
    { id: 'core_shoulder', name: 'Shoulder Core', hp: 11000, phase: 2, site: 'shoulder ridge (reach by whip or Singer)' },
    { id: 'core_crown', name: 'Crown Core', hp: 11000, phase: 2, site: 'crown, between the horns' },
    { id: 'core_heart', name: 'The Signal Heart', hp: 16000, phase: 3, site: 'open chest, after the fifth voice' },
  ] as SignalCore[],
  /** Phase N begins when `broken` cores are down. */
  phases: [
    { phase: 1, name: 'The Mountain Wakes', broken: 0 },
    { phase: 2, name: 'The Walk', broken: 2 },
    { phase: 3, name: 'The Fifth Voice', broken: 4 },
  ],
  /** Attack damage as fractions of the player's max hp (so it is fair at L14 or L15). */
  attacks: {
    stomp: 0.4, stomp_ring: 0.22, rockfall: 0.18, tail_sweep: 0.3, roar_wave: 0.25, signal_beam: 0.08 /* per 0.25 s tick */,
    torspawn_birth: 0, // spawns 3-5 torspawn at L14
  } as Record<string, number>,
  /** Seconds a core stays exposed before the plates close again (phase 2+). */
  exposeTime: 14,
  xp: 4000,
  coin: [1200, 1500] as [number, number],
};

export const uzurTorTotalHp = () => UZUR_TOR.cores.reduce((s, c) => s + c.hp, 0);

/** Current phase from cores broken. */
export function uzurTorPhase(broken: number): number {
  let p = 1;
  for (const ph of UZUR_TOR.phases) if (broken >= ph.broken) p = ph.phase;
  return p;
}

function sleeperStats(): EnemyStats {
  const l = UZUR_TOR.level;
  return {
    id: UZUR_TOR.id, baseId: UZUR_TOR.id, name: BOSSES.sleeper.name, archetype: 'brute', rank: 'boss', level: l,
    hp: uzurTorTotalHp(), damage: Math.round(trashHit(l) * 2.4), defence: 1, poise: 99, walk: 4, run: 9,
    aggroRadius: 400, leashRadius: 9999, attackRange: 30, attackCooldown: 4, xp: UZUR_TOR.xp, coin: UZUR_TOR.coin,
    weakMult: 1, weakZone: 'core',
  };
}
