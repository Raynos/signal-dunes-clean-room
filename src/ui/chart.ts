import { G } from '../core/g';
import { FLOORS, charted, showsRamp, showsTurn, floorAt as snapFloor, type Floor } from '../dungeon/floors';
import { UNDERCROFT_LAYOUT } from '../dungeon/layout';
import { BIOMES, PLAYER_START, ZONE_HALF, ZONE_SIZE, type PoiDef } from '../world/zone';
import { esc } from './dom';
import { chartDistance, floorName, routeTo, type Pin, type RouteView } from './guidance';
import { icon } from './icons';
import type { UI } from './index';
import { drawIcon } from './zoneMap';

const openDoor=(id:string)=>!!G.dungeon?.doorOpen?.(id);
const DEPTH: Record<Floor, number> = { surface: 0, hall: -38, stair: -54, loft: -68, cantor: -86 };
const FLOOR_FOCUS: Record<Exclude<Floor, 'surface'>, string> = { hall: 'hall', stair: 'stair', loft: 'loft', cantor: 'chamber' };
const INK = '#233346';
const ACCENT = '#9c6632';
const SURVEY_GOLD = '#edc789';
const SCALE_STOPS = [5, 10, 20, 50, 100, 200] as const;
const MAP_LEGEND: [string, string][] = [['p_quest', 'Story route'], ['p_side', 'Pin'], ['p_town', 'Settlement'], ['p_vista', 'Vista'], ['p_elite', 'Hunt'], ['p_dungeon', 'Descent']];

type Place = { id: string; x: number; y?: number; z: number; name: string; kind: string; blurb?: string; level?: number; floor: Floor };

export class Chart {
  private floor: Floor = 'surface';
  private x = 0;
  private z = 0;
  private scale = 1;
  private minScale = .5;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private dirty = true;
  private version = -1;
  private wrap: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private root: HTMLElement | null = null;
  private observer: ResizeObserver | null = null;
  private pin: Place | null = null;
  private route: RouteView | undefined;
  private places: Place[] = [];
  private visiblePlaces: Place[] = [];
  private filter = '';
  private pointers = new Map<number, { x: number; y: number }>();
  private moved = 0;

  constructor(private ui: UI) {}

  body(): string {
    const depth = this.floor === 'surface' ? 'Surface' : `${Math.abs(DEPTH[this.floor])} m below the road`;
    return `<div class="chart">
      <section class="mapwrap" aria-label="Chart view">
        <canvas tabindex="0" aria-label="Map. Use arrow keys to pan, plus and minus to zoom, or choose a place from the list."></canvas>
        <div class="chart-controls">
          <button type="button" data-act="map-zoom" data-arg="1.3" aria-label="Zoom in">+</button>
          <button type="button" data-act="map-zoom" data-arg="${1 / 1.3}" aria-label="Zoom out">−</button>
          <button type="button" data-act="map-center" aria-label="Recenter on current position">${icon('lock')}</button>
        </div>
        <div class="chart-scale" aria-hidden="true"></div><div class="chart-depth">${depth}</div>
      </section>
      <aside class="chart-sidebar">
        <label class="chart-search"><span>Find a place</span><input type="search" aria-label="Find a place" placeholder="Search discoveries" value="${esc(this.filter)}" /></label>
        <div class="chart-detail" aria-live="polite"></div>
        <div class="chart-floors"></div>
        <div class="chart-places" role="region" aria-label="Discovered locations"></div>
        <details class="chart-legend" open><summary>Legend</summary><div>${MAP_LEGEND.map(([glyph, name]) => `<span>${icon(glyph)}${name}</span>`).join('')}</div></details>
      </aside>
    </div>`;
  }

  enter() {
    const pos = G.motor?.pos;
    this.floor = G.dungeon?.inside ? snapFloor(pos?.y) : 'surface';
    this.pin = null;
    this.filter = '';
    this.resetView();
  }

  mount(root: HTMLElement) {
    this.unmount();
    this.root = root.querySelector('.chart');
    if (!this.root) return;
    this.wrap = this.root.querySelector('.mapwrap');
    this.canvas = this.wrap?.querySelector('canvas') ?? null;
    if (!this.canvas || !this.wrap) return;
    this.ctx = this.canvas.getContext('2d');
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.wrap);
    this.root.addEventListener('input', (event) => {
      const field = event.target as HTMLInputElement;
      if (field.type !== 'search') return;
      this.filter = field.value;
      this.root?.toggleAttribute('data-searching', !!this.filter.trim());
      this.fillPlaces();
    });
    this.canvas.addEventListener('pointerdown', this.down);
    this.canvas.addEventListener('pointermove', this.move);
    this.canvas.addEventListener('pointerup', this.up);
    this.canvas.addEventListener('pointercancel', this.up);
    this.canvas.addEventListener('lostpointercapture', this.up);
    this.canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.zoom(event.deltaY < 0 ? 1.15 : .87, event.offsetX, event.offsetY);
    }, { passive: false });
    this.canvas.addEventListener('keydown', (event) => {
      const moves: Record<string, [number, number]> = { ArrowLeft: [-28, 0], ArrowRight: [28, 0], ArrowUp: [0, -28], ArrowDown: [0, 28] };
      const move = moves[event.key];
      if (move) this.pan(move[0], move[1]);
      else if (event.key === '+' || event.key === '=') this.zoom(1.25);
      else if (event.key === '-') this.zoom(.8);
      else if (event.key === 'Home') this.center();
      else return;
      event.preventDefault();
    });
    this.resize();
    this.refresh();
  }

  unmount() {
    this.observer?.disconnect();
    this.observer = null;
    this.pointers.clear();
    this.visiblePlaces.length = 0;
    this.root = this.wrap = this.canvas = this.ctx = null;
  }

  update() {
    if (!this.ctx) return;
    if (this.version !== this.ui.zoneMap.version) this.refresh();
    if (!this.dirty) return;
    this.dirty = false;
    this.draw();
  }

  private resize() {
    if (!this.wrap || !this.canvas) return;
    // A finger in the old coordinate space cannot finish a tap in the new one.
    if (this.w !== this.wrap.clientWidth || this.h !== this.wrap.clientHeight) this.pointers.clear();
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = this.wrap.clientWidth;
    this.h = this.wrap.clientHeight;
    if (!this.w || !this.h) return;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    const size = this.floor === 'surface' ? ZONE_SIZE : 98;
    const before = this.minScale;
    this.minScale = Math.min(this.w, this.h) / size * .91;
    this.scale = this.scale ? this.scale * this.minScale / before : this.minScale * (this.floor === 'surface' ? 1.48 : 1.32);
    this.clamp();
  }

  private refresh() {
    this.version = this.ui.zoneMap.version;
    this.places = this.floor === 'surface' ? this.surfacePlaces() : this.dungeonPlaces();
    const target = this.pin ? this.toPin(this.pin) : this.ui.chartPin ?? undefined;
    this.route = routeTo(target);
    this.fillFloors();
    this.fillPlaces();
    this.fillDetail();
    this.dirty = true;
  }

  private surfacePlaces(): Place[] {
    const result = this.ui.zoneMap.visiblePois().map((p: PoiDef): Place => ({ ...p, floor: 'surface' }));
    if (this.ui.zoneMap.discovered.has('lastwater')) {
      for (const n of G.npcs?.list ?? []) if (n.marker && n.marker !== 'talk') result.push({ id: n.id, name: n.name, kind: n.marker === 'shop' ? 'shop' : 'quest', x: n.pos.x, z: n.pos.z, level: n.level, floor: 'surface', blurb: n.title });
    }
    for (const aftermath of G.happenings?.aftermath ?? []) {
      for (const [i, p] of (aftermath.markers ?? []).entries()) {
        if (!this.ui.zoneMap.seenAt(p.x, p.z)) continue;
        result.push({ ...p, id: `event-${aftermath.id}-${i}`, kind: 'event', floor: 'surface', blurb: aftermath.detail });
      }
    }
    return result;
  }

  private dungeonAvailable(): boolean {
    return this.floor !== 'surface' || !!G.dungeon?.inside || !!G.story?.has?.('sink_open') || this.ui.zoneMap.discovered.has('the_sink');
  }

  private dungeonPlaces(): Place[] {
    return UNDERCROFT_LAYOUT.rooms.filter((r) => charted(this.floor,r.id,openDoor) && r.id !== 'passage' && r.id !== 'reliquary').map((r) => ({
      id: r.id, x: r.anchor?.x ?? (r.min.x + r.max.x) / 2, z: r.anchor?.z ?? (r.min.z + r.max.z) / 2, y: r.floorY,
      name: r.id === 'landing' ? 'Sink landing' : r.name, kind: 'dungeon', floor: this.floor,
    }));
  }

  private fillFloors() {
    const target = this.root?.querySelector('.chart-floors');
    if (!target) return;
    const focused = document.activeElement instanceof HTMLButtonElement && target.contains(document.activeElement) ? document.activeElement.dataset.arg : undefined;
    target.innerHTML = !this.dungeonAvailable() ? '' : `<label>Undercroft section</label><canvas class="chart-section" width="480" height="178" aria-hidden="true"></canvas><div>${FLOORS.map((floor) => `<button type="button" data-act="map-floor" data-arg="${floor}" aria-pressed="${this.floor === floor}"><i></i><span>${esc(floorName(floor))}</span><small>${floor === 'surface' ? '0' : '−' + Math.abs(DEPTH[floor])} m</small></button>`).join('')}</div>`;
    const section = target.querySelector<HTMLCanvasElement>('canvas');
    if (section) this.drawSection(section);
    if (focused) target.querySelector<HTMLButtonElement>(`[data-arg="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  private fillPlaces() {
    const target = this.root?.querySelector('.chart-places');
    if (!target) return;
    const focused = document.activeElement instanceof HTMLButtonElement && target.contains(document.activeElement) ? document.activeElement.dataset.arg : undefined;
    const query = this.filter.trim().toLocaleLowerCase();
    const selected = this.selectedId();
    const sorted = this.places.filter((p) => !query || `${p.name} ${p.kind}`.toLocaleLowerCase().includes(query)).sort((a, b) => a.name.localeCompare(b.name));
    target.innerHTML = sorted.length ? sorted.map((p) => `<button type="button" data-act="map-place" data-arg="${esc(p.id)}"${selected === p.id ? ' aria-current="location"' : ''}>${icon(this.glyph(p.kind))}<span>${esc(p.name)}</span></button>`).join('') : '<p>No matching places.</p>';
    if (focused) target.querySelector<HTMLButtonElement>(`[data-arg="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  private selectedId() {
    const key = this.ui.chartPin?.questId;
    return this.pin?.id ?? (key?.startsWith('chart-') ? key.slice(6) : undefined);
  }

  private drawSection(canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) return;
    const { ramps, points, doors } = UNDERCROFT_LAYOUT;
    const rope = points.exit_rope;
    const exit = points.exit_shortcut;
    const stations = [{ x: rope.x, y: 0, z: rope.z }, rope];
    for (const r of ramps) {
      stations.push({ x: r.x0, y: r.y0, z: r.z0 }, { x: r.x1, y: r.y1, z: r.z1 });
    }
    stations.push(exit);
    const length = [0];
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1], b = stations[i];
      length.push(length[i - 1] + Math.hypot(a.x - b.x, a.z - b.z));
    }
    const x = (i: number) => 25 + length[i] / length[length.length - 1] * (canvas.width - 50);
    const y = (depth: number) => 20 - depth * (canvas.height - 40) / 86;
    const highlight = y(DEPTH[this.floor]);
    c.fillStyle = '#f1e3c8';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#ddc39d';
    c.fillRect(0, highlight - 8, canvas.width, 16);
    c.strokeStyle = '#ac926c';
    c.setLineDash([3, 5]);
    for (const depth of Object.values(DEPTH)) {
      c.beginPath(); c.moveTo(0, y(depth)); c.lineTo(canvas.width, y(depth)); c.stroke();
    }
    c.setLineDash([]);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.lineWidth = 4;
    c.strokeStyle = INK;
    c.beginPath();
    c.moveTo(x(0), y(stations[0].y));
    stations.forEach((p, i) => c.lineTo(x(i), y(p.y)));
    c.stroke();
    for (const [i, door] of doors.filter((d) => d.kind === 'door' || d.kind === 'gate').entries()) {
      const beforeRamp = i * 2 + 3;
      const dx = (x(beforeRamp) + x(beforeRamp + 1)) / 2;
      drawIcon(c, G.dungeon?.doorOpen?.(door.id) ? 'next' : 'padlock', dx, y(door.y), 18, '#f9e6bc', '#785431');
    }
    drawIcon(c, 'w_whip', x(0), y(rope.y * .45), 18, '#f9e6bc', INK);
    if (G.dungeon?.doorOpen?.('supply')) drawIcon(c, 'w_whip', x(stations.length - 1), y(exit.y), 18, '#f9e6bc', INK);
  }

  private fillDetail() {
    const target = this.root?.querySelector('.chart-detail');
    if (!target) return;
    const p = this.pin;
    const route = this.route;
    const routeRange = route ? chartDistance(route,G.motor?.pos) : '';
    const partial = route?.blocked && route.path.length ? '<small>The route ends short of the pin.</small>' : '';
    const finalName = route?.final.name ?? this.ui.chartPin?.label ?? '';
    const tracked = this.ui.chartPin;
    if (!p || tracked?.questId === `chart-${p.id}`) {
      const readout = route ? `<p class="route-readout">${icon('next')}${esc(routeRange)} · ${esc(floorName(route.final.floor))}</p>` : '';
      const next = route && route.next.name !== finalName ? `<small>${esc(route.next.name)}</small>` : '';
      const clear = tracked ? '<button type="button" class="chart-pin secondary" data-act="map-clear">Clear map pin</button>' : '';
      const state = tracked ? `<span class="chart-following">${icon('p_quest')} Tracking</span>` : '';
      target.innerHTML = finalName ? `${state}<h3>${esc(finalName)}</h3>${readout}${clear}${partial}${next}` : '';
      return;
    }
    const band = G.routes?.levelBand?.(p.x, p.z);
    const levels = p.floor !== 'surface' ? 'Under the Dunes' : p.level ? `Level ${p.level}` : band?.min ? `Levels ${band.min}–${band.max}` : '';
    const distance = route ? routeRange : G.motor ? `${Math.round(Math.hypot(G.motor.pos.x - p.x, G.motor.pos.z - p.z))} m away` : '';
    const action = tracked ? 'Replace map pin' : 'Track this place';
    const clear = tracked ? `<button type="button" class="chart-pin secondary" data-act="map-clear">Clear pin · ${esc(tracked.label)}</button>` : '';
    target.innerHTML = `<h3>${esc(p.name)}</h3><p>${[levels, distance].filter(Boolean).map(esc).join(' · ')}</p>${partial}<button type="button" class="chart-pin" data-act="map-pin">${icon('p_quest')} ${action}</button>${p.blurb ? `<small>${esc(p.blurb)}</small>` : ''}${clear}`;
  }

  // A tap near the end of a long discovery list must bring the action back
  // into reach. Keep the map and page rail stationary while the sidebar moves.
  private showDetail(focusAction = true) {
    const side = this.root?.querySelector<HTMLElement>('.chart-sidebar');
    const detail = side?.querySelector<HTMLElement>('.chart-detail');
    if (!side || !detail) return;
    this.root?.removeAttribute('data-searching');
    const action = detail.querySelector<HTMLButtonElement>('.chart-pin');
    // Keep keyboard pan/zoom on a map clicked with the mouse. List
    // selections instead hand focus to the newly available action.
    if (focusAction) action?.focus({ preventScroll: true });
    const bounds = side.getBoundingClientRect();
    const top = detail.getBoundingClientRect().top;
    const bottom = (action ?? detail).getBoundingClientRect().bottom;
    if (top < bounds.top || bottom > bounds.bottom) side.scrollTop += top - bounds.top - 8;
  }

  setFloor(floor: string) {
    if (!(FLOORS as readonly string[]).includes(floor) || (floor !== 'surface' && !this.dungeonAvailable())) return;
    this.floor = floor as Floor;
    this.pointers.clear();
    this.root?.removeAttribute('data-searching');
    this.pin = null;
    this.filter = '';
    const input = this.root?.querySelector<HTMLInputElement>('input[type="search"]');
    if (input) input.value = '';
    this.resetView();
    this.resize();
    this.refresh();
    const depth = this.root?.querySelector('.chart-depth');
    if (depth) depth.textContent = this.floor === 'surface' ? 'Surface' : `${Math.abs(DEPTH[this.floor])} m below the road`;
  }

  private resetView() {
    this.scale = 0;
    const position = G.motor?.pos ?? PLAYER_START;
    const floor = this.floor;
    const room = floor === 'surface' ? null : UNDERCROFT_LAYOUT.rooms.find((r) => r.id === FLOOR_FOCUS[floor]);
    this.x = room ? (room.min.x + room.max.x) / 2 : position.x;
    this.z = room ? (room.min.z + room.max.z) / 2 : position.z;
  }

  select(id: string, centre = true) {
    const place = this.places.find((p) => p.id === id);
    if (!place) return;
    this.pin = place;
    this.route = routeTo(this.toPin(place));
    if (centre) {
      this.x = place.x;
      this.z = place.z;
      this.scale = Math.max(this.scale, this.minScale * 1.7);
      this.clamp();
    }
    this.fillPlaces();
    this.fillDetail();
    this.showDetail(centre || document.activeElement !== this.canvas);
    this.dirty = true;
  }

  track() {
    if (!this.pin) return;
    this.ui.chartPin = this.toPin(this.pin);
    this.route = routeTo(this.ui.chartPin);
    this.fillDetail();
    this.showDetail();
    this.dirty = true;
  }

  clear() {
    this.ui.chartPin = null;
    this.pin = null;
    this.refresh();
    this.canvas?.focus({ preventScroll: true });
    const side = this.root?.querySelector<HTMLElement>('.chart-sidebar');
    if (side) side.scrollTop = 0;
  }

  private toPin(p: Place): Pin {
    return { x: p.x, y: p.y, z: p.z, label: p.name, kind: 'side', questId: `chart-${p.id}` };
  }

  private glyph(kind: string): string {
    if (kind === 'quest' || kind === 'event' || kind === 'shop') return `p_${kind === 'event' ? 'side' : kind}`;
    return `p_${kind}`;
  }

  zoom(factor: number, px = this.w / 2, py = this.h / 2) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const old = this.scale;
    const k = Math.max(this.minScale, Math.min(this.minScale * 7, old * factor));
    if (old === k) return;
    this.x += (px - this.w / 2) * (1 / old - 1 / k);
    this.z += (py - this.h / 2) * (1 / old - 1 / k);
    this.scale = k;
    this.clamp();
  }

  center() {
    const pos = G.motor?.pos ?? { ...PLAYER_START, y: 0 };
    const floor = G.dungeon?.inside ? snapFloor(pos.y) : 'surface';
    if (floor !== this.floor) this.setFloor(floor);
    this.x = pos.x;
    this.z = pos.z;
    this.clamp();
  }

  private clamp() {
    const surface = this.floor === 'surface';
    const cx = surface ? 0 : 60, cz = surface ? 0 : 134;
    const halfX = surface ? ZONE_HALF : 42, halfZ = surface ? ZONE_HALF : 54;
    const dx = Math.max(0, halfX - this.w * .32 / this.scale);
    const dz = Math.max(0, halfZ - this.h * .32 / this.scale);
    this.x = Math.min(cx + dx, Math.max(cx - dx, this.x));
    this.z = Math.min(cz + dz, Math.max(cz - dz, this.z));
    this.dirty = true;
  }

  private pan(dx: number, dy: number) { this.x += dx / this.scale; this.z += dy / this.scale; this.clamp(); }

  private down = (event: PointerEvent) => {
    if (event.button !== 0 || this.pointers.size >= 2) return;
    try {
      this.canvas?.setPointerCapture(event.pointerId);
    } catch {
      // The pointer already ended. A drag with no capture can outlive the
      // canvas and leave the next pan looking like a two-finger gesture.
      return;
    }
    // Even if neither contact moves, a two-finger gesture is never a place tap.
    this.moved = this.pointers.size ? Infinity : 0;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };

  private move = (event: PointerEvent) => {
    const point = this.pointers.get(event.pointerId);
    if (!point) return;
    const dx = event.clientX - point.x, dy = event.clientY - point.y;
    if (this.pointers.size < 2) {
      point.x = event.clientX;
      point.y = event.clientY;
      this.moved += Math.hypot(dx, dy);
      this.pan(-dx, -dy);
      return;
    }
    const [a, b] = [...this.pointers.values()];
    const oldGap = Math.hypot(a.x - b.x, a.y - b.y);
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    point.x = event.clientX;
    point.y = event.clientY;
    const bounds = this.canvas?.getBoundingClientRect();
    if (oldGap > 0 && bounds) {
      // Keep the place between both fingers under their new midpoint, even
      // on the first sample. Each pointer event moves just half the midpoint.
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      this.zoom(gap / oldGap, x - bounds.left, y - bounds.top);
      this.pan(-dx / 2, -dy / 2);
    }
  };

  private up = (event: PointerEvent) => {
    const point = this.pointers.get(event.pointerId);
    if (!point) return;
    this.pointers.delete(event.pointerId);
    const bounds = this.canvas?.getBoundingClientRect();
    if (event.type !== 'pointerup' || this.moved + Math.hypot(event.clientX - point.x, event.clientY - point.y) > 7 || !bounds) return;
    let best: Place | null = null;
    let near = 28;
    for (const p of this.visiblePlaces) {
      const d = Math.hypot(this.px(p.x) - (event.clientX - bounds.left), this.py(p.z) - (event.clientY - bounds.top));
      if (d < near) { near = d; best = p; }
    }
    if (best) this.select(best.id, false);
  };

  private px(x: number) { return (x - this.x) * this.scale + this.w / 2; }
  private py(z: number) { return (z - this.z) * this.scale + this.h / 2; }

  private draw() {
    const c = this.ctx;
    if (!c || !this.w || !this.h) return;
    const { dpr, w, h, scale } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#101d2d';
    c.fillRect(0, 0, w, h);
    if (this.floor === 'surface') {
      c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * this.px(0), dpr * this.py(0));
      this.ui.zoneMap.draw(c, true, 'survey');
      c.strokeStyle = '#dabf8f85';
      c.lineWidth = 1 / scale;
      c.strokeRect(-ZONE_HALF, -ZONE_HALF, ZONE_SIZE, ZONE_SIZE);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.drawGrid(c, 50);
    } else {
      this.drawGrid(c, 5);
      this.drawDungeon(c);
    }
    this.drawRoute(c);
    this.drawPlaces(c);
    this.drawPlayer(c);
    this.drawCompass(c);
    const distance = [...SCALE_STOPS].reverse().find((step) => step * scale <= Math.min(w * .24, 145)) ?? 5;
    const label = this.root?.querySelector<HTMLElement>('.chart-scale');
    if (label) {
      label.textContent = `${distance} m`;
      label.style.width = `${distance * this.scale}px`;
    }
  }

  private drawGrid(c: CanvasRenderingContext2D, step: number) {
    const xmin = Math.floor((this.x - this.w / this.scale / 2) / step) * step;
    const zmin = Math.floor((this.z - this.h / this.scale / 2) / step) * step;
    c.beginPath();
    for (let x = xmin; this.px(x) < this.w; x += step) { c.moveTo(this.px(x), 0); c.lineTo(this.px(x), this.h); }
    for (let z = zmin; this.py(z) < this.h; z += step) { c.moveTo(0, this.py(z)); c.lineTo(this.w, this.py(z)); }
    c.strokeStyle = '#b5bfc229';
    c.lineWidth = .6;
    c.stroke();
  }

  private drawDungeon(c: CanvasRenderingContext2D) {
    c.textAlign = 'center';
    c.font = '600 15px "Cormorant Garamond", Georgia, serif';
    for (const room of UNDERCROFT_LAYOUT.rooms) {
      if (!charted(this.floor,room.id,openDoor)) continue;
      const x = this.px(room.min.x), y = this.py(room.min.z);
      const w = (room.max.x - room.min.x) * this.scale, h = (room.max.z - room.min.z) * this.scale;
      c.fillStyle = room.id === 'descent' ? '#ae9d83' : '#c7b79b';
      c.fillRect(x, y, w, h);
      c.strokeStyle = INK;
      c.lineWidth = 1.3;
      c.strokeRect(x, y, w, h);
    }
    for (const ramp of UNDERCROFT_LAYOUT.ramps) {
      if (!showsRamp(this.floor,ramp)) continue;
      const x0 = this.px(ramp.x0), x1 = this.px(ramp.x1), z0 = this.py(ramp.z0), z1 = this.py(ramp.z1);
      c.beginPath(); c.moveTo(x0, z0); c.lineTo(x1, z1);
      c.lineWidth = ramp.w * this.scale;
      c.strokeStyle = '#b58f67';
      c.stroke();
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
      if (len < 1) continue;
      const wx = -dz / len * c.lineWidth / 2, wz = dx / len * c.lineWidth / 2;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const t = i / 10, x = x0 + dx * t, z = z0 + dz * t;
        c.moveTo(x - wx, z - wz); c.lineTo(x + wx, z + wz);
      }
      c.strokeStyle = '#604c3b'; c.lineWidth = 1; c.stroke();
    }
    for (const door of UNDERCROFT_LAYOUT.doors) {
      if (snapFloor(door.y) !== this.floor || (door.kind === 'secret' && !openDoor(door.id))) continue;
      const open = G.dungeon?.doorOpen?.(door.id);
      drawIcon(c, open ? 'next' : 'padlock', this.px(door.x), this.py(door.z), 17, open ? '#f1ddab' : '#f3d8ba');
    }
    for(const rope of [UNDERCROFT_LAYOUT.points.exit_rope,UNDERCROFT_LAYOUT.points.exit_shortcut]){
      if (charted(this.floor,rope.room,openDoor)) drawIcon(c,'w_whip',this.px(rope.x),this.py(rope.z),19,'#faead0');
    }
  }

  private drawRoute(c: CanvasRenderingContext2D) {
    const route = this.route;
    if (!route) return;
    const p = G.motor?.pos;
    c.beginPath();
    let last: { x: number; z: number } | null = p && (G.dungeon?.inside ? snapFloor(p.y) : 'surface') === this.floor ? p : null;
    if (last) c.moveTo(this.px(last.x), this.py(last.z));
    for (const point of route.path) {
      if (!showsTurn(this.floor,point)) { last = null; continue; }
      if (last) c.lineTo(this.px(point.x), this.py(point.z));
      else c.moveTo(this.px(point.x), this.py(point.z));
      last = point;
    }
    c.lineCap = 'round';
    c.strokeStyle = '#ebd6a8';
    c.lineWidth = 4.4;
    c.stroke();
    c.setLineDash([4, 4]);
    c.lineWidth = 2;
    c.strokeStyle = ACCENT;
    c.stroke();
    c.setLineDash([]);
    if (showsTurn(this.floor,route.next)) drawIcon(c, 'p_quest', this.px(route.next.x), this.py(route.next.z), 20, '#fff0ba', '#594020');
  }

  private drawPlaces(c: CanvasRenderingContext2D) {
    // Reserve the ink itself. A coarse cell grid let two nearly coincident
    // markers through at a cell boundary and painted vendors across town names.
    const occupied: { x: number; y: number; rx: number; ry: number }[] = [
      { x: 38, y: 46, rx: 28, ry: 28 }, // compass
      { x: this.w - 84, y: this.h - 36, rx: 78, ry: 27 }, // map controls
      { x: 69, y: this.h - 33, rx: 58, ry: 24 }, // depth and scale
    ];
    const fits = (x: number, y: number, rx: number, ry: number) =>
      !occupied.some(b => Math.abs(x - b.x) < rx + b.rx && Math.abs(y - b.y) < ry + b.ry);
    const player = G.motor?.pos;
    if (player && (G.dungeon?.inside ? snapFloor(player.y) : 'surface') === this.floor) {
      occupied.push({ x: this.px(player.x), y: this.py(player.z), rx: 9, ry: 9 });
    }
    const label = (text: string, x: number, y: number, size: number, offset: number, level = '') => {
      c.font = `650 ${size}px "Cormorant Garamond", Georgia, serif`;
      const rx = c.measureText(text).width / 2 + 4;
      const ry = (size + (level ? 13 : 0)) / 2 + 2;
      if (rx * 2 > this.w) return;
      const cx = Math.max(rx, Math.min(this.w - rx, x));
      // Region names span the surrounding terrain. They can step past a
      // nearby gate, while place labels stay next to their exact symbol.
      const rows = [y + offset + ry, y - offset - ry];
      if (level) rows.push(y + ry + 22, y - ry - 22);
      for (const cy of rows) {
        if (cy < ry || cy > this.h - ry || !fits(cx, cy, rx, ry)) continue;
        occupied.push({ x: cx, y: cy, rx, ry });
        this.mapLabel(c, text, cx, cy - ry + 2, size);
        if (level) this.mapLabel(c, level, cx, cy - ry + 2 + size, 11);
        return;
      }
    };
    const id = this.selectedId();
    const selected = this.places.find((p) => p.id === id);
    const shown = selected ? [selected, ...this.places.filter((p) => p !== selected)] : this.places;
    this.visiblePlaces.length = 0;
    for (const p of shown) {
      const x = this.px(p.x), y = this.py(p.z);
      if (x < 1 || x > this.w - 1 || y < 1 || y > this.h - 1) continue;
      const radius = selected === p ? 16 : 10;
      if (p !== selected && !fits(x, y, radius, radius)) continue;
      occupied.push({ x, y, rx: radius, ry: radius });
      this.visiblePlaces.push(p);
      if (selected === p) {
        c.beginPath(); c.arc(x, y, 15, 0, Math.PI * 2); c.fillStyle = '#f6deac'; c.fill();
        c.strokeStyle = ACCENT; c.lineWidth = 1.3; c.stroke();
      }
      drawIcon(c, this.glyph(p.kind), x, y, selected === p ? 20 : 16, p.kind === 'vista' || p.kind === 'quest' ? '#fff0bd' : '#f8e8d1', INK);
      const big = p.kind === 'town' || p.kind === 'dungeon' || p === selected;
      if (big || (this.scale > this.minScale * 2.8 && (p.kind === 'landmark' || p.kind === 'spire' || p.kind === 'vista'))) label(p.name, x, y, big ? 16 : 13, radius + 1);
    }
    if (this.floor !== 'surface' || this.scale > this.minScale * 1.9) return;
    for (const area of Object.values(BIOMES)) {
      if (area.id === 'oasis') continue;
      const pX = this.px(area.x), pY = this.py(area.z);
      if (pX < 18 || pX > this.w - 18 || pY < 35 || pY > this.h - 62) continue;
      label(area.name, pX, pY, 16, -4, `${area.levelRange[0]}–${area.levelRange[1]}`);
    }
  }

  private mapLabel(c: CanvasRenderingContext2D, value: string, x: number, y: number, size: number) {
    c.font = `650 ${size}px "Cormorant Garamond", Georgia, serif`;
    c.textBaseline = 'top'; c.textAlign = 'center'; c.lineJoin = 'round';
    c.strokeStyle = '#101d2ce8'; c.lineWidth = 3.2; c.strokeText(value, x, y);
    c.fillStyle = '#f4e5c8'; c.fillText(value, x, y);
  }

  private drawPlayer(c: CanvasRenderingContext2D) {
    const p = G.motor;
    if (!p || (G.dungeon?.inside ? snapFloor(p.pos.y) : 'surface') !== this.floor) return;
    c.save(); c.translate(this.px(p.pos.x), this.py(p.pos.z)); c.rotate(-(G.cam?.yaw ?? p.yaw));
    c.beginPath(); c.moveTo(0, -9); c.lineTo(6.5, 7); c.lineTo(0, 4); c.lineTo(-6.5, 7); c.closePath();
    c.fillStyle = '#293f57'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = '#fff1d7'; c.stroke(); c.restore();
  }

  private drawCompass(c: CanvasRenderingContext2D) {
    c.save(); c.translate(38, 46);
    c.beginPath(); c.arc(0, 0, 26, 0, Math.PI * 2);
    c.fillStyle = '#101d2eed'; c.fill();
    c.strokeStyle = '#c9965c'; c.lineWidth = 1; c.stroke();
    c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(0, -14); c.lineTo(4, 0); c.lineTo(0, 3); c.lineTo(-4, 0); c.closePath();
    c.fillStyle = SURVEY_GOLD; c.fill();
    c.beginPath(); c.moveTo(0, 3); c.lineTo(0, 16); c.moveTo(-16, 0); c.lineTo(16, 0); c.stroke();
    c.font = '700 10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillText('N', 0, -14);
    c.restore();
  }
}
