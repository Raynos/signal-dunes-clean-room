# Two ways out of Wormgrave

## B03 · Which hound will answer?

![In the top row the hound on the right leaps. In the bottom row the interruption scatters both.](call.jpg)

Split the pack at a rib. The open side of Marrowjaw’s collar rises as the throat swells. A higher voice answers, and one jackal crouches on that side. Move behind another rib to break its line, or lash the throat. The following attack still needs a clear route. The small hook now sits above the lock to keep the throat visible.

On `16f9f5c` the level 8 courier is standing at (−202.5, −196). In both rows the call began at tick 47 and Silence appeared at 48. Waiting let the answer through at 176. A leap from the right cost 46 health at 255. Tapping once at 84 caught the throat at 96 and the two other animals recoiled. At tick 270 the interrupted player still had 295 health. The portrait, landscape and desktop results agreed. The attack [test](../../../../test/hunts.test.ts) also checks the chosen responder and its partner at 30, 60 and 120 Hz.

## B04 · Under the wing

![The first launch and the route through the bone arch from the gameplay camera](eye.jpg)

At `0cda2c1` Mother Carrion gathers her primaries before leaving the arch. She banks away from the rope before setting the line, holds both outer wings high, then spreads the toes for contact. The shadow keeps its committed point as the courier leaves. The [rig test](../../../../test/carrion.test.ts) checks assignment to the correct wing, the compact launch and the reach of both poses.

The first attempt held the bird over the ring. The caught courier could pass through her. Increasing the horizontal clearance moved the head aside but brought a low wingtip within 7 cm of the courier’s centre line. Raising the outer wings fixed that approach. The new fixture looks up by 0.24 radians at the start, up from 0.15.

| Action | Result at 60 Hz |
|---|---|
| Wait beneath the marked dive | One hit for 121. 199 health left. |
| Cast 18 ticks after the shadow first crossed 22% opacity | The lash left at 107, caught at 117 and released at 142. The courier cleared 7 m above the terrain and kept 320 health. |

In the crossing, every tick from 120 to 169 was sampled. The closest skinned vertex to the courier's vertical centre segment stayed 95 cm away. The nearest to the camera stayed 1.48 m away in portrait and 82 cm in both wide layouts. These are sampled vertex distances. They do not certify surface separation at every possible throw time or camera angle.

Both fights use staged starting positions and gear, normal gameplay cameras and scripted inputs. The HUD still shows the starting quest in these isolated encounters. Both phone layouts use browser emulation.

```sh
node tools/look/lenses.mjs --session sd-ribs --views p,l,d --pair --profile play/short-howl play/long-howl play/through-eye play/under-eye
pnpm exec vitest run --maxWorkers=1 test/hunts.test.ts test/carrion.test.ts test/audio-field.test.ts
```
