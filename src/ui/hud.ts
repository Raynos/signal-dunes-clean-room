// The in-game HUD: touch controls, the action cluster / desktop hotbar, vitals, target and boss
// frames, quest tracker, minimap, prompt, reticle, toasts, banners, loot feed and screen effects.
// Everything is built once; per frame only values that changed are written (see dom.ts Cell/Flags).

import { G } from '../core/g';
import type { Action } from '../core/contracts';
import { haptic } from '../core/input';
import { ITEMS, RARITY_COLOR, type Rarity } from '../rpg/items';
import { SIGNAL_BURST } from '../rpg/moves';
import { bearingName, biomeNameAt } from '../world/zone';
import { ICONS, icon, iconKey } from './icons';
import { POI_COLOR, drawIcon } from './zoneMap';
import { Cell, Flags, clamp01, el, esc, replay } from './dom';
import type { UI } from './index';

interface Btn {
  el: HTMLElement;
  svg: SVGElement;
  action: Action | null;
  f: Flags;
  icon: string;
  cd: Cell;
  cdn: Cell;
  tag: Cell;
  wasCooling: boolean;
}

interface BannerMsg { title: string; sub?: string; kind?: string }
interface Way { x: number; y?: number; z: number; label: string; kind: string; questId: string }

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
  private tgt!: HTMLElement; private tgtF!: Flags; private tgtBar!: HTMLElement;
  private cTn!: Cell; private cTlv!: Cell; private tlvF!: Flags; private cTsub!: Cell; private cTrank!: Cell;
  private tgtId = -1; private tgtHp = -1;
  private boss!: HTMLElement; private bossF!: Flags; private bossBar!: HTMLElement; private bossCores!: HTMLElement;
  private cBn!: Cell; private cBt!: Cell; private cBph!: Cell; private bossHp = -1; private coreKey = '';

  // tracker / map
  private tracker!: HTMLElement; private trackerHtml = ''; private trackerDirty = true; private trackerT = 0; private flashQuest = '';
  private mapCanvas!: HTMLCanvasElement; private mapCtx!: CanvasRenderingContext2D; private mapPx = 0;
  private mapArrow!: HTMLElement; private cZone!: Cell; private cClock!: Cell;
  private mapT = 0; private mapX = 1e9; private mapZ = 1e9; private mapVer = -1; private mapYaw = 99; private slowT = 0;
  waypoints: Way[] = [];

  // prompt / reticle / ammo
  private prompt!: HTMLElement; private promptF!: Flags; private cPrompt!: Cell;
  private cross!: HTMLElement; private crossF!: Flags; private hm!: HTMLElement;
  private cSp!: Cell; private cChg!: Cell; private cRl!: Cell; private cBtnChg!: Cell;
  private ammo!: HTMLElement; private ammoF!: Flags; private cAmmo!: Cell; private cMag!: Cell; private cAmmoNote!: Cell; private ammoLowF!: Flags;
  private rlTotal = 0; private magMax = 0;

  // feeds
  private toasts!: HTMLElement; private loot!: HTMLElement; private log!: HTMLElement; private lastToast = ''; private lastToastT = 0;
  private goldRow: HTMLElement | null = null; private goldSum = 0; private goldT = 0;
  private banner!: HTMLElement; private bannerQ: BannerMsg[] = []; private bannerT = 0;
  private cBk!: Cell; private cBh!: Cell; private cBs!: Cell;

  // fx
  private vig!: HTMLElement; private vigF!: Flags; private cVig!: Cell; private hurt!: HTMLElement; private healFx!: HTMLElement;
  private hds: HTMLElement[] = []; private hdI = 0; private wasHealing = false;

  private stance = ''; private wDirty = true; private skillIds: (string | null)[] = [null, null, SIGNAL_BURST.id];
  private menuBag!: Flags; private cine = false; private combatOn = false; private mountOn = false;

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
  }

  // ============================================================================== build

  private buildTouch() {
    const t = this.ui.touchLayer;
    const look = el('z-look');
    look.dataset.touch = 'look';
    const move = (this.zMove = el('z-move', '<div class="stick"><div class="ring"></div><div class="knob"></div></div>'));
    move.dataset.touch = 'move';
    t.append(look, move);
  }

  private mkBtn(cls: string, action: Action | null, ic: string, key: string): Btn {
    const e = el(`btn b-${cls}`, `<div class="face"></div>${cls === 'attack' ? '<div class="chg"></div>' : ''}${icon(ic)}<div class="cd"></div><div class="cdn"></div><span class="tag"></span><span class="key">${key}</span>`);
    if (action) e.dataset.action = action;
    const b: Btn = {
      el: e, svg: e.querySelector('svg')!, action, f: new Flags(e), icon: ic,
      cd: new Cell(e, '--cd'), cdn: new Cell(e.querySelector('.cdn')!), tag: new Cell(e.querySelector('.tag')!), wasCooling: false,
    };
    this.btn[cls] = b;
    this.btnList.push(b);
    this.ui.hudLayer.appendChild(e);
    return b;
  }

  private buildButtons() {
    this.mkBtn('attack', 'attack', 'slash', 'LMB');
    this.mkBtn('alt', 'alt', 'w_whip', 'RMB');
    this.mkBtn('skill1', 'skill1', 's_whirl', 'Q');
    this.mkBtn('skill2', 'skill2', 's_dash', 'E');
    this.mkBtn('skill3', 'skill3', 's_burst', 'R');
    this.mkBtn('dodge', 'dash', 'dodge', 'Shift');
    this.mkBtn('jump', 'jump', 'jump', 'Space');
    this.mkBtn('swap', 'swap', 'swap', 'Tab');
    this.mkBtn('heal', 'heal', 'heal', 'H');
    this.mkBtn('lock', 'lock', 'lock', 'T');
    const mount = this.mkBtn('mount', null, 'mount', 'Hold F');
    const fire2 = this.mkBtn('fire2', 'attack', 'fire', '');
    fire2.el.setAttribute('data-look', '');
    for (const k of ['attack', 'alt', 'skill1', 'skill2', 'skill3', 'dodge', 'jump', 'swap', 'heal', 'lock']) this.btn[k].f.set('on', true);
    this.cBtnChg = new Cell(this.btn.attack.el, '--chg');
    mount.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      mount.el.classList.add('down');
      setTimeout(() => mount.el.classList.remove('down'), 160);
      const ok = G.camels?.callMount?.();
      if (ok === false) this.toast('No mount answers the whistle.', 'warn');
      haptic('light');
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
    const t = (this.tgt = el('w-target', `<div class="tname"><span class="lk">${icon('lock')}</span><span class="tlv">1</span><span class="tn"></span></div><div class="sub"></div><div class="bar"><i class="ghost"></i><i class="fill"></i></div><div class="cast"><i></i></div>`));
    t.dataset.action = 'lock';
    this.tgtF = new Flags(t);
    this.tgtBar = t.querySelector('.bar')!;
    this.cTn = new Cell(t.querySelector('.tn')!);
    this.cTlv = new Cell(t.querySelector('.tlv')!);
    this.tlvF = new Flags(t.querySelector('.tlv')!);
    this.cTsub = new Cell(t.querySelector('.sub')!);
    this.cTrank = new Cell(t, 'data-rank');

    const b = (this.boss = el('w-boss', '<div class="bn"></div><div class="btl"></div><div class="frame"><div class="bar"><i class="ghost"></i><i class="fill"></i><div class="ticks"><i></i><i></i><i></i><i></i></div></div></div><div class="cores"></div><div class="ph"></div>'));
    this.bossF = new Flags(b);
    this.bossBar = b.querySelector('.bar')!;
    this.bossCores = b.querySelector('.cores')!;
    this.cBn = new Cell(b.querySelector('.bn')!);
    this.cBt = new Cell(b.querySelector('.btl')!);
    this.cBph = new Cell(b.querySelector('.ph')!);

    this.tracker = el('w-tracker');

    const p = (this.prompt = el('w-prompt', `<div class="pic">${icon('interact')}</div><div class="pkey">F</div><div class="pt"></div>`));
    p.dataset.action = 'interact';
    this.promptF = new Flags(p);
    this.cPrompt = new Cell(p.querySelector('.pt')!);

    const menu = el('w-menu');
    const mk = (action: Action, ic: string, key: string) => {
      const m = el('mb', `${icon(ic)}<i class="dot"></i><span class="key">${key}</span>`);
      m.dataset.action = action;
      menu.appendChild(m);
      return m;
    };
    mk('pause', 'menu', 'Esc');
    this.menuBag = new Flags(mk('inventory', 'bag', 'I'));
    mk('quests', 'journal', 'J');
    mk('map', 'map', 'M');
    h.append(t, b, this.tracker, p, menu);
  }

  private buildMap() {
    const m = el('w-map', '<div class="disc"><canvas></canvas><div class="cone"><svg viewBox="-50 -50 100 100" width="100%" height="100%"><path d="M0 0L-24 -40A47 47 0 0 1 24 -40Z" fill="rgba(255,247,223,0.3)"/><path d="M0 -10L6.5 7 0 3.4-6.5 7Z" fill="#fff7df" stroke="#20160a" stroke-width="1.6" stroke-linejoin="round"/></svg></div><div class="rim"></div><div class="n"><b>N</b></div></div><div class="zone"></div><div class="clock"></div>');
    m.dataset.action = 'map';
    this.mapCanvas = m.querySelector('canvas')!;
    this.mapCtx = this.mapCanvas.getContext('2d')!;
    this.mapArrow = m.querySelector('.cone svg') as unknown as HTMLElement;
    this.mapArrow.style.willChange = 'transform';
    this.cZone = new Cell(m.querySelector('.zone')!);
    this.cClock = new Cell(m.querySelector('.clock')!);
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
    this.loot = el('w-loot');
    this.log = el('w-log');
    const b = (this.banner = el('w-banner', '<div class="bk"></div><div class="bh"></div><div class="br"></div><div class="bs"></div>'));
    this.cBk = new Cell(b.querySelector('.bk')!);
    this.cBh = new Cell(b.querySelector('.bh')!);
    this.cBs = new Cell(b.querySelector('.bs')!);
    h.append(this.loot, this.log, b);
    this.ui.topLayer.appendChild(this.toasts);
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
    ev.on('ui:prompt', (p) => {
      if (p.text) this.cPrompt.set(p.text);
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
        if (p.amount > 0) this.hurtFrom(p.attacker ? p.attacker.pos : null);
        return;
      }
      if (!mine) return;
      if (this.stance === 'ranged') {
        this.hm.className = 'hm' + (p.killed ? ' kill' : p.crit ? ' crit' : '');
        replay(this.hm, 'go');
      }
      if (p.killed || p.crit) haptic(p.killed ? 'medium' : 'light');
    });
    ev.on('player:respawn', () => {
      this.hp = -1;
    });
  }

  // ============================================================================== feeds

  toast(text: string, kind: string = 'info') {
    const now = performance.now();
    if (text === this.lastToast && now - this.lastToastT < 1200) return;
    this.lastToast = text;
    this.lastToastT = now;
    const t = el(`toast ${kind}`);
    t.textContent = text;
    while (this.toasts.childElementCount >= 3) this.toasts.firstElementChild!.remove();
    this.toasts.appendChild(t);
    if (kind === 'quest' || kind === 'warn') this.logLine(kind === 'quest' ? 'lq' : 'lw', text);
  }

  private logLine(cls: string, text: string, rc = '') {
    const d = el(cls);
    const t = new Date();
    d.innerHTML = `<em>${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}</em>${rc ? `<b style="--rc:${rc}">${esc(text)}</b>` : esc(text)}`;
    while (this.log.childElementCount >= 8) this.log.firstElementChild!.remove();
    this.log.appendChild(d);
  }

  private lootRow(itemId: string, name: string, count: number, rarity: string) {
    const rc = RARITY_COLOR[rarity as Rarity] ?? '#d8d0c0';
    const row = el('loot', `<div class="li">${icon(ITEMS[itemId]?.icon ?? itemId)}</div><span class="ln">${esc(name)}</span>${count > 1 ? `<span class="lc">x${count}</span>` : ''}`);
    row.style.setProperty('--rc', rc);
    while (this.loot.childElementCount >= 5) this.loot.lastElementChild!.remove();
    this.loot.prepend(row);
    this.logLine('ll', count > 1 ? `${name} x${count}` : name, rc);
  }

  private goldGain(n: number) {
    const now = performance.now();
    if (this.goldRow && this.goldRow.isConnected && now - this.goldT < 2000) {
      this.goldSum += n;
      this.goldRow.querySelector('.lc')!.textContent = `+${this.goldSum}`;
      return;
    }
    this.goldSum = n;
    this.goldT = now;
    const row = (this.goldRow = el('loot', `<div class="li">${icon('coin')}</div><span class="ln">Marks</span><span class="lc">+${n}</span>`));
    row.style.setProperty('--rc', '#f8cd6a');
    while (this.loot.childElementCount >= 5) this.loot.lastElementChild!.remove();
    this.loot.prepend(row);
  }

  pushBanner(m: BannerMsg) {
    if (this.bannerQ.length > 3) this.bannerQ.shift();
    this.bannerQ.push(m);
  }

  private stepBanner(dt: number) {
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      // the last half second is the fade: toasts may have their place back
      this.rootF.set('has-banner', this.bannerT > 0.5);
      return;
    }
    // a scripted shot owns the screen: place names wait until it is over
    if (this.cine && this.bannerQ.length && !['quest', 'boss'].includes(this.bannerQ[0].kind ?? 'area')) return;
    const m = this.bannerQ.shift();
    if (!m) return;
    const kind = m.kind ?? 'area';
    this.banner.dataset.kind = kind;
    this.cBk.set(KICKER[kind] ?? '');
    this.cBh.set(m.title);
    this.cBs.set(m.sub ?? '');
    replay(this.banner, 'go');
    this.rootF.set('has-banner', true);
    this.bannerT = this.bannerQ.length ? 3.2 : 4.3;
  }

  private hurtFrom(pos: { x: number; z: number } | null) {
    replay(this.hurt, 'go');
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
  }

  // ============================================================================== frame

  update(dt: number) {
    const ui = this.ui;
    const r = G.rpg, c = G.combat, inp = G.input;
    this.stepBanner(dt);
    const cine = G.cam?.mode === 'cinematic' || !!(G.cam as any)?.cine?.active;
    if (cine !== this.cine) {
      this.cine = cine;
      this.root.dataset.cine = cine ? '1' : '0';
    }
    if (!r || ui.screens.hidesHud) return;

    const stance: string = c?.stance ?? 'none';
    if (stance !== this.stance) {
      this.stance = stance;
      this.root.dataset.stance = stance;
      this.wDirty = true;
    }
    const combatOn = !!(c?.inCombat || c?.lockTarget);
    if (combatOn !== this.combatOn) {
      this.combatOn = combatOn;
      this.root.dataset.combat = combatOn ? '1' : '0';
    }
    this.slowT -= dt;
    const slow = this.slowT <= 0;
    if (slow) this.slowT = 0.5;
    if (slow || this.wDirty) this.refreshWeapons(slow);

    this.updateButtons(dt);
    this.updateVitals(dt, slow);
    this.updateTarget();
    this.updateBoss();
    this.updateReticle();
    this.updateTracker(dt);
    this.updateMap(dt, slow);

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
    const skills: { id: string }[] = r.skillsFor?.(ranged ? 'ranged' : 'melee') ?? [];
    for (let i = 0; i < 2; i++) {
      const s = skills[i], b = B['skill' + (i + 1)];
      this.skillIds[i] = s ? s.id : null;
      this.setIcon(b, s ? s.id : 'padlock');
      b.f.set('off-state', !s);
    }
    const ult = !!r.ultimateUnlocked;
    this.setIcon(B.skill3, ult ? 's_burst' : 'padlock');
    B.skill3.f.set('off-state', !ult);
    this.setIcon(B.swap, ranged ? melee?.icon ?? 'swap' : bow?.icon ?? 'swap');
    B.swap.f.set('off-state', !ranged && !bow);
    B.fire2.f.set('on', ranged);
    this.magMax = bow?.magSize ?? 0;
    if (slow) {
      const cam = G.camels;
      const mountOn = !!cam?.unlocked && !cam?.riding;
      if (mountOn !== this.mountOn) {
        this.mountOn = mountOn;
        B.mount.f.set('on', mountOn);
      }
      this.menuBag.set('new', (r.inventory?.newCount ?? 0) > 0);
    }
  }

  private updateButtons(_dt: number) {
    const r = G.rpg, c = G.combat, inp = G.input, B = this.btn;
    for (let i = 0; i < 3; i++) {
      const id = this.skillIds[i], b = B['skill' + (i + 1)];
      const frac = id ? r.cooldownFrac(id) : 0;
      const cooling = frac > 0.001;
      if (cooling) {
        b.cd.set(Math.round(frac * 100) / 100);
        const left = r.cooldownLeft(id);
        b.cdn.set(left >= 10 ? Math.ceil(left) : left.toFixed(1));
      } else if (b.wasCooling) {
        replay(b.el, 'ready-flash');
      }
      b.f.set('cooling', cooling);
      b.wasCooling = cooling;
      if (i === 2) b.f.set('ready', !cooling && !!r.ultimateUnlocked);
    }
    this.cBtnChg.set(Math.round(clamp01(c?.charge ?? 0) * 50) / 50);
    const ws = r.waterskin;
    B.heal.tag.set(ws.charges);
    B.heal.f.set('has-tag', true);
    B.heal.f.set('off-state', ws.charges <= 0);
    B.alt.f.set('act', this.stance === 'ranged' && (c?.ads ?? 0) > 0.5);
    B.lock.f.set('act', !!c?.lockTarget);
    if (this.ui.layout === 'desktop' && inp) {
      for (const b of this.btnList) if (b.action) b.f.set('down', inp.held(b.action));
    }
  }

  private updateVitals(dt: number, slow: boolean) {
    const r = G.rpg;
    const hp = Math.max(0, Math.round(r.hp)), max = Math.max(1, Math.round(r.maxHp));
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
      if (healing) replay(this.healFx, 'go');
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
        const html = buffs.map((b) => `<div class="buff">${icon(ITEMS[b.id]?.icon ?? 'star')}<u></u></div>`).join('');
        for (const e of this.buffEls) e.innerHTML = html;
      }
      for (const e of this.buffEls) {
        for (let i = 0; i < buffs.length; i++) {
          const n = e.children[i] as HTMLElement | undefined;
          if (n) n.style.setProperty('--v', clamp01(buffs[i].remaining / Math.max(0.01, buffs[i].duration)).toFixed(2));
        }
      }
    }
  }

  private updateTarget() {
    const c = G.combat;
    let t = c ? c.lockTarget ?? (c.inCombat || this.stance === 'ranged' ? c.softTarget : null) : null;
    if (t && (!t.alive || (t.rank === 'boss' && G.boss?.active))) t = null;
    this.tgtF.set('on', !!t);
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
      this.tlvF.set('hard', d >= 3);
      this.tlvF.set('easy', d <= -3);
      this.cTrank.set(t.rank);
      this.cTsub.set(t.rank === 'elite' ? 'Elite' : t.rank === 'rare' ? 'Rare' : '');
    }
    this.tgtF.set('locked', c!.lockTarget === t);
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
    const cores: { id: string; broken: boolean }[] = b.cores ?? [];
    let key = '';
    for (const k of cores) key += k.broken ? 'x' : 'o';
    if (key !== this.coreKey) {
      this.coreKey = key;
      this.bossCores.innerHTML = cores.map((k) => (k.broken ? '<i class="x"></i>' : '<i></i>')).join('');
    }
    const ph = typeof b.phase === 'number' ? b.phase : 0;
    this.cBph.set(b.phaseName ? String(b.phaseName) : ph > 0 ? `Phase ${ROMAN[ph] ?? ph}` : '');
  }

  private updateReticle() {
    const c = G.combat as any;
    if (this.stance !== 'ranged' || !c) {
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
    this.crossF.set('full', chg >= 0.99);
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

  private updateTracker(dt: number) {
    this.trackerT -= dt;
    if (!this.trackerDirty && this.trackerT > 0) return;
    this.trackerDirty = false;
    this.trackerT = 1;
    const q = G.quests;
    const list: any[] = q?.getTracker?.() ?? [];
    try {
      this.waypoints = q?.getWaypoints?.() ?? [];
    } catch {
      this.waypoints = [];
    }
    let html = '';
    for (let i = 0; i < list.length && i < 3; i++) {
      const e = list[i];
      let objs = '';
      for (const o of e.objectives) {
        objs += `<li class="${o.done ? 'done' : ''}${o.optional ? ' opt' : ''}">${esc(o.text)}${o.need > 1 ? `<b>${Math.min(o.have, o.need)}/${o.need}</b>` : ''}</li>`;
      }
      const tm = e.timeLeft !== undefined ? `<div class="tm">${Math.floor(e.timeLeft / 60)}:${String(Math.floor(e.timeLeft % 60)).padStart(2, '0')}</div>` : '';
      html += `<div class="q ${e.kind}${e.questId === this.flashQuest ? ' flash' : ''}"><div class="qt">${esc(e.title)}</div>${e.stepTitle && e.stepTitle !== e.title ? `<div class="qs">${esc(e.stepTitle)}</div>` : ''}<ul>${objs}</ul>${tm}</div>`;
    }
    this.flashQuest = '';
    if (html !== this.trackerHtml) {
      this.trackerHtml = html;
      this.tracker.innerHTML = html;
    }
  }

  private updateMap(dt: number, slow: boolean) {
    const m = G.motor;
    if (!m) return;
    const yaw = G.cam?.yaw ?? m.yaw;
    if (Math.abs(yaw - this.mapYaw) > 0.02) {
      this.mapYaw = yaw;
      this.mapArrow.style.transform = `rotate(${(-yaw * 57.2958).toFixed(1)}deg)`;
    }
    if (slow) {
      const d = G.discovery;
      this.cZone.set((d && d.areaName) || biomeNameAt(m.pos.x, m.pos.z));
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
    this.drawMap();
  }

  private drawMap() {
    const c = this.mapCtx, S = this.mapPx, zm = this.ui.zoneMap;
    const px = this.mapX, pz = this.mapZ;
    const dpr = S / (MAP_REM[this.ui.layout] * 10 * this.ui.scale);
    const range = this.ui.layout === 'desktop' ? 90 : 62;
    const k = S / (range * 2), R = S / 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#b89c66';
    c.fillRect(0, 0, S, S);
    c.setTransform(k, 0, 0, k, R - px * k, R - pz * k);
    zm.draw(c, true);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const isz = 15 * dpr;
    for (const p of zm.visiblePois()) {
      const x = (p.x - px) * k + R, y = (p.z - pz) * k + R;
      if ((x - R) * (x - R) + (y - R) * (y - R) > (R - 4) * (R - 4)) continue;
      drawIcon(c, 'p_' + p.kind, x, y, isz, POI_COLOR[p.kind] ?? '#f0deb4');
    }
    const npcs: any[] = G.npcs?.list ?? [];
    for (const n of npcs) {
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
        const x = (a.pos.x - px) * k + R, y = (a.pos.z - pz) * k + R;
        if ((x - R) * (x - R) + (y - R) * (y - R) > (R - 3) * (R - 3)) continue;
        const rr = (a.rank === 'elite' || a.rank === 'boss' ? 3.4 : 2.4) * dpr;
        c.beginPath();
        c.arc(x, y, rr, 0, 6.2832);
        c.fillStyle = a.rank === 'rare' ? '#f8cd6a' : '#e2452c';
        c.fill();
        c.lineWidth = dpr;
        c.strokeStyle = '#20160a';
        c.stroke();
      }
    }
    for (const w of this.waypoints) {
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
}
