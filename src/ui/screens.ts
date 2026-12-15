// Screens: the tabbed hub (pack, journal, map, settings), pause, shop, bounty board, dialogue,
// title and death. Each is rendered as HTML when its state changes (never per frame) and driven
// by one delegated click handler (`data-act`), so touch, mouse and keyboard all take the same path.
//
// Opening a screen turns gameplay input off; the ones in PAUSES also stop the clock (G.paused).
// `ui:open` is emitted when the open panel changes and consumed when another system asks for one.

import { G } from '../core/g';
import type { QuestDef } from '../quests/types';
import { haptic, type Input } from '../core/input';
import { ALL_ACTIONS, type Action } from '../core/contracts';
import { ACTION_NAMES, canBindKey, KEY_DEFAULTS, PAD_DEFAULTS, PAD_LABELS } from '../core/inputBindings';
import { EQUIP_SLOTS, ITEMS, RARITY_COLOR, RARITY_NAME, type EquipSlot, type ItemDef, type Rarity } from '../rpg/items';
import { SHOPS, type ShopId } from '../rpg/shops';
import { hasSave, newGame, saveGame, saveInfo } from '../rpg/save';
import { startSpot, unstuck } from '../entities/unstuck';
import { biomeNameAt } from '../world/zone';
import { icon } from './icons';
import { itemArt } from './itemArt';
import { comparisonTable, objectPlate, weaponMoves } from './itemInspect';
import { Chart } from './chart';
import type { HeroPreview } from './heroPreview';
import { controlGuide, formatDuration, journalBody, type JournalTab } from './journal';
import { creditsBody, deathBody, endingBody, preloadEndingArt, seal } from './presentation';
import { witnessDrawing } from './witness';
import { REPEAT_BOUNTIES, THREADS } from '../quests/content/bounties';
import { el, esc } from './dom';
import { optionsBody, settingValue, type BindingKind, type OptionPage, type PendingBind } from './options';
import { NUMBER_RANGES } from './settings';
import type { UI, UISettings } from './index';

export type Panel =
  | 'inventory' | 'quests' | 'map' | 'settings' | 'pause' | 'shop' | 'bounties' | 'dialog' | 'title' | 'death' | 'character' | 'context' | 'chat' | 'ending' | 'credits' | 'help' | null;

const HUB = ['inventory', 'quests', 'map', 'settings'] as const;
const HUB_TABS: [string, string, string, string][] = [
  ['inventory', 'bag', 'Pack', 'I'], ['quests', 'journal', 'Journal', 'J'], ['map', 'map', 'Chart', 'M'], ['settings', 'settings', 'Settings', ''],
];
const PAUSES = new Set<Panel>(['inventory', 'quests', 'map', 'settings', 'pause', 'shop', 'bounties', 'title', 'context', 'chat', 'ending', 'credits', 'help']);
const SLOT_ICON: Record<EquipSlot, string> = { melee: 'w_scimitar', whip: 'w_whip', ranged: 'w_bow', garb: 'garb', charm: 'charm' };
const SLOT_NAME: Record<EquipSlot, string> = { melee: 'Blade', whip: 'Whip', ranged: 'Ranged', garb: 'Garb', charm: 'Charm' };
/** Rarity inks that read on parchment (RARITY_COLOR is for dark panels). */
const RARITY_INK: Record<string, string> = { common: '#5a4a36', fine: '#2e7d1e', rare: '#1f5fae', epic: '#7a2fb8', legend: '#a8640a' };
const KIND_NAME: Record<string, string> = { weapon: 'Weapon', garb: 'Garb', charm: 'Charm', consumable: 'Provision', material: 'Material', trophy: 'Trophy', quest: 'Quest item', mount: 'Mount gear' };
const USE_LABEL: Record<string, string> = {
  bitter_coffee: 'Drink', grit_salve: 'Apply', fire_oil: 'Apply', camel_feed: 'Feed camel', camel_writ: 'Hire camel',
  salt_cake: 'Eat', kite_jerky: 'Eat', date_bread: 'Eat',
};
const CHOICE_ICON: Record<string, string> = { quest: 'quest', shop: 'coin', leave: 'back', bounty: 'bounty' };
const SHOP_FAIL: Record<string, string> = {
  gold: 'Not enough marks.', bag_full: 'Your pack is full.', level: 'You are not seasoned enough for that yet.', locked: 'Not for sale yet.',
  sold_out: 'Sold out.', owned: 'You already own it.', cannot_sell: 'Nobody will buy that.', requires_previous: 'Buy the earlier work first.',
};
const DEATH_LINES = [
  'The dunes keep what they take. They did not keep you.',
  'Sand in the mouth, the Signal in the ears. Get up.',
  'Somewhere a camel is waiting, unimpressed.',
];

const price = (n: number, ok = true) => `<span class="price${ok ? '' : ' no'}">${icon('coin')}${n}</span>`;

export class Screens {
  cur: Panel = null;
  private layer: HTMLElement;
  private scr: Record<string, HTMLElement> = {};
  private announced: Panel = null;
  private emitting = false;
  private paused = false;

  private sel: string | null = null;
  private selQuest: string | null = null;
  private journalTab: JournalTab | null = null;
  private selectedFind: string | null = null;
  private wrongNotes = new Map<string, number>();
  private observations = new Map<string, string>();
  private conversations: { speaker: string; text: string }[] = [];
  private replayTimers: number[] = [];
  private awaitingEnding = false;
  private creditsT = 0;
  private deathCause = '';
  private dirty = false;

  private shopId: ShopId | null = null;
  private shopTab: 'buy' | 'sell' | 'back' | 'craft' = 'buy';
  private shopSel: string | null = null;

  private dlgView: any = null;
  private dlgText = '';
  private dlgN = 0;
  private dlgDone = true;
  private dlgA: HTMLElement | null = null;
  private dlgRest: HTMLElement | null = null;
  private dlgBox: HTMLElement | null = null;
  private dlgShown = -1;

  private deathT = 0;
  private armNew = false;
  private channel: 'zone' | 'party' | 'log' = 'zone';

  private chart: Chart;
  private preview?: HeroPreview;
  private previewItem: string | null = null;
  private previewLoading = false;
  private previewTurns = 0;
  private optionPage: OptionPage = 'controls';
  private bindingKind: BindingKind = 'keys';
  private bindPending: PendingBind | null = null;
  private bindStatus = '';
  private previousFocus: HTMLElement | null = null;
  private padRangeControl: HTMLInputElement | null = null;
  private padRangeDirection = 0;
  private padRangeDelay = 0;

  constructor(private ui: UI) {
    this.layer = ui.screenLayer;
    this.chart = new Chart(ui);
    for (const k of ['win', 'small', 'shop', 'board', 'dlg', 'title', 'death', 'chat', 'context', 'ending', 'credits', 'help']) {
      const e = el('scr' + (['dlg', 'title', 'death', 'ending', 'credits'].includes(k) ? ' ' + k : ''));
      this.scr[k] = e;
      this.layer.appendChild(e);
    }
    this.layer.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (t && this.layer.contains(t)) this.act(t.dataset.act!, t.dataset.arg ?? '', t);
    });
    this.layer.addEventListener('input', (e) => this.settingInput(e));
    addEventListener('keydown', this.captureBinding, { capture: true });
    addEventListener('pointerdown', (e) => {
      if (this.bindPending?.kind !== 'keys' || e.pointerType !== 'mouse') return;
      e.preventDefault();
      e.stopPropagation();
      this.assignKey('Mouse' + e.button);
    }, { capture: true });
    addEventListener('keydown', (e) => this.key(e));

    const ev = G.events;
    ev.on('ui:open', (p) => {
      if (this.emitting) return;
      if (p.panel === null) this.close();
      else this.open(p.panel);
    });
    ev.on('dialog:open', () => this.open('dialog'));
    ev.on('dialog:close', () => {
      if (this.cur === 'dialog') this.hide();
    });
    ev.on('shop:open', (p) => this.open('shop', p.shop));
    ev.on('player:died', (e) => {
      this.deathCause = e.killer?.name ?? '';
      this.deathT = 1.3;
    });
    ev.on('player:respawn', () => {
      this.deathT = 0;
      if (this.cur === 'death') this.hide();
    });
    const inv = () => { this.dirty = true; };
    ev.on('rpg:inventory', inv);
    ev.on('rpg:gold', inv);
    ev.on('quest:tracker', inv);
    ev.on('world:collect', inv);
    ev.on('story:cue', (cue) => {
      if (cue.id === 'epilogue') preloadEndingArt();
      if (cue.id === 'journey_completed') this.awaitingEnding = true;
      if (cue.id === 'uc_wrong_note') {
        const id = G.quests?.currentStep?.('main_08_undercroft')?.id;
        if (id) this.wrongNotes.set(id, (this.wrongNotes.get(id) ?? 0) + 1);
      }
    });
    ev.on('quest:completed', (quest) => { if (quest.id === 'main_10_long_signal' && !G.journey) this.awaitingEnding = true; });
    ev.on('actor:aggro', ({ actor }) => {
      const name = actor.name;
      if (this.observations.has(name)) return;
      const clue = this.fieldClue(name);
      if (clue) this.observations.set(name, clue);
    });
  }

  /** True while the HUD should be out of the way. */
  get hidesHud(): boolean {
    return this.cur !== null;
  }

  onLayout() {
    // Each of these already responds to CSS or its own ResizeObserver. Keep its active
    // paragraph, search field or credits roll alive through a change of orientation.
    if (this.cur !== null && this.cur !== 'dialog' && this.cur !== 'map' && this.cur !== 'credits') this.render();
  }

  // ============================================================================== open / close

  open(p: Panel, arg?: string) {
    if (p === null) return this.close();
    if (p === 'pause' && G.journey?.completed) preloadEndingArt();
    if (this.cur === null) this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (p !== 'settings') this.bindPending = null;
    if (p !== 'quests') this.stopReplay();
    if (p === 'credits') this.creditsT = 24;
    if (p === 'character') p = 'inventory';
    if (p === 'dialog' && !G.dialog?.isOpen) return;
    if (p === 'shop') {
      if (arg && arg in SHOPS) this.shopId = arg as ShopId;
      if (!this.shopId) return;
      this.shopTab = 'buy';
      this.shopSel = null;
    }
    if (this.cur === 'inventory' && p !== 'inventory') { G.rpg?.markSeen?.(); this.previewItem = null; this.preview?.mount(null); }
    if (p === 'title') this.armNew = false;
    if (p === 'map' && this.cur !== 'map') this.chart.enter();
    if (p !== 'map' && this.cur === 'map') this.chart.unmount();
    if (p === 'chat') G.social?.markRead?.();
    this.cur = p;
    this.render();
    this.sync();
  }

  /** Close what is open (Esc, the X, the backdrop). The title needs a choice, so it stays. */
  close() {
    const p = this.cur;
    if (p === 'title' && this.armNew) {
      this.armNew = false;
      this.renderTitle();
      return;
    }
    if (p === null || p === 'title' || p === 'death') return;
    if (this.fromTitle) {
      // Settings opened from the title go back to it.
      this.fromTitle = false;
      this.open('title');
      return;
    }
    if (p === 'shop') {
      if (this.shopId) G.events.emit('shop:close', { shop: this.shopId });
      if (G.dialog?.isOpen) {
        this.cur = 'dialog';
        this.dlgView = null;
        this.render();
        this.sync();
        return;
      }
    }
    if (p === 'dialog' && G.dialog?.isOpen) {
      G.dialog.close(); // emits dialog:close -> hide()
      if (this.cur === null) return;
    }
    if (p === 'inventory') { G.rpg?.markSeen?.(); this.previewItem = null; this.preview?.mount(null); }
    this.hide();
  }

  private hide() {
    if (this.cur === 'map') this.chart.unmount();
    this.stopReplay();
    this.cur = null;
    for (const k in this.scr) this.scr[k].classList.remove('on');
    this.sync();
    if (this.previousFocus?.isConnected && G.input?.device !== 'touch') this.previousFocus.focus({ preventScroll: true });
    this.previousFocus = null;
  }

  toggle(p: Panel) {
    const c = this.cur;
    if (c === p) this.close();
    else if (c === null || c === 'pause' || (HUB as readonly string[]).includes(c as string)) this.open(p);
  }

  private sync() {
    const c = this.cur;
    G.titleActive = c === 'title' || this.fromTitle;
    this.ui.root.dataset.hud = c === null ? 'on' : 'off';
    this.ui.root.toggleAttribute('data-dialogue', c === 'dialog');
    G.input?.setGameplayEnabled(c === null);
    const paused = PAUSES.has(c);
    if (paused !== this.paused) {
      this.paused = paused;
      G.paused = paused;
      G.events.emit('game:pause', { paused });
    }
    const ext: Panel = c === 'settings' || c === 'title' ? 'pause' : c === 'death' ? null : c;
    if (ext !== this.announced) {
      this.announced = ext;
      this.emitting = true;
      G.events.emit('ui:open', { panel: ext as any });
      this.emitting = false;
    }
  }

  private show(k: string, html: string): HTMLElement {
    const s = this.scr[k];
    const active = document.activeElement;
    const old = active instanceof HTMLElement && s.contains(active) ? active : null;
    const hadPanel = s.classList.contains('on');
    const scrollers = ['.col.main', '.col.side', '.chart-sidebar'].map((sel) => [sel, s.querySelector(sel)?.scrollTop ?? 0] as const);
    for (const o in this.scr) if (o !== k) this.scr[o].classList.remove('on');
    s.innerHTML = html;
    s.classList.add('on');
    s.setAttribute('role', 'dialog');
    s.setAttribute('aria-modal', 'true');
    s.setAttribute('aria-label', s.querySelector('h1,h2')?.textContent?.trim() || String(this.cur ?? 'Game'));
    for (const [sel, top] of scrollers) if (top > 0) s.querySelector(sel)?.scrollTo({ top });
    const actions = [...s.querySelectorAll<HTMLElement>('[data-act]')];
    for (const act of actions) {
      if (act instanceof HTMLButtonElement || act.classList.contains('dim') || act.classList.contains('dbox')) continue;
      act.setAttribute('role', 'button');
      act.tabIndex = 0;
      if (act.classList.contains('dis')) act.setAttribute('aria-disabled', 'true');
    }
    if (G.input?.device !== 'touch' && (old || !hadPanel)) {
      const focus = this.focusables();
      const replacement = old ? focus.find((control) => (old.id && control.id === old.id) ||
        (old.dataset.act && control.dataset.act === old.dataset.act && control.dataset.arg === old.dataset.arg)) : null;
      const first = replacement ?? focus[0];
      first?.focus({ preventScroll: true });
    }
    return s;
  }

  // ============================================================================== frame

  update(dt: number) {
    const inp = G.input;
    if (this.awaitingEnding && this.cur === null && G.cam?.mode !== 'cinematic' && !G.boss?.active) {
      this.awaitingEnding = false;
      this.open('ending');
    }
    if (this.cur === 'credits') {
      this.creditsT -= dt;
      if (this.creditsT <= 0) { this.hide(); return; }
    }
    if (this.deathT > 0) {
      this.deathT -= dt;
      if (this.deathT <= 0 && (G.player?.deadTimer ?? 1) > 0) {
        this.cur = 'death';
        this.render();
        this.sync();
      }
    }
    if (inp && !this.padMenu(inp as Input, dt)) {
      if (inp.pressed('pause')) {
        inp.consume('pause');
        if (this.cur === null) this.open('pause');
        else this.close();
      } else if (inp.pressed('inventory')) this.toggle('inventory');
      else if (inp.pressed('quests')) this.toggle('quests');
      else if (inp.pressed('map')) this.toggle('map');
    }
    const c = this.cur;
    if (c === null) return;
    if (c === 'dialog') this.stepDialog(dt);
    else if (c === 'map') this.chart.update(); else if (this.dirty && (c === 'inventory' || c === 'quests' || c === 'shop' || c === 'bounties')) this.render();
    this.dirty = false;
  }

  private key(e: KeyboardEvent) {
    const c = this.cur;
    if (c === null && e.code === 'KeyL' && !e.repeat && !e.metaKey && !e.ctrlKey) { this.open('chat'); return; }
    if (c === null || e.repeat || e.metaKey || e.defaultPrevented) return;
    const code = e.code;
    const editing = e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches('input, select, textarea'));
    if (editing && code === 'Escape') { e.preventDefault(); this.close(); return; }
    if (editing && code !== 'Tab') return;
    if (code === 'Tab') {
      const focus = this.focusables();
      const i = focus.indexOf(document.activeElement as HTMLElement);
      if (focus.length && (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === focus.length - 1))) {
        e.preventDefault();
        focus[e.shiftKey ? focus.length - 1 : 0].focus();
      }
      return;
    }
    if ((code === 'Enter' || code === 'Space') && e.target instanceof HTMLElement && e.target.getAttribute('role') === 'button') {
      e.preventDefault();
      e.target.click();
      return;
    }
    if (c === 'dialog') {
      const interact = (G.input as Input | undefined)?.keyOwner?.(code) === 'interact';
      if (interact || ((code === 'Enter' || code === 'Space') && !(e.target instanceof HTMLButtonElement))) {
        e.preventDefault();
        this.dlgNext();
      } else if (code.startsWith('Digit')) {
        const n = parseInt(code.slice(5), 10) - 1;
        if (n >= 0 && this.dlgDone) this.dlgChoose(n);
      }
    } else if (c === 'title') {
      if ((code === 'Enter' || code === 'Space') && !this.armNew && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        this.act(hasSave() ? 'continue' : 'new', '', this.scr.title);
      }
    } else if (c === 'death') {
      if (code === 'Enter' || code === 'Space') this.act('rise', '', this.scr.death);
    } else if (c !== 'map' && (HUB as readonly string[]).includes(c as string)) {
      const i = (HUB as readonly string[]).indexOf(c as string);
      if (code === 'KeyE' || code === 'ArrowRight') this.open(HUB[(i + 1) % HUB.length]);
      else if (code === 'KeyQ' || code === 'ArrowLeft') this.open(HUB[(i + HUB.length - 1) % HUB.length]);
    }
  }

  // ============================================================================== render

  private render() {
    const c = this.cur;
    this.dirty = false;
    switch (c) {
      case 'inventory': case 'quests': case 'map': case 'settings': this.renderHub(c); break;
      case 'pause': this.renderPause(); break;
      case 'shop': this.renderShop(); break;
      case 'bounties': this.renderBoard(); break;
      case 'dialog': this.renderDialog(); break;
      case 'title': this.renderTitle(); break;
      case 'death': this.renderDeath(); break;
      case 'context': this.renderContext(); break;
      case 'chat': this.renderChat(); break;
      case 'ending': this.renderEnding(); break;
      case 'credits': this.renderCredits(); break;
      case 'help': this.renderHelp(); break;
    }
  }

  private head(title: string, sub: string, gold = true): string {
    return `<div class="hd-row"><h2 class="ttl">${title}${sub ? `<small>${sub}</small>` : ''}</h2>${gold ? `<div class="gold">${icon('coin')}<span>${G.rpg?.gold ?? 0}</span></div>` : '<div class="sp"></div>'}<button type="button" class="xbtn" data-act="close" aria-label="Close">${icon('close')}</button></div>`;
  }

  private renderContext() {
    const options: { id: string; prompt: string }[] = G.interact?.alternatives?.() ?? [];
    const rows = options.map((choice) => `<button type="button" class="bt context-choice" data-act="context-use" data-arg="${esc(choice.id)}">${esc(choice.prompt)}${icon('next')}</button>`).join('');
    this.show('context', `<div class="dim" data-act="close"></div><div class="win small paper">${this.head('Nearby', '', false)}<div class="body"><div class="col main">${rows}</div></div></div>`);
  }

  private renderChat() {
    const social = G.social;
    const tab = ([['zone', 'Road reports'], ['party', 'Companions'], ['log', 'Combat log']] as const).map(([id, name]) =>
      `<button type="button" class="tab${this.channel === id ? ' on' : ''}" data-act="channel" data-arg="${id}" aria-pressed="${this.channel === id}">${name}</button>`).join('');
    const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    let feed = '', side = '';
    if (this.channel === 'zone') {
      const messages: { id: number; speaker: string; text: string; kind: string; when: number; site?: { name: string } }[] = social?.messages ?? [];
      feed = messages.slice().reverse().map((m) => `<article class="signal-report ${esc(m.kind)}"><div class="report-voice">${icon(m.kind === 'reply' ? 'talk' : 'speaker')}<strong>${esc(m.speaker)}</strong><time>${clock(m.when)}</time></div><p>${esc(m.text)}</p>${m.site ? `<button type="button" class="report-place" data-act="report-site" data-arg="${m.id}">${icon('p_quest')}${esc(m.site.name)}</button>` : ''}</article>`).join('') || '<p class="empty">The roads are quiet.</p>';
      const replies: { id: string; label: string }[] = social?.replies ?? [];
      side = replies.length ? '<h3 class="h2">Send a reply</h3>' + replies.map((r) => `<button type="button" class="bt ghost report-reply" data-act="reply" data-arg="${esc(r.id)}">${esc(r.label)}</button>`).join('') : '';
    } else if (this.channel === 'party') {
      const party: { id: string; name: string; role: string; status: string }[] = social?.party ?? [];
      feed = party.map((partner) => `<article class="signal-report"><div class="report-voice">${icon('character')}<strong>${esc(partner.name)}</strong></div><p>${esc(partner.role)} · ${esc(partner.status)}</p></article>`).join('') || '<p class="empty">You’re travelling alone.</p>';
    } else {
      feed = this.ui.hud.logEntries.slice().reverse().map((entry) => `<article class="signal-report ${esc(entry.kind)}"><time>${clock(entry.time)}</time><p>${esc(entry.text)}</p></article>`).join('') || '<p class="empty">No events recorded yet.</p>';
    }
    this.show('chat', `<div class="dim" data-act="close"></div><div class="win paper chat-window">${this.head('Road Channel', 'Lastwater', false)}<div class="tabs">${tab}</div><div class="body" data-channel="${this.channel}"><div class="col main reports">${feed}</div><div class="col side report-actions">${side}</div></div></div>`);
  }

  private renderHub(c: 'inventory' | 'quests' | 'map' | 'settings') {
    let title = '', sub = '', body = '', skin = '';
    if (c === 'inventory') {
      title = 'Pack';
      skin = ' pack-window';
      body = this.invBody();
    } else if (c === 'quests') {
      title = 'Journal';
      skin = ' journal-window';
      body = this.questBody();
    } else if (c === 'map') {
      title = 'Chart';
      sub = 'Signal Dunes';
      skin = ' chart-window';
      body = this.chart.body();
    } else {
      title = 'Settings';
      skin = ' settings-window';
      body = this.settingsBody();
    }
    const tabs = HUB_TABS.map(([id, ic, name, key]) => `<button type="button" class="tab${id === c ? ' on' : ''}" data-act="tab" data-arg="${id}" aria-pressed="${id === c}">${icon(ic)}<span>${name}</span>${key ? `<span class="key" aria-hidden="true">${key}</span>` : ''}</button>`).join('');
    const s = this.show('win', `<div class="dim" data-act="close"></div><div class="win paper${skin}">${this.head(title, sub)}<div class="tabs">${tabs}</div><div class="body">${body}</div></div>`);
    if (c === 'map') this.chart.mount(s);
    if (c === 'inventory') this.mountPreview(s);
  }

  // ---- pack -----------------------------------------------------------------------------------

  private mountPreview(screen: HTMLElement) {
    if (this.preview) {
      this.preview.mount(screen.querySelector('.pack-preview canvas'), this.previewItem);
      return;
    }
    if (this.previewLoading) return;
    this.previewLoading = true;
    void import('./heroPreview').then(({ HeroPreview }) => {
      this.preview = new HeroPreview();
      this.preview.turn(this.previewTurns);
      this.previewTurns = 0;
      if (this.cur === 'inventory') this.preview.mount(this.scr.win.querySelector('.pack-preview canvas'), this.previewItem);
    }).catch((error) => console.warn('[pack] preview unavailable:', error)).finally(() => {
      this.previewLoading = false;
    });
  }

  private slotHtml(id: string, count: number, opts: { isNew?: boolean; up?: boolean; sel?: boolean; slot?: EquipSlot } = {}): string {
    const d = ITEMS[id];
    if (!d) return '<div class="slot"></div>';
    const label = opts.slot ? `${SLOT_NAME[opts.slot]} · ${d.name}` : count > 1 ? `${d.name} · ${count}` : d.name;
    return `<button type="button" class="slot has${opts.sel ? ' sel' : ''}" style="--rc:${RARITY_COLOR[d.rarity]}"
      data-act="item" data-arg="${esc(id)}" aria-pressed="${!!opts.sel}" aria-label="${esc(label)}" title="${esc(label)}">
      ${itemArt(d.id, d.icon)}${count > 1 ? `<span class="ct">${count}</span>` : ''}
      ${opts.isNew ? '<i class="nw"></i>' : ''}${opts.up ? '<span class="up" aria-hidden="true">▲</span>' : ''}
      ${d.slot ? `<span class="lvl">${d.level}</span>` : ''}${opts.slot ? `<span class="lab">${SLOT_NAME[opts.slot]}</span>` : ''}</button>`;
  }

  private invBody(): string {
    const r = G.rpg;
    if (!r) return '<div class="col main"><div class="empty">Nothing to carry yet.</div></div>';
    const inv = r.inventory;
    let eq = '';
    for (const s of EQUIP_SLOTS) {
      const id: string | null = inv.equipped[s];
      const d = id ? ITEMS[id] : null;
      eq += d
        ? this.slotHtml(d.id, 1, { sel: this.sel === id, slot: s })
        : `<div class="slot empty">${icon(SLOT_ICON[s])}<span class="lab">${SLOT_NAME[s]}</span></div>`;
    }
    let bag = '';
    for (const b of inv.bag) bag += this.slotHtml(b.id, b.count, { isNew: b.isNew, up: inv.isUpgrade(b.id), sel: this.sel === b.id });
    for (let i = inv.bag.length; i < inv.capacity; i++) bag += '<div class="slot"></div>';
    let keys = '';
    for (const id in inv.keyItems) if (inv.keyItems[id] > 0) keys += this.slotHtml(id, inv.keyItems[id], { sel: this.sel === id });
    const st = r.stats, wm = r.getWeapon('melee'), wr = r.getWeapon('ranged');
    const stat = (name: string, value: number | string) => `<div><span>${name}</span><strong>${value}</strong></div>`;
    const stats = [stat('Health', `${Math.round(r.hp)} / ${Math.round(r.maxHp)}`), stat('Defence', Math.round(st.defence)),
      wm ? stat('Blade damage', wm.hitDamage) : '', wr ? stat('Ranged damage', wr.hitDamage) : '',
      wm ? stat('Blade critical chance', Math.round(Math.min(.95, wm.crit + st.critChance) * 100) + '%') : '',
      stat('Waterskin', `${r.waterskin.charges} / ${r.waterskin.max}`)].join('');
    const fitting = this.previewItem ? ITEMS[this.previewItem]?.name : null;
    const portraitLabel = fitting ? `Previewing ${fitting}` : 'Current equipped heroine';
    const look = `<div class="pack-summary">
      <div class="pack-preview">${seal}<canvas role="img" aria-label="${esc(portraitLabel)}"></canvas>
        <div class="pack-turn"><button type="button" data-act="pack-turn" data-arg="-1" aria-label="Rotate heroine left">‹</button>
          <button type="button" data-act="pack-turn" data-arg="1" aria-label="Rotate heroine right">›</button></div>
      </div>
      <div class="pack-stats"><div class="pack-level">Level ${r.level}</div><div class="pack-name">Wanderer</div>
        ${fitting ? `<p class="pack-fitting">${esc(portraitLabel)}</p>` : ''}<div class="pack-numbers">${stats}</div>
      </div>
    </div>`;
    const main = `<div class="col main pack-main">${look}<div class="h2">Equipped</div><div class="eq">${eq}</div>
      <div class="h2">Bag <small>${inv.bag.length} / ${inv.capacity}</small><button type="button" class="bt sm ghost" data-act="sort">${icon('sort')}Sort</button></div><div class="grid">${bag}</div>
      ${keys ? `<div class="h2">Kept close</div><div class="grid">${keys}</div>` : ''}</div>`;
    const d = this.sel ? ITEMS[this.sel] : null;
    return main + `<div class="col side pack-detail">${d && r.countItem(d.id) > 0 ? this.itemCard(d, 'pack') : ''}</div>`;
  }

  private itemCard(d: ItemDef, ctx: 'pack' | 'buy' | 'sell', extra = ''): string {
    const r = G.rpg, inv = r.inventory;
    const eqSlot = EQUIP_SLOTS.find((s) => inv.equipped[s] === d.id);
    const cmp = d.slot && !eqSlot ? r.compare(d.id) : null;
    const cur = cmp && cmp.current ? ITEMS[cmp.current] : null;
    const low = r.level < d.reqLevel;
    let btns = '';
    if (ctx === 'pack') {
      if (d.slot) btns += eqSlot ? `<button type="button" class="bt ghost" data-act="unequip" data-arg="${eqSlot}">Unequip</button>`
        : `<button type="button" class="bt gold" data-act="equip" data-arg="${esc(d.id)}"${low ? ' disabled' : ''}>${icon('check')}Equip</button>`;
      if (!eqSlot && (d.garb || d.weapon)) {
        const previewing = this.previewItem === d.id;
        btns += `<button type="button" class="bt ghost" data-act="pack-try" data-arg="${esc(d.id)}" aria-pressed="${previewing}">
          ${previewing ? 'Show equipped' : d.garb ? 'Try on' : 'Inspect in hand'}</button>`;
      }
      if (d.use) btns += `<button type="button" class="bt" data-act="use" data-arg="${esc(d.id)}"${low ? ' disabled' : ''}>${USE_LABEL[d.id] ?? 'Use'}</button>`;
    }
    return `<article class="card item-card" data-kind="${d.kind}" style="--rcd:${RARITY_INK[d.rarity]}">
      <div class="rar">${RARITY_NAME[d.rarity]} ${KIND_NAME[d.kind] ?? ''}${d.slot ? ` · Level ${d.level}` : ''}</div>
      <div class="object-display${cur ? ' comparison' : ''}">${cur ? objectPlate(cur, 'Worn') : ''}
        ${objectPlate(d, cur ? 'Selected' : eqSlot ? 'Equipped' : undefined)}</div>
      ${low ? `<p class="item-requirement">Requires level ${d.reqLevel}</p>` : ''}
      <div class="cardbtns">${btns}${extra}</div>${comparisonTable(d, cur)}
      ${d.special ? `<div class="spec">${esc(d.special)}</div>` : ''}${weaponMoves(d)}
      ${d.garb ? '' : `<p class="item-description">${esc(d.desc)}</p>`}
      ${d.flavor ? `<p class="flav">${esc(d.flavor)}</p>` : ''}</article>`;
  }

  // ---- journal --------------------------------------------------------------------------------

  private questBody(): string {
    return journalBody({ tab: this.journalTab, quest: this.selQuest, find: this.selectedFind,
      puzzleHints: this.wrongNotes, observations: this.observations, conversations: this.conversations });
  }

  private fieldClue(name: string): string {
    if (/Clatter/i.test(name)) return 'When the pale claw lodges, the lash has a short opening. The back of its cut carries you uphill.';
    if (/Pale Howler/i.test(name)) return 'The pale throat swells before it calls. Break the call before the pack closes.';
    if (/Gilt Finback|Greyfin/i.test(name)) return 'Watch the split track. The false ripple crosses stone. The real fin turns and bares its jaw.';
    if (/Gilded Warden/i.test(name)) return 'The hinged shield declares its protected side. Cross behind it when it plants.';
    if (/Ray|Carrion/i.test(name)) return 'Read the shadow under the dive. Moving sideways lets the wing pass before it climbs.';
    if (/Rusk/i.test(name)) return 'His lance declares the lane. At the end of a pass the rider can be caught with the lash.';
    if (/Tyrant|Golem/i.test(name)) return 'The bright branch leads to the strike. The dim flank opens as the charge goes through the ground.';
    if (/Cantor/i.test(name)) return 'The raised hand takes a breath of dust before the ring. The missing beat opens the chest.';
    return '';
  }

  private stopReplay() {
    for (const timer of this.replayTimers) clearTimeout(timer);
    this.replayTimers.length = 0;
  }

  private replayVoices(raw: string) {
    this.stopReplay();
    if (!raw) { G.collectibles?.playVoices?.(); return; }
    const voices = raw.split(',').map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i <= 4).slice(0, 5);
    if (!voices.length) { G.collectibles?.playVoices?.(); return; }
    const matches = this.layer.querySelectorAll<HTMLElement>('.scr.on .voice-strip li');
    const pitch = [.8, .9, 1.06, 1.2];
    voices.forEach((voice, i) => {
      this.replayTimers.push(window.setTimeout(() => {
        for (const mark of matches) mark.classList.toggle('sounding', Number(mark.dataset.voice) === voice);
        if (voice < 4) G.audio?.play?.('signal_ping', { vol: .45, pitch: pitch[voice] });
      }, 440 * i));
    });
    this.replayTimers.push(window.setTimeout(() => { for (const mark of matches) mark.classList.remove('sounding'); }, 440 * voices.length + 130));
  }

  // ---- settings -------------------------------------------------------------------------------

  private settingsBody(): string {
    return optionsBody(this.ui.settings, this.optionPage, this.bindingKind, this.bindPending, this.bindStatus);
  }

  private settingInput(e: Event) {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || !input.dataset.setting || this.cur !== 'settings') return;
    const key = input.dataset.setting as keyof UISettings;
    const s = this.ui.settings;
    if (input.type === 'range') {
      const range = NUMBER_RANGES[key];
      if (!range || !Number.isFinite(input.valueAsNumber)) return;
      const value = Math.min(range[1], Math.max(range[0], input.valueAsNumber));
      (s as unknown as Record<string, number>)[key] = value;
      const output = input.nextElementSibling;
      if (output) output.textContent = settingValue(key, value);
    } else if (input.type === 'checkbox' && typeof s[key] === 'boolean') {
      (s as unknown as Record<string, boolean>)[key] = input.checked;
      if (key === 'gyro' && input.checked) {
        void (G.input as Input).enableGyro?.().then((ok) => {
          if (ok || !s.gyro) return;
          s.gyro = false;
          this.ui.applySettings();
          if (input.isConnected) input.checked = false;
          this.ui.toast('Motion aiming is unavailable.', 'warn');
        });
      }
    }
    this.ui.applySettings();
  }

  private captureBinding = (e: KeyboardEvent) => {
    const waiting = this.bindPending;
    if (!waiting || e.repeat || this.cur !== 'settings') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { this.bindPending = null; this.bindStatus = ''; this.render(); }
    else if (waiting.kind === 'keys' && !e.metaKey && !e.altKey) this.assignKey(e.code);
  };

  private assignKey(code: string) {
    const action = this.bindPending?.action;
    if (!action || !canBindKey(code)) {
      this.bindStatus = 'That input is reserved. Choose another.';
      this.render();
      return;
    }
    const s = this.ui.settings;
    const old = s.keyBindings[action] ?? KEY_DEFAULTS[action][0];
    const owner = (G.input as Input).keyOwner?.(code);
    s.keyBindings = { ...s.keyBindings, ...(owner && owner !== action ? { [owner]: old } : null), [action]: code };
    this.bindStatus = `${ACTION_NAMES[action]} updated.`;
    this.bindPending = null;
    this.ui.applySettings();
    this.render();
  }

  private assignPad(button: number) {
    const action = this.bindPending?.action;
    if (!action || button < 0 || button >= PAD_LABELS.length) return;
    const s = this.ui.settings;
    const old = s.padBindings[action] ?? PAD_DEFAULTS[action];
    const owner = ALL_ACTIONS.find((key) => (s.padBindings[key] ?? PAD_DEFAULTS[key]) === button);
    s.padBindings = { ...s.padBindings, ...(owner && owner !== action ? { [owner]: old } : null), [action]: button };
    this.bindStatus = `${ACTION_NAMES[action]} updated.`;
    this.bindPending = null;
    this.ui.applySettings();
    this.render();
  }

  private focusables(): HTMLElement[] {
    return [...this.layer.querySelectorAll<HTMLElement>('.scr.on button:not(:disabled), .scr.on input:not(:disabled), .scr.on [role="button"][tabindex="0"], .scr.on canvas[tabindex="0"], .scr.on summary')].filter((control) => control.getClientRects().length && control.getAttribute('aria-disabled') !== 'true');
  }

  private padMenu(input: Input, dt: number) {
    if (!this.cur || input.device !== 'gamepad') { this.padRangeControl = null; return false; }
    const pad = input.gamepad;
    if (!pad) return false;
    if (this.bindPending?.kind === 'pad' && pad.pressedButton >= 0) { this.assignPad(pad.pressedButton); return true; }
    if (pad.pressed(1)) { this.close(); return true; }
    const focus = this.focusables();
    const index = focus.indexOf(document.activeElement as HTMLElement);
    const next = (delta: number) => index < 0 ? (delta < 0 ? focus.length - 1 : 0) : (index + delta + focus.length) % focus.length;
    if (pad.pressed(12)) focus[next(-1)]?.focus();
    else if (pad.pressed(13)) focus[next(1)]?.focus();
    else if (this.adjustPadRange(pad, focus[index], dt)) return true;
    else if (pad.pressed(14)) focus[next(-1)]?.focus();
    else if (pad.pressed(15)) focus[next(1)]?.focus();
    else if (pad.pressed(0)) {
      if (this.cur === 'dialog' && index < 0) this.dlgNext();
      else (focus[index] ?? focus[0])?.click();
    } else return false;
    return true;
  }

  private adjustPadRange(pad: Input['gamepad'], control: HTMLElement | undefined, dt: number): boolean {
    const direction = Number(pad.held(15)) - Number(pad.held(14));
    if (!(control instanceof HTMLInputElement) || control.type !== 'range' || direction === 0) {
      this.padRangeControl = null;
      return false;
    }
    if (this.padRangeControl !== control || this.padRangeDirection !== direction) {
      this.padRangeControl = control;
      this.padRangeDirection = direction;
      this.padRangeDelay = .34;
    } else {
      this.padRangeDelay -= dt;
      if (this.padRangeDelay > 0) return true;
      this.padRangeDelay = .075;
    }
    const previous = control.value;
    if (direction > 0) control.stepUp();
    else control.stepDown();
    if (control.value !== previous) control.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  // ---- pause ----------------------------------------------------------------------------------

  private renderPause() {
    const r = G.rpg, m = G.motor;
    const info = saveInfo();
    const ago = info ? Math.max(0, Math.round((Date.now() - info.savedAt) / 60000)) : -1;
    const hub = (act: string, arg: string, ic: string, name: string) => `<button type="button" class="hubb" data-act="${act}" data-arg="${arg}">${icon(ic)}<span>${name}</span></button>`;
    const extra = G.trials?.current ? hub('leave-memory', '', 'back', 'Leave memory') : (G.journey?.completed || G.story?.has?.('game_complete')) ? hub('tab', 'ending', 'star', 'Journey record') : '';
    const retry = G.story?.has?.('dry_run_retry') ? hub('retry-race', '', 'mount', 'Retry the Dry Run') : '';
    const area = G.discovery?.areaName || (m ? biomeNameAt(m.pos.x, m.pos.z) : 'Signal Dunes');
    this.show('small', `<div class="dim" data-act="close"></div><div class="win small paper pause-window">${this.head('Paused', '', false)}<div class="body"><div class="col main"><div class="h1">${esc(area)}</div><div class="muted">Level ${r?.level ?? 1}${ago >= 0 ? ` · saved ${ago < 1 ? 'just now' : ago + ' min ago'}` : ''}</div><div class="hub">${hub('close', '', 'next', 'Resume')}${hub('tab', 'inventory', 'bag', 'Pack')}${hub('tab', 'quests', 'journal', 'Journal')}${hub('tab', 'map', 'map', 'Chart')}${hub('tab', 'chat', 'talk', 'Road Channel' + (this.ui.chatUnread ? ` · ${this.ui.chatUnread}` : ''))}${hub('tab', 'settings', 'settings', 'Settings')}${hub('tab', 'help', 'journal', 'Controls')}${extra}${retry}</div><div class="pause-footer"><button type="button" class="bt ghost" data-act="unstuck">Unstuck</button><button type="button" class="bt ghost" data-act="title">Title screen</button></div></div></div></div>`);
  }

  private renderHelp() {
    this.show('help', `<div class="dim" data-act="close"></div><div class="win paper help-window">${this.head('Controls', '', false)}<div class="body"><div class="col main">${controlGuide()}<button type="button" class="bt ghost" data-act="tab" data-arg="settings">Change controls</button></div></div></div>`);
  }

  // ---- shop -----------------------------------------------------------------------------------

  private renderShop() {
    const r = G.rpg, id = this.shopId;
    if (!r || !id) return;
    const def = SHOPS[id], shops = r.shops, tab = this.shopTab;
    const crafting: { id: string; name: string; item: string; price: number; desc: string; materials: { name: string; have: number; need: number }[]; reason?: string }[] = r.crafting?.list?.(id) ?? [];
    let rows = '', card = '';
    if (tab === 'buy') {
      const list = shops.listing(id);
      if (!this.shopSel || !list.some((x: any) => x.entry.id === this.shopSel)) this.shopSel = list[0]?.entry.id ?? null;
      for (const x of list) {
        const rc = RARITY_COLOR[x.rarity as Rarity] ?? '#8a6a34';
        const off = x.locked || x.owned;
        const selected = x.entry.id === this.shopSel;
        rows += `<button type="button" class="li${selected ? ' sel' : ''}${off ? ' dis' : ''}" data-act="shop-sel" data-arg="${esc(x.entry.id)}" aria-pressed="${selected}">
          <span class="slot has" style="--rc:${rc}">${itemArt(x.entry.id, x.icon)}</span><span><span class="lt">${esc(x.name)}</span>
          <span class="ls">${x.owned ? 'Owned' : x.locked ? esc(x.lockedReason ?? 'Locked') : x.remaining !== undefined ? `${x.remaining} left` : esc(x.desc)}</span></span>
          <span class="lr">${x.owned ? '' : price(x.price, x.affordable)}</span></button>`;
      }
      const x = list.find((y: any) => y.entry.id === this.shopSel);
      if (x) {
        const buy = `<button type="button" class="bt gold" data-act="buy" data-arg="${esc(x.entry.id)}"${x.locked || x.owned || !x.affordable ? ' disabled' : ''}>${icon('coin')}Buy · ${x.price}</button>`;
        const d = x.entry.kind === 'item' ? ITEMS[x.entry.id] : null;
        card = d ? this.itemCard(d, 'buy', buy) : `<div class="card"><div class="rar">Craftwork</div><div class="hero"><div class="slot has">${icon(x.icon)}</div><div><div class="h1">${esc(x.name)}</div></div></div><div>${esc(x.desc)}</div><div class="cardbtns">${buy}</div></div>`;
      }
    } else if (tab === 'sell') {
      const bag = r.inventory.bag.filter((b: any) => shops.sellValue(b.id, 1) > 0);
      if (!this.shopSel || !bag.some((b: any) => b.id === this.shopSel)) this.shopSel = bag[0]?.id ?? null;
      for (const b of bag) {
        const d = ITEMS[b.id];
        rows += `<button type="button" class="li${b.id === this.shopSel ? ' sel' : ''}" data-act="shop-sel" data-arg="${esc(b.id)}" aria-pressed="${b.id === this.shopSel}">
          <span class="slot has" style="--rc:${RARITY_COLOR[d.rarity]}">${itemArt(d.id, d.icon)}${b.count > 1 ? `<span class="ct">${b.count}</span>` : ''}</span>
          <span><span class="lt">${esc(d.name)}</span><span class="ls">${KIND_NAME[d.kind] ?? ''}</span></span>
          <span class="lr">${price(shops.sellValue(b.id, 1))}</span></button>`;
      }
      if (!bag.length) rows = '<div class="empty">Nothing here a trader would want.</div>';
      const b = bag.find((y: any) => y.id === this.shopSel);
      if (b) {
        const one = shops.sellValue(b.id, 1);
        card = this.itemCard(ITEMS[b.id], 'sell', `<button type="button" class="bt gold" data-act="sell" data-arg="1">Sell · ${one}</button>${b.count > 1 ? `<button type="button" class="bt" data-act="sell" data-arg="${b.count}">Sell all · ${shops.sellValue(b.id, b.count)}</button>` : ''}`);
      }
      rows = `<div class="row" style="margin-bottom:1rem"><button type="button" class="bt ghost" data-act="sell-mats">Sell all materials</button></div>` + rows;
    } else if (tab === 'craft') {
      if (!crafting.some((entry) => entry.id === this.shopSel)) this.shopSel = crafting[0]?.id ?? null;
      rows = crafting.map((work) => `<button type="button" class="li${work.id === this.shopSel ? ' sel' : ''}" data-act="shop-sel" data-arg="${esc(work.id)}" aria-pressed="${work.id === this.shopSel}">
        <span class="slot has">${itemArt(work.item, ITEMS[work.item]?.icon)}</span><span><span class="lt">${esc(work.name)}</span>
        <span class="ls">${esc(work.reason ?? 'Ready')}</span></span><span class="lr">${price(work.price)}</span></button>`).join('');
      const entry = crafting.find((work) => work.id === this.shopSel);
      if (entry) {
        const list = entry.materials.map((mat) => `<li><span>${esc(mat.name)}</span><b>${mat.have} / ${mat.need}</b></li>`).join('');
        const object = ITEMS[entry.item] ? objectPlate(ITEMS[entry.item], 'Craftwork') : `<div class="h1">${esc(entry.name)}</div>`;
        card = `<div class="card craft-card">${object}<p>${esc(entry.desc)}</p><ul>${list}</ul>${entry.reason ? `<div class="note">${esc(entry.reason)}</div>` : ''}<button type="button" class="bt gold" data-act="craft" data-arg="${esc(entry.id)}"${entry.reason ? ' disabled' : ''}>${icon('coin')}Craft · ${entry.price}</button></div>`;
      }
    } else {
      const list = shops.buybackList;
      if (list.length && (this.shopSel === null || !list[Number(this.shopSel)])) this.shopSel = '0';
      list.forEach((b: any, i: number) => {
        const d = ITEMS[b.id];
        if (d) rows += `<button type="button" class="li${this.shopSel === String(i) ? ' sel' : ''}" data-act="shop-sel" data-arg="${i}" aria-pressed="${this.shopSel === String(i)}">
          <span class="slot has" style="--rc:${RARITY_COLOR[d.rarity]}">${itemArt(d.id, d.icon)}${b.count > 1 ? `<span class="ct">${b.count}</span>` : ''}</span>
          <span><span class="lt">${esc(d.name)}</span><span class="ls">${b.count || 1} in this lot</span></span>
          <span class="lr">${price(b.price, r.gold >= b.price)}</span></button>`;
      });
      if (!list.length) rows = '<div class="empty">Nothing sold this visit.</div>';
      const i = Number(this.shopSel); const entry = list[i]; const d = entry ? ITEMS[entry.id] : null;
      if (d) card = this.itemCard(d, 'buy', `<button type="button" class="bt gold" data-act="buyback" data-arg="${i}"${r.gold < entry.price ? ' disabled' : ''}>Buy back · ${entry.price}</button>`);
    }
    const pages = [['buy', 'coin', 'Buy'], ['sell', 'bag', 'Sell'], ['back', 'back', 'Buy back']];
    if (crafting.length) pages.push(['craft', 'w_scimitar', 'Craft']);
    const tabs = pages.map(([t, ic, n]) => `<button type="button" class="tab${t === tab ? ' on' : ''}" data-act="shop-tab" data-arg="${t}" aria-pressed="${tab === t}">${icon(ic)}<span>${n}</span></button>`).join('');
    this.show('shop', `<div class="dim" data-act="close"></div><div class="win paper shop-window">${this.head(esc(def.name), '')}<div class="tabs">${tabs}</div><div class="body"><div class="col main shop-list">${rows}</div><div class="col side shop-detail">${card}</div></div></div>`);
  }

  // ---- bounty board ---------------------------------------------------------------------------

  private renderBoard() {
    const list: any[] = G.bounties?.list?.() ?? [];
    // Keep the full tally when a notice leaves the board.
    let knots=0;
    const ledger=REPEAT_BOUNTIES.map(b=>{
      const r=G.bounties?.records?.[b.id];
      if(!r?.stamps)return '';
      knots+=r.stamps;
      const dye=THREADS[b.id].toString(16).padStart(6,'0');
      return `<li><i aria-hidden="true" style="--dye:#${dye}"></i><span>${esc(b.title)}${r.best?' · '+esc(formatDuration(r.best)):''}</span><strong>× ${r.stamps}</strong></li>`;
    }).join('');
    const threads=knots?`<details class="lash-ledger"><summary>${knots} mastery knot${knots===1?'':'s'} on your lash</summary><ul>${ledger}</ul></details>`:'';
    const posters = list.map((b) => {
      const lines = (b.poster?.[0] ?? []).map((l: string) => `<p>${esc(l)}</p>`).join('');
      const name = b.title.replace(/^Wanted: /i, '');
      const btn = b.state === 'offered' ? `<button type="button" class="bt" data-act="bounty-take" data-arg="${esc(b.id)}" aria-label="Take the notice for ${esc(name)}">Take the notice</button>`
        : b.state === 'ready' ? `<button type="button" class="bt gold" data-act="bounty-claim" data-arg="${esc(b.id)}" aria-label="Claim reward for ${esc(name)}">${icon('coin')}Claim reward</button>` : '';
      const best = [b.record?.best ? 'Best '+formatDuration(b.record.best) : '',b.record?.stamps ? b.record.stamps+' mastery knot'+(b.record.stamps===1?'':'s') : ''].filter(Boolean).join(' · ');
      return `<article class="poster${b.state === 'done' ? ' done' : ''}"><div class="wl">Level ${b.level}${b.state === 'done' ? ' · Paid' : b.state === 'active' ? ' · Hunt in progress' : ''}</div><canvas width="320" height="136" data-witness="${esc(b.id)}" role="img" aria-label="Witness sketch for ${esc(name)}"></canvas><h3 class="pn">${esc(name)}</h3>${lines}${b.clause ? `<p class="mastery-clause">${esc(b.clause)}</p>` : ''}${best ? `<p class="hunt-best">${esc(best)}</p>` : ''}${b.gold || b.xp ? `<div class="rw"><span>${icon('coin')}${b.gold}</span><span>${icon('star')}${b.xp} XP</span></div>` : ''}${btn}</article>`;
    }).join('');
    const screen = this.show('board', `<div class="dim" data-act="close"></div><div class="win paper">${this.head('Bounty Board', 'Lastwater')}<div class="body"><div class="col main">${threads}${posters ? `<div class="board">${posters}</div>` : '<div class="empty">The board is bare. Come back when the caravans are in.</div>'}</div></div></div>`);
    for (const canvas of screen.querySelectorAll<HTMLCanvasElement>('[data-witness]')) witnessDrawing(canvas, canvas.dataset.witness ?? '');
  }

  // ---- dialogue -------------------------------------------------------------------------------

  private renderDialog() {
    const v = G.dialog?.current;
    if (!v) return;
    if (v !== this.dlgView) {
      const recent = this.conversations.at(-1);
      if (!recent || recent.speaker !== v.speaker || recent.text !== v.text) this.conversations.push({ speaker: v.speaker, text: v.text });
      if (this.conversations.length > 60) this.conversations.shift();
    }
    this.dlgView = v;
    this.dlgText = v.text;
    this.dlgN = 0;
    this.dlgShown = -1;
    this.dlgDone = false;
    const you = /^you$/i.test(v.speaker) || v.speaker === G.player?.name;
    const hasChoice = (v.choices?.length ?? 0) > 1 || v.choices?.some((choice: { tag?: string; text: string }) => choice.tag || choice.text !== 'Continue');
    const s = this.show('dlg', `<div class="dim"></div><div class="dbox paper" data-act="dlg-next"><h2 class="who${you ? ' you' : ''}"><span>${esc(v.speaker)}</span>${v.title && !you ? `<small>${esc(v.title)}</small>` : ''}</h2><div class="dialogue-body"><div class="txt"><span class="dialogue-line">${esc(v.text)}</span><span aria-hidden="true"><span class="a"></span><span class="rest"></span></span></div><div class="dialogue-options"><div class="choices" role="group" aria-label="Responses"></div></div><div class="dialogue-nav"><button type="button" data-act="dlg-next">Continue ${icon('next')}</button>${hasChoice ? '<button type="button" data-act="dlg-skip">Skip to choice</button>' : ''}</div></div></div>`);
    this.dlgBox = s.querySelector('.dbox');
    this.dlgA = s.querySelector('.a');
    this.dlgRest = s.querySelector('.rest');
    this.dlgRest!.textContent = v.text;
    if (this.ui.settings.dialogueInstant) this.dlgFinish();
  }

  private stepDialog(dt: number) {
    const d = G.dialog;
    const v = d?.current;
    if (!v) {
      this.hide();
      return;
    }
    if (v !== this.dlgView) this.renderDialog();
    if (this.dlgDone) return;
    this.dlgN += dt * 55;
    const n = Math.min(this.dlgText.length, Math.floor(this.dlgN));
    if (n !== this.dlgShown) {
      this.dlgShown = n;
      this.dlgA!.textContent = this.dlgText.slice(0, n);
      this.dlgRest!.textContent = this.dlgText.slice(n);
    }
    if (n >= this.dlgText.length) this.dlgFinish();
  }

  private dlgFinish() {
    if (this.dlgDone) return;
    this.dlgDone = true;
    const v = this.dlgView, box = this.dlgBox!;
    this.dlgA!.textContent = this.dlgText;
    this.dlgRest!.textContent = '';
    const ch: { text: string; tag?: string }[] = v.choices ?? [];
    const plain = ch.length === 0 || (ch.length === 1 && !ch[0].tag && ch[0].text === 'Continue');
    if (!plain) {
      box.classList.add('pick');
      const choices = box.querySelector('.choices')!;
      choices.innerHTML = ch.map((c, i) => `<button type="button" class="choice ${esc(c.tag ?? '')}" data-act="dlg-choice" data-arg="${i}"><span class="n" aria-hidden="true">${i + 1}</span>${icon(CHOICE_ICON[c.tag ?? ''] ?? 'talk')}<span>${esc(c.text)}</span></button>`).join('');
      if (G.input?.device !== 'touch' && box.querySelector('.dialogue-nav')?.contains(document.activeElement)) {
        choices.querySelector('button')?.focus({ preventScroll: true });
      }
    }
  }

  private dlgNext() {
    const d = G.dialog;
    if (!d?.current) return;
    if (!this.dlgDone) {
      this.dlgFinish();
      return;
    }
    const ch = this.dlgView?.choices ?? [];
    if (ch.length > 1 || (ch.length === 1 && (ch[0].tag || ch[0].text !== 'Continue'))) return;
    const before = d.current;
    d.advance();
    if (d.current === before && d.isOpen) d.close();
  }

  private dlgChoose(i: number) {
    const d = G.dialog;
    if (!d?.current || !this.dlgDone) return;
    if (i < (this.dlgView?.choices?.length ?? 0)) d.choose(i);
  }

  // ---- title / death --------------------------------------------------------------------------

  private renderTitle() {
    const info = saveInfo();
    const saved = info && info.savedAt > 0 ? new Date(info.savedAt) : null;
    const when = saved && Number.isFinite(saved.getTime()) ? saved : null;
    const saveDate = when ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(when) : '';
    const chapter = info && G.quests?.active().find((q: QuestDef) => q.kind === 'main')?.chapter;
    const progress = chapter ? ' · Chapter ' + chapter : info && G.quests?.isDone('main_10_long_signal') ? ' · Free roam' : '';
    const level = info && G.rpg?.level ? 'Level ' + G.rpg.level + ' · ' : '';
    const dated = when ? `<small>${level}<time datetime="${when.toISOString()}">${esc(saveDate)}</time></small>` : '';
    const ready = (action: string, label: string, primary = false, detail = '') =>
      `<button type="button" class="title-action${primary ? ' primary' : ''}" data-act="${action}"><span>${label}${detail}</span>${icon('next')}</button>`;
    const actions = this.armNew
      ? `<div class="title-confirm"><h2>Begin again?</h2><p>Your last journey${saveDate ? ` from ${esc(saveDate)}` : ''} will be replaced.</p></div>${ready('new-confirm', 'Replace saved journey', true)}${ready('new-cancel', 'Keep my journey')}`
      : `${info ? ready('continue', 'Continue' + esc(progress), true, dated) : ''}${ready('new', 'New Game', !info)}${ready('title-settings', 'Settings')}`;
    this.show('title', `<div class="dim"></div><div class="arrival-frame" aria-hidden="true"></div><div class="title-inner"><div class="logo title-logo">${seal}<p class="title-kicker">The Long Signal</p><h1 aria-label="Signal Dunes">Signal<br />Dunes</h1><p class="title-hook">Something under the sand is singing.</p></div><nav class="tmenu title-menu" aria-label="Main menu">${actions}</nav></div>`);
    if (this.armNew) this.scr.title.querySelector<HTMLButtonElement>('[data-act="new-cancel"]')?.focus({ preventScroll: true });
  }

  private renderDeath() {
    const line = DEATH_LINES[(G.rpg?.counters?.deaths ?? 0) % DEATH_LINES.length];
    const retry = !!(G.boss?.active || G.dungeon?.inside || G.threats?.duel);
    const riseLabel = G.trials?.current ? 'Leave the memory' : G.player?.retryPlace
      ? `Rise at ${G.player.retryPlace}` : retry ? 'Rise and retry' : 'Rise at the last camp';
    const hint = this.ui.settings.hints ? G.deathHint : undefined;
    this.show('death', deathBody(this.deathCause, String(hint || line), riseLabel));
  }

  private renderEnding() {
    this.show('ending', endingBody());
  }

  private renderCredits() {
    this.show('credits', creditsBody(this.ui.settings.reduceMotion));
  }

  // ============================================================================== actions

  private act(name: string, arg: string, _t: HTMLElement) {
    const r = G.rpg;
    haptic('light');
    switch (name) {
      case 'close': this.close(); return;
      case 'context-use': {
        this.hide();
        if (!G.interact?.useNearby?.(arg)) this.ui.toast('Move closer to interact.', 'warn');
        return;
      }
      case 'channel': this.channel = arg as typeof this.channel; break;
      case 'reply':
        if (G.social?.reply?.(arg)) G.social.markRead?.();
        break;
      case 'report-site': {
        const site = G.social?.messages?.find((message: { id: number }) => message.id === Number(arg))?.site;
        if (!site) return;
        this.ui.chartPin = { x: site.x, z: site.z, label: site.name, questId: 'report', kind: 'side' };
        this.open('map');
        return;
      }
      case 'tab': G.audio?.play?.('ui_tab'); this.open(arg as Panel); return;
      case 'item': this.sel = this.sel === arg ? null : arg; this.previewItem = null; break;
      case 'equip': if (r.equip(arg)) { this.sel = arg; this.previewItem = null; } break;
      case 'unequip': r.unequip(arg); break;
      case 'use': if (!r.useItem(arg)) this.ui.toast('That would do nothing right now.', 'warn'); break;
      case 'sort': r.sortBag(); break;
      case 'pack-try': {
        const item = ITEMS[arg];
        if (this.cur !== 'inventory' || !item || !(item.garb || item.weapon) || r.countItem(arg) <= 0) return;
        this.previewItem = this.previewItem === arg ? null : arg;
        this.render();
        this.scr.win.querySelector('.pack-main')?.scrollTo({ top: 0 });
        return;
      }
      case 'pack-turn': {
        if (this.preview) this.preview.turn(Number(arg));
        else this.previewTurns += Number(arg);
        return;
      }
      case 'quest': this.selQuest = arg; break;
      case 'journal-view': this.journalTab = arg as JournalTab; this.stopReplay(); break;
      case 'journal-find': this.selectedFind = arg; break;
      case 'journal-chart': {
        const find = G.collectibles?.def?.(arg);
        if (!find || !G.collectibles?.isFound?.(arg)) return;
        this.ui.chartPin = { x: find.x, z: find.z, y: find.y, label: find.name, kind: 'side', questId: `find-${arg}` };
        this.open('map');
        return;
      }
      case 'vista-route': {
        const trail = G.collectibles?.vistaRoutes?.().find((entry: { vista: string }) => entry.vista === arg);
        if (!trail) return;
        this.ui.chartPin = { x: trail.x, z: trail.z, label: trail.name, kind: 'side', questId: 'vista-trail' };
        this.open('map');
        return;
      }
      case 'replay-voices': this.replayVoices(arg); return;
      case 'follow': {
        if (!G.quests.follow(arg)) return;
        this.ui.chartPin = null;
        G.rpg?.requestSave?.();
        this.hide();
        return;
      }
      case 'track': {
        const j = G.quests.journal();
        const e = j.active.find((x: any) => x.id === arg);
        G.quests.track(arg, !(e && e.tracked));
        G.rpg?.requestSave?.();
        break;
      }
      case 'toggle': {
        const s = this.ui.settings as unknown as Record<string, boolean>;
        s[arg] = !s[arg];
        this.ui.applySettings();
        break;
      }
      case 'option-page': this.optionPage = arg as OptionPage; this.bindPending = null; this.bindStatus = ''; break;
      case 'bind-device': this.bindingKind = arg as BindingKind; this.bindPending = null; this.bindStatus = ''; break;
      case 'bind':
        if (ALL_ACTIONS.includes(arg as Action)) this.bindPending = { action: arg as Action, kind: this.bindingKind };
        this.bindStatus = '';
        break;
      case 'bind-reset':
        if (this.bindingKind === 'keys') this.ui.settings.keyBindings = {};
        else this.ui.settings.padBindings = {};
        this.bindPending = null;
        this.bindStatus = 'Defaults restored.';
        this.ui.applySettings();
        break;
      case 'quality': this.ui.settings.quality = parseInt(arg, 10); this.ui.applySettings(); break;
      case 'reload': {
        if (this.cur !== 'title' && !this.fromTitle && !G.trials?.current) saveGame();
        const u = new URL(location.href);
        if (this.ui.settings.quality < 0) u.searchParams.delete('q');
        else u.searchParams.set('q', String(this.ui.settings.quality));
        location.href = u.toString();
        return;
      }
      case 'title': this.open('title'); return;
      case 'end-credits': this.open('credits'); return;
      case 'leave-memory': G.trials?.exit?.(); this.hide(); return;
      case 'retry-race': if (G.journey?.retryRace?.()) this.hide(); return;
      case 'title-settings': this.cur = 'settings'; this.fromTitle = true; break;
      case 'continue': this.hide(); G.audio?.unlock?.(); return;
      case 'new-cancel': this.armNew = false; break;
      case 'new-confirm': if (this.armNew) this.startNew(); return;
      case 'new':
        if (hasSave()) {
          this.armNew = true;
          break;
        }
        this.startNew();
        return;
      case 'unstuck': {
        const res = unstuck();
        if (res === 'busy') { this.ui.toast(G.motor?.state === 'external' ? 'Get down from your mount first.' : 'Not right now.', 'warn'); return; }
        this.hide();
        this.ui.toast(res === 'moved' ? 'You find your footing.' : 'You make your way back to your last rest.', 'info');
        return;
      }
      case 'rise':
        if (G.trials?.current) { G.trials.exit(); this.hide(); }
        else if ((G.player?.deadTimer ?? 0) > 0) G.player.respawn();
        else this.hide();
        return;
      case 'shop-tab': this.shopTab = arg as typeof this.shopTab; this.shopSel = null; break;
      case 'shop-sel': this.shopSel = arg; break;
      case 'buy': this.shopResult(r.shops.buy(this.shopId, arg, 1)); break;
      case 'sell': if (this.shopSel) this.shopResult(r.shops.sell(this.shopSel, parseInt(arg, 10) || 1)); break;
      case 'sell-mats': {
        const n = r.shops.sellAllMaterials();
        this.ui.toast(n > 0 ? `Sold your materials for ${n} marks.` : 'No materials to sell.', n > 0 ? 'loot' : 'info');
        break;
      }
      case 'buyback': this.shopResult(r.shops.buyback(parseInt(arg, 10))); break;
      case 'craft':
        if (!r.crafting?.craft?.(this.shopId, arg)) this.ui.toast('Crafting materials are unavailable.', 'warn');
        break;
      case 'bounty-take': G.bounties?.accept(arg); break;
      case 'bounty-claim': G.bounties?.turnIn(arg); break;
      case 'dlg-next': this.dlgNext(); return;
      case 'dlg-skip': {
        for (let i = 0; i < 12 && G.dialog?.isOpen; i++) {
          const current = G.dialog.current;
          if (!current) break;
          if (current !== this.dlgView) this.renderDialog();
          this.dlgFinish();
          this.dlgNext();
          if (G.dialog.current === current) break;
        }
        return;
      }
      case 'dlg-choice': this.dlgChoose(parseInt(arg, 10)); return;
      case 'map-zoom': this.chart.zoom(parseFloat(arg)); return;
      case 'map-center': this.chart.center(); return;
      case 'map-floor': this.chart.setFloor(arg); return;
      case 'map-place': this.chart.select(arg); return;
      case 'map-pin': this.chart.track(); return;
      case 'map-clear': this.chart.clear(); return;
      default: return;
    }
    if (this.cur !== null) {
      this.render();
      if (name === 'shop-sel' || name === 'shop-tab') this.scr.shop.querySelector('.shop-detail')?.scrollTo({ top: 0 });
      if (name === 'shop-tab') this.scr.shop.querySelector('.shop-list')?.scrollTo({ top: 0 });
      if (name === 'item' || name === 'equip') this.scr.win.querySelector('.pack-detail')?.scrollTo({ top: 0 });
      if (name === 'quest' || name === 'journal-find' || name === 'journal-view') this.scr.win.querySelector('.journal-detail')?.scrollTo({ top: 0 });
    }
  }

  private fromTitle = false;

  private shopResult(res: { ok: boolean; reason?: string }) {
    if (!res.ok) G.audio?.play?.('ui_error');
    if (!res.ok) this.ui.toast(SHOP_FAIL[res.reason ?? ''] ?? 'The trade falls through.', 'warn');
  }

  private startNew() {
    newGame();
    const m = G.motor;
    if (m && G.terrain) {
      const s = startSpot();
      m.teleport(s.x, s.y, s.z, s.yaw);
      (G.cam as any)?.snap?.(s.yaw, -0.06);
    }
    this.ui.zoneMap.reset();
    this.ui.chartPin = null;
    this.ui.hud.resetTips();
    this.sel = this.selQuest = this.selectedFind = null;
    this.journalTab = null;
    this.observations.clear();
    this.conversations.length = 0;
    this.wrongNotes.clear();
    this.hide();
    G.audio?.unlock?.();
  }

}
