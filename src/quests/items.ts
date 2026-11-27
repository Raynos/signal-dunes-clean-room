// Items the quest content gives, takes or checks that the item database must know about.
// Several already exist in src/rpg/items.ts (marked `existing`); the rest are new.

export interface QuestItem {
  id: string;
  name: string;
  desc: string;
  /** 'quest' = key pouch, cannot be sold. 'charm' = a wearable reward. 'material' = stackable loot. */
  kind: 'quest' | 'charm' | 'material';
  existing?: boolean;
}

export const QUEST_ITEMS: QuestItem[] = [
  { id: 'waterskin', name: 'Imra\'s Waterskin', kind: 'quest', desc: 'Goat-hide, patched twice. Drink to heal. (Grants the waterskin if the player does not start with it.)' },
  { id: 'voice_key_erg', name: 'First Voice-Key', kind: 'quest', existing: true, desc: 'Wakes the Erg Spire.' },
  { id: 'voice_key_marrow', name: 'Second Voice-Key', kind: 'quest', existing: true, desc: 'Wakes the Marrow Spire. Ysolde kept it thirty years.' },
  { id: 'voice_key_glass', name: 'Third Voice-Key', kind: 'quest', existing: true, desc: 'Wakes the Glass Spire. Cut out of the salt.' },
  { id: 'voice_key_high', name: 'Fourth Voice-Key', kind: 'quest', existing: true, desc: 'Wakes the High Spire. Kesh stole it from the Banner.' },
  { id: 'singer_hook', name: 'Singer Hook', kind: 'quest', existing: true, desc: 'For climbing something alive.' },
  { id: 'singer_caller', name: 'The Caller', kind: 'quest', existing: true, desc: 'Plant it in singing sand and a Singer comes to see who is knocking.' },
  { id: 'pulpit_key', name: 'Pulpit Key', kind: 'quest', existing: true, desc: 'Captain Rusk\'s key to the stair up the Pulpit.' },
  { id: 'signal_heart', name: 'Signal Heart', kind: 'quest', existing: true, desc: 'The Fifth Voice. Cracked, warm, singing.' },
  { id: 'singer_barb', name: 'Singer-Barb', kind: 'material', existing: true, desc: 'Hooked spine off a dead Singer. Ysolde makes hooks from six.' },
  { id: 'fulgurite_core', name: 'Fulgurite Core', kind: 'material', existing: true, desc: 'A golem core, still live. Jun needs three for the Glass Spire.' },
  { id: 'strider_horn', name: 'Strider Horn', kind: 'material', existing: true, desc: 'Nettle and Brask both want these.' },
  { id: 'kite_feather', name: 'Kite Feather', kind: 'material', existing: true, desc: 'Brask\'s fletching bounty.' },
  { id: 'glass_shard', name: 'Glass Shard', kind: 'material', existing: true, desc: 'Glassling and Glassfall harvest.' },
  { id: 'banner_token', name: 'Banner Token', kind: 'material', existing: true, desc: 'The board pays for these.' },
  { id: 'kite_sinew', name: 'Kite Sinew', kind: 'quest', desc: 'Long, dry, elastic. Nettle braids it into the fall of a whip.' },
  { id: 'storm_filament', name: 'Storm-Filament', kind: 'quest', desc: 'A thread of storm-wire from a golem core. It twitches.' },
  { id: 'water_cask', name: 'Fenn\'s Water Cask', kind: 'quest', desc: 'A cask for the Hull family. On credit. Do not tell anyone.' },
  { id: 'brothers_knife', name: 'Kesh\'s Brother\'s Knife', kind: 'quest', desc: 'Still sharp. He kept it sharp for nothing his whole life.' },
  { id: 'sealed_letter', name: 'Sealed Letter', kind: 'quest', desc: 'Lastwater wax. Addressed to Tamsin Rahe.' },
  { id: 'surveyors_glass', name: 'Surveyor\'s Glass', kind: 'charm', desc: 'A brass sighting-glass. Suggested: +15% ranged critical damage.' },
  { id: 'listening_bell', name: 'Listening Bell', kind: 'charm', desc: 'The Pilgrim\'s bell. Suggested: +10% max health, +5% XP.' },
];
