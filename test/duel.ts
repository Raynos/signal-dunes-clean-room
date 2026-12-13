// Headless input driver. The world, player motor, hit tests, RPG, actors, projectiles
// and cooldowns run in game order. Tests supply an aim ray and logical button edges.
// No renderer, streamed packs, input hardware, camera collision or feedback time scale.
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { mulberry32 } from '../src/core/math';
import { ActorManager } from '../src/entities/actor';
import { Player } from '../src/entities/player';
import { PlayerMotor } from '../src/entities/playerMotor';
import { Enemy, type EnemyOpts } from '../src/enemies/enemy';
import { Spawner } from '../src/enemies/spawner';
import { ctx, enemies, refreshCtx, seedEnemies } from '../src/enemies/util';
import { resetTokens } from '../src/enemies/tokens';
import { clearHazards } from '../src/enemies/hazards';
import { Combat } from '../src/combat/combat';
import { Projectiles } from '../src/combat/projectiles';
import { GrapplePoints } from '../src/combat/grapplePoints';
import { WakeField } from '../src/combat/wakes';
import { Rpg } from '../src/rpg/rpg';
import { totalXpForLevel } from '../src/rpg/stats';

export const ERG_KIT = ['scimitar_saltsteel', 'bow_horn', 'whip_drover', 'garb_saltcutter'];

export class Duel {
  readonly dt: number;
  readonly motor: PlayerMotor;
  readonly player: Player;
  readonly combat: Combat;
  readonly spawner: Spawner;
  readonly rpg: Rpg;
  readonly aim = new Vector3();
  readonly move = { x: 0, y: 0 };
  readonly down = new Set<string>();
  readonly up = new Set<string>();
  readonly held = new Map<string, number>();
  dealt = 0;
  received = 0;
  blocks = 0;
  weakHits = 0;
  latches = 0;
  boosts = 0;
  beforeActors?: (dt: number) => void;
  constructor(x: number, z: number, level = 5, kit = ERG_KIT, hz = 30, seed = 22, y?: number) {
    this.dt = 1 / hz;
    G.events = new Events();
    G.time = { now: 0, real: 0, dt: this.dt, rawDt: this.dt, scale: 1, frame: 0 };
    G.actors = new ActorManager();
    G.wakes = new WakeField();
    G.grapplePoints = new GrapplePoints();
    G.projectiles = new Projectiles();
    G.cam = { yaw: 0, pitch: 0, aimOrigin: new Vector3(), aimDir: new Vector3(0, 0, -1), shake() {}, setMode() {}, kick() {} } as any;
    G.input = {
      device: 'kbm', gameplayEnabled: true, move: this.move,
      pressed: (k: string) => this.down.has(k), released: (k: string) => this.up.has(k),
      held: (k: string) => this.held.has(k), holdTime: (k: string) => G.time.now - (this.held.get(k) ?? G.time.now),
      consume: (k: string) => this.down.delete(k), virtualPress: (k: string, on: boolean) => this.hold(k, on),
    } as any;
    G.rpg = this.rpg = new Rpg();
    (this.rpg as any).rng = mulberry32(seed);
    if (level > 1) this.rpg.grantXp(totalXpForLevel(level));
    for (const id of kit) {
      this.rpg.addItem(id);
      if (!Object.values(this.rpg.inventory.equipped).includes(id) && !this.rpg.equip(id)) throw new Error('Fixture could not equip ' + id);
    }
    this.rpg.heal(this.rpg.maxHp);
    G.motor = this.motor = new PlayerMotor();
    this.motor.teleport(x, y ?? G.terrain.heightAt(x, z), z, 0);
    G.physics.step();
    G.player = this.player = new Player();
    G.actors.add(this.player);
    G.combat = this.combat = new Combat();
    G.spawner = this.spawner = new Spawner();
    this.spawner.suppressed = true;
    seedEnemies(seed);
    ctx.frame = -1;
    refreshCtx();
    this.aim.copy(this.player.pos);
    this.aim.z -= 3;
    G.events.on('combat:hit', p => {
      if (p.attacker === this.player) {
        this.dealt += p.amount;
        if (p.blocked) this.blocks++;
        if (p.weak) this.weakHits++;
      } else if (p.target === this.player) this.received += p.amount;
    });
    G.events.on('player:grapple', p => { if (p.phase === 'latch') this.latches++; });
  }

  spawn(o: EnemyOpts) {
    const e = new Enemy(o);
    G.actors.add(e);
    return e;
  }
  hold(key: string, on: boolean) {
    if (on === this.held.has(key)) return;
    if (on) {
      this.down.add(key); this.held.set(key, G.time.now);
    } else {
      this.up.add(key); this.held.delete(key);
    }
  }
  tap(key: string) {
    this.hold(key, true);
    this.hold(key, false);
  }
  walk(right: number, forward: number) { this.move.x = right; this.move.y = forward; }

  frame(n = 1) {
    const dt = this.dt;
    for (let i = 0; i < n; i++) {
      G.time.frame++;
      G.time.now += dt;
      G.time.real += dt;
      const c = G.cam;
      c.aimOrigin.copy(this.motor.pos);
      c.aimOrigin.y += 1.55;
      c.aimDir.copy(this.aim).sub(c.aimOrigin).normalize();
      c.yaw = Math.atan2(-c.aimDir.x, -c.aimDir.z);
      c.pitch = Math.asin(c.aimDir.y);
      this.rpg.update(dt);
      this.combat.update(dt);
      this.motor.update(dt, c.yaw);
      G.physics.step();
      this.spawner.update(dt);
      this.beforeActors?.(dt);
      G.actors.update(dt);
      G.projectiles.update(dt);
      this.up.clear();
      this.down.clear();
    }
  }

  until(done: () => boolean, seconds = 10) {
    const max = Math.round(seconds / this.dt);
    for (let i = 0; i < max && !done(); i++) this.frame();
    if (!done()) throw new Error('Condition not met by ' + G.time.now.toFixed(2));
  }

  close() {
    for (const e of [...enemies]) e.dispose();
    for (const a of G.actors.list) a.root.removeFromParent();
    clearHazards();
    G.wakes.clear();
    this.motor.dispose();
    this.combat.dispose();
    resetTokens();
  }
}
