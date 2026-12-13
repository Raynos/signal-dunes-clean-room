import { G } from '../core/g';
import { findOpenGround, onTerrain, type Spot } from '../core/openGround';
import { clamp } from '../core/math';
import { raycastWorld } from '../core/physics';
import { ELITES } from '../world/cast';
import { SLEEPER } from '../world/zone';
import { actorIs } from '../quests/runtime';
import type { Rpg } from './rpg';
import { beginMemorySave, endMemorySave, registerSave, requestSave, saveGame } from './save';
import type { Combat } from '../combat/combat';

export type MemoryFight = 'rusk' | 'cantor' | 'uzur';
export type MemoryId = MemoryFight | 'relay';
export interface MemoryRecord { attempts: number; clears: number; best: number | null; waterUsed: number }
export interface MemoryRun {
  id: MemoryId;
  fight: MemoryFight;
  elapsed: number;
  stage: 'fight' | 'handoff';
  won: number;
  total: number;
  waterBudget: number;
}
export interface MemoryResult { id: MemoryId; outcome: 'cleared' | 'lost' | 'left'; elapsed: number; won: number; waterUsed: number }

const FIGHTS: readonly MemoryFight[] = ['rusk', 'cantor', 'uzur'];
export const MEMORY_NAMES: Readonly<Record<MemoryId, string>> = {
  rusk: 'Captain Rusk at the Red Gate', cantor: 'The Cantor in the Undercroft', uzur: 'Uzur-Tor, the Mountain That Walks', relay: 'Three fights, one waterskin',
};
const RUSK = ELITES.find((e) => e.id === 'captain_rusk')!;
const RUSK_TAG = 'memory_rusk';

type RpgSnapshot = ReturnType<Rpg['captureMemory']>;
type Place = { x: number; y: number; z: number; yaw: number };
interface Snapshot {
  place: Place;
  respawn: { x: number; z: number; yaw: number } | null;
  rpg: RpgSnapshot;
  story: unknown;
  weather: unknown;
  uzur: unknown;
  projectileMark: number;
  healthAtEntry: number;
}

/** Re-enter cleared arenas under the gear you earned. A relay carries health and water as-is. */
export class Memories {
  current: MemoryRun | null = null;
  records: Partial<Record<MemoryId, MemoryRecord>> = {};
  last: MemoryResult | null = null;
  readonly names = MEMORY_NAMES;
  private snapshot: Snapshot | null = null;
  private transition = 0;
  private rusk: { id: number } | null = null;
  private returnOnReload: Place | null = null;
  private restoreSinger: (() => void) | null = null;

  constructor() {
    registerSave('memories', { save: () => ({ records: this.records, last: this.last, returnOnReload: this.returnOnReload }), load: (d, ctx) => this.load(d, ctx.sameWorld), reset: () => this.load(null) });
    G.events?.on('actor:died', ({ actor }) => {
      if (this.current?.fight === 'rusk' && this.rusk?.id === actor.id) this.winFight();
      if (this.current?.fight === 'cantor' && actorIs(actor, 'cantor')) this.winFight();
    });
    G.events?.on('boss:defeated', () => { if (this.current?.fight === 'uzur') this.winFight(); });
    G.events?.on('player:died', () => {
      if (!this.current) return;
      queueMicrotask(() => {
        if (!this.current) return;
        const spent = this.waterUsed();
        G.player?.respawn?.();
        this.finish('lost', spent);
      });
    });
  }

  get available(): readonly MemoryId[] { return G.story?.has('game_complete') ? [...FIGHTS, 'relay'] : []; }

  private entryBlock(): string | null {
    const notice = G.happenings?.active;
    if (notice) return `“${notice.name}” is still active on the road. Return to the rubbing when it ends.`;
    if (G.combat?.inCombat) return 'Settle the fight nearby before entering a memory.';
    if (G.camels?.riding || G.singer?.hasPlayer) return 'Dismount before touching the rubbing.';
    if (G.dungeon?.inside) return 'Return to Onnoway’s wall in Lastwater.';
    if (!G.motor || !G.rpg || G.rpg.hp <= 0) return 'The rubbing needs a living hand.';
    return null;
  }

  menu(): boolean {
    if (!this.available.length) return false;
    const reason = this.entryBlock();
    return !!G.dialog?.startLocal?.('onnoway', 'Per Onnoway', 'Archivist of the Spires',
      reason ?? 'A rubbing keeps the shape, even after the stone is gone. Press a hand to a fight you remember.',
      [
        ...(reason ? [] : this.available.map((id) => ({ text: MEMORY_NAMES[id], tag: 'quest', run: () => this.start(id) }))),
        { text: 'Put the rubbing down.', tag: 'leave' },
      ]);
  }

  start(id: MemoryId): boolean {
    if (this.current || !this.available.includes(id)) return false;
    const reason = this.entryBlock();
    if (reason) {
      G.events?.emit('ui:toast', { text:reason, kind:'info' });
      return false;
    }
    const m = G.motor;
    const safe = this.place(m.pos.x, m.pos.y, m.pos.z, m.yaw, 6);
    if (!safe) return false;
    const previous = this.records[id];
    const rollback = () => {
      if (previous) this.records[id] = previous;
      else delete this.records[id];
    };
    const record = previous ?? { attempts: 0, clears: 0, best: null, waterUsed: 0 };
    this.records[id] = { ...record, attempts: record.attempts + 1 };
    this.returnOnReload = safe;
    if (!beginMemorySave()) {
      rollback();
      this.returnOnReload = null;
      return false;
    }
    const respawn = G.player?.respawnPoint;
    this.snapshot = {
      place: safe, respawn: respawn ? { x: respawn.x, z: respawn.z, yaw: G.player.respawnYaw } : null,
      rpg: G.rpg.captureMemory(), story: structuredClone(G.story?.serialize()), weather: structuredClone(G.weather?.serialize()),
      uzur: structuredClone(G.uzur?.serialize?.()),
      projectileMark: G.projectiles?.mark?.() ?? 0, healthAtEntry: G.rpg.hp,
    };
    const fight = id === 'relay' ? FIGHTS[0] : id;
    const waterBudget = G.rpg.waterskin.max;
    this.current = { id, fight, elapsed: 0, stage: 'fight', won: 0, total: id === 'relay' ? FIGHTS.length : 1, waterBudget };
    this.restoreSinger = G.singer?.forkMemory?.() ?? null;
    G.rpg.setHp(G.rpg.maxHp);
    G.rpg.refillWaterskin();
    G.spawner?.setSuppressed?.(true);
    if (!this.enter(fight)) {
      rollback();
      this.finish('left', 0, false);
      saveGame();
      return false;
    }
    G.events?.emit('story:cue', { id: 'memory_started', arg: id });
    return true;
  }

  private enter(fight: MemoryFight): boolean {
    const m = G.motor;
    if (!m) return false;
    G.input?.consume?.('interact');
    const c = G.combat as Combat;
    c?.cancelInput?.();
    c?.setStance?.('none', true);
    G.rpg?.setHp?.(Math.max(1, G.rpg.hp));
    if (G.player) G.player.invulnTime = Math.max(G.player.invulnTime || 0, 2.4);
    let spot: Place | null = null;
    let pitch = -0.04;
    if (fight === 'rusk') {
      const x = RUSK.x - 15, z = RUSK.z - 1.7;
      spot = this.place(x, G.terrain.heightAt(x, z), z, -Math.PI / 2, 8);
      if (!spot) return false;
      m.teleport(spot.x, spot.y, spot.z, spot.yaw);
      const result = G.spawner?.spawnGroup?.('captain_rusk', 1, RUSK.x, RUSK.z, 0, { level: 12, tag: RUSK_TAG, rank: 'elite', leash: 34, aggro: true });
      this.rusk = result?.[0] ?? null;
      if (!this.rusk) return false;
    } else if (fight === 'cantor') {
      if (!G.dungeon?.beginCantorMemory?.()) return false;
      spot = { x: m.pos.x, y: m.pos.y, z: m.pos.z, yaw: m.yaw };
    } else {
      if (!G.uzur?.restore || !G.uzur?.startFight) return false;
      // Arrive on sand which can receive the first broadside, clear of the rock shoulder.
      const x = SLEEPER.x - 77, z = SLEEPER.z + 56;
      const broadside = (p: Spot) => onTerrain(p) && !!G.singer?.canCallAt?.(p.x, p.z);
      const fallback = { x:SLEEPER.x - 66, z:SLEEPER.z + 48 };
      spot = this.place(x, G.terrain.heightAt(x, z), z, -0.9, 10, broadside)
        ?? this.place(fallback.x, G.terrain.heightAt(fallback.x, fallback.z), fallback.z, -0.8, 9);
      if (!spot) return false;
      m.teleport(spot.x, spot.y, spot.z, spot.yaw);
      G.story?.set('boss_active', true);
      G.weather?.lock?.('boss', 3600);
      if (!G.rpg?.countItem?.('signal_heart')) G.rpg?.addItem?.('signal_heart', 1);
      G.uzur.restore({ state: 'awake', broken: [], x: SLEEPER.x, z: SLEEPER.z, yaw: 0.2 }, true);
      G.uzur.startFight();
      const view = this.mountainEntryView(spot);
      spot.yaw = m.yaw = view.yaw;
      pitch = view.pitch;
    }
    (G.cam as typeof G.cam & { snap?: (yaw: number, pitch: number) => void })?.snap?.(m.yaw, pitch);
    const entry = spot;
    G.interact?.add?.({ id: 'leave_memory', kind: 'memory', group: 'memory', x: entry.x, y: entry.y, z: entry.z, radius: 2.8, prompt: 'Leave the memory', onUse: () => this.exit() });
    return true;
  }

  private mountainEntryView(spot: Place): { yaw: number; pitch: number } {
    const line = G.singer?.previewPass?.(spot.x, spot.z);
    const eye = spot.y + 1.6;
    const toward = (x: number, y: number, z: number) => ({
      yaw: Math.atan2(spot.x - x, spot.z - z),
      pitch: clamp(Math.atan2(y - eye, Math.hypot(x - spot.x, z - spot.z)), -.14, .23),
    });
    if (line) {
      // Frame the arriving broadside before it reaches the courier. The
      // nearer aim points remain available beside the steep shoulder.
      for (const lead of [31, 24, 16]) {
        const x = line.x - lead * line.dx, z = line.z - lead * line.dz;
        const y = G.terrain.heightAt(x, z) + 3.7;
        const dx = x - spot.x, dy = y - eye, dz = z - spot.z;
        const distance = Math.hypot(dx, dy, dz);
        if (distance < .1) continue;
        if (!raycastWorld(spot.x, eye, spot.z, dx / distance, dy / distance, dz / distance, distance - .1).hit) {
          return toward(x, y, z);
        }
      }
      return toward(line.x, G.terrain.heightAt(line.x, line.z) + 3.7, line.z);
    }
    const body = G.uzur?.root;
    return body ? toward(body.x, body.y + 30, body.z) : { yaw: spot.yaw, pitch: -.04 };
  }

  /** Keep the current budget and carry the same health into the next handoff. */
  private winFight(): void {
    const run = this.current;
    if (!run || run.stage !== 'fight') return;
    run.won++;
    run.stage = 'handoff';
    this.transition = run.fight === 'uzur' ? 8 : 3;
    G.events?.emit('story:cue', { id: 'memory_round_cleared', arg: run.fight });
  }

  update(dt: number): void {
    const run = this.current;
    if (!run) return;
    if (run.stage === 'fight') { run.elapsed += dt; return; }
    this.transition -= dt;
    if (this.transition > 0) return;
    if (run.won === run.total) { this.finish('cleared'); return; }
    this.clearFight(run.fight);
    G.spawner?.setSuppressed?.(true);
    run.fight = FIGHTS[run.won];
    run.stage = 'fight';
    if (!this.enter(run.fight)) this.finish('left');
  }

  exit(): boolean {
    if (!this.current) return false;
    if (G.player?.alive === false) G.player.respawn?.();
    this.finish('left');
    return true;
  }

  private waterUsed(): number {
    return Math.max(0, (this.current?.waterBudget ?? 0) - (G.rpg?.waterskin?.charges ?? 0));
  }

  private clearFight(fight: MemoryFight): void {
    if (fight === 'rusk') { G.spawner?.despawnTag?.(RUSK_TAG); this.rusk = null; }
    else if (fight === 'cantor') G.dungeon?.endCantorMemory?.();
    else {
      G.singer?.releasePlayer?.('memory ended');
      G.uzur?.endMemory?.();
      if (this.snapshot?.uzur) G.uzur?.restore?.(this.snapshot.uzur, true);
    }
    G.projectiles?.clear?.(this.snapshot?.projectileMark);
    G.wakes?.clear?.();
    (G.combat as Combat)?.cancelInput?.();
    G.motor?.cancelGrapple?.();
    G.motor?.setExternal?.(false);
    G.interact?.remove?.('leave_memory');
  }

  private finish(outcome: MemoryResult['outcome'], spent = this.waterUsed(), record = true): void {
    const run = this.current;
    const original = this.snapshot;
    if (!run || !original) return;
    const result: MemoryResult = { id: run.id, outcome, won: run.won, elapsed: run.elapsed, waterUsed: spent };
    this.clearFight(run.fight);
    G.story?.deserialize(original.story);
    G.rpg?.restoreMemory(original.rpg);
    G.rpg?.setHp(original.healthAtEntry);
    G.weather?.deserialize?.(original.weather);
    this.restoreSinger?.();
    this.restoreSinger = null;
    G.spawner?.setSuppressed?.(false);
    if (original.respawn) G.player?.setRespawn?.(original.respawn.x, original.respawn.z, original.respawn.yaw);
    const { x, y, z, yaw } = original.place;
    const safe = this.place(x, y, z, yaw, 5) ?? original.place;
    G.motor?.teleport(safe.x, safe.y, safe.z, safe.yaw);
    (G.cam as typeof G.cam & { snap?: (yaw: number, pitch: number) => void })?.snap?.(safe.yaw, -0.06);
    this.current = null;
    this.snapshot = null;
    this.returnOnReload = null;
    endMemorySave();
    if (!record) return;
    const r = this.records[run.id];
    if (r && outcome === 'cleared') {
      r.clears++;
      if (r.best === null || run.elapsed < r.best) {
        r.best = Math.round(run.elapsed * 100) / 100;
        r.waterUsed = spent;
      }
    }
    this.last = result;
    G.events?.emit('story:cue', { id: 'memory_ended', arg: outcome });
    G.events?.emit('ui:toast', { text: outcome === 'cleared' ? 'The memory closes. Your time is on the rubbing.' : 'You lower your hand from the rubbing.', kind: 'info' });
    requestSave();
  }

  private place(x: number, y: number, z: number, yaw: number, r: number, accept = onTerrain): Place | null {
    if (!G.physics) return { x, y, z, yaw };
    const s = findOpenGround(x, y, z, r, 0, accept);
    return s ? { ...s, yaw } : null;
  }

  private load(data: unknown, sameWorld = false): void {
    const d = data as { records?: Partial<Record<MemoryId, MemoryRecord>>; last?: MemoryResult; returnOnReload?: Place } | null;
    this.records = {};
    for (const id of [...FIGHTS, 'relay'] as const) {
      const r = d?.records?.[id];
      if (!r || !Number.isFinite(r.attempts) || !Number.isFinite(r.clears)) continue;
      this.records[id] = { attempts: Math.max(0, r.attempts), clears: Math.max(0, r.clears), best: Number.isFinite(r.best) ? Math.max(0, r.best!) : null, waterUsed: Math.max(0, Number(r.waterUsed) || 0) };
    }
    this.last = d?.last && d.last.id in MEMORY_NAMES && Number.isFinite(d.last.elapsed) ? d.last : null;
    const p = d?.returnOnReload;
    if (sameWorld && G.story?.has('game_complete') && p && [p.x, p.y, p.z, p.yaw].every(Number.isFinite)) {
      const s = this.place(p.x, p.y, p.z, p.yaw, 6);
      if (s) G.motor?.teleport(s.x, s.y, s.z, s.yaw);
    }
  }
}
