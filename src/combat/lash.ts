// The shown choice *is* the cast. An enemy changing sides while the rope is travelling
// cannot substitute a different rider/ledge, and losing a hold visibly recoils the lash.
import * as THREE from 'three';
import { G } from '../core/g';
import { raycastWorld } from '../core/physics';
import type { Actor } from '../entities/actor';
import type { GrapplePoint, GrapplePoints } from './grapplePoints';
import { canFocus, isMountedRider, isPlayerTarget } from './util';
import { COMBAT_TUNING as T } from './tuning';

export interface LashAnchor {
  id: string;
  pos: THREE.Vector3;
  label: string;
  /** A live joint can replace a cast at the centre of its locked body. */
  jointOf?: Actor;
  /** A load can be pulled to the player instead of the player going up. */
  catch?(): boolean;
  available?(): boolean;
  /** A launch condition can end while the rope is still in flight. */
  canThrow?(): boolean;
  /** Optional safe standing point distinct from the grip in the player's hand. */
  landing?: THREE.Vector3;
  popUp?: number;
  radius?: number;
  range?: number;
  maxRise?: number;
  /** The owning moving surface supplies its own visibility test. */
  visible?(): boolean;
}

export type LashChoice = {
  kind: 'lip' | 'custom' | 'pull' | 'strike';
  label: string;
  pos: THREE.Vector3;
  anchor?: LashAnchor;
  lip?: GrapplePoint;
  actor?: Actor;
};

const DEG = Math.PI / 180;
const v = new THREE.Vector3();
const end = new THREE.Vector3();

function angle(origin: THREE.Vector3, dir: THREE.Vector3, point: THREE.Vector3) {
  v.copy(point).sub(origin).normalize();
  return Math.acos(Math.max(-1, Math.min(1, dir.dot(v))));
}

function unobstructed(hand: THREE.Vector3, target: THREE.Vector3, slack: number) {
  if (!G.physics) return true;
  const d = hand.distanceTo(target);
  if (d <= slack) return true;
  v.copy(target).sub(hand).normalize();
  return !raycastWorld(hand.x, hand.y, hand.z, v.x, v.y, v.z, d - slack).hit;
}

/** The throw, its line of sight check and the drawn cord all follow the
 * same moving stirrup or harness, including while the rider is falling. */
export function lashPoint(actor:Actor,out:THREE.Vector3) {
  const socket=(actor as Actor & { lashSocket?:THREE.Vector3 }).lashSocket;
  if(socket)return out.copy(socket);
  actor.aimPoint(out);
  if(isMountedRider(actor))out.y=actor.pos.y+actor.height*.76;
  return out;
}

export class LashAim {
  readonly anchors = new Map<string, LashAnchor>();
  choice: LashChoice | null = null;
  private readonly actorGrip = new THREE.Vector3();
  private tapped?: LashAnchor;
  private tapEnd = 0;

  /** Keep the take-off condition the player saw when pressing Lash through
   * one quick tap. Range, aim, obstruction and the joint itself stay live. */
  beginTap() {
    const a = this.choice?.anchor;
    this.tapped = a?.canThrow ? a : undefined;
    this.tapEnd = G.time.now + .12;
  }

  endTap() { this.tapped = undefined; }

  private ready(a: LashAnchor) {
    return !a.canThrow || a.canThrow() || (this.tapped === a && G.time.now <= this.tapEnd);
  }

  add(a: LashAnchor) {
    this.anchors.set(a.id, a);
    return () => { if (this.anchors.get(a.id) === a) this.anchors.delete(a.id); };
  }

  valid(c: LashChoice, phase: 'cast' | 'flight' = 'cast') {
    if (c.anchor) return this.anchors.get(c.anchor.id) === c.anchor && (c.anchor.available?.() ?? true)
      && (phase === 'flight' || this.ready(c.anchor));
    if (c.actor) return isPlayerTarget(c.actor, false) && canFocus(c.actor);
    return !!c.lip?.enabled;
  }

  select(hand: THREE.Vector3, origin: THREE.Vector3, aim: THREE.Vector3, lock: Actor | null,
    reach: number, pullRange: number, grappleRange: number): LashChoice | null {
    const previous = this.choice;
    let score = Infinity;
    let selected: LashChoice | null = null;

    // Share the same reticle between a cart load, a moving plate and a cliff. Horizontal
    // reach is the hand's, but the angular comparison always starts at the lens.
    const points: GrapplePoints | undefined = G.grapplePoints;
    if (points && grappleRange > 0) {
      const q = points.nearestInCone(hand, aim, grappleRange, T.grappleConeDeg * DEG, {
        pitchWeight: T.grapplePitchWeight, minUp: T.grappleMinUp - T.whipHandHeight,
        maxRise: T.grappleMaxRise, los: true, previous: previous?.lip, lens: origin,
      });
      if (q) {
        const lip = q.point;
        score = angle(origin, aim, lip.pos) - (lip === previous?.lip ? 0.04 : 0);
        selected = previous?.lip === lip ? previous : {
          kind: 'lip', label: lip.kind === 'arch' ? 'Arch' : lip.kind === 'eye' ? 'Eye socket' : 'Ledge', pos: lip.pos, lip,
        };
      }
    }

    for (const actor of G.actors?.list ?? []) {
      if (!isPlayerTarget(actor, false) || !canFocus(actor)) continue;
      lashPoint(actor,end);
      const rider = isMountedRider(actor);
      const guarded = rider && (actor as Actor & { saddleOpen?: boolean }).saddleOpen === false;
      const d = hand.distanceTo(end);
      const heavy = (actor as Actor & { whipYankable?: boolean }).whipYankable === false;
      const pull = !guarded && d <= pullRange + actor.radius && (rider || d > reach + actor.radius);
      if (!pull && d > reach + actor.radius) continue;
      const ang = angle(origin, aim, end);
      if (actor !== lock && ang > 23 * DEG) continue;
      if (actor === lock && ang > 50 * DEG) continue;
      const cost = ang - (rider ? 0.035 : 0) - (actor === lock ? 0.08 : 0) - (previous?.actor === actor ? 0.035 : 0);
      if (cost >= score || !unobstructed(hand, end, actor.radius)) continue;
      this.actorGrip.copy(end);
      selected = {
        kind: pull ? 'pull' : 'strike', label: guarded ? 'Guarded' : rider && pull ? 'Unseat' : pull && heavy && T.whipPullHeavyZip ? 'Ride in' : pull ? 'Pull' : 'Crack',
        actor, pos: this.actorGrip,
      };
      score = cost;
    }

    if (grappleRange > 0) for (const a of this.anchors.values()) {
      const p = a.pos;
      if ((a.available && !a.available()) || !this.ready(a)) continue;
      if (Math.hypot(p.x - hand.x, p.z - hand.z) > (a.range ?? grappleRange) || p.y - hand.y > (a.maxRise ?? T.grappleMaxRise)) continue;
      const ang = angle(origin, aim, p);
      const edge = Math.atan2(a.radius ?? 0.8, origin.distanceTo(p));
      const joint = a.jointOf && lock === a.jointOf && selected?.actor === lock;
      if (ang > (joint ? 38 : 19) * DEG + edge) continue;
      const cost = joint ? score - .01 : ang - edge - (previous?.anchor === a ? 0.045 : 0) - (ang < edge ? 0.15 : 0.02);
      if (cost >= score || !(a.visible?.() ?? unobstructed(hand, p, 0.6))) continue;
      selected = previous?.anchor === a ? previous : { kind: 'custom', label: a.label, pos: p, anchor: a };
      score = cost;
    }
    if (selected?.anchor !== this.tapped) this.endTap();
    this.choice = selected;
    return selected;
  }
}
