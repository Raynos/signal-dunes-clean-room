import { G } from '../core/g';
import type { UndercroftLayout } from './layout';

export const VOICE_LABEL: Record<string, string> = { erg: 'Erg', marrow: 'Marrow', glass: 'Glass', high: 'High', fifth: 'empty socket' };
const TONE: Record<string, number> = { erg: 0.78, marrow: 1, glass: 1.32, high: 1.56 };
const COLOR: Record<string, number> = { erg: 0xeab772, marrow: 0xffe6b8, glass: 0x8fd8ff, high: 0xc7b4ff };
const READING = [
  'The frieze reads from the dunes toward the mountains. Each raised glyph carries to the next road.',
  'The echo climbs back the way the Voices came down. Follow the high mark first, then the falling pulses.',
  'The four carved mouths face an empty socket. Their loose dust leans toward the hollow.',
];

/** A chime strikes from an actual socket; the silent fifth has only dust and a pause. */
export class UndercroftSignals {
  readonly counterweight: { x: number; y: number; z: number; level: number };
  note: { id: string; x: number; y: number; z: number; age: number; muted: boolean } | null = null;
  private t = 0;
  private sequence: { chord: number; next: number } | null = null;
  private silenceT = 0;
  private readonly orders: string[][];
  private readonly misses = [0, 0, 0];

  constructor(private readonly layout: UndercroftLayout) {
    this.counterweight = { ...layout.points.counterweight, level: 0 };
    this.orders = [1, 2, 3].map((n) => layout.chimes.filter((slot) => slot.chord === n).sort((a, b) => a.order - b.order).map((slot) => slot.voice));
  }

  get silence(): boolean { return this.silenceT > 0; }

  clues(chord: number): string[] {
    const order = this.orders[chord - 1];
    if (!order) return [];
    const text = [READING[chord - 1]];
    if (this.misses[chord - 1] >= 2) text.push(`Sketch: ${order.map((v) => VOICE_LABEL[v]).join(' → ')}.`);
    return text;
  }

  replay(chord: number): boolean {
    if (!this.orders[chord - 1]) return false;
    this.sequence = { chord, next: 0 };
    this.t = 0;
    G.events?.emit('ui:toast', { text: this.clues(chord).at(-1)!, kind: 'info' });
    return true;
  }

  strike(id: string): void {
    const ch = this.layout.chimes.find((c) => c.id === id);
    if (!ch) return;
    const { x, y, z, voice } = ch;
    const silent = voice === 'fifth';
    this.note = { id, x, y, z, age: 0, muted: silent };
    if (silent) {
      this.silenceT = Math.max(this.silenceT, 2.3);
      G.events?.emit('fx:spawn', { kind: 'sand_puff', x, y: y + 0.18, z, scale: 0.7 });
      return;
    }
    G.audio?.play('town_chime', { x, y: y + 1.15, z, pitch: TONE[voice], vol: 0.68 });
    G.events?.emit('fx:spawn', { kind: 'signal', x, y: y + 1.2, z, scale: 0.55, color: COLOR[voice] });
  }

  wrong(id?: string): void {
    const c = id ? this.layout.chimes.find((ch) => ch.id === id) : undefined;
    if (!c) return;
    this.misses[c.chord - 1]++;
    const last = this.misses[c.chord - 1] === 2 ? ' A sketch is now in the journal.' : '';
    G.events?.emit('ui:toast', { text: `The return breaks at ${VOICE_LABEL[c.voice]}.${last}`, kind: 'info' });
  }

  holdSilence(): void { this.silenceT = Math.max(this.silenceT, 3); }

  update(dt: number, solved: readonly boolean[]): void {
    this.silenceT = Math.max(0, this.silenceT - dt);
    if (this.note) { this.note.age += dt; if (this.note.age > 1.5) this.note = null; }
    const n = solved.filter(Boolean).length;
    this.counterweight.level = n;
    const stops = [this.layout.points.counterweight.y, -49.5, -64.3, -79.2];
    this.counterweight.y += (stops[n] - this.counterweight.y) * (1 - Math.exp(-1.4 * dt));
    if (!this.sequence) return;
    this.t -= dt;
    if (this.t > 0) return;
    const { chord, next } = this.sequence;
    const voice = this.orders[chord - 1][next];
    if (!voice) { this.sequence = null; return; }
    this.strike(`uc_chime_${chord}_${voice}`);
    this.sequence.next++;
    this.t = chord === 2 ? 1.02 : 0.84;
  }

  serialize(): unknown { return [...this.misses]; }
  load(data: unknown): void {
    this.sequence = null;
    this.note = null;
    this.silenceT = 0;
    for (let i = 0; i < 3; i++) this.misses[i] = Array.isArray(data) && Number.isFinite(data[i]) ? Math.max(0, data[i]) : 0;
  }
}
