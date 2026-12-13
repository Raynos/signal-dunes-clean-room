import { G } from '../core/g';

export interface Pin {
  x: number;
  y?: number;
  z: number;
  near?: number;
  label: string;
  kind: string;
  questId: string;
}

export interface RoutePoint { x: number; y: number; z: number; name: string; floor?: string }
export interface RouteView {
  next: RoutePoint;
  final: RoutePoint & { floor: string };
  path: readonly RoutePoint[];
  distance: number;
  blocked?: boolean;
}

const priority: Record<string, number> = { main: 0, side: 1, bounty: 2, happening: 3 };
export function primaryPin(pins: readonly Pin[]): Pin | undefined {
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
  if (pin) return G.routes?.routeTo({ x: pin.x, y: pin.y, z: pin.z, near: pin.near, name: pin.label, id: pin.questId });
  return G.routes?.tracked?.();
}

export function floorName(id: string | undefined): string {
  return ({ surface: 'Surface', hall: 'Hall of Wardens', stair: 'Echoing Stair', loft: 'Choir Loft', cantor: 'Cantor’s Chamber' } as Record<string, string>)[id ?? ''] ?? '';
}
