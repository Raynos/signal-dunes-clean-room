// Hand-authored world population: camps, packs, roosts and patrols across the zone. Levels ramp
// away from the Salt Road and Lastwater: L1-3 on the start road and round the oasis, mid levels
// in the Erg, the north road, Wormgrave and the Glass Flats, L10+ in Redwall, the Sleeper's
// Shadow and the far corners. Every point is validated by the spawner (and the headless tests):
// never inside a massif footprint, the town, the Sleeper, water or the storm wall.

import { ELITES } from '../world/cast';

export interface SpawnPointDef {
  id: string;
  /** Enemy id (base) or elite id. */
  enemy: string;
  /** How many. */
  n: number;
  x: number;
  z: number;
  /** Scatter radius. */
  r: number;
  lv: [number, number];
  /** Guaranteed rare variant for one member. */
  rare?: boolean;
  elite?: boolean;
  /** Respawn delay range (s). */
  respawn?: [number, number];
}

const P = (id: string, enemy: string, n: number, x: number, z: number, r: number, lo: number, hi: number, rare = false): SpawnPointDef =>
  ({ id, enemy, n, x, z, r, lv: [lo, hi], rare: rare || undefined });

export const SPAWN_POINTS: SpawnPointDef[] = [
  // --- The Salt Road and the south (start, L1-3) --------------------------------------------
  P('sk_start_a', 'skitter', 3, 46, 232, 5, 1, 1),
  P('sk_start_b', 'skitter', 2, -36, 203, 5, 1, 2),
  P('sk_road_1', 'skitter', 3, 38, 178, 6, 1, 2),
  P('jk_road_1', 'jackal', 1, -13, 162, 1, 2, 2),
  P('sk_road_2', 'skitter', 3, 44, 140, 6, 2, 3),
  P('jk_road_2', 'jackal', 3, -46, 124, 5, 2, 3),
  P('sk_road_3', 'skitter', 3, 34, 104, 6, 2, 3),
  P('ray_south', 'duneray', 1, -52, 186, 4, 3, 3),
  P('sk_south_e', 'skitter', 3, 58, 211, 6, 2, 3),
  P('jk_south_w', 'jackal', 3, -42, 230, 7, 2, 3),
  P('sk_south_far', 'skitter', 2, 75, 234, 5, 2, 3, true),
  P('jk_south_e', 'jackal', 2, 60, 172, 6, 3, 3),

  // --- Round Lastwater (L1-4) ----------------------------------------------------------------
  P('sk_oasis_s', 'skitter', 3, 30, 74, 6, 1, 2),
  P('jk_oasis_e', 'jackal', 2, 56, 42, 6, 2, 3),
  P('sk_oasis_w', 'skitter', 3, -64, 54, 6, 2, 3),
  P('jk_oasis_n', 'jackal', 2, -4, -62, 6, 3, 4),
  P('sk_oasis_ne', 'skitter', 2, 44, -24, 5, 2, 3),
  P('sk_oasis_nw', 'skitter', 3, -62, -30, 6, 2, 3),
  P('sk_east_rd', 'skitter', 3, 64, 64, 6, 3, 4),
  P('sk_dry_sister', 'skitter', 3, -90, 66, 6, 2, 3),
  P('ray_dry_run', 'duneray', 2, -92, 98, 6, 3, 4),

  // --- The Great Erg (L3-7) ------------------------------------------------------------------
  P('sk_erg_1', 'skitter', 3, -132, 58, 6, 3, 4),
  P('sk_erg_2', 'skitter', 4, -211, 186, 5, 3, 4, true),
  P('jk_erg_1', 'jackal', 3, -92, 148, 7, 3, 4),
  P('ray_razor', 'duneray', 2, -219, 84, 4, 4, 5),
  P('bur_erg_1', 'burrower', 1, -98, 176, 6, 4, 5),
  P('sk_erg_3', 'skitter', 3, -89, 210, 6, 3, 4),
  P('ray_erg_2', 'duneray', 2, -128, 210, 4, 4, 5),
  P('bur_erg_2', 'burrower', 1, -203, 155, 5, 5, 6),
  P('jk_erg_2', 'jackal', 3, -184, 75, 4, 4, 5),
  P('sk_erg_4', 'skitter', 3, -196, 234, 6, 4, 4),
  P('str_erg_sw', 'strider', 1, -228, 210, 6, 6, 7),
  P('bur_cradle', 'burrower', 2, -193, 51, 8, 5, 6, true),
  P('ray_erg_w', 'duneray', 2, -232, 72, 6, 5, 6),
  P('jk_erg_w', 'jackal', 3, -160, 14, 8, 4, 5),
  P('sk_bone_rd', 'skitter', 3, -108, 4, 6, 3, 4),
  P('ray_erg_3', 'duneray', 1, -62, 146, 4, 3, 4),
  P('bur_erg_3', 'burrower', 1, -81, 234, 6, 4, 5),
  P('sk_erg_5', 'skitter', 2, -230, 162, 5, 4, 4),
  P('jk_erg_3', 'jackal', 2, -69, 107, 6, 3, 3),
  P('bur_erg_4', 'burrower', 1, -217, 33, 5, 4, 5),
  P('jk_erg_4', 'jackal', 3, -175, 234, 7, 5, 6),
  P('ray_erg_4', 'duneray', 2, -119, 234, 6, 5, 6),

  // --- West gate / Bone Road (L5-7) ----------------------------------------------------------
  P('jk_west_gate', 'jackal', 3, -223, -25, 7, 5, 6),
  P('str_west', 'strider', 1, -196, -42, 6, 6, 7),

  // --- Wormgrave (L5-9) ----------------------------------------------------------------------
  P('jk_wg_1', 'jackal', 3, -122, -68, 7, 5, 6),
  P('bp_wg_1', 'bonepicker', 3, -132, -94, 7, 5, 6),
  P('kite_wg_1', 'kite', 2, -164, -100, 8, 6, 7),
  P('bp_hull', 'bonepicker', 2, -62, -128, 6, 5, 6),
  P('jk_wg_2', 'jackal', 3, -180, -117, 8, 5, 6),
  P('bp_rib', 'bonepicker', 3, -170, -132, 7, 7, 8),
  P('kite_skull', 'kite', 2, -200, -150, 8, 7, 8),
  P('str_wg', 'strider', 1, -112, -162, 6, 7, 8),
  P('jk_marrow', 'jackal', 4, -230, -184, 8, 6, 6),
  P('bp_wg_2', 'bonepicker', 3, -140, -216, 7, 8, 9),
  P('kite_roost', 'kite', 2, -64, -184, 8, 8, 9),
  P('bp_corner', 'bonepicker', 3, -228, -230, 7, 9, 9, true),
  P('str_wg_2', 'strider', 1, -176, -62, 6, 7, 7),
  P('jk_wg_4', 'jackal', 3, -88, -92, 7, 5, 6),
  P('bp_wg_3', 'bonepicker', 2, -100, -234, 6, 8, 9),
  P('kite_wg_2', 'kite', 2, -234, -99, 8, 7, 8),

  // --- North road and centre-north (L4-9) ----------------------------------------------------
  P('jk_n_1', 'jackal', 3, -44, -92, 7, 4, 5),
  P('ray_n_1', 'duneray', 2, 8, -112, 6, 5, 6),
  P('str_n', 'strider', 1, -8, -172, 6, 7, 8),
  P('kite_n', 'kite', 2, -34, -214, 8, 8, 9),
  P('ray_n_2', 'duneray', 2, 30, -150, 6, 6, 7),
  P('jk_n_2', 'jackal', 3, 18, -58, 7, 4, 5),
  P('jk_n_3', 'jackal', 3, 0, -234, 7, 6, 6),

  // --- Centre-east, Farseer, the Red Road approach (L5-10) ----------------------------------
  P('ray_c_1', 'duneray', 2, 88, -30, 6, 5, 6),
  P('str_c_1', 'strider', 1, 88, 44, 6, 6, 7),
  P('jk_c_1', 'jackal', 3, 72, -100, 7, 6, 6),
  // Graze above the Flats, clear of Jun and the road to the Sink.
  P('str_e1', 'strider', 1, 63, 170, 6, 7, 8),
  P('ray_e_1', 'duneray', 2, 112, 56, 6, 6, 7),
  P('rai_rd_1', 'raider', 2, 96, 16, 6, 9, 10),
  P('rdr_rd_1', 'rider', 1, 124, 10, 4, 9, 10),
  P('jk_c_2', 'jackal', 3, 30, -30, 7, 4, 5),

  // --- Redwall (L10-13) ----------------------------------------------------------------------
  P('rai_rw_1', 'raider', 3, 140, -14, 7, 10, 11),
  P('mk_rw_1', 'marksman', 1, 167, -23, 3, 10, 10),
  // (one sentry, not a pack: Captain Rusk at the gate is the fight here, and the story reaches him
  //  at level 8-9, so what stands within earshot of the gate is the low end of Redwall)
  P('rai_narrows', 'raider', 1, 176, 4, 4, 10, 10),
  P('mk_narrows', 'marksman', 1, 122, 36, 3, 12, 12),
  P('rdr_rw_2', 'rider', 2, 232, 4, 6, 12, 13),
  P('rai_pool', 'raider', 2, 220, -30, 6, 11, 12),
  P('mk_rw_3', 'marksman', 1, 176, -98, 3, 12, 13, true),
  P('rai_rw_4', 'raider', 2, 118, -86, 6, 11, 12),
  P('rdr_rw_3', 'rider', 1, 112, -18, 4, 10, 11),
  P('rai_kestrel', 'raider', 3, 194, 98, 7, 12, 13),
  P('mk_kestrel', 'marksman', 1, 232, 98, 3, 13, 13),
  // on the Hold itself, up the whip climb: the Banner's nest is not left empty
  P('rai_hold', 'raider', 3, 216, 58, 6, 12, 13),
  P('mk_hold', 'marksman', 2, 200, 38, 5, 13, 13),
  P('rai_gate', 'raider', 2, 206, -4, 4, 12, 13),
  P('rai_n_mesa', 'raider', 2, 234, -99, 6, 12, 13),

  // --- The Glass Flats (L6-11) ---------------------------------------------------------------
  P('ray_glass_w', 'duneray', 2, 86, 200, 6, 6, 7),
  P('gl_1', 'glassling', 3, 132, 110, 6, 8, 9),
  P('gl_2', 'glassling', 4, 152, 160, 7, 9, 10),
  P('golem_1', 'golem', 1, 182, 128, 4, 9, 10),
  P('gl_3', 'glassling', 3, 200, 182, 6, 10, 10),
  P('golem_2', 'golem', 1, 150, 216, 4, 10, 11),
  P('ray_glass', 'duneray', 2, 121, 234, 6, 7, 8),
  P('str_glass', 'strider', 1, 222, 140, 6, 10, 11),
  P('gl_corner', 'glassling', 3, 232, 232, 6, 10, 10, true),
  P('golem_3', 'golem', 1, 234, 197, 4, 11, 11),
  P('str_glass_2', 'strider', 1, 168, 184, 6, 9, 10),
  P('gl_4', 'glassling', 3, 110, 160, 6, 8, 9),
  P('ray_glass_2', 'duneray', 2, 187, 234, 6, 8, 8),

  // --- The Sleeper's Shadow and the NE (L9-15) -----------------------------------------------
  P('tor_listen', 'torspawn', 3, 72, -189, 6, 13, 13),
  P('tor_2', 'torspawn', 3, 95, -231, 6, 13, 14),
  P('tor_3', 'torspawn', 2, 204, -150, 6, 14, 14),
  P('kite_sl', 'kite', 2, 100, -124, 8, 9, 9),
  P('tor_corner', 'torspawn', 3, 226, -226, 6, 14, 15, true),
  P('tor_5', 'torspawn', 2, 156, -110, 6, 13, 13),
  P('tor_6', 'torspawn', 2, 178, -236, 6, 14, 15),
  P('kite_sl_2', 'kite', 2, 232, -122, 8, 9, 9),
  P('kite_ne', 'kite', 2, 60, -234, 8, 9, 9),
];

/** Elites as spawn points at their fixed positions (long respawn). */
export const ELITE_POINTS: SpawnPointDef[] = ELITES.map((e) => ({
  id: `elite:${e.id}`, enemy: e.id, n: 1, x: e.x, z: e.z, r: 0, lv: [e.level, e.level] as [number, number],
  elite: true, respawn: [600, 900] as [number, number],
}));
