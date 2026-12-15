# Clips

Short gameplay videos, each 10 s or less, H.264 at 30 fps with no sound, frame-stepped on a fixed clock.

Re-shoot: `node tools/media/shoot.mjs clips/` (see `../README.md`). Captions live in `tools/media/clips.js`; regenerate this file with `node tools/media/readme.mjs`.

## Contents

- [Riding the Singer](#riding-the-singer)
- [A camel at the gallop](#a-camel-at-the-gallop)
- [Sliding the Razor's slip face](#sliding-the-razors-slip-face)
- [Whip-climbing Farseer Rock](#whip-climbing-farseer-rock)
- [A scimitar fight](#a-scimitar-fight)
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

Video: [riding-the-singer.mp4](riding-the-singer.mp4), 9 s, landscape 874x402, 1918 KB.

- **What:** Nine seconds on the Singer's head: the great worm ploughs through the Erg past ruins and fossil ribs, its plated spines filling the foreground, steered with the stick; the worm's Dive and Surge buttons, 'Hold Jump to leap off' and a callout 'Singer breaking the surface'.
- **Where:** The Great Erg from (-150, 60); main quest Ride the Undertow. The Singer is called and hooked by script, then steered with the stick.
- **Why:** The game's signature ride (src/mounts/singer.ts).

## A camel at the gallop

[![A camel at the gallop](camel-gallop.jpg)](camel-gallop.mp4)

Video: [camel-gallop.mp4](camel-gallop.mp4), 8 s, portrait 402x874, 1255 KB.

- **What:** Patience, the hero's camel, from a walk up to speed across the open sand along the foot of a great dune, past a camp and wild camels, the 'Now entering The Great Erg' card coming up; the thumb controls are the mount's.
- **Where:** West of Lastwater from (-78, 12).
- **Why:** The camel's gaits and the dash to gallop (src/mounts/camels.ts).

## Sliding the Razor's slip face

[![Sliding the Razor's slip face](dune-slide.jpg)](dune-slide.mp4)

Video: [dune-slide.mp4](dune-slide.mp4), 7 s, portrait 402x874, 1476 KB.

- **What:** The hero sliding down the Razor's slip face in a spray of sand, kites flying overhead and the Glass Flats and lilac peaks beyond, then running on into the shadow of the next dune.
- **Where:** The Razor's slip face from (-164, 135), slide held.
- **Why:** 'Every big dune face is a slide' (ZONE-DESCRIPTION.md).

## Whip-climbing Farseer Rock

[![Whip-climbing Farseer Rock](whip-grapple.jpg)](whip-grapple.mp4)

Video: [whip-grapple.mp4](whip-grapple.mp4), 7 s, portrait 402x874, 1016 KB.

- **What:** The whip cracked at a lip of Farseer Rock ('The lash catches'), the hero pulled up the banded face past the timber scaffold and onto a watch-post platform, the Erg far below.
- **Where:** Farseer Rock (56, -66), from its foot.
- **Why:** Whip climbs: rim grapple points pull you up a cliff (src/combat/grapplePoints.ts; CLIMBS in src/world/climbs.ts).

## A scimitar fight

[![A scimitar fight](scimitar-fight.jpg)](scimitar-fight.mp4)

Video: [scimitar-fight.mp4](scimitar-fight.mp4), 8 s, portrait 402x874, 978 KB.

- **What:** A scimitar fight with three Dust Jackals on the open Erg: the combo and a blade skill, damage numbers, the target frame calling each jackal's 'Leap' and 'Weak point open', callouts for where the next bite comes from, a red edge as a hit lands.
- **Where:** Open erg (-130, 60), jackals spawned; the hero kept alive.
- **Why:** Melee is third person with combos and skills on cooldowns (src/rpg/moves.ts; src/combat/combat.ts).

## Rifle shots in first person

[![Rifle shots in first person](rifle.jpg)](rifle.mp4)

Video: [rifle.mp4](rifle.mp4), 7 s, portrait 402x874, 281 KB.

- **What:** Weak: the raiders stay out of the frame. First-person rifle in the Red Road's canyon: two shots, the recoil, a sand puff, the round counter dropping to 0 and 'Reloading'.
- **Where:** The Red Road (120, -8).
- **Why:** Ranged weapons go first person (README.md, Camera; setStance in src/combat/combat.ts).

## The Cantor fight

[![The Cantor fight](the-cantor.jpg)](the-cantor.mp4)

Video: [the-cantor.mp4](the-cantor.mp4), 9 s, portrait 402x874, 1333 KB.

- **What:** The Cantor fight: the Cantor raising his baton in his chamber of carved singing figures, the hero closing on him past a glowing glass pillar, a callout 'The Cantor raises the baton, behind', a cyan ring of his attack on the floor; the boss bar moves through Overture, Hymn ring and Choir open.
- **Where:** The Cantor's Chamber (66, -86, 172), the Undercroft; main quest The Undercroft.
- **Why:** The dungeon's boss (src/boss/cantor.ts).

## Uzur-Tor walks

[![Uzur-Tor walks](uzur-tor.jpg)](uzur-tor.mp4)

Video: [uzur-tor.mp4](uzur-tor.mp4), 8 s, portrait 402x874, 758 KB.

- **What:** Weak: the hero is a speck at the bottom edge. Uzur-Tor's legs striding over the hero under the boss sky: columns of red rock veined with lava, blue crystal cores in its knees, the boss bar with its core diamonds and 'Legs 0/4', a 'Hold to plant the Caller' prompt.
- **Where:** The open sand south-west of the Sleeper's ground; main quest The Long Signal, step 'Break its stride'.
- **Why:** The final boss walks (src/boss/uzurTor.ts).

## A sandstorm rolls over Lastwater

[![A sandstorm rolls over Lastwater](sandstorm-rolls-in.jpg)](sandstorm-rolls-in.mp4)

Video: [sandstorm-rolls-in.mp4](sandstorm-rolls-in.mp4), 9 s, landscape 874x402, 847 KB.

- **What:** A sandstorm rolling over Lastwater: the Well-Pool's stalls, palms and bunting by Dalia Fenn's stall go from clear golden light to a brown haze in nine seconds.
- **Where:** Lastwater plaza (-4, 38); the storm's strength raised frame by frame.
- **Why:** The sandstorm is the zone's weather (Weather.set in src/worldlogic/weather.ts).

## A caravan on the road

[![A caravan on the road](caravan.jpg)](caravan.mp4)

Video: [caravan.mp4](caravan.mp4), 8 s, portrait 402x874, 555 KB.

- **What:** A caravan of pack camels under red and blue saddle blankets walking past in file on the open sand, kites flying over the dunes behind.
- **Where:** Beside the first caravan's route near Lastwater (CARAVAN_DEFS in src/mounts/caravans.ts).
- **Why:** Caravans travel the roads on loops (src/mounts/caravans.ts).

## A walk through Lastwater

[![A walk through Lastwater](lastwater-walk.jpg)](lastwater-walk.mp4)

Video: [lastwater-walk.mp4](lastwater-walk.mp4), 8 s, portrait 402x874, 1988 KB.

- **What:** A walk in through Lastwater: past the stalls under the bunting, across the plaza's tiled rings under the shade sails, past Tamsin Rahe and the signposts, to a house with a blue awning.
- **Where:** Lastwater from (-3, 46), north into the town.
- **Why:** The hub is a lived-in town (src/world/dressing/town.ts).

## Talking to Tamsin Rahe

[![Talking to Tamsin Rahe](talking.jpg)](talking.mp4)

Video: [talking.mp4](talking.mp4), 8 s, portrait 402x874, 141 KB.

- **What:** A conversation with Tamsin Rahe, Warden of Lastwater, at her door: two of her lines typed out in the parchment panel and advanced with Continue, the hero's shoulder in the foreground.
- **Where:** Lastwater plaza (-4, 4); main quest Lastwater. A lens over the hero's shoulder from (-8, 8.5).
- **Why:** Short lines in the lower third, the speaker in view (src/quests/dialogue.ts; src/game.ts).

## The seven moods

[![The seven moods](seven-moods.jpg)](seven-moods.mp4)

Video: [seven-moods.mp4](seven-moods.mp4), 9 s, landscape 874x402, 443 KB.

- **What:** The same view from the Razor through the moods in order: dawn, noon, golden, dusk, night, the sandstorm and the boss dusk, about a second each.
- **Where:** The Razor (-168, 134), the Great Erg.
- **Why:** The sky runs on a 36-minute day of dawn, noon, golden, dusk and night; the sandstorm is weather on top of it and the boss dusk is held while the mountain walks (SKY and Weather.apply in src/worldlogic/weather.ts; MOODS in src/render/atmosphere.ts). The clip steps through them by hand.

## Into the Undercroft

[![Into the Undercroft](undercroft.jpg)](undercroft.mp4)

Video: [undercroft.mp4](undercroft.mp4), 8 s, portrait 402x874, 1129 KB.

- **What:** Walking through the Hall of Wardens: out of a beam of light past a glowing glass shard on its plinth, under a round skylight, to a barred alcove and a brazier on the brick wall.
- **Where:** The Undercroft (52, -38, 106), walking north-east; main quest The Undercroft.
- **Why:** The mini dungeon under the Sink (src/dungeon/layout.ts).

## Captain Rusk rides in

[![Captain Rusk rides in](captain-rusk.jpg)](captain-rusk.mp4)

Video: [captain-rusk.mp4](captain-rusk.mp4), 8 s, portrait 402x874, 564 KB.

- **What:** Captain Rusk on his armoured camel under the Red Gate's banners, the hero closing in and striking: a 245 hit, a blade skill's blue burst, the captain's bar dropping.
- **Where:** The Red Gate (190, -2); main quest The Hollow Banner.
- **Why:** The Banner's leader, a mounted elite (ELITES in src/world/cast.ts).

## A kite migration

[![A kite migration](kite-migration.jpg)](kite-migration.mp4)

Video: [kite-migration.mp4](kite-migration.mp4), 8 s, portrait 402x874, 467 KB.

- **What:** A kite migration: Carrion Kites and the Stormwing wheeling over the Wormgrave's bones, a dive's red mark on the sand, callouts 'Wings folding for a dive', then the hero drawing the bow in first person against the flock.
- **Where:** The Wormgrave west of the Skull (-200, -168), looking south to the kites' clearing.
- **Why:** Happenings are dynamic events near the player (kite_migration in src/quests/content/happenings.ts).
