// Pure damage rolls. Deterministic given an Rng. No G, no side effects.
//
// player hit = weapon.damage x roll(0.9..1.1) x move dmg x stats.attack (level + buffs)
//              x crit x levelDelta x (1 - target defence, unless weak point) x weak/core mult
// enemy hit  = enemy.damage x move mult x roll(0.9..1.1) x levelDelta x (1 - player DR)

import type { Rng } from '../core/math';
import { defenceReduction, levelDeltaMult } from './curves';
import type { WeaponStats } from './items';
import type { PlayerStats } from './stats';

export interface HitRoll {
  /** Final integer damage (>= 1 unless fully resisted). */
  amount: number;
  crit: boolean;
  weak: boolean;
  /** Stagger to add to the target's poise meter. */
  stagger: number;
}

export interface PlayerHitParams {
  weapon: Pick<WeaponStats, 'damage' | 'crit' | 'critMult' | 'stagger' | 'weakMult'>;
  stats: Pick<PlayerStats, 'level' | 'attack' | 'critChance' | 'critMult' | 'staggerMult'>;
  /** Move dmg multiplier (moves.ts; for multi-hit steps pass dmg / hits). */
  moveMult: number;
  /** Move stagger (moves.ts). */
  moveStagger?: number;
  targetLevel: number;
  /** Target defence fraction (enemyStats.defence). */
  targetDefence?: number;
  /** Zone multiplier if the hit landed on a weak point / core (enemyStats.weakMult or HitZone.mult). */
  weakMult?: number;
  /** Bonus crit chance for this hit (backstabs, headshot-only crits...). */
  critBonus?: number;
  /** Force a crit (e.g. ranged headshot on a rifle if you want guaranteed crit feel). */
  forceCrit?: boolean;
  /** Extra flat multiplier (charge fraction, buffs from skills, falloff). */
  mult?: number;
}

const roll = (rng: Rng) => 0.9 + rng() * 0.2;

export function rollPlayerHit(rng: Rng, p: PlayerHitParams): HitRoll {
  const critChance = Math.min(0.95, p.weapon.crit + p.stats.critChance + (p.critBonus ?? 0));
  const crit = !!p.forceCrit || rng() < critChance;
  const weak = (p.weakMult ?? 1) > 1;
  let dmg = p.weapon.damage * roll(rng) * p.moveMult * p.stats.attack * (p.mult ?? 1);
  if (crit) dmg *= p.weapon.critMult + p.stats.critMult;
  dmg *= levelDeltaMult(p.stats.level, p.targetLevel);
  // Weak points bypass armour and get the weapon's weak-point bonus (Torbreaker, Glasseye...).
  if (weak) dmg *= (p.weakMult ?? 1) * p.weapon.weakMult;
  else dmg *= 1 - Math.max(0, Math.min(0.9, p.targetDefence ?? 0));
  const stagger = (p.moveStagger ?? 0.3) * p.weapon.stagger * p.stats.staggerMult * (crit ? 1.25 : 1) * (weak ? 1.5 : 1);
  return { amount: Math.max(1, Math.round(dmg)), crit, weak, stagger };
}

export interface EnemyHitParams {
  /** enemyStats().damage */
  damage: number;
  enemyLevel: number;
  /** Attack multiplier (heavy slam 1.0 is already in archetype; use for combo variants, 0.5 for chip). */
  mult?: number;
  playerLevel: number;
  /** stats.defence */
  playerDefence: number;
  /** Rare/elite crit chance (normals never crit). */
  critChance?: number;
  /** Stagger the hit applies to the player (moves the player into 'stagger' if >= 1). */
  stagger?: number;
}

export function rollEnemyHit(rng: Rng, p: EnemyHitParams): HitRoll {
  const crit = rng() < (p.critChance ?? 0);
  let dmg = p.damage * (p.mult ?? 1) * roll(rng);
  if (crit) dmg *= 1.5;
  dmg *= levelDeltaMult(p.enemyLevel, p.playerLevel);
  dmg *= 1 - defenceReduction(p.playerDefence, p.enemyLevel);
  return { amount: Math.max(1, Math.round(dmg)), crit, weak: false, stagger: p.stagger ?? 0.5 };
}

/** Damage for a fraction-of-max-hp attack (Uzur-Tor attacks are authored this way). */
export function rollPercentHit(rng: Rng, maxHp: number, frac: number, playerDefence: number, bossLevel: number): HitRoll {
  // Defence still helps a little against the mountain, but at most 15%.
  const dr = Math.min(0.15, defenceReduction(playerDefence, bossLevel) * 0.5);
  return { amount: Math.max(1, Math.round(maxHp * frac * roll(rng) * (1 - dr))), crit: false, weak: false, stagger: 1 };
}

/** Does accumulated stagger break poise? Returns the remaining meter value and whether it broke. */
export function applyStagger(meter: number, add: number, poise: number): { meter: number; broke: boolean } {
  const m = meter + add;
  if (m >= poise) return { meter: 0, broke: true };
  return { meter: m, broke: false };
}

/** Poise meters drain this fraction of poise per second when not being hit. */
export const POISE_DECAY = 0.35;

/** Bow damage multiplier for a draw fraction 0..1 (pass the moves.BOW numbers). */
export function bowChargeMult(drawFrac: number, minDmg: number, maxDmg: number): number {
  const t = Math.max(0, Math.min(1, drawFrac));
  return minDmg + (maxDmg - minDmg) * t * t;
}

/** Heavy-attack damage for a charge fraction 0..1. */
export function heavyChargeMult(chargeFrac: number, minDmg: number, maxDmg: number): number {
  const t = Math.max(0, Math.min(1, chargeFrac));
  return minDmg + (maxDmg - minDmg) * t;
}

/** Rifle range falloff. */
export function rangeFalloff(dist: number, range: number, falloffMin: number): number {
  if (dist <= range) return 1;
  return Math.max(falloffMin, 1 - ((dist - range) / range) * (1 - falloffMin));
}
