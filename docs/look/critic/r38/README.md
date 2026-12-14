# The wind from the western bank

[From the hook to the salt road](wind.jpg) · [The turn](turn.jpg) · [The three cords](bridle.jpg) · [Wind at dusk](silk.jpg)

![The approach, breach, rise, outward bend and the saltcutters below](wind.jpg)

The light on the spire disappears behind the Singer's head. Find the next red kite against the sky over the crest. Three cords meet at the knot and the tails fly downwind, following the slope on the first two legs. The spire passes on the right. In the dip, the pair toward the salt road frames the way to the shore. The kites stay when the courier dismounts.

![The crest and the road seen sideways](turn.jpg)

The [earlier ride](../r37/README.md) used the same controls. On `22502b1`, the two phone layouts and desktop reached the fourth credit 1,074 simulation ticks after mounting. The bearing was sampled every 29 ticks, then held relative to the moving camera. The rider stayed seated after surfacing, with a minimum navigation margin of 20.97 m under the head. This pilot follows the current route. Whether someone sees the turn unaided is an open question.

| View | Closest edge to camera | To the courier's feet | To the head | Peak draws and triangles in 31 saved views |
|---|---:|---:|---:|---:|
| 402 × 874 | 6.21 m | 4.91 m | 5.91 m | 100 / 432,793 |
| 874 × 402 | 7.18 m | 4.91 m | 5.91 m | 146 / 588,488 |
| Desktop | 7.18 m | 4.91 m | 5.91 m | 137 / 557,536 |

The initial prototype sent a tail through the line of the dive. A second one could run across the lens on the descent. Move the first peg to the other side, raise the third and spread the next two across the road. The repeated test samples the transformed triangle edges of nearby kites at every riding tick until the shore credit. A different approach can still cross the line. The stakes and hemp are scenery. They have no collision.

The separate ten-second Cradle replay ran for 600 uninterrupted ticks in all three views. Peak phone counts over those full input traces were 105 draws and 542,238 triangles in portrait and 136 draws and 632,537 triangles in landscape. This measures rendering work. Frame timing and temperature on a phone remain open.

## In the wind

![Before and after anchoring the bridle, binding the tails and dyeing the seam](bridle.jpg)

These close views have a fixed camera. In the first version the eye stayed at a constant distance from the ground. Banking pulled the bridle knot through up to 13 cm of line in a wind sweep. Anchor the knot, pitch the canopy around it, stitch the two corners to narrow tails and let the silk open behind each binding. The red and ivory bands come from the same 512 × 256 pattern. The hole through the centre and the shadow under the cord use the geometry of the moving frame.

![Standing under the line, looking through the eye and the last of the sun at the fire](silk.jpg)

```sh
pnpm exec vitest run --maxWorkers=1 test/salt-kites.test.ts test/singer-bank.test.ts test/singer-skin.test.ts test/singer-view.test.ts
node tools/look/lenses.mjs --session salt --out shots/wind --views p,l,d --profile --pair play/salt-run reel/cradle
node tools/look/lenses.mjs --session silk --out shots/silk --views d,p --profile --pair proof/salt-silk
```

## On the ground again

![First Sight before the peg moved, then the same crossing from the first wagon](sight.jpg)

The first route passed every budget check and left the line of the sixth kite across the most important shot in the first chapter. At `bf9b80f` the last knot is tied east of the caravan. The wreck, the Salt Road and the turn at the saddle now keep the line clear of the player and the camera. Compare ticks 0, 300, 390, 480 and 580 on foot. Recheck the other end of the line on the Singer.

![Holding Surge, running empty, a dive and a vault back to the ground](breath.jpg)

On `90a8779` Dive and Surge have their own symbols. The full ring buys about five seconds of thrust. Use the last sliver or release early. After depletion a countdown replaces the arrow, and a held press resumes at the quarter mark. The Dive timer originally froze mid-vault and held on to 2.53 seconds of recovery while the rider was on foot. It now runs with the Singer. A landing after the timer runs out still has to reach sand. The [input test](../../../../test/singer-bank.test.ts) covers the last sliver, hold, restart, dive, launch and time on foot.

`play/one-breath` prepares the saddle and delays the two automatic launches. In portrait, landscape and desktop the displayed values followed the mount, both timers cleared on leap and Dive recovered before a new mount. This test deliberately holds Surge off the route. Use it to read the controls. The [ride](wind.jpg) above follows all four credits.

## Checking all ten roads after the move

[All twenty takes](crossings.json). On `bf9b80f` the 12,000 input ticks ran with no holds in either phone orientation. Peak counts were 166 draws on the moving shoulder and 654,926 triangles at Clatter. In 320 views the full and culled renders agreed on all 449,725,440 pixels. The return over the bank on `play/salt-run` took the same 1,074 ticks and preserved all three clearances at both phone sizes and on desktop. This compares the rendering work with the limits. See the line across the [old view](sight.jpg) for an example of a visual failure that the limits miss.
