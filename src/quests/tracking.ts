// The HUD, Chart and world turn must all describe the same destination.
// A timed gate borrows the compass, leaving the player's choices intact.
const priority: Record<string, number> = { main: 0, side: 1, bounty: 2, happening: 3 };
type Destination = { raceGate?: number; kind: string; questId: string };

export function primaryPin<T extends Destination>(
  pins: readonly T[], focus?: string | null, chart?: T | null,
): T | undefined {
  const gate = pins.find(pin => pin.raceGate !== undefined);
  if (gate) return gate;
  if (chart) return chart;
  // A step without a marker (e.g. a combat task) should never send the
  // player after an entirely different quest.
  if (focus) return pins.find(pin => pin.questId === focus);
  let first: T | undefined;
  for (const pin of pins) if (!first || (priority[pin.kind] ?? 4) < (priority[first.kind] ?? 4)) first = pin;
  return first;
}
