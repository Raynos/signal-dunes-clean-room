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
