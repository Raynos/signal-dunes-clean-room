import type { BossView } from '../boss';

const cantorNames = ['', 'Overture', 'Four Hands', 'Fifth Voice'];
const hillNames = ['', 'Stride', 'Heart', 'Crown'];

// Replace the phase number in the same slot. The labels follow live combat
// state so they work after a checkpoint and in a memory at the wall.
export function bossRead(b: BossView, hints: boolean): string {
  if (b.id === 'cantor') {
    const phase = cantorNames[b.phase] ?? '';
    if (!hints) return phase;
    if (b.open) return b.phase === 3 ? 'Silence · Open' : 'Chest open';
    if (b.phase === 3) return 'Sealed';
    if (b.attack === 'hymn_ring') return 'Hymn ring';
    if (b.attack === 'choir_beam') return 'Choir beam';
    return phase;
  }
  if (b.id !== 'sleeper') return '';
  if (b.planted) return 'Heart planted';
  if (!hints) return hillNames[b.phase] ?? '';
  if (b.phase === 3) return b.atCrown ? 'Plant the Heart' : 'Climb to crown';
  if (b.phase !== 1 && b.phase !== 2) return '';
  let total = 0, broken = 0, vent = false;
  for (const c of b.cores) {
    if (!c.id.startsWith(b.phase === 1 ? 'leg_' : 'chest_')) continue;
    total++;
    if (c.broken) broken++;
    else if (c.exposed) vent = true;
  }
  if (!total) return hillNames[b.phase];
  const part = b.phase === 1 ? 'Legs' : vent ? 'Open' : 'Chest';
  return `${part} · ${broken}/${total}`;
}
