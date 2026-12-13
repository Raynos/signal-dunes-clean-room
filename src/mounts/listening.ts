// The rider sees a flick, then a smaller turn of the muzzle. Listen to
// moving bodies, never dust emitters. A Greyfin decoy has no body under it.
import type { Actor } from '../entities/actor';
import type { Vector3 } from 'three';
import { clamp01, smoothstep } from '../core/math';

type Source = Pick<Actor, 'alive' | 'remove' | 'id' | 'kind' | 'pos' | 'vel'> & {
  buried?: number;
  headPos?: Vector3;
  surfaced?: number;
};

export class Listening {
  private source = -1;
  private last = -1;
  private wait = 0;
  private age = 2;
  private side = 0;
  private next = 0;
  private heard = 0;

  quiet() {
    this.source = this.last = -1;
    this.wait = this.next = this.heard = this.side = 0;
    this.age = 2;
  }

  // Negative on the animal's left, positive on its right. A second sound
  // needs its own clear beat before either ear can turn again.
  update(dt:number, pos:Vector3, yaw:number, actors:readonly Source[]) {
    this.age += dt;
    this.next -= dt;
    this.wait -= dt;
    if (this.next <= 0) {
      this.next = .065;
      let best = 1;
      let found: Source | undefined;
      for (const a of actors) {
        if (!a.alive || a.remove) continue;
        const singer = a.kind === 'singer';
        if (singer) {
          if ((a.surfaced ?? 1) > .12 || !a.headPos || a.headPos.y >= a.pos.y - .22) continue;
        } else if (a.kind !== 'enemy' || (a.buried ?? 0) <= .5) continue;
        if (a.vel.x*a.vel.x + a.vel.z*a.vel.z < .16) continue;
        const x = a.pos.x-pos.x, z = a.pos.z-pos.z, y = a.pos.y-pos.y;
        const range = singer ? 42 : 23;
        const d = (x*x + z*z + y*y*2.7) / (range*range);
        const score = a.id === this.source ? d*.82 : d;
        if (d < 1 && score < best) { best = score; found = a; }
      }
      this.source = found?.id ?? -1;
      if (found && this.age > .56 && (this.wait <= 0 || found.id !== this.last)) {
        const x = found.pos.x-pos.x, z = found.pos.z-pos.z;
        this.side = x*Math.cos(yaw)-z*Math.sin(yaw) < 0 ? -1 : 1;
        this.age = 0;
        this.last = this.source;
        this.wait = 1.8;
        this.heard = .74 + .26*clamp01(1-best);
      }
    }
    const t = this.age;
    if (t > .52) return 0;
    const twitch = smoothstep(0,.066,t)*(1-smoothstep(.082,.21,t));
    const hold = smoothstep(.162,.255,t)*(1-smoothstep(.302,.52,t));
    return this.side*this.heard*(twitch + .64*hold);
  }
}
