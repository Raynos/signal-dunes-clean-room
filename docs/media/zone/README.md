# The zone, part by part

Every part of the map, in the golden afternoon mood unless the title says otherwise. The game has no clock: its sky is one of seven moods the main quest picks (dawn, noon, golden, dusk, night, the sandstorm and the boss dusk), so the moods stand in for hours here. The HUD is on, as a player sees it.

Re-shoot: `node tools/media/shoot.mjs zone/` (see `../README.md`). Captions live in `tools/media/shots.js`; regenerate this file with `node tools/media/readme.mjs`.

## Contents

- [The Broken Caravan](#the-broken-caravan)
- [First Sight: the Sleeper on the skyline](#first-sight-the-sleeper-on-the-skyline)
- [Lastwater from the Salt Road gate](#lastwater-from-the-salt-road-gate)
- [Lastwater from above](#lastwater-from-above)
- [The plaza under the shade sails](#the-plaza-under-the-shade-sails)
- [The Well-Pool](#the-well-pool)
- [Old Nettle's whip workshop](#old-nettles-whip-workshop)
- [Brask's forge, Arms & Edge](#brasks-forge-arms--edge)
- [Hask's camel pen](#hasks-camel-pen)
- [The watch-post on Lastwater Rock](#the-watch-post-on-lastwater-rock)
- [The Razor's Edge](#the-razors-edge)
- [Threadneedle Arch](#threadneedle-arch)
- [The Dry Sister, a hidden oasis](#the-dry-sister-a-hidden-oasis)
- [Singer's Cradle](#singers-cradle)
- [The Erg Spire, half drowned](#the-erg-spire-half-drowned)
- [The Skull](#the-skull)
- [The Rib Walk](#the-rib-walk)
- [The Marrow Spire](#the-marrow-spire)
- [Kite-Mother's Roost](#kite-mothers-roost)
- [The Hull](#the-hull)
- [The Fulgur Wood](#the-fulgur-wood)
- [The Mirror](#the-mirror)
- [Saltcutter Camp](#saltcutter-camp)
- [The Glass Spire](#the-glass-spire)
- [The Red Gate](#the-red-gate)
- [The Narrows, a slot canyon](#the-narrows-a-slot-canyon)
- [Kestrel Hold](#kestrel-hold)
- [The Hidden Pool on the mesa](#the-hidden-pool-on-the-mesa)
- [The Pulpit and the High Spire](#the-pulpit-and-the-high-spire)
- [Farseer Rock](#farseer-rock)
- [From the top of Farseer Rock](#from-the-top-of-farseer-rock)
- [The Sink opens](#the-sink-opens)
- [The Listeners](#the-listeners)
- [The Sleeper, the mountain on every map](#the-sleeper-the-mountain-on-every-map)
- [The Pilgrim Road gate, north](#the-pilgrim-road-gate-north)
- [The Bone Road gate, west](#the-bone-road-gate-west)
- [The Red Road gate, east](#the-red-road-gate-east)
- [The Salt Road gate, south](#the-salt-road-gate-south)
- [Lastwater at night (the Vigil mood)](#lastwater-at-night-the-vigil-mood)
- [The Great Erg at dusk](#the-great-erg-at-dusk)
- [The Great Erg at noon](#the-great-erg-at-noon)
- [The Great Erg at dawn](#the-great-erg-at-dawn)
- [The Great Erg in the golden afternoon](#the-great-erg-in-the-golden-afternoon)
- [The Great Erg at night](#the-great-erg-at-night)
- [The Great Erg in a sandstorm](#the-great-erg-in-a-sandstorm)
- [Lightning on the Glass Flats](#lightning-on-the-glass-flats)
- [The Wormgrave at night](#the-wormgrave-at-night)
- [Lastwater under the boss dusk](#lastwater-under-the-boss-dusk)
- [The Undercroft: Hall of Wardens](#the-undercroft-hall-of-wardens)
- [The Undercroft: the Echoing Stair](#the-undercroft-the-echoing-stair)
- [The Undercroft: the Choir Loft](#the-undercroft-the-choir-loft)
- [The Undercroft: the Cantor's Chamber](#the-undercroft-the-cantors-chamber)

## The Broken Caravan

![The Broken Caravan](broken-caravan.jpg)

- **What:** The hero at the Broken Caravan at dawn: tents, a smashed wagon and its spilled cargo, Imra Voss's caravan by the road, and the Sleeper's peaks on the skyline far to the north.
- **Where:** The Broken Caravan (9, 212) on the Salt Road, where a new game starts; main quest Dead Air, step Imra Voss.
- **Why:** The game opens on the road a caravan never finished, with the final boss already in view: 'The final boss is in view from the first step' (ZONE-DESCRIPTION.md, Main quest; POI broken_caravan in src/world/zone.ts).

## First Sight: the Sleeper on the skyline

![First Sight: the Sleeper on the skyline](first-sight.jpg)

- **What:** First Sight at dawn: the Salt Road crests a saddle and the whole zone opens up, the Sleeper's peaked mass filling the skyline ahead with the mesas of Redwall in front of it.
- **Where:** First Sight (15, 186), the saddle on the Salt Road; main quest Dead Air, step First Sight.
- **Why:** The first vista is the boss: 'something on the skyline that every player takes for a mountain, and isn't' (ZONE-DESCRIPTION.md, Main quest). The step banners 'On the skyline, the mountain the old maps call the Sleeper' (src/quests/content/mainQuest.ts).

## Lastwater from the Salt Road gate

![Lastwater from the Salt Road gate](lastwater-south-gate.jpg)

- **What:** Lastwater from outside its south gate: a mudbrick gate tower, the town's banners and market awnings through the gap, and red rock behind.
- **Where:** The Salt Road at Lastwater's south gate (-3, 70).
- **Why:** Lastwater is the hub where all four roads meet, a walled caravan town round the last well (BIOMES.oasis in src/world/zone.ts; the wall and gates in src/world/dressing/town.ts).

## Lastwater from above

![Lastwater from above](lastwater-from-above.jpg)

- **What:** Lastwater from above: the Well-Pool ringed with palms, striped shade sails over the plaza, flat-roofed mudbrick houses and the town wall, with Lastwater Rock and its watch-post standing over the town.
- **Where:** A lens about 80 m over the south-east of Lastwater (-8, 14).
- **Why:** The hub is laid out round the water: buildings inside r 33, a caravan ring road, the wall at r 46 with a gate for each road (layout notes at the top of src/world/dressing/town.ts).

## The plaza under the shade sails

![The plaza under the shade sails](lastwater-plaza.jpg)

- **What:** The plaza under its shade sails: striped canopies on masts, market stalls and bunting, mudbrick houses, the hero in the street.
- **Where:** Lastwater's plaza (2, 14), looking west from the east side.
- **Why:** The plaza is the town's meeting place, with the bounty board and the well-head under the sails (src/world/dressing/town.ts, 'the plaza: shade sails, bounty board, well-head').

## The Well-Pool

![The Well-Pool](well-pool.jpg)

- **What:** The Well-Pool: clear blue water under date palms, Dalia Fenn the waterseller's stall on the bank, the mesa beyond.
- **Where:** The Well-Pool (-22, 20) on the west side of Lastwater.
- **Why:** 'Oases' are part of the look (ZONE-DESCRIPTION.md, Look); this is the last well the town is named for (POI lastwater_pool in src/world/zone.ts).

## Old Nettle's whip workshop

![Old Nettle's whip workshop](whip-maker.jpg)

- **What:** Old Nettle's whip workshop: the open-fronted shop with its striped awning and racks, Nettle at her counter, the hero in front.
- **Where:** Old Nettle's workshop (-24, 2), west Lastwater; she sells and upgrades whips.
- **Why:** The brief asks for 'a whip-maker and a weapon shop' (ZONE-DESCRIPTION.md, In the zone; NPC nettle, role whipmaker, in src/world/cast.ts).

## Brask's forge, Arms & Edge

![Brask's forge, Arms & Edge](weapon-shop.jpg)

- **What:** Brask Irontongue's forge, Arms & Edge: a weapon rack in front, the awning over his counter and the forge behind, Brask under the sign.
- **Where:** Brask's forge (8, 22), east Lastwater.
- **Why:** The weapon shop from the brief (ZONE-DESCRIPTION.md, In the zone): scimitars, spears, daggers, maul, bows, rifles and repeaters are sold here (NPC brask in src/world/cast.ts; stock in src/rpg/shops.ts).

## Hask's camel pen

![Hask's camel pen](camel-pen.jpg)

- **What:** Hask's camel pen: saddled camels behind a rail fence, troughs and packs, the 'Talk to Hask' prompt as the hero comes close.
- **Where:** Hask's pen (19 to 30, -3 to 10), east Lastwater; main quest The First Voice, step A Camel from Hask.
- **Why:** 'Rideable camels' (ZONE-DESCRIPTION.md, In the zone): the first camel comes from Hask, the drover (NPC hask in src/world/cast.ts; the pen in src/world/dressing/town.ts).

## The watch-post on Lastwater Rock

![The watch-post on Lastwater Rock](lastwater-rock.jpg)

- **What:** The hero on the rim of Lastwater Rock with the town spread out below: the shade sails, the market, the wall and the caravan ring road.
- **Where:** Lastwater Rock (-36, -14), 14 m up; the main quest sends you up with the whip in Lastwater, step Lastwater Rock.
- **Why:** The town's lookout is the first whip climb and a vista (MASSIFS lastwater_rock in src/world/zone.ts; 'the watch-post on top' in src/world/dressing/town.ts).

## The Razor's Edge

![The Razor's Edge](razor-crest.jpg)

- **What:** The hero on the crest of the Razor, the tallest dune in the zone, with Threadneedle Arch below on the slip face and the red mesas of Redwall far to the east.
- **Where:** The Razor's Edge (-168, 134), about 49 m up; main quest The First Voice, step The Razor.
- **Why:** 'Dunes the size of mountains' and 'every big dune face is a slide' (ZONE-DESCRIPTION.md): the Razor's slip face is the first surf, threading the arch at the bottom (RIDGES razor and ARCHES threadneedle in src/world/zone.ts).

## Threadneedle Arch

![Threadneedle Arch](threadneedle.jpg)

- **What:** Threadneedle Arch: a stone eye standing in the dune sea, the hero below it looking up through the hole.
- **Where:** Threadneedle Arch (-112, 110), at the foot of the Razor.
- **Why:** 'Riders dare each other through it': the arch sits at the bottom of the Razor's slip face so a slide can thread it (ARCHES threadneedle in src/world/zone.ts).

## The Dry Sister, a hidden oasis

![The Dry Sister, a hidden oasis](dry-sister.jpg)

- **What:** The Dry Sister: a small oasis between the dunes, a stone well and a leaning date palm, the dune behind it.
- **Where:** The Dry Sister (-84, 62), between the dunes of the Great Erg.
- **Why:** A secret oasis rewards leaving the road: 'Secrets, vistas, caches and collectibles all over' (ZONE-DESCRIPTION.md; POI dry_sister in src/world/zone.ts).

## Singer's Cradle

![Singer's Cradle](singers-cradle.jpg)

- **What:** Singer's Cradle: a bowl of fine sand ringed with broken stones, a ruined gate on its rim, the sun low behind.
- **Where:** Singer's Cradle (-196, 30) in the west of the Great Erg; main quest Ride the Undertow, step Singer's Cradle.
- **Why:** 'A bowl of fine sand that hums. The great Singer surfaces here': the place you plant the Caller and hook the thing that lives in the sand (POI singers_cradle in src/world/zone.ts; main_05_undertow in src/quests/content/mainQuest.ts).

## The Erg Spire, half drowned

![The Erg Spire, half drowned](erg-spire.jpg)

- **What:** The Erg Spire: a banded signal needle with floating resonator rings and prayer flags, rising out of the dunes.
- **Where:** The Erg Spire (-176, 196); main quest The First Voice, step The Erg Spire.
- **Why:** The four signal spires are the main quest's spine, one per biome; this is the First Voice, 'half drowned in the dune sea' (POIs spire_* in src/world/zone.ts; spire() in src/world/dressing/sites.ts).

## The Skull

![The Skull](the-skull.jpg)

- **What:** The Skull: four great curved jaw blades of a dead Singer arch out of the ash-dark sand, the sun low behind them.
- **Where:** The Skull (-182, -172), the Wormgrave.
- **Why:** The Wormgrave is 'where the great Singers came to die', and the Skull is 'the head of the oldest Singer. You can walk in through the jaw' (BIOMES wormgrave and POI the_skull in src/world/zone.ts).

## The Rib Walk

![The Rib Walk](rib-walk.jpg)

- **What:** The Rib Walk: a long avenue of giant ribs over the sand, a carrion kite in the sky, the hero walking between them.
- **Where:** The Rib Walk (-150, -150), the Wormgrave; main quest What the Bones Know, step Barbs on the Rib Walk.
- **Why:** Bones taller than towers make the scale of the Singer readable before you ride one (BIOMES wormgrave in src/world/zone.ts; rib() in src/world/dressing/setpieces.ts).

## The Marrow Spire

![The Marrow Spire](marrow-spire.jpg)

- **What:** The Marrow Spire, the second signal needle, beyond a fan of ribs on the slope, the hero climbing toward it.
- **Where:** The Marrow Spire (-128, -118), the Wormgrave; main quest What the Bones Know, step The Marrow Spire.
- **Why:** The Second Voice is 'grown through by a dead Singer's ribs' (POI spire_wormgrave in src/world/zone.ts).

## Kite-Mother's Roost

![Kite-Mother's Roost](kite-roost.jpg)

- **What:** Kite-Mother's Roost: a tall layered butte with a whip-climb route of ropes and platforms up its face, the hero at the foot.
- **Where:** Kite-Mother's Roost (-92, -198), the Wormgrave; main quest What the Bones Know, step Kite-Mother's Roost.
- **Why:** 'Whips also move you: crack one at a rock lip to pull yourself up' (ZONE-DESCRIPTION.md, Weapons); the roost is one of five whip climbs (CLIMBS roost in src/world/climbs.ts).

## The Hull

![The Hull](the-hull.jpg)

- **What:** The Hull: giant ribs shored up into a shelter with a hide roof, the Wormgrave's dunes and a butte behind.
- **Where:** The Hull (-52, -112), the Wormgrave's east edge.
- **Why:** A ruin to find off the road: 'A sand-ship from before the roads' that became a shelter (POI the_hull in src/world/zone.ts; 'a ribcage shored up into a shelter' in src/world/dressing/setpieces.ts).

## The Fulgur Wood

![The Fulgur Wood](fulgur-wood.jpg)

- **What:** The Fulgur Wood: a forest of pale green lightning-glass trees growing out of the white salt pan.
- **Where:** The Fulgur Wood (118, 188), the Glass Flats.
- **Why:** 'Lightning grows glass trees here': the Glass Flats' own life and look (BIOMES glass and POI fulgur_forest in src/world/zone.ts).

## The Mirror

![The Mirror](the-mirror.jpg)

- **What:** The Mirror at noon: a dead-flat white salt pan with glass shards standing in it and the Glass Spire on the horizon.
- **Where:** The Mirror (150, 132), the Glass Flats, in the noon mood.
- **Why:** 'Dead flat, dead white': the emptiest place in the zone, set against the busiest (POI mirror_heart in src/world/zone.ts).

## Saltcutter Camp

![Saltcutter Camp](saltcutter-camp.jpg)

- **What:** Saltcutter Camp: an orange tent and salt-cutting gear on the white pan, the Glass Spire beyond.
- **Where:** Saltcutter Camp (104, 128), the Glass Flats; Jun Marrow, the foreman, gives the chapter's quests here.
- **Why:** The Glass Flats' only camp, where main quest The Third Voice starts (NPC jun in src/world/cast.ts; main_06_third_voice in src/quests/content/mainQuest.ts).

## The Glass Spire

![The Glass Spire](glass-spire.jpg)

- **What:** The Glass Spire up close: the needle, its floating rings and flags, conductors standing round its base.
- **Where:** The Glass Spire (176, 172), the Glass Flats; main quest The Third Voice, step The Conductors.
- **Why:** The Third Voice is lit by lightning: 'The lightning comes to it like a pilgrim' (POI spire_glass in src/world/zone.ts).

## The Red Gate

![The Red Gate](red-gate.jpg)

- **What:** Weak: the hero is cut off at the bottom of the frame. The Red Gate: a natural stone arch spanning the canyon high overhead, Hollow Banner pennants strung across it, red walls on both sides.
- **Where:** The Red Gate (190, -2) on the Red Road through Redwall; main quest The Hollow Banner.
- **Why:** 'The road passes under a natural arch the size of a cathedral' (POI red_gate and ARCHES red_gate in src/world/zone.ts).

## The Narrows, a slot canyon

![The Narrows, a slot canyon](the-narrows.jpg)

- **What:** The Narrows: a slot canyon of banded red rock barely wider than the hero, a quest beam of light rising beyond.
- **Where:** The Narrows (172, 34), Redwall.
- **Why:** 'A slot canyon barely two camels wide' between the Narrows mesas (POI the_narrows and MASSIFS mesa_narrows_w in src/world/zone.ts).

## Kestrel Hold

![Kestrel Hold](kestrel-hold.jpg)

- **What:** Kestrel Hold's mesa face from below: banded red cliffs with a whip-climb route of ropes and timber platforms.
- **Where:** Kestrel Hold (208, 46), Redwall, seen from the south.
- **Why:** 'The Hollow Banner stronghold, cut into the mesa', reached by a whip climb (POI kestrel_hold in src/world/zone.ts; CLIMBS kestrel in src/world/climbs.ts).

## The Hidden Pool on the mesa

![The Hidden Pool on the mesa](hidden-pool.jpg)

- **What:** The Hidden Pool: a small blue pool with palms and a campfire on a mesa top, the hero at the water.
- **Where:** The Hidden Pool (212, -54), on top of the north mesa, about 45 m up; a whip climb from the Red Road.
- **Why:** A secret oasis on a mesa: 'Nobody will say who planted the palms' (POI mirror_pool in src/world/zone.ts; CLIMBS pool in src/world/climbs.ts).

## The Pulpit and the High Spire

![The Pulpit and the High Spire](the-pulpit.jpg)

- **What:** The High Spire on the Pulpit, close below: the banded needle, its rings and flags, the hero at its foot on the mesa top.
- **Where:** The Pulpit (142, -52), 58 m up the mesa; main quest The Hollow Banner, step Up the Pulpit.
- **Why:** The Fourth Voice stands 'on the mesa the raiders call the Pulpit' (POI spire_redwall in src/world/zone.ts).

## Farseer Rock

![Farseer Rock](farseer-rock.jpg)

- **What:** Farseer Rock: a lone banded pinnacle with timber watch-posts and ropes up its face, the hero at its foot.
- **Where:** Farseer Rock (56, -66), in the middle of the zone.
- **Why:** 'A lone pinnacle with a watch-post on top. Whip-climb it' (POI farseer in src/world/zone.ts; CLIMBS farseer in src/world/climbs.ts).

## From the top of Farseer Rock

![From the top of Farseer Rock](farseer-top.jpg)

- **What:** The top of Farseer Rock: a signpost and cairn with a blue pennant, and filling the view beyond, the dark flank of the Sleeper.
- **Where:** The top of Farseer Rock (56, -66), about 44 m up.
- **Why:** The vista puts the hero face to face with the mountain that is the final boss (MASSIFS farseer and SLEEPER in src/world/zone.ts).

## The Sink opens

![The Sink opens](the-sink.jpg)

- **What:** Weak: the Sink from above, a pit of draining sand ringed with broken pillars; sand blows across the lens and the hero is small at its edge.
- **Where:** The Sink (64, 96); it opens in main quest The Undercroft, step The Ground Gives.
- **Why:** 'A pit where the sand drains away into the dark': the way down into the mini dungeon (POI the_sink and DUNGEON in src/world/zone.ts).

## The Listeners

![The Listeners](the-listeners.jpg)

- **What:** The Listeners: a ring of tall standing stones hung with green caps, all leaning toward the mountain, the Sleeper's slope behind.
- **Where:** The Listeners (62, -148), at the foot of the Sleeper.
- **Why:** 'A ring of standing stones, all leaning toward the mountain': the first hint that the mountain is not a mountain (POI listeners in src/world/zone.ts).

## The Sleeper, the mountain on every map

![The Sleeper, the mountain on every map](the-sleeper.jpg)

- **What:** The Sleeper from Lastwater Rock: a vast peaked massif in the north-east, layered like the mesas but bigger than all of them.
- **Where:** From Lastwater Rock (-34, -15), looking north-east to the Sleeper (138, -178).
- **Why:** The final boss sleeps as the zone's tallest landmark, 168 m at the peak, inside the 500 m cube (SLEEPER in src/world/zone.ts; ZONE-DESCRIPTION.md, Main quest).

## The Pilgrim Road gate, north

![The Pilgrim Road gate, north](pilgrim-road-gate.jpg)

- **What:** The Pilgrim Road gate: two stone towers with a lintel hung with pale banners, the road running out north into the dunes.
- **Where:** The Pilgrim Road gate (0, -246), the zone's north edge.
- **Why:** The zone is one square of a bigger world, 'with four road entrances, one at the middle of each edge' (ZONE-DESCRIPTION.md, Shape; ROADS in src/world/zone.ts).

## The Bone Road gate, west

![The Bone Road gate, west](bone-road-gate.jpg)

- **What:** The Bone Road gate: the same twin towers and banners on the west edge, the road leading off into the dunes.
- **Where:** The Bone Road gate (-246, 0), the zone's west edge.
- **Why:** The west road entrance (ZONE-DESCRIPTION.md, Shape; ROADS west in src/world/zone.ts).

## The Red Road gate, east

![The Red Road gate, east](red-road-gate.jpg)

- **What:** The Red Road gate: the twin towers hung with the Hollow Banner's red pennants, a red cliff beside the road.
- **Where:** The Red Road gate (246, 0), the zone's east edge, past Redwall.
- **Why:** The east road entrance (ZONE-DESCRIPTION.md, Shape; ROADS east in src/world/zone.ts).

## The Salt Road gate, south

![The Salt Road gate, south](salt-road-gate.jpg)

- **What:** The Salt Road gate: the twin towers with blue and white banners, the Salt Road leading south out of the zone.
- **Where:** The Salt Road gate (0, 246), the zone's south edge, behind the start.
- **Why:** The south road entrance, where the game's caravan came in (ZONE-DESCRIPTION.md, Shape; ROADS south in src/world/zone.ts).

## Lastwater at night (the Vigil mood)

![Lastwater at night (the Vigil mood)](lastwater-night.jpg)

- **What:** Lastwater by the Well-Pool in the night mood: a deep blue sky full of stars, lamps glowing in the town, palms in silhouette.
- **Where:** The Well-Pool, Lastwater (-6, 32), mood night.
- **Why:** The game has no clock: night is one of seven sky moods, set by the main quest for the Vigil (quest mood 'night' in src/worldlogic/weather.ts; MOODS.night in src/render/atmosphere.ts).

## The Great Erg at dusk

![The Great Erg at dusk](erg-dusk.jpg)

- **What:** The Great Erg from the Razor's crest in the dusk mood: orange sand under a violet sky, the sun almost down.
- **Where:** The Razor (-168, 134); mood dusk (chapter VII).
- **Why:** Dusk comes with The Hollow Banner chapter (CHAPTER_MOOD in src/worldlogic/weather.ts).

## The Great Erg at noon

![The Great Erg at noon](erg-noon.jpg)

- **What:** The Great Erg from the Razor's crest in the noon mood: high sun, pale bleached sand, short shadows and a hazy blue sky.
- **Where:** The Razor (-168, 134); mood noon (chapters II and III).
- **Why:** Noon is the flattest light of the seven moods, used for the early chapters (CHAPTER_MOOD in src/worldlogic/weather.ts).

## The Great Erg at dawn

![The Great Erg at dawn](erg-dawn.jpg)

- **What:** The Great Erg from the Razor's crest in the dawn mood: soft pink-gold light, long blue shadows in the dune hollows.
- **Where:** The Razor (-168, 134), looking south-east; mood dawn (chapter I).
- **Why:** Same lens as the next five stills, one per mood: the main quest moves the sky from dawn (chapter I) through noon and golden to dusk and the boss sky (CHAPTER_MOOD in src/worldlogic/weather.ts; MOODS in src/render/atmosphere.ts).

## The Great Erg in the golden afternoon

![The Great Erg in the golden afternoon](erg-golden.jpg)

- **What:** The Great Erg from the Razor's crest in the golden mood: warm late light, the dune crests rimmed, a figure on the ridge behind.
- **Where:** The Razor (-168, 134); mood golden (chapters IV to VI and VIII, and after the end).
- **Why:** The game's default look: 'late golden afternoon. Sun low in the north-west, long dune shadows' (MOODS.golden in src/render/atmosphere.ts).

## The Great Erg at night

![The Great Erg at night](erg-night.jpg)

- **What:** The Great Erg from the Razor's crest in the night mood: moonlit blue-grey dunes under a starry sky.
- **Where:** The Razor (-168, 134); mood night (the Vigil).
- **Why:** Night is a quest mood, not an hour (src/worldlogic/weather.ts).

## The Great Erg in a sandstorm

![The Great Erg in a sandstorm](erg-sandstorm.jpg)

- **What:** The Great Erg from the Razor's crest in a sandstorm: a brown haze swallows the far dunes and the sun, only the near crest stays sharp.
- **Where:** The Razor (-168, 134), weather storm at full strength.
- **Why:** The sandstorm is the zone's weather: it thickens the fog and wind toward MOODS.storm (Weather.set in src/worldlogic/weather.ts); the Sandstorm Front happening brings it (src/quests/content/happenings.ts).

## Lightning on the Glass Flats

![Lightning on the Glass Flats](glass-lightning.jpg)

- **What:** Weak: the Glass Flats under the lightning weather, the sky tinted pink and hazy behind the Glass Spire; strikes are brief flashes and none is in this frame.
- **Where:** The Glass Flats (140, 150), weather lightning.
- **Why:** 'A white salt pan under a sky that strikes it daily': lightning weather throws strikes every few seconds and grows glass (Weather.update in src/worldlogic/weather.ts; the Glassfall happening in src/quests/content/happenings.ts).

## The Wormgrave at night

![The Wormgrave at night](wormgrave-night.jpg)

- **What:** The Wormgrave at night: the arching ribs in cold blue moonlight, stars overhead, the hero among them.
- **Where:** The Skull (-158, -150), the Wormgrave; mood night.
- **Why:** The bone fields in the night mood (MOODS.night in src/render/atmosphere.ts).

## Lastwater under the boss dusk

![Lastwater under the boss dusk](boss-dusk.jpg)

- **What:** Lastwater Rock under the boss sky: a blood-red dusk, and the Sleeper's peaks torn open as the mountain wakes, the tracker reading 'Watch the Sleeper rise'.
- **Where:** Lastwater Rock (-34, -15); main quest The Mountain Walks, step The Mountain Walks; mood boss.
- **Why:** 'The Sleeper wakes: blood dusk, the sun behind the mountain' (MOODS.boss in src/render/atmosphere.ts), set while the Sleeper is awake (src/worldlogic/weather.ts).

## The Undercroft: Hall of Wardens

![The Undercroft: Hall of Wardens](undercroft-hall.jpg)

- **What:** The Hall of Wardens: a dark stone hall under the dunes, a beam of light falling through, the hero on the tiled floor; the tracker asks for the Vault Wardens.
- **Where:** The Undercroft (64, -38, 104), under the Sink; main quest The Undercroft, step Hall of Wardens.
- **Why:** 'A mini dungeon' that 'sits physically inside the cube and overlaps nothing else' (ZONE-DESCRIPTION.md; DUNGEON in src/world/zone.ts; rooms in src/dungeon/layout.ts).

## The Undercroft: the Echoing Stair

![The Undercroft: the Echoing Stair](undercroft-stair.jpg)

- **What:** The Echoing Stair: a long gallery of stone floor tiles under a coffered ceiling, lit by a single brazier, the hero at the top.
- **Where:** The Undercroft (84, -38, 130); main quest The Undercroft, step The Echoing Stair.
- **Why:** The second room of the Undercroft, where the Echoes and the falling sand trap are (src/dungeon/layout.ts).

## The Undercroft: the Choir Loft

![The Undercroft: the Choir Loft](undercroft-loft.jpg)

- **What:** The Choir Loft: a brick hall with glowing cyan glyphs in the floor, a lamp on the far wall.
- **Where:** The Undercroft (74, -68, 156); main quest The Undercroft, step The Choir Loft.
- **Why:** The third room, the balcony above the Cantor's chamber (src/dungeon/layout.ts).

## The Undercroft: the Cantor's Chamber

![The Undercroft: the Cantor's Chamber](cantors-chamber.jpg)

- **What:** The Cantor's Chamber: a tall hall with blue singing-figure murals and glowing floor glyphs, the Cantor standing ahead in a shaft of light, his boss bar 'The Cantor, Keeper of the Fifth Voice' at the top.
- **Where:** The Undercroft (66, -86, 172); main quest The Undercroft.
- **Why:** The dungeon's boss room, 86 m under the zone (src/dungeon/layout.ts; BOSSES.cantor in src/world/cast.ts; src/boss/cantor.ts).
