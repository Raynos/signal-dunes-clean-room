# Three ways to move at the right moment

The 21 gameplay takes start in prepared positions with levelled characters. Inputs are scripted at 60 Hz. Each path ran in portrait, landscape and desktop browser layouts. The two phone layouts are emulation. These are mechanical checks with pictures. Whether a player discovers each answer unaided still needs independent play.

## B05 · Draw Longhorn across a pillar

![West and east sidesteps, showing the broken tip on the salt](salt.jpg)

At `574adf7` start at (116.3, 94.5) or (119.7, 94.5) and wait for the actual run. The outside sidestep leaves both couriers on 345 health. The two horns start intact. The pillar breaks the one on its side 38 ticks into the charge. The other horn remains attached. Longhorn rolls off the opened shoulder.

The first loose piece stood on its point and the attached horn dipped under the salt. The [rig check](../../../../test/longhorn.test.ts) now samples both halves of the skinned mesh at rest on level ground, follows a turn away and checks a fresh pair on reset. The two [duels](../../../../test/hunts.test.ts) compare damage from opposite flanks.

## B06 · Read the cloth at the rim

![Under the eaves, over the roof, then waiting in the open lane](rim.jpg)

At `04ec5d5` the first and second glints appeared at ticks 35 and 118. In the top row the courier walks into shade after the first glint. The warning stops at 8.52 m and the bells sound at 164. The pale stitch on both rugs follows the same rotated boundary used for cover. The [edge check](../../../../test/trestles.test.ts) tests 36 approaches to each.

In the middle row the cast starts at 119. The hook catches at 131, releases at 149 and the courier clears its height by 36 cm. Both routes keep all 395 health. In the bottom row the open lane costs 217 at tick 168. Starting directly at the centre of a shelter in the capture tool actually placed the courier on its roof. The final sheltered route walks in from outside.

## B07 · Hear the third reply without sound

![Three calls from the seated figures, the plates opening and falling, then the same sequence during play](answer.jpg)

At `add4fc2` each call raises one plate. Each reply retires one. The first three rows are inspection cameras. The bottom is a lock during ordinary play. The approach at (70, −148) gets calls at ticks 76, 100 and 124. Stepping right on the third call avoids all three replies at 187, 227 and 268. The core opens at 294 with 445 health remaining. Waiting costs 162. The brief pause on hit delays subsequent replies.

Moving the start of each ground lane to the projecting cup reduced clearance on the first reply by 19 cm. The same input took damage. The final version connects the cup to the original lane and keeps the attack along that lane. The [timing check](../../../../test/hunts.test.ts) verifies nine calls and nine replies across all three orders at each of 30, 60 and 120 Hz, skips the fallen seat and compares the vulnerable point with the moving heart.

```sh
node tools/look/lenses.mjs --session sd-salt --views p,l,d --pair --profile play/west-horn play/east-horn play/high-rim play/shaded-rim play/open-rim play/leave-chord play/stand-chord
node tools/look/lenses.mjs --session sd-crown --views d --pair --profile proof/heart-crown proof/listener-row
pnpm exec vitest run --maxWorkers=1 test/longhorn.test.ts test/trestles.test.ts test/hunts.test.ts test/strike-lines.test.ts
```
