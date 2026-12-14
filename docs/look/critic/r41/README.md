# A track before the charge

[The pannier](pack.jpg) · [A skitter crosses the drag mark](flight.jpg) · [Approach, jump and landing](hunt.jpg)

![The broken pannier on the slope, including the rim, carry strap and dropped jug](pack.jpg)

The start of the old furrow is a fallen jar from Lastwater. The downhill shoulder of the pot is buried 51 mm. A long loose strap points toward the shell. The skitter raises its head, runs across the marks and puts its own trail through them. It has no hostile slot or lock target. After the player passes, the wind fills the channels back in. The jar stays. This is scenery beside the route, with no solid or save change.

## How the approach plays

![The two claw marks and the scavenger at the start of a hunt](flight.jpg)

In the first attempt the skitter disappeared behind the player and left the portrait screen. Moving its start beyond the pot and curving the run toward the shell kept it in view through the dive. The heroine can still momentarily pass in front of it. The rig follows the local slope. Tests at 30 and 120 Hz left identical prints and checked the contact point throughout the crossing.

![Taking the bounty, passing the dropped water, getting the lock and clearing the charge](hunt.jpg)

At `5188023` the camera follows the ordinary eastern approach from (−195, 131) at 76% stick input, with the level 5 kit and notice already in hand. The enemies can spawn normally. The fixture selects an initial heading, requests lock only when Clatter enters combat, then requests Jump on the active cut. The controller knows the state of the attack.

| Take | First sampled lock | First sampled jump during the cut | Result at tick 395 |
|---|---|---|---|
| Before the spire, facing away | 237 | 347 | Locked on Clatter, no incoming hits |
| At the spire cue, facing the path | 165 | 288 | Locked on Clatter, no incoming hits |

Portrait, landscape and desktop agreed. A stationary player about 7.5 m behind the beast stayed outside its hearing radius. Approaching quietly from behind halves its 14 m radius. The test now steps further down the slope. The spire cue is a deliberate overlap of the Singer breach with the hunt. No normal trip across the map is that quick.

## Cost of the turn

With the new load on the bank, the shorter turn in landscape passed the 671,000 triangle limit. The pack was visible at just over 20 m. Several much larger groups of distant buildings were completely hidden behind sand. The camera could travel past the old 232 m limit on the west side. On `d252d79`, project the full bounds of each static tile with at least 128 source triangles on to rows of the rendered dune grid. Keep the tile if any part can be seen. The sand itself, moving mountain and shadows keep their usual paths. The selected detail level persists while the cell is hidden.

| Landscape frame | All scenery, calls / triangles | With dune test | Changed colour pixels |
|---|---|---|---|
| Back cut 249 | 154 / 688,208 | 105 / 545,955 | 0 |
| Long cut 274 | 156 / 678,663 | 103 / 525,753 | 0 |
| Clatter ending | 158 / 695,767 | 108 / 542,773 | 0 |

These are paired frozen replays. The original lens and the new one both draw the pack and both cast its shadow. In 60 paired positions, including the well, First Sight and the view over the Erg, all 84,323,520 pixels before grading matched. The highest sampled live triangle counts in those three fights were 545,955, 550,753 and 560,789 respectively.

| Held landscape view | Static cells | CPU ms with all cells eligible | CPU ms with dune test |
|---|---|---|---|
| First Sight | 11,855 | 0.331 | 0.400 |
| Well | 5,735 | 0.106 | 0.125 |
| Erg | 1,581 | 0.019 | 0.025 |
| Back cut end | 15,838 | 0.450 | 0.481 |
| Long cut end | 15,807 | 0.438 | 0.469 |
| Clatter end | 16,093 | 0.456 | 0.500 |

The browser probe alternates the order for ten pairs after three warmups and reports the sixth sorted time. One sample averages sixteen repeats of the same static selection. This measures steady CPU selection on a Mac. Camera changes can rebuild indices and upload them. Real phone costs, GPU time, thermal behaviour and input latency still need measurement.

```sh
node tools/look/lenses.mjs --views p,l,d --out shots/hunt --pair --profile play/scrape play/late-scrape
node tools/look/lenses.mjs --views d --out shots/pack proof/pannier
node tools/look/lenses.mjs --views l --out shots/bank --pair --profile --time-tiles --audit-dunes golden/first-sight golden/well-pool golden/erg-from-above play/back-cut play/long-cut reel/clatter
```

## Across the map

[Render counts](budget.json). On a clean `d252d79` checkout all ten sequences in both phone layouts completed 600 ticks each with zero camera holds. The peak of 166 calls came from the moving shoulder in landscape. The largest 638,465 triangle submission came from the market in landscape. At 320 checkpoints across the 20 takes the visibility test changed zero of 449,725,440 colour pixels. The full suite passed 1,344 tests in 137 files. TypeScript and the production bundle passed with the 5,294.09 kB kit warning.

```sh
node tools/look/lenses.mjs --out shots/ten --views p,l --pair --profile --audit-dunes reel/
node tools/look/crossing-budget.mjs shots/ten
```
