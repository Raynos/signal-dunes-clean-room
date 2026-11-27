// The cast as Actors (`G.npcs`): one friendly, untargetable body per NPC from world/cast.ts,
// standing where the story says (NPC_MOVES), idling, turning to face a player who comes close,
// talking through G.dialog, and serving HUD quest markers.

import * as THREE from 'three';
import { G } from '../core/g';
import { NPCS, type NpcDef } from '../world/cast';
import type { CreatureAction, CreatureVisual } from '../core/contracts';
import { Actor, type HitInfo, type HitResult } from '../entities/actor';
import { NPC_MOVES } from '../quests/runtime';
import { angleDelta, clamp, dampAngle } from '../core/math';
import type { Interactables } from './interact';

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

export class Npc extends Actor {
  kind = 'npc';
  readonly def: NpcDef;
  readonly body: CreatureVisual | null;
  readonly home = new THREE.Vector3();
  restYaw: number;
  private actT = 0;
  private barkCd = 8 + Math.random() * 10;
  private wasNear = false;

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
    let want = this.restYaw;
    let near = false;
    if (m && m.pos) {
      const dx = m.pos.x - this.pos.x, dz = m.pos.z - this.pos.z;
      const d2 = dx * dx + dz * dz;
      near = d2 < FACE_R * FACE_R && Math.abs(m.pos.y - this.pos.y) < 4;
      if (near || talking) want = Math.atan2(-dx, -dz);
      // Bark once as the player walks up (not while talking).
      const inBark = d2 < BARK_R * BARK_R;
      this.barkCd -= dt;
      if (inBark && !this.wasNear && !talking && this.barkCd <= 0) this.bark();
      this.wasNear = inBark;
    }
    // Turn the body only so far; the head (aimYaw) does the rest.
    const d = angleDelta(this.yaw, want);
    const bodyTurn = Math.abs(d) > 0.9 || talking ? want : this.yaw;
    this.yaw = dampAngle(this.yaw, bodyTurn, talking ? 6 : 3, dt);
    const p = this.body?.pose;
    if (p) {
      p.speed = 0;
      p.strafe = 0;
      p.aimYaw = clamp(angleDelta(this.yaw, want), -1.1, 1.1);
      p.aimPitch = 0;
      const act: CreatureAction = talking ? 'talk' : near && IDLE[this.def.id] === 'work' ? 'idle' : (IDLE[this.def.id] ?? 'idle');
      if (p.action !== act) {
        p.action = act;
        this.actT = 0;
      }
      this.actT += dt;
      p.actionT = (this.actT % 4) / 4;
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.body?.update(dt);
  }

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
  }

  get(id: string): Npc | undefined {
    return this.actors.get(id);
  }

  private addTalk(def: NpcDef, a: Npc): void {
    this.interact.add({
      id: `npc_${def.id}`, kind: 'npc', group: 'npc', x: a.pos.x, z: a.pos.z, y: a.pos.y, radius: 2.8,
      prompt: `Talk to ${def.name}`,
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
    if (VENDOR_SHOP[id]) return 'shop';
    if (m === 'progress') return 'talk';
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
