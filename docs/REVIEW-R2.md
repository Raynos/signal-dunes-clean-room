# Zone review, round 2: Signal Dunes

> Written by: Claude (Opus 5.5 merger lane)

A review of this game as an MMO zone, made 2026-12-15 at commit
`2cbb10a`. Two reviewers played it separately and scored 56 criteria
out of 10 in six groups (G graphics, W zone and content, M a good and
fun MMO, A animation and detail, U UI and HUD, P polish); a third
merged the two. A `?` means nobody had the evidence to score it. Read
"Top ten gaps" and "Fix-first" for what to do next. A build brief
that follows from it, if one is written, goes beside this file as
`BORROW-R2.md`.

**Evidence paths.** `O/` and `C/` are the Opus reviewer's shots and
logs and the Codex reviewer's captures and logs; they are kept outside
this repo. `R/` is this repo at the commit above, and `M/` is its
`docs/media/`.

## Score table

Merged score, then Opus and Codex. Full paragraphs follow.

| Id  | Score | O | C | One line                                              |
|-----|------:|--:|--:|-------------------------------------------------------|
| G1  |     8 | 8 | 8 | Dune palette, mountain on the skyline, wow at once    |
| G2  |     7 | 7 | 8 | Lastwater dense; open sand and Undercroft thinner     |
| G3  |     8 | 8 | 7 | Warm sun, soft shadow, dusk, lantern night, storm     |
| G4  |     6 | 6 | 6 | Vistas framed; camera clips in fights and climbs      |
| G5  |     8 | 8 | 8 | Erg, oasis town, bones, glass flats, red mesas, vault |
| G6  |     7 | 7 | 7 | Sand spray, wakes, storm, lava cracks; crude tells    |
| W1  |     7 | 7 | 8 | Strong hook; early road fights and wall gap snag      |
| W2  |     8 | 7 | 8 | Ten chapters, six biomes, a dungeon, 9 hunts          |
| W3  |     8 | 8 | 8 | Ten-chapter main quest, a verb each, choices          |
| W4  |     8 | 8 | 8 | Many types per band, rares, named elites              |
| W5  |     8 | 8 | 8 | Walking mountain, Cantor, Rusk, Clatter; climb rough  |
| W6  |     7 | 7 | 7 | Two happenings, bounties, 9 hunts, contracts, a hold  |
| W7  |     8 | 8 | 8 | Lash climbs, Razor slide, camel race, Singer, chimes  |
| W8  |     7 | 6 | 8 | Finds pay in play; none hinted on one run             |
| W9  |     7 | 7 | 7 | Notices at or near the bar; two dead stretches        |
| W10 |     5 | 5 | 6 | Camel snags, route loops, wall gaps, loose banks      |
| W11 |     7 | 7 | 8 | Timer, fail branch, smoke; a failure is silent        |
| W12 |     8 | 8 | 8 | Ride the worm, fell the mountain: the brief kept      |
| M1  |     7 | 8 | 7 | Walkers on jobs, road channel, caravans, Nara         |
| M2  |     6 | 7 | 6 | Kill levels, con bands; no grey or yellow '!'         |
| M3  |     8 | 8 | 8 | Lastwater: warden, whips, arms, stable, board         |
| M4  |     8 | 8 | 8 | Track, turn in, talk choices, buy, sell, chat         |
| M5  |     7 | 7 | 7 | Drops, marks, gated upgrades, buyback, craft          |
| M6  |     7 | 7 | 8 | Fight, level, gear and spend in 15 minutes            |
| M7  |     6 | 6 | 7 | Great tells; three attackers at minute 3              |
| M8  |     6 | 7 | 6 | Run, lash, slide, camel, worm; snags and banks        |
| M9  |     8 | 8 | 8 | the camera rule (third person, first person while the bow is drawn) kept; desktop right-click aim is a toggle         |
| M10 |     7 | 8 | 7 | Broad coverage, unheard: 13 scores, 252 SFX           |
| M11 |     7 | 8 | 7 | 36-min day, sandstorm, three return reasons           |
| M12 |     7 | 7 | 7 | Yes, another zone, if routes and camera behave        |
| A1  |     8 | 8 | 8 | Hooded courier, face, gear that shows                 |
| A2  |     6 | 7 | 6 | Climb, slide, jump poses; feet on banks weak          |
| A3  |     7 | 7 | 7 | Weighty mallet, trails, unseat, FP draw               |
| A4  |     8 | 8 | 8 | Golems, worm, Cantor, mountain; jackals plainer       |
| A5  |     7 | 7 | 7 | Named, telegraphed windups; plainer hits              |
| A6  |     7 | 7 | 7 | Varied wardrobes and named faces; bodies alike        |
| A7  |     7 | 7 | 7 | Talk gestures, walkers with jobs, Nara joins          |
| A8  |     8 | 8 | 7 | Tasselled camel; the Singer is superb                 |
| U1  |     8 | 8 | 8 | Hero in the live world, serif title, Continue         |
| U2  |     8 | 8 | 8 | Live world, lore line, trace-the-sand toy             |
| U3  |     6 | 7 | 6 | Minimal at rest; busy centre in fights                |
| U4  |     ? | ? | ? | ? Emulated layout only, no phone                      |
| U5  |     8 | 8 | 7 | Full action bar, HP orb, minimap, log, target         |
| U6  |     6 | 6 | 6 | Good desktop minimap; none on the phone               |
| U7  |     8 | 8 | 8 | Fogged chart, legend, bands, routed distance          |
| U8  |     7 | 7 | 8 | Pack: model, stats, slots, side-by-side compare       |
| U9  |     7 | 8 | 7 | Chip, named route turns, a journal with reasons       |
| U10 |     7 | 8 | 7 | Chat as a menu badge; quick buy, sell, buy back       |
| U11 |     7 | 7 | 7 | Hints once in context; input wording leaks            |
| P1  |     7 | 7 | 7 | No grids or stencils; a few plain slabs               |
| P2  |     7 | 7 | 7 | One style title to credits; plainer corners           |
| P3  |     7 | 7 | 6 | Orbits hold at two sites; plain gates, berms          |
| P4  |     5 | 5 | 5 | Camera and body clipping; camel and bank snags        |
| P5  |     7 | 8 | 7 | No errors; respawn and Continue work; near-locks      |
| P6  |     ? | ? | ? | ? Headless at a 30 fps cap; not the phone             |
| P7  |     6 | 6 | 7 | Hand runs to ch. 3; ending only with debug help       |

## Category scores

| Category                     | Score | `?` | Opus | Codex |
|------------------------------|------:|----:|-----:|------:|
| G Graphics                   |  7.33 |   0 | 7.33 |  7.33 |
| W Zone, content, world       |  7.33 |   0 | 7.17 |  7.67 |
| M Good and fun MMO           |  7.00 |   0 | 7.42 |  7.17 |
| A Animated, detailed         |  7.25 |   0 | 7.38 |  7.12 |
| U UI and HUD                 |  7.20 |   1 | 7.50 |  7.20 |
| P Polished, no slop          |  6.50 |   1 | 6.67 |  6.50 |
| **Overall**                  |  7.10 |   2 | 7.24 |  7.17 |

(G 44/6, W 88/12, M 84/12, A 58/8, U 72/10, P 39/6; overall the mean of
the six.)

## Criteria in full

### G: Graphics

**G1 · 8** (O 8, C 8). *Strength:* The first frame after New Game is the
Salt Road camp with Uzur-Tor towering on the right, a caravan on the
road and Lastwater's palms beyond: a real wow that reads as its own Dune
style, not concept-art slop. The courier's blue coat and gold scarf read
against wind-combed sand, and brass fittings, red banners and signal
towers carry one vocabulary across town and field; the title puts the
hero in the live world under a serif wordmark. *Weakness:* The style
thins where the budget went elsewhere: the Undercroft is plain stone
blocks, the glass trees are flat-shaded sticks, the road gates are bare
pillars. Some close paving and props flatten under midday light, and the
first-person hands are simpler than the cloth seen from behind.
*Evidence:* O/shots/p-start-00.jpg, p-firstsight.jpg, p-road-6.jpg,
p-title.jpg; C/title-portrait.png, salt-road-portrait.png,
lastwater-market.png, bow-portrait.png.

**G2 · 7** (O 7, C 8). *Strength:* Lastwater is dense and right: striped
awnings, bunting, lanterns, pottery, a cart-lined entry, a
blue-and-ochre mosaic and palms over the well, with NPCs at work. The
wreck tells its story through gear left in the sand, the packed chute
has ruts and striped guides, and dune ripples, rock strata and the
Singer's plates are well textured. *Weakness:* The open erg between
sites is mostly bare sand with a few sticks and stakes, and perimeter
plaster has little surface variation. The rock layers repeat
conspicuously at arm's length, the dungeon walls are a single block
texture and the Glass Flats trees are simple. *Evidence:*
O/shots/p-road-6.jpg, p-whipclimb1.jpg, p-chimes2.jpg,
d-hud-explore.jpg, O/frames/media-biomes.jpg; C/lastwater-market.png,
lastwater-entry.png, chute-slide.png, imra.png;
M/zone/lastwater-plaza-d.jpg.

**G3 · 8** (O 8, C 7). *Strength:* Warm low sun with soft, long shadows
gives the roadside tents and footprints shape; dusk purples sit over the
boss fight, Lastwater at night is lantern-lit under stars, the
Undercroft has god rays, and the sandstorm pushes the whole frame to
brown-orange in a way that suits the event. Light sits things in the
world in played frames, not only library ones. *Weakness:* Shadowed dune
faces go to a flat dark wall (the Singer dismount frames) and the
deepest shade can hide a creature's shape before its telegraph ends.
Bright flats and close pillar faces look flat at the same exposure, and
the storm haze washes contrast out. *Evidence:* O/shots/p-start-00.jpg,
p-ending.jpg, p-chimes2.jpg, p-storm2.jpg, p-singer-ride.jpg,
O/frames/boss-a-sheet.jpg; C/salt-road-portrait.png,
storm-rare-fight.png, hunt-prism_tyrant-arrive.png;
M/zone/lastwater-night-d.jpg.

**G4 · 6** (O 6, C 6). *Strength:* The authored views are framed: First
Sight opens from a low wreck into a tall skyline, the Razor's crest sits
above Threadneedle Arch, the watch-post looks over the erg, and Red
Gate's banners and narrow slot pull the eye to Rusk's approach.
*Weakness:* In play the camera often fails: a pole and feather fill the
rare fight, a golem's crystal slab fills the desktop combat frame, a
Wormgrave rib takes most of the Mother Carrion view, Imra is hidden
behind a tent frame in her first dialogue, the camel camera sits on the
rump, a slope fills the frame as the courier turns at its foot, and the
boss crown climb shows only rock. *Evidence:* O/shots/p-razor-top.jpg,
p-watch-vista.jpg, p-rare-fight.jpg, d-hud-combat.jpg,
p-dialog-imra.jpg, p-ride7.jpg, p-boss-b21.jpg; C/first-sight.png,
hunt-captain_rusk-arrive.png, race-steep-bank.png,
hunt-mother_carrion-exchange.png.

**G5 · 8** (O 8, C 8). *Strength:* Each place reads at a glance: gold
erg dunes, the palm-and-mosaic oasis town, Wormgrave's grey ribs and
arches, the white cracked Glass Flats with teal glass, Redwall's red
mesas and carved slot, and the tall blue-lit pillared Undercroft that
changes scale and material underground. *Weakness:* Wormgrave and the
erg share a sand floor and blur at their border, the Sleeper's Shadow
and open sand are close cousins, and long sandy stretches between
districts share one palette. The later biomes were seen in play only
after debug jumps or staged travel, not reached on foot. *Evidence:*
O/frames/media-biomes.jpg, O/shots/p-golem-3.jpg, p-undercroft-0.jpg,
p-rusk-0.jpg; C/razor-crest.png, hunt-mother_carrion-arrive.png,
hunt-prism_tyrant-arrive.png, hunt-captain_rusk-arrive.png,
undercroft-hall-play.png.

**G6 · 7** (O 7, C 7). *Strength:* Sand sprays off the slide, swing and
lash trails and big numbers land, Finback wakes give the sand real
movement with a crest before contact, the sandstorm is a real wall of
haze, camel dust matches the place, the mountain's lava cracks glow,
cores shatter in blue and the Heart's beam crowns the finale.
*Weakness:* Some tells are crude: a huge flat orange wedge with a
zig-zag edge covers the screen centre for the finback, red ground decals
are plain shapes, and large orange combat masks carry more weight than
the animation under them. At close range a wake can cover the terrain
cue. *Evidence:* O/frames/slide-sheet.jpg, boss-a-sheet.jpg,
O/shots/p-storm2.jpg, p-golem-6.jpg; C/singer-cradle-walk.png,
erg-storm.png, chute-slide.png, desktop-heartstone-hud.png;
M/clips/sandstorm-rolls-in.mp4.

### W: Zone, content, world

**W1 · 7** (O 7, C 8). *Strength:* The hook is immediate: a broken
caravan, 'Something came up under the lead camel', a mountain on the
skyline and four skitterers 10 m away with a tracked chip that get the
player swinging in seconds. Imra gives a reason to pick up water, and
Lastwater is in sight down the road, reached in four quest steps.
*Weakness:* At minute 3 an L8 Horned Strider (aggro 24 m) by the first
road joined two L3 jackals and killed an L1-2 hero, and the respawn put
the player back at the wreck for a 200 m walk. An early cue points close
to a decorative wall gap, so the south entrance took the Chart and
circling, and the repeated returns to Brask slow the next chapter.
*Evidence:* O/w9.log 40-268 s, O/shots/p-start-00.jpg,
p-rare-fight2.jpg, p-death.jpg; C/wreck-fight.png, imra.png,
first-sight.png, lastwater-entry.png, opening-trace.json.

**W2 · 8** (O 7, C 8). *Strength:* Ten main chapters across six biomes,
a twelve-step dungeon, 12 side quests, 17 bounties with 9 named hunts,
two happenings, a hub and four road gates for levels 1-15. The earned
route alone held a wreck, a working town, slopes, a camp checkpoint,
cave-sized bones, a moving road event and a shooting perch. *Weakness:*
The stretches between sites are thin (200 m of open sand on the first
road) and a small map can still have long lines round a steep face or
town wall. The room's own finale record shows the assisted journey at 26
m 35 s of play, short for fifteen levels; both reviewers saw chapters
4-10 only through debug jumps, staged travel or a Chapter 9 save.
*Evidence:* O/w9.log (G.quests.allDefs dump), O/frames/media-biomes.jpg;
C/opening-trace.json, watch-view.png, caravan-trace.png,
farseer-summit.png, hunt-prism_tyrant-arrive.png,
undercroft-hall-play.png; R/docs/look/critic/r52/README.md.

**W3 · 8** (O 8, C 8). *Strength:* The main quest is a real line from
Dead Air to The Long Signal, each chapter a different verb (whip, bow,
camel, surf, worm, cores, unseat, chimes, climb), built through a loose
load, a real lash climb and moving targets. Dialogue has choices and
voice ('A whip is a rope that listens'); the Dry Run turns mount
handling into a race and the Proving Contract turns a target task into
three rim sightlines plus field kills. *Weakness:* The long second
chapter sends the player back across the same town repeatedly, and the
ending ledger needs a three-NPC walk after the boss. Side quests were
not played to completion: Gut and Glass was confirmed for three strands
from staged travel, and its collections and payouts and two contract
turn-ins still need an earned pass. *Evidence:* O/shots/p-journal.jpg,
p-per-choices.jpg, p-nettle-dialog.jpg, O/w9.log 300-617 s;
C/first-lash.png, range-kites-finished.png, dry-run-gate-route.png,
proving-last-hit.png, gut-and-glass-play.json;
R/src/quests/content/mainQuest.ts.

**W4 · 8** (O 8, C 8). *Strength:* Skitterers bite in groups, jackals
leap, striders drive through a charge, Finbacks make the sand's moving
edge the first part of the attack, plus dune rays, kites, glasslings,
golems, raiders, wardens, echoes and torspawn. Rares appeared in play
(Gilded Skitterer, Gilt Finback, Sunback Ray, Pale Howler in the storm,
Gilded Warden) and named elites stand as gates (Rusk, Marrowjaw, Old
Longhorn). *Weakness:* The soft gate near spawn is a plain L8 strider on
the road, not an obviously posted elite. Skitter and jackal bodies recur
along several roads, and alert geometry and camera clearance can hide a
creature's distinguishing move in a close fight. *Evidence:*
O/shots/p-rare-fight.jpg, p-golem-3.jpg, p-warden-3.jpg,
O/frames/media-enemies.jpg; C/wreck-turn.png, storm-rare-fight.png,
finback-saddle.png, strider-counter.png, hunt-captain_rusk-arrive.png,
heartstone-desktop.png.

**W5 · 8** (O 8, C 8). *Strength:* Uzur-Tor is the brief kept: the
mountain on the skyline stands up and the fight ranges over the Pilgrim
Road, Wormgrave and the open sand across legs, chest and crown, with
traveling leg cores (four of five manual bow shots landed on the left
foreleg core). The Cantor is a four-armed choir automaton with an
arena-wide baton sweep, Rusk has his own charge lane, named moves and an
unseat, and Old Clatter announces its plate work. *Weakness:* The crown
climb is rough: the room's boss bot fell off it four times in three
minutes with the camera on bare rock, and in the other run the crown
prompt showed only after a debug turn of the courier. Both boss runs
were reached by debug jump or staged travel and finished with the room's
bots and debug heals; at level Rusk and the Cantor died fast, some named
hunts were hard to close without staging, and full wins for all nine are
open. *Evidence:* O/frames/boss-a-sheet.jpg, cantor-sheet.jpg,
rusk-sheet.jpg, O/clips/boss-a.mp4, boss-b.mp4, O/shots/p-boss-b21.jpg;
C/clatter-close-landscape.png, cantor-desktop-combat.png,
finale-run/manual-uzur-shot.png, finale-run/manual-uzur.json,
finale-run/uzur-crown-play.png, finale-run/heart-strike.png.

**W6 · 7** (O 7, C 7). *Strength:* Each differs: Caravan Under Attack
(smoke, approach and defense clocks, four timed directions, wagon
health, two repairs), Sandstorm Front (brace, survive 90 s, hunt two
storm-born rares), a parchment bounty board of named kills and
repeatable notices, nine named hunts, three contracts from Nettle and
Brask, and the Marrow Spire hold. *Weakness:* Hunts were sampled as
single exchanges and board acceptance; full retries, turn-ins and most
contracts are unverified (the room lists both as open). Some bounties
boil down to repeating a familiar kill or collecting a set number of
drops, and one caravan run failed because the camel snagged. *Evidence:*
O/shots/p-camel-mount.jpg, p-storm2.jpg, O/w9.log 634-907 s,
M/hud/bounty-board-p.jpg; C/caravan-final-flank.png, caravan-wheel.png,
bounty-accepted.png, hunt-exchanges.log;
R/docs/look/critic/r48/README.md.

**W7 · 8** (O 8, C 8). *Strength:* Whip-climbs up rock lips (four lash
catches up Farseer), the watch-post chute and the Razor slip-face slide
through Threadneedle Arch, the Dry Run camel race, hooking and riding
the Singer, the range with paper kites, the Undercroft chime puzzle with
a journal sketch after a failed try, and vistas: different inputs with
usable terrain and clear payoffs. *Weakness:* The slide drops to a walk
after about a second unless re-pressed, so the launch is modest, and
packed lines are narrow enough that overshooting a switchback sends the
player down the whole slope. The chimes gave no in-world hint of the
order before the first failure, and the full chime solve was seen only
after a debug jump. *Evidence:* O/frames/slide-sheet.jpg,
singer-sheet.jpg, O/shots/p-whipclimb1.jpg, p-kite.jpg, p-chimes2.jpg;
C/farseer-summit.png, lash-ascent.png, chute-slide.png,
dry-sister-gate.png, razor-surf.png, undercroft-hall-play.png.

**W8 · 7** (O 6, C 8). *Strength:* Exploring pays in ordinary play: the
Cradle rubbing, a roadside shard, an east-road cache (44 marks) and four
vistas (the watch-post gave +96 XP and a Discovered banner) all paid out
in one earned 15 minutes, and the Journal keeps a Discoveries page. The
room counts 72 physical finds (shards, tablets, caches). *Weakness:* The
other fresh 15-minute run found no cache or shard and saw no hint toward
one, so finds are there but not clearly signposted. One ash-edge cache
is harder to reach than its map position suggests, and the deep item
sets and assembled Voice are only documented in the room's evidence.
*Evidence:* C/cradle-rubbing-found.png, east-road-cache-approach.png,
east-road-cache-open.png, farseer-summit.png, opening-trace.json;
O/shots/p-lash-after.jpg, p-journal.jpg; M/features/cache-p.jpg,
cache-d.jpg.

**W9 · 7** (O 7, C 7). *Strength:* Two runs agree it ebbs and flows: 20
to 23 notices in 15 minutes (one per 39-45 s), 16 to 40 interactions
(one per 22-55 s) and four to six set pieces (Lastwater, whip-climb or
watch-post, the race, the caravan event, the sandstorm), with clean
stops such as Bone Road Camp. *Weakness:* Notices run at or just below
the 20-40 s bar. There are dead stretches: a respawn walk (188-257 s), a
looping route in the erg (835-885 s) and a 144 s notice gap while
sorting out the rescue; interactions bunch in town and in waves, with up
to 62 s between some. *Evidence:* W9 table below; O/w9.log;
C/opening-trace.json, first-fifteen-end.png, caravan-rescued.png.

**W10 · 5** (O 5, C 6). *Strength:* Roads are marked with pennants and
stakes, the HUD names every turn ('Walk Patience through the pen gate',
'Stay on the packed Bone Road'), the Chart offers different rider and
foot paths and says 'round the obstruction', and the watch chute, east
approach and windward shoulder carried the player where they said on the
packed line. *Weakness:* The camel stuck on Lastwater's wall and pots
until the caravan happening failed; in the erg the route diamond looped
for 50 s with the distance growing from 87 to 152 m; the first
south-wall gap invites a wrong approach; the foot route to Old Clatter
led onto a loose bank that slid the courier back to the same shelf under
Finback pressure; Nettle's marker sits behind a wall, and the tempting
watch-post drop costs 80 of 145 HP. *Evidence:*
O/shots/p-caravan-attack.jpg, p-happening-fail.jpg, p-chart-erg.jpg,
p-nettle.jpg, O/w9.log 672-862 s; C/lastwater-entry.png,
east-market-entry.png, razor-recovery.png, hunt-no-mounted-route.png,
clatter-foot-circuit.png.

**W11 · 7** (O 7, C 8). *Strength:* All three are there: a timer (0:51,
approach and defense clocks), fail branches (wagon health falling; the
race failure seen), and signals from afar ('Reach the smoke · 103 m E';
'A brown wall is crossing the zone'). The storm starts on its own with a
preparation window and two rare roles, and a rescue was won by cutting a
trace and bracing the wheel twice. *Weakness:* When the caravan timer
ran out the line simply vanished from the tracker with no outcome shown.
A report can sit below the main job without changing the compass, so a
first-time player has to find the bearing in a second panel. *Evidence:*
O/shots/p-camel-mount.jpg, p-camel-ride2.jpg, p-happening-fail.jpg,
p-finback1.jpg; C/storm-front.png, caravan-smoke.png, caravan-trace.png,
caravan-wheel.png, caravan-rescued.png, race-steep-bank.png.

**W12 · 8** (O 8, C 8). *Strength:* Its pillars are its own and
delivered: sand is a route, cover and a creature's weapon; hook a worm
the size of a train and ride it, crack a whip to climb, surf the Razor,
and fight the mountain that was on the skyline from the first step.
*Weakness:* The two biggest moments are let down by framing (the
Sleeper's rise behind a parked wagon, the crown climb in rock) and by
friction: a player can lose the good line on an ordinary dune and spend
more time recovering than surfing. Both moments were reached only via
debug jumps or a staged Chapter 9 save. *Evidence:*
O/frames/singer-sheet.jpg, rise-sheet.jpg, boss-a-sheet.jpg;
C/razor-surf.png, finale-run/mountain-wake-play.png,
finale-run/singer-hooked.png, finale-run/singer-pursuit-play.png,
finale-run/manual-uzur-shot.png.

### M: Good and fun MMO

**M1 · 7** (O 8, C 7). *Strength:* Named adventurers and vendors walk
jobs between the well, gates and camps; caravans move on the roads;
happenings start without you; the Road Channel answers 'Where can I
help?' with a pinned place; Nara joined and stayed with the courier.
*Weakness:* There is no async presence of other players (ghosts, notes,
shared history), only authored travellers in a solo world. The channel
is quiet (one message in 45 s) and its scripted replies are narrow.
*Evidence:* O/shots/p-chat.jpg, p-road-6.jpg, p-start-00.jpg;
C/lastwater-market.png, road-reply.png, nara-companion-offer.png,
nara-on-road.png, caravan-rescued.png.

**M2 · 6** (O 7, C 6). *Strength:* Levels come from kills and quests (L1
to 2 at 3 min, L3 at 10, L4 by 15), level boxes are con-coloured in five
bands (an L7 strider shows red to an L4), the Chart shows region bands
(Great Erg 2-6, Wormgrave 5-9, Redwall 10-13), and the shop and board
gate by level. *Weakness:* Givers carry a small check or pin, not grey
or yellow '!' by level, so the rubric's giver rule is missed. The
opening levels lean on story and event rewards more than kills.
*Evidence:* O/shots/p-chart.jpg, p-rare-fight2.jpg, p-shop.jpg,
p-nettle.jpg; C/opening-trace.json, strider-counter.png,
bounty-board.png, shop-portrait.png.

**M3 · 8** (O 8, C 8). *Strength:* Lastwater has the warden, the
whip-maker, the arms shop, the drover's stable, the archivist, a
waterseller and a clerk with hunt posters, all within a minute's walk
and each with a voice; one circuit returns loot, takes a contract and
spends what the road paid. *Weakness:* Several givers stand behind
walls, fences or canvas or in a crowd, so the talk prompt goes to the
wrong person until you face exactly, and a stall can show its vendor
while keeping its usable side out of reach. A new arrival circles before
finding some services. *Evidence:* O/shots/p-tamsin.jpg, p-shop.jpg,
p-hask.jpg, M/hud/bounty-board-p.jpg; C/lastwater-market.png,
shop-portrait.png, bounty-accepted.png, dry-run-offer.png,
gut-and-glass-npc.png.

**M4 · 8** (O 8, C 8). *Strength:* Accept, track, follow or stop
tracking, turn in, dialogue choices with follow-up topics, buy, sell,
sell-all-materials, buy back, craft and chat replies all worked; Journal
selection and a Chart service pin both changed what the player followed.
*Weakness:* The talk prompt stays at opacity 0 until the hero faces the
NPC, and F once opened Hask's shop instead of his quest line. The board
has nested dialogue pages before a poster can be taken, and tracking is
hard to read when a route pin, a timed event and an unrelated job
compete. *Evidence:* O/shots/p-shop-sell.jpg, p-shop-bought.jpg,
p-journal.jpg, p-brask-menu.jpg, p-hask.jpg; C/journal-track-hunt.png,
road-reply.png, shop-buyback.png, chart-route-to-brask.png,
earned-garb-compare.png.

**M5 · 7** (O 7, C 7). *Strength:* Drops (plates, a spear, a mallet),
marks, level-gated upgrades with a worn-versus-selected table, crafting
and stable gear: 79 marks became 445 after kills, a storm and a rescue;
selling materials bought a +19 DPS sabre at minute 9, and 210 marks on
Saltcutter's Layers bought visible health and defence. Sell and buyback
both cost 15 for five plates. *Weakness:* A long sink is not shown and
the room's own economy check (L19) is open. The early 130-mark weapon
stayed out of reach after a sale while a found mallet already beat it.
*Evidence:* O/shots/p-shop.jpg, p-shop-bought.jpg, O/w9.log 565-590 s;
C/shop-portrait.png, shop-buyback.png, earned-garb-compare.png,
earned-wardrobe.png, caravan-rescued.png.

**M6 · 7** (O 7, C 8). *Strength:* In 15 minutes both runs fought,
gained two or three levels, moved from a worn scimitar to looted or
bought weapons and a purchased coat, got the bow, whip and camel and a
chapter card; one run ended at Bone Road Camp on a saved wagon and fresh
finds, a clean payoff. *Weakness:* The other run's session ended on a
failed happening and a route loop in the erg rather than a clean stop.
Following only the early story repeats the same town errands before the
fight-and-spend loop comes together. *Evidence:* O/w9.log,
O/shots/p-ch3.jpg; C/opening-trace.json, caravan-rescued.png,
earned-wardrobe.png, first-fifteen-end.png.

**M7 · 6** (O 6, C 7). *Strength:* Telegraphs are first class: named
moves ('TURNING CHARGE', 'HEEL STAMP'), directional captions ('A jackal
gathers to leap · left', '· behind'), ground cones, weak points and an
unseat; a strider charge can be dodged and countered, Finback wakes read
apart from swings, and a death names its killer and how to avoid it.
*Weakness:* Three attackers at once (an L8 strider and two jackals)
killed a new hero at minute 3, against the two-attacker rule; dune rays
at L3 were hard to hit with the bow and lethal, and wild enemies plus an
event feel heavier than the count. Steep banks and ribs hide tells, and
at level the bot-run elites and bosses posed little threat. *Evidence:*
O/frames/rusk-sheet.jpg, O/shots/p-rare-fight2.jpg, p-ray-shoot.jpg,
p-death-screen.jpg, O/clips/golems.mp4; C/wreck-turn.png,
strider-counter.png, clatter-foot-circuit.png,
cantor-desktop-combat.png.

**M8 · 6** (O 7, C 6). *Strength:* A brisk run (~6.5 m/s) that answers
quickly on packed ground, the whip pull-up, the slide (satisfying to
link at the watch-post), the camel's gallop on the road and the Singer
are all different ways to move. *Weakness:* The camel walks at ~3.3 m/s
unsprinted, snags on walls and pots, took several alignments at the pen
gate, and the race was spent fighting slope contact. A loose bank turns
forward input into a downhill slide while the camera drifts, a 26 m drop
costs 80 HP, and the slide ends after a second. *Evidence:*
O/shots/p-whipclimb1.jpg, p-caravan-attack.jpg, p-drop.jpg,
O/frames/slide-sheet.jpg; C/chute-slide.png, camel-market-ride.png,
camel-gate-align.png, race-steep-bank.png, razor-heel-contact.png.

**M9 · 8** (O 8, C 8). *Strength:* the camera rule (third person, first person while the bow is drawn) is kept: drawing the bow or rifle
goes first person with arms, crosshair and draw-and-release, holstering
and melee return to third person, the touch HUD has an aim toggle, and
on desktop two real right-clicks showed aim stays on after release and
toggles off on the next click. *Weakness:* The rifle asks the player to
let the draw settle before aim input takes effect, and on steep shots
the first-person reticle can sit over the summit lip until the courier
edges closer. *Evidence:* O/shots/p-bow-draw.jpg, p-kite.jpg,
O/frames/boss-a-sheet.jpg; C/bow-portrait.png,
desktop-camera-toggle.log, desktop-ads-on.png, desktop-rmb-toggled.png,
proving-near-hit.png.

**M10 · 7** (O 8, C 7). *Strength:* Coverage is broad: 13 score states
(title, explore, town, combat, elite, dungeon, singer, storm, boss wake,
boss, boss final, victory), 252 effects with 534 variants, 7 ambience
beds (wind, water, market, cave), cues for footsteps, threats, the
Singer and the mountain, and directional sound captions; a separate boss
state was seen during the Cantor. *Weakness:* Scored on coverage only:
the sound, mix, impact and handset playback are unheard until Jake
listens, and it is all procedural synthesis. No played capture can back
more than coverage, so the merge holds it at 7. *Evidence:*
R/docs/look/audio-inventory.md, M/trailer/README.md;
O/shots/p-fight1.jpg; C/cold-boot.json, cantor-desktop-combat.png.

**M11 · 7** (O 8, C 7). *Strength:* A 36-minute day (dawn to night seen
in play), the sandstorm front as weather with a residual site, and
reasons to return: repeatable bounties, named hunts, Dry Run times,
physical finds left behind, companions and a postgame ('The roads are
yours'). *Weakness:* No resets or meta clock beyond the day were seen,
the return options are mostly replays and collections in the same zone,
and how long repeat rewards stay worth it is unverified. *Evidence:*
O/shots/p-ending.jpg, p-storm2.jpg; C/erg-storm.png, dry-run-offer.png,
first-fifteen-end.png; M/zone/erg-night-d.jpg;
R/docs/look/critic/r48/README.md.

**M12 · 7** (O 7, C 7). *Strength:* Both reviewers would play another
zone: the town work, field discoveries, the rescue, riding the Singer
and choosing a core shot under a moving mountain carry it. *Weakness:*
The joy depends on fixing friction: re-aligning gates, recovering on
loose banks and closing past obstructed frames would wear thin. Both
boss runs were boosted (debug jump, room bots, staged travel and debug
heals), and the room's bot failed the climb. *Evidence:*
O/clips/boss-a.mp4, boss-b.mp4; C/caravan-rescued.png,
clatter-foot-circuit.png, finale-run/singer-pursuit-play.png,
finale-run/ending.png.

### A: Animated, detailed

**A1 · 8** (O 8, C 8). *Strength:* A hooded courier with a detailed
face, goggles, a tied scarf and layered belts, a clear fabric outline
and strong blue-and-gold contrast; new garb, pauldrons, the maul and the
loaned long gun all show on the playing model and in the Pack.
*Weakness:* The silhouette barely changes across most gear, which reads
through colour more than fit, and first-person fingers and fabric look
plainer close to the lens. *Evidence:* O/shots/p-lash-aim2.jpg,
p-pack.jpg, p-chimes2.jpg; C/watch-view.png, earned-wardrobe.png,
proving-scope.png, heartstone-desktop.png.

**A2 · 6** (O 7, C 6). *Strength:* A strong whip-climb and lash-pull
pose, a slide crouch, distinct jump and landing poses, a ragdoll death,
a ducking ride on the Singer, and a scarf that carries motion through
stops and turns. *Weakness:* Feet and footing are unconvincing on the
Razor bank and at ledge release, a long cast hangs in an awkward
airborne transition before the body settles, and slope foot placement is
listed open by the room (R04). *Evidence:* O/shots/p-whipclimb1.jpg,
p-death-screen.jpg, O/frames/slide-sheet.jpg; C/lash-ascent.png,
razor-heel-contact.png, farseer-stage-two.png, farseer-drop.png.

**A3 · 7** (O 7, C 7). *Strength:* The mallet commits longer and heavier
than the sword, swings carry trails and big numbers, the unseat throws
Rusk, and the first-person bow draws with both hands while the rifle
cycles; hit stops, reactions and deaths read in ordinary fights.
*Weakness:* Hit-stop and hit reactions read weakly at 30 fps, and some
close hits land more through numbers and shake than body contact. A
warden clips into the hero, and a camera locked near rock hides the
swing line. *Evidence:* O/frames/rusk-sheet.jpg, O/shots/p-warden-3.jpg,
p-bow-draw.jpg; C/wreck-combo.png, bow-portrait.png, proving-marks.png,
strider-counter.png, hunt-mother_carrion-exchange.png.

**A4 · 8** (O 8, C 8). *Strength:* Crystal golems, the plated Singer
with teal glow, the ornate four-armed Cantor, the lava-cracked mountain,
a low skitterer, the long wake-fin Finback and a camel-mounted Rusk all
read as distinct silhouettes, Rusk even at the far end of the gate.
*Weakness:* Jackals and striders are simpler, lower-detail animals; rare
variants keep a strong family resemblance; flying ones are hard to read
under the ribs, and dark stone faces read by glow more than shape.
*Evidence:* O/shots/p-golem-3.jpg, p-rare-fight2.jpg,
O/frames/cantor-sheet.jpg; C/wreck-turn.png, singer-cradle-walk.png,
hunt-prism_tyrant-arrive.png, hunt-captain_rusk-arrive.png,
cantor-desktop-combat.png.

**A5 · 7** (O 7, C 7). *Strength:* Attacks are telegraphed and named:
the skitter bite, the jackal's crouch to leap, the strider windup,
Rusk's pass and the Cantor's raised hand before its beam and baton sweep
each have their own anticipation, and the captions agree with the pose.
*Weakness:* Some footwork cuts or slides when the lock pulls close into
rock, and fast flying reactions and hit and death poses are less
specific than the windups; idles were not studied closely. *Evidence:*
O/frames/cantor-sheet.jpg, rusk-sheet.jpg; C/wreck-turn.png,
strider-counter.png, hunt-captain_rusk-arrive.png,
hunt-mother_carrion-exchange.png.

**A6 · 7** (O 7, C 7). *Strength:* NPCs have distinct wardrobes
(turbans, hoods, visors, stoles), faces, profession props and names with
titles; Imra, Brask and Nettle differ in outfit, silhouette and work
setting. *Weakness:* They share one body and similar proportions, lesser
market walkers share facial treatment, and named shopkeepers are easier
to tell apart than incidental walkers. *Evidence:* O/shots/p-tamsin.jpg,
p-road-6.jpg, p-nettle.jpg; C/imra.png, nettle.png, brask-approach.png,
lastwater-market.png.

**A7 · 7** (O 7, C 7). *Strength:* Tamsin and the specialists gesture
through dialogue; walkers move between jobs (refilling, watching the
road); road travellers have routes, can respond or join, and change
state when they follow the courier. *Weakness:* Background routines
repeat and several bystanders make the same simple turns and idles;
reactions to the player were not seen beyond dialogue. *Evidence:*
O/shots/p-tamsin.jpg, p-road-6.jpg; C/lastwater-market.png,
nara-companion-offer.png, nara-on-road.png, archivist-choices.png;
M/features/market-life-d.jpg.

**A8 · 8** (O 8, C 7). *Strength:* The camel has a tasselled saddle and
different walk, trot and gallop silhouettes; the Singer breaches, rolls
its plates, carries the hero and lets its tail cross the frame long
after the head, with distinct hook, climb, steer and leap poses (played
by hand in both runs). *Weakness:* The camel camera hides the gait and
the camel is less convincing pressed against a slope or pen rail; the
Singer's moving plates can hide the courier's feet and hands, and the
Singer was reached only after a debug jump or a staged save. *Evidence:*
O/shots/p-camel-mount.jpg, O/frames/singer-sheet.jpg;
C/camel-market-ride.png, race-steep-bank.png, finale-hook/blocker.jpg,
finale-run/singer-real-saddle.png, finale-run/singer-leap-play.png.

### U: UI and HUD

**U1 · 8** (O 8, C 8). *Strength:* The hero stands in the live world
below tall cliffs under a serif 'Signal Dunes' and 'Something under the
sand is singing', so the title is the same game as the first step;
Continue shows chapter, level and date. *Weakness:* Only New Game,
Continue and Settings; no credits or extras. The portrait title spends a
large block on sky with little room for long copy. *Evidence:*
O/shots/p-title.jpg, p-title-continue.jpg, d-title.jpg;
C/title-portrait.png, cold-continue.jpg.

**U2 · 8** (O 8, C 8). *Strength:* The loading screen shows location art
behind a lore line, a 'trace the sand' toy and named tasks ('Finding
firm ground'); about 5.6 s to playable here, and it held up on a
cache-disabled run (title markup at 4.91 s). *Weakness:* The 1.9 MB gzip
(5.3 MB raw) kit chunk will be slower on a phone, and the progress label
only says roughly where the wait goes. *Evidence:* O/shots/p-loading.jpg
(boot log world 3105 ms); C/loading.png, cold-boot.json.

**U3 · 6** (O 7, C 6). *Strength:* At rest the phone HUD is minimal:
menu, compass with place name, one quest chip, one toast slot and thumb
buttons, changing for mount, flare, weapon and fight; off-screen
captions answer a real question. *Weakness:* In fights directional sound
captions fill the screen middle every few seconds, and a tracker, event
card, target or boss bar, warning and toast compete with the action; HP
hung around in several safe scenes, against 'HP only in combat', and
context skills add density as the game goes on. *Evidence:*
O/shots/p-start-00.jpg, p-fight1.jpg, p-storm2.jpg,
O/frames/boss-a-sheet.jpg; C/wreck-turn.png, lastwater-approach.png,
storm-rare-fight.png, caravan-low-health.png, cantor-portrait-hud.json.

**U4 · ?** (O ?, C ?). *Strength:* Measured in emulation only. Portrait
402x874: stick bottom left, strike bottom right (68-73 px) with five or
six round pads around it (53 px secondaries, seven painted pads in the
Cantor fight), menu top left, compass top centre, chip under it;
landscape 874x402 uses the same slots, the strike near 18% of height.
Hit tests at five points were clear and simultaneous stick and Strike
registered in landscape; no overlaps seen, and the boss bar and
happening panel never hit the chip. *Weakness:* Real reach, grip,
interruptions and safe-area behaviour on a handset are unmeasured, so
the row stays `?` under the rubric. Context and tells can still take
much of the sightline even with clear pads. *Evidence:*
O/shots/p-start-00.jpg, l-hud-town.jpg, l-hud-combat.jpg;
C/cantor-portrait-hud.json, cantor-landscape-hud.json,
landscape-native-controls.json, race-steep-bank.png.

**U5 · 8** (O 8, C 7). *Strength:* Desktop at 1440x900 has a full action
bar with key labels and role-driven actions, an HP orb with level, a
parchment minimap with region and facing, a log and a target frame with
con level; no HUD rectangles overlapped in the Cantor and Uzur-Tor
samples. *Weakness:* The log sits low left over the world, there are no
party or buff frames, the bar reaches ten buttons once skills unlock,
and large text and the busiest alerts were not measured. *Evidence:*
O/shots/d-hud-explore.jpg, d-hud-combat.jpg;
C/desktop-minimap-market.png, desktop-heartstone-hud.png,
cantor-desktop-hud.json, finale-run/uzur-desktop-pressure.png.

**U6 · 6** (O 6, C 6). *Strength:* The desktop minimap is readable:
parchment, nearby terrain, dots for people and pins, region name, facing
and time. The phone compass, bearing diamond and world waypoints are
easy to check on a straight walk. *Weakness:* Portrait and landscape
phone have no minimap, only the compass, so an off-axis entrance and a
nearby wall gap needed the modal Chart to tell apart. *Evidence:*
O/shots/d-hud-explore.jpg, p-start-00.jpg; C/desktop-minimap-market.png,
salt-road-portrait.png, landscape-explore.png, chart-portrait.png.

**U7 · 8** (O 8, C 8). *Strength:* A parchment Chart with contours, fog,
a legend, region level bands, zoom, search, pins, a service list, every
discovery listed and the tracked goal routed ('318 m by route · Join the
marked Bone Road'); Brask was found by search and its route used round a
walled approach. *Weakness:* Single-zone room, so capped at 8. The
compass can point at an intermediate turn that takes tries to read from
a near wall, and the plotted foot route to Clatter crosses a
false-feeling steep approach. *Evidence:* O/shots/p-chart.jpg,
p-chart-town.jpg, p-chart-erg.jpg; C/chart-portrait.png,
chart-route-to-brask.png, journal-track-hunt.png,
clatter-foot-circuit.png.

**U8 · 7** (O 7, C 8). *Strength:* One Character and Pack sheet shows a
rotatable courier, stats, five equip slots, a 40-slot bag with sort,
item art and side-by-side worn-versus-selected damage, reach and crit;
earned and loaned gear equip there and show in play. *Weakness:* Bag
icons are generic (one dagger for every blade) and the bag is a large
empty grid; on portrait the comparison falls below the fold, and the
model frame is empty during a visible lazy-load. *Evidence:*
O/shots/p-pack.jpg, p-shop.jpg; C/pack-compare.png, earned-wardrobe.png,
earned-garb-compare.png.

**U9 · 7** (O 8, C 7). *Strength:* The chip shows the next step with a
count, the diamond names the next turn, and the Journal reads as
chapters with the why of each step, gated offers, the active hunt and
the live action; a followed hunt or Chart pin changed the route, and
Proving progress survived a death. *Weakness:* Route instructions
flipped in the erg and the in-world diamond's distance disagreed with
the chip. A tracked pin can hide a main or event bearing until managed,
and the Razor and sightline objectives take trial and error. *Evidence:*
O/shots/p-journal.jpg, p-road-4.jpg, O/w9.log; C/journal-portrait.png,
journal-track-hunt.png, chart-route-to-brask.png, proving-last-hit.png.

**U10 · 7** (O 8, C 7). *Strength:* Chat is an unread badge on the menu,
opening a Road Channel with reports, companions, a combat log and six
one-tap replies (one gave a useful gate pin); the shop buys, sells and
buys back in a tap with a legible comparison. *Weakness:* The badge sits
on the menu and does not say it is chat, and chat needs the pause menu
and authored replies. On portrait shop details and controls can sit on
opposite sides of a scroll, and a market conversation adds a layer
before the racks. *Evidence:* O/shots/p-chat.jpg, p-shop-sell.jpg,
p-firstsight.jpg; C/pause-portrait.png, road-reply.png,
shop-portrait.png, shop-buyback.png.

**U11 · 7** (O 7, C 7). *Strength:* Hints come once in the toast slot
and teach move, attack and recovery in context, then a real training
load, posts and kites for the next verbs; no debug chrome in normal
play. *Weakness:* On the emulated phone hints said 'LMB' and 'RMB'
(device detection, not a real phone), and switching input devices gave a
keyboard hint on touch controls. Repeated route wording adds little when
a slope is retried. *Evidence:* O/shots/p-start-07.jpg,
p-lash-crack.jpg; C/salt-road-portrait.png, first-sight.png,
nettle-load.png, bow-portrait.png.

### P: Polished, no slop

**P1 · 7** (O 7, C 7). *Strength:* No grid floors, stencils or grey
stand-ins anywhere either reviewer went; rigs, fabric, set pieces and
menu art are authored, and weapon and relic plates in the Pack have
their own art. *Weakness:* Some flat, untextured-looking slabs remain:
town perimeter wall faces and the road-gate pillars; some combat-only
surface masks are schematic, and wall backs are less finished than busy
paths. *Evidence:* O/shots/p-lash-crack.jpg, O/frames/orbit-montage.jpg;
C/lastwater-entry.png, lastwater-market.png, pack-compare.png,
wreck-turn.png.

**P2 · 7** (O 7, C 7). *Strength:* One art style from title to credits:
signal colours, brass, layered stone and woven cloth recur from gear to
buildings to menus, and caches and rubbings put detail into ordinary
walks. *Weakness:* The Undercroft walls and the glass trees are a notch
below the rest, close first-person fittings and the far sides of rock
and cloth are simpler, and some corners look unfinished in motion.
*Evidence:* O/shots/p-undercroft-0.jpg, d-hud-explore.jpg;
C/bow-portrait.png, chute-slide.png, lastwater-market.png,
cradle-rubbing-found.png.

**P3 · 7** (O 7, C 6). *Strength:* Six-way orbits at the Salt Road gate
and in Wormgrave hold, with dunes and mesas on every side; views round
the well, the repaired wagon and ledge routes have readable props from
more than one side. *Weakness:* The gate is two bare pillars with
banners, far dunes are smooth, and the wall gap and some dune edges lose
the care of the main view; no reviewer orbited every district.
*Evidence:* O/frames/orbit-montage.jpg; C/lastwater-entry.png,
clatter-foot-circuit.png, caravan-trace.png.

**P4 · 5** (O 5, C 5). *Strength:* Bodies stand on terrain, falls and
the whip pull behave (a measured 55.3 m Farseer fall killed the courier
with a working recovery), the ragdoll lies right, and the caravan wheel
and trace change state physically. *Weakness:* The camera clips into
golems, ribs and the boss's rock; a warden clips into the hero; the
camel snags on walls and pots; a loose bank trapped forward motion while
Finbacks attacked; the boss bot was shrugged off the crown four times.
*Evidence:* O/shots/d-hud-combat.jpg, p-warden-3.jpg,
p-caravan-attack.jpg, p-boss-b21.jpg; C/farseer-drop.png,
caravan-wheel.png, race-steep-bank.png,
hunt-mother_carrion-exchange.png.

**P5 · 7** (O 8, C 7). *Strength:* No page errors over about two hours;
deaths respawn after 3.2 s; production saved, died, restored and loaded
Continue; the earned run kept materials, quests and companion through
transitions. *Weakness:* Near soft locks: the erg route loop,
repeated-slide traps at terrain edges, and the crown prompt that
appeared only after a debug turn of the courier on the final Lash
landing; the lash tutorial grabbed a cliff ledge instead of the load's
loop. *Evidence:* O/shots/p-lash-after.jpg, p-title-continue.jpg,
O/w9.log 425 s; C/opening-trace.json, cold-boot.json,
clatter-foot-circuit.png, finale-run/crown-facing-gate.png,
finale-run/continue-state.json.

**P6 · ?** (O ?, C ?). *Strength:* Headless Chromium on an M5 Max capped
at 30 fps: p50 and p95 33.3-33.4 ms, max 50 ms; 124 frames in 4.20 s at
camp; 114-128 draw calls and 330k-530k triangles at ?q=2; JS heap
355-400 MB fresh, once 1.46 GB after a long session of debug jumps and
reloads; kit chunk 5.3 MB (1.94 MB gzip). *Weakness:* Not the phone: no
device frame rate, thermals or input lag, and the cap and a second
review on the same Mac mask headroom. Stays `?` until Jake plays it on a
phone. *Evidence:* O/perf.js readings; C/cold-boot.json, build.log;
R/docs/look/critic/r53/README.md.

**P7 · 6** (O 6, C 7). *Strength:* Two fresh hand runs from level 1 with
no forged save reached chapter 3 and an earned camp save, and Continue
restored them; every death (five across both) respawned cleanly. From
the room's earned Chapter 9 save one reviewer saw the Heart, the fall,
three epilogue talks, the ledger and credits, then reloaded into level
15 free roam. *Weakness:* Neither reviewer reached the ending unaided:
one used the room's debug jump and bots for the boss (the bot failed the
crown climb), the other the room's pilot, staged travel, two debug heals
and a debug turn to show the crown prompt. The room says its own earlier
full run stopped in the leg fight, so a continuous level 1 to boss run
is unproven. *Evidence:* O/w9.log, O/shots/p-death-screen.jpg,
O/clips/boss-b.mp4; C/opening-trace.json, cold-boot.json,
finale-run/crown-facing-gate.png, finale-run/heart-strike.png,
finale-run/ending.png, finale-run/credits.png,
finale-run/continue-state.json; R/docs/look/critic/r52/README.md.

## W9 timings

Game clock, tool pauses left out; loot, chat and repeat toasts are
not notices.

| Measure        | Opus run          | Codex run          | Bar          |
|----------------|-------------------|--------------------|--------------|
| Notices        | ~20, one / ~45 s  | 23, one / 39 s     | one / 20-40 s|
| Interactions   | ~16, one / ~55 s  | 40, one / 22 s     | one / 1-2 min|
| Set pieces     | 4, one / ~4 min   | 6, one / 150 s     | one / 5-15 m |
| Dead stretches | 188-257 s respawn | widest notice gap  | none         |
|                | walk; 835-885 s   | 144 s (rescue)     |              |
|                | erg route loop    |                    |              |

Opus run, notable beats (game seconds, new game at ~40):

| Time    | Kind         | What                                      |
|---------|--------------|-------------------------------------------|
| 40      | notice       | Salt Road camp, mountain, caravan         |
| 55-87   | interaction  | Four skitterers at the wreck              |
| 131     | notice       | First Sight discovered                    |
| 152-188 | interaction  | Rare, jackals, L8 strider; level 2; death |
| 188-257 | dead stretch | Respawn at camp, 200 m empty road         |
| 257-280 | set piece    | Lastwater gate, Chapter 2 card            |
| 425-463 | set piece    | Whip-climb, Lastwater Watch vista         |
| 565-590 | interaction  | Shop: sell, buy sabre                     |
| 634-727 | set piece    | Caravan Under Attack (failed, camel snag) |
| 835-885 | dead stretch | Route diamond loops                       |
| 885-940 | set piece    | Sandstorm Front                           |

Codex run, by five-minute window (game clock from the wreck):

| Window     | N  | I  | S | Beats                                   |
|------------|---:|---:|--:|-----------------------------------------|
| 0:00-4:59  |  9 | 16 | 3 | Wreck, Imra, First Sight, Lastwater,    |
|            |    |    |   | watch-post, mount, race start           |
| 5:00-9:59  | 11 | 10 | 2 | Dry Sister, race fail, storm, Razor,    |
|            |    |    |   | Bone Road Camp, Cradle rubbing          |
| 10:00-15:00|  3 | 14 | 1 | Rescue won, armour bought, cache,       |
|            |    |    |   | Farseer, camp return                    |

## Top five strengths

1. Signature moments built and playable: hook and ride the Singer,
   whip-climb, surf the Razor, fight the mountain across the zone with
   core shots and a climb (W7, W12, W5).
2. Lastwater: a dense, lit, living hub with every service (warden,
   whips, arms, stable, archivist, board), good writing and a working
   buy, sell and buy-back loop (M3, M4, G2).
3. The look: a Dune palette with real light, a first frame with the
   mountain on the skyline, and six biomes that read at a glance (G1,
   G3, G5).
4. The caravan rescue and the sandstorm: timers, fail branches, signals
   from afar and storm-born rares give the road jobs of its own (W6,
   W11).
5. A complete UI suite and readable combat: live title and loading, a
   fogged routed Chart, a journal with reasons, a Pack with compare,
   Road Channel chat, named telegraphs, directional captions and the camera rule (third person, first person while the bow is drawn)'s
   first-person bow with a desktop aim toggle (U1, U2, U7, M7, M9).

## Top ten gaps (ranked by how much fixing raises W and M)

1. Traversal snags and route guidance: the camel sticks on Lastwater's
   wall and pots and fails the caravan event; the route diamond loops in
   the erg; the south wall gap and the foot route to Old Clatter lead
   onto loose banks; givers stand behind walls (W10, M8, W11, M3).
2. Early fairness: an L8 strider beside the first road joins jackals for
   three attackers at minute 3; dune rays at L3 are lethal and hard to
   hit; respawn sends you 200 m back (M7, W1, W9).
3. Camera in tight spaces: it clips into golems, Wormgrave ribs and boss
   rock, hides Imra in her first dialogue and sits on the camel's rump
   (G4, P4, M7).
4. The crown climb: the room's bot fell four times in three minutes, the
   view is bare rock, and the crown prompt showed only after a debug
   turn (W5, P7, M12).
5. Happening outcomes and priority: a failed caravan just vanishes; a
   new event should take the compass for a while and say what it cost
   (W11, M1, U9).
6. Busy fight HUD: directional captions in the screen middle, a tracker,
   event card, boss bar, warning and toast at once, and HP in safe
   scenes (U3).
7. The slide and the Dry Run: the slide ends after a second; the race's
   correct line is hard to read at speed and a trough plus steep faces
   turn it into an obstacle search (W7, M8).
8. Fall damage and loose banks: 80 of 145 HP for a drop the view
   invites; banks that turn forward input into a downhill slide (M8,
   W10, A2).
9. Levels and givers: no grey or yellow '!' by level; the opening levels
   lean on story rewards; late elites fall fast at level (M2, M7).
10. Phone minimap, item icons and early town repeats: no minimap on the
    phone, one dagger icon for every blade, and chapter 2 crosses the
    same town several times (U6, U8, W3).

## Fix first

No P criterion scored 0-2. Broken mechanics to fix first:

- The camel snags on Lastwater's east wall and pots on the way to the
  caravan happening, so the timer runs out (W10, W11).
- The route diamond oscillates between 'windward shoulder', 'low sand'
  and 'dune's nose' in the erg, distance growing from 87 to 152 m; the
  foot route to Old Clatter sends the courier back onto the same loose
  shelf under Finback pressure (W10, U9).
- The crown prompt on Uzur-Tor stays hidden after the final Lash landing
  until the courier faces it exactly (fixed in review only by a debug
  turn), and the room's own bot was thrown off the crown four times (P5,
  P7).
- A failed caravan happening disappears from the tracker with no outcome
  (W11).
- The lash tutorial ('catch the loop') grabs a cliff ledge 26 m up
  instead of the load's loop (P5).
- The talk prompt stays at opacity 0 within 2 m until the hero faces the
  NPC exactly, and F once opened Hask's shop instead of his quest line
  (M4).
- The close camera buries the fight in Wormgrave ribs, golem crystal and
  boss rock (G4, P4).

## Disagreements

No criterion differed by 3 or more. One row is a 2-point gap and two
rows are `?` in both drafts.

| Id  | Opus | Codex | Merged | Settled by                            |
|-----|-----:|------:|-------:|---------------------------------------|
| W8  |    6 |     8 |      7 | Both runs' captures, read by merger   |
| U4  |    ? |     ? |      ? | Rubric: `?` for every lane            |
| P6  |    ? |     ? |      ? | Headless, capped, shared Mac          |

**W8 (6 vs 8, kept 7).** Codex's earned 15 minutes found the Cradle
rubbing, a roadside shard, the east-road cache (44 marks) and four
vistas, with played captures (`C/east-road-cache-approach.png`,
`east-road-cache-open.png`, `cradle-rubbing-found.png`); that shows
exploring pays, so Opus's 6 is too low. Opus's equally fresh run found
no cache or shard and saw no hint toward one, and the rubric asks for
hinted secrets; the cache approach frame shows a ledge marker, not a
hint to the cache. Finds that pay but are not reliably signposted sit at
7.

**U4 (? and ?, kept ?).** The rubric makes U4 `?` for every lane. The
emulated layout both measured (stick, a 68-73 px strike, 53 px
secondaries, seven pads in the Cantor fight, landscape strike near 18%
of height, no overlaps) is in the U4 notes.

**P6 (? and ?, kept ?).** Both measured headless Chromium at a 30 fps
cap on a shared Mac (p50 33.3 ms, 114-128 draw calls, 330k-530k
triangles, heap 355-400 MB); Codex's renderer read only a composite
pass. That is not the phone, so P6 stays open for Jake.

**One-point splits.** Where the drafts differed by one, the merge kept
the score the combined findings support: the lower one where the other
draft added a concrete defect (G2, W1, W10, W11, M1, M2, M6, M7, M8,
M11, A2, U3, U8, U9, U10, P5, P7), the higher one where its played
captures backed it and the other draft found no new defect (G3, W2, A8,
U5, P3), and the coverage-only reading for audio (M10 at 7, since no
played shot can back more). Every score of 8 or more has a played
capture behind it; G5, W5, W12 and A8 rest on play reached by debug jump
or staged travel, which the rows say.

## Launch

The reviewers played a copy of this repo at `2cbb10a` (`git archive`
into a scratch folder, an install there, then `npx vite` on a free
port), at 402x874 portrait with touch and on desktop.

## Verdict

Yes: Signal Dunes is a fun MMO zone at the bar in most of what it shows.
It has its own pillars (sand as route, cover and weapon), a hub worth
living in, a ten-chapter main quest where each chapter teaches a new
verb, a caravan rescue that gives the road a job, and two moments,
riding the Singer and felling the mountain that stood on the skyline
from the first frame, that make someone ask what game this is. What
stops it reading as finished is the in-between: a camel that snags on
walls until a happening fails silently, route guidance that loops in the
erg and strands the courier on loose banks, a camera that buries itself
in ribs, golems and boss rock, three attackers at once on the first
road, and a crown climb that throws the climber off or hides its prompt.
Plainly: neither reviewer reached the ending on an unassisted run. Both
played the first 15 minutes by hand from level 1; the later bands and
the boss came by the room's debug jump and its bots (Opus), or the
room's Chapter 9 save, pilot, staged travel, two debug heals and a debug
turn for the crown prompt (Codex). Phone feel (U4) and phone frame rate
(P6) stay open until Jake plays it on a phone.

```json
{
 "zone": "Signal Dunes",
 "side": "cleanroom",
 "sha": "2cbb10ae537464a17e0d3399ecfb03529de80792",
 "author": "merged",
 "scores": {
  "G1": 8,
  "G2": 7,
  "G3": 8,
  "G4": 6,
  "G5": 8,
  "G6": 7,
  "W1": 7,
  "W2": 8,
  "W3": 8,
  "W4": 8,
  "W5": 8,
  "W6": 7,
  "W7": 8,
  "W8": 7,
  "W9": 7,
  "W10": 5,
  "W11": 7,
  "W12": 8,
  "M1": 7,
  "M2": 6,
  "M3": 8,
  "M4": 8,
  "M5": 7,
  "M6": 7,
  "M7": 6,
  "M8": 6,
  "M9": 8,
  "M10": 7,
  "M11": 7,
  "M12": 7,
  "A1": 8,
  "A2": 6,
  "A3": 7,
  "A4": 8,
  "A5": 7,
  "A6": 7,
  "A7": 7,
  "A8": 8,
  "U1": 8,
  "U2": 8,
  "U3": 6,
  "U4": null,
  "U5": 8,
  "U6": 6,
  "U7": 8,
  "U8": 7,
  "U9": 7,
  "U10": 7,
  "U11": 7,
  "P1": 7,
  "P2": 7,
  "P3": 7,
  "P4": 5,
  "P5": 7,
  "P6": null,
  "P7": 6
 },
 "opus": {
  "G1": 8,
  "G2": 7,
  "G3": 8,
  "G4": 6,
  "G5": 8,
  "G6": 7,
  "W1": 7,
  "W2": 7,
  "W3": 8,
  "W4": 8,
  "W5": 8,
  "W6": 7,
  "W7": 8,
  "W8": 6,
  "W9": 7,
  "W10": 5,
  "W11": 7,
  "W12": 8,
  "M1": 8,
  "M2": 7,
  "M3": 8,
  "M4": 8,
  "M5": 7,
  "M6": 7,
  "M7": 6,
  "M8": 7,
  "M9": 8,
  "M10": 8,
  "M11": 8,
  "M12": 7,
  "A1": 8,
  "A2": 7,
  "A3": 7,
  "A4": 8,
  "A5": 7,
  "A6": 7,
  "A7": 7,
  "A8": 8,
  "U1": 8,
  "U2": 8,
  "U3": 7,
  "U4": null,
  "U5": 8,
  "U6": 6,
  "U7": 8,
  "U8": 7,
  "U9": 8,
  "U10": 8,
  "U11": 7,
  "P1": 7,
  "P2": 7,
  "P3": 7,
  "P4": 5,
  "P5": 8,
  "P6": null,
  "P7": 6
 },
 "codex": {
  "G1": 8,
  "G2": 8,
  "G3": 7,
  "G4": 6,
  "G5": 8,
  "G6": 7,
  "W1": 8,
  "W2": 8,
  "W3": 8,
  "W4": 8,
  "W5": 8,
  "W6": 7,
  "W7": 8,
  "W8": 8,
  "W9": 7,
  "W10": 6,
  "W11": 8,
  "W12": 8,
  "M1": 7,
  "M2": 6,
  "M3": 8,
  "M4": 8,
  "M5": 7,
  "M6": 8,
  "M7": 7,
  "M8": 6,
  "M9": 8,
  "M10": 7,
  "M11": 7,
  "M12": 7,
  "A1": 8,
  "A2": 6,
  "A3": 7,
  "A4": 8,
  "A5": 7,
  "A6": 7,
  "A7": 7,
  "A8": 7,
  "U1": 8,
  "U2": 8,
  "U3": 6,
  "U4": null,
  "U5": 7,
  "U6": 6,
  "U7": 8,
  "U8": 8,
  "U9": 7,
  "U10": 7,
  "U11": 7,
  "P1": 7,
  "P2": 7,
  "P3": 6,
  "P4": 5,
  "P5": 7,
  "P6": null,
  "P7": 7
 },
 "notes": {
  "G1": {
   "s": "The first frame after New Game is the Salt Road camp with Uzur-Tor towering on the right, a caravan on the road and Lastwater's palms beyond: a real wow that reads as its own Dune style, not concept-art slop. The courier's blue coat and gold scarf read against wind-combed sand, and brass fittings, red banners and signal towers carry one vocabulary across town and field; the title puts the hero in the live world under a serif wordmark.",
   "w": "The style thins where the budget went elsewhere: the Undercroft is plain stone blocks, the glass trees are flat-shaded sticks, the road gates are bare pillars. Some close paving and props flatten under midday light, and the first-person hands are simpler than the cloth seen from behind.",
   "e": "O/shots/p-start-00.jpg, p-firstsight.jpg, p-road-6.jpg, p-title.jpg; C/captures/title-portrait.png, salt-road-portrait.png, lastwater-market.png, bow-portrait.png"
  },
  "G2": {
   "s": "Lastwater is dense and right: striped awnings, bunting, lanterns, pottery, a cart-lined entry, a blue-and-ochre mosaic and palms over the well, with NPCs at work. The wreck tells its story through gear left in the sand, the packed chute has ruts and striped guides, and dune ripples, rock strata and the Singer's plates are well textured.",
   "w": "The open erg between sites is mostly bare sand with a few sticks and stakes, and perimeter plaster has little surface variation. The rock layers repeat conspicuously at arm's length, the dungeon walls are a single block texture and the Glass Flats trees are simple.",
   "e": "O/shots/p-road-6.jpg, p-whipclimb1.jpg, p-chimes2.jpg, d-hud-explore.jpg, O/frames/media-biomes.jpg; C/captures/lastwater-market.png, lastwater-entry.png, chute-slide.png, imra.png; signal-dunes-clean-room docs/media/zone/lastwater-plaza-d.jpg"
  },
  "G3": {
   "s": "Warm low sun with soft, long shadows gives the roadside tents and footprints shape; dusk purples sit over the boss fight, Lastwater at night is lantern-lit under stars, the Undercroft has god rays, and the sandstorm pushes the whole frame to brown-orange in a way that suits the event. Light sits things in the world in played frames, not only library ones.",
   "w": "Shadowed dune faces go to a flat dark wall (the Singer dismount frames) and the deepest shade can hide a creature's shape before its telegraph ends. Bright flats and close pillar faces look flat at the same exposure, and the storm haze washes contrast out.",
   "e": "O/shots/p-start-00.jpg, p-ending.jpg, p-chimes2.jpg, p-storm2.jpg, p-singer-ride.jpg, O/frames/boss-a-sheet.jpg; C/captures/salt-road-portrait.png, storm-rare-fight.png, hunt-prism_tyrant-arrive.png; signal-dunes-clean-room docs/media/zone/lastwater-night-d.jpg"
  },
  "G4": {
   "s": "The authored views are framed: First Sight opens from a low wreck into a tall skyline, the Razor's crest sits above Threadneedle Arch, the watch-post looks over the erg, and Red Gate's banners and narrow slot pull the eye to Rusk's approach.",
   "w": "In play the camera often fails: a pole and feather fill the rare fight, a golem's crystal slab fills the desktop combat frame, a Wormgrave rib takes most of the Mother Carrion view, Imra is hidden behind a tent frame in her first dialogue, the camel camera sits on the rump, a slope fills the frame as the courier turns at its foot, and the boss crown climb shows only rock.",
   "e": "O/shots/p-razor-top.jpg, p-watch-vista.jpg, p-rare-fight.jpg, d-hud-combat.jpg, p-dialog-imra.jpg, p-ride7.jpg, p-boss-b21.jpg; C/captures/first-sight.png, hunt-captain_rusk-arrive.png, race-steep-bank.png, hunt-mother_carrion-exchange.png"
  },
  "G5": {
   "s": "Each place reads at a glance: gold erg dunes, the palm-and-mosaic oasis town, Wormgrave's grey ribs and arches, the white cracked Glass Flats with teal glass, Redwall's red mesas and carved slot, and the tall blue-lit pillared Undercroft that changes scale and material underground.",
   "w": "Wormgrave and the erg share a sand floor and blur at their border, the Sleeper's Shadow and open sand are close cousins, and long sandy stretches between districts share one palette. The later biomes were seen in play only after debug jumps or staged travel, not reached on foot.",
   "e": "O/frames/media-biomes.jpg, O/shots/p-golem-3.jpg, p-undercroft-0.jpg, p-rusk-0.jpg; C/captures/razor-crest.png, hunt-mother_carrion-arrive.png, hunt-prism_tyrant-arrive.png, hunt-captain_rusk-arrive.png, undercroft-hall-play.png"
  },
  "G6": {
   "s": "Sand sprays off the slide, swing and lash trails and big numbers land, Finback wakes give the sand real movement with a crest before contact, the sandstorm is a real wall of haze, camel dust matches the place, the mountain's lava cracks glow, cores shatter in blue and the Heart's beam crowns the finale.",
   "w": "Some tells are crude: a huge flat orange wedge with a zig-zag edge covers the screen centre for the finback, red ground decals are plain shapes, and large orange combat masks carry more weight than the animation under them. At close range a wake can cover the terrain cue.",
   "e": "O/frames/slide-sheet.jpg, boss-a-sheet.jpg, O/shots/p-storm2.jpg, p-golem-6.jpg; C/captures/singer-cradle-walk.png, erg-storm.png, chute-slide.png, desktop-heartstone-hud.png; signal-dunes-clean-room docs/media/clips/sandstorm-rolls-in.mp4"
  },
  "W1": {
   "s": "The hook is immediate: a broken caravan, 'Something came up under the lead camel', a mountain on the skyline and four skitterers 10 m away with a tracked chip that get the player swinging in seconds. Imra gives a reason to pick up water, and Lastwater is in sight down the road, reached in four quest steps.",
   "w": "At minute 3 an L8 Horned Strider (aggro 24 m) by the first road joined two L3 jackals and killed an L1-2 hero, and the respawn put the player back at the wreck for a 200 m walk. An early cue points close to a decorative wall gap, so the south entrance took the Chart and circling, and the repeated returns to Brask slow the next chapter.",
   "e": "O/w9.log 40-268 s, O/shots/p-start-00.jpg, p-rare-fight2.jpg, p-death.jpg; C/captures/wreck-fight.png, imra.png, first-sight.png, lastwater-entry.png, opening-trace.json"
  },
  "W2": {
   "s": "Ten main chapters across six biomes, a twelve-step dungeon, 12 side quests, 17 bounties with 9 named hunts, two happenings, a hub and four road gates for levels 1-15. The earned route alone held a wreck, a working town, slopes, a camp checkpoint, cave-sized bones, a moving road event and a shooting perch.",
   "w": "The stretches between sites are thin (200 m of open sand on the first road) and a small map can still have long lines round a steep face or town wall. The room's own finale record shows the assisted journey at 26 m 35 s of play, short for fifteen levels; both reviewers saw chapters 4-10 only through debug jumps, staged travel or a Chapter 9 save.",
   "e": "O/w9.log (G.quests.allDefs dump), O/frames/media-biomes.jpg; C/captures/opening-trace.json, watch-view.png, caravan-trace.png, farseer-summit.png, hunt-prism_tyrant-arrive.png, undercroft-hall-play.png; signal-dunes-clean-room docs/look/critic/r52/README.md"
  },
  "W3": {
   "s": "The main quest is a real line from Dead Air to The Long Signal, each chapter a different verb (whip, bow, camel, surf, worm, cores, unseat, chimes, climb), built through a loose load, a real lash climb and moving targets. Dialogue has choices and voice ('A whip is a rope that listens'); the Dry Run turns mount handling into a race and the Proving Contract turns a target task into three rim sightlines plus field kills.",
   "w": "The long second chapter sends the player back across the same town repeatedly, and the ending ledger needs a three-NPC walk after the boss. Side quests were not played to completion: Gut and Glass was confirmed for three strands from staged travel, and its collections and payouts and two contract turn-ins still need an earned pass.",
   "e": "O/shots/p-journal.jpg, p-per-choices.jpg, p-nettle-dialog.jpg, O/w9.log 300-617 s; C/captures/first-lash.png, range-kites-finished.png, dry-run-gate-route.png, proving-last-hit.png, gut-and-glass-play.json; signal-dunes-clean-room src/quests/content/mainQuest.ts"
  },
  "W4": {
   "s": "Skitterers bite in groups, jackals leap, striders drive through a charge, Finbacks make the sand's moving edge the first part of the attack, plus dune rays, kites, glasslings, golems, raiders, wardens, echoes and torspawn. Rares appeared in play (Gilded Skitterer, Gilt Finback, Sunback Ray, Pale Howler in the storm, Gilded Warden) and named elites stand as gates (Rusk, Marrowjaw, Old Longhorn).",
   "w": "The soft gate near spawn is a plain L8 strider on the road, not an obviously posted elite. Skitter and jackal bodies recur along several roads, and alert geometry and camera clearance can hide a creature's distinguishing move in a close fight.",
   "e": "O/shots/p-rare-fight.jpg, p-golem-3.jpg, p-warden-3.jpg, O/frames/media-enemies.jpg; C/captures/wreck-turn.png, storm-rare-fight.png, finback-saddle.png, strider-counter.png, hunt-captain_rusk-arrive.png, heartstone-desktop.png"
  },
  "W5": {
   "s": "Uzur-Tor is the brief kept: the mountain on the skyline stands up and the fight ranges over the Pilgrim Road, Wormgrave and the open sand across legs, chest and crown, with traveling leg cores (four of five manual bow shots landed on the left foreleg core). The Cantor is a four-armed choir automaton with an arena-wide baton sweep, Rusk has his own charge lane, named moves and an unseat, and Old Clatter announces its plate work.",
   "w": "The crown climb is rough: the room's boss bot fell off it four times in three minutes with the camera on bare rock, and in the other run the crown prompt showed only after a debug turn of the courier. Both boss runs were reached by debug jump or staged travel and finished with the room's bots and debug heals; at level Rusk and the Cantor died fast, some named hunts were hard to close without staging, and full wins for all nine are open.",
   "e": "O/frames/boss-a-sheet.jpg, cantor-sheet.jpg, rusk-sheet.jpg, O/clips/boss-a.mp4, boss-b.mp4, O/shots/p-boss-b21.jpg; C/captures/clatter-close-landscape.png, cantor-desktop-combat.png, finale-run/manual-uzur-shot.png, finale-run/manual-uzur.json, finale-run/uzur-crown-play.png, finale-run/heart-strike.png"
  },
  "W6": {
   "s": "Each differs: Caravan Under Attack (smoke, approach and defense clocks, four timed directions, wagon health, two repairs), Sandstorm Front (brace, survive 90 s, hunt two storm-born rares), a parchment bounty board of named kills and repeatable notices, nine named hunts, three contracts from Nettle and Brask, and the Marrow Spire hold.",
   "w": "Hunts were sampled as single exchanges and board acceptance; full retries, turn-ins and most contracts are unverified (the room lists both as open). Some bounties boil down to repeating a familiar kill or collecting a set number of drops, and one caravan run failed because the camel snagged.",
   "e": "O/shots/p-camel-mount.jpg, p-storm2.jpg, O/w9.log 634-907 s, signal-dunes-clean-room docs/media/hud/bounty-board-p.jpg; C/captures/caravan-final-flank.png, caravan-wheel.png, bounty-accepted.png, hunt-exchanges.log; signal-dunes-clean-room docs/look/critic/r48/README.md"
  },
  "W7": {
   "s": "Whip-climbs up rock lips (four lash catches up Farseer), the watch-post chute and the Razor slip-face slide through Threadneedle Arch, the Dry Run camel race, hooking and riding the Singer, the range with paper kites, the Undercroft chime puzzle with a journal sketch after a failed try, and vistas: different inputs with usable terrain and clear payoffs.",
   "w": "The slide drops to a walk after about a second unless re-pressed, so the launch is modest, and packed lines are narrow enough that overshooting a switchback sends the player down the whole slope. The chimes gave no in-world hint of the order before the first failure, and the full chime solve was seen only after a debug jump.",
   "e": "O/frames/slide-sheet.jpg, singer-sheet.jpg, O/shots/p-whipclimb1.jpg, p-kite.jpg, p-chimes2.jpg; C/captures/farseer-summit.png, lash-ascent.png, chute-slide.png, dry-sister-gate.png, razor-surf.png, undercroft-hall-play.png"
  },
  "W8": {
   "s": "Exploring pays in ordinary play: the Cradle rubbing, a roadside shard, an east-road cache (44 marks) and four vistas (the watch-post gave +96 XP and a Discovered banner) all paid out in one earned 15 minutes, and the Journal keeps a Discoveries page. The room counts 72 physical finds (shards, tablets, caches).",
   "w": "The other fresh 15-minute run found no cache or shard and saw no hint toward one, so finds are there but not clearly signposted. One ash-edge cache is harder to reach than its map position suggests, and the deep item sets and assembled Voice are only documented in the room's evidence.",
   "e": "C/captures/cradle-rubbing-found.png, east-road-cache-approach.png, east-road-cache-open.png, farseer-summit.png, opening-trace.json; O/shots/p-lash-after.jpg, p-journal.jpg; signal-dunes-clean-room docs/media/features/cache-p.jpg, cache-d.jpg"
  },
  "W9": {
   "s": "Two runs agree it ebbs and flows: 20 to 23 notices in 15 minutes (one per 39-45 s), 16 to 40 interactions (one per 22-55 s) and four to six set pieces (Lastwater, whip-climb or watch-post, the race, the caravan event, the sandstorm), with clean stops such as Bone Road Camp.",
   "w": "Notices run at or just below the 20-40 s bar. There are dead stretches: a respawn walk (188-257 s), a looping route in the erg (835-885 s) and a 144 s notice gap while sorting out the rescue; interactions bunch in town and in waves, with up to 62 s between some.",
   "e": "W9 table below; O/w9.log; C/captures/opening-trace.json, first-fifteen-end.png, caravan-rescued.png"
  },
  "W10": {
   "s": "Roads are marked with pennants and stakes, the HUD names every turn ('Walk Patience through the pen gate', 'Stay on the packed Bone Road'), the Chart offers different rider and foot paths and says 'round the obstruction', and the watch chute, east approach and windward shoulder carried the player where they said on the packed line.",
   "w": "The camel stuck on Lastwater's wall and pots until the caravan happening failed; in the erg the route diamond looped for 50 s with the distance growing from 87 to 152 m; the first south-wall gap invites a wrong approach; the foot route to Old Clatter led onto a loose bank that slid the courier back to the same shelf under Finback pressure; Nettle's marker sits behind a wall, and the tempting watch-post drop costs 80 of 145 HP.",
   "e": "O/shots/p-caravan-attack.jpg, p-happening-fail.jpg, p-chart-erg.jpg, p-nettle.jpg, O/w9.log 672-862 s; C/captures/lastwater-entry.png, east-market-entry.png, razor-recovery.png, hunt-no-mounted-route.png, clatter-foot-circuit.png"
  },
  "W11": {
   "s": "All three are there: a timer (0:51, approach and defense clocks), fail branches (wagon health falling; the race failure seen), and signals from afar ('Reach the smoke · 103 m E'; 'A brown wall is crossing the zone'). The storm starts on its own with a preparation window and two rare roles, and a rescue was won by cutting a trace and bracing the wheel twice.",
   "w": "When the caravan timer ran out the line simply vanished from the tracker with no outcome shown. A report can sit below the main job without changing the compass, so a first-time player has to find the bearing in a second panel.",
   "e": "O/shots/p-camel-mount.jpg, p-camel-ride2.jpg, p-happening-fail.jpg, p-finback1.jpg; C/captures/storm-front.png, caravan-smoke.png, caravan-trace.png, caravan-wheel.png, caravan-rescued.png, race-steep-bank.png"
  },
  "W12": {
   "s": "Its pillars are its own and delivered: sand is a route, cover and a creature's weapon; hook a worm the size of a train and ride it, crack a whip to climb, surf the Razor, and fight the mountain that was on the skyline from the first step.",
   "w": "The two biggest moments are let down by framing (the Sleeper's rise behind a parked wagon, the crown climb in rock) and by friction: a player can lose the good line on an ordinary dune and spend more time recovering than surfing. Both moments were reached only via debug jumps or a staged Chapter 9 save.",
   "e": "O/frames/singer-sheet.jpg, rise-sheet.jpg, boss-a-sheet.jpg; C/captures/razor-surf.png, finale-run/mountain-wake-play.png, finale-run/singer-hooked.png, finale-run/singer-pursuit-play.png, finale-run/manual-uzur-shot.png"
  },
  "M1": {
   "s": "Named adventurers and vendors walk jobs between the well, gates and camps; caravans move on the roads; happenings start without you; the Road Channel answers 'Where can I help?' with a pinned place; Nara joined and stayed with the courier.",
   "w": "There is no async presence of other players (ghosts, notes, shared history), only authored travellers in a solo world. The channel is quiet (one message in 45 s) and its scripted replies are narrow.",
   "e": "O/shots/p-chat.jpg, p-road-6.jpg, p-start-00.jpg; C/captures/lastwater-market.png, road-reply.png, nara-companion-offer.png, nara-on-road.png, caravan-rescued.png"
  },
  "M2": {
   "s": "Levels come from kills and quests (L1 to 2 at 3 min, L3 at 10, L4 by 15), level boxes are con-coloured in five bands (an L7 strider shows red to an L4), the Chart shows region bands (Great Erg 2-6, Wormgrave 5-9, Redwall 10-13), and the shop and board gate by level.",
   "w": "Givers carry a small check or pin, not grey or yellow '!' by level, so the rubric's giver rule is missed. The opening levels lean on story and event rewards more than kills.",
   "e": "O/shots/p-chart.jpg, p-rare-fight2.jpg, p-shop.jpg, p-nettle.jpg; C/captures/opening-trace.json, strider-counter.png, bounty-board.png, shop-portrait.png"
  },
  "M3": {
   "s": "Lastwater has the warden, the whip-maker, the arms shop, the drover's stable, the archivist, a waterseller and a clerk with hunt posters, all within a minute's walk and each with a voice; one circuit returns loot, takes a contract and spends what the road paid.",
   "w": "Several givers stand behind walls, fences or canvas or in a crowd, so the talk prompt goes to the wrong person until you face exactly, and a stall can show its vendor while keeping its usable side out of reach. A new arrival circles before finding some services.",
   "e": "O/shots/p-tamsin.jpg, p-shop.jpg, p-hask.jpg, signal-dunes-clean-room docs/media/hud/bounty-board-p.jpg; C/captures/lastwater-market.png, shop-portrait.png, bounty-accepted.png, dry-run-offer.png, gut-and-glass-npc.png"
  },
  "M4": {
   "s": "Accept, track, follow or stop tracking, turn in, dialogue choices with follow-up topics, buy, sell, sell-all-materials, buy back, craft and chat replies all worked; Journal selection and a Chart service pin both changed what the player followed.",
   "w": "The talk prompt stays at opacity 0 until the hero faces the NPC, and F once opened Hask's shop instead of his quest line. The board has nested dialogue pages before a poster can be taken, and tracking is hard to read when a route pin, a timed event and an unrelated job compete.",
   "e": "O/shots/p-shop-sell.jpg, p-shop-bought.jpg, p-journal.jpg, p-brask-menu.jpg, p-hask.jpg; C/captures/journal-track-hunt.png, road-reply.png, shop-buyback.png, chart-route-to-brask.png, earned-garb-compare.png"
  },
  "M5": {
   "s": "Drops (plates, a spear, a mallet), marks, level-gated upgrades with a worn-versus-selected table, crafting and stable gear: 79 marks became 445 after kills, a storm and a rescue; selling materials bought a +19 DPS sabre at minute 9, and 210 marks on Saltcutter's Layers bought visible health and defence. Sell and buyback both cost 15 for five plates.",
   "w": "A long sink is not shown and the room's own economy check (L19) is open. The early 130-mark weapon stayed out of reach after a sale while a found mallet already beat it.",
   "e": "O/shots/p-shop.jpg, p-shop-bought.jpg, O/w9.log 565-590 s; C/captures/shop-portrait.png, shop-buyback.png, earned-garb-compare.png, earned-wardrobe.png, caravan-rescued.png"
  },
  "M6": {
   "s": "In 15 minutes both runs fought, gained two or three levels, moved from a worn scimitar to looted or bought weapons and a purchased coat, got the bow, whip and camel and a chapter card; one run ended at Bone Road Camp on a saved wagon and fresh finds, a clean payoff.",
   "w": "The other run's session ended on a failed happening and a route loop in the erg rather than a clean stop. Following only the early story repeats the same town errands before the fight-and-spend loop comes together.",
   "e": "O/w9.log, O/shots/p-ch3.jpg; C/captures/opening-trace.json, caravan-rescued.png, earned-wardrobe.png, first-fifteen-end.png"
  },
  "M7": {
   "s": "Telegraphs are first class: named moves ('TURNING CHARGE', 'HEEL STAMP'), directional captions ('A jackal gathers to leap · left', '· behind'), ground cones, weak points and an unseat; a strider charge can be dodged and countered, Finback wakes read apart from swings, and a death names its killer and how to avoid it.",
   "w": "Three attackers at once (an L8 strider and two jackals) killed a new hero at minute 3, against the two-attacker rule; dune rays at L3 were hard to hit with the bow and lethal, and wild enemies plus an event feel heavier than the count. Steep banks and ribs hide tells, and at level the bot-run elites and bosses posed little threat.",
   "e": "O/frames/rusk-sheet.jpg, O/shots/p-rare-fight2.jpg, p-ray-shoot.jpg, p-death-screen.jpg, O/clips/golems.mp4; C/captures/wreck-turn.png, strider-counter.png, clatter-foot-circuit.png, cantor-desktop-combat.png"
  },
  "M8": {
   "s": "A brisk run (~6.5 m/s) that answers quickly on packed ground, the whip pull-up, the slide (satisfying to link at the watch-post), the camel's gallop on the road and the Singer are all different ways to move.",
   "w": "The camel walks at ~3.3 m/s unsprinted, snags on walls and pots, took several alignments at the pen gate, and the race was spent fighting slope contact. A loose bank turns forward input into a downhill slide while the camera drifts, a 26 m drop costs 80 HP, and the slide ends after a second.",
   "e": "O/shots/p-whipclimb1.jpg, p-caravan-attack.jpg, p-drop.jpg, O/frames/slide-sheet.jpg; C/captures/chute-slide.png, camel-market-ride.png, camel-gate-align.png, race-steep-bank.png, razor-heel-contact.png"
  },
  "M9": {
   "s": "the camera rule (third person, first person while the bow is drawn) is kept: drawing the bow or rifle goes first person with arms, crosshair and draw-and-release, holstering and melee return to third person, the touch HUD has an aim toggle, and on desktop two real right-clicks showed aim stays on after release and toggles off on the next click.",
   "w": "The rifle asks the player to let the draw settle before aim input takes effect, and on steep shots the first-person reticle can sit over the summit lip until the courier edges closer.",
   "e": "O/shots/p-bow-draw.jpg, p-kite.jpg, O/frames/boss-a-sheet.jpg; C/captures/bow-portrait.png, desktop-camera-toggle.log, desktop-ads-on.png, desktop-rmb-toggled.png, proving-near-hit.png"
  },
  "M10": {
   "s": "Coverage is broad: 13 score states (title, explore, town, combat, elite, dungeon, singer, storm, boss wake, boss, boss final, victory), 252 effects with 534 variants, 7 ambience beds (wind, water, market, cave), cues for footsteps, threats, the Singer and the mountain, and directional sound captions; a separate boss state was seen during the Cantor.",
   "w": "Scored on coverage only: the sound, mix, impact and handset playback are unheard until Jake listens, and it is all procedural synthesis. No played capture can back more than coverage, so the merge holds it at 7.",
   "e": "signal-dunes-clean-room docs/look/audio-inventory.md, signal-dunes-clean-room docs/media/trailer/README.md; O/shots/p-fight1.jpg; C/captures/cold-boot.json, cantor-desktop-combat.png"
  },
  "M11": {
   "s": "A 36-minute day (dawn to night seen in play), the sandstorm front as weather with a residual site, and reasons to return: repeatable bounties, named hunts, Dry Run times, physical finds left behind, companions and a postgame ('The roads are yours').",
   "w": "No resets or meta clock beyond the day were seen, the return options are mostly replays and collections in the same zone, and how long repeat rewards stay worth it is unverified.",
   "e": "O/shots/p-ending.jpg, p-storm2.jpg; C/captures/erg-storm.png, dry-run-offer.png, first-fifteen-end.png; signal-dunes-clean-room docs/media/zone/erg-night-d.jpg; signal-dunes-clean-room docs/look/critic/r48/README.md"
  },
  "M12": {
   "s": "Both reviewers would play another zone: the town work, field discoveries, the rescue, riding the Singer and choosing a core shot under a moving mountain carry it.",
   "w": "The joy depends on fixing friction: re-aligning gates, recovering on loose banks and closing past obstructed frames would wear thin. Both boss runs were boosted (debug jump, room bots, staged travel and debug heals), and the room's bot failed the climb.",
   "e": "O/clips/boss-a.mp4, boss-b.mp4; C/captures/caravan-rescued.png, clatter-foot-circuit.png, finale-run/singer-pursuit-play.png, finale-run/ending.png"
  },
  "A1": {
   "s": "A hooded courier with a detailed face, goggles, a tied scarf and layered belts, a clear fabric outline and strong blue-and-gold contrast; new garb, pauldrons, the maul and the loaned long gun all show on the playing model and in the Pack.",
   "w": "The silhouette barely changes across most gear, which reads through colour more than fit, and first-person fingers and fabric look plainer close to the lens.",
   "e": "O/shots/p-lash-aim2.jpg, p-pack.jpg, p-chimes2.jpg; C/captures/watch-view.png, earned-wardrobe.png, proving-scope.png, heartstone-desktop.png"
  },
  "A2": {
   "s": "A strong whip-climb and lash-pull pose, a slide crouch, distinct jump and landing poses, a ragdoll death, a ducking ride on the Singer, and a scarf that carries motion through stops and turns.",
   "w": "Feet and footing are unconvincing on the Razor bank and at ledge release, a long cast hangs in an awkward airborne transition before the body settles, and slope foot placement is listed open by the room (R04).",
   "e": "O/shots/p-whipclimb1.jpg, p-death-screen.jpg, O/frames/slide-sheet.jpg; C/captures/lash-ascent.png, razor-heel-contact.png, farseer-stage-two.png, farseer-drop.png"
  },
  "A3": {
   "s": "The mallet commits longer and heavier than the sword, swings carry trails and big numbers, the unseat throws Rusk, and the first-person bow draws with both hands while the rifle cycles; hit stops, reactions and deaths read in ordinary fights.",
   "w": "Hit-stop and hit reactions read weakly at 30 fps, and some close hits land more through numbers and shake than body contact. A warden clips into the hero, and a camera locked near rock hides the swing line.",
   "e": "O/frames/rusk-sheet.jpg, O/shots/p-warden-3.jpg, p-bow-draw.jpg; C/captures/wreck-combo.png, bow-portrait.png, proving-marks.png, strider-counter.png, hunt-mother_carrion-exchange.png"
  },
  "A4": {
   "s": "Crystal golems, the plated Singer with teal glow, the ornate four-armed Cantor, the lava-cracked mountain, a low skitterer, the long wake-fin Finback and a camel-mounted Rusk all read as distinct silhouettes, Rusk even at the far end of the gate.",
   "w": "Jackals and striders are simpler, lower-detail animals; rare variants keep a strong family resemblance; flying ones are hard to read under the ribs, and dark stone faces read by glow more than shape.",
   "e": "O/shots/p-golem-3.jpg, p-rare-fight2.jpg, O/frames/cantor-sheet.jpg; C/captures/wreck-turn.png, singer-cradle-walk.png, hunt-prism_tyrant-arrive.png, hunt-captain_rusk-arrive.png, cantor-desktop-combat.png"
  },
  "A5": {
   "s": "Attacks are telegraphed and named: the skitter bite, the jackal's crouch to leap, the strider windup, Rusk's pass and the Cantor's raised hand before its beam and baton sweep each have their own anticipation, and the captions agree with the pose.",
   "w": "Some footwork cuts or slides when the lock pulls close into rock, and fast flying reactions and hit and death poses are less specific than the windups; idles were not studied closely.",
   "e": "O/frames/cantor-sheet.jpg, rusk-sheet.jpg; C/captures/wreck-turn.png, strider-counter.png, hunt-captain_rusk-arrive.png, hunt-mother_carrion-exchange.png"
  },
  "A6": {
   "s": "NPCs have distinct wardrobes (turbans, hoods, visors, stoles), faces, profession props and names with titles; Imra, Brask and Nettle differ in outfit, silhouette and work setting.",
   "w": "They share one body and similar proportions, lesser market walkers share facial treatment, and named shopkeepers are easier to tell apart than incidental walkers.",
   "e": "O/shots/p-tamsin.jpg, p-road-6.jpg, p-nettle.jpg; C/captures/imra.png, nettle.png, brask-approach.png, lastwater-market.png"
  },
  "A7": {
   "s": "Tamsin and the specialists gesture through dialogue; walkers move between jobs (refilling, watching the road); road travellers have routes, can respond or join, and change state when they follow the courier.",
   "w": "Background routines repeat and several bystanders make the same simple turns and idles; reactions to the player were not seen beyond dialogue.",
   "e": "O/shots/p-tamsin.jpg, p-road-6.jpg; C/captures/lastwater-market.png, nara-companion-offer.png, nara-on-road.png, archivist-choices.png; signal-dunes-clean-room docs/media/features/market-life-d.jpg"
  },
  "A8": {
   "s": "The camel has a tasselled saddle and different walk, trot and gallop silhouettes; the Singer breaches, rolls its plates, carries the hero and lets its tail cross the frame long after the head, with distinct hook, climb, steer and leap poses (played by hand in both runs).",
   "w": "The camel camera hides the gait and the camel is less convincing pressed against a slope or pen rail; the Singer's moving plates can hide the courier's feet and hands, and the Singer was reached only after a debug jump or a staged save.",
   "e": "O/shots/p-camel-mount.jpg, O/frames/singer-sheet.jpg; C/captures/camel-market-ride.png, race-steep-bank.png, finale-hook/blocker.jpg, finale-run/singer-real-saddle.png, finale-run/singer-leap-play.png"
  },
  "U1": {
   "s": "The hero stands in the live world below tall cliffs under a serif 'Signal Dunes' and 'Something under the sand is singing', so the title is the same game as the first step; Continue shows chapter, level and date.",
   "w": "Only New Game, Continue and Settings; no credits or extras. The portrait title spends a large block on sky with little room for long copy.",
   "e": "O/shots/p-title.jpg, p-title-continue.jpg, d-title.jpg; C/captures/title-portrait.png, cold-continue.jpg"
  },
  "U2": {
   "s": "The loading screen shows location art behind a lore line, a 'trace the sand' toy and named tasks ('Finding firm ground'); about 5.6 s to playable here, and it held up on a cache-disabled run (title markup at 4.91 s).",
   "w": "The 1.9 MB gzip (5.3 MB raw) kit chunk will be slower on a phone, and the progress label only says roughly where the wait goes.",
   "e": "O/shots/p-loading.jpg (boot log world 3105 ms); C/captures/loading.png, cold-boot.json"
  },
  "U3": {
   "s": "At rest the phone HUD is minimal: menu, compass with place name, one quest chip, one toast slot and thumb buttons, changing for mount, flare, weapon and fight; off-screen captions answer a real question.",
   "w": "In fights directional sound captions fill the screen middle every few seconds, and a tracker, event card, target or boss bar, warning and toast compete with the action; HP hung around in several safe scenes, against 'HP only in combat', and context skills add density as the game goes on.",
   "e": "O/shots/p-start-00.jpg, p-fight1.jpg, p-storm2.jpg, O/frames/boss-a-sheet.jpg; C/captures/wreck-turn.png, lastwater-approach.png, storm-rare-fight.png, caravan-low-health.png, cantor-portrait-hud.json"
  },
  "U4": {
   "s": "Measured in emulation only. Portrait 402x874: stick bottom left, strike bottom right (68-73 px) with five or six round pads around it (53 px secondaries, seven painted pads in the Cantor fight), menu top left, compass top centre, chip under it; landscape 874x402 uses the same slots, the strike near 18% of height. Hit tests at five points were clear and simultaneous stick and Strike registered in landscape; no overlaps seen, and the boss bar and happening panel never hit the chip.",
   "w": "Real reach, grip, interruptions and safe-area behaviour on a handset are unmeasured, so the row stays `?` under the rubric. Context and tells can still take much of the sightline even with clear pads.",
   "e": "O/shots/p-start-00.jpg, l-hud-town.jpg, l-hud-combat.jpg; C/captures/cantor-portrait-hud.json, cantor-landscape-hud.json, landscape-native-controls.json, race-steep-bank.png"
  },
  "U5": {
   "s": "Desktop at 1440x900 has a full action bar with key labels and role-driven actions, an HP orb with level, a parchment minimap with region and facing, a log and a target frame with con level; no HUD rectangles overlapped in the Cantor and Uzur-Tor samples.",
   "w": "The log sits low left over the world, there are no party or buff frames, the bar reaches ten buttons once skills unlock, and large text and the busiest alerts were not measured.",
   "e": "O/shots/d-hud-explore.jpg, d-hud-combat.jpg; C/captures/desktop-minimap-market.png, desktop-heartstone-hud.png, cantor-desktop-hud.json, finale-run/uzur-desktop-pressure.png"
  },
  "U6": {
   "s": "The desktop minimap is readable: parchment, nearby terrain, dots for people and pins, region name, facing and time. The phone compass, bearing diamond and world waypoints are easy to check on a straight walk.",
   "w": "Portrait and landscape phone have no minimap, only the compass, so an off-axis entrance and a nearby wall gap needed the modal Chart to tell apart.",
   "e": "O/shots/d-hud-explore.jpg, p-start-00.jpg; C/captures/desktop-minimap-market.png, salt-road-portrait.png, landscape-explore.png, chart-portrait.png"
  },
  "U7": {
   "s": "A parchment Chart with contours, fog, a legend, region level bands, zoom, search, pins, a service list, every discovery listed and the tracked goal routed ('318 m by route · Join the marked Bone Road'); Brask was found by search and its route used round a walled approach.",
   "w": "Single-zone room, so capped at 8. The compass can point at an intermediate turn that takes tries to read from a near wall, and the plotted foot route to Clatter crosses a false-feeling steep approach.",
   "e": "O/shots/p-chart.jpg, p-chart-town.jpg, p-chart-erg.jpg; C/captures/chart-portrait.png, chart-route-to-brask.png, journal-track-hunt.png, clatter-foot-circuit.png"
  },
  "U8": {
   "s": "One Character and Pack sheet shows a rotatable courier, stats, five equip slots, a 40-slot bag with sort, item art and side-by-side worn-versus-selected damage, reach and crit; earned and loaned gear equip there and show in play.",
   "w": "Bag icons are generic (one dagger for every blade) and the bag is a large empty grid; on portrait the comparison falls below the fold, and the model frame is empty during a visible lazy-load.",
   "e": "O/shots/p-pack.jpg, p-shop.jpg; C/captures/pack-compare.png, earned-wardrobe.png, earned-garb-compare.png"
  },
  "U9": {
   "s": "The chip shows the next step with a count, the diamond names the next turn, and the Journal reads as chapters with the why of each step, gated offers, the active hunt and the live action; a followed hunt or Chart pin changed the route, and Proving progress survived a death.",
   "w": "Route instructions flipped in the erg and the in-world diamond's distance disagreed with the chip. A tracked pin can hide a main or event bearing until managed, and the Razor and sightline objectives take trial and error.",
   "e": "O/shots/p-journal.jpg, p-road-4.jpg, O/w9.log; C/captures/journal-portrait.png, journal-track-hunt.png, chart-route-to-brask.png, proving-last-hit.png"
  },
  "U10": {
   "s": "Chat is an unread badge on the menu, opening a Road Channel with reports, companions, a combat log and six one-tap replies (one gave a useful gate pin); the shop buys, sells and buys back in a tap with a legible comparison.",
   "w": "The badge sits on the menu and does not say it is chat, and chat needs the pause menu and authored replies. On portrait shop details and controls can sit on opposite sides of a scroll, and a market conversation adds a layer before the racks.",
   "e": "O/shots/p-chat.jpg, p-shop-sell.jpg, p-firstsight.jpg; C/captures/pause-portrait.png, road-reply.png, shop-portrait.png, shop-buyback.png"
  },
  "U11": {
   "s": "Hints come once in the toast slot and teach move, attack and recovery in context, then a real training load, posts and kites for the next verbs; no debug chrome in normal play.",
   "w": "On the emulated phone hints said 'LMB' and 'RMB' (device detection, not a real phone), and switching input devices gave a keyboard hint on touch controls. Repeated route wording adds little when a slope is retried.",
   "e": "O/shots/p-start-07.jpg, p-lash-crack.jpg; C/captures/salt-road-portrait.png, first-sight.png, nettle-load.png, bow-portrait.png"
  },
  "P1": {
   "s": "No grid floors, stencils or grey stand-ins anywhere either reviewer went; rigs, fabric, set pieces and menu art are authored, and weapon and relic plates in the Pack have their own art.",
   "w": "Some flat, untextured-looking slabs remain: town perimeter wall faces and the road-gate pillars; some combat-only surface masks are schematic, and wall backs are less finished than busy paths.",
   "e": "O/shots/p-lash-crack.jpg, O/frames/orbit-montage.jpg; C/captures/lastwater-entry.png, lastwater-market.png, pack-compare.png, wreck-turn.png"
  },
  "P2": {
   "s": "One art style from title to credits: signal colours, brass, layered stone and woven cloth recur from gear to buildings to menus, and caches and rubbings put detail into ordinary walks.",
   "w": "The Undercroft walls and the glass trees are a notch below the rest, close first-person fittings and the far sides of rock and cloth are simpler, and some corners look unfinished in motion.",
   "e": "O/shots/p-undercroft-0.jpg, d-hud-explore.jpg; C/captures/bow-portrait.png, chute-slide.png, lastwater-market.png, cradle-rubbing-found.png"
  },
  "P3": {
   "s": "Six-way orbits at the Salt Road gate and in Wormgrave hold, with dunes and mesas on every side; views round the well, the repaired wagon and ledge routes have readable props from more than one side.",
   "w": "The gate is two bare pillars with banners, far dunes are smooth, and the wall gap and some dune edges lose the care of the main view; no reviewer orbited every district.",
   "e": "O/frames/orbit-montage.jpg; C/captures/lastwater-entry.png, clatter-foot-circuit.png, caravan-trace.png"
  },
  "P4": {
   "s": "Bodies stand on terrain, falls and the whip pull behave (a measured 55.3 m Farseer fall killed the courier with a working recovery), the ragdoll lies right, and the caravan wheel and trace change state physically.",
   "w": "The camera clips into golems, ribs and the boss's rock; a warden clips into the hero; the camel snags on walls and pots; a loose bank trapped forward motion while Finbacks attacked; the boss bot was shrugged off the crown four times.",
   "e": "O/shots/d-hud-combat.jpg, p-warden-3.jpg, p-caravan-attack.jpg, p-boss-b21.jpg; C/captures/farseer-drop.png, caravan-wheel.png, race-steep-bank.png, hunt-mother_carrion-exchange.png"
  },
  "P5": {
   "s": "No page errors over about two hours; deaths respawn after 3.2 s; production saved, died, restored and loaded Continue; the earned run kept materials, quests and companion through transitions.",
   "w": "Near soft locks: the erg route loop, repeated-slide traps at terrain edges, and the crown prompt that appeared only after a debug turn of the courier on the final Lash landing; the lash tutorial grabbed a cliff ledge instead of the load's loop.",
   "e": "O/shots/p-lash-after.jpg, p-title-continue.jpg, O/w9.log 425 s; C/captures/opening-trace.json, cold-boot.json, clatter-foot-circuit.png, finale-run/crown-facing-gate.png, finale-run/continue-state.json"
  },
  "P6": {
   "s": "Headless Chromium on an M5 Max capped at 30 fps: p50 and p95 33.3-33.4 ms, max 50 ms; 124 frames in 4.20 s at camp; 114-128 draw calls and 330k-530k triangles at ?q=2; JS heap 355-400 MB fresh, once 1.46 GB after a long session of debug jumps and reloads; kit chunk 5.3 MB (1.94 MB gzip).",
   "w": "Not the phone: no device frame rate, thermals or input lag, and the cap and a second review on the same Mac mask headroom. Stays `?` until Jake plays it on a phone.",
   "e": "O/perf.js readings; C/captures/cold-boot.json, build.log; signal-dunes-clean-room docs/look/critic/r53/README.md"
  },
  "P7": {
   "s": "Two fresh hand runs from level 1 with no forged save reached chapter 3 and an earned camp save, and Continue restored them; every death (five across both) respawned cleanly. From the room's earned Chapter 9 save one reviewer saw the Heart, the fall, three epilogue talks, the ledger and credits, then reloaded into level 15 free roam.",
   "w": "Neither reviewer reached the ending unaided: one used the room's debug jump and bots for the boss (the bot failed the crown climb), the other the room's pilot, staged travel, two debug heals and a debug turn to show the crown prompt. The room says its own earlier full run stopped in the leg fight, so a continuous level 1 to boss run is unproven.",
   "e": "O/w9.log, O/shots/p-death-screen.jpg, O/clips/boss-b.mp4; C/captures/opening-trace.json, cold-boot.json, finale-run/crown-facing-gate.png, finale-run/heart-strike.png, finale-run/ending.png, finale-run/credits.png, finale-run/continue-state.json; signal-dunes-clean-room docs/look/critic/r52/README.md"
  }
 },
 "verdict": "Yes: Signal Dunes is a fun MMO zone at the bar in most of what it shows. It has its own pillars (sand as route, cover and weapon), a hub worth living in, a ten-chapter main quest where each chapter teaches a new verb, a caravan rescue that gives the road a job, and two moments, riding the Singer and felling the mountain that stood on the skyline from the first frame, that make someone ask what game this is. What stops it reading as finished is the in-between: a camel that snags on walls until a happening fails silently, route guidance that loops in the erg and strands the courier on loose banks, a camera that buries itself in ribs, golems and boss rock, three attackers at once on the first road, and a crown climb that throws the climber off or hides its prompt. Plainly: neither reviewer reached the ending on an unassisted run. Both played the first 15 minutes by hand from level 1; the later bands and the boss came by the room's debug jump and its bots (Opus), or the room's Chapter 9 save, pilot, staged travel, two debug heals and a debug turn for the crown prompt (Codex). Phone feel (U4) and phone frame rate (P6) stay open until Jake plays it on a phone.",
 "top_strengths": [
  "Signature moments built and playable: hook and ride the Singer, whip-climb, surf the Razor, fight the mountain across the zone with core shots and a climb (W7, W12, W5).",
  "Lastwater: a dense, lit, living hub with every service (warden, whips, arms, stable, archivist, board), good writing and a working buy, sell and buy-back loop (M3, M4, G2).",
  "The look: a Dune palette with real light, a first frame with the mountain on the skyline, and six biomes that read at a glance (G1, G3, G5).",
  "The caravan rescue and the sandstorm: timers, fail branches, signals from afar and storm-born rares give the road jobs of its own (W6, W11).",
  "A complete UI suite and readable combat: live title and loading, a fogged routed Chart, a journal with reasons, a Pack with compare, Road Channel chat, named telegraphs, directional captions and the camera rule (third person, first person while the bow is drawn)'s first-person bow with a desktop aim toggle (U1, U2, U7, M7, M9)."
 ],
 "top_gaps": [
  "Traversal snags and route guidance: the camel sticks on Lastwater's wall and pots and fails the caravan event; the route diamond loops in the erg; the south wall gap and the foot route to Old Clatter lead onto loose banks; givers stand behind walls (W10, M8, W11, M3).",
  "Early fairness: an L8 strider beside the first road joins jackals for three attackers at minute 3; dune rays at L3 are lethal and hard to hit; respawn sends you 200 m back (M7, W1, W9).",
  "Camera in tight spaces: it clips into golems, Wormgrave ribs and boss rock, hides Imra in her first dialogue and sits on the camel's rump (G4, P4, M7).",
  "The crown climb: the room's bot fell four times in three minutes, the view is bare rock, and the crown prompt showed only after a debug turn (W5, P7, M12).",
  "Happening outcomes and priority: a failed caravan just vanishes; a new event should take the compass for a while and say what it cost (W11, M1, U9).",
  "Busy fight HUD: directional captions in the screen middle, a tracker, event card, boss bar, warning and toast at once, and HP in safe scenes (U3).",
  "The slide and the Dry Run: the slide ends after a second; the race's correct line is hard to read at speed and a trough plus steep faces turn it into an obstacle search (W7, M8).",
  "Fall damage and loose banks: 80 of 145 HP for a drop the view invites; banks that turn forward input into a downhill slide (M8, W10, A2).",
  "Levels and givers: no grey or yellow '!' by level; the opening levels lean on story rewards; late elites fall fast at level (M2, M7).",
  "Phone minimap, item icons and early town repeats: no minimap on the phone, one dagger icon for every blade, and chapter 2 crosses the same town several times (U6, U8, W3)."
 ],
 "fix_first": [
  "The camel snags on Lastwater's east wall and pots on the way to the caravan happening, so the timer runs out (W10, W11).",
  "The route diamond oscillates between 'windward shoulder', 'low sand' and 'dune's nose' in the erg, distance growing from 87 to 152 m; the foot route to Old Clatter sends the courier back onto the same loose shelf under Finback pressure (W10, U9).",
  "The crown prompt on Uzur-Tor stays hidden after the final Lash landing until the courier faces it exactly (fixed in review only by a debug turn), and the room's own bot was thrown off the crown four times (P5, P7).",
  "A failed caravan happening disappears from the tracker with no outcome (W11).",
  "The lash tutorial ('catch the loop') grabs a cliff ledge 26 m up instead of the load's loop (P5).",
  "The talk prompt stays at opacity 0 within 2 m until the hero faces the NPC exactly, and F once opened Hask's shop instead of his quest line (M4).",
  "The close camera buries the fight in Wormgrave ribs, golem crystal and boss rock (G4, P4)."
 ],
 "categories": {
  "G": 7.33,
  "W": 7.33,
  "M": 7.0,
  "A": 7.25,
  "U": 7.2,
  "P": 6.5
 },
 "overall": 7.1
}
```
