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
  /** Seconds in the current state. */
  readonly stateTime: number;
  readonly sprinting: boolean;
  /** True during dodge i-frames. */
  readonly invulnerable: boolean;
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
  shake(amount: number, duration?: number): void;
  /** Recoil kick in radians (pitch up, random yaw). Recovers automatically. */
  kick(pitch: number, yaw?: number): void;
  /** FOV punch (positive widens) that decays. */
  punch(fov: number): void;
  /** Aim-down-sights blend target 0..1. */
  setAds(on: boolean, zoomFov?: number): void;
}
