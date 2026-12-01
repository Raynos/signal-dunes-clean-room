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
dungeon. The game has no clock: the sky is one of seven moods (dawn,
noon, golden, dusk, night, the sandstorm and the boss dusk) that the
main quest picks per chapter, and the sandstorm is the zone's weather.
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
| [trailer/](trailer/README.md)   | Two trailers, landscape and portrait  |

In all: 153 stills (zone 52, golden 25, HUD 25, combat 29, features
22), each shot in portrait, landscape and desktop, so 459 takes; 17
clips with their posters and 4 trailers; about 85 MB.

## What is not here yet

- Lightning: the strikes over the Glass Flats are a flash of a few
  frames and a small spark far off, so neither the still
  (zone/glass-lightning, "Weak:") nor a lightning clip caught one
  that reads. The clip was dropped and the trailer has a caravan in
  that slot. A lens held on a forced strike site
  (`Weather.strike` in `src/worldlogic/weather.ts`) would fix it.
- "The Mountain Walks" as a zone still: jumping to that chapter runs
  the boss's wake cutscene, so the frame was the cutscene; zone/ has
  the boss dusk from Lastwater Rock instead.
- Stills tried and dropped, each because the frame did not show what
  the caption would claim: the Erg in the sandstorm for golden/ (pure
  haze; golden/sandstorm-lastwater replaces it), the Mother Carrion
  elite (too small to read in her roost), the signal shard pickup (the
  shard did not show) and the Singer surfacing (it stayed under the
  sand in frame).
- Some frames read weak and say so: zone/the-sink, zone/glass-lightning
  and zone/red-gate; golden erg-from-above, the-narrows, the-pulpit and
  kite-roost; combat rifle, finback and marrowjaw; features dune-slide,
  four-voices, cache, sandstorm-front, glassfall, chord-stones and
  whip-grapple; and the clip uzur-tor (the hero is small under the
  boss).
- The play-test bots (`tools/autoplay.js` and the rest of `tools/`)
  run on wall-clock timers and would race in stepped clips, so nothing
  here uses them; every move is driven frame by frame from the media
  adapter.
- Sound in the clips: clips are silent by spec. The trailers carry the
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
- Offline music: `tools/media/trailer/audio.ts` builds the game's own
  `AudioEngine` against an offline audio context whose clock it winds
  by hand, renders the instrument and effect buffers on the spot
  instead of in the worker, and ticks the score itself, so the
  trailer's sound is the game's real score and effects.

## How it was shot

The stills were shot from the production build of commit `b970912`,
served locally, on 2026-12-01; the clips and trailers from commit
`aa92536` on 2026-11-30. The game's code is the same at both: the
commits between them add only this library.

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
- **Trailers** are recorded the same way at 1920x1080 and 1080x1920
  with the HUD off, cut on a 120 bpm grid, and scored offline from the
  game's own audio code (`tools/media/trailer/audio.ts`).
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

# 2. shoot (one agent-browser session, closed at the end)
node tools/media/shoot.mjs list            # every id
node tools/media/shoot.mjs zone/ hud/pack  # sections and/or ids
node tools/media/shoot.mjs --view d zone/  # one view of a section
node tools/media/shoot.mjs all             # everything

# 3. captions: edit shots.js / clips.js after looking, then
node tools/media/readme.mjs

# 4. trailers: record both aspects, the card, the sound, then cut
node tools/media/trailer/shoot.mjs l all
node tools/media/trailer/shoot.mjs p all
node tools/media/trailer/shoot.mjs l --frames "$TMPDIR/media-frames" card
node tools/media/trailer/shoot.mjs p --frames "$TMPDIR/media-frames" card
(cd "$TMPDIR/media-build" && node tools/media/trailer/render.mjs)
node tools/media/trailer/cut.mjs "$TMPDIR/media-frames" docs/media/trailer

# 5. check, then clean up
node tools/media/check.mjs
kill %1; rm -rf "$TMPDIR/media-build" "$TMPDIR/media-frames"
```

Run `render.mjs` from the scratch copy, not the repo: it starts its
own Vite server, and its cache must not land in the shared
`node_modules`. Shoot in runs of 40 ids or fewer; a long run can lose
its browser connection.

Judge every picture before committing it: reject a black or loading
frame, a clipped hero, debug overlays, or a frame that does not show
what its caption says.

Sizes: this folder is in git, so keep stills at their view's size
(JPEG q80), clips under about 3 MB each, trailers under 15 MB, and the
whole folder under 120 MB.
