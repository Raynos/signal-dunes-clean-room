// Shootable training targets: Brask's practice posts and paper kites, and the Proving Contract's
// painted marks. Small Actors on the hostile side (so every weapon and projectile can hit them)
// that never die: a hit knocks the target down for a while and emits `world:interact` with the
// id the quest counts. They are only up (targetable) while their quest step is current.
//
// Visuals: props agents attach a mesh to `target.root` (G.targets.list); `down` / `downT` say
// whether it is knocked over.

import * as THREE from 'three';
import { G } from '../core/g';
import { Actor, type HitInfo, type HitResult } from '../entities/actor';
import type { TargetDef } from './sites';
import { onTop } from '../quests/runtime';

const DOWN_TIME = 25;

export class TrainingTarget extends Actor {
  kind = 'target';
  readonly def: TargetDef;
  /** Seconds left knocked down (0 = standing). */
  downT = 0;
  /** True while its quest step is current. */
  up = false;
  /** After a counted hit, a saved post rests against its stop. */
  scored = false;
  private baseY = 0;
  private t = Math.random() * 10;
  private readonly drop = new THREE.Vector3();

  constructor(def: TargetDef) {
    super();
    this.def = def;
    this.name = def.name;
    this.faction = 'hostile';
    this.level = 1;
    this.hp = this.maxHp = 1e9;
    this.radius = def.fly ? 0.7 : 0.49;
    this.height = def.fly ? 0.9 : 1.8;
    this.targetable = false;
    this.root.visible = false;
    this.baseY = G.terrain?.heightAt?.(def.x, def.z) ?? 0;
    this.pos.set(def.x, this.baseY, def.z);
    this.root.position.copy(this.pos);
  }

  get down(): boolean {
    return this.downT > 0;
  }

  get fallingFor(): number { return this.down ? DOWN_TIME - this.downT : this.scored ? 10 : 0; }

  update(dt: number): void {
    if (this.downT > 0) this.downT = Math.max(0, this.downT - dt);
    const fly = this.def.fly;
    if (fly) {
      this.t += dt;
      if (this.down) {
        const t = this.fallingFor;
        const x = this.drop.x + Math.min(t, 1.35) * 0.65;
        const z = this.drop.z + Math.min(t, 1.35) * 0.28;
        const ground = G.terrain?.heightAt?.(x, z) ?? this.baseY;
        this.pos.set(x, Math.max(ground + 0.18, this.drop.y - 0.8 * t - 5.6 * t * t), z);
      } else {
        const a = this.t * 0.35;
        this.pos.set(this.def.x + Math.sin(a) * 4, this.baseY + fly + Math.sin(this.t * 1.3) * 0.8, this.def.z + Math.sin(a * 2) * 2);
      }
    }
    this.targetable = this.up && this.downT <= 0;
    this.root.visible = this.up || this.downT > 0 || this.def.step === 'practice' && !fly;
    this.root.position.copy(this.pos);
    this.hp = this.maxHp;
  }

  protected override resolveDamage(hit: HitInfo): HitResult {
    if (!this.up || this.downT > 0) return { dealt: 0, killed: false };
    if (this.def.step === 'marks' && (hit.kind !== 'arrow' && hit.kind !== 'bullet' || (G.motor?.pos.y ?? -Infinity) < onTop('farseer'))) return { dealt: 0, killed: false };
    return { dealt: Math.max(1, Math.round(hit.amount)), killed: false };
  }

  protected override onDamaged(_hit: HitInfo, res: HitResult): void {
    this.hp = this.maxHp;
    if (res.dealt <= 0 || this.downT > 0) return;
    this.downT = DOWN_TIME;
    this.drop.copy(this.pos);
    this.targetable = false;
    G.events?.emit('fx:spawn', { kind: this.def.fly ? 'pickup' : 'stone_chips', x: this.pos.x, y: this.pos.y + this.height * 0.6, z: this.pos.z });
    G.events?.emit('world:interact', { id: this.def.emit, kind: 'target' });
  }
}

export class Targets {
  readonly list: TrainingTarget[] = [];
  private timer = 0;

  constructor(defs: TargetDef[]) {
    for (const d of defs) {
      const t = new TrainingTarget(d);
      this.list.push(t);
      if (G.actors) G.actors.add(t);
    }
  }

  /** Raise / lower targets for their quest step (4 Hz is plenty). */
  update(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.25;
    const q = G.quests;
    for (const t of this.list) {
      const step = q?.currentStep(t.def.quest);
      const scored = !!q?.interacted(t.def.quest, t.def.emit);
      const up = q?.status(t.def.quest) === 'active' && step?.id === t.def.step && !scored;
      if (up && !t.up) t.downT = 0;
      t.up = up;
      t.scored = scored || !!q && t.def.step === 'practice' &&
        (q.isDone(t.def.quest) || q.stepIndex(t.def.quest) > q.stepIndexOf(t.def.quest, 'practice'));
      // Headless (no actor manager): tick them here.
      if (!G.actors) t.update(0.25);
    }
  }

  /** World point a test (or the HUD) can aim at. */
  aim(id: string, out: THREE.Vector3): THREE.Vector3 | null {
    const t = this.list.find((x) => x.def.id === id);
    return t ? t.aimPoint(out) : null;
  }
}
