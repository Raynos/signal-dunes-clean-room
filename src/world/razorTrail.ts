/** Windward stone and packed sand on the existing northeast slope of the Razor. */
export const RAZOR_TRAIL = [[-156, 78], [-154, 76], [-152, 78], [-152, 96], [-154, 98], [-154, 124], [-160, 130]] as const;
export const RAZOR_TRAIL_HALF_WIDTH = 2.4;

/** The low contour from the Threadneedle runout to the bank above the Erg Spire. */
export const ERG_RUNOUT = [[-128, 116], [-126, 125], [-128, 133], [-130.7, 141.9], [-138, 150], [-149, 162], [-164, 179]] as const;

export function razorTrailDistance(x: number, z: number): number {
  if (x < -165 || x > -146 || z < 69 || z > 137) return Infinity;
  let best = Infinity;
  for (let i = 1; i < RAZOR_TRAIL.length; i++) {
    const [ax, az] = RAZOR_TRAIL[i - 1], [bx, bz] = RAZOR_TRAIL[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const qx = x - ax - t * dx, qz = z - az - t * dz;
    best = Math.min(best, qx * qx + qz * qz);
  }
  return Math.sqrt(best);
}
