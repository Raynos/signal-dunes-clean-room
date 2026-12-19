# The polished 30 s trailer

`signal-dunes-trailer-30s.mp4`: landscape, 1920x1080, 30 fps, 30 s.
What ships beside it, and how to remake it, is in [README.md](README.md).
Shots are the `t30-` scenes in `tools/media/trailer/shots.js`, the edit
is `trailer-30` in `cuts.json`, and the sound-design layer is
`design-30.json`. Shot from a build of commit `659ecb4`, 2026-12-18.

## What the room is proud of

| Item                                        | Seen at    |
|---------------------------------------------|------------|
| The mountain on the skyline                 | 0.0, 26.0  |
| Lastwater, the oasis town                   | 2.0        |
| The giant's bones in the Erg                | 3.5        |
| The market street and its stalls            | 5.0        |
| Lightning on the Glass Flats                | 6.5        |
| The Singer breaching                        | 8.0, 24.5  |
| Riding the Singer                           | 9.5        |
| Riding a camel beside a caravan             | 11.0       |
| Sliding down a dune's slip face             | 12.0       |
| The whip as a grapple                       | 13.5       |
| The whip pulling a lancer from the saddle   | 15.5       |
| Scimitar and spear fights                   | 14.5, 17.5 |
| A Finback bursting out of the sand          | 16.5       |
| The Cantor in his chamber                   | 18.5       |
| The mountain standing up, and its fight     | 20.0, 21.5 |
| The Singer before the mountain              | 23.0       |
| The sandstorm                               | not shown  |
| The maul and the Prism Tyrant               | not shown  |

16 of 18. The storm hides whatever it passes over, and the Tyrant never
fought back on camera, so neither got a shot.

## Storyboard

Two beats to the second. "Hero" says which way the hero faces.

| At   | Beats | Shot      | Camera and action                 | Hero     |
|------|-------|-----------|-----------------------------------|----------|
| 0.0  | 4     | sight     | crane over the town's wall        | none     |
| 2.0  | 3     | lastwater | orbit over the oasis              | none     |
| 3.5  | 3     | skull     | push in on the bones              | none     |
| 5.0  | 3     | market    | dolly up the market street        | none     |
| 6.5  | 3     | glass     | dolly; two bolts at the spire     | none     |
| 8.0  | 3     | breach    | push in as the Singer breaks out  | none     |
| 9.5  | 3     | ride      | leads the jaws; hero on the back  | front    |
| 11.0 | 2     | camel     | leads the camel past the caravan  | front    |
| 12.0 | 3     | slide     | flanks the slide                  | side     |
| 13.5 | 2     | grapple   | rises with the whip               | side     |
| 14.5 | 2     | dervish   | scimitar, two cuts on a strider   | side     |
| 15.5 | 2     | unseat    | whip, lancer out of the saddle    | front    |
| 16.5 | 2     | finback   | rolls clear as it tears past      | side     |
| 17.5 | 2     | sweep     | runs in; spear fells two raiders  | side     |
| 18.5 | 3     | cantor    | blade on the robe; his ring       | side     |
| 20.0 | 3     | wake      | the mountain stands, from below   | none     |
| 21.5 | 3     | stomp     | the fist lands behind the run     | front    |
| 23.0 | 3     | ram       | the Singer arcs before it         | none     |
| 24.5 | 3     | hero      | scimitar out; the jaws come down  | front    |
| 26.0 | 8     | card      | title over a drifting vista       | none     |

## How the sound holds

The fight music leaves open ground between its blows, and every effect
pulls the score down to let itself speak. In a cut both read as the
sound dropping out. `audio.ts` eases that pull, and an edit's `bed`
lays a pulse of the score's own strings and drums under a state. From
8 to 26 s the momentary level never falls below -16.7 LUFS.

## How the blows land

The game strikes everything in a move's reach at one moment of the
swing, often before the blade arrives. `contact()` in `shots.js` holds
each strike until the blade itself meets the body, puts the flash at
that point and rests the blade there for a few ticks. `stand()` keeps a
foe in its place, facing the hero, until the first blow. Both act only
while a `t30-` shot is being recorded.

## How the slide stays on the sand

The rig stands the hero upright at one point of the ground, so on a
steep face one boot hangs, and a tick off the ground stands him up.
`surf()` in `shots.js` leans him to the slope, holds the surf pose and
eases his height over a crease. It acts only in `t30-slide`.

## The bar, and the check

Read by the cut's own maker on the finished file, not by an outside
reviewer.

| Line | What it asks                               | Result        |
|------|--------------------------------------------|---------------|
| B1   | 1080p, 30 fps, H.264 High, 30.0 s          | pass, machine |
| B2   | at least 7 Mbps, about 40 MB               | pass, machine |
| B3   | -14 LUFS, true peak under -1, no drop-out  | pass, machine |
| B4   | first frame is a full, bright cover        | pass, machine |
| B5   | no black, white or flat frame              | pass, machine |
| B6   | nothing frozen; shots 0.4 to 4.2 s         | pass, machine |
| B7   | hero faces the lens or is side-on          | pass          |
| B8   | no sliding feet                            | pass          |
| B9   | grounded, armed, no clipping               | pass, nit 1   |
| B10  | one subject, one action, at a glance       | pass, nit 2   |
| B11  | every blow lands in frame                  | pass          |
| B12  | no bars, rings, prompts or numbers         | pass          |
| B13  | lens never inside the world                | pass          |
| B14  | no pop-in, holes or missing textures       | pass          |
| B15  | no empty frames                            | pass          |
| B16  | no repeats                                 | pass          |
| B17  | every lens moves, eased                    | pass          |
| B18  | framing, level horizon, headroom           | pass, nit 3   |
| B19  | motion flows over the cuts                 | pass          |
| B20  | each place in its best light               | pass, nit 4   |
| B21  | world, play, spectacle, card               | pass          |
| B22  | cuts and impacts on the beat               | pass, nit 5   |
| B23  | in and out mid-action                      | pass          |
| B24  | at most three lines of text                | pass          |
| B25  | title readable over a living picture       | pass          |
| B26  | at least 80% of the proud list             | pass, 16 / 18 |
| B27  | shows breadth; names no engine             | pass          |
| B28  | the last ten seconds are the biggest       | pass          |
| B29  | the game's score and effects, on picture   | pass          |
| B30  | booms, riser, whooshes, hits, sting        | pass          |

Nits left in:

1. The strider's muzzle brushes the hero's hand at the first cut, 14.6 s.
2. The hero is about 200 px tall beside the Singer he rides (9.5 s).
3. The mountain's head is cut by the top edge for the first half second
   of 21.5 s; it is in frame when the fist lands.
4. Half of the bones (3.5 s) lie in a dune's shadow.
5. The scimitar's two cuts (14.6 and 15.2 s) fall between beats.
