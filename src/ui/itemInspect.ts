import { type ItemDef, type StatMods } from '../rpg/items';
import { MOVESETS } from '../rpg/moves';
import { esc } from './dom';
import { icon } from './icons';
import { itemArt } from './itemArt';

type Metric = { label: string; value: number; unit?: string; lowerIsBetter?: boolean; modifier?: boolean };
const modifierNames: Partial<Record<keyof StatMods, string>> = {
  maxHp: 'Max health', defence: 'Defence', attackPct: 'Attack', defencePct: 'Defence bonus',
  critChance: 'Critical chance', critMult: 'Critical damage', attackSpeed: 'Attack speed', moveSpeed: 'Move speed',
  dodgeCooldownPct: 'Dodge cooldown', skillCooldownPct: 'Skill cooldown', healPct: 'Healing',
  goldFind: 'Marks found', xpPct: 'Experience', whipRangePct: 'Whip range', staggerPct: 'Stagger',
  waterskin: 'Water charges',
};
const flatModifiers = new Set<keyof StatMods>(['maxHp', 'defence', 'waterskin']);
const cooldownModifiers = new Set<keyof StatMods>(['dodgeCooldownPct', 'skillCooldownPct']);

function metrics(item: ItemDef): Map<string, Metric> {
  const rows = new Map<string, Metric>();
  const w = item.weapon;
  if (w) {
    rows.set('hit', { label: 'Base hit', value: w.damage });
    rows.set('dps', { label: 'Est. damage / s', value: w.dps });
    rows.set('crit', { label: 'Critical chance', value: Math.round(w.crit * 100), unit: '%' });
    rows.set('reach', { label: w.slot === 'ranged' ? 'Range' : 'Reach', value: w.reach, unit: ' m' });
    if (w.grappleRange !== undefined) rows.set('grapple', { label: 'Grapple', value: w.grappleRange, unit: ' m' });
    if (w.magSize !== undefined) rows.set('magazine', { label: 'Magazine', value: w.magSize });
    if (w.drawTime !== undefined) rows.set('draw', { label: 'Draw time', value: w.drawTime, unit: ' s', lowerIsBetter: true });
    if (w.reload !== undefined) rows.set('reload', { label: 'Reload', value: w.reload, unit: ' s', lowerIsBetter: true });
  }
  if (item.garb) {
    rows.set('defence', { label: 'Defence', value: item.garb.defence });
    rows.set('health', { label: 'Max health', value: item.garb.maxHp, modifier: true });
  }
  for (const [key, value] of Object.entries(item.mods ?? {}) as [keyof StatMods, number][]) {
    const label = modifierNames[key];
    if (!label || !value) continue;
    const flat = flatModifiers.has(key);
    rows.set('mod-' + key, {
      label, value: flat ? value : Math.round(value * 100), unit: flat ? '' : '%',
      lowerIsBetter: cooldownModifiers.has(key), modifier: true,
    });
  }
  return rows;
}

function valueText(value: number | undefined, metric: Metric): string {
  if (value === undefined) return '—';
  return (metric.modifier && value > 0 ? '+' : '') + value + (metric.unit ?? '');
}

export function comparisonTable(item: ItemDef, equipped: ItemDef | null): string {
  const proposed = metrics(item);
  const worn = equipped ? metrics(equipped) : new Map<string, Metric>();
  const keys = new Set([...proposed.keys(), ...worn.keys()]);
  if (!keys.size) return '';
  const rows = Array.from(keys, key => {
    const next = proposed.get(key);
    const previous = worn.get(key);
    const metric = (next ?? previous)!;
    const n = next?.value ?? (metric.modifier ? 0 : undefined);
    const p = previous?.value ?? (metric.modifier ? 0 : undefined);
    const delta = n !== undefined && p !== undefined ? Math.round((n - p) * 100) / 100 : 0;
    const quality = delta && (metric.lowerIsBetter ? delta < 0 : delta > 0) ? 'gain' : delta ? 'loss' : '';
    const changed = equipped && delta ? '<small class="' + quality + '">' + (delta > 0 ? '+' : '') + delta + (metric.unit ?? '') + '</small>' : '';
    return '<tr><th scope="row">' + metric.label + '</th>' +
      (equipped ? '<td>' + valueText(p, metric) + '</td>' : '') +
      '<td><strong>' + valueText(n, metric) + '</strong>' + changed + '</td></tr>';
  }).join('');
  return '<table class="item-measures"><thead><tr><th scope="col">Measure</th>' +
    (equipped ? '<th scope="col">Worn</th>' : '') +
    '<th scope="col">' + (equipped ? 'Selected' : 'Value') + '</th></tr></thead><tbody>' + rows + '</tbody></table>';
}

export function objectPlate(item: ItemDef, state?: string): string {
  const style = state ? '<small>' + esc(state) + '</small>' : '';
  return '<figure class="object-plate"><div class="object-rest">' + itemArt(item.id, item.icon) +
    '</div><figcaption>' + style + '<strong>' + esc(item.name) + '</strong></figcaption></figure>';
}

export function weaponMoves(item: ItemDef): string {
  const move = item.weapon && MOVESETS[item.weapon.cls];
  if (!move || !('skills' in move) || !move.skills.length) return '';
  return '<details class="item-moves"><summary>Weapon skills</summary>' +
    move.skills.map(skill => '<p>' + icon(skill.id) + '<span><strong>' + esc(skill.name) +
      '</strong>' + esc(skill.desc) + '</span></p>').join('') + '</details>';
}
