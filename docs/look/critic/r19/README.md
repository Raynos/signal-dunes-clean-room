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

## Through the well

[![Lost under the middle of the pool, after grading, entry, impact, wake and return to rest](wade.jpg)](wade.jpg)

**LW03.** Walking across the centre from the steps, the courier was still making footfalls at y −16.66 below water at −14.10. At the top left she has disappeared. The revised bed never takes her out of sight on this line. Both working basins now support wading. The grid, visible floor, enemies, travel and Rapier all use the same graded bed. The analytic survey used to distribute permanent stones, the centre of the mesa pool, both waterlines and the dry rims are unchanged. Forty-eight radial lines per pool check the terrain surface label and immersion depth.

**LW04.** `proof/wade` starts with a staged drop, then waits on the real footfall and landing events. In the second run, desktop and landscape both crossed the surface on frame 115 and made contact with the bottom on 118. One hand touched the water during recovery. After 225 still ticks the field was asleep. Four regular steps followed at frames 383, 396, 410 and 423. The held eye is deliberate. These are motor checks, with a virtual movement stick for the crossing.

Each wet hand, footfall and hoof moves a 128 × 128 wave field belonging to the basin. Each frame at most one 64 KiB map per active basin goes to the GPU, with no extra water draw. A full landing may start the existing lit particle batch. The fixed step gives matching slope maps at 30, 60 and 120 Hz. The high fan is quieter at the bottom, where a separate muted foot arrives. The surface sound is triggered by the same crossing as the spray. The palm reflection can still pass through the reflected position of the courier. Check her, the moving porters and a camel against the next version.

[![The same resting water before and after the moving cut](standing.jpg)](standing.jpg)

**LW04 repeat.** In the first frame a reflected trunk passes under the elbow. Below, the cobalt shoulder occupies that spot and the reflection of the passing worker moves with the load. The bank draw reuses reduced weighted vertices from the current skinned bodies. On desktop, the held 'still' frame included four bodies with the bank in one draw and 6,634 triangles. Cloth attachments and fine gear are omitted, and a crowd can exhaust the spare vertex space. The nearest player has priority. Repeat `proof/wade` with `--q poolStudy=empty` to omit the living figures. A moving-body test checks displacement in metres and that the next empty frame has no stale figure indices. With the revised well bed and these figures, the landscape grove views measured 183 / 630,113 and 171 / 662,980. This leaves 8,020 triangles in the latter view for the bank before another cut is needed.
