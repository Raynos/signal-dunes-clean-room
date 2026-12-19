# Trailers

## New: the polished 30 s trailer

![Poster, polished 30 s](signal-dunes-trailer-30s-poster.jpg)

[signal-dunes-trailer-30s.mp4](signal-dunes-trailer-30s.mp4), landscape,
with its storyboard and checks in [TRAILER-30.md](TRAILER-30.md). Twenty
new shots in three acts: the world (the mountain, Lastwater, the bones,
the market, lightning on the glass), the play (the Singer, the camel,
the slide, the whip, four fights), and the mountain itself; then the
card. The older cuts below stay until this one is approved.

To re-cut it: `render.mjs trailer-30`, `cut.mjs ... trailer-30 --aspect
l`, `polish.mjs` and `levels.mjs` with `design-30.json`, then
`review.mjs --card 26`, which must pass.

## The older cuts

Two cuts, 30 s and 15 s, each in landscape (1920x1080) and portrait
(1080x1920), H.264 at 30 fps with AAC sound. Every shot is the game
itself with the HUD off, recorded frame by frame on the fixed clock;
the edit is cut to a 120 bpm grid, and the sound is the game's own
generative score and effect recipes rendered offline through its own
mix (`tools/media/trailer/audio.ts`, from `src/audio`). The last ten
beats are the title card, which flashes up from white. Staging is the
same as the stills: the story is stepped to the right chapter, foes
are spawned, the hero cannot die, lenses are held.

| File                                                           | Length |
|----------------------------------------------------------------|--------|
| [signal-dunes-trailer-30s.mp4](signal-dunes-trailer-30s.mp4)   | 30 s   |
| [signal-dunes-30s.mp4](signal-dunes-30s.mp4)                   | 30 s   |
| [signal-dunes-30s-portrait.mp4](signal-dunes-30s-portrait.mp4) | 30 s   |
| [signal-dunes-15s.mp4](signal-dunes-15s.mp4)                   | 15 s   |
| [signal-dunes-15s-portrait.mp4](signal-dunes-15s-portrait.mp4) | 15 s   |

## The 30 s cut

![Poster, 30 s](signal-dunes-30s-poster.jpg)

The Salt Road at dawn with Uzur-Tor on the skyline as a spired
mountain over Redwall,
Lastwater from the air, the camel at the gallop toward the dune
arches, the slide down the Razor's slip face,
riding the Singer across the Erg, the whip up Farseer Rock, a
scimitar fight with jackals, a caravan on the road, the sandstorm
swallowing Lastwater, the Cantor in his chamber, and Uzur-Tor
walking under the boss sky; then the card. The score moves explore,
combat, boss and title, with the game's own gust, gallop, slide,
breach, whip, swing, hit, camel, boss and spire effects on the cuts.

- What: the zone in the order a player meets it, the travel first
  (camel, slide, Singer, whip), then the town in a storm, then the
  fights down to the final boss.
- Where: every shot is a scene in `tools/media/trailer/shots.js`
  with its place; the edit is `tools/media/trailer/cuts.json`.
- Why: a desert whose mountain is the final boss and whose sand
  hides something you can ride (ZONE-DESCRIPTION.md, Main quest and
  In the zone).
- Weak: the hero is small at the foot of the Uzur-Tor shot, and the
  sandstorm in Lastwater is a slow fade rather than a wall arriving.
  The Glass Flats lightning was planned for the caravan's slot but
  no strike read on camera then; it was not tried again in the V2
  re-shoot.

![Poster, 30 s portrait](signal-dunes-30s-portrait-poster.jpg)

## The 15 s cut

![Poster, 15 s](signal-dunes-15s-poster.jpg)

The Salt Road and the mountain, riding the Singer, the whip up
Farseer Rock, the scimitar fight, a caravan and Uzur-Tor walking,
then the card.

![Poster, 15 s portrait](signal-dunes-15s-portrait-poster.jpg)

## Re-cutting

See "Re-shooting it" in `../README.md`, step 4. The shots are
recorded once per aspect; `cuts.json` takes frames from each by beat,
so a re-cut needs no new recording. Run `trailer/render.mjs` from the
scratch build copy with Vite's cache pointed outside `node_modules`
(it is a symlink to the repo's).
