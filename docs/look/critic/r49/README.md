# The first frame and a second chance

## H02 · The road opens

![A finger mark on the drift, the error and the live title on Retry](arrival.jpg)

![Desktop and landscape touch through drawing, failure and recovery](arrival-wide.jpg)

The original still showed the earlier mountain above an empty camp. [eb419ee](https://github.com/Raynos/signal-dunes-clean-room/commit/eb419ee) rebaked each view from frame 70 of the live title. On a tall screen the attribution grazed the hood. In landscape the drift covered both feet. [a0e43da](https://github.com/Raynos/signal-dunes-clean-room/commit/a0e43da) moves them clear and is the production build measured below.

| Browser view | Still bytes | Cold first content | Cold title | Warm title | Title after retry |
|---|---:|---:|---:|---:|---:|
| 402 × 874 | 39,720 | 48 ms | 5.36 s | 4.90 s | 4.92 s |
| 874 × 402 | 33,276 | 32 ms | 5.05 s | 4.93 s | 4.92 s |
| 1440 × 900 | 103,894 | 40 ms | 4.79 s | 4.74 s | 4.75 s |

One run per condition on the development machine. The two touch layouts use Chromium emulation. Cold means cache disabled and warm means a second visit with caching enabled. The timings include browser scheduling under concurrent load. No device speed claim is implied.

Each layout fetched one matching picture. The observer recorded 17 stages including title exposure. Cold and warm opened without touching the drift, leaving its context unallocated. On a separate run a touch drag or focused arrow keys drew strokes before the screen went away. Then the [boot check](../../../../tools/look/touch/boot.mjs) denied the game canvas a WebGL context for one navigation. The error announced itself and gave Try again focus. A normal tap or Enter reloaded the page and reached the live title. The harness never dismisses the cover or assigns the ready flag.

```sh
pnpm build
pnpm exec vite preview --host 127.0.0.1 --port 5496 --strictPort
# In a second terminal
node tools/look/touch/boot.mjs --exercise --url http://127.0.0.1:5496/ --session sd-arrival-check
```

## T05 · Keep the water in the skins

![The clock at the pen, dry bowl, west shoulder, arch gate, low saddle and return to the tracked quest](course.jpg)

[8baaf1d](https://github.com/Raynos/signal-dunes-clean-room/commit/8baaf1d) repairs three failed cases. Dismounting or getting thrown left a timed run active. Continue could restore two gates with a fresh clock. The [retry tests](../../../../test/dry-run.test.ts) now interrupt the second gate by timeout, death, stepping down, being thrown and reloading quest data. Each gives a single mounted restart on Patience, zero credited gates and 100 seconds at rest. Loading a finished lap keeps the hand-in.

At first, the Roost stayed on screen throughout the lap. A straight line out of the pool led up a loose face and the apparently clear eastern alternative stalled too. [f5fcbb8](https://github.com/Raynos/signal-dunes-clean-room/commit/f5fcbb8) gives the timed ride the compass, points around the western bank at (−134, 82), and returns through the south gate on the west side of the forge. The four scoring circles still accept shortcuts. The previous objective returns at the pen.

The collision test steered at a trot to the next suggested point at the HUD update interval. It finished in 73.10, 70.87 and 76.45 seconds at 30, 60 and 120 Hz. The separate browser take starts with a prepared level 6 character, dismounts, selects Retry in the pause menu and uses stick and gallop along a scripted line. All three riders were mounted at the finish. The saved times were 67.65 seconds on desktop, 66.62 in landscape and 66.65 in portrait. The rider still owes Hask a conversation.

```sh
pnpm exec vitest run test/dry-run.test.ts
node tools/look/lenses.mjs --session sd-lap --views p,l,d --pair --profile play/dry-run
```
