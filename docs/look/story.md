# The Long Signal | Story and world life

An inhabited desert seen at walking height. At first sight the white road and the well catch low light beneath the forked summit. Lastwater’s work is made of cloth, rope, clay and water, with night lamps showing the work under roofs. Beneath the town’s roads, the four Voices lead down into cut basalt and worn bronze. The missing fifth note leaves one empty socket and a physical stillness.

## Read receipts

| Entry | API | Starting values and traps |
|---|---|---|
| §7.10 Bone-sphere culling | `SkinnedMesh.boundingSphere` via bones | 30-frame rescan, grow by max(1 m, 35%) plus 0.5 m. Avoid full CPU skinning. Character rigs and draw budgets are owned by integration. |
| §8.1 Gaze | Body yaw and `CreaturePose.aimYaw` | Head takes 86% within ±0.8 rad, deadband for casual look, facing blend around 0.3 s. Evaluate current pose. |
| §8.2 Planted feet | `CreaturePose.speed` and terrain height | Work routes report actual metres per second after starts and stops. Flat-plane gait requires separate slope handling. |
| §11.2 First-play evidence | Existing play harness and fixed gameplay cameras | Keep scripted fixtures distinct from input runs. |

## Reference and proof cameras

- Market entrance through shade into the Well-Pool at normal gameplay height. Compare the depth changes in the market clip at 0–14 s in V2 Research. The route should trace the carried water to the pool and to Fenn.
- Sink descent from the entrance through the grille, then the same weight at each of the lower floors. Compare the shaft reveal at 0–22 s in V2 Research.
- Caravan on the windward approach, defense at wheel height and return into Lastwater. The event must be possible to read with the HUD and sound individually disabled.
