// Decide who can join a fight, independently of who can commit a blow. This gate is read
// a second time at contact, including shots released just before the Singer took the rider.
import { findOpenGround, onTerrain } from '../core/openGround';
import { G } from '../core/g';
import { raycastWorld } from '../core/physics';
import { REST_SITES } from '../worldlogic/sites';
import { ctx, enemies } from './util';
import { abortToken, attackLimit, contactPending, enforceLimit, tokensHeld } from './tokens';
import type { Enemy, AttackDef } from './enemy';

export interface Warning {
  source: number;
  kind: string;
  label: string;
  x: number;
  y: number;
  z: number;
  remaining: number;
  duration: number;
}

// Resolve against the live view. A quest can advance to the next page or the
// speaker's hub without ever closing the conversation. This isn't a menu pause.
export function readingDialogue() {
  return !!G.dialog?.isOpen && !G.boss?.active && !G.trials?.current;
}

export function protectedRide(): boolean {
  const s = G.singer;
  return !!G.worldState?.pulpitHoist?.inTransit || !!s?.hasPlayer || s?.mode === 'called' || s?.mode === 'boss' || s?.mode === 'climb'
    || s?.mode === 'riding' || s?.mode === 'hooked' || (G.threats?.landingGrace ?? 0) > 0;
}

export const MARROW_HOLD = 'main_04_bones:hold';
export const WRECK = 'ms01_skitters';

export function onFirstRoad(x: number, z: number) {
  return z > 55 && Math.abs(x) < 24;
}

export function sleepingHunt(id: string | undefined) {
  if (id !== 'heartstone') return false;
  const step = G.quests?.currentStep?.('side_vigil')?.id;
  return G.uzur?.active || step === 'hold' || step === 'breath' || step === 'dawn';
}

// A player looking away still has the audible warning and directional HUD. An attacker
// outside the lens gets a longer anticipation, and cannot land an unseen killing blow.
export function inView(e: Enemy) {
  const c = G.camera;
  if (!c?.matrixWorldInverse) return true;
  const x = e.pos.x, y = e.pos.y + e.height * 0.5, z = e.pos.z;
  const m = c.matrixWorldInverse.elements;
  const d = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
  if (d < 0) return false;
  const h = d * Math.tan(c.fov * Math.PI / 360);
  return Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) <= h * c.aspect + e.radius * 0.5
    && Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) <= h + e.height * 0.25;
}

// A single walk back, outside the detection radius. Never overwrite a camp or a
// dungeon checkpoint with a temporary retry. The actual landing uses today's collision.
const approaches: Record<string, [number, number]> = {
  old_clatter: [-205, 130], greyfin: [-79.5, 196], captain_rusk: [170, -5],
  marrowjaw: [-209, -223], mother_carrion: [-183, -191], old_longhorn: [103, 97],
  prism_tyrant: [190, 207], deadeye_vane: [210, 79], heartstone: [65, -130],
};

export function huntApproach(e: Enemy | null) {
  if (!e?.eliteId || !e.alive || G.trials?.current || G.dungeon?.inside || G.boss?.active || e.tag?.startsWith('memory_')) return;
  const p = approaches[e.eliteId];
  if (!p || !G.terrain || !G.physics) return;
  const [x,z] = p;
  const s = findOpenGround(x, G.terrain.heightAt(x,z), z, 7, 0, q =>
    onTerrain(q) && G.terrain.slopeAt(q.x,q.z) < 0.55 && Math.hypot(q.x - e.home.x, q.z - e.home.z) > e.aggroR + 1);
  if (s) return { ...s, yaw: Math.atan2(s.x - e.home.x, s.z - e.home.z) };
}

export const huntHints: Record<string, string> = {
  old_clatter: 'Jump the rush. Lash the buried claw as the bank rises.',
  greyfin: 'Reach the flat rock. The false ripple can cross it, the fin has to turn.',
  captain_rusk: 'Step off the road. Catch the rider as the saddle passes.',
  marrowjaw: 'Split the pack at a rib and lash the throat as it swells.',
  mother_carrion: 'Watch the shadow. Swing out of the socket as she dives.',
  old_longhorn: 'Line the horn up with a salt pillar, then move across the charge.',
  prism_tyrant: 'Cross to the dark branch as the lightning strikes.',
  deadeye_vane: 'Reach shade before the second glint. Move while the barrel dips.',
  heartstone: 'Look for dust at the feet of the Listeners. Strike between pulses.',
};

// Use the settled fire, which can move up to 14 m to find open ground.
// The service radius covers the keeper and the camel but ends before
// the road, and cannot reach through a ceiling.
function atFire() {
  if (!ctx.has || ctx.dead || G.motor?.state==='external' || G.dungeon?.inside || G.trials?.current) return false;
  for (const site of REST_SITES) {
    if (site.kind!=='campfire') continue;
    const live=G.interact?.get?.(site.id);
    const {x,z}=live??site;
    if ((ctx.px-x)**2+(ctx.pz-z)**2>7.6**2) continue;
    if (Math.abs(ctx.py-(live?.gy??G.terrain?.heightAt(x,z)??ctx.py))<=4.5) return true;
  }
  return false;
}

export class ThreatDirector {
  readonly warnings: Warning[] = [];
  duel: Enemy | null = null;
  landingGrace = 0;
  private readonly admitted = new WeakSet<Enemy>();
  private wasRiding = false;
  private camp = false;
  private hostileAtFire = 0;

  // Repeated attacks from beside the fire must allow a reply.
  leaveFire() {
    if (this.camp) this.hostileAtFire = 5;
  }
  rest() { this.hostileAtFire = 0; }
  private sheltered(e:Enemy) {
    // The Saltcutter excursion is a hunt beyond the camp, unlike a live
    // defence at a site. Attraction or pursuit cannot bring it into the fire.
    return this.camp && !this.hostileAtFire && (!e.scripted || e.tag === 'ms06_golems') && e.tag!==WRECK;
  }
  private retreat = 0;
  private respite = 0;
  get count() { return tokensHeld(); }
  get limit() { return attackLimit(); }

  /** A missed volley is still a fight. A watcher on a different floor,
   * a blocked cast or an enemy walking home should not keep it alive. */
  get pressing() {
    if (!tokensHeld() || this.safe || readingDialogue()) return false;
    const p = G.motor?.pos;
    if (!p || G.motor.state === 'dead' || G.player?.alive === false) return false;
    for (const e of enemies) {
      if (!e.alive || e.remove || e.sleeping || e.mode !== 'combat') continue;
      if (!(e.token && (e.atkPh === 1 || e.atkPh === 2)) && !contactPending(e)) continue;
      if (!this.eligible(e)) continue;
      if (e.tag?.startsWith('uc_') && G.dungeon?.room?.tag !== e.tag) continue;
      const x = e.pos.x - p.x, z = e.pos.z - p.z;
      if (x*x + z*z > 24*24 || Math.abs(e.pos.y - p.y) > 5.5) continue;
      const y = e.pos.y + e.height * .55 - (p.y + 1);
      const d = Math.hypot(x,y,z);
      if (!G.physics || d < .6 || !raycastWorld(p.x,p.y+1,p.z,x/d,y/d,z/d,d-.25).hit) return true;
    }
    return false;
  }

  start(e: Enemy, a: AttackDef) {
    this.end(e);
    const duration = e.windupDur(a);
    this.warnings.push({
      source: e.id, kind: a.id, label: e.name + ' · ' + a.id.replace(/_/g, ' '),
      x: e.pos.x, y: e.pos.y + e.height * 0.5, z: e.pos.z, remaining: duration, duration,
    });
  }

  end(e: Enemy) {
    const i = this.warnings.findIndex(w => w.source === e.id);
    if (i >= 0) this.warnings.splice(i, 1);
  }

  get safe() {
    return !ctx.has || ctx.dead || ctx.inTown || protectedRide() || this.retreat > 0 || this.respite > 0;
  }

  /** Boss-created adds can be enabled by their encounter, ambient bystanders cannot. */
  eligible(e: Enemy): boolean {
    if (this.safe || readingDialogue() || this.sheltered(e) || sleepingHunt(e.eliteId)) return false;
    // A chord posts the next watch while the player is still at the rack
    // one floor up. Hold them at their posts until we cross the threshold.
    if (G.dungeon?.inside && (e.tag === 'uc_hall' || e.tag === 'uc_stair' || e.tag === 'uc_loft') &&
        G.dungeon.room?.tag !== e.tag) return false;
    if (G.boss?.active && e.tag !== 'uc_cantor_adds' && !e.tag?.startsWith('uzur')) return false;
    if (this.duel && this.duel.alive && this.duel.mode === 'combat' && this.duel !== e && e.packId !== this.duel.packId) return false;
    return true;
  }

  join(e: Enemy): boolean {
    if (!this.eligible(e)) return false;
    if (e.isElite) {
      this.duel = e;
      for (const o of enemies) {
        if (o !== e && o.alive && o.mode === 'combat' && o.packId !== e.packId) o.startReturn();
      }
      return true;
    }
    let pursuing = 0;
    for (const o of enemies) if (o.alive && o.mode === 'combat') pursuing++;
    if (pursuing >= (this.limit === 1 ? 4 : 5)) {
      if (e.tag !== MARROW_HOLD || this.admitted.has(e)) return false;
      // Five early pursuers used to keep the late waves standing idle at
      // arm's reach. Hand the next arrival a place once. The current duel,
      // a wounded target and every committed attack still run to completion.
      let out: Enemy | undefined;
      for (const o of enemies) {
        if (o.mode !== 'combat' || !o.alive || o.isElite || o.atk || o.hp < o.maxHp ||
            o.sinceAggro < 2.5 || o.tdist < 4.75 || contactPending(o)) continue;
        if (o.scripted && o.tag !== MARROW_HOLD) continue;
        if (o.tag === MARROW_HOLD && o.id >= e.id) continue;
        if (!out || o.id < out.id) out = o;
      }
      if (!out) return false;
      out.startReturn();
    }
    if (e.tag === MARROW_HOLD) this.admitted.add(e);
    return true;
  }

  update(dt: number) {
    this.camp = atFire();
    this.hostileAtFire = Math.max(0, this.hostileAtFire - dt);
    this.landingGrace = Math.max(0, this.landingGrace - dt);
    this.respite = Math.max(0, this.respite - dt);
    this.retreat = Math.max(0, this.retreat - dt);
    const riding = !!G.worldState?.pulpitHoist?.inTransit || !!G.singer?.hasPlayer || G.singer?.mode === 'called' || G.singer?.mode === 'boss';
    if (this.wasRiding && !riding) this.landingGrace = 2;
    this.wasRiding = riding;
    if (this.duel && (!this.duel.alive || this.duel.mode !== 'combat' || this.duel.remove)) this.duel = null;
    for (let i = this.warnings.length - 1; i >= 0; i--) {
      const w = this.warnings[i];
      const e = enemies.find(o => o.id === w.source);
      if (!e?.alive || e.atkPh !== 1) this.warnings.splice(i, 1);
      else {
        w.remaining = Math.max(0, w.duration - e.atkT);
        w.x = e.pos.x; w.y = e.pos.y + e.height * 0.5; w.z = e.pos.z;
      }
    }
    enforceLimit();
    for (const e of enemies) {
      if (e.mode !== 'combat' || !e.alive) continue;
      // Keep the fight and its injuries. A dialogue must not reset or heal
      // an already engaged enemy. The camp still sends pursuers home.
      if (readingDialogue() && !this.sheltered(e) && !this.safe) continue;
      if (!this.eligible(e)) {
        e.startReturn();
        if(this.sheltered(e)) e.vel.multiplyScalar(.2);
      }
    }
  }

  finishDuel(e: Enemy) {
    if (this.duel !== e || !e.eliteId || e.tag?.startsWith('memory_')) return;
    this.withdraw(0);
    this.respite = 7.5;
  }

  // An attack on the next group breaks the quiet. Let the killing swing finish first.
  challenge() {
    if (this.respite < 7.05) this.respite = 0;
  }

  withdraw(seconds: number) {
    this.respite = 0;
    this.retreat = seconds;
    this.duel = null;
    for (const e of enemies) {
      if (e.alive && e.mode === 'combat') e.startReturn();
      abortToken(e);
    }
    this.warnings.length = 0;
  }
}
