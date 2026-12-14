// Side quests: one or more in every biome, from the Lastwater cast and the people out in the sand,
// plus two "found" quests that start when you touch something in the world.

import type { DefendWave, QuestDef } from '../types';
import { G } from '../../core/g';
import { interact, talk } from './mainQuest';
import { foundXp, sideGold } from '../xp';
import { DRY_RUN } from '../../world/dryRun';
import { onTop } from '../runtime';

// ---------------------------------------------------------------------------------------------
// Lastwater cast
// ---------------------------------------------------------------------------------------------

const anotherRun = () => (G.quests?.completions('side_dry_run') ?? 0) > 0;
function hasksTime(): string {
  const last = Number(G.story?.get('dry_run_last'));
  const best = Number(G.story?.get('dry_run_best'));
  // Older saves retained only the best time. A repeat may have been slower.
  if (!(last > 0 && last <= 100)) return 'Under a hundred. I lost count when you went through the arch. On purpose, I assume.';
  if (best > 0 && last > best) return `${last.toFixed(2)} seconds. You’ve done it in ${best.toFixed(2)}. Patience remembers.`;
  return `${last.toFixed(2)} seconds. I counted twice. Patience says I’m slow.`;
}

const dryRun: QuestDef = {
  id: 'side_dry_run', kind: 'side', level: 4, region: 'erg', giver: 'hask',
  title: 'The Dry Run',
  repeatable: true, repeatRewards: { gold: 0, xp: 0 },
  summary: 'Hask wants to know if you can ride, or if you just sit on camels.',
  requires: { flag: ['unlock:camel', 'camel_first_ride'] },
  offer: {
    pages: [
      ['You’ve had your first ride. Now let’s see if you can keep the water in the skins.'],
      ['There is a run the drovers do. Dry Sister, through Threadneedle, back to my pen. Under a hundred breaths.'],
      { s: 'hask', t: () => anotherRun() ? 'You’ve got the saddle. This time it’s your name against the chalk.' :
        'Make it, and I have a saddle I have been saving for someone who deserves it.' },
    ],
    accept: 'Hold my water.',
    decline: 'Another day.',
    after: [['Mount up at the pen. I start counting when you move.']],
  },
  rewards: { gold: sideGold(4), items: ['camel_saddle'], text: 'Racing Saddle: your camel runs harder.' },
  steps: [
    {
      id: 'mount', title: 'The Start Line',
      journal: 'Hask\'s pen, on the east side of the well. Mount a camel and the run begins.',
      objectives: [{ type: 'ride', mount: 'camel', text: 'Mount a camel at Hask\'s pen', at: { x: 20, z: 4, r: 12 }, marker: { x: 20, z: 4 } }],
    },
    {
      id: 'run', title: 'The Dry Run', timeLimit: 100, timeStartsMoving: true, setPiece: true, failOnDeath: true,
      failOn: [{ event: 'mount:off', match: { kind: 'camel' } }],
      journal: 'Dry Sister, Threadneedle, back to the pen. Dune Rays like to swoop the runners off the Younger Sister.',
      onStart: [
        { do: 'toast', text: 'Your run starts as you set off.', kind: 'info' },
        { do: 'spawn', enemy: 'duneray', count: 2, x: -96, z: 88, r: 12, level: 4, tag: 'side_dry_run_rays', near: 70 },
      ],
      objectives: [{
        type: 'ride', mount: 'camel', text: 'Ride the drovers\' run',
        via: DRY_RUN.map(leg=>leg.gate),
      }],
    },
    {
      id: 'paid', title: 'Under a Hundred',
      journal: 'You made the run. Hask is pretending he is not impressed.',
      objectives: [
        talk('hask', [
          { s: 'hask', t: hasksTime },
          { s: 'hask', t: () => anotherRun() ? 'Same line tomorrow? I’ll bring more chalk.' :
            'Here. The saddle. It was my father’s. Patience never let him use it either.' },
        ], { prompt: 'The run is done.' }),
      ],
    },
  ],
};

const gutAndGlass: QuestDef = {
  id: 'side_gut_and_glass', kind: 'side', level: 7, region: 'wormgrave', giver: 'nettle',
  title: 'Gut and Glass',
  summary: 'Nettle can braid better lashes than the Drover\'s, if somebody brings her the makings.',
  requires: { done: 'main_03_first_voice', level: 5 },
  offer: {
    pages: [
      ['That lash is tired. So am I. Neither of us is going to get younger.'],
      ['Bring me Singer-gut off the Rib Walk, kite sinew, and a strider\'s horn for the grip.', 'I will braid you something with opinions.'],
    ],
    accept: 'I will bring them.',
    decline: 'Later.',
  },
  rewards: { gold: sideGold(9) },
  steps: [
    {
      id: 'makings', title: 'The Makings',
      journal: 'Singer-gut still hangs in dry strands from the ribs. Kites carry sinew. Striders carry horn, and object to losing it.',
      drops: [
        { from: ['kite'], item: 'kite_sinew', chance: 0.5, max: 4, area: { biome: 'wormgrave' } },
        { from: ['strider'], item: 'strider_horn', chance: 0.6, max: 2 },
      ],
      objectives: [
        { type: 'interact', id: 'gut_strand_*', count: 3, text: 'Cut Singer-gut from the Rib Walk', marker: { poi: 'rib_walk' } },
        { type: 'collect', item: 'kite_sinew', count: 4, text: 'Take sinew from Carrion Kites', marker: { poi: 'rib_walk' } },
        { type: 'collect', item: 'strider_horn', count: 2, text: 'Take horn from Horned Striders', marker: { x: -110, z: -70 } },
        talk('nettle', [
          ['Good gut. Dry, not rotten. Somebody\'s ancestor.'],
          ['Nine strands. Nine-Braid. It argues with you, and wins, and you will be glad.'],
          ['There is better. Bring me a storm-filament out of a Fulgurite Golem and I will show you better.'],
        ], { prompt: 'I have the makings.', waiting: [['Gut, sinew, horn. I can count, you know.']] }),
      ],
      onComplete: [
        { do: 'take', item: 'kite_sinew', count: 4 },
        { do: 'take', item: 'strider_horn', count: 2 },
        { do: 'give', item: 'whip_ninebraid', once: true },
        { do: 'flag', flag: 'nettle_tier', value: 2 },
        { do: 'flag', flag: 'braid_shown' },
        { do: 'unlock', id: 'nettle_singergut', text: 'Nettle now braids the Singergut Lash.' },
      ],
    },
    {
      id: 'filament', title: 'Thunder in the Fall',
      journal: 'A filament of storm-wire runs through every Fulgurite Golem\'s core. Nettle wants one, unbroken.',
      drops: [{ from: ['golem'], item: 'storm_filament', chance: 0.5, max: 1, area: { biome: 'glass' } }],
      objectives: [
        { type: 'collect', item: 'storm_filament', count: 1, text: 'Take a storm-filament from a Fulgurite Golem', marker: { poi: 'fulgur_forest' } },
        talk('nettle', [
          ['It is still twitching. Lovely.'],
          ['Wound into the fall, this cracks like weather. Come and buy it when you can afford it.', 'I do not do discounts.'],
        ], { prompt: 'One storm-filament.', waiting: [['Golems. Flats. Glass. Go.']] }),
      ],
      onComplete: [
        { do: 'take', item: 'storm_filament' },
        { do: 'flag', flag: 'nettle_tier', value: 3 },
        { do: 'unlock', id: 'nettle_thundercrack', text: 'Nettle now braids Thundercrack.' },
      ],
    },
  ],
};

const proving: QuestDef = {
  id: 'side_proving', kind: 'side', level: 5, region: 'road', giver: 'brask',
  title: 'The Proving Contract',
  summary: 'Brask will not sell a barrel he has not proved. He wants a second pair of eyes on top of Farseer Rock.',
  requires: { done: 'main_02_lastwater', level: 4 },
  offer: {
    pages: [
      ['Long Jezail. Six feet of barrel. I do not sell one until somebody has proved it true.'],
      ['Take it up Farseer Rock. I painted three marks out on the sand. Hit them from the top.'],
      ['Then shoot something that bites back. A barrel lies to paint. It does not lie to teeth.'],
    ],
    accept: 'I will prove it.',
    decline: 'Not today.',
    after: [['Bring it back with the barrel straight and I will make you a price.']],
  },
  rewards: { gold: sideGold(5), flags: { 'unlock:rifle_jezail': true }, text: 'Brask now sells the Long Jezail. Keep this one.' },
  steps: [
    {
      id: 'climb', title: 'Farseer Rock',
      journal: 'A lone pinnacle north-east of the well. There is a watch-post on top, and no stair.',
      onStart: [{ do: 'give', item: 'rifle_jezail', once: true }],
      objectives: [{ type: 'reach', at: { x: 56, z: -66, r: 10 }, minY: onTop('farseer'), text: 'Climb Farseer Rock' }],
    },
    {
      id: 'marks', title: 'Three Marks',
      journal: 'Three painted posts out on the sand, each further than the last.',
      objectives: [
        interact('proving_mark_1', 'Hit the near mark', 92, -96),
        interact('proving_mark_2', 'Hit the far mark', 16, -116),
        interact('proving_mark_3', 'Hit the farthest mark', 112, -24),
      ],
    },
    {
      id: 'teeth', title: 'Something That Bites',
      journal: 'Paint does not move. Prove the barrel on something that does.',
      objectives: [
        { type: 'kill', target: ['jackal', 'duneray', 'strider'], count: 4, text: 'Bring down jackals, rays or striders with the jezail' },
        talk('brask', [
          ['Barrel\'s straight. You are not bad either.'],
          ['Keep that one. I will sell the rest to people who have not earned them.'],
        ], { prompt: 'The jezail is proved.' }),
      ],
    },
  ],
};

const waterRun: QuestDef = {
  id: 'side_water_run', kind: 'side', level: 5, region: 'wormgrave', giver: 'fenn',
  title: 'Water Runs Downhill',
  summary: 'The family living in the Hull have not come for water in nine days. Dalia Fenn sends it to them anyway.',
  requires: { done: 'main_02_lastwater' },
  offer: {
    pages: [
      ['The Hull family. Nine days and no one at my counter. Either they found water or they found trouble.'],
      ['Take them a cask. On credit. Do not tell anyone I said credit.'],
    ],
    accept: 'I will take it.',
    decline: 'Not now.',
  },
  rewards: { gold: sideGold(5), items: ['charm_wellstone'] },
  steps: [
    {
      id: 'cask', title: 'A Cask for the Hull',
      journal: 'The Hull is a sand-ship from before the roads, keel up on the edge of the Wormgrave.',
      onStart: [{ do: 'give', item: 'water_cask', once: true }],
      objectives: [
        { type: 'reach', at: { poi: 'the_hull', r: 18 }, text: 'Carry the cask to the Hull' },
        interact('hull_cistern', 'Fill the Hull\'s cistern', -52, -110),
      ],
      onComplete: [
        { do: 'take', item: 'water_cask' },
        { do: 'toast', text: 'Scratched by the cistern: "Gone to the Dry Sister. Water is free there."', kind: 'info' },
      ],
    },
    {
      id: 'ambush', title: 'Uninvited',
      journal: 'The family left. Bonepickers moved in, and they heard the water go in.',
      onStart: [
        { do: 'spawn', enemy: 'bonepicker', count: 3, x: -46, z: -116, r: 10, level: 5, tag: 'side_water_run', aggro: true },
        { do: 'spawn', enemy: 'strider', count: 1, x: -64, z: -100, r: 6, level: 6, tag: 'side_water_run', aggro: true },
      ],
      objectives: [{ type: 'kill', tag: 'side_water_run', count: 4, text: 'Drive off the bonepickers', area: { poi: 'the_hull', r: 80 } }],
    },
    {
      id: 'back', title: 'Back to Fenn',
      journal: 'Dalia Fenn will want to hear where her customers went.',
      objectives: [
        talk('fenn', [
          ['The Dry Sister. Free water.', 'That is the worst news I have had all year.'],
          ['Still. They are alive. Take this, it was my mother\'s. Wellstone. Makes water go further.'],
        ], { prompt: 'The Hull family moved on.' }),
      ],
    },
  ],
};

const lostString: QuestDef = {
  id: 'side_lost_string', kind: 'side', level: 6, region: 'zone', giver: 'imra',
  title: 'The Lost String',
  summary: 'Imra Voss lost forty camels on the Salt Road. Five of them lived, and scattered across the whole zone.',
  requires: { done: 'main_02_lastwater' },
  offer: {
    pages: [
      ['Five of my string are alive. Drovers have seen them. Thistle, Brine, Ash, Salt-Eye.'],
      ['And Old Salt, the lead. Twenty years on the roads. If she is out there, she is waiting for me.'],
      ['Bring them in and this string can run its own road again. I can keep going on a borrowed camel. Old Salt knows the way.'],
    ],
    accept: 'I will find them.',
    decline: 'Not yet.',
  },
  rewards: {
    gold: sideGold(8), items: ['charm_caravan_coin'], flags: { caravans_return: true },
    text: 'Imra\'s caravan is back on the roads.',
  },
  steps: [
    {
      id: 'search', title: 'Five Camels',
      journal: 'Camels go where the water is, or where the shade is, or where they are not wanted.',
      objectives: [
        interact('lost_camel_thistle', 'Find Thistle in the dunes west of the Salt Road', -58, 170),
        interact('lost_camel_brine', 'Find Brine near Singer\'s Cradle', -206, 70),
        interact('lost_camel_ash', 'Find Ash at the edge of the Wormgrave', -104, -70),
        interact('lost_camel_salteye', 'Find Salt-Eye on the rim of the Glass Flats', 126, 104),
        interact('lost_camel_oldsalt', 'Find Old Salt', 219, -50),
      ],
      onComplete: [{ do: 'cue', id: 'camels_home' }],
    },
    {
      id: 'home', title: 'The String Comes Home',
      journal: 'Old Salt was drinking at a hidden pool nobody has a map for. She led the others home.',
      objectives: [
        talk('imra', [
          ['Old Salt found a pool in Redwall. Twenty years on the roads and she never told me.'],
          ['Five camels. It is a string. A short one. It will grow.'],
          ['Here. My lucky coin. It never worked for me.'],
        ], { prompt: 'Your camels are home.' }),
      ],
    },
  ],
};

const fallen = () => !!G.story?.has('sleeper_defeated');

const rubbings: QuestDef = {
  id: 'side_rubbings', kind: 'side', level: 3, region: 'zone', giver: 'onnoway',
  title: 'Rubbings',
  summary: 'Echo Tablets lie all over the zone. Onnoway wants charcoal rubbings of every one.',
  requires: { done: 'main_02_lastwater' },
  offer: {
    pages: [
      ['There are tablets out there in the old script. Echo Tablets. I have rubbings of two.'],
      { s: 'onnoway', t: () => fallen() ? 'I need a copy that can travel. Bring me the marks on paper. The next town might have a wall like ours.' :
        'Find them, rub them, bring me the paper. The wall only tells me half. The tablets might tell the rest.' },
    ],
    accept: 'I will look.',
    decline: 'Later.',
  },
  rewards: { gold: sideGold(12), items: ['charm_listener'] },
  steps: [
    {
      id: 'four', title: 'Four Tablets',
      journal: 'Echo Tablets: carved stone in the old script, half buried in every corner of the zone.',
      objectives: [
        { type: 'flag', flag: 'collect:tablet', min: 4, text: 'Find Echo Tablets' },
        talk('onnoway', [
          ['Four. The script is older than the wall. Look, they write the Singers as a verb, not a noun.'],
          ['Keep going. There is something they keep circling and will not say.'],
        ], { prompt: 'I have rubbings.' }),
      ],
      onComplete: [{ do: 'gold', amount: 60 }],
    },
    {
      id: 'eight', title: 'Eight Tablets',
      journal: 'The tablets keep talking about a fifth voice. Onnoway does not like that.',
      objectives: [
        { type: 'flag', flag: 'collect:tablet', min: 8, text: 'Find Echo Tablets' },
        talk('onnoway', [
          ['Eight. And here: "never four without five". Four spires, and they knew it.'],
          { s: 'onnoway', t: () => G.story?.has('truth_known') || fallen() ?
            'I counted towers. The fifth mark was underneath the paper all along. Hold it against the light.' :
            'There is no fifth spire. I have walked the whole zone. There is no fifth spire.' },
        ], { prompt: 'More rubbings.' }),
      ],
      onComplete: [{ do: 'gold', amount: 120 }],
    },
    {
      id: 'twelve', title: 'Every Tablet',
      journal: 'Twelve tablets in all, if Onnoway is right. He usually is, eventually.',
      objectives: [
        { type: 'flag', flag: 'collect:tablet', min: 12, text: 'Find Echo Tablets' },
        talk('onnoway', [
          ['All of them. I will read them until I am blind.'],
          ['Take this. A Listener\'s Stone. My teacher gave it to me and said: one day, listen with it.'],
        ], { prompt: 'The last rubbings.' }),
      ],
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Out in the zone
// ---------------------------------------------------------------------------------------------

const cutters: QuestDef = {
  id: 'side_cutters', kind: 'side', level: 10, region: 'glass', giver: 'jun',
  title: 'Count the Cutters',
  summary: 'Three of Jun Marrow\'s saltcutters went into the Fulgur Wood before the storm and did not come out.',
  requires: { any: [{ done: 'main_06_third_voice' }, { atStep: { quest: 'main_06_third_voice', step: 'cores' } }] },
  offer: {
    pages: [
      ['Ilo, Bram and Suni. Went for wood-glass before the storm. I counted them out. Not back in.'],
      ['Glasslings sit on anything warm. Living or not. Find them for me.'],
    ],
    accept: 'I will find them.',
    decline: 'Not now.',
  },
  rewards: { gold: sideGold(10), items: ['spear_saltcutter'] },
  steps: [
    {
      id: 'search', title: 'The Fulgur Wood',
      journal: 'A forest of lightning-glass. Three cutters went in.',
      onStart: [
        { do: 'spawn', enemy: 'glassling', count: 3, x: 132, z: 180, r: 6, level: 10, tag: 'side_cutters', near: 60 },
        { do: 'spawn', enemy: 'glassling', count: 3, x: 96, z: 170, r: 6, level: 10, tag: 'side_cutters', near: 60 },
      ],
      objectives: [
        interact('cutter_ilo', 'Find Ilo', 110, 204),
        interact('cutter_bram', 'Find Bram', 132, 180),
        interact('cutter_suni', 'Find Suni', 96, 170),
        { type: 'kill', target: 'glassling', count: 6, text: 'Break the glasslings around them', area: { poi: 'fulgur_forest', r: 70 } },
      ],
    },
    {
      id: 'tally', title: 'Ilo\'s Tally',
      journal: 'Bram and Suni walked out. Ilo did not. You brought back his tally-stick and his spear.',
      objectives: [
        talk('jun', [
          ['Bram. Suni. Good.', 'And Ilo.'],
          ['Eleven, twelve. Strike.', 'I will stop counting him now.'],
          ['His spear. He would want it used, not hung on a wall.'],
        ], { prompt: 'I found your cutters.' }),
      ],
    },
  ],
};

const holeInFlag: QuestDef = {
  id: 'side_hole_in_flag', kind: 'side', level: 12, region: 'redwall', giver: 'kesh',
  title: 'A Hole in the Flag',
  summary: 'Deadeye Vane shot Kesh\'s brother off the canyon rim for asking to leave. Kesh wants his brother\'s knife back.',
  requires: { any: [{ done: 'main_07_hollow_banner' }, { atStep: { quest: 'main_07_hollow_banner', step: 'rusk' } }] },
  offer: {
    pages: [
      ['My brother asked to leave the Banner. Vane answered from the rim. One shot. He never misses twice.'],
      ['Vane wears my brother\'s knife on his belt. Bring it to me. Then burn their flag over Kestrel Hold.'],
    ],
    accept: 'He will miss once.',
    decline: 'Not yet.',
  },
  rewards: { gold: sideGold(12), items: ['repeater_hornet'] },
  steps: [
    {
      id: 'vane', title: 'The Rim-Watcher',
      journal: 'Deadeye Vane keeps the rim over Kestrel Hold. Watch for the glint.',
      drops: [{ from: ['deadeye_vane'], item: 'brothers_knife', chance: 1, max: 1 }],
      objectives: [
        { type: 'kill', target: 'deadeye_vane', count: 1, text: 'Kill Deadeye Vane' },
        { type: 'collect', item: 'brothers_knife', count: 1, text: 'Take Kesh\'s brother\'s knife' },
      ],
    },
    {
      id: 'burn', title: 'Burn the Banner',
      journal: 'The Hollow Banner flies over Kestrel Hold. It would burn nicely.',
      objectives: [interact('kestrel_banner', 'Burn the Hollow Banner over Kestrel Hold', 208, 46)],
      onComplete: [{ do: 'cue', id: 'banner_burns' }, { do: 'flag', flag: 'banner_burned' }],
    },
    {
      id: 'kesh', title: 'The Knife',
      journal: 'Kesh is watching the smoke from the Narrows.',
      objectives: [
        talk('kesh', [
          ['I saw the smoke. Half of Redwall saw the smoke.'],
          ['His knife. Still sharp. He kept it sharp for nothing his whole life.'],
          ['Take my repeater. I am done shooting at people. I will sit here and watch the flag not fly.'],
        ], { prompt: 'Here is the knife.' }),
      ],
      onComplete: [{ do: 'take', item: 'brothers_knife' }],
    },
  ],
};

const kiteEggs: QuestDef = {
  id: 'side_kite_eggs', kind: 'side', level: 8, region: 'wormgrave', giver: 'ysolde',
  title: 'Kite Eggs',
  summary: 'Bonepickers raided the Roost and took four of Ysolde\'s kite eggs. She wants them back, unbroken.',
  requires: { done: 'main_04_bones' },
  offer: {
    pages: [
      ['Bonepickers came up the rock while I slept. Took four eggs. They sell them, or eat them.'],
      ['The eggs are warm, blue, and the size of your head. Do not drop them. Do not sit on them.'],
    ],
    accept: 'I will get them.',
    decline: 'Not now.',
  },
  rewards: { gold: sideGold(8), items: ['spear_ribbone'] },
  steps: [
    {
      id: 'eggs', title: 'Four Eggs',
      journal: 'The bonepickers split the eggs up. One went into the Skull, where the kites\' own queen nests.',
      onStart: [{ do: 'spawn', enemy: 'bonepicker', count: 3, x: -146, z: -156, r: 10, level: 8, tag: 'side_kite_eggs', near: 60 }],
      objectives: [
        interact('kite_egg_skull', 'Take the egg from the Skull\'s jaw', -178, -166),
        interact('kite_egg_ribs', 'Take the egg from the bonepicker camp on the Rib Walk', -146, -156),
        interact('kite_egg_hull', 'Take the egg hidden in the Hull', -50, -108),
        interact('kite_egg_den', 'Take the egg from Marrowjaw\'s den', -200, -200),
      ],
    },
    {
      id: 'return', title: 'Home to the Roost',
      journal: 'Four warm eggs. The kites circling overhead are following you, and not to help.',
      objectives: [
        talk('ysolde', [
          ['Four. Not a crack on them. You have soft hands for someone who carries a whip.'],
          ['They will hatch angry. Good. Angry kites live.'],
          ['Take the pike. Cut from a Singer\'s smallest rib. I will not need it again.'],
        ], { prompt: 'Your eggs.' }),
      ],
    },
  ],
};

const vigilWaves: DefendWave[] = [
  { at: 0, enemy: 'torspawn', count: 2 },
  { at: 18, enemy: 'torspawn', count: 3 },
  { at: 38, enemy: 'torspawn_heart', count: 1, rank: 'rare' },
  { at: 40, enemy: 'torspawn', count: 2 },
];
const vigil: QuestDef = {
  id: 'side_vigil', kind: 'side', level: 13, region: 'sleeper', giver: 'pilgrim',
  title: 'The Vigil',
  summary: 'The Listening Pilgrim kept watch for twenty years. Spend one night together among the stones.',
  requires: { done: 'main_06_third_voice', level: 11 },
  offer: {
    pages: [
      { s: 'pilgrim', t: () => fallen() ? 'Look where the stones lean now. I had to move my mat.' : 'The stones lean toward the mountain. They are listening. So am I.', gesture: 'show_stones' },
      { s: 'pilgrim', t: ['It breathed. Once a year, my mother said. I heard it three times in a month before the Voices changed.'], gesture: 'cup_ear' },
      { s: 'pilgrim', t: () => fallen() ? 'Sit with me one last night. I keep waking to listen for something that’s gone.' :
        'Sit the night with me. Things come down off the slopes in the dark. I am not a fighter.', gesture: 'hush' },
    ],
    accept: 'I will sit with you.',
    decline: 'Not tonight.',
  },
  rewards: { gold: sideGold(13), items: ['listening_bell'] },
  steps: [
    {
      id: 'sit', title: 'Among the Stones',
      journal: 'Sit in the centre of the Listeners when you are ready for the night to begin.',
      objectives: [interact('listeners_vigil', 'Sit vigil in the centre of the Listeners', 62, -148)],
      onComplete: [{ do: 'mood', mood: 'night' }],
    },
    {
      id: 'hold', title: 'The Long Night', setPiece: true,
      journal: 'Stay inside the ring of stones with the Pilgrim. No one should have to keep this watch alone.',
      objectives: [{
        type: 'defend', at: { x: 62, z: -148, r: 16 },
        get text() { return fallen() ? 'Stay with the Pilgrim in the quiet' : 'Keep the Pilgrim safe until it breathes'; },
        get seconds() { return fallen() ? 12 : 60; },
        get waves() { return fallen() ? undefined : vigilWaves; },
      }],
    },
    {
      id: 'breath', title: 'Between the Stones', setPiece: true,
      journal: 'Stay long enough to hear what the slope gives back.',
      onStart: [{ do: 'cue', id: 'mountain_breath' }],
      objectives: [{ type: 'wait', seconds: 6, text: 'Listen' }],
    },
    {
      id: 'dawn', title: 'Dawn at the Listeners',
      journal: 'The night is over. The Pilgrim has not moved.',
      objectives: [
        talk('pilgrim', [
          { s: 'pilgrim', t: () => fallen() ? 'There. For the first time in twenty years I heard a cricket finish its song.' : 'You felt it. In your teeth. In the stones.', gesture: 'cup_ear' },
          { s: 'pilgrim', t: ['Take my bell. Ring it here and listen to what comes back.'], gesture: 'offer_bell' },
        ], { prompt: 'The Vigil is done.', choices: [
          { text: 'The slope breathed.', tag: 'quest', when: { noFlag: 'sleeper_defeated' }, pages: [{ s: 'pilgrim', t: ['Mountains do not breathe. I have sat here twenty years, telling myself that.'], gesture: 'hush' }] },
          { text: 'I heard the wind between the stones.', tag: 'quest', when: { flag: 'sleeper_defeated' }, pages: [['That is what it used to sound like. Now I can hear my own steps again.']] },
        ] }),
      ],
      onComplete: [{ do: 'mood', mood: 'day' }],
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// Found quests
// ---------------------------------------------------------------------------------------------

const sealedLetter: QuestDef = {
  id: 'found_sealed_letter', kind: 'side', level: 4, region: 'erg',
  title: 'The Courier',
  summary: 'A courier half buried in the sand west of the Salt Road. His satchel still carries a letter for the Warden.',
  startOn: { event: 'world:interact', match: { id: 'found_courier' } },
  rewards: { xp: foundXp(4), gold: sideGold(3) },
  steps: [
    {
      id: 'deliver', title: 'Sealed for the Warden',
      journal: 'The letter is sealed with Lastwater wax. It is addressed to Tamsin Rahe.',
      onStart: [{ do: 'give', item: 'sealed_letter', once: true }],
      objectives: [
        talk('rahe', [
          ['Where did you find him? ...By the Younger Sister. He always cut that corner.'],
          ['Mardin. Courier for the Red Road posts. Twenty years old.'],
          { s: 'rahe', t: () => G.story?.has('rusk_defeated') || fallen() ?
            'He knew where the first toll would be. There’s a thumbprint on the map, right where we found their gate.' :
            '"The Banner means to close the Red Road. A toll on every load." Of course they do.' },
          ['I will add him to the count. Thank you for bringing him in. Most people bring nothing.'],
        ], { prompt: 'A courier\'s satchel.' }),
      ],
      onComplete: [{ do: 'take', item: 'sealed_letter' }],
    },
  ],
};

const survey: QuestDef = {
  id: 'found_survey', kind: 'side', level: 13, region: 'sleeper',
  title: 'Stakes Do Not Walk',
  summary: 'A surveyor\'s pack lies in the scree under the Sleeper. His last job was re-staking the mountain\'s foot.',
  startOn: { event: 'world:interact', match: { id: 'found_survey_pack' } },
  rewards: { xp: foundXp(13), gold: sideGold(13), items: ['surveyors_glass'] },
  steps: [
    {
      id: 'stakes', title: 'Three Stakes',
      journal: 'The pack holds a map with three survey stakes inked round the mountain\'s foot.',
      objectives: [
        interact('survey_stake_1', 'Find the western stake', 66, -190),
        interact('survey_stake_2', 'Find the southern stake', 78, -138),
        interact('survey_stake_3', 'Find the northern stake', 90, -236),
      ],
    },
    {
      id: 'cache', title: 'The Surveyor\'s Cache',
      journal: 'The old survey puts the ridge forty paces beyond the stakes. Look for the surveyor’s cache under a cairn.',
      objectives: [interact('survey_cache', 'Open the surveyor\'s cache', 58, -214)],
      onComplete: [
        { do: 'toast', text: 'His last note: "Stake three is forty paces nearer than my father\'s survey. Stakes do not walk."', kind: 'info' },
      ],
    },
  ],
};

export const SIDE_QUESTS: QuestDef[] = [
  dryRun, gutAndGlass, proving, waterRun, lostString, rubbings, cutters, holeInFlag, kiteEggs, vigil, sealedLetter, survey,
];
