# A second sky under Lastwater

[![The same stall at the same hour, sky alone, then the reflected bank](banks.jpg)](banks.jpg)

At `52c9e7b`, sky and a broad white solar patch show through the palm trunks and the distant mesa. At `8f0edeb`, the gate sits above an inverted second gate. The lamp throws a broken line of light. The closest steps still look like one clean bar. There are straight sticks along the rim, an abrupt change between the gravel and flagstones and very little shadow under the pots.

[![The first row looks toward the gate at two heights. The second row looks toward the stall at two times of day.](crossing.jpg)](crossing.jpg)

The lake holds a second projection of a small part of town. Geometry comes from the grove, the distant view of the stall, the other buildings, sunlit and shaded faces, lamp glass, the radial terrain profile and reduced local cliffs. The same eye sees that copy reflected through the water plane. Patches outside the second frustum drop out of the index buffer. There is one additional draw. Moving people, passing animals and loose clutter are missing from the copy. The water currently shows the wind alone.

## Test the extra view

Run `node tools/look/lenses.mjs --out shots/reflection --views d,l --profile proof/water proof/grove golden/well-pool zone/hidden-pool`. For comparison use a separate output directory with `--q poolStudy=third` or `--q poolStudy=half`, then `--q poolStudy=sky` for the same wave field with no geometry in the reflection. In the sequence record compare `tex`, `passes.pool` and the whole frame. At `dry` the pass must be absent. The night key in the test is `night`.

| View at 8f0edeb | Desktop extra triangles | Landscape extra triangles | JPEG RMSE .35 to .5, desktop and landscape |
|---|---:|---:|---:|
| Steps | 5,500 | 6,409 | .01449 / .01049 |
| Just above the surface | 4,279 | 4,676 | .01926 / .01396 |
| Looking into the stall | 6,099 | 7,140 | .01905 / .01458 |
| Same lens after dark | 6,099 | 7,140 | .01121 / .00857 |
| Looking away | 0 | 0 | 0 / 0 |

We kept a 720 × 450 buffer at 1440 × 900 and 612 × 281 at 1748 × 804. The lower scale costs 49% of the samples. Sunlit reflected edges break up first in the low view. At the sun-facing well shot, the change in landscape cost from grove alone is 122 / 473,550 to 123 / 483,238. At the heavy reverse and across shots, total 183 / 621,895 and 171 / 660,743. Keep both after the plants and steps. At the Hidden Pool, the smaller grove adds 2,263 triangles on landscape. These counts came from the desktop browser, including the forced phone tier. They cannot give a phone frame rate.
