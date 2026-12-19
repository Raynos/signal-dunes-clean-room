# The trailer

![Poster: the mountain on the skyline](signal-dunes-trailer-30s-poster.jpg)

## Signal Dunes in 30 s

A mountain stands on the skyline over a desert of giant dunes, and
before the end it gets up and walks. On the way there you race a camel
past a caravan, surf down a dune's face, haul yourself up a cliff by
your whip, and hook and ride the Singer, the huge worm that lives under
the sand. Every shot is the game itself, cut to its own score.

## The files

| File                                  | What it is               | Size    |
|---------------------------------------|--------------------------|---------|
| `signal-dunes-trailer-30s.mp4`        | The master, 1080p, sound | 43.1 MB |
| `signal-dunes-trailer-30s-web.mp4`    | The same, for a website  | 23.1 MB |
| `signal-dunes-trailer-30s-loop.mp4`   | 720p, silent, no card    | 7.7 MB  |
| `signal-dunes-trailer-30s-poster.jpg` | Frame 0 of the master    | 0.4 MB  |

Watch [the master](signal-dunes-trailer-30s.mp4), [the web
copy](signal-dunes-trailer-30s-web.mp4) or [the
loop](signal-dunes-trailer-30s-loop.mp4). All are H.264 High at 30 fps.
The loop is the first 26 s, the shots before the title card, so it crops
cleanly on a tall screen.

- What: 19 shots and a card in three acts: the world (the mountain,
  Lastwater, the bones, the market, lightning on the glass), the play
  (the Singer, the camel, the slide, the whip, four fights), and the
  mountain itself.
- Where: every shot is a scene in `tools/media/trailer/shots.js`; the
  edit is `trailer-30` in `cuts.json`, the sound design
  `design-30.json`, the card `trailer.cards.t30` in
  `tools/media/adapter.js`. The storyboard and the checks are in
  [TRAILER-30.md](TRAILER-30.md).
- Why: a desert whose mountain is the final boss and whose sand hides
  something you can ride (ZONE-DESCRIPTION.md, Main quest and In the
  zone).
- How: the HUD is off and every frame is recorded on a fixed clock. The
  sound is the game's own score and effects, rendered offline, over a
  layer of booms, risers and hits. Staging is the same as the stills:
  the story is stepped to the right chapter, foes are spawned, the hero
  cannot die, lenses are held.

## Remaking it

One command, with `serve.mjs` running on a build ("Re-shooting it" in
`../README.md`):

```sh
node tools/media/shoot.mjs trailer
```

It records the shots and the card, renders the score, cuts, masters and
reviews, and replaces the four files here only when the review passes.
After a change to the edit or the sound alone, `trailer/make.mjs --from
<frames>` does the same from frames already recorded, in about a minute.
