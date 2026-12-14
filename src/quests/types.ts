// Quest / dialogue data model. Content is pure data: objectives are declarative and auto-tracked
// from the event bus, so content files never contain code and the headless test can synthesise
// the events that satisfy any objective.

import type { GameEvents } from '../core/events';
import type { MusicState } from '../core/contracts';
import type { EnemyArchetype } from '../world/cast';
import type { BiomeId } from '../world/zone';

export type QuestKind = 'main' | 'side' | 'bounty' | 'happening';
export type ChoiceTag = 'quest' | 'shop' | 'leave' | 'bounty';
export type MountKind = 'camel' | 'singer' | 'boss';
export type QuestStatus = 'none' | 'active' | 'done' | 'failed';

/** Where a world builder should put a pickup. */
export type Place = 'ground' | 'mesa_top' | 'ridge_crest' | 'pool' | 'ruin' | 'high' | 'underground';

/** A point on the map. `y` is only given where the terrain height is wrong (underground, roofs). */
export interface Spot {
  x: number;
  z: number;
  r?: number;
  y?: number;
}

export type Area =
  | { x: number; z: number; r: number; minY?: number; maxY?: number }
  | { poi: string; r?: number }
  | { biome: BiomeId }
  | { box: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } };

/**
 * Declarative matcher for one payload field (dotted paths allowed, e.g. 'target.name').
 * A plain value means equality. Kept data-only so the test can build a matching payload.
 */
export type FieldMatch =
  | string | number | boolean
  | { gte?: number; lte?: number; prefix?: string; oneOf?: (string | number)[] };

export interface EventMatch {
  event: keyof GameEvents;
  match?: Record<string, FieldMatch>;
}

export type ItemGrant = string | [string, number];

export interface Rewards {
  xp?: number;
  gold?: number;
  items?: ItemGrant[];
  flags?: Record<string, number | boolean | string>;
  text?: string;
}

// ---------------------------------------------------------------------------------------------
// Conditions (dialogue branches, quest prerequisites, greetings)
// ---------------------------------------------------------------------------------------------

/** All present fields must hold. */
export interface Cond {
  done?: string | string[];
  notDone?: string | string[];
  active?: string | string[];
  notActive?: string | string[];
  /** Quest is active and its current step index is >= that of the named step id. */
  atStep?: { quest: string; step: string };
  /** Quest is active and its current step index is < that of the named step id. */
  beforeStep?: { quest: string; step: string };
  flag?: string | string[];
  noFlag?: string | string[];
  flagIs?: Record<string, number | boolean | string>;
  flagMin?: Record<string, number>;
  level?: number;
  maxLevel?: number;
  item?: string;
  noItem?: string;
  any?: Cond[];
  not?: Cond;
}

// ---------------------------------------------------------------------------------------------
// Actions (step onStart/onComplete, dialogue effects)
// ---------------------------------------------------------------------------------------------

export interface SpawnAction {
  do: 'spawn';
  enemy: string;
  count: number;
  x: number;
  z: number;
  r: number;
  /** Height hint for spawns that are not on the terrain surface (the Undercroft). */
  y?: number;
  level?: number;
  tag: string;
  aggro?: boolean;
  rank?: 'normal' | 'rare' | 'elite';
  /** Defer until the player is within this many metres of (x,z). */
  near?: number;
}

export type Action =
  | { do: 'flag'; flag: string; value?: number | boolean | string }
  | { do: 'inc'; flag: string; n?: number }
  | { do: 'cue'; id: string; arg?: string }
  | { do: 'give'; item: string; count?: number; once?: boolean }
  | { do: 'take'; item: string; count?: number }
  | { do: 'xp'; amount: number }
  | { do: 'gold'; amount: number }
  | SpawnAction
  | { do: 'despawn'; tag: string }
  | { do: 'banner'; title: string; sub?: string; kind?: 'area' | 'quest' | 'level' | 'boss' | 'discover' }
  | { do: 'toast'; text: string; kind?: 'info' | 'warn' | 'loot' | 'quest' | 'xp' }
  /** Sets flag `unlock:<id>` = true (shops, mounts and abilities read these). */
  | { do: 'unlock'; id: string; text?: string }
  | { do: 'weather'; kind: 'clear' | 'wind' | 'storm' | 'lightning'; intensity: number }
  | { do: 'mood'; mood: string }
  | { do: 'music'; state: MusicState }
  | { do: 'start'; quest: string }
  | { do: 'shop'; shop: string }
  | { do: 'ui'; panel: 'inventory' | 'map' | 'quests' | 'shop' | 'dialog' | 'pause' | 'bounties' | 'character' }
  /** Lights a Signal Spire: flag `spire_lit:<id>`, 'world:spire', cue 'spire_ignite:<id>', counter `voices_lit`. */
  | { do: 'spire'; id: string };

// ---------------------------------------------------------------------------------------------
// Dialogue scripts
// ---------------------------------------------------------------------------------------------

/**
 * One dialogue node: 1–4 lines, each <= 140 characters. A bare string/array is spoken by the NPC
 * whose conversation it is; `s` names another speaker ('you' for the player, or an npc id).
 * Dynamic lines are resolved once when the conversation opens.
 */
export type Page = string | string[] | { s: string; t: string | string[] | (() => string); gesture?: string };

export interface ScriptChoice {
  text: string;
  tag?: ChoiceTag;
  when?: Cond;
  pages?: Page[];
  effects?: Action[];
  /** Choosing this closes the script WITHOUT completing it (talk objective stays open). */
  abort?: boolean;
  /** A question can reveal more and return to the decision. */
  returnToChoices?: boolean;
}

export interface Script {
  pages: Page[];
  /** Shown on the last page. Without choices, the last page just ends the script. */
  choices?: ScriptChoice[];
  /** Run when the script completes. */
  effects?: Action[];
}

export interface QuestOffer {
  pages: Page[];
  accept?: string;
  decline?: string;
  /** Lines after accepting. */
  after?: Page[];
}

// ---------------------------------------------------------------------------------------------
// Objectives
// ---------------------------------------------------------------------------------------------

export interface ObjBase {
  text: string;
  optional?: boolean;
  /** Counts toward completion but never shown. */
  hidden?: boolean;
  /** Waypoint override for compass/map. */
  marker?: Spot | { poi: string } | { npc: string };
  /** Granted the moment this objective completes (use for optional objectives). */
  bonus?: Rewards;
}

export interface KillObj extends ObjBase {
  type: 'kill';
  /** Enemy id, rare id, elite id, boss id, or a list. Base ids also match their rares. Omit = any. */
  target?: string | string[];
  archetype?: EnemyArchetype;
  /** Only actors spawned with this tag. */
  tag?: string;
  rank?: 'normal' | 'rare' | 'elite' | 'boss';
  count: number;
  area?: Area;
}
export interface CollectObj extends ObjBase { type: 'collect'; item: string; count: number }
export interface TalkObj extends ObjBase {
  type: 'talk';
  npc: string;
  say: Script;
  /** Choice text in the NPC's menu (side quests). Main-quest talks open directly. */
  prompt?: string;
  /** Lines the NPC says if you talk before the rest of the step is done. */
  waiting?: Page[];
  /** Open straight into this script when the NPC is greeted. Default: true for main quests. */
  direct?: boolean;
}
export interface InteractObj extends ObjBase {
  type: 'interact';
  /** Interact id; a trailing '*' matches any id with that prefix (distinct ids are counted). */
  id: string;
  count?: number;
  at?: Spot;
}
export interface ReachObj extends ObjBase {
  type: 'reach';
  at: Spot | { poi: string; r?: number };
  minY?: number;
  maxY?: number;
  /** Player motor state must be one of these (e.g. ['air'] for "launch through the arch"). */
  state?: string[];
  mounted?: MountKind;
  /** Inverted: done when the player is FARTHER than r from the spot (get clear). */
  away?: boolean;
}
export interface DiscoverObj extends ObjBase { type: 'discover'; poi: string; minY?: number }
export interface FlagObj extends ObjBase {
  type: 'flag';
  flag: string;
  /** Exact value required; omit = any truthy value. */
  value?: number | boolean | string;
  /** Numeric flag must be >= min (tracker shows have/need). */
  min?: number;
}
export interface DefendWave {
  at: number;
  enemy: string;
  count: number;
  r?: number;
  rank?: 'normal' | 'rare' | 'elite';
  origin?: Pick<Spot, 'x' | 'z' | 'y'>;
  tag?: string;
  cue?: string;
}
export interface DefendObj extends ObjBase {
  type: 'defend';
  seconds: number;
  at: Spot & { r: number };
  /** Seconds the player may spend outside the circle before the step fails. Default 6. */
  grace?: number;
  waves?: DefendWave[];
  /** Spawn height hint for waves. */
  y?: number;
}
export interface RideObj extends ObjBase {
  type: 'ride';
  mount: MountKind | 'any';
  /** Optional start circle for a mount objective. */
  at?: Spot;
  /** Waypoints to pass in order while mounted. None = just mount up. */
  via?: Spot[];
}
export interface EventObj extends ObjBase { type: 'event'; on: EventMatch; count?: number }
export interface WaitObj extends ObjBase { type: 'wait'; seconds: number }

export type Objective =
  | KillObj | CollectObj | TalkObj | InteractObj | ReachObj | DiscoverObj | FlagObj | DefendObj
  | RideObj | EventObj | WaitObj;

export interface QuestDrop {
  /** Enemy ids / rare ids / elite ids / archetypes that can drop it. */
  from: string[];
  item: string;
  chance: number;
  /** Stop dropping once the player holds this many. */
  max: number;
  area?: Area;
}

export interface Step {
  id: string;
  title: string;
  /** Journal text for this step: one or two short sentences. */
  journal: string;
  objectives: Objective[];
  /** 'all' (default): every required objective. 'any': the first required objective done. */
  mode?: 'all' | 'any';
  /** Objectives must be completed in listed order; an out-of-order interact resets the step. */
  ordered?: boolean;
  wrongCue?: string;
  /** Seconds; when exceeded the step fails. */
  timeLimit?: number;
  /** Wait until the first movement before starting the time limit. */
  timeStartsMoving?: boolean;
  /** 'restart' (default for main/side) re-runs the step; 'fail' fails the quest. */
  onFail?: 'restart' | 'fail';
  /** Player death fails the step (defend steps always do). */
  failOnDeath?: boolean;
  failOn?: EventMatch[];
  /** Jump straight to another step when an event arrives (boss phases arriving early, defeat). */
  jumps?: (EventMatch & { to: string })[];
  onStart?: Action[];
  onComplete?: Action[];
  drops?: QuestDrop[];
  /** Scripted moment: happenings stay away. */
  setPiece?: boolean;
  /** Override the automatic step XP (main quests only). */
  xp?: number;
}

export interface QuestDef {
  id: string;
  kind: QuestKind;
  title: string;
  summary: string;
  level: number;
  chapter?: number;
  /** Region label for the journal. */
  region?: BiomeId | 'road' | 'zone';
  giver?: string;
  offer?: QuestOffer;
  requires?: Cond;
  /** Start by itself as soon as `requires` holds (main quest chapter 1). */
  autoStart?: boolean;
  /** "Found" quests: start when this event arrives (and `requires` holds). */
  startOn?: EventMatch;
  steps: Step[];
  /** Quest-wide optional objectives, tracked across every step. */
  extras?: Objective[];
  rewards?: Rewards;
  /** A repeat can pay a different reward after the first hand-in. */
  repeatRewards?: Rewards;
  /** Quest started automatically on completion. */
  next?: string;
  repeatable?: boolean;
  /** Not saved (happenings are transient). */
  transient?: boolean;
}

// ---------------------------------------------------------------------------------------------
// NPC dialogue content
// ---------------------------------------------------------------------------------------------

export interface Topic {
  id: string;
  text: string;
  tag?: ChoiceTag;
  when?: Cond;
  pages?: Page[];
  effects?: Action[];
  /** Close the dialog after this topic (shops). */
  close?: boolean;
  /** Follow-up questions offered at the end of `pages`. */
  more?: Topic[];
}

export interface NpcScript {
  npc: string;
  /** First matching variant wins: author the most advanced story state first. */
  greet: { when?: Cond; say: string | string[]; gesture?: string }[];
  /** Hub line when you return to the menu after a topic. */
  again?: string;
  topics?: Topic[];
  barks: { when?: Cond; lines: string[] }[];
}

// ---------------------------------------------------------------------------------------------
// Collectibles
// ---------------------------------------------------------------------------------------------

export type CollectKind = 'shard' | 'tablet' | 'vista' | 'cache';

export interface CollectibleDef {
  id: string;
  kind: CollectKind;
  name: string;
  x: number;
  z: number;
  /** Height hint, only where the terrain surface is not where it sits. */
  y?: number;
  place: Place;
  biome: BiomeId;
  /** Where/why, for the world builder and the map tooltip. */
  hint: string;
  /** Caches: 1–3. */
  tier?: 1 | 2 | 3;
  /** Tablets: index into lore TABLETS. Vistas: the POI id if there is one. */
  ref?: string;
  /** Vistas: must stand at least this high to count. */
  minY?: number;
  /** Vistas on landmark meshes: must stand this far above the terrain surface. */
  minAbove?: number;
}

export interface CollectMilestone {
  kind: CollectKind;
  count: number;
  rewards: Rewards;
  title: string;
}
