# Signal Dunes · Interface

## Read receipts

| Bible | API | Starting values |
|---|---|---|
| §10.8 · The loading screen is a game frame | Art-directed `picture`, local WebP, independent HTML and CSS, transparent 2D touch canvas | Fixed First Sight lenses, portrait at 3:4, letter contrast over the edges, dissolve on completed first frame |
| §10.11 · Interface in motion | DOM markers, CSS easing, screen bounds | One marker per target, camera directions from projection, danger suppresses decoration |
| §10.14 · A quiet HUD, as rules with tests | Pure layout and notice policy, measured DOM boxes | Four groups in safe portrait play, seven fight pads, one 2.5 s notice, no meter when safe |
| §9.5b · Travel framing and a boom that respects walls | Existing camera-relative stick, actual motor velocity, boom collision | While walking, explicit sideways movement holds the bearing. Forward drift still yields to deliberate look. Ship the same travel controls on both phone shapes. |
| §§9.4, 9.5b · A clear dialogue lens | Project the two current speakers into the live panel’s remaining frame and test sightlines to both | Start near eye height to hold faces below the awning, with a split over-shoulder shot and no edits to world occluders. Test phone layouts and keep the mounted and fight lenses separate. |
| §11.2, §11.5, §11.9 · Baseline and proof | Fixed viewport browser frames, measured controls and registered comparison | 402 × 874, 874 × 402, 1440 × 900 |
| §7.2, §7.9, §10.13 · Silhouette, character light and pigment | Authored object profiles with layered bevel shading, one deferred atlas, the existing courier rig with neutral fill | 100 unit object profiles, 96 px atlas cells, 48 px mobile controls, matched old and new equipment |

## Look

The interface is material from Lastwater. Dark indigo dyed canvas borders the living image. Things read at rest on warm ivory paper, with charcoal-blue ink, aged brass fasteners and a thin line where paper has been folded. The title is a large, restrained woodcut serif beside four chisel cuts around the open fifth socket. The same mark belongs on the Chart compass, road signs and the last page of the Journal. In a menu, ivory is brightest. In gameplay, accents stay behind the exposed joint, the road and the well. Keep the blue-and-gold heroine, desert breath and lowercase dialogue. Resolve one hierarchy for touch, mouse and pad.

### Brief

- **§10.8 · The loading screen is a game frame.** Law 10, every tier keeps every read. Starting API values are portrait and landscape WebP, contrast mask at reading edges. Trap is a stale frame or a promise the renderer cannot keep. Re-bake from the integrated world before handover.
- **§10.14 · A quiet HUD, as rules with tests.** Laws 2 and 5, diagnose at layout level and make each remaining read several pixels. Values are four elements at rest on phone, keep 30–70% across and 22–75% down for play, one 2.5 s item, tips once. Check three layouts and attack-to-panel cancellation.
- **§10.11 · HUD in the world's language.** Use camera-relative marker bounds and interface motion that does not pull the eyes from the creature. Keep the living combat silhouette more legible than the ornament.

### Baseline

Source `e209813`. The existing capture set is [HUD](../media/hud/README.md) and [Golden lenses](../media/golden/README.md). The title opened on a working live V1 scene at 402 × 874. The original static `index.html` intentionally has only a dark background, so it cannot paint a useful loading state. The original interface builds its action pads as non-semantic `div` elements. In the title snapshot only the heading was recognized as interactive content. R1 U3/U4 records overlapping banners and ten action pads. R1 U7/U8 records the omitted portrait legend and the absence of a character view. Use the same viewport and milestones to check the remaster.

### Proof anchors

- First Sight boot to live title, including an intercepted module and recovery. Keep the forked peak, road and skyline photographic anchors.
- Fresh Salt Road play before and during the first commitment. Count independent controls and text lanes. Verify the same dodge location through travel, fight, mount and aim.
- Lastwater Chart and vendor with a selected known location or item. Inspect full legend, two simultaneous columns on touch, and keyboard focus.
- The ending record in the live world, then credits and return. Show progression backed by the actual run summary.

### Arrival checkpoint

- The First Sight captures are served locally in three aspect ratios. The [touch canvas](ui-proof/arrive-touch.jpg) accepted native emulated touch with boot held. The painted trail changed the canvas and returned it to identical pixels after 4.7 seconds. The running V1 stage shown in [portrait](ui-proof/live-title-portrait.jpg) and [desktop](ui-proof/live-title-desktop.jpg) appears after the first render. Re-capture the still from V2 late in integration.
- A blocked dynamic import showed the [retry view](ui-proof/boot-retry-portrait.jpg). Removing the request block and activating Try again returned to the live title. The menu buttons are discoverable by role. Typecheck and production build passed at this checkpoint.
- The title shares the loading seal and uses [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond), bundled as a Latin variable font with the SIL Open Font License.

### Combat controls checkpoint

- The opening V1 encounter fixture produced five touch pads, a 53 CSS px minimum side, and zero overlapping pad rectangles in [portrait](ui-proof/hud-portrait.jpg) and [landscape](ui-proof/hud-landscape.jpg). `G.ui.hud.check()` exposes the live bounds check. This does not measure handset response.
- Dodge and jump keep their physical slots. Move a finger down from Dodge to slide. The skill pad accepts tap, drag toward the middle for the second skill, drag outward for Signal Burst, and away from the fan to cancel. The tray can be selected under accessibility options. Lock taps check the visible actor and world occlusion.
- One 2.5 second notice replaces the stack. The tracker and world use one route destination, with the story's route service when available. Combat and chat share a durable UI history for the current session. The combat layout and gesture regression suite passed.

### Reading and equipment checkpoint

- §7.2, §7.9, §8.1 | Reuse equipped humanoid geometry and a settled ground pose. Local orthographic preview at 304 × 386 px, one shared renderer, no shadow maps, asynchronous pixel readback once per equipment or view change. Body and weapon materials need the existing atmosphere declarations. A no-fog scene omitted them, so the preview keeps a fog object and places the lens 3.3 m away.
- The [Chart](ui-proof/chart-portrait.jpg) displayed the full zone, continuous fog, searchable discoveries, legend and working zoom/recenter in the 402 × 874 browser viewport. Dungeon sections come from the existing room, stair and door layout.
- The [Pack](ui-proof/pack-portrait.jpg) rendered the equipped L1 heroine and scimitar while the game was paused. Existing item slots stay usable. Settings now exposes per-stance aim, keyboard and pad bindings, picture, volume, captions, text scale and motion controls.

### Narrative and services checkpoint

- The Journal opens the active and finished story, read-back for found tablets, vistas and clues, a controls page shown in active bindings, recent dialogue, and observed hunt notes. The local Road Channel shows neighbors and selectable reports, party members and combat history.
- The Board has nine locally drawn witness silhouettes. Crafting, buyback inspection and trades keep the list beside the selected item. Opening the menu or changing orientation cancels interrupted holds.
- The ending ledger takes its numbers from the recorded expedition, then rolls credits and returns control. The death panel uses the encounter's cause and clue when supplied by combat.
- After the first render, the loader now exposes the live canvas alone during its 420 ms dissolve. The live title interface appears when that transition is done. This closes the double title exposure seen in integration.
- UI branch build and typecheck passed. All 80 Vitest tests passed across six files. Hardware response, full route completion, and independent art scoring remain integration release gates.

### Integrated controls and reading

- The [full screen inventory](ui-inventory.md) links the integrated proof boards, entry points, source and release checks for the interface.
- Fresh title to [Salt Road](ui-proof/v2-salt-road-portrait.jpg) used real browser touch events in the 402 × 874 lens. A simultaneous joystick and Attack hold produced forward input and held attack, then released both. The equipment fixture exposed seven pads at 402 × 874 and 874 × 402, with 53 CSS px minimum sides and no overlaps. Rotating during a hold cleared it. Touch activated Dodge and a local [Road Channel](ui-proof/v2-channel-landscape.jpg) reply from Adel Flint with an actual destination. The seven fight slots are also asserted in a unit fixture for a combat state.
- Integrated desktop at 1440 × 900 kept a warning in a single 263 × 30 px rectangle at x 16 and y 808, with 13 px type. Native mouse yaw, Journal stop and retrack, a persisted key remap, equipped Pack rotation, map pin and clear, and return from credits all passed with zero uncaught browser exceptions.
- The [Undercroft section](ui-proof/undercroft-section.jpg) uses actual stair stations and their vertical depths. It marks hinged passages and rope egress and keeps button focus after switching levels. This local test opened the Chart with the Sink flag set and selected Choir Loft in a chart fixture.

### Re-bake after world art

Run `node tools/media/bake-arrival.mjs http://127.0.0.1:5462` against the integrated look server after the renderer, hero and terrain are final. It uses the studio's seeded media clock and frame 70 of the actual live title lens. Output is a wide, tall and short WebP in `public/signal/`. Supply an output directory after the URL to rehearse without changing shipped art. The recorder uses its own browser session. It needs ImageMagick's `magick` for WebP encoding. Desktop and portrait exports were exercised against the integrated title. Commit the frames only when the art pass is stable.

### Survey chart and reading folios

V2 §4 and §5, Remaster §10.13–10.14. Lastwater’s survey cloth uses deep indigo for unsurveyed ground, warm pigments where the player has walked, and brass for the active track. The north point, scale and readout stay legible over both fields. The place rail carries the legend, nearby discoveries and the next decision along the route.

The Journal pages use a dark notebook index and warm body paper, with the current stage tied to the same work order as the compass. Settings use a steady dark navigation rail and grouped working areas. The Audio page draws the actual stereo or mono output path. Radio reports use a compact dark feed with a reply sheet when a reply is available. Prioritize touch hit areas, scroll and reading at 402 × 874, 874 × 402 and 1440 × 900.

- The survey lifted the discovery mask along the travelled road. The Chart zoom, recenter and rotation passed, and the scale measures the canvas transform in metres. [Portrait survey](ui-proof/v2-survey-portrait.jpg)
- The current journey and its task sit side by side at 874 × 402. Native touch toggled Mono and redrew the output wiring. Adel Flint’s Road Channel reply carried a Chart destination. [Landscape Journal](ui-proof/v2-folio-landscape.jpg), [Audio settings](ui-proof/v2-audio-landscape.jpg), [Portrait Road Channel](ui-proof/v2-reports-portrait.jpg)
- In the native chapter-three ride, the Razor route called for a dismount while the mobile interface offered Jump as the route off the saddle. The mounted arc now has a dedicated Dismount pad alongside Gallop and Jump. Singer Hook and Climb prompts use the actual Lash and Jump bindings. Typecheck, the production build and 257 tests passed. The production bundler still reports one oversized existing scene chunk.
- The second fresh touch profile mounted Patience through the displayed pen prompt. Each orientation exposed three 53 px pads with zero overlaps. Native touch activated Dismount and remounted in both views. [Portrait](ui-proof/v2-mounted-portrait.jpg), [Landscape](ui-proof/v2-mounted-landscape.jpg)
- A long Field notes conversation history left the full navigation row readable. A native tap returned to Active. The repeated menu run pinched the Chart with two contacts before using the buttons. [Portrait Journal](ui-proof/v2-field-notes-portrait.jpg)
- The earned level-three Pack displayed the current heroine rig with her blade, lash and bow equipped. Native touch rotated the model while the game was paused. [Pack portrait](ui-proof/v2-pack-turned-portrait.jpg)
- At 1440 × 900, the live HUD and tabs opened the Chart, Journal and grouped Audio controls. [Desktop reading surfaces](ui-proof/v2-reading-desktop.jpg)

### Marrow and the Undertow on touch

The native campaign used both phone orientations in one Chromium profile from the title through the Roost and the first two Voices. After a defeat in the Marrow defense, it rested at the Kettle House, returned on foot in landscape, and used the spire and ribs as cover through all 75 seconds. The successful hold ended at full health with three drinks.

In portrait the run planted the Caller, used the actual Hook and Climb prompts, steered through all four Singer waypoints, held Surge, used Dive and rode the breach back up. Holding Jump left the Singer at the Glass shore. It saved at the actual Saltcutter Camp fire, then title Continue restored that camp in landscape with the same Chapter VI objective. [Glass shore](ui-proof/touch-singer-shore.jpg), [Saltcutter checkpoint](ui-proof/touch-saltcutter-rest.jpg)

At Saltcutter Camp the landscape run reproduced a missing required Talk affordance with a Strider still engaged. The touch arc now reserves space for the current quest object or required speaker. A second native Continue opened Jun’s conversation with combat active, and the same run defeated three Golems from bow range and set the three charged cores. A native jump reached the Glass socket from the south side of the dais. Walking down to the south conductor and using the lever lit the third Voice and opened Chapter VII.

At the narrows the original fire registered inside the mesa’s collision. The relocated site saved from the existing open approach in landscape at full health. The next portrait Continue restored the same Chapter VII objective beside Kesh’s fire, at level 11 and full water. [Kesh checkpoint](ui-proof/touch-kesh-rest.jpg)

### Red Gate on touch

The same portrait profile recovered from a death at the Red Gate, used Lash during Rusk’s exposed mounted pass and fought him on foot. A first chase left the yard and reset the fight. In the successful retry, the pilot stayed inside the gate yard and struck only Rusk while the duel was active. Nearby ambient actors remained ineligible. The victory awarded the Pulpit Key and level 12. The native save retains the earned gate objective and the last visited Kesh fire.

The native run exposed a missing optional objective credit after the Lash dismount. The combat fix now saves that credit through the story flag and verifies it on a real whip hit. The fight frame also exposed a duplicate name and health bar over the captain. World plates now yield to the pinned HUD for the same enemy, leaving the lock indicator on the target, and the portrait road-event card sits clear of the health bar.

### The Pulpit on touch

Portrait Continue restored Kesh with the earned key and gate objective. The run reached the gate during an attack and opened it with the visible interact pad. Two actual Lash connections pulled the player from the foothill to the second timber deck and then over the rim. The compass preserves the staged climb as a route. Above the lantern stairs the same run seated Kesh’s Voice-Key through the prompt while a marksman still contested the summit. The fourth Voice opened Chapter VIII at level 13. [High Spire](ui-proof/touch-pulpit-high.jpg)

The first attempt at the Banner windlass received the occupied-landing warning. After the patrol route moved off the dock, actual title Continue restored the earned fourth Voice at Kesh. The portrait run climbed back up, tapped the windlass, rode down at normal game speed and reached the saved lower stop at (167.33, −15.74). The native save now carries `rest_pulpit_delivery` and Chapter VIII. [Boarding the windlass](ui-proof/touch-pulpit-windlass.jpg)

### Phone warning and caption lanes

The warning and the descriptive caption now sit together above the action in portrait. Landscape keeps them in the lane between controls and moves them above an actionable prompt when one appears. The grapple caption retains its high portrait placement. A browser layout fixture at 402 × 874 and 874 × 402 combined a long German directional warning and caption with the largest shipped text and controls. The cue rectangles remained in bounds and clear of the visible controls, event card and interaction prompt. The fixture uses sample translations and leaves the campaign save alone. [Portrait](ui-proof/touch-cues-portrait.jpg), [Landscape](ui-proof/touch-cues-landscape.jpg)

### The Undercroft on touch

Landscape title Continue restored the exact lower windlass landing. The same profile reported to Onnoway, rested at the Kettle House, and bought the Redwall Shamshir at Brask’s counter for 1,325 earned marks. Native touch entered the Sink, defeated three Hall Wardens and opened the Chart with Hall of Wardens selected. Portrait rotation retained that floor. The playable Chart now names the landing and stair separately. Road events leave the HUD while their timers are held underground. [Brask’s counter](ui-proof/touch-brask-shamshir.jpg), [Hall Chart](ui-proof/touch-hall-chart.jpg)

Portrait played Erg, Marrow, Glass and High in order on the Hall’s actual chimes. The compass circled the gallery corner. Turning and walking to the physical ramp at (76, 144) took the courier down to the Echoing Stair. After all four Echoes were defeated, a title Continue restored the cleared rooms at the Kettle House. A real press on the reached-landing prompt dispatched that interaction and physically returned the courier to its gallery checkpoint at (84, −38, 130).

Portrait reversed the second chord. Landscape cleared the Loft and played Erg, Marrow, Glass and High again, followed by the empty fifth socket. Live audio state showed four playable tones and a muted fifth while chamber silence was active. A later title Continue reached the Loft’s own landing at (74, −68, 156).

In one continuous landscape touch attempt, the courier defeated the Cantor using the earned Redwall Shamshir. She jumped the hymn ring, swung from the Free arm four times during Four Hands and struck during Silence. The attempt ended at 242 health with two drinks remaining. Both phase checkpoints were observed in native saves during the fight. The same profile read the Great Mural, picked up the Signal Heart and returned to the surface on the physical supply rope. [Cantor in Silence](ui-proof/touch-cantor-silence.jpg)

### Uzur-Tor’s approach and legs on touch

Portrait used the actual Caller, Hook and Climb, pursued the mountain with the movement stick and held the draw control while correcting aim. Mounted bow shots broke the two rear cores. An early defeat uncovered a steep Rise landing at the map edge. After the recovery changes, title Continue used the earned Kettle checkpoint, Scout crossed the real south gate, and a subsequent Rise landed on walkable sand with the rear breaks intact. The final approach used Rider Surge to break the right foreleg, then Jump to leap down and shoot the raised left core from the ground in landscape. The phase II introduction played with 15 health remaining and the game wrote all four leg breaks to the same earned save. [Mounted portrait aim](ui-proof/touch-uzur-mounted-aim.jpg), [Chest phase introduction](ui-proof/touch-uzur-chest.jpg)

The next actual Rise preserved the broken legs and restored full water. Portrait then used the Singer to stagger the chest, taking 15 percent off each core in the ram, and sent a charged shot into its right core during the slump. The mounted leap prompt appeared to the courier’s upper right with a 48 px hit area and all seven action pads clear in the 402 × 874 viewport. [Portrait mount prompt](ui-proof/touch-uzur-leap-prompt.jpg)

Landscape reached both firing lanes on foot and released charged shots through the vents. The right core broke first, then a late shot from the left firing lane opened the crown. The native checkpoint listed all six broken cores. [Crown phase introduction](ui-proof/touch-uzur-crown.jpg)

### The crown, ending and postgame on touch

Title Continue preserved all six cores at the Kettle House. After the Scout repair, the tracked route led to the actual south gate and the Scout action reached open sand beside the kneeling mountain. The courier lashed the right Elbow, Dark band, Shoulder and Saddle. A shrug sent her to Cheek. She recovered through Brow, Shoulder and Saddle, landed in the Gap and used the Heart with 348 health and three drinks. She survived the collapse and returned through Lastwater to speak with Rahe, Onnoway and Imra. [The collapse](ui-proof/touch-uzur-collapse.jpg)

The game recorded level 15, 1 h 43 m 59 s of active play, 20 falls, six vistas and the borrowed camel ending. Landscape ran the full credits roll, returned to town and reopened the same ledger from Pause. Portrait title Continue restored the Kettle House. The ledger, Credits and Return to Lastwater worked again. Four readings contained the same completion record. This campaign included real defeats, checkpoint reloads and changes to the build during development. A single clean finale attempt and a person playing on the target handset remain open. [Landscape ledger](ui-proof/touch-earned-ending-landscape.jpg), [Landscape credits](ui-proof/touch-earned-credits.jpg), [Portrait restored ledger](ui-proof/touch-earned-ending-portrait.jpg)

The earned profile then walked to Onnoway’s wall and opened the three-fight relay through the dialogue. Both touch orientations showed the memory name, fight one of three, live water and elapsed time in a 210 × 60 px tracker. Pause → Leave memory returned to the wall and recorded the attempt. The completion ledger was unchanged. [Portrait memory](ui-proof/touch-memory-portrait.jpg), [Landscape memory](ui-proof/touch-memory-landscape.jpg)

### Lastwater ledger first frame

The generic panel fade rendered the first frame of a reopened ledger at zero opacity. The encounter could also reopen from a dark inn. The ending and credits now open at full contrast over a fixed in-game view of the sunlit south gate, with the courier between the title and the ledger. The still uses the wide, portrait and short crops of `zone/lastwater-south-gate` captured with `tools/look/lenses.mjs`. Only the matching asset is warmed before the ending. The landscape credits completed in 24.0 seconds and returned control.

The same earned record looked identical at first and settled opacity in both touch orientations. The ledger labels measure at least 6.95:1 against the paper. The normal and maximum reading sizes fit the complete record with no vertical or horizontal overflow at 402 × 874 and 874 × 402. Both actions stayed at least 48 px tall. The 1440 × 900 desktop panel opened from Escape and returned through its visible control with the same record. [First landscape frame](ui-proof/touch-earned-ending-landscape.jpg), [First portrait frame](ui-proof/touch-earned-ending-portrait.jpg), [Desktop ledger](ui-proof/earned-ending-desktop.jpg)

### Cold title requests

A cache-disabled production audit at 402 × 874, 874 × 402 and 1440 × 900 fetched one matching Salt Road still (24.8, 21.2 and 55.4 KB), one shared Cormorant font (37.8 KB) and the arrival stylesheet. Unused font or image preloads measured zero. The ending artwork remained off the cold title route. The main UI script transferred 264.1 KB before the change and 262.9 KB after it, with a separate 1.75 KB portrait module fetched on first Pack entry.

The arrival toy used to initialize its 2D context during boot. It now displays the sand with CSS until the first pointer or keyboard trace. Three cold boots requested zero toy contexts; a throttled native touch requested one, painted a line and faded it while the world loaded. The same game opened the Pack, rendered the equipped courier and rotated her through the real touch button. No browser exceptions were observed. Local first paint ranged from 32–56 ms across both production builds. [Cold-start audit command](../../tools/look/touch/boot.mjs)

A later integrated production pass with the Choir art and combat UI still made the same three arrival asset requests per layout and no toy context. It painted at 44–76 ms and exposed the title at 7.18–7.50 seconds on the review machine. The largest interval was from Surveying the dunes to Finding firm ground at 3.62–3.90 seconds. Total body transfers were 2.66–2.69 MB, including a 267.6 KB UI script. The Pack’s renderer remained a deferred chunk.

### Touch HUD under pressure

The player Continued a copy of the real completed expedition, used Settings to raise reading to 130% and controls to 120%, then opened Captain Rusk, the Cantor and Uzur-Tor through Onnoway’s memory choices. The browser used native touch, with each fight approached through movement and the ordinary combat controls.

The first frames exposed the left-handed tracker on top of five control positions in wide landscape, the Uzur-Tor health frame touching Drink in short landscape, and a world interaction over Swap and Drink in narrow portrait. The narrow Rusk target plate also touched the memory tracker. The tracker and road event now follow the movement side in landscape, the boss frame fits between the enlarged pads, and reachable interaction text clears the top of the action arc. Tight boss replays use the boss plate for the name and retain memory time and water in the side column.

The audio caption carries camera-relative direction throughout an actual tell. A second warning for the same attacker and attack yields to that caption while other active threats remain visible. Grapple and Singer instructions still have their own placements. The cue rail moves outside the aiming lane in short landscape.

In 240 fight samples across Rusk, the Cantor and Uzur-Tor, both handedness settings and all four phone dimensions, no sampled HUD rectangles intersected or obscured a hit point. The action arc showed at most seven pads. The compact left-handed Cantor kept the baton and floor visible at the start of his tell. [Short landscape Cantor](ui-proof/pressure-cantor-short-landscape.jpg), [Narrow portrait Rusk](ui-proof/pressure-rusk-narrow-portrait.jpg)

Opening the named skill tray through Accessibility previously covered Drink and Swap in both orientations and Menu in landscape. The eight revised tray checks kept those controls reachable at maximum scale. The lock plate is now a native button with a pressed state, and the ranged target readout leaves the look surface available.

A normally scheduled caravan under attack was approached and defended through the real world at the same four dimensions. A second naturally scheduled run had no overlaps at either stage and the defense countdown remained visible alongside wagon condition, flank and four defenders. The audit uses Chromium phone viewports. Physical reach, safe insets and touch-to-display latency still need the target handset. [Wagon defense](ui-proof/pressure-caravan-short-landscape.jpg), [HUD audit](../../tools/look/touch/README.md#hud-pressure-check)

At the defended wagon, both contextual jobs retained their real proximity and state checks. Native touch braced the wheel under fire and then cut the lead trace while the combat state stayed on. The live wagon recorded a repair and freed the trace. The first pass exposed a long instruction crossing a warning in narrow portrait and short landscape. The final pass retained the full accessible instruction, shortened the visible wheel action and cleared the event, target and caption at all four viewport sizes. [Bracing under fire](ui-proof/pressure-caravan-repair.jpg)

### Learning Signal Burst

A real level 3 Erg fire save supplied the starting point. Its copy Continued through the normal title, cleared the last guards, opened the buried keyway and seated the First Voice with ordinary touch. The learned cue fired once before the world’s spire event. At that moment the 8 m shockwave, 4.5 damage multiplier and 2 stagger were available. The first wake exposes a camera clip at this socket approach. The banner survives at the top right while nearby stone hides the courier. [Observed first unlock and camera failure](ui-proof/signal-burst-first-voice-camera.jpg)

An unchanged copy of the completed touch journey Continued with four Voices and the unlocked 15 m Burst. In the 360 × 740 and 640 × 360 views, both handedness settings opened all three named choices with no blocked points or intersections. Native touch started Whirling Dervish, Mirage Step and Signal Burst and entered their actual cooldowns. The Controls page describes the shockwave, activation input, progression and current reach. [Three learned choices](ui-proof/signal-burst-skill-choices.jpg)

The first Voice stayed armed at 8 m through a real save and Continue. Four strict checks of the regular touch gestures used the same completed copy at both compact dimensions and in both hands. Tap, up and in, and up and out started the distinct moves and activated their cooldowns. The named tray keeps each cooling move visible with its remaining seconds and becomes selectable as the cooldown clears. [Outward gesture](ui-proof/signal-burst-native-landscape.jpg), [Live sound capture](audio-proof/signal-burst.webm)

### Wardrobe brief

The earned Pack currently shows the full courier and totals. Small glyphs give every class an outline, but two blades or two coats have almost the same picture. The optional item detail covers part of the Bag in portrait and compares a number against a name that sits below the stat lines. The dark Journal leaves a large unoccupied area under short discoveries. See the matched portrait [Pack](ui-proof/wardrobe-before-pack.jpg), [coat comparison](ui-proof/wardrobe-before-coat.jpg) and [discovery](ui-proof/wardrobe-before-discovery.jpg).

Use a neutral warm key and cool grey fill on the actual courier, cobalt cloth and gold seams against indigo. Object profiles carry recognizable curved edges, curved layers, lashing and joinery at a 48 CSS px view. Steel has one clean bevel; bone is warmer and rougher; bone, copper and glass retain their own dominant values. Place the worn object beside the candidate and show the effects of fitting it before the gear changes. Keep every occupied slot readable and preserve the complete bag. Record both hands and the portrait and short landscape reading order. Keep procedural textures and the portrait off the title route.

### The courier's wardrobe and field folio

The Pack and traders now draw 121 distinct objects from one original atlas. The art follows each registered item's construction, including a curved steel blade with an etched flag, the pale rib plates of the Bonepicker Harness and the suspended blue glass of the Erg key. The generator checks the full item registry. The atlas is one 210,872-byte transfer on the first production Pack view. A cache-disabled title run made zero atlas requests.

The portrait uses the actual equipped courier, her garments and held weapon geometry. A fitting changes only the preview; closing the screen or returning to the equipped view ends it. The comparison places worn and selected objects beside their base figures, separately from the courier's live totals. Damage per second is the game's estimate from the registered weapon. The Pack's blade critical chance includes the equipped blade and player modifiers. The Journal opens to the latest completed chapter if no journey is active, draws the height of surveyed ground around a selected vista and pairs each observed creature with its associated material or trophy. The five-note strip uses the four actual keys and leaves the silent interval open.

The automated check Continued from the same earned level 15 expedition used for the baseline. It tried the alternate harness and recurve, rotated the portrait, confirmed its equipment had stayed put, equipped the harness once and restored the original coat. It used the actual dialogue at Arms & Edge to buy a Caravan Sabre for 130 marks, sell it for 32 and reclaim it for 32. Bag and account changed only in the disposable profile. Across 28 production samples at 402 × 874, 874 × 402, 360 × 740 and 640 × 360, none of the tested panes overflowed horizontally and no item or trade button measured under 48 CSS pixels. Fittings, Journal pages and the vendor ran at 130% reading. The first layout pass exposed pinched equipped tiles and clipped shop values in narrow portrait. Equipping and shopping now retain full-size items and the portrait shop uses separate scrolling stock and detail panes. [Reproduction](../../tools/look/touch/README.md#wardrobe-and-trader-check)

Matched portrait views at regular reading size show the [Pack](ui-proof/wardrobe-after-pack.jpg), [coat comparison](ui-proof/wardrobe-after-coat.jpg) and [survey rubbing](ui-proof/wardrobe-after-discovery.jpg). The maximum-reading captures show the [desktop fitting](ui-proof/wardrobe-fitting-desktop.jpg), [trader at 360 × 740](ui-proof/wardrobe-brask-small.jpg) and [specimen notes](ui-proof/wardrobe-field-notes.jpg). Both the rotation buttons and direct horizontal drag changed the live portrait. The game uses the same in-world weapon meshes in the fitting. Drawn stock represents each individual item, while weapons sharing a world model still share it in the courier's hand.

### The short screen in play

Baseline `9e53422`. V2 §9 and Bible §§10.8, 10.14. The same earned Lastwater archive and the same native contacts at Onnoway’s wall exposed a reset when rotating from portrait to 640 × 360. The five Memory choices disappeared into the restarted first line and its 42 px controls. The dialogue folio now holds the live line, leaves the character camera visible above it when space allows, and lays two lanes of choices beside the text on landscape. The rendered reading size was 130%. All five options were reachable on the first view at 360 × 740, 402 × 874, 640 × 360 and 874 × 402. Minimum target height was 48 CSS px, with zero measured overlaps, blocked choices, clipped dialogue bounds or runtime warnings. The normal “Put the rubbing down” response closed the panel. Dialogue sound captions age while hidden, and an urgent warning has space above the folio. [Before rotation fix](ui-proof/wall-rotation-before.jpg) · [Landscape after](ui-proof/wall-rotation-after.jpg) · [Portrait after](ui-proof/wall-reading-portrait.jpg)

On an empty profile the first landscape objective now fits the wreck’s location and the live count. The single chapter notice reads “Chapter 1 · Dead Air.” At settled portrait spawn, the four groups were menu, compass, objective and movement/combat pads. Strike was present before danger. No health, log, loot feed or persistent notice painted. A held movement stick and Strike released when the viewport rotated. [First landscape view](ui-proof/first-quiet-landscape.jpg) · [Resting portrait HUD](ui-proof/first-quiet-portrait.jpg)

The completed profile also cancelled the genuine New Game confirmation and selected the dated Continue. It searched the Chart for Lastwater at 130% text, rotated with the query intact, selected the matching discovered place, pinned it and cleared it. The source checkpoint remained byte-identical. The browser runner records screenshots and the full measurement JSON. [Chart after rotation](ui-proof/chart-search-short.jpg) · [Native interface audit](../../tools/look/touch/interface.mjs)

### Undertow route through the touch controls

At `9e53422` an untouched earned Chapter V checkpoint (`1797178394280-3-ride.json`) opened from the real title at the Roost with 315 health. The pilot had to re-plant the Caller after Continue. It used the ordinary prompt at (−107.39, 33.77, −194.76), caught the Singer from the next hoist deck and climbed with Jump. It used Dive and Surge, followed the live next turn around the Razor and completed all four gates in 69.27 game seconds at 315/315 HP. This revision offered the Caller on the high approach. The comparison still needs the stricter ground launch and a continuous crossing into the shore dismount. [Western route on native touch](ui-proof/undertow-native-channel.jpg)

The first Caller-only run from the Roost reached the bowl and ran out of wall time before mounting. Another genuine attempt stopped near (−164.51, −8.00, 4.59). The compass aimed directly at (−193, 28) while the courier was still in the slip face. The story fix `4e85fe0` adds the two traversable bends and reproduces this approach at 30 and 60 Hz. This journey's fourth gate also exposed a separate camera issue inside the Singer or the nearby sand at x 13.16, y −7.20, z 181.995 and yaw −.443, pitch −.46. The still and the source trace are retained for a rerun. [Actual camera failure](ui-proof/undertow-camera-blocker.jpg)

### Clerk, desktop focus and the wide ending

The postgame Clerk produced twelve live notices and a scrollable dialogue. With 130% reading size the speech stays readable above the long list. The rendered notice actions are named native buttons at 48 CSS px across the 360 × 740 and 640 × 360 tests. The short board keeps two columns. A native touch scrolled to “Read every notice,” opened the illustrated board, took the offered Clear Skies notice, and verified its active state through the live bounty system. The archived input stayed unchanged. [Clerk at 130%](ui-proof/clerk-long-dialogue.jpg) · [Actual accepted notice](ui-proof/board-taken-short.jpg)

At 2560 × 1440 and 3440 × 1440, native keyboard focus reached the Chart canvas, panned it with ArrowRight, and recentered with Home. Mouse motion with pointer lock disabled turned the camera by .312 radians. Tab and Enter reached the saved journey record and credits, which kept rolling on resize. Enter returned to Lastwater. At the wall the keyboard advanced the text, transferred focus to the now-visible choices and used Digit5 to put the rubbing down. No exceptions were recorded. The wide ledger's additional margin between the title and measures leaves room for the gate. These runs used emulated desktop viewports and native browser events. Physical trackpad and pad behavior remain open. [Ultrawide Chart](ui-proof/chart-ultrawide.jpg) · [Ultrawide ledger](ui-proof/ledger-ultrawide.jpg)

### Ground launch and the shore

On an `8cbac55`-based production build the untouched earlier Caller checkpoint followed the repaired Cradle bends on foot. It waited at (−192.08, −11.34, 27.60) for the Singer, caught and climbed normally, reached all four gates, held Jump at the shore and walked to Jun. Health stayed 315/315 on the Singer and was 360/360 after reaching Jun. The second approach gave a clear view at the fourth gate. The camera tape found two samples inside the nominal body radius during dismount. This geometry estimate uses the segment radii as spheres. The landscape prompt still occupied the courier’s silhouette in the arrival view. [Native shore prompt](ui-proof/undertow-shore-prompt-before.jpg) · [Shore camera trace](ui-proof/undertow-shore-camera.json) · [Actual arrival at Jun](ui-proof/undertow-jun-arrival.jpg)

### Mobile Safari startup

The `8cbac55` production preview with `?tier=phone` painted the loader and reached the live title in Mobile Safari on an isolated iPhone 17 Pro simulator running iOS 26.5. The portrait frame includes Safari’s actual top and bottom bars and the simulated display cutout. A coordinate touch selected New Game and the browser displayed its audio indicator. The captured frame remained on the title. Host indexing delayed frame delivery and the simulator was shut down before gameplay could be confirmed. Physical audio, rotation, input latency and a completed Safari run remain open. [Loader with Safari introduction](ui-proof/safari-simulator-loader.jpg) · [Live Safari title](ui-proof/safari-simulator-title.jpg) · [First touch frame](ui-proof/safari-simulator-first-touch.jpg)

### Cutout clearance under pressure

On the integrated fights at 130% reading size and 120% control size, a second CSS test reserved 47 px above and 34 px below the 360 × 740 portrait view, and 47 px at each side and 21 px below the 640 × 360 landscape view. Native Rusk movement, his warning, target selection and the Skill tray reproduced collisions the ordinary viewport missed. The landscape Skill chooser now stops before the active pads, health fits between the Dodge slots, and the Memory entry stays beside the centered lock frame. In portrait the named choices use their own side of the screen and the reading lane moves across while the tray is open. The Memory title uses one line while choosing a skill. The controls keep their positions. [Rusk before](ui-proof/cutout-rusk-before.jpg) · [Rusk after](ui-proof/cutout-rusk-after.jpg)

The repaired Rusk had 52 fight samples, plus 8 tray and return samples, across both orientations and both hands. A separate final Cantor and Uzur-Tor run added 80 live samples and 16 tray and return samples. The accepted sets had zero measured overlaps, blocked controls, undersized targets, frames outside the reserved area or runtime warnings. The larger 402 × 874 and 874 × 402 ordinary emulated results are in the preceding pressure work. This is an explicit CSS inset test. A real handset’s bar transitions and physical thumb reach are separate. [Cantor with left-handed controls](ui-proof/cutout-cantor-left.jpg) · [Uzur-Tor in short landscape](ui-proof/cutout-uzur-short.jpg)

The landscape Singer leap tip shares the lower action side with the riding controls. A staged crest pass with active controls saw it clear the rider, the body channel and all pads at 874 × 402. Short landscape keeps the roomier side placement. The earlier real crossing and the staged composition have separate receipts. [Staged crest after the prompt move](ui-proof/undertow-shore-prompt-after.jpg)

At 402 × 874 the hold-to-leap tip moves to the action-side edge while the courier is aboard. The staged moving crest at frame 339 shows the whole rider, the launch channel and the ordinary pads clear of the prompt. The portrait frame used integrated revision `13e6375` with `4519d6b` and active input. [Portrait crest after the prompt move](ui-proof/undertow-portrait-prompt-after.jpg)

### First visit · Chart and input return

The independent first visit lost mouse-look after M closed Chart. On `db130a3` a fresh desktop profile with the same earned Lastwater chapter first acquired pointer lock, then turned .308 rad before Chart. Closing it by M, clicking the canvas and repeating with Escape all yielded 0 rad. Chrome reported `WrongDocumentError` on each capture request. The input gate then discarded all movement even over the game canvas. The independent visitor's same-tab touch stall did not recur with complete native press and release events. [Failed trace](ui-proof/first-visit/lock-before.jsonl)

After closing Chart, unlocked mouse movement now steers immediately over the play surface while the browser handles pointer capture. A refused request leaves normal aim and clicks available until the next focus or resume opportunity. An expected unlock clears old mouse state without cancelling other devices. A late grant during a modal is released. The native replay measured .308 rad after M, .308 after a canvas click and .257 after Escape. The same tab then Continued in landscape touch, closed a Chart that had rotated to portrait, and rotated back with the move stick held. The old contact cleared and a new pan returned .444 rad in each phone state. The focused tests also cover late grants and compatibility mouse events. [Repaired trace](ui-proof/first-visit/lock-after.jsonl)

Reproduce with `node tools/look/touch/input-resume.mjs --strict --save /tmp/combat-evidence/keyboard/1797177294989-5-rock.json` in an empty proof profile. This run uses Chrome native input dispatch and the default capture setting.

### First visit · A steady view at the gate

The saved Lastwater route repeated the visitor's diagonal correction and full side step beside the south gate. With the old travel assist those held stick inputs turned the portrait camera −.454 and +2.259 rad. The successive side step moved 3.51 m along the travel axis while the stick pointed straight left. Velocity was steering the camera, and that camera in turn redefined the stick axes. Forward drift now eases out with real lateral input or when blocked movement slides in a substantially different direction. The established slide, riding and duel framing remain separate.

Neither new phone shape turned the lens under these two inputs. The side step moved 7.24 m left with less than 4 cm of longitudinal drift in both orientations, then the normal stick led the courier through the gate. The same fixture tests controller movement ratios and blocked-forward travel. [Before](ui-proof/first-visit/gate-side-before.jpg) · [Portrait after](ui-proof/first-visit/gate-side-after.jpg) · [Landscape after](ui-proof/first-visit/gate-landscape-after.jpg) · [Portrait measurements](ui-proof/first-visit/gate-portrait.json) · [Landscape measurements](ui-proof/first-visit/gate-landscape.json)

Reproduce at the south entrance with `node tools/look/touch/gate-steering.mjs --strict --save /tmp/combat-evidence/keyboard/1797177294989-5-rock.json` and repeat with `--layout landscape` in a separate proof profile.

### First visit · Dialogue camera brief

The independent report’s Nettle and Imra captures show the travel lens pitching from above the subjects while the dialogue box covers their torsos. A native Continue to Nettle reproduced her obscured portrait and left only 4 and 8 pixels of space between the two face centres and the box after rotation to 874 × 402. Both were at a similar screen x under the awning. Measure the eyes and shoulders as a pair, reserve the section above the live box, and use a nearby camera at actual eye height with visible cheeks and cloth. The authored directional preference is across the conversation with the speaker’s face toward the lens. Sample both sides for a physical opening. The portrait should still carry some of the alcove, and the short landscape should retain at least a readable waist-up speaker and near shoulder. [Portrait baseline](ui-proof/first-visit/nettle-portrait-before.jpg) · [Landscape baseline](ui-proof/first-visit/nettle-landscape-before.jpg) · [Baseline geometry](ui-proof/first-visit/nettle-before.json)

§§9.4 and 9.5b call for measuring occlusion and sharing the tested collision path. Use the camera's existing 0.22 m clearance, held in a static sweep test while picking the dialogue composition, and preserve the frame's existing boom validation and scene lighting. Keep the normal transition and choose again on a genuine device layout change. [Camera reference](../reference/max-ladders.md#17-camera-and-lens)

### First visit · Read the diamond and the route

The in-world diamond reports its own live 3D range, including a handhold above the courier. Chart still reports the full route distance. A nearby turn stays visible past the ordinary destination cutoff. The live objective slot gives the authored Razor approach or summit descent when that is the actual next turn. At Lastwater Watch it names the striped gate, then the sand chute. The physical watch-post surface and descent path are checked in the shared route service.

The dialogue lens projects both residents into the free aperture, then checks the candidate lens and two points per figure against the live world. It samples below the canopy at eye height, holds the selected side through the line and gives ordinary look control back immediately when it is used. Nettle’s first chapter conversation at 402 × 874 now sets the eyes around y ≈ 270. On rotating the same line to 874 × 402, the eyes are at y ≈ 90, with 124–128 px before the panel and the visible shoulders facing each other. One layout test mocks a wall to prove selection of the open side. [Portrait shot](ui-proof/first-visit/nettle-portrait-after.jpg) · [Landscape shot](ui-proof/first-visit/nettle-landscape-after.jpg) · [Measured composition](ui-proof/first-visit/nettle-after.json)

### First visit · Find the control by its mark

The Controls page now puts the actual equipped combat glyphs beside their instructions. The two chevrons are named Jump, the running figure is Dodge, and the curled lash, aiming circle and the actual lock brackets each have a distinct row. Keyboard and controller use the live mapped key names. At 130% reading size all 11 touch entries and 16 glyphs fit their rows without intersection in four phone viewports. Portrait keeps one reading column, while both landscape widths show the familiar actions in paired rows. The player reached Change controls by native scrolling and returned to Settings. [Portrait](ui-proof/first-visit/controls-portrait.jpg) · [Short landscape](ui-proof/first-visit/controls-short.jpg) · [Measurements](ui-proof/first-visit/controls-reading.json)

After merging the physical Watchpost fix, the earned Nettle replay climbed the lip, displayed 2 m on the rim and reached the summit at full health. The first descent turn displayed 3 m to the striped gate while the route to Brask still measured 96.75 m. It showed 7 m at the chute and 5 m mid-slide, then restored Brask's name after reaching the town floor. The same inputs reached Brask and unlocked practice at 145/145 HP. [Striped-gate cue](ui-proof/first-visit/watch-gate-cue.jpg) · [Chute cue](ui-proof/first-visit/watch-chute-cue.jpg) · [Native slide](ui-proof/first-visit/watch-slide-cue.jpg) · [Measured turns](ui-proof/first-visit/watch-route.jsonl)

Replay with `node tools/look/touch/journey.mjs --seed /tmp/combat-evidence/keyboard/1797177294989-5-rock.json --until practice --orientation portrait --watch-receipt` using an empty test profile.

### First visit · Space at the wreck

Imra’s ordinary prompt already opens with room to look across the fire. Deliberately walking much closer reproduced a separate problem at the wreck. At 0.30 m the two rigs touched even after the lens found an unobstructed view. The courier now takes a small grounded step when their centers are closer than 0.55 m. That step uses the existing capsule and checks support halfway and at the destination. It tries a sidestep if a wall blocks the direct line and stays in place if the way is closed. The NPC keeps their position and the conversation continues normally. [Ordinary prompt](ui-proof/first-visit/imra-prompt-portrait.jpg) · [Original close overlap](ui-proof/first-visit/imra-tight-before.jpg) · [Original measurement](ui-proof/first-visit/imra-tight-before.json)

A normal stick approach to the cleared wreck put the courier 0.45 m from Imra before the tap. The settled landscape shot measured 0.92 m, with the grounded collider and rendered feet agreeing horizontally within 0.002 mm. Both faces stayed clear during the same line at 402 × 874. Continuing the dialogue returned to normal play and a field drag turned the view .430 rad. A separate native check at Lastwater moved from 0.32 m to 0.92 m. The fixed tests cover an unobstructed step at 30, 60 and 120 Hz, a wall directly behind the courier, three closed directions and an interrupted step with ordinary movement immediately available. [Landscape](ui-proof/first-visit/imra-tight-landscape.jpg) · [Portrait](ui-proof/first-visit/imra-tight-portrait.jpg) · [Measured movement and handback](ui-proof/first-visit/imra-tight-after.json)

Replay with `node tools/look/touch/dialogue-framing.mjs --save /tmp/combat-evidence/keyboard/1797177244834-7-1797177244834-007-imra.json --speaker imra --layout landscape --also-rotate --tight --exit-check --strict` in a fresh profile. The named native export already cleared the four wreck skitters.

At Per’s rubbing wall, the 130% reading setting came from the native Accessibility slider. In the live three-choice conversation both faces stayed at y ≈ 201 in portrait with the panel at y ≈ 493. Rotating the same choices to 874 × 402 left 117 px between the eyes and panel. Selecting “I will light it” with touch ended the conversation and ordinary look returned .430 rad. [Portrait choices](ui-proof/first-visit/per-choices-portrait.jpg) · [Landscape choices](ui-proof/first-visit/per-choices-landscape.jpg) · [Measured composition](ui-proof/first-visit/per-choices.json)

### First visit · An action beside the scene

The passing west-road drover formerly put the interaction button across the courier’s torso. The ordinary on-foot prompt now finds a free slot alongside or above the projected bodies. Its slot stays put while it fits and holds still while pressed. The sizing includes the actual nameplate, route marks, controls and reading notices. The same fixed-clock caravan crossing cleared the courier and drover at 402 × 874, 874 × 402 and 1440 × 900. Existing mount and combat actions retain their authored placement. A prompt that has been cleared stops painting and accepting taps immediately. [West road before](ui-proof/first-visit/context-west-before.jpg) · [Landscape](ui-proof/first-visit/context-west-landscape.jpg) · [Portrait](ui-proof/first-visit/context-west-portrait.jpg) · [Desktop](ui-proof/first-visit/context-west-desktop.jpg)

The first 360 px placement pass at Per’s wall left an unused gap above his name while the large prompt crowded the stick and Dodge. The placement now tries the space at the edges of the actual occupied rectangles. At 130% on 360 × 740 the prompt measured 202 × 57 px. It cleared the courier, the stick, the visible action pads and the NPC marker, with all five hit samples unobstructed. A native hold kept both “Talk to Per Onnoway” and “Read Onnoway’s new wall” available when the list rotated to 640 × 360. Touch selected the conversation, and after closing it an ordinary drag turned the camera .430 rad. The touch hold uses live alternatives at touchdown, including when the ellipsis has yet to refresh. [Crowded intermediate placement](ui-proof/first-visit/context-per-pressure-before.jpg) · [Repaired placement](ui-proof/first-visit/context-per-pressure.jpg) · [Rotated choices](ui-proof/first-visit/context-per-choice-landscape.jpg) · [Native hold and return](ui-proof/first-visit/context-per-native.json)

On the ordinary Nettle approach at 640 × 360, 130% reading and the left-handed layout, “Talk to Old Nettle” fit in two intact lines above the move stick. Reserving the stick’s resting position stopped the prompt from jumping into a new slot just as the player released the stick to touch it. The training handhold stayed in view. Her dialogue used the existing tap and continued after turning the phone. The wall by the awning still fills the right side at this approach angle. [Nettle approach](ui-proof/first-visit/context-nettle-short.jpg) · [Hit target and prompt clearing](ui-proof/first-visit/context-nettle-short.json)

At Imra’s short landscape handback, a field drag reached the newly shown optional Talk chip while it was still handling presses on touchdown. The optional greeting reopened with zero camera movement. Ordinary chips now commit on a short release. A deliberate drag moves the camera from the same contact and cancels the pending interaction, including while its hold menu is still waiting. The retry began the drag on the visible Talk chip at 640 × 360 and turned .430 rad with no new dialogue. [Reopened greeting](ui-proof/first-visit/imra-handback-before.jpg) · [Returned to play](ui-proof/first-visit/imra-handback-after.jpg) · [Native drag](ui-proof/first-visit/imra-handback-after.json)

At 1440 × 900, a virtual standard gamepad showed X on Per’s prompt. Holding X opened both Nearby actions. The D-pad and A reached and selected the conversation in the same browser. The first clear event measured zero opacity, hidden visibility and no pointer events. Physical controller and handset tests remain open. [Gamepad prompt](ui-proof/first-visit/context-per-pad.jpg) · [Gamepad input and menu results](ui-proof/first-visit/context-per-pad.json)

Replay the composition with `node tools/look/lenses.mjs --views p,l,d --hud --url http://127.0.0.1:5474/ proof/passing`. For the native touch approach and choice rotation, use `node tools/look/touch/dialogue-framing.mjs --save /tmp/dunes-touch-actual-game-complete.json --speaker onnoway --layout portrait --large --short --also-rotate --prompt-check --nearby --strict --exit-check` with a fresh profile.

### First visit · Reading and first Lash brief

The uncoached wreck visit could read Imra’s Talk prompt before it could read her job against the sun. The world label’s role starts at 0.95 rem, with light ink over scenery and a shadow. Keep the name and actual role together on a small indigo ground at conversational distance. Preserve the quest diamond and the space around the figure’s head. Use the selected reading scale and check both sun and shade. The blue-gray brass palette stays in the existing overlay. No 3D surface is needed for the label. [Uncoached wreck approach](critic/r18/visit/evidence/15-talk-range.jpg) · [Presentation reference](../reference/max-ladders.md#19-interface-and-presentation)

At Nettle’s first load, the journal names the job, the route diamond names the place and the live cast selects a particular suspended loop. The independent visitor tried dragging from the button to the loop and lost the horizon. While that required step is tracked and tutorials are enabled, let the existing one-line objective give the next action. When the loop is selected by the real lash resolver, show the real input and light its existing action affordance. Keep the anchor itself visible. Settle into the selected state once, then return the tracker to normal when the load catches. §10.14 leaves the middle to the game and allows one transient edge notice. Match the already working action and keep high pressure, no-hints and reduced-motion layouts quiet. [Uncoached search](critic/r18/visit/evidence/60-lash-drag.jpg) · [Interface rules](../HOW-TO-GRAPHICS-BIBLE.md#1014-a-quiet-hud-as-rules-with-tests)
