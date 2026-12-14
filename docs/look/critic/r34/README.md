# The third beat at Red Gate

[Four poses](accents.jpg) · [Two camera passes](step.jpg) · [Six frames with controls](step-wide.jpg)

![Six shots from the close exchange through the gameplay camera.](step-wide.jpg)

Catch the saddle as the camel passes. On foot Rusk still gives two little steps in the rhythm of those hooves. The first dip of his shoulder is a lie. Wait for the sound above or below it. If the cloth cracks above his shoulder, run into the cut and slide. If the heel grinds into the road, jump. The chance to get in close is the stumble. A retreat still works.

## One kit and six approaches

Run `test/gate-duel.test.ts` from the west side of the road at (183, −5). A level 11 courier starts on 410 health with Tulwar, Bonepicker, Kitewing and Ninebraid. Rusk has 3,831. No potions, position resets, added invulnerability or extra equipment. Lock aim, an isolated encounter and seeded combat rolls. Every read of an opening in these tests is perfect. These figures describe the rules under repeatable input.

| Input at 30 Hz | End | Health left | What happened |
| --- | ---: | ---: | --- |
| Walk into the pass and attack | 17.30 s | 0 | Hit by two passes and a hook |
| Unseat on the first pass and keep attacking | 21.37 s | 0 | Four hits on foot |
| Roll at the first dip | 25.87 s | 0 | Three feints caught the courier |
| Jump, but start each slide early | 27.40 s | 0 | Two clear jumps, three late hits after a stall |
| Back up on the warning and roll | 46.80 s | 410 | Nine attacks avoided, no bonus openings |
| Move on the last sound | 29.80 s | 410 | Three slides and two jumps |

The last route starts a 320 ms held slide or 180 ms jump press 210 ms after the cue. It does not look at the windup fraction to decide when to move. It still uses that information to stop attacking. At 60 Hz this won in 29.40 seconds with all five crossings. At 120 Hz it won in 28.92 with four bonus openings. The direct timing controls at all three rates also finished without damage. A clean crossing adds the existing 0.76 seconds of recovery and multiplies exposed damage by 1.32. The new work makes that recovery visible and audible.

## Why the first slide failed

The first browser attempt held the lash until the saddle label disappeared. It reached the shelf. On a tap it reached Rusk. The subsequent slide worked in a simulation with a centred lock, but the game camera looks across the road. A slightly different heading made the courier rise on the frame of contact. The speed one step earlier was 2.19 m/s. The next step took it below 2. A hit cost 150 health.

A deliberate held tuck now finishes its first 280 ms under the same drag if it still has motion. Release, braking and a stop take priority. This grants no speed or invulnerability. On the raised stone in `test/duel-pose.test.ts` the courier stays down through the stride, stops on release and rises on braking. At 30, 60 and 120 Hz an exhausted slide still requires a fresh press. An early tuck still loses the full fight.

## Read the crossing with the sound off

![High, low and the two misses. Control above, revised gestures below.](accents.jpg)

The upper four are held poses at `91c2ae5`. The lower row uses the changes through `8f1473d`. Rusk raises the cut end high on the true commitment or brings it to his boot. Carry his hips and head past the knee after a miss and let the loose key ring against its fittings. One sharp sound in the upper register or a gritty thud low in the mix. The accent and the pose share the same beat. A stumble replaces the last caption.

A second piece of the Hollow Banner flies from the moving pole. Its two points, gold welt and open centre survive a change of side. Nine moving sections follow the actual attachment, with wind, weight and a floor. The pole model measured 2.39 from the grip to its final vertex where the renderer had assumed 2.24. Fit it to the real end. A geometry test reads every part and checks the result against the intended point. The short arc uses the world positions of the moving grip and tip and shares a draw with the courier’s strokes.

![The same five moments from the gameplay camera, before and after closing the arm.](step.jpg)

The upper row is the first cue pass. The lower row includes the close camera, cloth and arc at `b8f06d8`. The paired run samples ticks 513, 540, 565, 856 and 885. Both use a logical input script with the live camera, physics, hit pauses and feedback. Only the opening state and input are staged. Hiding the HUD leaves that camera in place. The view closes once the captain is back on his feet and the player is in close melee. At the high cue the portrait arm settles near 4.89 m, down from 7.66 m. The approach, fall, role of the stick and the direction used for steering stay intact.

### Live samples

| Layout | Health after the two crossings | Peak draws | Peak triangles |
| --- | ---: | ---: | ---: |
| 402 × 874 | 410 | 119 | 454,948 |
| 874 × 402 | 410 | 137 | 569,437 |
| 1440 × 900 | 410 | 132 | 564,483 |

In a second pass the recorder checked each active frame from the world position of the grip to the end of the pole. It measured the nearest point on that segment to the courier's head marker during the slide and the two boot markers during the jump. The shortest distances were .360 m and .373 m in portrait, .345 m and .373 m in landscape. These are joint measurements. Fabrics and the skin have their own thickness. The separate ten-second pass from the road recorded 600 ticks on each phone layout, both with the saddle pull and no camera holds.

Peaks are independent across 40 samples per layout. The phone layouts run in a desktop browser. A human doing the gesture on a warm handset still needs to test the timing and readability. The ordinary shelf route also completed the optional unseat in portrait and landscape.

```sh
DUEL_TRACE=1 pnpm exec vitest run --maxWorkers=1 test/gate-duel.test.ts
pnpm exec vitest run --maxWorkers=1 test/duel-pose.test.ts test/banner-pose.test.ts test/pulpit-key.test.ts test/audio-field.test.ts test/hunts.test.ts
pnpm exec vitest run --maxWorkers=1 test/lens.test.ts test/clatter-lens.test.ts test/melee-lens.test.ts test/blade-trail.test.ts
node tools/look/lenses.mjs --session gate --views p,l,d --profile --pair --out shots/gate play/gate-step play/gate reel/gate proof/rusk
```
