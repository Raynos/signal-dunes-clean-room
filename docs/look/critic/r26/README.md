# Ten seconds on the road

[The ten shots in the master plan](../../../V2-PLAN.md#portrait-proof-reel) · [Road contact sheets](../../story-proof/road-reel/portrait-clean.jpg) · [The four Voices](../../cantor.md) · [Hunt and traversal controls](../../combat.md)

![The view from the supply rope as Uzur-Tor straightens](stand.jpg)

These are views through the gameplay camera. Each route starts with a prepared chapter, place, kit and encounter. The driver uses ordinary movement, look and action input from there. The player's skill and the performance of a physical phone still need independent evaluation. A fixed simulation clock can prove when a button fired but cannot tell us what frame rate a player will get.

## Three faults the camera caught

The top row in each plate is the earlier build. The second row is the intervention. These are action comparisons at the same ticks. The courier's path and light can change with play.

### A dive that could not come up

![The west-facing caller, tow, approach and breach, before and after](cradle.jpg)

At ticks 0, 48, 483 and 600, look along the trough. On the old pass, the eye begins inside the Singer. Later the rider appears to travel alone across the sand. The first part of a launch can have negative vertical velocity. The old spring could take over before the head even started climbing.

At `a2ac4e9` the stationary caller can follow the arriving hook plate, with movement and look taking priority. The crossing keeps the camera above the passing skin. A dive now accelerates through its low point and accounts for uphill sand. The timed surface leaps and the close passes under the boss keep their own clearance. In the matched portrait and wide runs, the hook caught at 9, the climb started at 47, the boots planted at 120, and the launch started at 371. The head reached 9.94 m over local ground and the rider 13.55 m within the take. The old view used a pinned golden preview. The new one releases the preview at the same hour so the story owns the weather.

### Which side is safe

![The Prism Tyrant at rest, on commitment, at first contact and in recovery](glass.jpg)

At ticks 0, 101, 165 and 225, follow the raised hand across the sky and the split in the chest. The old model had no named joint for the conducting arm. Both arms lifted together and the lightning originated at an approximation. In `171d10c`, one lit fork carries the charge. The danger on the ground stays where the attack marked it. The ribs on the far side lift away from the exposed crystal. The same hinges open on ordinary golems after a slam.

The player sidestepped the first mark at 92 and landed the first weak strike at 212. Eight weak hits landed before the next fork. Compare these frames under the quest's lightning. Skipping a chapter in a fixture can leave the previous chapter's protected Caller active. That would produce a motionless Tyrant and an invalid fight.

### Stone in the sky

![The same return from the Sink at 65, 240, 475 and 600 ticks](sink.jpg)

The first version already moved individual slabs. Fine grains at this distance mostly disappeared. At `714f873` the real separating lips release larger pieces with their own rotation, downward acceleration and terrain retirement. At most 124 blocks share one draw, with no active draw once they fall. At `04968e7` the light bank opens above the old summit, first at the break and then at the roar. The layer stays over the mountain when the player turns. Watch the gap under the standing body and the last Redwall reply. The rope faces the summit once during the fade.

## Repeat a take

Serve the current project on port 5462 and run the command below from the checkout. Each exposure has one clean JPEG and one HUD JPEG on the same tick. Named action beats keep their true tick even when they fall between two movie frames. Every completed run checks for 600 contiguous input records and zero camera holds. The `--motion` option writes 300 pairs at 30 fps. Leave it off for just the named frames and input traces.

```sh
pnpm dev --port 5462 --strictPort
# In a second terminal
node tools/look/lenses.mjs --session dunes-road --views p --pair --motion --out shots/road reel/
```

For one crossing, use `reel/glass`, `reel/sink` or `reel/cradle`. At the Cradle, also run the wide view with `--views p,l` to check the approach behind the shoulder. A capture costs real time. Judge performance separately using the live renderer, including the frames that redraw sun shadows on a weather change.
