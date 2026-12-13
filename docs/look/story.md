# The Long Signal | Story and world life

An inhabited desert seen at walking height. At first sight the white road and the well catch low light beneath the forked summit. Lastwater’s work is made of cloth, rope, clay and water, with night lamps showing the work under roofs. Beneath the town’s roads, the four Voices lead down into cut basalt and worn bronze. The missing fifth note leaves one empty socket and a physical stillness.

## Read receipts

| Entry | API | Starting values and traps |
|---|---|---|
| §7.10 Bone-sphere culling | `SkinnedMesh.boundingSphere` via bones | 30-frame rescan, grow by max(1 m, 35%) plus 0.5 m. Avoid full CPU skinning. Character rigs and draw budgets are owned by integration. |
| §8.1 Gaze | Body yaw and `CreaturePose.aimYaw` | Head takes 86% within ±0.8 rad, deadband for casual look, facing blend around 0.3 s. Evaluate current pose. |
| §8.2 Planted feet | `CreaturePose.speed` and terrain height | Work routes report actual metres per second after starts and stops. Flat-plane gait requires separate slope handling. |
| §8.3–8.4 Weight and secondary motion | The practice actor owns the target hinge and falling kite position | The hit starts the fall at the actual impact pose. The post leans into its ground hinge over 0.52 s while the tether rises from the mast to the active kite. The world copy and the arrow’s aim point share one transform. |
| §2.6 Underground blend | Existing dungeon shelter uniform | Ease toward underground at rate 4 per simulation second. Keep shared light state across authored camera paths. |
| §4.4 Ground material by use | The Lastwater sand chute uses the retained rock cut as its design line | Scuffed grain follows 40 m of authored centreline. The cap color stays close to the native sand, with windward shoulders kept clear of the riding line. |
| §5.4–5.6 Beds, ledges and outcrops | One continuous chute surface generates render geometry and a closed Rapier collider | Lateral crown rises 0.83 m at the shoulders. Retaining bands dip with the cliff, and the toe rejoins the terrain over the service path. The route fixture checks surface height, slope, and open ground at the landing. |
| §4.4 Razor ground by use | `razorTrailDistance()` adds a rock-weight line on the existing windward slope | The lower two turns give dismounting riders 2 m of packed margin, then the trail narrows to a 1.1 m core that fades by 2.4 m. Terrain heights stay as before, the crest remains loose and the route test samples ground type and slope at 1 m intervals. |
| §4.4 and §5.6 Threadneedle runout | The route and three cairns use `ERG_RUNOUT` | Stacked pale stones and wind-frayed cloth identify the shallow contour beside the deeper sand. The cairns stand 2.8 m clear of each turn. Every contour leg is collision-clear and samples below 34° at 1 m intervals. |
| §5.11 Interiors | `UndercroftLayout.shapes` with fixed collision and one-sided masonry | The supply passage mouth is 5 m wide, with a 6.8 m high service pocket. Dress the visible chamber and pocket. |
| §9.1b Effect proof | Existing `fx:spawn` and authored sockets | One low-level pulse per struck chime, one dust sigh for the fifth. Compare muted and live. |
| §9.1b Physical outcome | `buildStoryWork` and `buildRoadStory` read the same work, branch and aftermath state as interactions | One bag ties to both carriers’ palms. The catching eye stays at the moving Nettle anchor. Glass has one short light line beginning at the branch’s lever, with grounded geometry continuing toward the spire. |
| §9.3 Caravan direction | `CaravanEvent.flankPoint` drives one live signal pennant | Only one flag stands during the five seconds before a wave. It uses the same world point as the pressure rule. Aftermath markers reuse geometry and leave the protected route open. |
| §4.4 and §5.5 Red Road interruption | A live toll places two matched rails and colliders on the road, and routes go round the occupied section | 3.2 m centre gap. The two rails lift on a protected break and return when the call resumes. The colliders only exist during the toll and wait for occupied ground to clear. |
| §4.4 and §9.3 Settled ground | Up to four fixed world-space contacts map pressure, a dry rim and outward cuts into the terrain material | Images at about 11, 25 and 60 m from a test contact include a cast shadow and a live wake. At close range the compressed bed stays dark under the airborne dust. New sand on a moving crest covers the old mark. A reload restored the exact contact and angle. |
| §11.2 First-play evidence | Existing play harness and fixed gameplay cameras | Keep scripted fixtures distinct from input runs. |

## Reference and proof cameras

- Market entrance through shade into the Well-Pool at normal gameplay height. Compare the depth changes in the market clip at 0–14 s in V2 Research. The route should trace the carried water to the pool and to Fenn.
- Lastwater Rock from the lash ledges to the gap between Nettle’s cloth strips. Follow the player at the crest, under the warm shoulder and out past the Warden’s hall. An input-only browser run took the refined route at up to 18.8 m/s and reached Brask with full health. The route oracle uses the same static collision as the motor.
- Brask’s practice yard from the rail opening. At ground height the painted marks sit on separate pivots. From the same camera the two kites can be followed by the trace from their poles. The opening input run hit three counted posts, two moving kites, handed over the lesson, got Onnoway’s key and mounted Patience at level 3.
- Sink descent from the entrance through the grille, then the same weight at each of the lower floors. Compare the shaft reveal at 0–22 s in V2 Research.
- Caravan on the windward approach, defense at wheel height and return into Lastwater. The event must be possible to read with the HUD and sound individually disabled.

## Captures

- [Razor from normal desktop inputs](story-proof/razor-input.jpg). The run continued from a saved first ride, remounted at the pen, took the windward trail at full health, then slid below the crest to Threadneedle.
- [Staged contour after Threadneedle](story-proof/runout-staged.jpg). The surviving cairns lead toward Erg before the camp comes into view. The image predates the move of the optional Gilded and jackal nests away from the marked line.
- [Staged range before impact](story-proof/range-staged-before.jpg) and [staged range during the fall](story-proof/range-staged-hit.jpg). The fixture holds position while the actor receives hits. The posts lean on their hinges, and the hit kite loses its line before it reaches the ground.
- [Staged Red Road during a toll](story-proof/toll-staged.jpg). The local event starts while the Kesh objective stays tracked. The rails define the centre opening and the riders can approach on either side.
- [Staged west branch before the strike](story-proof/glass-staged.jpg). The seated glass and path stay local to the branch the player grounded.
- [Staged borrowed camel](story-proof/lead-loan-staged.jpg) and [staged Old Salt](story-proof/lead-old-salt-staged.jpg). At the south gate the line connects each lead animal’s halter to Imra’s right hand.
- [Staged settled limb with the terrain marks active](story-proof/scar-staged.jpg) and [the same view with the marks muted](story-proof/scar-muted-staged.jpg). The single local contact came from the posed limb. The other three in this fixture were airborne or outside the play boundary.
- [Staged scout return](story-proof/scout-arrival-staged.jpg). The normal interact press at the town cord returns the courier to the stable outer slope after a fade.

## Presentation handoffs

| Moment | Live input |
|---|---|
| Broken trace and First Sight | `story:cue` `dead_air`, `first_sight`; first direct exposure owns `G.weather.base === 'dawn'`. The note ends at the crest and the curtain stays clear. |
| Warden’s tally and the way to Nettle | `rahe_counts`, `warden_met`, Bayu’s `show_workshop` task. Main side does not wait on Bayu reaching his next stop. |
| Work at the well | `G.life.people` has `def`, `body`, `pos`, `task`, `gesture`, and `progress`. `G.life.delivery` has a common position, two named hand positions, a stage, progress and visibility. On the night shift `G.life.nightLamp` carries Minah’s lamp from her hand while the water service and watch move to their night stops. The cast reports work on its `CreaturePose` and a `receive_<quest id>` gesture at hand-ins. |
| Nettle’s catch and Brask’s kite | `G.worldState.lesson.load` carries position, active, caught and age. On success `nettle_load_caught`. After both kites fall, Nim carries the folded paper and the glyph follows `G.life.recoveredKite` at his actual hand. The hand-in triggers `brask_kite_glyph` and `kite_glyph_seen`. |
| Lastwater Rock descent | `watchChuteSpine()` starts at the two cloth strips near (−27,14,−15), opens out near (10,−13,−14) and takes the player around the north side to Brask. Crouch to ride the sand after clearing the lip. |
| Hask’s gate and the Razor | The west gate through x=19.4 is open from z=2.4 to 5.6. From the Bone Road the next route leads to the pale windward shoulder at (−156,78), provides a dismount point and follows the compact path up to the crest. |
| Buried Erg keyway and high nests | `G.worldState.lesson.foundationExposed` toggles the footing at (−172,193). The hand-operated pry bar sits at (−174,194) on the fighting approach to the dais. `worldState.barbNests` identifies three usable nests with a persistent `picked:<id>` flag. |
| Marrow hold | `marrow_lee`, `marrow_notch`, `marrow_wings` report the x,z spawn origin. The first two send a low puff around rock cover, and the third sends a higher signal to mark the kites’ approach. |
| Glass conduction | `G.worldState.conduction` exposes charge age and endpoint positions. `set:glass_conductor_1` through `3` mark seated cores. `glass_key_placed` opens the three `ground_<side>_conductor` handles. `glass_grounded_via` stores the chosen branch and `glass_conduction` signals the 2.4-second transit. |
| Underground chamber and its clues | `G.dungeon.signals.counterweight` gives the y coordinate and solved level. `signals.note` reports the active stroke. `G.dungeon.silence` marks the silent fifth. Layout points `clue_hall`, `clue_stair`, `clue_loft`, `supply_door`, `supply_bed`, `exit_shortcut` give entry and look targets. |
| Caravan Under Attack | `G.happenings.caravan` has condition, stage, trace, flank point and compass bearing, wave ETA and participants. `caravan_signal`, `caravan_flank`, `caravan_cut_trace`, `caravan_wheel_braced`. |
| Aftermath | `caravan_grounded` passes the wreck x,z when the defense fails. `G.happenings.aftermath` exposes outcome and markers. A lost string has broken jars, a blocked trace, and Salek and Nadi at the shelter. The crew takes the road to Lastwater after rescue. Repaired shade uses (−11,46). |
| Evacuation | `G.happenings.intercept.site` is the channel at (−22,−86), with `position` advancing from (−13,−69) over the opening 17 s. `heading` faces the channel. `status` is `moving`, `saved` or `missed`. `sheltered` means the actual Singer WakeField covered a sampled wheel point. `caravan_evacuation` and `caravan_intercept` carry their sites, while `caravan_intercept_saved` and `caravan_intercept_missed` carry the wagon’s final encounter position. |
| Settled mountain | `sleeper_falls` starts the exterior shot. `sleeper_settled` starts sampling the final pose, then `boss:defeated` begins the eight seconds of listening. The `sleeperScar` save section stores eligible contact positions and tear bearings on the same world. The ground derives replacement contacts after a moved world or legacy victory. |
| Return to the fight | The blue cord beside Rahe’s evacuation gate is at (−6.05,50.3). `G.uzur.canResumeAtEdge` enables the prompt after the crossing. The cord finds the current approach again during the fade. In a staged chest checkpoint, the normal interact key put the courier 134 m from the moving figure on supported ground at full health and held the same core progress. The Journal points to the cord from Lastwater and toward the outer slopes if approaching far away on foot. |
| Return and replay | `epilogue_old_salt`, `epilogue_borrowed_camel`, `old_salt_reunion`, `journey_completed`, `memory_started`, `memory_round_cleared`, `memory_ended`. Imra reaches her final stop at (−11.25,51.45). `G.camels.getLeadHalter()` provides the animal endpoint and the rope pays out to her hand before the courier takes it. `G.journey.completed` is the ending card’s fixed summary. |
| Fieldcraft | `G.fieldJournal.notes()` returns observed enemies and named encounters with their cue and response. `G.sideScenes.markers` tags the stage and visible resources of the lamp, salvage, flag and rescue work in town and on the roads. |
