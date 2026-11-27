// Attack tokens: how many enemies may be committing an attack on the player at once. Keeps
// groups readable on a phone: everyone else circles, feints and waits their turn.

export type TokenKind = 'melee' | 'ranged';

export interface TokenHolder {
  token: TokenKind | null;
  /** Seconds before this enemy may take a token again (fair turn taking). */
  tokenCool: number;
  /** Elites jump the queue when a slot frees (but never exceed the budget). */
  rank: string;
}

export const TOKEN_MAX: Record<TokenKind, number> = { melee: 2, ranged: 1 };

const held: Record<TokenKind, number> = { melee: 0, ranged: 0 };
/** Highest number of simultaneous holders seen (tests read this). */
export const tokenPeak: Record<TokenKind, number> = { melee: 0, ranged: 0 };

export function tokensHeld(kind: TokenKind): number {
  return held[kind];
}

/** Try to take a token. Re-entrant for the current holder of the same kind. */
export function tryToken(e: TokenHolder, kind: TokenKind): boolean {
  if (e.token === kind) return true;
  if (e.tokenCool > 0) return false;
  if (e.token) releaseToken(e);
  if (held[kind] >= TOKEN_MAX[kind]) return false;
  held[kind]++;
  if (held[kind] > tokenPeak[kind]) tokenPeak[kind] = held[kind];
  e.token = kind;
  return true;
}

export function releaseToken(e: TokenHolder, cool = 0.7): void {
  if (!e.token) return;
  held[e.token] = Math.max(0, held[e.token] - 1);
  e.token = null;
  e.tokenCool = cool;
}

/** Self-heal: recount from the live list (called by the spawner once a second). */
export function recountTokens(list: readonly TokenHolder[]): void {
  held.melee = 0;
  held.ranged = 0;
  for (const e of list) if (e.token) held[e.token]++;
}

export function resetTokens(): void {
  held.melee = held.ranged = 0;
  tokenPeak.melee = tokenPeak.ranged = 0;
}
