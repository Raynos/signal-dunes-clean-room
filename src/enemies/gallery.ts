// The two long flights run in opposite directions. A pursuit has to
// go around the solid side of the flight before committing on the tiles.
import { G } from '../core/g';
import type { Ramp } from '../dungeon/layout';
import type { Enemy } from './enemy';
import { releaseToken } from './tokens';
import { ctx } from './util';

export function galleryStair(e: Enemy): Ramp | undefined {
  const room = e.tag === 'uc_loft' ? 'loft' : e.tag === 'uc_stair' ? 'stair' : '';
  return room && G.dungeon?.inside ? G.dungeon.layout?.ramps?.find((r: Ramp) => r.room === room) : undefined;
}

function steer(e: Enemy, x: number, z: number): true {
  if (e.token) releaseToken(e, .16);
  e.moveTo(x, z, e.stats.run, .7);
  return true;
}

export function turnGallery(e: Enemy): boolean {
  const flight = galleryStair(e);
  if (!flight) return false;
  if (e.bs.dropSpeed) {
    if (e.token) releaseToken(e, .16);
    e.stop();
    return true;
  }
  const { x0, x1, y0, y1, z0, w } = flight;
  const sign = Math.sign(x1 - x0);
  const onHead = e.groundY > y0 - .7 && (e.pos.x - x0) * sign <= .1;
  const toHead = ctx.py > y0 - .7 && (ctx.px - x0) * sign <= .1;
  const from = onHead || (e.pos.z - z0) * sign < w / 2;
  const to = toHead || (ctx.pz - z0) * sign < w / 2;

  // The upper landing of the Echoing Stair fills the room width.
  // Round its corner on the stone, not in the air over the tiles.
  if (onHead && !toHead && Math.abs(e.pos.z - z0) > w / 2 - .8)
    return steer(e, x0 - sign * 1.2, z0);
  if (from === to) {
    if (from && toHead && !onHead && Math.abs(ctx.pz - z0) > w / 2 - .8)
      return steer(e, x0 - sign * 1.2, z0);
    // No shield rush up a steep run before the player is in reach.
    if (from && e.baseId === 'warden' && Math.abs(e.groundY - ctx.py) > 2.3)
      return steer(e, ctx.px, ctx.pz);
    return false;
  }
  if (ctx.py - y1 < 1.4 && e.groundY - y1 < 1.4 &&
      (e.pos.x - x1) * sign > -1.3 && (ctx.px - x1) * sign > -1.3) return false;

  // Turn across the stair only once the body is beyond the last riser.
  const onRamp = (e.pos.x - x1) * sign > .22 ? to : from;
  return steer(e, x1 + sign * 1.25, z0 + (onRamp ? 0 : sign * (w / 2 + 1.46)));
}
