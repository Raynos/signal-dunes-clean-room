// Registry of non-humanoid bodies by enemy id.
import type { CreatureVisual } from '../../core/contracts';
import { Clatter } from './clatter';
import { Conductor } from './conductor';
import { makeJackal, makeStrider } from './jackalStrider';
import { makeBrute, makeCrawler, makeEcho, makeFinback, makeFlyer } from './critters';

export interface BeastOpts { rare?: boolean; elite?: boolean; scale?: number; seed?: number }
type Make = (o: BeastOpts) => CreatureVisual;

/** base id -> maker. Rare ids ("jackal_pale") and elite ids resolve through `alias`. */
const base: Record<string, Make> = {
  jackal: makeJackal,
  cantor: (o) => new Conductor(o.scale),
  old_clatter: (o) => new Clatter(o.scale, o.seed),
  strider: makeStrider,
  skitter: (o) => makeCrawler('skitter', o),
  glassling: (o) => makeCrawler('glassling', o),
  torspawn: (o) => makeCrawler('torspawn', o),
  duneray: (o) => makeFlyer('duneray', o),
  kite: (o) => makeFlyer('kite', o),
  burrower: makeFinback,
  golem: (o) => makeBrute('golem', o),
  warden: (o) => makeBrute('warden', o),
  echo: makeEcho,
};

/** rare / elite id -> [base id, opts]. */
const alias: Record<string, [string, BeastOpts]> = {
  jackal_pale: ['jackal', { rare: true }],
  marrowjaw: ['jackal', { elite: true }],
  strider_ironhorn: ['strider', { rare: true }],
  old_longhorn: ['strider', { elite: true }],
  skitter_gilded: ['skitter', { rare: true }],
  glassling_prism: ['glassling', { rare: true }],
  torspawn_heart: ['torspawn', { rare: true }], heartstone: ['torspawn', { elite: true }],
  duneray_sunback: ['duneray', { rare: true }],
  kite_storm: ['kite', { rare: true }], mother_carrion: ['kite', { elite: true }],
  burrower_gilt: ['burrower', { rare: true }], greyfin: ['burrower', { elite: true }],
  golem_stormheart: ['golem', { rare: true }], prism_tyrant: ['golem', { elite: true }],
  warden_gilded: ['warden', { rare: true }],
  echo_discord: ['echo', { rare: true }],
};

/** Ids beyond jackal/strider that have real bodies (for the look-dev line-up). */
export const BEAST_IDS: string[] = ['skitter', 'glassling', 'torspawn', 'duneray', 'kite', 'burrower', 'golem', 'warden', 'echo'];

export function registerBeast(id: string, make: Make, aliases: Record<string, BeastOpts> = {}) {
  base[id] = make;
  BEAST_IDS.push(id);
  for (const k of Object.keys(aliases)) alias[k] = [id, aliases[k]];
}

export function makeBeast(id: string, opts: BeastOpts = {}): CreatureVisual | null {
  const a = alias[id];
  const b = a ? a[0] : id;
  const make = base[b];
  if (!make) return null;
  return make(a ? { ...a[1], ...opts } : opts);
}
