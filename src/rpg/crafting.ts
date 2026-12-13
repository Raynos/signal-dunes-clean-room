import { G } from '../core/g';
import { Inventory } from './inventory';
import { ITEMS } from './items';
import type { Rpg } from './rpg';

export type Workshop = 'brask' | 'nettle' | 'fenn';
interface Recipe {
  id: string;
  vendor: Workshop;
  item: string;
  output: number;
  materials: readonly (readonly [id: string, count: number])[];
  gold: number;
  level: number;
  needs?: string;
  desc: string;
}

export const RECIPES: readonly Recipe[] = [
  { id: 'bone_shaft', vendor: 'brask', item: 'spear_bonetip', output: 1, materials: [['jackal_fang', 2], ['skitter_plate', 3]], gold: 30, level: 3, desc: 'A long point for stopping a charge before it reaches you.' },
  { id: 'sister_edges', vendor: 'brask', item: 'daggers_sister', output: 1, materials: [['skitter_plate', 6], ['ray_skin', 2]], gold: 45, level: 4, desc: 'A pair of close blades, with opposite grips for changing hands.' },
  { id: 'repeater_drum', vendor: 'brask', item: 'repeater_scorpion', output: 1, materials: [['skitter_plate', 8], ['jackal_fang', 3]], gold: 78, level: 5, desc: 'A short stock, a twelve-sting drum and no room for a loose spring.' },
  { id: 'golem_studs', vendor: 'brask', item: 'maul_glass', output: 1, materials: [['glass_shard', 6], ['strider_horn', 2]], gold: 105, level: 8, needs: 'singer_rider', desc: 'The saltcutters use these studs to break the hard crust at its joints.' },
  { id: 'jezail_stock', vendor: 'brask', item: 'rifle_jezail', output: 1, materials: [['skitter_plate', 6], ['kite_feather', 4]], gold: 105, level: 5, needs: 'unlock:rifle_jezail', desc: 'Brask stamps the stock after you prove its barrel at Farseer.' },
  { id: 'nine_strands', vendor: 'nettle', item: 'whip_ninebraid', output: 1, materials: [['ray_skin', 4], ['kite_feather', 4]], gold: 65, level: 5, needs: 'braid_shown', desc: 'Nine hide strips turned against the pull, with kite quills to keep them straight.' },
  { id: 'gut_work', vendor: 'nettle', item: 'whip_singergut', output: 1, materials: [['singer_barb', 3], ['kite_feather', 4], ['finback_fin', 2]], gold: 115, level: 9, needs: 'unlock:nettle_singergut', desc: 'Steam the gut before stretching it. The dry braid holds farther out.' },
  { id: 'storm_fall', vendor: 'nettle', item: 'whip_thundercrack', output: 1, materials: [['glass_shard', 8], ['singer_barb', 3]], gold: 180, level: 12, needs: 'unlock:nettle_thundercrack', desc: 'Storm-glass wound into the fall holds its bend after a clean crack.' },
  { id: 'road_salve', vendor: 'fenn', item: 'grit_salve', output: 3, materials: [['ray_skin', 2], ['skitter_plate', 2]], gold: 8, level: 4, desc: 'Ground shell, clean hide and the well’s own salt.' },
  { id: 'camp_oil', vendor: 'fenn', item: 'fire_oil', output: 2, materials: [['finback_fin', 2], ['glass_shard', 2]], gold: 12, level: 8, desc: 'Fin oil warmed with clean glass, dark in the cup and clear when it takes.' },
];

export interface RecipeView {
  id: string; name: string; item: string; output: number; price: number; desc: string;
  materials: { id: string; name: string; have: number; need: number }[];
  reason?: string;
}

export class Crafting {
  constructor(private readonly rpg: Rpg) {}

  vendor(id: string): id is Workshop { return id === 'brask' || id === 'nettle' || id === 'fenn'; }

  list(vendor: Workshop): RecipeView[] {
    return RECIPES.filter((r) => r.vendor === vendor).map((r) => ({
      id: r.id, name: ITEMS[r.item].name, item: r.item, output: r.output, price: r.gold, desc: r.desc,
      materials: r.materials.map(([id, need]) => ({ id, name: ITEMS[id].name, need, have: this.available(id) })),
      reason: this.check(r),
    }));
  }

  craft(vendor: Workshop, id: string): boolean {
    const r = RECIPES.find((r) => r.vendor === vendor && r.id === id);
    if (!r || G.trials?.current) return false;
    const problem = this.check(r);
    if (problem) return this.warn(problem);
    const draft = new Inventory();
    draft.deserialize(this.rpg.inventory.serialize());
    for (const [id, count] of r.materials) if (!draft.remove(id, count)) return this.warn('Some of those materials are no longer in your pack.');
    if (draft.add(r.item, r.output) !== r.output) return this.warn('There is no room for the finished work.');
    this.rpg.finishCraft(draft, r.item, r.output, r.gold);
    G.events?.emit('story:cue', { id: 'npc_handin', arg: `${vendor}:craft_${r.item}` });
    return true;
  }

  private available(id: string): number {
    const r = this.rpg;
    return Math.max(0, r.inventory.bagCount(id) - r.reservedMaterialCount(id));
  }

  private check(r: Recipe): string | undefined {
    if (this.rpg.level < r.level) return `Learned at level ${r.level}.`;
    if (r.needs && !G.story?.has(r.needs)) return 'Ask this maker about the work when you have earned their trust.';
    if (ITEMS[r.item]?.slot && this.rpg.hasItem(r.item)) return 'You already own one.';
    const short = r.materials.find(([id, need]) => this.available(id) < need);
    if (short) return `Bring ${short[1]} × ${ITEMS[short[0]].name}. Materials promised to a quest are held back.`;
    if (this.rpg.gold < r.gold) return `It costs ${r.gold} marks.`;
  }

  private warn(text: string): false { G.events?.emit('ui:toast', { text, kind: 'warn' }); return false; }

  menu(vendor: Workshop): boolean {
    const shop = this.rpg.shops;
    const name = vendor === 'brask' ? 'Brask Irontongue' : vendor === 'nettle' ? 'Old Nettle' : 'Dalia Fenn';
    const rows = this.list(vendor);
    return !!G.dialog?.startLocal?.(vendor, name, 'Workshop', 'Choose the piece you want made. I can work with what you bring.', [
      ...rows.map((r) => ({ text: `${r.name}${r.output > 1 ? ` ×${r.output}` : ''} · ${r.price} marks`, tag: 'shop', run: () => {
        const ingredients = r.materials.map((m) => `${m.have}/${m.need} ${m.name}`).join(' · ');
        G.dialog?.startLocal?.(vendor, name, r.name, `${r.desc}\n${ingredients}\n${r.reason ?? `${r.price} marks`}`, [
          ...(r.reason ? [] : [{ text: 'Make it.', tag: 'shop', run: () => { this.craft(vendor, r.id); this.menu(vendor); } }]),
          { text: 'Back to the workbench.', tag: 'leave', run: () => this.menu(vendor) },
        ]);
      } })),
      { text: 'Back to trade.', tag: 'shop', run: () => { if (shop) G.events?.emit('shop:open', { shop: vendor }); } },
      { text: 'Leave the bench.', tag: 'leave' },
    ]);
  }
}
