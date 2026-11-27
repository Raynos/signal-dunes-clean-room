// Bounty board. Every notice becomes a quest of kind 'bounty' with two steps: the hunt, then the
// claim at the board (a talk objective on the 'board' NPC, so the normal dialogue flow pays out).
// Assigned to `G.bounties`.

import { G } from '../core/g';
import type { QuestDef } from './types';
import type { QuestSystem } from './questSystem';
import type { BoardChoice } from './dialogue';
import { BOUNTY_ROTATE_SECONDS, BOUNTY_SLOTS, ELITE_BOUNTIES, REPEAT_BOUNTIES, type BountyDef } from './content/bounties';
import { playerLevel } from './runtime';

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
}

const CLERK = 'Lastwater Clerk';

export function bountyQuestId(id: string): string {
  return `bounty_${id}`;
}

function toQuest(b: BountyDef): QuestDef {
  return {
    id: bountyQuestId(b.id), kind: 'bounty', title: b.title, level: b.level, region: 'zone',
    summary: b.poster[0].join(' '),
    repeatable: b.kind === 'repeat',
    rewards: b.rewards,
    steps: [
      {
        id: 'hunt', title: b.title, journal: b.poster.map((p) => p.join(' ')).join(' '),
        objectives: [b.objective], drops: b.drops,
      },
      {
        id: 'claim', title: 'Claim the Bounty', journal: 'The bounty board in Lastwater pays on proof.',
        objectives: [{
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
  private unsub: (() => void) | null = null;

  constructor(private quests: QuestSystem, private rng: () => number = Math.random) {
    for (const b of [...ELITE_BOUNTIES, ...REPEAT_BOUNTIES]) this.byId.set(b.id, b);
    quests.register([...this.byId.values()].map(toQuest));
    this.unsub = G.events?.on('quest:completed', (p) => {
      if (p.kind !== 'bounty') return;
      const id = p.id.replace(/^bounty_/, '');
      const i = this.offers.indexOf(id);
      if (i >= 0) this.replaceSlot(i);
    }) ?? null;
    this.fill();
  }

  dispose(): void {
    this.unsub?.();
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
      if (state === 'locked') continue;
      if (b.kind === 'repeat' && state === 'done') continue;
      out.push({
        id: b.id, questId: bountyQuestId(b.id), kind: b.kind, title: b.title, poster: b.poster, level: b.level, state,
        gold: b.rewards.gold ?? 0, xp: b.rewards.xp ?? 0,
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
        pages: [...v.poster, [`Reward: ${v.gold} marks.`]],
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
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = BOUNTY_ROTATE_SECONDS;
      this.reroll();
    }
    // Keep slots topped up as the player levels into new notices.
    if (this.offers.length < BOUNTY_SLOTS) this.fill();
  }

  serialize(): unknown {
    return { v: 1, offers: [...this.offers], timer: this.timer };
  }

  deserialize(data: unknown): void {
    const d = data as { offers?: unknown; timer?: unknown } | null;
    this.offers = Array.isArray(d?.offers) ? (d!.offers as unknown[]).map(String).filter((id) => this.byId.has(id)) : [];
    this.timer = Number(d?.timer) > 0 ? Number(d!.timer) : BOUNTY_ROTATE_SECONDS;
    this.fill();
  }

  reset(): void {
    this.offers = [];
    this.timer = BOUNTY_ROTATE_SECONDS;
    this.fill();
  }
}
