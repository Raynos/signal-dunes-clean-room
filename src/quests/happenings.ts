// Happening scheduler: rolls dynamic zone events near the player when nothing scripted is going
// on, runs each as a transient quest, and handles announcements, cooldowns and clean-up.
// Assigned to `G.happenings`.

import { G } from '../core/g';
import type { QuestSystem } from './questSystem';
import type { QuestDef } from './types';
import { HAPPENINGS, HAPPENING_PACING, type HappeningDef, type Site } from './content/happenings';
import { emit, evalCond, inDungeon, playerLevel, playerPos, runActions, toast } from './runtime';

export interface ActiveHappening {
  id: string;
  questId: string;
  name: string;
  site: Site;
  level: number;
  elapsed: number;
}

export class Happenings {
  active: ActiveHappening | null = null;
  enabled = true;
  private defs = new Map<string, HappeningDef>();
  private cooldowns: Record<string, number> = {};
  private quiet = HAPPENING_PACING.firstDelay;
  private rollTimer = HAPPENING_PACING.checkEvery;
  private unsubs: (() => void)[] = [];

  constructor(private quests: QuestSystem, private rng: () => number = Math.random) {
    for (const d of HAPPENINGS) this.defs.set(d.id, d);
    const ev = G.events;
    if (ev) {
      this.unsubs.push(ev.on('quest:completed', (p) => this.onEnd(p.id, true)));
      this.unsubs.push(ev.on('quest:failed', (p) => this.onEnd(p.id, false)));
    }
  }

  dispose(): void {
    for (const u of this.unsubs) u();
  }

  list(): HappeningDef[] {
    return [...this.defs.values()];
  }

  /** Why nothing may start right now (null = clear to start). */
  blockedReason(): string | null {
    if (!this.enabled) return 'disabled';
    if (this.active) return 'busy';
    if (this.quests.inSetPiece()) return 'set piece';
    if (G.story?.has('boss_active')) return 'boss';
    if (inDungeon()) return 'dungeon';
    if (G.dialog?.isOpen) return 'dialog';
    if (G.motor?.state === 'dead') return 'dead';
    if (this.quests.mountedKind === 'singer') return 'riding';
    return null;
  }

  private eligible(p: Site, level: number): { def: HappeningDef; site: Site }[] {
    const out: { def: HappeningDef; site: Site }[] = [];
    for (const def of this.defs.values()) {
      if ((this.cooldowns[def.id] ?? 0) > 0) continue;
      if (level < def.levels[0] || level > def.levels[1]) continue;
      if (!evalCond(def.requires)) continue;
      const site = def.site(p, level, this.rng);
      if (site) out.push({ def, site });
    }
    return out;
  }

  /** Start a happening now (debug / scripted). Ignores pacing but not the scripted-scene block. */
  trigger(id: string, site?: Site): boolean {
    const def = this.defs.get(id);
    if (!def) return false;
    const reason = this.blockedReason();
    if (reason && reason !== 'disabled') return false;
    const p = playerPos();
    const level = playerLevel();
    const s = site ?? (p ? def.site({ x: p.x, z: p.z }, level, this.rng) : null);
    if (!s) return false;
    this.begin(def, s, level);
    return true;
  }

  private begin(def: HappeningDef, site: Site, level: number): void {
    const body = def.build(site, level);
    const q: QuestDef = {
      id: `hap_${def.id}`, kind: 'happening', title: def.name, level, region: 'zone', transient: true, ...body,
    };
    this.quests.register(q);
    this.active = { id: def.id, questId: q.id, name: def.name, site, level, elapsed: 0 };
    emit('world:happening', { id: def.id, phase: 'start', name: def.name });
    emit('ui:banner', { title: def.announce.title, sub: def.announce.sub, kind: 'quest' });
    emit('story:cue', { id: `happening:${def.id}`, arg: `${site.x},${site.z}` });
    if (!this.quests.start(q.id, { force: true, silent: true })) this.active = null;
  }

  private onEnd(questId: string, success: boolean): void {
    const a = this.active;
    if (!a || a.questId !== questId) return;
    const def = this.defs.get(a.id)!;
    this.active = null;
    this.cooldowns[def.id] = def.cooldown;
    this.quiet = HAPPENING_PACING.gap;
    runActions(def.cleanup, { source: `happening:${def.id}` });
    emit('world:happening', { id: def.id, phase: success ? 'end' : 'fail', name: def.name });
    emit('story:cue', { id: `happening_end:${def.id}`, arg: success ? 'success' : 'fail' });
    toast(success ? def.success : def.fail, success ? 'quest' : 'warn');
    if (success) G.story?.inc(`happening_wins:${def.id}`, 1);
  }

  update(dt: number): void {
    for (const k of Object.keys(this.cooldowns)) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    const a = this.active;
    if (a) {
      // Its quest vanished under us (a save was loaded mid-event): forget it quietly.
      if (this.quests.status(a.questId) !== 'active') {
        this.active = null;
        this.cooldowns[a.id] = this.defs.get(a.id)?.cooldown ?? 0;
        return;
      }
      a.elapsed += dt;
      const p = playerPos();
      // Walked away, or a story moment took over: end quietly.
      const gone = p && Math.hypot(p.x - a.site.x, p.z - a.site.z) > HAPPENING_PACING.leash;
      if (gone || this.quests.inSetPiece() || G.story?.has('boss_active')) this.quests.fail(a.questId);
      return;
    }
    this.quiet = Math.max(0, this.quiet - dt);
    this.rollTimer -= dt;
    if (this.rollTimer > 0) return;
    this.rollTimer = HAPPENING_PACING.checkEvery;
    if (this.quiet > 0 || this.blockedReason()) return;
    if (this.rng() > HAPPENING_PACING.chance) return;
    const p = playerPos();
    if (!p) return;
    const level = playerLevel();
    const options = this.eligible({ x: p.x, z: p.z }, level);
    if (!options.length) return;
    let total = 0;
    for (const o of options) total += o.def.weight;
    let r = this.rng() * total;
    for (const o of options) {
      r -= o.def.weight;
      if (r <= 0) {
        this.begin(o.def, o.site, level);
        return;
      }
    }
  }

  serialize(): unknown {
    return { v: 1, cooldowns: { ...this.cooldowns }, quiet: this.quiet };
  }

  deserialize(data: unknown): void {
    const d = data as { cooldowns?: Record<string, number>; quiet?: number } | null;
    this.cooldowns = {};
    for (const [k, v] of Object.entries(d?.cooldowns ?? {})) if (this.defs.has(k)) this.cooldowns[k] = Number(v) || 0;
    this.quiet = Math.max(60, Number(d?.quiet) || 0);
    this.active = null;
  }

  reset(): void {
    this.cooldowns = {};
    this.quiet = HAPPENING_PACING.firstDelay;
    this.active = null;
  }
}
