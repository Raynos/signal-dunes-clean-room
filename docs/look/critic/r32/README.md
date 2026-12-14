# Across the water court

[Noon and midnight](day.jpg) · [Four courses](court.jpg) · [Water case](case.jpg) · [Gate kitchen](kitchen.jpg) · [Turn by the well](guide.jpg) · [Bounty board](board.jpg) · [Collecting the 140](stamp.jpg) · [Route timings](return.json)

![The same crossing in sun and under the lamps](day.jpg)

Stand at Fenn’s end of the square and look toward the Warden. Each row starts at `554e66a`. At right, `e0a17c7` uses the same camera, time of day and route through town. The inlaid wheel leads toward the pool at the left and the noticeboard at the right. A tile can sit up to 3.6 cm above the local ground, with a buried skirt. There is no new step in the collision surface. The street still needs a stronger sense of traffic around the edges and the dark part of the square loses the courier’s face at night.

The [case](case.jpg) and [court](court.jpg) compare the plain floor and boxes with the changes through `21831af`. The [kitchen](kitchen.jpg) pairs the old sacks at the gate with `c83708d`. Ash and coals go under the kettle. The three sacks use separate ground samples beyond the fire stones. The shade masts and oil lamps at `ce9210d` share the town’s near-camera cutaway and the existing four local lamp slots. The two dropped lamps are on the actual strings. The nearer of the two casts an amber patch onto the faced stones.

## A hunt the street remembers

![The reverse of the board in the afternoon and at night](board.jpg)

The board faced the wrong way for a player approaching from the well. One plank now carries each course of the back, with nine paper notices pinned to each side under a woven hood. Both copies use the actual reward, the same witness drawing as the open notice and the level at which the hunt unlocks. The new [sign arms](guide.jpg) point at Rahe, Hask, the well head and Fenn. A single 576 × 896 colour texture covers the posters and eight enamel faces. One nearby draw handles the printing. The backing, pegs, lamps, cords and wood are in the street batch. The lettered fingers yield with their supports if the camera crosses them.

![The live Clatter seal reads Open, Taken, Claim and Paid](stamp.jpg)

`proof/posted` is a staged check on `5c7302e`. Set the player to level five, take the real Old Clatter notice, defeat a spawned Clatter with one oversized hit and claim the reward. The second claim must fail. Both phone portrait and desktop caught all four changes, with the texture version advancing once per transition. Check the seal at the bottom right of the central sheet. The signpost addition on `e0a17c7` shares this texture. The bounty check does not evaluate combat.

## Two wrong turns during the campaign

[Twenty-six steering runs](return.json) at 30 and 60 Hz. At each sample hold the indicated heading for 0.41 s or 0.24 s near a turn, rounded to a frame. No extra jump or corrective steering. Compare the navigation on `ce9210d` with `348c25c`.

- On the Razor the nearest pale stake is up a thin bank. The slope triggers a slide back to the same place. From (−154.6, 60.1) the old route was still trying at 22 s. The revised route follows the basin to the Bone Road pennant, reaching the test line near camp in 9.73 s and 9.85 s. Mounted riders keep the existing surveyed line.
- After the Marrow defence a player can be two metres above the stair landing on the narrow collar. The compass used the terrain underneath. Follow the outside course and take the west rim down to the ash. From (−128.99, −115.87) the player cleared the test line in 4.43 s and 4.12 s. If already on the steps, stay on them to the bottom and go around the foot. Three longer runs used the quest system through the first Caller interaction.
- The first 18 tests produced 14 failures, including intermittent blocked directions. Six more tests start in and around the eastern hollow and two on the dismount shelf. All 26 finished in under 13 s with full health and no blocked directions. Together with the longer routes, existing Erg and mounted regressions, 92 focused checks passed. These are controller timings on a built world. The same trips still need human checks.

```sh
pnpm exec vitest run --maxWorkers=1 test/return-paths.test.ts test/routes.test.ts test/razor-road.test.ts test/erg-route.test.ts
pnpm exec vitest run --maxWorkers=1 test/lastwater-square.test.ts test/firelight.test.ts test/progression.test.ts
node tools/look/lenses.mjs --session square --out shots/square --views d,p --profile --pair proof/square proof/posted
```

## Repeating the full ten

[Every phone crossing](budget.json) on a clean checkout of `e0a17c7`. The highest draw count was **160** in the landscape shoulder climb at tick 16. The busiest geometry frame was the landscape market at tick 179 with **651,154** submitted triangles. Both are within the provisional 184 and 671,000 limits, including the pool, shadow refresh and post pass. The market has less than 3% triangle headroom.

All 12,000 ticks advanced. Switching the dune visibility test off and on at 320 poses changed zero of 449,725,440 compared pixels. It removed work at 130 poses. These are paired renders on an M5 Max, 402 × 874 and 874 × 402 at device pixel ratio 2. Check sustained frame times and heat on real phones. The full suite passed 1,234 tests across 131 files. TypeScript and production bundling passed with a 5,286.92 kB kit warning.

```sh
node tools/look/lenses.mjs --session crossings --out shots/crossings --views p,l --pair --profile --audit-dunes reel/
node tools/look/crossing-budget.mjs shots/crossings
```

## A single save from the wreck to the fall

[First nine chapters](road.jpg) · [The last core and the return](fall.jpg) · [Dated record](touch.json)

![From Salt Road to the stone waking above the basin](road.jpg)

One fresh game on `554e66a`, before the square and navigation changes above. The pilot read state for direction and timing, then drove native touch input at 402 × 874. No warping, item grants, invulnerability, Unstuck or reload between New and the first ending. In-game time was 2,619.915 s. The ledger displays 43m 39s. The run took 48m 42s on the wall clock, including six stops to correct the pilot. Six deaths. No wagon saved. The sky at the right of the second row is the first slab leaving the mountain.

1. The report to Per and the last nest near Rib Walk each took a correction. Two deaths to the Bonepickers left four and then five barbs in hand. A Dust Jackal killed the courier at the Erg Spire.
2. On Glass the pilot kept fighting at an available lever. It also pursued a Strider on the way to Kesh. After the two stops it activated the conductor, unseated Rusk, won the duel, leapt through the Pulpit and caught the windlass. The Gilded Warden and the Cantor each took a life. The Cantor died on the second attempt.
3. The Singer broke the rear leg cores and the pilot fired from the saddle. After a circuit without a useful hit, the pilot stopped and changed to a dismount and shots on foot. Uzur-Tor killed the courier with one front core still active. The broken cores stayed broken.
4. On the rib, the Caller prompt took the Swap position just as the pilot tried to draw. The sixth pause ends there. After resuming, shots from the left rib shattered the right core. The courier reached the crown with 443 health left. The shots often passed into the stone before finding a clear angle. Revisit the view from the rib.

![Breaking a core from the saddle, a defeat, the rising stones and the end record](fall.jpg)

The credits rolled and the record reopened. A full reload of the same profile and Continue reached Lastwater, replayed the ending record and returned from the credits. All four records matched exactly at level 15, six vistas and six deaths. A separate fix at `0428a04` refuses to plant the Caller from a perch high over loose sand, including the last frame of a catch. The pilot now waits for Swap on a moving rib. Replay that change in a new campaign. Independent play and handheld timing remain open.
