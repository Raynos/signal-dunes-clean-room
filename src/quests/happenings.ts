// Happening scheduler: rolls dynamic zone events near the player when nothing scripted is going
// on, runs each as a transient quest, and handles announcements, cooldowns and clean-up.
// Assigned to `G.happenings`.

import { G } from '../core/g';
import type { QuestSystem } from './questSystem';
import type { QuestDef } from './types';
import { HAPPENINGS, HAPPENING_PACING, type HappeningDef, type Site } from './content/happenings';
import { emit, evalCond, inDungeon, playerLevel, playerPos, runActions, toast } from './runtime';
import { CaravanEvent } from './caravanEvent';
import { EVACUATION_WRECK, RoadAftermaths, type EventOutcome, type GlassResidue } from './aftermath';
import { wakeSample } from '../combat/wakes';
import { requestSave } from '../rpg/save';
import { PLAY_HALF } from '../world/zone';

export interface ActiveHappening {
  id: string;
  questId: string;
  name: string;
  site: Site;
  level: number;
  elapsed: number;
}

export interface CaravanIntercept {
  /** Shelter at the end of the approach. */
  site: Site;
  position: Site;
  heading: number;
  seconds: number;
  sheltered: boolean;
  returned?: boolean;
  status: 'moving' | 'saved' | 'missed';
}

const INTERCEPT_SITE = { x: -22, z: -86 };
const INTERCEPT_DURATION = 62;
const INTERCEPT_TRAVEL = 17;
const INTERCEPT_LEAD = { x: 9, z: 17 };
const INTERCEPT_HEADING = Math.atan2(INTERCEPT_LEAD.x, INTERCEPT_LEAD.z);
const WHEEL_LINE = [[0, 0], [4.6, 0], [-4.6, 0], [2.2, 3.8], [-2.2, -3.8], [0, 4.8], [0, -4.8]];
const field = wakeSample();
const makeIntercept = (site: Site, seconds = INTERCEPT_DURATION): CaravanIntercept => ({
  site: { ...site }, position: { x: site.x + INTERCEPT_LEAD.x, z: site.z + INTERCEPT_LEAD.z },
  heading: INTERCEPT_HEADING, seconds, sheltered: false, returned: false, status: 'moving',
});

export class Happenings {
  active: ActiveHappening | null = null;
  get frozen(): boolean { return !!this.active && this.protectedPlay(); }
  caravan: CaravanEvent | null = null;
  private readonly remains = new RoadAftermaths();
  get aftermath() { return this.remains.list; }
  intercept: CaravanIntercept | null = null;
  enabled = true;
  private defs = new Map<string, HappeningDef>();
  private cooldowns: Record<string, number> = {};
  private quiet = HAPPENING_PACING.firstDelay;
  private rollTimer = HAPPENING_PACING.checkEvery;
  private unsubs: (() => void)[] = [];

  private glassResidue(): GlassResidue[] | undefined {
    if (this.active?.id !== 'glassfall') return;
    const seeds: readonly (GlassResidue & { live: boolean })[] = G.worldState?.glassSeeds ?? [];
    return seeds.filter(s => s.live).map(({ x, z, harvested }) => ({ x, z, harvested }));
  }

  constructor(private quests: QuestSystem, private rng: () => number = Math.random) {
    for (const d of HAPPENINGS) this.defs.set(d.id, d);
    const ev = G.events;
    if (ev) {
      this.unsubs.push(ev.on('quest:completed', (p) => this.onEnd(p.id, true)));
      this.unsubs.push(ev.on('quest:failed', (p) => this.onEnd(p.id, false)));
      this.unsubs.push(ev.on('story:flag', ({ flag, value }) => {
        if (flag !== 'sleeper_awake' || !value || G.story?.has('sleeper_defeated') || G.trials?.current) return;
        if (this.active) this.quests.fail(this.active.questId);
        this.intercept = makeIntercept(INTERCEPT_SITE);
        emit('story:cue', { id: 'caravan_intercept', arg: `${INTERCEPT_SITE.x},${INTERCEPT_SITE.z}` });
      }));
    }
  }

  dispose(): void {
    this.caravan?.finish();
    this.remains.reset();
    for (const u of this.unsubs) u();
  }

  list(): HappeningDef[] {
    return [...this.defs.values()];
  }

  /** Why nothing may start right now (null = clear to start). */
  blockedReason(): string | null {
    if (!this.enabled) return 'disabled';
    if (this.active) return 'busy';
    if (G.trials?.current) return 'memory';
    if (this.quests.inSetPiece()) return 'set piece';
    if (G.worldState?.pulpitHoist?.inTransit) return 'windlass';
    if (this.finale()) return 'boss';
    if (inDungeon()) return 'dungeon';
    if (G.dialog?.isOpen) return 'dialog';
    if (G.motor?.state === 'dead') return 'dead';
    if (this.quests.mountedKind === 'singer') return 'riding';
    if (this.quests.currentStep('main_02_lastwater')?.id === 'load') return 'training';
    return null;
  }

  private protectedPlay(): boolean {
    return this.quests.inSetPiece() || !!G.worldState?.pulpitHoist?.inTransit || inDungeon() || !!G.dialog?.isOpen ||
      (this.quests.mountedKind === 'singer' && this.active?.id !== 'singer_surfaces') ||
      G.quests?.currentStep('main_02_lastwater')?.id === 'load';
  }

  private finale(): boolean {
    return !!G.story?.has('boss_active') || !!G.story?.has('lastwater_evacuating') || (!!G.story?.has('sleeper_awake') && !G.story?.has('sleeper_defeated'));
  }

  roadBlocked(road: string): boolean {
    return road === 'east' && this.active?.id === 'raider_toll' && !this.frozen;
  }

  private wagonReturning(id: string): boolean {
    return id === 'caravan_attack' && this.intercept?.status === 'saved' && !this.intercept.returned;
  }

  private eligible(p: Site, level: number): { def: HappeningDef; site: Site }[] {
    const out: { def: HappeningDef; site: Site }[] = [];
    for (const def of this.defs.values()) {
      if ((this.cooldowns[def.id] ?? 0) > 0) continue;
      if (this.wagonReturning(def.id)) continue;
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
    if (!def || this.wagonReturning(id)) return false;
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
    if (def.id === 'caravan_attack') this.caravan = new CaravanEvent(site);
    emit('world:happening', { id: def.id, phase: 'start', name: def.name });
    toast(def.announce.sub, 'info');
    emit('story:cue', { id: `happening:${def.id}`, arg: `${site.x},${site.z}` });
    if (!this.quests.start(q.id, { force: true, silent: true })) {
      this.caravan?.finish();
      this.caravan = null;
      this.active = null;
    } else {
      // A transient quest is excluded from the journal. Remember its site even
      // when the player leaves before earning anything or crossing a checkpoint.
      requestSave();
    }
  }

  private onEnd(questId: string, success: boolean): void {
    const a = this.active;
    if (!a || a.questId !== questId) return;
    const def = this.defs.get(a.id)!;
    const finale = this.finale();
    const caravan = this.caravan;
    const glass = this.glassResidue();
    let outcome: EventOutcome = success ? 'cleared' : 'passed';
    if (a.id === 'caravan_attack') {
      outcome = success ? 'saved' : finale ? 'evacuation' : caravan?.arrived ? 'lost' : 'ignored';
      if (success) {
        G.story?.inc('caravans_saved');
        G.story?.set('caravan_shade_repaired');
        emit('story:cue', { id: 'caravan_saved', arg: `${a.site.x},${a.site.z}` });
      } else if (outcome === 'evacuation') emit('story:cue', { id: 'caravan_evacuation', arg: `${a.site.x},${a.site.z}` });
      else if (outcome === 'lost') emit('story:cue', { id: 'caravan_grounded', arg: `${a.site.x},${a.site.z}` });
      caravan?.finish();
      this.caravan = null;
    }
    this.active = null;
    this.cooldowns[def.id] = def.cooldown;
    this.quiet = HAPPENING_PACING.gap;
    runActions(def.cleanup, { source: `happening:${def.id}` });
    this.remains.add(a.id, a.name, a.site, outcome, true, glass);
    emit('world:happening', { id: def.id, phase: success ? 'end' : 'fail', name: def.name });
    emit('story:cue', { id: `happening_end:${def.id}`, arg: success ? 'success' : 'fail' });
    if (!finale) toast(outcome === 'ignored' ? 'The smoke dies. The road crew is bringing the survivors home.' : success ? def.success : def.fail, success ? 'quest' : 'warn');
    if (success) G.story?.inc(`happening_wins:${def.id}`, 1);
  }

  update(dt: number): void {
    if (G.trials?.current) return;
    this.remains.update(dt);
    this.updateIntercept(dt);
    for (const k of Object.keys(this.cooldowns)) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    const a = this.active;
    if (a) {
      // Its quest vanished under us (a save was loaded mid-event): forget it quietly.
      if (this.quests.status(a.questId) !== 'active') {
        this.active = null;
        this.caravan?.finish();
        this.caravan = null;
        this.cooldowns[a.id] = this.defs.get(a.id)?.cooldown ?? 0;
        return;
      }
      if (!this.frozen) {
        a.elapsed += dt;
        if (this.caravan) {
          const clock = this.quests.defenseClock(a.questId);
          // Transient steps aren't journaled. Continue needs to distinguish
          // a missed call from an interrupted defense with survivors.
          if (clock && !this.caravan.arrived) requestSave();
          this.caravan.update(dt, clock ? 'defend' : 'reach', clock);
        }
      }
      const p = playerPos();
      // Walked away, or a story moment took over: end quietly.
      const gone = p && Math.hypot(p.x - a.site.x, p.z - a.site.z) > HAPPENING_PACING.leash;
      if ((!this.frozen && gone) || this.finale()) this.quests.fail(a.questId);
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

  private updateIntercept(dt: number): void {
    const run = this.intercept;
    if (!run || run.status !== 'moving') return;
    run.seconds = Math.max(0, run.seconds - dt);
    const lead = Math.max(0, 1 - (INTERCEPT_DURATION - run.seconds) / INTERCEPT_TRAVEL);
    const x = run.position.x = run.site.x + INTERCEPT_LEAD.x * lead;
    const z = run.position.z = run.site.z + INTERCEPT_LEAD.z * lead;
    const p = playerPos();
    const riding = this.quests.mountedKind === 'singer';
    const sheltered = !!p && riding && Math.hypot(p.x - x, p.z - z) < 40 &&
      WHEEL_LINE.some(([dx, dz]) => G.wakes?.sample?.(x + dx, z + dz, field).sheltered);
    const stopped = (G.uzur?.phase ?? 0) >= 2;
    if (sheltered || (lead === 0 && stopped)) {
      run.status = 'saved';
      run.sheltered = sheltered;
      G.story?.set('intercept_saved');
      if (sheltered) G.story?.set('intercept_sheltered');
      emit('story:cue', { id: 'caravan_intercept_saved', arg: `${x},${z}` });
      requestSave();
      return;
    }
    if (run.seconds > 0) return;
    run.status = 'missed';
    G.story?.set('intercept_missed');
    this.remains.add(EVACUATION_WRECK, 'Evacuation Wagon', run.position, 'lost');
    emit('story:cue', { id: 'caravan_intercept_missed', arg: `${x},${z}` });
    requestSave();
  }

  serialize(): unknown {
    const a = this.active;
    return { v: 2, cooldowns: { ...this.cooldowns }, quiet: this.quiet, aftermath: this.remains.serialize(),
      unfinished: this.active?.id === 'caravan_attack' ? { site: this.active.site, arrived: !!this.caravan?.arrived } : null,
      unfinishedGlass: this.active?.id === 'glassfall' ? { site: this.active.site, glass: this.glassResidue() } : undefined,
      passing: a && a.id !== 'caravan_attack' && a.id !== 'glassfall' ? { id: a.id, site: { ...a.site } } : undefined,
      intercept: this.intercept,
    };
  }

  deserialize(data: unknown): void {
    const d = data as { cooldowns?: Record<string, number>; quiet?: number; aftermath?: unknown; unfinished?: { site: Site; arrived: boolean };
      unfinishedGlass?: { site: Site; glass: GlassResidue[] }; passing?: { id: string; site: Site }; intercept?: CaravanIntercept } | null;
    this.cooldowns = {};
    for (const [k, v] of Object.entries(d?.cooldowns ?? {})) if (this.defs.has(k)) this.cooldowns[k] = Number(v) || 0;
    this.quiet = Math.max(60, Number(d?.quiet) || 0);
    this.active = null;
    this.caravan?.finish();
    this.caravan = null;
    this.remains.deserialize(d?.aftermath);
    const run = d?.intercept;
    this.intercept = null;
    if (run && Number.isFinite(run.seconds) && Number.isFinite(run.site?.x) && Number.isFinite(run.site?.z) &&
      (run.status === 'moving' || run.status === 'saved' || run.status === 'missed')) {
      this.intercept = { ...makeIntercept(run.site, Math.max(0, Math.min(INTERCEPT_DURATION, run.seconds))),
        status: run.status, sheltered: run.status === 'saved' && run.sheltered === true,
        returned: run.status === 'saved' && (run.returned === true || (run.returned === undefined && !!G.story?.has('game_complete'))) };
      if (Number.isFinite(run.position?.x) && Number.isFinite(run.position?.z)) this.intercept.position = { ...run.position };
      if (Number.isFinite(run.heading)) this.intercept.heading = run.heading;
      if (this.intercept.sheltered) G.story?.set('intercept_sheltered');
      if (this.intercept.returned) G.story?.set('intercept_returned');
    }
    const a = d?.unfinished;
    if (a && Number.isFinite(a.site?.x) && Number.isFinite(a.site?.z)) {
      const caravan = this.defs.get('caravan_attack')!;
      this.remains.add(caravan.id, caravan.name, a.site, this.finale() ? 'evacuation' : a.arrived ? 'lost' : 'ignored', false);
      // A fresh call would replace the still recoverable jars and crew.
      this.cooldowns[caravan.id] = caravan.cooldown;
      this.quiet = Math.max(this.quiet, HAPPENING_PACING.gap);
    }
    const g = d?.unfinishedGlass;
    if (g && Number.isFinite(g.site?.x) && Number.isFinite(g.site?.z) && Array.isArray(g.glass) && g.glass.length) {
      this.remains.add('glassfall', 'Glassfall', g.site, 'passed', false, g.glass);
      this.cooldowns.glassfall = this.defs.get('glassfall')!.cooldown;
    }
    // These encounters have gone by while the courier was away. A return
    // visit can still find their traces, without a win or another invitation.
    const p = d?.passing;
    const def = p && this.defs.get(p.id);
    if (p && def && def.id !== 'caravan_attack' && def.id !== 'glassfall' &&
      Number.isFinite(p.site?.x) && Number.isFinite(p.site?.z) &&
      Math.abs(p.site.x) <= PLAY_HALF && Math.abs(p.site.z) <= PLAY_HALF) {
      this.remains.add(def.id, def.name, { x: p.site.x, z: p.site.z }, 'passed', false);
      this.cooldowns[def.id] = def.cooldown;
      this.quiet = Math.max(this.quiet, HAPPENING_PACING.gap);
    }
    G.weather?.setEvent?.('clear', 0);
  }

  reset(): void {
    this.cooldowns = {};
    this.quiet = HAPPENING_PACING.firstDelay;
    this.active = null;
    this.caravan?.finish();
    this.caravan = null;
    this.remains.reset();
    this.intercept = null;
  }
}
