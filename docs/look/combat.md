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

## Order one checks

At 264c562 the live portrait gameplay loop reached 120.35 simulation seconds without taking a hit or acquiring a single attack slot. A keyboard walk to (7.20, 217.67) immediately began the first 0.60 s bite with one slot in use and 120 HP remaining. The isolated cases in test/threats.test.ts include an in-flight shot and delayed hazard during the Singer handoff. At 48d5270 the same-frame tap, hold, cancel and target tests passed in test/lash.test.ts.

For the moving sand spike, stage a shell cut from (−222, 132) facing north, 16 m long with a 1.6 m bow, width 3 m, crest 0.95 m and 3 s linger. Hero at (−220.2, 136), yaw 0, pitch −0.44. Pause at 1.30 s and toggle only G.fx.wakeMesh.mesh.visible. The image difference above 4% greyscale covered 7,194 pixels at 402 × 874 q=1 and 20,382 at 1440 × 900 q=2, both reported desktop viewport, DPR 1. These are diagnostic A/B captures with the HUD, not a budget or handset reading. One indexed mesh with 1,528 triangles per pass for this cut. The renderer counter after post reports one full-screen triangle and cannot establish total frame cost.

Run test/wake.test.ts on the shipping heightfield. At 30/60/120 Hz the shell edge registered once and the planted motor stayed within 5 cm of the sampled bank. A jump cleared the edge, an intentional slide spent a single boost and a hop exited it. Reverse steering earned no boost. Tests also exercise recentering, overlapping curved strips, road/rock/salt clipping, a naked 25 m drop and a protected mount exit. The terrain remains unchanged after a cut. Further replay is needed for the full body and camera at the contact, particularly under overhangs.

## Old Clatter and grip tests

Use `DUEL_TRACE=1 pnpm exec vitest run test/clatter.test.ts --disableConsoleIntercept`. This is a reproducible level-five simulation on the shipping heightfield, with Rapier, player movement, logical button edges, equipment, cooldowns, hostile actors and projectiles. Each run begins eight metres south of the shell, in Saltcutter's Layers with Saltsteel Scimitar, Horn Bow and Drover's Lash. The test inserts earned-equivalent gear directly and steers the aim ray. It omits rendering, human reaction time, lens collision, hit-stop time dilation and streamed packs. It is useful for comparing the cost of an answer. It cannot establish human first-win time.

On the original slope a cautious run could lose 2,600 damage of progress when an unasked-for slide carried the hero north. The auto-slide threshold now applies to the dune, with an intentional slide on the raised bank. The new local grading at 5c5f350 and a limited runout keep the charge ends on useful ground. At 30 simulation updates per second on 6f4fac3 with the shell changes, three continuous approaches finished. Grounded movement and cuts took 83.6 s and zero damage, an archer who checked the rim before backing away took 77.8 s and 245 damage, and a more aggressive lash route took 41.3 s and 174 damage with three latches. These routes are deliberately different in risk. The fixture may use the normal waterskin. A separate test times a jump as the cut starts, lands on its back and casts to the raised seam, then breaks that side with a strike from above.

A staged live q=1 attempt on the old lens and old slope failed to hold Clatter through the first crossing. The old lens kept the previous heading while the creature passed through and the scripted forward input left the bowl. This is a finding for the lens pass. The creature renderer and camera are being integrated separately.

## Pose and camera integration

| Creature | Beat and action | Points and state |
|---|---|---|
| Old Clatter | shell_rake winds up and attacks with attack2, then block for the stuck hand. shell_cut burrows then charges and emerges. shell_buckle slams then goes down. shell_break is down then getup. | claw_l, claw_r, plate_l, plate_r. Local right is +1. Broken mask is 1 left, 2 right. Opening follows the moving target. Rake taps at 16% and 55% of anticipation. Radius 1.8 m, height 2.4 m. |
| Greyfin and Finbacks | fin_dive, fin_charge and fin_turn | maw for the landing. Side gives the turn direction. |
| Captain Rusk | rusk_pass, rusk_hook, rusk_feint and rusk_return | Side gives the outside shoulder. Opening marks the steal. |

The gameplay lens should include a locked actor through a crossing. While dragging the lash, defer to the reticle. The HUD's marker is `G.combat.grappleCandidate` with `lashHint`. These come from the same sticky selection as the cast. A wake supplies additive support through `G.wakes.heightAt(x,z)`, also used for the skin of the rendered bank. Erase wake support for a teleport out of the world. Actor deaths, returning hunts, respawn and the boss defeat clear their own support.

## Hunt-site brief

Read §5, especially 5.2, 5.5, 5.7 and 5.9. Keep the existing Area vertex-colour material, bone tube and weathered boulder geometry. Give hard ground a visibly fractured edge above loose sand. Give the salt a grouped crystal silhouette rather than a row of equal cones. Repeat the shell's ivory high in the socket, with a warm binding just where the cord lands. Use distinct local random streams. Surface and shadow from the same batched geometry, exact collider meshes at the bent ribs and rock, simple solid boxes at walkable wooden shelves. Preserve the approach, an exit on both sides and the existing Spire routes. Check the real game at ground level, then compare the profiles from above.

First readings on the shipped geometry near the nine elite positions used vertical world rays at offsets ±10, ±7, ±4 and 0 on both axes. Greyfin's south ridge rose from 7 m to 19.9 m in twenty metres. An idle level-seven player could slide 35 m inside one tell, far enough to leave the fight. The chief concern at Rusk is the overhead arch at +49 m, on Deadeye's mesa the palisade, and at the Erg keyway a stone over the southern approach. The wake must come across that keyway from open sand.

## Greyfin and hunt locations

The same cut now drives the sliding Finback in the Erg, the Gilt return and Greyfin. The echo has a hollow double crest, no support, no damage and goes on over the shelf. The solid fin surges a beat behind, carves a real bank, stops at the same rock as the collision surface and rolls on its side for a 4.25 s opening. In the staged q=1 view from the shelf at (−64, 203), Greyfin's first pass stopped at (−64.03, 200.86) with 290 of 290 HP left on the level-seven player. A shallow pitch of −0.25 hid much of the descending flank. The down-angle view showed the mouth alongside the lip. The new locked lens is the next check. A counterexample runs on open sand at (−56, 196) where the player standing still takes the hit. Test the actual footing from the open east at (−164, 193), facing west.

Static dressing builds at enemy boot through `buildHuntSites`. One group per area uses the existing merged kit and local seeds. The exact collision surface is used for the shelf and ivory tubes. The eye, shade structures and gate shelves have solid climbable treads with hooks. The central crystal in each cluster has a cylinder collider.

| Feature | World x, z in metres |
|---|---|
| Greyfin shelf | −64, 203 |
| Marrowjaw ribs | −206, −199.5 and −210, −212 and −198.5, −208.5 |
| Skull eye | −182, −166.5 with shelf 5.6 m above the sand |
| Salt pillars | 118, 91 and 127, 79 and 109, 80 |
| Kestrel shade roofs | 208, 68 and 222, 65 |
| Red Gate shelters | 181, −6.75 and 200, 3.14 |

## Red Gate drill

In the working tree after 0c5d34d I staged a level-ten rider at (182, −2), facing east. The live q=1 desktop run used the lock camera, a virtual move and attack script and the original rider model. A slash against a guarded saddle did not register a dismount. The framed catch fired the story flag once at 3.45 s. The first win was too short and another pack reached the hero within six seconds. This led to alternating heel strikes, the exposed pause after the second hoofbeat and a brief quiet period to collect the key. A lash during a memory strips the saddle without keeping the stray or issuing the story flag.

Repeat with `DUEL_TRACE=1 pnpm exec vitest run test/hunts.test.ts --disableConsoleIntercept`. The long bow case found a stall at the south gate post on the fourth pass. Limit the bowed approach to 2.48 m and commit its end to the centre line. At 30 simulation updates per second the pass ends now fall on the opposite side of the gate, at least ten metres from centre. A moving archer crosses to each shoulder during the second windup. The quiet interval is 7.5 s and ends on the first new fight. A defeat instead uses a one-time position on open ground beyond detection range, facing back into the gate. Test these returns at all nine sites. The prior rest point remains unchanged.

| Model | Pose hooks |
|---|---|
| Rusk | rusk_pass and rusk_hook while riding, then rusk_feint, rusk_heel and rusk_return on foot. Two foot plants at 0.22 and 0.61 s. Outside shoulder follows side. Opening on the pass marks the saddle. |
| Howler | pack_call, opening on the throat |
| Kite | dive and stoop, side at bank |
| Longhorn | horn_charge, broken side and opening |
| Tyrant | prism_charge, side gives the lit branch |
| Vane | deadeye_glint |
| Heartstone | listener_pulse |

Both level-ten answers ended cleanly on seeded gear in this fixture. The first-pass lash followed by heel escapes and slashes took 82.80 s. The archer took 135.87 s with nine straight passes, eight wide hooks and thirteen weak hits. These are scripted simulations without human delays or the camera. The faster route comes in below the 90 s first target.

## The wing, the throat and the floor

Follow §§8 and 9. Test two clear silhouettes without relying on colour alone. The Howler swells its throat before the call and distributes the threat across a pair of visible flanks. Track the actual swollen throat with a lash endpoint. For a dive, draw one ink-dark paired wing with asymmetric primary feathers at the committed landing. Tighten it on the final descent and let it travel with the body after the crossing. Both quality tiers get the planform. Drive it by the combat simulation, place its edge on terrain and avoid another light or texture. Confirm the telegraph grows along travel, from the attacker. Honour the flash slider while preserving the line, countdown and contact.

On the branch after ae844f9, the real Skull grip at (−182, −167.02) from (−182, −157) carried the level-nine motor to +7.04 m and over the committed dive. The stationary control took 101 HP. In a separate staged browser comparison, pitch −0.24, yaw 0, pause with the first dive locked and cast.alpha ≥ 0.65. Toggle only G.fx.diveShadows.mesh.visible. On a desktop DPR 1 the silhouette changed 13,302 pixels above 4% grey at 402 × 874 q=1 and 50,027 at 1440 × 900 q=2. One 392-triangle draw for one shadow. Repeat after the HUD fade settles. An earlier comparison measuring 242,314 included a tutorial fade on the left, so I discarded it. An earlier cast was too wide for portrait. The narrower silhouette and ochre edge now read across both dark shade and the hot line. The old carrier model and first-quest HUD remain in these staged checks.

The old cone and sweep fill sampled the PlaneGeometry V axis in reverse. The first vertex row has V=1, and the floor drape places it at local −Z. The shaded front now travels away from the enemy. A zero flash setting skips the impact glow entirely and preserves the travelling edge and a low-intensity trace of sparks. The noise-driven puff lighting is untouched.

## Salt and glass

Apply §8 and §9 to a charge that can visibly fracture a horn and a branch that splits a single incoming strike. The Tyrant and the Listeners carry current between named endpoints. Use one small ribbon pool with a cool jagged branch and a smooth ochre note. Drop light flecks before changing the silhouette of the lane. Endpoints come directly from the warning line, with geometry over short vertical drops kept above the floor.

At 30 simulation ticks per second using test/hunts.test.ts, Old Longhorn took the southern column at (118, 91) from either side. The skull stopped at z=87.31 with the broken flank exposed for 4.2 s. On the seeded level-eleven fixture at (208, 217), a stationary target took 142 damage from the lightning and a return hit of 100 on the lit flank did 50. An escape across the fork took no damage and the same attack dealt 167 on the dark side. Heartstone marked three separate lanes from the Listeners before firing a chord. Starting the Vigil released all of its attacks. The corresponding pose hooks are flank_l, flank_r, branch_l and branch_r.

## The cut on the slope

In the live Clatter sequence the first bank looked like a dark tube. The last metre of displaced sand also reached into the recovering shell. Replace the rounded section with a scalloped, asymmetric slip face and spread the harmless runout of a shell cut to 1.54 times the actual contact width. Taper the bed into the final footprint over the last 3.12 m. The cutter still uses the width shown to the player. Reuse the current terrain material's fragment shader and live uniform references, with the strip normal carried in the vertex stage. This keeps the dune pigment, exposed heel contact, gusts, track lighting, shadows and grain. A darker compression face and raw sand catching the light break the edge in morning shade. Newly loosened grains start at the sampled crest.

On the working tree after e4f2278 the scripted shell from (−222, 132) at 1.29 s, yaw 0, bend 1.6, width 3 and height 0.95, with the camera looking across at yaw 1.5 and pitch −0.54 from (−216.4, 127), submits 1,314 triangles per pass at q=1 and q=2. Both diagnostic desktop sessions compiled the terrain variant and showed the skirt rejoining the slope. The HUD tutorial and an ambient Clatter windup partially obscured the near lip. Recheck the uncut crossing on an ordinary save. All 17 wake, shell and lens simulations passed. A first profile lowered central support to 0.587 m below the 0.60 m minimum, which prompted shifting the useful crown back toward the runner.

## The rim and the shield

The two patches of shade share their orientation and extent with the real canopies on Kestrel. The first glint starts tracking and the second commits. The roof breaks the trace if the player gets underneath before the release. Vane crosses to the other side of the foot of the stockade in the pause. With a level-twelve fixture and ordinary controls injected at 30 simulation ticks per second, standing in the sun at (214, 68) took 183 HP. At (208, 68) the same two glints ran out harmlessly. Starting behind the shade at (208, 73), a swing onto the canopy immediately after the second glint beat the release. The Gilded Warden also passed the direction test. Use ward_guard with pose.side as the shield's local yaw in radians, or ward_lower on exposure. Vane uses deadeye_glint.

## Cantor brief

Apply §§8 and 9 to the conductor's silhouette and a readable floor at walking height. One hand lifts and the sand takes a breath before the first ring. In Four Hands retain a path between the glowing tracks. Light a single real pillar then carry the call to the active Echo. Let a lash change the shape on the floor without removing the path being used. In the closing movement each of the four hand poses must be countable without sound or colour, with a still, exposed seam in the empty beat. Use a static geometric read before dust, glow or camera shake. Keep contact, reserved path and the drawn band on one clock. No separate metronome over the path.

Root visual contract for the Cantor uses a 4.3 m body, 1.25 m radius. Beat strings include hymn_ring, choir_beam, crescendo and cantor_silence. Broken on this actor counts the four closing hands. Side selects the unattended hand for transfer. Opening governs the visible seam. Sample hand_l and hand_r near ±2.28, 3.2, −0.48 in local coordinates, baton near 1.36, 0.13, −1.76 and weak at the chest near 0, 2.55, −0.65, dropping to y=1.56 for the silence.

At 30 simulation ticks/s the L12 Duskfang fixture completed the three phases in 181.6 s on one life. Two baton sweeps cost 170 HP in total. Seven answers and four four-beat openings were needed, 49 hits reached the weak seam. Walking clear after the first third of the tell from point blank was too late. Starting the retreat on the hand raise or using the dash both worked. In the same environment the first hymn took 87 HP or zero on a jump. Crossing by Free arm reached 2.55 m above the floor. These are injected inputs without a lens, hit-stop or sound. The portrait and wide desktop browser comparison at q=1 and q=2 (402 × 874 and 1440 × 900, res=1, near 0.42 s into the first pass) showed that the red circle crossed the edge of a promised lane. A clipped wheel and moving light now stop at the same edge as the hit rule in both views and disappear instantly on interrupt. One indexed transparent draw in either view, ceiling 4,800 triangles. Pausing freezes the pattern with the simulation. The final four-arm rig and compact HUD still need a combined pass. Files in /tmp/combat-evidence/cantor[12].png and cantorclip[12].png.

The dungeon can persist checkpointPhase (1, 2, 3) just before each boss:phase. The audio cue cantor_silence supplies its real 5.6/4.2 seconds in scale. The Echo and boss share the same two attack reservations as the field. Boss hazards now credit the motor position on the current tick.

## The shoulder

Use the same broad bedded forms as the active sleeper, with a cold exposed mineral winding along a dark band, rounded wear at hand height, alternating short slabs and an irregular socket in the crown. Keep the wide-horizon fork and the slot of sky readable before the route is released. Four broken limbs still carry the weight by a staggered procession of two-link chains. The throat can swing across a whole room while the body above a rider rocks a few degrees. Use the current skeleton matrices for contact, silhouette, lashes and the diagonal from the first falling plate. Confirm the first contact on both sides before building up the material. Aim for one extra rock draw and one read-light per visible cluster for §§5, 8 and 9. Show contact and aim volumes on request without marking the normal path.

The first footing experiment used a shelf at x=±22, y=7, z=−29.5. Its left grip was hidden entirely behind the shin. Moving the grip to the front lip at x=±19 on the y=23 m rib made a clean launch from the sand at chest x=±19, y=42 possible on either side. At root (−25,−137), yaw π/2, both sides at 30 Hz and additional 60/120 Hz legs held a local height error below 0.05 m for 18 s with over 11 m of travel. Two ordinary charged horn bow shots from the released rib into the opposite core dealt 297 total. The simulation uses the real world and rig hulls, real motor, thrown cord, ledge mantle, landing and projectiles. The aim ray is injected from eye level, so this tests reach and timing separately from player framing. Under load 120 Hz denotes simulation step, never a device frame-rate claim.

Kneel forced two further corrections. The first transfer across the upper arm hit its physical hull. An open slot inside it leads through cleft, cheek, brow, shoulder, saddle and gap. On the outside, testing only the head let the elbow swing through Kite-Mother’s Roost. Reserving the full width cleared the second approach via elbow, band and shoulder. Both approaches on both sides survived a shrug in shelter and reached the summit socket. These tests restore the broken leg and first chest states, then force the second core break. They do not claim an unbroken victory. Active spire is fitted at (0,42,24), rotation.x 1.49 before building rock collision. All shelf coordinates are in src/boss/shoulder.ts. G.uzur.shoulder.beds exposes base, gripLocal, centre, landing, grip and active state. G.uzur.supportId, supportBone, supportNormal and onBoard expose current contact.

The first live view found that even a full upward look stopped at the sand. In q=1 portrait and q=2 wide desktop the camera tilted off the grip as the boom rose. Returning zero correction in the diagnostic camera brought the prompt back. Parent commit b02846a preserves the high angle. The actual q=2 cast with that camera, injected alt down at +0.55 and up at +0.68 from the moving approach, reached rib_r and the opposite core was visible at +3.1. A thick connector behind the player initially obscured the entire frame. The revised hanging strut runs up the near edge. Adding solid hulls to these supports also caught a blocked landing on both clefts. That shoulder now carries its weight on the outer edge too. All eight scripted passes still reach their destinations. Under a single open chest this adds one batch of 171 stone triangles and one quartz draw, plus one depth batch. /tmp/combat-evidence/rib2.png and rib1.png show the original ground views, rib-lens2.png the diagnostic and deck2.png the aboard view on b02846a. The isolated camera and pose probes are not a field playthrough.

Portrait rerun /tmp/combat-evidence/clear1.png shows the mineral grip and Loose rib prompt at pitch 1.10 under the same correction.

## Where the pilgrim crosses

The sweep must read looking down its length from ground level. Use the horizon's sequence of replies, the illumination of the throat, a steady line into the sand and a cutting edge that throws off short-lived embers. Match its colour and short broken chevrons to the earlier warnings, with a physical bank where the ground gives. Keep the whole drawing on the simulation clock. For §§8 and 9 use one transparent submission with a smooth falloff across the flare and the sunlit fringe. The core of the flash still needs to read at zero flash intensity.

At x −22 z −86 on the road, the first beam formed an obvious rectangle. The next pass showed cracks of daylight between the sections of light when they faced the camera individually. A shared vertical axis joined the travelling edge. Compare /tmp/combat-evidence/road2.png, ground2.png and finalroad2.png at q=2 1440 × 900, and roadwarn1.png vs groundwarn1.png at q=1 402 × 874 in desktop Chromium, res=1. These are placed probes at a restored passage of 55 seconds, 0.32 through the sweep and half a second before the sweep starts respectively. One indexed mesh for both the horizon and the strike, room for 2,048 quads with uploads clipped to the active count. The road submits under 800 quads and draws while there is a charge or a strike.

The 30 Hz simulation starts on the shelf, queues a call 2.3 s into the ten second reveal under an aim ray looking away, and checks that the four replies sound in order with no cut. Steering farther north kept the nearest foot 25.55 m from the wagon through the pass. The warning begins at 58.7 s and crosses the road at 62 s. On foot and stationary, a L15 character took 100 HP. Holding jump, taking a dash through the front, and standing in the centre of a transverse Singer cut each avoided it. The fourth answer uses the dive state as supplied by the mount controller. The fixture sets that state directly. All 237 tests in the branch passed, including keeping boss combat active through long attack lulls.

Positional cues emitted through fx:spawn include uzur_wake (10 s), uzur_slab, uzur_spire (1 through 4), uzur_step (1 through 4), uzur_core (1 through 6), uzur_charge (5 or 6), uzur_vent (duration), uzur_lift (duration), uzur_braced, uzur_roar, uzur_heart, uzur_fall and uzur_settle. The story:cue sleeper_settled follows the final ground solve. Optional passage in the save holds progress before the turn.

## Under the heel

Use §§5, 8 and 9 to give the back of a wrist a cooler, dimmer fracture and the rear shin a fan of narrow, freshly separated plates. Have the three leaves slide out with the settling foot. The glowing edge at boot height belongs to the same core as the buried shin. A charge from a Singer carrying the player can break it if the front of the body reaches the plate. The front knuckles plough sideward cuts instead, with a clean edge on which to slide. During a fall small fragments rise from the old footprint. The displaced rock shares a single depth and colour batch with the rear fans. Both use aTexOff and uLocalTex. The glow, heat and travelling ring share the sweep mesh.

Placing the camera behind the same foot on a live restore exposed a serious vertical error. Three seconds after loading, the soles could still hang over 20 m above the ground while the controller lowered the mountain from its old summit height. The first ground solve now takes the entire correction before beginning the walk. Compare /tmp/combat-evidence/heel2.png and strikeheel2.png at q=2 1440 × 900, from x−6 z−86 looking toward the left heel with a restored root at (−25,−137), yaw π/2, at 3.2 s. The second view shows the 228-triangle fan pair. At q=1 402 × 874 from x−4 z−64 looking north at 5.21 s in stones1.png, several chips and the hazard boundary read in frame. The high stone exits the top of the portrait during its rise. All are desktop Chromium res=1. The old incidental caravan under that heel in the probes is being addressed separately.

In the same stand test the levitation began at 4.37 s and a held position cost 81 HP against the first stone. Walking clear took none. A horn bow shot into the low seam earned a weak hit and the knuckle pushed a rideable bank. Pressure travels through the full capsule at a planted foot. A first long run logged five stuck recoveries. The rework uses direct contact with the offending hull as well as the old midpoint projection, and moving feet now consider the sweep of the *opposite* hand near the boundary. The six core identifiers, phase thresholds and 56,000 total HP are shared by the cast, controller and RPG. Broken joints shorten their lift and pull the back toward that side. Pressure, a launched strike and an exposed diagonal reward moving for the opening. The previous late-game rifle could bring the mountain to kneel in a single early chest vent. It now shares the equivalent of roughly one and a half to two late-game bow hits per clean core impact.

The route fixture starts on the Pilgrim Road at (−22,−86) facing away. It emits the wake and caller cues, holds fire until the first sweep and supplies look directions and logical control edges thereafter. It uses the actual world, body hulls, attack timing, travelling arrows, reloads, adds, water, grips, landing and Heart interaction. It does not run camera collision, touch hardware, the mission, another live wagon or actual mount input. No actor positioning after setup, core forcing, health edits, deaths, reloads or stuck rescues. Both L15 runs used Signalkeeper, Drover and Duskfang. At 30 simulation ticks/s on 53ae9ab terrain the Choirstring reached phase two at 221.60 s, used the right rib and reached Kneel at 326.33 s. With 330 HP left it placed the Heart at 355.43 s. The epic Tor-Killer took the left rib and reached Kneel at 216.57 s and the Heart at 253.17 s with 400 HP. The stronger loadout is quicker than the five-minute target. Both crossed the same six final grips and survived the collapse. The longest intervals between positive hits after engagement were 34.07 and 34.83 s respectively. These include traversal and getting clear of attacks.

## Fifth Voice

Use §§5, 8 and 9 for a real grip, an empty lip the hand can reach, slender bands of light within the existing cut quartz and a weighty spill of graded fragments. Keep control until the decision. Let the audience see the fifth mineral rise from the empty cut. Follow the palm in the moving chest basis until the first note has sounded. Cut from black to an unobstructed silhouette with both a tall and a wide composition. The exterior release travels out from the actual spire, fractures start on projecting rock faces and the landing carries the last dust outward. Reuse the fallen heel rock and signal draws. The old resumed Heart view at +0.90 in /tmp/combat-evidence/socket2.png has the hand and most of the socket out of frame. The restored fall in quarry1.png shows only the middle third of the body.

G.uzur.ritual exposes feet, palm and yaw in world space throughout phase 3. The base coordinates on the gap are (−1.03,35.03,29), facing local −Y. The palm rests at (−1.26,34.41,29.32), 0.62 m forward, 0.23 m right and 0.32 m above the top in local +Z. Pose timing runs on G.uzur.stateT while state is 'heart'. Target contact at +1.26, hold to +3.45. Fade to black from +3.5 to +4.1, cut to the exterior at +4.3. Rider and support transform update before the normal player rig. Each live frame computes the world points with the rotated chest matrix, including the heave.

The revised q=1 portrait and q=2 desktop views in /tmp/combat-evidence/strum1.png and strum2.png show a placed continuation 1.92 s and 2.21 s into the Heart shot. The actor and fifth cut are both in frame. These probes precede the rig kneel and use the standing actor. Desktop Chromium res=1 402 × 874 and 1440 × 900. The crown stone adds five bevels (88 triangles each) plus two inlay bands (240 triangles). Colour and shadow are in the existing bed batch. The threads and rising note share the signal mesh. Holding forward and jump in a simulation during the placement confirmed contact within .001 m, with a single tone on the palm at +1.26 s. All 45 tests in test/{uzur,uzur-route,save} passed, including both unbroken scripted routes. The separate audio fallback must yield to the new positional cue.

## Fall and footing

The old dormant2.png had an unsupported spire after the temporary slab retracted. Three new hulls meet the lip at bone-local (0,42,24) with their lower edges one plate deeper. They join the existing loose stone batch in 228 additional triangles, lit and shadowed. All 31 mountain checks passed with that change. The chest continues to lower through the second half of the fall instead of lifting as the hands slide out. The final terrain offset at the pelvis is −6.4 m.

A mirrored rehearsal at (+25,−137), yaw −π/2 exposed a hand at z −290.3. The opposite reach and an inward folding brace now compete for room. Choice and framing use the support vertices of the actual hulls. Max absolute coordinates in the two rehearsals were 198.6 and 192.7 m for sampled body positions, 204.1 and 201.8 m for the 42 fragments, over 215 frames at 30 steps/s. Fragments release from those vertices, with gravity, spin, landing drag, dust and settling back into the sand. The clock runs from the beginning of the fall, with seven breaks from +0.31 to +3.37. The projected envelope of the body used up to 92.85% and 85.36% of the available distance from frame centre under the test's ideal shot transform. Both tests start from an injected collapse. These are two field positions, outside the full order matrix.

The restored opposite side at q=1 402 × 874 in coda-opp1.png had Farseer directly in front of one arm. Comparing a whole section of the foreground instead of its centre line chose a view down the slot in wide1.png. The other side at q=2 1440 × 900 in deep2.png shows the peak, the inward brace and the Marrow Spire after the second settling pulse. Desktop Chromium res=1. Files in /tmp/combat-evidence. All 55 route, save, ending and Erg checks passed before that last composition change, then both angular tests again.

## The travelling lip

After Clatter's shell physically dives beneath the launch, the v2 play/clatter probe at frame 156 shows a dark patch of sand behind the point of contact. At 137 the player has committed to the jump while nearly the entire animal is invisible. Keep the harmless rideable bank where it was. For §§5, 8 and 9 give the actual line of contact a thin, curling sheet that rolls forward, self-shadows below the overhang and breaks up in wind. The rounded back should slump into the bank and open into irregular fans at the sides. A separate field of fine sand follows the velocity of the leading sheet at release. Keep that field deterministic at 30, 60 and 120 Hz without consuming any gameplay draws of random numbers. Use current atmosphere, shadowing and fog. Reuse the indexed strip's one opaque draw and add at most a single point submission, with neither an animation atlas nor a texture fetch per particle from JS.

play/clatter in /tmp/combat-evidence/lip2/play ran 21 frames on each of 1440 × 900 q3 DPR1 and two emulated q2 DPR2 touch layouts at 402 × 874 and 874 × 402. Zero script errors. Frame 137 shows the raised blade at the descending slope, 156 shows the sand rolling under the jump, 175 shows Clatter out and the lip gone. All three hooked on frame 188, released 200, finished frame 572 on 2297 enemy HP. A UI issue remains in landscape at 156 where the warning covers part of the jumping actor. Sent to the HUD owner.

Each moving shell or fin adds 1,792 colour triangles plus their shadows to the existing opaque submission. One shared point draw adds up to 1,920 grains per desktop blade or 1,190 per phone blade, no point shadows. Points sample height from the bilinear terrain under the release position. At frame 156 the entire scene including post cost 68/254488 draws/triangles on desktop, 65/226996 in portrait, 70/271698 in landscape. The count excludes points. Typecheck and 52 tests in wake, clatter, clatter-lens and hunts passed. A half-second curved advance matched 24 sampled 3D grain positions across all three rates. The centre lip was within .20 m of the advancing line, within .01 m of the lateral bend and within .18 m of the nominal height. No extra caster persists after the bank goes away.

## Mountain survey

The moving shoulder proof needs an inspection view that can travel with the same camera. Show the physical crowns of all active strata, the bracing area, hand-to-grip visibility, an estimated pull arc, blocked standing spaces and the weak zones the projectile solver uses. Keep this in the development build, accessible during the actual fight. Use thin wire outlines with a faint second pass for hidden edges. No changes to the shipped image, encounter timing, rig or HUD.

In development use ?survey=tor, or call const view = G.uzur.survey() in a live scene and G.uzur.survey(false) afterwards. view.clear lists grip IDs in reach and sight before checking gear, aim or cooldown. view.blocked lists obstructed landing IDs. view.visible lists active zones with a clear straight ray from hand height to the near side of the sphere. The arc is a no-steering preview of the current pull direction every metre, without future motion, collision response or mantle. Two unshadowed line draws use the same buffer. The faint pass shows the portion behind solid rock.

- Cyan outlines the upper face, white marks the present support. Violet on a ledge outlines its brace. Vertical wire cylinders are capsule-width exit checks, red when blocked.
- Green marks clear grips and planted feet. Blue means beyond reach or lifted. A green line runs from the hand to the grip and a gold arc from the feet to the landing.
- Gold spheres show open targets, violet closed and red obstructed. A small red sphere marks the obstruction on the aiming ray.

Development Chromium res=1 at 1440 × 900 q2 and 402 × 874 q1 in survey2.png and survey1.png in /tmp/combat-evidence. The elbow marker is clear at the upper end of the preview. The current uphill boom places the hero very close at left. Headless Survey test saw the left rib as reachable before the cast, the opposite core as visible before and after, and no extra scene nodes after disabling the overlay. Typecheck passed.

## When the shoulder drops

The first recovery pass died on each of the seventeen upper surfaces and resumed on open ground 123–125 m from the root every time. Those are independent forced deaths after Teleport to the live centre. They preserve six broken cores and the kneeling phase. A jump from a moving rib inherited the measured horizontal support velocity once, and a subsequent teleport cleared velocity, support and transfer.

Three transfers failed. From the gap, the right-to-left saddle cast drove into the near lip of the floor. Leaving a moving bed downhill now starts by pushing off. Both cast tests made it from one saddle to the gap and down the far side. A cast during the shrug escaped damage but missed the destination on both sides. The bed fell away faster than the player during the short release pop. In a fast folding pose, the rope now stays tense for the last 0.21 seconds of the climb, bringing the feet onto the bed in its own coordinates. The player can still jump free. Tested starting casts on both bands at +1.13 into the shrug, airborne at +1.60, then confirmed support after landing. Typecheck and 40 mountain and full route tests passed.

## All core orders

The Envelope test samples 24 leg orders with two first chest sides at 0.1 s per pose. A broad pass bounds each bone's transformed rock box. A possible new extreme triggers a dense pass over all its attached rock vertices, including the summit. The test includes all active shoulder hulls, core and secondary zones, rider and loose plate radii. It drives the real boss with forceDamage at exposed moments and an externally placed, protected player. The separate route tests cover playing the fight.

56,820 samples, 17 move/state names, all 15 nonempty limb subsets preserved. The maximum of |x|, |y|, |z| was 240.513 m on handR at +2.20 s of a slam. Highest observed maxima in metres for beds, active hit spheres, rider and released debris were 212.81, 219.93, 189.10 and 213.50 respectively. The four secondary targets were active in 4,492, 9,871, 11,429 and 12,294 samples. This rehearsal uses the west and mirrored east starts. It is separate from wake, approach and roaming checks.

## Stone underfoot

The original steep2/proof/rib-p-stand.jpg obscures the rider and the entire leading edge after the hook. A normal arrival saturates the effect at 1 m/s. The motor is already measuring metres per second and distinguishes rock. For §§5 and 9 use fine fragments at shoe height on the hard surface, leaving both the landing stance and the next sightline clear. Preserve the stronger sand response on soft surfaces, graded by the motor's hard landing speed. Verify proof/rib in portrait at land and stand frames.

/tmp/combat-evidence/shingle/proof replays at 402 × 874 portrait DPR2 q2 and 1440 × 900 desktop DPR1 q3 with the c3fbc8d pitch changes show the feet and forward edge at both land and stand for rib and elbow. All four takes had zero script errors. The face still meets the portrait caption on this branch, pending the separate UI change. The stone response uses 2–9 grains in the existing lit batch. Maximum upward speed 2.46 m/s with 15 m/s² gravity keeps rise at most .202 m. The strongest sand puff swells to 1.52 m across. Typecheck passed. A gameplay test now checks for surface 'rock' on the actual arrival event and the held pose. Added 30 s to the new simulated transfers to match the existing physical climb tests on contested CPUs.

## The summit comes away

Surveying the intact shell in the 30 Hz Pilgrim fixture revealed a slab reaching 315.178 m at +5.37 s in the ten-second reveal. It was rotating about the mountain origin over a hundred metres below its centre. For §§5, 8 and 9 pivot each fracture on itself. Give it a bounded outward throw according to its actual clearance from the edge, then let the slab pitch and drop away under gravity. Keep the player free to look. Keep the shell still in the world while the body underneath rises and turns. Check projected slab vertices every frame alongside individual fragment displacement and the active pose.

At the same +3.33 s camera mark, before the depth pass /tmp/combat-evidence/split2.png shows two thin triangular prongs just left of the summit. Close each piece under its surveyed skin. Extract the exterior edges, cut back a weathered lip, form a fresh broken face, then cap the underside. Follow the local grain of the original survey in the same stone batch. Keep the backing beyond the draw range while the summit is whole. Compare the same shot and oblique cuts on the fixed clock, including the shoulder just as the body comes through.

## Cut, vault, brace

The original sweep fans out to the whole damage radius. It may face away from the blade, and reads alike on a pair of knives and a maul. For §§5, 8 and 9 read each held tip after the actor and gear have settled. Show the last fraction of a second of real motion, taper the trace into the tip and lose it on a stance change. Each knife needs its own trace, the maul needs weight at the head and the spear needs its line. A stopped weapon, sheathed kit, closed menu and invisible avatar should leave no trail across a cut.

The same promise covers the motor. A point planted against a charge stays put. Time the spear and maul impact to actual support and preserve momentum from a slide. Verify all four melee classes at 30/60/120 Hz, including failed uses, and compare a skill with the basic light chain in combat.

## Red Gate and Undercroft, shared poses

The blue line to an idle hand, a chest at head height and a rod through the floor all contradict the tell. For §§5 and 9 put the pose in simulation. Use one movement for the rendered wrist, the live cast and the motes on a fourth intake. Show both the early shoulder drop at the wide turn and the scrape of a heel trick on the ground. Check the empty floor, a walking exit, a late crossing and the absence of a fifth hit. The skin and costume have a separate art pass.

`src/combat/duelPose.ts` uses right-handed local metres, +X right, -Z forward and +Y up. Parent transforms are translation actor.root.position and rotation about Y by actor.yaw. This is the floor under the feet or, while mounted, Camel.saddlePoint. Solve on the raw CreaturePose once, outside any model scaling. p.beat is the move, p.gesture is windup / active / recover, p.progress normalized through that phase, p.side local left (-1) or right (+1). The absence of a gesture is a rest. The public solve(p) handles phase boundaries even when the previous clip has just reached 1.

- RuskPose. The saddle origin stays fixed. The torso leans around Z and bows around X (radians). Shoulders stand at ±.286, 1.77 m or .73 m above tack. Grip to tip is 2.65 m. The weak point follows the turn of the head. Rusk.bs.tip and weak.center are world points.
- CantorPose. Wrist indices 0,1 above, 2,3 below in left/right order, shoulders ±.64, 3.10/2.18 minus sink. The baton extends 2.1 m from wrist 3 to tip. On the beam, anchor is 0 or 1, otherwise -1. The chest is at 2.55 m, descending to 1.56 through the last intake. score.wrist, arm, baton and chest are world points.

Focused physics tests on a flat court and empty chamber, without art, passed. All six phrases at 121 samples per phase keep the hands within 1.961 m of the shoulder. The planted baton is .050 m above the floor. At a real turn, the lance tip was 1.342 m high. An interrupted Echo followed by a free-arm cast tracked 1.204 m of wrist movement within 1e-5 m of the actor matrix, with one latch and no damage. No skinned result is claimed by this test. Typecheck passed.

## The summit comes away, verification

Fixed 1440 × 900 q3, frames 200 and 244, road, low and north. The old vertical extrusion left an edge-on sliver in /tmp/combat-evidence/rift5/proof/slabs-side-d-244.jpg. Stepped independent blocks in rift6 left small unsupported stones when the light came through. Connecting both profiles in the order they were generated produced alternating teeth in rift9. Linking vertices to the previous bed on the **same side** of the fracture gave the two tapering edges in /tmp/combat-evidence/rift10/proof/slabs-side-d-244.jpg and slabs-d-200.jpg. From below (slabs-low-d-244.jpg) the escarpment has an overhang and casts relief on the fresh face. All three takes completed without script errors.

The original 8,390 triangles of the summit remain the complete draw until release. The fresh faces increase that to 31,656 during the reveal, one draw in each of the stone and sun passes. FX follows three actual crest points per slab and emits scree once per crossing. Rehearsing the 62-second approach at 30 Hz produced 733 shales and 21 visible ground crossings. Over 1,860 poses the largest absolute axis on the breaking shell was 247.607 m, the largest lateral step was 1.417 m and all 24 slabs disappeared at least 6.139 m below the terrain. Typecheck passed.

## At the edge of the Red Gate

The stone toes of both cliffs extend under the old stage positions. Rays from the middle of the road hit the south face 3 m from centre, before reaching the hand. A shelf inside a cliff can make a plausible landing in a simulation while its actor is buried from view. Move to the west and east ends of the opening and require a clear sightline across both platforms, three lateral positions at three heights apiece. The test casts to a real platform, lands, waits for the next turn, launches from that roof and catches the shoulder before it reaches the point of departure. The lash, cord and range check follow the same right shoulder, including the fall from the tack. Twelve scuffs on the outside of the second turn lead the path before the rider commits.

At 30 / 60 / 120 Hz the west catch took place with 6.51 / 6.27 / 5.94 m in front of the camel, each with no damage taken. The forward catch gives 2.72 s on the sand. A normal catch after either pass gives 1.8 s. A real catch now writes Story, including a save round trip. Exposure near the edge of the field is based on the player's position. At 22 m warn which way to turn, outside 27 m require 4.4 s out of the yard to leave. The captain backs in when his own recovery takes him wide. Earlier, his own motion past 22 m reset his health. Re-entry after 3.72 s preserved the duel at all three rates. The five on-foot checks at each rate compare three crossings with a late stand and an early dodge. A leap clears the low thrust, a slide ducks the feint's return, stepping across the locked lane beats the long lunge. A successful read buys .76 s and a stronger counter.

The real-collision hunts suite passed 38 cases. The equipped, level-ten logical-input saddle route ended at 81.57 s, the mounted archery route at 139.03 s, both on the first life. These checks do not measure discoverability or turn speed on a real device. The touch pilot's report also showed inactive riders crowding the first approach. The targeting filter now keeps a retreating caravan escort out of the assisted cast, lock and flick during the duel. Free shots and sweeping attacks can still hit bodies in the line.

## The missing beat under the wrist

The baton and the crest are two different tests. First a foot has to clear the advancing, unspent front while actually airborne. Then the first landing must be within 2.4 m of the planted tip on the floor. A landing elsewhere keeps the ordinary opening. With the arm, the check uses the point of departure as its axis. The latch must become a live swing that carries the feet behind the body. Each answer buys .88 seconds of recovery. At 30 / 60 / 120 Hz the marked landing ended within 2.21 m of the tip with no damage. A far jump cleared the ring without the bonus. The late jump took 87. The transfer crossed the axis, took zero, and an ordinary 100 point cut dealt 128.

The beam now winds onto the first bearing along a smooth turn. The largest change at 30 Hz was .0163 radians over the live beam exercise. Each of the four strikes carries a .6 m step over .27 seconds. When the last voice sounds the note and strand originate at a live wrist on the current animation frame. The last intake draws grain into the chest in the same transparent floor batch, up to 72 more triangles. A weak point follows the centre of the lowered chest during the silence. All four wrist events and the opening matched posed world coordinates at three rates. The real chamber script with level 12 Duskfang won in 170.7 seconds and 45 weak hits on foot. The separate physics suite included an interrupted Echo and a walking route through the whole cycle. These are controlled logical-input runs with ability timing informed by the test.

## Fixed lens fixtures

- play/gate. Stage on the road at 176.9, −1.1. The actual chase camera caught Ledge at frame 7, took the roof at 56 and selected Unseat at 519. The real gate catch and saved objective are true at 573, with full health. Desktop q3, no script errors, /tmp/combat-evidence/cross1/play/gate-d-530.jpg. The first mobile review and the captain's art pass are still pending.
- play/choir. Trigger the live first movement in a chamber memory. At 202 the note and ring start. The actor clears it, lands, and earns the opportunity at frame 330. Desktop q3, no script errors, /tmp/combat-evidence/sing1/play/choir-d-309.jpg. At 336 the older skin misses the live planted contact. The visual owner is replacing that skin against the shared anchors. play/echo and play/silence use the same setup at later phase checkpoints.
- proof/blade. Fixed right-side view for the first stroke of each of the four kits. The first pass in /tmp/combat-evidence/edge1/proof/blade-d-maul-30.jpg reveals the head passing through the sand. The pose owner has that image and the two grips to check. One transparent batch adds at most 128 triangles in the captured sequence. The original loose fan is still drawn until the socket trail pass lands separately.
- play/echo exposed a difference between aiming by hand and hard lock. The live camera centred the sternum and Crack won over the outstretched hand. That first take ended on 307 HP. Keep the obstruction, reach and hand checks and, only when the locked owner is already the selected target, prefer its live joint. Replay from the original position under desktop q3, portrait and landscape q2 showed the same cue at 202, cast at 310 and transfer at 349, with 415 HP still at 558. No script errors. See /tmp/combat-evidence/{sing3,echoP,echoL}/play/echo-*.json. The new test centres aim on the sternum at 30, 60 and 120 Hz. All 40 duel tests and typecheck passed. These three scripts use injected controls and the older Cantor model.

## Edges in motion

proof/blade, desktop q3. /tmp/combat-evidence/edge3/proof/blade-d-{scimitar-11,spear-11,daggers-6,maul-30}.jpg. A short centripetal curve follows measured pairs of the animated hand and tip. It runs after gear update and never between actions, teleports or menus. The scimitar has a fine cutting edge with a second softer trace. Each knife keeps its own curve. A thrust carries only a narrow reflection across the point. The heaviest cut tapers over the last 2.95 m of travel. The first linear interpolation left an angular notch in the fast moving overhead arc at 30 and a triangle floating above the spear at 11. Both have cleared. The maul still sinks into the ground and the paired knives overlap in the current pose. The separate pose pass has those frames.

The sweep previously reached to the whole damage radius. Sampling replaces it with at most one transparent submission for both edges combined, with depth test and no shadow. In these 17 captures, 0–240 triangles, no script errors. Nine tests and typecheck passed. Each thrust peaked at the exact transformed tip at 30/60/120 Hz with .045 m feather either side. There is no draw during a pause, at rest or over the 10 m teleport. The minimum flash setting retains 42 percent of the trail's maximum alpha. Reduced motion shortens persistence to 61 percent.

## The outside shoulder

In play/gate at frame 464 the line advances in four rectangular pieces. There is a gap at each bend and a bright box end in the middle of the road. The same turn on the flat yard drifted .975 m off the marked centre at 120 Hz. For §§5, 8 and 9 use the yard's red and ochre banners as the shape language, two long scorched edges and a split ribbon advancing across the width with the rider. Show the turn once, leaving the actual ground and pennants visible inside. The centre of the image must survive without bloom, with flash set to zero. Check the actual turn and forward point against the drape. Reject damage beyond the marked lane even if the camel drifts.

The centre and edges now sample the same curve. A hit requires the moving forward point and the committed lane. Increasing the lead as the camel gathers speed held the body within .156 m of the centre and the forward point within .192 m on the test yard. Runs at 30 / 60 / 120 Hz each included the straight, either shoulder and then another straight. All 46 pose tests, 11 real-terrain Red Gate tests and typecheck passed. At desktop frame 464 the full scene went from 98/351869 draws/triangles to 95/345725. The one warning replaces four without a new submission.

See /tmp/combat-evidence/{cross2,crossP,crossL}/play/gate-*-464.jpg at q3 desktop and q2 portrait and landscape. The extra crossLow/play/gate-d-464.jpg was captured with the same sequence via a temporary lens using q=0 and setting G.render.post.bloomEnabled=false and G.ui.settings.flash=0. The report records those two values. All four sequences reached the roof at 56, earned Gate and the Story flag with 365 health, no script errors. The landscape frame sees the first charge from the start. It loses the extra .55 s offscreen warning so Unseat becomes available at 486 instead of 519. The fixture retains the date-seeded RPG hit roll. The player's direction off the roof depends on the actual camera and the boss's health after subsequent cuts varies between takes.

### Leg checkpoint and retry

The earned Chapter X keyboard run restored the broken front leg and the scout crossed to a real ledge at (53.2, −67.4). The footing passed open-ground checks. A dodge off the same ledge cost 270 HP. The portrait pilot died at (−203.339045, −68.814011) with the mountain at (−127.084895, −89.680307) and Rose at a blocked edge at (−229.857477, −160.833382).

Check the terrain and escape path up to 13 m around a placement, reserve 28 m from the boundary, prefer a tested Singer broadside and leave time to catch the pass after a death. A courier returning to Lastwater on foot can disengage. Re-entry keeps broken cores. In the physical west-edge case, Rise now lands on sand at (−158.80, 31.23), with the pass centered on the courier. A real dash clears to (−150.48, 33.15) after one second with full HP. Four scout starts and their corresponding Rise checks retained a callable pass. Thirteen focused headless tests passed, including the stationary archer still dying in the field. This result uses the real navigation field, Rapier and motor. Riding and hitting a moving leg after the retry remain separate keyboard checks.

### Catch before the first falling stone

A real scout retry at (74.6, −18.1) still gave the first catch too late. From the Lastwater bed the walk to the scout gives the wild Singer about 7.6 seconds to leave its regular track. The headless replay first gave the prompt 21.63 s after the summon, by which time the courier had taken 172 damage. The Singer can now start its surveyed pass while far out of view. The fight holds the first targeted rockfall until +10.5 s if a pass was called next to the courier. Ground hits, adds and the sweep keep their own timing.

With this change and the Singer changes the headless prompt appeared at +4.47 s with zero damage. After waiting a third of a second, Lash caught and Jump climbed. Fourteen focused world tests and typecheck passed. On a desktop replay from an earned one-leg save at 1280×800 the scout delivered at game time 7.80, Mouse2 had caught by 12.45, Space started the climb at 12.81 and the courier rode by 14.00. HP stayed 535 through the first turn. This used live keyboard and mouse inputs and a pilot informed by body positions. The view immediately after following the scout faced a sandstone tower.

### Compose the scout arrival

The first tested camera pointed straight into the near tower. A retry now prefers three clear world rays toward the living body over a narrow sliver through stone. The motor faces Uzur. The camera looks high enough to see its joints, with a small lateral turn toward the Singer’s projected pass. Rank the valid launch sites by how closely the first hookable segments and the distant body share the frame. Once all four legs are gone prefer an approach from the face. The same open sand, drop, rim and threat checks have priority. One snap on landing leaves the controls live.

The original return at (74.59, −18.08) gave way to (−83.4, −149.2) at 1280×800 and (−82.5, −150.0) at 402×874. Both used actual keyboard and mouse from the one-leg checkpoint through Continue and Rahe's line. Neither replay moved the look control after arrival until the first lash. The head entered from the right and crossed the centre. Both reached the saddle at 535 HP and damaged the front-right joint within three seconds of mounting. Fourteen physical tests and typecheck passed. The portrait-size run exercised narrow framing, not touch input. Other placements can still require a camera turn where no one patch provides both lines of sight. The safe launch wins there.

### Keep the body where it fell

At game time 58.08 the earned one-leg retry had broken all four. Three ridden impacts and the equipped Banner Longbow took the remaining legs. Continue persisted all four at (16.321177, −131.692923), bearing 2.042112. A body in this state resumed its ordinary knuckle walk before the scout returned, moving its own checkpoint. Leave it on the forearms after the fourth leg and on its knees after the second chest. Let it return to the waiting posture if the courier leaves on foot. For old saves with no valid terrain transform use the surveyed low basin at (−25, −137) for a fallen body, retaining the awakening ledge for intact legs.

Eighteen selected cases on the integrated world passed. These include holding the saved site while the courier waits in Lastwater, re-approach and disengage with 4–6 cores broken, the backward-compatible fallback, a rib and a lower climb. Typecheck passed.

### Last wrist above the east plateau

One portrait run left the front left crystal against a shelf for over a minute. Recreated the reported hips at (16.730762, −128.599266), observed the forward turn and sampled ten firing origins. Eight positions near the arm lost sight when it planted. A bow from (111, −77) could hit eleven times in 26 seconds. Still a poor melee or riding opportunity.

Keep an ordinary blocked stride as an opening. With only the wrist left, a blocked approach and steep or raised footing together prompt a broader turn into open sand. Search the full circle, checking elbow space and both contacts, then complete the turn without tracking the same obstruction. The measured maximum turn rate was .157 rad/s. The wrist reached a sustained low contact at 23.90 seconds. Six focused cases and two whole-fight simulations passed. The latter ended at 341.07 s with 4 HP (Choirstring) and 253.17 s with 400 HP (Tor-Killer), both with no rescues. The bow result was close and worth watching after terrain changes.

### Aimed grip during a broadside

On the real keyboard return to the chest, a third ram broke the left core. After the rider jumped off, a precisely aimed Loose rib press caught a moving Singer behind instead. A second approach eventually reached the rib and the diagonal finished the last crystal. The saved six-core state was verified.

A selected grip owns its press through release and flight. Look away to reacquire the passing Singer. The regression uses a live local broadside at (−45.30, −77.69), first observing a Hook the Singer prompt, turning to the moving lip, holding Lash for three ticks, then releasing. The uncorrected replay mounted the Singer. The new replay landed on rib_l. Fourteen focused cases, the entire 18-case Singer landing file and typecheck passed.

### From the eastern elbow to the Heart

The first six-core Continue reached the outer lip while the mountain knelt at (16.759464, −131.916284), bearing 3.0137. Its elbow stood about 36 m above the sand. Both clear projected grips failed the ordinary 34 m check. Only the two ground launches (rib and elbow) now use the full visible 47 m cord length, still subject to a 27 m horizontal limit and real occlusion. Survey uses the same allowance.

A real keyboard return from the earned save landed at x−115.4 z−154.3. The first throw near the opening roar fell and cost 113 HP. On the second attempt the player rose from the sand to the right elbow, landed on the dark band at 32.26, the shoulder at 34.91, the saddle at 36.26 and the gap at 37.98 through the shrug. The interact reached Heart at 41.08 and victory began at 52.34. Saved state retained all six cores and 0.90 seconds into the quiet. No debug state edits, route-informed controller with exact target data. Both isolated elbow checks passed in the physical world, as did the coincident Singer case and typecheck.

### Keep tension during the opening roar

The eastern elbow rose by about 20 m after takeoff. A fixed 2.2 s cut-off dropped the rider three metres short despite a clear pull. A moving shoulder now earns only the time needed to cover its actual additional rise at the usual pull speed, capped at 0.85 s. Intervention for a genuine obstruction is unchanged. The early throw failed at 30 and 60 Hz before this change, then landed at 30, 60 and 120 Hz. Eight focused cases and typecheck passed.

Replayed the same earned keyboard checkpoint. First catch landed on the right elbow during the roar at 22.83 s, then band at 24.90, shoulder at 27.68, saddle at 29.15, gap at 30.46. KeyF set the Heart at 31.73, victory at 42.96. HP stayed at 535 through that climb. Inspected the saved quiet beat after the body settled. The pilot used exact projected positions and real inputs. These are separate campaign checkpoint replays with a controller that knows the route.

### Scout departure under a resting fist

Replayed the touch save after its first kneeling turn and Kettle rest at yaw −3.039742. Its right hand really does reach the road, at (−18.93, 7.10, 30.43), 23.43 m horizontally from the scout. That prevented departure even after the mountain had stopped. The fist now blocks arrivals as before, and all checks still run for live attacks. A fully downed body waiting for re-entry cannot bar the outgoing scout. The exact six-break approach failed before the change. Both it and the walking Lastwater case passed afterward.

### Echo and Stormwing, art brief

Apply §§8 and 9. Keep the live pulse on the same floor as the Echo in the stair chamber. The bright edge of the sound should travel outward, roll over at the turn, then lead on the inside as the ring draws in. Shape it like the string of an instrument with light falling away at the trailing edge and a visible ledge under the player's jump. The narrow burn left by the Stormwing should follow the sand, with forked strands confined between a pair of charred edges. Both attacks must stay legible without bloom or flash. Fill one reusable strip batch straight from the live reservations. Count jumps and failed landings against the same width.

### Rope on the rising elbow

Apply §§8 and 9 to contact. Keep the drawn tip on the active grip after the boss moves, until that rope actually lets go. The motion and the player landing point are independent of this change. A 60 Hz replay of the eastern roar measured 0.416 m of one-frame lag at peak lift. After linking the tip to the grip for the duration of the latch, each recorded sample including landing measured 0.000 m to three decimals. The grip stays on the outside edge at (−53.02, 47.17, −61.76) with the player's feet at (−51.05, 46.80, −61.42). Release then retracts into the hand over .20 s. The six lash tests include a lift whose prompt retires before release.

### Discord and Stormwing, proof

The Echo used the desert above the room to test a jump. It now captures the floor at commitment. The warning lights the whole reachable edge at 8.2 m and a broken circle at the 2.25 m turnaround for Discord. The live note uses the contact radius, with the crest at its leading edge. The delayed charge behind a kite grows only to the travelled distance. An interrupt truncates it. Both use a .6 m hop threshold measured against the room floor or the actual slope.

- In play/discord the stair trial begins at (63.8, −54, 136.9). At frames 94, 128, 140, 152, 164, 188 the tell closes, the player jumps away and the lip moves from outside to inside and back. Inspected desktop and portrait in /tmp/combat-evidence/discord4/play. All samples stayed at 415 HP. The caption change belongs to the separate audio pass.
- In play/static the first crossing left the ground .44 s into the run and took 46 damage. At .286 s it crossed the live strip intact. A second visual pass replaced the broad white fill with two narrower rising sparks along the slope.
- Low graphics still enables bloom by default. Repeated on this V2 worktree with explicit q=0 and plainSignal=1 in the staged page to turn flash and bloom off. Inspected the actual flags, single composite pass and frames 94/140/152 in /tmp/combat-evidence/plain/play and 164 in /tmp/combat-evidence/plainStatic/play. Both ended at 415. These are scripted input exercises on staged starts. There is one shared draw for active fronts, 2,688 triangles each, no new light, no texture. No idle draw.
