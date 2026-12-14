# A full turn at the wreck

[Before and after at full resolution](orbit.jpg) · [Recorded positions and sightlines](turns.json.gz)

![Top row shows the skitter leaving the portrait view. The bottom row keeps the same attacker and its red ground warning visible past the side of the cart.](orbit.jpg)

The third column shows why the heading alone was a poor test. The player is still turning toward the camp. The skitter has already backed out of sight and its cut is about to cross the ground.

The input driver approaches the wreck, picks the pack’s initial circling direction and requests a lock when combat starts. The courier stops beside the axle. From tick 296 through 535, the normal look input turns the camera by 1.5 degrees per tick. The simulation continues through tick 635 with the control released. The enemies can attack throughout.

## Before and after

The old rig at `0e20535` turned around the player alone. At `90503f8` a sustained turn around a nearby low enemy moves the camera around the pair. The heading still turns exactly 360 degrees. The arm checks for collisions on the way. The return turns the shorter way and holds the high view if cover blocks the low line.

| Layout | Missed shell samples before, left | Before, right | Visible after, each way | Visible during release, each way |
|---|---:|---:|---:|---:|
| Portrait | 128 | 115 | 241/241 | 100/100 |
| Landscape | 39 | 66 | 241/241 | 100/100 |
| Desktop | 79 | 74 | 241/241 | 100/100 |

Each count includes the pose just before the first input. Every corrected run retained the same lock and ended at 96 health. The initial fix still lost the enemy on release. The extra 100 samples catch that failure. They are separate from the turn.

For each of the **2,046** corrected samples the check projects three points into the viewport and checks world geometry between the eye and each point. The points are the courier at 1.05 m and 1.55 m and the shell at 0.31 m. A 22 cm radius ball at the camera must also be clear of the world. The probe measures occlusion by solid cover. It cannot judge every overlap between animated characters. All three layouts use desktop Chromium.

## Repeat

```sh
node tools/look/check-turn.mjs
pnpm exec vitest run test/melee-lens.test.ts test/axle-lens.test.ts
node tools/look/lenses.mjs --session sd-turn --out shots/turn --views p,l,d --pair --profile proof/axle-left proof/axle-right
```

The last command expects the look build on port 5462. For the old camera, serve the earlier game on another port and pass its URL to the same capture tool with `--url`. The compressed readings keep the original first 40 return samples alongside the complete corrected return.
