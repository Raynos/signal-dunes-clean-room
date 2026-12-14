# The two hearts of Uzur-Tor

[On the ribs](across.jpg) · [The last two seconds](vent.jpg) · [On the sand](rain.jpg)

![Two openings on the ribs, seen in the draw, as the light drains and as the next beam charges](vent.jpg)

The falling dust is a clock. Cold light runs back from the tips to the split at the centre during the last two seconds of the vent. The blue remains a valid shot. When the quartz turns amber, the next sweep draws from it. Listen for the side it comes from. The light and sound follow the surviving crystal even when the sweep reverses.

## On the ribs

The [assisted run from the wreck](../r32/README.md) produced 63 recorded attempts at the far right core from the left rib. The first 21 still showed full health before release. The driver was adding the full rise for gravity even when touch was already compensating. It now supplies only the remaining pitch. The other fault belonged to the plate. In a 30 Hz reproduction on the western approach, all eight high draws struck the lip of the far plate 8–11 m from the target. The opposite shot landed seven times before the vent closed. Centring the left shot without extra lift still clipped stone once in eight.

[The comparison](across.jpg) has the original plates on top and the new ones below. Read the left rib first and the right rib second. Each pair shows a high draw with a reticle and then a centred shot without the overlay. Turning the plates away from the sternum cut a real opening in both mesh and hull. The quartz follows the turn. Exposure, damage and target radius are unchanged.

| Portrait view at centre | Visible area before | After | Clear at the raised reticle before | After |
| --- | ---: | ---: | ---: | ---: |
| From left | 42,991 | 57,332 | 0% | 100% |
| From right | 52,532 | 53,296 | 100% | 100% |

The area is in square CSS pixels at 402 × 874. Two offscreen passes keep the vertex shaders that pose the crystal and the batched stone. The first measures the mineral alone, the second with the body in front. The reticle sample is the central 10 × 10 CSS pixels, aimed 1.1 m above the core at full draw. These measurements exclude arms, weapon, effects and HUD. The left plate alone exposed 89% of the old silhouette. Turning the mineral too gave it a larger silhouette, of which 83% remained visible. This produced the greatest visible area from both sides.

The six new runs in `test/uzur.test.ts` fire seven times each at 30, 60 and 120 Hz. Alternate between the raised and centred draws. All 42 hit the far side as weak hits. The charge tests follow two consecutive sweeps in each surviving configuration, including the first reopening frame. The recovery from the sweep leads into the vent without a false closing cue.

## On the sand

[The first photo](rain.jpg) catches a boulder passing through the eye. The other three at the top show the revised rise, hang and hit. The lower row follows a sidestep. The six pieces now rise in staggered arcs around the old footprint, then accelerate down. The 5 m circle and 1.6 s delay at the centre are unchanged. A single sound and caption mark the lift.

| Guided view | Frames of falling rock across the centre | Nearest stone centre | Health left |
| --- | ---: | ---: | ---: |
| Original, hold still in portrait | 5 of 110 | 0.09 m | 385 |
| Hold still, portrait | 0 of 110 | 3.37 m | 385 |
| Hold still, landscape | 0 of 110 | 3.37 m | 385 |
| Hold still, desktop | 0 of 110 | 3.37 m | 385 |
| Move right, portrait | 4 of 109 | 2.18 m | 470 |
| Move right, landscape | 4 of 110 | 2.18 m | 470 |
| Move right, desktop | 3 of 110 | 2.18 m | 470 |

A moving player sees the outside of a stone pass the bow. The shortest measured ray to that face was 2.83 m. The stationary player is hit for 85, the one who moves right with Dash 14 frames after the cue is clear. Both arrows hit in every take, one per core. The probe casts through the actual stone triangles while aiming during the warning. Its frame count varies with hit stop.

Run `node tools/look/lenses.mjs --views p,l,d --pair --profile proof/heart-left proof/heart-right proof/heart-floor proof/heart-escape` with the game on port 5462. These are directed browser checks with staged starting position, gear and aim. The casts, draw, arrows, camera, stones and damage run in the game. Check the warning with a new player on a phone, both with sound and with captions alone.
