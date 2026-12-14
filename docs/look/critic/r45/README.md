# Over the rail and onto stone

## B01 · Hold the turn

![The same turn over the loaded cart before and after the camera change](rail.jpg)

In the upper row the camera hits the near lip of the cart and the hood suddenly fills the view. In the lower row it checks a short path up to eye level before checking the orbit. If a ceiling blocks that first path the lens stays under it. This correction needs a downward lock. Manual aim and mount framing retain their own paths.

The probe picks the initial circling direction of the pack and keeps asking for lock when the previous one drops. The player stops moving at the axle. The fight runs normally. Watch the second target at 338, 357, 378 and 412 ticks from the start of the walk. Between ticks 295 and 412 the probe checked the two projected centres 118 times per layout. Distances below go from the camera to a point 1.05 m above the courier’s feet.

| Layout | Minimum distance on 1e68320 | Minimum on 8f9ab92 | Both centres in frame after |
|---|---:|---:|---:|
| Portrait | 1.25 m | 7.53 m | 118/118 |
| Landscape | 1.23 m | 6.61 m | 118/118 |
| Desktop | 1.23 m | 6.61 m | 118/118 |

All six ended at 105 health. The wide runs diverged slightly in final target position. This comparison uses one particular turn. Full access around every piece of cover still needs work. The [camera test](../../../../test/axle-lens.test.ts) sweeps the actual rail at three rates and includes a low ceiling.

## B02 · The real jaw

![Top row, the old fin sinks against the rock. Bottom row, the shoulder combs rise and the jaw opens above it.](bite.jpg)

At the shelf the empty ripple keeps travelling. Watch the pair of red combs lift as the fin under them strikes the rock. Wait for the turn, then hit between the teeth. On open sand both tracks pass over the player. The mark at the jaw now follows both hinges on the same frame as the bend. The previous visual supplied no point called `maw`, so the hit check used a fixed distance from the body.

Top row from the [earlier shelf pass](../r39/README.md), bottom from `ec3b0e1`, ticks 107, 131, 154 and 198. Three layouts, two approaches. Each stationary player had 270 health to start. On the shelf all three kept it and the open jaw centre at tick 224 was 56 cm above the player's supporting plane. The exposed control took 102 damage once at tick 125. [Hinge checks](../../../../test/greyfin.test.ts) exercise both directions at 30, 60 and 120 Hz. The [encounter test](../../../../test/hunts.test.ts) follows the turn with a melee punish.

```sh
node tools/look/lenses.mjs --session sd-turn --views p,l,d --pair --profile proof/axle-turn play/hard-tongue play/fin-fork
```

All phone views here use Chromium touch emulation and scripted play.
