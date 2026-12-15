// Cross-system contracts. Each interface here is implemented by exactly one module; everything
// else talks to it through `G` (see core/g.ts). Keep these stable: add, do not rename.
//
// CONVENTIONS (read once, obey everywhere)
//  - Units: metres, seconds, radians. y is up. x = east, z = south, so NORTH is -z.
//  - Yaw: rotation about +y. yaw = 0 faces -z (north). Forward vector for a yaw is
//    (-sin(yaw), 0, -cos(yaw)); right vector is (cos(yaw), 0, -sin(yaw)).
//    This matches a three.js Object3D whose model faces -z with `rotation.y = yaw`.
//  - Pitch: positive looks up.
//  - `pos` of any actor is the point between its feet, on the ground.
//  - No per-frame allocations in hot paths: reuse module-level temp vectors.

import type * as THREE from 'three';
import type { SurfaceKind } from '../world/height';

// ---------------------------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------------------------

/**
 * Logical actions. Devices map onto these:
 *  attack  LMB / touch Attack / RT          basic attack, or fire when a ranged weapon is drawn
 *  alt     RMB / touch Whip|Aim / LT        melee stance: whip (crack, grapple, pull). ranged: aim down sights
 *  jump    Space / touch Jump / A
 *  dash    Shift / touch Dash / B           press = dodge roll with i-frames; keep holding = sprint
 *  slide   Ctrl or C / touch Slide / R3|RB  hold to drop into a sand-surf slide
 *  interact F / touch prompt / X            talk, loot, mount, hook, use
 *  skill1  Q / touch / LB
 *  skill2  E / touch / RB
 *  skill3  R / touch / Y                    ultimate
 *  swap    Tab or wheel or 1/2 / touch / D-pad right   toggle melee stance <-> ranged stance (draw / holster)
 *  heal    H or 4 / touch / D-pad up        drink from the waterskin
 *  lock    T or MMB / touch / R3            toggle target lock
 *  map M, inventory I or B, quests J, pause Esc / touch menu buttons / Start, Select
 */
export type Action =
  | 'attack' | 'alt' | 'jump' | 'dash' | 'slide' | 'interact'
  | 'skill1' | 'skill2' | 'skill3' | 'swap' | 'heal' | 'lock'
  | 'map' | 'inventory' | 'quests' | 'pause';

export const ALL_ACTIONS: readonly Action[] = [
  'attack', 'alt', 'jump', 'dash', 'slide', 'interact', 'skill1', 'skill2', 'skill3', 'swap',
  'heal', 'lock', 'map', 'inventory', 'quests', 'pause',
];

export type InputDevice = 'touch' | 'kbm' | 'gamepad';

export interface InputApi {
  /** Device that produced the most recent input. Emits `input:device` on change. */
  readonly device: InputDevice;
  /** Movement intent, camera-relative: x = strafe right (+), y = forward (+). Length 0..1, analog. */
  readonly move: { x: number; y: number };
  /**
   * Look input accumulated since the last call, in radians, with sensitivity and acceleration
   * already applied. yaw > 0 turns LEFT, pitch > 0 looks UP. Resets the accumulator.
   */
  consumeLook(): { yaw: number; pitch: number };
  /** True while the action is held. */
  held(a: Action): boolean;
  /** True only on the frame the action went down. */
  pressed(a: Action): boolean;
  /** True only on the frame the action went up. */
  released(a: Action): boolean;
  /** Seconds the action has been held (0 if not held). */
  holdTime(a: Action): number;
  /** Consume a `pressed` so nothing else reacts to it this frame. */
  consume(a: Action): void;
  /** When false (a menu is open) gameplay actions and look/move read as idle; UI actions still fire. */
  setGameplayEnabled(on: boolean): void;
  readonly gameplayEnabled: boolean;
  /**
   * Multiplier applied to look sensitivity (camera sets this lower while aiming down sights or
   * when aim-assist friction is active). 1 = normal.
   */
  lookScale: number;
  /** Bind touch controls found under `root` (see data attributes in input.ts). Safe to call again after re-layout. */
  bindTouch(root: HTMLElement): void;
  /** Request pointer lock on desktop (call from a user gesture). */
  requestPointerLock(): void;
  readonly pointerLocked: boolean;
  /** Start of frame: poll gamepads, compute pressed/released edges. */
  update(dt: number): void;
  /** End of frame: clear edges. */
  endFrame(): void;
  /** Fire a virtual action (used by HUD buttons and by the automated playtest harness). */
  virtualPress(a: Action, down: boolean): void;
  /** Force movement/look (playtest harness). Pass null to release. */
  virtualMove(x: number | null, y?: number): void;
  virtualLook(yaw: number, pitch: number): void;
  settings: {
    mouseSensitivity: number;
    touchSensitivity: number;
    gamepadSensitivity: number;
    invertY: boolean;
    gyroAim: boolean;
  };
}

// ---------------------------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------------------------

export type MusicState =
  | 'none' | 'title' | 'explore' | 'town' | 'combat' | 'elite' | 'dungeon' | 'singer' | 'storm'
  | 'boss_wake' | 'boss' | 'boss_final' | 'victory';

export interface PlayOpts {
  /** World position for distance attenuation + stereo pan. Omit for a 2D/UI sound. */
  x?: number; y?: number; z?: number;
  /** Linear gain multiplier, default 1. */
  vol?: number;
  /** Playback pitch multiplier, default 1. A little random detune is always added. */
  pitch?: number;
  /** Seconds to wait before playing. */
  delay?: number;
}

export interface LoopHandle {
  set(vol: number, pitch?: number): void;
  setPos(x: number, y: number, z: number): void;
  stop(fade?: number): void;
}

export interface AudioApi {
  /** Must be called from a user gesture (iOS). Safe to call repeatedly. */
  unlock(): void;
  readonly unlocked: boolean;
  /** One-shot sound by id (ids are defined by audio/sfx.ts; unknown ids are ignored with a warning once). */
  play(id: string, opts?: PlayOpts): void;
  /** Start (or fetch, by key) a looping sound. */
  loop(id: string, key: string, opts?: PlayOpts): LoopHandle;
  setListener(x: number, y: number, z: number, yaw: number): void;
  setMusic(state: MusicState, fade?: number): void;
  readonly music: MusicState;
  /** Ambience layers, each 0..1. Partial updates allowed. */
  setAmbience(a: Partial<{ wind: number; storm: number; town: number; cave: number; water: number; night: number; heat: number }>): void;
  volumes: { master: number; music: number; sfx: number };
  applyVolumes(): void;
  setMono?(on: boolean): void;
  update(dt: number): void;
}

// ---------------------------------------------------------------------------------------------
// Player motor (movement + physics; no visuals, no combat rules)
// ---------------------------------------------------------------------------------------------

export type MoveState =
  | 'ground' | 'air' | 'slide' | 'dodge' | 'grapple' | 'external' | 'stagger' | 'dead';

export interface PlayerMotorApi {
  /** Feet position. Authoritative. */
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  /** Facing yaw of the body. */
  yaw: number;
  readonly state: MoveState;
  readonly grounded: boolean;
  /** Ground normal under the feet (up when airborne). */
  readonly groundNormal: THREE.Vector3;
  readonly surface: SurfaceKind;
  /** Horizontal speed, m/s. */
  readonly speed: number;
  /** Seconds since last grounded. */
  readonly airTime: number;
  /** Active grip, retained during the arc of a successful release. */
  readonly lashDestination: Readonly<THREE.Vector3> | null;
  /** Seconds in the current state. */
  readonly stateTime: number;
  readonly sprinting: boolean;
  /** True during dodge i-frames. */
  readonly invulnerable: boolean;
  /** The feet are supported by a live sand wake. */
  readonly ridingWake?: boolean;
  /** The caught crest can still add lift to the next jump. */
  readonly canHopWake?: boolean;
  /** World-space desired move direction this frame (x,z), length 0..1. */
  readonly intent: { x: number; z: number };
  /** Lean/turn rate (rad/s) while sliding, for the visuals. */
  readonly carve: number;
  /** Movement speed multiplier set by combat (e.g. 0.3 while swinging, 0.55 while aiming). */
  moveScale: number;
  /** When true the body turns to face `aimYaw` instead of the move direction (first person, lock-on, aiming). */
  strafe: boolean;
  aimYaw: number;
  /** Jump height / gravity / speeds are tunable live. */
  tuning: Record<string, number>;

  update(dt: number, camYaw: number): void;
  teleport(x: number, y: number, z: number, yaw?: number): void;
  /** Add velocity (knockback, launch pads, boss shockwaves). */
  impulse(x: number, y: number, z: number): void;
  /** Short committed move along a yaw (attack lunges, recoil). Does not change state. */
  lunge(yaw: number, distance: number, duration: number): void;
  /** Stagger: brief loss of control with knockback. */
  stagger(dirX: number, dirZ: number, force: number, duration: number): void;
  /**
   * Whip grapple: pull the body toward `target` along an arc, then pop up `popUp` metres above it
   * with the remaining speed. Returns false if a pull is not possible right now.
   */
  startGrapple(target: THREE.Vector3, opts?: { speed?: number; popUp?: number }): boolean;
  cancelGrapple(): void;
  /**
   * External control (mounts, cutscenes, the Singer). While on, the motor does not integrate;
   * the owner writes `pos`/`yaw` directly and the motor keeps its collider in sync.
   */
  setExternal(on: boolean): void;
  setDead(dead: boolean): void;
}

// ---------------------------------------------------------------------------------------------
// Camera rig (implemented by entities/cameraRig.ts)
// ---------------------------------------------------------------------------------------------

export type CameraMode = 'third' | 'first' | 'mount' | 'cinematic';

export interface CameraRigApi {
  readonly mode: CameraMode;
  /** View yaw / pitch (where the player is looking). */
  yaw: number;
  pitch: number;
  /** 0 = fully third person, 1 = fully first person (animated blend). */
  readonly fpBlend: number;
  /** World-space aim ray from the reticle. */
  readonly aimOrigin: THREE.Vector3;
  readonly aimDir: THREE.Vector3;
  setMode(mode: CameraMode): void;
  snap?(yaw: number, pitch?: number): void;
  shake(amount: number, duration?: number): void;
  /** Recoil kick in radians (pitch up, random yaw). Recovers automatically. */
  kick(pitch: number, yaw?: number): void;
  /** FOV punch (positive widens) that decays. */
  punch(fov: number): void;
  /** Aim-down-sights blend target 0..1. */
  setAds(on: boolean, zoomFov?: number): void;
}

// ---------------------------------------------------------------------------------------------
// Visual contracts. Gameplay systems own state and rules; the render side owns every mesh,
// material and particle. Gameplay never builds geometry: it asks `G.visuals` for a body and
// then only writes that body's `pose`, and it asks for effects by emitting `fx:*` events.
// ---------------------------------------------------------------------------------------------

/**
 * Action vocabulary shared by every creature body. A body ignores names it cannot perform and
 * falls back to the nearest thing it has. `actionT` runs 0..1 over the whole action.
 *
 *   idle, alert (noticed the player), taunt
 *   windup  (telegraph: hold, readable from range)      attack / attack2 / attack3 (strikes)
 *   charge  (running attack loop)   leap (pounce arc)   slam (heavy ground hit)
 *   shoot   (ranged release)        aim (holding a ranged aim)   cast (channel)   block
 *   burrow (going under) / emerge (bursting out)        swoop (flyer dive) / hover
 *   hit (light flinch) / stagger (heavy, poise broken) / down (knocked over) / getup
 *   die
 */
export type CreatureAction =
  | 'idle' | 'alert' | 'taunt' | 'windup' | 'attack' | 'attack2' | 'attack3' | 'charge' | 'leap'
  | 'slam' | 'shoot' | 'aim' | 'cast' | 'block' | 'burrow' | 'emerge' | 'swoop' | 'hover' | 'hit'
  | 'stagger' | 'down' | 'getup' | 'die' | 'sit' | 'talk' | 'work' | 'ride';

/** What a creature's body should be doing this frame. Gameplay writes it; the visual reads it. */
export interface CreaturePose {
  /** Horizontal speed, m/s. Drives the locomotion cycle and its rate. */
  speed: number;
  /** Angular speed of a planted turn, in radians per second. */
  turn?: number;
  /** Local strafe: -1 moving left of facing .. +1 right (humanoids side-stepping). */
  strafe: number;
  action: CreatureAction;
  /** 0..1 through `action`. Hold at 1 to hold the end pose. */
  actionT: number;
  /** 0 = on the surface, 1 = fully under the sand. */
  buried: number;
  /** Metres above the ground for flyers (the root stays at ground level; the body lifts). */
  altitude: number;
  /** Body roll / pitch in radians (flyers banking, chargers leaning, things on slopes). */
  bank: number;
  pitch: number;
  /** Where the head / weapon points relative to body yaw (radians), for aiming and look-at. */
  aimYaw: number;
  aimPitch: number;
  /** 0..1 white-hot hit flash. Gameplay sets it to 1 on a hit; the visual decays it. */
  flash: number;
  /** 0..1 danger glow while winding up an attack. */
  telegraph: number;
  /** Seconds since death began, or -1 while alive. The visual plays the death and fades itself. */
  dead: number;
  /** 0..1: how lit / awake / enraged (elite auras, boss phases, the Cantor's glow). */
  power: number;
  /** Rider visibility for mounted enemies (false once pulled off). */
  mounted: boolean;
  /** Rusk's last braced shoulder and arm load as he leaves the saddle. */
  unseat?: { lean:number; pressure:number };
  /** A committed miss that forces the captain to recover his balance. */
  overreach?: boolean;
  /** Metres in the untilted root frame. Gait is shared with audio and impressions in the ground. */
  steps?: {
    phase:number;
    run:number;
    pads:readonly {x:number; y:number; z:number; pitch:number; roll:number; yaw:number; lift:number}[];
  };
  /** Signed flick toward a sound under the sand, positive to the rider’s right. */
  listening?: number;
  /** Clearance through the Skull, committed wings and live downstroke. */
  flight?: { fold:number; reach:number; poised:number };
  /** Weight taken onto the forelegs at the start of a stop. */
  brake?: number;
  /** Authoritative action variant and local side chosen by the encounter. */
  beat?: string;
  side?: number;
  /** Permanently lost plates as a bit mask, and the instantaneous opening of a joint. */
  broken?: number;
  opening?: number;
  /** Number of raised voices and returned notes at the Listeners. */
  called?: number;
  replied?: number;
  /** Current job and timed gesture, separate from movement and look-at. */
  task?: string;
  gesture?: string;
  progress?: number;
  taskTime?: number;
}

export interface CreatureVisual {
  /** Gameplay sets `root.position` (feet) and `root.rotation.y` (yaw) every frame. */
  readonly root: THREE.Object3D;
  readonly pose: CreaturePose;
  /** Approximate body size for cameras, nameplates and hit volumes. */
  readonly radius: number;
  readonly height: number;
  update(dt: number): void;
  /**
   * World position of a named point: 'center', 'head', 'weak', 'muzzle', 'hand_r', 'hand_l',
   * 'saddle', 'back'. Returns false (and writes `center`) if the body has no such point.
   */
  point(name: string, out: THREE.Vector3): boolean;
  dispose(): void;
}

export interface WalkerAppearance {
  color: number;
  trim: number;
  head: 'wrap' | 'hood' | 'turban';
  garment: 'shawl' | 'sash' | 'apron' | 'jacket';
  gear: 'pole' | 'patch' | 'jug' | 'snuffer' | 'spear' | 'reel' | 'waterskin' | 'slate' | 'visor' |
    'spade' | 'rubbing' | 'basket' | 'lever' | 'cup' | 'reeds' | 'trace' | 'shears' | 'pouch' | 'hammer' | 'brush' | 'banner_strip';
  veil?: boolean;
  carrySide?: 'left' | 'right';
}

export interface VisualFactory {
  /** `enemyId` is an id from world/cast.ts ENEMIES / ELITES / BOSSES. */
  enemy(enemyId: string, opts?: { rare?: boolean; elite?: boolean; scale?: number }): CreatureVisual;
  /** `npcId` from cast.ts NPCS; raiders, drovers and caravan guards use `kind` instead. */
  npc(npcId: string): CreatureVisual;
  humanoid(kind: 'raider' | 'drover' | 'guard' | 'pilgrim' | 'villager', seed: number, appearance?: WalkerAppearance): CreatureVisual;
  camel(opts?: { seed?: number; saddled?: boolean; packs?: boolean; armoured?: boolean; captain?: boolean }): CreatureVisual;
}

/** One vertebra of the great Singer, written by the mount system and skinned by the renderer. */
export interface SingerSegment {
  pos: THREE.Vector3;
  /** Unit tangent pointing toward the head. */
  dir: THREE.Vector3;
  /** Body radius at this vertebra, metres. */
  radius: number;
}

/** The player's fighting state, read by the animator, camera and HUD. Implemented by combat/. */
export interface CombatApi {
  /** What is in hand. Ranged in hand means first person. */
  readonly stance: 'none' | 'melee' | 'whip' | 'ranged';
  /** Weapon class in hand ('scimitar', 'spear', 'daggers', 'maul', 'whip', 'bow', 'rifle', 'repeater') or null. */
  readonly weaponClass: string | null;
  /** Current action for the animator; null means plain locomotion. `anim` is the clip name from rpg/moves.ts. */
  readonly action: { id: string; anim: string; t: number; dur: number; phase: 'windup' | 'active' | 'recovery' } | null;
  /** Aim-down-sights amount 0..1 (ranged). */
  readonly ads: number;
  /** Bow draw / charged shot 0..1. */
  readonly charge: number;
  readonly perfectDraw?: boolean;
  readonly catchReady?: boolean;
  /** Hard lock-on target, if any. */
  readonly lockTarget: import('../entities/actor').Actor | null;
  /** What the next attack will go for (lock target or best soft target). */
  readonly softTarget: import('../entities/actor').Actor | null;
  readonly inCombat: boolean;
  /** Immune during a weapon skill's protected frames. */
  readonly iframes?: boolean;
  /** A selected traversal grip owns Lash through the cast. */
  readonly aimedAtGrip?: boolean;
  /** Shots left before a reload (repeaters / rifles), or -1 when the weapon has no magazine. */
  readonly ammo: number;
  readonly reloading: number;
  /** The whip while it is out: where the tip is and what it has hold of. */
  readonly whip: { active: boolean; phase: 'throw' | 'latched' | 'recover'; tip: THREE.Vector3; t: number };
  update(dt: number): void;
}
