// The in-game HUD: touch controls, the action cluster / desktop hotbar, vitals, target and boss
// frames, quest tracker, minimap, prompt, reticle, toasts, banners, loot feed and screen effects.
// Everything is built once; per frame only values that changed are written (see dom.ts Cell/Flags).

import { G } from '../core/g';
import type { Action } from '../core/contracts';
import { haptic, type Input } from '../core/input';
import { ACTION_NAMES } from '../core/inputBindings';
import { ITEMS, RARITY_COLOR, type Rarity } from '../rpg/items';
import { SIGNAL_BURST } from '../rpg/moves';
import { bearingName, biomeNameAt } from '../world/zone';
import { ICONS, icon, iconKey } from './icons';
import { POI_COLOR, drawIcon } from './zoneMap';
import { Cell, Flags, clamp01, el, esc, replay } from './dom';
import type { UI } from './index';
import { NOTICE_DURATION, enqueueNotice, isEssentialPrompt, noticePriority, soundBearing, threatBand, touchPads, type Notice, type SoundBearing, type TouchPad } from './hudPolicy';
import { floorName, primaryPin, routeInstruction, routeTo, type Pin, type RouteView } from './guidance';
import { floorAt, showsTurn } from '../dungeon/floors';
import { underMap } from './underMap';
import { ContextPromptLayout } from './contextPrompt';
import type { Enemy } from '../enemies/enemy';
import { bossRead } from './bossRead';
import { readAttack, type AttackRead } from './attackRead';
import type { Combat } from '../combat/combat';
import type { Singer } from '../mounts/singer';

interface Btn {
  el: HTMLElement;
  svg: SVGElement;
  action: Action | null;
  f: Flags;
  icon: string;
  cd: Cell;
  cdn: Cell;
  tag: Cell;
  key: Cell;
  wasCooling: boolean;
}

type BannerMsg = Notice;
export type CaptionCue = 'ordinary' | 'grapple' | 'signal' | 'danger' | 'scene';
const CAPTION_PRIORITY: Record<CaptionCue, number> = { ordinary: 0, grapple: 0, signal: 1, danger: 2, scene: 3 };

const KICKER: Record<string, string> = { area: 'Now Entering', discover: 'Discovered', quest: 'The Long Signal', level: 'Level Up', boss: 'The Signal Wakes' };
const MAP_REM: Record<string, number> = { portrait: 9.2, landscape: 8.8, desktop: 17 };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const HAPTIC_ACTIONS: Action[] = ['attack', 'dash', 'jump', 'skill1', 'skill2', 'skill3', 'alt'];

export class Hud {
  private root: HTMLElement;
  private btn: Record<string, Btn> = {};
  private btnList: Btn[] = [];
  private zMove!: HTMLElement;
  private rootF: Flags;

  // vitals
  private cLv!: Cell; private cLvOrb!: Cell;
  private hpBar!: HTMLElement; private cHpNum!: Cell; private hpF!: Flags;
  private enBar!: HTMLElement; private cEn!: Cell; private enF!: Flags;
  private orb!: HTMLElement; private cOrbNum!: Cell; private cOrbMax!: Cell; private orbF!: Flags;
  private xp!: HTMLElement; private cXp!: Cell;
  private skins: HTMLElement[] = []; private buffEls: HTMLElement[] = [];
  private cGold!: Cell;
  private hp = -1; private maxHp = -1; private skinKey = ''; private buffKey = ''; private buffT = 0;

  // target / boss
  private tgt!: HTMLButtonElement; private tgtF!: Flags; private tgtBar!: HTMLElement;
  private cTn!: Cell; private cTlv!: Cell; private tlvF!: Flags; private cTsub!: Cell; private cTrank!: Cell;
  private cTlocked!: Cell;
  private cMotion!: Cell;
  private cWindup!: Cell;
  private readonly attackRead: AttackRead = { phase: '', label: '', fill: 0 };
  private tgtId = -1; private tgtHp = -1;
  private boss!: HTMLElement; private bossF!: Flags; private bossBar!: HTMLElement; private bossCores!: HTMLElement;
  private cBn!: Cell; private cBt!: Cell; private cBph!: Cell; private bossHp = -1; private coreKey = '';

  // tracker / map
  private tracker!: HTMLElement; private trackerHtml = ''; private trackerDirty = true; private trackerT = 0; private flashQuest = '';
  private mapCanvas!: HTMLCanvasElement; private mapCtx!: CanvasRenderingContext2D; private mapPx = 0;
  private mapArrow!: HTMLElement; private cZone!: Cell; private cClock!: Cell;
  private mapT = 0; private mapX = 1e9; private mapZ = 1e9; private mapVer = -1; private mapYaw = 99; private slowT = 0;
  waypoints: Pin[] = [];
  route: RouteView | undefined;
  private compass!: HTMLElement;
  private routeHeading!: HTMLElement;
  private eventCard!: HTMLElement;
  private eventKey = '';

  // prompt / reticle / ammo
  private prompt!: HTMLElement; private promptF!: Flags; private cPrompt!: Cell;
  private promptText = '';
  private promptAction: Action = 'interact';
  private promptIcon!: HTMLElement;
  private promptKey!: Cell;
  private contextPosition!: ContextPromptLayout;
  private promptOptionsT = 0;
  private cross!: HTMLElement; private crossF!: Flags; private hm!: HTMLElement;
  private cSp!: Cell; private cChg!: Cell; private cRl!: Cell; private cBtnChg!: Cell;
  private ammo!: HTMLElement; private ammoF!: Flags; private cAmmo!: Cell; private cMag!: Cell; private cAmmoNote!: Cell; private ammoLowF!: Flags;
  private rlTotal = 0; private magMax = 0;

  // feeds
  private toasts!: HTMLElement; private loot!: HTMLElement; private log!: HTMLElement;
  private history: { kind: string; text: string; time: number }[] = [];
  private banner!: HTMLElement; private bannerQ: BannerMsg[] = []; private bannerT = 0;
  private cBk!: Cell; private cBh!: Cell; private cBs!: Cell;
  private currentNotice: Notice | null = null;
  private captions!: HTMLElement;
  private captionT = 0;
  private captionText = '';
  private captionCue: CaptionCue = 'ordinary';
  private captionSide: SoundBearing | undefined;
  private captionPoint?: { x: number; z: number; source?: number; kind?: string };
  private warning!: HTMLElement;
  private warningKey = '';
  private dangerT = 0;

  // fx
  private vig!: HTMLElement; private vigF!: Flags; private cVig!: Cell; private hurt!: HTMLElement; private healFx!: HTMLElement;
  private hds: HTMLElement[] = []; private hdI = 0; private wasHealing = false;

  private stance = ''; private wDirty = true; private skillIds: (string | null)[] = [null, null, SIGNAL_BURST.id];
  private menuBag!: Flags; private menuCounter!: Cell; private cine = false; private combatOn = false;
  private skillTray!: HTMLElement;
  private skillTrayKey = '';
  private padKey = '';
  private lashReady = false;
  private rangeReady = false;
  private seenTips = new Set<string>();
  private activeTime = 0;
  private loadLesson = '';
  private loadAlignedT = 0;

  constructor(private ui: UI) {
    this.root = ui.root;
    this.rootF = new Flags(ui.root);
    this.buildTouch();
    this.buildButtons();
    this.buildVitals();
    this.buildFrames();
    this.buildMap();
    this.buildReticle();
    this.buildFeeds();
    this.buildFx();
    this.listen();
    try {
      const saved = JSON.parse(localStorage.getItem('signal-dunes.hints') ?? '[]');
      if (Array.isArray(saved)) saved.filter((v) => typeof v === 'string').forEach((v) => this.seenTips.add(v));
    } catch { /* storage can be unavailable */ }
  }

  // ============================================================================== build

  private buildTouch() {
    const t = this.ui.touchLayer;
    const look = el('z-look');
    look.dataset.touch = 'look';
    const move = (this.zMove = el('z-move', '<div class="stick-home" aria-hidden="true"></div><div class="stick"><div class="ring"></div><div class="knob"></div></div>'));
    move.dataset.touch = 'move';
    t.append(look, move);
  }

  private mkBtn(cls: string, action: Action | null, ic: string, key: string): Btn {
    const e = el(`btn b-${cls}`, `<span class="face"></span>${cls === 'attack' ? '<span class="chg"></span>' : ''}${icon(ic)}<span class="cd"></span><span class="cdn"></span><span class="tag"></span><span class="key">${key}</span>`, 'button');
    e.setAttribute('type', 'button');
    if (action) e.dataset.action = action;
    e.setAttribute('aria-label', action ? ACTION_NAMES[action] : 'Call Patience');
    const b: Btn = {
      el: e, svg: e.querySelector('svg')!, action, f: new Flags(e), icon: ic,
      cd: new Cell(e, '--cd'), cdn: new Cell(e.querySelector('.cdn')!), tag: new Cell(e.querySelector('.tag')!), key: new Cell(e.querySelector('.key')!), wasCooling: false,
    };
    this.btn[cls] = b;
    this.btnList.push(b);
    this.ui.hudLayer.appendChild(e);
    e.addEventListener('click', (event) => {
      if (action && event.detail === 0 && G.input?.gameplayEnabled) {
        G.input.virtualPress(action, true);
        G.input.virtualPress(action, false);
      }
    });
    return b;
  }

  private buildButtons() {
    this.mkBtn('attack', 'attack', 'slash', 'LMB');
    this.mkBtn('alt', 'alt', 'w_whip', 'RMB').el.setAttribute('data-look', '');
    this.mkBtn('skill1', 'skill1', 's_whirl', 'Q').el.dataset.gesture = 'skill';
    this.mkBtn('skill2', 'skill2', 's_dash', 'E');
    this.mkBtn('skill3', 'skill3', 's_burst', 'R');
    this.mkBtn('dodge', 'dash', 'dodge', 'Shift').el.dataset.gesture = 'dodge';
    this.mkBtn('jump', 'jump', 'jump', 'Space');
    this.mkBtn('slide', 'slide', 'slide', 'C');
    this.mkBtn('swap', 'swap', 'swap', 'Tab');
    this.mkBtn('heal', 'heal', 'heal', 'H');
    this.mkBtn('lock', 'lock', 'lock', 'T');
    const mount = this.mkBtn('mount', null, 'mount', 'Hold F');
    this.controlLabel(this.mkBtn('dismount', 'interact', 'dismount', 'F'), 'Dismount');
    this.cBtnChg = new Cell(this.btn.attack.el, '--chg');
    mount.el.addEventListener('click', () => {
      const ok = G.camels?.callMount?.();
      if (ok === false) this.toast('No mount answers the whistle.', 'warn');
      haptic('light');
    });
    this.skillTray = el('skill-tray');
    this.skillTray.hidden = true;
    this.skillTray.setAttribute('role', 'group');
    this.skillTray.setAttribute('aria-label', 'Choose a skill');
    this.ui.hudLayer.appendChild(this.skillTray);
    this.btn.skill1.el.addEventListener('signal:skills', () => { this.skillTray.hidden = !this.skillTray.hidden; });
    this.skillTray.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button[data-skill]');
      if (!button || button.disabled) return;
      this.skillTray.hidden = true;
      if (G.input?.gameplayEnabled) {
        G.input.virtualPress(button.dataset.skill as Action, true);
        G.input.virtualPress(button.dataset.skill as Action, false);
      }
    });
    this.root.addEventListener('pointerdown', (event) => {
      const target = event.target as Node;
      if (!this.skillTray.contains(target) && !this.btn.skill1.el.contains(target)) this.skillTray.hidden = true;
    });
  }

  private buildVitals() {
    const h = this.ui.hudLayer;
    const vit = el('w-vitals', `<div class="lv"><b>1</b></div><div class="bars"><div class="bar hp"><i class="ghost"></i><i class="fill"></i><i class="num"></i></div><div class="bar en"><i class="fill"></i></div><div class="sub"><div class="skin"></div><div class="buffs"></div><div class="gold">${icon('coin')}<span>0</span></div></div></div>`);
    this.cLv = new Cell(vit.querySelector('.lv b')!);
    this.hpBar = vit.querySelector('.hp')!;
    this.hpF = new Flags(this.hpBar);
    this.cHpNum = new Cell(vit.querySelector('.num')!);
    this.enBar = vit.querySelector('.en')!;
    this.enF = new Flags(this.enBar);
    this.cEn = new Cell(this.enBar, '--v');
    this.cGold = new Cell(vit.querySelector('.gold span')!);
    const xp = (this.xp = el('w-xp', '<i></i>'));
    this.cXp = new Cell(xp, '--v');
    const bar = el('w-bar');
    const orb = (this.orb = el('w-orb', '<div class="bezel"></div><div class="glass"><div class="gho"></div><div class="liq"></div></div><div class="gloss"></div><div class="num"><span>0</span><small>0</small></div><div class="lv"><b>1</b></div>'));
    this.orbF = new Flags(orb);
    this.cOrbNum = new Cell(orb.querySelector('.num span')!);
    this.cOrbMax = new Cell(orb.querySelector('.num small')!);
    this.cLvOrb = new Cell(orb.querySelector('.lv b')!);
    const skinD = el('skin desk'), buffD = el('buffs desk');
    this.skins = [vit.querySelector('.skin')!, skinD];
    this.buffEls = [vit.querySelector('.buffs')!, buffD];
    // The hotbar plate goes under the buttons (which were appended first).
    h.prepend(bar);
    h.append(vit, xp, orb, skinD, buffD);
  }

  private buildFrames() {
    const h = this.ui.hudLayer;
    const t = (this.tgt = el('w-target', `<span class="tname"><span class="lk">${icon('lock')}</span><span class="tlv">1</span><span class="tn"></span></span><span class="sub"></span><span class="bar"><i class="ghost"></i><i class="fill"></i></span><span class="cast"><i></i></span>`, 'button') as HTMLButtonElement);
    t.type = 'button';
    t.disabled = true;
    t.dataset.action = 'lock';
    t.addEventListener('click', (event) => {
      if (event.detail === 0 && G.input?.gameplayEnabled) {
        G.input.virtualPress('lock', true);
        G.input.virtualPress('lock', false);
      }
    });
    t.addEventListener('keydown', (event) => { if (event.code === 'Space') event.stopPropagation(); });
    this.tgtF = new Flags(t);
    this.tgtBar = t.querySelector('.bar')!;
    this.cTn = new Cell(t.querySelector('.tn')!);
    this.cTlv = new Cell(t.querySelector('.tlv')!);
    this.tlvF = new Flags(t.querySelector('.tlv')!);
    this.cTsub = new Cell(t.querySelector('.sub')!);
    this.cTrank = new Cell(t, 'data-rank');
    this.cTlocked = new Cell(t, 'aria-pressed');
    this.cMotion = new Cell(t, 'data-motion-cue');
    this.cWindup = new Cell(t.querySelector('.cast')!, '--v');

    const b = (this.boss = el('w-boss', '<div class="bn"></div><div class="btl"></div><div class="frame"><div class="bar"><i class="ghost"></i><i class="fill"></i><div class="ticks"><i></i><i></i><i></i><i></i></div></div></div><div class="cores"></div><div class="ph"></div>'));
    this.bossF = new Flags(b);
    this.bossBar = b.querySelector('.bar')!;
    this.bossCores = b.querySelector('.cores')!;
    this.cBn = new Cell(b.querySelector('.bn')!);
    this.cBt = new Cell(b.querySelector('.btl')!);
    this.cBph = new Cell(b.querySelector('.ph')!);

    this.tracker = el('w-tracker');

    const p = (this.prompt = el('w-prompt', `<span class="pic">${icon('interact')}</span><kbd class="pkey">F</kbd><span class="pt"></span>`, 'button'));
    p.setAttribute('type', 'button');
    p.setAttribute('data-context-options', '');
    p.dataset.action = 'interact';
    this.promptF = new Flags(p);
    this.cPrompt = new Cell(p.querySelector('.pt')!);
    this.promptIcon = p.querySelector('.pic')!;
    this.promptKey = new Cell(p.querySelector('.pkey')!);
    this.contextPosition = new ContextPromptLayout(this.root, p);
    p.addEventListener('signal:context', () => this.openContext());
    p.addEventListener('click', (event) => {
      if (event.detail === 0 && G.input?.gameplayEnabled) {
        G.input.virtualPress(this.promptAction, true);
        G.input.virtualPress(this.promptAction, false);
      }
    });

    const menu = el('w-menu');
    const mk = (action: Action, ic: string, key: string) => {
      const m = el('mb', `${icon(ic)}<i class="dot"></i><span class="key">${key}</span>`, 'button');
      m.setAttribute('type', 'button');
      m.setAttribute('aria-label', ACTION_NAMES[action]);
      m.dataset.action = action;
      m.addEventListener('click', (event) => {
        if (event.detail === 0) this.ui.open(action === 'map' || action === 'quests' || action === 'inventory' ? action : 'pause');
      });
      menu.appendChild(m);
      return m;
    };
    const menuButton = mk('pause', 'menu', 'Esc');
    const badge = el('menu-unread', '', 'span');
    menuButton.appendChild(badge);
    this.menuCounter = new Cell(badge);
    this.menuBag = new Flags(mk('inventory', 'bag', 'I'));
    mk('quests', 'journal', 'J');
    mk('map', 'map', 'M');
    this.eventCard = el('w-event');
    this.eventCard.hidden = true;
    h.append(t, b, this.tracker, p, menu, this.eventCard);
  }

  private buildMap() {
    const m = el('w-map', '<span class="disc"><canvas></canvas><span class="cone"><svg viewBox="-50 -50 100 100" width="100%" height="100%"><path d="M0 0L-24 -40A47 47 0 0 1 24 -40Z" fill="rgba(255,247,223,0.3)"/><path d="M0 -10L6.5 7 0 3.4-6.5 7Z" fill="#fff7df" stroke="#20160a" stroke-width="1.6" stroke-linejoin="round"/></svg></span><span class="rim"></span><span class="n"><b>N</b></span></span><span class="zone"></span><span class="clock"></span><span class="compass"><span class="compass-bearings"></span><i class="compass-route"></i></span>', 'button');
    m.setAttribute('type', 'button');
    m.setAttribute('aria-label', 'Open Chart');
    m.dataset.action = 'map';
    m.addEventListener('click', (event) => { if (event.detail === 0) this.ui.open('map'); });
    this.mapCanvas = m.querySelector('canvas')!;
    this.mapCtx = this.mapCanvas.getContext('2d')!;
    this.mapArrow = m.querySelector('.cone svg') as unknown as HTMLElement;
    this.mapArrow.style.willChange = 'transform';
    this.cZone = new Cell(m.querySelector('.zone')!);
    this.cClock = new Cell(m.querySelector('.clock')!);
    this.compass = m.querySelector('.compass-bearings')!;
    this.routeHeading = m.querySelector('.compass-route')!;
    this.ui.hudLayer.appendChild(m);
  }

  private buildReticle() {
    const h = this.ui.hudLayer;
    const c = (this.cross = el('w-cross', '<svg class="ring" viewBox="0 0 60 60"><circle class="cg" cx="30" cy="30" r="26" pathLength="100"/><circle class="rl" cx="30" cy="30" r="21" pathLength="100"/></svg><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="dot"></i><div class="hm"></div>'));
    this.crossF = new Flags(c);
    this.hm = c.querySelector('.hm')!;
    this.cSp = new Cell(c, '--sp');
    this.cChg = new Cell(c, '--chg');
    this.cRl = new Cell(c, '--rl');
    const a = (this.ammo = el('w-ammo', '<b>0</b><span></span><em></em>'));
    this.ammoF = new Flags(a);
    this.cAmmo = new Cell(a.querySelector('b')!);
    this.ammoLowF = new Flags(a.querySelector('b')!);
    this.cMag = new Cell(a.querySelector('span')!);
    this.cAmmoNote = new Cell(a.querySelector('em')!);
    h.append(c, a);
  }

  private buildFeeds() {
    const h = this.ui.hudLayer;
    this.toasts = el('w-toasts');
    this.toasts.setAttribute('role', 'status');
    this.loot = el('w-loot');
    this.log = el('w-log');
    const b = (this.banner = el('w-banner', '<div class="bk"></div><div class="bh"></div><div class="br"></div><div class="bs"></div>'));
    this.cBk = new Cell(b.querySelector('.bk')!);
    this.cBh = new Cell(b.querySelector('.bh')!);
    this.cBs = new Cell(b.querySelector('.bs')!);
    this.captions = el('w-caption');
    this.captions.setAttribute('role', 'status');
    this.warning = el('w-warning');
    this.captions.hidden = this.warning.hidden = true;
    const cues = el('w-combat-cues');
    cues.append(this.warning, this.captions);
    h.append(this.loot, this.log, cues);
    this.ui.topLayer.append(b, this.toasts);
    const gone = (e: AnimationEvent) => {
      const t = e.target as HTMLElement;
      if (t.parentElement === e.currentTarget) t.remove();
    };
    this.toasts.addEventListener('animationend', gone);
    this.loot.addEventListener('animationend', gone);
  }

  private buildFx() {
    const f = this.ui.fxLayer;
    this.vig = el('vig');
    this.vigF = new Flags(this.vig);
    this.cVig = new Cell(this.vig, '--o');
    this.hurt = el('hurt');
    this.healFx = el('healfx');
    f.append(this.vig, this.hurt, this.healFx);
    for (let i = 0; i < 3; i++) {
      const d = el('hd');
      this.hds.push(d);
      f.appendChild(d);
    }
  }

  // ============================================================================== events

  private listen() {
    const ev = G.events;
    ev.on('ui:toast', (p) => this.toast(p.text, p.kind ?? 'info'));
    ev.on('ui:banner', (p) => this.pushBanner(p));
    ev.on('story:cue', (cue) => {
      if (cue.id === 'signal_burst_learned') {
        this.wDirty = true;
        const input = G.input as Input | undefined;
        const touch = input?.device === 'touch';
        const hint = touch ? this.ui.settings.skillTapMenu ? 'Open Skill and choose Signal Burst.' : 'Drag Skill up and outward in a fight.'
          : `Release a shockwave with ${input?.controlHint?.('skill3') ?? ACTION_NAMES.skill3}.`;
        this.pushBanner({ title: 'Signal Burst learned', sub: hint, kind: 'quest' });
        return;
      }
      if (cue.id !== 'memory_started') return;
      this.bannerQ = this.bannerQ.filter((notice) => noticePriority(notice) >= 3);
      if (this.currentNotice && noticePriority(this.currentNotice) < 3) this.bannerT = 0;
    });
    ev.on('ui:prompt', (p) => {
      const site = G.interact?.nearest;
      if (p.text) {
        const text = site?.id === 'caravan_wheel' && site.prompt === p.text ? 'Brace the wheel' : p.text;
        this.cPrompt.set(text);
        if (text !== p.text) this.prompt.setAttribute('aria-label', p.text);
        else this.prompt.removeAttribute('aria-label');
      }
      const action = p.action === 'jump' || p.action === 'alt' ? p.action : 'interact';
      if (action !== this.promptAction) {
        this.promptAction = action;
        this.prompt.dataset.action = action;
        this.prompt.toggleAttribute('data-look', action === 'alt');
        this.promptIcon.innerHTML = icon(action === 'alt' ? 'w_whip' : action);
        if (action !== 'interact') delete this.prompt.dataset.gesture;
      }
      this.promptText = p.text ?? '';
      this.promptOptionsT = 0;
      this.promptF.set('actionable', isEssentialPrompt(action, this.promptText, site));
      this.promptF.set('calling', action === 'interact' && /plant the Caller/.test(this.promptText));
      this.promptF.set('riding-leap', action === 'jump' && !!G.singer?.riding);
      this.trackerDirty = true;
      this.promptF.set('on', !!p.text);
    });
    ev.on('rpg:levelup', (p) => {
      this.pushBanner({ title: `Level ${p.level}`, sub: 'The desert makes room for you', kind: 'level' });
      this.logLine('lx', `You reached level ${p.level}.`);
      haptic('heavy');
    });
    ev.on('rpg:xp', (p) => {
      if (p.amount > 0) {
        this.xp.classList.add('gain');
        setTimeout(() => this.xp.classList.remove('gain'), 700);
        this.logLine('lx', `+${p.amount} experience`);
      }
    });
    ev.on('rpg:loot', (p) => this.lootRow(p.itemId, p.name, p.count, p.rarity));
    ev.on('rpg:gold', (p) => {
      if (p.amount > 0) this.goldGain(p.amount);
    });
    const wd = () => { this.wDirty = true; };
    ev.on('rpg:equip', wd);
    ev.on('rpg:weapon', wd);
    ev.on('rpg:stats', wd);
    const td = () => { this.trackerDirty = true; };
    ev.on('quest:tracker', td);
    ev.on('quest:step', td);
    ev.on('quest:started', (p) => {
      this.trackerDirty = true;
      this.logLine('lq', `Quest started: ${p.title}`);
    });
    ev.on('quest:completed', (p) => {
      this.trackerDirty = true;
      this.logLine('lq', `Quest complete: ${p.title}`);
    });
    ev.on('quest:progress', (p) => {
      this.trackerDirty = true;
      this.flashQuest = p.id;
    });
    ev.on('combat:hit', (p) => {
      const mine = p.attacker?.kind === 'player';
      if (p.target.kind === 'player') {
        if (p.amount > 0) {
          this.hurtFrom(p.attacker ? p.attacker.pos : null);
          this.logLine('lw', `${p.attacker?.name ?? 'The desert'} dealt ${Math.round(p.amount)} damage.`);
        }
        return;
      }
      if (!mine) return;
      if (p.killed) this.logLine('lh', `${p.target.name} defeated.`);
      else if (p.crit || p.weak || p.blocked) this.logLine('lh', p.blocked ? `${p.target.name} blocked the strike.` : `${p.target.name} · ${Math.round(p.amount)}${p.weak ? ' at a weak point' : ' critical'}.`);
      if (this.stance === 'ranged') {
        this.hm.className = 'hm' + (p.killed ? ' kill' : p.blocked ? ' blocked' : p.weak ? ' weak' : p.crit ? ' crit' : '');
        replay(this.hm, 'go');
      }
      if (p.killed || ((p.crit || p.weak) && !p.blocked)) haptic(p.killed ? 'medium' : 'light');
    });
    ev.on('player:respawn', () => {
      this.hp = -1;
      this.activeTime = Math.max(4, this.activeTime);
    });
    ev.on('singer:breach', (p) => this.caption('Singer breaking the surface', p));
    ev.on('player:wakeCatch', () => this.caption('The wake lifts you'));
    ev.on('player:grapple', (p) => { if (p.phase === 'latch') this.caption('The lash catches', undefined, 'grapple'); });
  }

  // ============================================================================== feeds

  toast(text: string, kind: string = 'info') {
    if (this.currentNotice?.title === text && this.currentNotice.kind === kind && this.bannerT > 0) {
      this.currentNotice.count = (this.currentNotice.count ?? 1) + 1;
      this.cBh.set(`${text} ×${this.currentNotice.count}`);
      return;
    }
    this.pushBanner({ title: text, kind });
    if (kind === 'quest' || kind === 'warn') this.logLine(kind === 'quest' ? 'lq' : 'lw', text);
  }

  private logLine(cls: string, text: string, rc = '') {
    const stamp = G.time?.now ?? 0;
    if (this.history.length >= 100) this.history.shift();
    this.history.push({ kind: cls, text, time: stamp });
    const d = el(cls);
    const t = new Date();
    d.innerHTML = `<em>${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}</em>${rc ? `<b style="--rc:${rc}">${esc(text)}</b>` : esc(text)}`;
    while (this.log.childElementCount >= 8) this.log.firstElementChild!.remove();
    this.log.appendChild(d);
  }

  private lootRow(itemId: string, name: string, count: number, rarity: string) {
    const rc = RARITY_COLOR[rarity as Rarity] ?? '#d8d0c0';
    const line = count > 1 ? `${name} ×${count}` : name;
    if (rarity !== 'common' || ITEMS[itemId]?.slot) this.pushBanner({ title: line, kind: 'loot' });
    this.logLine('ll', line, rc);
  }

  private goldGain(n: number) {
    this.logLine('ll', `+${n} marks`);
  }

  pushBanner(m: BannerMsg) {
    enqueueNotice(this.bannerQ, m);
  }

  private stepBanner(dt: number) {
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      const urgent = noticePriority(this.bannerQ[0] ?? { title: '', kind: 'xp' }) >= 5;
      const expendable = this.currentNotice && noticePriority(this.currentNotice) < 3;
      if (this.bannerT > 0 && !(urgent && expendable)) return;
    }
    this.currentNotice = null;
    this.banner.classList.remove('go');
    this.rootF.set('has-banner', false);
    if (this.cine || G.trials?.current?.silence) return;
    const pending = this.bannerQ[0];
    if (!pending || (this.ui.screens.hidesHud && pending.kind !== 'warn')) return;
    if ((this.combatOn || G.boss?.active) && noticePriority(pending) < 3) return;
    const m = this.bannerQ.shift();
    if (!m) return;
    this.currentNotice = m;
    const kind = m.kind ?? 'info';
    const chapter = kind === 'quest' ? /^The Long Signal · (Chapter \d+)$/.exec(m.sub ?? '')?.[1] : undefined;
    this.banner.dataset.kind = kind;
    this.cBk.set(chapter ?? KICKER[kind] ?? '');
    this.cBh.set(m.count && m.count > 1 ? `${m.title} ×${m.count}` : m.title);
    this.cBs.set(chapter ? '' : m.sub ?? '');
    this.toasts.textContent = m.title;
    replay(this.banner, 'go');
    this.rootF.set('has-banner', true);
    this.bannerT = NOTICE_DURATION;
  }

  get logEntries(): readonly { kind: string; text: string; time: number }[] { return this.history; }
  get targetActorId(): number { return this.tgtId; }

  get contextAvailable(): boolean {
    return this.promptAction === 'interact' && !!this.promptText && !/caller|crown|heart|hook/i.test(this.promptText) && (G.interact?.alternatives?.().length ?? 0) > 1;
  }

  openContext() {
    if (this.contextAvailable) this.ui.open('context');
  }

  private hurtFrom(pos: { x: number; z: number } | null) {
    this.dangerT = 4;
    if ((this.ui.settings.flash ?? 1) > 0) replay(this.hurt, 'go');
    haptic('medium');
    const m = G.motor;
    if (!pos || !m) return;
    const dx = pos.x - m.pos.x, dz = pos.z - m.pos.z;
    if (dx * dx + dz * dz < 0.04) return;
    const yaw = G.cam?.yaw ?? m.yaw;
    const a = Math.atan2(dx, -dz) + yaw;
    const d = this.hds[this.hdI++ % this.hds.length];
    d.style.setProperty('--a', a.toFixed(2) + 'rad');
    replay(d, 'go');
  }

  // ============================================================================== layout

  onLayout() {
    const ui = this.ui;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(MAP_REM[ui.layout] * 10 * ui.scale * dpr);
    if (px !== this.mapPx) {
      this.mapPx = px;
      this.mapCanvas.width = this.mapCanvas.height = px;
      this.mapX = 1e9;
    }
    this.zMove.style.setProperty('--stick-radius', Math.round(56 * ui.scale) + 'px');
    // Touch layouts: `down` belongs to the input layer. Desktop: we mirror the keys.
    for (const b of this.btnList) {
      b.f.forget('down');
      b.el.classList.remove('down');
    }
    this.cSp.reset();
    this.padKey = '';
    this.skillTray.hidden = true;
  }

  // ============================================================================== frame

  update(dt: number) {
    const ui = this.ui;
    const r = G.rpg, c = G.combat, inp = G.input;
    const cine = G.cam?.mode === 'cinematic' || !!(G.cam as any)?.cine?.active;
    if (cine !== this.cine) {
      this.cine = cine;
      this.root.dataset.cine = cine ? '1' : '0';
    }
    this.stepBanner(dt);
    this.captionT = Math.max(0, this.captionT - dt);
    if (!r || ui.screens.hidesHud) {
      this.skillTray.hidden = true;
      return;
    }

    const stance: string = c?.stance ?? 'none';
    if (stance !== this.stance) {
      this.stance = stance;
      this.root.dataset.stance = stance;
      this.wDirty = true;
    }
    const combatOn = !!(c?.inCombat || c?.lockTarget || G.boss?.active);
    if (combatOn !== this.combatOn) {
      this.combatOn = combatOn;
      this.root.dataset.combat = combatOn ? '1' : '0';
    }
    this.slowT -= dt;
    this.activeTime += dt;
    this.dangerT = Math.max(0, this.dangerT - dt);
    const slow = this.slowT <= 0;
    if (slow) this.slowT = 0.5;
    if (slow || this.wDirty) this.refreshWeapons(slow);

    this.updateButtons(dt);
    this.updateVitals(dt, slow);
    this.updateTarget();
    this.updateBoss();
    this.updateReticle();
    this.updateLoadLesson(dt);
    this.updateTracker(dt);
    this.updateMap(dt, slow);
    this.updateThreat();
    if (slow) this.updateTips();

    this.promptOptionsT -= dt;
    if (this.promptOptionsT <= 0) {
      this.promptOptionsT = .14;
      if (this.contextAvailable) this.prompt.dataset.gesture = 'context';
      else delete this.prompt.dataset.gesture;
    }

    const ordinary = !cine && !combatOn && !G.camels?.riding && !G.singer?.hasPlayer && !G.uzur?.onBoard &&
      this.promptAction === 'interact' && G.motor?.state === 'ground' && !/^(hold|release)\b/i.test(this.promptText);
    this.contextPosition.update(dt, ordinary ? this.promptText : '', ui.w, ui.h);

    if (inp && inp.device === 'touch') {
      for (const a of HAPTIC_ACTIONS) if (inp.pressed(a)) { haptic('light'); break; }
    }
  }

  private setIcon(b: Btn, name: string) {
    if (b.icon === name) return;
    b.icon = name;
    b.svg.innerHTML = ICONS[iconKey(name)];
  }

  private refreshWeapons(slow: boolean) {
    this.wDirty = false;
    const r = G.rpg;
    const ranged = this.stance === 'ranged';
    const B = this.btn;
    const melee = r.getWeapon?.('melee'), bow = r.getWeapon?.('ranged'), whip = r.getWeapon?.('whip');
    this.setIcon(B.attack, ranged ? 'fire' : melee?.icon ?? 'slash');
    if (ranged) B.attack.el.setAttribute('data-look', '');
    else B.attack.el.removeAttribute('data-look');
    this.setIcon(B.alt, ranged ? 'ads' : 'w_whip');
    B.alt.f.set('off-state', !ranged && !whip);
    this.lashReady = !!whip;
    this.rangeReady = !!bow;
    const skills: { id: string; name?: string }[] = r.skillsFor?.(ranged ? 'ranged' : 'melee') ?? [];
    for (let i = 0; i < 2; i++) {
      const s = skills[i], b = B['skill' + (i + 1)];
      this.skillIds[i] = s ? s.id : null;
      this.setIcon(b, s ? s.id : 's_whirl');
      b.f.set('off-state', !s);
    }
    const ult = !!r.ultimateUnlocked;
    this.setIcon(B.skill3, 's_burst');
    B.skill3.f.set('off-state', !ult);
    this.setIcon(B.swap, ranged ? melee?.icon ?? 'swap' : bow?.icon ?? 'swap');
    B.swap.f.set('off-state', !ranged && !bow);
    this.controlLabel(B.attack, ranged ? 'Draw and release' : 'Strike');
    this.controlLabel(B.alt, ranged ? 'Aim toggle' : 'Lash');
    this.controlLabel(B.swap, ranged ? 'Return to melee' : 'Draw ranged weapon');
    const namedSkills = this.ui.layout !== 'desktop' && this.ui.settings.skillTapMenu;
    this.controlLabel(B.skill1, namedSkills ? 'Choose a skill' : skills[0]?.name ?? 'First skill');
    this.controlLabel(B.skill2, skills[1]?.name ?? 'Second skill');
    this.controlLabel(B.skill3, 'Signal Burst');
    const skillKey = skills.map((s) => s.id).join(',') + ':' + ult;
    if (skillKey !== this.skillTrayKey) {
      this.skillTrayKey = skillKey;
      B.skill1.el.dataset.skill1 = skills[0] ? 'on' : 'off';
      B.skill1.el.dataset.skill2 = skills[1] ? 'on' : 'off';
      B.skill1.el.dataset.skill3 = ult ? 'on' : 'off';
      B.skill1.el.dataset.label1 = skills[0]?.name ?? 'First skill';
      B.skill1.el.dataset.label2 = skills[1]?.name ?? 'Second skill';
      B.skill1.el.dataset.label3 = 'Signal Burst';
      this.skillTray.innerHTML = [...skills, ...(ult ? [{ id: 's_burst', name: 'Signal Burst' }] : [])].map((skill, i) =>
        `<button type="button" data-skill="${skill.id === 's_burst' ? 'skill3' : i === 0 ? 'skill1' : 'skill2'}">${icon(skill.id)}<span>${esc(skill.name ?? ACTION_NAMES[i === 0 ? 'skill1' : 'skill2'])}</span><small hidden></small></button>`).join('');
    }
    this.magMax = bow?.magSize ?? 0;
    if (slow) {
      this.menuBag.set('new', (r.inventory?.newCount ?? 0) > 0);
      const unread = this.ui.chatUnread;
      this.menuCounter.set(unread ? Math.min(9, unread) + (unread > 9 ? '+' : '') : '');
    }
  }

  private controlLabel(button: Btn, label: string) {
    if (button.el.getAttribute('aria-label') === label) return;
    button.el.setAttribute('aria-label', label);
    button.el.title = label;
  }

  private ridingTime(b: Btn, seconds: number, surface: boolean, fill: number) {
    const waiting = seconds > 0;
    b.f.set('cooling', waiting);
    b.f.set('aloft', !surface && !waiting);
    b.cd.set(Math.round(clamp01(fill) * 100) / 100);
    b.cdn.set(waiting ? (Math.ceil(seconds * 10) / 10).toFixed(1) : '');
    // Surge can be held down throughout recovery. Keep both controls
    // responsive when the rider is about to land.
    const state = waiting ? 'Recovering' : !surface ? 'Needs sand' : 'Ready';
    if (b.el.getAttribute('aria-description') !== state) b.el.setAttribute('aria-description', state);
  }

  private updateButtons(_dt: number) {
    const r = G.rpg, c = G.combat, inp = G.input, B = this.btn;
    for (let i = 0; i < 3; i++) {
      const id = this.skillIds[i], b = B['skill' + (i + 1)];
      const frac = id ? r.cooldownFrac(id) : 0;
      const cooling = frac > 0.001;
      const left = id && cooling ? r.cooldownLeft(id) : 0;
      if (cooling) {
        b.cd.set(Math.round(frac * 100) / 100);
        b.cdn.set(left >= 10 ? Math.ceil(left) : left.toFixed(1));
      } else if (b.wasCooling) {
        replay(b.el, 'ready-flash');
      }
      b.f.set('cooling', cooling);
      b.wasCooling = cooling;
      if (i === 2) b.f.set('ready', !cooling && !!r.ultimateUnlocked);
      if (!this.skillTray.hidden) {
        const option = this.skillTray.querySelector<HTMLButtonElement>(`button[data-skill="skill${i + 1}"]`);
        if (option) {
          if (option.disabled !== cooling) option.disabled = cooling;
          const countdown = option.querySelector('small')!;
          countdown.hidden = !cooling;
          const seconds = `${Math.ceil(left)}s`;
          if (countdown.textContent !== seconds) countdown.textContent = seconds;
        }
      }
    }
    this.cBtnChg.set(Math.round(clamp01(c?.charge ?? 0) * 50) / 50);
    const ws = r.waterskin;
    B.attack.f.set('sung', !!c?.perfectDraw);
    B.alt.f.set('catch-ready', this.ui.settings.hints && !!c?.catchReady);
    B.heal.tag.set(ws.charges);
    B.heal.f.set('has-tag', true);
    B.heal.f.set('off-state', ws.charges <= 0);
    B.alt.f.set('act', this.stance === 'ranged' && (c?.ads ?? 0) > 0.5);
    B.lock.f.set('act', !!c?.lockTarget);
    const ranged = this.stance === 'ranged';
    const singer: Singer | undefined = G.singer;
    const ride = singer?.hasPlayer ? 'singer' : G.camels?.riding ? 'camel' : null;
    if (ride === 'singer' && singer) {
      const t = singer.tuning;
      this.ridingTime(B.dodge, singer.surgeRecovery, singer.canDrive, singer.stamina);
      this.ridingTime(B.slide, singer.diveRecovery, singer.canDrive, singer.diveRecovery / (t.diveTime + t.diveCooldown));
      B.dodge.f.set('thrust', singer.surging);
    } else if (this.root.dataset.ride === 'singer') {
      for (const b of [B.dodge, B.slide]) {
        b.f.set('cooling', false);
        b.f.set('aloft', false);
        b.el.removeAttribute('aria-description');
        b.cdn.set('');
        b.cd.set(0);
      }
      B.dodge.f.set('thrust', false);
    }
    const boss = G.boss;
    // Both feet on the sand and a settled saddle allow a ranged shot.
    // Keep the hook and climb quiet until the rider has control.
    const singerFight = !!((!ride || G.singer?.riding) && boss?.active && boss.id === 'sleeper' &&
      (boss.phase === 1 || boss.phase === 2));
    const desktop = this.ui.layout === 'desktop';
    const essential = this.prompt.classList.contains('actionable');
    const teach = !desktop && !ride && this.ui.settings.hints && r.level <= 2;
    const hop = !ride && !!G.motor?.canHopWake;
    const key = [desktop, teach, hop, ranged, ride, singerFight, this.combatOn, this.lashReady, this.rangeReady, this.skillTrayKey, !!ws.max,
      !!G.camels?.unlocked, essential, !!this.promptText, inp?.device].join(',');
    if (key !== this.padKey) {
      this.padKey = key;
      this.root.dataset.ride = ride ?? '';
      this.rootF.set('learning-pads', !!teach);
      const pads = touchPads({ danger: this.combatOn, ride, singerFight, whip: this.lashReady, bow: this.rangeReady, ranged,
        skill: this.skillIds.slice(0, 2).some(Boolean) || !!r.ultimateUnlocked, water: !!ws.max,
        call: !!G.camels?.unlocked && !this.promptText, context: essential });
      for (const [name, b] of Object.entries(B)) b.f.set('on', desktop && ride !== 'singer'
        ? (this.combatOn || ranged) && (name !== 'slide' && name !== 'mount' && name !== 'dismount') && (!b.el.classList.contains('off-state') || name === 'heal')
        : pads.has(name as TouchPad));
      this.setIcon(B.dodge, ride === 'singer' ? 'surge' : 'dodge');
      this.setIcon(B.slide, ride === 'singer' ? 'dive' : 'slide');
      this.controlLabel(B.dodge, ride === 'singer' ? 'Surge' : ride === 'camel' ? 'Gallop' : 'Dodge or hold to sprint');
      B.jump.f.set('wake', hop);
      this.setIcon(B.jump, hop ? 'wake_hop' : 'jump');
      this.controlLabel(B.jump, ride ? 'Hold to leap' : hop ? 'Wake jump' : 'Jump');
      this.controlLabel(B.slide, ride === 'singer' ? 'Dive' : 'Slide');
    }
    if (inp) {
      const input = inp as Input;
      for (const b of this.btnList) if (b.action) {
        b.key.set(input.controlHint?.(b.action) ?? '');
        if (desktop) b.f.set('down', inp.held(b.action));
      }
      this.promptKey.set(input.controlHint?.(this.promptAction) ?? ACTION_NAMES[this.promptAction]);
    }
  }

  private updateVitals(dt: number, slow: boolean) {
    const r = G.rpg;
    const hp = Math.max(0, Math.round(r.hp)), max = Math.max(1, Math.round(r.maxHp));
    this.rootF.set('show-health', this.combatOn || this.dangerT > 0 || hp < max * 0.32 || !!r.healing);
    if (hp !== this.hp || max !== this.maxHp) {
      this.hp = hp;
      this.maxHp = max;
      const f = (Math.round((hp / max) * 500) / 500).toString();
      this.hpBar.style.setProperty('--v', f);
      this.hpBar.style.setProperty('--g', f);
      this.orb.style.setProperty('--v', f);
      this.orb.style.setProperty('--g', f);
      this.cHpNum.set(`${hp} / ${max}`);
      this.cOrbNum.set(hp);
      this.cOrbMax.set(`/ ${max}`);
      const frac = hp / max;
      const o = frac < 0.35 && hp > 0 ? 0.15 + ((0.35 - frac) / 0.35) * 0.85 : 0;
      this.cVig.set(Math.round(o * 20) / 20);
      this.vigF.set('beat', frac < 0.22 && hp > 0);
    }
    const healing = !!r.healing;
    if (healing !== this.wasHealing) {
      this.wasHealing = healing;
      this.hpF.set('heal', healing);
      this.orbF.set('heal', healing);
      if (healing && (this.ui.settings.flash ?? 1) > 0) replay(this.healFx, 'go');
    }
    this.cLv.set(r.level);
    this.cLvOrb.set(r.level);
    this.cXp.set(r.xpToNext > 0 ? Math.round(clamp01(r.xp / r.xpToNext) * 200) / 200 : 1);
    const ult = r.ultimateUnlocked ? 1 - r.cooldownFrac(SIGNAL_BURST.id) : 0;
    this.cEn.set(Math.round(ult * 100) / 100);
    this.enF.set('full', ult >= 0.999);
    this.cGold.set(r.gold);

    const ws = r.waterskin;
    const key = ws.charges + '/' + ws.max;
    if (key !== this.skinKey) {
      this.skinKey = key;
      let html = '';
      for (let i = 0; i < ws.max; i++) html += i < ws.charges ? '<i></i>' : '<i class="e"></i>';
      for (const s of this.skins) s.innerHTML = html;
    }
    this.buffT -= dt;
    if (slow || this.buffT <= 0) {
      this.buffT = 0.25;
      const buffs: { id: string; remaining: number; duration: number }[] = r.buffs ?? [];
      let bk = '';
      for (const b of buffs) bk += b.id + ',';
      if (bk !== this.buffKey) {
        this.buffKey = bk;
        const html = buffs.map((b) => `<div class="buff" title="${esc(ITEMS[b.id]?.name ?? b.id)}">${icon(ITEMS[b.id]?.icon ?? 'star')}<u></u><span></span></div>`).join('');
        for (const e of this.buffEls) e.innerHTML = html;
      }
      for (const e of this.buffEls) {
        for (let i = 0; i < buffs.length; i++) {
          const n = e.children[i] as HTMLElement | undefined;
          if (n) {
            n.style.setProperty('--v', clamp01(buffs[i].remaining / Math.max(0.01, buffs[i].duration)).toFixed(2));
            const seconds = `${Math.ceil(buffs[i].remaining)}s`;
            if (n.lastElementChild?.textContent !== seconds && n.lastElementChild) n.lastElementChild.textContent = seconds;
          }
        }
      }
    }
  }

  private updateTarget() {
    const c = G.combat;
    let t = c ? c.lockTarget ?? (c.inCombat || this.stance === 'ranged' ? c.softTarget : null) : null;
    if (t && (!t.alive || (G.boss?.active && (t.rank === 'boss' || G.boss?.name === t.name)))) t = null;
    this.tgtF.set('on', !!t);
    const unavailable = !t || this.stance === 'ranged' || this.cine;
    if (this.tgt.disabled !== unavailable) this.tgt.disabled = unavailable;
    if (!t) {
      this.tgtId = -1;
      return;
    }
    if (t.id !== this.tgtId) {
      this.tgtId = t.id;
      this.tgtHp = -1;
      this.cTn.set(t.name);
      this.cTlv.set(t.level);
      const d = t.level - (G.rpg?.level ?? 1);
      this.tlvF.el.dataset.band = threatBand(d);
      this.cTrank.set(t.rank);
    }
    const read = this.attackRead;
    readAttack(read, t as Partial<Enemy>, this.ui.settings.hints);
    this.cMotion.set(read.phase);
    this.cWindup.set(Math.round(read.fill * 120) / 120);
    this.cTsub.set(read.label || (t.rank === 'elite' ? 'Elite' : t.rank === 'rare' ? 'Rare' : ''));
    const locked = c?.lockTarget === t;
    this.tgtF.set('locked', locked);
    this.cTlocked.set(String(locked));
    const f = Math.round(clamp01(t.hp / Math.max(1, t.maxHp)) * 200) / 200;
    if (f !== this.tgtHp) {
      this.tgtHp = f;
      this.tgtBar.style.setProperty('--v', String(f));
      this.tgtBar.style.setProperty('--g', String(f));
    }
  }

  private updateBoss() {
    const b = G.boss;
    const on = !!b?.active;
    this.bossF.set('on', on);
    this.rootF.set('has-boss', on);
    if (on !== (this.root.dataset.boss === '1')) this.root.dataset.boss = on ? '1' : '0';
    if (!on) return;
    this.cBn.set(b.name ?? 'The Sleeper');
    this.cBt.set(b.title ?? '');
    const f = Math.round(clamp01(b.hpFrac ?? 1) * 400) / 400;
    if (f !== this.bossHp) {
      this.bossHp = f;
      this.bossBar.style.setProperty('--v', String(f));
      this.bossBar.style.setProperty('--g', String(f));
    }
    const cores: { id: string; broken: boolean; exposed?: boolean; hpFrac?: number }[] = b.cores ?? [];
    let key = '';
    for (const k of cores) key += k.broken ? 'x' : k.exposed ? 'e' : 'o';
    if (key !== this.coreKey) {
      this.coreKey = key;
      this.bossCores.innerHTML = cores.map((k) => (k.broken ? '<i class="x"></i>' : k.exposed ? '<i class="exposed"></i>' : '<i></i>')).join('');
    }
    for (let i = 0; i < cores.length; i++) {
      const node = this.bossCores.children[i] as HTMLElement;
      const hp = String(Math.ceil(clamp01(cores[i].hpFrac ?? 1) * 100)) + '%';
      if (node.style.getPropertyValue('--core') !== hp) node.style.setProperty('--core', hp);
    }
    const ph = typeof b.phase === 'number' ? b.phase : 0;
    this.cBph.set(b.phaseName || bossRead(b, this.ui.settings.hints) || (ph > 0 ? `Phase ${ROMAN[ph] ?? ph}` : ''));
    this.bossF.set('open', !!b.open);
    this.bossF.set('climb', b.id === 'sleeper' && ph >= 3);
  }

  private updateReticle() {
    const c = G.combat as any;
    if (this.stance !== 'ranged' || !c) {
      this.crossF.set('charging', false);
      this.crossF.set('sung', false);
      this.crossF.set('reloading', false);
      this.rlTotal = 0;
      this.ammoF.set('on', false);
      return;
    }
    const cam = G.camera;
    const half = Math.tan(((cam?.fov ?? 60) * Math.PI) / 360);
    const px = (Math.tan(c.spread ?? 0) / half) * (this.ui.h / 2);
    const rem = Math.max(0.45, px / (10 * this.ui.scale));
    this.cSp.set((Math.round(rem * 10) / 10).toFixed(1) + 'rem');
    const chg = clamp01(c.charge ?? 0);
    this.crossF.set('charging', chg > 0.02);
    this.crossF.set('full', chg >= 1);
    this.crossF.set('sung', !!c.perfectDraw);
    this.cChg.set(Math.round(chg * 50) / 50);
    const rl = c.reloading ?? 0;
    if (rl > 0) {
      if (rl > this.rlTotal) this.rlTotal = rl;
      this.cRl.set(Math.round((1 - rl / this.rlTotal) * 50) / 50);
    } else this.rlTotal = 0;
    this.crossF.set('reloading', rl > 0);
    this.crossF.set('onTarget', !!c.softTarget);
    const ammo = c.ammo;
    this.ammoF.set('on', ammo >= 0);
    if (ammo >= 0) {
      if (ammo > this.magMax) this.magMax = ammo;
      this.cAmmo.set(ammo);
      this.cMag.set(this.magMax > 0 ? `/ ${this.magMax}` : '');
      this.ammoLowF.set('low', ammo <= Math.max(1, this.magMax * 0.25));
      this.cAmmoNote.set(rl > 0 ? 'Reloading' : '');
    }
  }

  private updateLoadLesson(dt: number) {
    const q = G.quests, c = G.combat as Combat | undefined;
    const enabled = this.ui.settings.hints && !this.combatOn && this.lashReady && !this.ui.chartPin && !q?.focusId && q?.mainTracked &&
      q.currentStep('main_02_lastwater')?.id === 'load';
    const aligned = enabled && c?.lash.choice?.anchor?.id === 'nettle_load';
    this.loadAlignedT = aligned ? Math.min(.12, this.loadAlignedT + dt) : 0;
    const ready = this.loadAlignedT >= .075;
    const input = G.input as Input | undefined;
    const key = input?.controlHint?.('alt') ?? ACTION_NAMES.alt;
    const press = input?.device === 'touch' ? 'Tap Lash' : `Press ${key}`;
    const text = enabled ? ready ? `${press} to catch the loop` : 'Face the brass loop on Nettle’s load' : '';
    this.btn.alt.f.set('lesson-ready', ready);
    if (text === this.loadLesson) return;
    this.loadLesson = text;
    this.root.toggleAttribute('data-lash-lesson', !!text);
    this.trackerDirty = true;
  }

  private updateTracker(dt: number) {
    this.trackerT -= dt;
    if (!this.trackerDirty && this.trackerT > 0) return;
    this.trackerDirty = false;
    this.trackerT = 0.24;
    const memories = G.trials;
    const memory = memories?.current;
    this.root.toggleAttribute('data-memory', Boolean(memory));
    const q = G.quests;
    const list: any[] = memory ? [] : q?.getTracker?.() ?? [];
    const race = list.find(e => e.questId === 'side_dry_run' && e.timeLeft !== undefined);
    const chart = memory || race ? undefined : this.ui.chartPin;
    try {
      const authored: Pin[] = memory ? [] : q?.getWaypoints?.() ?? [];
      const first = primaryPin(authored, q?.focusId, chart);
      this.route = first ? routeTo(first) : undefined;
      this.waypoints = first ? [first] : [];
      if (first && this.route) this.waypoints[0] = { ...first, x: this.route.next.x, y: this.route.next.y, z: this.route.next.z };
    } catch {
      this.waypoints = [];
      this.route = undefined;
    }
    const main = chart ? undefined : race ?? list.find(e => e.questId === q?.focusId)
      ?? list.find(e => e.questId === this.waypoints[0]?.questId && e.kind !== 'happening')
      ?? list.find(e => e.kind !== 'happening');
    const next = main?.objectives.find((o: any) => !o.done && !o.optional);
    const lesson = main?.questId === 'main_02_lastwater' ? this.loadLesson : '';
    const line = race ? this.waypoints[0]?.label ?? race.title : lesson || (routeInstruction(this.waypoints[0], this.route) ?? chart?.label ?? next?.text ?? main?.stepTitle ?? '');
    const count = !this.waypoints[0]?.approach && next?.need > 1 ? `<span class="track-count">${Math.min(next.have, next.need)} / ${next.need}</span>` : '';
    const time = main?.timeLeft !== undefined ? `<span class="track-count">${this.clock(Math.ceil(main.timeLeft))}</span>` : '';
    const floor = G.dungeon?.inside === false && this.route?.next.floor === 'surface' ? '' : floorName(this.route?.final.floor);
    const mark = lesson && this.loadAlignedT >= .075 ? `<span class="track-lash" aria-hidden="true">${icon('w_whip')}</span>` : '<span class="track-mark" aria-hidden="true"></span>';
    let html = line ? `<div class="q ${esc(main?.kind ?? 'side')}">${mark}<span class="track-line">${esc(line)}${floor && floor !== 'Surface' ? ` <small>· ${esc(floor)}</small>` : ''}</span>${count}${time}</div>` : '';
    if (memory) {
      const water = Math.min(memory.waterBudget, G.rpg.waterskin.charges);
      const detail = memory.stage === 'handoff'
        ? `${memory.won} of ${memory.total} cleared`
        : memory.total > 1 ? `Fight ${memory.won + 1} of ${memory.total}` : '';
      html = `<div class="q memory-track"><span class="memory-meta"><strong>Memory</strong>${detail ? `<span>${detail}</span>` : ''}<time>${this.clock(memory.elapsed)}</time></span><span class="memory-name">${esc(memories.names[memory.fight])}</span><span class="memory-water">Water ${water} / ${memory.waterBudget}</span></div>`;
    }
    this.flashQuest = '';
    if (html !== this.trackerHtml) {
      this.trackerHtml = html;
      this.tracker.innerHTML = html;
    }
    const roadVisible = !memory && !G.dungeon?.inside && !G.happenings?.frozen;
    const event = roadVisible ? list.find((e) => e.kind === 'happening') : undefined;
    const cart = roadVisible ? G.happenings?.caravan : undefined;
    const eventTitle = event?.title ?? (cart ? 'Caravan Under Attack' : '');
    const participants = Array.isArray(cart?.participants) ? cart.participants.length : Number(cart?.participants ?? 0);
    const objective = event?.objectives?.find((o: any) => !o.done);
    const storm = event?.questId === 'hap_sandstorm_front';
    const detail = cart?.guidance ?? objective?.text ?? '';
    const shelter = storm && G.social?.stormGuidance;
    const countdown = event?.timeLeft ?? ((storm || cart?.stage === 'defend') && objective ? objective.need - objective.have : undefined);
    const condition = Number(cart?.condition);
    const wagon = Number.isFinite(condition) ? `<small>Wagon ${Math.round(condition)}%</small><meter aria-label="Wagon condition" min="0" max="100" value="${Math.max(0, Math.min(100, condition))}"></meter>` : '';
    const defending = participants > 0 ? `<small>${participants} defending${this.ui.layout === 'desktop' && Array.isArray(cart?.participants) ? ` · ${cart.participants.slice(0, 2).map((p: { name: string }) => esc(p.name)).join(', ')}` : ''}</small>` : '';
    const eventHtml = eventTitle ? `<strong>${esc(eventTitle)}</strong>${countdown !== undefined ? `<time aria-label="Time remaining">${this.clock(Math.max(0, Math.ceil(countdown)))}</time>` : ''}${detail ? `<div>${esc(detail)}</div>` : ''}${shelter ? `<small>${esc(shelter)}</small>` : ''}${wagon}${defending}` : '';
    if (eventHtml !== this.eventKey) {
      this.eventKey = eventHtml;
      this.eventCard.innerHTML = eventHtml;
      this.eventCard.hidden = !eventHtml;
    }
  }

  private clock(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  }

  private updateMap(dt: number, slow: boolean) {
    const m = G.motor;
    if (!m) return;
    const yaw = G.cam?.yaw ?? m.yaw;
    if (Math.abs(yaw - this.mapYaw) > 0.02) {
      this.mapYaw = yaw;
      this.mapArrow.style.transform = `rotate(${(-yaw * 57.2958).toFixed(1)}deg)`;
      const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const number = ((Math.round(-yaw / (Math.PI / 4)) % 8) + 8) % 8;
      const bearing = labels[number];
      if (this.compass.dataset.bearing !== bearing) {
        this.compass.dataset.bearing = bearing;
        this.compass.innerHTML = [-2, -1, 0, 1, 2].map((i) => `<span${i === 0 ? ' class="current"' : ''}>${labels[(number + i + 8) % 8]}</span>`).join('');
      }
    }
    const aim = this.route?.next ?? this.waypoints[0];
    this.routeHeading.hidden = !aim;
    if (aim) {
      const offset = this.direction(aim);
      this.routeHeading.style.setProperty('--bearing', `${Math.max(-1, Math.min(1, offset / 1.43)) * 47}%`);
    }
    if (slow) {
      const d = G.discovery;
      const section=G.dungeon?.inside&&this.ui.layout==='desktop'?floorAt(m.pos.y):'surface';
      this.cZone.set(section==='surface' ? (d && d.areaName) || biomeNameAt(m.pos.x, m.pos.z) : floorName(section));
      this.cClock.set(`Facing ${bearingName(-Math.sin(yaw), -Math.cos(yaw))}`);
    }
    this.mapT -= dt;
    if (this.mapT > 0) return;
    const zm = this.ui.zoneMap;
    const moved = Math.abs(m.pos.x - this.mapX) + Math.abs(m.pos.z - this.mapZ) > 0.5;
    if (!moved && zm.version === this.mapVer && !slow && !this.combatOn) return;
    this.mapT = 0.12;
    this.mapX = m.pos.x;
    this.mapZ = m.pos.z;
    this.mapVer = zm.version;
    if (this.ui.layout === 'desktop') this.drawMap();
  }

  private drawMap() {
    const c = this.mapCtx, S = this.mapPx, zm = this.ui.zoneMap;
    const px = this.mapX, pz = this.mapZ;
    const dpr = S / (MAP_REM[this.ui.layout] * 10 * this.ui.scale);
    const floor=G.dungeon?.inside ? floorAt(G.motor.pos.y) : 'surface';
    const below=floor!=='surface';
    const range = below ? 28 : this.ui.layout === 'desktop' ? 90 : 62;
    const k = S / (range * 2), R = S / 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = below ? '#192634' : '#b89c66';
    c.fillRect(0, 0, S, S);
    c.setTransform(k, 0, 0, k, R - px * k, R - pz * k);
    if(below)underMap(c,floor,dpr/k);
    else zm.draw(c,true);
    if (this.route?.path.length) {
      c.beginPath();
      c.moveTo(px, pz);
      for (const turn of this.route.path) {
        if(!showsTurn(floor,turn))break;
        c.lineTo(turn.x,turn.z);
      }
      c.strokeStyle = '#eecb88';
      c.lineWidth = 1.4 / k * dpr;
      c.setLineDash([3 / k * dpr, 2 / k * dpr]);
      c.stroke();
      c.setLineDash([]);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const isz = 15 * dpr;
    if(!below)for (const p of zm.visiblePois()) {
      const x = (p.x - px) * k + R, y = (p.z - pz) * k + R;
      if ((x - R) * (x - R) + (y - R) * (y - R) > (R - 4) * (R - 4)) continue;
      drawIcon(c, 'p_' + p.kind, x, y, isz, POI_COLOR[p.kind] ?? '#f0deb4');
    }
    const npcs: any[] = G.npcs?.list ?? [];
    if(!below)for (const n of npcs) {
      if (!n.marker) continue;
      const x = (n.pos.x - px) * k + R, y = (n.pos.z - pz) * k + R;
      if ((x - R) * (x - R) + (y - R) * (y - R) > (R - 4) * (R - 4)) continue;
      const quest = n.marker === 'quest' || n.marker === 'turnin';
      drawIcon(c, quest ? 'p_quest' : n.marker === 'shop' ? 'p_shop' : 'p_npc', x, y, isz, quest ? '#f8cd6a' : '#cfe6ff');
    }
    const actors = G.actors?.list;
    if (actors) {
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (!a.alive || a.faction !== 'hostile') continue;
        if (below && floorAt(a.pos.y)!==floor) continue;
        if (!below && 'tag' in a && typeof a.tag==='string' && a.tag.startsWith('uc_')) continue;
        const x = (a.pos.x - px) * k + R, y = (a.pos.z - pz) * k + R;
        if ((x - R) * (x - R) + (y - R) * (y - R) > (R - 3) * (R - 3)) continue;
        const rr = (a.rank === 'elite' || a.rank === 'boss' ? 3.4 : 2.4) * dpr;
        c.beginPath();
        const rank = a.rank === 'elite' || a.rank === 'boss' ? 'elite' : a.rank;
        if (rank !== 'normal') {
          c.moveTo(x, y - rr - 0.8);
          c.lineTo(x + rr, y);
          c.lineTo(x, y + rr + 0.8);
          c.lineTo(x - rr, y);
          c.closePath();
        } else c.arc(x, y, rr, 0, 6.2832);
        const band = threatBand(a.level - (G.rpg?.level ?? 1));
        c.fillStyle = ({ trivial: '#a6adb7', lower: '#84b2c2', even: '#ebae70', higher: '#f08f73', danger: '#ee645c' })[band];
        c.fill();
        c.lineWidth = dpr;
        c.strokeStyle = '#20160a';
        c.stroke();
      }
    }
    for (const w of this.waypoints) {
      if(below && !(this.route ? showsTurn(floor,this.route.next) : floorAt(w.y)===floor))continue;
      let x = (w.x - px) * k + R, y = (w.z - pz) * k + R;
      const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), lim = R - 7 * dpr;
      const col = w.kind === 'side' ? '#a9cbf6' : w.kind === 'bounty' ? '#ff9a84' : w.kind === 'happening' ? '#b4ea8c' : '#f8cd6a';
      if (d > lim) {
        x = R + (dx / d) * lim;
        y = R + (dy / d) * lim;
        c.save();
        c.translate(x, y);
        c.rotate(Math.atan2(dy, dx) + Math.PI / 2);
        c.beginPath();
        c.moveTo(0, -5.5 * dpr);
        c.lineTo(4.5 * dpr, 4 * dpr);
        c.lineTo(-4.5 * dpr, 4 * dpr);
        c.closePath();
        c.fillStyle = col;
        c.fill();
        c.lineWidth = 1.2 * dpr;
        c.strokeStyle = '#20160a';
        c.stroke();
        c.restore();
      } else {
        drawIcon(c, w.kind === 'main' ? 'p_quest' : 'p_side', x, y, isz * 1.15, col);
      }
    }
  }

  private direction(point: { x: number; z: number }): number {
    const m = G.motor;
    if (!m) return 0;
    const angle = Math.atan2(point.x - m.pos.x, -(point.z - m.pos.z)) + (G.cam?.yaw ?? m.yaw);
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  }

  caption(text: string, point?: { x: number; z: number; source?: number; kind?: string }, cue: CaptionCue = 'ordinary') {
    const range = cue === 'scene' ? Infinity : cue === 'signal' ? 185 : 105;
    if (point && G.motor && Math.hypot(point.x - G.motor.pos.x, point.z - G.motor.pos.z) > range) return;
    if (this.captionT > 1.15 && CAPTION_PRIORITY[this.captionCue] > CAPTION_PRIORITY[cue]) return;
    this.captionCue = cue;
    this.captionSide = undefined;
    this.captions.toggleAttribute('data-grapple', cue === 'grapple');
    this.captions.toggleAttribute('data-scene', cue === 'scene');
    this.captionText = text;
    this.captionPoint = point && { x: point.x, z: point.z, source: point.source, kind: point.kind };
    this.captionT = cue === 'scene' ? 3.4 : 2.4;
  }

  private updateThreat() {
    const visible = this.captionT > 0 && this.ui.settings.subtitles && (!this.cine || this.captionCue === 'scene');
    this.captions.hidden = !visible;
    const point = visible ? this.captionPoint : undefined;
    if (visible) {
      let text = this.captionText;
      if (point && !this.cine) {
        this.captionSide = soundBearing(this.direction(point), this.captionSide);
        text += ' · ' + this.captionSide;
      }
      if (this.captions.textContent !== text) this.captions.textContent = text;
    }
    const threats: { source: number; kind: string; x: number; z: number; label: string; remaining: number }[] = G.threats?.warnings ?? [];
    let current: typeof threats[number] | undefined;
    let side = 0;
    for (const threat of threats) {
      if (point?.source === threat.source && point.kind === threat.kind) continue;
      const angle = this.direction(threat);
      if (Math.abs(angle) < 0.62 || threat.remaining <= 0 || (current && current.remaining < threat.remaining)) continue;
      current = threat;
      side = angle;
    }
    this.warning.hidden = !current || this.cine;
    if (!current) return;
    const bearing = Math.abs(side) > 2.22 ? 'behind' : side < 0 ? 'left' : 'right';
    const key = `${current.source}:${bearing}:${current.label}`;
    if (key !== this.warningKey) {
      this.warningKey = key;
      this.warning.dataset.side = bearing;
      this.warning.textContent = current.label;
    }
  }

  resetTips() {
    this.activeTime = 0;
    this.seenTips.clear();
    try { localStorage.removeItem('signal-dunes.hints'); } catch { /* optional storage */ }
  }

  private updateTips() {
    if (G.journey || !this.ui.settings.hints || this.cine || G.boss?.active || !G.input?.gameplayEnabled) return;
    const r = G.rpg, c = G.combat;
    const starter = r.level <= 2;
    const candidates: [string, boolean][] = [
      ['move', starter && this.activeTime > 0.25],
      ['lock', starter && !!c?.softTarget],
      ['attack', starter && (this.activeTime > 5 || this.combatOn)],
      ['dodge', starter && (this.combatOn || !!G.threats?.warnings?.length)],
      ['drink', r.hp < r.maxHp * 0.76 && r.waterskin.charges > 0],
      ['lash', this.lashReady && !!(c as any)?.grappleCandidate],
    ];
    for (const [id, when] of candidates) if (when && this.lesson(id)) break;
  }

  lesson(id: string): boolean {
    if (!this.ui.settings.hints || this.cine || this.seenTips.has(id)) return false;
    const input = G.input as Input;
    const touch = input.device === 'touch';
    const pad = input.device === 'gamepad';
    const key = (action: Action) => input.controlHint?.(action) ?? ACTION_NAMES[action];
    const lines: Record<string, string> = {
      move: touch || pad ? 'Move with the left stick.' : 'Move with W A S D.',
      attack: touch ? 'Tap Strike. Hold to charge.' : `${key('attack')} strikes. Hold it for a heavy attack.`,
      dodge: touch ? 'Tap Dodge to evade. Hold to sprint.' : `${key('dash')} dodges as the attack comes.`,
      lock: touch ? 'Tap a foe to lock on. Tap again to release.' : `${key('lock')} locks on. Press again to release.`,
      drink: touch ? 'Tap the flask to drink.' : `${key('heal')} drinks from the flask.`,
      lash: touch ? 'Look at the catch marker. Tap Lash.' : `Frame a lip with the lash marker, then release ${key('alt')}.`,
      draw: touch ? 'Tap Swap. Hold Draw, drag to aim, then release.' : `${key('swap')} draws. Hold ${key('attack')}, aim, and release.`,
      holster: touch ? 'Hold Swap to put the weapons away.' : `Hold ${key('swap')} to put the weapons away.`,
    };
    const line = lines[id];
    if (!line) return false;
    this.seenTips.add(id);
    this.pushBanner({ title: line, kind: 'tip' });
    try { localStorage.setItem('signal-dunes.hints', JSON.stringify([...this.seenTips])); } catch { /* optional storage */ }
    return true;
  }

  /** Inspect visible touch controls at the current resolution, including mirrored controls. */
  check() {
    const pads = [...this.ui.hudLayer.querySelectorAll<HTMLElement>('.btn.on')].filter((node) => node.getClientRects().length);
    const bounds = pads.map((node) => ({ name: node.getAttribute('aria-label'), rect: node.getBoundingClientRect() }));
    const minSize = Math.min(...bounds.map(({ rect }) => Math.min(rect.width, rect.height)));
    const overlaps: string[][] = [];
    for (let i = 0; i < bounds.length; i++) for (let j = i + 1; j < bounds.length; j++) {
      const a = bounds[i], b = bounds[j];
      if (a.rect.left < b.rect.right - 1 && a.rect.right > b.rect.left + 1 && a.rect.top < b.rect.bottom - 1 && a.rect.bottom > b.rect.top + 1) {
        overlaps.push([a.name ?? '', b.name ?? '']);
      }
    }
    return { pads: pads.length, minSize: Number.isFinite(minSize) ? minSize : 0, overlaps, layout: this.ui.layout };
  }
}
