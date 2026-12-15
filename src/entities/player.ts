// The player as an Actor (`G.player`): what enemies target and hit. Position/yaw mirror the motor,
// hp mirrors G.rpg (authoritative). Incoming hits go through resolveDamage: dodge i-frames and
// combat i-frames (skills, respawn) negate them, otherwise rpg.rollIncoming mitigates and
// rpg.damage applies, then stagger / knockback / feedback. Death -> respawn at the rest point.
//
// HitInfo conventions for enemies hitting the player:
//  - `amount` is the enemy's RAW damage (enemyStats.damage x move mult). The player rolls it
//    against defence using `attacker.level`. Set `(hit as any).premitigated = true` to skip that
//    (boss percent hits already rolled with combatMath.rollPercentHit).
//  - `crit: true` forces a crit roll (x1.5). `stagger` >= 1 staggers (unless hyper-armoured).
//  - `knockback` m/s along (dirX, dirZ).

import * as THREE from 'three';
import { G } from '../core/g';
import { Actor, type HitInfo, type HitResult } from './actor';
import { PLAYER_START, POI, TOWN } from '../world/zone';
import { ROOST_LEE_LIP } from '../world/roostDescent';
import { isPulpitHoistStop, onPulpitDock, PULPIT_HOIST } from '../world/pulpitHoist';
import { protectedDive } from '../combat/evade';
import { huntApproach, huntHints, protectedRide, readingDialogue } from '../enemies/director';
import { respawnSpot } from './unstuck';
import { findOpenGround, HERO, onTerrain, reachFrom, type Spot } from '../core/openGround';
import { requestSave, type SaveHandler } from '../rpg/save';
import { ERG_REST, REST_SITES } from '../worldlogic/sites';
import { COMBAT_TUNING as T } from '../combat/tuning';
import { emit, haptic, hitStop, shake, slowMo } from '../combat/util';

const _p = new THREE.Vector3();
const visitedStop = (id: string) => `visited_rest:${id}`;

function reachedRest(id: string): boolean {
  if (G.story?.get?.(visitedStop(id)) === true) return true;
  const found = (poi: string) => G.discovery?.isFound?.(poi) === true;
  // Envelope 3 initially had no separate record of using a camp. Reuse the saved
  // discoveries with an earned-height check for the Roost.
  switch (id) {
    case 'lastwater':
    case 'rest_lastwater': return found('lastwater');
    case 'rest_broken_caravan': return found('broken_caravan');
    case 'rest_saltcutters': return found('salt_camp');
    case 'rest_listeners': return found('listeners');
    case ERG_REST.id: return !!G.worldState?.ergRestReached;
    case 'rest_roost': {
      const quest = 'main_04_bones';
      const step = G.quests?.currentStep?.(quest)?.id;
      return found('kite_roost') && (!!G.quests?.isDone?.(quest) || ['ysolde', 'barbs', 'marrow', 'hold'].includes(step ?? ''));
    }
    default: return false;
  }
}

function freeOfActors(p: Spot, player: Player) {
  return !G.actors?.list?.some(a => {
    if (a === player || !a.alive || a.pos.y > p.y + player.height || a.pos.y + a.height < p.y) return false;
    const r = a.faction === 'hostile' ? 12 : a.radius + HERO.radius + .25;
    return (a.pos.x - p.x) ** 2 + (a.pos.z - p.z) ** 2 < r * r;
  });
}

/** Ysolde can take the courier back in on the nest and spire runs. The chosen
 * campsite still belongs to the player, including on Continue. */
function roostRetry(player: Player) {
  if (G.trials?.current || G.dungeon?.inside || G.boss?.active || G.threats?.duel) return;
  const step = G.quests?.currentStep?.('main_04_bones')?.id;
  if (!(step === 'barbs' || step === 'marrow' || step === 'hold') || !reachedRest('rest_roost')) return;
  const fire = G.interact?.get?.('rest_roost');
  if (!fire || fire.kind !== 'campfire' || fire.removed || !G.terrain || !G.physics) return;
  const { x, z } = player.pos, camp = player.respawnPoint;
  const nearby = (p: typeof POI.rib_walk) => Math.hypot(x-p.x,z-p.z) <= p.r * 2.5;
  if (!(nearby(POI.rib_walk) || (step !== 'barbs' && nearby(POI.spire_wormgrave))) ||
    Math.hypot(x-camp.x,z-camp.z) <= Math.hypot(x-fire.x,z-fire.z)) return;
  const linked = reachFrom({ x:fire.x, y:fire.gy, z:fire.z });
  const spot = findOpenGround(fire.x,fire.gy,fire.z,fire.radius,1.5,
    p => onTerrain(p) && linked(p) && freeOfActors(p,player));
  if (spot) return { ...spot, yaw:Math.atan2(spot.x-ROOST_LEE_LIP.x,spot.z-ROOST_LEE_LIP.z), place:'the Roost' };
}

/** Capture the lesson on the lethal frame, before the arena resets for a retry. */
export function bossRetryHint(boss?: Pick<import('../boss').BossView, 'active' | 'id' | 'phase'>) {
  if (!boss?.active) return;
  if (boss.id === 'cantor') {
    if (boss.phase === 1) return 'Jump the hymn ring as it reaches your feet.';
    if (boss.phase === 2) return 'Move across the choir beam. Watch which hand takes the lead.';
    if (boss.phase === 3) return 'Count four closing arms. The chest opens in the silence.';
  }
  if (boss.id === 'sleeper') {
    if (boss.phase === 1) return 'Watch for a planted limb. Its core is within reach.';
    if (boss.phase === 2) return 'Wait for the beam to pass. The two chest cores open after the sweep.';
    if (boss.phase === 3) return 'Climb either rib to the crown and plant the Heart.';
  }
}

export class Player extends Actor {
  kind = 'player';
  /** Where the player comes back after dying. */
  readonly respawnPoint = new THREE.Vector3(PLAYER_START.x, 0, PLAYER_START.z);
  respawnYaw = PLAYER_START.yaw;
  /** Seconds until respawn while dead (0 when alive). */
  deadTimer = 0;
  /** Extra invulnerability (respawn grace, cutscenes). Seconds left. */
  invulnTime = 0;
  /** Last attacker that hurt us (for death recaps / music). */
  lastAttacker: Actor | null = null;
  private perfectCd = 0;
  private retry?: NonNullable<ReturnType<typeof huntApproach>> & { place?: string };
  get retryPlace() { return this.retry?.place; }
  private townKnown = false;
  // Only a named ground stop can outlive a session. Boss retries and moving supports
  // change respawnPoint for a fight without ever becoming the saved stop.
  private lastStop: string | null = null;

  private protectedUntil = -1;

  /** One authored landing, invalidated by the next contact even if it was a safe step. */
  shelterLanding(seconds = 3.6) {
    this.protectedUntil = (G.time?.now ?? 0) + seconds;
  }

  constructor() {
    super();
    this.name = 'You';
    this.faction = 'player';
    this.radius = 0.4;
    this.height = 1.78;
    this.syncFromSystems();
    G.events?.on('mount:off', () => this.shelterLanding());
    G.events?.on('player:land', ({ impact }) => {
      const safe = this.protectedUntil >= (G.time?.now ?? 0);
      this.protectedUntil = -1;
      if (safe || impact <= 28 || !this.alive || !G.rpg?.maxHp || this !== G.player) return;
      // Impact is speed along the ground normal. A matched slide keeps the tangent and
      // pays only for speed into the slope. A flat landing gets no free slide reduction.
      const m = G.motor;
      const slide = m.state === 'slide' && G.input?.held('slide');
      const soften = slide ? Math.min(9, m.speed * 0.38) : 0;
      const excess = impact - soften - 28;
      if (excess <= 0) return;
      const amount = Math.ceil(this.maxHp * Math.min(1.05, excess * excess * 0.00175));
      this.takeDamage({ attacker: null, kind: 'fall', amount, premitigated: true } as HitInfo);
    });
    G.events?.on('world:discover', (p) => {
      if (p.poi === 'lastwater' || p.kind === 'town') this.reachTown();
    });
    // Imra finishes the journey at the south gate. Only the first completion
    // replaces a distant camp. Loading or rereading the ledger emits no cue.
    G.events?.on('story:cue', ({ id }) => {
      if (id === 'journey_completed') this.reachTown(true);
    });
    G.events?.on('world:interact', (p) => {
      if (p.kind === 'rest' || p.kind === 'campfire' || p.kind === 'bed') {
        const m = G.motor;
        if (m && !G.trials?.current && REST_SITES.some(site => site.id === p.id)) {
          this.lastStop = p.id;
          G.story?.set?.(visitedStop(p.id), true);
          if (p.id === 'rest_lastwater') this.townKnown = true;
          this.setRespawn(m.pos.x, m.pos.z, m.yaw);
        }
      }
    });
  }

  /** Installed before memory returns, which can then override the arrival without
   *  replacing the player's next rest point. Stored coordinates are never accepted. */
  restSave(): SaveHandler {
    const reset = () => {
      this.retry = undefined;
      this.lastStop = null;
      this.townKnown = false;
      this.setRespawn(PLAYER_START.x, PLAYER_START.z, PLAYER_START.yaw);
    };
    return {
      save: () => ({ stop: this.lastStop, town: this.townKnown }),
      reset,
      load: (data, { sameWorld }) => {
        reset();
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { stop, town } = data as { stop?: unknown; town?: unknown };
        if (typeof stop !== 'string') return;
        const site = REST_SITES.find(s => s.id === stop);
        if (stop !== 'lastwater' && !site) return;
        if (stop === ERG_REST.id && !G.worldState?.ergRestReached) return;
        if (isPulpitHoistStop(stop) && !G.story?.has('spire_lit:spire_redwall')) return;
        const entry = site && G.interact?.get?.(site.id);
        if (site && G.interact && (!entry || entry.kind !== site.kind || entry.removed)) return;
        if (!sameWorld && (!reachedRest(stop) || (site && !entry))) return;
        // Camps are settled onto walkable terrain by the live site registry. Coordinates in
        // the file cannot move a stop, even after the position of its fixed site changes.
        const { x, z } = entry ?? site ?? TOWN;
        const origin = { x, y: entry?.gy ?? site?.y ?? G.terrain.heightAt(x, z), z };
        const fromSite = !sameWorld && entry ? reachFrom(origin) : null;
        const radius = !sameWorld && entry ? Math.min(6, entry.radius) : 6;
        const surface = stop === PULPIT_HOIST.upperStop ? onPulpitDock : onTerrain;
        const safe = (p: Spot) => surface(p) && (!fromSite || fromSite(p)) && freeOfActors(p,this);
        // Step out from under the inn awning, still within reach of the bed.
        const inn = stop === 'rest_lastwater';
        const towardSquare = Math.atan2(x - TOWN.x, z - TOWN.z);
        const step = Math.min(2.45, entry?.radius ?? radius);
        const porch = inn ? findOpenGround(x - step * Math.sin(towardSquare), origin.y,
          z - step * Math.cos(towardSquare), 0, 0, safe) : null;
        const spot = porch ?? findOpenGround(x, origin.y, z, radius, site?.kind === 'campfire' ? 1.5 : 0, safe);
        if (!spot) return;
        // Frame the bounty board and the street beyond the stairs.
        const yaw = inn ? 2.85
          : site ? Math.atan2(spot.x - x, spot.z - z) : 0;
        this.lastStop = site?.id ?? 'lastwater';
        this.townKnown = (town === true && (sameWorld || reachedRest('lastwater'))) || !site || site.id === 'rest_lastwater';
        this.setRespawn(spot.x, spot.z, yaw);
        G.motor.teleport(spot.x, spot.y, spot.z, yaw);
        this.syncFromSystems();
      },
    };
  }

  /** Set the rest point (x, z on the ground; y is resolved at respawn). */
  setRespawn(x: number, z: number, yaw?: number): void {
    this.respawnPoint.set(x, 0, z);
    if (yaw !== undefined) this.respawnYaw = yaw;
  }

  /** True while hits pass through (dodge i-frames, skill i-frames, respawn grace, dead). */
  get iframes(): boolean {
    if (!this.alive || this.invulnTime > 0 || readingDialogue()) return true;
    if (G.motor?.invulnerable || protectedDive()) return true;
    const c = G.combat as unknown as { iframes?: boolean } | undefined;
    return !!c?.iframes;
  }

  /** Perfect dodge: a hit (or projectile) that only missed because of dodge i-frames. */
  private perfectDodge() {
    if (!G.motor?.invulnerable || T.perfectDodgeSlowMo <= 0 || this.perfectCd > 0) return;
    this.perfectCd = T.perfectDodgeCooldown;
    slowMo(T.perfectDodgeSlowMo, T.perfectDodgeTime);
    haptic('light');
  }

  /** Called by G.projectiles when a projectile passes through us during i-frames. */
  onProjectileDodged(): void {
    this.perfectDodge();
  }

  private reachTown(homecoming = false) {
    if ((this.townKnown && !homecoming) || G.trials?.current) return;
    this.townKnown = true;
    this.lastStop = 'lastwater';
    this.setRespawn(TOWN.x, TOWN.z, 0);
    if (this === G.player) requestSave();
  }

  private syncFromSystems() {
    const m = G.motor;
    if (m) {
      this.pos.copy(m.pos);
      this.vel.copy(m.vel);
      this.yaw = m.yaw;
    }
    const rpg = G.rpg;
    if (rpg) {
      this.maxHp = rpg.maxHp;
      if (this.alive) this.hp = rpg.hp;
      this.level = rpg.level;
    }
  }

  update(dt: number): void {
    this.syncFromSystems();
    if (this.invulnTime > 0) this.invulnTime -= dt;
    // A hit already in flight can cross the frame where the page closes.
    // Allow enough time to see the field and take back control.
    if (readingDialogue()) this.invulnTime = Math.max(this.invulnTime, 0.45);
    if (this.perfectCd > 0) this.perfectCd -= dt;
    // Walking into Lastwater makes it the rest point.
    if (!this.townKnown && Math.hypot(this.pos.x - TOWN.x, this.pos.z - TOWN.z) < TOWN.r) this.reachTown();
    // rpg hp can reach 0 without a hit through us (falls, scripted damage).
    if (this.alive && G.rpg && G.rpg.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.die(null);
    }
    if (!this.alive) {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) this.respawn();
    }
  }

  protected override resolveDamage(hit: HitInfo): HitResult {
    if (!this.alive || readingDialogue()) return { dealt: 0, killed: false };
    if (hit.attacker?.kind === 'enemy' && protectedRide()) return { dealt: 0, killed: false };
    if (this.iframes) {
      if (hit.attacker) {
        if (G.motor?.invulnerable && this.invulnTime <= 0 && !G.combat?.iframes && hit.amount > 0) {
          emit('combat:evaded', { attacker: hit.attacker });
        }
        this.perfectDodge();
      }
      return { dealt: 0, killed: false };
    }
    const rpg = G.rpg;
    let amount = Math.max(0, hit.amount);
    let crit = !!hit.crit;
    if (rpg && !(hit as any).premitigated) {
      const roll = rpg.rollIncoming(amount, hit.attacker?.level ?? rpg.level, 1, crit ? 1 : 0);
      amount = roll.amount;
      crit = roll.crit;
    }
    amount = Math.round(amount);
    const source = hit.attacker as import('../enemies/enemy').Enemy | null;
    if (source?.kind === 'enemy' && source.seenAttack === false) amount = Math.min(amount, this.hp - 1);
    if (amount <= 0) return { dealt: 0, killed: false };
    hit.crit = crit;
    // Actor.takeDamage subtracts `dealt` from this.hp; rpg keeps its own (authoritative) copy.
    if (rpg) rpg.damage(amount);
    this.lastAttacker = hit.attacker;
    return { dealt: amount, killed: false };
  }

  protected override onDamaged(hit: HitInfo, res: HitResult): void {
    if (res.dealt <= 0) return;
    if (G.rpg) this.hp = G.rpg.hp;
    const p = hit.point ?? this.aimPoint(_p);
    emit('ui:damageNumber', { x: p.x, y: p.y, z: p.z, amount: res.dealt, crit: !!hit.crit, kind: 'taken' });
    const frac = res.dealt / Math.max(1, this.maxHp);
    shake(T.hurtShakeBase + frac * T.hurtShakePerHp, 0.3);
    haptic(frac > 0.15 ? 'heavy' : 'medium');
    if (frac >= T.hurtHitStopFrac) hitStop(T.hurtHitStopMs / 1000);
    const c = G.combat as unknown as { armored?: boolean; onPlayerHurt?: (h: HitInfo, dealt: number) => void } | undefined;
    c?.onPlayerHurt?.(hit, res.dealt);
    if (res.killed) return;

    // Push: direction from the hit, else away from the attacker.
    let dx = hit.dirX ?? 0, dz = hit.dirZ ?? 0;
    if (dx === 0 && dz === 0 && hit.attacker) {
      dx = this.pos.x - hit.attacker.pos.x;
      dz = this.pos.z - hit.attacker.pos.z;
    }
    const l = Math.hypot(dx, dz);
    if (l > 1e-4) { dx /= l; dz /= l; }
    const kb = hit.knockback ?? 0;
    const st = hit.stagger ?? 0;
    const m = G.motor;
    if (!m) return;
    const armored = !!c?.armored || !!G.rpg?.hasTag?.('armor');
    if (st >= T.playerPoise && !armored) {
      m.stagger(dx, dz, Math.max(kb, 2), T.playerStaggerTime * Math.min(2, st));
    } else if (kb > 0 && l > 1e-4) {
      const k = kb * T.playerNudge * (armored ? 0.3 : 1);
      m.impulse(dx * k, 0, dz * k);
    }
  }

  protected override onKilled(hit: HitInfo): void {
    const source = hit.attacker as import('../enemies/enemy').Enemy | null;
    G.deathHint = bossRetryHint(G.boss) ?? (hit.kind === 'fall' ? 'Slide into the slope to soften a long drop.'
      : source?.eliteId === 'captain_rusk' && !source.mounted ? 'Watch the second step. A raised hand delays the snap.'
      : source?.eliteId && huntHints[source.eliteId] ? huntHints[source.eliteId]
      : source?.atk?.tele?.shape === 'line' ? 'Move across the line when the charge settles.'
      : source?.atk?.tele?.shape === 'circle' ? 'Run clear of the widening mark before it closes.'
      : source?.atk?.token === 'ranged' ? 'Move across the glint or find cover.'
      : 'Watch the raised limb. Dodge as it starts to fall.');
    if (G.rpg) G.rpg.setHp(0);
    this.die(hit.attacker);
  }

  private die(killer: Actor | null) {
    this.retry = huntApproach(G.threats?.duel) ?? roostRetry(this);
    this.deadTimer = T.respawnDelay;
    G.motor?.setDead(true);
    shake(0.6, 0.6);
    haptic('heavy');
    emit('player:died', { killer: killer ?? undefined });
  }

  /** Bring the player back at the rest point (also usable by scripts). */
  respawn(): void {
    const m = G.motor;
    if (m) {
      // The designed respawn on open ground (the ground at the fire, not the roof of a rock over it).
      const s = this.retry ?? respawnSpot();
      m.setDead(false);
      m.teleport(s.x, s.y, s.z, s.yaw);
      if (this.retry) (G.cam as any)?.snap?.(s.yaw, -0.09);
      this.retry = undefined;
    }
    this.alive = true;
    this.deadTimer = 0;
    this.invulnTime = T.respawnInvuln;
    this.lastAttacker = null;
    // rpg refills hp + waterskin on this event.
    emit('player:respawn', {});
    if (G.rpg) {
      if (G.rpg.hp <= 0) G.rpg.setHp(G.rpg.maxHp);
      this.hp = G.rpg.hp;
    } else this.hp = this.maxHp;
    this.syncFromSystems();
  }
}
