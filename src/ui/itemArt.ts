import { ART_COLUMNS, ART_ITEMS, ART_ROWS } from './itemArtCatalog';
import { icon } from './icons';

const itemIndex = new Map<string, number>(ART_ITEMS.map((id, index) => [id, index]));

export function itemArt(id: string, fallback = 'bag'): string {
  const index = itemIndex.get(id);
  if (index === undefined) return icon(fallback);
  const x = 100 * (index % ART_COLUMNS) / (ART_COLUMNS - 1);
  const y = 100 * Math.floor(index / ART_COLUMNS) / (ART_ROWS - 1);
  const style = '--art-columns:' + ART_COLUMNS + ';--art-rows:' + ART_ROWS + ';--art-x:' + x.toFixed(5) + '%;--art-y:' + y.toFixed(5) + '%';
  return '<span class="item-illustration" style="' + style + '" aria-hidden="true"></span>';
}
