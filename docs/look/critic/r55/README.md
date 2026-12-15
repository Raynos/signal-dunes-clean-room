# V2 demo finish · 15 December 2026

The last pass focused on controls, legibility and getting back to play. The code and captures come from the working tree based on `81e97dd`.

| # | Player-facing change | Check |
|---|---|---|
| 1 | Lock stays steady when a lash cast starts in close quarters. | [Camera samples](camera.json) and [orbit tests](../../../../test/lens.test.ts) |
| 2 | A tap selects the moving creature under the initial contact. Swipes, cancellations and rotation release the old input. | [Touch tests](../../../../test/touch-tracking.test.ts) |
| 3 | The Chart keeps the selected destination accessible through panning, pinching and filtering. Hidden markers no longer steal taps. | [Landscape pin](landscape-pin.jpg) |
| 4 | Follow journey keeps the selected job through autosave. A timed race temporarily takes priority. A Chart pin can override the ordinary route. | [Journal](landscape-journal.jpg) and [tracking tests](../../../../test/journal-follow.test.ts) |
| 5 | Nettle’s strands and Brask’s marks remember progress. The lookout points at the next mark. Hask, Brask and Nettle can all pay out on one restored journal. | [Combined turn-ins](../../../../test/dry-run.test.ts) with travel and drops staged |
| 6 | The caravan shows direction, remaining time and the next repair. Returning defenders share the wave clock. Interrupted rescues respect cooldowns. | [Wagon](leave-wagon-l-525.jpg) and [event tests](../../../../test/aftermath.test.ts) |
| 7 | Gate routes end inside the playable edge. Market routes follow changing shifts. Storm guidance points to shelter. | [Road and service tests](../../../../test/red-road-storm.test.ts) |
| 8 | Lock shows windup, danger and openings. The Lash button highlights a live catch. Boss labels reflect the current phase, breakable cores and final climb. | [Clatter](clatter-p-seam.jpg), [crown](shoulder-l-crown.jpg) and [timing tests](../../../../test/combat-read.test.ts) |
| 9 | Swap draws ranged in one tap. The double ring matches the release bonus and waypoints stay clear of the reticle. | [Draw](draw.jpg) and [interruption tests](../../../../test/quick-draw.test.ts) |
| 10 | Continue shows chapter and level. The inn faces the market. The route leads back to the Sink before asking the player to climb out. Retry advice follows the boss phase. | [Title](continue.jpg), [return](return.jpg) and [exit tests](../../../../test/routes.test.ts) |

## Quick verification

The full automated run passed 1,557 tests across 159 files in 82.6 seconds. TypeScript and Vite passed. Vite still warns about the 5,295.75 kB kit chunk. The short browser check passed on both the development server and the production preview. It uses an isolated Chromium session, the [previous Chapter 9 save](../r52/before.json) and touch input at 360 × 740 and 640 × 360.

```sh
pnpm exec vitest run --maxWorkers=5
pnpm build
pnpm preview
# In another terminal with the project's agent-browser tooling
node tools/look/touch/v2-finish.mjs --url http://127.0.0.1:5461/
```

The four Chapter 9 images above came from production preview. The other images and camera samples were collected during parallel work. Across 30 short takes there were 18,000 sampled frames, 7,176 locked frames, zero observed obstructions and zero rendering budget overruns. These checks used browser viewports and staged encounters. The [earlier full journey](../r52/README.md) remains the campaign record. Physical phone heat, independent first-time players and blind scoring remain outside this demo cutoff.
