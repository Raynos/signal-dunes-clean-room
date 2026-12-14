# What touches the ground

[Full-resolution comparison](pots.jpg) · [Three rooms and the contact field](field.jpg) · [Twelve thousand ticks](budget.json) · [GPU timings and depth controls](contact.json)

![Before and after at Fenn's counter](pots.jpg)

Look at the underside of the fallen jug, the heel, the low board across the stall and the gaps between wet stones. Left is `2e0eeb6`. Right is `860f2c2`. Both are gameplay captures with the interface hidden. At the nine matching camera and player positions in the market, the wash and the chamber the draw and triangle counts match exactly. Camera motion and pressure on the controls matter more than this small difference in shade.

![Gameplay and the separate greyscale measurement, row by row](field.jpg)

At right the darkness is the diagnostic signal at full strength. The game uses a fraction of it. The sky behind a crest and the distant cliff beyond the braid should be white. Keep the detail around buckles, stacked clay and handles. This screen-space calculation loses sources as they leave the frame. The town still needs real wear on its posts, a better crossing at the well and a less empty near square.

## Cost and controls

On `860f2c2`, Chromium ANGLE Metal on an Apple M5 Max, both phone layouts used tier 2 with bloom and shadows at 804 × 1748 or the reverse. Desktop used tier 3 at 1440 × 900. Phone dimensions are emulated. Nobody has measured these costs on a physical phone here.

- All ten sequences in both orientations ran 600 simulation ticks each, with zero holds. Per-tick maxima were 160 draws on the landscape shoulder and 638,809 triangles in landscape Clatter, on different frames. The 320 stationary dune visibility comparisons matched at every one of 449,725,440 pixels. Those compare the full and culled redraws with the same lighting.
- At each frozen end frame, time the whole post chain with the same scene and depth textures. Average six executions per GPU query. Alternate off–on–on–off with its reverse, discard the first two quartets, average the two signed differences per quartet and take the median across 12 quartets. No disjoint samples. Across the 20 crossings the median of those medians was **+0.249 ms**, range −0.076 to +0.401 ms. Negative deltas show measurement noise. Among the nine extra views the largest increase was **+0.994 ms** at the landscape wreck. Concurrent work and frequency changes can move these numbers. They do not predict frame rate.
- All 29 views ran seven depth controls on the game shader. A flat plane, sloping plane, sky cut, 112 m step and 2 m separation stayed white. A 14 cm step at 5 m gave contact on the low side in both directions, zero on the high side and zero outside the test band.

## Repeat

Run the V2 server on 5462. The first command writes the motion samples, the second adds the stationary controls. Add `--q contact=field` in a separate directory for the right column or `--q contact=off` for a control on the same build.

```sh
node tools/look/lenses.mjs --out shots/contact --views p,l --pair --profile --time-contact --test-contact --audit-dunes reel/
node tools/look/lenses.mjs --out shots/contact --views d,p,l --pair --profile --time-contact --test-contact --audit-dunes zone/broken-caravan zone/well-pool zone/cantors-chamber
node tools/look/crossing-budget.mjs shots/contact
node tools/look/contact-report.mjs shots/contact
```

## Where the portrait journey went wrong

A fresh portrait journey on `2e0eeb6` found a run of problems beyond the ten staged sequences. The survey could point back down before the third catch finished. A death on Rib Walk cost a 303 m return. Enemies at Marrow could swing underneath the player. The Banner guards blocked the windlass with no useful explanation. At the Loft an arrow stopped on outdoor terrain a few millimetres after release. A Warden tried to charge through solid stairs. An Echo held its old height over open air. At the last turn the courier dropped nine metres into a half-metre slit.

The replay prompted changes through `554e66a`. Check both sides of each stair and the elevated shots with `test/choir-stairs.test.ts`. The new retaining wall [changes the world stamp](../../../SAVES.md#the-world-stamp). The original trip stayed on its pinned build. Its outcomes cannot validate the fixes.

### One build from New to the ledger

[Eight frames with controls](portrait.jpg) · [Journey and test interruptions](touch.json)

At level 15 in 48m 51s of journey time, three deaths, five vistas and no wagons saved. The pilot unseated Rusk, beat the Cantor with an empty waterskin, broke the leg cores from the Singer, reached the chest and drove the Heart into the crown. There were eleven stops and resumptions before the ledger, including a browser disconnect and two pauses for pilot changes. Two title Continues restored earned progress. One tap on Unstuck at the last stair freed the courier. No positions, gear or quest states were injected during the trip. The pilot used the route and combat state.

The original credits check saw a false position failure when I started a title reload during the roll. That put the courier at the saved stop instead of the ending conversation. Both subsequent checks started with Continue at Lastwater, closed the credits by button or waited for the whole roll, and reopened the identical ledger. The roll took 24.1 s. There is no result here for the uninterrupted first return from Imra.

At `554e66a` a separate clean checkout passed 1,197 tests in 129 files and the production build including TypeScript. The kit chunk still warns at 5,284.31 kB.
