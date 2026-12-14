# Over the western bank

[The journey](road.jpg) · [The last six cores and the fall](ending.jpg) · [The record](touch.json) · [Twenty-five rides](banks.json) · [Touch checks](caller.json)

## One game through all ten chapters

![From the wreck until the first piece of the peak lifts into the air](road.jpg)

One New game in Chromium on `ce7a72f`, 402 × 874. The [pilot](../../../../tools/look/touch/README.md) reads positions and objectives and sends touch contacts. It finished with four deaths in 36m 03s of game time, 38m 40s on the wall clock. The [preceding attempt](../r32/README.md) took 43m 39s of game time with six deaths. The pilot and the fights both varied between runs. Neither measures a first player's time.

- The first three deaths came while collecting barbs, defending Marrow and fighting the Echo in the Choir Loft. The pilot unseated Rusk on the first pass and beat the Cantor. No intervention before the mountain.
- The Singer and mounted attacks broke both rear leg cores. The pilot stopped after 52 seconds without progress on the front pair. It resumed in the same tab, dismounted and finished the legs on foot.
- The fourth death came under the chest. On return the Caller occupied the context position and hid Swap. The pilot stopped again. The prompt cleared on resuming. One manual touch brought out the bow. The pilot completed the crossing via the right rib, opened the crown and rode the fall.

![Storm on the approach, bow under the foot, the summit breaking and the ledger](ending.jpg)

No Unstuck, teleport, granted items, save edits or reload to the first ending. After the complete roll and return, the record opened again. Reloading the profile and choosing Continue restored Lastwater. The credits button returned to that position. All four [readings](touch.json) matched exactly at level 15 with five vistas and four deaths. The campaign did not complete any side stories or save a wagon.

## What the rider saw

![On the older approach the ridge swallows the saddle. The lower row stays above the bank.](ascent.jpg)

These are separate replays with a prepared start at the Cradle, at ticks 375, 435, 495, 555 and 615 from the first Hook prompt. Hold the thumb position relative to the moving camera for 29 frames per correction. The top row uses `78434b0`. The sand overtakes the saddle and the camera looks down at the player alone. In the lower row on `bd2b9dd` the head reads 2.4 seconds of approaching slope and begins climbing while there is still room. As the sand touches the belly the rider can bank into the next turn. The four circles are unchanged.

An empty Singer used to switch between surge and recovery on successive frames. A held press now regains a quarter of the reserve before resuming, without another camera punch. The first change reduced the Cradle jump to just 1.68 m of head clearance. Reading farther into the uphill dive restored the breach. The original ten-second Cradle replay passed again in all three layouts.

The [25 input runs](banks.json) held each bearing for about 0.22, 0.48 or 0.72 seconds. Sixteen used a fixed bearing between corrections at 30 and 60 Hz. Nine used the moving camera at 30, 60 and 120 Hz. All reached the shore in 16.13–19.73 seconds from mounting. After settling on the surface the saddle did not sink again in any run. In the browser replay the four crossings took 1,074 simulation ticks from mounting in each layout. These are simulation and input results. Physical phone timing remains open.

## Calling sand

![The centre prompt covered a skill in landscape before the prompt moved to the other side](skill.jpg)

A recreation of the chest return at (−130.307, −4.899) showed that keeping Swap alone could still leave the Caller over Whirling Dervish. The first portrait correction passed every rectangle test with the prompt still over the crosshair. Check the centre of the lens too.

![Old centre placement at left, then the two new handedness settings](reticle.jpg)

On `fd3b6ae` the [sixteen measurements](caller.json) used 130% text, 120% controls, safe insets, both hands, four sizes and two stances. Each sample had seven combat pads. Every interactive side measured at least 48 CSS pixels. All five touch probes per control were clear. The prompt left at least 42 pixels to the centre of the screen. Native touches switched stances both ways. This setup places the player and the open chest directly. Repeat the post-death transition in an ordinary game.

```sh
ROAD_TRACE=1 pnpm exec vitest run --maxWorkers=1 test/singer-road.test.ts test/singer-bank.test.ts
node tools/look/lenses.mjs --session salt --out shots/salt --views p,l,d --profile --pair play/salt-run reel/cradle
node tools/look/caller.mjs http://127.0.0.1:5462/ shots/caller
```
