# The market and the Red Gate in motion

[Six frames at full size](roads.jpg) · [Peaks for all 30 runs](budget.json) · [Every tick and comparison](readings.json.gz)

![The courier enters the market, passes the water stand and looks into the well. At the gate the courier sights a rider, casts and pulls him free of the saddle.](roads.jpg)

The gate and market each failed in all three layouts on the first pass. The renderer was producing invalid colours in the distant embroidery of Rusk’s cape and the eyelids of people in town. A point at the end of a taper had no usable surface normal after simplification. The fix uses a neighbouring face from the same connected surface. It leaves the outline, pose and triangle indices alone. The [mesh check](../../../../test/banner-pose.test.ts) covers twelve characters at six distances.

The earlier capture tool also read pairs of half-floats as single floats and skipped blue samples. [The corrected comparison](../../../../tools/look/lenses.mjs) reads each red, green and blue value separately and fails on an infinity or an invalid number.

## Cost at `c5fd559`

Each route runs for 600 simulation ticks. The trip goes through the wreck, market, Razor, Clatter, Cradle, Glass, Red Gate, Cantor, Sink and shoulder. Shadows and bloom stay on. The largest draw count and largest triangle count can occur on different frames.

| Chromium layout | Highest draw count | Highest triangle count | Limits |
|---|---:|---:|---|
| 402 × 874, 2× | 134 on the shoulder | 518,793 in the Cradle | 184 and 671,000 |
| 874 × 402, 2× | 168 on the shoulder | 649,083 in the market | 184 and 671,000 |
| 1440 × 900, 1× | 191 in the Sink | 1,763,265 in the Sink | 600 and 2,650,000 |

All 18,000 ticks advanced with zero holds. Across 480 frozen poses, comparing the full world against the version with hidden geometry removed gave **zero changed pixels in 657,085,440** before grading. The reduced scene saved draw calls in 242 poses.

Two controls deserve a closer look. At Clatter’s plate in portrait and landscape, the first two draws of the **same full scene** differed by one pixel each. Both triggered extra redraws. The repeated full scene, repeated reduced scene, the two masks before grading and the final screen all matched exactly on both repeats. The report retains both initial differences.

These are draw costs in Chromium. Frame times, thermal behaviour and input latency on a handset remain unmeasured. Repeat the comparison on the final shipping build.

## Recheck

The compressed readings contain the draw counts and holds for every tick, the quality and viewport, and all frozen comparisons. Run the first pair of commands in the current checkout to verify the report. To capture the routes again, serve the recorded revision on port 5532 and run the last pair.

```sh
R=docs/look/critic/r53
node tools/look/crossing-budget.mjs "$R/readings.json.gz" --desktop | diff - "$R/budget.json"
node tools/look/lenses.mjs --session sd-compare --out shots/compare --url http://127.0.0.1:5532/ --views p,l,d --pair --profile --audit-dunes reel/
node tools/look/crossing-budget.mjs shots/compare --desktop
```
