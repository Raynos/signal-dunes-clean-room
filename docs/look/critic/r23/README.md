# The water seller

[![First pass and fitted apron from the same desktop camera](market.jpg)](market.jpg)

[First visit](../r18/visit/report.md#visual-faults) · [Landing and lower bank](../r22/README.md) · [Direction painting](../../targets/well-pool.jpg)

The foreground jar, bowl and fallen ewer are the first three things between the eye and the water carrier. In the upper frame a fourth vessel passes through the ewer. The bowl in front could be a few centimetres in the air. In the lower frame there is space for the wet bowl behind the jar. The sharper test for contact is in shade.

## A place on the tile

[![Ground contact at night and at noon, earlier on the left](contacts.jpg)](contacts.jpg)

The paving has bevels, worn red clay, remnants of a stamp and exposed inclusions. The shape of every stone is recorded during construction. Use the plane of its actual upper triangles under the foot of each piece. A fallen ewer rests on two parts of the belly, with the pitch corrected for the fall of the stones. An upright storage jar sits in a plaited ring. The other shopkeepers, palms, roof and lamps still see the original sequence of seeded layout and tint choices.

The clearance check found a 6 mm conflict with the rear post after the first arrangement. Move the heavy jar 35 mm east and 30 mm south, then move the fallen one 40 mm east. `test/market.test.ts` now checks separation between all eleven projected profiles, including the extra swing of the handle, and all four posts. It finds each wheel centre in the real near and far meshes and checks the glass surface in the serving cup. The bottom samples of the actual meshes must reach a tile or the ground within 3 mm and sink less than 24 mm, including the soft ring.

Warm reflected light in the shade and a contact field tie the piles, posts and stall to the square. The field takes a single 448 × 448 RGBA8 map for the three existing market meshes. Two channels cover a 14 m square below the stall and two cover the 3.4 m square at bench height. Each holds contact and spills. The small wet marks on the counter stay off the paving. The sun, foot contacts and cast shadows are still live. The landscape golden view held 118 calls and 386,136 triangles while adding the map. The detailed ewer raised that to 386,776 triangles. These are browser counts from a desktop GPU.

## A real pour

[![Under the jug, over the rim and down into the open cup](pour.jpg)](pour.jpg)

The old serving animation passed a mouth-to-cup distance check. From the far side one could see that the pouring lip was higher than the belly. The elbow drove the bottom of the jug into the serving bowl. The new wrist reaches for a curved handle. It rotates the mouth down at the top of the lift and rises again before the elbow drops. The stream starts only if the mouth is below the foot and within reach of the cup. It thins as it falls. When the wrist turns back the tail separates from the lip.

| Measurement in the live serving sequence | Previous landscape | Revised landscape | Revised desktop |
|---|---:|---:|---:|
| Ticks observed | 610 | 610 | 610 |
| Flowing ticks with the mouth facing upward | 150 of 150 | 0 of 150 | 0 of 150 |
| Ticks below the rim within the bowl radius | 491 | 0 | 0 |
| Lowest signed clearance | −197.3 mm | +41.5 mm | +41.5 mm |

The first revised rest height still dipped 7.5 mm below the rim. Raise the resting hand 49 mm and reduce the lift by almost the same amount. To reproduce, run `node tools/look/lenses.mjs --views l,d --profile --out shots/stall proof/pour proof/bank golden/well-pool`. The lens moves. The worker runs on the town clock. The clearance test considers the entire cylinder inside the outer rim, even the empty centre. In the JSON the trace records phase, grip, mouth XYZ, centre XYZ, vertical offset, horizontal distance to the cup, clearance, stream visibility and wrist XYZ. The stability test in `test/pour.test.ts` follows the mesh through a full cycle at 30, 60 and 120 Hz and interrupts for conversation.

The upper market view is from `26acf7e`, the earlier contact shots are the first fitted jars before the post correction, and the earlier serving sequence uses `8873755`. The lower market and right-hand serving views use `928fa0f`. The ceramic slip still streaks diagonally in close-up and the table top loses its grain in daylight. Inspect the serving cup and the lanterns after the next lighting pass.
