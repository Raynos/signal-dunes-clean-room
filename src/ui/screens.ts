// Screens: the tabbed hub (pack, journal, map, settings), pause, shop, bounty board, dialogue,
// title and death. Each is rendered as HTML when its state changes (never per frame) and driven
// by one delegated click handler (`data-act`), so touch, mouse and keyboard all take the same path.
//
// Opening a screen turns gameplay input off; the ones in PAUSES also stop the clock (G.paused).
// `ui:open` is emitted when the open panel changes and consumed when another system asks for one.

import { G } from '../core/g';
import { haptic } from '../core/input';
import { EQUIP_SLOTS, ITEMS, RARITY_COLOR, RARITY_NAME, type EquipSlot, type ItemDef, type Rarity } from '../rpg/items';
import { SHOPS, type ShopId } from '../rpg/shops';
import { hasSave, newGame, saveInfo } from '../rpg/save';
import { startSpot, unstuck } from '../entities/unstuck';
import { PLAYER_START, ZONE_SIZE, biomeNameAt, type PoiDef } from '../world/zone';
import { icon } from './icons';
import { POI_COLOR, drawIcon } from './zoneMap';
import { clamp01, el, esc } from './dom';
import type { UI, UISettings } from './index';

const seal = '<span class="signal-seal" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

export type Panel =
  | 'inventory' | 'quests' | 'map' | 'settings' | 'pause' | 'shop' | 'bounties' | 'dialog' | 'title' | 'death' | 'character' | 'context' | 'chat' | null;

const HUB = ['inventory', 'quests', 'map', 'settings'] as const;
const HUB_TABS: [string, string, string, string][] = [
  ['inventory', 'bag', 'Pack', 'I'], ['quests', 'journal', 'Journal', 'J'], ['map', 'map', 'Map', 'M'], ['settings', 'settings', 'Settings', ''],
];
const PAUSES = new Set<Panel>(['inventory', 'quests', 'map', 'settings', 'pause', 'shop', 'bounties', 'title', 'context', 'chat']);
const SLOT_ICON: Record<EquipSlot, string> = { melee: 'w_scimitar', whip: 'w_whip', ranged: 'w_bow', garb: 'garb', charm: 'charm' };
const SLOT_NAME: Record<EquipSlot, string> = { melee: 'Blade', whip: 'Whip', ranged: 'Ranged', garb: 'Garb', charm: 'Charm' };
/** Rarity inks that read on parchment (RARITY_COLOR is for dark panels). */
const RARITY_INK: Record<string, string> = { common: '#5a4a36', fine: '#2e7d1e', rare: '#1f5fae', epic: '#7a2fb8', legend: '#a8640a' };
const KIND_NAME: Record<string, string> = { weapon: 'Weapon', garb: 'Garb', charm: 'Charm', consumable: 'Provision', material: 'Material', trophy: 'Trophy', quest: 'Quest item', mount: 'Mount gear' };
const MOD_LABEL: Record<string, string> = {
  maxHp: 'Max health', defence: 'Defence', attackPct: 'Attack', defencePct: 'Defence', critChance: 'Crit chance', critMult: 'Crit damage',
  attackSpeed: 'Attack speed', moveSpeed: 'Move speed', dodgeCooldownPct: 'Dodge cooldown', skillCooldownPct: 'Skill cooldown',
  healPct: 'Healing', goldFind: 'Marks found', xpPct: 'Experience', whipRangePct: 'Whip range',
};
const CHOICE_ICON: Record<string, string> = { quest: 'quest', shop: 'coin', leave: 'back', bounty: 'bounty' };
const SHOP_FAIL: Record<string, string> = {
  gold: 'Not enough marks.', bag_full: 'Your pack is full.', level: 'You are not seasoned enough for that yet.', locked: 'Not for sale yet.',
  sold_out: 'Sold out.', owned: 'You already own it.', cannot_sell: 'Nobody will buy that.', requires_previous: 'Buy the earlier work first.',
};
const QUEST_PIN: Record<string, string> = { main: 'p_quest', side: 'p_side', bounty: 'bounty', happening: 'star' };
const QUALITY = ['Low', 'Medium', 'High', 'Ultra'];
const DEATH_LINES = [
  'The dunes keep what they take. They did not keep you.',
  'Sand in the mouth, the Signal in the ears. Get up.',
  'Somewhere a camel is waiting, unimpressed.',
];

const signed = (n: number, unit = '') => (n > 0 ? '+' : '') + n + unit;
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
  private dirty = false;

  private shopId: ShopId | null = null;
  private shopTab: 'buy' | 'sell' | 'back' = 'buy';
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

  private map = {
    x: 0, z: 0, k: 1, kMin: 1, w: 0, h: 0, dpr: 1, dirty: false, ctx: null as CanvasRenderingContext2D | null,
    ptrs: new Map<number, { x: number; y: number }>(), moved: 0, pinch: 0, sel: null as PoiDef | null, info: null as HTMLElement | null,
    left: 0, top: 0,
  };
  private drag: { el: HTMLElement; key: keyof UISettings; left: number; width: number } | null = null;

  constructor(private ui: UI) {
    this.layer = ui.screenLayer;
    for (const k of ['win', 'small', 'shop', 'board', 'dlg', 'title', 'death', 'chat', 'context']) {
      const e = el('scr' + (k === 'dlg' ? ' dlg' : k === 'title' ? ' title' : k === 'death' ? ' death' : ''));
      this.scr[k] = e;
      this.layer.appendChild(e);
    }
    this.layer.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (t && this.layer.contains(t)) this.act(t.dataset.act!, t.dataset.arg ?? '', t);
    });
    this.layer.addEventListener('pointerdown', (e) => this.sliderDown(e));
    addEventListener('pointermove', (e) => this.sliderMove(e));
    addEventListener('pointerup', () => this.sliderUp());
    addEventListener('pointercancel', () => this.sliderUp());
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
    ev.on('player:died', () => {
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
  }

  /** True while the HUD should be out of the way. */
  get hidesHud(): boolean {
    return this.cur !== null;
  }

  onLayout() {
    if (this.cur !== null) this.render();
  }

  // ============================================================================== open / close

  open(p: Panel, arg?: string) {
    if (p === null) return this.close();
    if (p === 'character') p = 'inventory';
    if (p === 'dialog' && !G.dialog?.isOpen) return;
    if (p === 'shop') {
      if (arg && arg in SHOPS) this.shopId = arg as ShopId;
      if (!this.shopId) return;
      this.shopTab = 'buy';
      this.shopSel = null;
    }
    if (this.cur === 'inventory' && p !== 'inventory') G.rpg?.markSeen?.();
    if (p === 'title') this.armNew = false;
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
    if (p === 'inventory') G.rpg?.markSeen?.();
    this.hide();
  }

  private hide() {
    this.cur = null;
    for (const k in this.scr) this.scr[k].classList.remove('on');
    this.sync();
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
    for (const o in this.scr) if (o !== k) this.scr[o].classList.remove('on');
    const main = s.querySelector('.col.main');
    const top = main ? main.scrollTop : 0;
    s.innerHTML = html;
    s.classList.add('on');
    if (top > 0) {
      const m2 = s.querySelector('.col.main');
      if (m2) m2.scrollTop = top;
    }
    return s;
  }

  // ============================================================================== frame

  update(dt: number) {
    const inp = G.input;
    if (this.deathT > 0) {
      this.deathT -= dt;
      if (this.deathT <= 0 && (G.player?.deadTimer ?? 1) > 0) {
        this.cur = 'death';
        this.render();
        this.sync();
      }
    }
    if (inp) {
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
    else if (c === 'map') {
      if (this.map.dirty) this.drawMap();
    } else if (this.dirty && (c === 'inventory' || c === 'quests' || c === 'shop' || c === 'bounties')) this.render();
    this.dirty = false;
  }

  private key(e: KeyboardEvent) {
    const c = this.cur;
    if (c === null || e.repeat || e.metaKey) return;
    const code = e.code;
    if (c === 'dialog') {
      if (code === 'Enter' || code === 'Space' || code === 'KeyF') {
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
    } else if ((HUB as readonly string[]).includes(c as string)) {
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
    let feed = '', side = '';
    if (this.channel === 'zone') {
      const messages: { id: number; speaker: string; text: string; kind: string; site?: { name: string } }[] = social?.messages ?? [];
      feed = messages.slice().reverse().map((m) => `<article class="signal-report ${esc(m.kind)}"><strong>${esc(m.speaker)}</strong><p>${esc(m.text)}</p>${m.site ? `<button type="button" class="report-place" data-act="report-site" data-arg="${m.id}">${icon('p_quest')}${esc(m.site.name)}</button>` : ''}</article>`).join('') || '<p class="empty">The roads are quiet.</p>';
      const replies: { id: string; label: string }[] = social?.replies ?? [];
      side = replies.length ? '<h3 class="h2">Send a reply</h3>' + replies.map((r) => `<button type="button" class="bt ghost report-reply" data-act="reply" data-arg="${esc(r.id)}">${esc(r.label)}</button>`).join('') : '';
    } else if (this.channel === 'party') {
      const party: { id: string; name: string; role: string; status: string }[] = social?.party ?? [];
      feed = party.map((partner) => `<article class="signal-report"><strong>${esc(partner.name)}</strong><p>${esc(partner.role)} · ${esc(partner.status)}</p></article>`).join('') || '<p class="empty">You’re travelling alone.</p>';
    } else {
      feed = this.ui.hud.logEntries.slice().reverse().map((entry) => `<article class="signal-report ${esc(entry.kind)}"><time>${Math.floor(entry.time / 60)}:${String(Math.floor(entry.time % 60)).padStart(2, '0')}</time><p>${esc(entry.text)}</p></article>`).join('') || '<p class="empty">No events recorded yet.</p>';
    }
    this.show('chat', `<div class="dim" data-act="close"></div><div class="win paper chat-window">${this.head('Road Channel', 'Lastwater', false)}<div class="tabs">${tab}</div><div class="body"><div class="col main reports">${feed}</div><div class="col side report-actions">${side}</div></div></div>`);
  }

  private renderHub(c: 'inventory' | 'quests' | 'map' | 'settings') {
    const r = G.rpg;
    let title = '', sub = '', body = '';
    if (c === 'inventory') {
      title = 'Pack';
      sub = r ? `${r.inventory.bag.length} / ${r.inventory.capacity}` : '';
      body = this.invBody();
    } else if (c === 'quests') {
      title = 'Journal';
      body = this.questBody();
    } else if (c === 'map') {
      title = 'Chart';
      sub = esc(G.discovery?.areaName || (G.motor ? biomeNameAt(G.motor.pos.x, G.motor.pos.z) : ''));
      body = `<div class="mapwrap"><canvas></canvas><div class="mapinfo"></div><div class="legend">${icon('p_quest')}<span>Quest</span>${icon('p_town')}<span>Town</span>${icon('p_spire')}<span>Signal spire</span>${icon('p_camp')}<span>Camp</span>${icon('arrow')}<span>You</span></div><div class="bt sm ghost recenter" data-act="map-center">${icon('lock')}Centre</div><div class="zoom"><div class="bt" data-act="map-zoom" data-arg="1.5">${icon('plus')}</div><div class="bt" data-act="map-zoom" data-arg="0.667"><svg class="ic" viewBox="0 0 24 24"><path d="M5 12h14"/></svg></div></div></div>`;
    } else {
      title = 'Settings';
      body = `<div class="col main">${this.settingsBody()}</div>`;
    }
    const tabs = HUB_TABS.map(([id, ic, name, key]) => `<div class="tab${id === c ? ' on' : ''}" data-act="tab" data-arg="${id}">${icon(ic)}<span>${name}</span>${key ? `<span class="key">${key}</span>` : ''}</div>`).join('');
    const s = this.show('win', `<div class="dim" data-act="close"></div><div class="win paper">${this.head(title, sub)}<div class="tabs">${tabs}</div><div class="body">${body}</div></div>`);
    if (c === 'map') this.setupMap(s);
  }

  // ---- pack -----------------------------------------------------------------------------------

  private slotHtml(id: string, count: number, opts: { isNew?: boolean; up?: boolean; sel?: boolean; act?: string } = {}): string {
    const d = ITEMS[id];
    if (!d) return '<div class="slot"></div>';
    return `<div class="slot has${opts.sel ? ' sel' : ''}" style="--rc:${RARITY_COLOR[d.rarity]}" data-act="${opts.act ?? 'item'}" data-arg="${id}">${icon(d.icon)}${count > 1 ? `<span class="ct">${count}</span>` : ''}${opts.isNew ? '<i class="nw"></i>' : ''}${opts.up ? '<span class="up">&#9650;</span>' : ''}${d.slot ? `<span class="lvl">${d.level}</span>` : ''}</div>`;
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
        ? `<div class="slot has${this.sel === id ? ' sel' : ''}" style="--rc:${RARITY_COLOR[d.rarity]}" data-act="item" data-arg="${id}">${icon(d.icon)}<span class="lvl">${d.level}</span><span class="lab">${SLOT_NAME[s]}</span></div>`
        : `<div class="slot empty">${icon(SLOT_ICON[s])}<span class="lab">${SLOT_NAME[s]}</span></div>`;
    }
    let bag = '';
    for (const b of inv.bag) bag += this.slotHtml(b.id, b.count, { isNew: b.isNew, up: inv.isUpgrade(b.id), sel: this.sel === b.id });
    for (let i = inv.bag.length; i < inv.capacity; i++) bag += '<div class="slot"></div>';
    let keys = '';
    for (const id in inv.keyItems) if (inv.keyItems[id] > 0) keys += this.slotHtml(id, inv.keyItems[id], { sel: this.sel === id });
    const st = r.stats, wm = r.getWeapon('melee'), wr = r.getWeapon('ranged');
    const stats = `<div class="stats"><span>Health</span><b>${Math.round(r.hp)} / ${Math.round(r.maxHp)}</b>${wm ? `<span>Blade hit</span><b>${wm.hitDamage}</b>` : ''}${wr ? `<span>Ranged hit</span><b>${wr.hitDamage}</b>` : ''}<span>Defence</span><b>${Math.round(st.defence)}</b><span>Crit chance</span><b>${Math.round(st.critChance * 100)}%</b><span>Waterskin</span><b>${r.waterskin.charges} / ${r.waterskin.max}</b></div>`;
    const main = `<div class="col main"><div class="h2">Equipped</div><div class="eq">${eq}</div><div class="h2">Pack<span class="bt sm ghost" data-act="sort">${icon('sort')}Sort</span></div><div class="grid">${bag}</div>${keys ? `<div class="h2">Kept close</div><div class="grid">${keys}</div>` : ''}<div class="h2">Level ${r.level}</div>${stats}</div>`;
    const d = this.sel ? ITEMS[this.sel] : null;
    return main + `<div class="col side">${d && r.countItem(d.id) > 0 ? this.itemCard(d, 'pack') : this.ui.layout === 'portrait' ? '' : '<div class="empty">Choose something from your pack.</div>'}</div>`;
  }

  private itemCard(d: ItemDef, ctx: 'pack' | 'buy' | 'sell', extra = ''): string {
    const r = G.rpg, inv = r.inventory;
    const eqSlot = EQUIP_SLOTS.find((s) => inv.equipped[s] === d.id);
    const cmp = d.slot && !eqSlot ? r.compare(d.id) : null;
    const dl = (k: string, unit = '') => {
      const v = cmp && cmp.current ? cmp.deltas[k] : undefined;
      return v ? `<i class="${v > 0 ? 'pos' : 'neg'}">${signed(v, unit)}</i>` : '<i></i>';
    };
    let big = '', kv = '';
    if (d.weapon) {
      const w = d.weapon;
      big = `<div class="big">${w.damage}<small>damage</small></div>`;
      kv += `<span>Damage per second</span><b>${w.dps}</b>${dl('dps')}<span>Crit chance</span><b>${Math.round(w.crit * 100)}%</b>${dl('crit', '%')}<span>Reach</span><b>${w.reach} m</b>${dl('reach', ' m')}`;
      if (w.magSize) kv += `<span>Magazine</span><b>${w.magSize}</b><i></i>`;
    } else if (d.garb) {
      big = `<div class="big">${d.garb.defence}<small>defence</small></div>`;
      kv += `<span>Defence</span><b>${d.garb.defence}</b>${dl('defence')}<span>Max health</span><b>+${d.garb.maxHp}</b>${dl('maxHp')}`;
    }
    if (d.mods) {
      for (const k in d.mods) {
        const v = (d.mods as Record<string, number>)[k];
        if (!v || !MOD_LABEL[k]) continue;
        kv += `<span>${MOD_LABEL[k]}</span><b>${k === 'maxHp' || k === 'defence' ? signed(v) : signed(Math.round(v * 100), '%')}</b><i></i>`;
      }
    }
    const cur = cmp && cmp.current ? ITEMS[cmp.current] : null;
    const low = r.level < d.reqLevel;
    let btns = '';
    if (ctx === 'pack') {
      if (d.slot) btns += eqSlot ? `<div class="bt ghost" data-act="unequip" data-arg="${eqSlot}">Unequip</div>` : `<div class="bt gold${low ? ' dis' : ''}" data-act="equip" data-arg="${d.id}">${icon('check')}Equip</div>`;
      if (d.use) btns += `<div class="bt${low ? ' dis' : ''}" data-act="use" data-arg="${d.id}">${d.use.type === 'mount' ? 'Use' : d.kind === 'consumable' ? 'Eat' : 'Use'}</div>`;
    }
    return `<div class="card" style="--rcd:${RARITY_INK[d.rarity]}"><div class="rar">${RARITY_NAME[d.rarity as Rarity]} ${KIND_NAME[d.kind] ?? ''}${d.slot ? ` &middot; Level ${d.level}` : ''}</div><div class="hero"><div class="slot has" style="--rc:${RARITY_COLOR[d.rarity]}">${icon(d.icon)}</div><div><div class="h1">${esc(d.name)}</div>${big}</div></div>${kv ? `<div class="kv">${kv}</div>` : ''}${cur ? `<div class="note">Compared with ${esc(cur.name)}</div>` : eqSlot ? '<div class="note">Equipped</div>' : ''}${low ? `<div class="note" style="color:#b02a18">Requires level ${d.reqLevel}</div>` : ''}<div class="cardbtns">${btns}${extra}</div>${d.special ? `<div class="spec">${esc(d.special)}</div>` : ''}<div>${esc(d.desc)}</div>${d.flavor ? `<div class="flav">${esc(d.flavor)}</div>` : ''}</div>`;
  }

  // ---- journal --------------------------------------------------------------------------------

  private questBody(): string {
    const q = G.quests;
    const j = q?.journal?.();
    if (!j) return '<div class="col main"><div class="empty">No journal yet.</div></div>';
    const all: any[] = [...j.active, ...j.completed];
    if (!this.selQuest || !all.some((e) => e.id === this.selQuest)) this.selQuest = j.active[0]?.id ?? j.completed[0]?.id ?? null;
    const row = (e: any) => `<div class="li ${e.kind}${e.id === this.selQuest ? ' sel' : ''}${e.status === 'active' ? '' : ' dis'}" data-act="quest" data-arg="${e.id}"><div class="pin">${icon(e.status === 'active' ? QUEST_PIN[e.kind] ?? 'p_side' : 'check')}</div><div><div class="lt">${esc(e.title)}</div><div class="ls">${e.kind === 'main' ? (e.chapter ? `Chapter ${e.chapter}` : 'Main quest') : e.kind === 'side' ? 'Side quest' : e.kind === 'bounty' ? 'Bounty' : 'Happening'}${e.level ? ` &middot; Level ${e.level}` : ''}${e.region ? ` &middot; ${esc(String(e.region).replace(/^./, (ch) => ch.toUpperCase()))}` : ''}</div></div>${e.tracked && e.status === 'active' ? '<div class="lr"><span class="badge gold">Tracked</span></div>' : ''}</div>`;
    let list = `<div class="h2">Active</div>${j.active.length ? j.active.map(row).join('') : '<div class="empty">The road is quiet.</div>'}`;
    if (j.completed.length) list += `<div class="h2" style="margin-top:2rem">Finished</div>${j.completed.map(row).join('')}`;
    const cc = G.collectibles?.counts?.();
    if (cc) {
      const names: Record<string, string> = { shard: 'Signal shards', tablet: 'Echo tablets', vista: 'Vistas', cache: 'Caches' };
      list += '<div class="h2" style="margin-top:2rem">Discoveries</div><div class="prog">' + Object.keys(cc).map((k) => `<div><b>${cc[k].have}</b> / ${cc[k].total}<small>${names[k] ?? k}</small><u><i style="--v:${cc[k].total ? cc[k].have / cc[k].total : 0}"></i></u></div>`).join('') + '</div>';
    }
    const e = all.find((x) => x.id === this.selQuest);
    let side = '';
    if (e) {
      const steps = e.steps.map((s: any, i: number) => {
        const curStep = e.status === 'active' && i === e.steps.length - 1;
        const objs = curStep ? `<ul class="steps objs">${e.objectives.map((o: any) => `<li class="${o.done ? 'done' : 'cur'}">${esc(o.text)}${o.need > 1 ? ` <b style="display:inline;font:700 1.25rem var(--f-u)">${Math.min(o.have, o.need)}/${o.need}</b>` : ''}</li>`).join('')}</ul>` : '';
        return `<li class="${curStep ? 'cur' : 'done'}"><b>${esc(s.title)}</b>${esc(s.journal)}${objs}</li>`;
      }).reverse().join('');
      side = `<span class="badge${e.kind === 'main' ? ' gold' : e.kind === 'bounty' ? ' red' : ''}">${e.kind === 'main' ? 'Main quest' : e.kind}</span><div class="h1" style="margin-top:0.6rem">${esc(e.title)}</div><div class="it">${esc(e.summary)}</div><ul class="steps">${steps}</ul>${e.status === 'active' ? `<div class="cardbtns"><div class="bt${e.tracked ? ' ghost' : ' gold'}" data-act="track" data-arg="${e.id}">${icon('p_quest')}${e.tracked ? 'Stop tracking' : 'Track'}</div></div>` : ''}`;
    }
    return `<div class="col main">${list}</div><div class="col side">${side}</div>`;
  }

  // ---- settings -------------------------------------------------------------------------------

  private settingsBody(): string {
    const s = this.ui.settings;
    const slider = (key: string, v: number, label: string) => `<div class="slider" data-set="${key}" style="--v:${clamp01(v).toFixed(3)}"><i></i><u></u><b>${label}</b></div>`;
    const toggle = (key: string, on: boolean) => `<div class="toggle${on ? ' on' : ''}" data-act="toggle" data-arg="${key}"></div>`;
    const q = s.quality < 0 ? G.quality?.tier ?? 2 : s.quality;
    const changed = s.quality >= 0 && s.quality !== (G.quality?.tier ?? s.quality);
    return `<div class="h2">Controls</div><div class="set">
      <label>Look sensitivity<small>Camera speed for touch, mouse and pad</small></label>${slider('sens', (s.sens - 0.3) / 2.2, s.sens.toFixed(2) + 'x')}
      <label>Invert vertical look</label>${toggle('invertY', s.invertY)}
      <label>Left-handed controls<small>Mirror the stick and the buttons</small></label>${toggle('lefty', s.lefty)}
      <label>Gyro aiming<small>Tilt the phone to fine-aim while sighted</small></label>${toggle('gyro', s.gyro)}
    </div><div class="h2" style="margin-top:2.4rem">Picture</div><div class="set">
      <label>Quality<small>${changed ? 'Restart to apply the new quality' : 'Lower it if the game stutters'}</small></label><div class="seg">${QUALITY.map((n, i) => `<span class="${i === q ? 'on' : ''}" data-act="quality" data-arg="${i}">${n}</span>`).join('')}</div>
      ${changed ? '<label></label><div class="bt sm gold" data-act="reload" style="justify-self:end">Restart now</div>' : ''}
    </div><div class="h2" style="margin-top:2.4rem">Sound</div><div class="set">
      <label>Master volume</label>${slider('master', s.master, Math.round(s.master * 100) + '%')}
      <label>Music</label>${slider('music', s.music, Math.round(s.music * 100) + '%')}
      <label>Effects</label>${slider('sfx', s.sfx, Math.round(s.sfx * 100) + '%')}
    </div>`;
  }

  private sliderDown(e: PointerEvent) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('.slider');
    if (!t || !t.dataset.set) return;
    const r = t.getBoundingClientRect();
    this.drag = { el: t, key: t.dataset.set as keyof UISettings, left: r.left, width: Math.max(1, r.width) };
    this.sliderMove(e);
  }

  private sliderMove(e: PointerEvent) {
    const d = this.drag;
    if (!d) return;
    const v = clamp01((e.clientX - d.left) / d.width);
    const s = this.ui.settings as unknown as Record<string, number>;
    const val = d.key === 'sens' ? Math.round((0.3 + v * 2.2) * 20) / 20 : Math.round(v * 20) / 20;
    if (s[d.key] === val) return;
    s[d.key] = val;
    d.el.style.setProperty('--v', (d.key === 'sens' ? (val - 0.3) / 2.2 : val).toFixed(3));
    d.el.lastElementChild!.textContent = d.key === 'sens' ? val.toFixed(2) + 'x' : Math.round(val * 100) + '%';
    this.ui.applySettings(false);
  }

  private sliderUp() {
    if (!this.drag) return;
    this.drag = null;
    this.ui.applySettings(true);
  }

  // ---- pause ----------------------------------------------------------------------------------

  private renderPause() {
    const r = G.rpg, m = G.motor;
    const info = saveInfo();
    const ago = info ? Math.max(0, Math.round((Date.now() - info.savedAt) / 60000)) : -1;
    const hub = (act: string, arg: string, ic: string, name: string) => `<div class="hubb" data-act="${act}" data-arg="${arg}">${icon(ic)}${name}</div>`;
    this.show('small', `<div class="dim" data-act="close"></div><div class="win small paper">${this.head('Paused', '', false)}<div class="body"><div class="col main"><div class="h1">${esc(G.discovery?.areaName || (m ? biomeNameAt(m.pos.x, m.pos.z) : 'Signal Dunes'))}</div><div class="muted">Level ${r?.level ?? 1}${ago >= 0 ? ` &middot; saved ${ago < 1 ? 'just now' : ago + ' min ago'}` : ''}</div><div class="hub">${hub('close', '', 'next', 'Resume')}${hub('tab', 'inventory', 'bag', 'Pack')}${hub('tab', 'quests', 'journal', 'Journal')}${hub('tab', 'map', 'map', 'Chart')}${hub('tab', 'chat', 'journal', 'Road Channel' + (this.ui.chatUnread ? ` · ${this.ui.chatUnread}` : ''))}${hub('tab', 'settings', 'settings', 'Settings')}${hub('title', '', 'back', 'Title')}</div><div class="unstuck"><div class="bt sm ghost" data-act="unstuck">Unstuck</div><small>Caught in the rocks? Press again to go back to your last rest.</small></div></div></div></div>`);
  }

  // ---- shop -----------------------------------------------------------------------------------

  private renderShop() {
    const r = G.rpg, id = this.shopId;
    if (!r || !id) return;
    const def = SHOPS[id], shops = r.shops, tab = this.shopTab;
    let rows = '', card = '';
    if (tab === 'buy') {
      const list = shops.listing(id);
      if (!this.shopSel || !list.some((x: any) => x.entry.id === this.shopSel)) this.shopSel = list[0]?.entry.id ?? null;
      for (const x of list) {
        const rc = RARITY_COLOR[x.rarity as Rarity] ?? '#8a6a34';
        const off = x.locked || x.owned;
        rows += `<div class="li${x.entry.id === this.shopSel ? ' sel' : ''}${off ? ' dis' : ''}" data-act="shop-sel" data-arg="${x.entry.id}"><div class="slot has" style="--rc:${rc}">${icon(x.icon)}</div><div><div class="lt">${esc(x.name)}</div><div class="ls">${x.owned ? 'Owned' : x.locked ? esc(x.lockedReason ?? 'Locked') : x.remaining !== undefined ? `${x.remaining} left` : esc(x.desc)}</div></div><div class="lr">${x.owned ? '' : price(x.price, x.affordable)}</div></div>`;
      }
      const x = list.find((y: any) => y.entry.id === this.shopSel);
      if (x) {
        const buy = `<div class="bt gold${x.locked || x.owned || !x.affordable ? ' dis' : ''}" data-act="buy" data-arg="${x.entry.id}">${icon('coin')}Buy &middot; ${x.price}</div>`;
        const d = x.entry.kind === 'item' ? ITEMS[x.entry.id] : null;
        card = d ? this.itemCard(d, 'buy', buy) : `<div class="card"><div class="rar">Craftwork</div><div class="hero"><div class="slot has">${icon(x.icon)}</div><div><div class="h1">${esc(x.name)}</div></div></div><div>${esc(x.desc)}</div><div class="cardbtns">${buy}</div></div>`;
      }
    } else if (tab === 'sell') {
      const bag = r.inventory.bag.filter((b: any) => shops.sellValue(b.id, 1) > 0);
      if (!this.shopSel || !bag.some((b: any) => b.id === this.shopSel)) this.shopSel = bag[0]?.id ?? null;
      for (const b of bag) {
        const d = ITEMS[b.id];
        rows += `<div class="li${b.id === this.shopSel ? ' sel' : ''}" data-act="shop-sel" data-arg="${b.id}"><div class="slot has" style="--rc:${RARITY_COLOR[d.rarity]}">${icon(d.icon)}${b.count > 1 ? `<span class="ct">${b.count}</span>` : ''}</div><div><div class="lt">${esc(d.name)}</div><div class="ls">${KIND_NAME[d.kind] ?? ''}</div></div><div class="lr">${price(shops.sellValue(b.id, 1))}</div></div>`;
      }
      if (!bag.length) rows = '<div class="empty">Nothing here a trader would want.</div>';
      const b = bag.find((y: any) => y.id === this.shopSel);
      if (b) {
        const one = shops.sellValue(b.id, 1);
        card = this.itemCard(ITEMS[b.id], 'sell', `<div class="bt gold" data-act="sell" data-arg="1">Sell &middot; ${one}</div>${b.count > 1 ? `<div class="bt" data-act="sell" data-arg="${b.count}">Sell all &middot; ${shops.sellValue(b.id, b.count)}</div>` : ''}`);
      }
      rows = `<div class="row" style="margin-bottom:1rem"><div class="bt sm ghost" data-act="sell-mats">Sell all materials</div></div>` + rows;
    } else {
      const list = shops.buybackList;
      list.forEach((b: any, i: number) => {
        const d = ITEMS[b.id];
        if (d) rows += `<div class="li" data-act="buyback" data-arg="${i}"><div class="slot has" style="--rc:${RARITY_COLOR[d.rarity]}">${icon(d.icon)}${b.count > 1 ? `<span class="ct">${b.count}</span>` : ''}</div><div><div class="lt">${esc(d.name)}</div><div class="ls">Tap to buy back</div></div><div class="lr">${price(b.price, r.gold >= b.price)}</div></div>`;
      });
      if (!list.length) rows = '<div class="empty">Nothing sold this visit.</div>';
    }
    const tabs = ([['buy', 'coin', 'Buy'], ['sell', 'bag', 'Sell'], ['back', 'back', 'Buy back']] as const).map(([t, ic, n]) => `<div class="tab${t === tab ? ' on' : ''}" data-act="shop-tab" data-arg="${t}">${icon(ic)}<span>${n}</span></div>`).join('');
    this.show('shop', `<div class="dim" data-act="close"></div><div class="win paper">${this.head(esc(def.name), '')}<div class="tabs">${tabs}</div><div class="body"><div class="col main"><div class="it" style="margin-bottom:1.2rem">&ldquo;${esc(def.greeting)}&rdquo;</div>${rows}</div><div class="col side">${card}</div></div></div>`);
  }

  // ---- bounty board ---------------------------------------------------------------------------

  private renderBoard() {
    const list: any[] = G.bounties?.list?.() ?? [];
    const posters = list.map((b, i) => {
      const lines = (b.poster?.[0] ?? []).map((l: string) => `<p>${esc(l)}</p>`).join('');
      const btn = b.state === 'offered' ? `<div class="bt" data-act="bounty-take" data-arg="${b.id}">Take the notice</div>`
        : b.state === 'ready' ? `<div class="bt gold" data-act="bounty-claim" data-arg="${b.id}">${icon('coin')}Claim reward</div>`
        : b.state === 'active' ? '<div class="bt ghost dis">Hunt in progress</div>' : '';
      return `<div class="poster${b.state === 'done' ? ' done' : ''}" style="--rot:${((i * 37) % 5) * 0.5 - 1}deg"><div class="wl">${b.kind === 'elite' ? 'Wanted' : 'Notice'} &middot; Level ${b.level}</div><div class="sk2">${icon(b.kind === 'elite' ? 'skull' : 'bounty')}</div><div class="pn">${esc(b.title)}</div>${lines}<div class="rw"><span>${icon('coin')}${b.gold}</span><span>${icon('star')}${b.xp} XP</span></div>${btn}${b.state === 'done' ? '<div class="stamp">Paid</div>' : b.state === 'active' ? '<div class="stamp" style="border-color:#27467a;color:#27467a">Taken</div>' : ''}</div>`;
    }).join('');
    this.show('board', `<div class="dim" data-act="close"></div><div class="win paper">${this.head('Bounty Board', 'Lastwater')}<div class="body"><div class="col main">${posters ? `<div class="board">${posters}</div>` : '<div class="empty">The board is bare. Come back when the caravans are in.</div>'}</div></div></div>`);
  }

  // ---- dialogue -------------------------------------------------------------------------------

  private renderDialog() {
    const v = G.dialog?.current;
    if (!v) return;
    this.dlgView = v;
    this.dlgText = v.text;
    this.dlgN = 0;
    this.dlgShown = -1;
    this.dlgDone = false;
    const you = /^you$/i.test(v.speaker) || v.speaker === G.player?.name;
    const s = this.show('dlg', `<div class="dim"></div><div class="dbox paper typing" data-act="dlg-next"><div class="who${you ? ' you' : ''}">${esc(v.speaker)}${v.title && !you ? `<small>${esc(v.title)}</small>` : ''}</div><div class="txt"><span class="a"></span><span class="rest"></span></div><div class="choices"></div><div class="more"></div><div class="hint">${this.ui.layout === 'desktop' ? 'Space to continue' : 'Tap to continue'}</div></div>`);
    this.dlgBox = s.querySelector('.dbox');
    this.dlgA = s.querySelector('.a');
    this.dlgRest = s.querySelector('.rest');
    this.dlgRest!.textContent = v.text;
    this.dlgA!.style.whiteSpace = this.dlgRest!.style.whiteSpace = 'pre-line';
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
    box.classList.remove('typing');
    const ch: { text: string; tag?: string }[] = v.choices ?? [];
    const plain = ch.length === 0 || (ch.length === 1 && !ch[0].tag && ch[0].text === 'Continue');
    if (!plain) {
      box.classList.add('pick');
      box.querySelector('.choices')!.innerHTML = ch.map((c, i) => `<div class="choice ${c.tag ?? ''}" data-act="dlg-choice" data-arg="${i}"><span class="n">${i + 1}</span>${icon(CHOICE_ICON[c.tag ?? ''] ?? 'talk')}<span>${esc(c.text)}</span></div>`).join('');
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
    if (ch.length > 1) return; // must pick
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
    const when = info && info.savedAt > 0 ? new Date(info.savedAt) : null;
    const saveDate = when ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(when) : '';
    const dated = when ? `<small><time datetime="${when.toISOString()}">${esc(saveDate)}</time></small>` : '';
    const ready = (action: string, label: string, primary = false, detail = '') =>
      `<button type="button" class="title-action${primary ? ' primary' : ''}" data-act="${action}"><span>${label}${detail}</span>${icon('next')}</button>`;
    const actions = this.armNew
      ? `<div class="title-confirm"><h2>Begin again?</h2><p>Your last journey${saveDate ? ` from ${esc(saveDate)}` : ''} will be replaced.</p></div>${ready('new-confirm', 'Replace saved journey', true)}${ready('new-cancel', 'Keep my journey')}`
      : `${info ? ready('continue', 'Continue', true, dated) : ''}${ready('new', 'New Game', !info)}${ready('title-settings', 'Settings')}`;
    this.show('title', `<div class="dim"></div><div class="arrival-frame" aria-hidden="true"></div><div class="title-inner"><div class="logo title-logo">${seal}<p class="title-kicker">The Long Signal</p><h1 aria-label="Signal Dunes">Signal<br />Dunes</h1><p class="title-hook">Something under the sand is singing.</p></div><nav class="tmenu title-menu" aria-label="Main menu">${actions}</nav></div>`);
    if (this.armNew) this.scr.title.querySelector<HTMLButtonElement>('[data-act="new-cancel"]')?.focus({ preventScroll: true });
  }

  private renderDeath() {
    const line = DEATH_LINES[(G.rpg?.counters?.deaths ?? 0) % DEATH_LINES.length];
    this.show('death', `<div class="dim"></div><h1>The sand takes you</h1><p>${line}</p><div class="bt" data-act="rise">Rise at the last camp</div>`);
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
      case 'item': this.sel = this.sel === arg && this.ui.layout === 'portrait' ? null : arg; break;
      case 'equip': if (r.equip(arg)) this.sel = arg; break;
      case 'unequip': r.unequip(arg); break;
      case 'use': if (!r.useItem(arg)) this.ui.toast('That would do nothing right now.', 'warn'); break;
      case 'sort': r.sortBag(); break;
      case 'quest': this.selQuest = arg; break;
      case 'track': {
        const j = G.quests.journal();
        const e = j.active.find((x: any) => x.id === arg);
        G.quests.track(arg, !(e && e.tracked));
        break;
      }
      case 'toggle': {
        const s = this.ui.settings as unknown as Record<string, boolean>;
        s[arg] = !s[arg];
        this.ui.applySettings();
        break;
      }
      case 'quality': this.ui.settings.quality = parseInt(arg, 10); this.ui.applySettings(); break;
      case 'reload': {
        const u = new URL(location.href);
        u.searchParams.set('q', String(this.ui.settings.quality));
        location.href = u.toString();
        return;
      }
      case 'title': this.open('title'); return;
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
      case 'rise': if ((G.player?.deadTimer ?? 0) > 0) G.player.respawn(); else this.hide(); return;
      case 'shop-tab': this.shopTab = arg as 'buy' | 'sell' | 'back'; this.shopSel = null; break;
      case 'shop-sel': this.shopSel = arg; break;
      case 'buy': this.shopResult(r.shops.buy(this.shopId, arg, 1)); break;
      case 'sell': if (this.shopSel) this.shopResult(r.shops.sell(this.shopSel, parseInt(arg, 10) || 1)); break;
      case 'sell-mats': {
        const n = r.shops.sellAllMaterials();
        this.ui.toast(n > 0 ? `Sold your materials for ${n} marks.` : 'No materials to sell.', n > 0 ? 'loot' : 'info');
        break;
      }
      case 'buyback': this.shopResult(r.shops.buyback(parseInt(arg, 10))); break;
      case 'bounty-take': G.bounties?.accept(arg); break;
      case 'bounty-claim': G.bounties?.turnIn(arg); break;
      case 'dlg-next': this.dlgNext(); return;
      case 'dlg-choice': this.dlgChoose(parseInt(arg, 10)); return;
      case 'map-zoom': this.zoomMap(parseFloat(arg)); return;
      case 'map-center': this.centerMap(); return;
      default: return;
    }
    if (this.cur !== null) this.render();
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
    this.sel = this.selQuest = null;
    this.hide();
    G.audio?.unlock?.();
  }

  // ============================================================================== chart

  private setupMap(s: HTMLElement) {
    const wrap = s.querySelector('.mapwrap') as HTMLElement, cv = wrap.querySelector('canvas')!;
    const m = this.map;
    const rect = wrap.getBoundingClientRect();
    m.dpr = Math.min(2, window.devicePixelRatio || 1);
    m.left = rect.left;
    m.top = rect.top;
    m.w = cv.width = Math.max(2, Math.round(rect.width * m.dpr));
    m.h = cv.height = Math.max(2, Math.round(rect.height * m.dpr));
    m.ctx = cv.getContext('2d');
    m.kMin = (Math.min(m.w, m.h) / ZONE_SIZE) * 0.95;
    m.k = m.kMin * 1.9;
    m.info = wrap.querySelector('.mapinfo');
    m.sel = null;
    m.ptrs.clear();
    this.centerMap();
    wrap.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('.bt')) return;
      wrap.setPointerCapture(e.pointerId);
      m.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      m.moved = 0;
      m.pinch = 0;
    });
    wrap.addEventListener('pointermove', (e) => {
      const p = m.ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (m.ptrs.size >= 2) {
        const [a, b] = [...m.ptrs.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (m.pinch > 0 && dist > 0) this.zoomMap(dist / m.pinch);
        m.pinch = dist;
        m.moved = 99;
        return;
      }
      m.moved += Math.abs(dx) + Math.abs(dy);
      m.x -= (dx * m.dpr) / m.k;
      m.z -= (dy * m.dpr) / m.k;
      this.clampMap();
    });
    const up = (e: PointerEvent) => {
      const had = m.ptrs.delete(e.pointerId);
      m.pinch = 0;
      if (had && m.moved < 8 && e.type === 'pointerup' && !(e.target as HTMLElement).closest('.bt')) this.pickPoi((e.clientX - m.left) * m.dpr, (e.clientY - m.top) * m.dpr);
    };
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomMap(e.deltaY < 0 ? 1.15 : 0.87);
    }, { passive: false });
  }

  private clampMap() {
    const m = this.map, half = ZONE_SIZE / 2;
    const lx = Math.max(0, half - (m.w / 2 / m.k) * 0.7), lz = Math.max(0, half - (m.h / 2 / m.k) * 0.7);
    m.x = Math.max(-lx, Math.min(lx, m.x));
    m.z = Math.max(-lz, Math.min(lz, m.z));
    m.dirty = true;
  }

  private zoomMap(f: number) {
    const m = this.map;
    m.k = Math.max(m.kMin, Math.min(m.kMin * 7, m.k * f));
    this.clampMap();
  }

  private centerMap() {
    const m = this.map, p = G.motor?.pos;
    m.x = p ? p.x : 0;
    m.z = p ? p.z : 0;
    this.clampMap();
  }

  private pickPoi(sx: number, sy: number) {
    const m = this.map;
    let best: PoiDef | null = null, bd = 26 * m.dpr;
    for (const p of this.ui.zoneMap.visiblePois()) {
      const d = Math.hypot((p.x - m.x) * m.k + m.w / 2 - sx, (p.z - m.z) * m.k + m.h / 2 - sy);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    m.sel = best;
    if (m.info) {
      m.info.classList.toggle('on', !!best);
      if (best) {
        const pp = G.motor?.pos;
        const dist = pp ? Math.round(Math.hypot(best.x - pp.x, best.z - pp.z)) : 0;
        m.info.innerHTML = `<div class="h1">${esc(best.name)}</div><div class="muted">${esc(best.kind)} &middot; ${dist} m away</div>${best.blurb ? `<div class="it" style="margin-top:0.5rem">${esc(best.blurb)}</div>` : ''}`;
      }
    }
    m.dirty = true;
  }

  private drawMap() {
    const m = this.map, c = m.ctx;
    if (!c) return;
    m.dirty = false;
    const zm = this.ui.zoneMap, dpr = m.dpr, k = m.k;
    const X = (x: number) => (x - m.x) * k + m.w / 2, Y = (z: number) => (z - m.z) * k + m.h / 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#b89c66';
    c.fillRect(0, 0, m.w, m.h);
    c.setTransform(k, 0, 0, k, m.w / 2 - m.x * k, m.h / 2 - m.z * k);
    zm.draw(c, true);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const labels = k > m.kMin * 1.5;
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.lineJoin = 'round';
    const label = (text: string, x: number, y: number, size: number, col = '#2a1c0e') => {
      c.font = `600 ${Math.round(size * dpr)}px Cochin, "Iowan Old Style", Palatino, Georgia, serif`;
      c.lineWidth = 3.2 * dpr;
      c.strokeStyle = 'rgba(240,226,192,0.9)';
      c.strokeText(text, x, y);
      c.fillStyle = col;
      c.fillText(text, x, y);
    };
    for (const p of zm.visiblePois()) {
      const x = X(p.x), y = Y(p.z);
      if (x < -40 || y < -40 || x > m.w + 40 || y > m.h + 40) continue;
      const big = p.kind === 'town' || p.kind === 'boss' || p.kind === 'spire' || p === m.sel;
      drawIcon(c, 'p_' + p.kind, x, y, (big ? 24 : 19) * dpr, POI_COLOR[p.kind] ?? '#f0deb4');
      if (labels || big) label(p.name, x, y + 12 * dpr, big ? 13 : 11);
      if (p === m.sel) {
        c.beginPath();
        c.arc(x, y, 17 * dpr, 0, 6.2832);
        c.lineWidth = 2 * dpr;
        c.strokeStyle = '#e39a26';
        c.stroke();
      }
    }
    const npcs: any[] = G.npcs?.list ?? [];
    for (const n of npcs) {
      if (!n.marker || n.marker === 'talk') continue;
      drawIcon(c, n.marker === 'shop' ? 'p_shop' : 'p_quest', X(n.pos.x), Y(n.pos.z), 17 * dpr, n.marker === 'shop' ? '#cfe6ff' : '#f8cd6a');
    }
    for (const w of this.ui.hud.waypoints) {
      const x = X(w.x), y = Y(w.z);
      const col = w.kind === 'side' ? '#a9cbf6' : w.kind === 'bounty' ? '#ff9a84' : w.kind === 'happening' ? '#b4ea8c' : '#f8cd6a';
      c.beginPath();
      c.arc(x, y, 15 * dpr, 0, 6.2832);
      c.fillStyle = 'rgba(227,154,38,0.22)';
      c.fill();
      drawIcon(c, w.kind === 'main' ? 'p_quest' : 'p_side', x, y, 24 * dpr, col);
      if (w.label && (!G.motor || Math.hypot(x - X(G.motor.pos.x), y - Y(G.motor.pos.z)) > 46 * dpr)) label(w.label, x, y + 14 * dpr, 12, '#6b3a05');
    }
    const p = G.motor;
    if (p) {
      const yaw = G.cam?.yaw ?? p.yaw;
      c.save();
      c.translate(X(p.pos.x), Y(p.pos.z));
      c.rotate(-yaw);
      const u = dpr * 1.25;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 34 * u, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
      c.closePath();
      c.fillStyle = 'rgba(255,247,223,0.32)';
      c.fill();
      c.beginPath();
      c.moveTo(0, -11 * u);
      c.lineTo(7 * u, 8 * u);
      c.lineTo(0, 4 * u);
      c.lineTo(-7 * u, 8 * u);
      c.closePath();
      c.fillStyle = '#fff7df';
      c.fill();
      c.lineWidth = 1.8 * dpr;
      c.strokeStyle = '#20160a';
      c.stroke();
      c.restore();
    }
  }
}
