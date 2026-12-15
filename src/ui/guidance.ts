import { primaryPin } from '../quests/tracking';
export { primaryPin };
import { G } from '../core/g';
import { PULPIT_HOIST } from '../world/pulpitHoist';

export interface Pin {
  approach?: boolean;
  sightline?: boolean;
  raceGate?: number;
  x: number;
  y?: number;
  z: number;
  near?: number;
  label: string;
  kind: string;
  questId: string;
}

export interface RoutePoint { sightline?: boolean; id?: string; x: number; y: number; z: number; name: string; floor?: string }
export interface RouteView {
  next: RoutePoint;
  final: RoutePoint & { floor: string };
  path: readonly RoutePoint[];
  distance: number;
  blocked?: boolean;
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
  if (pin) return G.routes?.routeTo({ ...pin, name: pin.label, id: pin.questId });
  return G.routes?.tracked?.();
}

/** The world diamond is on the next turn. Chart carries the remaining route. */
export function waypointRange(from: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }): number {
  return Math.hypot(target.x - from.x, target.y - from.y, target.z - from.z);
}

/** Keep both the diamond and the distance printed underneath out of the draw ring. */
export function coversAim(dx: number, dy: number, rem: number) {
  return Math.abs(dx) < 5.5 * rem && dy > -6 * rem && dy < 4 * rem;
}

/** The traced line may end at the first unverified slope or a closed
 * door. Its length alone can badly understate the distance to the pin. */
export function chartDistance(route:RouteView, from?:{x:number;z:number}) {
  const mapped = Math.round(route.distance);
  if (route.final.sightline) return mapped + ' m from the lookout';
  if (!route.blocked) return mapped + ' m by route';
  const part = mapped > 0 ? mapped + ' m mapped' : 'No route mapped';
  if (!from || route.final.floor !== 'surface') return part;
  const direct = Math.round(Math.hypot(route.final.x-from.x,route.final.z-from.z));
  return direct + ' m away · ' + part;
}

export function routeInstruction(pin: Pin | undefined, route: RouteView | undefined): string | undefined {
  if (!pin || !route) return;
  const name = route.next.name;
  // Continue can put the player back at camp with an unfinished exit below.
  if (pin.questId === 'main_09_mountain_walks' && route.final.floor === 'cantor' && G.dungeon?.inside === false) {
    return route.next.id === 'sink_resume' || route.next.id === 'sink_descend' ? name : 'Return to the Sink';
  }
  if (pin.approach || pin.sightline) return pin.label;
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
