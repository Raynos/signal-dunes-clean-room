# Where the cut ends

[Two edges at noon](noon.jpg) · [The rock](shelf.jpg) · [Under the jump](slide.jpg) · [Back to the shoulder](turn.jpg)

![Old Clatter prepares the cut and a player jumps, rides and breaks a plate](turn.jpg)

Follow the shell as it sinks. A dark crease runs toward the player. Jump as the claw disappears, let the cutting edge pass underfoot and come down on the fresh bank. The shoulder rises again. Cast at the seam. The right plate comes off and the cut leaves a way back up the slope.

## Finding the limit

![Before and after, same midday sun at four moments on the ordinary camera](noon.jpg)

The upper row on `bf9b80f` left 28 cm of dangerous ground on each side and 42 cm at each end outside the painted strip. At `9c8dc96`, the line and the foot test use the same dimensions. The centre opens toward the oncoming attack. A bright tooth under a dark moving shadow stays visible with flash at zero and bloom off. Both rows use ticks 80, 96, 107 and 116. At the last tick the V has almost reached the camera. It previews the direction. The moving front of actual sand carries the hit.

![On top of the same rock, the older warning crosses the shelter](shelf.jpg)

The old mark claimed the far side of the rock. At `b733e35`, committing a charge fixes the start, yaw and last usable stretch of sand. The mark and the dive use the same path, including the rock test. An interruption retires the mark. These two rows show the stationary view before engaging lock-on.

With the lock on in the later replay, the harmless ripple went 10.80 m and Greyfin stopped after 5.40 m. The whole mark including the foot allowance measured 6.24 m. The head turned and the jaw opened. No damage. On open sand, both tracks ran 11.80 m. Standing in the same attack cost 102 HP in one hit at tick 125. The results matched at 402 × 874, 874 × 402 and desktop. The field guide now tells the player that the false ripple can cross stone.

## Under the jump

![Same descent at ticks 136, 148, 156, 164 and 172 before and after the moving spray](slide.jpg)

The leading edge sends two streams out from the corners. Each flake has a place of origin on the moving lip. It turns independently and falls toward the slope. Fine sand spreads behind it. Each visible group adds one draw and its shadow. Reduced motion keeps the ridge and the original grains. The [rate test](../../../../test/wake.test.ts) compares the positions and rotations of the thrown pieces after half a second at 30, 60 and 120 Hz and checks when the last grains leave.

On `6e163c5` all 12 takes ran. In the ten-second clip the lash left at tick 172, took hold at 182 and released at 194. The first weak strike took the right plate at 211. All three layouts finished at 240 HP. This exchange jumps and lands directly on the bank. The [second route](../../../../test/wake-mastery.test.ts) slides and launches a second time.

`d81d699` fixes a regression in the longer Singer wake. Its complete trough already has its front at the far end when the rider lays it. The first version treated this as a spent bank and lost the shelter from Uzur's sweep. The test now checks both the new trough and the expired one.

```sh
node tools/look/lenses.mjs --session bank --out shots/bank --views p,l,d --profile --pair proof/noon-cut play/hard-tongue play/fin-fork proof/rolling reel/clatter
pnpm exec vitest run --maxWorkers=1 test/clatter.test.ts test/wake.test.ts test/hunts.test.ts test/singer-evacuation.test.ts test/uzur.test.ts
```
