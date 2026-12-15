// Quest runtime: owns quest state, tracks objectives from the event bus, runs step actions and
// rewards, and serves the HUD (tracker, waypoints, NPC markers, journal). Assigned to `G.quests`.

import { G } from '../core/g';
import type { GameEvents } from '../core/events';
import { DRY_RUN } from '../world/dryRun';
import { ELITES } from '../world/cast';
import { POI, BIOMES, TOWN } from '../world/zone';
import { IMRA_WRECK, IMRA_WRECK_APPROACH } from '../world/wreckOpening';
import type {
  EventMatch, MountKind, Objective, QuestDef, QuestKind, QuestStatus, SpawnAction, Step, TalkObj,
} from './types';
import {
  actorArchetype, actorIs, despawnTag, doSpawn, emit, evalCond, fieldOk, grantRewards, grantXp, inArea,
  inv, isEnemy, npcHome, onTop, payloadMatches, playerPos, runActions, spotOf, toast,
} from './runtime';
import { mainChapterXp, mainStepXp, migratedMainXp, sideXp } from './xp';

export interface TrackerObjective {
  text: string;
  have: number;
  need: number;
  done: boolean;
  optional: boolean;
}

export interface TrackerEntry {
  questId: string;
  title: string;
  kind: QuestKind;
  stepTitle: string;
  objectives: TrackerObjective[];
  /** Seconds left on a timed step. */
  timeLeft?: number;
}

export interface Waypoint {
  /** Index of the next Dry Run gate, present only while the clock is armed. */
  raceGate?: number;
  sightline?: boolean;
  /** Reach this intermediate stop before the objective can be attempted. */
  approach?: boolean;
  x: number;
  y?: number;
  z: number;
  near?: number;
  label: string;
  kind: QuestKind;
  questId: string;
}

export interface JournalEntry {
  id: string;
  title: string;
  kind: QuestKind;
  summary: string;
  level: number;
  chapter?: number;
  region?: string;
  status: QuestStatus;
  tracked: boolean;
  /** Steps reached so far, oldest first; the last one is current while active. */
  steps: { title: string; journal: string; done: boolean }[];
  objectives: TrackerObjective[];
  completions: number;
}

export interface TalkRef {
  questId: string;
  kind: QuestKind;
  index: number;
  obj: TalkObj;
  open: boolean;
  direct: boolean;
}

type List = 's' | 'x'; // current step objectives / quest-wide extras

interface QState {
  id: string;
  status: 'active' | 'done' | 'failed';
  step: number;
  prog: number[];
  xprog: number[];
  /** Distinct interact ids per objective key, for wildcard interacts. */
  seen: Record<string, string[]>;
  /** Scripted members defeated in this step, keyed by spawn tag and species. */
  fallen: Record<string, number>;
  stepTime: number;
  defendOut: number;
  waves: Record<number, number>;
  bonus: Record<string, true>;
  runs: number;
  misses: Record<string, number>;
  /** Not saved. */
  pending: SpawnAction[];
  stepTags: Set<string>;
  tags: Set<string>;
  lastSecond: number;
}

const BASE_EVENTS: (keyof GameEvents)[] = [
  'actor:died', 'world:interact', 'world:discover', 'story:flag', 'mount:on', 'mount:off', 'player:died',
  'rpg:inventory', 'rpg:loot', 'rpg:levelup', 'quest:completed',
];

const POS_HZ = 5;

export class QuestSystem {
  private defs = new Map<string, QuestDef>();
  private states = new Map<string, QState>();
  /** Pinned non-main quests shown in the tracker (most recent last). */
  tracked: string[] = [];
  mainTracked = true;
  // A deliberate Journal selection takes precedence over automatically
  // tracked jobs. Main resumes when the chosen side story ends.
  focusId: string | null = null;
  private discovered = new Set<string>();
  private mounted: MountKind | null = null;
  private listened = new Set<string>();
  private unsubs: (() => void)[] = [];
  private queue = new Set<string>();
  private flushing = false;
  private dirty = false;
  private posTimer = 0;
  private suspendStarts = false;
  maxTracked = 3;

  constructor(defs: QuestDef[] = []) {
    for (const e of BASE_EVENTS) this.listen(e);
    this.register(defs);
  }

  dispose(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.listened.clear();
  }

  // -------------------------------------------------------------------------------------------
  // Registry
  // -------------------------------------------------------------------------------------------

  register(defs: QuestDef | QuestDef[]): void {
    for (const d of Array.isArray(defs) ? defs : [defs]) {
      const cur = this.states.get(d.id);
      if (cur && cur.status === 'active' && this.defs.get(d.id) !== d) {
        console.warn(`[quests] re-registering active quest ${d.id}`);
      }
      this.defs.set(d.id, d);
      for (const m of eventsOf(d)) this.listen(m);
    }
    this.schedule('*');
    this.flush();
  }

  def(id: string): QuestDef | undefined {
    return this.defs.get(id);
  }

  allDefs(): QuestDef[] {
    return [...this.defs.values()];
  }

  private listen(type: keyof GameEvents): void {
    if (this.listened.has(type) || !G.events) return;
    this.listened.add(type);
    this.unsubs.push(G.events.on(type, (p: any) => this.onEvent(type, p)));
  }

  // -------------------------------------------------------------------------------------------
  // State queries
  // -------------------------------------------------------------------------------------------

  status(id: string): QuestStatus {
    return this.states.get(id)?.status ?? 'none';
  }
  isActive(id: string): boolean {
    return this.status(id) === 'active';
  }
  isDone(id: string): boolean {
    return this.status(id) === 'done';
  }
  completions(id: string): number {
    return this.states.get(id)?.runs ?? 0;
  }
  stepIndex(id: string): number {
    const st = this.states.get(id);
    return st && st.status === 'active' ? st.step : -1;
  }
  stepIndexOf(id: string, stepId: string): number {
    const d = this.defs.get(id);
    const i = d ? d.steps.findIndex((s) => s.id === stepId) : -1;
    if (i < 0) console.warn(`[quests] unknown step ${id}/${stepId}`);
    return i < 0 ? 0 : i;
  }
  currentStep(id: string): Step | undefined {
    const st = this.states.get(id);
    if (!st || st.status !== 'active') return undefined;
    return this.defs.get(id)?.steps[st.step];
  }

  // Wave spawns pause when a defender runs outside the post. Give the
  // world and HUD that same clock, including the grace period to get back.
  defenseClock(id: string) {
    const st = this.states.get(id);
    const objectives = this.currentStep(id)?.objectives;
    if (!st || !objectives) return;
    for (let i = 0; i < objectives.length; i++) {
      const o = objectives[i];
      if (o.type === 'defend') return {
        elapsed: st.prog[i],
        returnIn: st.defendOut > 0 ? Math.max(0, (o.grace ?? 6) - st.defendOut) : undefined,
        waves: o.waves,
      };
    }
  }
  objectiveDone(id: string, index: number): boolean {
    const st = this.states.get(id);
    return !!st && st.status === 'active' && index >= 0 && index < this.objs(st, 's').length && this.objDone(st, 's', index);
  }

  interacted(id: string, objective: string): boolean {
    const st = this.states.get(id);
    if (!st || st.status !== 'active') return false;
    // Exact posts use objective progress. Only wildcard groups need a
    // record of individual IDs. Both must stay down across Continue.
    return Object.values(st.seen).some(ids => ids.includes(objective)) ||
      this.objs(st, 's').some((o, i) => o.type === 'interact' && o.id === objective && this.objDone(st, 's', i));
  }
  active(): QuestDef[] {
    const out: QuestDef[] = [];
    for (const st of this.states.values()) if (st.status === 'active') out.push(this.defs.get(st.id)!);
    return out.filter(Boolean);
  }
  /** True while any active step is a scripted set piece (happenings stay away). */
  inSetPiece(): boolean {
    for (const st of this.states.values()) {
      if (st.status !== 'active') continue;
      if (this.defs.get(st.id)?.steps[st.step]?.setPiece) return true;
    }
    return false;
  }

  canStart(id: string): boolean {
    const d = this.defs.get(id);
    if (!d) return false;
    const s = this.status(id);
    if (s === 'active') return false;
    if (s === 'done' && !d.repeatable) return false;
    return evalCond(d.requires);
  }

  // -------------------------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------------------------

  start(id: string, opts: { force?: boolean; silent?: boolean } = {}): boolean {
    const d = this.defs.get(id);
    if (!d) {
      console.warn(`[quests] start: unknown quest ${id}`);
      return false;
    }
    if (this.status(id) === 'active') return false;
    if (!opts.force && !this.canStart(id)) return false;
    const prev = this.states.get(id);
    const st: QState = {
      id, status: 'active', step: 0, prog: [], xprog: (d.extras ?? []).map(() => 0), seen: {}, fallen: {}, stepTime: 0,
      defendOut: 0, waves: {}, bonus: {}, runs: prev?.runs ?? 0, misses: {}, pending: [], stepTags: new Set(),
      tags: new Set(), lastSecond: -1,
    };
    this.states.set(id, st);
    if (d.kind !== 'main' && d.kind !== 'happening') this.track(id, true);
    emit('quest:started', { id, title: d.title, kind: d.kind });
    if (!opts.silent) {
      if (d.kind === 'main') emit('ui:banner', { title: d.title, sub: d.chapter ? `The Long Signal · Chapter ${d.chapter}` : 'Main Quest', kind: 'quest' });
      else if (d.kind === 'side') emit('ui:banner', { title: d.title, sub: 'New Quest', kind: 'quest' });
    }
    this.enterStep(st, 0);
    this.flush();
    return true;
  }

  abandon(id: string): boolean {
    const d = this.defs.get(id);
    const st = this.states.get(id);
    if (!d || !st || st.status !== 'active' || d.kind === 'main') return false;
    this.despawnAll(st);
    if (st.runs > 0) st.status = 'done';
    else this.states.delete(id);
    this.track(id, false);
    emit('quest:failed', { id, title: d.title });
    this.dirty = true;
    return true;
  }

  fail(id: string, reason?: string): void {
    const d = this.defs.get(id);
    const st = this.states.get(id);
    if (!d || !st || st.status !== 'active') return;
    st.status = 'failed';
    this.despawnAll(st);
    this.track(id, false);
    if (reason) toast(reason, 'warn');
    emit('quest:failed', { id, title: d.title });
    this.dirty = true;
  }

  /** Debug / scripted: complete the current step as if its objectives were met. */
  advance(id: string): void {
    const st = this.states.get(id);
    if (st?.status === 'active') this.completeStep(st);
    this.flush();
  }

  /** Debug: run every remaining step to the end. */
  complete(id: string): void {
    let guard = 100;
    while (this.status(id) === 'active' && guard-- > 0) this.advance(id);
  }

  follow(id: string): boolean {
    const def = this.defs.get(id);
    if (!def || def.kind === 'happening' || !this.isActive(id)) return false;
    this.focusId = def.kind === 'main' ? null : id;
    this.track(id, true);
    return true;
  }

  track(id: string, on: boolean): void {
    if (!on && this.focusId === id) this.focusId = null;
    const d = this.defs.get(id);
    if (d?.kind === 'main') this.mainTracked = on;
    this.tracked = this.tracked.filter((t) => t !== id);
    if (on && d && d.kind !== 'main') {
      this.tracked.push(id);
      while (this.tracked.length > this.maxTracked) {
        const index = this.tracked.findIndex(t => t !== this.focusId);
        this.tracked.splice(Math.max(0, index), 1);
      }
    }
    this.dirty = true;
  }

  // -------------------------------------------------------------------------------------------
  // Steps
  // -------------------------------------------------------------------------------------------

  private enterStep(st: QState, idx: number): void {
    const d = this.defs.get(st.id)!;
    const step = d.steps[idx];
    st.step = idx;
    st.prog = step.objectives.map(() => 0);
    st.stepTime = 0;
    st.fallen = {};
    st.defendOut = 0;
    st.waves = {};
    st.pending = [];
    st.stepTags = new Set();
    st.lastSecond = -1;
    for (const k of Object.keys(st.seen)) if (k.startsWith('s')) delete st.seen[k];
    emit('quest:step', { id: st.id, step: idx, title: step.title });
    runActions(step.onStart, this.ctx(st));
    // Chapter ten awards no step XP. A change of scene still needs to survive
    // page-hide, independently of loot, effects or a later talk. The initial
    // step can be created on the title screen before Continue has loaded.
    if (idx > 0 && !d.transient) G.rpg?.requestSave?.();
    this.dirty = true;
    this.schedule(st.id);
  }

  private ctx(st: QState) {
    return {
      source: `quest:${st.id}`,
      onSpawn: (a: SpawnAction) => { st.stepTags.add(a.tag); st.tags.add(a.tag); },
      defer: (a: SpawnAction) => { st.pending.push(a); },
    };
  }

  private completeStep(st: QState): void {
    const d = this.defs.get(st.id)!;
    const step = d.steps[st.step];
    runActions(step.onComplete, this.ctx(st));
    if (d.id === 'side_dry_run' && step.id === 'run') {
      const run = Math.round(st.stepTime * 100) / 100;
      const best = Number(G.story?.get('dry_run_best')) || Infinity;
      if (run > 0) {
        G.story?.set('dry_run_last', run);
        if (run < best) G.story?.set('dry_run_best', run);
      }
      G.story?.set('dry_run_retry', false);
      G.rpg?.requestSave?.();
    }
    if (d.kind === 'main') grantXp(step.xp ?? mainStepXp(d.chapter ?? 1, d.steps.length), `quest:${d.id}`);
    // An onComplete action may have finished or failed this quest already.
    if (st.status !== 'active' || this.defs.get(st.id)?.steps[st.step] !== step) return;
    if (st.step + 1 < d.steps.length) this.enterStep(st, st.step + 1);
    else this.completeQuest(st);
  }

  private completeQuest(st: QState): void {
    const d = this.defs.get(st.id)!;
    st.status = 'done';
    st.runs++;
    st.pending = [];
    const r = (st.runs > 1 ? d.repeatRewards ?? d.rewards : d.rewards) ?? {};
    const xp = r.xp ?? (d.kind === 'main' ? mainChapterXp(d.chapter ?? 1) : d.kind === 'side' ? sideXp(d.level) : 0);
    grantRewards({ ...r, xp }, `quest:${d.id}`);
    if (d.kind !== 'main') this.track(d.id, false);
    emit('quest:completed', { id: d.id, title: d.title, kind: d.kind });
    if (d.kind === 'main' || d.kind === 'side') {
      emit('ui:banner', { title: d.kind === 'main' ? 'Chapter Complete' : 'Quest Complete', sub: d.title, kind: 'quest' });
    }
    this.dirty = true;
    if (d.next) this.start(d.next, { force: true });
  }

  private failStep(st: QState, reason: string): void {
    const d = this.defs.get(st.id)!;
    const step = d.steps[st.step];
    if (d.id === 'side_dry_run' && step.id === 'run') {
      for (const t of st.stepTags) despawnTag(t);
      G.story?.set('dry_run_retry', true);
      this.enterStep(st, this.stepIndexOf(d.id, 'mount'));
      G.rpg?.requestSave?.();
      toast(`${reason} Retry from Hask’s pen.`, 'warn');
      return;
    }
    const mode = step.onFail ?? (d.kind === 'main' || d.kind === 'side' ? 'restart' : 'fail');
    if (mode === 'fail') {
      this.fail(st.id, reason);
      return;
    }
    for (const t of st.stepTags) despawnTag(t);
    toast(`${reason} Try again.`, 'warn');
    this.enterStep(st, st.step);
  }

  private jumpTo(st: QState, stepId: string): void {
    const d = this.defs.get(st.id)!;
    const idx = d.steps.findIndex((s) => s.id === stepId);
    if (idx < 0 || idx === st.step) return;
    this.enterStep(st, idx);
  }

  private despawnAll(st: QState): void {
    for (const t of st.tags) despawnTag(t);
    st.tags.clear();
    st.stepTags.clear();
    st.pending = [];
  }

  // -------------------------------------------------------------------------------------------
  // Objective evaluation
  // -------------------------------------------------------------------------------------------

  private objs(st: QState, list: List): Objective[] {
    const d = this.defs.get(st.id)!;
    return list === 's' ? d.steps[st.step].objectives : d.extras ?? [];
  }
  private progArr(st: QState, list: List): number[] {
    return list === 's' ? st.prog : st.xprog;
  }

  static need(o: Objective): number {
    switch (o.type) {
      case 'kill': case 'collect': return o.count;
      case 'interact': return o.count ?? 1;
      case 'flag': return o.min ?? 1;
      case 'defend': return o.seconds;
      case 'ride': return o.via?.length || 1;
      case 'event': return o.count ?? 1;
      case 'wait': return o.seconds;
      default: return 1;
    }
  }

  private have(st: QState, list: List, i: number): number {
    const o = this.objs(st, list)[i];
    const n = QuestSystem.need(o);
    switch (o.type) {
      case 'collect': return Math.min(n, inv.count(o.item));
      case 'flag': {
        const v = G.story?.get(o.flag);
        if (o.min !== undefined) return Math.min(n, Number(v) || 0);
        if (o.value !== undefined) return v === o.value ? 1 : 0;
        return G.story?.has(o.flag) ? 1 : 0;
      }
      case 'discover': return this.discovered.has(o.poi) || this.progArr(st, list)[i] >= 1 ? 1 : 0;
      default: return Math.min(n, this.progArr(st, list)[i] ?? 0);
    }
  }

  private objDone(st: QState, list: List, i: number): boolean {
    const o = this.objs(st, list)[i];
    return this.have(st, list, i) >= QuestSystem.need(o);
  }

  /** A talk objective opens once every required non-talk objective before it is done. */
  private talkOpen(st: QState, i: number): boolean {
    const objs = this.objs(st, 's');
    for (let j = 0; j < i; j++) {
      const o = objs[j];
      if (o.optional || o.type === 'talk') continue;
      if (!this.objDone(st, 's', j)) return false;
    }
    return true;
  }

  private bump(st: QState, list: List, i: number, by: number): void {
    const arr = this.progArr(st, list);
    const o = this.objs(st, list)[i];
    const need = QuestSystem.need(o);
    const before = arr[i] ?? 0;
    if (before >= need) return;
    arr[i] = Math.min(need, before + by);
    if (Math.floor(arr[i]) !== Math.floor(before)) {
      emit('quest:progress', { id: st.id, objective: list === 's' ? i : 100 + i, have: Math.floor(arr[i]), need, text: o.text });
    }
    this.dirty = true;
    this.schedule(st.id);
  }

  private setProg(st: QState, list: List, i: number, v: number): void {
    const arr = this.progArr(st, list);
    if (arr[i] === v) return;
    arr[i] = v;
    this.dirty = true;
    this.schedule(st.id);
  }

  private schedule(id: string): void {
    this.queue.add(id);
  }

  private flush(): void {
    if (this.flushing) return;
    this.flushing = true;
    try {
      let guard = 200;
      while (this.queue.size && guard-- > 0) {
        const ids = [...this.queue];
        this.queue.clear();
        const all = ids.includes('*');
        if (all) this.checkAutoStarts();
        for (const st of [...this.states.values()]) {
          if (st.status !== 'active') continue;
          if (all || ids.includes(st.id)) this.evaluate(st);
        }
      }
      if (guard <= 0) console.warn('[quests] flush did not settle');
    } finally {
      this.flushing = false;
    }
  }

  private checkAutoStarts(): void {
    if (this.suspendStarts) return;
    for (const d of this.defs.values()) {
      if (d.autoStart && this.status(d.id) === 'none' && evalCond(d.requires)) this.start(d.id);
    }
  }

  private evaluate(st: QState): void {
    const d = this.defs.get(st.id)!;
    const step = d.steps[st.step];
    // Bonuses for optional objectives / extras as soon as they complete.
    for (const list of ['s', 'x'] as List[]) {
      const objs = this.objs(st, list);
      for (let i = 0; i < objs.length; i++) {
        const o = objs[i];
        const key = `${list}${list === 's' ? st.step : ''}:${i}`;
        if (o.bonus && !st.bonus[key] && this.objDone(st, list, i)) {
          st.bonus[key] = true;
          grantRewards(o.bonus, `quest:${d.id}`);
          toast(`Bonus: ${o.text}`, 'xp');
        }
      }
    }
    const objs = step.objectives;
    const req = objs.map((o, i) => ({ o, i })).filter((x) => !x.o.optional);
    const done = (i: number) => this.objDone(st, 's', i);
    const complete = step.mode === 'any' ? req.some((x) => done(x.i)) : req.every((x) => done(x.i));
    if (complete && req.length) this.completeStep(st);
  }

  // -------------------------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------------------------

  private forEachObj(fn: (st: QState, list: List, i: number, o: Objective) => void): void {
    for (const st of [...this.states.values()]) {
      if (st.status !== 'active') continue;
      for (const list of ['s', 'x'] as List[]) {
        const objs = this.objs(st, list);
        for (let i = 0; i < objs.length; i++) fn(st, list, i, objs[i]);
      }
    }
  }

  private onEvent(type: keyof GameEvents, p: any): void {
    if (G.trials?.current) return;
    switch (type) {
      case 'actor:died': this.onKill(p?.actor); break;
      case 'world:interact': if (p?.id) this.onInteract(String(p.id)); break;
      case 'world:discover': if (p?.poi) { this.discovered.add(p.poi); this.schedule('*'); } break;
      case 'mount:on': this.mounted = p?.kind ?? 'camel'; this.checkPositional(true); break;
      case 'mount:off': this.mounted = null; break;
      case 'player:died': this.onPlayerDied(); break;
      case 'story:flag': case 'rpg:inventory': case 'rpg:loot': case 'rpg:levelup': case 'quest:completed':
        this.schedule('*');
        break;
    }
    // Generic: failOn, jumps, event objectives, found-quest starts.
    for (const st of [...this.states.values()]) {
      if (st.status !== 'active') continue;
      const step = this.defs.get(st.id)!.steps[st.step];
      if (step.failOn?.some((m) => matches(m, type, p))) {
        this.failStep(st, type === 'mount:off' ? (p?.thrown ? 'Thrown from the saddle.' : 'You dismounted.') : 'Objective failed.');
        continue;
      }
      const j = step.jumps?.find((m) => matches(m, type, p));
      if (j) {
        this.jumpTo(st, j.to);
        continue;
      }
    }
    this.forEachObj((st, list, i, o) => {
      if (o.type === 'event' && matches(o.on, type, p)) this.bump(st, list, i, 1);
    });
    if (!this.suspendStarts) {
      for (const d of this.defs.values()) {
        if (d.startOn && matches(d.startOn, type, p) && this.canStart(d.id)) this.start(d.id);
      }
    }
    this.flush();
  }

  private onKill(actor: any): void {
    if (!actor || !isEnemy(actor)) return;
    const pos = actor.pos ?? { x: 0, y: 0, z: 0 };
    this.forEachObj((st, list, i, o) => {
      if (o.type !== 'kill') return;
      if (o.tag && actor.tag !== o.tag) return;
      if (o.rank && actor.rank !== o.rank) return;
      if (o.target) {
        const ts = Array.isArray(o.target) ? o.target : [o.target];
        if (!ts.some((t) => t === 'any' || actorIs(actor, t))) return;
      }
      if (o.archetype && actorArchetype(actor) !== o.archetype) return;
      // A tagged guard belongs to this encounter even if it was drawn out of the circle.
      if (!o.tag && !inArea(o.area, pos.x, pos.y, pos.z)) return;
      this.bump(st, list, i, 1);
    });
    // Quest drops from the current steps.
    for (const st of this.states.values()) {
      if (st.status !== 'active') continue;
      const step = this.defs.get(st.id)!.steps[st.step];
      if (typeof actor.tag === 'string' && st.stepTags.has(actor.tag) &&
        !step.timeLimit && !step.objectives.some((o) => o.type === 'defend')) {
        // Objectives count a rare toward its family, but Continue has to
        // remember exactly which member of a mixed group went down.
        const source = step.onStart?.find(a => a.do === 'spawn' && a.tag === actor.tag && a.enemy === actor.enemyId)
          ?? step.onStart?.find(a => a.do === 'spawn' && a.tag === actor.tag && actorIs(actor, a.enemy));
        if (source?.do === 'spawn') {
          const key = `${source.tag}:${source.enemy}`;
          st.fallen[key] = (st.fallen[key] ?? 0) + 1;
        }
      }
      for (const dr of step.drops ?? []) {
        const arch = actorArchetype(actor);
        if (!dr.from.some((f) => actorIs(actor, f) || f === arch)) continue;
        if (!inArea(dr.area, pos.x, pos.y, pos.z)) continue;
        if (inv.count(dr.item) >= dr.max) continue;
        // Pity timer: never more than ceil(1/chance) dry kills in a row.
        const key = `${st.step}:${dr.item}`;
        const miss = st.misses[key] ?? 0;
        if (Math.random() < dr.chance || miss + 1 >= Math.ceil(1 / Math.max(0.01, dr.chance))) {
          st.misses[key] = 0;
          inv.give(dr.item, 1);
        } else st.misses[key] = miss + 1;
        this.schedule(st.id);
      }
    }
  }

  private onInteract(id: string): void {
    for (const st of [...this.states.values()]) {
      if (st.status !== 'active') continue;
      const step = this.defs.get(st.id)!.steps[st.step];
      if (step.ordered) {
        const objs = step.objectives;
        const hit = objs.findIndex((o, i) => o.type === 'interact' && idMatches(o.id, id) && !this.objDone(st, 's', i));
        if (hit >= 0) {
          const first = objs.findIndex((o, i) => !o.optional && !this.objDone(st, 's', i));
          if (hit !== first) {
            for (let i = 0; i < st.prog.length; i++) st.prog[i] = 0;
            for (const k of Object.keys(st.seen)) if (k.startsWith('s')) delete st.seen[k];
            if (step.wrongCue) emit('story:cue', { id: step.wrongCue, arg: id });
            if (!G.dungeon?.signals) toast('The note dies in the dark. Begin again.', 'warn');
            this.dirty = true;
            continue;
          }
        }
      }
      for (const list of ['s', 'x'] as List[]) {
        const objs = this.objs(st, list);
        for (let i = 0; i < objs.length; i++) {
          const o = objs[i];
          if (o.type !== 'interact' || !idMatches(o.id, id)) continue;
          if (o.id.endsWith('*')) {
            const key = `${list}${i}`;
            const seen = (st.seen[key] ??= []);
            if (seen.includes(id)) continue;
            seen.push(id);
          }
          if (this.objDone(st, list, i)) continue;
          this.bump(st, list, i, 1);
          // A multi-stop search can spend minutes between finds. Persist
          // each one even when taking it changes no inventory or XP.
          if (!this.defs.get(st.id)?.transient) G.rpg?.requestSave?.();
        }
      }
    }
  }

  private onPlayerDied(): void {
    for (const st of [...this.states.values()]) {
      if (st.status !== 'active') continue;
      const step = this.defs.get(st.id)!.steps[st.step];
      const defending = step.objectives.some((o, i) => o.type === 'defend' && !this.objDone(st, 's', i));
      if (defending || step.failOnDeath) this.failStep(st, 'You fell.');
    }
  }

  // -------------------------------------------------------------------------------------------
  // Talk objectives (driven by the Dialogue system)
  // -------------------------------------------------------------------------------------------

  hasRequiredTalk(npc: string): boolean {
    for (const st of this.states.values()) {
      if (st.status !== 'active') continue;
      const d = this.defs.get(st.id)!;
      if (d.kind === 'main' && d.steps[st.step].objectives.some((o, i) =>
        o.type === 'talk' && o.npc === npc && !o.optional && !this.objDone(st, 's', i) && this.talkOpen(st, i))) return true;
    }
    return false;
  }

  pendingTalks(npc: string): TalkRef[] {
    const out: TalkRef[] = [];
    for (const st of this.states.values()) {
      if (st.status !== 'active') continue;
      const d = this.defs.get(st.id)!;
      const objs = d.steps[st.step].objectives;
      for (let i = 0; i < objs.length; i++) {
        const o = objs[i];
        if (o.type !== 'talk' || o.npc !== npc || this.objDone(st, 's', i)) continue;
        out.push({
          questId: d.id, kind: d.kind, index: i, obj: o, open: this.talkOpen(st, i),
          direct: o.direct ?? d.kind === 'main',
        });
      }
    }
    // Main quest first.
    out.sort((a, b) => (a.kind === 'main' ? 0 : 1) - (b.kind === 'main' ? 0 : 1));
    return out;
  }

  completeTalk(questId: string, index: number): boolean {
    const st = this.states.get(questId);
    if (!st || st.status !== 'active') return false;
    const o = this.objs(st, 's')[index];
    if (!o || o.type !== 'talk' || this.objDone(st, 's', index) || !this.talkOpen(st, index)) return false;
    this.setProg(st, 's', index, 1);
    this.flush();
    // Each speaker is a separate return point, even midway through a step.
    if (!this.defs.get(questId)?.transient) G.rpg?.requestSave?.();
    return true;
  }

  availableAt(npc: string): QuestDef[] {
    const out: QuestDef[] = [];
    for (const d of this.defs.values()) if (d.giver === npc && d.offer && this.canStart(d.id)) out.push(d);
    return out;
  }

  npcMarker(npc: string): 'available' | 'turnin' | 'progress' | null {
    if (npc === 'board' && G.bounties?.marker) {
      const m = G.bounties.marker();
      if (m) return m;
    }
    const talks = this.pendingTalks(npc);
    if (talks.some((t) => t.open)) return 'turnin';
    if (this.availableAt(npc).length) return 'available';
    if (talks.length) return 'progress';
    for (const st of this.states.values()) {
      if (st.status === 'active' && this.defs.get(st.id)?.giver === npc) return 'progress';
    }
    return null;
  }

  // -------------------------------------------------------------------------------------------
  // Frame update
  // -------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) dt = 0;
    const p = playerPos();
    for (const st of [...this.states.values()]) {
      if (st.status !== 'active') continue;
      const d = this.defs.get(st.id)!;
      if (d.kind === 'happening' && G.happenings?.frozen) continue;
      const step = d.steps[st.step];
      // A held stick on a motionless camel is still at the start line.
      const moving = (G.motor?.speed ?? 0) > 0.9;
      if (step.timeStartsMoving && st.stepTime === 0 && moving) {
        G.story?.set('dry_run_retry', false);
        if (d.id === 'side_dry_run') toast('Go!', 'info');
      }
      if (!step.timeStartsMoving || st.stepTime > 0 || moving) st.stepTime += dt;
      if (step.timeLimit && st.stepTime > step.timeLimit) {
        this.failStep(st, 'Out of time.');
        continue;
      }
      const sec = Math.floor(st.stepTime);
      if (sec !== st.lastSecond && (step.timeLimit || step.objectives.some((o) => o.type === 'wait' || o.type === 'defend'))) {
        st.lastSecond = sec;
        this.dirty = true;
      }
      const objs = step.objectives;
      let failed = false;
      for (let i = 0; i < objs.length && !failed; i++) {
        const o = objs[i];
        if (o.type === 'wait') {
          if (st.prog[i] < o.seconds) this.setProg(st, 's', i, Math.min(o.seconds, st.stepTime));
        } else if (o.type === 'defend' && st.prog[i] < o.seconds) {
          if (G.dialog?.isOpen && G.dialog.npcId) continue;
          const inside = !p || Math.hypot(p.x - o.at.x, p.z - o.at.z) <= o.at.r;
          if (inside) {
            st.defendOut = 0;
            st.prog[i] = Math.min(o.seconds, st.prog[i] + dt);
            if (st.prog[i] >= o.seconds) this.schedule(st.id);
          } else {
            st.defendOut += dt;
            if (st.defendOut > (o.grace ?? 6)) {
              this.failStep(st, 'You left your post.');
              failed = true;
              break;
            }
          }
          const waves = o.waves ?? [];
          let w = st.waves[i] ?? 0;
          while (w < waves.length && st.prog[i] >= waves[w].at) {
            const wv = waves[w];
            const tag = wv.tag ?? `${st.id}:${step.id}`;
            st.stepTags.add(tag);
            st.tags.add(tag);
            doSpawn({
              do: 'spawn', enemy: wv.enemy, count: wv.count, x: wv.origin?.x ?? o.at.x, z: wv.origin?.z ?? o.at.z,
              r: wv.r ?? o.at.r + 8, y: wv.origin?.y ?? o.y,
              tag, rank: wv.rank, aggro: true, level: d.level,
            });
            if (wv.cue) emit('story:cue', { id: wv.cue, arg: `${wv.origin?.x ?? o.at.x},${wv.origin?.z ?? o.at.z}` });
            w++;
          }
          st.waves[i] = w;
        }
      }
    }
    this.posTimer -= dt;
    if (this.posTimer <= 0) {
      this.posTimer = 1 / POS_HZ;
      this.checkPositional();
      this.schedule('*');
    }
    this.flush();
    if (this.dirty) {
      this.dirty = false;
      emit('quest:tracker', {});
    }
  }

  private checkPositional(justMounted = false): void {
    const p = playerPos();
    if (!p) return;
    const state = G.motor?.state as string | undefined;
    for (const st of this.states.values()) {
      if (st.status !== 'active') continue;
      // Deferred spawns.
      if (st.pending.length) {
        st.pending = st.pending.filter((a) => {
          if (!G.spawner) return true;
          if (a.near && Math.hypot(p.x - a.x, p.z - a.z) > a.near) return true;
          doSpawn(a);
          return false;
        });
      }
    }
    this.forEachObj((st, list, i, o) => {
      const arr = this.progArr(st, list);
      if (o.type === 'reach') {
        if (arr[i] >= 1) return;
        const s = spotOf(o.at);
        if (!s) return;
        const dist = Math.hypot(p.x - s.x, p.z - s.z);
        const ok = o.away ? dist > s.r
          : dist <= s.r
            && (o.minY === undefined || p.y >= o.minY)
            && (o.maxY === undefined || p.y <= o.maxY)
            && (!o.state || (state !== undefined && o.state.includes(state)))
            && (!o.mounted || this.mounted === o.mounted);
        if (ok) this.setProg(st, list, i, 1);
      } else if (o.type === 'discover') {
        if (arr[i] >= 1 || this.discovered.has(o.poi)) return;
        const poi = POI[o.poi];
        if (poi && Math.hypot(p.x - poi.x, p.z - poi.z) <= poi.r && (o.minY === undefined || p.y >= o.minY)) {
          this.setProg(st, list, i, 1);
        }
      } else if (o.type === 'ride') {
        const okMount = o.mount === 'any' ? this.mounted !== null : this.mounted === o.mount;
        if (!okMount) return;
        const need = QuestSystem.need(o);
        if (arr[i] >= need) return;
        if (!o.via?.length) {
          // A timeout just inside the pen must not start another lap on the same tick.
          if (st.id === 'side_dry_run' && G.story?.has('dry_run_retry') && !justMounted) return;
          if (o.at && Math.hypot(p.x - o.at.x, p.z - o.at.z) > (o.at.r ?? 12)) return;
          this.setProg(st, list, i, 1);
          return;
        }
        const wp = o.via[arr[i]];
        if (Math.hypot(p.x - wp.x, p.z - wp.z) <= (wp.r ?? 20)) this.bump(st, list, i, 1);
      }
    });
  }

  /** Mount state, for tests and the HUD. */
  get mountedKind(): MountKind | null {
    return this.mounted;
  }

  // -------------------------------------------------------------------------------------------
  // HUD
  // -------------------------------------------------------------------------------------------

  private trackerOrder(): QState[] {
    const act = [...this.states.values()].filter((s) => s.status === 'active');
    const kindOf = (s: QState) => this.defs.get(s.id)!.kind;
    const out: QState[] = [];
    // Mounting starts the clock even if the job was untracked.
    const race = this.states.get('side_dry_run');
    if (race?.status === 'active' && this.currentStep(race.id)?.id === 'run') out.push(race);
    if (this.mainTracked) out.push(...act.filter((s) => kindOf(s) === 'main'));
    for (const id of [...this.tracked].reverse()) {
      const s = this.states.get(id);
      if (s && s.status === 'active' && !out.includes(s)) out.push(s);
    }
    out.push(...act.filter((s) => kindOf(s) === 'happening'));
    return out;
  }

  private objView(st: QState, list: List, i: number): TrackerObjective {
    const o = this.objs(st, list)[i];
    return {
      text: o.text, have: Math.floor(this.have(st, list, i)), need: QuestSystem.need(o),
      done: this.objDone(st, list, i), optional: !!o.optional || list === 'x',
    };
  }

  private visibleObjectives(st: QState): TrackerObjective[] {
    const objs = this.objs(st, 's');
    const out: TrackerObjective[] = [];
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      if (o.hidden) continue;
      if (o.type === 'talk' && !this.talkOpen(st, i)) continue;
      out.push(this.objView(st, 's', i));
    }
    const xs = this.objs(st, 'x');
    for (let i = 0; i < xs.length; i++) if (!xs[i].hidden) out.push(this.objView(st, 'x', i));
    return out;
  }

  getTracker(): TrackerEntry[] {
    const tracked = this.trackerOrder().map((st) => {
      const d = this.defs.get(st.id)!;
      const step = d.steps[st.step];
      const e: TrackerEntry = {
        questId: d.id, title: d.title, kind: d.kind, stepTitle: step.title, objectives: this.visibleObjectives(st),
      };
      if (step.timeLimit) e.timeLeft = Math.max(0, step.timeLimit - st.stepTime);
      return e;
    });
    const wagon = G.happenings?.intercept;
    if (this.mountedKind === 'singer' && wagon?.status === 'moving') tracked.push({
      questId: 'hap_caravan_intercept', kind: 'happening', title: 'Evacuation Wagon', stepTitle: 'Shelter the wagon',
      objectives: [{ text: 'Ride past the wagon to lay a sheltering wake', have: 0, need: 1, done: false, optional: true }],
      timeLeft: wagon.seconds,
    });
    return tracked;
  }

  getWaypoints(): Waypoint[] {
    const out: Waypoint[] = [];
    for (const st of this.trackerOrder()) {
      const d = this.defs.get(st.id)!;
      const step = d.steps[st.step]?.id;
      const proving = st.id === 'side_proving' && step === 'marks';
      if (proving) {
        // These are distant marks seen from the pinnacle. Walking to
        // their bases would take the player out of the scoring area.
        const p = playerPos(), perch = POI.farseer;
        if (!p || p.y < onTop('farseer') || Math.hypot(p.x - perch.x, p.z - perch.z) > 10) {
          out.push({ x: perch.x, z: perch.z, y: onTop('farseer', 0), near: 6,
            approach: true, label: 'Return to the top of Farseer Rock', kind: d.kind, questId: d.id });
          continue;
        }
      }
      if (st.id === 'main_10_long_signal' && (step === 'legs' || step === 'chest' || step === 'crown')) {
        const p = playerPos(), u = G.uzur;
        const scout = G.interact?.get?.('uzur_scout_line');
        const crossing = step === 'legs' && G.happenings?.intercept?.status === 'moving';
        // Safety is checked at departure. Nearby danger can change while the courier crosses town.
        if (p && scout && !crossing && Math.hypot(p.x - TOWN.x, p.z - TOWN.z) < TOWN.r + 3) {
          out.push({ x: scout.x, z: scout.z, near: scout.radius, approach: true, label: 'Find Rahe’s scout at the south gate', kind: d.kind, questId: d.id });
          continue;
        }
        if (p && !crossing && u?.canResumeAtEdge && u.root && Math.hypot(p.x - u.root.x, p.z - u.root.z) > 150) {
          const edge = u.safeEdge(p.x, p.z, 130);
          out.push({ x: edge.x, z: edge.z, near: 8, approach: true, label: 'Reach Uzur-Tor’s outer slopes', kind: d.kind, questId: d.id });
        }
      }
      for (const list of ['s', 'x'] as List[]) {
        const objs = this.objs(st, list);
        for (let i = 0; i < objs.length; i++) {
          const o = objs[i];
          if (o.hidden || this.objDone(st, list, i)) continue;
          if (o.type === 'talk' && (list !== 's' || !this.talkOpen(st, i))) continue;
          const w = this.objSpot(st, list, i, o);
          if (!w) continue;
          const pin:Waypoint = { x: w.x, y: w.y, z: w.z, near: w.near, label: w.name ?? o.text, kind: d.kind, questId: d.id };
          if (proving && o.type === 'interact') pin.sightline = true;
          if (d.id === 'side_dry_run' && step === 'run' && o.type === 'ride') {
            const gate = st.prog[i];
            pin.label = DRY_RUN[gate]?.name ?? o.text;
            pin.raceGate = gate;
            pin.near = o.via?.[gate]?.r;
          }
          out.push(pin);
        }
      }
    }
    const escape = G.happenings?.intercept;
    if (escape?.status === 'moving') {
      const { x, z } = escape.site;
      out.push({ x, z, near: 14, label: 'Shelter the evacuation wagon with a Singer wake', kind: 'happening', questId: 'hap_caravan_intercept' });
    }
    return out;
  }

  private objSpot(st: QState, list: List, i: number, o: Objective): { x: number; y?: number; z: number; near?: number; name?: string } | null {
    if (o.type === 'interact' && o.id === 'gut_strand_*') {
      const p = playerPos();
      const cut = st.seen[`${list}${i}`] ?? [];
      let nearest: import('../worldlogic/interact').Interactable | undefined;
      let distance = Infinity;
      for (const site of G.interact?.list ?? []) {
        if (site.removed || !idMatches(o.id, site.id) || cut.includes(site.id)) continue;
        const d = p ? Math.hypot(site.x - p.x, site.z - p.z) : 0;
        if (d < distance) { nearest = site; distance = d; }
      }
      if (nearest) return { x: nearest.x, y: nearest.gy, z: nearest.z, near: nearest.radius };
    }
    if (o.type === 'interact' && o.id === 'glassfall_seed_*') {
      const p = playerPos();
      const seeds: readonly { id: string; live: boolean; harvested: boolean; x: number; z: number }[] = G.worldState?.glassSeeds ?? [];
      const ready = seeds.filter(s => s.live && !s.harvested && G.interact?.has?.(s.id));
      if (p) ready.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      if (ready[0]) return { x: ready[0].x, z: ready[0].z, near: 2.4 };
    }
    if (o.marker) {
      const s = spotOf(o.marker);
      return s ? { x: s.x, y: s.y, z: s.z, near: s.r } : null;
    }
    switch (o.type) {
      case 'talk': {
        const npc = npcHome(o.npc);
        if (o.npc === 'imra' && st.id === 'main_01_dead_air' && npc &&
            Math.hypot(npc.x-IMRA_WRECK.x,npc.z-IMRA_WRECK.z) < .8) {
          return { ...IMRA_WRECK_APPROACH, near: .64 };
        }
        return npc && { ...npc, near: 2.65 };
      }
      case 'flag': {
        if (o.flag === 'undercroft_escaped_with_heart') {
          const rope = G.interact?.get?.('uc_shortcut');
          return rope ? { x: rope.x, y: rope.gy, z: rope.z, near: rope.radius, name: rope.prompt } : null;
        }
        if (o.flag === 'singer_finale_called') return G.routes?.callerGround?.() ?? null;
        if (o.flag === 'glass_grounded' && !G.story?.has('glass_grounded_via')) {
          const p = playerPos();
          const choices = ['west', 'east', 'south'].map((side) => G.interact?.get(`ground_${side}_conductor`)).filter(Boolean);
          if (p && choices.length) {
            choices.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
            return { x: choices[0].x, y: choices[0].gy, z: choices[0].z, near: choices[0].radius };
          }
        }
        return null;
      }
      case 'interact': {
        const live = G.interact?.get?.(o.id);
        if (o.id === 'sleeper_crown' && live?.gy < -100) return null;
        return live ? { x: live.x, y: live.gy, z: live.z, near: live.radius } : o.at ? { x: o.at.x, y: o.at.y, z: o.at.z } : null;
      }
      case 'reach': {
        if (o.away) return null;
        const s = spotOf(o.at);
        return s ? { x: s.x, y: s.y ?? o.minY, z: s.z, near: s.r } : null;
      }
      case 'discover': {
        const p = POI[o.poi];
        return p ? { x: p.x, y: o.minY, z: p.z, near: p.r } : null;
      }
      case 'defend': return { x: o.at.x, y: o.at.y, z: o.at.z, near: o.at.r };
      case 'ride': {
        if (st.id === 'main_09_mountain_walks' && o.mount === 'singer') {
          const call = G.singer?.callerSpot;
          return call ? { ...call, near: 10 } : G.routes?.callerGround?.() ?? null;
        }
        const wp = o.via?.[this.progArr(st, list)[i] ?? 0] ?? o.at;
        return wp ? { x: wp.x, z: wp.z } : null;
      }
      case 'kill': {
        const p = playerPos();
        if (st.id === 'side_proving' && p && Array.isArray(o.target)) {
          // Use the centre of a populated pack, so the route stays steady
          // as its members move. The spawner retires it on the last kill.
          let pack: import('../enemies/spawnTable').SpawnPointDef | undefined;
          let best = Infinity;
          for (const point of G.spawner?.points ?? []) {
            const site = point.def;
            if (!point.remaining || site.elite || !o.target.includes(site.enemy)) continue;
            const distance = Math.hypot(site.x - p.x, site.z - p.z);
            if (distance < best) { best = distance; pack = site; }
          }
          if (pack) return { x: pack.x, z: pack.z, near: Math.max(8, pack.r) };
        }
        if (o.tag && p) {
          let nearest: { x: number; y: number; z: number } | null = null;
          let best = Infinity;
          for (const a of G.actors?.list ?? []) {
            if (!a.alive || (a as typeof a & { tag?: string }).tag !== o.tag) continue;
            const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z, (a.pos.y - p.y) * 0.45);
            if (d >= best) continue;
            best = d;
            nearest = a.pos;
          }
          if (nearest) return { x: nearest.x, y: nearest.y, z: nearest.z, near: 9 };
        }
        if (o.area) {
          if ('x' in o.area) return { x: o.area.x, z: o.area.z, near: Math.min(o.area.r, 18) };
          if ('poi' in o.area) { const p = POI[o.area.poi]; return p ? { x: p.x, z: p.z, near: Math.min(o.area.r ?? p.r, 18) } : null; }
          if ('biome' in o.area) { const b = (BIOMES as any)[o.area.biome]; return b ? { x: b.x, z: b.z } : null; }
          if ('box' in o.area) {
            const { min, max } = o.area.box;
            return { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
          }
        }
        const t = Array.isArray(o.target) ? o.target[0] : o.target;
        const el = ELITES.find((e) => e.id === t);
        return el ? { x: el.x, z: el.z } : null;
      }
      case 'collect': {
        const step = this.defs.get(st.id)!.steps[st.step];
        const dr = step.drops?.find((x) => x.item === o.item);
        const a = dr?.area;
        if (a && 'x' in a) return { x: a.x, z: a.z };
        if (a && 'poi' in a) { const p = POI[a.poi]; return p ? { x: p.x, z: p.z } : null; }
        if (a && 'biome' in a) { const b = (BIOMES as any)[a.biome]; return b ? { x: b.x, z: b.z } : null; }
        return null;
      }
      default: return null;
    }
  }

  private stepJournal(step: Step): string {
    const chord = /^chord([123])$/.exec(step.id);
    const clues: string[] = chord ? G.dungeon?.signals?.clues?.(Number(chord[1])) ?? [] : [];
    return [step.journal, ...clues.slice(1)].filter(Boolean).join(' ');
  }

  journal(): { active: JournalEntry[]; completed: JournalEntry[]; byKind: Record<QuestKind, { active: JournalEntry[]; completed: JournalEntry[] }> } {
    const active: JournalEntry[] = [];
    const completed: JournalEntry[] = [];
    for (const st of this.states.values()) {
      const d = this.defs.get(st.id);
      if (!d || d.kind === 'happening') continue;
      const last = st.status === 'active' ? st.step : d.steps.length - 1;
      const e: JournalEntry = {
        id: d.id, title: d.title, kind: d.kind, summary: d.summary, level: d.level, chapter: d.chapter, region: d.region,
        status: st.status, tracked: d.kind === 'main' ? this.mainTracked : this.tracked.includes(d.id),
        steps: d.steps.slice(0, last + 1).map((s, i) => ({
          title: s.title, journal: s.journal, done: st.status === 'done' || i < st.step,
        })),
        objectives: st.status === 'active' ? this.visibleObjectives(st) : [],
        completions: st.runs,
      };
      // A repeatable that is active again is listed as active only.
      if (st.status === 'active') active.push(e);
      else if (st.status === 'done') completed.push(e);
    }
    const order = (a: JournalEntry, b: JournalEntry) =>
      (a.kind === 'main' ? 0 : 1) - (b.kind === 'main' ? 0 : 1) || (a.chapter ?? 0) - (b.chapter ?? 0) || a.level - b.level;
    active.sort(order);
    completed.sort(order);
    const byKind = {} as Record<QuestKind, { active: JournalEntry[]; completed: JournalEntry[] }>;
    for (const k of ['main', 'side', 'bounty', 'happening'] as QuestKind[]) {
      byKind[k] = { active: active.filter((e) => e.kind === k), completed: completed.filter((e) => e.kind === k) };
    }
    return { active, completed, byKind };
  }

  // -------------------------------------------------------------------------------------------
  // Persistence
  // -------------------------------------------------------------------------------------------

  serialize(): unknown {
    const quests = [];
    for (const st of this.states.values()) {
      const d = this.defs.get(st.id);
      if (!d || d.transient) continue;
      quests.push({
        id: st.id, status: st.status, step: st.step, stepId: d.steps[st.step]?.id, prog: st.prog, xprog: st.xprog, seen: st.seen,
        stepTime: st.stepTime, bonus: st.bonus, runs: st.runs, misses: st.misses, fallen: st.fallen,
      });
    }
    // Deep copy: callers may hold on to the snapshot while play continues.
    return JSON.parse(JSON.stringify({ v: 2, quests, tracked: this.tracked, focusId: this.focusId, mainTracked: this.mainTracked, discovered: [...this.discovered] }));
  }

  deserialize(data: unknown): void {
    this.states.clear();
    this.tracked = [];
    this.focusId = null;
    this.discovered.clear();
    const dd = data as any;
    this.mainTracked = dd?.mainTracked !== false;
    if (!dd || typeof dd !== 'object') return;
    for (const poi of Array.isArray(dd.discovered) ? dd.discovered : []) this.discovered.add(String(poi));
    let earnedBeforeRetune = 0;
    for (const q of Array.isArray(dd.quests) ? dd.quests : []) {
      const d = this.defs.get(q?.id);
      if (!d || d.transient) continue;
      const named = typeof q.stepId === 'string' ? d.steps.findIndex((s) => s.id === q.stepId) : -1;
      let legacyIndex = Number(q.step) || 0;
      if (dd.v === 1 && d.id === 'main_02_lastwater' && legacyIndex >= 2) legacyIndex++;
      const savedStep = named >= 0 ? named : Math.max(0, Math.min(d.steps.length - 1, legacyIndex));
      // Continue restores the player on foot. A saved lap cannot keep gate
      // credit after the timer resets. Preserve a finished lap awaiting Hask.
      const interrupted = d.id === 'side_dry_run' && d.steps[savedStep].id === 'run' && q.status === 'active';
      const step = interrupted ? this.stepIndexOf(d.id, 'mount') : savedStep;
      if (interrupted) G.story?.set('dry_run_retry', true);
      const nObj = d.steps[step].objectives.length;
      const fallen: Record<string, number> = {};
      for (const [key, count] of Object.entries(q.fallen ?? {})) {
        if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0) fallen[key] = count;
      }
      // Both Loft sentries used to share one key. Transfer the second
      // credit so an old two-kill save cannot resurrect a gilded guard.
      if (d.id === 'main_08_undercroft' && d.steps[step].id === 'loft' && fallen['uc_loft:warden'] >= 2) {
        fallen['uc_loft:warden'] = 1;
        fallen['uc_loft:warden_gilded'] = 1;
      }
      const st: QState = {
        id: d.id, status: q.status === 'done' || q.status === 'failed' ? q.status : 'active', step,
        prog: fit(interrupted ? [] : q.prog, nObj), xprog: fit(q.xprog, (d.extras ?? []).length), seen: q.seen && typeof q.seen === 'object' ? q.seen : {},
        fallen,
        stepTime: Number(q.stepTime) || 0, defendOut: 0, waves: {}, bonus: q.bonus ?? {}, runs: Number(q.runs) || 0,
        misses: q.misses ?? {}, pending: [], stepTags: new Set(), tags: new Set(), lastSecond: -1,
      };
      // Threadneedle's optional launch used to expire as soon as the slide reached
      // the outer arch. Carry a previously paid launch into its new chapter slot.
      if (d.id === 'main_03_first_voice' && st.bonus[`s${d.steps.findIndex((s) => s.id === 'surf')}:2`]) {
        st.xprog[0] = 1;
        st.bonus = { ...st.bonus, 'x:0': true };
      }
      // Interrupted defends and timed steps start over rather than resuming mid-fight.
      const s = d.steps[step];
      if (s.timeLimit) st.stepTime = 0;
      s.objectives.forEach((o, i) => { if (o.type === 'defend' || o.type === 'wait') st.prog[i] = 0; });
      if (st.status === 'active') {
        st.stepTime = 0;
        // The mountain resumes the eight quiet seconds where it left off.
        // Keep the journal in time with it, even across several interruptions.
        const quiet = s.objectives[0];
        if (d.id === 'main_10_long_signal' && s.id === 'victory' && quiet?.type === 'wait') {
          st.stepTime = st.prog[0] = Math.min(quiet.seconds, Math.max(0, Number(q.prog?.[0]) || 0));
        }
      }
      this.states.set(d.id, st);
      if (dd.v === 1 && d.kind === 'main' && d.chapter && d.chapter < 10) {
        const done = st.status === 'done';
        const completed = done ? d.steps.length - Number(d.chapter === 2) : Number(q.step) || 0;
        earnedBeforeRetune += migratedMainXp(d.chapter, completed, d.steps.length, done);
      }
      if (st.status === 'active') {
        // Re-apply the persistent parts of the current step's setup (enemies, weather, mood).
        this.restoreStep(st, s);
      }
    }
    grantXp(earnedBeforeRetune, 'campaign:earned_milestones');
    for (const id of Array.isArray(dd.tracked) ? dd.tracked : []) if (this.isActive(id)) this.tracked.push(id);
    if (typeof dd.focusId === 'string' && this.tracked.includes(dd.focusId)) this.focusId = dd.focusId;
    this.dirty = true;
    this.schedule('*');
    this.flush();
  }

  private restoreStep(st: QState, step: Step): void {
    const outstanding = { ...st.fallen };
    const kills = step.objectives.flatMap((o, i) => o.type === 'kill' && !o.optional ? [i] : []);
    const cleared = kills.length > 0 && kills.every((i) => this.objDone(st, 's', i)) &&
      step.objectives.every((o, i) => o.type !== 'collect' || !!o.optional || this.objDone(st, 's', i));
    for (const action of step.onStart ?? []) {
      if (action.do === 'spawn') {
        const key = `${action.tag}:${action.enemy}`;
        const credited = Math.min(action.count, outstanding[key] ?? 0);
        outstanding[key] = (outstanding[key] ?? 0) - credited;
        const count = action.count - credited;
        if (!cleared && count > 0) runActions([{ ...action, count }], this.ctx(st));
      } else if (action.do === 'weather' || action.do === 'mood' || action.do === 'music') runActions([action], this.ctx(st));
    }
  }

  reset(): void {
    for (const st of this.states.values()) this.despawnAll(st);
    this.states.clear();
    this.tracked = [];
    this.focusId = null;
    this.mainTracked = true;
    this.discovered.clear();
    this.mounted = null;
    this.dirty = true;
    this.schedule('*');
    this.flush();
  }

  /** Test/debug: run `fn` without auto-starting found quests. */
  withoutAutoStarts<T>(fn: () => T): T {
    const prev = this.suspendStarts;
    this.suspendStarts = true;
    try { return fn(); } finally { this.suspendStarts = prev; }
  }
}

function fit(a: unknown, n: number): number[] {
  const src = Array.isArray(a) ? a : [];
  return Array.from({ length: n }, (_, i) => Number(src[i]) || 0);
}

function idMatches(pattern: string, id: string): boolean {
  return pattern.endsWith('*') ? id.startsWith(pattern.slice(0, -1)) : pattern === id;
}

function matches(m: EventMatch, type: string, p: any): boolean {
  return m.event === type && payloadMatches(p, m.match);
}

/** Every event type a quest listens to beyond the base set. */
function eventsOf(d: QuestDef): (keyof GameEvents)[] {
  const out = new Set<keyof GameEvents>();
  const fromObj = (o: Objective) => { if (o.type === 'event') out.add(o.on.event); };
  for (const s of d.steps) {
    s.objectives.forEach(fromObj);
    s.failOn?.forEach((m) => out.add(m.event));
    s.jumps?.forEach((m) => out.add(m.event));
  }
  d.extras?.forEach(fromObj);
  if (d.startOn) out.add(d.startOn.event);
  return [...out];
}

// Re-exported for content validation in tests.
export { fieldOk };
