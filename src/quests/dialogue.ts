// Conversation runtime. Each NPC has a hub (greeting that tracks the story + a menu of topics)
// and quests inject their own scripts: offers, talk objectives and turn-ins. Main-quest talks open
// directly. The UI reads `current` and calls `choose(i)` / `advance()` / `close()`.
// Assigned to `G.dialog`.

import { G } from '../core/g';
import { NPC } from '../world/cast';
import type { Action, ChoiceTag, NpcScript, Page, QuestDef, Script, Topic } from './types';
import { emit, evalCond, runActions, speakerName } from './runtime';
import type { TalkRef } from './questSystem';

export interface DialogChoice {
  text: string;
  tag?: ChoiceTag;
}

export interface DialogView {
  npc: string;
  speaker: string;
  title: string;
  text: string;
  choices: DialogChoice[];
  gesture?: string;
}

interface RPage { speaker: string; text: string; gesture?: string }
interface RChoice extends DialogChoice { run: () => void }
interface Frame { pages: RPage[]; i: number; end: RChoice[]; node: string }

/** Choice objects the bounty board contributes to its own conversation. */
export interface BoardChoice { text: string; tag?: ChoiceTag; pages?: Page[]; run?: () => void; accept?: () => void }

export class Dialogue {
  current: DialogView | null = null;
  private scripts = new Map<string, NpcScript>();
  private npc: string | null = null;
  private frame: Frame | null = null;
  private local: { name: string; title: string } | null = null;
  private lastBark = new Map<string, string>();
  /** Topics already heard this session per npc (lets the UI dim them). */
  private heard = new Set<string>();

  constructor(scripts: NpcScript[] = []) {
    for (const s of scripts) this.scripts.set(s.npc, s);
  }

  script(npc: string): NpcScript | undefined {
    return this.scripts.get(npc);
  }

  get isOpen(): boolean {
    return this.current !== null;
  }

  get npcId(): string | null {
    return this.npc;
  }

  // -------------------------------------------------------------------------------------------
  // API
  // -------------------------------------------------------------------------------------------

  start(npcId: string): boolean {
    if (!NPC[npcId]) return false;
    if (this.current) this.close();
    this.npc = npcId;
    emit('npc:talk', { npc: npcId });
    const direct = this.talks().find((t) => t.open && t.direct);
    if (direct) this.playTalk(direct, false);
    else this.showHub(true);
    if (!this.frame) return false;
    emit('dialog:open', { npc: npcId, node: this.frame.node });
    return true;
  }

  startLocal(npcId: string, name: string, title: string, text: string, choices: BoardChoice[]): boolean {
    if (this.current) this.close();
    this.npc = npcId;
    this.local = { name, title };
    this.setFrame([{ speaker: name, text }], choices.map((c) => ({ text: c.text, tag: c.tag, run: () => { this.close(); c.run?.(); } })), `${npcId}:local`);
    emit('npc:talk', { npc: npcId });
    emit('dialog:open', { npc: npcId, node: `${npcId}:local` });
    return true;
  }

  choose(index: number): void {
    const f = this.frame;
    if (!f) return;
    const choices = this.choicesOf(f);
    const c = choices[index];
    if (c) c.run();
  }

  /** Next page; at the last page, takes the only choice if there is exactly one. */
  advance(): void {
    const f = this.frame;
    if (!f) return;
    if (f.i < f.pages.length - 1) {
      f.i++;
      this.render();
      return;
    }
    if (f.end.length === 1) f.end[0].run();
  }

  close(): void {
    const npc = this.npc;
    const wasOpen = this.current !== null;
    this.frame = null;
    this.current = null;
    this.npc = null;
    this.local = null;
    if (wasOpen && npc) emit('dialog:close', { npc });
  }

  bark(npcId: string): string {
    const s = this.scripts.get(npcId);
    if (!s) return '';
    const pool: string[] = [];
    for (const b of s.barks) if (evalCond(b.when)) pool.push(...b.lines);
    if (!pool.length) return '';
    const last = this.lastBark.get(npcId);
    const choices = pool.length > 1 ? pool.filter((l) => l !== last) : pool;
    const line = choices[Math.floor(Math.random() * choices.length)];
    this.lastBark.set(npcId, line);
    return line;
  }

  /** The greeting line the NPC would use right now (nameplates, tooltips). */
  greeting(npcId: string): string {
    const s = this.scripts.get(npcId);
    const g = s?.greet.find((v) => evalCond(v.when));
    if (!g) return NPC[npcId]?.blurb ?? '';
    return Array.isArray(g.say) ? g.say.join('\n') : g.say;
  }

  // -------------------------------------------------------------------------------------------
  // Frames
  // -------------------------------------------------------------------------------------------

  private choicesOf(f: Frame): RChoice[] {
    if (f.i < f.pages.length - 1) {
      const next: RChoice[] = [{ text: 'Continue', run: () => this.advance() }];
      if (f.pages.length >= 3 && f.end.length > 1) next.push({ text: 'Skip to choices', run: () => this.showChoices(f) });
      return next;
    }
    return f.end;
  }

  private showChoices(f: Frame): void {
    this.frame = f;
    f.i = f.pages.length - 1;
    this.render();
  }

  private setFrame(pages: RPage[], end: RChoice[], node: string): void {
    if (!pages.length) pages = [{ speaker: speakerName(this.npc ?? ''), text: '…' }];
    this.frame = { pages, i: 0, end, node };
    this.render();
  }

  private render(): void {
    const f = this.frame;
    const npc = this.npc;
    if (!f || !npc) {
      this.current = null;
      return;
    }
    const p = f.pages[f.i];
    this.current = {
      npc, speaker: p.speaker, title: this.local?.title ?? NPC[npc]?.title ?? '', text: p.text,
      choices: this.choicesOf(f).map((c) => (c.tag ? { text: c.text, tag: c.tag } : { text: c.text })),
      ...(p.gesture ? { gesture:p.gesture } : {}),
    };
  }

  private pages(list: Page[] | undefined): RPage[] {
    const npc = this.npc ?? '';
    return (list ?? []).map((pg) => {
      if (typeof pg === 'string') return { speaker: speakerName(npc), text: pg };
      if (Array.isArray(pg)) return { speaker: speakerName(npc), text: pg.join('\n') };
      const line = typeof pg.t === 'function' ? pg.t() : pg.t;
      return { speaker: speakerName(pg.s), text: Array.isArray(line) ? line.join('\n') : line, gesture:pg.gesture };
    });
  }

  private fx(effects: Action[] | undefined): void {
    runActions(effects, { source: `dialog:${this.npc}` });
  }

  /** Plays a script; `done` runs on completion, `abort` on an abort choice. */
  private playScript(s: Script, node: string, done: () => void, abort: () => void): void {
    const finish = () => {
      this.fx(s.effects);
      done();
    };
    const end: RChoice[] = [];
    for (const c of s.choices ?? []) {
      if (!evalCond(c.when)) continue;
      end.push({
        text: c.text, tag: c.tag,
        run: () => {
          this.fx(c.effects);
          if (c.abort) {
            abort();
            return;
          }
          const parent = this.frame;
          const after = c.returnToChoices && parent ? () => this.showChoices(parent) : finish;
          if (c.pages?.length) this.setFrame(this.pages(c.pages), [{ text: 'Continue', run: after }], `${node}:reply`);
          else after();
        },
      });
    }
    if (!end.length) end.push({ text: 'Continue', run: finish });
    this.setFrame(this.pages(s.pages), end, node);
  }

  private talks(): TalkRef[] {
    return this.npc && G.quests ? G.quests.pendingTalks(this.npc) : [];
  }

  private playTalk(t: TalkRef, fromHub: boolean): void {
    this.playScript(t.obj.say, `${t.questId}:${t.index}`, () => {
      if (t.kind === 'side' && this.npc) emit('story:cue', { id: 'npc_handin', arg: `${this.npc}:${t.questId}` });
      G.quests?.completeTalk(t.questId, t.index);
      this.afterQuestBeat(fromHub);
    }, () => (fromHub ? this.showHub(false) : this.close()));
  }

  /** After a quest conversation: chain straight into the next direct talk, else hub or close. */
  private afterQuestBeat(fromHub: boolean): void {
    if (!this.npc) return;
    const next = this.talks().find((t) => t.open && t.direct);
    if (next) {
      this.playTalk(next, fromHub);
      return;
    }
    // Something else still waiting at this NPC (a side quest turn-in, an offer): show the menu.
    const more = this.talks().some((t) => t.open) || (G.quests?.availableAt(this.npc).length ?? 0) > 0;
    if (fromHub || more) this.showHub(false);
    else this.close();
  }

  private playOffer(q: QuestDef): void {
    const o = q.offer!;
    const back = () => this.showHub(false);
    this.setFrame(this.pages(o.pages), [
      {
        text: o.accept ?? 'I will do it.', tag: 'quest',
        run: () => {
          G.quests?.start(q.id);
          if (o.after?.length) this.setFrame(this.pages(o.after), [{ text: 'Continue', run: () => this.afterQuestBeat(true) }], `${q.id}:after`);
          else this.afterQuestBeat(true);
        },
      },
      { text: o.decline ?? 'Not now.', tag: 'leave', run: back },
    ], `${q.id}:offer`);
  }

  private playTopic(t: Topic, back: () => void): void {
    this.heard.add(`${this.npc}:${t.id}`);
    this.fx(t.effects);
    if (t.close) {
      this.close();
      return;
    }
    const more = (t.more ?? []).filter((m) => evalCond(m.when));
    const end: RChoice[] = more.map((m) => ({ text: m.text, tag: m.tag, run: () => this.playTopic(m, back) }));
    end.push({ text: more.length ? 'Enough for now.' : 'Continue', run: back });
    this.setFrame(this.pages(t.pages), end, `${this.npc}:${t.id}`);
  }

  private showHub(first: boolean): void {
    const npc = this.npc;
    if (!npc) return;
    const s = this.scripts.get(npc);
    const greet = s?.greet.find((v) => evalCond(v.when));
    const greetText = greet ? (Array.isArray(greet.say) ? greet.say.join('\n') : greet.say) : NPC[npc]?.blurb ?? '…';
    const again = first ? undefined : s?.again;
    const text = again || greetText;
    const hub = () => this.showHub(false);
    const choices: RChoice[] = [];

    const talks = this.talks();
    for (const t of talks) {
      const d = G.quests?.def(t.questId);
      const label = t.obj.prompt ?? d?.title ?? 'About the work';
      if (t.open) choices.push({ text: label, tag: 'quest', run: () => this.playTalk(t, true) });
      else if (t.obj.waiting?.length) {
        choices.push({
          text: label, tag: 'quest',
          run: () => this.setFrame(this.pages(t.obj.waiting), [{ text: 'Continue', run: hub }], `${t.questId}:waiting`),
        });
      }
    }
    for (const q of G.quests?.availableAt(npc) ?? []) {
      choices.push({ text: q.title, tag: 'quest', run: () => this.playOffer(q) });
    }
    if (npc === 'board' && G.bounties?.boardChoices) {
      for (const b of G.bounties.boardChoices() as BoardChoice[]) {
        choices.push({
          text: b.text, tag: b.tag ?? 'bounty',
          run: () => {
            b.run?.();
            const end: RChoice[] = b.accept
              ? [{ text: 'Take the notice.', tag: 'bounty', run: () => { b.accept!(); hub(); } }, { text: 'Leave it.', tag: 'leave', run: hub }]
              : [{ text: 'Continue', run: hub }];
            this.setFrame(this.pages(b.pages ?? ['Done.']), end, `board:${b.text}`);
          },
        });
      }
    }
    const bench = G.rpg?.crafting;
    if (bench?.vendor(npc)) {
      choices.push({ text: 'Work at the bench.', tag: 'shop', run: () => bench.menu(npc) });
    }
    if (npc === 'fenn' && G.rpg?.rewardDeliveries?.().length > 0) {
      choices.push({ text: 'Collect my held gear.', tag: 'shop', run: () => {
        const deliveries: { id: string; name: string; count: number }[] = G.rpg.rewardDeliveries();
        this.setFrame(this.pages([['I put these by the cistern, where the sand cannot get at them.']]), [
          ...deliveries.map((d) => ({ text: `${d.name} ×${d.count}`, tag: 'shop' as const, run: () => {
            if (!G.rpg.claimDelivery(d.id)) emit('ui:toast', { text: 'Make room in your pack first.', kind: 'warn' });
            hub();
          } })),
          { text: 'Back.', tag: 'leave', run: hub },
        ], 'fenn:deliveries');
      } });
    }
    for (const t of s?.topics ?? []) {
      if (!evalCond(t.when)) continue;
      choices.push({ text: t.text, tag: t.tag, run: () => this.playTopic(t, hub) });
    }
    choices.push({ text: 'Farewell.', tag: 'leave', run: () => this.close() });
    this.setFrame([{ speaker: speakerName(npc === 'board' ? 'Bounty Board' : npc), text, gesture:again ? undefined : greet?.gesture }], choices, `${npc}:hub`);
  }
}
