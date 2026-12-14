// The cast as Actors (`G.npcs`): one friendly, untargetable body per NPC from world/cast.ts,
// standing where the story says (NPC_MOVES), idling, turning to face a player who comes close,
// talking through G.dialog, and serving HUD quest markers.
import { WRECK_WATER_CART } from '../world/wreckOpening';

import * as THREE from 'three';
import { G } from '../core/g';
import { NPCS, type NpcDef } from '../world/cast';
import { POI, SLEEPER } from '../world/zone';
import type { CreatureAction, CreatureVisual } from '../core/contracts';
import { Actor, type HitInfo, type HitResult } from '../entities/actor';
import { NPC_MOVES } from '../quests/runtime';
import { angleDelta, clamp, dampAngle } from '../core/math';
import type { Interactables } from './interact';
import { Footpath, type JobPose } from './walkers';
import type { DialogView } from '../quests/dialogue';

export type NpcMarker = 'quest' | 'turnin' | 'shop' | 'talk' | null;

export interface NpcView {
  id: string;
  name: string;
  title: string;
  pos: THREE.Vector3;
  marker: NpcMarker;
}

const VENDOR_SHOP: Record<string, string> = { brask: 'brask', nettle: 'nettle', fenn: 'fenn', hask: 'hask' };

/** What each NPC does when nobody is talking to them. */
const IDLE: Record<string, CreatureAction> = {
  nettle: 'work', brask: 'work', hask: 'work', jun: 'work', onnoway: 'work', pilgrim: 'sit', ysolde: 'idle',
  rahe: 'idle', fenn: 'idle', kesh: 'idle', imra: 'idle',
};

const FACE_R = 5;
const MOVES = Object.entries(NPC_MOVES);
const BARK_R = 6;

interface FieldHabit {
  period: number;
  lookFor: number;
  offset: number;
  lookout: string;
  work: string;
  toward: { x: number; z: number };
  elevation: number;
}

const FIELD_HABITS: Record<string, FieldHabit | undefined> = {
  ysolde: { period:16, lookFor:4.1, offset:1.3, lookout:'watch_kites', work:'mend_kite_tether', toward:POI.the_skull, elevation:.22 },
  jun: { period:10.5, lookFor:2.9, offset:1.7, lookout:'check_sky', work:'count_strikes', toward:POI.spire_glass, elevation:.23 },
  kesh: { period:14.2, lookFor:8, offset:3.3, lookout:'check_banner_rim', work:'fold_banner', toward:POI.spire_redwall, elevation:.02 },
  pilgrim: { period:18, lookFor:11.6, offset:5, lookout:'listen_stones', work:'cup_ear', toward:SLEEPER, elevation:.065 },
};

export class Npc extends Actor {
  kind = 'npc';
  readonly def: NpcDef;
  readonly body: CreatureVisual | null;
  readonly home = new THREE.Vector3();
  restYaw: number;
  readonly path = new Footpath();
  task = '';
  workTarget: { x: number; z: number } | null = null;
  reaction = '';
  private reactT = 0;
  private actT = 0;
  private workTime = 0;
  private workGesture = '';
  private returning = 0;
  private barkCd = 8 + Math.random() * 10;
  private wasNear = false;
  private page: DialogView | null = null;

  constructor(def: NpcDef) {
    super();
    this.def = def;
    this.name = def.name;
    this.faction = 'friendly';
    this.targetable = false;
    this.hp = this.maxHp = 1e9;
    this.radius = 0.4;
    this.height = 1.75;
    this.restYaw = def.yaw;
    this.yaw = def.yaw;
    let body: CreatureVisual | null = null;
    try {
      body = G.visuals && typeof G.visuals.npc === 'function' ? G.visuals.npc(def.id) : null;
    } catch (err) {
      console.warn('[worldlogic] visuals.npc failed for', def.id, err);
    }
    this.body = body;
    if (body) {
      if (body.height > 0) this.height = body.height;
      this.root.add(body.root);
    }
    this.placeAt(def.x, def.z, def.yaw);
  }

  placeAt(x: number, z: number, yaw: number): void {
    this.path.stop();
    const y = G.terrain?.heightAt?.(x, z) ?? 0;
    this.home.set(x, y, z);
    this.pos.copy(this.home);
    this.restYaw = yaw;
    this.yaw = yaw;
    this.root.position.copy(this.pos);
    this.root.rotation.y = yaw;
  }

  update(dt: number): void {
    const m = G.motor;
    const talking = G.dialog?.npcId === this.def.id;
    const page: DialogView | null = talking ? G.dialog?.current ?? null : null;
    const before = this.yaw;
    this.reactT = Math.max(0, this.reactT - dt);
    if (!this.reactT) this.reaction = '';
    // A quick exit from the menu still leaves enough time to take the item.
    const accepting = this.reaction.startsWith('receive_');
    const engaged = talking || accepting;
    this.returning = engaged ? .52 : Math.max(0, this.returning - dt);
    if (!engaged) this.path.walk(this, dt, 1.45);
    let want = this.restYaw;
    let near = false;
    const habit = FIELD_HABITS[this.def.id];
    const lookingOut = !!habit && ((G.time?.now ?? 0) + habit.offset) % habit.period < habit.lookFor;
    const fieldWork = habit ? lookingOut ? habit.lookout : habit.work : '';
    const mountain = this.def.id === 'pilgrim' && G.story?.has?.('sleeper_awake') ? G.uzur?.root : null;
    const lookout = lookingOut && habit && !this.task ? mountain ?? habit.toward : null;
    const work = this.path.moving ? null : this.workTarget;
    const attention = work ?? lookout;
    if (attention) want = Math.atan2(this.pos.x - attention.x, this.pos.z - attention.z);
    if (m && m.pos) {
      const dx = m.pos.x - this.pos.x, dz = m.pos.z - this.pos.z;
      const d2 = dx * dx + dz * dz;
      near = d2 < FACE_R * FACE_R && Math.abs(m.pos.y - this.pos.y) < 4;
      if (engaged || (near && !attention && !this.task && !fieldWork)) want = Math.atan2(-dx, -dz);
      // Bark once as the player walks up (not while talking).
      const inBark = d2 < BARK_R * BARK_R;
      this.barkCd -= dt;
      if (inBark && !this.wasNear && !talking && this.barkCd <= 0) this.bark();
      this.wasNear = inBark;
    }
    // Turn the body only so far; the head (aimYaw) does the rest.
    const d = angleDelta(this.yaw, want);
    if (engaged || (this.returning && !this.path.moving)) {
      // Let the gaze lead. Cap a full turn from behind so the first frame
      // cannot spin the whole rig through the courier.
      const arc = d * (1 - Math.exp(-11 * dt));
      this.yaw += clamp(arc, -9.8 * dt, 9.8 * dt);
    } else if (!this.path.moving && (Math.abs(d) > .9 || attention || fieldWork)) {
      this.yaw = dampAngle(this.yaw, want, 3, dt);
    }
    const p = this.body?.pose as JobPose | undefined;
    if (p) {
      const walking = this.path.moving;
      const wounded = this.def.id === 'imra' && !G.story?.has('imra_at_lastwater');
      const job = wounded ? 'steady_wreck' : this.task || fieldWork;
      const gesture = this.reaction || (talking ? (page?.speaker === this.name ? page.gesture ?? '' : 'listen_to_courier') : walking ? '' : job);
      p.speed = engaged ? 0 : this.path.pace;
      p.turn = dt > 0 && this.returning ? angleDelta(before, this.yaw) / dt : 0;
      p.strafe = 0;
      const offset = angleDelta(this.yaw, want);
      // The head has its own follow-through. Settle the eyes before the
      // shoulders arrive, particularly on a long turn from behind.
      p.aimYaw = this.returning ? Math.sign(offset) * clamp((Math.abs(offset) - .39) * .47, 0, .8)
        : near || attention ? clamp(offset * .86, -.8, .8) : 0;
      p.aimPitch = !near && !talking && lookout ? habit?.elevation ?? 0 : 0;
      if (page?.gesture === 'show_wreck_cart') {
        const dx = this.pos.x - WRECK_WATER_CART.x, dz = this.pos.z - WRECK_WATER_CART.z;
        const level = G.terrain.heightAt(WRECK_WATER_CART.x, WRECK_WATER_CART.z) + .81;
        p.aimYaw = clamp(angleDelta(this.yaw, Math.atan2(dx,dz)), -.89, .89);
        p.aimPitch = clamp(Math.atan2(level - this.pos.y - 1.56, Math.hypot(dx,dz)), -.34, .18);
      }
      p.task = walking ? (this.def.id === 'fenn' ? 'carry_jug' : 'moving') : job;
      p.progress = this.reaction ? 1 - this.reactT / 2 : 0;
      const act: CreatureAction = engaged ? 'talk' : walking ? 'idle' : this.def.id === 'pilgrim' ? 'sit' : job ? 'work' : (IDLE[this.def.id] ?? 'idle');
      if (p.action !== act || p.gesture !== gesture || page !== this.page) {
        p.action = act;
        this.actT = 0;
      }
      this.page = page;
      p.gesture = gesture;
      if (!engaged && !walking && !this.reaction && job) {
        if (this.workGesture !== job) {
          this.workGesture = job;
          this.workTime = 0;
        }
        // Keep the interrupted stroke. Do not pour or strike off-axis.
        if (!this.returning || Math.abs(angleDelta(this.yaw, want)) < .12) this.workTime += dt;
        this.actT = this.workTime;
      } else {
        this.actT += dt;
        if (walking && !engaged) this.workGesture = '';
      }
      p.actionT = (this.actT % 4) / 4;
      p.taskTime = this.actT;
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.body?.update(dt);
  }

  faceHero(): void {
    // Set the speaking pose before the camera cut. Turn on live frames.
    this.update(0);
  }

  react(gesture: string): void { this.reaction = gesture; this.reactT = 2; }

  private bark(): void {
    const line = G.dialog?.bark?.(this.def.id);
    this.barkCd = 50 + Math.random() * 30;
    if (line) G.events?.emit('ui:toast', { text: `${this.def.name}: ${line}`, kind: 'info' });
  }

  protected override resolveDamage(_hit: HitInfo): HitResult {
    return { dealt: 0, killed: false };
  }

  override dispose(): void {
    try {
      this.body?.dispose();
    } catch { /* ignore */ }
  }
}

export class Npcs {
  readonly actors = new Map<string, Npc>();
  /** HUD rows, kept current (objects are reused; `version` bumps when any marker changes). */
  readonly list: NpcView[] = [];
  version = 0;
  private timer = 0;
  private moveTimer = 0;

  constructor(private interact: Interactables) {
    for (const def of NPCS) {
      // The bounty board is a prop, not a person: no body, but it is listed for its marker.
      const actor = def.role === 'bounty' ? null : new Npc(def);
      if (actor) {
        this.actors.set(def.id, actor);
        G.actors?.add(actor);
      }
      const pos = actor ? actor.pos : new THREE.Vector3(def.x, G.terrain?.heightAt?.(def.x, def.z) ?? 0, def.z);
      this.list.push({ id: def.id, name: def.name, title: def.title, pos, marker: null });
      if (actor) this.addTalk(def, actor);
    }
    this.applyMoves(true);
    this.refreshMarkers();
    G.events?.on('dialog:open', ({ npc }) => this.actors.get(npc)?.faceHero());
    G.events?.on('story:cue', ({ id, arg }) => {
      if (id === 'npc_handin' && arg) {
        const [npc, quest] = arg.split(':');
        this.actors.get(npc)?.react(`receive_${quest}`);
      }
    });
  }

  get(id: string): Npc | undefined {
    return this.actors.get(id);
  }

  private addTalk(def: NpcDef, a: Npc): void {
    this.interact.add({
      id: `npc_${def.id}`, kind: 'npc', group: 'npc', x: a.pos.x, z: a.pos.z, y: a.pos.y, radius: 2.8,
      prompt: `Talk to ${def.name}`,
      requiredTalk: () => G.quests?.hasRequiredTalk(def.id) ?? false,
      onUse: () => this.talk(def.id),
    });
  }

  /** Open the conversation (the dialogue system emits npc:talk + dialog:open). */
  talk(id: string): boolean {
    const d = G.dialog;
    if (d && typeof d.start === 'function') return !!d.start(id);
    G.events?.emit('npc:talk', { npc: id });
    return true;
  }

  /** Move NPCs the story relocates (Imra to Lastwater). Out of the player's sight only. */
  private applyMoves(force = false): void {
    for (let i = 0; i < MOVES.length; i++) {
      const [id, mv] = MOVES[i];
      const a = this.actors.get(id);
      if (!a) continue;
      const def = a.def;
      const moved = !!G.story?.has(mv.flag);
      const tx = moved ? mv.x : def.x, tz = moved ? mv.z : def.z, tyaw = moved ? mv.yaw : def.yaw;
      if (Math.hypot(a.home.x - tx, a.home.z - tz) < 0.5) continue;
      const m = G.motor;
      // Not while the player stands next to either spot (or is talking to them).
      const seen = (x: number, z: number) => !!m && Math.hypot(m.pos.x - x, m.pos.z - z) < 30;
      if (!force && G.dialog?.npcId === id) continue;
      if (!force && (seen(a.pos.x, a.pos.z) || seen(tx, tz))) continue;
      a.placeAt(tx, tz, tyaw);
      const it = this.interact.get(`npc_${id}`);
      if (it) this.interact.add({ ...it, x: a.pos.x, z: a.pos.z, y: a.pos.y });
    }
  }

  private markerFor(id: string): NpcMarker {
    const q = G.quests;
    const m = q && typeof q.npcMarker === 'function' ? q.npcMarker(id) : null;
    if (m === 'turnin') return 'turnin';
    if (m === 'available') return 'quest';
    if (m === 'progress') return 'talk';
    if (VENDOR_SHOP[id]) return 'shop';
    return null;
  }

  private refreshMarkers(): void {
    let changed = false;
    for (const v of this.list) {
      const mk = this.markerFor(v.id);
      if (mk !== v.marker) {
        v.marker = mk;
        changed = true;
      }
    }
    if (changed) this.version++;
  }

  update(dt: number): void {
    for (const [id, a] of this.actors) {
      const use = this.interact.get(`npc_${id}`);
      if (!use) continue;
      use.x = a.pos.x;
      use.y = use.gy = a.pos.y;
      use.z = a.pos.z;
    }
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.25;
      this.refreshMarkers();
    }
    this.moveTimer -= dt;
    if (this.moveTimer <= 0) {
      this.moveTimer = 0.5;
      this.applyMoves();
    }
    if (!G.actors) for (const a of this.actors.values()) a.update(dt);
  }

  /** Reposition everyone from the story (after a load). */
  resync(): void {
    this.applyMoves(true);
    this.refreshMarkers();
  }
}
