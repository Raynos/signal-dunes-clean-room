# The water carrier’s way

[Visitor notes 3, 6 and 7](../r18/visit/report.md#visual-faults) · [First reflection pass](../r19/README.md) · [Well art target](../../targets/well-pool.jpg)

[![Replacing the buried shelf with stairs, including two submerged courses](stairs.jpg)](stairs.jpg)

Walk into the well from the winch and turn back. At the old margin there was one plane across the foot of a sharp slope. Ten worn stones now reach two steps into the water. The lip chips have different depth on the side towards the water. The band of salt follows the pool level even as a block dips under it.

Ten separate collision boxes snagged a walking foot against the second stone. The floor now eases the risers between tread centres. `test/well-steps.test.ts` checks cast height at the centre and both sides of all ten, then sends the motor across five lines in both directions at 30, 60 and 120 Hz. Thirty crossings, no jump and no lost health.

[![Emerging reed heads, the shaded market and the view from the opposite bank](planting.jpg)](planting.jpg)

Leave a clear place for a cup at the steps and the porters’ turn. On the bends, new shoots grow out of the water in front of the older straw. The folded blades share the sway of the dates and cast a reduced shadow. Look for them in the pool image as well. Loose stones are swept back from the square. Under the fly the earth picks up warm light from the open market. A thin dark deposit follows the tide line through the clay.

These two strips put the scene through `8a32d35` on the left and the work through `26acf7e` on the right, including the work on Nettle’s stall and the handback after a conversation. Reproduce with `node tools/look/lenses.mjs --views l,d --profile --out shots/bank proof/bank proof/grove golden/well-pool proof/west-arch`. The photos are the landscape viewport of a desktop browser. Compare the amount of shadow beneath the water jars next. The rigid transition from water to dry bank remains visible between beds in full sun.

## Cost at the gate

[![Full and shortened distant coat indices at the gate and looking down from the palm](seams.jpg)](seams.jpg)

The gate was within 294 triangles of the phone guard. A comparison on `e8699ad` uses the same poses, joint weights, materials, eye distance and secondary sun cameras. The right side connects alternate arcs of distant sewn panels to a smaller set of the original rows. Every closed loop still comes back to the same seam. A lining keeps its own winding. The hands and the pieces before, between and after the panels retain their previous topology. The courier and the face across the counter keep their full detail.

| 874 × 402, phone tier | Draws | Prior triangles | Revised triangles |
|---|---:|---:|---:|
| Arch at night | 155 | 632,596 | 599,725 |
| Turn left | 153 | 638,993 | 608,396 |
| Arch by day | 174 | 670,706 | 634,707 |
| Across the well | 144 | 629,515 | 596,213 |
| Beside the string | 117 | 479,894 | 460,498 |

Run `proof/west-arch proof/passing proof/grove` twice with `--profile --views l`, adding `--q nocull=street` to the first. Match the 23 named views. The largest RMS difference in the decoded JPEGs was .00292 on a unit scale at the daylight gate, including the moving shadow. A new odd-column test in `test/crowd.test.ts` checks the winding of both layers and three complete intervening pieces. These counts include the shadow, reflection and post passes. Frame time and heat on a handset are still open.
