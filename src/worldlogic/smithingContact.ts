import { Vector3 } from 'three';
import { G } from '../core/g';
import { BRASK_ANVIL, BRASK_FURNACE } from '../world/townTrades';
import type { Npc } from './npcs';

/** Follow the steel striking face over the billet. The hand can pass its
 * upper lift between pulses, so use successive positions at the actual
 * animation cadence rather than a separate sound timer. */
export class SmithingContact {
  private readonly tip = new Vector3();
  private readonly previous = new Vector3();
  private above = false;

  reset(): void {
    this.above = false;
  }

  update(actor: Npc | undefined): void {
    if (actor?.task !== 'tend_forge' || actor.path.moving || G.dialog?.npcId === actor.def.id ||
        !actor.body?.point('tool_tip', this.tip)) {
      this.reset();
      return;
    }

    const floor = G.terrain.heightAt(BRASK_FURNACE.x, BRASK_FURNACE.z) + BRASK_ANVIL.surface;
    const contact = floor + .039;
    if (this.above && this.previous.y > contact && this.tip.y <= contact) {
      this.above = false;
      const t = (this.previous.y - contact) / (this.previous.y - this.tip.y);
      const x = this.previous.x + (this.tip.x - this.previous.x) * t;
      const z = this.previous.z + (this.tip.z - this.previous.z) * t;
      if (Math.abs(x - BRASK_ANVIL.strikeX) < .096 && Math.abs(z - BRASK_ANVIL.strikeZ) < .20) {
        G.events.emit('story:cue', { id: 'brask_strike' });
        if (G.camera?.position.distanceToSquared(this.tip) < 18 ** 2) {
          G.events.emit('fx:spawn', { kind: 'spark', x, y: floor + .027, z, scale: .31, dx: .16, dy: .71, dz: -.42 });
        }
      }
    }
    if (this.tip.y > floor + .161) this.above = true;
    this.previous.copy(this.tip);
  }
}
