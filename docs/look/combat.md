# Signal Dunes · combat and moving sand

## Reading record

| Technique | Interface | Initial values |
|---|---|---|
| §8.2 Planted feet | distance and phase, closed two-link solve | duty 0.20–0.62, maximum pelvis drop 0.10 m |
| §8.3 Impact | action clock, one pause per beat | light hit 0.04 s, no pause on a miss |
| §8.4 Feet on slopes | probe each sole on the support | same surface used by the motor, 5 cm slip target |
| §9.1 A hit drawn as a hot rim | CreaturePose.flash to the creature renderer | rim power 2.6, gain 0.9, middle 0.015 |
| §9.1b Prove an effect draws | staged effect on and off | freeze game time, compare changed pixels |
| §9.3 One warning per spot | coalesce warnings at draw time | same shape, centres within 0.5 m, scale within 15% |
| §9.7 Impact | game clock and event bus | one sound and stop per distinct contact |
| No entry, moving sand | swept world-space cross sections, shared CPU support | 3 m across, 0.9 m crest, 3 s support |
| No entry, swept trail | weapon history, dynamic BufferGeometry | one draw, short taper, no depth write |

Read the room note, bible overview, §§8–9 and 11, reference/max-ladders §§13–14, reference/procedural-authoring §7, master plan, build plan, research, zone, borrow and R1 combat findings. Light, camera lens, skin and creature shading belong to the main remaster. WebGL and the authored terrain are retained. The baseline below is a desktop browser at a portrait viewport.

## First pass · e209813

- Fresh game, q=1, res=1, 402 × 874, hands off. Four skitters in combat at 0.33 s. At 8.38 s two held melee slots and the player had 77 of 120 HP. At 14.93 s she had 14. R1 opening failure reproduced.
- Staged at (−222, 136), facing north at pitch −0.3. Clatter immediately sank into an ambush underfoot. Only a fragment of shell could be seen below the hero, with three jackals on the skyline. The 0.52 s ambush windup and 0.45 s bite killed this deliberately underlevelled idle fixture within five seconds. The observed actor entered return after the kill. The old code could subsequently update its home on a blocked return.
- The existing ambient cap permits two active melee plus one active ranged and does not retain a reservation through projectile flight. The wreck quest requests aggro on spawn. Desktop closer aim follows the held button. Those three causes can be checked without screenshots.

## White shell brief

Keep the ivory plates and dark belly legible above the amber sand. Use a real shoulder of sand, shadows on the near lip, moving grains along the back and a dark cutting face. The lash goes to the position the player picked. Low attacks leave a silhouette gap for a jump. The brightest accent is the split edge of the plate, brief enough to see the other arm. Proof views use the baseline location, a second approach from the side and an uncut run starting at the wreck.

Laws 1, 2, 5, 6, 8–10 apply. Shape belongs in the mesh. Check actual effect coverage before tuning. Avoid additive stacking and whole-body flashes on ivory. Use one atmosphere. Preserve both parts of the wake and every attack cue on both tiers. A new support may never become a saved landing place. Count shadow expense separately. The phone remains unmeasured.
