import { CHASSIS, WRECK_WAGON_LAYOUT, WRECK_WATER_CART } from '../world/wreckOpening';

const hulls = WRECK_WAGON_LAYOUT.map(w => ({
  x: WRECK_WATER_CART.x + w.dx, z: WRECK_WATER_CART.z + w.dz,
  c: Math.cos(w.yaw), s: Math.sin(w.yaw),
}));

// Sweep the whole step in the axes of the tilted cart. Contact at a
// corner is conservative by at most (sqrt(2)-1) times the body radius.
// Return the part of the step available before reaching the timber.
function free(u: number, v: number, du: number, dv: number, a: number, b: number) {
  let enter = 0, exit = 1;
  if (Math.abs(du) < 1e-9) {
    if (Math.abs(u) >= a) return 1;
  } else {
    const far = Math.sign(du) * a;
    enter = Math.max(enter, (-far-u) / du);
    exit = Math.min(exit, (far-u) / du);
  }
  if (Math.abs(dv) < 1e-9) {
    if (Math.abs(v) >= b) return 1;
  } else {
    const far = Math.sign(dv) * b;
    enter = Math.max(enter, (-far-v) / dv);
    exit = Math.min(exit, (far-v) / dv);
  }
  return enter < exit ? enter : 1;
}

export function wreckTravel(x: number, z: number, tx: number, tz: number, r: number) {
  const dx = tx-x, dz = tz-z;
  let t = 1;
  for (const w of hulls) {
    const { c,s } = w, px = x-w.x, pz = z-w.z;
    t = Math.min(t, free(c*px-s*pz, s*px+c*pz, c*dx-s*dz, s*dx+c*dz, CHASSIS.hx+r, CHASSIS.hz+r));
  }
  return t;
}

const signs = [-1,1];
const corner = { x:0, z:0 };

/** Pick the shorter side of the first chassis in the way. The hulls are
 * well separated. At most two corners on a rectangle are needed, and the
 * next cart can be considered again after rounding the first. */
export function skirtWreck(x: number, z: number, tx: number, tz: number, r: number) {
  const dx = tx-x, dz = tz-z, a = CHASSIS.hx+r, b = CHASSIS.hz+r;
  let nearest = 1;
  for (const w of hulls) {
    const { c,s } = w, px = x-w.x, pz = z-w.z;
    const u = c*px-s*pz, v = s*px+c*pz, du = c*dx-s*dz, dv = s*dx+c*dz;
    const t = free(u,v,du,dv,a,b);
    if (t >= nearest) continue;
    nearest = t;
    let gu = u+du, gv = v+dv;
    // A player flush against the rail is closer to the box than the
    // skitter can stand. Aim for the near face on the player's side.
    if (Math.abs(gu)<a && Math.abs(gv)<b) {
      if (a-Math.abs(gu) < b-Math.abs(gv)) gu = gu<0 ? -a : a;
      else gv = gv<0 ? -b : b;
    }
    let cu = gu, cv = gv, best = Infinity;
    if (free(u,v,gu-u,gv-v,a,b) < 1-1e-7) {
      for (const i of signs) for (const j of signs) {
        if (i*u < a && j*v < b) continue;
        const h = i*a, k = j*b;
        const end = i*gu >= a || j*gv >= b ? Math.hypot(h-gu,k-gv)
          : Math.min(i*gu <= -a ? 2*a+Math.hypot(h+gu,k-gv) : Infinity,
                     j*gv <= -b ? 2*b+Math.hypot(h-gu,k+gv) : Infinity);
        const d = Math.hypot(u-h,v-k) + end;
        if (d >= best) continue;
        best = d;
        // Leave space for the sideways momentum as the legs change direction.
        cu = h+i*.19;
        cv = k+j*.19;
      }
    }
    corner.x = w.x+c*cu+s*cv;
    corner.z = w.z-s*cu+c*cv;
  }
  return nearest < 1 ? corner : null;
}
