# Signal Dunes media library

Pictures and short videos of the game as it is, organised so an agent
arriving cold can see what the game is, how it looks and plays, and why
it is built that way, before reading any code.

## The game in one paragraph

Signal Dunes is a single-player game that plays like one zone of an
MMO: a 500 m square of a desert planet in a 500 m cube, with dunes the
size of mountains, red canyons, glass flats, an oasis town and a
dungeon under the sand. On the skyline from the first step stands what
every player takes for a mountain: Uzur-Tor, which stands up and walks
in the final chapter, and the fight with it ranges across the zone.
The hero comes in on the Salt Road and works out of Lastwater, the
town around the last well. The hero rides camels, surfs every big dune
face, cracks a whip at rock lips to pull herself up cliffs and at
riders to pull them off their camels, and hooks and rides the Singer,
the huge worm that lives in the sand. The hero fights with whips, a
scimitar, a spear, daggers and a maul in third person, and a horn bow,
a long rifle and a repeater in first person. Levels 1 to 15 come
through ten main-quest chapters (Dead Air to The Long Signal), side
quests, bounties and happenings, with the Undercroft as the mini
dungeon. The sky runs on a 36-minute day of dawn, noon,
golden, dusk and night that the story can hold (dawn on the first
road, the boss dusk while the mountain walks), and the sandstorm is
the zone's weather.
It is phone first (portrait and landscape touch HUDs) with a desktop
HUD, built in TypeScript with three.js and Rapier, no server. The
brief is `README.md`, the zone spec `ZONE-DESCRIPTION.md`, and where
the build stands is `NEXT.md`.

## How it is organised

Each folder has a README that shows its pictures inline. Every caption
says what is in the frame, where it is in the game (a place,
coordinates, or how to reach it) and why it is like that, pointing at
the doc or code that holds the reason. Where something is weak, the
caption says so and starts "Weak:". Where a spec asks for an hour of
the day, the caption names the mood instead.

| Section                         | What is in it                         |
|---------------------------------|---------------------------------------|
| [zone/](zone/README.md)         | Every place, in every mood            |
| [golden/](golden/README.md)     | Fixed golden frames, HUD off          |
| [hud/](hud/README.md)           | The HUD in three layouts; every panel |
| [combat/](combat/README.md)     | Weapons, skills, enemies, bosses      |
| [features/](features/README.md) | One showcase per system               |
| [clips/](clips/README.md)       | Gameplay videos, 10 s or less         |
| [trailer/](trailer/README.md)   | The 30 s trailer, with sound          |

In all: 153 stills (zone 52, golden 25, HUD 25, combat 29, features
22), each shot in portrait, landscape and desktop, so 459 takes; 16
clips with their posters, and one trailer in three files (the master, a
web copy and a silent loop); about 143 MB.

## What is not here yet

- A lightning clip. The still now catches one: zone/glass-lightning
  forces a strike on the Glass Spire (`Weather.strike` in
  `src/worldlogic/weather.ts`) and the bolt reads, and the landscape
  take of features/glassfall has one too. The clip was dropped before
  the strikes read and was not tried again in this re-shoot. The
  trailer does show it: two bolts at the spire, 6.5 s in.
- The whip pulling a rider off a camel (the clip whip-pull). Three
  stagings were tried at V2: the Banner Lancer either charged past
  the hero or wandered off up the road before the lash reached it, so
  no take showed the pull. Dropped.
- Stills dropped before V2 and not tried again in this re-shoot, each
  because the frame did not show what the caption would claim: the
  Erg in the sandstorm for golden/ (pure haze; golden/sandstorm-lastwater
  replaces it), the Mother Carrion elite (too small to read in her
  roost), the signal shard pickup (the shard did not show) and the
  Singer surfacing (it stayed under the sand in frame).
- Some frames read weak and say so: zone/the-sink; golden
  erg-from-above and the-narrows; hud aiming; combat bow, rifle,
  finback and uzur-tor; features dune-slide, four-voices and cache;
  and the clips rifle and uzur-tor.
- The play-test bots (`tools/autoplay.js` and the rest of `tools/`)
  run on wall-clock timers and would race in stepped clips, so nothing
  here uses them; every move is driven frame by frame from the media
  adapter.
- Sound in the clips: clips are silent by spec. The trailer carries the
  game's own score and effects, rendered offline.

## Single-view shots

None. Every still has a portrait, a landscape and a desktop take.

## Below the floor

None. Every section is at or above its floor.

## Hooks added

None in the game's source. Everything is driven from the page through
the game's own handle (`window.G`) and switches that already existed:
`?fresh` (a new game with no title screen) and `?q=2` (the phone
quality tier). The two things the game had no switch for are done
page-side, and neither changes play:

- God mode: `tools/media/adapter.js` wraps the hero's damage so a blow
  still lands (numbers, flinch, red edge) but health never falls below
  85%, and tops it up each frame; the death stills turn it off.
- Clean world (`A.clean(true)`, used by the trailer's shots):
  `tools/media/adapter.js` wraps the effects object so ground warnings,
  dive marks, the Cantor's floor marks, the mountain's route guides and
  the light columns over lit resonators are not drawn, and hit-stop and
  slow motion do not stretch a take. `A.clean(false)` puts them back.
  Play is unchanged: only what is drawn.
- Offline music: `tools/media/trailer/audio.ts` builds the game's own
  `AudioEngine` against an offline audio context whose clock it winds by
  hand, renders the instrument and effect buffers on the spot instead of
  in the worker, and ticks the score itself, so the trailer's sound is
  the game's real score and effects. It also eases how far an effect
  pulls the music down, and lays a low pulse (the score's own strings
  and drums) under the fight music, whose open bars read as drop-outs in
  a cut.

## How it was shot

The stills and clips were all shot from the production build of commit
`6c24d35` (the V2 remaster), served locally, on 2026-12-15. The trailer
was shot the same way from commit `659ecb4` on 2026-12-18.

- **Stills** are shot three times, once per layout, each with that
  layout's own HUD: 402x874 portrait and 874x402 landscape (both
  rendered at device ratio 2 and scaled down), and 1440x900 desktop,
  JPEG quality 80. Golden frames keep the HUD off in all three; their
  lenses are framed for landscape and open to a 72 degree field of
  view in portrait. Each section README shows a shot's three takes in
  one row; click a take for its full size.
- **Clips** are frame-stepped: the page runs on a fixed 60 Hz clock
  (`tools/media/init.js`), the shooter freezes the game every two
  simulation frames, takes a screenshot and thaws it, and ffmpeg
  assembles the frames at 30 fps (libx264, CRF 28, `+faststart`, no
  audio). CSS animations are paused with the game between frames; the
  game's frame time is the page's clock, and the HUD's toast timers
  are moved onto it.
- **The trailer** is recorded the same way at 1920x1080 with the HUD
  off, cut on a 120 bpm grid, scored offline from the game's own audio
  code (`tools/media/trailer/audio.ts`), and mastered over a layer of
  booms, risers and hits (`tools/media/trailer/design-30.json`).
- Every shot starts from a fresh save with `?media&fresh&q=2`, a
  seeded RNG. Most stage the scene directly: the
  main quest is stepped to the right chapter through the game's own
  debug jump (each earlier chapter completed through the real quest
  actions), the hero is given that chapter's level and gear and
  teleported, the mood and weather are set, enemies are spawned, the
  hero cannot die and the camera is held. That is staging, not play:
  the frames show what a player would see at that moment, but the
  moment was set up by script.

## Re-shooting it

The scripts are in `tools/media/` (its `README.md` lists each file).

```sh
# 1. build a committed HEAD in a scratch copy, outside the repo
mkdir -p "$TMPDIR/media-build"
git archive HEAD | tar -x -C "$TMPDIR/media-build"
ln -s "$PWD/node_modules" "$TMPDIR/media-build/node_modules"
(cd "$TMPDIR/media-build" && npx vite build)
node tools/media/serve.mjs --dir "$TMPDIR/media-build/dist" \
  --out "$TMPDIR/media-frames" --port 5211 &

# 2. shoot: a pool of 3 agent-browser sessions on one queue
node tools/media/shoot.mjs list                       # every id
node tools/media/shoot.mjs --url http://127.0.0.1:5211 zone/ hud/pack
node tools/media/shoot.mjs --url http://127.0.0.1:5211 --view d zone/
node tools/media/shoot.mjs --url http://127.0.0.1:5211 clips/

# 3. captions: edit shots.js / clips.js after looking, then
node tools/media/readme.mjs

# 4. the trailer, all of it: records its 19 shots and the card, then the
#    score, the cut, the sound design, the review, the web copy and loop
AUDIO_PORT=5232 node tools/media/shoot.mjs --url http://127.0.0.1:5211 \
  --workers 2 trailer
#    again from the same frames, after a change to the edit or the sound
node tools/media/trailer/make.mjs --from "$TMPDIR/media-frames"

# 5. check, then clean up
node tools/media/check.mjs
kill %1; rm -rf "$TMPDIR/media-build" "$TMPDIR/media-frames"
```

The trailer's files change only when its review passes; its strips are
in `tmp/trailer-make/review`. Add `--out tmp/try` to step 4 to try it
away from this folder. `render.mjs` starts its own Vite server on
`AUDIO_PORT` with a cache of its own (`node_modules/.vite-media-audio`);
delete that folder after. The pool reopens each browser every 40 takes,
so a long run does not stall in one browser.

Judge every picture before committing it: reject a black or loading
frame, a clipped hero, debug overlays, or a frame that does not show
what its caption says.

Sizes: this folder is in git, so keep stills at their view's size
(JPEG q80), clips under about 3 MB each, and the whole folder under
160 MB. The trailer runs at about 11 Mbps so sand and dust never block.
`tools/media/floors.json` (`trailers.files`) caps the master at 45 MB,
the web copy at 24 MB and the loop at 8 MB.
