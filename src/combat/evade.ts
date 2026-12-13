// Report only actual collisions rejected *because* a dodge covers them.
// The paths below exit before Player.resolveDamage, which reports direct hits.
import { readingDialogue } from '../enemies/director';
import { G } from '../core/g';
import type { ActorRef } from '../core/events';

// Rider immunity ends before the Singer breaches, even while still ducked.
export function protectedDive(): boolean {
  return !!(G.singer?.riding && G.singer.riderInvulnerable);
}

export function evaded(attacker: ActorRef | null | undefined) {
  if (!attacker || readingDialogue() || !G.player?.alive || !G.motor?.invulnerable || G.player.invulnTime > 0 ||
      (G.combat as {iframes?: boolean} | undefined)?.iframes) return;
  G.events?.emit('combat:evaded',{attacker});
}
