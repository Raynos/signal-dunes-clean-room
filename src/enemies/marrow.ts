// Marrow's western approach runs below the landing. Cross the ash to the
// lanterns, take the same stair as the courier and turn around the needle.
// The approach never steers an active lunge, leap, charge or dive.
import { G } from '../core/g';
import { angleDelta } from '../core/math';
import { raycastWorld } from '../core/physics';
import { MARROW_ACCESS, marrowLandings, SPIRE_STAIR_WIDTH } from '../world/spireAccess';
import type { Enemy } from './enemy';
import { releaseToken } from './tokens';

const { centre, face, outer } = MARROW_ACCESS;
const nx = Math.sin(face), nz = Math.cos(face);
const edge = SPIRE_STAIR_WIDTH * 0.5;
const landing = 6.6;
const run = (x: number, z: number) => nx * x + nz * z;
const side = (x: number, z: number) => nz * x - nx * z;

export function underMarrow(x: number, z: number) {
  const u = x - centre.x, v = z - centre.z;
  return u * u + v * v < landing * landing || (
    Math.abs(side(u,v)) <= edge && run(u,v) > 6 && run(u,v) <= outer
  );
}

/** Read solid footing in the approach, including the rock beside the first tread. No second
 * approximation of the pitched octagons, partial burial or uneven treads. */
export function marrowFloor(x: number, z: number, sand: number): number {
  const u = x - centre.x, v = z - centre.z;
  if (u*u + v*v > (outer+1.8)**2) return sand;
  const y = marrowLandings.get(G.physics);
  if (y == null) return sand;
  const floor = raycastWorld(x, y + 3.4, z, 0, -1, 0, 13);
  return floor.hit ? Math.max(sand, floor.y) : sand;
}

/** Keep the solid shaft and the projecting socket clear even during a charge. */
export function marrowBlocked(e: Enemy, x: number, z: number) {
  const u = x - centre.x, v = z - centre.z;
  const r2 = u*u + v*v;
  if (r2 > 25 || !marrowLandings.has(G.physics)) return false;
  if (e.flyer && e.altitude > 2.5) return r2 < 2.1 ** 2;
  const margin = Math.min(0.57, e.radius * 0.72);
  return r2 < (2.1 + margin) ** 2 || (
    Math.abs(run(u,v) - 3.1) < .45 + margin && Math.abs(side(u,v)) < .65 + margin
  );
}

// Across the socket or through the riser a swing is still stopped by stone.
export function marrowCover(e: Enemy, px: number, py: number, pz: number) {
  if (!marrowLandings.has(G.physics) || (!underMarrow(e.pos.x,e.pos.z) && !underMarrow(px,pz))) return false;
  const hand = e.pos.y + e.height * .74;
  const x = px - e.pos.x, z = pz - e.pos.z, y = py + 1 - hand;
  const d = Math.hypot(x,y,z);
  return d > .2 && raycastWorld(e.pos.x,hand,e.pos.z,x/d,y/d,z/d,d-.15).hit;
}

export function climbMarrow(e: Enemy, px: number, pz: number) {
  const deck = marrowLandings.get(G.physics);
  if (e.flyer || !underMarrow(px,pz) || deck == null) return false;
  const x = e.pos.x - centre.x, z = e.pos.z - centre.z;
  const r = Math.hypot(x,z), a = Math.atan2(x,z);
  const f = run(x,z), s = side(x,z);
  let u: number, v: number;
  if (r > landing || (e.groundY < deck + .6 && Math.abs(s) < 1.3 && f > 0)) {
    const onto = angleDelta(a,face);
    const lane = (e.id % 3 - 1) * .66;
    const onStair = f > 6 && f < outer && Math.abs(s) < edge;
    if (onStair || r <= landing || (Math.abs(s) < 1.1 && f >= outer - .8)) {
      // On the treads. Let the normal brain commit if they meet us here.
      if (e.tdist < 2.45 && Math.abs(e.tdy) < 1.45) return false;
      u = nx * 3.99 + nz * lane;
      v = nz * 3.99 - nx * lane;
    } else if (Math.abs(onto) > .6) {
      const next = a + Math.sign(onto) * Math.min(.83, Math.abs(onto) - .18);
      u = Math.sin(next) * outer;
      v = Math.cos(next) * outer;
    } else {
      // Approach the foot from outside the high sides before cutting in.
      const off = f < outer - 1.1 ? Math.sign(s) * (edge + .65) : lane;
      u = nx * (outer + .65) + nz * off;
      v = nz * (outer + .65) - nx * off;
    }
  } else {
    const turn = angleDelta(a, Math.atan2(px - centre.x, pz - centre.z));
    if (Math.abs(turn) < .39 || e.tdist < 2.2) return false;
    const aroundSocket = f > 3 && Math.abs(s) < 1.45;
    const next = a + Math.sign(turn) * Math.min(aroundSocket ? .32 : .56, Math.abs(turn));
    const radius = aroundSocket ? 4.3 : 4.05;
    u = Math.sin(next) * radius;
    v = Math.cos(next) * radius;
  }
  if (e.token) releaseToken(e, .15);
  e.moveTo(centre.x + u, centre.z + v, Math.min(e.stats.run, r < landing ? 4 : 6.4), .8);
  return true;
}
