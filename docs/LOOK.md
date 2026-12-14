# Signal Dunes | The long shadow

A wind-carved desert kept alive by hand. Low dawn for First Sight, clear midday for the Erg test, warm market stone, blue-green water and deep indigo shade at the well, cool open sky above storms. The sun, a struck rim, a wet glint or an actual lamp owns the brightest point. Keep the heroine's cobalt and gold, the living dune ripples, layered cliffs, mountain scale and road lines. Keep timing, collision and sightlines honest. [Build status and stop rule](REMASTER-PLAN.md) · [game](V2-PLAN.md) · [technical source](HOW-TO-GRAPHICS-BIBLE.md).

## Read receipts

The remaster note, ten laws, §§1–11 and reference notes on renderer parity and performance are read. Values below are starting points. Add a row before an area gets built.

| Section | Interface | Initial values and traps |
|---|---|---|
| §1.1, §1.6–1.8 | WebGLRenderer vs WebGPURenderer, GLSL port audit | 10 hand shader constructors, 8 compile hook assignments, four shared fog chunks. One tone map. Unsupported built-in hooks would silently disappear. Test the worst view. |
| §1.2 | Quality before world creation | Explicit phone 2, desktop 3. 2× DPR cap. 184 draws / 671k guard on phone tier, 600 / 2.65M on desktop. Desktop measurements only. |
| §1.3, §1.8b | Named shader patches | Use shared GLSL, visible fallback and fail on lost chunk. No renderer swap for a single effect. |
| §1.4–1.4c | Static and rig culling | Start 24 m cells, 75/150 m far thresholds, 0.15/0.30 m error, conservative animation bounds and caster sweep. Count triangles too. |
| §1.5 | Warm the actual offscreen render target | Draw first frame under loading art. Budget HUD and construction separately. Record stalls above 50 ms. |
| §1.8c–1.9 | Pinned scale and renderer accounting | Pinned res=1 for comparisons. Count renderBufferDirect by target and shadow map. Fixed clock only measures work. |
| §2.1–2.3 | Static far map plus light-space snapped near sun | Near 68 m/2048, zone 2048–4096 cached. Combine visibility with minimum. Avoid multiplying overlapping shadows. |
| §2.4 | Contact occlusion | Disc 0.42–1.8 m by footprint and distance from floor, use depth for creases on desktop. No soot in haze. |
| §2.5–2.6c | Sky and ground irradiance | Start 10 visibility rays, 15 m. Ease the interior switch. Tint reflected sand and lift skin in shade. |
| §2.7–2.8 | Baked lantern spill | 0xffb866 vs moon blue, decay 1.6, radius below twice the height. Room mask to prevent leaks. |
| §2.9–2.10 | Sun, sky, wrap | Neutralise direct daylight 35%, put colour in ground bounce and sky. Grey the wrapped fill halfway. |
| §3.1–3.2 | Shared sky radiance and extinction | Clear first 12 m. Azimuth-driven horizon, height scale 46 m, 0.86 cap before distant merge. |
| §3.3–3.4 | Wind-combed deck and billow formations | 512² noise, drift 0.0022, two extinction steps, torn edges. No radial streaks or unlit cells. |
| §3.5–3.7 | Shaft strength, storm and night | Use open sky, near-dark and far-light dust, cold gap at height. Dim additive particles instead of colouring. |
| §4.1–4.2 | Smoothed normals and beds | Pool at 1/16 m on cliffs, blend 60–90%. Break joints with real ledges. |
| §4.3–4.4 | Relief texture and surface masks | 512² over 21/8/5.1/2.7 m, far patches 10–100 m, roads follow surveyed routes. |
| §4.5–4.6 | Roughness, wet edge and reflections | Dry F0 near 1%, wet band 2.6 m at most. Local reflections from visible sources only. |
| §4.7–4.8 | Marks and strokes | Merged strokes 0.17 cap height, raised bands 0.02 × 0.14 m. Check at game camera. |
| §4.9–4.10 | Local wear, interior and emitters | Seed at the prop, grain by growth direction. Bright core, dim edge, no even emissive band. |
| §4.11–4.12 | Scale, wear, coverage and filtering | Sample 2.3 and 0.47 m mottles first, filter subpixel ridges, cavity masks in rest space. See max-ladders §§4,8,11, procedural-authoring §§1,5 and threejs-ecosystem §§2.13,2.16. |
| §5.1, §5.3, §5.10 | Far silhouette | 3 m normals, bend ridges, 4 m rows at the edge. Filter out frequencies under two cells. |
| §5.2 | Height data and collision | Probe each slope at 500/1024 m. Keep voluntary slides and reject forced slides in the hunt. |
| §5.4–5.6 | Tilted shelves and spurs | Share CPU and shader dip, 7.5–11 m beds, 10–20 m outcrops, keep routes and climbing anchors clear. |
| §5.7–5.8 | Blended normals and curvature | 40% face on sides, 10% top. Reject over 2.4 m second differences at 3/6/9 m. |
| §5.9, §5.11–5.13 | Buildings, cave and detail | 0.21 m courses, independent hashes, 0.02–0.11 m veins. No new draws for courses. |
| §6.1–6.5 | Clumps on soil, bent crown normals and wind | Individual seeds for each species, at least six kinds visible around the wet basin, coherent gust across about 29 m. Rooted 0.5 m plants flex 5 cm at the tip. Check the shaded side under backlight. |
| §6.6–6.8 | Bed, caustic ripples and wet travel | Reflect the actual well. Couple ripples and fading wet marks to visits. Use the local waterline. Do not repeat a pattern of white crests, or tint the entire garment. |
| §6.9–6.12 | Planar mirror, ripple field and cutouts | Compare 0.35 and 0.5 resolution, a 128² field and a dry control. Count the second draw. Remove cards inside 3 m. Inspect thin tips at mips 3–5. [Water and foliage trials](reference/max-ladders.md#7-water), [reflection paths](reference/threejs-ecosystem.md#24-reflections) and §§3.4–3.6 read. |
| §7.1–7.4 | Parameterised weighted head and hands | Shared skeleton, 14+ sides on curved sleeves, 4 influences, dark irises. Inspect deformation and back. |
| §7.5–7.9 | Skin, lid and expression material | Separate eye regions, 0.3 s attention, weighted corners. Inspect in side light and dialogue. |
| §7.10 | Bounded skinned mesh | Bind sphere ×1.5 + 1.5 m in object space. Check every gait and projected shadow. |
| §7.11–7.12 | Code bodies and garment construction | Model silhouettes first. Layered cloth, thick lids. Test against actual rig. |
| §8.1 | Gaze in the current head frame | 86% head yaw, ±0.8 radians. Eyes max ±0.4, focus beyond 3 m. |
| §8.2 | Stride and planted contacts | 0.2–0.62 duty, two-link reach under 0.995, pelvis correction ≤0.1 m. Test rock and moving support. |
| §8.3 | Breathing and hits | Start at 1.7 radians/s and weight shift every 9 s. Preserve the held pose under the hit rim. |
| §8.4 | Secondary motion and anatomy | Distance phase, 0.05–0.10 s hand half-life, 60 Hz cloth. Vary contacts and pit stops. See max-ladders §13 and procedural-authoring §7. |
| §§4.7, 6.1, 8.4, 9.5 | Wind over the salt road | Start with six high cloth kites, three bridle lines per frame and two 9–14 m tails. Keep the pegs off the ride. Test at full speed from the saddle and from the grounded side of the Razor. |
| §9.1–9.1b | Hot rim | 2.6 power, 0.9 gain, 0.015 centre. Verify coverage before intensities. |
| §9.2–9.3 | Dust and rings | 0.5–1.6 m lens fade, 420 px cap. Same warning within 0.5 m, 15% scale only once. |
| §9.4 | Blocker fade | Mask posts and foliage in a 0.45–0.8 m cone. Keep walls solid and leave shadows. |
| §9.5–9.5b | First shot and camera arm | 0.22 m lens, smooth return, swing increments of 0.15 rad, actual projected feet and chest in three layouts. |
| §9.5c–9.7 | Aim, effects, composition | Hold hand lighting to sky and canopy visibility. Follow threat projection, respect manual input, avoid white flashes. |
| §10.1–10.3 | Multisampling, tone and contrast | WebGL with a single output transform. Start a luminance curve at 0.18, with a toe after sRGB. Check the near-black exterior at Kesh, skin at noon, the coin and the horizon. |
| §10.4–10.5 | Exposure and bloom | Keep authored daylight and night keys. Start emitter threshold at 1.15 with soft knee, check glass pane detail and the storm arc. |
| §10.6–10.7 | Dither and sharpening | Limit dither to ±0.75 code values. Confine sharpen to the neighbourhood in a reversible display space. |
| §10.8–10.11 | Loader and look trials | Use fixed clock comparisons. Refresh real title frames at both aspects. No frame metering during conversation. |
| §10.12–10.14 | Legibility and state | Preserve open silhouettes, keep the middle 40% clear at rest, check actual camera prompts. See max-ladders §§15–16 and 19, threejs-ecosystem §§2.1, 2.7 and 2.9. |
| §11.2, §11.5, §11.9 | Evidence and targets | All original lenses. Additional unassisted input and anonymous review separate from staged or generated work. Five gaps max per reference. |

## Baseline and directions

V1 source `080ac79`, plan `e209813`, preserved production output. Plain desktop New Game lost health at 3.38 simulation seconds with four hostiles within 11 m and died by 18.31, 93.29 and 116.28 s without input. First Sight under V1's q=2 at 1440×900 submitted 148 draws and 1,249,498 triangles including 38/375,369 shadow and 12/12 post. The tall viewport submitted 141/1,158,978. The primary problem is wasted geometry and uniform shading. See [the original 25 lenses](media/golden/README.md).

Hold **First Sight**, **Well-Pool** and the **wreck** as principal proof views. Keep the Pulpit, Erg from Above, day and night markets, undercroft, three boss approaches and bench views in the regression set. Use `node tools/look/lenses.mjs --out shots/now golden/` on port 5462. Add `--v1` for a preserved build on 5471. For plain play, `node tools/look/road.mjs http://127.0.0.1:5462/ shots/road 900`. The driver sends browser inputs and reads state. It has route knowledge. A human test is still owed.

### Photographic references before lighting

These rough measurements are projected in the photograph, not surveyed world dimensions. Measure shadow / caster height in image space. Horizon y and sky area are percentages of the frame from the top and of the whole frame respectively. For the value steps sample a 100×100 area reduction, weight sRGB by 0.213/0.715/0.072 and round on 0–255. S is HSV saturation of the distant land sample. Use these to check depth separation and scale. Real shadows are longer than some of these foreshortened projections.

| Photograph | Shadow / height | Horizon y | Near to far Y′ | S | Sky |
|---|---:|---:|---|---:|---:|
| [Moroccan Explorations, guide and camel](https://www.tripadvisor.es/Attraction_Review-g293734-d27933780-Reviews-Moroccan_Explorations-Marrakech_Marrakech_Safi.html) | ~1.4, guide | ~8% | 93 → 152 → 171 | 21% | ~7% |
| [Adam Weist, Martian Daybreak](https://www.adamweist.com/shop/martian-daybreak) | ~2.1, sloping foreground rock, tip partly outside frame | ~16% | 40 → 104 → 130 | 21% | ~13% |
| [Jordan, evening rock shelf](https://turistipercaso.it/diari-di-viaggio/giordania-un-paese-da-scoprire.html) | ~1.6, projection from central outcrop | ~53% | 61 → 75 → 86 → 106 | 80% | ~40% |

Inspect [Fint's pool](https://www.trailsofmorocco.com/private-day-trip-to-fint-oasis-from-ouarzazate.html) for reflection breakup and wet rock, [Zagora](https://viaggiarenelmondo.com/blog/zagora-marocco) for cloth turn, lead and muzzle, [dromedaries](https://www.bookmundi.com/ng/morocco-in-april-spring-in-africas-north) for moving silhouettes, [Wadi Rum](https://www.stjernegaard-rejser.dk/blog/de-stoerste-naturoplevelser/) for talus and [Erg Chebbi](https://jonistravelling.com/backpacking-morocco-costs-tips-guide/) for crest scale. Reference photos stay out of the game.

### Registered art targets

[First Sight](look/targets/first-sight.jpg) · [prompt](look/targets/README.md) · [V1 control](media/golden/first-sight-d.jpg). Concept only, never a game frame or source of light values. The apex, antenna, pillar, roofs and moon held to within roughly 1% of the frame. Exclude the new far-left rock shoulder from the brief. At 1440 width, fix 10–35 px buttress cuts, 3–9 px chipped ledges, 30–80 px broken talus silhouettes, 2–8 px crest wisps and a ~135 px featureless moon. Recheck from directly below the same ledge and around the bend.

[Well-Pool](look/targets/well-pool.jpg) · [V1 control](media/golden/well-pool-d.jpg). The gate, counter, Fenn's head and jug lip stay registered. The bridge from here to there calls for 1–4 px split leaflets in 100–230 px crowns, 10–30 px counter joinery and rope lashings, 2–10 px fired rim/glaze breaks, 3–12 px paver seams catching water and a broken bank with reflected walls and fronds over the 850 px expanse of water.

### Renderer probe

[Full V1 counts](look/baseline/counts-v1.json) · [first tier controls](look/baseline/counts-tier.json). All 75 V1 controls captured, 0 capture failures. Boss Dusk reached 268 draws in landscape. The Pulpit reached 1,369,887 triangles including shadows. V1's default one-draw batches put the entire desert dressing into both the near shadow and the camera. The Well-Pool consequently paid for 91,788 wild rock triangles twice and 81,990 wild prop triangles twice. Most of that is outside of the lens. Human meshes also explicitly skip frustum tests.

Run `node tools/look/lenses.mjs --probe-webgpu --views d,p golden/boss-dusk` from the Vite look server. Both the WebGL backend and WebGPU backend initialize. On desktop the bridge counted 69 visible material instances that use ShaderMaterial or compile hooks in the world and composite. NodeBuilder reported ShaderMaterial incompatible. This loses the displaced ground, sky, water and post. Separate constructor identities across the dev build also caused light warnings, which are not counted as blockers. The incomplete image recorded 211 land draws plus two on the second pass, without the original shadows. No equivalent performance comparison is possible. Retain WebGLRenderer and the shared patch path. The old release stays available at 080ac79.

### Static visibility and wreck

[Same ten views after tile selection](look/baseline/counts-tiles.json). World geometry is split into 10–14 m index regions with independent visibility for the shadow and eye. The Well-Pool fell from 1,177,706 to 703,126 desktop triangles and 1,162,932 to 657,419 portrait with identical JPEGs for both. First Sight fell by 406,566 desktop and 468,602 portrait triangles. Compare with `node tools/look/diff.mjs shots/before shots/after`. The Pulpit also comes under the provisional triangle budget, Boss Dusk remains over on phone. [At 120.89 s](look/baseline/idle-safe.jpg) health was still 120/120 on plain desktop, no attack reservation or deaths, checked every second. The [earlier death](look/baseline/idle-death.jpg) occurred without input.

Bounded rigs saved 41–84 draws and 197,204–361,584 triangles across ten desktop/portrait views against the same revision with `--q nocull=rigs`. Each pair returned a normalized RMSE of zero. These fixed views do not certify moving limbs. Earlier shots compared across the story merge changed weather presets at the opening. Repeat with preview pins after the clock change.

### The wreck from the standard gameplay lens

[V1](look/baseline/wreck.jpg) · [art target](look/targets/wreck.jpg). Keep the same camera, hood position and sightline. The generated boots extend ~40 px past the body at 1440 width. Inspect the actual floor and gait for contact. Keep the real open space on the left of the mountain. Aim for 3–10 px folding edges on the hood and capelet, tapering scarf strips of different lengths, grounded boots and fastenings with shadows, 1–3 px tent ropes and patch seams, crescents of swept rubble and impressions along the track.

### Plain V1 road and lighting comparison

[15-minute V1 route](look/baseline/road-v1.jpg). 900.037 s wall clock, 898.08 s simulation. First kill prompt cleared at 4.95 s, water at 11.43, saddle at 12.58, town at 38.19, Nettle prompt at 86.31, then follow the same circuit 24 times. Input driver with route knowledge. Shots at 0.1, 7.2, 20.3, 29.3, 43.8, 60.1, 75, 101.4, 118.9, 180, 281.6, 421.3, 502.9, 634.4, 779.6, 819.7, 856 and 897 simulation seconds.

[Lighting trial](look/baseline/daylight-trials.jpg). Read each row left to right as V1, ochre, opal and silver. The same three geometries at First Sight, Erg from Above and the Pulpit. All three trials run the same V2 code before changing cloud shape. Compared using `--q look=ochre` etc. Opal separates the mountain and foreground without the near-black upper rock of silver or the dusty fill of ochre. Erg still needs a deeper horizon, slope variation and toe shadows. All ten desktop light controls rendered without shader errors. Next replace the radial clouds.

### Clatter's saddle

The combined slopes of the large Razor and transverse dunes reached 40.51° on a one-cell sample within 18 m. Automatic sliding starts at 35°. The new fall line keeps the banked shoulders, tops out at 25.86° on that sample and fades out over 26 m downhill, 37 m uphill. An initial 26 m circular fade created a 54.89° rising rim and was rejected. The test covers every cell inside and two bands of exit bearings along the raised ridge. Other faces beyond it remain slide routes.

### Night and cloud

[Early in-engine checks](look/baseline/cloud-check.jpg). Top four use the second cirrus pass. Bottom pair are the first sky iteration. A warped field with a 0.32 coefficient looked like smoke rising from the Pulpit. Reducing warp to 0.087, adding fine tears and breaking it up with the envelope made the darker zenith visible. The larger moon uses a seeded relief map lit at runtime. Shadowed geometry, especially night town, still needs the light and material passes. All ten desktop sky takes on the first run, and five on the second, compiled and drew.

### The moving mountain

Independent matrices per rock, original scene graph for simulation, bounded draws for body and crust, skip hidden index ranges. Compare `--q nocull=sleeper` to default. Boss Dusk fell 265 → 165 desktop and 264 → 164 portrait, unchanged triangle counts. Across eight desktop and portrait views, peak normalized JPEG RMSE was 0.00072. The first version accidentally submitted 110,984 dormant body triangles through the shared summit material until the index range was trimmed.

### Camera and the charge

`LENS_TRACE=1 pnpm exec vitest run test/lens.test.ts test/clatter-lens.test.ts --silent=false`. The camera follows an actual locked actor. Manual look, aiming and lash windup override. A lens ball protects the near-plane corners. Four rotations through two walls presented 0 intersections at a 0.16 m probe. In the initial 5 seconds in the full bowl, jump the cut at its first active update. Each of three automated runs followed a charge through to the far side. 0 projected aim points and 0 player torsos out of frame, 0 lens contacts, 0 damage, 0 unasked slides. Portrait 30 Hz, desktop 60 Hz, wide landscape 120 Hz. Programmatic input and projection, independent of rendering and human timing. Art occlusion needs separate review.

Greyfin's ridge at (−64,196) reached 70.17° inside the old 14 m hunting radius. The shared heightfield and Rapier surface now give 25.58° at most inside it, with walkable routes east and south. The long fall to the north remains a slide.

**Regression.** The Greyfin grade changed a rejection test on scattered objects. Reusing that random sequence relocated a solid rock near Kite-Mother's Roost. The original no-progress regression walked 13.1 m through its former location. Sampling the ungraded dune survey for distribution and the final height for placement restored the original collision case. All 30 escape cases and both terrain cases passed unchanged. Future scatter gets a separate stream.

### Sun beyond the boom

[Heightfield and near shadow → add the plateau and Sleeper](look/baseline/long-shadows.jpg). Directional terms take the minimum of the four visibilities. Snap on the actual light plane. Use `--q shadows=near`, `shadows=static`, `shadows=mountain` and the default for comparison. The 724 m static depth and 268 m walking shadow cache independently. At normal desktop resolution use 4096 and 2048. The phone uses 2048 and 1024. In the static eight of the nine samples, both caches held after warmup. First Sight and the Pulpit gain long shadows at zero extra draws on those frames. Boss Dusk added 2/133,012 draws/triangles. Compare `shadows=full` to the reduced moving shadow through identical matrix indices. Phone portrait 721,796 → 638,852 triangles and landscape 757,925 → 674,981. Moving shadow cost 50,068. JPEG RMSE zero for all four phone comparisons including First Sight. Landscape and cold rebuilds still need work. The actual geometry still determines foot and camera contact.

### Ground behind the lens

Use `--q nocull=rings` to submit the full seven levels. With 10-cell tiles and a 1.1-cell margin, 15 matched views saved 74,276–144,996 triangles with unchanged call counts. Boss Dusk landscape now costs 171/598,245 and portrait 166/533,316. First Sight portrait 110/471,222, landscape **136/832,147** remains over. This is a viewport test on the Mac.

One early comparison had a 0.00773 normalized JPEG difference outlining the water seller. A repeat at the same setting matched exactly. The number of geometry UUIDs consumed by Three changed the seeded random sequence used by idle motions. Giving both paths identical allocations isolated the effect. The Well-Pool triple then matched exactly, and in nine corrected checks the largest difference was 0.000177 at First Sight landscape, also seen on a same-setting repeat.

### Title and settings

The first frame used to hold the courier at the world origin. Compose from the actual start for every save and animate the visual rig separately. Seven aspect ratios passed projected spire, hood and boot checks across a 32 s drift. In the running desktop browser the clock stayed at zero across a rotation and the title settings. At 393 × 852 the spire started behind the S of Signal. The revised shot puts it on the open right. The lowest deformed boot vertex was 6 mm above the CPU floor. Two directional contact areas now follow the feet on sand. Revisit foot contact on steps, the moving shell and moving sand.

The mono control changed the live master from two channels to one and back. Reduce Motion fixed the lens across two readings 0.83 s apart. Triggering the room's silent beat directly set the world gain to zero while leaving the UI bus at the master setting. New Game restored the gameplay lens, motor and sound. This is a graph and input check, not a listening test. At this checkpoint 171 tests, type checking and the production build passed. The existing physics chunk still triggers a size warning.

### Old Clatter · first render pass

[Old and new body, side, mask and shoulder](look/critic/r1/clatter.jpg) · [a playable crossing](look/critic/r1/crossing.jpg) · [portrait](look/critic/r1/portrait.jpg). Desktop browser at all three viewports. The first sheet isolates poses on the actual slope. The other two use a level-five kit and isolate the encounter from other packs. Normal camera, button inputs, live motor, skinned boss, shared wake and combat. These are instrumented runs. They cannot establish how someone discovers the move or reacts under pressure.

Run `node tools/look/lenses.mjs --session shell-review --out shots/shell --views d,p proof/shell` and `node tools/look/lenses.mjs --session crossing-review --out shots/cross --views d,p,l --hud play/clatter`. The scripted summon prevents the streaming suppressor from removing the bountied actor. The uncaught version swung through the start of recovery. Waiting to attack until the grapple gave a clean handoff. At 60 fixed steps/s in each layout, the throw starts on 178, latch and pull on 188 and release on 200. The right plate is gone by 228 and player health remains 240 through 572. Of 21 sampled frames per layout, desktop and wide have all five aim points in bounds throughout. Portrait briefly clips one or two at the edge on the crossing.

`SHELL_TRACE=1 pnpm exec vitest run test/shell.test.ts --silent=false` runs against the physical heightfield with the mesh active. At 16 headings the six foot sockets sit 25 mm up, with the tips extending into sand. The held grip is 35–39 cm up and at most 13 cm from the intended horizontal mark. The chosen seam takes a real lash and breaks. The model costs one draw, 29,728 triangles in each pass. The 181-test integrated suite and production build passed with the physics bundle warning.

**Open.** At the turn toward the mountain the portrait take peaks at 710,240 triangles and wide at 859,776. Improve the far side of the view. The bank reads like a grey extrusion on the slope. The shell needs sand shedding, stronger occlusion at its joints, less uniform gills, a broken fragment in motion and a second look at noon. The courier, distant terrain and ground are interim. No human, handset or release judgement here.

### Distant actors

`?nocull=crowd` disables the index change. Twelve matched pictures of First Sight, Boss Dusk, Well-Pool and Broken Caravan in three layouts. No change to calls, between zero and 145,430 fewer triangles. First Sight wide fell from 834,717 to 689,287. The wreck wide fell from 902,190 to 778,233. Largest JPEG RMSE 0.00193 at Well-Pool desktop where the difference sits on a 33 px background figure. Close bodies and ground stay intact. The extra file tests two issues that matter in play, moving bones and re-equipping clothes at distance. 190 tests passed on the integrated build with type check and production build. Profile again with the final costumes and sets. Both wide shots still cost too much.

### Far cliff

`?nocull=cliffs` disables the far levels. MeshoptSimplifier from the installed Three release takes the complete rim at absolute budgets of 0.12 and 0.32 m before frustum tiling. Keep the same surveyed vertices and take no cut within 52 m. The camera chooses from measured render height and field of view. Orthographic shadow and collision retain the full surface.

Fifteen pairs in three layouts. From zero to 122,755 triangles saved and no change in draw counts. First Sight wide 137/608,273, Broken Caravan wide 136/655,478. Maximum JPEG RMSE 0.00504 at First Sight wide, restricted to far wall normals and its fine rim. The peak and road are unchanged. The lit edge on the right still changes by about a pixel. Revisit in movement with the new stone. A pair of automated checks caught an absent bounding box and now checks near and far, orthographic sun, unchanged physics and index validity.

### Distant tents, timber and boulders

`?nocull=sets` disables the three per-cell cuts. At 0.055, 0.16 and 0.35 m the first pruning pass lost palm crowns, flags and lintels that cover little area but hold the town together at distance. Pin long lightweight shapes. The test for all vertices of a long thin flag catches a buffer error which drew part of that geometry at the origin. Another compares near and far in one draw. Keep the sky and road checks for each future batch.

Fifteen pairs from the same town seed, including new rail. 3,025–120,688 triangles removed, unchanged calls, max JPEG RMSE 0.00540. A comparison against pre-rail shots erroneously measured up to 0.09334 in town. The changed fence took a different number of random draws before generating palm leaves. Split local seeds by site as we rebuild. Portrait and wide Clatter replay now peak at 396,621 and 486,108. Fixing the RPG fixture seed gave 240 player HP, 2,297 boss HP and right valve gone through frame 572 on all three. Live saves retain their own roll. A jagged edge on the wake still needs attention. 203/203 tests, type check and production build passed. Real frame times, cold start and handsets remain to be measured.

### The sleeping summit

One relief sheet, 512² signed U and V slope, local occlusion at 2, 6 and 18 texels and pigment. Three projections in rest space, transformed normals on the moving rig. Followed the first six desktop views with a lower morning light and a quieter cloud field. A temporary GLSL variable named `flat` broke compilation. All six repeated lenses compiled. Trial one was a row of lobes, trial two was a sharp ridge with a straight cut across the west slope. The wider pass invaded the survey route. Hold the physical mountain inside the nine groups and take the supporting skyline outside the world.

The visible shell and fixed solid share 1.48 m samples and triangle diagonals. Release the solid on wake or awake save load. Forty-one direct hits agree to a centimetre. The west shelf initially clipped the radius of the shard at (92,−150). The new limits preserve a 2 m neighbourhood around all 14 survey, approach, pickup, boss and camp checks and the nearby spawn centres. An old save at the old ground under the new summit is inside a solid. Classifying that as buried terrain failed a V1 invariant. Keeping the two queries separate passed 219 tests plus type checking and build. Test the wake and handback in live play as well. The Lastwater Rock vista found a separate camera fault behind the tent.

### Northern pass and lit ledges

A second, lower range entirely behind z = −252 continues the visible fall of the western ridge for a single draw. Keep it dark enough that the lighter crown stands out and low enough to leave a visible gap on wake. Eight grid directions at strides 1, 3, 6, 11 and 18 give the wall its ledge and recess values. The first pass crushed the Red Gate shadows to black in several recesses and moved an obstacle on the Roost. Preserve all footholds, climb bearings, the Roost and Lastwater Rock. The untouched V1 obstruction case and all 221 tests passed after the change. 18 staged images without browser errors. Wreck wide 155/573,951, First Sight 149/549,197, Well-Pool 163/492,381 and Boss Dusk 178/512,118. These include the new story interactions. The hill bases, road, characters and distant haze still need integration.

### Looking up in motion

Holding the sand at a 6 m boom and then pointing down to centre the player lost the launch target when it was 27 m up. Keep the requested pitch above horizontal and use an optical correction only when looking down. Four aim angles in three layouts now hold the upward ray. The live shoulder cast confirms the change. At the watch post the raised platform was taller than the low edge of the awning allowed. Raised the cloth to provide headroom and kept the posts tied to its corners. The near camera now cuts away leaves, thin wood and cloth along the segment to the player. Keep broad walls and their shadow maps intact. Direct comparison from the same perch shows the hood free in three layouts. Nine images, 224 checks, type check and build passed.

### Grit and contact

[The preserved game at left, this build at right](look/critic/r2/road.jpg). First Sight, the Wreck, the Great Erg. Fixed V1 camera marks on desktop, no HUD. The first two shaders for the sand used the wrong stage for the new sampler declarations, then gave every lee slope the same rocky noise as a shoulder. The current bed uses three interfering wind trains and one wrapped mineral sheet at three scales. Sum the gradients before lighting. Let the larger gravel collect beside the road and in scree. The moving wake uses the same surface. At rest the Wreck now measures 154/549,888 on desktop and 155/573,951 on wide. The preserved game measured 157/1,272,227 at that desktop mark. The old clock and weather differ. This is a revision comparison, not the cost of the two samplers.

[The Wreck and the Razor, before and after contact correction](look/critic/r2/contact.jpg). The motor placed its feet correctly. The full-length boot was 210 and 220 mm above the visible track triangles, and up to 135 mm inside the sloping sand. The half-metre clipmap cannot hold a boot shape geometrically. Bias it by at most 8 mm, shade the heel, waist and toe at 5 cm spacing, then fit the ankle to the supporting plane in root space and lower the hips within reach of the planted shin. The seven views in `proof/contact` compare the lowest skinned vertices to the actual triangles in the near grid including track pressure. Three orientations, standing contact within 3 mm. The raised leg is intentionally in the air during a stride. The automated test also rotates the body across three grades and 16 angles. It does not test moving ground.

24 surface views, three crossing sequences and three contact strips with no browser errors. Frame 178 throw, 188 latch, 200 release, 228 broken right plate and HP 240 in all three layouts. Peak phone 524,881 triangles. 239 tests, type check and production build passed with the physics size warning. The plate, road and cloth each need another look in motion. The new 13 views in `proof/courier` expose the old blank mask and mitten, ankle seam and cloth cutting through the skirt. Starting point for the body work. The first read of the live shoulder and the four routes is in [combat](look/combat.md#the-shoulder). The [screen proof](look/ui-inventory.md) and [audio samples](look/audio.md) are in-game captures.

### The rescue line

[Six positions during the two events](look/critic/r2/evacuation.jpg) from `proof/string`. The first cart was absent. The initial model had rigid shafts that hung a metre above couched animals. The second hinges them at the bottom rail. Watch the flagged snag vanish between the middle two frames. These are scripted shots with a real event and staged crossing state. The two kneeling animals and the two drovers read the same axle. The wreck uses the aftermath model. The damaged condition should continue through the colour and canopy of that wreck. Nadi and Salek need specific gestures instead of the resting and work poses. The camel packs need to read as bedroll, water skin and woven reed at this distance.

Each time the real Singer trough or deadline settles the outcome, clear the snag, stop the wagon or hold the crew until the passage clears. Ordinary trade stays off the boss route. Releasing a re-routed caravan at the start of its approach pulled its wheels backward. Set the nearest outward arc once at the actual shelter and keep the route through handback. Test the full 17 s approach and forward release after shelter, plus the lost string staying away from the physical trail. Return Old Salt or Hask’s loan at Imra’s south-gate stop from the saved outcome. Never duplicate a recovered mount under a live rider. A hand alias at the right wrist caused a fallback lead on first inspection. Left and right sockets are now live.

Three layouts, 24 stages, no browser errors. Peak wide 168 calls and 453,520 triangles measured separately. 251 checks and the build passed. Repeat with an uninterrupted intercept and a real missed rescue.

### The face under the hood

[First pass and expression strip](look/critic/r3/portrait.jpg). The first row is the inherited geometry in the revised light. The remaining rows are the new model, first in two static views, then in a staged turn, blink, reply and rest. The underlying skull is a cross-section surface densest at the orbital ridge and upper lip. Eleven extra bones weight the jaw, lids, gaze, brows, earrings and temple locks. The lids deform from their fixed margins and the irises travel on the closing surface. A separate corneal finish reacts to the actual sky. The strap and metal frames now sit above the brow. The first outer hood let light through from the far side and hair through the crown. The second cut has a lining and a taller front.

[What the wrap did](look/critic/r3/cloth.jpg). Left, the old lower cloth and the first turn with the new head. Right, references transported with hips and neck, a curved skirt below the belt and two bias-cut tails. The simulation moves both Verlet samples when the seam pulls them. It limits stretch and backward fold independently. The expression fixture keeps the rest of the scene still, including the wind. The test in `test/courier.test.ts` also checks all sampled scarf vertices in the head frame at 30/60/120 Hz in a moving turn, sprint, roll and discontinuous relocation. No samples inside the face volume. These pictures still show old mitten hands, pale ankles, hard elbow seams and a shoulder through the cape. Revise the full silhouette, motion and cloth light before a character review.

Three viewports, 69 staged views across courier, attention, road and wreck, no browser errors. Starter body 25,950 triangles in one skin. The wide wreck rose to 155 draws and 632,200 triangles. Wide Well-Pool reached 163 and 605,752. Keep an eye on the near crowd. 275 tests, type check and production build passed with the bundle warning. The live-input Clatter fixture still catches the shell at 188, releases at 200 and breaks the right plate by 228 in all three layouts. Peak phone 547,923. At 156 the hero passes inside the shell mid-jump. Projection tests and lack of damage missed this. Check the actual animated geometry during a pass.

### Clearing the jumper

[Pass through the jumper, corrected dive and four frames around the crossing](look/critic/r3/dive.jpg). At each simulation step within 2.9 m, test the actual skinned vertices under a 44 cm radius centred on the jumping motor. The first attempt used the wrong matrix update for the skinned mesh and reported zero samples. Assert the count first. With the bind inverse refreshed, the highest plate penetrated 1.667, 1.664 and 1.662 metres at 30, 60 and 120 Hz. In a deeper cut the gap is 0.435, 0.438 and 0.439 m over 5,037, 10,613 and 21,269 samples respectively. A shallower variant had 0.165–0.169 m clearance and three detached white tips. Keep the deeper cut. The lip and airborne grains still need to convey the mass beneath.

The brain now needs 3.85 m beyond the target to finish the pass, submerges the physical hit regions alongside the body, keeps camera lock on the traveling ridge and returns the shoulder target on emergence. At the same 8 m approach the three inputs and break still line up at 178, 188, 200 and 228, with 240 HP. The body clears a jumper on this path. Continue testing players who change direction inside the telegraph. 285 checks, type check and build passed.

### The fifth note

[Five photos from the road and Old Clatter](media/v2/first-pass/README.md) · [Grip and open hand](look/critic/r4/grip.jpg) · [Spoilers · moving crown](look/critic/r4/heart.jpg)

The arms had an outward taper at rest. Solving them as two completely vertical segments put a posed hand up to three centimetres from its target. Solve with both true lengths and cancel both rest angles. Gloves now have four separate tapered fingers, an opposed thumb, leather over the palm and free fingertips. Eight more bones in the same skin. The bow belonged in the left palm on the world model, with the other fingers free for the draw. The first-person inserts are separate work. Starter skin now 28,254 triangles.

The crown's final socket used to grow its gem while the courier stood beside it. At 1.27 s the grip was 866 mm from the top. The new hand-off plays from the saved clock. Kneel, set the stone at 1.26 s, look up as the other four answer. The Heart rides the hand from the first bend. The fifth note and pulse fire once on contact. Its spill follows the stone across skin, gloves and cloth. The moving chest, motor, camera and visual body share the crown plane even when it drops away. On the first pass the head lift pulled the arm 24 mm off its mark. Reduce the rib lift and let the neck and eyes lead. The stress run also caught an 18 mm toe penetration and a loose scarf as high as 405 mm over the knot. Transport both cloth samples with the moving floor and let the tails fall over separate shoulders at a bow.

Run `node tools/look/lenses.mjs --session fifth --out shots/fifth --views d,p,l proof/contact proof/grip proof/heart`. The first two are staged exterior detail lenses. The third resumes at an injected final checkpoint and uses the game camera. All seven post-impact samples per layout had less than 1 mm between the hand and the socket before fade-out. At 30/60/120 Hz `test/courier.test.ts` also measures the offered stone, soles, knee and cloth against a translating, pitching and turning support. The remaining gaps are visible. The mantle has hard seams, old sleeves poke through, the skirt stretches across the kneeling legs and the carrier's belts and pockets need a new cut. The distant finale framing is a separate check.

### Salt and water

[Boots before and after](look/critic/r4/boots.jpg) · [The waterline](look/critic/r4/wear.jpg) · [Jump and catch in landscape](look/critic/r4/wake.jpg) · [Spoilers · folding spire at the same frame](look/critic/r4/shoulder.jpg)

The first leather pass looked like pastry under the old constant, pale dust tint. Each boot now has an asymmetric last, a dark welt, a heel counter, fastenings and a tucked wrap. The stitches sample the actual upper so the laces stay on it across sizes. A 256² relief map gives worn hide and scuffed brass different responses. The near boot and folded cloth use a load of sand collected over distance and a descending high-water mark. A wet cuff loses its dust and dries after the wearer leaves the pool. Colour and reflected light change together.

Reproduce with `proof/wear proof/contact proof/heart zone/broken-caravan golden/well-pool` and views d,p,l. The wear fixture stands at the wreck, runs for 284 frames, stages at the same camera mark, then stages in each pool and returns to that mark. No material overrides. All three layouts showed the load going from .13 to .495 on the run, below .01 at a depth of .652 m in Lastwater and to zero at 1.25 m in the Hidden Pool. The Hidden Pool previously reported rock. Both surface classifications now follow the same two levels as movement, clothing, water placement and safe returns. The two basins close on all 48 measured rays per shore. Still open are the actual reflection, ripples, shore art and submerged view.

After the boots, 31,630 starter triangles in one body draw. 15 takes without browser errors. The wide tier-2 wreck is at 155 draws and 656,366 triangles, the Well-Pool at 163 and 648,710. The wet lens peaks at 657,519 triangles on landscape. Make room for closer people before more tailoring. 310 tests and production build passed with the existing chunk-size warning.

The wake fixture now carries a moving mound of sand over the entire buried pass. Replaying the same input still catches at 188, releases at 200 and breaks the plate by 228 across all three layouts. Bottom row of the landscape comparison is the second run after moving the caption clear of the centre. The collapse shot now includes the brace under the spire and keeps the nearer silhouette clear of a rock that previously hid the hand. Check the other fall angles too.

### Room for the new cut

The largest cost at the market was the seams of people on the far bank in both the camera and the sun pass. Two intermediate index buffers keep the source vertices, finish and skin. Switch on a projected footprint with a 10 m floor and do not switch back on the near edge until 8.5 m. The courier, gear preview and faces in conversation stay complete.

Match `zone/broken-caravan golden/first-sight golden/lastwater-aerial golden/well-pool golden/the-pulpit golden/lastwater-night golden/boss-dusk` with `--views p,l`, once with `--q nocull=tailor` and once normally. 14 pairs, unchanged draw counts, normalized JPEG RMSE at most .00380. The pass saves 58,796 triangles on the wide wreck (597,570 total) and 103,299 on the wide pool (545,411). The portrait pool saves 85,604 (485,170). The runner still needs a moving street check after the clothes, market and crowd change. 317 tests and production build passed.

### Perching

[Loose rib, desktop](look/critic/r5/up.jpg) · [Elbow, portrait](look/critic/r5/elbow.jpg). Top row before, bottom row after. Each row shows aim, the first pull and contact with the moving surface. Set up `proof/rib proof/elbow --views d,p,l --hud`. The phase, standing spot and initial aim are staged. From the throw on, the real camera, grapple, moving hull and landing decide the shot. The XP notices are an artefact of the fixture.

When the ground shortens the boom to a metre, the shoulder used to sink over the rope just as the courier left the sand. Retain shoulder width through the first half second of release from the ground, bounded by the available screen and the final swept lens. The first attempt pushed the whole courier out of portrait. The next kept the casting arm. All six final approaches read the intended grip within .06 normalised horizontal offset at aim, followed the throw, latch, pull and release and stood on the correct moving surface after 19 more frames at 470/470. The old lens still pointed up 53° or 63° on arrival. Now the last 10 m ease down to 15° below the horizon, without changing the bearing. The motion gives up on manual look, recast, early release and first person. Keep checking after both the landing dust and the portrait subtitle are fixed.

Receipt correction for `b0f091e` above. The character density entry is §1.4 with §7.10. §9.2 is the particles entry.

### Toe and heel

[Three landings with contact switched off and on](look/critic/r5/foothold.jpg). Left to right, sand, the moving rib and the moving elbow. These are portrait viewports in a desktop browser. Repeat `--views p --hud proof/contact proof/rib proof/elbow proof/heart` with and without `--q nocull=heel`. Four matched takes per condition, no extra draws. In the old material, both heels pointed in the body's direction, even if one boot had turned or lifted. Only terrain and displaced dunes knew about them. Two ends per sole now follow its foot bone and shade nearby terrain, stone, the moving boss, props and steps in world space before fog. A hidden rider removes both samples. Latch caption and pebbles now leave each silhouette and landing clear.

### The riding coat

[Fitting before and after](look/critic/r6/fitting.jpg). At the same wreck, the old white sleeve pierced the shoulder and the skirt stretched between raised knees. The new coat parts above each thigh. The mending across the left shoulder refers to Imra's harness. The overlap, folded cuffs, turnbacks and belt now ride the joints. The case sits on the left rear hip. The knot of cloth under it was cutting through until the pleats began below the strap.

Use `proof/courier proof/garb proof/heart --views d`. The fitting grants the items and checks the actual equipped id at each change, across 15 views. Early captures auto-equipped the fifth item before the first shot. The starter body grew from 31,630 to 46,084 triangles, still one draw. The shoulder, case and split panels are the first pass. Remaining work includes the armour silhouettes, shoulder strap, stowed gear, cloth profile, close metal and the view from first person.

Build passed with the existing chunk warning. The 338-test run hit wall-clock limits on two moving mountain cases and one world setup while the host was under load. The five-file repeat with the new hoist passed these and timed out on another climb, which passed in isolation. Repeat the full suite on the integrated build.

## The edge of the world

[High shore, Fulgur Wood and a low view of the crust](look/critic/r7/pan.jpg). Left and right are the same lenses. The [first touch approach](look/ui-proof/touch-singer-shore.jpg) showed an almost rectangular sheet of white in the distance. Two separate assumptions caused it. The salt weight fell off with the last high-resolution grid texel while the underlying lake floor continued to infinity. This also suppressed the entire dune horizon.

The shore now winds through dunes outside the playable survey. Retain the wet bank through the join and follow the actual height of the far pan. A line of offset faults leaves a lower saddle behind the Spire. The indexed rock mesh is restricted to the far side of the walkable grid. The distant peaks still read too evenly in hard midday light. Check the largest tooth from the cut into Redwall and through the west arch.

For the plate scale, pale raised lips and dark fissures see [Lasser et al., figure 1](https://pure.mpg.de/rest/items/item_3495724_1/component/file_3495801/content#page=2). The 512² periodic survey in `halite.ts` spans 14.32 m and 8 × 8 cells. It stores occlusion and mineral colour alongside signed relief. The lip and seam share one projected bisector. Scales break up under silt and water. The Mirror still needs a coherent local reflection with contact rings. For the fractured glass see [the Oxford specimen](https://oumnh.web.ox.ac.uk/fulgurites) and [Environment Canada's tube cross section](https://www.canada.ca/en/environment-climate-change/services/lightning/learn-more/fulgurites.html). Keep the fictional canopy, a dark passage under a white rim and a luminous interior. All 58 original trees use their previous placement stream. Only secondary forks and inclusions consume their own stream. The first crown pass still shows too many elbows of the same shape.

`proof/brine golden/fulgur-wood golden/the-mirror` at desktop tier, and separate sky, well and bank checks on portrait. Desktop Fulgur Wood went from 93 draws and 231,232 triangles through 94 / 243,173 with the ridge, then 94 / 300,955 with the new glass. Full passes include shadows. These counts do not measure play speed.

## A foothold on the Singer

[Earlier and current](look/critic/r7/ride.jpg) · [Portrait](look/critic/r7/hold.jpg) · [Full-size progress photos](media/v2/undertow/README.md).

`proof/undertow --views d,p` starts at (−190.8, 30.38), where the automated touch run first hooked the Singer. Setup supplies inventory, safety and the call. The pull, vault and chase use the game lens. The other six frames freeze the ride for inspection, including a forced open mouth. The old off-axis foot camera went into a plate after the rebuild. The new one sits just over the leading edge, positioned by the actual riding segment. The comparison retains the unchanged top and call lenses.

Both meshes carry the same 28 bones and four jaw hinges. The old glow strips and detached mouth disc are gone. A pulse inside the flanks and a luminous throat live on the surfaces of the same draw. A separate small line joins the hand or hip to the active plate. Check the open membranes and coil in motion. Revisit the angle where a pulling courier can disappear behind the Cradle rim. Watch for light leaks between the closed jaws. In the desktop chase lens 127 draws / 576,584 triangles. In the portrait browser 115 / 559,800. These are staged captures. The completed touch ride predates the new art.

The mounted view blends from an outboard tow at 12.8 m through a 15.7 m lift to 21 m on the crest. First person keeps the eye at rider height and no longer aligns to the long boom. The movement and the foot plane share the rolled tangent, including the rise into a breach. A curved-spine fixture checks the **actual skinned vertices** in the support patch on both detail levels and every vertex against the culling volume. Recheck both versions after changes to jaw, crest, stride or trail sampling.

## The broadside, the fall and the first night on the pan

**The call.** The headless world used to leave out the settled props. It now builds the real quest sites, tents, Caller stones, conductors and stage anchors. At the centre of the Cradle the old swimming planner could miss all three strokes of the whip. A successful hook at the lip could also tow the player 0.70 m through the ground. Open the east side of the standing stones and bring the Singer in southbound 12.5 m east of the Caller after the last old plate sinks. Pull across the flank. Give late catches another 107 ms per rearward segment for the reel. The feet sample solid ground and moving sand. The new tests take the offered hook, including a second pass, late catches and early jumps at 30, 60 and 120 Hz. All nine passed. The [previous gallery](media/v2/undertow/README.md) shows the earlier heading. The capture stage now selects Chapter V explicitly.

**The fall.** [The broken summit](look/critic/r8/rupture.jpg) at two times from three angles. These are staged images from the game with the rock shells moving relative to the sleeping frame. See [the measurement and release conditions](look/combat.md).

**The blocked light.** At the Narrows the touch run found solid black rock and a second issue with the rest site. Move the fire outside the mesa. Use the actual clock and exterior wind strength 0.3 in `proof/narrows` with the two recorded camera positions. The old composite subtracted a constant per channel. At 19.27 game hours 88.48% of the shelf frame was below 12/255 luma. At midnight on the road it was 73.58%. The [first light study](look/critic/r8/light-study.jpg) recovered terrain but left the daylight image flat. Preserve the additional shadow contrast with a pivot at 1/3.55, grade on luminance, compress before sharpening, dither in output codes and gate the shafts on open sky. The view vector had also been overwritten before measuring its alignment. In the [current camp comparison](look/critic/r8/flats.jpg) the old version is at left. The measured shelf and road fractions are now 0.52% and 0.70%. See `node tools/look/tones.mjs shots/proof/narrows-l-*.jpg`. These are display values from matched landscape JPEGs.

**Firelight.** Each pile has 16 rising flame surfaces and 13 windblown sparks. Query the first solid world hit over 80 × 23 directions for each nearby fire, once. Shade cloth, rock, skin and terrain out to 6.8 m from the same source. Two visible light slots, one red-channel texture. The closest staged fire frame cost 110 draws and 415,703 triangles on the landscape phone tier. The sequence begins at the game spawn before the lens moves, where the chapter jump reached 685,013 triangles, above the 671,000 target. Review that pose along with the tent bases, rug seams, the depth of the salt cracks and the shape of the firewood. A real phone remains unmeasured.

### Camps on the salt road

The [second camp study](look/critic/r8/weave.jpg) keeps the first fire camera in `proof/narrows`, at 22.00 in wind. Look down the seam below the viewer. A younger crust now crosses it, and the sheltered parts have filled with fine salt. Halite slopes from the rotated second sample return to the original tangent plane before the light is evaluated. The dry pan still needs lightning scars, visible life along the strand and the courier's reflection at the Mirror.

A pitch uses the camp's colours and the same single roll for its inner mat. A private stream sets each guy and tuft. Two lengths on a 1024 × 512 loom share the same three dye channels and yarn relief. The roof pulls between six stakes. Fold it into the wind between fixings. At a distance, decimate rows of the actual panel, including its reverse, while retaining the corners and their wind phase. This also works for the palms and long reed blades. See [the day shelter](media/v2/redwall/indigo.jpg). A close-up of the first cart camera found the lens inside a pack. A second view has the load along the right edge. Keep it in the review.

[The new hearth](look/critic/r8/coals.jpg) uses the same fire ring, daylight clock and camera. Nine river stones, flakes, billets with a hot split, irregular coals and windblown ash fill the bed. Keep the exact 36 construction rolls, 9 tints and 16 extra rolls on a lit bed. The 81-triangle pebbles in the first test took the initial Narrows view to 677,722. Cutting just the small fragments to 15 triangles brought the same view to 668,048. At close range the chip cuts and flame edges still show. Check for contact shadows under cloth, the cold metal that reads white at night and seams around the feet.

**Phone landscape.** First render in the Chapter VII jump at the wreck, 874 × 402 with a 1748 × 804 buffer, 4 samples. 182 draws in each case. Cache refreshes and phone frame time remain separate open tests.

| Change | Triangles | Camera check |
|---|---:|---|
| Before | 685,013 | 142,968 shadow, 542,032 scene, 13 post |
| Palm and reed indices | 666,789 | Keep all tips and reverse windings |
| Add the shelter and loom | 683,085 | Includes 10,506 additional shadow triangles |
| Use the 14 mm bone-preserving index inside the 33 mm sun texel | 660,828 | Visible costume identical. Ten held landscape JPEG pairs measured 0 to 0.00203 normalized RMSE. The unfrozen first frame at the shelter varied by 0.0581. |
| Add the second salt layer and new hearth, after reducing loose chips | 668,048 | 133,753 shadow, 534,282 scene, 13 post. Close fire 110 draws and 422,586 triangles. |

From `ded5df8`, capture `proof/narrows proof/shelter` with `--views l,d`. For a panel comparison use `--q nocull=panels`. For skin shadows use `--q nocull=sunSkin`. The [evening gallery](media/v2/redwall/README.md) includes the earlier touch route to the fourth Voice. The integrated checkout at `14cb71c` passed all 459 tests and a full production build. The camp and Cantor checkout at `ded5df8` then passed all 478 and built with the 4.35 MB physics chunk warning. Use detached worktrees for the long suite. One earlier run read changed tests against cached modules while development continued.

**Leaving the standing stones.** The corrected `proof/undertow` calls from the centre of the Cradle. [Portrait](look/critic/r8/west-bank.jpg) has 92 draws and 370,449 triangles on the first hook. [Desktop](look/critic/r8/stones.jpg) has 129 and 507,738. These are staged game inputs and the last shot freezes for inspection. The wider foreground still covers the ankles on a portion of the pull. Inspect the camera through its full travel.

**The tow camera.** [Three matched frames](look/critic/r8/sightline.jpg), old above, new below. Check frames 2 through 180 from the point of the hook in `proof/towpath` and `proof/caller`. The upper ray from the shoulder could see over the bank. At boot height both desktop routes lost the sightline to sand on 69 frames, up to 49.5 cm deep. The old plinth also covered the ankle marker for 16 or 21 frames. Sink the receiver into the grade. When the automatic camera is following the tow, test the bank against the lowest line, blend up quickly, ease out more slowly through the leap, still collision test the final position. Looking around and aiming take precedence.

All six sequences across desktop, portrait and landscape gave 1,074 sample frames. Each frame checked the line to a point 13 cm over the motor against the terrain at 47 stations and cast rays to ankle, waist and head against the four site and wild prop and rock meshes. Zero blocked samples. Minimum measured bank clearance 14.3 cm. Largest of the recorded phone frames, 623,435 triangles. Most draws, 151. These checks cover the specified dressing and terrain, not every limb pose or every camera a player could choose.

## The view from the rope · §§3, 4, 8, 9

[Photographs, with the missed view and two moments from the touch campaign](look/critic/r9/README.md). For the sky response use `proof/narrows`, for the hand paths `proof/blade`, and for the rope `--hud --profile --views d,p,l proof/supply`. The last one opens on the west wall and calls the normal dungeon exit. Once the fade begins, the operator leaves the camera alone. The shoulder and head remain in the opening between the mesas on all three layouts. The rig takes new input immediately. Check manual yaw and pitch, the one-time arrival and a later visit with `test/lens.test.ts`.

The initial two-hand fit reduced the error between the left socket and shaft to under a millimetre. The original lunge left 154 mm of air. The first overhead put the head 592 mm below the floor. Also test the opposite failure. Across a downhill plane the first correction still missed by 272 mm. Now the deliberate plant seeks the plane through the loaded hip and follows the rebound. `test/palm.test.ts` samples every vertex in the held mesh against the contact plane, with 181 poses for each of ten clips on five grades, and separately tests the first active attack frame at 30, 60 and 120 Hz. This models a local plane. Stairs, ledges and fast changes of grade need separate play checks.

Frame 319 of the new rope shot on the landscape browser phone tier at `b79310c` submits 225 draws and 878,405 triangles. Of those, 59,924 belong to the mountain's independent sun pass and 183,639 to the close shadow map. That is over the 184 / 671,000 guard. `tools/look/lenses.mjs --profile` now reports the passes and largest contributors at every recorded beat.

### 13 Dec · The weight of a moving mountain · §§1, 4 and 7

The landscape phone layout at the rope exceeded the guard even after the first hand and crowd pass. Measurements include driver calls for color, the sun over the Sleeper, local shadow and post. A beat is one exposure at the indicated fixed step. Peaks are per column.

| Revision and change | Peak calls | Peak triangles |
|---|---:|---:|
| Rope at `6f63a71`, ten beats of `proof/supply` | 228 | 878,405 |
| One cluster of seven original facets per heart | 192 | 878,405 |
| Fit seven displaced sand rings to the two height surveys | 192 | 822,385 |
| Cull each rigid third-person fitting against the lens and light | 171 | 815,234 |
| Rejected first cut of the moving mass | 171 | 864,720 |
| Lock fracture rims, start cuts from the original survey and retain the earlier body shadow grid | 171 | 723,986 |
| Sweep local shadow casters toward the shot, `5e3c314` | 171 | 658,180 |

Reproduce with `node tools/look/lenses.mjs --profile --views d,l,p --out shots/mass proof/supply proof/narrows golden/first-sight golden/the-pulpit golden/well-pool golden/boss-dusk golden/erg-from-above`. Compare `--q nocull=reach`, `--q nocull=pieces` or `--q nocull=relief` one at a time. The original positions, body collision queries and attachment palette remain live. Under the local sun we reject a box only when it cannot cast into the camera at *any* point along the sun ray. The previous reach run of the same sequence peaked at 658,130. Dust, shake and the step of the giant change slightly across boots. The sequence is useful for shape review and work counts, unsuitable for a strict pixel equality claim.

All 21 desktop-browser exposures ran without console errors. No guard breach in the stills, the sampled sequence beats or the twelve extra frames recorded at the end of each. The heaviest initial landscape view of `proof/narrows` took 176 draws and 657,484 triangles. This leaves little room for additional work. No handheld timings, exhaustive sweep through the plateau shadow refresh, sustained play or thermal test established by these checks. 551 tests and the production build passed on `5e3c314`. The large compressed physics payload is still outstanding.

### The four hands · §§7, 8 and 11

[Current proxy](look/baseline/choir.jpg) and [concept study](look/targets/choir.jpg) with [prompt and provenance](look/targets/README.md#the-choir-loft). Play the entrance of movement one. Left chime centre holds near x=35%, its plinth near x=38%, the wall terminates at x=69%, right pillar at x=93%, floor contact at x=51%, y=89%. Allow the performer its actual height of 4.3 m. The target's right pillar has shifted about 2% and the lens is a guide. The first upper hand in the target is high, the grip is on its own arm.

On the 1440 px source, the proxy hood starts at y=446. Aim for the mask near y=235 with its pipes extending higher. The torso lacks an opening. A roughly 60 px black circle should remain separate from the collar, the right grip and every hand at rest. The other two hands are absent, the baton crosses the wrong palm, and the free swing label can hang in space. Measure the aperture and the four wrists against gameplay coordinates. Behind the figure, the wall symbols are flat paint. Resolve the carved edge, the structure holding the light and individual wear in the stone floor in the same shot.

## Riding the roar

[Progress board and failed camera frames](look/critic/r10/README.md). The desktop retry in the dusk pictures starts from a six-core save and uses real controls. A high throw from sand below the elbow clipped the lens against the coat as the shoulder gained height. The arm dropped to 0.34 m. The revised pull uses the changing height of the landing, accepts a small alignment adjustment at takeoff, and lets a new look interrupt follow. The shutter caught a second failure when leaving a hook. Draw each distant crystal above and below the lip and settle it on approach by *both* camera and player distance. See `7f1e79b`.

For daylight run `node tools/look/lenses.mjs --views d,p,l --profile --out shots/rise proof/roar` at `05442e2`. Each cast reached the eastern elbow. The contact gained 19.99 m, measured to the final exposure. Each row samples 166 frames of the pull for clearance. Column two measures camera to the centre segment from 22 cm to 172 cm above the feet. This check excludes cloth, limbs and gear. Review the images too. Calls and triangles are maxima over 15 photographed beats including the turn. Mobile here describes a browser layout and graphics tier.

| View | Minimum clearance | Shortest boom | Draws | Triangles |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 0.718 m | 1.008 m | 155 | 699,515 |
| Portrait | 0.802 m | 1.098 m | 106 | 444,524 |
| Landscape | 0.764 m | 1.012 m | 147 | 604,818 |

A surface normal makes a poor input for an unbroken signal. Cut across the whole block in rest coordinates, seat the bronze centre on the moving contact and let the same piece receive the courier’s shadow (`f45e3fd`). The line follows the hook even as its eligibility changes (`ca388ea`). A seven-sided braid with gravity sag, cut bindings and a travelling bend follows the real hand (`7f4243d`). Over the edge draw the right fist down and toward the hip as the free hand reaches ahead (`50a447c`). Check transitions on both flanks, especially if the player lets go early or a shrug dislodges them.

## The answering hand

[The conductor, opening, Echo and difficult turn](look/critic/r11/README.md) · §§4.7–10, 7.11, 8.2 and 11.3. Compare the [original](look/baseline/choir.jpg) and [art direction](look/targets/choir.jpg) separately. The desktop mask now begins near y=246 on the 1440×900 opening at frame 43. The pipe organ rises above it and the open circle on the breast reads against black at about 60 pixels across. The feet touch near y=800. Both the sculpture and its hit test sample the same four wrists, tip and weak point. The sockets have distinct depths. In silence, four shutters slide back from the Cantor’s chest. The upper arms have dark cuts at the bearings. The side walls, robe and ceiling still need work.

On `ad6e690`, use `play/choir play/echo play/silence` for three level-12 staged Memories, 18 samples each. The runner jumps, tries the free arm and locks. It has an advantage over a player. Peak submitted draws and triangles across the three rolls were 101 / 492,579 desktop, 93 / 501,287 portrait, 106 / 501,094 landscape. The hand and hem details use a stopped `proof/mask` sequence. A 361-frame automated test tracks both soles through a turn, stride, dash and kneel. There is always a supporting sole. On the opening, the script first cropped three hands in portrait, then backed off too far. `00e68b7` reframed the actual opening at seven aspect ratios. On portrait the corrected first movement topped out at 71 / 334,358. All these figures are captured in a desktop browser on the M5 Max. No mobile timing claim.

### Turning under Threadneedle

The desktop journey found this while passing the arch. The regression lens `proof/threadneedle` begins at the observed contact and turns in place. The closest boom remains 13–14 cm. The largest jump in camera position between adjacent simulation samples, at 60 Hz, fell from 2.87 to 0.53 m on desktop, from 3.13 to 0.66 m on portrait and from 3.18 to 0.51 m on landscape. The camera tests forward along the turn, withdraws kit that would touch the near plane, and screens the courier out in extreme close-up. The [comparison](look/critic/r11/arch.jpg) shows the trade-off. Against the tight wall the player sees the sunlit sand and can lose sight of their own body until the lens clears.

## The fifth socket

[The Loft and the wells of daylight](look/critic/r12/README.md) · §§3.5, 4.7, 4.10 and 5.11. In `0765a64` the three galleries have 12 bronze bells hung on shaped bearings. A thirteenth opening remains empty. Watch the cradle, clapper, shape of the skirt and stamped mark at eye height. The plates above the bells carry the same marks from either side. The left and right of the row swap when the courier crosses it. The entrance needs a direction cue even with the speaker off.

`618002f` adds the openings, grilles and the depth-limited shafts. Reuse the quarter-dimension exterior shaft target underground. The Hall went through a second review at the ordinary entrance. Earlier mechanism views use `proof/bell1` through `proof/bell4`. Try `zone/undercroft-hall zone/undercroft-loft zone/cantors-chamber play/choir play/echo play/silence` with `--views p,l`. Twelve captures without browser errors. The first Hall frame used 113 submissions and 278,258 triangles in portrait, 131 and 338,479 in landscape, including shadows and 13 post passes in each. These are browser counts, with no handset measurement.

`96efb43` adds the running dust. `proof/hollow` stages chord three, emits four ordered interaction events and one more at the empty socket. All three aspect ratios recorded 0, 1, 2, 3 and 4 correct, remained unsolved at the throat, advanced from chord3 to cantor on the fifth interaction, then moved the counterweight from 2 to 3. Between 76 and 183 draws across those frames. The runner supplies event IDs, so this leaves finding the socket, reaching it on foot, the unprompted solution and the emotional timing for the playable audit. Large uninterrupted walls still flatten the room.

## The buried step

`0beb05f` applies §§5.9 and 9.5b. The section numbers in its commit subject were mistaken. See [the first failure](look/ui-proof/signal-burst-first-voice-camera.jpg), [the same turn at the old and corrected elevations](look/critic/r13/step.jpg) and [the successful first note](look/critic/r13/bearing.jpg). On the original portrait route the courier was at y 32.177 inside the dais. The next orbit put the lens 33 cm from the pivot. Cast against the upper two stages, the collar, needle and socket, then point both the quest and the keyway at the bronze housing. The old XZ is the input to `proof/keyway`. Settle against the new surfaces, which moves the motor slightly. The courier's feet were at 33.78 and the arm at the corresponding first turn was 2.79 m in portrait, previously 0.44. The nine tests in `test/roost-descent.test.ts` include old position rejection, open rescue, approach, contact and the other three stair routes.

A separate desktop Chromium touch run at 402×874 continued an earned level-four Erg save. At 24.86 s the first Voice unlocked an 8 m Burst, the objective became Onnoway and the courier had 195/195 HP. The driver left the dais and reached the edge of Lastwater before its 65 s cap. It did not reach the Roost on that run. This is the collision pass, with the earlier glowing block still in the frame.

## Four notes above the sand

[The four castings and a replay of the first note](look/critic/r13/README.md). `f19f95e` applies §§4.7, 5.9 and 9.5b. Check `proof/voice-erg proof/voice-marrow proof/voice-glass proof/voice-high proof/keyway zone/the-pulpit --views d,p,l --profile`. All 18 takes ran without browser errors. The twelve mechanism sequences cover eight beats each. Among those 96 frames the highest submission count was 118 at Marrow in landscape and the largest triangle count was 383,112 at High in landscape. Counts include shadow and post. Close inspection forced a second pass over the sanding pattern. Projecting absolute position onto a moving normal made poles sprout vertical bands. The shader now samples in the casting’s own frame.

`4eec9b5` fits the track to the first course. The opening used to raise the whole object to a sample of the uphill sand. Throwing dust inside the needle hid the change from the courier. The flat bronze now meets the sand at the actual edge, grit leaves at the pull, and the mark accepts light from the passing wave. The full keyway lies between the true octagonal toe and the decagon’s lip, with less than 29 mm of relief. The earlier check caught an outer rib buried 3.88 mm under the surface. The corrected casting passes. `proof/bed proof/keyway proof/voice-erg --views d,p,l --profile` ran without errors. The seven inspection frames use 48–54 draws and at most 204,597 triangles across all three views. The runner sets Chapter III to light, clears enemies and emits the interaction, so it cannot prove a real wake or a winning fight. The guard crossing test covers the event separately.

On desktop touch emulation, two continuations from the same earned level-four save at spire_fight advanced through report to the Roost objective. The earlier activation was at 29.18 s with 195 HP. The fitted track run, before the last 3 mm rib adjustment, unlocked the 8 m Burst at 21.85 s with 162/195 HP, then arrived at Chapter IV with 240/240 at level five. The camera and combat outcomes differed. Compare the fixed lens pair to assess the shape. The budget above comes from desktop hardware.

### The shoulder after changing the ground

The extra collision in `0beb05f` changed the live start of the mountain survey. A double slam in one ordering put vertices of the right hand at −256.21 m 2.2 s into the sequence. `a55042d` anticipates the lean in the elbow fit at windup. With the original 250 m limit, 48 orderings and both sides, peak absolute horizontal solid coordinates were 240.634 m in 56,820 steps at 10 Hz and 241.339 m in 339,036 steps at 60 Hz. The attack times stayed fixed. The result covers this sweep, with a margin of 8.66 m at the finer step. It does not establish safety for every initial course or a player’s route along a moving surface.

## Both sides of the saddle

[Patience, Captain Rusk and the road home](look/critic/r14/README.md). At `c74f23c` the three layout passes through `proof/seat`, `proof/vault` and `play/post` produced nine takes without browser errors. The last two start beside the animal. They run the game's actual mount actions, with the opening position, equipment and sky supplied. The first follows an already mounted courier. The pose held the hips 122 mm above the moving cushion through 230 sampled frames up to 10.73 m/s. The close inspection uses an external camera. The draw and chase keep the normal camera. The before-and-after chase board restores the HUD on the second row.

The posed hem crossed the cantle between Verlet particles by up to 24 mm. Apply the measured surface to the smoothed panel as well. The moving-seat tests include a bare back, banking and pitch, reins at both palms and releases at 30, 60 and 120 Hz. The largest remaining discrepancy against that support model was below 0.005 mm. This test measures the mathematical support profile. Actual geometry still needs motion review when the tack changes.

The journal uses `journal/dawn`, `journal/golden` and `journal/dusk`, with the same view over Threadneedle under three skies. The 25 desktop `golden/` views on `791429f` also completed without capture errors. The live campaign and fixed views stay labelled separately.

### What the flag tells you

[The Hollow Banner, Patience and the two packs](look/critic/r15/README.md). Control at `38ea1b1` after the hidden mount was connected, first moving cloth at `d9bf2dc`, armour at `f98a669`, the face at `6eed06a`. Run `proof/rusk`, `proof/seat` and `play/gate`. The side camera holds through the first three versions. In the middle image a dark spot fills the supposed opening. The final geometry has a diamond aperture, six joints and a split hem. A test projects the actual triangles across the negative space and the four edges. Rusk keeps the signal above the rider. The rare patrol gets the plates without the standard. The mount retains its load when loose. Verify from both ends of the lane after the rider’s clothes change.

At 1440 × 900 in the near shot Patience's cheek strap intersected the bottom of the eye, both ears ended in points and you could see the desert through the throat. In [Mi Viaje’s riding photograph](https://miviaje.com/curiosos-medios-transporte-mundo/) the knots sit below the eye, the cheek wraps over them and the saddle takes up much of the flank. [Hogarmania’s face in profile](https://www.hogarmania.com/mascotas/otras/mas/camellos-31345.html) gives a useful contour for the upper lip, nostril fold and the arc of the closed lashes. Study only. In the game the lid descends 28 mm along a curved seam. The noseband follows the bite and Old Salt’s halter follows the same frame as his head. A regression test moves and turns the root before each sample. Cloth, hide, wet eye, leather and brass share one skinned draw.

**Cost of a string.** Two landscape and portrait runs on the phone tier, using the wreck, First Sight, Well-Pool, Lastwater Night and `proof/string`. At `40ee1ca`, compare `--q nocull=fine` with the regular run. Preserve the indices around the joints. A 14 mm sample reduces a saddled animal from 7,645 triangles to 3,399 against 11,118 close. Totals fell by 8,020–36,492 triangles. The largest JPEG RMSE was .015014 on the landscape wagon. The heat map in the gallery shows that the middle two packs are still affected. The plain front of the shelter measured 187 draws and 591,125 triangles before the fine pass. With practice hinge feet hidden beyond 78 m and the simpler index it measured 184 and 551,429. After the subsequent Fenn and distant lever work, `8cbac55` measured **179 and 550,704** there, **157 and 626,799** on the wide wreck and **151 and 523,845** at the wide pool. Static browser samples. Watch for shimmer in the straps and a jump on the way through the detail threshold.

**The rail.** Player trot reaches 7.5 m/s, enemy and recall trot keep 5.5 m/s. Gallop still reaches 11.5 m/s. The original ray left just 86 mm from the centre to the side of the rail at 60 Hz. A .56 m swept radius leaves about .63 m with an oblique approach. The lowest speed was 11.22 m/s at 30, 60 and 120 Hz. Stopping head-on, continuing to push into the obstacle for four seconds and steering away works at all three rates. A heavy hit on the animal can still throw the rider. [Test and parameters](../test/mounted-road.test.ts). Check sharp turns on the full race as well.

## A sound on the left

[The patrol, braking sequence and first fitting](look/critic/r16/README.md) cover a mounted movement tell and the contact of a running animal. The control surface has four persistent targets in world space. Each pad rotates around its last joint. A foot landing makes one sound at that point and leaves a broad heel and two smaller toe marks in loose material. A moving underground enemy within 23 m or a submerged Singer within 42 m can turn an ear. A stationary ambusher and Greyfin’s false ripples cannot. The paired listening views caught the cue after six ticks with the source buried .76 and moving at 1.15 m/s. An earlier held camera on a steep bank showed the back of the rider's head. The revised study uses the moving head socket as the reference.

On the first road pass six recorded contact samples were off the ground by more than 12 mm. The worst was 46.3 mm at the stop. Travel of planted pads relative to body travel was 5.01% over 244 frames, including a slide in the downshift. Finishing the swing independently of the change in stride and waiting for a support before bringing in another leg removed the false contacts. On `bed3143` at 60 Hz, `proof/pads` in desktop and portrait both measured 575 planted samples over 292 frames from standstill through acceleration, skid and settling. All 31 step events matched the projected centre of their actual animated pad within 1 mm. Maximum planted travel between consecutive contact samples was under 1 mm. This tests a point on the model against the terrain heightfield. The outer edge of a toe on the rendered dune or the threshold of a stair is a separate test.

Run `node tools/look/lenses.mjs --views d,p --out shots/riding proof/listen proof/pads proof/seat`. Each row of `sequence[].feet` holds the frame, speed, yaw, pitch, skid flag and four arrays, in fore left, fore right, hind left, hind right order. Each array has measured XYZ on the rig, ground XYZ, contact, landing and lift. Take the distance between consecutive measured points only on successive contacts, divide the sum by the corresponding summed speed times 1/60. Compare each `footsteps` record to the same frame and foot. `test/hoofbeats.test.ts` covers 30, 60 and 120 Hz on smooth and undulating inclines in a turn. No device or blind-player result is implied.

**The third fitting.** [All three views](look/critic/r16/dressed.jpg). Extra detail at arm’s length takes the groomed riding model from 23,798 to 27,180 triangles. Its first distance step went from 4,687 to 3,591 after reducing the flank to seven longitudinal spans, dropping the subpixel hem and reducing radial samples on thin straps and the blanket roll. The new pommel and seat bring that to 3,665. One pack animal at the same step drops from 3,824 to 3,142. In the ten view test, `fc06ac9` versus only the cuts in `9f89a0b`, submissions stayed constant. Savings range from 1,890 to 7,184 triangles in the measured poses, 10,022 in the moving shelter shot. The worst normalized JPEG RMSE was .00502 or less on the moving string. Both well views had zero. Compare `golden/first-sight golden/lastwater-night golden/well-pool zone/broken-caravan proof/string` with `--views p,l --profile`. The shoulder seam and boot are easier to inspect in `proof/seat`. These are workload counts on a desktop browser, not timing measurements on a phone.

## At the water before the first wind

At the original well camera on `bf5d794` the gate is easy to find. The dozen broad blades on each palm are as wide as the pots. The frontmost cut ends cover about 60 px with a smooth curve. The pool takes a large white reflection from the sky even in the shade of the canopy. Several jugs have no contact shadow and the shore is a clean ellipse. Preserve the door, courier route and sales counter positions for the next series. Measure the cost at the workbench and on the reverse climb as well as at the pool.

§§4.9, 6.1–6.5, 6.12. Inspect the [Moroccan date palm photograph](https://biologiesimplifiee.blogspot.com/2016/05/le-palmier-dattier-au-maroc.html) for the fresh upright quills, long arching outer sprays and warmer, hanging ends. From [under the Todra canopy](https://www.theguide.fr/maroc-marrakech/1832499_decouverte-de-la-palmeraie-du-todra-oasis-verdoyante-au-coeur-de-l-atlas), the fruit hangs from individual pale spokes in the hollow under the crown. Old bases leave staggered, broken lips that take strong light even on a shaded trunk. The [FAO growth description and diagrams](https://www.fao.org/4/Y4360E/y4360e05.htm) give a 3–6 m length range and a bare section near the attachment. Use that section for a gap through which to see sky. Neither reference photo ships with the game.

**Reverse the lens.** The [first grove](look/critic/r17/crown.jpg) cuts the original opaque blades at 48–57 stations a side. Old cuff scars still repeat too regularly. From above the roof, some tips collapse into wide planes. Inspect the narrow stalk, light and fruit in the open gaps. A held lens above the waterline turns back to the market. Run `node tools/look/lenses.mjs --views l --profile --out shots/shore proof/grove golden/well-pool zone/lastwater-south-gate zone/whip-maker proof/narrows proof/supply`. Compare `sequence[].groups` and `sequence[].passes` with each set of JPEGs. All are staged M5 Max landscape captures with DPR 2, 874×402 CSS. The first two lines below are different perspectives on the same area.

| View | First grove | Skip empty commands and back faces | Reachable moving shadows | Distant belts and eye integration |
|---|---:|---:|---:|---:|
| Reverse from the steps | 193 / 678,424 | 185 / 656,290 | 185 / 635,050 | 182 / 634,750 |
| Across the pool | 184 / 751,493 | 176 / 702,915 | 176 / 670,764 | 170 / 670,228 |
| Gate at the Narrows | 184 / 635,953 | 180 / 584,612 | 180 / 571,930 | — |

The first two cuts retained identical JPEGs for both reverse views through `a40570a`. In the final comparison including new courier geometry the largest difference was .00437 normalized RMSE in the stall view. On `1ba32b3`, the most expensive side is just 772 triangles inside the borrowed handset envelope. Leave room for the shore before accepting a new technique. At Supply on `a40570a`, peak was 578,843. The walk to the forge and the Nettle bench need a renewed test after the stall changes.

**Visibility.** `nocull=faces` disables direction groups on reduced cliff levels. The geometric normal, a face point and the group's axis give an upper bound on the signed plane from any local eye. Reject only groups with all winding behind the eye. Keep full source around the player, under other material sides, in the collision survey and in the local sun. Across 90 test eyes and a curved hollow with self-occlusion there were no rejected front faces. Three r187 can submit a count-zero command after the render list is built. Skip it at the draw boundary and still call the ordinary cleanup. `nocull=movingSun` retains all moving casters, `nocull=sunSeam` retains the earlier shadow index. A second test sweeps the shadow of 10,000 points with moving origins, light angles and aspect ratios. The light still receives visible offscreen cast shadows. Thin straps on a distant resident keep the body's shadow, and the garment stays in the color pass.

## The back of the gate

[The two reflected pools, the lamp and the inclined view](look/critic/r19/README.md) compare the first two resolutions. The sun is a sharper glint at the moving normal. The guard band accepts reflected objects outside the edges of the main scene. The hands and the camel still need to leave a wake. Follow the same raised camera through an entry, a step, a landing and a pause. A dry step at the top of the stair should do nothing. The low view from 'rim' is particularly hard on the foot of the bank. Keep the existing water levels, Echo Tablet route and gates.

## Above the pen · §§4.2, 5.4–5.8 and 9.5b

[Slab, lip, gate and slide](look/critic/r20/README.md). Carry the slide's actual upper surface into the physics body, including the revised slot on the outside of the original mesa. Check each metre between grip points. In the camera pass, holding the standard orbit by hand every tick initially obscured a problem that only occurred on a free boom. Treat a shot from `M.cam` as a held view. A free orbit uses a single `g.cam.snap` at the start and normal input afterward.

The [second water pass](look/critic/r19/README.md#through-the-well) covers immersion, sound, hand, hoof and foot waves, and reduced moving figures. The [uncoached route](look/critic/r18/README.md#beyond-the-market) reached the Great Erg twice. Keep the daylight, storm and night [route receipts](look/story.md) separate from that visit.

## The cut timber shadow

At the start of `proof/narrows` the player stands at the wreck, before the excursion to the canyon. More expensive wagons and extra waymarks pushed this landscape view to **183 draws and 678,771 triangles**. The local sun now keeps the bevel and broken end of each plank, skips millimetre grain scratches and drops close-only stitching and fittings. Every object still appears at full detail in the main view at hand distance. The scarf, lamps, people and ropes still move in the main view. The thinnest fittings can no longer cast a needle of shade.

Compare `--q nocull=fittings` against default in `tools/look/lenses.mjs` with `--views l,d zone/broken-caravan zone/lastwater-south-gate zone/whip-maker golden/well-pool proof/grove proof/narrows`. All 12 takes completed in each pass without errors. A synthetic sheet and pegs test covers removal of a whole subpixel fibre, an intermediate double-sided casting silhouette and full source faces beside it.

| Landscape at 1748 × 804 | Draws | Original triangles | Revised triangles | Normalized JPEG RMSE |
|---|---:|---:|---:|---:|
| Broken caravan | 158 | 653,429 | 631,974 | .001415 |
| Opening before Narrows | 183 | 678,771 | 655,749 | .001470 |
| Well stall | 127 | 493,990 | 482,414 | .002310 |
| Across | 172 | 668,810 | 659,667 | .000298 |
| Reverse | 184 | 636,450 | 626,385 | .000115 |

The reverse angle has no draw calls to spare. The view across has headroom for 11,333 triangles. Test the next shore against both. The landscape counts were measured with the phone tier in a desktop browser.

## The line returning home · §§1.2, 8.3, 9.5b

[Clearance, the turn and the two crowded views](look/critic/r21/README.md). The first uncoached trip through the Bone Road gate prompted a repeat in two directions. The eye needed space, then the person did. Walkers turn at a fixed rate and take the same time to reach a rest point. The opening between them holds when a pier blocks one side. `test/string.test.ts` retains the earlier failure at the join between road tangents. The marked wagon is exempt. The next pass should combine an uncoached visit with a moving mount and daylight gear transfers.

Compare the control on `3ae416c` with `--q nocull=buildings` and then the ordinary run, 12 views across `zone/lastwater-south-gate zone/whip-maker golden/well-pool proof/west-arch`. The south-gate return cost fell from 141 calls and 534,569 triangles to 130 calls and 497,996 on landscape. No camera change. The whip-maker portrait is identical in triangle and draw count and the two images still have normalized JPEG RMSE 0.0040. The difference images show activity at the courier and highlights on the palms. Inspect the faces carefully for silhouettes before attributing the difference to the buildings. For the moving load, switch `--q nocull=kits` on and off at `46b5341`. The pictures through the arch include a shadow pass and the full post chain. All captures used desktop Chrome. Recheck the actual device.

The perimeter at `6c04620` retains the pier volume inside the battered stone below its cap and behind both recessed openings. Its first 80 checks cover west movement, camera volumes and carried equipment as well as the lesson and mounted route. See [the separate wall comparison](look/story.md).

## The arch at night

The [left turn and returning sun](look/critic/r21/README.md#looking-back-through-the-gate) both fit the borrowed landscape phone guard as of `448a7f5`. The tighter test uses the boxes of influenced vertices, including both sides of moving joints and both LODs of the Singer. The detailed gate view at the next bank pass has 14,397 triangles and ten draws of headroom. Hold that line as the plants, market, gear and light change. The new `proof/bank` looks up the step, along the surface, across a held fan in two stages of a gust and under the stall. Check it with `proof/water`, `proof/grove`, `proof/wade` and `golden/well-pool` against the [visitor's concerns 3, 6 and 7](look/critic/r18/visit/report.md).

## The water carrier’s way

[Ten treads, six patches of runners, the wet bank and the cost of the crowd](look/critic/r22/README.md). §§4.2–4.6, 6.1–6.8. Compare the first attempt at the landing under a low camera with a walk in both directions. The first collision solution stopped the capsule despite the apparent low rise. Drive the Rapier character through the finished version at three update rates. Walk back through the gate to see the shadow cost of the new shoots. The clothing index in `e8699ad` belongs with §§1.4 and 7.10–7.12. Its commit subject cites the dust section in error.

## Setting down and pouring

[The water seller and the market floor](look/critic/r23/README.md) · §§2.4, 4.3–4.5, 4.9, 6.7 and 8.2. Check both static and moving contact at the well. A vessel can reach its correct position and point the wrong way. Track the foot as well as the outlet of the serving jug. Both camera sizes found a minimum clearance of 41.5 mm after the wrist change.

### What the oil reaches

[Light on the serving hand and the drying rack](look/critic/r24/README.md) follows the clay from the turned wheel through the inside of a drinking bowl, the first ring on the water, and a late shift in Lastwater. The light uses the actual glass centres. The town and actors read the same radial visibility maps. The second light on Nettle’s rack brought the west return to 174 draws and 639,524 triangles on the landscape phone tier. The lamp can warm a passing hand, though the hand does not cast a new shadow into the oil map. Check real handset frame time on cold approach. Keep the two camp slots independent and the bowl’s surface bound to its own profile.

### The captain at eye level

[The missing diamond and the Pulpit Key](look/critic/r25/README.md) · §§5.9, 8.2 and 11.9. Compare the helmet and the shape of the shoulder in the same flat light, then look back from the returning road. The brass ring and its leather remain aligned across 150 attack poses. The staging resolves the fit of the plate and the award on defeat. Use the night and daylight passes for motion and pressure. Red Gate still shows a hard cut at the cliff base and a dark road at night.

### Ten seconds under control

[The Cradle, the Glass Flats and the return from the Sink](look/critic/r26/README.md) · §§4.4, 5.9, 9.1b, 9.5 and 11.9. Compare the instant the whip becomes available, the instant the storm chooses an arm and the instant a peak breaks free of the skyline. The new motion option records thirty paired frames per second and the controls for every simulation tick.

[Ten chapters with controls](look/critic/r26/crossings.mp4) · [Matched photographs, costs and input traces](look/critic/r26/README.md). The recorder checks contiguous input, paired pictures and accidental camera holds. The film checks H.264 timing, chapter starts and 3,000 decoded pictures. The ten-second takes still need scrutiny during the first caravan pass, the turn over a pale shell, the Singer dive and the shift in light over the Sink. Red Gate uses a common band of iron dust across both the terrain and cliff shader, with the same travel width under the arch.

### Changing light over the Cradle and Sink

At `81eb9d5`, moving the sun during the return from the Sink could redraw the whole plateau in one frame. The old map took 56 calls and 928,738 triangles in the new integrated zone. The §1.4 and §2.1–2.3 change uses one static depth mesh on the phone tier. At 724 m across and 2048 texels, the simplification allowance is 35.35 cm in world space, adjusted for each mesh's scale. Each reduction starts from the original survey. It leaves the eye, collision, rising mountain, near shadow and desktop map on their own geometry.

The first attempt reused the distant visible mesh. It still cost 56 calls and 300,732 triangles, taking a wide frame at the Sink to 890,823. The final cut uses one call and 73,283 triangles. Here are peak submissions over the recorded controls, including refreshes. Peak submissions can occur on different ticks. Each sample describes the most recent render at that simulation step. Repeated samples do not imply additional renders.

| Ten seconds at the phone tier | Original calls / triangles | Revised calls / triangles | Input samples outside 184 / 671k, before → after |
|---|---:|---:|---:|
| Cradle portrait | 177 / 1,408,912 | 122 / 553,457 | 302 → 0 |
| Cradle wide | 190 / 1,478,832 | 135 / 623,377 | 302 → 0 |
| Sink portrait | 147 / 1,355,253 | 92 / 499,798 | 342 → 0 |
| Sink wide | 199 / 1,519,913 | 144 / 664,458 | 342 → 0 |

[The pool paving and north tent, before above and after below](look/critic/r27/light.jpg). Of 70 matched views the largest normalized JPEG RMSE was .03222 at the portrait well. Some ground in the foreground gets more sunlight. The shadow of the roof, the gaps in the canopy and the courtyard still read. At First Sight the upright stone and slope shadow remain, RMSE .00761. The largest change during either scripted crossing was .01089 at tick 65 of the Sink. In all four runs the largest absolute change in a player or camera coordinate was below 0.000000001 m. Fourteen focused checks passed. The depth mesh costs a build-time reduction and extra memory. Cold start, throughput and temperature on real phones remain unverified.

Compare `--q nocull=plateau` to the default with `node tools/look/lenses.mjs --session valley --views p,l --profile --out shots/valley reel/cradle reel/sink golden/well-pool golden/first-sight golden/the-pulpit golden/erg-from-above golden/boss-dusk`. Use a different output directory for each version. The five reference views are separate from the two playable routes. The comparison precedes subsequent changes to the riding camera.

### On the Singer's back · §9.5b

[Old and revised riding view](look/critic/r27/saddle.jpg). At tick 240 of `reel/cradle` in portrait the camera sat 25.29 m from the boots, with a projected 1.7 m upright spanning only 29 px. Setting the travelling arm to 8.1 m plus pivot, framing and clearance puts the lens 9.56 m from the boots at that tick, a 95 px span. Read the rider's turn inside the protective comb. When the nose rises above the saddle the arm can extend by another 10.85 m. At the high point the head stays in view in the narrow vertical field of phone landscape. The frame does not turn a steering input for the rider.

The first close arm failed all six descent cases on pitch acceleration. The revised camera eases back into automatic pitch after a look or handover and anticipates the drop as the head falls through the next bend. Local clearance retains priority. Both orientations completed 600 ticks without a hold. Twenty-five Singer checks passed with their existing limits, including launch, descent clearance, leap, first person and the 120 Hz relay. During the deep dive the rider can still appear to cross bare sand ahead of the breach.

### The saddle goes under · §§5.9, 8.2

[At seven seconds before and after, the breach a second later, then the outside foot on the Razor](look/critic/r27/dive.jpg). The moving sand on either side is sampled from the actual bend in the spine. The central line stays open where the rider skims. Each thrown grain keeps its launch velocity while the animal turns or breaches. Slide turns shed a much shorter fan to the outside. Both share the attack spray buffer. The combat front gets first use of it, and a reduced motion setting cuts new travel spray by three quarters.

The near crest can still cut through the bank on a steep face, particularly on the right at tick 420. In portrait that view changed from 63 draws and 290,638 triangles to 64 and 294,478. The banks draw with the existing wake for both light and colour. The high frames remain below the browser limit. Both orientations ran 600 ticks at the Cradle and the Razor without a hold. Twenty-one wake, throw and skin checks passed. Run `node tools/look/lenses.mjs --views p,l --pair --profile --out shots/backs reel/cradle reel/razor` to check the transition.

### Passing the Kettle String · §9.5b

[The same pair of frames at ticks 390 and 442](look/critic/r27/passing.jpg). The original is on top. Letting the last camel hold its course cleared the first frame but still put the eye inside the next pack, middle row. On the bottom, each animal takes account of the runner's closing speed and likely position at the pass. It looks up to one stride across the road, checks the shoulder and holds the chosen side through the pass. No change to the camera or visibility mask.

In the new portrait replay all 600 movement vectors, look deltas and feet positions matched the input tape of the first row. The maximum camera difference was below 0.000000001 m. The regression in `test/string.test.ts` interpolates a compact survey of the camera and feet within 5 cm. At 60 Hz the closest horizontal distances to a pack animal’s centre were 1.31 m from the eye and 1.86 m from the boots. None of the head, cargo or chest probes crossed the view of the courier. Twenty-two checks passed, including a low pier, passengers at three frequencies and the guard in the foreground. The cairn to the right of the new opening still reads as a stack of blocks.

Run `node tools/look/lenses.mjs --session caravan --out shots/passing --views p,l --pair --motion --profile reel/wreck`. See `195.jpg` and `221.jpg` in the portrait frames.

### Threadneedle in the sun · §§5.4–5.8, 2.5

[Three versions of the same crossing at ticks 120, 200 and 240](look/critic/r28/eye.jpg). Top row shows the old hoop. The next row has the undercut shoulder, flared foot, eroded beds and local occlusion. It looked almost black. Casting down through the grip found the reason. The visible face was at 31.5594 m while the solid surface was at 33.9132 m. Both natural arches had their faces turned inward. With the outside facing the sky, mean baked occlusion on the new span falls from .959 to .182. The bottom row uses the same sun, palette and lens. No change to exposure.

The step where a missed slide leaves the rider has its original inner triangles. The first version had moved the courier about 28 cm and sent the landscape camera 1.34 m in one tick. After the correction, maximum steps over the 136 samples were .657 m portrait, .508 m landscape and .507 m desktop. The least clearance was .132 m. The visible and physical surfaces agree within .001 m under both grips. The eye has 4,320 triangles. Fifty-two tests passed across route, Rusk, lash and save cases. The geometry changes the solid world stamp from `03581f64c3a1fb64` to `dea19675e15f5f68`. [Existing progress and named rests](SAVES.md) survive the change. Patience starts at the pen and the Sleeper on its ledge.

Run `node tools/look/lenses.mjs --session eroded --out shots/eroded --views p,l,d --pair --profile proof/threadneedle reel/razor reel/gate golden/erg-from-above`. Keep the turning camera in the test even when the downhill route is clear.

### The drovers’ run · §§4.9, 7.11, 8.4

[Windward approach and the way back](look/critic/r28/bells.jpg). Two pegs on each shoulder sit at depths measured on the new stone. Old saddle silks split into narrow tapes beside a pair of hollow bells. The cloth bends with the same wind as the approach stakes. The broad strips take their border from the awning loom. At the edge of the shadow the sky shows between the loose ends.

A crossing above 9 m/s through the middle 13.4 m of the eye sets the pair swinging. The heavier tongue strikes first and its answer comes 128 ms later from the other side. Crossing backwards reverses the impulse. The foot route, crown, outer pier and a jump in position from loading a save stay quiet. Hask’s timed run and the story slide keep their original conditions.

Both 600-tick Razor runs crossed in a slide at tick 320 at 23.13 m/s. At 330 the two rotations measured .189 and .067 radians in both views. Peak work across the runs was 159 draws and 461,771 triangles. Fifteen tests include both directions at three tick rates, actual pegs and rings, return to rest and synthesis. Run `node tools/look/lenses.mjs --session silks --views p,l --pair --profile --out shots/silks reel/razor`. Check `sequence[].bells` and listen for the two pitches on the return from the crest. The small stone marker at tick 580 still needs a broken edge.

### Markers on the two ridges · §§4.9, 5.9

[Old and new at First Sight, then on the traverse](look/critic/r28/stones.jpg). At tick 480 the new slabs have broken rims, closed lower faces, seams in the chert and striped pennants. At tick 580 the same cut replaces the loose boxes on the side of the dune. Eight markers passed a vertical support check through the centre. The unused random values in both layout streams agree, and the solid stamp remains `dea19675e15f5f68`. Thirty-seven checks passed with the wreck and Erg routes.

In both browser phone layouts the Wreck and Cradle replayed to within .000001 m of the preceding routes. In the Razor run both crossed at tick 320 with the same position and speed. The first difference in steering came at tick 344. Both choices appeared in earlier takes. On the return around the pier the largest distance between two respective camera positions was 1.36 m, settling to below .023 m by the end. Maximum step within one take stayed .443 m in portrait and .410 m in wide. Across the six replays, peak work was 159 draws and 626,712 triangles. Reproduce with `node tools/look/lenses.mjs --session markers --out shots/markers --views p,l --pair --profile reel/wreck reel/razor reel/cradle golden/first-sight`.

### Age on Old Clatter · §§4.9, 7.5–7.8, 8.3

[The lash, break, loose plate and recovery](look/critic/r28/nacre.jpg) compare two playable takes. The upper row lost the shell against the sunlit sand. The lower has radial stains in each plate’s own surface coordinates. A wet blue-green cleft reflects copper at a grazing angle. Old growths on one side stay attached to the same plates after a break. The gills open into individual pleats around the same strike point. Both views kept the opening, 240 player HP and 2,261 HP on the boss at the end of the take.

[These are held poses](look/critic/r28/mask.jpg). Top row has the first change to the shell, bottom row adds the recessed eyes, chipped brow, short mouth combs and mantle folds. The two small eyes turn out and one is clouded. The pupils narrow with attack commitment. The full model went from 30,176 to 32,458 triangles. The new plate test checks every referenced vertex and its valve coordinates before following the detached mesh at 30, 60 and 120 Hz. All 20 Clatter checks passed, along with type checking. Across the 600-tick takes, the peak was 124 draws and 519,115 triangles in portrait, 150 and 654,994 in wide. The shell still clips the left side of the frame as the courier completes the turn over the wake.

Run `node tools/look/lenses.mjs --session clam --out shots/clam --views p,l --pair --profile proof/shell reel/clatter`.

### A second edge to a hit · §§9.2–9.3, 8.2

[The departing tooth plate and the joint taking the bolt](look/critic/r28/chips.jpg). Small flecks remain in the dust pass. Larger, opaque pieces turn individual facets into the light. At the shell break 17 pale and dark chips leave in the direction of the strike. At the glass fork 13 narrow flakes scatter from the joint, reaching 41 visible in the following combo. A thicker wedge comes off a stone hit. A sweep over the length of each step catches even the thin wall in the test at 30, 60 and 120 Hz. Each piece can bounce once. Only 44 fit in the shared draw, and reduced motion clears it.

In both 600-tick Clatter takes the remaining health was 240 for the courier and 2,261 for the boss. The highest wide measurement was 151 draws and 654,994 triangles. In Glass the opening still came after the same fork at 92, the first three weak hits landed at 212, 235 and 265 in both views and the courier kept 435 HP. Peak wide work was 145 draws and 528,013 triangles. Twenty checks passed across fragments, sand and signals. The plateau and the walking mountain still need separate measurement on a live phone. Check `sequence[].chips` with `node tools/look/lenses.mjs --session flakes --views p,l --pair --profile --out shots/flakes reel/clatter reel/glass`.

### Clear of the pass trestles · §9.5b

[Approach and charge, before above and after below](look/critic/r28/gate.jpg). At ticks 102, 158, 172 and 176 follow the raised arm and the white clasp under the pennant. The lens used to enter the timber cross and look through a dissolving brace at the precise moment the player needed to judge the throw. The two ends of each stage now share their post centres with the orbit calculation. The view eases in near the posts. It can still pass under the deck, look down from the grapple point or take a shorter physical hit. The solids, timing and grip positions are unchanged.

From ticks 85 through 218 the largest eye displacement per tick fell from 1.770 to .394 m portrait and 1.071 to .568 m landscape. In stage coordinates the eye spent 49 and 16 samples inside the rectangle extending 1.85 m and 1.04 m from the centre. Both are now zero. A separate roll into the opposite wall still shortens the arm rapidly at 488 and 490. Both full takes ended with the unseat earned and health 535 against 3,074. Maxima in the browser phone layouts were 130 draws and 431,243 triangles in portrait, 156 and 556,635 wide. The 70 focused checks and type check passed. Physical phone feel remains open.

Run `node tools/look/lenses.mjs --session trestles --out shots/trestles --views p,l --pair --profile --motion reel/gate`. Keep both 300-frame pairs and the 600 samples per layout.

#### After the throw

On the next roll the pivot itself travels 4.8 m. Forecast the remaining travel on the same speed curve as the motor. Once the roll ends, the next direction belongs to the player. While rolling, the lens can ease toward an anticipated collision, but the actual sweep remains authoritative.

On the Gate tape at ticks 475 to 504 the largest move per tick dropped from 1.194 to .744 m portrait and .845 to .690 m wide. The players still pulled Rusk off, rolled through the counter and kept 535 health against 3,074. In a separate wall test with 80 ms of turn acceleration the largest eye speeds fell from 56.52, 56.26 and 57.10 m/s to 52.28, 53.08 and 54.54 m/s at 30, 60 and 120 Hz respectively. All 78 focused checks and type checking passed. Repeat the turn by hand, especially with reduced motion.

### Grit at the boot · §§8.2, 9.2

[Red Gate at 54 and 101, the Salt Road at 330 and 390](look/critic/r28/heels.jpg). Compare the flat edges across the ground in the first row with the low dust and prints below. Each kick starts at the boot pressing the track into the road. The foot and its print face the same way, even when backing away from a charge. Grains fall under gravity while an uneven sheet of fines follows the wind. The old round puffs on a stride and roll could hide a heel. The first thin pass almost disappeared. The second makes the kick wider, feathering the bottom over the contact. Hard crust carries less than sand. Reduced motion keeps a single veil and leaves out the flying grit.

Run `node tools/look/lenses.mjs --session heels --out shots/heels --views p,l --pair --profile reel/gate reel/wreck reel/razor`. All six took 600 ticks each with zero holds. Maxima across the three were 129 draws and 430,689 triangles in portrait and 159 and 573,286 in landscape. Rusk landed in both runs. The 43 focused checks and type checking passed.

### The grounded fork · §9.5b

[The old lock above the new one](look/critic/r28/charge.jpg). On the third frame the player has already made the correct sidestep and the vertical strike used to happen entirely offscreen. The caster now offers the actual committed ground joint to the lens, until the delayed fork has finished. Leave the body in reach and allow the far branch to run over the edge on narrow screens. Ease the view back to the opening as soon as the charge is spent. A look or a held cast takes over immediately.

With the left and right frame edges at −1 and 1, the mark at tick 165 moved from −1.32 to −.67 in portrait. The palm, courier and caster were at .11, .36 and .51. In landscape the mark stayed at −.46. Both took the first weak hit at 212 with no damage to the courier. At tick 600 both still had 435 health. The 123 focused checks, including both sidesteps on four layouts, and type check passed. Run `node tools/look/lenses.mjs --session fork --out shots/fork --views p,l --pair --profile reel/glass`. Check the last pulse again at 177 and 182.

### The live channel · §§2.11, 9.2–9.3

[Three versions at the same contact](look/critic/r28/fork.jpg). On the left the old flat stroke drifts away as the palm falls. In the middle it follows the moving socket but the sky still looks like a cable. On the right the descending channel splits twice, with narrow tips ending in air. One white centre reaches the mark. A short cool spill catches the near salt and glass and fades at five metres. This moving light has distance and normal falloff but no baked visibility field. Use it in the open. With flash off the spill disappears. Reduced motion also leaves off the small forks and contact spray.

The shape subdivides at ignition in a frame fixed to the channel. Only the width turns to the lens. One mesh still handles the gold Listener notes and the live blue discharge. On the ten-second phone-layout replays the joint stayed fixed, the first weak hit landed at tick 212 and the courier kept 435 health. The peak was 124 draws and 366,472 triangles in portrait, 145 and 529,075 wide. All 108 focused checks and type checking passed. Repeat `reel/glass` at 101, 126, 150, 165, 177, 182 and 225. In the wide view at 177 look for the second ground branch after the vertical channel goes dark.

### Weather over Glass · §§2.11, 9.2–9.3

[West, east and south](look/critic/r28/storm.jpg). Each row starts with a different player decision. In the first column the near stroke reaches the selected tip 5.45 m above the salt. On the right a second strike falls 63 m away. The first trial looked cut from a ruler up close. Spacing the channel points more closely near the tip keeps the last elbows. The 112 m channel shares a mesh with the Tyrant and Listener. It yields to a full pool and disappears with flash turned down to zero.

Run `node tools/look/lenses.mjs --session weather --out shots/weather --views p,l --pair --profile proof/ground-west proof/ground-east proof/ground-south`. These six staged views start on the strike step with the cores already fitted. Use the real key and lever interactions, check the 2.4 s delay and quest completion, then request distant weather. All six hit their own tip and finished. The largest sampled flare took 140 draws and 415,530 triangles in landscape. All 40 focused checks including reload on all three branches passed, as did type checking. The bright featureless shaft still needs work in these views.

### A hollow in the instrument · §§4.9, 5.9

[East with the key in, lever pulled and stroke overhead](look/critic/r28/rod.jpg). The white cone in the first row had hidden the seated core. Below, a fork of local lightning glass returns to the same point, leaving a window through to the tower. Six bronze straps feed into the foot. Pull the wrapped grip through .73 radians to uncover the charged piece in front. Reduced motion sets the grip immediately.

Repeat the three staged `proof/ground-` cases above at dusk. Six views, six completions. The brightest impact now reaches 140 draws and 432,438 triangles in wide view at the south rod. The original cylinder still owns the floor. Mesh tests measure the highest point and fire a ray through each gap and both arms from the approach. All 43 focused checks and type checking passed. The wait before discharge is still hard to follow from behind the instrument.

### From the lever to the tower · §§8.2, 9.2

[Waiting on the west circuit](look/critic/r28/wire.jpg). The first lead was a one-pixel line that disappeared under the steps. The flying sparks used a different path. The new circuit rises to the exposed sleeve above the steps. Sparks and the front of the wire share that curve. Standing right behind the lever still hid most of it. Two more strands now pick out the open fork as the charge climbs to its tip. When they meet, the bolt falls. Reduced motion keeps the steady paths and removes the winding strands.

Repeat the six `proof/ground-` views, including the halfway point and the last instant before the flash. All six finished on the selected side. Between the first pull and contact the wire still uses one draw and increases the cost by 900 triangles. The test set covers each socket, both arms meeting the tip, charge on core insertion, reduced motion, restore, weather and the shared effects. The event still takes 2.4 seconds and never takes control of the lens.

### A way out of the well · §§2.3, 4.9, 5.9

[From the Cantor’s doorway to the keeper’s rope](look/critic/r28/keeper.jpg). The upper row is the real exit before the pass. The prompt was the only clue against a blank wall. Below, the warm shaft of light reaches the chamber floor in front of the rope. Three lays of worn hemp run through the grille. Each room now has a line cut to its ceiling. The wheel, tread and wall fittings all clear the walk.

The first walk stopped at a visually open door. Setting the Cantor flag directly in the test had bypassed the load hook that removes the solid door. The new walk starts with that hook, 4.6 m on the Cantor side. Both layouts stop at tick 145 and press the climb control at 165. Each reaches the surface and starts the wake. The first grille kept the distant mural visible. Giving it the bounds of the hoist cut the close portrait view at 160 from 238,891 to 179,412 triangles. The full Sink replays have 600 inputs and no holds. Maxima were 92 draws and 500,999 triangles in portrait and 144 and 665,279 in landscape. The 121 focused checks and type check passed. On the preceding integrated build at `5902299`, a clean checkout passed all 1,059 tests in 113 files and built with the 5,279.38 kB kit warning.

Run `node tools/look/lenses.mjs --session hoist --out shots/hoist --views p,l --pair --profile proof/keeper-walk proof/keeper-mark reel/sink`. The last mark and landing are separate staged inspections. The bed is still bare in this version. The climb uses the existing fade.

### Under the pillow · §§4.9, 8.2

[Before, the lifted pillow, and the divided flame](look/critic/r28/bed.jpg). Reading the keeper’s mark describes fine blue dust and a rope that has seen many replacements. The stand went through the pillow and the old brass disc had no interior. A wall arm now keeps the flame at the existing position. A folded cover hangs clear of the bench. The front lip of the bowl catches light over the last of the powder. Check the short blue patch between the linen and the turned front edge. Split the shared flame at the bed of coals, move the outer tongues at different speeds and stop the flame movement under reduced motion.

Run `proof/keeper-mark proof/keeper-walk reel/cantor` with the same options. Both read-button presses returned the clue, both walks made the surface and both fights passed the silence. A browser run caught a reserved name in the fabric shader. All six captures on the corrected build had zero errors. The 64 focused checks include the front sightline, the bracket clearance and both exits. Type checking passed.

### The Cantor answers with the same four signs · §§2.11, 9.2, 10.5

[Before above and after below, on the same four beats](look/critic/r28/voices.jpg). The finer strands kept the mask clear but the four replies read alike. Repeat the actual cuts in the chime rack and the road towers. Show the folded dune, ribs, split glass and high peak in turn beside the wrist. Project the last glint onto the wet pavers with the same centre and radius. This reflection approximates the rim and light. It has no letters or dynamic occlusion. Let broken stone scatter the colour and keep the fifth beat entirely empty. Quiet movement omits rotation and the secondary arcs. Either reduced motion or zero flash leaves the paving dark below the reply.

The second low seal almost touched the courier’s head when the hand folded. Check the wider offset at 135 and 149, the last dim cut at 169 and the empty hand at 193. On both layouts the notes started at ticks 0, 44, 87 and 130. The chest opened at 205. Three hits landed at 260, 283 and 313 and the courier finished at 415 health. The 600-tick takes had zero holds. Peaks were 65 draws and 318,862 triangles portrait and 66 and 344,888 wide. Run `node tools/look/lenses.mjs --session signs --out shots/signs --views p,l --pair --profile reel/cantor`. The 46 focused checks including three tick rates and type checking passed.

### The pressure at the Sink · §§2.3, 9.2

[The two fronts at ticks 451, 461 and 475](look/critic/r28/cry.jpg). In the first trial a perfectly smooth lip looked painted onto the sky. The lower row breaks it up and lets more of the cloud light through. The cry leaves the jaw 323 metres from the lens on this approach. The mountain keeps turning under it. A second front catches the light as the first clears the frame.

The composite reconstructs a world ray and bends distant samples near the tangent of an expanding sphere. Check depth at both ends of the bend to keep foreground objects steady. This approximates refraction in the air, with no new draw call. It adds pixel work during the cry. Measure that on a phone. Disable it on reduced motion and at zero flash. The later combat roar has no such effect.

Run `node tools/look/lenses.mjs --session cry --out shots/cry --views p,l --pair --profile reel/sink`. Inspect the release at 444, the old crest at 475 and the new position of the mouth at 528. The first cry stayed at (117.07, 170.65, −152.90) while the mouth moved 32 m west. Both 600-tick passages had no holds, 535 health and the storm. Peak browser submissions reached 92 calls and 500,865 triangles portrait, 144 and 665,145 wide.

### The lights above the Sink

[West rim, broken cap and the slide between the posts](look/critic/r28/rim.jpg). The upper row is the original surface. Six capital stones cracked along different beds. The other three still carry open bronze cages around a lens bright enough to guide the way out after sunset. §§4.9, 5.9. Keep the original nine footing cylinders in order. Each coarse shadow profile uses 56 triangles. The first cut let a broken edge turn back through the metal, now checked at every flute in `test/sink-rim.test.ts`.

`proof/sink-rim` samples five ordinary views in daylight. The 600-tick `reel/sink` returns through the same ring at sunset in both touch layouts with no camera holds. The lamps brought peak submissions to 92 calls and 504,083 triangles in portrait and 144 and 670,119 in landscape. Only 881 triangles remain in the wide shot. Profiling found the entire underground hall mesh in that frame.

### Shade starts below the landing

[Same descent before and after, then the prompt and the actual stair](look/critic/r28/threshold.jpg). §§1.4, 10.4. The basin floor reaches −25 m outdoors. An expanded room box darkened the sun, hid the slide and lit a lantern there. A separate 40 m test submitted all 54,208 hall triangles and their fittings throughout the wake. Follow the dungeon's crossing state for both. Fade exposure back up under the rope transition. Restore lids, slabs and the spent trap on entry, including a saved return to a deeper chamber.

The new `proof/sink-step` takes the north bank at a run and pulls back to brake. Both layouts showed the prompt from tick 95 to 226 and the landing by 248. Letting go late instead carried the courier right across the basin at 21.3 m/s. At tick 170 the braked run stands 25 m below datum with underground exposure at zero. By 290 exposure is .97 and the gates are in view. The slide still ends over unbroken sand in this comparison.

Ten paired checks also covered the rim, keeper walk, keeper mark, Cantor and Sink. Peak `reel/sink` submissions fell to 89 / 449,707 and 141 / 615,743, including sun refreshes. The light from the carried lantern disappears earlier on the return. At tick 65 the portrait JPEG changed by .0320 normalized RMSE, falling to .00091 at tick 240. Both ten-second fights and both wakes kept all 600 controls with no camera holds.

### The stair seen through the sand

[Same braked run before and after the screen](look/critic/r28/stair.jpg). §§4.3, 5.9, 8.2. The lowest patch of the funnel lies a stride east of the pin. Beneath the four leaves are a lining, a stop and sixteen descending treads. The sand mesh falls away under the iron when the fourth Voice opens the Sink. Its surveyed surface still supports the courier. No change to the saved solid world. Use the prompt to go below under the existing fade. The stair glimpsed through the bars is scenery.

The screen follows the bed even where the sand has slumped. Wide openings on the first pass left a boot over empty air. Woven straps now cross beneath the main spokes and the old copper shows through at worn edges. Releasing movement lets the sole catch on the iron. Keep pushing through to carry speed. The latch remains usable in every facing on the screen. Outside, turn back to use it.

`proof/sink-seal` samples the same north-bank mark in Chapters VII and VIII and checks the cover, sand and interaction agree. The opening burst still hides most of the iron for a moment. Both `proof/sink-step` takes stopped at the grate with the prompt on tick 145, then arrived on the real landing by 220. With the grate filling the view, a near shadow and colour pass added 29,944 submitted triangles in two calls. The return from below stays at 89 / 449,707 and 141 / 615,743. The iron is behind the camera. Forty focused checks passed, including the released, through and buried crossings at three rates.

### Through the iron

[The first break from the same mark in late light](look/critic/r28/drain.jpg). §§8.2, 9.2. The previous dust burst hid the opening. The terrain now withdraws from the centre out over 1.21 s. Heavier grains leave the bank on a short arc and the finer dust falls through the bars. A saved return has no first quake. Reduced motion skips both the withdrawal and the spray.

`proof/sink-seal` jumps chapters at the mark to show the cue. The draw fraction at the three samples was 0, .154 and 1. The first cloud fit the existing particle pass, adding 82 triangles at the middle landscape frame with no new draw. Both `proof/sink-step` runs stopped over the screen and continued to the landing. 38 focused checks passed.

### Sand follows the broken summit

[The break at 3, 4, 5 and 6 seconds](look/critic/r28/fall.jpg). §§8.2, 9.2. The chips hung like beads against the sky. The largest now release sand from their ballistic paths every .128 s. Inherit the speed at departure, then lose it to drag and the local wind. Three samples through each packet give the sun a broken, brighter edge. The first take overlit that rim and made the fragments look like comets. Narrower wakes keep the eye and empty sky readable as the body rises. Fade at the near lens and clear on a reset or reduced motion.

On `reel/sink` a single extra transparent draw peaked at 764 triangles among the photographed frames. This also costs texture reads and blending in the overlapping dust. The highest whole-frame samples across 600 ticks were 90 / 449,805 portrait and 142 / 616,033 landscape. Both retained player control. Tests compare the same release positions at 30, 60 and 120 Hz.

### Breaking the shoulder into shale

[At rest, in the fold, on the catch and up to the crown](look/critic/r28/shale.jpg). §§4.3, 8.2. Watch the bright paint on the tread and the square grid in the top row. The released skin now breaks around 169 seeds. Warp the partings twice, chip the lip at two sizes and lay thin salt seams across them. Use the deepest cuts in that same relief for the blue light. The first take lost the signal, the second lit almost every footprint. Give the light to the vertical faces and let it rise with compression. The flash control scales the change. The live grip and the brace keep priority.

A single 512² RGBA map with mips costs another 1.33 MiB. Replacing the sediment sampler on these blocks freed three noise reads in the vein pass. No extra draw calls. In `reel/shoulder` both takes crossed in 600 ticks with no holds and 535 health. Peak submissions were 128 / 412,787 and 162 / 560,750. The stone and lens suites passed 43 checks.

### Keep the bottom of the cut in view

At the [last step above the grate](look/critic/r28/stair.jpg) the 7.4 m drop could put a displaced point outside the cell bound derived from the original survey. The view can hold still while this happens. §1.4. Include the maximum withdrawal of the sand in the fitted box on every snap, only where the half-metre and one-metre cells touch the hole. The vertex shader reads the same three constants. The covered, draining and open views pass, as do both moving descents and wakes. The new portrait and wide `reel/sink` peaks stayed at 90 / 449,805 and 142 / 616,033. The bounds, stair and lens suites passed 48 checks.

### From the underside of the grip

[Looking up from the band, holding the line and seeing the next two holds](look/critic/r29/cap.jpg). §§4.9, 8.2, 10.12. Five prisms grow out of each lip and withdraw into it as the courier approaches. Glints roll across the facets as the camera moves. The centre cap turns gold on the next legal cast. From below the cap mostly disappears, so its light also catches the split below it. After casting, keep the light at the held end until release even if another grip enters the sights. The flash control dims the glints and the pulse.

The 46 targeted checks include growth from the rock, the near fade, the full draw range and a switch of aim while the rope is taut. In both `reel/shoulder` takes the casts at 167, 323 and 411 led to the live prompt at full health without a hold or rescue. Up to 1,190 more triangles in the existing pass. Peak whole-frame submissions were 128 / 413,977 portrait and 162 / 561,940 landscape.

### What goes in the fifth cup

[At the end of the climb and the moment of contact](look/critic/r29/fifth.jpg) · [Hand, hollow and answering filaments](look/critic/r29/heart.jpg). §§4.7, 4.9, 8.2. The blue line used to pass through the empty throat. Four dark leaves now repeat the raised marks from the dungeon. The fifth stops short of a whole mark. Warm copper, a chased enamel bed and small worn heads hold them to the crown. At the strike, the Heart takes the last socket and the four stones answer in their own colours, 64 ms apart. One surveyed point drives the hand, cup and light. The first version shone like new metal. In the second, vary the wear and keep a highlight only on the rolled lips.

The `proof/heart` Continue followed the hand through the camera blend on both layouts. At 1.20 s the palm was 17 mm from the mark. At every sample from 1.267 s through 3.967 s its gap was below .001 mm. The stone stays lit in the real moving pass. The inlay stands under 10 cm above the full tread, less than one distant sun texel. Dropping only that detail from the shadow pass saved 3,131 projected triangles against the first revision. The combined crown added 3,099 submitted triangles net at the start of the close portrait view. The two 600-tick shoulder runs peaked at 128 / 413,353 and 162 / 561,316, with no camera holds. Recheck the bright split behind the courier as the hand comes down.

### The last heat in the stone

[Across the moving hand](look/critic/r29/ember.jpg) · [As the palm comes down](look/critic/r29/cool.jpg). §§4.3, 4.9, 9.1. The broad amber signal read from the gate but spread like paint at the player's feet. Split the near edge using the existing chips and grain. Leave a brighter broken centre, soot either side and the old signal beyond 135 m. Cool it as the hand descends, down to 45% at contact and 19% as the four threads take over. Keep the eye alive during the fall. A resumed fall has the same light.

No new draws or samples. This adds arithmetic and a screen derivative to the live body. Both orientations passed `golden/boss-dusk proof/mineral proof/heart reel/shoulder reel/sink`. The distant sunset differed by .000903 portrait and .000590 landscape normalized RMSE. The two 600-tick routes ran without holds. Peak submissions were 128 / 413,353 and 162 / 561,316 at the shoulder, 90 / 449,805 and 142 / 616,033 at the Sink. Thirteen focused checks and type checking passed.

### Read the room at a glance

[Desktop compass through the Undercroft](look/critic/r29/compass.jpg) · [Route and chart checks](look/ui.md#north-under-the-sink). §10.14. A fresh run showed the dunes under the player all the way to the Heart. Put the current floor in the same circle. Hatched ink outside the stone, stairs in brass, small blue beads on the rail. The west room stays out of sight until the wall opens. See the supply room appear and the old landscape return at the rope.

The floor survey uses the existing 2D canvas at the existing update interval and adds no 3D pass. Six desktop takes completed without a runtime error. The overland arrival at the Warden Hall matched the original frame pixel for pixel. Type checking and 51 focused checks passed.

### A broken note stays down

[Three orbits, two warnings and the fall](look/critic/r29/note.jpg) · [The instant of defeat, five and thirty frames later](look/critic/r29/break.jpg). §§4.10, 9.1, 9.3. The [actual descent](look/critic/r29/lost.jpg) showed a bright blue disc over the Echo. It was the generic signal on death. In its place leave one spark at the socket, twelve falling filaments and the brass rings on the tiles. The red circle under the courier in the comparison is the separate sand fall.

As the bell sounds, the broken hoops settle in the plane of the coming wave. Before three pulses they turn face-on. Give the Discord a second row of backward teeth, a red stone and a reverse turn. Cut the overbright first stone with a retaining strap and alternate dark facets. Keep the hover in world metres on both sizes. Damage, rhythm and reach are unchanged. Defeat cancels the Echo’s wave through the existing reservation.

`play/discord` hopped the wave at 415 HP on both layouts. `proof/watch-echo` and `proof/watch-echo-discord` use normal attack movement followed by a staged finishing hit at tick 300. `proof/close-echo` and `proof/close-echo-discord` are held studies. All ten takes passed. Peak sampled calls and triangles across those takes were 91 and 401,623 in portrait, 99 and 398,904 in landscape. The bodies have 2,648 and 2,768 triangles, each retaining its one skinned mesh. Type checking and 25 tests passed, including both warning planes, settled height, attack cancellation and live pulse timing.

### A break in the five leaves

[Hall sentry, before and after](look/critic/r29/keeper.jpg) · [Gilded Warden turning, opening and in motion](look/critic/r29/guard.jpg). §§4.7, 8.2, 9.1. The old guard gave the same picture facing either flank. Hang five curved leaves on one spindle and give the blocking side the actual guard angle. Fold the fan away from the live crystal in recovery. The free hand comes down like a bell hammer. Hammer marks, a broken edge on the enamel and a narrow reflection give the warm surfaces some weight. The second pass was too pale. Narrow the light, and let the underside go back to copper. The four raised signs reuse the spire and chime strokes.

Two failures in testing. During a rush the spindle stepped along the body direction, missing the block by up to .065 radians. In a live duel the weak point could also use the previous world transform. Move the spindle along its own bearing, update the skin before hit testing and solve the elbow after the chest blend. Running the turn through six poses at 30, 60 and 120 Hz kept the measured hand gap below .001 mm. In combat the shield faced the live angle and the vulnerable centre matched the gem to within 1 mm after the slam.

`proof/close-warden` and `proof/close-warden-gilded` hold the pose. `proof/watch-warden` and `proof/watch-warden-gilded` follow enemy movement with a staged last hit. The normal and gilded bodies retain a single skin each at 12,244 and 12,364 triangles. Eight takes, no runtime errors. Sampled peaks were 105 calls and 401,820 triangles in portrait, 119 calls and 409,890 triangles in landscape. Type checking and 82 focused tests passed. Verify the whole Loft separately.

### Make room for the fight

[Before, after and the threat on the right](look/critic/r29/loft.jpg) · [The last guard and the first note](look/critic/r29/chimes.jpg). §§4.7, 8.2, 10.4. At 1,014 s in the [desktop trip](look/critic/r29/README.md), the courier stood below the last Loft steps aiming at a Warden above her. Four blocks supported a fourteen-metre drop. The last space took a standing person. Size the supports by slope and overlap them with the slab. Move the start of the Cantor flight one metre past the lip to meet the sill. The same walking input went under the step at 30, 60 and 120 Hz before the fix. At all three rates it now stops clear, backs off and can also walk up through the third gate. Fifty-three tests across stairs, routes, recovery and world stamps passed. The stamp moved from `dea19675e15f5f68` to `5f6a7bfbf74ec45e`. [Earlier journeys](SAVES.md) keep earned progress. Rest locations are checked again, Patience returns to the pen and the Sleeper to the ledge.

`play/loft` starts at the lower turn with the five live quest enemies and a level 13 kit. Hold a line through the sockets, lock the Gilded Warden, dodge, turn and commit. On the original pass a bell filled the view at tick 145. Lift the whole board 5.7 m until the last kill, leaving the sockets in the floor and the bronze collars in the roof. All five joined combat. Landscape, portrait and desktop gave sampled peaks of 76/393,628, 76/413,091 and 75/418,746 calls/triangles respectively. The other guard still reached the courier with a rush from the right.

`proof/loft-release` stages four credited kills, a single remaining hit point and one attack input. In both phone layouts the quest changed to the first note by tick 38. The board was 3.0 m above its seat at 61, at rest by 90. Time the two lower stops to the end of the chain. The caption points to the rail. All thirteen sockets remain usable at their old times and coordinates. Nineteen focused tests passed. The release peaked at 153/543,951 in landscape and 103/387,022 in portrait. These are selected frames on the gameplay camera. The introductory hint and first area label come from staging with a fresh profile.

### Under the Singer’s crown

[The broken shelf, ribs and socket](look/critic/r30/wormgrave.jpg) · [Last climb](look/critic/r30/last-climb.jpg) · [Dune audit](look/critic/r30/README.md#through-the-moving-lens). §§1.4, 4.7, 5.2. Replace the cut cylinders in the near jaw with weathered ends and visible cavities. Give the socket one continuous arch, the grip a small woven marker and the tooth a shoulder and root. The ring and landing stay put. The shadow of a walker beyond a dune can still be visible. Test the camera pass against a row of the actual sand mesh and leave the caster alone. Nine poses in three sizes and 320 additional poses in the crossings matched with and without the test. See [the peak calls and triangles on all routes](look/critic/r30/budget.json).

### Leave the next bell in sight

[Same courier and lens under the beam](look/critic/r30/under-beam.jpg) · [All 13 stops](look/critic/r30/README.md#when-the-chime-is-behind-you). §§4.7, 9.5b. Aiming along the Loft rail at pitch −0.14 put the metalwork across the entire view. The first cutaway left isolated parts and their bloom in the foreground. Measure the swing at the body of each bell. Withdraw that casting and its glow together when it crosses the courier. Keep its lit seat and the next casting. Only the hanging pieces use the extra shader variant. The repeated camera coordinates, ordered interactions, 28 tests and type check passed.

### Underfoot across the ten crossings

[The pots at water level](look/critic/r31/pots.jpg) · [Three scenes and the depth field](look/critic/r31/field.jpg) · [Timing and controls](look/critic/r31/README.md). §§1.4, 4.7, 5.2. Contact should stay within an arm’s reach of the caster. Let a jug darken its own support, hold light in the tile, leave the near shoulder clear against the wall behind it. The half-resolution field occupies spare alpha in the first and last bloom levels. Reject samples across depth edges and project the tap radius with the live camera, including aim. Keep the energy low on the gold braid. A missed foreground test allowed 103 levels of a 255-level signal onto the high side of the step in the first version. The two directions now measure zero there. That synthetic control does not establish behaviour during a running pan, at the edge of the screen or on low precision drivers.

### The centre of Lastwater

§§4.7, 5.2, 8.2. At the turn from Fenn’s counter the lovely clay gives way to three visibly stacked blocks, bare poles and a square of uninterrupted brown. Read a working well from the material nearest the player. Compare the centre of `reel/market` from either side of the pole, the return through town and the first 30 seconds of travel. Preserve the walkable line, no new solid obstacles, clean water silhouette and open faces on both phone layouts.

[The revised crossing](look/critic/r32/day.jpg) · [Two-sided notices at night](look/critic/r32/board.jpg) · [Paid seal](look/critic/r32/stamp.jpg) · [Direction post](look/critic/r32/guide.jpg) · [Checks and conditions](look/critic/r32/README.md). Through `e0a17c7` the inlaid wheel, lower oil lamps, wrapped poles, slatted water cases and the kitchen are in the live town. The board shares nine silhouette drawings with the hand-held notices. Check the arm cutaway and the courier's face after dusk. Keep the heat and independent phone gates open.

### Crossing a bank on the Singer

§§4.7, 5.2, 9.5. In the [second leg through open sand](look/critic/r33/sunken.jpg), the rider sits on a patch of dune while the crest disappears beneath it. The journey on `554e66a` recorded (36.64, −6.74, 186.35) beside this frame, heading −2.787, no requested dive. Reproduce it in the ordinary surface ride. Check the common spine used for the rider, lash and drawn plate, the slope under the boots, a commanded dive, a breach, a rapid reversal and the released body passing under the shoulder. Keep the mounted camera outside terrain and the travel line unchanged.

[Surface replay and clearance checks](look/critic/r33/README.md) · [the same five ticks](look/critic/r33/landing.jpg). A late brake spoiled the fourth ridge and two wagon passes. Start the landing while the Singer still has room to stop and check the trailing tips just beyond the current camera arm. At 30, 60 and 120 Hz the plate stays under the boots on the surface and still travels underground on command. The three lenses missed the body on the camera ray through all 13 earlier crest poses.

### A sound high and a sound low at the Gate

[High, low and two recoveries](look/critic/r34/accents.jpg) · [Camera comparison](look/critic/r34/step.jpg) · [Across the road](look/critic/r34/step-wide.jpg) · [Results](look/critic/r34/README.md). §§4.7, 5.2, 9.5. A thin stripe of red stayed level through two different commitments. Give Rusk the cut end of his standard. The same hole on the camel is visible in a smaller piece of cloth in the hand. Raise the end at the final beat or bring it down to the boot. On a clean crossing carry the body across the knee and let the key knock against its fittings. In close melee the arm closes and turns to separate the shoulders. The camera checks compare steering yaw before and after. During the slide the two silhouettes can still meet for a moment. Check that a new player can pick the right movement with or without sound.

### The far heart and the lift

§§4.7, 5.2, 8.2. [Across the chest](look/critic/r35/across.jpg) · [The last two seconds](look/critic/r35/vent.jpg) · [The warning from the sand](look/critic/r35/rain.jpg) · [Shot measurements](look/critic/r35/README.md). Turning the stone and quartz together gives both ribs the white split to aim at. The light drains back through the facets before the next charge. Keep the eye clear on the ground as a delayed fall rises around a stationary archer.

### Red Gate · the toll on the wall

[Wall studies](look/critic/r36/toll.jpg) · [Night](look/critic/r36/wicks.jpg) · [At the saddle](look/critic/r36/line.jpg) · [Up to the roof](look/critic/r36/shoes.jpg) · [Test notes](look/critic/r36/README.md). A white animal initially passed through a real one. Raise the long string above the night charge and let the cliff weather the mineral colours. At `e9ba6cf` the grapple ring sits over a riveted plate, with a pair of lamps under each beam. The little pools around the feet stay put when the sun moves. In both phone layouts the roof run still earns the unseat and the close exchange still clears the first two cuts with full health. Check the high line and the painted wall against a human player’s orbit through the turn.

### What lies beyond the Razor

[Over the western bank](look/critic/r37/README.md) · [Ride and campaign](look/critic/r37/road.jpg) · [From the legs to the ledger](look/critic/r37/ending.jpg). The journey on `ce7a72f` brought the courier through the new Gate and over the right rib on touch. On `bd2b9dd` the saddle clears a fast climb on the western bank. Coming out of it, the viewer gets empty sky at the turn, then a wall across the centre. Use that space to show the direction of the wind and the following shoulder. Preserve the long look down to the storm and leave the path unaltered. Keep the four credited bends, the sight of the high Voice on approach and a clear approach to the saltcutters.

[The turn in motion](look/critic/r38/turn.jpg) · [Portrait road](look/critic/r38/wind.jpg) · [Two seams](look/critic/r38/bridle.jpg) · [The route test](look/critic/r38/README.md). At `22502b1` three bridle cords meet one line. A fixed distance from the peg to the centre of the sail had allowed 13 cm of stretch. Holding the knot instead keeps the line taut even when the wind lifts a corner. The replay measures the closest edges of all six kites on every riding tick. The full Cradle replay passed in all three layouts. Try taking the turn before the compass changes, then miss the line and double back across the ridge.

### The cutting edge

§§4.7, 9.2–9.3, 10.12. The flat red line at Clatter and Greyfin follows the visible width of the blade. The contact test also accepts a player's foot centre 28 cm beyond each side and 42 cm beyond either end. Preserve that test. Bring the footprint of the warning out to the full sweep. At the approach to the Razor show the direction in a pair of creases that come together ahead of the rising shell. Compare the dry slope and the pale salt road with flash and bloom disabled, and keep Rusk's pennants and the Cantor's music distinct.

[Two edges at noon](look/critic/r39/noon.jpg) · [Behind the shelf](look/critic/r39/shelf.jpg). In the second row of each pair, the sharp travelling shadow sweeps out to the two sides of the cut. Greyfin's body has to turn where the same wave strikes rock. A double line of blue dust can go on across the stone. At `b733e35` the body leaves the end of the shelf clear on both phone layouts. The near side of the white jaw is hard to see behind the slab.

§§4.1, 9.1b, 9.2. After the cut, give the front two fans of sand, with a heavy falling core and a light trailing spray. Keep them low in the middle to leave room for the jump. Compare the cutting edge before, under and behind a moving foot. Watch the head of the beast where the buried body surfaces. Test the same profile on the fin. Keep the flats and the false wake quiet.

### The second jump

§§9.5–9.7, 10.12. The catch currently sounds like an ordinary landing, with loose sand under the boot. Make it possible to hear the instant the slope carries you. Keep Jump in place and put a bright crest under its chevrons only while another press adds height. Compare both hands, both orientations and desktop. Check against a plain launch and the spent slope, including the silent and reduced motion cases.

[Catching the bank](look/critic/r40/crest.jpg) · [Steering early](look/critic/r40/pull.jpg) · [How the jump changed](look/critic/r40/README.md). Through `455a124`, the caption clears the lock, the button keeps its touch box and a short press can keep its seam as the boot touches down. At speed part of the forward motion goes into lift when the slope rises. The [landscape turns](look/critic/r40/wide.jpg) can still leave the underside out of shot.

### Where Hask turned back

§§4.7–4.9, 5.2, 8.2, 8.4. In the attempted break at Clatter the view over the animal is almost bare. Start from the real approach east of the scrape. Let one abandoned pack, its load and the turn in a fresh trail give the attack a direction. Make it possible to arrive from the near and far sides. Keep the first jump, the drop from the Razor, the ridge and the shell token clear. Compare the usual walk from the retry and the unassisted camera through both breaks. Keep the belly of the fight empty.

[Crossing the furrow](look/critic/r41/flight.jpg) · [Into the first jump](look/critic/r41/hunt.jpg). At `5188023` the trail leads past a cracked pack to the live shell. A skitter crosses the track before its much larger cousin sees the player.

§§1.4, 5.2. Recheck the western edge of the sand survey and the distant props behind the bank. With the dropped pack still in view, the landscape turn at the end of the shorter arc submits 688,208 triangles. Inspect the projected extents of the whole prop tile against unchanged rows of the dune. Preserve the casting shadow and every visible pixel. Check tall flags and a glancing diagonal in all three layouts. Compare colour on the same tick before the grade.

At `d252d79`, [the bank and the load](look/critic/r41/README.md) show 545,955 triangles on the short turn. The dropped jug and the complete silhouette of the pack still cast. Check the moving camera on the ridge at all speeds.

### Feeding at the axle

§§4.11–4.12, 7.10, 8.2–8.4, 9.1b. The four smallest hunters have a work pose supplied by the opening quest. The body ignores it. The eyes are inside the face and the first glint is the attack flash. On the actual animal nearest the axle, inspect overlapping rust-coloured shell, ivory rims, recessed eyes, folding jaw and dark feet. Aim for five thousand triangles in one skin. Compare the still feeding group and the first windup on the wide and portrait lenses. Keep the clock and hit distances unchanged.

### Two clicks beside the axle · §§8.2, 9.2–9.3

[The plating and jaws](look/critic/r42/shell.jpg) · [The first bite](look/critic/r42/rail.jpg) · [Jumping the first rush](look/critic/r42/cut.jpg) · [Checks](look/critic/r42/README.md). At `c8e91ed` the rust shell raises both arms, shuts its jaws twice and sets a line across 5.5 m of open sand. The first visible cut has 61 ticks of anticipation. Turn by the salt wagon and the nearer skitter can bite instead. Review the last close turn with a deliberate lock on the next enemy.

### R43 · The hand that takes the storm

[Old and new shell](look/critic/r43/mask.jpg) · [Open ribs](look/critic/r43/open.jpg) · [The live mark](look/critic/r43/fork.jpg) · [Weight and timing](look/critic/r43/README.md). Through `2e350cd` the mask, shoulder, fist and shin change shape. The joint taking the strike and the dark side opening up are separately lit. The hand stayed on its bolt and the opposite hit point stayed on its hinge in all three simulation rates.
