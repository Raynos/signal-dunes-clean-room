import { G } from '../core/g';
import type { LoopHandle } from '../core/contracts';
import type { Vec3Like } from '../core/events';
import type { Wake } from '../combat/wakes';
import type { Warning } from '../enemies/director';

type Tell = readonly [sound: string, caption: string, range: number];
const claw: Tell = ['tell_claw', 'Claws scrape the sand', 49];
const shell: Tell = ['tell_shell', 'Shell and claw scraping', 84];
const fin: Tell = ['tell_fin', 'Sand rolling under the fin', 77];
const wing: Tell = ['tell_wing', 'Wings folding for a dive', 91];
const hoof: Tell = ['tell_hoof', 'Hooves setting for a charge', 84];
const snort: Tell = ['tell_snort', 'A snort before the charge', 70];
const stone: Tell = ['tell_stone', 'Stone grinding before a strike', 70];
const hand: Tell = ['tell_human', 'A sharp breath and drawn steel', 56];
const prism: Tell = ['tell_prism', 'Glass gathering a charge', 91];
const draw: Tell = ['tell_draw', 'A weapon drawn taut', 91];

const BY_KIND: Record<string, Tell> = {
  axle_cut: ['tell_axle', 'Two clicks before the rush', 49],
  shell_cut: shell, shell_rake: claw, shell_buckle: ['tell_buckle', 'Shell flexing under pressure', 84],
  fin_charge: fin, fin_fork: fin, fin_return: ['tell_fin', 'The fin turns under the sand', 77],
  rusk_pass: hoof, rusk_hook: ['tell_saddle', 'An iron hook shifts in the saddle', 77],
  rusk_heel: ['tell_saddle', 'Rusk draws his heel back', 70],
  rusk_feint: ['tell_rusk_feint', 'Rusk draws breath and shuts his guard', 77],
  rusk_return: ['tell_saddle', 'Rusk shifts his weight', 77],
  stoop: wing, dive: wing, swoop: wing, pack_pounce: ['tell_hound', 'A pack growl gathers', 70],
  snap: ['tell_hound', 'A jackal snaps its jaws', 70], charge: snort, recharge: snort,
  prism_charge: prism, listener_pulse: ['tell_listener', 'A hollow pulse from the Listeners', 105],
  deadeye_glint: ['tell_glint', 'The rifle lock clicks twice', 112],
  aimshot: ['tell_glint', 'A rifle bolt closes', 104],
  javelin: draw, ambush: fin, rockslam: stone,
  pulses: ['tell_echo_volley', 'The Echo gathers three notes', 84],
  ring: ['tell_echo_ring', 'Sound spreading across the floor', 84],
};

const BY_BODY: Record<string, Tell> = {
  crawler: claw, hound: ['tell_hound', 'A jackal gathers to leap', 70], flyer: wing, humanoid: hand, shooter: draw, rider: hoof,
  brute: stone, charger: snort, burrower: fin, caster: prism,
};

export function threatTell(kind: string, archetype?: string): Tell {
  return BY_KIND[kind] ?? BY_BODY[archetype ?? ''] ?? hand;
}

type WakeVoice = { edge: LoopHandle | null; lee: LoopHandle | null; clipped: boolean; };

export function wakePoint(wake: Pick<Wake, 'rows' | 'step' | 'cols' | 'base' | 'rise'>, travelled: number): Vec3Like {
  const row = Math.max(0, Math.min(wake.rows, Math.round(travelled / wake.step)));
  const center = row * (wake.cols + 1) + Math.floor(wake.cols / 2);
  const offset = center * 3;
  return { x: wake.base[offset], y: wake.base[offset + 1] + wake.rise[center], z: wake.base[offset + 2] };
}

/** These sounds follow the owning gameplay decision and the same cooled terrain strip as the motor. */
export class FieldAudio {
  private told = new WeakSet<Warning>();
  private wakes = new Map<number, WakeVoice>();

  update(listener: Vec3Like, warnings: readonly Warning[], wakes: readonly Wake[]) {
    for (const tell of warnings) {
      if (this.told.has(tell) || tell.remaining < .065) continue;
      const enemy = G.actors?.get?.(tell.source);
      const [sound, caption, range] = threatTell(tell.kind, enemy && 'archetype' in enemy ? String(enemy.archetype) : undefined);
      if (Math.hypot(tell.x - listener.x, tell.y - listener.y, tell.z - listener.z) >= range) continue;
      this.told.add(tell);
      const scale = Math.min(1.15, Math.max(.82, .96 / Math.max(.48, tell.duration)));
      G.audio.play(sound, { x: tell.x, y: tell.y, z: tell.z, pitch: scale, vol: .92 });
      G.ui?.hud?.caption?.(caption, tell, 'danger');
    }

    for (const [id, voice] of this.wakes) {
      if (wakes.some((w) => w.id === id)) continue;
      voice.edge?.stop(.09);
      voice.lee?.stop(.18);
      this.wakes.delete(id);
    }
    for (const wake of wakes) this.wake(wake, listener);
  }

  private wake(wake: Wake, listener: Vec3Like) {
    const { cut } = wake;
    const dx = listener.x - cut.x, dz = listener.z - cut.z;
    const closest = Math.max(0, Math.min(wake.tip - .6, dx * wake.dx + dz * wake.dz));
    const moving = wake.tip < wake.length;
    const front = wakePoint(wake, wake.tip);
    const behind = wakePoint(wake, closest);
    const edgeRange = Math.hypot(front.x - listener.x, front.y - listener.y, front.z - listener.z);
    const leeRange = Math.hypot(behind.x - listener.x, behind.y - listener.y, behind.z - listener.z);
    const cutting = !!cut.onContact && !wake.contacted;
    let voice = this.wakes.get(wake.id);
    if (!voice) {
      if (edgeRange > 74 && leeRange > 30) return;
      voice = { edge: null, lee: null, clipped: false };
      this.wakes.set(wake.id, voice);
    }
    if (moving && cutting && edgeRange < 74) {
      if (!voice.edge) {
        voice.edge = G.audio.loop('wake_edge', `wake-edge:${wake.id}`, { ...front, vol: 0 });
        if (edgeRange < 29) G.ui?.hud?.caption?.('The cutting edge of the wake', front);
      }
      voice.edge.setPos(front.x, front.y, front.z);
      voice.edge.set(Math.min(1.08, .49 + wake.height * .3), Math.min(1.55, .75 + wake.speed * .019));
    } else if (voice.edge) {
      voice.edge.stop(.075);
      voice.edge = null;
    }
    if (!moving && wake.clipped && !voice.clipped) {
      voice.clipped = true;
      if (edgeRange < 43) G.audio.play('wake_stop', { ...front, vol: Math.min(.9, .24 + wake.height * .42) });
    }
    const cooling = Math.max(0, 1 - (wake.age - closest / wake.speed) / wake.linger);
    if (leeRange < 31 && cooling > .035 && wake.tip > .4) {
      voice.lee ??= G.audio.loop('wake_lee', `wake-lee:${wake.id}`, { ...behind, vol: 0 });
      voice.lee.setPos(behind.x, behind.y, behind.z);
      voice.lee.set(cooling * (cut.kind === 'shallow' || cut.kind === 'echo' ? .32 : .74), .89 + wake.speed * .009);
    } else if (voice.lee) {
      voice.lee.stop(.14);
      voice.lee = null;
    }
  }
}
