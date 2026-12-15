import type { GrapplePoint } from '../combat/grapplePoints';
import { COMBAT_TUNING } from '../combat/tuning';
import { G } from '../core/g';
import { angleDelta, catmullRom2 } from '../core/math';
import { raycastWorld } from '../core/physics';
import { groundBelow, isOpenGround, reachFrom } from '../core/openGround';
import { UNDERCROFT_LAYOUT } from '../dungeon/layout';
import { CLIMBS, climbFoot, PULPIT_GATE } from '../world/climbs';
import { BIOMES, DUNGEON, MASSIFS, PLAY_HALF, POI, POOL, ROADS, ROAD_HALF_WIDTH, TOWN, type BiomeId } from '../world/zone';
import { primaryPin } from '../quests/tracking';
import type { Waypoint } from '../quests/questSystem';
import type { CaravanIntercept } from '../quests/happenings';
import { DUNGEON_SITES, ERG_REST } from './sites';
import { watchChuteSpine } from '../world/dressing/watchChute';
import { ERG_RUNOUT, RAZOR_RIDE_STOP, RAZOR_TRAIL, RAZOR_WAYMARKS, THREADNEEDLE_EAST_ARC, THREADNEEDLE_TRAVERSE, razorTrailDistance, threadneedleTraverseDistance } from '../world/razorTrail';
import { PULPIT_HOIST } from '../world/pulpitHoist';
import {
  MARROW_ACCESS, MARROW_BONE_LINE, SPIRE_ACCESSES, SPIRE_PLATFORM_RISE, SPIRE_STAIR_DEPTH, SPIRE_STAIR_WIDTH, spireBase, type SpireAccess,
} from '../world/spireAccess';
import { ROOST, ROOST_LEE_DECKS, ROOST_LEE_HALF_WIDTH, ROOST_LEE_LIP, ROOST_LEE_TOE, roostLeeDistance, roostLeePoint } from '../world/roostDescent';
import { MIRROR_RADIUS, WELL_RADIUS, waterLevel } from '../world/waterLevel';
import { PEN } from '../mounts/data';
import { raceTurns } from '../world/dryRun';
import { CRADLE_DRAW } from '../world/cradleDraw';
import { UNDERTOW_MARKS, UNDERTOW_TURNS } from '../world/undertow';
import { ERG_HAULWAY } from '../world/ergHaulway';
import { WELL_ENTRY, WELL_TREAD } from '../world/wellLanding';
import { floorAt, type Floor as RouteFloor } from '../dungeon/floors';
export { floorAt, type RouteFloor };
export interface RoutePin { sightline?: boolean; raceGate?: number; x: number; z: number; y?: number; near?: number; name: string; id?: string; floor?: RouteFloor }
export interface RoutePoint extends RoutePin { y: number; floor: RouteFloor }
export interface RouteView {
  next: RoutePoint;
  final: RoutePoint;
  path: readonly RoutePoint[];
  distance: number;
  /** True if the final step crosses unverified terrain or a closed door. */
  blocked: boolean;
}
export interface LevelBand { biome: BiomeId; name: string; min: number; max: number }
export const ROUTE_FLOORS: Readonly<Record<RouteFloor, string>> = {
  surface: 'Surface', hall: 'Hall of Wardens', stair: 'Echoing Stair', loft: 'Choir Loft', cantor: 'Cantor’s Chamber',
};

type Place = Pick<RoutePoint, 'x' | 'y' | 'z'>;
const ROAD_POINTS = ROADS.map((r) => ({ ...r, line: catmullRom2(r.pts, 6) }));
const GRID = 3.25;
const GRID_LIMIT = Math.ceil(PLAY_HALF / GRID);
const GRID_SIDE = GRID_LIMIT * 2 + 1;
const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const;
const NODES = UNDERCROFT_LAYOUT;
const WATCH_ROCK = MASSIFS.find((m) => m.id === 'lastwater_rock')!;
const WATCH_THRESHOLD = WATCH_ROCK.top - 6;
const SINK = NODES.surface;
const SINK_CALL_SAND = { x: 30.3, z: 110.3 };
const SINGER_WAGON_TURNS = [
  { x: -25, z: 98, name: 'Ride west of Lastwater', reach: 15 },
  // These two turns lead across the wide side of the sand saddle before the Dry Sister.
  { x: -85, z: 98, name: 'Cross the shallow saddle', reach: 8 },
  { x: -102, z: 88, name: 'Keep Threadneedle on your left', reach: 10 },
  { x: -110, z: 53, name: 'Turn north past the Dry Sister', reach: 14 },
  { x: -102, z: 4, name: 'Cross the Bone Road' },
  { x: -82, z: -30, name: 'Curve toward the evacuation road' },
  { x: -55, z: -64, name: 'Aim across the wagon’s trough' },
] as const;
const SINGER_TURN_REACH = 18;
const FINE = 1;
const toll = (): Place | null => {
  const h = G.happenings;
  if (!h?.roadBlocked?.('east')) return null;
  const { x, z } = h.active.site;
  return { x, y: surfaceY(x, z), z };
};
const RAZOR_APPROACH = RAZOR_TRAIL.flatMap(([x, z], i) => {
  if (!i) return [{ x, z }];
  const [ax, az] = RAZOR_TRAIL[i - 1];
  const count = Math.ceil(Math.hypot(x - ax, z - az) / 4);
  return Array.from({ length: count }, (_, j) => {
    const t = (j + 1) / count;
    return { x: ax + (x - ax) * t, z: az + (z - az) * t };
  });
});
const RAZOR_FOOT_RECOVERY = [{ x: -149, z: 70 }, { x: -157.08, z: 75.1 }];
const inErgHaulway = ({ x, y, z }: Place) => x >= -210 && x <= -175.5 && z >= 196 && z <= 238 && y <= 30;
const surfaceY = (x: number, z: number) => G.terrain?.heightAt?.(x, z) ?? 0;
const dist2 = (a: Pick<Place, 'x' | 'z'>, b: Pick<Place, 'x' | 'z'>) => Math.hypot(a.x - b.x, a.z - b.z);
const dist3 = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const isWatchPost = (p: Place) => p.y >= WATCH_THRESHOLD && dist2(p,WATCH_ROCK) < .9;
const looseRazorToe = ({x,y,z}: Place) => x > -152.1 && x < -142 && z > 67 && z < 80 && y < -4.5
  && razorTrailDistance(x,z) > 2.5 && !!G.terrain?.isLooseSand(x,z);
const onRazorFace = ({x,y,z}: Place, mounted: boolean): boolean =>
  x >= -190 && x <= -144 && z >= 73 && z <= 96 && y <= 14 &&
  (mounted || razorTrailDistance(x,z) >= 2.4) && !!G.terrain?.isLooseSand(x,z) &&
  (G.terrain.slopeAt(x,z) >= .58 || (z > 78 && x < -158 && G.terrain.slopeAt(x,z+1.25) >= .78));

function point(x: number, z: number, name: string, y = surfaceY(x, z), floor = floorAt(y)): RoutePoint {
  return { x, y, z, name, floor };
}

function locate(pin: RoutePin): RoutePoint {
  const y = pin.y ?? surfaceY(pin.x, pin.z);
  const underground = pin.x >= DUNGEON.min.x && pin.x <= DUNGEON.max.x && pin.z >= DUNGEON.min.z && pin.z <= DUNGEON.max.z;
  return { ...pin, y, floor: pin.floor ?? (underground && pin.y !== undefined ? floorAt(y) : 'surface') };
}

function ramp(id: string, end: 'top' | 'bottom', name: string, floor: RouteFloor): RoutePoint {
  const r = NODES.ramps.find((p) => p.id === id)!;
  return end === 'top' ? point(r.x0, r.z0, name, r.y0, floor) : point(r.x1, r.z1, name, r.y1, floor);
}

interface Landing extends RoutePoint { door?: string }

const STAIRS: readonly Landing[] = [
  { ...NODES.points.entry, name: 'Enter the Sink stair', floor: 'hall' },
  ramp('ramp_sink', 'top', 'Head down the Sink stair', 'hall'),
  ramp('ramp_sink', 'bottom', 'Hall entrance', 'hall'),
  point(73, 119, 'East side of the Hall', -38, 'hall'),
  { ...point(79, 126.5, 'Hall door', -38, 'hall'), door: 'door1' },
  point(81, 138, 'Echoing Stair gallery', -38, 'hall'),
  ramp('ramp_echo', 'top', 'Head down the Echoing Stair', 'stair'),
  ramp('ramp_echo', 'bottom', 'Echoing Stair floor', 'stair'),
  { ...point(45, 146.5, 'Choir door', -54, 'stair'), door: 'door2' },
  ramp('ramp_loft', 'top', 'Head down to the Choir Loft', 'loft'),
  ramp('ramp_loft', 'bottom', 'Choir Loft floor', 'loft'),
  point(83, 156, 'Choir balcony', -68, 'loft'),
  { ...point(89, 161, 'Cantor gate', -68, 'loft'), door: 'door3' },
  ramp('ramp_flight1', 'top', 'Head down to the Cantor', 'cantor'),
  ramp('ramp_flight1', 'bottom', 'Stair turn', 'cantor'),
  point(88, 174, 'Lower landing', -77, 'cantor'),
  ramp('ramp_flight2', 'top', 'Last flight', 'cantor'),
  ramp('ramp_flight2', 'bottom', 'Cantor chamber floor', 'cantor'),
];

const VAULT_ROUTE = [point(46.5, 110, 'West passage', -38, 'hall'), point(44.5, 110, 'Reliquary passage', -38, 'hall'), point(39, 110, 'West threshold', -38, 'hall')];
const HIDDEN_ROUTE = [{ ...point(41.5, 134, 'Hollow wall', -54, 'stair'), door: 'secret' }, point(37.5, 134, 'Hidden Vault threshold', -54, 'stair')];
const SLOT_BY_FLOOR: Record<Exclude<RouteFloor, 'surface'>, readonly [number, number]> = { hall: [0, 5], stair: [6, 8], loft: [9, 12], cantor: [13, 17] };

function stairIndex(p: RoutePoint): number {
  if (p.floor === 'surface') return -1;
  const [a, b] = SLOT_BY_FLOOR[p.floor];
  let closest = a;
  for (let i = a + 1; i <= b; i++) if (dist3(p, STAIRS[i]) < dist3(p, STAIRS[closest])) closest = i;
  return closest;
}

/** Continuous position along the authored stair junctions, including the current ramp. */
function stairProgress(p: RoutePoint): number {
  if (p.floor === 'surface') return -1;
  const [first, last] = SLOT_BY_FLOOR[p.floor];
  let best = first;
  let distance = Infinity;
  // A ramp may belong to the next chart floor before the courier crosses its height cutoff.
  for (let i = Math.max(first - 1, 0); i <= Math.min(last + 1, STAIRS.length - 2); i++) {
    const a = STAIRS[i], b = STAIRS[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz)));
    const gap = Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t, p.z - a.z - dz * t);
    if (gap < distance) { distance = gap; best = i + t; }
  }
  return best;
}

function within(p: Place, q: Place, metres: number): boolean {
  return Math.abs(p.x - q.x) < metres && Math.abs(p.z - q.z) < metres && Math.abs(p.y - q.y) < metres;
}

function doorOpen(id: string): boolean {
  return G.dungeon?.doorOpen?.(id) ?? id !== 'secret';
}

/** Shared routing for the HUD, Chart, and walking behaviors. No collision proxies are constructed. */
export class Routes {
  private readonly edgeCosts = new Map<number, number>();
  private cache: { origin: RoutePoint; final: RoutePoint; route: RouteView; revision: string } | null = null;
  private callerCache: { origin: Place; spot: RoutePin | null } | null = null;
  private wagonRoute: { wagon: CaravanIntercept; actor: number; turn: number } | null = null;
  private undertowRoute: { actor: number; mark: number; turn: number } | null = null;

  readonly floors = ROUTE_FLOORS;
  readonly roads = ROAD_POINTS;
  floorAt(y: number): RouteFloor { return floorAt(y); }

  levelBand(x: number, z: number): LevelBand {
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r) return { biome: 'oasis', name: 'Lastwater', min: 1, max: 15 };
    for (const road of ROAD_POINTS) {
      if (road.line.some(([rx, rz]) => Math.hypot(x - rx, z - rz) <= ROAD_HALF_WIDTH + 2)) {
        const [min, max] = road.id === 'south' ? [1, 3] : road.id === 'west' ? [3, 7] : road.id === 'east' ? [8, 12] : [11, 15];
        return { biome: 'road', name: road.name, min, max };
      }
    }
    let nearest = 1.24;
    let band: LevelBand = { biome: 'road', name: 'Open Sand', min: 1, max: 15 };
    for (const [id, area] of Object.entries(BIOMES)) {
      if (id === 'oasis') continue;
      const d = Math.hypot(area.x - x, area.z - z) / area.r;
      if (d >= nearest) continue;
      nearest = d;
      band = { biome: area.id, name: area.name, min: area.levelRange[0], max: area.levelRange[1] };
    }
    return band;
  }

  /** Chart destination, including a different floor at the same chart coordinates. */
  routeTo(pin: RoutePin): RouteView | null {
    const m = G.motor?.pos;
    if (!m || !Number.isFinite(pin.x) || !Number.isFinite(pin.z) || (pin.y !== undefined && !Number.isFinite(pin.y))) return null;
    if (pin.id === 'hap_caravan_intercept') {
      const riding = this.singerEvacuation(pin);
      if (riding) return riding;
    }
    if (pin.id === 'main_05_undertow') {
      const riding = this.undertow(pin);
      if (riding) return riding;
    }
    const mounted = !!G.camels?.riding;
    const origin = mounted ? G.camels?.mounted?.pos ?? m : m;
    const from = locate({ x: origin.x, y: mounted ? surfaceY(origin.x, origin.z) : origin.y, z: origin.z, name: 'Current position', floor: G.dungeon?.inside === false ? 'surface' : undefined });
    // The Chart remembers where the speaker was when the pin was set.
    // A shift change can take the trader to another side of the market.
    const chartId = pin.id?.startsWith('chart-') ? pin.id.slice(6) : undefined;
    const speaker = chartId ? G.npcs?.get?.(chartId) : undefined;
    const final = speaker ? locate({
      ...pin, x: speaker.pos.x, y: speaker.pos.y, z: speaker.pos.z, floor: 'surface', near: 2.6,
    }) : locate(pin);
    // Gate centres sit beyond the playable rim. Route to their discovery
    // radius so the marked turn stays on the near side of the boundary.
    if (chartId && POI[chartId]?.kind === 'gate') final.near = POI[chartId].r;
    if (pin.sightline) return {
      next: final, final, path: [final], blocked: false,
      distance: Math.hypot(from.x - final.x, from.y - final.y, from.z - final.z),
    };
    if (mounted && pin.raceGate !== undefined && from.floor === 'surface') {
      const turns = raceTurns(from.x, from.z, pin.raceGate);
      if (turns) {
        const road = turns.map(([x,z])=>point(x,z,pin.name));
        if (!road.length || dist2(road.at(-1)!,final) > .1) road.push(final);
        return this.finishRoute(from, final, road, false);
      }
    }
    const returnFloor = from.floor === 'surface' && final.floor !== 'surface' ? G.dungeon?.resumePoint?.()?.y : undefined;
    // A chart sampled during a Lash pop can still be outside the next ring's reach.
    const haulLanding = inErgHaulway(from) && G.motor?.state === 'ground' && G.motor?.grounded;
    const revision = ['door1', 'door2', 'door3', 'secret'].map((door) => Number(doorOpen(door))).join('') +
      Number(!!G.story?.has?.('pulpit_gate_open')) + Number(!!G.story?.has?.('spire_lit:spire_redwall')) + Number(!!G.story?.has?.('sink_open')) + Number(mounted) +
      (returnFloor === undefined ? '' : `/${returnFloor}`) +
      (!mounted && looseRazorToe(from) ? '/razor-toe' : '') +
      (onRazorFace(from,mounted) ? '/razor-face' : '') +
      (haulLanding ? '/haulway-ground' : inErgHaulway(from) && G.motor?.lashDestination ? '/haulway-pull' : '') +
      (G.happenings?.roadBlocked?.('east') ? `@${G.happenings.active?.site.x},${G.happenings.active?.site.z}` : '');
    const c = this.cache;
    const direct = c?.route.next;
    const preciseTurn = direct?.id === PULPIT_HOIST.useId || direct?.id === 'cradle_draw' || direct?.id === 'threadneedle_arc' || direct?.id === 'well_tread' || direct?.id === 'razor_downhill' || direct?.id?.startsWith('erg_haul_') ||
      direct?.name === 'Dismount and climb the windward shoulder';
    const cacheRange = preciseTurn ? .55 : from.floor === 'surface' ? 4 : 1.75;
    const targetRange = speaker && dist2(from, final) < 12 ? .35 : 1.5;
    if (c && c.revision === revision && final.name === c.final.name && final.floor === c.final.floor && final.near === c.final.near && dist3(final, c.final) < targetRange && dist3(c.origin, from) < cacheRange && (c.route.next === c.route.final || !within(from, c.route.next, 2.2))) {
      return c.route;
    }
    const route = this.build(from, final, mounted);
    this.cache = { origin: from, final, route, revision };
    return route;
  }

  tracked(pin?: RoutePin): RouteView | null {
    if (pin) return this.routeTo(pin);
    const list: Waypoint[] = G.quests?.getWaypoints?.() ?? [];
    const target = primaryPin(list, G.quests?.focusId);
    return target ? this.routeTo({ ...target, name: target.label, id: target.questId }) : null;
  }

  /** Array of reachable turn points available to walking actors. Empty if no continuous route exists. */
  walk(from: Place, to: Pick<Place, 'x' | 'z'>, wide = false): RoutePoint[] {
    const goal = point(to.x, to.z, 'Destination');
    return this.surfacePath(from, goal, wide) ?? [];
  }

  /** Cheap first choice before a called camel searches for bends around buildings. */
  rideLine(from: Place, to: Place): boolean { return this.clear(from, to, true); }

  /** Try small reverse searches first and leave the full searches to separate frames. */
  *recallPath(from: Place, to: Place): Generator<void, RoutePoint[] | null> {
    const start = point(from.x,from.z,'Call approach',from.y);
    const goal = point(to.x,to.z,'Meet the caller',to.y);
    const reverse = this.search(to,start,GRID,true,240);
    if (reverse) {
      const approach = [...reverse.slice(0,-1).reverse(),goal];
      if (approach.every((turn,i)=>this.clear(i ? approach[i-1] : from,turn,true))) return approach;
    }
    yield;
    const broad = this.search(from,goal,GRID,true,1900);
    if (broad || dist2(from,to) >= 80) return broad;
    yield;
    return this.search(from,goal,FINE,true,1800);
  }

  private undertow(pin: RoutePin): RouteView | null {
    const singer = G.singer;
    const mark = UNDERTOW_MARKS.findIndex(m => dist2(m,pin) < .8);
    if (!singer?.riding || !singer.nav?.built || mark < 0 || G.quests?.currentStep?.('main_05_undertow')?.id !== 'ride') {
      this.undertowRoute = null;
      return null;
    }
    const from = locate({ ...singer.headPos, name:'Singer', floor:'surface' });
    const turns = UNDERTOW_TURNS[mark].map(([x,z,name]) => point(x,z,name));
    let route = this.undertowRoute;
    if (!route || route.actor !== singer.id || route.mark !== mark) {
      const turn = mark === 1 && from.x >= -157 ? 2 : 0;
      route = this.undertowRoute = { actor:singer.id, mark, turn };
    }
    // The nose can leave a waypoint on the inside of a bend. Retire
    // that turn when we pass its cross section, before aiming back at
    // the point leads the rider into a full circuit.
    if (mark === 1) {
      if (route.turn === 0 && from.z >= 100) route.turn = 1;
      if (route.turn === 1 && from.x >= -164) route.turn = 2;
    }
    while (route.turn < turns.length - 1 && dist2(from,turns[route.turn]) < 16) route.turn++;
    const final = locate(pin);
    return this.finishRoute(from,final,turns.slice(route.turn),false,this.saddleBearing(from,turns[route.turn]));
  }

  /** The camera looks from the saddle while the head clears the channel. */
  private saddleBearing(head: RoutePoint, next: RoutePoint, lookAhead = 0): RoutePoint {
    const rider = G.motor?.pos;
    if (!rider) return next;
    const dx = next.x - head.x, dz = next.z - head.z;
    const lead = Math.max(1, lookAhead / Math.max(.01, Math.hypot(dx,dz)));
    return point(rider.x + dx * lead,rider.z + dz * lead,next.name);
  }

  private singerEvacuation(pin: RoutePin): RouteView | null {
    const singer = G.singer, wagon = G.happenings?.intercept;
    if (!singer?.riding || !singer.nav?.built || wagon?.status !== 'moving') {
      this.wagonRoute = null;
      return null;
    }
    const from = locate({ ...singer.headPos, name: 'Singer', floor: 'surface' });
    const final = locate(pin);
    let route = this.wagonRoute;
    if (!route || route.wagon !== wagon || route.actor !== singer.id) {
      // A courier joining the route already north of town should keep going to the wagon.
      let turn = 0;
      if (from.z < -49 && dist2(from, final) < 78) turn = SINGER_WAGON_TURNS.length;
      else {
        let gap = dist2(from, SINGER_WAGON_TURNS[0]);
        for (let i = 1; i < SINGER_WAGON_TURNS.length; i++) {
          const a = SINGER_WAGON_TURNS[i - 1], b = SINGER_WAGON_TURNS[i];
          const dx = b.x - a.x, dz = b.z - a.z;
          const t = Math.max(0, Math.min(1, ((from.x - a.x) * dx + (from.z - a.z) * dz) / (dx * dx + dz * dz)));
          const d = Math.hypot(from.x - a.x - dx * t, from.z - a.z - dz * t);
          if (d >= gap) continue;
          gap = d;
          turn = i;
        }
      }
      route = this.wagonRoute = { wagon, actor: singer.id, turn };
    }
    const path = [
      ...SINGER_WAGON_TURNS.map(p => point(p.x, p.z, p.name)),
      final,
      point(final.x + 24, final.z - 14, 'Ride through to lay a wake beside the wagon'),
    ];
    while (route.turn < path.length - 1 && this.passedWagonTurn(from, path, route.turn)) route.turn++;
    const direct = path[route.turn];
    let guide = direct;
    if (route.turn === 1 && from.x < -34 && from.x > -57 && from.z > 101 && singer.heading > 2.19) {
      // Bring the head back onto the west line before the outer bank pushes it into a full circle.
      guide = point(-66, 85, direct.name);
    }
    if (route.turn <= 2 && route.turn >= 1 && from.x < -77 && from.x > -91 && from.z < 94 && singer.heading > 0 && singer.heading < .84) {
      guide = point(-96, 93, direct.name);
    }
    return this.finishRoute(from, final, path.slice(route.turn), false, this.saddleBearing(from,guide,29));
  }

  private passedWagonTurn(from: RoutePoint, path: RoutePoint[], index: number): boolean {
    const arrival = path[index];
    const turn = SINGER_WAGON_TURNS[index];
    const reach = !turn ? 4.5 : 'reach' in turn ? turn.reach : SINGER_TURN_REACH;
    if (dist2(from, arrival) < reach) return true;
    // The western flats also carry a rider around the low side of the saddle.
    if (index < 3 && from.x < -84 && from.z < 72) return true;
    if (index < 4 && from.x < -80 && from.z < 34) return true;
    // Advance on crossing the turn even when the rider skirted the point on one side.
    const start = path[index-1] ?? { x:arrival.x + 35, z:arrival.z };
    const end = path[index+1];
    const incoming = Math.max(.01, dist2(start, arrival)), outgoing = Math.max(.01, dist2(arrival, end));
    const dx = (arrival.x-start.x)/incoming + (end.x-arrival.x)/outgoing;
    const dz = (arrival.z-start.z)/incoming + (end.z-arrival.z)/outgoing;
    const length = Math.hypot(dx, dz);
    const x = from.x-arrival.x, z = from.z-arrival.z;
    const width = !turn ? 6 : 'reach' in turn ? 19 : 40;
    return x*dx + z*dz > 2*length && Math.abs(x*dz - z*dx) < width*length;
  }

  /** Find sand broad enough for the Singer's pass and reachable from the Sink rim. */
  callerGround(): RoutePin | null {
    const m = G.motor?.pos, singer = G.singer, nav = singer?.nav;
    if (!m || !nav?.built || G.dungeon?.inside) return null;
    const cached = this.callerCache;
    if (cached && dist3(m, cached.origin) < 1.8) return cached.spot;
    const origin = { x: m.x, y: m.y, z: m.z };
    const save = (spot: RoutePin | null) => { this.callerCache = { origin, spot }; return spot; };
    const sand = (x: number, z: number) => typeof singer.canCallAt === 'function' ? singer.canCallAt(x, z)
      : !!G.terrain?.isLooseSand(x, z) && nav.sandClear(x, z) >= 7;
    const name = 'Find open sand to plant the Caller';
    if (sand(m.x, m.z)) return save({ ...origin, name, near: 2.2 });
    const { x, z } = SINK_CALL_SAND;
    const broadside = sand(x, z) ? { ...point(x, z, name), near: 2.2 } : null;
    if (broadside && dist2(m, broadside) < 28 && this.clear(origin, broadside)) return save(broadside);
    const bearing = Math.atan2(m.z - SINK.z, m.x - SINK.x);
    const known: RoutePoint[] = [];
    for (const radius of [7, 12, 19, 27, 36, 46]) for (const turn of [0, -1, 1, -2, 2, -3, 3, 4]) {
      const a = bearing + turn * Math.PI / 4;
      const x = m.x + Math.cos(a) * radius, z = m.z + Math.sin(a) * radius;
      if (!sand(x, z)) continue;
      const patch = { ...point(x, z, name), near: 2.2 };
      if (this.clear(origin, patch)) return save(patch);
      if (known.length < 4) known.push(patch);
    }
    const nearby = known.find(p => this.surfacePath(origin, p));
    if (nearby) return save(nearby);
    return save(broadside);
  }

  private build(from: RoutePoint, final: RoutePoint, mounted: boolean): RouteView {
    let path: RoutePoint[];
    let blocked = false;
    let action: RoutePoint | undefined;
    if (from.floor === 'surface' && final.floor !== 'surface') {
      ({ path, blocked, action } = this.dungeonApproach(from, final, mounted));
    } else if (from.floor !== 'surface' || final.floor !== 'surface') {
      ({ path, blocked } = this.dungeonPath(from, final));
    } else if (dist2(final, POI.razor_crest) < 2) {
      ({ path, blocked, action } = this.razorRoute(from, mounted));
    } else {
      const watch = this.watchApproach(from, final, mounted);
      if (watch) return this.finishRoute(from, final, watch, false);
      const climb = this.climbApproach(from, final, mounted);
      if (climb && !climb.walkTo) {
        return this.finishRoute(from, final, climb.path, false);
      }
      const surfaceTarget = climb?.walkTo ?? final;
      const descent = this.roostDescent(from, surfaceTarget) ?? this.spireDescent(from, surfaceTarget) ?? this.watchDescent(from, surfaceTarget);
      const hoist = this.pulpitDescent(descent.at(-1) ?? from, surfaceTarget);
      if (hoist) descent.push(...hoist.path);
      const entry = descent.at(-1) ?? from;
      const ride = mounted && !descent.length;
      const approach: { path: RoutePoint[]; action?: RoutePoint } | null =
        this.ergApproach(entry, surfaceTarget, ride) ?? this.cradleApproach(entry, surfaceTarget, ride)
        ?? this.spireApproach(entry, surfaceTarget, ride) ?? this.razorReturn(entry, surfaceTarget, ride);
      const turns = approach?.path ?? this.destinationPath(entry, surfaceTarget, ride);
      action = hoist?.onDeck ? hoist.board : approach?.action;
      path = [...descent, ...(turns ?? this.partialSurface(entry, surfaceTarget))];
      blocked = !turns;
      if (turns && climb) path.push(...climb.path);
    }
    return this.finishRoute(from, final, path, blocked, action);
  }

  private finishRoute(from: RoutePoint, final: RoutePoint, path: RoutePoint[], blocked: boolean, action?: RoutePoint): RouteView {
    const close = (p: RoutePoint) => p.name === 'Line up with Hask’s gate' ? dist2(from,p) < .65
      : p.id === 'cradle_draw' || p.id === 'spire_rim' ? dist2(from, p) < .75
      : p.id === 'razor_waymark' || p.id === 'razor_downhill' ? dist2(from,p) < 2.25
      : p.id === 'threadneedle_traverse' || p.id === 'threadneedle_arc' || p.id === 'well_tread' ? dist2(from,p) < .9
      : p.name === 'Climb the windward shoulder' && p.z < 86
      ? dist2(from, p) < 1.15 && Math.abs(from.y - p.y) < 1.5
      : within(from, p, p.floor === 'surface' ? (p.name.includes('chute') ? 3 : 1.5) : 1.7);
    let next = action ?? path.find((p) => !close(p)) ?? path.at(-1) ?? final;
    if (blocked && path.length === 0) next = { ...from, name: 'Find another approach' };
    let distance = 0;
    let previous = from;
    for (const p of path) {
      distance += dist3(previous, p);
      previous = p;
    }
    return { next, final, path, distance, blocked };
  }

  private ergApproach(from: RoutePoint, final: RoutePoint, mounted: boolean): { path: RoutePoint[]; action?: RoutePoint } | null {
    const haulway = this.ergHaulway(from, final, mounted);
    if (haulway) return haulway;
    if (dist2(final, POI.spire_erg) > 32) return null;
    const aroundPier = !mounted && this.threadneedleEast(from, final);
    if (aroundPier) return { path:aroundPier };
    const lowerBank = from.x > -124 && from.z < 124.5 && from.z > 114 && from.y < 26;
    const runout = lowerBank ? null : this.ergRunout(from, final, mounted, !mounted && this.onThreadneedleFace(from));
    if (runout) return { path: runout };
    if (from.x > -126.5 && from.x < -103 && from.z > 100 && from.z < 124.5) {
      const traverse = THREADNEEDLE_TRAVERSE.map(([x,z]) => ({ ...point(x,z,'Cross the exposed stone below Threadneedle'), id:'threadneedle_traverse' }));
      const path: RoutePoint[] = [];
      let start = 0;
      if (threadneedleTraverseDistance(from.x,from.z) < 2) {
        const ahead = traverse.findIndex(p => p.x < from.x - .92);
        start = ahead < 0 ? traverse.length : ahead;
      } else {
        const approach = this.surfacePath(from,traverse[0],mounted);
        if (!approach) return null;
        path.push(...approach);
        start = 1;
      }
      path.push(...traverse.slice(start));
      const arrival = this.ergRunout(path.at(-1) ?? from, final, mounted);
      if (arrival) return { path:[...path,...arrival] };
    }
    if (from.x < -175 || (from.x < -116 && from.z >= 127)) return null;
    const path: RoutePoint[] = [];
    if (from.x > -84 && from.z > 134) {
      const fork = point(12, 108, 'Return north along the Salt Road');
      const road = this.surfacePath(from, fork, mounted);
      if (!road) return null;
      path.push(...road);
    }
    const ridge = this.razorRoute(path.at(-1) ?? from, mounted);
    if (ridge.blocked) return null;
    path.push(...ridge.path);
    const arrival = this.ergRunout(path.at(-1)!, final, false, true);
    return arrival ? { path: [...path, ...arrival], action: ridge.action } : null;
  }

  private threadneedleEast(from: RoutePoint, final: RoutePoint): RoutePoint[] | null {
    const {x,z} = from;
    if (x < -107.9 || x > -94 || z < 103.8 || z > 125 ||
      (x <= -103.15 && z < 119.8) || threadneedleTraverseDistance(x,z) < 1.4) return null;
    const arc = THREADNEEDLE_EAST_ARC.map(([tx,tz]) => ({
      ...point(tx,tz,'Curve around the far pier'), id:'threadneedle_arc',
    }));
    const start = z < 116.25 ? 0 : z < 119.9 ? 1 : x > -103.65 ? 2 : x > -106.35 ? 3 : arc.length;
    const stone = THREADNEEDLE_TRAVERSE.map(([tx,tz]) => ({
      ...point(tx,tz,'Cross the exposed stone below Threadneedle'), id:'threadneedle_traverse',
    }));
    const approach = this.surfacePath(from,arc[start] ?? stone[0]);
    if (!approach) return null;
    const path = arc[start] ? [...approach,...arc.slice(start + 1),...stone] : [...approach,...stone.slice(1)];
    const arrival = this.ergRunout(path.at(-1)!,final,false);
    return arrival ? [...path,...arrival] : null;
  }

  private ergHaulway(from: RoutePoint, final: RoutePoint, mounted: boolean): { path: RoutePoint[]; action?: RoutePoint } | null {
    const { foot, shelf, deck, transfer, crest } = ERG_HAULWAY;
    if (!inErgHaulway(from) ||
      (dist2(final, POI.spire_erg) > 19 && dist2(final, ERG_REST) > 3)) return null;
    if (final.y < 17) return null;
    const range = G.rpg?.getWeapon?.('whip')?.grappleRange;
    if (!range) return null;
    const points = G.grapplePoints;
    const grips = [shelf, transfer, crest].map(({ id }) => points?.list.find((p: GrapplePoint) => p.src === id && p.enabled));
    if (!points || !grips.every((p): p is GrapplePoint => !!p)) return null;
    const names = ['Lash to the survey ring', 'Lash to the haulers’ deck', 'Lash to the upper bank'];
    const turns = grips.map((p, i) => ({ ...point(p.pos.x, p.pos.z, names[i], p.pos.y, 'surface'), id: p.src }));
    const boardY = surfaceY(deck.x, deck.z) + deck.lift;
    // The bank beyond this narrow deck is a slip face. On release
    // do not turn the courier toward a path below it or a distant lip.
    const flying = G.motor?.lashDestination;
    if (!mounted && flying && grips[1].pos.distanceToSquared(flying) < .01) {
      const landing = { ...point(deck.x, deck.z, 'Land on the haulers’ deck', boardY, 'surface'), id:'erg_haul_landing' };
      return { path:[landing, turns[2], final], action:landing };
    }
    const high = dist2(from,deck) < 6 && from.y > boardY - 1.3;
    const middle = dist2(from,shelf) < 7.6 && from.z < 213 && from.y > surfaceY(shelf.x,shelf.z) - 1;
    const rung = high ? 2 : middle ? 1 : 0;
    const action = turns[rung];
    const path = [...turns.slice(rung), final];
    if (!mounted && dist2(from,action) < range - .5) {
      const hand = grips[rung].pos.clone().set(from.x, from.y + COMBAT_TUNING.whipHandHeight, from.z);
      if (points.clear(hand, grips[rung])) return { path, action };
    }
    const toe = { ...point(foot.x, foot.z, 'Reach the striped posts in the wash'), id: 'erg_haul_foot' };
    if (mounted && dist2(from,toe) < 2.6 && (G.terrain?.slopeAt(from.x,from.z) ?? Infinity) < .52) {
      return { path:[toe,...path], action:{ ...from, name:'Dismount at the striped posts', id:toe.id } };
    }
    if (rung !== 0 || from.y > 7) return null;
    const walk = this.surfacePath(from, toe, mounted);
    return walk ? { path: [...walk, ...path] } : null;
  }

  private cradleApproach(from: RoutePoint, final: RoutePoint, mounted: boolean): { path: RoutePoint[] } | null {
    if (dist2(final, POI.singers_cradle) > 6 || from.x > -115 || from.z < -136 || from.z >= 31) return null;
    const path: RoutePoint[] = [];
    let last = from;
    // From the steps, keep the plinth on the right until the west
    // bank opens. Cutting into the eastern gully triggers another slide.
    if (from.z < -116 && from.x > -136) {
      const bends=[[-121.5,-131.65],[-126.5,-131.25],[-133.4,-127.7],[-137.8,-120.2]];
      for(const [x,z] of bends){
        if (from.x<x+.8 && (from.x<-123 || from.z<z+1.2)) continue;
        const turn={...point(x,z,'Go around the foot of the stair'),id:'cradle_draw'};
        const leg=this.surfacePath(last,turn,mounted);
        if(!leg)return null;
        path.push(...leg);
        last=turn;
      }
    }
    for (const edge of CRADLE_DRAW) {
      // Both narrow bends must be passed before stepping out below the slip face.
      if (from.z > edge.z + .3 || dist2(from, edge) < .75) continue;
      const name = edge.z > 19 ? 'Enter the Cradle from the east'
        : edge.z >= 10 ? 'Round the north edge of the slip face' : 'Follow the shallow draw toward the Cradle';
      const turn = { ...point(edge.x, edge.z, name), id: 'cradle_draw' };
      const leg = this.surfacePath(last, turn, mounted);
      if (!leg) return null;
      path.push(...leg);
      last = turn;
      if (final.near && dist2(turn, final) < final.near * .92) return { path };
    }
    const arrival = this.destinationPath(last, final, mounted);
    return arrival ? { path: [...path, ...arrival] } : null;
  }

  private onThreadneedleFace(from: RoutePoint): boolean {
    if (from.y < 18) return false;
    const [ax, az] = RAZOR_TRAIL.at(-1)!;
    const [bx, bz] = ERG_RUNOUT[0];
    if ((from.x >= bx - 7 && from.z >= bz + 2) || Math.hypot(from.x - bx, from.z - bz) < 3.4) return false;
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((from.x - ax) * dx + (from.z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(from.x - ax - t * dx, from.z - az - t * dz) < 8;
  }

  private ergRunout(from: RoutePoint, final: RoutePoint, wide: boolean, fromRidge = false): RoutePoint[] | null {
    const line = ERG_RUNOUT.map(([x, z], i) => point(x, z, i === 0 ? 'Slide off toward Threadneedle’s runout' : 'Follow the shallow runout toward the Erg Spire'));
    if (!fromRidge && (from.y < 16 || !line.some((p) => dist2(p, from) < 18))) return null;
    const next = fromRidge ? line : line.filter(({ z }) => z > from.z + 1.2);
    const path: RoutePoint[] = [];
    let last = from;
    for (const turn of next) {
      const leg = this.surfacePath(last, turn, wide);
      if (!leg) return null;
      path.push(...leg);
      last = turn;
      if (final.near && dist2(turn, final) < final.near * 0.92 && (final.near > 8 || Math.abs(turn.y - final.y) < 1.8)) return path;
    }
    const arrival = this.destinationPath(last, final, wide);
    return arrival ? [...path, ...arrival] : null;
  }

  private spireHeight(access: SpireAccess): number {
    const { x, z } = access.centre;
    return spireBase(access, surfaceY(x, z)) + SPIRE_PLATFORM_RISE;
  }

  private onSpireDais(from: RoutePoint, access: SpireAccess): boolean {
    const lift = from.y - this.spireHeight(access);
    return dist2(from, access.centre) < 6.6 && lift > -0.5 && lift < 2.52;
  }

  /** The centre is solid, as is the key socket on the upper step. Walk
   * out onto the clear rim before turning toward either the key or stair. */
  private spireRim(from: RoutePoint, access: SpireAccess, face=access.face): RoutePoint[] {
    const {centre}=access;
    const start=Math.atan2(from.x-centre.x,from.z-centre.z);
    const turn=angleDelta(start,face);
    const radius=dist2(from,centre);
    const height=this.spireHeight(access);
    const rim=(a:number)=>({
      ...point(centre.x+5.51*Math.sin(a),centre.z+5.51*Math.cos(a),'Follow the outer ring of the Spire',height),
      id:'spire_rim',
    });
    const path:RoutePoint[]=[];
    if(radius<4.4 && Math.abs(turn)>.25)path.push(rim(start));
    // Keep each chord outside the socket, even when cutting a corner.
    for(let d=.81;d<Math.abs(turn)-.17;d+=.81) path.push(rim(start+Math.sign(turn)*d));
    return path;
  }

  private spireDescent(from: RoutePoint, final: RoutePoint): RoutePoint[] | null {
    for (const access of SPIRE_ACCESSES) {
      if (dist2(final,access.centre)<=7.2 || dist2(from,access.centre)>access.outer+.5) continue;
      const {face,centre,outer,stairRise}=access;
      const height=this.spireHeight(access);
      const foot=point(access.foot.x,access.foot.z,'Return to open ground');
      if (this.onSpireDais(from,access)) {
        if (access===MARROW_ACCESS && dist2(final,POI.singers_cradle)<6) {
          // The lantern stair empties into a steep-sided hollow on the
          // wrong side of the hill. Step down the western courses into
          // the long, open draw, in sight of the first trail cairn.
          const edge=point(-132.58,-114.85,'Take the west rim toward the Cradle',height);
          const bearing=Math.atan2(edge.x-centre.x,edge.z-centre.z);
          return [...this.spireRim(from,access,bearing),edge,point(-137.5,-112,'Step down onto the ash')];
        }
        const top=point(access.top.x,access.top.z,'Leave by the lantern stair',height);
        return [...this.spireRim(from,access),top,foot];
      }
      // Keep following the solid stair all the way down. The grid
      // sits below the treads and its first ray can strike a riser.
      const dx=from.x-centre.x, dz=from.z-centre.z;
      const along=dx*Math.sin(face)+dz*Math.cos(face);
      const lateral=dx*Math.cos(face)-dz*Math.sin(face);
      if (along<6.3 || along>outer+.42 || Math.abs(lateral)>SPIRE_STAIR_WIDTH*.54) continue;
      const tread=height-.1-(along-6.3)*stairRise/SPIRE_STAIR_DEPTH;
      if (from.y>tread-.54 && from.y<tread+1.6) return [foot];
    }
    return null;
  }

  private pulpitDescent(from: RoutePoint, final: RoutePoint): { path: RoutePoint[]; board: RoutePoint; onDeck: boolean } | null {
    const lift = PULPIT_HOIST;
    const mesa = lift.massif;
    if (!G.story?.has?.('spire_lit:spire_redwall') || from.y < mesa.top - 4 || dist2(from, mesa) > mesa.rx + 7 ||
      (final.y > mesa.top - 8 && dist2(final, mesa) < mesa.rx + 4)) return null;
    const board = { ...point(lift.board.x, lift.board.z, 'Ride the Banner windlass down', lift.board.y), id: lift.useId };
    const onDeck = dist2(from, board) <= lift.board.radius && Math.abs(from.y - board.y) < 2.6;
    // The rim is mesh stone above the underlying heightfield. Use the summit's
    // actual walking plane when the ordinary ground samples drop below it.
    const stairs = onDeck ? [board] : this.surfacePath(from, board) ?? this.walkInside(from, board);
    if (!stairs) return null;
    return { path: [...stairs, point(lift.landing.x, lift.landing.z, 'Leave the windlass landing')], board, onDeck };
  }

  private spireApproach(from: RoutePoint, final: RoutePoint, mounted: boolean): { path: RoutePoint[]; action?: RoutePoint } | null {
    const access = SPIRE_ACCESSES.find(v => dist2(final, v.socket) < 0.75 ||
      (dist2(final, v.centre) < 1 && (final.near ?? 0) < 6));
    const marrow = MARROW_ACCESS.centre;
    const marrowGrounds = dist2(final, marrow) < 1 && (final.near ?? 0) >= 18;
    if (!marrowGrounds && !access) return null;
    const path: RoutePoint[] = [];
    let last = from;
    if ((marrowGrounds || access === MARROW_ACCESS) && from.z < -138 && MARROW_BONE_LINE.some(([x, z]) => dist2(from, { x, z }) < 23)) {
      for (const [x, z] of MARROW_BONE_LINE) {
        if (z <= from.z + 1.15) continue;
        const turn = point(x, z, 'Follow the dry shoulder toward Marrow');
        const leg = this.surfacePath(last, turn, mounted);
        if (!leg) return null;
        path.push(...leg);
        last = turn;
        if (marrowGrounds && final.near && dist2(turn, final) < final.near * 0.9) return { path };
      }
    }
    if (!access) return null;
    const summit = this.spireHeight(access);
    const socket = point(access.keyLanding.x, access.keyLanding.z, final.name, summit + 0.17);
    if (this.onSpireDais(from, access)) return { path: [...this.spireRim(from,access),socket] };
    const foot = point(access.foot.x, access.foot.z, 'Reach the lantern stair');
    const top = point(access.top.x, access.top.z, 'Climb the lantern stair to the socket', summit);
    const dx = from.x - access.centre.x, dz = from.z - access.centre.z;
    const run = dx * Math.sin(access.face) + dz * Math.cos(access.face);
    const side = dx * Math.cos(access.face) - dz * Math.sin(access.face);
    if (mounted && dist2(from, foot) < 6) return { path: [foot, top, final], action: { ...from, name: 'Dismount at the lantern stair' } };
    if (!mounted && run <= access.outer + 0.75 && run > 5.5 && Math.abs(side) < SPIRE_STAIR_WIDTH * 0.47) return { path: [top, socket] };
    const approach = this.surfacePath(last, foot, mounted);
    return approach ? { path: [...path, ...approach, top, socket] } : null;
  }

  private razorRoadPath(from: RoutePoint, mounted: boolean, returning = false, endIndex = 0): RoutePoint[] | null {
    const marks = RAZOR_WAYMARKS.map(({x,z,out,back}, i) => ({
      ...point(x,z,returning ? back : !mounted && i === RAZOR_WAYMARKS.length - 1 ? 'Reach the windward shoulder' : out, surfaceY(x,z), 'surface'),
      id: 'razor_waymark',
    }));
    const dir = returning ? -1 : 1;
    let turn = returning ? marks.length - 1 : 0;
    let gap = Infinity;
    for (let i = 1; i < marks.length; i++) {
      const a = marks[i - 1], b = marks[i];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx,dz);
      const t = Math.max(0, Math.min(1, ((from.x-a.x)*dx + (from.z-a.z)*dz) / (l*l)));
      const d = Math.hypot(from.x-a.x-dx*t, from.z-a.z-dz*t);
      if (d >= gap) continue;
      gap = d;
      turn = returning ? i - 1 : i;
      // Well off the road, join it at the closer end of the leg.
      if (d > 8) turn = t < .5 ? i - 1 : i;
    }
    if (!returning && from.x > marks[0].x + 1.6) turn = 0;
    // The low basin and the pale stakes are separated by a thin slip
    // face. A line back to the nearest post can be uphill on loose sand
    // for just one stride, enough to trigger a slide on every attempt.
    // Rejoin at the pennant on the open floor instead.
    if (returning && !mounted && from.z >= 48 && from.x > (from.z > 77 ? -150 : -158.5)) turn = 3;
    if (returning && turn < endIndex) turn = endIndex;
    const lastMark = returning ? endIndex : marks.length - 1;
    if (turn !== lastMark && dist2(from,marks[turn]) < 2.5) turn += dir;
    const approach = this.surfacePath(from, marks[turn], mounted);
    if (!approach) return null;
    // The auxiliary grid nodes are only used to join the surveyed line around walls, not as its signs.
    const joined = approach.map(q => q.id ? q : { ...q, name: 'Join the marked Bone Road' });
    const remaining = returning ? marks.slice(endIndex, turn).reverse() : marks.slice(turn + 1);
    return [...joined, ...remaining];
  }

  private razorDownhill(from: RoutePoint, mounted: boolean): RoutePoint | null {
    // The northern face is thin enough for a coarse grid edge to miss its steepest sand.
    // Find a one-way descent before asking the usual bidirectional grid for a road to the shoulder.
    if (!onRazorFace(from,mounted)) return null;
    for (const offset of [0, -4, 4, -8, 8]) {
      const x = from.x + offset, z = Math.min(74, from.z - 5.5);
      const y = surfaceY(x,z);
      if (Math.abs(y - from.y) > 15 || G.terrain.slopeAt(x,z) > .37) continue;
      const travel = Math.hypot(offset,z-from.z), count = Math.ceil(travel / .55);
      let px = from.x, pz = from.z, py = surfaceY(px,pz);
      let pass = true;
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        const nx = from.x+offset*t, nz = from.z+(z-from.z)*t, ny = surfaceY(nx,nz);
        const climb = (ny-py)*count/travel;
        const span = Math.hypot(nx-px,ny-py,nz-pz);
        if (climb > .42 || climb < -3.25 || (G.physics && raycastWorld(px,py+.85,pz,(nx-px)/span,(ny-py)/span,(nz-pz)/span,span).hit)) {
          pass = false;
          break;
        }
        px=nx; py=ny; pz=nz;
      }
      if (pass) return { ...point(x,z,'Turn downhill to the low sand',y,'surface'), id:'razor_downhill' };
    }
    return null;
  }

  private razorReturn(from: RoutePoint, final: RoutePoint, mounted: boolean): { path: RoutePoint[] } | null {
    if (from.x > -131 || from.x < -190 || from.z < 37 || from.z > 96 || from.y > 12 ||
      final.x < -129 || final.z > 40 || final.z < -18) return null;
    const escape = this.razorDownhill(from,mounted);
    const returnIndex = final.x < -91 ? 2 : 0;
    const trail = this.razorRoadPath(escape ?? from,mounted,true,returnIndex);
    if (!trail) return null;
    const arrival = this.destinationPath(trail.at(-1)!, final, mounted);
    return arrival ? { path:[...(escape ? [escape] : []),...trail,...arrival] } : null;
  }

  private razorRoute(from: RoutePoint, mounted: boolean): { path: RoutePoint[]; blocked: boolean; action?: RoutePoint } {
    const stages = RAZOR_APPROACH.map(({ x, z }, i) =>
      point(x, z, i === 0 ? (mounted ? 'Ride to the windward shoulder' : 'Reach the windward shoulder') : 'Climb the windward shoulder', surfaceY(x, z), 'surface'));
    const foot = stages[0];
    const path: RoutePoint[] = [];
    let start = 1;
    let action: RoutePoint | undefined;
    if (mounted) {
      const gate = PEN.westGate;
      if (from.x > gate.x-.3 && from.x < 30.2 && from.z > -2.6 && from.z < 10.2) {
        if (Math.abs(from.z - gate.z) > .95) path.push(point(gate.x + 2.1, gate.z, 'Line up with Hask’s gate'));
        path.push(point(gate.x - 2.15, gate.z, 'Walk Patience through the pen gate'));
      }
      const stop = point(RAZOR_RIDE_STOP.x, RAZOR_RIDE_STOP.z, 'Ride to the windward shoulder');
      const slope = G.terrain?.slopeAt(from.x,from.z) ?? Infinity;
      const atToe = from.z < 80 && razorTrailDistance(from.x,from.z) < 2 && slope < 50 * Math.PI / 180;
      const safe = atToe || (dist2(from, stop) < 3.25 && slope < 0.53);
      if (safe) action = { ...from, name: 'Dismount and climb the windward shoulder' };
      else {
        const escape = this.razorDownhill(from, true);
        if (escape) path.push(escape);
        const start = path.at(-1) ?? from;
        const marked = start.z < 96 && start.z > -18 && start.x > -190 ? this.razorRoadPath(start,true) : null;
        const arrival = marked ?? this.surfacePath(start, stop, true);
        if (!arrival) return { path:[...path,...this.partialSurface(start, stop)], blocked:true };
        path.push(...arrival);
      }
      path.push(foot);
    } else if (looseRazorToe(from)) {
      let last = from;
      const contour = from.z > 71.4 ? RAZOR_FOOT_RECOVERY : RAZOR_FOOT_RECOVERY.slice(1);
      for (const {x,z} of contour) {
        const turn = point(x,z,'Circle the loose toe of the Razor');
        const leg = this.surfacePath(last,turn);
        if (!leg) return { path:[...path,...this.partialSurface(last,turn)], blocked:true };
        path.push(...leg);
        last = turn;
      }
      path.push(foot);
    } else if (razorTrailDistance(from.x, from.z) > 6 && from.y < 12) {
      const escape = this.razorDownhill(from,false);
      if (escape) path.push(escape);
      const start = escape ?? from;
      const marked = start.z < 96 && start.z > -18 && start.x > -190 ? this.razorRoadPath(start,false) : null;
      const arrival = marked ?? this.surfacePath(start, foot);
      if (!arrival) return { path:[...path,...this.partialSurface(start, foot)], blocked: true };
      path.push(...arrival);
      if (marked) path.push(foot);
    } else {
      let best = Infinity;
      for (let i = 1; i < stages.length; i++) {
        const a = stages[i - 1], b = stages[i];
        const dx = b.x - a.x, dz = b.z - a.z;
        const progress = Math.max(0, Math.min(1, ((from.x - a.x) * dx + (from.z - a.z) * dz) / (dx * dx + dz * dz)));
        const d = Math.hypot(from.x - a.x - progress * dx, from.z - a.z - progress * dz);
        if (d >= best) continue;
        best = d;
        start = progress > 0.97 ? i + 1 : i;
      }
      if (best > 4) {
        const leg = this.surfacePath(from, stages[start - 1]);
        if (!leg) return { path: this.partialSurface(from, stages[start - 1]), blocked: true };
        path.push(...leg);
      }
    }
    path.push(...stages.slice(start));
    if (!path.length) path.push(stages[stages.length - 1]);
    return { path, blocked: false, action };
  }

  private watchApproach(from: RoutePoint, final: RoutePoint, mounted: boolean): RoutePoint[] | null {
    if (mounted || !isWatchPost(final) || from.y < WATCH_THRESHOLD) return null;
    const gap = dist2(from, final);
    const radius = final.near ?? 9;
    if (gap <= radius) return [final];
    if (gap > radius + 5) return null;
    const reachable = reachFrom(from);
    // The outer ledge belongs to the massif mesh. Look down onto that ledge at
    // the first usable edge of the reach disk, above the terrain's buried seam.
    const heading = Math.atan2(from.z - final.z, from.x - final.x);
    for (const sweep of [0, -.25, .25]) {
      const angle = heading + sweep;
      const x = final.x + Math.cos(angle) * radius * .86;
      const z = final.z + Math.sin(angle) * radius * .86;
      const ground = groundBelow(x, Math.max(from.y,final.y) + 2.5, z, 8);
      if (!ground || ground.y < WATCH_THRESHOLD || !isOpenGround(x,ground.y,z)) continue;
      const edge = point(x,z,final.name,ground.y,'surface');
      if (reachable(edge)) return [edge];
    }
    return null;
  }

  private watchDescent(from: RoutePoint, final: RoutePoint): RoutePoint[] {
    if (from.y < -11 || final.y > WATCH_THRESHOLD || isWatchPost(final)) return [];
    const spine = watchChuteSpine();
    const onWatch = from.y > 9 && dist2(from, WATCH_ROCK) < WATCH_ROCK.rx + 4;
    let section = 0;
    let best = Infinity;
    for (let i = 1; i < spine.length; i++) {
      const a = spine[i - 1], b = spine[i];
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((from.x - a.x) * dx + (from.y - a.y) * dy + (from.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz)));
      const d = Math.hypot(from.x - a.x - dx * t, from.y - a.y - dy * t, from.z - a.z - dz * t);
      if (d >= best) continue;
      best = d;
      section = i;
    }
    if (best > 2.8 && !onWatch) return [];
    const a = best < 2.8 ? section : 0;
    return spine.slice(a).map((p, i) => point(p.x, p.z, i === 0 ? 'Take the sand chute down to Lastwater' : 'Follow the chute', p.y, 'surface'));
  }

  // The east lash lands on the sandstone rim. The sand heightfield
  // is twelve metres below it. Follow the actual rock to the camp.
  private acrossRoost(from: Place, goal: RoutePoint): boolean {
    if (from.y < ROOST.top-2 || Math.abs(goal.y-from.y)>2 ||
      dist2(from,ROOST)>17 || dist2(goal,ROOST)>17 || !reachFrom(from)(goal)) return false;
    const count=Math.ceil(dist2(from,goal)/1.25);
    let y=from.y;
    for(let i=1;i<=count;i++) {
      const x=from.x+(goal.x-from.x)*i/count, z=from.z+(goal.z-from.z)*i/count;
      const ground=groundBelow(x,y+.7,z,1.55);
      // A short step off the seam can strike the steep edge of
      // the rock even though both landing surfaces are level.
      if(!ground || Math.abs(ground.y-y)>.55 || (ground.ny<.72 && ground.y>y+.15)) return false;
      y=ground.y;
    }
    return Math.abs(y-goal.y)<.65;
  }

  private roostDescent(from: RoutePoint, final: RoutePoint): RoutePoint[] | null {
    if (final.y > 29 && dist2(final, ROOST) < 17) return null;
    const run = roostLeeDistance(from.x, from.z);
    const openSummit = from.y > 30 && dist2(from, ROOST) < 18;
    const onDecks = from.y > 3 && run > 15 && run < 34 && dist2(from, roostLeePoint(run)) < ROOST_LEE_HALF_WIDTH + 1.2;
    if (!openSummit && !onDecks) return null;
    const descent: RoutePoint[] = [];
    if (openSummit && (run < 13.2 || dist2(from, roostLeePoint(run)) > 2)) {
      const { x, y, z } = ROOST_LEE_LIP;
      descent.push(point(x, z, 'Take the marked west descent', y));
    }
    for (const deck of ROOST_LEE_DECKS) {
      if (from.y > deck.y + 2) descent.push(point(deck.x, deck.z, 'Step down to the next hoist deck', deck.y));
    }
    descent.push(point(ROOST_LEE_TOE.x, ROOST_LEE_TOE.z, 'Follow the hoist line to the ground'));
    return descent;
  }

  private climbApproach(from: RoutePoint, final: RoutePoint, mounted: boolean): { walkTo?: RoutePoint; path: RoutePoint[] } | null {
    const plateau = MASSIFS.find((m) => final.y >= m.top - 6 && dist2(m, final) < Math.min(m.rx, m.rz) + 5);
    if (!plateau || from.y >= plateau.top - 3) return null;
    if (plateau.id === 'lastwater_rock') return { walkTo: point(-34, 4, 'Reach the Lastwater Rock lash ledges'), path: [final] };
    const climb = CLIMBS.find((c) => c.massif === plateau.id);
    if (!climb) return null;
    const foot = climbFoot(climb.id);
    if (climb.id === 'pulpit' && !G.story?.has?.('pulpit_gate_open')) {
      return { walkTo: { ...point(PULPIT_GATE.x, PULPIT_GATE.z, 'Unlock the Pulpit gate'), near: 3.2 }, path: [] };
    }
    const grips: readonly GrapplePoint[] = G.grapplePoints?.list ?? [];
    const stages = grips.filter(p => p.enabled && p.kind === 'stage' && p.src.startsWith(`${climb.id}_`))
      .sort((a, b) => a.pos.y - b.pos.y);
    const walkTo = point(foot.x, foot.z, 'Reach the marked lash climb');
    const atFoot = dist2(from, walkTo) < 3.75 && Math.abs(from.y - walkTo.y) < 3;
    if (atFoot && mounted) return { path: [{ ...walkTo, name: 'Dismount for the lash climb' }] };
    const current = mounted ? -1 : stages.findIndex(({ pos }) => dist2(from, pos) < 4.75 && Math.abs(from.y - pos.y) < 3);
    const remaining = stages.slice(current + 1).map(({ pos }) => point(pos.x, pos.z, 'Lash to the next timber deck', pos.y));
    const last = stages.at(-1)?.pos;
    if (last) {
      const rim = grips.filter(p => p.enabled && p.kind === 'rim' && p.massif?.id === plateau.id)
        .reduce<GrapplePoint | undefined>((nearest, grip) =>
          !nearest || dist3(grip.pos, last) < dist3(nearest.pos, last) ? grip : nearest, undefined);
      if (rim) remaining.push(point(rim.pos.x, rim.pos.z, 'Lash over the rim', rim.pos.y));
    }
    return { walkTo: stages.length && (atFoot || current >= 0) ? undefined : walkTo, path: [...remaining, final] };
  }

  private dungeonApproach(from: RoutePoint, final: RoutePoint, mounted: boolean): { path: RoutePoint[]; blocked: boolean; action?: RoutePoint } {
    const reached = G.dungeon?.resumePoint?.();
    const resume = reached && final.y < reached.y + 2 ? G.interact?.get?.('sink_resume') : null;
    const site = DUNGEON_SITES[0];
    const handle = resume ?? G.interact?.get?.(site.id);
    const entry = { ...point(handle?.x ?? site.x, handle?.z ?? site.z, handle?.prompt ?? site.prompt, handle?.gy, 'surface'),
      near: handle?.radius ?? site.r ?? 7 };
    const open = !!G.story?.has?.('sink_open');
    const atEntry = dist2(from, entry) <= entry.near && Math.abs(from.y - entry.y) <= Math.max(2.6, entry.near * 0.75);
    const action = open && atEntry ? { ...entry, id: handle?.id ?? site.id, name: mounted ? 'Dismount to enter the Sink' : entry.name } : undefined;
    const approach = action ? [action] : this.destinationPath(from, entry, mounted);
    if (!approach) return { path: this.partialSurface(from, entry), blocked: true };
    if (!open) return { path: approach, blocked: true };
    const landing = resume ? locate({ ...reached, name: 'Reached Undercroft landing' }) : STAIRS[0];
    const under = this.dungeonPath(landing, final);
    return { path: [...approach, ...under.path], blocked: under.blocked, action };
  }

  private dungeonPath(from: RoutePoint, final: RoutePoint): { path: RoutePoint[]; blocked: boolean } {
    const rise = G.dungeon?.surface?.() ?? SINK;
    const surfaceExit = point(rise.x, rise.z, 'Leave the Sink', rise.y, 'surface');
    const path: RoutePoint[] = [];
    if (from.floor === 'cantor' && final.floor === 'surface' && (G.story?.has?.('truth_known') || G.dungeon?.state?.cantorDead)) {
      const rope = NODES.points.exit_shortcut;
      const arch = NODES.points.supply_door;
      const landing = point(rope.x, rope.z, 'Use the supply passage exit rope', rope.y, 'cantor');
      if (from.x >= arch.x) {
        const mouth = point(arch.x, arch.z, 'Keepers’ supply passage', arch.y, 'cantor');
        const gallery = this.walkInside(from, mouth);
        if (!gallery) return { path, blocked: true };
        path.push(...gallery);
      }
      const cellar = this.walkInside(path.at(-1) ?? from, landing);
      if (!cellar) return { path, blocked: true };
      path.push(...cellar);
      path.push(...(this.destinationPath(surfaceExit, final, false) ?? [surfaceExit]));
      return { path, blocked: false };
    }
    if (from.floor === 'hall' && from.x < 45.5 && final.x >= 45.5) path.push(...[...VAULT_ROUTE].reverse());
    if (from.floor === 'stair' && from.x < 39 && final.x >= 39) path.push(...[...HIDDEN_ROUTE].reverse());
    const a = stairProgress(path.at(-1) ?? from);
    const b = stairIndex(final);
    const sameRoom = from.floor === final.floor && from.floor !== 'surface' && Math.abs(from.y - final.y) < 2.5;
    const dir = a <= b ? 1 : -1;
    if (!sameRoom) {
      const next = dir > 0 ? Math.ceil(a) : Math.floor(a);
      for (let i = next; dir > 0 ? i <= b : i >= Math.max(b, 0); i += dir) {
        const s = STAIRS[i];
        path.push(s);
        if (s.door && !doorOpen(s.door)) return { path, blocked: true };
      }
    }
    if (final.floor === 'hall' && final.x < 45.5 && from.x >= 45.5) path.push(...VAULT_ROUTE);
    if (final.floor === 'stair' && final.x < 39 && from.x >= 39) {
      path.push(HIDDEN_ROUTE[0]);
      if (!doorOpen('secret')) return { path, blocked: true };
      path.push(HIDDEN_ROUTE[1]);
    }
    if (final.floor === 'surface') {
      const rope = NODES.points.exit_rope;
      path.push(point(rope.x, rope.z, 'Use the Sink stair exit rope', rope.y, 'hall'));
      const reaches = this.destinationPath(surfaceExit, final, false);
      path.push(...(reaches ?? [surfaceExit]));
      return { path, blocked: !reaches };
    }
    const origin = path.at(-1) ?? from;
    if (origin.floor === final.floor && Math.abs(origin.y - final.y) < 0.9) {
      const room = this.walkInside(origin, final);
      if (!room) return { path, blocked: true };
      path.push(...room);
    } else path.push(final);
    return { path, blocked: false };
  }

  private partialSurface(from: Place, final: RoutePoint): RoutePoint[] {
    // Keep a usable next leg when the broader route has one more unresolved rise.
    const original = dist2(from, final);
    const turns: RoutePoint[] = [];
    for (const road of ROAD_POINTS) {
      const gate = road.line.findLast(([x, z]) => Math.hypot(x - TOWN.x, z - TOWN.z) >= 47);
      if (!gate) continue;
      const turn = point(gate[0], gate[1], `${road.name} approach`);
      if (dist2(from, turn) > 5 && dist2(turn, final) + 4 < original && this.clear(from, turn)) turns.push(turn);
    }
    const heading = Math.atan2(final.z - from.z, final.x - from.x);
    for (const turn of [0, -0.48, 0.48, -0.96, 0.96, -1.43, 1.43]) for (const length of [42, 26, 14, 8]) {
      const a = heading + turn;
      const x = from.x + Math.cos(a) * length, z = from.z + Math.sin(a) * length;
      const next = point(x, z, 'Follow the open ground');
      if (dist2(next, final) + 4 < original && this.clear(from, next)) { turns.push(next); break; }
    }
    turns.sort((a, b) => dist2(a, final) - dist2(b, final));
    return turns.length ? [turns[0]] : [];
  }

  private surfacePath(from: Place, final: RoutePoint, wide = false): RoutePoint[] | null {
    if (this.clear(from, final, wide)) return [final];
    const big = this.search(from, final, GRID, wide, 1900);
    if (big) return big;
    if (dist2(from, final) < 80) return this.search(from, final, FINE, wide, 1800);
    return null;
  }

  /** Quest pins belong to the object or place. Navigation can end at its usable edge. */
  private destinationPath(from: Place, goal: RoutePoint, wide: boolean): RoutePoint[] | null {
    if (!wide && this.acrossRoost(from,goal)) return [goal];
    const landing = this.wellLanding(from,goal,wide);
    if (landing) return landing;
    const wet = waterLevel(goal.x, goal.z, G.terrain) > goal.y + 0.4;
    const shore = dist2(goal, POOL) < WELL_RADIUS ? POOL.r + 1.75 : MIRROR_RADIUS + 1.0;
    const radius = Math.min(42, goal.near ?? (wet ? shore / 0.78 : 0));
    if (radius < 2 || this.clear(from, goal, wide)) return this.surfacePath(from, goal, wide);
    const bearing = Math.atan2(from.z - goal.z, from.x - goal.x);
    const probes = [0, -1, 1, -2, 2, -3, 3, 4].map((turn) => {
      const a = bearing + turn * Math.PI / 4, r = radius * 0.78;
      return point(goal.x + Math.cos(a) * r, goal.z + Math.sin(a) * r, wet ? 'Reach the shore' : 'Reach the marked area');
    }).filter((q) => Math.abs(q.x) < PLAY_HALF && Math.abs(q.z) < PLAY_HALF &&
      (radius > 8 || Math.abs(q.y - goal.y) < 1.8));
    for (const q of probes) if (this.clear(from, q, wide)) return [q];
    const direct = this.surfacePath(from, goal, wide);
    if (direct) return direct;
    for (const q of probes.slice(0, 4)) {
      const path = this.surfacePath(from, q, wide);
      if (path) return path;
    }
    return null;
  }

  private wellLanding(from: Place, goal: RoutePoint, wide: boolean): RoutePoint[] | null {
    if (dist2(goal, POOL) > 1 || from.x < POOL.x + 7.4 || Math.abs(from.z - POOL.z) > 24) return null;
    const dry = { ...point(WELL_ENTRY.x,WELL_ENTRY.z,'Find the eastern well steps'), id:'well_tread' };
    if (wide) return this.surfacePath(from,dry,true);
    const wet = { ...point(WELL_TREAD.x,WELL_TREAD.z,'Walk down the well steps'), id:'well_tread' };
    if (dist2(from,dry) < 3.8 && this.clear(from,wet)) return [wet];
    const walk = this.surfacePath(from,dry);
    return walk && this.clear(dry,wet) ? [...walk,wet] : null;
  }

  private walkInside(from: RoutePoint, goal: RoutePoint): RoutePoint[] | null {
    if (this.clearInside(from, goal)) return [goal];
    const dx = goal.x - from.x, dz = goal.z - from.z;
    const metres = Math.hypot(dx, dz);
    if (G.physics && goal.near && metres > 0.05 && metres < goal.near && Math.abs(from.y - goal.y) < 0.9) {
      // A raised pedestal blocks a walking route to its centre, but the prompt wants the player facing it.
      const sight = raycastWorld(from.x, from.y + 1.34, from.z, dx / metres, 0, dz / metres, metres);
      if (!sight.hit || metres - sight.t < 0.35) return [goal];
    }
    const r = Math.min(8, goal.near ?? 0) * 0.65;
    const angle = Math.atan2(from.z - goal.z, from.x - goal.x);
    const edges: RoutePoint[] = [];
    if (r > 0.8) for (const turns of [0, -1, 1, -2, 2, 4]) {
      const a = angle + turns * Math.PI / 4;
      const landing = point(goal.x + Math.cos(a) * r, goal.z + Math.sin(a) * r, 'Approach from open floor', goal.y, goal.floor);
      if (this.clearInside(from, landing)) return [landing];
      edges.push(landing);
    }
    for (const end of [goal, ...edges.slice(0, 2)]) {
      const path = this.search(from, end, FINE, false, 1050, goal.y);
      if (path) return path;
    }
    return null;
  }

  private clearInside(from: Place, to: Place): boolean {
    const len = dist2(from, to);
    if (len < 0.04 || !G.physics) return true;
    const y = to.y, count = Math.ceil(len / 1.5);
    const dx = (to.x - from.x) / len, dz = (to.z - from.z) / len;
    for (const off of [-0.30, 0.3]) {
      if (raycastWorld(from.x + dz * off, y + 0.91, from.z - dx * off, dx, 0, dz, len).hit) return false;
    }
    for (let i = 1; i <= count; i++) {
      const t = len * i / count;
      const hit = groundBelow(from.x + dx * t, y + 0.55, from.z + dz * t, 1.05);
      if (!hit || hit.ny < 0.68) return false;
    }
    return true;
  }

  /** Ray samples follow the terrain. One high, straight ray would block a walkable convex dune. */
  private clear(from: Place, to: Place, wide = false, endpoint = false): boolean {
    const len = dist2(from, to);
    if (len < 0.01) return Math.abs(from.y - to.y) < 2;
    const hx = (to.x - from.x) / len;
    const hz = (to.z - from.z) / len;
    const count = Math.ceil(len / 3.8);
    let py = Math.abs(from.y - surfaceY(from.x, from.z)) < 1 ? from.y : surfaceY(from.x, from.z);
    let px = from.x;
    let pz = from.z;
    const blockade = toll();
    const keepOut = blockade ? Math.min(wide ? 10.6 : 8.4, dist2(from, blockade) - 0.25) : -1;
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      const y = surfaceY(x, z);
      if (blockade && Math.hypot(x - blockade.x, z - blockade.z) < keepOut) return false;
      if (Math.abs(x) > PLAY_HALF + 0.5 || Math.abs(z) > PLAY_HALF + 0.5) return false;
      const well = (x - POOL.x) ** 2 + (z - POOL.z) ** 2;
      if (waterLevel(x, z, G.terrain) > y + 0.4 && (well >= WELL_RADIUS ** 2 || well < (POOL.r + (wide ? 0.75 : -0.8)) ** 2)) return false;
      const seg = dist3({ x: px, y: py, z: pz }, { x, y, z });
      if (Math.abs(y - py) > len / count * (wide ? 0.57 : 0.88) + 0.25) return false;
      if (G.physics) {
        const dx = (x - px) / seg;
        const dy = (y - py) / seg;
        const dz = (z - pz) / seg;
        const stop = endpoint && i === count ? -0.35 : 0.08;
        const side = wide ? 0.66 : 0.26;
        for (const off of [-side, side]) {
          if (raycastWorld(px + hz * off, py + 0.8, pz - hx * off, dx, dy, dz, Math.max(0, seg + stop)).hit) return false;
        }
      }
      px = x; py = y; pz = z;
    }
    return true;
  }

  private search(from: Place, goal: RoutePoint, step: number, wide: boolean, budget: number, plane?: number): RoutePoint[] | null {
    const range = step === FINE ? Math.ceil(PLAY_HALF) : GRID_LIMIT;
    const side = range * 2 + 1;
    const key = (x: number, z: number) => (x + range) * side + z + range;
    const open = new Frontier();
    const visited = new Map<number, SearchCell>();
    const baseX = Math.round(from.x / step);
    const baseZ = Math.round(from.z / step);
    const blockade = toll();
    const openPath = plane === undefined ? (a: Place, b: Place, end?: boolean) => this.clear(a, b, wide, end)
      : (a: Place, b: Place) => this.clearInside(a, b);
    const turn = (cx: number, cz: number, label: string) => plane === undefined ? point(cx * step, cz * step, label)
      : point(cx * step, cz * step, label, plane, goal.floor);
    const heuristic = (p: Place) => dist2(p, goal) * 1.18;
    for (let xs = -1; xs <= 1; xs++) for (let zs = -1; zs <= 1; zs++) {
      const cx = baseX + xs;
      const cz = baseZ + zs;
      const p = turn(cx, cz, 'Follow the path');
      if (!openPath(from, p)) continue;
      const g = dist3(from, p);
      const n = { cx, cz, p, g, f: g + heuristic(p), prev: null };
      visited.set(key(cx, cz), n);
      open.push(n);
    }
    while (open.size && budget-- > 0) {
      const n = open.pop()!;
      const k = key(n.cx, n.cz);
      if (visited.get(k) !== n) continue;
      if (dist2(n.p, goal) < step * 4 && openPath(n.p, goal, true)) {
        const path = [goal];
        let prev: SearchCell | null = n;
        while (prev) { path.push(prev.p); prev = prev.prev; }
        path.reverse();
        return this.simplify(from, path, openPath);
      }
      for (const [dx, dz] of DIRECTIONS) {
        const cx = n.cx + dx;
        const cz = n.cz + dz;
        if (Math.abs(cx) >= range || Math.abs(cz) >= range) continue;
        const nk = key(cx, cz);
        const v = visited.get(nk);
        const p = v?.p ?? turn(cx, cz, 'Round the obstruction');
        const lowerBound = n.g + dist3(n.p, p);
        if (v && lowerBound >= v.g) continue;
        const cacheable = plane === undefined && step === GRID && !wide && dist2(p, PULPIT_GATE) > 12 && dist2(p, SINK) > 9 &&
          (!blockade || dist2(p, blockade) > 18);
        const cacheKey = k * GRID_SIDE ** 2 + nk;
        let cost = cacheable ? this.edgeCosts.get(cacheKey) : undefined;
        if (cost === undefined) {
          cost = openPath(n.p, p) ? dist3(n.p, p) + Math.abs(n.p.y - p.y) * 0.6 : Infinity;
          if (cacheable) this.edgeCosts.set(cacheKey, cost);
        }
        const g = n.g + cost;
        if (!Number.isFinite(g) || (v && v.g <= g)) continue;
        const nn = { cx, cz, p, g, f: g + heuristic(p), prev: n };
        visited.set(nk, nn);
        open.push(nn);
      }
    }
    return null;
  }

  private simplify(from: Place, path: RoutePoint[], clear: (a: Place, b: Place, end?: boolean) => boolean): RoutePoint[] {
    const out: RoutePoint[] = [];
    let origin = from;
    for (let i = 0; i < path.length;) {
      let last = i;
      for (let j = i + 1; j < path.length && dist2(origin, path[j]) < 34; j++) {
        if (clear(origin, path[j], j === path.length - 1)) last = j;
      }
      origin = path[last];
      out.push(path[last]);
      i = last + 1;
    }
    return out;
  }
}

interface SearchCell { cx: number; cz: number; p: RoutePoint; g: number; f: number; prev: SearchCell | null }

class Frontier {
  private readonly items: SearchCell[] = [];
  get size(): number { return this.items.length; }
  push(node: SearchCell): void {
    const heap = this.items;
    let i = heap.length;
    let parent = Math.floor((i - 1) / 2);
    heap.push(node);
    while (i > 0 && heap[parent].f > node.f) {
      heap[i] = heap[parent];
      i = parent;
      parent = Math.floor((i - 1) / 2);
    }
    heap[i] = node;
  }
  pop(): SearchCell | undefined {
    const heap = this.items;
    const top = heap[0];
    const last = heap.pop();
    if (!last || !heap.length) return top;
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && heap[child + 1].f < heap[child].f) child++;
      if (heap[child].f >= last.f) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
    return top;
  }
}
