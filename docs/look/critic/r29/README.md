# From the wreck to the borrowed camel

[Fourteen gameplay frames](trip.jpg) · [Six sightlines to fix](lost.jpg) · [Final ledger](ledger.jpg) · [Measured route](desktop.json)

An empty profile, **New**, one running page at 1280 × 800 and the game at `a2d6a07` throughout. The [assisted pilot](../../../../tools/look/desktop/README.md) reads positions, warnings and objectives. It sent ordinary keyboard and pointer events to Chromium. I supervised and stopped it once on the return to Ysolde. The pilot changed at `f48e1ec` to stop reaching at the rim nearly forty metres up. It resumed on the same page. No reload, direct gameplay commands, time manipulation or prepared save.

The ledger stopped at **24m 05s**, level 15, five vistas, no falls and one evacuation wagon saved. The save has both the saved and sheltered flags. The motor recorded zero automatic rescues over 3,281 state samples. The movement helper also logged 34 attempts to jump out of trouble, including 24 around the Roost and seven in the Loft. This is a main-story regression with a knowledgeable driver. No side stories, caches, hunts, shards or tablets are credited on this run.

## What happened

The times below use the simulation clock in seconds. The game counts journey time separately. The [route data](desktop.json) preserve the step changes, equipment, stops, attempted casts and landings. The full session held 233 screenshots, 144 local save receipts and an input log.

| Seconds | What the player did | Observed result |
|---|---|---|
| 0–173 | Fought at the wreck, met Imra, reached Lastwater, trained at the posts and took Patience to the ridge. | At the lip with 170 HP. |
| 173–283 | Crossed Razor, took the first spire and came back to report. | At the first light with 152 HP. |
| 283–537 | Climbed to Ysolde, collected barbs and returned to the Roost. Held Marrow for 75 seconds. | Stopped at 430.22 s at (−105.57, −5.56, −186.05). After the driver change three casts reached Ysolde. Reached the Cradle step with 290 HP. |
| 537–735 | Hooked the Singer, rode to the Flats, fought for cores and grounded the circuit. | Riding at 587 s. At the Kesh step by 717 s with 410 HP. |
| 735–870 | Unseated Rusk, finished the duel, climbed the Pulpit, relayed the fourth Voice and found the Sink. | Unseat credited near (180.98, −6.56). Reached the Hall with 485 HP. |
| 870–1,052 | Broke the Hall guard and followed three chords down. | At chord two with 211 HP. Two successful uses of date bread in the descent. Entered the Cantor step at full health with no water. |
| 1,052–1,183 | Crossed by the free arm and attacked in silence. Read the mural, took the Heart and escaped through the supply room. | The four sampled silence openings began with 4,965, 2,867, 1,492 and 251 boss HP. At the mural with 355 HP. |
| 1,183–1,291 | Called the Singer, sheltered the wagon and broke four legs. | At 1,232.66 s the wagon had 12.34 s left. All six cores were intact. Five ram attempts logged across the leg fight. |
| 1,291–1,375 | Broke the first chest core, leapt for the left rib and shot across the body. | Two casts for the rib, at 1,348.91 and 1,355.60 s. First recorded stand at 1,358.11 s, 20.47 m above datum. Right core last sampled with 233 HP before the climb unlocked. |
| 1,375–1,446 | Cleft, cheek, brow, shoulder, saddle, gap, Heart. Walked home to Tamsin, Per and Imra. | Six casts, six landings. The fall began at 1,388 s. Ended at 535 HP with three drinks. |

## What the photographs exposed

The [six difficult views](lost.jpg) are the wall on the far side of Razor, the pale blocks at the Roost, the Wardens in the Hall, an Echo fading behind a blue flare, a Loft camera pressed against stone and the close ram view through the bow. These are actual input frames. The polished shoulder, grip lights, cooling fissures and crown in [the later build](../../../LOOK.md#what-goes-in-the-fifth-cup) postdate the run.

The Loft also exposed an aim cue that stayed red against stone. `d00298a` checked the ray to the target and `0976ba8` replaced the [overland compass](compass.jpg) underground. Check both under live movement on the next route. The pictures alone do not prove whether the pilot could see an opening before reacting.

## Replay

Use the [desktop journey instructions](../../../../tools/look/desktop/README.md) with `--fresh --until ending --seconds 3600` on a clean profile. Read the game ledger and inspect the final `save`, the highest motor rescue count and every `stop` in the trace. Continue to test touch, physical devices and a new player's tactics independently.

## A gap under the stone

The first desktop run found an almost solid frame near a rear leg. The rematches found another crossing during the vent. At +153.279 to +153.408 in the first rematch, the right forearm enclosed the normal eye for five sampled frames and the boots for two of them. The arm was already at full lift. [Compare the recorded pose and the new lift](vent.jpg) at +153.363. The top pair looks along the same aim at normal eye height. Backface culling makes the inside of the rock hard to see. Look at the lower pair for the elbow dropping through the Singer on the left and the space it now leaves on the right.

These are reconstructions of six measured front segments and one mountain pose. The tail beyond them follows the tangent. The [physics check](../../../../test/limb-clearance.test.ts) tests boot, eye and lens at 30, 60 and 120 Hz, compares the chest transform, then takes the crossing to the map edge. The second rematch, before the change, sampled 2,595 mounted frames and found no overlap. Neither rematch established a cause for the first rear-leg frame.

## A rest in sight

[On the old approach and the new one](wayfarer.jpg), the left image of each pair has the original position and the right has the water flag. Both use the game lens in the portrait browser tier. The flame was visible over the crest before the fire bed appeared. The pilot ran past its use radius before qualifying for the checkpoint. After losing a fight to a Dust Jackal in the wash, the courier had to cross from Lastwater again, keeping credit for the six guards.

The new shallow path goes by the water skin. The arrival circle reaches the near side of the fire at 48 m from the spire. Combat and nearby enemies still block rest. On the next chapter's east rim the chart sampled sand at 22 m while the courier stood on rock at 34 m. The new [Roost walk](../../../../test/roost-descent.test.ts) checks that approach at three frame rates. The western descent also exposed a rendering crash during Kite Migration. The flock now takes fog without requesting a light loop from its unlit shaders. Reproduce these views with `proof/vent`, `proof/wayfarer` and `proof/migration`.
