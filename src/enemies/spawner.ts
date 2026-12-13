// G.spawner: the living population of the zone. Streams the hand-authored spawn points in and
// out around the player (instantiate within SPAWN_IN m, despawn beyond SPAWN_OUT m, kill timers
// survive streaming), respawns cleared camps when the player is away, keeps a hard cap on live
// enemies, places elites, and serves scripted spawns for quests (spawnGroup / despawnTag /
// killTag / countAlive). Also ticks enemy hazards and the fallback projectile integrator.

import { G } from '../core/g';
import { groundYBelow } from '../core/physics';
import { MASSIFS } from '../world/zone';
import { ELITES, enemyBase } from '../world/cast';
import type { Rank } from '../rpg/enemyStats';
import { Enemy } from './enemy';
import { clearHazards, updateHazards } from './hazards';
import { updateLocalShots } from './shots';
import { ELITE_POINTS, SPAWN_POINTS, type SpawnPointDef } from './spawnTable';
import { ThreatDirector, WRECK, sleepingHunt } from './director';
import { recountTokens, resetTokens } from './tokens';
import { massifD } from '../world/height';
import { ctx, enemies, inBounds, inWater, inTownKeepOut, massifAt, refreshCtx, rnd, rndRange, validSpawn } from './util';

export const SPAWNER_TUNING = {
  /** Instantiate spawn points whose centre is within this of the player. */
  spawnIn: 110,
  /** Stream out (keeping kill timers) beyond this. */
  spawnOut: 140,
  /** Respawn needs the player at least this far from the point. */
  respawnMinDist: 50,
  respawn: [60, 120] as [number, number],
  /** Hard cap on live enemies (world population yields to scripted spawns). */
  cap: 36,
  rareChance: 0.06,
  /** Scripted enemies further than this (and not fighting) sleep: no AI, hidden. */
  sleepDist: 170,
  streamInterval: 0.25,
  maxPointsPerTick: 2,
};

export interface SpawnGroupOpts {
  level?: number;
  rare?: boolean;
  rank?: Rank;
  tag?: string;
  aggro?: boolean;
  leash?: number;
  /** Height hint for spawns not on the terrain (mesa tops, the Undercroft). */
  y?: number;
  packId?: string;
  /** Visual scale hint (prism splits). */
  scale?: number;
  /** Created by another enemy's trick: never re-triggers it. */
  summoned?: boolean;
}

interface PointState {
  def: SpawnPointDef;
  members: Enemy[];
  /** Members still alive (persist across streaming). */
  remaining: number;
  /** 'live' = instantiated. */
  live: boolean;
  /** Time at which the camp refills (set on first kill). 0 = no timer. */
  refillAt: number;
  /** Not before this time (clearAround). */
  blockUntil: number;
  /** Has a guaranteed rare been placed this cycle. */
  rareDone: boolean;
}

export class Spawner {
  readonly points: PointState[] = [];
  /** Enemies created by spawnGroup (quests, scripts, tricks). */
  readonly scripted: Enemy[] = [];
  suppressed = false;
  time = 0;
  private streamT = 0;
  private tokenT = 0;
  /** Debug / tests. */
  readonly stats = { spawned: 0, despawned: 0, killed: 0, peakLive: 0 };

  constructor() {
    G.threats = new ThreatDirector();
    G.events?.on('combat:shoot', ({attacker})=>{if(attacker===G.player)G.threats.leaveFire();});
    G.events?.on('combat:swing', ({attacker})=>{if(attacker===G.player)G.threats.leaveFire();});
    G.events?.on('world:interact', ({kind})=>{if(kind==='campfire')G.threats.rest();});
    G.events?.on('player:died', () => { G.threats.rest(); G.threats.withdraw(2); });
    G.events?.on('player:respawn', () => G.threats.withdraw(2));
    G.events?.on('singer:hook', ({ phase }) => {
      // The release occurs after the director. Cover the next input
      // tick before a departing rider can turn back to a passing foe.
      if (phase === 'lost') G.threats.landingGrace = 2;
      G.threats.withdraw(phase === 'lost' ? 2 : 0.6);
    });
    for (const d of [...SPAWN_POINTS, ...ELITE_POINTS]) {
      this.points.push({ def: d, members: [], remaining: d.n, live: false, refillAt: 0, blockUntil: 0, rareDone: false });
    }
  }

  /** Every live enemy (world population and scripted, including corpses). */
  get list(): readonly Enemy[] {
    return enemies;
  }

  get liveCount(): number {
    let n = 0;
    for (const e of enemies) if (e.alive) n++;
    return n;
  }

  // -------------------------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) return;
    this.time += dt;
    refreshCtx();
    G.threats.update(dt);
    updateHazards(dt);
    updateLocalShots(dt);
    this.trackDeaths();
    this.streamT -= dt;
    if (this.streamT <= 0) {
      this.streamT = SPAWNER_TUNING.streamInterval;
      this.stream();
      this.sleepFar();
    }
    this.tokenT -= dt;
    if (this.tokenT <= 0) {
      this.tokenT = 1;
      recountTokens(enemies);
    }
    const n = this.liveCount;
    if (n > this.stats.peakLive) this.stats.peakLive = n;
  }

  private trackDeaths(): void {
    for (const p of this.points) {
      if (!p.live) continue;
      const m = p.members;
      for (let i = m.length - 1; i >= 0; i--) {
        const e = m[i];
        if (e.alive) continue;
        m.splice(i, 1);
        if ((e as any)._despawned) continue;
        p.remaining = Math.max(0, p.remaining - 1);
        this.stats.killed++;
        if (!p.refillAt) p.refillAt = this.time + this.respawnDelay(p.def);
      }
      if (m.length === 0) p.live = false;
    }
    for (let i = this.scripted.length - 1; i >= 0; i--) if (this.scripted[i].remove) this.scripted.splice(i, 1);
  }

  private respawnDelay(d: SpawnPointDef): number {
    const r = d.respawn ?? SPAWNER_TUNING.respawn;
    return rndRange(r[0], r[1]);
  }

  private stream(): void {
    if (!ctx.has) return;
    const T = SPAWNER_TUNING;
    const px = ctx.px, pz = ctx.pz;
    // The high nest empties while the migration crosses Wormgrave. The
    // event owns its distant flock. Don't pull a kite out of a live fight.
    const migration = G.happenings?.active?.id === 'kite_migration';
    // Taking the key ends the live gate encounter. A wanted poster
    // accepted before the main hunt still permits the captain's return.
    // Memories are separate tagged groups and never refill this slot.
    const taken = G.story?.has?.('rusk_defeated');
    // Stream out / refill.
    for (const p of this.points) {
      const dx = p.def.x - px, dz = p.def.z - pz;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (p.live) {
        if (taken && p.def.enemy==='captain_rusk') { this.streamOut(p); continue; }
        const leaving = d > T.spawnOut || (migration && p.def.id === 'kite_roost');
        if (this.suppressed || sleepingHunt(p.def.enemy) || (leaving && !p.members.some((e) => e.mode === 'combat'))) this.streamOut(p);
        continue;
      }
      if (p.refillAt && this.time >= p.refillAt && d > T.respawnMinDist) {
        p.remaining = p.def.n;
        p.refillAt = 0;
        p.rareDone = false;
      }
    }
    if (this.suppressed) return;
    // Stream in, nearest first, under the cap.
    const scriptedAlive = this.scripted.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
    let live = this.liveCount;
    const budget = T.cap;
    const cands: { p: PointState; d: number }[] = [];
    for (const p of this.points) {
      if (migration && p.def.id === 'kite_roost') continue;
      if (taken && p.def.enemy==='captain_rusk') continue;
      if (p.live || sleepingHunt(p.def.enemy) || p.remaining <= 0 || p.blockUntil > this.time) continue;
      const dx = p.def.x - px, dz = p.def.z - pz;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < T.spawnIn) cands.push({ p, d });
    }
    if (!cands.length) return;
    cands.sort((a, b) => a.d - b.d);
    let made = 0;
    for (const c of cands) {
      if (made >= T.maxPointsPerTick) break;
      if (live + c.p.remaining > budget) {
        // Over budget: make room by dropping the farthest idle world point if this one is closer.
        if (!this.evictFarther(c.d, live + c.p.remaining - budget)) break;
        live = this.liveCount;
        if (live + c.p.remaining > budget) break;
      }
      this.streamIn(c.p);
      live += c.p.members.length;
      made++;
    }
    void scriptedAlive;
  }

  /** Despawn idle world points farther than `than` until `need` slots are free. */
  private evictFarther(than: number, need: number): boolean {
    const px = ctx.px, pz = ctx.pz;
    const live = this.points.filter((p) => p.live && !p.members.some((e) => e.mode === 'combat'));
    live.sort((a, b) => Math.hypot(b.def.x - px, b.def.z - pz) - Math.hypot(a.def.x - px, a.def.z - pz));
    let freed = 0;
    for (const p of live) {
      if (freed >= need) break;
      if (Math.hypot(p.def.x - px, p.def.z - pz) <= than + 10) break;
      freed += p.members.filter((e) => e.alive).length;
      this.streamOut(p);
    }
    return freed >= need;
  }

  private streamOut(p: PointState): void {
    let alive = 0;
    for (const e of p.members) {
      if (e.alive) {
        alive++;
        this.quietRemove(e);
      }
    }
    p.members.length = 0;
    p.remaining = alive;
    p.live = false;
  }

  private quietRemove(e: Enemy): void {
    (e as any)._despawned = true;
    e.despawn();
    this.stats.despawned++;
  }

  private streamIn(p: PointState): void {
    const d = p.def;
    const base = enemyBase(d.enemy);
    if (!base) return;
    const flyer = base.archetype === 'flyer';
    const sand = base.archetype === 'burrower';
    for (let i = 0; i < p.remaining; i++) {
      const spot = this.findSpot(d.x, d.z, d.r, flyer, sand, i);
      if (!flyer && inWater(spot.x,spot.z)) continue;
      const lvl = clampLv(Math.round(rndRange(d.lv[0] - 0.49, d.lv[1] + 0.49)), base.levels, !!d.elite, d.lv[0]);
      let rare = false;
      if (!d.elite) {
        if (d.rare && !p.rareDone) {
          rare = true;
          p.rareDone = true;
        } else rare = d.id !== 'jk_road_1' && rnd() < SPAWNER_TUNING.rareChance;
      }
      // A point set on a mesa top (Kestrel Hold and its rim-watcher) stands on the rock, not the
      // sand: an elite exactly where it was put, a pack scattered over the plateau round it.
      let y: number | undefined;
      const mi = massifAt(d.x, d.z, d.elite ? 1.0 : 0.8);
      if (mi >= 0) {
        spot.x = d.x;
        spot.z = d.z;
        if (!d.elite) {
          for (let k = 0; k < 8; k++) {
            const a = rnd() * Math.PI * 2, r = d.r * Math.sqrt(rnd());
            const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
            if (massifD(MASSIFS[mi], x, z) < 0.8) { spot.x = x; spot.z = z; break; }
          }
        }
        // the pack takes the plateau's own height (a ray would land some of them on tent roofs)
        y = d.elite && G.physics ? groundYBelow(spot.x, spot.z, MASSIFS[mi].top + 30) : undefined;
      }
      const e = this.make({
        id: d.enemy, level: lvl, rare, x: spot.x, z: spot.z, y, packId: d.id, pointId: d.id,
        yaw: rnd() * Math.PI * 2,
      });
      if (e) p.members.push(e);
    }
    p.live = p.members.length > 0;
  }

  private findSpot(x: number, z: number, r: number, flyer: boolean, sand: boolean, i: number): { x: number; z: number } {
    for (let k = 0; k < 14; k++) {
      const a = (i * 2.399 + k * 1.7 + rnd() * 0.8) % (Math.PI * 2);
      const rr = r * Math.sqrt((k + rnd()) / 14);
      const sx = x + Math.sin(a) * rr, sz = z + Math.cos(a) * rr;
      if (validSpawn(sx, sz, { flyer, sand: sand && k < 10 })) return { x: sx, z: sz };
    }
    return { x, z };
  }

  private make(o: ConstructorParameters<typeof Enemy>[0]): Enemy | null {
    try {
      const e = new Enemy(o);
      if (G.actors) G.actors.add(e);
      else G.events?.emit('actor:spawned', { actor: e });
      this.stats.spawned++;
      return e;
    } catch (err) {
      console.error('[spawner] failed to make', o.id, err);
      return null;
    }
  }

  /** Scripted enemies far from the player (and calm) stop thinking and hide. */
  private sleepFar(): void {
    const r2 = SPAWNER_TUNING.sleepDist * SPAWNER_TUNING.sleepDist;
    for (const e of this.scripted) {
      const dx = e.pos.x - ctx.px, dz = e.pos.z - ctx.pz;
      const far = dx * dx + dz * dz > r2 && e.mode !== 'combat';
      if (e.sleeping !== far) {
        e.sleeping = far;
        e.root.visible = !far;
      }
    }
  }

  // -------------------------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------------------------

  /**
   * Spawn `count` of `enemyId` (base, rare or elite id) scattered within `radius` of (x, z).
   * Scripted: never streamed out; despawn with despawnTag(tag). `aggro` puts them straight into
   * combat. `rank: 'rare'` (or `rare: true`) gives the rare variant.
   */
  spawnGroup(enemyId: string, count: number, x: number, z: number, radius: number, opts: SpawnGroupOpts = {}): Enemy[] {
    const out: Enemy[] = [];
    const base = enemyBase(enemyId);
    if (!base) {
      console.warn('[spawner] unknown enemy id', enemyId);
      return out;
    }
    const flyer = base.archetype === 'flyer';
    const packId = opts.packId ?? (opts.tag ? `tag:${opts.tag}` : `grp${(this.stats.spawned + 1) | 0}`);
    const n = Math.max(0, Math.min(24, Math.floor(count)));
    // Room under the cap: push out idle world population, farthest first.
    const over = this.liveCount + n - SPAWNER_TUNING.cap;
    if (over > 0) this.evictFarther(0, over);
    for (let i = 0; i < n; i++) {
      let sx = x, sz = z;
      if (opts.tag === WRECK) {
        // Broken axle at (6,217). Leave the water-cart, Imra and the left approach open.
        const feeding = [[8.6, 216.5], [3.3, 213], [11, 211.5], [6.2, 207.5]];
        [sx, sz] = feeding[i % feeding.length];
      } else if (radius > 0) {
        const a = i * 2.399 + rnd() * 0.6;
        const rr = radius * Math.sqrt((i + 0.5) / Math.max(1, n)) * rndRange(0.7, 1);
        sx = x + Math.sin(a) * rr;
        sz = z + Math.cos(a) * rr;
        if (opts.y === undefined && !validSpawn(sx, sz, { flyer, slope: 0.9 })) {
          const s = this.findSpot(x, z, radius, flyer, false, i);
          sx = s.x; sz = s.z;
        }
      }
      if (!inBounds(sx, sz, 3) || inTownKeepOut(sx, sz)) continue;
      if (!flyer && opts.y === undefined && inWater(sx,sz)) continue;
      const e = this.make({
        id: enemyId, level: opts.level, rare: opts.rare, rank: opts.rank, x: sx, z: sz, y: opts.y,
        tag: opts.tag, packId, leash: opts.leash ?? Math.max(radius + 30, 40),
        yaw: Math.atan2(-(ctx.px - sx), -(ctx.pz - sz)),
      });
      if (!e) continue;
      e.scripted = true;
      e.summoned = !!opts.summoned;
      this.scripted.push(e);
      out.push(e);
    }
    if (opts.aggro && opts.tag !== WRECK) {
      refreshCtx();
      for (const e of out) e.aggro(false);
    }
    return out;
  }

  /** Spawn one elite at its fixed position now (bounties). Returns the live elite if present. */
  spawnElite(id: string): Enemy | null {
    if(id==='captain_rusk' && G.story?.has?.('rusk_defeated'))return null;
    const p = this.points.find((q) => q.def.id === `elite:${id}`);
    if (!p) {
      const el = ELITES.find((e) => e.id === id);
      if (!el) return null;
      return this.spawnGroup(id, 1, el.x, el.z, 0)[0] ?? null;
    }
    const alive = p.members.find((e) => e.alive);
    if (alive) return alive;
    p.remaining = 1;
    p.refillAt = 0;
    p.blockUntil = 0;
    this.streamIn(p);
    return p.members[0] ?? null;
  }

  /** Kill every enemy with `tag` (death animation, actor:died, no rewards). */
  killTag(tag: string): number {
    let n = 0;
    for (const e of [...enemies]) {
      if (e.tag !== tag || !e.alive) continue;
      e.forceKill();
      n++;
    }
    return n;
  }

  /** Remove every enemy with `tag` silently (quest failed / reset). */
  despawnTag(tag: string): number {
    let n = 0;
    for (const e of [...enemies]) {
      if (e.tag !== tag || e.remove) continue;
      this.quietRemove(e);
      n++;
    }
    return n;
  }

  /** Living enemies with `tag` (all living enemies if omitted). */
  countAlive(tag?: string): number {
    let n = 0;
    for (const e of enemies) if (e.alive && (tag === undefined || e.tag === tag)) n++;
    return n;
  }

  /** Living enemies within `r` of (x, z). */
  enemiesNear(x: number, z: number, r: number, out: Enemy[] = []): Enemy[] {
    out.length = 0;
    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - x, dz = e.pos.z - z;
      if (dx * dx + dz * dz < r * r) out.push(e);
    }
    return out;
  }

  /**
   * Clear world population (not scripted enemies) within `r` of (x, z) and keep those camps
   * empty for a minute (cutscenes, player respawn points, set pieces).
   */
  clearAround(x: number, z: number, r: number, holdSeconds = 60): number {
    let n = 0;
    for (const p of this.points) {
      const dx = p.def.x - x, dz = p.def.z - z;
      if (dx * dx + dz * dz > (r + p.def.r) * (r + p.def.r)) continue;
      if (p.live) {
        n += p.members.filter((e) => e.alive).length;
        const keep = p.remaining;
        this.streamOut(p);
        p.remaining = Math.max(p.remaining, keep);
      }
      p.blockUntil = this.time + holdSeconds;
    }
    return n;
  }

  /** Cutscenes / the boss: world population streams out and stays out. Scripted ones stay. */
  setSuppressed(on: boolean): void {
    this.suppressed = on;
    if (on) for (const p of this.points) if (p.live) this.streamOut(p);
  }

  /** Remove everything (tests, new game). */
  reset(): void {
    for (const e of [...enemies]) this.quietRemove(e);
    for (const p of this.points) {
      p.members.length = 0;
      p.remaining = p.def.n;
      p.live = false;
      p.refillAt = 0;
      p.blockUntil = 0;
      p.rareDone = false;
    }
    this.scripted.length = 0;
    clearHazards();
    resetTokens();
  }

  /** Summary for the debug overlay. */
  debug(): { live: number; points: number; livePoints: number; scripted: number } {
    return {
      live: this.liveCount, points: this.points.length, livePoints: this.points.filter((p) => p.live).length,
      scripted: this.scripted.filter((e) => e.alive).length,
    };
  }
}

function clampLv(l: number, range: [number, number], elite: boolean, fixed: number): number {
  if (elite) return fixed;
  return Math.max(range[0], Math.min(range[1], l));
}
