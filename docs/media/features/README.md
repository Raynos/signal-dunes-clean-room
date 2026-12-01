# Features

One showcase per system.

Re-shoot: `node tools/media/shoot.mjs features/` (see `../README.md`). Captions live in `tools/media/shots.js`; regenerate this file with `node tools/media/readme.mjs`.

## Contents

- [A camel at the gallop](#a-camel-at-the-gallop)
- [A caravan on the road](#a-caravan-on-the-road)
- [Riding the Singer](#riding-the-singer)
- [Sliding down the Razor](#sliding-down-the-razor)
- [The whip grapple](#the-whip-grapple)
- [A lit signal spire](#a-lit-signal-spire)
- [The four voices lit](#the-four-voices-lit)
- [An Echo Tablet](#an-echo-tablet)
- [A cache](#a-cache)
- [Happening: a caravan under attack](#happening-a-caravan-under-attack)
- [Happening: a sandstorm front](#happening-a-sandstorm-front)
- [Happening: a kite migration](#happening-a-kite-migration)
- [Happening: glassfall](#happening-glassfall)
- [Happening: a raider toll](#happening-a-raider-toll)
- [Drinking from the waterskin](#drinking-from-the-waterskin)
- [Dalia Fenn's waterskin upgrades](#dalia-fenns-waterskin-upgrades)
- [Old Nettle's whips](#old-nettles-whips)
- [Hask's camel gear](#hasks-camel-gear)
- [The first chord in the Undercroft](#the-first-chord-in-the-undercroft)
- [Tracks in the sand](#tracks-in-the-sand)
- [Lastwater market life](#lastwater-market-life)
- [Imra Voss, the first quest-giver](#imra-voss-the-first-quest-giver)

## A camel at the gallop

![A camel at the gallop](camel-gallop.jpg)

- **What:** The hero riding Patience, her camel, along the Bone Road at speed, Lastwater's palms on the left and the Erg Spire's signal beam on the skyline.
- **Where:** The Bone Road (-60, 14) west of Lastwater.
- **Why:** Camels are the everyday mount: called with a whistle, ridden at a walk, trot or gallop (src/mounts/camels.ts).

## A caravan on the road

![A caravan on the road](caravan.jpg)

- **What:** A caravan on the road: pack camels with saddle blankets walking in file, a drover beside them.
- **Where:** On a caravan route near Lastwater; the first of the game's caravans (CARAVAN_DEFS in src/mounts/caravans.ts).
- **Why:** Caravans travel the roads on loops between stops, and happenings attack them (src/mounts/caravans.ts).

## Riding the Singer

![Riding the Singer](singer-ride.jpg)

(landscape 874x402)

- **What:** Riding the Singer, wide: the hero on the spined back of the great worm as it ploughs a trench through the Erg, ruins and the Erg Spire's beam ahead.
- **Where:** The Great Erg (-150, 60); main quest Ride the Undertow.
- **Why:** The signature mechanic: hook the thing that lives in the sand and ride it (src/mounts/singer.ts; ZONE-DESCRIPTION.md).

## Sliding down the Razor

![Sliding down the Razor](dune-slide.jpg)

- **What:** Weak: the slide is hard to read in a still. The hero sliding down the Razor's slip face toward Threadneedle Arch.
- **Where:** The Razor's slip face (-162, 136), the Great Erg.
- **Why:** 'Every big dune face is a slide' (ZONE-DESCRIPTION.md); sliding is its own move on the slide button (src/core/contracts.ts actions).

## The whip grapple

![The whip grapple](whip-grapple.jpg)

- **What:** The whip grapple: the cord stretched from the hero's hand up Farseer Rock's banded face to a hold on the rim.
- **Where:** The foot of Farseer Rock (56, -50).
- **Why:** 'Crack one at a rock lip to pull yourself up' (ZONE-DESCRIPTION.md, Weapons); rims and arch crowns carry grapple points (src/combat/grapplePoints.ts).

## A lit signal spire

![A lit signal spire](spire-lit.jpg)

- **What:** A lit signal spire at dusk: the Erg Spire's rings and flags, and its cyan beam shooting straight up into the sky.
- **Where:** The Erg Spire (-176, 196); after main quest The First Voice; mood dusk.
- **Why:** Each Voice you wake is a beam you can see from anywhere in the zone (spire actions in src/worldlogic/world.ts).

## The four voices lit

![The four voices lit](four-voices.jpg)

- **What:** Weak: only one beam is in the frame. Night over Lastwater Rock with a spire's beam standing on the horizon.
- **Where:** A lens over Lastwater Rock (-34, -14); all four spires lit by script; mood night.
- **Why:** Four Voices lit open the Sink and the Undercroft (four_voices cue in src/worldlogic/world.ts).

## An Echo Tablet

![An Echo Tablet](echo-tablet.jpg)

- **What:** Finding an Echo Tablet: the 'Discovered: Older Than Us, Echo Tablet 3 of 12' banner and an 'Echo Tablet 1/12' toast, the ruin among the dunes.
- **Where:** An Echo Tablet's ruin at Threadneedle (-114, 116), the Great Erg.
- **Why:** Twelve tablets tell the old story, one line each (TABLETS in src/quests/content/lore.ts; src/quests/collectibles.ts).

## A cache

![A cache](cache.jpg)

- **What:** Weak: the cache is a small mark among the ruin stones. A cache site between the dunes: a broken gate, standing stones and pots.
- **Where:** A cache (-160, 100), the Great Erg.
- **Why:** Caches pay out coin and loot by tier (CACHE_LOOT in src/quests/content/collectibles.ts).

## Happening: a caravan under attack

![Happening: a caravan under attack](caravan-attack.jpg)

- **What:** Happening: Caravan Under Attack: the tracker 'Defend the caravan', a jackal at a caravan's camp, a 'Ride camel' prompt by the hero.
- **Where:** On the road near the hero, the site picked by the happening.
- **Why:** Happenings are dynamic events that pick a site near the player (caravan_attack in src/quests/content/happenings.ts).

## Happening: a sandstorm front

![Happening: a sandstorm front](sandstorm-front.jpg)

- **What:** Weak: the storm's wall is not in the frame yet. Happening: Sandstorm Front, 'The wall arrives', 'Brace for the storm 5/15', the dunes starting to haze over.
- **Where:** The Great Erg (-120, 60).
- **Why:** 'A brown wall is crossing the zone. Find cover, or hunt what walks in it' (sandstorm_front in src/quests/content/happenings.ts).

## Happening: a kite migration

![Happening: a kite migration](kite-migration.jpg)

- **What:** Happening: Kite Migration: a Carrion Kite wheeling over the Rib Walk, the tracker 'Bring down Carrion Kites 0/10' and the dive target red on the sand.
- **Where:** The Rib Walk (-140, -120), the Wormgrave.
- **Why:** A flock passes through and the Stormwing leads it (kite_migration in src/quests/content/happenings.ts).

## Happening: glassfall

![Happening: glassfall](glassfall.jpg)

- **What:** Weak: no strike is in the frame. Happening: Glassfall at the Glass Spire, tracker 'Harvest fresh lightning-glass 0/5' with its timer.
- **Where:** The Glass Flats (140, 150); main quest The Third Voice.
- **Why:** 'Lightning is walking across the Flats, and glass is growing where it lands' (glassfall in src/quests/content/happenings.ts).

## Happening: a raider toll

![Happening: a raider toll](raider-toll.jpg)

- **What:** Happening: Raider Toll: a line of Hollow Banner toll-takers across the Red Road, the tracker 'Break the toll-takers 0/6, Kill the toll-captain'.
- **Where:** The Red Road (about 110, -5) under Redwall.
- **Why:** The Banner taxes the road and you can break the toll (raider_toll in src/quests/content/happenings.ts).

## Drinking from the waterskin

![Drinking from the waterskin](waterskin.jpg)

- **What:** Drinking from the waterskin: the health bar turning green as it fills, one drop of water used from the three by the coin count.
- **Where:** The Razor (-168, 134), the hero's health set to 40% by script.
- **Why:** The waterskin is the heal: a few drops, refilled at wells and upgraded by the waterseller (drink in src/rpg/rpg.ts).

## Dalia Fenn's waterskin upgrades

![Dalia Fenn's waterskin upgrades](waterseller.jpg)

- **What:** Dalia Fenn's shop, Water & Salt: 'Water first. Everything else is a luxury, and I sell those too.', food and drinks with their effects, and the Goat-Hide Waterskin upgrade.
- **Where:** The Well-Pool (-12, 30), Lastwater.
- **Why:** Provisions and the waterskin's upgrade track (SHOPS fenn in src/rpg/shops.ts).

## Old Nettle's whips

![Old Nettle's whips](whip-upgrades.jpg)

- **What:** Old Nettle's shop, Nettle's Lashes: whips and whip upgrades in order (Braided Popper, Weighted Fall), later ones greyed until earned, the Drover's Lash card with its 14 m grapple.
- **Where:** Nettle's workshop (-24, 2), Lastwater.
- **Why:** The whip has its own upgrade track (UPGRADES and SHOPS nettle in src/rpg/shops.ts).

## Hask's camel gear

![Hask's camel gear](camel-trader.jpg)

- **What:** Hask's shop, Hask's Stable: 'They bite. They are worth it.', Hire Writ, Camel Feed, Camel Whistle and a Racing Saddle held for level 8.
- **Where:** Hask's pen (16, 6), Lastwater.
- **Why:** Mount gear (SHOPS hask in src/rpg/shops.ts).

## The first chord in the Undercroft

![The first chord in the Undercroft](chord-stones.jpg)

- **What:** Weak: the chimes are not in the frame. The first chord in the Undercroft: the tracker 'Strike the Erg chime, Strike the Marrow chime', the hero in a dark brick passage.
- **Where:** The Undercroft; main quest The Undercroft, step The First Chord.
- **Why:** 'Four chimes, one for each Voice. Strike them in the order you woke the spires' (chord1 in src/quests/content/mainQuest.ts).

## Tracks in the sand

![Tracks in the sand](tracks.jpg)

- **What:** Tracks in the sand: the hero's footprints running back along the dune in a curving line behind him.
- **Where:** Open erg (-150, 60), after a walk.
- **Why:** Feet, slides, hooves and the Singer press into the sand and the wind fills them in (src/render/tracks.ts).

## Lastwater market life

![Lastwater market life](market-life.jpg)

- **What:** Lastwater's market from inside a stall: bunting, lanterns and goods, the town's people at the stalls beyond, the hero in front.
- **Where:** Lastwater plaza (10, 22).
- **Why:** The hub is a lived-in town: traders, stalls and walkers (src/world/dressing/town.ts; NPCS in src/world/cast.ts).

## Imra Voss, the first quest-giver

![Imra Voss, the first quest-giver](imra.jpg)

- **What:** Talking to Imra Voss, caravan master, at the Broken Caravan at dawn: 'Easy. They are done. So are we, nearly.'
- **Where:** The Broken Caravan (10, 213); main quest Dead Air, step Imra Voss.
- **Why:** The first person you meet sends you up the road to Lastwater (main_01_dead_air in src/quests/content/mainQuest.ts; src/quests/content/npcDialogue.ts).
