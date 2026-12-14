# The second jump

[Jump at the crest](crest.jpg) · [High speed approach](pull.jpg) · [Portrait hands](hands.jpg) · [Landscape hands](wide.jpg) · [Attempt log](runs.json)

![Steer along the rising sand, catch the wake, jump a second time, lash the seam and break the right plate](crest.jpg)

1. Lock on to Old Clatter from about eight metres away. Wait for the dive. Jump over the moving edge.
2. Turn along the bank before landing. In this approach pull the stick down as the camera turns. Flick Dodge down to slide. Keyboard players can hold Slide.
3. Listen for two rising taps. Look for the pale crest on Jump. Press it while the sand carries you.
4. When the seam comes into reach, tap Lash. Strike when the line goes slack. A plate falls and leaves the shoulder exposed. A late landing still leaves a grounded fight.

## Two ways back to the shell

![The earlier steering input carries the courier further and stretches the cord](pull.jpg)

The first route steers with the slide. The second starts steering in the air, takes a longer leap, allows 216 ms after the offer and holds Lash for at least 81 ms. Both have a prepared start with level 5 equipment, a live opponent, no roaming packs and standard movement, camera and damage. The [previous route](../r39/README.md) still takes the seam from the bank in one jump.

| Game at `455a124` | Jump, catch, jump | Throw, latch, release | Weak hit | HP | Highest sampled calls / triangles |
|---|---|---|---|---|---|
| Together, portrait | 131, 163, 174 | 186, 196, 208 | 222 | 240 | 128 / 524,169 |
| Together, landscape | 131, 163, 174 | 186, 196, 209 | 222 | 240 | 155 / 667,344 |
| Together, desktop | 131, 163, 174 | 186, 196, 209 | 222 | 240 | 149 / 649,115 |
| Early, portrait | 132, 164, 176 | 198, 208, 223 | 241 | 240 | 96 / 502,551 |
| Early, landscape | 132, 164, 176 | 197, 207, 222 | 240 | 240 | 154 / 657,799 |
| Early, desktop | 132, 164, 176 | 197, 207, 222 | 240 | 148 / 644,787 |

Each row is a separate replay. Times are ticks at 60 Hz from the start of the encounter. The 50 damage weak hit broke the same right plate on all six takes. The Jump target stayed at a fixed size and position within each take. The call counts sample 19 and 23 moments. A caption hid the target bar in the first portrait attempt. The new replay checks that the rectangles stay separate.

## What went wrong on touch

Each batch used Chromium touch emulation in real time. Alternate normal and mirrored controls. Start a fresh profile for each turn. Before the profile change, several rotations recorded no pointer events. The starting point, opponent, gear and lock are prepared. The driver reads game state, then sends button and stick contacts. It has knowledge of the attack. A first-time player may do quite differently.

| Code | Gesture | Plate breaks out of eight | What happened |
|---|---|---|---|
| `5e4e21a` | Steer with slide | 8 | The lift accepts a hop for up to 250 ms after an automatic take-off. |
| `e0e9869` | Steer with slide | 7 | One slide arrived 367 ms after the first jump, too slow on the bank. |
| `e0e9869` | Start steering in the air | 3 | The seam was on offer at all eight touches. Five releases lost height during the tap. |
| `8903be7` | Same | 7 | Keep a valid launch through 120 ms of a tap. One offer lasted only 83 ms and the finger missed it. |
| `455a124` | Same | 8 | Angle the launch away from rising sand with the speed already earned. |

All eight final runs received the second touch on the lit button. The bearing of the stick and the available energy stay the same. On an uphill take-off at speed the launch can turn up by at most 0.22 radians. A long hold, changed aim, a blocked or closed joint, or a cancelled cast can still lose the seam. The [attempt log](runs.json) includes the four batches after the cue was added.

## Timing sweep

The [simulation](../../../../test/wake-mastery.test.ts) uses actual collision, combat and camera. Try two sets of 108 combinations at 30, 60 and 120 Hz. The first set starts steering with the slide. The second uses early steering. Of the first set, 90 caught the bank and broke the plate. All 18 misses had the latest jump and one of the two latest slide entries. None suffered damage. The faster set had 100 breaks before the uphill change and 108 afterwards. Across the faster set the smallest maximum height reached before pressing Lash went from 39 cm to 73 cm. The log measures visible time in whole simulation steps through the step of the press. Extent is the greatest offset of the target in either axis from screen centre in half-frame units. Travel is the greatest displacement along this cut between take-off and pressing Lash, measured from where speed was gained.

```sh
MASTERY_GRID=1 pnpm exec vitest run --maxWorkers=1 test/wake-mastery.test.ts test/lash.test.ts test/clatter.test.ts test/clatter-lens.test.ts --disableConsoleIntercept
pnpm exec vitest run --maxWorkers=1 test/wake.test.ts test/audio-field.test.ts test/ui-input.test.ts
node tools/look/lenses.mjs --session jump --out shots/jump --views p,l,d --profile --pair play/back-cut play/long-cut
node tools/look/touch/clatter.mjs http://127.0.0.1:5462/ shots/steer pl 4 steer
```

Test the move with someone learning the jump on a physical phone. Ask them to try it again without sound and to escape the same fight without using the bank. Check the fastest turn by hand. In a few real-time landscape attempts the camera leaves part of the animal below the frame just after the break.
