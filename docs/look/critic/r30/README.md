# A climb on glass

**[Watch all ten crossings in stereo](ten.mp4)** · [Contact sheet](ten.jpg) · [Music and cue times](sound.json) · [Inputs and voice starts](traces.tar.gz)

![Same tick, with controls on the left](ten.jpg)

100 seconds, ten chapters. Left and right show the same exposure under the gameplay camera. The bars below record actions, the two circles movement and look. The chapter setup is staged. From there play runs on the real simulation and the real sound graph driven at 60 ticks a second. See [how it was recorded](../../../../tools/look/sound/README.md#ten-crossings). This is a recording at fixed time. An ordinary player and device can have quite different timing.

| Start | Follow the sound |
|---|---|
| 0:00 | A string crosses the wreck. Listen for First Sight at 6.45 seconds. |
| 0:10 | A worker pours from a water skin. At 9.53 seconds the courier steps into the well. |
| 0:20 | The slide breaks off, starts again and launches under the arch. |
| 0:30 | The lash goes out on tick 172. It catches on 182 and the plate breaks on 211. |
| 0:40 | On tick 120 the Singer takes up the tune. Listen for the blow of the breach on 463. |
| 0:50 | The storm gives way to the duel. The charge reaches the glass on 158. |
| 1:00 | The hoof warning comes before contact. Rusk lands on 235. |
| 1:10 | The four notes begin on 0, 44, 87 and 130. The chest opens on 205 with no fifth strike. |
| 1:20 | The sound of the vault falls away. Listen for a slab shearing off on 111. |
| 1:30 | Three latches on 183, 339 and 427. The prompt to plant the Heart appears within reach. |

The earlier [silent version](../r26/README.md) hid a problem. Clatter was playing the Singer tune and the road score stayed on as Rusk charged. Quest actions pinned them until another action overrode the choice. Now a phrase from the story can lead an encounter and the live fight takes over. The first note of the Cantor's crescendo was missing from the earliest recording because the recorder started after that frame. The graph now runs during the lead-in. Every strike was present in the final take.

[Five frames of the last climb](last-climb.jpg) · [The old and new Wormgrave](wormgrave.jpg)

## The final ascent

The travelling bow and the lash are both useful here. From left to right, the Cantor's second phase in the vault, a shot at an exposed chest core, the catch on the crown, planting the Heart and the fall seen over Lastwater. The five frames come from one earned character at different times in the [portrait journey](../../../../tools/look/touch/README.md). The controls disappear for the last two shots because the game takes the camera.

A pilot reads the scene and objectives, then uses touch contacts in a 402 × 874 Chromium viewport. It reached the Cantor with an empty waterskin. The last chord gave it time to recover from 435 health to 485. It finished the duel at 313 after two ring jumps and four lash attempts at the free arm. In the open world it rode through the two rear cores, turned west around Lastwater and went after the forelegs from the saddle. It jumped off for the chest, climbed the right side and planted the Heart with 306 health and three drinks. This was an assisted run with stops and a rescue. Device performance and independent play remain open.

## The eldest Singer

The left column shows the old shelf, ribs and landing. The right shows the same cameras at `63787ad`. The broken crown and articulated spine frame the Spire. The skin of a jaw now continues through the fracture to its marrow. The socket is one swept arch over a timber step with a ring and a woven signal visible from either side. The previous hold, collider and world stamp `5f6a7bfbf74ec45e` stayed in place.

The engine tests each distant moving silhouette against the actual vertices of a row of sand between it and the camera. A low spot that might reveal a hand keeps the whole character. This changes the camera pass only. The shadow, collision and actor continue as before. The audit renders the same pose with and without the test, reads both scene buffers before colour grading and compares every RGB value.

```sh
node tools/look/lenses.mjs --views l,p,d --pair --profile --audit-dunes proof/wormgrave
```

Nine poses at each size, zero differing scene pixels. The peak landscape shot used 184 draws and 575,968 triangles. Portrait peaked at 134 draws and 414,070 triangles. These counts cover the fixed views only.

## What the ledger leaves out

[Ending, credits and reopened ledger](ledger.jpg) · [Route and interruptions](touch.json)

The ledger reads **48m 17s**, level 15, two falls, five vistas and zero wagons saved. The complete character went from New to the final dialogue. The pilot saw the same values on first completion and after the credit roll, then again on Continue and after closing the credits early. The recorded journey time excludes pauses. The two recorded deaths were a Dust Jackal after the Erg guards and a Fulgurite Golem at Glass. An Unstuck return inside the Loft does not count as a death.

This run started on `4522a06` and resumed on `676ca7e` after the Kite Migration shader failure. The same profile survived that restart, a browser disconnect near Marrow and a return to the top of the windlass. The pilot needed new approaches at the camel pen, the Erg keyway, Ysolde's ledge, the three golems and the west side of Lastwater. The change from legs to chest briefly owns the camera and hides the leap control. The pilot now waits for the deck to return.

* The windlass came back up when the landing filled with pursuers from the approach. Continue cleared the patrol. In `ee7f76d` ground pursuit expires after a sustained vertical escape. Mounted enemies now check the width of their bodies against the cliff and steer home. The occupied landing still sends a rider back up.
* The pilot cleared the Loft parapet from the high landing with just one of five kills. It reached the locked bronze gate from the wrong side. Two taps on Unstuck returned it to the last checkpoint. In `4d8ca64` the gate lifts from below, then shuts after the player crosses. The Cantor sleeps until the real third chord. The new route passed at 30, 60 and 120 Hz in the motor tests.
* The first credits ended beside Imra in Lastwater. Continue loaded the previous rest at the foot of the Pulpit. The illustrated ledger is identical at both locations. The position in the trace is the reliable evidence of the discrepancy.

### Returning home

At `3b709c0` the conversation with Imra saves Lastwater once. A fresh portrait run of the epilogue from an earned desktop checkpoint ended at (−11.54, 50.87) by the gate. The credit roll left the player there. Continue found the town stop (−8.00, 14.00). The button in the reopened credits kept the same place and all four readings of the record matched. The earlier [portrait save](touch.json) opened in Redwall at (167.33, −15.74) with the correct “Resume journey” action. The old save format cannot tell which camp was chosen after the ending. The fix leaves that decision alone. A test walks through completion, another camp, a duplicate completion event, Continue and both screens.

## Through the moving lens

[Per-take numbers](budget.json) · [Earlier silent film](../r26/crossings.mp4)

On `63787ad` every one of the ten prepared crossings ran for 600 ticks in portrait and again in landscape. Zero camera holds and zero errors. The maxima over all 12,000 ticks were 160 draws on the moving shoulder and 638,809 triangles at Old Clatter. The phone thresholds are 184 and 671,000 respectively. These are submits and geometry counts. The clock is fixed so the run gives no frame-rate estimate.

320 frozen poses also had the two additional renders described above. All 449,725,440 scene pixels matched exactly. The sand hid enough to skip at least one draw in 130 poses. The rest provide a control, including the chamber underground. In the file, `peak` and `at` give the maximum calls and triangles on ordinary ticks and the first tick of each maximum. `saved` sums the two differences over the frozen pairs in each take. No added redraw enters a gameplay tick.

```sh
node tools/look/lenses.mjs --views p,l --pair --profile --audit-dunes --out shots/budget reel/
node tools/look/crossing-budget.mjs shots/budget
```

## When the chime is behind you

![Four angles under the row, before and after](under-beam.jpg)

The top four images reproduce the obstruction at the second through fifth Loft notes. The bottom four show the same inputs to the orbit with the cutaway. `proof/loft-axis` places the player at recorded positions, steps the ordinary orbit and supplies the strike events. All eight tested portrait poses had identical player and camera coordinates across the two builds. The rail dissolves locally across the view. The pendulum and its own glow yield together. The socket under it keeps its light.

`play/chimes-1` through `play/chimes-3` start each gallery cleared and take movement and interaction input from there. At all three sizes the Hall rang on ticks 7, 62, 118 and 174. The Echoing Stair rang on 7, 63, 117 and 172. The Loft rang on 7, 62, 117, 170, then opened on 225 at the silent socket. Every take advanced its quest without a camera hold. Phone maxima across the sampled views of the walks were 89 draws and 348,641 triangles.
