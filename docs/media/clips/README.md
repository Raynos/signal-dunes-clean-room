# Clips

Short gameplay videos, each 10 s or less, H.264 at 30 fps with no sound, frame-stepped on a fixed clock.

Re-shoot: `node tools/media/shoot.mjs clips/` (see `../README.md`). Captions live in `tools/media/clips.js`; regenerate this file with `node tools/media/readme.mjs`.

## Contents

- [Riding the Singer](#riding-the-singer)
- [A camel at the gallop](#a-camel-at-the-gallop)
- [Sliding the Razor's slip face](#sliding-the-razors-slip-face)
- [Whip-climbing Farseer Rock](#whip-climbing-farseer-rock)
- [A scimitar fight](#a-scimitar-fight)
- [The whip yanks a lancer off his camel](#the-whip-yanks-a-lancer-off-his-camel)
- [Rifle shots in first person](#rifle-shots-in-first-person)
- [The Cantor fight](#the-cantor-fight)
- [Uzur-Tor walks](#uzur-tor-walks)
- [A sandstorm rolls over Lastwater](#a-sandstorm-rolls-over-lastwater)
- [A caravan on the road](#a-caravan-on-the-road)
- [A walk through Lastwater](#a-walk-through-lastwater)
- [Talking to Tamsin Rahe](#talking-to-tamsin-rahe)
- [The seven moods](#the-seven-moods)
- [Into the Undercroft](#into-the-undercroft)
- [Captain Rusk rides in](#captain-rusk-rides-in)
- [A kite migration](#a-kite-migration)

## Riding the Singer

[![Riding the Singer](riding-the-singer.jpg)](riding-the-singer.mp4)

Video: [riding-the-singer.mp4](riding-the-singer.mp4), 9 s, landscape 874x402, 1084 KB.

- **What:** Nine seconds on the Singer's back: the great worm ploughs a trench through the Erg, its spines rising past the camera, steered left then right, 'Hold Jump to leap off' on screen.
- **Where:** The Great Erg from (-150, 60); main quest Ride the Undertow. The Singer is called and hooked by script, then steered with the stick.
- **Why:** The game's signature ride (src/mounts/singer.ts).

## A camel at the gallop

[![A camel at the gallop](camel-gallop.jpg)](camel-gallop.mp4)

Video: [camel-gallop.mp4](camel-gallop.mp4), 8 s, portrait 402x874, 1009 KB.

- **What:** Patience at a walk, then at the gallop across open sand toward the Erg, the area banner 'The Great Erg' coming up.
- **Where:** West of Lastwater from (-78, 12).
- **Why:** The camel's gaits and the dash to gallop (src/mounts/camels.ts).

## Sliding the Razor's slip face

[![Sliding the Razor's slip face](dune-slide.jpg)](dune-slide.mp4)

Video: [dune-slide.mp4](dune-slide.mp4), 7 s, portrait 402x874, 749 KB.

- **What:** The hero sliding down the Razor's slip face, sand spraying, the arch and the Erg below.
- **Where:** The Razor's slip face from (-164, 135), slide held.
- **Why:** 'Every big dune face is a slide' (ZONE-DESCRIPTION.md).

## Whip-climbing Farseer Rock

[![Whip-climbing Farseer Rock](whip-grapple.jpg)](whip-grapple.mp4)

Video: [whip-grapple.mp4](whip-grapple.mp4), 7 s, portrait 402x874, 810 KB.

- **What:** The whip cracked at Farseer Rock's rim, the hero pulled up the face past the scaffold and popped onto the timber watch-post on top.
- **Where:** Farseer Rock (56, -66), from its foot.
- **Why:** Whip climbs: rim grapple points pull you up a cliff (src/combat/grapplePoints.ts; CLIMBS in src/world/climbs.ts).

## A scimitar fight

[![A scimitar fight](scimitar-fight.jpg)](scimitar-fight.mp4)

Video: [scimitar-fight.mp4](scimitar-fight.mp4), 8 s, portrait 402x874, 578 KB.

- **What:** A scimitar fight with three Dust Jackals: the combo, a blade skill, damage numbers, the jackals falling.
- **Where:** Open erg (-130, 60), jackals spawned; the hero kept alive.
- **Why:** Melee is third person with combos and skills on cooldowns (src/rpg/moves.ts; src/combat/combat.ts).

## The whip yanks a lancer off his camel

[![The whip yanks a lancer off his camel](whip-pull.jpg)](whip-pull.mp4)

Video: [whip-pull.mp4](whip-pull.mp4), 7 s, portrait 402x874, 437 KB.

- **What:** A Banner Lancer rides at the hero; the whip cracks out to him and the hero closes in to fight.
- **Where:** The Red Road (120, -8) under Redwall.
- **Why:** The whip pulls riders off camels (src/combat/combat.ts, startPull; ZONE-DESCRIPTION.md, Weapons).

## Rifle shots in first person

[![Rifle shots in first person](rifle.jpg)](rifle.mp4)

Video: [rifle.mp4](rifle.mp4), 7 s, portrait 402x874, 523 KB.

- **What:** First-person rifle: two shots at Hollow Banner raiders, the recoil, a damage number and the reload.
- **Where:** The Red Road (120, -8).
- **Why:** Ranged weapons go first person (README.md, Camera; setStance in src/combat/combat.ts).

## The Cantor fight

[![The Cantor fight](the-cantor.jpg)](the-cantor.mp4)

Video: [the-cantor.mp4](the-cantor.mp4), 9 s, portrait 402x874, 1074 KB.

- **What:** The Cantor fight: the hero walks in under the boss bar, then swings at the Cantor in his chamber of singing murals.
- **Where:** The Cantor's Chamber (66, -86, 172), the Undercroft; main quest The Undercroft.
- **Why:** The dungeon's boss (src/boss/cantor.ts).

## Uzur-Tor walks

[![Uzur-Tor walks](uzur-tor.jpg)](uzur-tor.mp4)

Video: [uzur-tor.mp4](uzur-tor.mp4), 8 s, portrait 402x874, 634 KB.

- **What:** Weak: the hero is small at the bottom edge. Uzur-Tor on the move under the boss sky: the lava-veined mass shifting, its blue cores glowing, the boss bar over it.
- **Where:** The open sand south-west of the Sleeper's ground; main quest The Long Signal, step 'Break its stride'.
- **Why:** The final boss walks (src/boss/uzurTor.ts).

## A sandstorm rolls over Lastwater

[![A sandstorm rolls over Lastwater](sandstorm-rolls-in.jpg)](sandstorm-rolls-in.mp4)

Video: [sandstorm-rolls-in.mp4](sandstorm-rolls-in.mp4), 9 s, landscape 874x402, 552 KB.

- **What:** A sandstorm rolling over Lastwater: the plaza by the Well-Pool goes from clear golden light to a brown haze in nine seconds.
- **Where:** Lastwater plaza (-4, 38); the storm's strength raised frame by frame.
- **Why:** The sandstorm is the zone's weather (Weather.set in src/worldlogic/weather.ts).

## A caravan on the road

[![A caravan on the road](caravan.jpg)](caravan.mp4)

Video: [caravan.mp4](caravan.mp4), 8 s, portrait 402x874, 400 KB.

- **What:** A caravan of pack camels and drovers walking past on the road.
- **Where:** Beside the first caravan's route near Lastwater (CARAVAN_DEFS in src/mounts/caravans.ts).
- **Why:** Caravans travel the roads on loops (src/mounts/caravans.ts).

## A walk through Lastwater

[![A walk through Lastwater](lastwater-walk.jpg)](lastwater-walk.mp4)

Video: [lastwater-walk.mp4](lastwater-walk.mp4), 8 s, portrait 402x874, 1201 KB.

- **What:** A walk in through Lastwater: past the stalls under the bunting, into the plaza under the shade sails, to the houses beyond.
- **Where:** Lastwater from (-3, 46), north into the town.
- **Why:** The hub is a lived-in town (src/world/dressing/town.ts).

## Talking to Tamsin Rahe

[![Talking to Tamsin Rahe](talking.jpg)](talking.mp4)

Video: [talking.mp4](talking.mp4), 8 s, portrait 402x874, 224 KB.

- **What:** A conversation with Tamsin Rahe, Warden of Lastwater: the camera over the hero's shoulder, three of her lines advanced one by one.
- **Where:** Lastwater plaza (-4, 4); main quest Lastwater.
- **Why:** Short lines in the lower third, the speaker in view (src/quests/dialogue.ts; src/game.ts).

## The seven moods

[![The seven moods](seven-moods.jpg)](seven-moods.mp4)

Video: [seven-moods.mp4](seven-moods.mp4), 9 s, landscape 874x402, 238 KB.

- **What:** The same view from the Razor through the moods in order: dawn, noon, golden, dusk, night, the sandstorm and the boss dusk, about a second each.
- **Where:** The Razor (-168, 134), the Great Erg.
- **Why:** The game has no clock; the main quest sets one of these moods per chapter (CHAPTER_MOOD in src/worldlogic/weather.ts; MOODS in src/render/atmosphere.ts).

## Into the Undercroft

[![Into the Undercroft](undercroft.jpg)](undercroft.mp4)

Video: [undercroft.mp4](undercroft.mp4), 8 s, portrait 402x874, 595 KB.

- **What:** Walking through the Hall of Wardens: torchlight on brick, a beam of light, the hero's shadow.
- **Where:** The Undercroft (64, -38, 104); main quest The Undercroft.
- **Why:** The mini dungeon under the Sink (src/dungeon/layout.ts).

## Captain Rusk rides in

[![Captain Rusk rides in](captain-rusk.jpg)](captain-rusk.mp4)

Video: [captain-rusk.mp4](captain-rusk.mp4), 8 s, portrait 402x874, 424 KB.

- **What:** Captain Rusk rides in on his camel under the Red Gate, and the hero fights him in the canyon.
- **Where:** The Red Gate (190, -2); main quest The Hollow Banner.
- **Why:** The Banner's leader, a mounted elite (ELITES in src/world/cast.ts).

## A kite migration

[![A kite migration](kite-migration.jpg)](kite-migration.mp4)

Video: [kite-migration.mp4](kite-migration.mp4), 8 s, portrait 402x874, 571 KB.

- **What:** A kite migration: the happening's banner, kites wheeling over the ribs, the hero switching to the ranged weapon in first person and firing.
- **Where:** The Rib Walk (-140, -120), the Wormgrave.
- **Why:** Happenings are dynamic events near the player (kite_migration in src/quests/content/happenings.ts).
