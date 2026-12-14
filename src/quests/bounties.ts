// Bounty board. Every notice becomes a quest of kind 'bounty' with two steps: the hunt, then the
// claim at the board (a talk objective on the 'board' NPC, so the normal dialogue flow pays out).
// Assigned to `G.bounties`.

import { G } from '../core/g';
import { wakeSample, type WakeField } from '../combat/wakes';
import type { QuestDef } from './types';
import type { QuestSystem } from './questSystem';
import type { BoardChoice } from './dialogue';
import { BOUNTY_ROTATE_SECONDS, BOUNTY_SLOTS, ELITE_BOUNTIES, REPEAT_BOUNTIES, type BountyDef } from './content/bounties';
import { actorIs, playerLevel } from './runtime';

export type BountyState = 'offered' | 'active' | 'ready' | 'done' | 'locked';

export interface BountyView {
  id: string;
  questId: string;
  kind: 'elite' | 'repeat';
  title: string;
  poster: string[][];
  level: number;
  state: BountyState;
  gold: number;
  xp: number;
  clause?: string;
  record?: HuntRecord;
}

export interface HuntRecord { best: number | null; stamps: number }
interface HuntAttempt { seconds: number; clause: boolean }
type Maneuver = 'bank' | 'lash' | 'drop' | 'evade' | 'aim';
const COUNTER_WINDOW = 1.55;
const TRAVERSAL_WINDOW = 3;
const CLAUSES: Readonly<Record<string, { target: string | string[]; move: Maneuver; text: string }>> = {
  r_skitterers: { target: 'skitter', move: 'bank', text: 'Strike a skitter after riding an attack’s sand bank.' },
  r_rays: { target: 'duneray', move: 'aim', text: 'Put a ranged shot into a ray’s weak point.' },
  r_striders: { target: 'strider', move: 'evade', text: 'Turn a dodge into a strike against a strider.' },
  r_bonepickers: { target: 'bonepicker', move: 'lash', text: 'Land a cut within three seconds of a lash catch.' },
  r_feathers: { target: 'kite', move: 'aim', text: 'Hold a moving kite in the sight and hit its weak point.' },
  r_glass: { target: ['golem', 'glassling'], move: 'aim', text: 'Shoot the open core while a Glass creature is exposed.' },
  r_banner: { target: ['rider', 'raider', 'marksman'], move: 'evade', text: 'Evade a Banner strike and answer before the next one.' },
  r_torspawn: { target: 'torspawn', move: 'drop', text: 'Release a lash and strike a moving torspawn within three seconds.' },
};

const CLERK = 'Lastwater Clerk';

export function bountyQuestId(id: string): string {
  return `bounty_${id}`;
}

function toQuest(b: BountyDef): QuestDef {
  const hasStoryProof = b.id === 'captain_rusk';
  return {
    id: bountyQuestId(b.id), kind: 'bounty', title: b.title, level: b.level, region: 'zone',
    summary: b.poster[0].join(' '),
    repeatable: b.kind === 'repeat',
    rewards: b.rewards,
    repeatRewards: b.kind === 'repeat' ? { xp: 0, gold: 0 } : undefined,
    steps: [
      {
        id: 'hunt', title: b.title, journal: b.poster.map((p) => p.join(' ')).join(' '),
        mode: hasStoryProof ? 'any' : undefined,
        objectives: [b.objective, ...(hasStoryProof ? [{ type: 'flag' as const, flag: 'rusk_defeated', text: 'Bring word of Rusk’s defeat at the Red Gate' }] : [])], drops: b.drops,
      },
      {
        id: 'claim', title: 'Claim the Bounty', journal: 'The bounty board in Lastwater pays on proof.',
        objectives: [ ...(b.turnIn ? [{ type: 'collect' as const, item: b.turnIn.item, count: b.turnIn.count, text: 'Keep the promised proof in your pack' }] : []), {
          type: 'talk', npc: 'board', text: 'Claim the bounty at the Lastwater board', prompt: `Claim: ${b.title}`, direct: false,
          say: {
            pages: [{
              s: CLERK,
              t: b.kind === 'elite'
                ? ['The clerk reads the notice twice, looks at you once, and counts out the marks.', 'The notice comes down.']
                : ['The clerk counts what you brought, counts out the marks, and pins up a fresh notice.'],
            }],
          },
        }],
        onComplete: b.turnIn ? [{ do: 'take', item: b.turnIn.item, count: b.turnIn.count }] : undefined,
      },
    ],
  };
}

export class Bounties {
  /** Repeatable notices currently pinned (ids into REPEAT_BOUNTIES). */
  offers: string[] = [];
  private timer = BOUNTY_ROTATE_SECONDS;
  private byId = new Map<string, BountyDef>();
  private readonly unsubs: (() => void)[] = [];
  private attempts: Record<string, HuntAttempt> = {};
  readonly records: Record<string, HuntRecord> = {};
  private now = 0;
  private maneuvers: Record<Exclude<Maneuver, 'aim' | 'evade'>, number> = { bank: -20, lash: -20, drop: -20 };
  private readonly evades = new Map<number, number>();
  private readonly bank = wakeSample();

  constructor(private quests: QuestSystem, private rng: () => number = Math.random) {
    for (const b of [...ELITE_BOUNTIES, ...REPEAT_BOUNTIES]) this.byId.set(b.id, b);
    quests.register([...this.byId.values()].map(toQuest));
    const ev = G.events;
    if (ev) this.unsubs.push(ev.on('quest:completed', (p) => {
      if (p.kind !== 'bounty') return;
      const id = p.id.replace(/^bounty_/, '');
      if (this.byId.get(id)?.kind === 'repeat') this.logContract(id);
      const i = this.offers.indexOf(id);
      if (i >= 0) this.replaceSlot(i);
    }), ev.on('quest:started', (p) => {
      const id = p.id.replace(/^bounty_/, '');
      if (CLAUSES[id]) this.attempts[id] = { seconds: 0, clause: false };
    }), ev.on('player:grapple', ({ phase }) => {
      if (G.trials?.current) return;
      if (phase === 'latch') this.maneuvers.lash = this.now;
      if (phase === 'release') this.maneuvers.drop = this.now;
    }), ev.on('combat:evaded', ({ attacker }) => {
      if (!G.trials?.current) this.evades.set(attacker.id, this.now);
    }),
    ev.on('combat:hit', (p) => {
      if (G.trials?.current || p.attacker?.kind !== 'player' || p.amount <= 0) return;
      for (const id of Object.keys(this.attempts)) {
        const a = this.attempts[id], c = CLAUSES[id];
        if (!c || a.clause || !this.quests.isActive(bountyQuestId(id))) continue;
        const targets = Array.isArray(c.target) ? c.target : [c.target];
        if (!targets.some((t) => actorIs(p.target, t))) continue;
        if (c.move === 'aim') a.clause = !!p.weak && (p.kind === 'arrow' || p.kind === 'bullet');
        else if (c.move === 'evade') a.clause = this.now - (this.evades.get(p.target.id) ?? -Infinity) <= COUNTER_WINDOW;
        else a.clause = this.now - this.maneuvers[c.move] <= TRAVERSAL_WINDOW;
      }
    }));
    this.fill();
  }

  dispose(): void {
    for (const off of this.unsubs) off();
  }

  def(id: string): BountyDef | undefined {
    return this.byId.get(id);
  }

  private stateOf(b: BountyDef): BountyState {
    const qid = bountyQuestId(b.id);
    const status = this.quests.status(qid);
    if (status === 'active') {
      return this.quests.pendingTalks('board').some((t) => t.questId === qid && t.open) ? 'ready' : 'active';
    }
    if (b.kind === 'elite') {
      if (status === 'done') return 'done';
      return playerLevel() >= b.minLevel ? 'offered' : 'locked';
    }
    return this.offers.includes(b.id) ? 'offered' : 'done';
  }

  /** Everything the board UI should show: elite notices, pinned repeatables, and taken ones. */
  list(): BountyView[] {
    const out: BountyView[] = [];
    for (const b of this.byId.values()) {
      const state = this.stateOf(b);
      if (b.kind === 'repeat' && state === 'done') continue;
      const repeat = b.kind === 'repeat' && this.quests.completions(bountyQuestId(b.id)) > 0;
      out.push({
        id: b.id, questId: bountyQuestId(b.id), kind: b.kind, title: b.title, poster: b.poster, level: b.level, state,
        gold: repeat ? 0 : b.rewards.gold ?? 0, xp: repeat ? 0 : b.rewards.xp ?? 0,
        clause: CLAUSES[b.id]?.text, record: this.records[b.id],
      });
    }
    return out.sort((a, b) => a.level - b.level);
  }

  accept(id: string): boolean {
    const b = this.byId.get(id);
    if (!b || this.stateOf(b) !== 'offered') return false;
    return this.quests.start(bountyQuestId(id), { force: true });
  }

  /** Claim a finished bounty without opening the dialogue (bounty panel button). */
  turnIn(id: string): boolean {
    const qid = bountyQuestId(id);
    const t = this.quests.pendingTalks('board').find((x) => x.questId === qid && x.open);
    return t ? this.quests.completeTalk(qid, t.index) : false;
  }

  marker(): 'turnin' | 'available' | null {
    const views = this.list();
    if (views.some((v) => v.state === 'ready')) return 'turnin';
    if (views.some((v) => v.state === 'offered')) return 'available';
    return null;
  }

  /** Offers for the board's conversation hub. Claims come through the quests' talk objectives. */
  boardChoices(): BoardChoice[] {
    return this.list()
      .filter((v) => v.state === 'offered')
      .map((v) => ({
        text: `${v.title} (Lv ${v.level})`, tag: 'bounty' as const,
        pages: [...v.poster, [v.gold ? `Reward: ${v.gold} marks.` : 'This return goes on your personal record.', ...(v.clause ? [v.clause] : [])]],
        accept: () => { this.accept(v.id); },
      }));
  }

  private eligibleRepeats(): BountyDef[] {
    const lvl = playerLevel();
    const busy = new Set(this.offers);
    const free = REPEAT_BOUNTIES.filter((b) => !busy.has(b.id) && this.quests.status(bountyQuestId(b.id)) !== 'active');
    const near = free.filter((b) => b.minLevel <= lvl && b.level <= lvl + 3);
    if (near.length) return near;
    const open = free.filter((b) => b.minLevel <= lvl);
    return open.length ? open : free.filter((b) => b.minLevel <= lvl + 2);
  }

  private pick(): string | null {
    const pool = this.eligibleRepeats();
    if (!pool.length) return null;
    return pool[Math.floor(this.rng() * pool.length)].id;
  }

  private fill(): void {
    this.offers = this.offers.filter((id) => this.byId.has(id));
    let guard = 10;
    while (this.offers.length < BOUNTY_SLOTS && guard-- > 0) {
      const id = this.pick();
      if (!id) break;
      this.offers.push(id);
    }
  }

  private replaceSlot(i: number): void {
    this.offers.splice(i, 1);
    this.fill();
    G.events?.emit('quest:tracker', {});
  }

  /** Replace every notice nobody has taken. */
  reroll(): void {
    this.offers = this.offers.filter((id) => this.quests.status(bountyQuestId(id)) === 'active');
    this.fill();
    G.events?.emit('quest:tracker', {});
  }

  update(dt: number): void {
    this.now += dt;
    const motor = G.motor;
    const field = G.wakes as WakeField | undefined;
    if (motor?.ridingWake && motor.state === 'slide' && field) {
      const bank = field.sample(motor.pos.x, motor.pos.z, this.bank);
      const cut = field.list.find(wake => wake.id === bank.id)?.cut;
      if (cut && cut.kind !== 'singer' && bank.height > 0.075) this.maneuvers.bank = this.now;
    }
    for (const [id, at] of this.evades) if (this.now - at > COUNTER_WINDOW) this.evades.delete(id);
    for (const [id, a] of Object.entries(this.attempts)) {
      const q = bountyQuestId(id);
      if (!this.quests.isActive(q)) { delete this.attempts[id]; continue; }
      if (this.quests.currentStep(q)?.id === 'hunt') a.seconds += dt;
    }
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = BOUNTY_ROTATE_SECONDS;
      this.reroll();
    }
    // Keep slots topped up as the player levels into new notices.
    if (this.offers.length < BOUNTY_SLOTS) this.fill();
  }

  serialize(): unknown {
    return { v: 2, offers: [...this.offers], timer: this.timer, attempts: this.attempts, records: this.records };
  }

  deserialize(data: unknown): void {
    const d = data as { offers?: unknown; timer?: unknown; attempts?: Record<string, HuntAttempt>; records?: Record<string, HuntRecord> } | null;
    this.offers = Array.isArray(d?.offers) ? (d!.offers as unknown[]).map(String).filter((id) => this.byId.has(id)) : [];
    this.timer = Number(d?.timer) > 0 ? Number(d!.timer) : BOUNTY_ROTATE_SECONDS;
    this.attempts = {};
    this.maneuvers = { bank: -20, lash: -20, drop: -20 };
    this.evades.clear();
    for (const key of Object.keys(this.records)) delete this.records[key];
    for (const id of Object.keys(CLAUSES)) {
      const a = d?.attempts?.[id], r = d?.records?.[id];
      if (a && Number.isFinite(a.seconds)) this.attempts[id] = { seconds: Math.max(0, a.seconds), clause: !!a.clause };
      if (r) this.records[id] = { best: Number.isFinite(r.best) ? Math.max(0, r.best!) : null, stamps: Math.max(0, Math.floor(Number(r.stamps) || 0)) };
    }
    this.fill();
  }

  reset(): void {
    this.offers = [];
    this.timer = BOUNTY_ROTATE_SECONDS;
    this.now = 0;
    this.maneuvers = { bank: -20, lash: -20, drop: -20 };
    this.evades.clear();
    for (const key of Object.keys(this.records)) delete this.records[key];
    this.attempts = {};
    this.fill();
  }

  private logContract(id: string): void {
    const a = this.attempts[id];
    if (!a) return;
    const r = this.records[id] ?? { best: null, stamps: 0 };
    if (a.seconds > 0.5 && (r.best === null || a.seconds < r.best)) r.best = Math.round(a.seconds * 100) / 100;
    if (a.clause) {
      r.stamps++;
      G.story?.inc('lash_knots');
      G.events?.emit('story:cue', { id: 'hunt_clause_met', arg: id });
      G.events?.emit('ui:toast', { text: 'The clerk ties a new knot in your lash.', kind: 'loot' });
    }
    this.records[id] = r;
    delete this.attempts[id];
    // A repeat with no mark or XP change still has a time and thread to save.
    G.rpg?.requestSave?.();
  }
}
