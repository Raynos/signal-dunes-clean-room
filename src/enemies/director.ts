// Decide who can join a fight, independently of who can commit a blow. This gate is read
// a second time at contact, including shots released just before the Singer took the rider.
import { G } from '../core/g';
import { ctx, enemies } from './util';
import { abortToken, attackLimit, enforceLimit, tokensHeld } from './tokens';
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

export function protectedRide(): boolean {
  const s = G.singer;
  return !!s?.hasPlayer || s?.mode === 'called' || s?.mode === 'boss' || s?.mode === 'climb'
    || s?.mode === 'riding' || s?.mode === 'hooked' || (G.threats?.landingGrace ?? 0) > 0;
}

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

const warningSounds: Record<string, string> = {
  crawler: 'skitter_chitter', hound: 'jackal_growl', flyer: 'kite_screech', humanoid: 'human_shout',
  shooter: 'human_shout', rider: 'human_shout', brute: 'torspawn_grind', charger: 'torspawn_grind',
  burrower: 'skitter_chitter', caster: 'glass_tinkle',
};

export class ThreatDirector {
  readonly warnings: Warning[] = [];
  duel: Enemy | null = null;
  landingGrace = 0;
  private wasRiding = false;
  private retreat = 0;
  get count() { return tokensHeld(); }
  get limit() { return attackLimit(); }

  start(e: Enemy, a: AttackDef) {
    this.end(e);
    const duration = e.windupDur(a);
    this.warnings.push({
      source: e.id, kind: a.id, label: e.name + ' · ' + a.id.replace(/_/g, ' '),
      x: e.pos.x, y: e.pos.y + e.height * 0.5, z: e.pos.z, remaining: duration, duration,
    });
    G.audio?.play(warningSounds[e.archetype], {
      x: e.pos.x, y: e.pos.y, z: e.pos.z, vol: e.isElite ? 0.82 : 0.54, pitch: e.isElite ? 0.72 : 1,
    });
  }

  end(e: Enemy) {
    const i = this.warnings.findIndex(w => w.source === e.id);
    if (i >= 0) this.warnings.splice(i, 1);
  }

  get safe() {
    return !ctx.has || ctx.dead || ctx.inTown || protectedRide() || this.retreat > 0;
  }

  /** Boss-created adds can be enabled by their encounter, ambient bystanders cannot. */
  eligible(e: Enemy): boolean {
    if (this.safe || sleepingHunt(e.eliteId)) return false;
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
    return pursuing < (this.limit === 1 ? 4 : 5);
  }

  update(dt: number) {
    this.landingGrace = Math.max(0, this.landingGrace - dt);
    this.retreat = Math.max(0, this.retreat - dt);
    const riding = !!G.singer?.hasPlayer || G.singer?.mode === 'called' || G.singer?.mode === 'boss';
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
      if (!this.eligible(e)) e.startReturn();
    }
  }

  withdraw(seconds: number) {
    this.retreat = seconds;
    this.duel = null;
    for (const e of enemies) {
      if (e.alive && e.mode === 'combat') e.startReturn();
      abortToken(e);
    }
    this.warnings.length = 0;
  }
}
