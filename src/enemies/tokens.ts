// One reservation covers anticipation, movement, contact and its delayed consequences.
// Combatants, their projectiles and lingering ground hazards all use the same ledger.
import { G } from '../core/g';

export type TokenKind = 'melee' | 'ranged';
export interface TokenHolder {
  token: TokenKind | null;
  tokenCool: number;
  rank: string;
  tag?: string;
}
export const TOKEN_MAX = { melee: 2, ranged: 1 };
export const tokenPeak = { melee: 0, ranged: 0, total: 0 };
interface Reservation {
  owner: TokenHolder;
  kind: TokenKind;
  outstanding: number;
  released: boolean;
}

const held = new Map<TokenHolder, Reservation>();

// A weapon can finish recovering before its projectile lands.
export function contactPending(e: TokenHolder) {
  return (held.get(e)?.outstanding ?? 0) > 0;
}

export function tokensHeld(kind?: TokenKind) {
  if (!kind) return held.size;
  let n = 0;
  for (const r of held.values()) if (r.kind === kind) n++;
  return n;
}

/** The opening is single file even when a neighbouring population enters the fight. */
export function attackLimit() {
  const p = G.motor?.pos;
  return p && p.z > 55 && Math.abs(p.x) < 24 ? 1 : 2;
}

export function enforceLimit() {
  const limit = attackLimit();
  let count = 0;
  for (const e of held.keys()) {
    if (++count <= limit) continue;
    // The player crossed into a single-file section while a shot was airborne.
    (e as TokenHolder & { interruptAttack?(): void }).interruptAttack?.();
    abortToken(e);
  }
}

export function tryToken(e: TokenHolder, kind: TokenKind): boolean {
  const r = held.get(e);
  if (r) {
    if (r.released) return false;
    if (r.kind === kind) return true;
    if (r.outstanding || tokensHeld(kind) >= TOKEN_MAX[kind]) return false;
    r.kind = kind;
  } else {
    if (e.tokenCool > 0 || held.size >= attackLimit() || tokensHeld(kind) >= TOKEN_MAX[kind]) return false;
    held.set(e, { owner: e, kind, outstanding: 0, released: false });
  }
  e.token = kind;
  tokenPeak[kind] = Math.max(tokenPeak[kind], tokensHeld(kind));
  tokenPeak.total = Math.max(tokenPeak.total, held.size);
  return true;
}

export function releaseToken(e: TokenHolder, cool = 0.7): void {
  const r = held.get(e);
  if (!r || r.released) return;
  e.token = null;
  e.tokenCool = cool;
  r.released = true;
  if (!r.outstanding) held.delete(e);
}

/** Leash, death or despawn invalidates all live contacts from this reservation. */
export function abortToken(e: TokenHolder): void {
  held.delete(e);
  e.token = null;
}

/** Each projectile/area has its own release. Stale callbacks never touch a newer attack. */
export interface ContactLease {
  readonly live: boolean;
  finish(): void;
}
export function retainContact(e: TokenHolder, kind: TokenKind): ContactLease | null {
  const standalone = !held.has(e);
  if (standalone && !tryToken(e, kind)) return null;
  const r = held.get(e)!;
  r.outstanding++;
  if (standalone) releaseToken(e);
  let done = false;
  return {
    get live() { return !done && held.get(e) === r; },
    finish() {
      if (done) return;
      done = true;
      if (--r.outstanding === 0 && r.released && held.get(e) === r) held.delete(e);
    },
  };
}

export function recountTokens(list: readonly TokenHolder[]): void {
  for (const e of held.keys()) if (!list.includes(e)) abortToken(e);
}

export function resetTokens(): void {
  for (const e of held.keys()) e.token = null;
  held.clear();
  tokenPeak.melee = tokenPeak.ranged = tokenPeak.total = 0;
}
