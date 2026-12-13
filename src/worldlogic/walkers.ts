import * as THREE from 'three';
import { G } from '../core/g';
import type { CreatureAction, CreaturePose, CreatureVisual, WalkerAppearance } from '../core/contracts';
import { angleDelta, clamp, damp, dampAngle } from '../core/math';
import { Actor, type HitInfo, type HitResult } from '../entities/actor';
import { findOpenGround, onTerrain } from '../core/openGround';
import { groundY } from './util';
import type { RoutePoint, Routes } from './routes';

type Point = { x: number; z: number };
export type JobPose = CreaturePose & { task?: string; gesture?: string; progress?: number };

export function standNear(x: number, z: number, radius = 4): THREE.Vector3 {
  const y = groundY(x, z);
  const ground = G.physics ? findOpenGround(x, y, z, radius, 0, onTerrain) : null;
  return ground ? new THREE.Vector3(ground.x, ground.y, ground.z) : new THREE.Vector3(x, y, z);
}

export class Footpath {
  private points: readonly RoutePoint[] = [];
  private at = 0;
  private speed = 0;
  get moving(): boolean { return this.at < this.points.length; }
  get pace(): number { return this.speed; }

  start(actor: Actor, destination: Point, routes: Routes): boolean {
    this.points = routes.walk(actor.pos, destination);
    this.at = 0;
    return this.moving;
  }

  stop(): void { this.at = this.points.length; }

  walk(actor: Actor, dt: number, speed: number): number {
    if (!this.moving) {
      this.speed = damp(this.speed, 0, 9, dt);
      return 0;
    }
    let next = this.points[this.at];
    let dx = next.x - actor.pos.x;
    let dz = next.z - actor.pos.z;
    let d = Math.hypot(dx, dz);
    if (d < 0.16) {
      this.at++;
      if (!this.moving) { this.speed = 0; return 0; }
      next = this.points[this.at];
      dx = next.x - actor.pos.x;
      dz = next.z - actor.pos.z;
      d = Math.hypot(dx, dz);
    }
    const yaw = Math.atan2(-dx, -dz);
    actor.yaw = dampAngle(actor.yaw, yaw, 8, dt);
    const nearTarget = this.at === this.points.length - 1 ? Math.max(0.45, d * 2.6) : speed;
    this.speed = damp(this.speed, Math.min(speed, nearTarget), 7, dt);
    const advance = Math.min(d, this.speed * dt);
    const x = actor.pos.x + dx * advance / Math.max(d, 1e-6);
    const z = actor.pos.z + dz * advance / Math.max(d, 1e-6);
    actor.pos.set(x, groundY(x, z), z);
    return advance;
  }
}

export interface WalkerDef {
  id: string;
  name: string;
  role: string;
  kind: 'drover' | 'guard' | 'pilgrim' | 'villager';
  seed: number;
  color: number;
  kit: string;
  pace: number;
  wardrobe: Omit<WalkerAppearance, 'color'>;
  start: Point;
}

/** Untargetable by everyone. Simulated help never deals real damage or occupies a physics lane. */
export class Walker extends Actor {
  readonly kind = 'worker';
  readonly body: CreatureVisual | null;
  readonly path = new Footpath();
  task = 'walking';
  gesture = '';
  stance: CreatureAction = 'idle';
  progress = 0;
  speed = 2;
  companion = false;
  facing: Point | null = null;
  distance = 0;
  private t = 0;
  private lastGesture = '';

  constructor(readonly def: WalkerDef) {
    super();
    this.name = def.name;
    this.faction = 'friendly';
    this.targetable = false;
    this.radius = 0;
    this.body = G.visuals?.humanoid(def.kind, def.seed, { ...def.wardrobe, color: def.color }) ?? null;
    if (this.body) {
      this.height = this.body.height;
      this.root.add(this.body.root);
    }
    this.reset();
    G.actors?.add(this);
  }

  reset(at?: THREE.Vector3): void {
    this.pos.copy(at ?? standNear(this.def.start.x, this.def.start.z));
    this.path.stop();
    this.root.position.copy(this.pos);
    this.distance = 0;
    this.speed = this.def.pace;
    this.task = 'walking';
    this.gesture = '';
    this.progress = 0;
    this.facing = null;
  }

  update(dt: number): void {
    this.distance += this.path.walk(this, dt, this.speed);
    const pose = this.body?.pose as JobPose | undefined;
    if (this.lastGesture !== this.gesture) { this.t = 0; this.lastGesture = this.gesture; }
    this.t += dt;
    const facing = !this.path.moving ? this.facing : null;
    const look = facing ? Math.atan2(this.pos.x - facing.x, this.pos.z - facing.z) : this.yaw;
    this.yaw = dampAngle(this.yaw, look, 9, dt);
    if (pose) {
      pose.speed = this.path.pace;
      pose.task = this.task;
      pose.gesture = this.gesture;
      pose.progress = this.progress;
      pose.taskTime = this.t;
      pose.aimYaw = clamp(angleDelta(this.yaw, look), -.8, .8);
      pose.action = this.path.moving ? 'idle' : this.stance;
      pose.actionT = this.progress || (this.t % 4) / 4;
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    const p = G.motor?.pos;
    const d = p ? (p.x - this.pos.x) ** 2 + (p.y - this.pos.y) ** 2 + (p.z - this.pos.z) ** 2 : 0;
    this.root.visible = d < 185 ** 2;
    if (this.root.visible) this.body?.update(dt);
  }

  protected override resolveDamage(_hit: HitInfo): HitResult { return { dealt: 0, killed: false }; }
  override dispose(): void { this.body?.dispose(); }
}
