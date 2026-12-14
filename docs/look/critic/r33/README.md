# Landing in the southern swells

[The campaign frame](sunken.jpg) · [Repeated turn](landing.jpg) · [Journey record](../r32/touch.json)

![The saddle passes under the courier in the top row. The lower row keeps the feet on the plate.](landing.jpg)

In the second leg to Glass the courier appears to sit on air. A crest has just gone past. The nose is travelling down too fast for the ordinary surface spring. When the third plate follows that line the motor keeps the courier above the local terrain and the plate goes under. This lasts 123 steps in the original 60 Hz simulation. The largest gap is 2.84 m.

Start from the head position measured at 1,073.224 s on `554e66a`. The staged replay uses an estimated incoming speed, a level trailing section and a held turn toward the missed mark. Both rows use ticks 169, 197, 225, 240 and 280 of the replay with the follow camera. The top row is `e0a17c7`. The bottom shows the change at `91c2ae5`. The ordinary input at this point in the actual campaign is the [separate photo](sunken.jpg).

The first repair tried braking on impact. That put the lens behind the crest three times on the fourth leg and caused two of eight wagon approaches to miss. In the second attempt the Singer limits downward velocity to the speed it can arrest in the available stroke. Apply pressure while still airborne and finish on the same spring. The dive command, launch impulse and moving-mountain passes retain their own trajectories. The corrected turn finishes within a metre of its previous line at each tested frequency.

| Simulated rate | Minimum saddle clearance | Rider separation | Peak vertical camera turn | Deliberate dive below sand |
| --- | ---: | ---: | ---: | ---: |
| 30 Hz | 2.58 m | 0 | 1.79 rad/s | 17 ticks |
| 60 Hz | 2.57 m | 0 | 2.18 rad/s | 38 ticks |
| 120 Hz | 2.57 m | 0 | 2.23 rad/s | 77 ticks |

The last column is a second run starting at the surface. Press Dive at 0.6 seconds. In every run the plate went under, cleared the crest and stayed with the courier after the apex. The commanded dive lasts 1.6 s. It still grants the original 1.5 s of protection.

## The trailing comb

A single tip could clip the end or graze the side of the camera arm in one tick. In the 120 Hz turn that step alone moved the camera 0.049 rad. Sample an extra 80 cm of reach and 12 cm around each tip. Give the camera time to rise at a limited rate. The current-frame contact test still uses the real arm. The six earlier descent, aim, leap and dive cases passed. The replay at 30, 60 and 120 Hz detected no underground camera and no separation during the surface ride.

The 16 sampled poses of `proof/southern-swell` showed zero separation at 402 × 874, 874 × 402 and 1440 × 900. The minimum clearance was 2.57 m. The landscape eye stayed at least 7.46 m above terrain. The 13 sampled poses in `proof/crest` missed the body on the camera-to-chest ray in each layout. At least 89% of the projected courier skin remained visible against the Singer. Peak landscape workload in the latter study was 159 draws and 601,114 triangles for the game. This excludes three extra draws in a separate measuring pass that counts pixels with and without the animal. These counts cannot establish handheld frame time.

```sh
BANK_TRACE=1 pnpm exec vitest run --maxWorkers=1 test/singer-bank.test.ts
node tools/look/lenses.mjs --session swell --out shots/swell --views p,l,d --pair --profile proof/southern-swell proof/crest
```

The wider pass at `91c2ae5` covered nine files from the mount to the moving mountain. Of 158 cases, 157 passed in that run. The repeated death and return across all 17 shelves exceeded its 30 second wall clock on this machine twice. A separate diagnostic copy with 150 seconds allowed finished all assertions in 97 seconds. Every return was on open ground 125 m from the centre and kept the broken cores. A later run at `94721d0` passed under the original 30 second limit in 15.59 seconds.
