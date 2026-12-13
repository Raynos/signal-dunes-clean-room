# The courier at the eye

## Read receipts

| Bible | API | Starting values |
|---|---|---|
| §§7.1–7.3 · One body and weighted fingers | Indexed arm faces from the courier’s existing skinned geometry and the existing forearm, wrist and finger bones | Four weights per vertex. Reuse the tailored hero sleeves with 18 sides, 14 around the hand and individual fingers. Keep the original cloth folds, hide edging and brass against the same hand. |
| §§7.9–7.12 · Light and bounded skin | Shared courier material, current weather and shader uniforms, view-space bones | One arm mesh with a cached face index, the existing garment attributes and no additional shadow pass. Retain the current view lens and material shading. |
| §§8.2–8.4 · Contact and recovery | Existing two-link wrist reach and the same finger pose already sampled on the world rig | Measure the real wrist distance per hold. Begin near the same shoulder height as the courier’s neck. Read the true draw, release and lash actions. Use the actual motion strips when judging settle. |
| §9.5c · The first-person layer | Existing world sun, sky and underground light through the courier material | The camera and the held-item placement stay on their existing paths. Frame the textured palm, a continuous sleeve and the visible contact at both phone shapes. |
| §11.2, §11.9 · Registered comparison | Ordinary Continue, Swap, aim, hold and release through the production inputs | Compare a fixed earned route in portrait, landscape and desktop, with frame dimensions, gear, tier, projected hands and the correct action state recorded. |

Read [the procedural character notes](../reference/procedural-authoring.md#2-organic-models-and-characters), [the motion ladder](../reference/max-ladders.md#13-characters-in-motion), [the camera ladder](../reference/max-ladders.md#17-camera-and-lens) and the first-person scale change in the [V2 travel references](../V2-RESEARCH.md#4-ten-visual-references-ten-things-to-prove).

## Look

The courier’s sleeves are indigo outside the elbow, cloth creases at the crook, ochre-stitched hide at the forearm and brass at the cuff. The worn tier changes the outer plate and the colours of the wraps as it does on her body. Keep the fingers and thumb legible around the held object, with a rim of exposed skin and a grounded palm. The left wrist carries the same asymmetry seen when she turns in the world. Daylight, shade and chamber light already shape the body. Preserve those keys and the untouched centre of the player’s view.

The eye rig follows the ordinary motion blend and samples the wrist anchors already used by the held kit. Its mesh takes the same weighted faces and material as the courier. The eye rig solves the wrist independently of the world camera’s bob and retains the fingers’ actual pose. The view into the lash follows the usual holster and cast. Pose, grip release, lap of cloth and the return should each remain identifiable at a stopped frame and in motion.

## Baseline and anchors

Source `1912bc6` plus the isolated UI proof follow-up. The original eye rig uses separate fixed sleeves and palms. The world rig uses individually modelled fingers and anatomical cloth profiles. The two rigs are compared on the same earned bow, sand lash and garb at the same visited site. Capture the wrist at rest and full draw, a release where the fingers take the load off the hold, and the return to the courier for a real cast. Keep the reticle and held-item anchor unchanged. Record the existing draw count before replacing any of it.

Confirm the cloth at ordinary eye distance and at the nearest normal drawn view. Reject a disconnected hand, a sleeve through the wrist, an elbow stretched to fill a lens, an interpenetrating strap, a grip that floats, and a palm covering the aim window or the opponent’s tell. Preserve the phone’s normal field of view and control positions. The device proof should distinguish a native desktop browser’s emulated phone view from a handset.

### Measured starting frame

An earned Erg fire checkpoint in a 402 × 874 touch viewport reached all seven states through the pads. The measured lens reached eye blend 1, aim 1 and charge 1. The return reached eye blend 0 and actual `whip_1`. At full draw, an almost white palm and separate straight dark bracer crossed the lower left quarter, including the motion pad. The cuff could have belonged to another traveller. The third-person cast identified this courier immediately by her blue-and-gold hem, wrapped upper arm and left wrist. The old fixed draw hand and rigid forearms don't sample her actual fingers. The observed post-process draw counter describes the one compositing triangle, so use the owned rig's triangle and draw counts when comparing costs.

### Shared sleeves

The fantasy bow now uses the actual fitted garment, open-finger glove and finger joints. The arm slice shares every fitted vertex attribute. Its material variant keeps the original fabric program and journey uniforms while leaving the eye view clear of the orbit's hood fade. A separate skeleton places the wrists at the current grip and samples the world fingers. The left shoulder leads during tension. The right hand draws close and falls clear through the live release. The ranger-to-lash switch still uses the normal camera ease and world cast.

The earned Erg touch replay at 402 × 874 reached aim 1 and charge .972 and recorded `whip_1` after the return. The same early save reached charge 1 and the real lash at 1440 × 900 with keyboard and mouse. Each armed eye frame rendered five meshes in five draws, 13,662 triangles in total. The shared arm geometry took one of those draws. The reticle and objective stayed clear, and the right wrist left the lens at full tension. The left sleeve passes behind the translucent move pad in portrait. The contact fixture checks nine uncharged, partial and full draw states, both wrist contacts inside 9 mm, and the source fingers, fabric variant and all five garment tiers. [Portrait before](courier-proof/erg-eye-before.jpg) · [Portrait after](courier-proof/erg-eye-after.jpg) · [Ordinary sand lash](courier-proof/erg-lash-after.jpg)

### The copper tally

The left cuff carries a small copper tally on two leather cords. Its two glazed faces have a shallow sign traced in relief. Both views share the same piece and forearm anchor. Wrist movement pulls the cord along, then the tally swings and settles. A bounded response keeps it outside the rolled edge. The fixture preserves the same attachment, checks the half-second stop at 30, 60 and 120 Hz, and verifies an abrupt travel reset. The piece has 702 triangles and adds one draw. No lights, shadow casters or texture files are added.

The earned portrait Erg replay left the fire by four metres with the native move pad before drawing. The full draw reached .9998 and the actual release opened the fingers beside the cuff. The box of ready controls and aim stayed visible at 402 × 874. The short landscape replay earned through the real Pulpit save at 874 × 402 wore Banner-Breaker's Mail. It reached .944 draw, released and returned to `whip_1` under Redwall's shelter light. The two recorded eye assemblies used six draws and 14,364 or 15,532 triangles with no runtime errors. The 1440 × 900 desktop comparison used keyboard and mouse. [Erg ready](courier-proof/erg-eye-tally.jpg) · [Erg release](courier-proof/erg-eye-release.jpg) · [Portrait tape](courier-proof/erg-eye-tape.json) · [Landscape Redwall](courier-proof/redwall-eye-tally.jpg) · [Landscape tape](courier-proof/redwall-eye-tape.json) · [Desktop full draw](courier-proof/erg-eye-desktop.jpg)

The earlier landscape attempt from the earned completed game turned west and walked to the Kettle House wall. The pitched view was too dark and blocked by masonry to judge the sleeve, as it would be during that ordinary gameplay approach. The actual draw and return completed there. The Redwall run supplies the separate dark-field garment comparison. [Kettle wall frame retained](courier-proof/kettle-west-wall.jpg)

Rerun with `node tools/look/touch/courier-view.mjs --save /tmp/combat-evidence/keyboard/1797177928795-4-spire_fight.json --layout portrait --turn=-0.62 --walk 750` or the earned `/tmp/dunes-touch-actual-pulpit.json` with `--layout landscape --turn 0.35`. The tool imports a copy into a disposable browser profile and uses ordinary title Continue, Swap, aim, draw, release and Lash. The browser device view does not substitute for a physical handset.

### A loaded lash

A separate 402 × 874 native-input run Continued a level-two earned Nettle save after merging the latest Lastwater dressing. It first caught Nettle's training load and then put the same lash onto the upper rock lip. The recorded mid-pull state was `grapple` at (−23.71, −8.14, 0.64), with the stretched line visibly leaving the right hand and the opposite cuff visible clear of the body. The ordinary release landed at the watch-post and advanced to Brask at 145/145 HP. The caption stays above the climbing courier as the lens follows her. [Loaded lash](courier-proof/lastwater-lash-contact.jpg) · [Physical landing](courier-proof/lastwater-lash-landing.jpg) · [Playback receipt](courier-proof/lastwater-lash-tape.json)

Replay with `node tools/look/touch/journey.mjs --seed /tmp/combat-evidence/keyboard/1797177294989-5-rock.json --until brask --seconds 140 --orientation portrait --lash-receipt --out /tmp/dunes-courier-native-rock-copy --session courier-native-rock-copy`. An earned seed requires an empty browser profile. The proof snapshot is taken during ordinary grapple movement.
