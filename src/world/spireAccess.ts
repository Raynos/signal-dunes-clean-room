import { MASSIFS, POI } from './zone';

export const SPIRE_PLATFORM_RISE = 0.9;
export const SPIRE_MIDDLE_RISE = 0.7;
export const SPIRE_STAIR_DEPTH = 0.4;
export const SPIRE_STAIR_WIDTH = 3.05;
export const SPIRE_OUTER_KEY_REACH = 5.4;
export const PULPIT_TOP = MASSIFS.find(({ id }) => id === 'mesa_pulpit')!.top;

function access(id: string, face: number, steps: number, stairRise: number) {
  const centre = POI[id];
  const outer = 6.3 + steps * SPIRE_STAIR_DEPTH;
  const onFace = (run: number) => ({ x: centre.x + run * Math.sin(face), z: centre.z + run * Math.cos(face) });
  return { centre, face, steps, stairRise, outer, socket: { ...onFace(3.1), radius: 3.05 },
    foot: onFace(outer + 0.6), top: onFace(5.95), keyLanding: onFace(5.45) };
}

/** The live prompt, steps and compass share each stair and its visible bronze socket. */
export const MARROW_ACCESS = access('spire_wormgrave', 2.6, 15, 0.27);
export const GLASS_ACCESS = access('spire_glass', 3.9, 5, 0.21);
export const HIGH_ACCESS = access('spire_redwall', 5.2, 6, 0.185);
export const SPIRE_ACCESSES: readonly SpireAccess[] = [MARROW_ACCESS, GLASS_ACCESS, HIGH_ACCESS];
export type SpireAccess = ReturnType<typeof access>;

export function spireBase(approach: SpireAccess, height: number): number {
  return approach === HIGH_ACCESS && Math.abs(height - PULPIT_TOP) > 3 ? PULPIT_TOP : height;
}

export const MARROW_BONE_LINE = [
  [-129, -186], [-132, -181], [-134, -178], [-136, -175], [-139, -166], [-141, -157],
  [-136.5, -152.75], [-136.5, -146.25], [-132, -139], [-128, -134],
] as const;
