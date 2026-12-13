# When water reaches the cup

The previous pass [put the jug in Fenn’s hand](../r23/README.md). Close to the
counter the unpainted areas of every pot had the same diagonal white scratches.
The water looked like a black plug in the bottom of a drinking bowl. At night a
lit shade was yellow even when the wood touching it was blue.

![Clay, timber and water across the same views](wheel.jpg)

The first two rows compare `928fa0f` on the left with the surface work through
`af6b3c5` on the right. In the last row, watch the end of the stream and then
the same cup after the seller leaves. The camera stays put. These are frames
from the game at landscape phone quality in desktop Chrome.

The potter’s wheel carries the noise around an integral number of turns.
The inner wall continues down a different part of the same chart. The hollow
keeps its reflected light and loses the outside decoration. The cut through
that wall supplies the actual water surface for each level of detail. Ripples
start when the end of the falling stream arrives and die out over about half a
second. An interrupted job, a raised jug and a missed bowl do not start them.
The fill level is fixed. Reflected sky and the roll at the lip approximate the
inside of the cup.

## Two dark workshops

![Light falling from the canopy and onto the rack](wicks.jpg)

At the top, compare the bank under the old lights and the new. In the middle
the first version of the door lamp leaves the knot in darkness. Nettle moves
more than three metres from the wall. A second cage now hangs above the hide.
The final row shows the archive at night and the serving hand under the
awning. A support still crosses the tight side view of the rack. The light
falls on the real actor on either side of it.

Each light uses the centre of the amber pane in the frame that built it. Two
levels of detail at the same mount give one light. Four nearby wicks share
the camps' depth texture, with two slots reserved for the hearths. Passing a
fifth lamp fades the outgoing pool before the slot changes hands. At most one
new radial map is filled per frame. Visibility uses the static physics world,
so a moving elbow and an overhanging hem cannot shadow that light. The broad
shape of the six panes comes from an angular falloff. There is no additional
render pass.

## Repeat the check

```sh
node tools/look/lenses.mjs --views l,d --profile --out /tmp/lastwater-light proof/pour proof/bank proof/nettle-shop proof/warden-hall proof/onnoway-archive proof/west-arch golden/well-pool
pnpm exec vitest run test/pour.test.ts test/firelight.test.ts test/market.test.ts test/travelers.test.ts
```

The first seven landscape series and the five repeat series in both layouts
reported zero browser errors. After the extra lamp, the landscape day view
back through the west arch cost **174 draws and 639,524 triangles**. The
matched view of the night bank cost 113 draws and 417,387 triangles. These
totals include shadow, reflection and postprocessing work. All 21 focused
tests and type checking passed. The final landscape replay added `waterline`
and `rest` to catch the actual arrival of the stream as well as its absence.
The two under the canopy in `night-pour` were at world x −10.861 and −12.961,
both at z 28.64. The lamp list is empty at noon.

Check the edge of a large wet surface separately. The little serving bowl
does not use Lastwater’s moving planar reflection. Frame times on a hot
physical handset and the cost of filling the maps on approach remain open.
