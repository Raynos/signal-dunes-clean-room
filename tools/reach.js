// Walk-reachability flood fill for look runs. Inject with shot.sh:  ./shot.sh - "$(cat tools/reach.js)" 0 =r "__reach.report()" 0
// Floods a 2.5 m grid from the player's feet over the real colliders (terrain + rock + props): steps up to 2 m per
// cell (about 39 degrees), drops up to 14 m, walls by a chest-height ray. No jumps, grapples, mounts or slides, so a
// spot it calls unreachable needs one of those (or is a bug). __reach.at(x, z) -> floor y or null;
// __reach.report() lists NPCs and interactables it could not walk to; __reach.map(x0, z0, x1, z1, step) draws a patch.
(() => {
  var S = 2.5, N = 201, H = 250, grp = ((0xffff << 16) | 3) >>> 0, W = G.physics;
  var fy = new Float32Array(N * N).fill(-999), q = new Int32Array(N * N), qh = 0, qt = 0;
  var ray = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: -1, z: 0 } };
  function cast(ox, oy, oz, dx, dy, dz, max) {
    ray.origin.x = ox; ray.origin.y = oy; ray.origin.z = oz; ray.dir.x = dx; ray.dir.y = dy; ray.dir.z = dz;
    var h = W.castRay(ray, max, true, undefined, grp);
    return h ? h.timeOfImpact : -1;
  }
  function idx(x, z) { return Math.round((z + H) / S) * N + Math.round((x + H) / S); }
  var p = G.motor.pos, si = idx(p.x, p.z);
  fy[si] = p.y; q[qt++] = si;
  var D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (qh < qt) {
    var i = q[qh++], ix = i % N, iz = (i / N) | 0, x = ix * S - H, z = iz * S - H, y = fy[i];
    for (var d = 0; d < 8; d++) {
      var jx = ix + D[d][0], jz = iz + D[d][1];
      if (jx < 1 || jz < 1 || jx >= N - 1 || jz >= N - 1) continue;
      var j = jz * N + jx;
      if (fy[j] > -998) continue;
      var nx = jx * S - H, nz = jz * S - H;
      var t = cast(nx, y + 2.0, nz, 0, -1, 0, 16);
      if (t < 0.05) continue; // nothing below, or the probe starts inside a wall
      var ny = y + 2.0 - t;
      var dx = nx - x, dz = nz - z, dy = ny - y, l = Math.hypot(dx, dy, dz);
      if (cast(x, y + 1.2, z, dx / l, dy / l, dz / l, l) >= 0) continue;
      if (cast(nx, ny + 0.3, nz, 0, 1, 0, 1.7) >= 0) continue; // no headroom
      fy[j] = ny; q[qt++] = j;
    }
  }
  function at(x, z) { var v = fy[idx(x, z)]; return v > -998 ? v : null; }
  function near(x, y, z, r) {
    var best = null;
    for (var a = -r; a <= r; a += S) for (var b = -r; b <= r; b += S) {
      var v = at(x + a, z + b);
      if (v !== null && (y === undefined || Math.abs(v - y) < 3.5)) best = v;
    }
    return best;
  }
  window.__reach = {
    cells: qt, at: at, near: near,
    report: function () {
      var miss = [];
      G.npcs.list.forEach(function (n) { if (near(n.pos.x, n.pos.y, n.pos.z, 5) === null) miss.push('npc ' + n.id + '@' + Math.round(n.pos.x) + ',' + Math.round(n.pos.y) + ',' + Math.round(n.pos.z)); });
      G.interact.list.forEach(function (n) { if (n.x === undefined) return; if (near(n.x, n.y, n.z, 5) === null) miss.push(n.id + '@' + Math.round(n.x) + ',' + Math.round(n.y || 0) + ',' + Math.round(n.z)); });
      return 'cells ' + qt + ' | unreachable: ' + (miss.join(' | ') || 'none');
    },
    map: function (x0, z0, x1, z1, st) {
      var rows = [];
      for (var z = z0; z <= z1; z += st) { var r = ''; for (var x = x0; x <= x1; x += st) r += at(x, z) !== null ? '#' : '.'; rows.push(String(z).padStart(5) + ' ' + r); }
      return rows.join('\n');
    },
  };
})()
