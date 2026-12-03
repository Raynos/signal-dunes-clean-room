# Zone review, round 1: Signal Dunes

> Written by: Claude (Opus 5.5 merger lane)

A review of this game as an MMO zone, made 2026-12-01 at commit
`5c25392`. Two reviewers played it separately and scored 56 criteria
out of 10 in six groups (G graphics, W zone and content, M a good and
fun MMO, A animation and detail, U UI and HUD, P polish); a third
merged the two. A `?` means nobody had the evidence to score it. Read
"Top ten gaps" and "Fix-first" for what to do next; `BORROW-R1.md`
beside this file is the build brief that follows from it.

**Evidence paths.** `O/` and `C/` are the Opus reviewer's shots and
logs and the Codex reviewer's captures and logs; they are kept outside
this repo. `CS/` and `Z/` are this repo at the commit above, and `M/`
is its `docs/media/`.

## Score table

| Id  | Score | Opus | Codex | Short                                      |
|-----|------:|-----:|------:|--------------------------------------------|
| G1  |     6 |    6 |     7 | Coherent warm low-poly desert; boxy close  |
| G2  |     5 |    5 |     6 | Town and wreck dressed; outskirts thin     |
| G3  |     6 |    6 |     6 | Seven moods, haze; no AO, black shadows    |
| G4  |     5 |    5 |     7 | Vistas framed; play camera jams into walls |
| G5  |     8 |    8 |     8 | Erg, oasis, bones, glass, red canyon       |
| G6  |     6 |    6 |     6 | Trails, cores, storm; lightning weak       |
| W1  |     6 |    6 |     7 | Wreck hook, First Sight; spawn unsafe      |
| W2  |     8 |    8 |     8 | Six regions, dungeon, 10 chapters          |
| W3  |     8 |    8 |     8 | Written main line; Dry Run order bug       |
| W4  |     8 |    8 |     7 | 15+ types, rares in every band, elites     |
| W5  |     7 |    7 |     8 | Walking mountain; safe at range            |
| W6  |     6 |    6 |     7 | Bounties, holds, hunts; no arena or waves  |
| W7  |     7 |    7 |     8 | Whip climb, race, archery, slide, Singer   |
| W8  |     7 |    7 |     7 | 40 shards, 12 tablets, 8 vistas, caches    |
| W9  |     6 |    7 |     ? | Notices ~35 s median; lulls; weak ebb      |
| W10 |     5 |    5 |     5 | Pins through walls; camel stalls           |
| W11 |     7 |    8 |     7 | Caravan timer and fail; smoke hard to see  |
| W12 |     8 |    8 |     8 | The skyline mountain stands up and walks   |
| M1  |     5 |    5 |     5 | Caravans, barks; no adventurers or chat    |
| M2  |     6 |    6 |     6 | Levels from kills; 3-state con badge       |
| M3  |     8 |    8 |     8 | Lastwater: warden, shops, board, archivist |
| M4  |     6 |    6 |     6 | Quests and shops work; no chat             |
| M5  |     7 |    7 |     7 | Drops, rares, tiered shops to 3375         |
| M6  |     7 |    7 |     7 | Chapter payoff ~5 min; tools and levels    |
| M7  |     5 |    5 |     5 | Telegraphs, dodge; packs of 4-6            |
| M8  |     6 |    6 |     7 | Whip pull, slides; camel slower than run   |
| M9  |     6 |    6 |     6 | Bow draws to 1P; desktop aim is a hold     |
| M10 |     7 |    7 |     8 | 12 music states, 7 beds, 159 SFX           |
| M11 |     6 |    6 |     6 | Moods per chapter, storm; no clock         |
| M12 |     6 |    6 |     7 | Yes, with fairer fights and camera         |
| A1  |     6 |    6 |     6 | Blue-gold robe and cape; mask face         |
| A2  |     5 |    5 |     6 | Grapple, slide; feet float, cape clips     |
| A3  |     6 |    6 |     6 | Trails, hit-stop, flinch; stiff body       |
| A4  |     6 |    6 |     7 | Distinct silhouettes; golems blobby        |
| A5  |     6 |    5 |     6 | Windups, telegraphs; small attacks unread  |
| A6  |     5 |    5 |     6 | One parametric body; hats and colours      |
| A7  |     4 |    4 |     5 | Barks, job poses; Imra faces away          |
| A8  |     6 |    6 |     7 | Saddled camels, gaits; Singer a smear      |
| U1  |     8 |    8 |     7 | Live scene, serif title, Continue stamp    |
| U2  |     0 |    1 |     0 | No loading screen: flat dark brown page    |
| U3  |     4 |    4 |     4 | Permanent HP, 10 buttons, central banners  |
| U4  |     ? |    5 |     ? | Both layouts built; over budget; no phone  |
| U5  |     6 |    6 |     6 | Keyed hotbar, HP orb, log; sparse          |
| U6  |     7 |    7 |     7 | Compass minimap, foes, POIs, region        |
| U7  |     7 |    7 |     6 | Parchment chart, fog, pins, legend, zoom   |
| U8  |     5 |    5 |     6 | Slots and grid; no character sheet         |
| U9  |     7 |    8 |     7 | Clear tracker; main Stop tracking no-op    |
| U10 |     5 |    5 |     5 | Shop is excellent; chat does not exist     |
| U11 |     6 |    7 |     5 | Item hints once; combat never taught       |
| P1  |     6 |    6 |     6 | Few stand-ins: blocks, black-slab windows  |
| P2  |     6 |    6 |     6 | One style; thin Glass and Wormgrave        |
| P3  |     5 |    5 |     5 | Navy patches; camera inside geometry       |
| P4  |     5 |    5 |     5 | Camel throws; cape and camera clip         |
| P5  |     6 |    7 |     6 | No JS errors; six small bugs               |
| P6  |     ? |    ? |     ? | 60 fps headless; no phone                  |
| P7  |     5 |    5 |     ? | Boss, epilogue, death seen; runs boosted   |

## Criteria in full

### G: Graphics

**G1 Look and feel: 6.**
Strength: One coherent look, a warm, sun-bleached low-poly desert of
strata-banded massifs and rippled dunes, with a blue-and-gold heroine
and striped caravans that read against the sand. The title (a live
camp in front of Lastwater and the Sleeper) and Lastwater between the
slip faces are real first-frame moments, and nothing reads as
AI-concept slop.
Weakness: It stops short of a nailed style: town buildings are plain
extruded boxes with black-slab windows, golems and wardens are
untextured faceted blobs, props have thin angular silhouettes and walls
uniformly smooth faces. At the street-level camera it reads as a
well-lit prototype that the title vista out-promises.
Evidence: `O/01-title-portrait.png`, `O/10-lastwater-arrive.png`,
`O/55-erg-clatter-approach.png`, `C/title-portrait.png`,
`C/lastwater-plaza.png`, `M/golden/lastwater-aerial.jpg`,
`M/zone/first-sight.jpg`.

**G2 Detail of the zone: 5.**
Strength: Lastwater is dressed with bunting, striped awnings, lantern
strings, pottery, carts, palms and a pool; the wreck has tipped carts,
scattered cargo and bones; the Wormgrave has giant rib arches and
banner poles; tracks, grains and ridges give bare dunes detail at foot
level.
Weakness: Away from the town it thins: the Glass Flats are a near-empty
cracked plain, the Marrow Spire base is plain brown boxes, building
walls have no trim or doors and their openings are flat black cuts,
cliff bands repeat visibly, and remote roads and basin floors are bare
between landmarks.
Evidence: `O/25b-bounty-choices.png`, `O/51-bonepicker-fight.png`,
`O/52-bonepicker-fight2.png`, `O/64-golem.png`, `C/wreck.png`,
`C/lastwater-plaza.png`, `C/nettle-obstruction.png`,
`M/features/tracks.jpg`, `M/zone/the-narrows.jpg`.

**G3 Light and image: 6.**
Strength: Soft sun shadows, long dawn gradients and haze that sells
scale across the Salt Road, bloom on the cores, seven sky moods from
dawn to boss dusk, a sandstorm that reads, night cooling the Erg to
silver, and lanterns and blue-green light marking the Undercroft. The
boss wake in dusk haze is properly moody.
Weakness: There is no AO, so props float a little on the sand; some
ground reads flat black or navy in shadow (Wormgrave); at noon near and
far rock flatten into the same warm values and shadow edges and sand
glints are harsh; the night town and dungeon recesses lose form at the
gameplay camera.
Evidence: `O/75-it-walks-1.png`, `O/53-wormgrave-orbit2.png`,
`C/replay-view.png`, `C/zone-contact.jpg`,
`M/zone/lastwater-night.jpg`, `M/zone/erg-sandstorm.jpg`,
`M/zone/cantors-chamber.jpg`.

**G4 Composition: 5.**
Strength: The designed views are framed: the Salt Road brings in the
wreck, town and skyline in depth; First Sight, the whip-earned watch
post on Lastwater Rock, the Red Gate and the Wormgrave ribs frame
passages you can follow; the Sleeper stands on every skyline.
Weakness: The gameplay camera has no occluder fade and poor collision
(scored here by the pilot anchors): it jams into walls, awnings, carts,
golems and the boss, with half the frame a wall at Old Nettle's, a
Glassling filling the frame mid-fight and the finale shot from inside
the boss mesh. The saddle banner can fire facing a side wall, and the
Narrows can be all bare cliff and an objective beam.
Evidence: `O/09b-approach.png`, `O/12-nettle.png`,
`O/63-glass-fight.png`, `O/84-boss-end.png`, `C/first-sight.png`,
`C/rock-view.png`, `C/skitter-fight-2.png`,
`M/features/market-life.jpg`, `M/zone/red-gate.jpg`,
`M/zone/the-narrows.jpg`.

**G5 Biomes look distinct: 8.**
Strength: Each region reads in one glance by shape, colour and light:
gold Erg dunes, the turquoise pool and palm ring of Lastwater, pale
bone arches over violet-shadowed Wormgrave sand, the white Glass Flats,
the rust-red slot canyons of Redwall and the dark tiled Undercroft in
orange and blue-green light.
Weakness: The Glass Flats differ more by colour than by shape, two
biomes share one rock massif kit, and the Open Sand ring round
Lastwater blends into the Salt Road and the Erg slopes at ground level,
so some edges need a landmark or the map.
Evidence: `O/50-wormgrave-approach.png`, `O/62-glass-flats.png`,
`O/66-rusk-fight.png`, `O/70-undercroft-hall.png`,
`O/13-map-portrait.png`, `C/salt-road.png`, `C/zone-contact.jpg`,
`M/zone/fulgur-wood.jpg`.

**G6 Effects: 6.**
Strength: Swing trails and a blade flash, hit rings with a recoil beat,
debris chips, damage and heal numbers, dust peeling off the hero and
tracks in the sand, glowing boss cores, a cyan signal beam per lit
spire, a sandstorm wall, the Cantor's luminous rings and Singer
breaches.
Weakness: Effects are simple flat-shaded shapes; lightning over the
Glass Flats and the Glassfall barely read (the media README admits
it), the Singer breach is a dark smear up close, the well's water is a
thin bright sheet at the shore, and dust plus combat text crowd the
small portrait target.
Evidence: `O/56-old-clatter.png`, `O/77-boss-1.png`,
`O/91-singer-breach.png`, `C/skitter-fight-2.png`,
`M/features/spire-lit.jpg`, `M/features/glassfall.jpg`,
`M/zone/glass-lightning.jpg`, `M/README.md`.

### W: Good zone, good content, good world

**W1 First five minutes: 6.**
Strength: A strong hook: a wrecked caravan under attack, a caravan
master who lived, a waterskin, then First Sight with the Sleeper on the
skyline, and a gold pin, tracker and waypoint to Lastwater from frame
one. Inside five minutes codex reached Lastwater, earned the lash,
climbed the watch post and shot the paper kites.
Weakness: Skitterers reach and hit the spawn before any control is
taught (opus's idle level-1 hero died at about 0:40), and a pack of
four level-3 jackals plus a rare Pale Howler on the main road killed
her again at 2:04. The waypoint to Old Nettle points across the well
into her stall.
Evidence: `O/03-newgame-0s.png`, `O/05-imra-dialog.png`,
`O/07-first-sight.png`, `C/spawn.png`, `C/replay-skitter.png`,
`C/kite-result.png`, `C/nettle-prompt.png`, `C/replay-log.json`, opus
play log 0:40 and 2:04.

**W2 Zone depth: 8.**
Strength: Lastwater, the Great Erg, Wormgrave, the Glass Flats,
Redwall, the Sleeper and the physical Undercroft dungeon, each with
its own enemies and activities; a ten-chapter main line of about 50
steps from level 1 to 15; 40 shards, 12 tablets, 8 vistas and 20
caches; verticality at the watch, the ribs, the spires and the dungeon.
Weakness: The Glass Flats feel more like a fight floor than a place,
several chapter legs send you back across similar sand to the same
person, and the Salt Road and outer rock edges have long quiet runs.
Evidence: `O/33-journal-portrait.png`, `O/45-map-desktop.png`,
`C/run-notes.md`, `C/rock-view.png`, `M/zone/rib-walk.jpg`,
`M/zone/undercroft-stair.jpg`, `Z/src/quests/content/mainQuest.ts`.

**W3 Zone quests: 8.**
Strength: The main quest has real writing (Dead Air from wreck to Imra
to water to saddle, Tamsin who "keeps the count", the Archivist's four
Voices and the worn fifth line), is tied to four spires and the
Sleeper, and pays off at the boss. Side quests (Rubbings, The Dry Run,
The Lost String) and the bounty posters have reasons and rewards.
Weakness: Hask offers The Dry Run with "You rode Patience to the Erg
and back" before you have mounted her (the quest needs only the camel
unlock). Dialogue choices loop back or still advance the main step,
many handoffs walk back to one talk target, and some chores are generic
counts such as any ten Skitterers.
Evidence: `O/28-archivist.png`, `O/25b-bounty-choices.png`,
`O/33-journal-portrait.png`, `C/per-dialog.png`,
`C/rubbings-offer.png`, `C/dry-run-offer.png`, `C/bounty-posters.png`,
`Z/src/quests/content/sideQuests.ts` line 20.

**W4 Zone enemies: 8.**
Strength: Opus fought skitterers, jackals, howlers, bonepickers,
carrion kites, dune rays, glasslings, golems, raiders, marksmen,
lancers and vault wardens and met a rare in every band (Pale Howler,
Gilded Skitterer, Bonepicker Elder, Prism Glassling, Banner Duelist,
Gilt Finback); codex added mounted raiders and Torspawn. Elites gate:
Old Clatter killed a level-6 hero.
Weakness: Rares and some elites are the base body with a tint and a
nameplate, packs come big and reuse crawlers and jackals across band
overlaps, and in portrait a rare can hide in the same nameplate stack
as its neighbours.
Evidence: `O/52-bonepicker-fight2.png`, `O/58-clatter-emerge.png`,
`O/67-rusk-fight2.png`, `O/71-warden-fight.png`, `C/caravan-road.png`,
`C/enemy-contact.jpg`, `C/glass-fight.png`, `C/torspawn-fight.png`,
`C/band-log.json`, `Z/src/enemies/spawnTable.ts`.

**W5 Special bosses: 7.**
Strength: Uzur-Tor is the brief made real: the mountain on the opening
skyline stands up in a cutscene and the fight goes legs, heart and a
sweeping beam, then a whip climb to the crown, a fall and an epilogue.
Captain Rusk, Old Clatter and the Cantor (in its own underground
chamber with timed rings) are named set pieces with distinct openings.
Weakness: The boss is safe at range: opus's bot broke all four leg
cores and both heart cores taking zero damage (legs 111 s, heart
204 s). The climb and rear cores are hard to read close to a leg
(codex's driver needed repositioning teleports), the Cantor's room is a
flat mural, and Rusk joined a nearby Redwall fight before codex sought
him out, against "never fought by accident".
Evidence: `O/75-it-walks-1.png`, `O/79-boss-3.png`,
`O/82-boss-climb-1.png`, `C/boss-log.json`, `C/uzur-stands.png`,
`C/uzur-crown.png`, `C/cantor-fight.png`, `C/rusk-fight.png`,
`M/combat/the-cantor.jpg`, `M/clips/uzur-tor.mp4`.

**W6 Combat activities: 6.**
Strength: Kill-count and wanted bounties, a timed caravan defence that
spawns while you are elsewhere, storm-born rares in the Sandstorm
Front hunt, the Hold the Marrow defence, spire grounds, the dungeon and
the bosses each put combat in a different context.
Weakness: There is no arena, no wave mode and no repeatable contract
that changes the fight; most errands are "kill N" or "clear the camp",
and the 70-second caravan hold turns into a timer with weak feedback
on the waves or the wagons' state.
Evidence: `O/26-bounties-panel.png`, `O/86-epilogue.png`,
`C/bounty-posters.png`, `C/caravan-defence.png`,
`M/features/raider-toll.jpg`, `Z/src/quests/content/happenings.ts`.

**W7 Non-combat activities: 7.**
Strength: The whip pulls you 25 m up Lastwater Rock in one crack, and
there is a timed camel race (The Dry Run), a first-person archery and
kite range, vistas, echo tablets, the Undercroft chord stones, the
Razor's dune slide and the Singer ride.
Weakness: The race fails easily on camel stalls and restarts you on
foot; the camel pen gives little direction out of its rails; the dune
slide and the Singer ride were seen only in the media library, where
the slide frame reads weak and the Singer frame hides where it is
going.
Evidence: `O/20-whip-grapple-2.png`, `O/23-bow-draw.png`,
`O/30-camel-mounted.png`, `C/replay-grapple.png`, `C/pen-lip.png`,
`M/features/singer-ride.jpg`, `M/features/dune-slide.jpg`,
`M/features/chord-stones.jpg`, `M/clips/riding-the-singer.mp4`.

**W8 Exploring pays: 7.**
Strength: Discovery banners give XP, named vistas count toward eight,
the journal tracks 40 shards, 12 tablets, 8 vistas and 20 caches, and
Per gives the Echo Tablets a reason as the Rubbings side quest; water
pockets and caches sit off the story diamond.
Weakness: In 15 minutes the vistas and oases found were on the road;
no hinted secret pulled either reviewer off it, the main pin and
tracker dominate, and caches and tablets blend into pale dunes until
you are close.
Evidence: `O/33-journal-portrait.png`, `C/rubbings-offer.png`,
`C/first-sight.png`, `M/features/cache.jpg`,
`M/features/echo-tablet.jpg`, `M/zone/hidden-pool.jpg`, opus play log
1:45, 7:12, 13:07.

**W9 Density and flow: 6.**
Strength: Two independent openings put the notice median near 30 to
35 s, an interaction every 20 to 70 s and a set piece every 2 to 3 min.
The opening packs a fight, water, First Sight and the hub into two
minutes, and the whip, bow and camel run changes the kind of play
fast, with a timed event cutting across the route.
Weakness: Recounted under the pilot rule (deaths, loot, race-fail
toasts and repeats are not notices), the gaps stretch to 60 to 160 s in
town (Nettle's stall, the archery range, the walk to Hask), and it does
not ebb: minutes 6 to 12 are a run of NPC talks with no fight, then the
race throws you into a pack.
Evidence: W9 table below, `OL`, `C/timing.json`, `C/run-notes.md`.

**W10 Built well: 5.**
Strength: Roads run gate to gate through Lastwater, the Salt Road and
the skyline spires give direction, the Chart shows roads and level
changes, and the waypoint and distance marker always point the way;
the Rock climb and descent work under ordinary input.
Weakness: Gold pins point through obstacles: the well approach to Old
Nettle took four tries, and so did the line out of Patience's pen.
Nettle's shop prompt hides his talk prompt, the board answers only when
faced, the camel stalled to 0 to 0.5 m/s for 4 to 10 s five times on
one race leg, and finding the usable bend or opening is trial and
error.
Evidence: `O/12-nettle.png`, `O/12b-nettle.png`,
`C/nettle-obstruction.png`, `C/pen-lip.png`,
`C/camel-east-opening.png`, `C/reachability.txt`, opus play log 11:58
to 13:20.

**W11 Happenings: 7.**
Strength: Caravan Under Attack arrives as a banner with its own pin
and a countdown (a minute to reach it, a 70 s hold), and both
reviewers saw its real fail branch ("Out of time. The caravan is
lost."). The sandstorm front is a brown wall crossing the zone,
Glassfall is another event form, and the race has a timer and a retry.
Weakness: The smoke signal is hard to find from inside Lastwater, so
the HUD is the real signal from afar; on arrival the counter shows
elapsed time more than the caravan's state; the race restarts with
"Go!" while you stand on foot at the respawn pool.
Evidence: `O/12b-nettle.png` (timer), `O/31-camel-race.png`,
`O/86-epilogue.png`, `C/caravan-signal.png`, `C/caravan-arrive.png`,
`C/run-notes.md`, `M/features/sandstorm-front.jpg`, opus play log 4:07
and 5:55.

**W12 Pillars and signature moment: 8.**
Strength: Whips that move you (made by a town craftsman), camels, sand
surfing, the Singer under the sand and a skyline mountain that wakes
and walks are the zone's own pillars. Putting the final boss on the
opening skyline pays off at the scale of the map, and the wake
cutscene is a ten-second "what game is that" clip.
Weakness: The Singer, the second pillar, is mostly unseen in play (a
far breach, a smear up close), and it takes several chapters to put
Singer and mountain in the player's hands, so early on the systems
feel like separate lessons between town talk legs.
Evidence: `O/75-it-walks-1.png`, `O/85-finale-1.png`,
`C/title-portrait.png`, `C/replay-rock.png`,
`M/clips/riding-the-singer.mp4`, `M/clips/uzur-tor.mp4`.

### M: Good and fun MMO

**M1 Feels alive: 5.**
Strength: Caravans with loaded camels cross the dunes, NPCs bark lines
as you pass ("Fenn, your prices.", "Boy! The kites!"), Singers breach
on their own, monsters die to other things off-screen, and the caravan
event starts and expires without you.
Weakness: No other adventurers, ghosts, notes or chat, and the
townsfolk mostly hold their posts, so social life is caravans, short
barks and quest state.
Evidence: `M/features/caravan.jpg`, `M/clips/caravan.mp4`,
`C/lastwater-plaza.png`, `C/caravan-arrive.png`, `OL` (actor:died with
killer null), `Z/src/ui/screens.ts`.

**M2 Levels and bands: 6.**
Strength: Levels 1 to 15 come from kills and quests with a level-up
banner; every nameplate carries a level badge that turns red at 3 or
more levels above you and grey at 3 or more below; quests list a level,
and shops and the board show level requirements.
Weakness: The con is three states on a badge, not a hue scale (a
level-3 jackal pack looks the same as a level-1 one to a level-1
hero); givers show a quest icon or a tick, not a grey or yellow "!" by
level; quest XP dwarfs kill XP and the first level-ups came from story
steps.
Evidence: `O/10-lastwater-arrive.png`, `O/56-old-clatter.png`,
`O/14-shop-nettle-portrait.png`, `C/replay-log.json`,
`C/band-log.json`, `C/bounty-posters.png`, `Z/src/ui/world.ts` lines
205 to 208, `Z/src/ui/ui.css` lines 326 to 327.

**M3 A hub: 8.**
Strength: Lastwater has a warden (Tamsin), a whip-maker (Old Nettle)
and a weapon smith with shops, a waterseller (Fenn), a drover with a
stable shop (Hask), an archivist (Per) and a bounty board with a
clerk, all with written dialogue; talk, buy, the mount unlock and
contracts all worked in hand play.
Weakness: Some are fiddly to reach (stalls behind walls and counters),
one interact control picks between talk and a nearby shop and can pick
the wrong one, and several stall fronts look alike, so pins do the
work signage should.
Evidence: `O/11-tamsin.png`, `O/14-shop-nettle-portrait.png`,
`O/25b-bounty-choices.png`, `O/29-camel-shop.png`,
`C/lastwater-plaza.png`, `C/nettle-prompt.png`, `C/hask.png`.

**M4 Quests, chat and shops as systems: 6.**
Strength: Accept, track, multi-objective steps, turn in by talk
(Brask's practice), bounties claimed at the board; buy, sell, Sell All
and Buy Back all work.
Weakness: Chat does not exist. "Stop tracking" on the main quest does
nothing, because `track()` refuses main quests, so it stays Tracked;
switching between talk and shop at a shared corner needs a step.
Evidence: `O/15-shop-sell.png`, `O/26-bounties-panel.png`,
`O/33-journal-portrait.png`, `C/bounty-active.png`,
`C/replay-brask.png`, `C/shop-buyback.png`, `C/journal-untracked.png`,
`Z/src/quests/questSystem.ts` lines 279 to 286.

**M5 Loot and economy: 7.**
Strength: Marks and materials (Skitterer plates) drop and sell; rares
drop fine items (Pale Pelt, a Saltsteel Scimitar); shops have tiered
weapons from 60 to 3375 marks gated by level, bigger waterskins,
charms, a saddle and a whistle, with finite stock.
Weakness: Materials are vendor fodder, auto-equip takes the choice
away, and the first shops show mostly locked rows with a cheap
provision as the only real early buy.
Evidence: `O/57-old-clatter2.png`, `O/14-shop-nettle-portrait.png`,
`O/29-camel-shop.png`, `C/skitter-fight-2.png`,
`C/shop-portrait.png`, `C/shop-sell.png`.

**M6 Core loop: 7.**
Strength: Fight, loot, level, buy, go harder works; the first chapters
hand out a traversal move, a bow and a mount, and a chapter completes
with a banner about every five minutes, so a session can end near a
payoff.
Weakness: Opus's 15 minutes ended on a death and a failed race, not a
payoff; the opening spends a long stretch walking and talking between
vendors, and chapter handouts give more power than ordinary drops.
Evidence: opus play log 3:32, 10:35, 13:28 and 13:38,
`C/replay-log.json`, `C/kite-result.png`, `C/camel-mount.png`.

**M7 Combat is fun and fair: 5.**
Strength: Ground telegraphs exist (the survive bot dodges them), there
is an off-screen hit arc, a dash with i-frames, and lock, heal and the
bow to change range; later fights mix charges, projectiles, area cues
and boss openings, and Rusk at level 11 fell to 79 dashes and 3 sips.
Weakness: The two-attacker rule breaks everywhere: 4 to 6 at once on
the level-1 road, at the Rib Walk and at Rusk, and several Skitterers
converge on the spawn and hit from off camera. Old Clatter killed a
level-6 hero from full in about 10 s, a Gilt Finback killed opus
inside the mandatory Singer set piece, and the portrait view hides
extra attackers.
Evidence: `O/07-first-sight.png`, `O/58-clatter-emerge.png`,
`O/67-rusk-fight2.png`, `O/91-singer-breach.png`,
`C/replay-skitter.png`, `C/skitter-fight-2.png`, `C/caravan-fight.png`,
`C/band-log.json`.

**M8 Movement and mounts: 6.**
Strength: Run 6.4 m/s, sprint 9.4, a double jump, dodge and slide, a
whip grapple that pulls you up a 25 m cliff, a camel gallop of
11.5 m/s with drift in turns, dune slides, and the Singer to ride.
Weakness: The camel's default trot (5.5 m/s) is slower than running and
the gallop needs stamina; it stalls on terrain and throws the rider,
turns wide in tight spaces, and the pen rails make getting out slow.
Auto-yaw off a straight road can send the first thumb move past a
waypoint.
Evidence: `Z/src/entities/playerMotorTuning.ts`,
`Z/src/mounts/camel.ts`, `O/20-whip-grapple-2.png`,
`C/camel-mount.png`, `C/pen-lip.png`, `M/clips/camel-gallop.mp4`, opus
play log 11:58 to 13:20.

**M9 Camera controls: 6.**
Strength: Third person on foot; drawing the bow swaps smoothly into
first person with viewmodel arms and bow (the camera rule (third person, first person while the bow is drawn) met), the blade returns
to third, and the whip and the rides have their own transitions;
moving kites can be aimed and shot in portrait.
Weakness: On desktop right-click aim is a hold, not the toggle Jake
asked for: codex measured ADS go from 0 to 1 on hold and back to 0 on
release, and the code toggles only on touch. Camera collision is
scored under G4 and P4, not here.
Evidence: `O/22-bow-fp.png`, `O/23-bow-draw.png`,
`C/ranged-portrait.png`, `C/kite-result.png`, `C/desktop-aim.json`,
`Z/src/combat/combat.ts` lines 1576 to 1585.

**M10 Audio: 7 (coverage only; the sound itself is `?`).**
Strength: A generative score in D Hijaz with 12 states besides silence
(title, explore, town, combat, elite, dungeon, singer, storm, boss
wake, boss, boss final, victory), 7 ambience beds (wind, storm, town
and market, cave, well water, night, heat) with gusts and one-shots,
and 159 SFX entries covering surfaces, hits by material, hostile
calls, weapons, the lash and mounts.
Weakness: The boss calls an unknown id `boss_roar` at two call sites
(console warning), so its roar is silent; travel shares broad music
states; the mix and the weight of impacts are unheard.
Evidence: `Z/src/core/contracts.ts` line 103, `Z/src/audio/director.ts`,
`Z/src/audio/ambience.ts`, `Z/src/audio/sfx.ts`,
`Z/src/boss/uzurTor.ts` line 698, `C/console-end.txt`.

**M11 World systems and return: 6.**
Strength: Seven sky moods across the chapters, a sandstorm as weather
with its own hunt, Glassfall, timed happenings, and after the boss:
collectibles, bounties, the race, elite hunts and a new side quest
(The Lost String).
Weakness: There is no day/night clock (the mood is set per chapter and
the media README says the game has no clock), so the world does not
change while you stand in it, and there is little long-horizon social
or economic progression.
Evidence: `M/clips/seven-moods.mp4`, `M/README.md`,
`O/86-epilogue.png`, `C/bounty-posters.png`, `C/rubbings-offer.png`.

**M12 Verdict: 6.**
Strength: After the boss both reviewers would play another zone like
it: driving the Heart in at the crown and coming back to Tamsin, Per
and Imra gives the story an earned end, and the whip, the riding and
the set pieces carry it.
Weakness: Only with fairer fights, a camera that stops hiding the hero
and a smaller phone HUD; both boss runs were bot-driven with forged
levels, so whether an ordinary player can read those transitions is
unproven.
Evidence: all of the above, `C/epilogue-imra.png`,
`C/victory-journal.png`, `O/86-epilogue.png`.

### A: Well animated, well detailed

**A1 Main character model: 6.**
Strength: A readable heroine in a layered blue hooded robe with gold
embroidery, a gold-trimmed cloth cape and a scarf that trails in
turns, and a red bow string; the blade and bow show on the back and in
hand, and gear swaps show.
Weakness: Low-poly, with a black mask and yellow eye dots for a face;
head and hands lose definition up close, feet and hems are sharply
cut, and the cape flares through the body and over the joystick area.
Evidence: `O/19-whip-aim.png`, `O/53-wormgrave-orbit1.png`,
`O/30-camel-mounted.png`, `C/spawn.png`, `C/grapple-landing.png`,
`M/clips/lastwater-walk.mp4`.

**A2 Main character motion: 5.**
Strength: Whip throw and pull up and over a ledge, a climbing pose on
the boss, a crouched slide, dodges and a landing on the watch post
exist and blend; runs leave tracks with small sand kicks, and the body
eases into turns.
Weakness: Feet float for part of the stride and there is no foot
placement on slopes; the rope-to-ledge finish snaps the pelvis over
the lip before the legs plant; the cape clips and flaps through limbs
and props.
Evidence: `O/20-whip-grapple-2.png`, `O/82-boss-climb-1.png`,
`C/grapple-landing.png`, `C/replay-grapple.png`,
`M/clips/whip-grapple.mp4`, `M/clips/lastwater-walk.mp4`,
`M/clips/dune-slide.mp4`.

**A3 Combat animations: 6.**
Strength: Wide swing trails and a glint, hit-stop (`G.hitStop`), pose
changes through a blade chain, flinches, deaths, chip debris and big
damage numbers; the bow has a draw, release and recovery, and the
grapple sends the rope out before the pull.
Weakness: Swings are arcs on a stiff body with little weight transfer,
bodies snap round when a chain picks a new target, and against a
cluster the flinches and deaths vanish behind the hero and the
numbers.
Evidence: `O/56-old-clatter.png`, `O/71-warden-fight.png`,
`C/skitter-fight-2.png`, `C/ranged-shot.png`,
`M/clips/scimitar-fight.mp4`, `M/clips/whip-grapple.mp4`.

**A4 Enemy models: 6.**
Strength: Silhouettes differ well: flat-shelled spider skitterers, a
white jackal, broad-winged kites, a spiked giant crab (Old Clatter),
helmeted raiders, the robed Cantor, articulated glass golems, and the
lava-veined rock boss with blue cores as aim landmarks.
Weakness: Most are flat-shaded and untextured; wardens and golems are
blobby; small targets (burrowers, birds against the ribs) are
undersized in portrait; rares that share a body plan lean on colour
and the nameplate.
Evidence: `O/58-clatter-emerge.png`, `O/63-glass-fight.png`,
`O/67-rusk-fight2.png`, `C/enemy-contact.jpg`,
`C/skitter-approach.png`, `M/combat/uzur-tor.jpg`,
`M/combat/finback.jpg`.

**A5 Enemy animations: 6.**
Strength: Skitterers scuttle and snap, jackals circle and commit, Old
Clatter emerges from the sand, Rusk and the Cantor have big windups,
enemies telegraph ground attacks and play hit and death states, and
Uzur-Tor's leg plants, rings and posture give several timing cues.
Weakness: Small attacks from behind are hard to read even with the red
edge hit cue; knockdowns and deaths read in open sand but not in a
pack or by a cart; opus saw little motion beyond stills, and the
bosses lurch more than they animate.
Evidence: `O/58-clatter-emerge.png`, `C/skitter-fight-2.png`,
`C/caravan-fight.png`, `M/clips/captain-rusk.mp4`,
`M/clips/the-cantor.mp4`, `M/clips/uzur-tor.mp4`,
`Z/tools/survive.js` (`fx:telegraph`).

**A6 NPC models: 5.**
Strength: Named NPCs are told apart by headgear, cloth colour, job
props and place (Tamsin's gold helmet, Imra's turban, the smith's
wrap), built from one parametric body with builds, veils, goggles,
pauldrons and an idle pose per job.
Weakness: Everyone is that one body at low detail; faces and hands are
barely there, so the nameplates do much of the recognising, and
background figures read as variations of the same angular body.
Evidence: `O/05-imra-dialog.png`, `O/10-lastwater-arrive.png`,
`O/28-archivist.png`, `C/imra-dialog.png`, `C/tamsin.png`,
`C/lastwater-plaza.png`, `M/features/waterseller.jpg`,
`Z/src/render/humans.ts`.

**A7 NPC animations: 4.**
Strength: The talk camera frames hero and speaker, the Warden turns
during dialogue, NPCs bark lines and hold job poses (holding, arms
crossed, hands on hips), and caravan handlers and camels move along
the roads.
Weakness: Imra talked to opus with her back turned; most conversations
are a static pair behind the text box; townsfolk stand at their posts
with no routine and no task animation tying them to their stall.
Evidence: `O/05-imra-dialog.png`, `C/tamsin.png`,
`C/caravan-arrive.png`, `M/clips/talking.mp4`, `M/clips/caravan.mp4`.

**A8 Mounts and creatures: 6.**
Strength: Camels have saddle blankets, packs and swinging tack,
articulated walk, trot and gallop gaits, and travel in caravan
strings; the Singer is a huge segmented worm at a scale where hooking,
riding and a crest breach are visible mechanics.
Weakness: The Singer reads as a dark smear up close and its body fills
the frame, so steering cues are weak; the camel's motion stalls and
the rider sits stiffly through turns.
Evidence: `O/30-camel-mounted.png`, `O/91-singer-breach.png`,
`C/caravan-arrive.png`, `M/features/caravan.jpg`,
`M/features/singer-ride.jpg`, `M/clips/camel-gallop.mp4`,
`M/clips/riding-the-singer.mp4`.

### U: UI and HUD

**U1 Title screen: 8.**
Strength: A live camp scene over the Salt Road with Lastwater and the
Sleeper behind, a serif "SIGNAL DUNES" over "Something under the sand
is singing.", a restrained blue-and-sand palette, two clean buttons,
and Continue showing "Last rest: Dec 1, 12:29 AM" when a save exists.
Weakness: It fades in over a blank frame rather than a designed intro,
the scene doubles as the opening play view under a dim layer, and the
thin footer line repeats the hook.
Evidence: `O/01-title-portrait.png`, `O/37-title-continue.png`,
`C/title-portrait.png`.

**U2 Loading screen: 0.**
Strength: The load is short (about 4 to 8 s cold, 3 to 4 s warm) and
lands on a title with a clear start.
Weakness: There is no loading screen: no art, progress or copy, just a
flat `#120a05` page until the title fades in.
Evidence: `O/02-loading-1s.png`, `C/boot-record.txt`,
`C/boot-with-script-pending.png`, `Z/index.html`, `Z/src/main.ts`.

**U3 HUD minimal: 4.**
Strength: Dialogue and full panels clear the HUD, the tracker caps at
two quests, the boss bar and target frame show only in a fight, and the
minimap chip is tidy.
Weakness: HP, currency, water, four menu buttons, a multi-line tracker
and ten action buttons (one a padlock on a locked skill) are
permanent. Banners land in the middle and over the crosshair mid-fight
("Discovered Farseer Rock" at the boss, "Level 8" over a Glassling),
toasts stack three deep over open panels, a chapter title overprints
the tracker, and two waypoint distance labels overprint each other.
Evidence: `O/77-boss-1.png`, `O/63-glass-fight.png`,
`O/86-epilogue.png`, `O/32-pack-portrait.png`,
`O/30-camel-mounted.png`, `O/57-old-clatter2.png`, `C/spawn.png`,
`C/lastwater-plaza.png`, `C/skitter-fight-2.png`.

**U4 HUD on the phone: `?`.**
Strength: Portrait and landscape are separate tuned layouts over the
same slots, with a fixed stick and a big primary (88 px, about 10 % of
portrait height and 22 % of landscape height, over the 18 % anchor);
press and drag on the emulated stick and swipe zone got through the
whip climb and the bow tutorial.
Weakness: Measured in emulation: ten thumb buttons against a budget of
seven, lock at 42 px and the four menu buttons at 35 px (38 in
landscape) under 44 pt, a padlock in the cluster, a right cluster that
changes icons and slots in first person, and the fight cluster shown
while riding. Touch feel on a real iPhone is unmeasured, so the row is
`?` by the pilot rule.
Evidence: `C/phone-layout.json`, `C/layout-portrait.json`,
`C/layout-landscape.json`, `C/landscape.png`, `O/03-newgame-0s.png`,
`O/40-hud-landscape.png`, `O/23-bow-draw.png`,
`O/30-camel-mounted.png`.

**U5 HUD on desktop: 6.**
Strength: A full-width keyed hotbar (LMB, RMB, Q, E, R, Shift, Space,
Tab, H, T, Hold F) round an HP orb, a combat log, the minimap and
tracker at the right, and tooltips with bindings, much like GW2.
Weakness: Sparse for a full MMO HUD: no buff bar, no target-of-target,
no chat, and a log of system messages only. It still crowds
exploration, toasts overlap a fight, and travel, ranged and boss
states differ only by reticle and bars.
Evidence: `O/43-hud-desktop.png`, `C/desktop.png`,
`C/desktop-aim-on.png`, `M/hud/exploring-d.jpg`,
`M/hud/boss-bar-d.jpg`.

**U6 Minimap: 7.**
Strength: A brass compass ring with relief, north, the region name and
the camera sector, red foe dots, shop and POI icons, routes and the
quest diamond, there from the first minute and opening the Chart.
Weakness: It is small on the phone, symbols overprint round the
Lastwater plaza, foe dots don't say level or rank, and the white
heading cone and thin trails get lost on pale sand.
Evidence: `O/27b-hud-after-archivist.png`, `O/40-hud-landscape.png`,
`C/first-sight.png`, `C/lastwater-plaza.png`, `M/hud/in-town-l.jpg`.

**U7 World and zone map: 7.**
Strength: A parchment Chart with relief, region names, roads and
gates, pins, fog of war, a legend, zoom and Centre; on the larger
layout you can choose a route from it.
Weakness: The fog is blocky pixel squares, the desktop chart opened
clipped at the zone edge, and portrait drops the legend and makes the
pins round the well hard to separate. Scored on the zone map alone,
capped at 8 (single-zone clean room).
Evidence: `O/13-map-portrait.png`, `O/45-map-desktop.png`,
`C/map-portrait.png`, `C/map-desktop.png`, `M/hud/map-l.jpg`.

**U8 Character and inventory: 5.**
Strength: Five equip slots (blade, whip, ranged, garb, charm) with
clear slot icons, a 40-slot pack with sort, and an item card with
damage, DPS, crit, reach, level and bonuses.
Weakness: There is no character sheet or model view and no stat
totals, every whip or blade shares one tinted glyph, and portrait puts
a long grid of empty slots before the stats.
Evidence: `O/32-pack-portrait.png`, `O/41-pack-landscape.png`,
`C/pack-portrait.png`, `C/pack-item.png`, `C/pack-desktop.png`.

**U9 Quest HUD and quest log: 7.**
Strength: The tracker shows chapter, step and objectives with counts
and timers and updates promptly; the journal has Active, Finished and
Discoveries, a story blurb per step, level and region, and Track.
Weakness: Main-quest "Stop tracking" is a no-op that leaves it
Tracked; a happening can push the main objective out of the capped
tracker; and the next NPC is sometimes behind a wall the waypoint does
not route round.
Evidence: `O/27b-hud-after-archivist.png`, `O/33-journal-portrait.png`,
`C/journal-portrait.png`, `C/journal-untracked.png`,
`C/water-cart.png`.

**U10 Chat and shop UI: 5.**
Strength: The shop is quick and handsome: Buy, Sell and Buy Back tabs,
level locks, a detail card and Sell All; dialogue choices and barks
stay compact on the phone.
Weakness: Chat is missing (no screen, channel or badge), which is half
the criterion; in portrait the fixed item card eats the list, so a
sale can need a scroll.
Evidence: `O/14-shop-nettle-portrait.png`, `O/15-shop-sell.png`,
`O/29-camel-shop.png`, `C/shop-portrait.png`, `C/shop-sell.png`,
`C/shop-buyback.png`.

**U11 Hints once; no dev chrome: 6.**
Strength: One-line hints on first use of each tool ("Waterskin: drink
to heal.", "Drover's Lash: crack it at a rock lip to pull yourself
up.", "Horn Bow: draw it to aim in first person.") and no dev chrome
for a player.
Weakness: The hints are only item-grant toasts: the opening fight
lands before move, attack, lock, dodge or heal is taught, the whip
step doesn't say how to spot a usable lip, hints can hide under a
banner, and locked abilities sit on the HUD as padlocks.
Evidence: `OL` (toasts at 0.0 and 89.8 s), `O/10-lastwater-arrive.png`,
`C/spawn.png`, `C/replay-skitter.png`, `C/grapple-aim.png`.

### P: Polished and detailed, no slop

**P1 No placeholder: 6.**
Strength: No grid floors, stencils or grey boxes in play; the routes,
town and camps are dressed with desert props, and the pack, dialogue,
Chart and bounty posters have intentional art and type.
Weakness: Plain brown blocks at the Marrow Spire base, black-slab
windows painted onto street walls, glass stalks and some building
faces that look like early geometry, and generic item glyphs.
Evidence: `O/51-bonepicker-fight.png`, `O/09b-approach.png`,
`O/32-pack-portrait.png`, `C/lastwater-plaza.png`,
`C/nettle-obstruction.png`, `M/zone/fulgur-wood.jpg`,
`M/zone/the-listeners.jpg`.

**P2 No slop: 6.**
Strength: One consistent style from title to boss: blue, gold and
ochre with restrained accents carry from the hero to the props, type
and menus.
Weakness: Half-done corners (the empty Glass Flats, the boxy Wormgrave
spire, the Cantor room as a flat mural), uneven close-up finish on
sand, walls and angular bodies, and a dense HUD and bright objective
beams that fight the soft palette.
Evidence: `O/64-golem.png`, `O/52-bonepicker-fight2.png`,
`C/wreck.png`, `C/lastwater-plaza.png`, `M/combat/the-cantor.jpg`,
`M/zone/cantors-chamber.jpg`.

**P3 Holds up in a 360 orbit: 5.**
Strength: Rock massifs, dunes, ridges and bones hold up from most
sides, looking back from the road and out from the Rock, and Lastwater
gives several intended approach views.
Weakness: An orbit in the Wormgrave found flat navy ground, back walls
and off-route sand are large plain surfaces, and the camera ends
inside geometry in town, at a cart in the first fight, at the cliff
during the pull, in the dungeon and inside the boss at the finale.
Evidence: `O/53-wormgrave-orbit1.png`, `O/53-wormgrave-orbit2.png`,
`O/84-boss-end.png`, `C/salt-road.png`, `C/rock-view.png`,
`C/rock-descent.png`.

**P4 Physics works: 5.**
Strength: Grapple, climb, slides, dodges and falls behave and land in
repeatable places, the well edge and clutter block where expected,
tracks and slide acceleration follow the slope, and nothing was seen
falling through.
Weakness: The camel stalls and throws the rider (`mount:off
thrown:true`), the cape clips, the camera clips walls, carts and the
boss, the direct plaza-to-Nettle line snags, a 25 m drop off
Lastwater Rock costs nothing, and foot planting on ledges is hard to
read.
Evidence: `OL` at 439.2 s, `O/84-boss-end.png`,
`O/30-camel-mounted.png`, `C/nettle-obstruction.png`,
`C/skitter-fight-2.png`, `C/grapple-landing.png`.

**P5 Stability: 6.**
Strength: No JS errors across about two hours of opus's play (its
error hook stayed empty), no soft lock and no fall through the world;
the level-1 route started cleanly twice for codex; save and Continue
work.
Weakness: Six small bugs: the unknown `boss_roar` id, Hask's Dry Run
offered before you ride, the race restarting on foot after a death,
Old Clatter gone from the world after killing you, the main-quest Stop
tracking no-op, and talk and shop prompts trading priority at Old
Nettle's.
Evidence: opus `P.errs` empty, `C/console-end.txt`,
`O/37-title-continue.png`, `C/nettle-prompt.png`,
`C/journal-untracked.png`.

**P6 Frame rate: `?`.**
Strength: Headless only: 60.2 fps over 3 s in Lastwater at 402x874,
DPR 2 (worst frame 17 ms); about 60 fps at the boss at 402x874, DPR 1,
with a median 194 draw calls and 1.08 M triangles across passes;
Chrome heap about 118 MB at the boss and 125 to 174 MB in town.
Weakness: No phone was used and the windows were short; there is no
in-game perf overlay, and the post pass hides `renderer.info` from a
simple probe.
Evidence: `C/perf.json`, `C/perf-boss.json`,
`C/perf-portrait-town.json`, opus rAF probe,
`Z/src/render/renderer.ts`.

**P7 Sanity check of done: 5.**
Strength: Parts seen: death and respawn work (opus died at 0:40, 2:04
and 13:28 and respawned; codex saw camp recovery); the boss falls in
three phases, a finale shot and the epilogue talks close the main
quest ("Chapter Complete: The Long Signal", every chapter ticked in
the journal); save and Continue work. The zone's `NEXT.md` records an
autoplay-bot run start to end, with the whip, Singer and slide steps
checked by hand.
Weakness: Neither reviewer ran level 1 to the boss without forged
jumps, levels or gear, and both boss kills were bot-driven (boosted by
the zone's own debug tools, counted with that caveat); no human run is
on record, and the end is a chapter banner and a new side quest, not a
"zone complete" card.
Evidence: `O/84-boss-end.png`, `O/85-finale-1.png`,
`O/86-epilogue.png`, `C/respawn-portrait.png`, `C/boss-log.json`,
`C/epilogue-result.json`, `C/victory-journal.png`, `Z/NEXT.md`.

## Category scores

| Category                      | Score | `?` |
|-------------------------------|------:|----:|
| G Graphics                    |  6.00 |   0 |
| W Zone, content, world        |  6.92 |   0 |
| M Good and fun MMO            |  6.25 |   0 |
| A Animated and detailed       |  5.50 |   0 |
| U UI and HUD                  |  5.50 |   1 |
| P Polished, no slop           |  5.50 |   1 |
| **Overall**                   |  5.94 |   2 |

Category scores average the measured criteria; the overall averages
the six categories.

## W9 timings

Opus's run, recounted under the pilot rule: only something new to see
or hear counts as a notice (a place, an NPC, an event, a sighting, a
reveal); deaths, loot, race-fail toasts and repeats do not. Times are
from New Game. From 5:58 they are opus's game clock plus 358 s (the
browser died there and play resumed at the same step); the 4:20 to
5:50 shop visit pauses the game but sat in opus's wall clock.

| Time  | Kind        | What                                          |
|-------|-------------|-----------------------------------------------|
| 0:02  | notice      | The wreck on the Salt Road; skitterers        |
| 1:10  | notice      | Imra Voss, the caravan master                 |
| 1:37  | interaction | Waterskin taken (hint toast)                  |
| 1:45  | set piece   | First Sight: the Sleeper on the skyline       |
| 1:55  | notice      | Jackal pack and a rare Pale Howler            |
| 2:56  | interaction | Road fights; level 2                          |
| 3:32  | set piece   | Chapter complete; Lastwater                   |
| 3:40  | notice      | Tamsin Rahe, the Warden                       |
| 4:07  | set piece   | Caravan Under Attack, 1:00 timer              |
| 4:20  | notice      | Old Nettle's stall; shop browse and sell      |
| 5:50  | interaction | Old Nettle gives the lash                     |
| 6:58  | set piece   | Lash 25 m up the Rock; "four dark needles"    |
| 7:12  | notice      | The Well-Pool                                 |
| 7:28  | notice      | Brask gives the Horn Bow                      |
| 8:05  | interaction | First-person archery: posts and kites         |
| 9:49  | notice      | Bounty board: three notices taken             |
| 10:28 | notice      | Per Onnoway, the Archivist                    |
| 10:35 | set piece   | Chapter 2 done; Rubbings offered              |
| 11:30 | notice      | Hask: camel unlock, Dry Run, stable shop      |
| 11:57 | set piece   | Mount Patience; The Dry Run starts            |
| 13:01 | notice      | Caravan Under Attack again; the Great Erg     |
| 13:07 | notice      | The Dry Sister oasis                          |

Not counted: deaths at 0:40, 2:04 and 13:28, "caravan lost" at 5:55,
thrown from the camel at 13:17, race failed at 13:38, NPC barks, and
far-off Singer breaches every 40 to 60 s.

| Measure           | Target   | Opus run (recount)   | Codex run B       |
|-------------------|----------|----------------------|--------------------|
| Notice every      | 20-40 s  | median 35 s, mean 46 | median 30, mean 36 |
| Longest notice gap| -        | 158 s (shop, resume) | 67 s               |
| Interaction every | 1-2 min  | about 45-70 s        | about 20 s         |
| Set piece every   | 5-15 min | about 2 min (7 in 14)| 2 in 6:50          |
| Ebb and flow      | yes      | weak: 6-12 min talk  | idle town legs     |

Codex run B is its second fresh start (6:50, wall clock, from
`C/timing.json`): notices at 0:01, 0:31, 0:39, 0:59, 1:23, 2:30, 3:13,
4:04, 5:00 and 5:27.

## Top five strengths

1. A main quest worth the journey: ten chapters with real writing,
   ending on the skyline mountain that wakes, walks, is climbed and
   falls (W3, W5, W12).
2. The desert is a traversal system tied to the fiction: one whip
   crack up a cliff, camels and a timed race, dune slides, the Singer
   ride and first-person archery (W7, M8, W12).
3. Biomes that read at a glance and change the play: gold Erg, oasis,
   bone field, glass, red canyon and dungeon (G5, W2, W4).
4. A real MMO hub: Lastwater's warden, three shops, a bounty board and
   an archivist, with a shop and journal UI among the best parts (M3,
   U9, U10 shop half).
5. Happenings with timers and real fail branches, and an opening that
   pays out fast: XP, a level, a lash, a lookout and a bow inside
   minutes (W11, W1, M6).

## Top ten gaps (ranked by the lift to W and M)

1. **Fights break the two-attacker rule and kill without warning:**
   skitterers hit the idle spawn before any control is taught, a
   level-1 hero meets four level-3 jackals and a rare on the main road,
   and a rare finback kills you inside the mandatory Singer set piece
   (M7, W1, U11).
2. **The camera:** no occluder fade and poor collision; walls, carts,
   golems and the boss fill the frame and the finale is shot from
   inside the boss (G4, P3, P4, M12).
3. **Routes and snags:** pins through walls, Nettle's shop prompt
   hiding his talk prompt, the camel pen exit, NPCs behind counters
   (W10, M3, W1).
4. **The camel:** its trot (5.5 m/s) is slower than running, and it
   stalls to zero and throws you (M8, W7, P4).
5. **The boss is safe at range:** zero damage through legs and heart;
   give those phases a threat, and make the cores and climb route
   readable from the ground (W5, M7).
6. **No chat and no other adventurers:** the MMO half of M1, M4 and
   U10 is missing; even async ghosts or notes would help.
7. **Town pacing:** six minutes of back-to-back talks between the first
   fights and the race; break it with a short fight, toy or find (W9,
   M6, W8).
8. **HUD weight:** ten buttons, a permanent HP bar, banners over the
   crosshair, stacked toasts, overprinting labels; and the desktop aim
   is a hold, not a toggle (U3, U4, M9).
9. **Signals and cons:** caravan smoke you can't see from town, no
   wagon state in a defence, a three-state con badge and no grey or
   yellow "!" by level (W11, W6, M2).
10. **Thin corners and missing frames:** the empty Glass Flats, boxy
    Wormgrave spire, flat Cantor room, box houses, no loading screen
    and no "zone complete" card (G2, P1, P2, U2, P7).

## Fix-first list

No P criterion scored 0 to 2 (P6 is `?`). Broken or buggy mechanics:

- Desktop right-click aim is a hold, not a toggle: `combat.ts` toggles
  only when `inp.device === 'touch'`.
- Main-quest "Stop tracking" does nothing: `track()` refuses main
  quests and the journal still offers the button.
- Hask's Dry Run says you already rode Patience to the Erg before you
  have mounted her (the offer needs only `unlock:camel`).
- At Old Nettle's stall the shop prompt hides "Talk to Old Nettle",
  which the main quest step needs.
- The camel stalls at 0 to 0.5 m/s for 4 to 10 s on open dunes and
  throws the rider (`mount:off thrown:true`).
- After a death, The Dry Run restarts with "Go!" while you stand on
  foot at the respawn pool.
- Unknown sound id `boss_roar` at the boss (two call sites in
  `uzurTor.ts`).
- Two waypoint distance labels overprint when quests share a target.
- The finale camera ends inside the boss mesh (`O/84-boss-end.png`).
- The spawn is not safe: skitterers kill an idle level-1 hero in about
  40 s.
- No loading screen (U2 scored 0; not a P item, but it is missing).

## Verdict

Signal Dunes is close to a fun MMO zone, and closer on content than on
feel. It has what the brief asked for: a hub with real people, a
ten-chapter quest with writing worth reading, happenings with timers
and fail branches, biomes that read at a glance, whips that move you,
camels, a worm to ride and a skyline mountain that stands up, walks and
is climbed. What stops it is the minute-to-minute: fights that throw
four to six enemies at you before you are taught to fight, a camera
that hides the hero behind walls and monsters, a camel slower than your
own feet, pins that point through walls, a busy phone HUD, and a look
that is clean and coherent but reads as a well-lit prototype up close
(box houses, blobby golems, an empty Glass Flats, no loading screen).
No reviewer has run level 1 to the boss without forged jumps. Fix the
fairness and the camera first; those two would lift W and M the most.

## Disagreements

| Id  | Opus | Codex | Merged | Settled by                            |
|-----|-----:|------:|-------:|---------------------------------------|
| W9  |    7 |     ? |      6 | Pilot rule recount of both logs       |
| U4  |    5 |     ? |      ? | Pilot rule: U4 is `?` for every lane  |
| P7  |    5 |     ? |      5 | Pilot rule: score the parts seen      |

- **W9:** codex left it `?` because its opening was broken by restarts;
  the pilot rule times by the game clock with tool pauses left out, so
  a resumed run still counts. Opus's run counted deaths, a race-fail
  toast and "thrown from the camel" as notices, which the rule
  excludes. Recounted, opus's notices land at a 35 s median with gaps
  up to 104 s in play and 158 s across the shop and resume, and codex's
  second fresh start (run B) lands at a 30 s median with a 67 s worst
  gap. The density is near target but at its slow edge, set pieces come
  every 2 min, and both drafts found the town stretch idle, so 6.
- **U4:** the pilot rule makes U4 `?` for every lane. Opus's
  measurements and codex's `C/phone-layout.json` go in the notes; the
  merger checked the JSON (ten thumb buttons, lock 42 px, menu buttons
  35 to 38 px, primary 88 px).
- **P7:** the pilot rule says score the parts seen. Death and restart
  were seen by both; the boss and epilogue were reached by both, boosted
  by the zone's own debug tools; the "zone complete" moment is a finale
  shot, a chapter banner and the journal, not a card. With no fresh run
  and the zone's `NEXT.md` recording only a bot run, opus's 5 stands.
- **P6:** both drafts `?`; kept `?`.

Factual splits inside two points, settled from code and captures:

- **M9 desktop aim:** opus said the aim button toggles (`adsToggle`);
  `Z/src/combat/combat.ts` toggles only on touch and holds on mouse,
  and codex's `C/desktop-aim.json` measured the hold. Codex is right.
  Opus's camera-collision weakness moved to G4 and P4 by the pilot
  rule.
- **M2 con colour:** opus said there is none, codex said there is;
  `Z/src/ui/world.ts` tints the level badge red at 3 or more above and
  grey at 3 or more below, and nothing between. Both are half right.
- **U9 and M4 tracking:** only codex found that main-quest Stop
  tracking does nothing; `track()` in `Z/src/quests/questSystem.ts`
  confirms it, so U9 takes codex's 7.
- **U2:** a missing loading screen is "Missing" on the scale: 0, not 1.
- **U7:** codex docked the lack of a world map; the pilot rule scores a
  single-zone clean room on its zone map alone, so opus's 7.
- **G4:** camera collision belongs here by the pilot rule, and opus's
  captures of it (`O/12-nettle.png`, `O/63-glass-fight.png`,
  `O/84-boss-end.png`) outweigh the framed vistas, so 5.
- **U11:** the zone has no hint system beyond item-grant toasts (no
  combat teaching before the first rush), which supports codex's
  finding; the tool hints opus saw are real, so 6.
- **W3 and P5:** opus's Dry Run order bug is confirmed by
  `Z/src/quests/content/sideQuests.ts` (the offer needs only the camel
  unlock).

## Launch

The reviewers played a copy of this repo at `5c25392` (`git archive`
into a scratch folder, an install there, then `npx vite` on a free
port), at 402x874 portrait with touch and on desktop.

