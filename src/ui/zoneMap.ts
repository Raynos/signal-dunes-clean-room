// The zone drawn as a hand-inked chart: hillshaded parchment, biome washes, contour lines, roads.
// Shared by the minimap and the full map screen. Also owns fog-of-discovery and known POIs.

import { G } from '../core/g';
import { BIOMES, MASSIFS, POIS, ROADS, SLEEPER, ZONE_HALF, ZONE_SIZE, type PoiDef } from '../world/zone';
import { ICONS, iconKey } from './icons';

const N = 512;
const FOG_N = 50;
const FOG_CELL = ZONE_SIZE / FOG_N;
const FOG_TEXTURE = 192;

const BIOME_RGB: Record<string, [number, number, number]> = {
  erg: [226, 198, 150], oasis: [170, 179, 135], wormgrave: [174, 158, 141], glass: [227, 225, 208],
  redwall: [199, 154, 128], sleeper: [160, 158, 149], road: [214, 190, 152],
};

/** Icon paths cached as Path2D lists for canvas drawing (stroke; `f` = fill). */
const pathCache = new Map<string, { p: Path2D; fill: boolean; thin: boolean }[]>();
function iconPaths(name: string) {
  const key = iconKey(name);
  let list = pathCache.get(key);
  if (list) return list;
  list = [];
  const src = ICONS[key];
  const re = /<(path|circle)([^>]*)\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const attrs = m[2];
    const cls = /class="([^"]*)"/.exec(attrs)?.[1] ?? '';
    let p: Path2D;
    if (m[1] === 'path') p = new Path2D(/ d="([^"]*)"/.exec(attrs)![1]);
    else {
      p = new Path2D();
      const cx = +/cx="([^"]*)"/.exec(attrs)![1], cy = +/cy="([^"]*)"/.exec(attrs)![1], r = +/ r="([^"]*)"/.exec(attrs)![1];
      p.arc(cx, cy, r, 0, Math.PI * 2);
    }
    list.push({ p, fill: cls === 'f', thin: cls === 'd' });
  }
  pathCache.set(key, list);
  return list;
}

/** Draw a 24-unit icon centred at (x, y) with a pixel size. */
export function drawIcon(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, color: string, halo = 'rgba(20,14,6,0.85)') {
  const s = size / 24;
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const list = iconPaths(name);
  if (halo) {
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4.2;
    for (const it of list) if (!it.thin) ctx.stroke(it.p);
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (const it of list) {
    if (it.fill) ctx.fill(it.p);
    else {
      ctx.lineWidth = it.thin ? 1 : 1.9;
      ctx.stroke(it.p);
    }
  }
  ctx.restore();
}

export const POI_COLOR: Record<string, string> = {
  town: '#f8e9c6', spire: '#9fe0ff', vista: '#f8cd6a', oasis: '#bfe9a0', ruin: '#e6d2a8', camp: '#f3c79a', cave: '#d8c8b0',
  dungeon: '#d6b8ff', landmark: '#f0deb4', elite: '#ff9a84', secret: '#f8cd6a', boss: '#ff7a5e', gate: '#e6d2a8',
};

export class ZoneMap {
  readonly canvas = document.createElement('canvas');
  private readonly surveyCanvas = document.createElement('canvas');
  private readonly fogCanvas = document.createElement('canvas');
  private readonly surveyFog = document.createElement('canvas');
  readonly fog = new Uint8Array(FOG_N * FOG_N);
  readonly discovered = new Set<string>();
  private fogDirty = true;
  private built = false;
  /** Bumped whenever fog or discoveries change (screens redraw). */
  version = 0;

  constructor() {
    this.canvas.width = this.canvas.height = N;
    this.surveyCanvas.width = this.surveyCanvas.height = N;
    this.fogCanvas.width = this.fogCanvas.height = FOG_TEXTURE;
    this.surveyFog.width = this.surveyFog.height = FOG_TEXTURE;
    for (const p of POIS) if (p.known) this.discovered.add(p.id);
  }

  /** Paint the chart from the terrain. ~40 ms; call once the terrain exists. */
  build() {
    const t = G.terrain;
    if (!t || this.built) return;
    this.built = true;
    const ctx = this.canvas.getContext('2d')!;
    const img = ctx.createImageData(N, N);
    const d = img.data;
    const H = new Float32Array((N + 1) * (N + 1));
    const step = ZONE_SIZE / N;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = t.heightAt(-ZONE_HALF + i * step, -ZONE_HALF + j * step);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = -ZONE_HALF + (i + 0.5) * step, z = -ZONE_HALF + (j + 0.5) * step;
        const h = H[j * (N + 1) + i];
        const hx = (H[j * (N + 1) + i + 1] - h) / step;
        const hz = (H[(j + 1) * (N + 1) + i] - h) / step;
        // light from the north-west, low: long dune shadows like an etching
        let sh = 0.5 + (-hx * 0.62 - hz * 0.62) * 0.95;
        sh = Math.max(0, Math.min(1, sh));
        const b = t.biomeAt(x, z);
        const c = BIOME_RGB[b] ?? BIOME_RGB.erg;
        const surf = t.surfaceAt(x, z);
        let r = c[0], g = c[1], bl = c[2];
        if (surf === 'rock') { r = r * 0.82; g = g * 0.76; bl = bl * 0.72; }
        if (surf === 'water') { r = 96; g = 150; bl = 170; sh = 0.6; }
        const slope = Math.hypot(hx, hz);
        const k = 0.72 + sh * 0.42 - Math.min(0.19, slope * 0.09);
        // contour lines every 8 m
        const band = h / 8;
        const f = Math.abs(band - Math.round(band));
        const line = slope > 0.02 ? Math.max(0, 1 - f / (0.02 + slope * 0.11)) : 0;
        const ink = 1 - line * 0.28;
        // paper grain
        const n = ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1 + 1) % 1;
        const gr = 0.97 + n * 0.06;
        const o = (j * N + i) * 4;
        d[o] = Math.min(255, r * k * ink * gr);
        d[o + 1] = Math.min(255, g * k * ink * gr);
        d[o + 2] = Math.min(255, bl * k * ink * gr * 0.98);
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // ---- ink work on top ----
    const w2c = (v: number) => ((v + ZONE_HALF) / ZONE_SIZE) * N;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // massif rims
    for (const m of MASSIFS) {
      ctx.save();
      ctx.translate(w2c(m.x), w2c(m.z));
      ctx.rotate(m.rot);
      const rx = (m.rx / ZONE_SIZE) * N * 0.92, rz = (m.rz / ZONE_SIZE) * N * 0.92;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, rz, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120,70,40,0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,34,18,0.6)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // hachures down the cliff
      ctx.strokeStyle = 'rgba(60,34,18,0.38)';
      ctx.lineWidth = 0.8;
      const n = Math.round((rx + rz) * 0.9);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        ctx.moveTo(ca * rx * 1.03, sa * rz * 1.03);
        ctx.lineTo(ca * (rx + 3.2), sa * (rz + 3.2));
      }
      ctx.stroke();
      ctx.restore();
    }
    // the Sleeper: a darker brooding wash
    const sg = ctx.createRadialGradient(w2c(SLEEPER.x), w2c(SLEEPER.z), 4, w2c(SLEEPER.x), w2c(SLEEPER.z), (SLEEPER.baseR / ZONE_SIZE) * N);
    sg.addColorStop(0, 'rgba(50,34,30,0.42)');
    sg.addColorStop(1, 'rgba(50,34,30,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, N, N);
    // roads: twin dashed ink lines
    for (const road of ROADS) {
      const pts = road.pts;
      const path = new Path2D();
      path.moveTo(w2c(pts[0][0]), w2c(pts[0][1]));
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, mz = (pts[i][1] + pts[i + 1][1]) / 2;
        path.quadraticCurveTo(w2c(pts[i][0]), w2c(pts[i][1]), w2c(mx), w2c(mz));
      }
      const last = pts[pts.length - 1];
      path.lineTo(w2c(last[0]), w2c(last[1]));
      ctx.strokeStyle = 'rgba(244,230,196,0.75)';
      ctx.lineWidth = 3.6;
      ctx.setLineDash([]);
      ctx.stroke(path);
      ctx.strokeStyle = 'rgba(78,50,24,0.8)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([5, 3.5]);
      ctx.stroke(path);
    }
    ctx.setLineDash([]);
    this.surveyCanvas.getContext('2d')!.drawImage(this.canvas, 0, 0);
    // biome names, lettered like a chart
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const b of Object.values(BIOMES)) {
      if (b.id === 'oasis') continue;
      ctx.save();
      ctx.translate(w2c(b.x), w2c(b.z) + (b.id === 'sleeper' ? 62 : 0));
      ctx.rotate(b.id === 'erg' ? -0.2 : b.id === 'glass' ? 0.16 : b.id === 'wormgrave' ? 0.12 : 0);
      ctx.font = 'italic 650 15px "Cormorant Garamond", Georgia, serif';
      const label = b.name.toUpperCase().split('').join(' ');
      ctx.strokeStyle = 'rgba(240,226,190,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = 'rgba(58,36,18,0.72)';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
    // border
    ctx.strokeStyle = 'rgba(58,36,18,0.8)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, N - 3, N - 3);
    ctx.lineWidth = 0.8;
    ctx.strokeRect(6, 6, N - 12, N - 12);
    this.version++;
  }

  /** Lift the fog around a point. Returns true if anything new was revealed. */
  reveal(x: number, z: number, r = 46): boolean {
    let changed = false;
    const c0 = Math.max(0, Math.floor((x - r + ZONE_HALF) / FOG_CELL)), c1 = Math.min(FOG_N - 1, Math.floor((x + r + ZONE_HALF) / FOG_CELL));
    const r0 = Math.max(0, Math.floor((z - r + ZONE_HALF) / FOG_CELL)), r1 = Math.min(FOG_N - 1, Math.floor((z + r + ZONE_HALF) / FOG_CELL));
    for (let j = r0; j <= r1; j++) {
      for (let i = c0; i <= c1; i++) {
        const cx = -ZONE_HALF + (i + 0.5) * FOG_CELL, cz = -ZONE_HALF + (j + 0.5) * FOG_CELL;
        const dd = Math.hypot(cx - x, cz - z);
        const v = dd < r * 0.7 ? 255 : dd < r ? Math.round(255 * (1 - (dd - r * 0.7) / (r * 0.3))) : 0;
        const o = j * FOG_N + i;
        if (v > this.fog[o]) {
          this.fog[o] = v;
          changed = true;
        }
      }
    }
    if (changed) {
      this.fogDirty = true;
      this.version++;
    }
    return changed;
  }

  /** Take fog and found POIs from an outside source of truth (worldlogic's Discovery: same 50 x 50 grid). */
  syncFrom(seenCell: (cx: number, cz: number) => boolean, found?: Iterable<string>) {
    for (let j = 0; j < FOG_N; j++) for (let i = 0; i < FOG_N; i++) this.fog[j * FOG_N + i] = seenCell(i, j) ? 255 : 0;
    if (found) for (const id of found) this.discovered.add(id);
    this.fogDirty = true;
    this.version++;
  }

  revealAll() {
    this.fog.fill(255);
    for (const p of POIS) this.discovered.add(p.id);
    this.fogDirty = true;
    this.version++;
  }

  discover(id: string) {
    if (this.discovered.has(id)) return;
    this.discovered.add(id);
    this.version++;
  }

  private syncFog() {
    if (!this.fogDirty) return;
    this.fogDirty = false;
    const ctx = this.fogCanvas.getContext('2d')!;
    const survey = this.surveyFog.getContext('2d')!;
    const img = ctx.createImageData(FOG_TEXTURE, FOG_TEXTURE);
    const dark = survey.createImageData(FOG_TEXTURE, FOG_TEXTURE);
    const cell = (x: number, y: number) => this.fog[Math.max(0, Math.min(FOG_N - 1, y)) * FOG_N + Math.max(0, Math.min(FOG_N - 1, x))] / 255;
    for (let j = 0; j < FOG_TEXTURE; j++) for (let i = 0; i < FOG_TEXTURE; i++) {
      const x = i / FOG_TEXTURE * FOG_N - .5;
      const y = j / FOG_TEXTURE * FOG_N - .5;
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const a = cell(xi, yi) * (1 - xf) + cell(xi + 1, yi) * xf;
      const b = cell(xi, yi + 1) * (1 - xf) + cell(xi + 1, yi + 1) * xf;
      const reveal = a * (1 - yf) + b * yf;
      const hash = Math.imul(i + 17, 0x45d9f3b) ^ Math.imul(j + 31, 0x27d4eb2d);
      const grain = (Math.imul(hash ^ (hash >>> 13), 0x85ebca6b) >>> 29) & 7;
      const o = (j * FOG_TEXTURE + i) * 4;
      img.data[o] = 218 + grain;
      img.data[o + 1] = 208 + grain;
      img.data[o + 2] = 185 + grain;
      const veil = 1 - reveal * reveal * (3 - 2 * reveal);
      img.data[o + 3] = Math.round(veil * 223);
      const weft = (i + (j % 3)) % 5 === 0 ? 2 : 0;
      dark.data[o] = 15 + grain + weft;
      dark.data[o + 1] = 25 + grain + weft;
      dark.data[o + 2] = 41 + grain + weft;
      dark.data[o + 3] = Math.round(veil * 231);
    }
    ctx.putImageData(img, 0, 0);
    survey.putImageData(dark, 0, 0);
  }

  /**
   * Draw the chart into a context whose transform already maps world metres (x east, z south)
   * to pixels: the zone covers (-250,-250)..(250,250).
   */
  draw(ctx: CanvasRenderingContext2D, fog = true, style: 'mini' | 'survey' = 'mini') {
    if (!this.built) this.build();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(style === 'survey' ? this.surveyCanvas : this.canvas, -ZONE_HALF, -ZONE_HALF, ZONE_SIZE, ZONE_SIZE);
    if (fog) {
      this.syncFog();
      ctx.drawImage(style === 'survey' ? this.surveyFog : this.fogCanvas, -ZONE_HALF, -ZONE_HALF, ZONE_SIZE, ZONE_SIZE);
    }
  }

  seenAt(x: number, z: number): boolean {
    const col = Math.floor((x + ZONE_HALF) / FOG_CELL);
    const row = Math.floor((z + ZONE_HALF) / FOG_CELL);
    return col >= 0 && row >= 0 && col < FOG_N && row < FOG_N && this.fog[row * FOG_N + col] > 127;
  }

  visiblePois(): PoiDef[] {
    return POIS.filter((p) => this.discovered.has(p.id));
  }

  serialize() {
    // run-length: fog is mostly 0 or 255
    let s = '';
    for (let i = 0; i < this.fog.length; i++) s += this.fog[i] > 127 ? '1' : '0';
    return { fog: s, poi: [...this.discovered] };
  }

  deserialize(d: any) {
    this.reset();
    if (!d) return;
    if (typeof d.fog === 'string') for (let i = 0; i < this.fog.length && i < d.fog.length; i++) this.fog[i] = d.fog[i] === '1' ? 255 : 0;
    if (Array.isArray(d.poi)) for (const id of d.poi) this.discovered.add(id);
    this.fogDirty = true;
    this.version++;
  }

  reset() {
    this.fog.fill(0);
    this.discovered.clear();
    for (const p of POIS) if (p.known) this.discovered.add(p.id);
    this.fogDirty = true;
    this.version++;
  }
}
