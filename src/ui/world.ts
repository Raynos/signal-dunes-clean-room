// World-anchored UI, projected with G.camera after the camera is final: enemy and NPC nameplates,
// pooled damage numbers, quest waypoints (clamped to the screen edge with an arrow) and the whip's
// grapple marker. Pools are fixed; elements move with transforms only.

import * as THREE from 'three';
import { G } from '../core/g';
import type { Actor } from '../entities/actor';
import { icon } from './icons';
import { Cell, Flags, clamp01, el } from './dom';
import type { UI } from './index';
import { raycastWorld } from '../core/physics';
import { threatBand } from './hudPolicy';
import { coversAim, waypointRange } from './guidance';
import type { Combat } from '../combat/combat';
import type { ScreenBox } from './contextPrompt';

interface Plate {
  el: HTMLElement;
  f: Flags;
  bar: HTMLElement;
  name: Cell; lv: Cell; lvF: Flags; ttl: Cell; rank: Cell; fac: Cell; qm: Cell;
  qmEl: HTMLElement;
  /** Actor id, or -(npc index + 1) for NPC rows, 0 when free. */
  key: number;
  actor: Actor | null;
  npc: any;
  hp: number;
  tf: string;
  op: number;
  seen: number;
}

interface Dn { el: HTMLElement; b: HTMLElement; x: number; y: number; z: number; t: number; tf: string }
interface Wp { el: HTMLElement; f: Flags; pin: HTMLElement; dist: Cell; a: Cell; kind: string; tf: string }

const NP_MAX = 10;
const DN_MAX = 22;
const WP_MAX = 4;
const _v = new THREE.Vector3();
const _inv = new THREE.Matrix4();

export class WorldUI {
  private plates: Plate[] = [];
  private byKey = new Map<number, Plate>();
  private dns: Dn[] = [];
  private dnI = 0;
  private wps: Wp[] = [];
  private grap: HTMLElement;
  private grapF: Flags;
  private gripX = -Infinity;
  private gripY = -Infinity;
  private grapTf = '';
  private grappleLabel: Cell;
  private lessonGrip?: { x: number; y: number };
  private lockBracket: HTMLElement;
  private lockTf = '';
  private pickT = 0;
  private frame = 0;
  private sx = 0; private sy = 0; private depth = 0;
  private cands: { a: Actor; d: number }[] = [];
  private usedPlateX = new Float32Array(NP_MAX);
  private usedPlateY = new Float32Array(NP_MAX);
  private usedPlateHalf = new Float32Array(NP_MAX);
  private trackerBoxes: ScreenBox[] = [];

  constructor(private ui: UI) {
    const w = ui.worldLayer;
    for (let i = 0; i < NP_MAX; i++) {
      const e = el('np', `<div class="qm">${icon('p_quest')}</div><div class="fr">${icon('skull')}</div><div class="nameplate-copy"><div class="nn"><span class="nl"></span><span class="nt"></span></div><div class="ttl"></div></div><div class="bar"><i class="ghost"></i><i class="fill"></i></div>`);
      const nl = e.querySelector('.nl') as HTMLElement;
      this.plates.push({
        el: e, f: new Flags(e), bar: e.querySelector('.bar')!, name: new Cell(e.querySelector('.nt')!), lv: new Cell(nl), lvF: new Flags(nl),
        ttl: new Cell(e.querySelector('.ttl')!), rank: new Cell(e, 'data-rank'), fac: new Cell(e, 'data-fac'), qm: new Cell(e, 'data-qm'),
        qmEl: e.querySelector('.qm')!, key: 0, actor: null, npc: null, hp: -1, tf: '', op: -1, seen: 0,
      });
      w.appendChild(e);
    }
    for (let i = 0; i < DN_MAX; i++) {
      const e = el('dn', '<b></b>');
      this.dns.push({ el: e, b: e.firstChild as HTMLElement, x: 0, y: 0, z: 0, t: 0, tf: '' });
      w.appendChild(e);
    }
    for (let i = 0; i < WP_MAX; i++) {
      const e = el('wp', `<div class="ar"></div><div class="pin">${icon('p_quest')}</div><div class="dist"></div>`);
      this.wps.push({ el: e, f: new Flags(e), pin: e.querySelector('.pin')!, dist: new Cell(e.querySelector('.dist')!), a: new Cell(e, '--a'), kind: '', tf: '' });
      w.appendChild(e);
    }
    this.grap = el('w-grap', `${icon('grapple')}<span></span>`);
    this.grapF = new Flags(this.grap);
    this.grappleLabel = new Cell(this.grap.querySelector('span')!);
    this.lockBracket = el('w-lock-bracket', '<i></i><i></i>');
    this.lockBracket.hidden = true;
    w.append(this.grap, this.lockBracket);

    const ev = G.events;
    ev.on('combat:hit', (p) => {
      if (p.target.kind === 'player') return; // the player emits ui:damageNumber for hits taken
      if (p.attacker && p.attacker.kind !== 'player') return;
      if (p.blocked && p.amount <= 0) this.number(p.x, p.y, p.z, 'Blocked', 'block');
      else if (p.amount > 0) this.number(p.x, p.y, p.z, String(Math.round(p.amount)), p.crit ? 'crit' : p.weak ? 'weak' : '');
    });
    ev.on('ui:damageNumber', (p) => {
      if (p.kind === 'dealt') return; // combat:hit already drew it
      const n = Math.round(p.amount);
      this.number(p.x, p.y + (p.kind === 'taken' ? 1.5 : 1.9), p.z, p.kind === 'taken' ? `-${n}` : p.kind === 'xp' ? `+${n} XP` : `+${n}`, p.kind);
    });
  }

  onLayout() {
    this.pickT = 0;
    for (const p of this.plates) p.tf = '';
    for (const w of this.wps) w.tf = '';
  }

  targetAt(x: number, y: number): Actor | null {
    const cam = G.camera, motor = G.motor;
    if (!cam || !motor) return null;
    _inv.copy(cam.matrixWorld).invert();
    let best: Actor | null = null;
    let score = 1;
    for (const a of G.actors.list) {
      if (!a.alive || !a.targetable || a.faction !== 'hostile' || a.kind === 'player') continue;
      if (Math.hypot(a.pos.x - motor.pos.x, a.pos.z - motor.pos.z) > 55) continue;
      a.headPoint(_v);
      const worldX = _v.x, worldY = (_v.y + a.pos.y) * 0.5, worldZ = _v.z;
      if (!this.project(worldX, worldY, worldZ) || this.sx < 0 || this.sx > this.ui.w || this.sy < 0 || this.sy > this.ui.h) continue;
      const centerX = this.sx, centerY = this.sy;
      this.project(worldX, a.pos.y, worldZ);
      const radius = Math.min(64, Math.max(26, Math.abs(this.sy - centerY) * 0.72));
      const height = Math.max(radius, Math.abs(this.sy - centerY) + 12);
      const relative = Math.hypot((x - centerX) / radius, (y - centerY) / height);
      if (relative >= score) continue;
      const dx = worldX - cam.position.x, dy = worldY - cam.position.y, dz = worldZ - cam.position.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 0.5 && raycastWorld(cam.position.x, cam.position.y, cam.position.z, dx / d, dy / d, dz / d, d - 0.25).hit) continue;
      score = relative;
      best = a;
    }
    return best;
  }

  tapTarget(selected: Actor) {
    const combat = G.combat as any;
    if (combat?.lockOn) combat.lockOn(selected === combat.lockTarget ? null : selected);
    else {
      G.input.virtualPress('lock', true);
      G.input.virtualPress('lock', false);
    }
  }

  /** Float a number at a world point. */
  number(x: number, y: number, z: number, text: string, cls: string) {
    const d = this.dns[this.dnI++ % DN_MAX];
    d.x = x;
    d.y = y;
    d.z = z;
    d.t = cls === 'xp' ? 1.4 : cls === 'crit' ? 1.1 : 0.9;
    d.tf = '';
    d.b.textContent = text;
    d.b.style.setProperty('--jx', (Math.random() * 3.2 - 1.6).toFixed(1) + 'rem');
    // display:none -> block restarts the CSS animation; if the slot was still showing, swap next frame.
    if (d.el.classList.contains('on')) {
      d.el.className = 'dn';
      requestAnimationFrame(() => { d.el.className = 'dn on ' + cls; });
    } else {
      d.el.className = 'dn on ' + cls;
    }
  }

  /** Project a world point. Returns false when behind the camera. Writes sx, sy (px) and depth (m). */
  private project(x: number, y: number, z: number): boolean {
    _v.set(x, y, z).applyMatrix4(_inv);
    this.depth = -_v.z;
    const front = _v.z < -0.05;
    _v.applyMatrix4(G.camera.projectionMatrix);
    this.sx = (_v.x * 0.5 + 0.5) * this.ui.w;
    this.sy = (-_v.y * 0.5 + 0.5) * this.ui.h;
    return front;
  }

  update(dt: number) {
    const cam = G.camera;
    if (!cam) return;
    this.frame++;
    cam.updateMatrixWorld();
    _inv.copy(cam.matrixWorld).invert();
    this.updateNumbers(dt);
    if (this.ui.screens.hidesHud) return;
    this.pickT -= dt;
    if (this.pickT <= 0) {
      this.pickT = 0.15;
      this.pickPlates();
      this.trackerBoxes.length = 0;
      if (this.ui.layout !== 'desktop' && this.plates.some(p => p.actor)) {
        for (const node of this.ui.root.querySelectorAll('.w-tracker .q, .w-boss.on, .btn.on, .w-prompt.on')) {
          const box = node.getBoundingClientRect();
          if (box.width && box.height && getComputedStyle(node).visibility === 'visible') this.trackerBoxes.push(box);
        }
      }
    }
    this.updateGrapple();
    this.movePlates();
    this.updateWaypoints();
    this.updateLock();
  }

  // ---- nameplates -----------------------------------------------------------------------------

  private free(p: Plate) {
    this.byKey.delete(p.key);
    p.key = 0;
    p.actor = null;
    p.npc = null;
    p.f.set('on', false);
  }

  private claim(key: number): Plate | null {
    let p = this.byKey.get(key);
    if (p) return p;
    for (const q of this.plates) {
      if (q.key === 0) {
        p = q;
        break;
      }
    }
    if (!p) return null;
    p.key = key;
    p.hp = -1;
    p.tf = '';
    p.op = -1;
    this.byKey.set(key, p);
    return p;
  }

  private pickPlates() {
    const m = G.motor, actors = G.actors?.list as Actor[] | undefined;
    if (!m) return;
    const c = G.combat;
    const stamp = this.frame;
    const lvl = G.rpg?.level ?? 1;
    const bossOn = !!G.boss?.active;
    const pinnedActor = this.ui.hud.targetActorId;
    const touch = this.ui.layout !== 'desktop';
    const cands = this.cands;
    cands.length = 0;
    if (actors) {
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (!a.alive || a.faction !== 'hostile' || !a.targetable || a.kind === 'player') continue;
        if (a.id === pinnedActor || a.rank === 'boss' && bossOn) continue;
        const d = Math.hypot(a.pos.x - m.pos.x, a.pos.z - m.pos.z);
        const hot = a.sinceHit < 8 || a === c?.lockTarget || a === c?.softTarget;
        if (d > (hot ? 55 : a.rank === 'normal' ? 13 : 26)) continue;
        if (touch && a.rank === 'normal' && !hot) continue;
        cands.push({ a, d: a === c?.lockTarget ? -100 : hot ? d * 0.45 : d });
      }
      cands.sort((x, y) => x.d - y.d);
    }
    const n = Math.min(cands.length, touch ? 1 : 4);
    for (let i = 0; i < n; i++) {
      const a = cands[i].a;
      const p = this.claim(a.id);
      if (!p) break;
      p.seen = stamp;
      if (p.actor !== a) {
        p.actor = a;
        p.name.set(a.name);
        p.lv.set(a.level);
        const d = a.level - lvl;
        p.lvF.el.dataset.band = threatBand(d);
        p.rank.set(a.rank === 'boss' ? 'elite' : a.rank);
        p.fac.set('foe');
        p.qm.el.removeAttribute('data-qm');
        p.qm.reset();
        p.ttl.set(a.rank === 'elite' ? 'Elite' : a.rank === 'rare' ? 'Rare' : a.rank === 'boss' ? 'Boss' : '');
      }
    }
    const npcs: any[] | undefined = G.npcs?.list;
    if (npcs && !(touch && (G.combat?.inCombat || G.boss?.active))) {
      let shown = 0;
      for (let i = 0; i < npcs.length; i++) {
        const v = npcs[i];
        const d = Math.hypot(v.pos.x - m.pos.x, v.pos.z - m.pos.z);
        if (d > (v.marker && v.marker !== 'talk' ? 18 : 8)) continue;
        const p = this.claim(-(i + 1));
        if (!p) break;
        p.seen = stamp;
        p.npc = v;
        p.name.set(v.name);
        p.ttl.set(v.title ?? '');
        p.f.set('with-role', d <= (p.el.classList.contains('with-role') ? 6.6 : 6));
        p.rank.set('normal');
        p.fac.set('npc');
        const mk: string | null = v.marker && v.marker !== 'talk' ? v.marker : null;
        if (mk) {
          p.qm.set(mk === 'turnin' ? 'turnin' : mk === 'progress' ? 'progress' : 'available');
          const want = mk === 'shop' ? 'coin' : mk === 'turnin' ? 'check' : 'p_quest';
          if (p.qmEl.dataset.ic !== want) {
            p.qmEl.dataset.ic = want;
            p.qmEl.innerHTML = icon(want);
          }
        } else {
          p.qm.el.removeAttribute('data-qm');
          p.qm.reset();
        }
        if (++shown >= (touch ? 2 : 4)) break;
      }
    }
    for (const p of this.plates) if (p.key !== 0 && p.seen !== stamp) this.free(p);
  }

  private movePlates() {
    const W = this.ui.w, H = this.ui.h;
    let used = 0;
    for (const p of this.plates) {
      if (p.key === 0) continue;
      let ok: boolean;
      const a = p.actor;
      if (a) {
        if (!a.alive) {
          this.free(p);
          continue;
        }
        a.headPoint(_v);
        ok = this.project(_v.x, _v.y, _v.z);
        const f = Math.round(clamp01(a.hp / Math.max(1, a.maxHp)) * 100) / 100;
        if (f !== p.hp) {
          p.hp = f;
          p.bar.style.setProperty('--v', String(f));
          p.bar.style.setProperty('--g', String(f));
        }
      } else {
        const v = p.npc;
        ok = this.project(v.pos.x, v.pos.y + 2.25, v.pos.z);
      }
      const half = p.npc ? Math.min(W * .21, 78) : 46.5;
      const edge = p.npc ? half : 28;
      let vis = ok && this.sx > edge && this.sx < W - edge && this.sy > (p.npc ? 55 : 45) && this.sy < H - 50;
      const s = Math.max(p.npc ? .84 : .62, Math.min(1, 9 / Math.max(1, this.depth)));
      if (vis && a && this.trackerBoxes.length) {
        // Fixed status and touch targets have priority over a projected plate.
        const rem = 10 * this.ui.scale;
        const margin = p.el.classList.contains('on') ? 2 : 6;
        const side = 6.5 * rem * s + margin;
        const top = this.sy - 5.6 * rem - margin;
        vis = !this.trackerBoxes.some(box =>
          this.sx + side > box.left && this.sx - side < box.right && this.sy + margin > box.top && top < box.bottom);
      }
      const grip = this.lessonGrip;
      if (p.npc && grip && Math.abs(this.sx - grip.x) < half + 22 && Math.abs(this.sy - grip.y) < 42) vis = false;
      if (vis) {
        for (let i = 0; i < used; i++) {
          const crowded = Math.abs(this.sx - this.usedPlateX[i]) < half + this.usedPlateHalf[i] &&
            Math.abs(this.sy - this.usedPlateY[i]) < (half > 46.5 || this.usedPlateHalf[i] > 46.5 ? 51 : 33);
          if (crowded) { vis = false; break; }
        }
      }
      p.f.set('on', vis);
      if (!vis) continue;
      this.usedPlateX[used] = this.sx;
      this.usedPlateHalf[used] = half;
      this.usedPlateY[used++] = this.sy;
      const anchor = p.npc ? 'translate(-50%,-100%)' : 'translateY(-100%)';
      const tf = `translate3d(${this.sx.toFixed(1)}px,${this.sy.toFixed(1)}px,0) ${anchor} scale(${s.toFixed(2)})`;
      if (tf !== p.tf) {
        p.tf = tf;
        p.el.style.transform = tf;
      }
      const op = this.depth > 34 ? 0.55 : this.depth > 22 ? 0.8 : 1;
      if (op !== p.op) {
        p.op = op;
        p.el.style.opacity = String(op);
      }
    }
  }

  // ---- damage numbers -------------------------------------------------------------------------

  private updateNumbers(dt: number) {
    for (const d of this.dns) {
      if (d.t <= 0) continue;
      d.t -= dt;
      if (d.t <= 0) {
        d.el.className = 'dn';
        continue;
      }
      if (!this.project(d.x, d.y, d.z)) {
        if (d.tf !== 'x') {
          d.tf = 'x';
          d.el.style.transform = 'translate3d(-999px,-999px,0)';
        }
        continue;
      }
      const tf = `translate3d(${this.sx.toFixed(1)}px,${this.sy.toFixed(1)}px,0)`;
      if (tf !== d.tf) {
        d.tf = tf;
        d.el.style.transform = tf;
      }
    }
  }

  // ---- quest waypoints ------------------------------------------------------------------------

  private updateWaypoints() {
    const ways = this.ui.root.dataset.combat === '1' ? [] : this.ui.hud.waypoints;
    const m = G.motor;
    const W = this.ui.w, H = this.ui.h, rem = 10 * this.ui.scale;
    const portrait = this.ui.layout === 'portrait';
    // Keep clear of the vitals/minimap on top and the controls at the bottom.
    // ...and of the boss bar while one is up: a pin over the boss's name reads as part of it.
    const boss = this.ui.root.dataset.boss === '1';
    const mx = 3.4 * rem, top = (boss ? (portrait ? 30 : 15) : portrait ? 16 : 8) * rem, bot = H - (portrait ? 43 : this.ui.layout === 'desktop' ? 16 : 9) * rem;
    for (let i = 0; i < WP_MAX; i++) {
      const w = this.wps[i], q = ways[i];
      if (!q || !m || (i === 0 && this.lessonGrip && q.questId === 'main_02_lastwater')) {
        w.f.set('on', false);
        continue;
      }
      const y = q.y ?? (G.terrain?.heightAt?.(q.x, q.z) ?? m.pos.y);
      const dist = waypointRange(m.pos, { x: q.x, y, z: q.z });
      const route = i === 0 ? this.ui.hud.route : undefined;
      const turning = route && waypointRange(route.next, route.final) > 1.5;
      if (dist < (turning ? 1.5 : 5)) {
        w.f.set('on', false);
        continue;
      }
      const front = this.project(q.x, y + 2.6, q.z);
      let x = this.sx, sy = this.sy;
      const inside = front && x > mx && x < W - mx && sy > top && sy < bot;
      if (!inside) {
        // Direction from the screen centre; behind the camera the projection is mirrored.
        let dx = x - W / 2, dy = sy - H / 2;
        if (!front) {
          dx = -dx;
          dy = Math.abs(dy) + H;
        }
        const cy = (top + bot) / 2, hx = W / 2 - mx, hy = (bot - top) / 2;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        const k = Math.min(Math.abs(dx) > 1e-4 ? hx / Math.abs(dx) : 1e9, Math.abs(dy) > 1e-4 ? hy / Math.abs(dy) : 1e9);
        x = W / 2 + dx * k;
        sy = cy + dy * k;
        w.a.set(Math.atan2(dx, -dy).toFixed(2) + 'rad');
      }
      if (G.combat?.stance === 'ranged' && coversAim(x - W / 2, sy - H / 2, rem)) {
        w.f.set('on', false);
        continue;
      }
      w.f.set('on', true);
      w.f.set('edge', !inside);
      if (q.kind !== w.kind) {
        w.kind = q.kind;
        w.f.set('side', q.kind === 'side');
        w.f.set('bounty', q.kind === 'bounty');
        w.f.set('happening', q.kind === 'happening');
      }
      w.dist.set(dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m');
      const tf = `translate3d(${x.toFixed(1)}px,${sy.toFixed(1)}px,0)`;
      if (tf !== w.tf) {
        w.tf = tf;
        w.el.style.transform = tf;
      }
    }
  }

  private updateGrapple() {
    this.lessonGrip = undefined;
    const c = G.combat as any;
    const g: THREE.Vector3 | null = c?.grappleCandidate ?? null;
    const hint = String(c?.lashHint ?? '');
    const standard = /^(crack|guarded)$/i.test(hint);
    const ok = !!g && (!standard || !!c?.aimingLash) && this.project(g.x, g.y, g.z) && this.sx > 25 && this.sy > 50 && this.sx < this.ui.w - 25 && this.sy < this.ui.h - 65;
    this.gripX = ok ? this.sx : -Infinity;
    this.gripY = ok ? this.sy : -Infinity;
    this.grapF.set('on', ok);
    if (!ok) return;
    const choice = (G.combat as Combat | undefined)?.lash.choice;
    const firstLoad = choice?.anchor?.id === 'nettle_load';
    // Keep the centre of a locked creature clear. The lock already
    // identifies it, but a separate joint still needs its exact point.
    this.grapF.set('on-lock', !!choice?.actor && choice.actor === c.lockTarget && !c.aimingLash);
    this.grap.toggleAttribute('data-first-load', firstLoad);
    this.grap.toggleAttribute('data-throat',!!choice?.anchor?.id.startsWith('throat_'));
    if (firstLoad && this.ui.root.hasAttribute('data-lash-lesson')) this.lessonGrip = { x:this.sx, y:this.sy };
    this.grappleLabel.set(hint);
    const tf = `translate3d(${this.sx.toFixed(1)}px,${this.sy.toFixed(1)}px,0)`;
    if (tf !== this.grapTf) {
      this.grapTf = tf;
      this.grap.style.transform = tf;
    }
  }

  private updateLock() {
    const actor = G.combat?.lockTarget as Actor | null;
    if (!actor?.alive) { this.lockBracket.hidden = true; return; }
    actor.headPoint(_v);
    const visible = this.project(_v.x, (_v.y + actor.pos.y) * 0.5, _v.z) && this.sx > 24 && this.sy > 48 && this.sx < this.ui.w - 24 && this.sy < this.ui.h - 48;
    const joint = Math.abs(this.sx - this.gripX) < 39 && Math.abs(this.sy - this.gripY) < 40;
    this.lockBracket.hidden = !visible || (joint && !this.grap.classList.contains('on-lock'));
    if (!visible) return;
    const transform = `translate3d(${this.sx.toFixed(1)}px,${this.sy.toFixed(1)}px,0)`;
    if (transform !== this.lockTf) {
      this.lockTf = transform;
      this.lockBracket.style.transform = transform;
    }
  }
}
