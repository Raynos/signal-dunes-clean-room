import { G } from '../core/g';
import { PULPIT_HOIST } from '../world/pulpitHoist';

export interface Pin {
  raceGate?: number;
  x: number;
  y?: number;
  z: number;
  near?: number;
  label: string;
  kind: string;
  questId: string;
}

export interface RoutePoint { id?: string; x: number; y: number; z: number; name: string; floor?: string }
export interface RouteView {
  next: RoutePoint;
  final: RoutePoint & { floor: string };
  path: readonly RoutePoint[];
  distance: number;
  blocked?: boolean;
}

const priority: Record<string, number> = { main: 0, side: 1, bounty: 2, happening: 3 };
export function primaryPin(pins: readonly Pin[]): Pin | undefined {
  const gate = pins.find(pin=>pin.raceGate !== undefined);
  if (gate) return gate;
  let first: Pin | undefined;
  for (const pin of pins) if (!first || (priority[pin.kind] ?? 4) < (priority[first.kind] ?? 4)) first = pin;
  return first;
}

export function distinctPins(pins: readonly Pin[], max = 1): Pin[] {
  const result: Pin[] = [];
  const first = primaryPin(pins);
  if (first) result.push(first);
  if (max <= 1) return result;
  for (const pin of pins) {
    if (result.some((w) => Math.hypot(w.x - pin.x, w.z - pin.z, (w.y ?? 0) - (pin.y ?? 0)) < 3)) continue;
    result.push(pin);
    if (result.length >= max) break;
  }
  return result;
}

export function routeTo(pin?: Pin): RouteView | undefined {
  if (pin) return G.routes?.routeTo({ x: pin.x, y: pin.y, z: pin.z, near: pin.near, name: pin.label, id: pin.questId, raceGate: pin.raceGate });
  return G.routes?.tracked?.();
}

/** The world diamond is on the next turn. Chart carries the remaining route. */
export function waypointRange(from: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }): number {
  return Math.hypot(target.x - from.x, target.y - from.y, target.z - from.z);
}

/** The traced line may end at the first unverified slope or a closed
 * door. Its length alone can badly understate the distance to the pin. */
export function chartDistance(route:RouteView, from?:{x:number;z:number}) {
  const mapped = Math.round(route.distance);
  if (!route.blocked) return mapped + ' m by route';
  const part = mapped > 0 ? mapped + ' m mapped' : 'No route mapped';
  if (!from || route.final.floor !== 'surface') return part;
  const direct = Math.round(Math.hypot(route.final.x-from.x,route.final.z-from.z));
  return direct + ' m away · ' + part;
}

export function routeInstruction(pin: Pin | undefined, route: RouteView | undefined): string | undefined {
  if (!pin || !route) return;
  const name = route.next.name;
  // The road after delivery can still be incomplete. The windlass is
  // reachable, and this instruction should survive a turn on its deck.
  if (route.next.id === PULPIT_HOIST.useId) {
    return G.worldState?.pulpitHoist?.guarded ? 'Drive the guards off the windlass' : name;
  }
  if (route.blocked) return;
  if (name === 'Take the sand chute down to Lastwater') return 'Take the striped gate to the sand chute';
  if (name === 'Follow the chute') return 'Slide down the sand chute';
  if (pin.questId === 'main_03_first_voice' && /\b(?:Razor|windward shoulder|Threadneedle)\b/.test(name)) return name;
}

export function floorName(id: string | undefined): string {
  return ({ surface: 'Surface', hall: 'Hall of Wardens', stair: 'Echoing Stair', loft: 'Choir Loft', cantor: 'Cantor’s Chamber' } as Record<string, string>)[id ?? ''] ?? '';
}
