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

<a href="camel-gallop-p.jpg"><img src="camel-gallop-p.jpg" height="180" alt="A camel at the gallop, portrait 402x874"></a> <a href="camel-gallop-l.jpg"><img src="camel-gallop-l.jpg" height="180" alt="A camel at the gallop, landscape 874x402"></a> <a href="camel-gallop-d.jpg"><img src="camel-gallop-d.jpg" height="180" alt="A camel at the gallop, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The hero riding Patience, the hero's camel, along the Bone Road at speed, a dune wall and palms on the left and a camp ahead; the thumb controls are the mount's (jump, sprint, dismount).
- **Where:** The Bone Road (-60, 14) west of Lastwater.
- **Why:** Camels are the everyday mount: called with a whistle, ridden at a walk, trot or gallop (src/mounts/camels.ts).

## A caravan on the road

<a href="caravan-p.jpg"><img src="caravan-p.jpg" height="180" alt="A caravan on the road, portrait 402x874"></a> <a href="caravan-l.jpg"><img src="caravan-l.jpg" height="180" alt="A caravan on the road, landscape 874x402"></a> <a href="caravan-d.jpg"><img src="caravan-d.jpg" height="180" alt="A caravan on the road, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** A caravan on the road: pack camels under red and blue saddle blankets walking in file with their drovers, a cairn by the road, the hero watching from the sand.
- **Where:** On a caravan route near Lastwater; the first of the game's caravans (CARAVAN_DEFS in src/mounts/caravans.ts).
- **Why:** Caravans travel the roads on loops between stops, and happenings attack them (src/mounts/caravans.ts).

## Riding the Singer

<a href="singer-ride-p.jpg"><img src="singer-ride-p.jpg" height="180" alt="Riding the Singer, portrait 402x874"></a> <a href="singer-ride-l.jpg"><img src="singer-ride-l.jpg" height="180" alt="Riding the Singer, landscape 874x402"></a> <a href="singer-ride-d.jpg"><img src="singer-ride-d.jpg" height="180" alt="Riding the Singer, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Riding the Singer, wide: the hero on the spined back of the great worm, its plated flank and glowing cyan eye in the foreground, the Erg and Redwall beyond; the worm's Dive and Surge buttons and 'Hold Jump to leap off'.
- **Where:** The Great Erg (-150, 60); main quest Ride the Undertow.
- **Why:** The signature mechanic: hook the thing that lives in the sand and ride it (src/mounts/singer.ts; ZONE-DESCRIPTION.md).

## Sliding down the Razor

<a href="dune-slide-p.jpg"><img src="dune-slide-p.jpg" height="180" alt="Sliding down the Razor, portrait 402x874"></a> <a href="dune-slide-l.jpg"><img src="dune-slide-l.jpg" height="180" alt="Sliding down the Razor, landscape 874x402"></a> <a href="dune-slide-d.jpg"><img src="dune-slide-d.jpg" height="180" alt="Sliding down the Razor, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Weak: the slide is hard to read in a still. The hero sliding down the Razor's slip face past a banner post, Threadneedle Arch beyond.
- **Where:** The Razor's slip face (-162, 136), the Great Erg.
- **Why:** 'Every big dune face is a slide' (ZONE-DESCRIPTION.md); sliding is its own move on the slide button (src/core/contracts.ts actions).

## The whip grapple

<a href="whip-grapple-p.jpg"><img src="whip-grapple-p.jpg" height="180" alt="The whip grapple, portrait 402x874"></a> <a href="whip-grapple-l.jpg"><img src="whip-grapple-l.jpg" height="180" alt="The whip grapple, landscape 874x402"></a> <a href="whip-grapple-d.jpg"><img src="whip-grapple-d.jpg" height="180" alt="The whip grapple, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The whip grapple: the hero at the foot of Farseer Rock with the lash cracked up to a lip of its banded face, the line taut from the hero's hand.
- **Where:** Farseer Rock (56, -66): the hero cracks the whip from (56, -50); a lens beside the hero.
- **Why:** 'Crack one at a rock lip to pull yourself up' (ZONE-DESCRIPTION.md, Weapons); rims and arch crowns carry grapple points (src/combat/grapplePoints.ts).

## A lit signal spire

<a href="spire-lit-p.jpg"><img src="spire-lit-p.jpg" height="180" alt="A lit signal spire, portrait 402x874"></a> <a href="spire-lit-l.jpg"><img src="spire-lit-l.jpg" height="180" alt="A lit signal spire, landscape 874x402"></a> <a href="spire-lit-d.jpg"><img src="spire-lit-d.jpg" height="180" alt="A lit signal spire, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** A lit signal spire at dusk: the Erg Spire's banded needle and floating rings under a violet sky, its crystal crown glowing.
- **Where:** The Erg Spire (-176, 196), the Great Erg, lit since The First Voice; a lens north-east of it (-148, 172), mood dusk.
- **Why:** Each Voice you wake is a beam you can see from anywhere in the zone (spire actions in src/worldlogic/world.ts).

## The four voices lit

<a href="four-voices-p.jpg"><img src="four-voices-p.jpg" height="180" alt="The four voices lit, portrait 402x874"></a> <a href="four-voices-l.jpg"><img src="four-voices-l.jpg" height="180" alt="The four voices lit, landscape 874x402"></a> <a href="four-voices-d.jpg"><img src="four-voices-d.jpg" height="180" alt="The four voices lit, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Weak: no spire's beam reads in the frame. Night over the Glass Flats from Lastwater Rock: the Milky Way overhead, the Glass Spire small and faintly lit on the white pan, the town wall below.
- **Where:** A lens over Lastwater Rock (-34, -14); all four spires lit by script; mood night.
- **Why:** Four Voices lit open the Sink and the Undercroft (four_voices cue in src/worldlogic/world.ts).

## An Echo Tablet

<a href="echo-tablet-p.jpg"><img src="echo-tablet-p.jpg" height="180" alt="An Echo Tablet, portrait 402x874"></a> <a href="echo-tablet-l.jpg"><img src="echo-tablet-l.jpg" height="180" alt="An Echo Tablet, landscape 874x402"></a> <a href="echo-tablet-d.jpg"><img src="echo-tablet-d.jpg" height="180" alt="An Echo Tablet, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Finding an Echo Tablet: a 'Discovered, Older Than Us, Echo Tablet 3 of 12' card in the corner, the tablet's banner on a rock pillar by the dune.
- **Where:** An Echo Tablet's ruin at Threadneedle (-114, 116), the Great Erg.
- **Why:** Twelve tablets tell the old story, one line each (TABLETS in src/quests/content/lore.ts; src/quests/collectibles.ts).

## A cache

<a href="cache-p.jpg"><img src="cache-p.jpg" height="180" alt="A cache, portrait 402x874"></a> <a href="cache-l.jpg"><img src="cache-l.jpg" height="180" alt="A cache, landscape 874x402"></a> <a href="cache-d.jpg"><img src="cache-d.jpg" height="180" alt="A cache, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Weak: the cache does not read, and the hero has started down the slope. A cache site between the dunes: a lantern post by the hero, a ruined gate and stones down the valley.
- **Where:** A cache (-160, 100), the Great Erg.
- **Why:** Caches pay out coin and loot by tier (CACHE_LOOT in src/quests/content/collectibles.ts).

## Happening: a caravan under attack

<a href="caravan-attack-p.jpg"><img src="caravan-attack-p.jpg" height="180" alt="Happening: a caravan under attack, portrait 402x874"></a> <a href="caravan-attack-l.jpg"><img src="caravan-attack-l.jpg" height="180" alt="Happening: a caravan under attack, landscape 874x402"></a> <a href="caravan-attack-d.jpg"><img src="caravan-attack-d.jpg" height="180" alt="Happening: a caravan under attack, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Happening: Caravan Under Attack: its card 'Cut the trace, Wagon 98%, 3 defending' with its timer, the caravan's camels and wagons pulled up on the sand ahead.
- **Where:** On the road near the hero, the site picked by the happening.
- **Why:** Happenings are dynamic events that pick a site near the player (caravan_attack in src/quests/content/happenings.ts).

## Happening: a sandstorm front

<a href="sandstorm-front-p.jpg"><img src="sandstorm-front-p.jpg" height="180" alt="Happening: a sandstorm front, portrait 402x874"></a> <a href="sandstorm-front-l.jpg"><img src="sandstorm-front-l.jpg" height="180" alt="Happening: a sandstorm front, landscape 874x402"></a> <a href="sandstorm-front-d.jpg"><img src="sandstorm-front-d.jpg" height="180" alt="Happening: a sandstorm front, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Happening: Sandstorm Front, after the wall has arrived: the Erg browned out in blowing sand, its card 'Survive the storm, Bone Road Camp 32 m N' with its timer, wild camels standing in the haze.
- **Where:** The Great Erg (-120, 60).
- **Why:** 'A brown wall is crossing the zone. Find cover, or hunt what walks in it' (sandstorm_front in src/quests/content/happenings.ts).

## Happening: a kite migration

<a href="kite-migration-p.jpg"><img src="kite-migration-p.jpg" height="180" alt="Happening: a kite migration, portrait 402x874"></a> <a href="kite-migration-l.jpg"><img src="kite-migration-l.jpg" height="180" alt="Happening: a kite migration, landscape 874x402"></a> <a href="kite-migration-d.jpg"><img src="kite-migration-d.jpg" height="180" alt="Happening: a kite migration, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Happening: Kite Migration: Carrion Kites wheeling over the Wormgrave's bones, its card 'Bring down Carrion Kites' with its timer.
- **Where:** The Wormgrave west of the Skull (-200, -168), looking south to the kites' clearing (-198, -197).
- **Why:** A flock passes through and the Stormwing leads it (kite_migration in src/quests/content/happenings.ts).

## Happening: glassfall

<a href="glassfall-p.jpg"><img src="glassfall-p.jpg" height="180" alt="Happening: glassfall, portrait 402x874"></a> <a href="glassfall-l.jpg"><img src="glassfall-l.jpg" height="180" alt="Happening: glassfall, landscape 874x402"></a> <a href="glassfall-d.jpg"><img src="glassfall-d.jpg" height="180" alt="Happening: glassfall, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Happening: Glassfall on the salt pan under a stormy sky, its card 'Harvest fresh lightning-glass' with its timer, a red ring marking a seed of glass and the Glass Spire beyond; in the landscape take a bolt forks down beside the hero.
- **Where:** The Glass Flats by the Glassfall pan (140, 157).
- **Why:** 'Lightning is walking across the Flats, and glass is growing where it lands' (glassfall in src/quests/content/happenings.ts).

## Happening: a raider toll

<a href="raider-toll-p.jpg"><img src="raider-toll-p.jpg" height="180" alt="Happening: a raider toll, portrait 402x874"></a> <a href="raider-toll-l.jpg"><img src="raider-toll-l.jpg" height="180" alt="Happening: a raider toll, landscape 874x402"></a> <a href="raider-toll-d.jpg"><img src="raider-toll-d.jpg" height="180" alt="Happening: a raider toll, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Happening: Raider Toll: a line of Hollow Banner toll-takers across the Red Road in front of the mesas, its card 'Break the toll-takers' with its timer.
- **Where:** The Red Road (about 110, -5) under Redwall.
- **Why:** The Banner taxes the road and you can break the toll (raider_toll in src/quests/content/happenings.ts).

## Drinking from the waterskin

<a href="waterskin-p.jpg"><img src="waterskin-p.jpg" height="180" alt="Drinking from the waterskin, portrait 402x874"></a> <a href="waterskin-l.jpg"><img src="waterskin-l.jpg" height="180" alt="Drinking from the waterskin, landscape 874x402"></a> <a href="waterskin-d.jpg"><img src="waterskin-d.jpg" height="180" alt="Drinking from the waterskin, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Drinking from the waterskin: a green glow round the hero as health comes back, the waterskin button down to two.
- **Where:** The Razor (-168, 134), the hero's health set to 40% by script.
- **Why:** The waterskin is the heal: a few drops, refilled at wells and upgraded by the waterseller (drink in src/rpg/rpg.ts).

## Dalia Fenn's waterskin upgrades

<a href="waterseller-p.jpg"><img src="waterseller-p.jpg" height="180" alt="Dalia Fenn's waterskin upgrades, portrait 402x874"></a> <a href="waterseller-l.jpg"><img src="waterseller-l.jpg" height="180" alt="Dalia Fenn's waterskin upgrades, landscape 874x402"></a> <a href="waterseller-d.jpg"><img src="waterseller-d.jpg" height="180" alt="Dalia Fenn's waterskin upgrades, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Dalia Fenn's shop, Water & Salt: food and drinks with their effects (Date Bread, Kite Jerky, Salt-Cake, Bitter Coffee, Grit Salve) and waterskin upgrades further down, the Date Bread card with its Buy button; tabs for Buy, Sell, Buy back and Craft.
- **Where:** The Well-Pool (-12, 30), Lastwater.
- **Why:** Provisions and the waterskin's upgrade track (SHOPS fenn in src/rpg/shops.ts).

## Old Nettle's whips

<a href="whip-upgrades-p.jpg"><img src="whip-upgrades-p.jpg" height="180" alt="Old Nettle's whips, portrait 402x874"></a> <a href="whip-upgrades-l.jpg"><img src="whip-upgrades-l.jpg" height="180" alt="Old Nettle's whips, landscape 874x402"></a> <a href="whip-upgrades-d.jpg"><img src="whip-upgrades-d.jpg" height="180" alt="Old Nettle's whips, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Old Nettle's shop, Nettle's Lashes: whips and upgrades in order (Drover's Lash, Braided Popper, Nine-Braid, Weighted Fall, Singergut Lash), later ones locked until earned, the Drover's Lash compared with the worn Nine-Braid.
- **Where:** Nettle's workshop (-24, 2), Lastwater.
- **Why:** The whip has its own upgrade track (UPGRADES and SHOPS nettle in src/rpg/shops.ts).

## Hask's camel gear

<a href="camel-trader-p.jpg"><img src="camel-trader-p.jpg" height="180" alt="Hask's camel gear, portrait 402x874"></a> <a href="camel-trader-l.jpg"><img src="camel-trader-l.jpg" height="180" alt="Hask's camel gear, landscape 874x402"></a> <a href="camel-trader-d.jpg"><img src="camel-trader-d.jpg" height="180" alt="Hask's camel gear, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Hask's shop, Hask's Stable: Hire Writ, Camel Feed, Camel Whistle and a Racing Saddle with their prices, the Hire Writ's card 'Stamped with Hask's thumb. The camel knows the thumb.'
- **Where:** Hask's pen (16, 6), Lastwater.
- **Why:** Mount gear (SHOPS hask in src/rpg/shops.ts).

## The first chord in the Undercroft

<a href="chord-stones-p.jpg"><img src="chord-stones-p.jpg" height="180" alt="The first chord in the Undercroft, portrait 402x874"></a> <a href="chord-stones-l.jpg"><img src="chord-stones-l.jpg" height="180" alt="The first chord in the Undercroft, landscape 874x402"></a> <a href="chord-stones-d.jpg"><img src="chord-stones-d.jpg" height="180" alt="The first chord in the Undercroft, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The first chord in the Undercroft: three chimes hung under a beam carved with the Erg, Marrow and Glass signs, a glass shard glowing on its plinth, the tracker 'Strike the Erg chime, Hall of Wardens'.
- **Where:** The Undercroft; main quest The Undercroft, step The First Chord.
- **Why:** 'Four chimes, one for each Voice. Strike them in the order you woke the spires' (chord1 in src/quests/content/mainQuest.ts).

## Tracks in the sand

<a href="tracks-p.jpg"><img src="tracks-p.jpg" height="180" alt="Tracks in the sand, portrait 402x874"></a> <a href="tracks-l.jpg"><img src="tracks-l.jpg" height="180" alt="Tracks in the sand, landscape 874x402"></a> <a href="tracks-d.jpg"><img src="tracks-d.jpg" height="180" alt="Tracks in the sand, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Tracks in the sand: the hero's footprints curving back across the rippled dune behind the hero.
- **Where:** Open erg (-150, 60), after a walk.
- **Why:** Feet, slides, hooves and the Singer press into the sand and the wind fills them in (src/render/tracks.ts).

## Lastwater market life

<a href="market-life-p.jpg"><img src="market-life-p.jpg" height="180" alt="Lastwater market life, portrait 402x874"></a> <a href="market-life-l.jpg"><img src="market-life-l.jpg" height="180" alt="Lastwater market life, landscape 874x402"></a> <a href="market-life-d.jpg"><img src="market-life-d.jpg" height="180" alt="Lastwater market life, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Lastwater's market: striped shade sails over the plaza, the bounty board and Brask Irontongue's forge with their name tags, townsfolk in the street, palms and the red cliff above.
- **Where:** Lastwater's plaza (2, 14), a lens from its north-east corner (14, 4).
- **Why:** The hub is a lived-in town: traders, stalls and walkers (src/world/dressing/town.ts; NPCS in src/world/cast.ts).

## Imra Voss, the first quest-giver

<a href="imra-p.jpg"><img src="imra-p.jpg" height="180" alt="Imra Voss, the first quest-giver, portrait 402x874"></a> <a href="imra-l.jpg"><img src="imra-l.jpg" height="180" alt="Imra Voss, the first quest-giver, landscape 874x402"></a> <a href="imra-d.jpg"><img src="imra-d.jpg" height="180" alt="Imra Voss, the first quest-giver, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Talking to Imra Voss, caravan master, at the Broken Caravan at dawn: 'Easy. They are done. So are we, nearly. Imra Voss. That was my string. Forty camels at dawn.'
- **Where:** The Broken Caravan (10, 213); main quest Dead Air, step Imra Voss.
- **Why:** The first person you meet sends you up the road to Lastwater (main_01_dead_air in src/quests/content/mainQuest.ts; src/quests/content/npcDialogue.ts).
