import { RUSK_HIGH, RUSK_LOW } from '../combat/duelPose';
import type { Enemy } from '../enemies/enemy';

// Describe the motion the player can already see. A feint shares its
// opening caption with the low attack until hand or heel gives it away.
const motions: Readonly<Record<string, string>> = {
  shell_cut: 'Bank rising', shell_rake: 'Claw rake', shell_buckle: 'Shell slam',
  axle_cut: 'Low cut', bite: 'Bite', pounce: 'Pounce', ambush: 'Sand burst',
  sandkick: 'Sand fan', headbutt: 'Headbutt', rockslam: 'Stone slam',
  fin_charge: 'Fin rush', fin_fork: 'Split wake', fin_return: 'Return pass',
  prism_charge: 'Lightning fork', listener_pulse: 'Listener pulse',
  rusk_pass: 'Riding charge', rusk_hook: 'Turning charge', rusk_return: 'Thrust',
  deadeye_glint: 'Rim glint', pack_pounce: 'Pack leap', aimshot: 'Glint',
  charge: 'Charge', recharge: 'Return charge', lance: 'Mounted pass',
  sweep: 'Sweep', slam: 'Slam', rush: 'Rush', toss: 'Horn toss',
  cut1: 'Cut', cut2: 'Backhand', heavy: 'Heavy cut', riposte: 'Riposte',
  leap: 'Leap', snap: 'Snap', swoop: 'Swoop', stoop: 'Plunge', dive: 'Dive',
  ring: 'Echo ring', pulses: 'Echo volley', bash: 'Bash', javelin: 'Throw',
};

export type AttackRead = { phase: '' | 'windup' | 'active' | 'opening'; label: string; fill: number };

// Reuse one output per HUD. Durations belong to the current enemy, including
// rank, long windups, shortened recoveries and early interruptions.
export function readAttack(out: AttackRead, enemy: Partial<Enemy>, hints: boolean) {
  out.phase = '';
  out.label = '';
  out.fill = 0;
  const a = enemy.atk;
  if (!a || !enemy.atkPh || !enemy.alive || !enemy.windupDur) return;
  if (enemy.atkPh === 3) {
    const saddle = enemy.mounted && enemy.saddleOpen;
    if (!enemy.weak?.active && !saddle) return;
    const length = Number.isFinite(enemy.recoverOverride) ? enemy.recoverOverride! : a.recover / (enemy.atkSpeed || 1);
    if (!(length > 0)) return;
    out.phase = 'opening';
    out.fill = Math.max(0, 1 - (enemy.atkT ?? 0) / length);
    if (hints) out.label = saddle ? 'Saddle exposed'
      : a.id === 'shell_cut' || a.id === 'shell_rake' || a.id === 'shell_buckle' ? 'Seam exposed'
      : a.id === 'listener_pulse' || a.id === 'prism_charge' ? 'Core exposed' : 'Weak point open';
    return;
  }
  out.phase = enemy.atkPh === 1 ? 'windup' : 'active';
  out.fill = enemy.atkPh === 1 ? Math.min(1, (enemy.atkT ?? 0) / Math.max(.001, enemy.windupDur(a))) : 1;
  if (!hints) return;
  // Rusk can be caught in the air or on the way past while his pass is
  // still dangerous. Keep the active bar until he starts to recover.
  if (enemy.atkPh === 2 && enemy.mounted && enemy.saddleOpen && (a.id === 'rusk_pass' || a.id === 'rusk_hook')) {
    out.label = 'Saddle exposed';
    return;
  }
  const high = a.id === 'rusk_feint';
  out.label = high || a.id === 'rusk_heel'
    ? out.fill < (high ? RUSK_HIGH : RUSK_LOW) ? 'Two steps' : high ? 'High snap' : 'Heel stamp'
    : motions[a.id] ?? '';
}
