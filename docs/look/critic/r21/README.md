# A place in the line

[![Three matched views of the Kettle String before and after the change](road.jpg)](road.jpg)

[First sighting](../r18/visit/evidence/227-west-gate-travel.jpg) · [Portrait comparisons](crossing.jpg) · [Control instructions](../../ui.md#first-visit--find-the-control-by-its-mark)

Walk west out of Lastwater. The Kettle String turns into the same lane. In the original photograph the courier is almost entirely inside the silhouette of a pack camel. A separate staged replay puts the courier seven metres in front of the lead at night, then lets the drover and two pack animals walk past. See the approaching light, the back of the lead animal and the side view as it crosses. Earlier on the left, revised on the right. The portrait strip pairs the two earlier frames, then the same two later frames.

In the first attempt the body was readable through a fading animal. The animal still walked through the body. Take a new line around a person instead. Keep the path distance and the pull between each member and the one ahead. Check both the current shoulder and the one up the road against static shapes, including a low pier. Choose a side, bend into the step, walk out, then rejoin. Leave the wagon and its escort on their drawbar. The first implementation jerked at the joins in the road at 120 Hz. Interpolating the tangent at each metre mark smoothed the turn.

| Horizontal distance between centres in the same landscape sample | Original | Revised |
|---|---:|---:|
| Drover at the pack marker | 0.298 m | 1.089 m |
| Lead camel crossing | 0.073 m | 1.508 m |
| Lead camel in the side view | 0.527 m | 1.596 m |

The samples above come from the fixed start and clock in `proof/passing`. Tests at 30, 60 and 120 Hz follow every member past a stationary courier for 24 seconds. There is also a two-sided test against a physical wall and a check of the unchanged escort wheel. Test the crossing on a moving mount and in dense traffic on future passes. Someone can still walk deliberately into the string.

Only the friendly people, their hand pieces and the trading packs can clear the sightline. A finite line from the playing eye to the courier's chest measures the near head, shoulders and back. Ease for 150 ms, with one screen pattern for the adjoining layers of the same animal or person. Leave the lamp and outer shoulder clearer than the centre. The player, a saddle and a hostile rider retain their original materials. The centered interaction prompt still crosses the coat in these photographs.

Run `node tools/look/lenses.mjs --views l,p,d --out shots/road --profile --hud proof/passing`. The baseline predates the movement change and uses the fixture in `098b3b0`. The second set includes `71e614c` and the narrowed cut in `92bb41d`. Disabling only the camera treatment with `--q nocull=passing` preserves the movement. The views are from a desktop browser using three sizes and two graphics tiers.

## Looking back through the gate

Run `node tools/look/lenses.mjs --views l,p,d --profile --out shots/arch proof/west-arch`. Return to the town and turn to look past both piers. The daylight sample includes two strings, the practice targets, the far mesas, date grove, a reflected market and the moving residents. This was costlier than the earlier well and summit samples.

| Phone graphics in a landscape viewport | Night, draws / triangles | Golden daylight, draws / triangles |
|---|---:|---:|
| All submitted work before the gate test | 180 / 755,117 | 208 / 797,921 |
| Hide complete bounds behind thick walls | 175 / 676,393 | 198 / 708,920 |
| Submit carried goods together | 159 / 676,393 | 176 / 708,920 |

The first saving uses a smaller solid inside each house or gate pier. For every near face and every edge between a facing and hidden side, build a plane of the volume behind it. Drop only a bound entirely inside one volume. The separate sun and water views keep their own selections. `test/occlusion.test.ts` also traces corners back through the solid in its own coordinates. Compare with `--q nocull=buildings` on `3ae416c`.

The second saving puts the distant tools, belts and jugs into a shared draw. Each still receives its current hand or hip matrix. A separate shadow selection keeps an object that casts into the picture from outside the frame. A close tool, a reflected copy or the forty-first piece uses the ordinary draw. Test moving a jug from hand to hip and taking the actor out of the scene in `test/carried.test.ts`. The 15 matched moments submitted identical triangle counts in all three sizes. The saving ranged from six to 22 draws. Compare with `--q nocull=kits` on `46b5341`. The shared draw alone left the landscape view above the triangle target.

[![The passing string under the new piers in moonlight and daylight](arch.jpg)](arch.jpg)

A turn further left still put the game over budget. The night shadow map held a 22,068-triangle Singer from outside the view. One sphere around the whole animal touched the edge of the lit region. For every bone, keep the positions of *all* the vertices it can move. Transform those boxes with the skeleton and put a bound around the results. A vertex between two bones stays between their two boxes, inside this bound. This second test runs at submission, after the ordinary sphere test. Test against the actual open mouth, twisted saddle and tail of both meshes in `test/singer-skin.test.ts`. The off-screen shadow test also moves a joint of less than half weight back into the frame.

| Landscape after the new piers | Arch at night | Turn left | Day |
|---|---:|---:|---:|
| New wall and towers | 159 / 667,294 | 160 / 689,067 | 176 / 699,110 |
| Smaller distant shadows | 159 / 650,028 | 160 / 671,801 | 176 / 658,790 |
| Posed bounds | 155 / 620,985 | 153 / 627,932 | 174 / 656,603 |

All five paired gate views after the first change have the same decoded JPEG pixels. Reproduce with `--q nocull=crowdSun` on `cc5d09e`. For the second, compare `--q nocull=posed` and ordinary rendering on `448a7f5`. The five landscape comparisons measure up to .00186 RMS on the 0–1 scale. Include `proof/passing proof/saddleSight proof/undertow` when testing. The largest difference on that repeat was .01923 at `turn`, concentrated on the airborne grit at both edges. The two cameras have identical transforms. The figures and the gate remain in the frame.

The [interaction prompt](../../ui.md) has also moved out of the middle of the passing shot. The touch trial checks long-press and both sides of the action cluster. Repeat on a handset. These are still measurements on a desktop GPU.
