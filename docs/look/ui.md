# Signal Dunes · Interface

## Read receipts

| Bible | API | Starting values |
|---|---|---|
| §10.8 · The loading screen is a game frame | Art-directed `picture`, local WebP, independent HTML and CSS, transparent 2D touch canvas | Fixed First Sight lenses, portrait at 3:4, letter contrast over the edges, dissolve on completed first frame |
| §10.11 · Interface in motion | DOM markers, CSS easing, screen bounds | One marker per target, camera directions from projection, danger suppresses decoration |
| §10.14 · A quiet HUD, as rules with tests | Pure layout and notice policy, measured DOM boxes | Four groups in safe portrait play, seven fight pads, one 2.5 s notice, no meter when safe |
| §11.2, §11.5, §11.9 · Baseline and proof | Fixed viewport browser frames, measured controls and registered comparison | 402 × 874, 874 × 402, 1440 × 900 |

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

V2 §4 and §5, Remaster §10.13–10.14. Lastwater’s survey cloth uses deep indigo for unsurveyed ground, warm pigments where the player has walked, and brass for the track that is open now. The north point, scale and readout stay legible over both fields. Preserve the existing fog, discovery filters, room depths and map controls. Map’s place rail should carry the legend and actual next decision without fighting the route.

The Journal pages use a dark notebook index and warm body paper, with the current stage tied to the same work order as the compass. Settings use a steady dark navigation rail and grouped working areas. The Audio page draws the actual stereo or mono output path. Radio reports use a compact dark feed with a reply sheet when a reply is available. Prioritize touch hit areas, scroll and reading at 402 × 874, 874 × 402 and 1440 × 900.

- The live [portrait survey](ui-proof/v2-survey-portrait.jpg) lifted the actual discovery mask without exposing new sites. The Chart zoom, recenter and rotation passed. The scale now measures the actual canvas transform in metres.
- In [landscape Journal](ui-proof/v2-folio-landscape.jpg), the current journey and its task remain side by side at 874 × 402. The [Audio page](ui-proof/v2-audio-landscape.jpg) changed the mix with a native touch toggle and drew the two paths that reach the outputs. The [portrait Road Channel](ui-proof/v2-reports-portrait.jpg) received Adel Flint’s real reply with a Chart destination.
- In the native chapter-three ride, the Razor route called for a dismount while the mobile interface offered Jump as the route off the saddle. The mounted arc now has a dedicated Dismount pad alongside Gallop and Jump. Singer Hook and Climb prompts use the actual Lash and Jump bindings. Typecheck, the production build and 257 tests passed. The production bundler still reports one oversized existing scene chunk.
- A second fresh native touch profile crossed Hask’s pen after the shared prompt resolver landed and mounted Patience through its displayed action. [Portrait](ui-proof/v2-mounted-portrait.jpg) and [landscape](ui-proof/v2-mounted-landscape.jpg) each exposed three 53 px pads and no overlaps. The same touch test activated Dismount and remounted in each orientation.
- When Field notes held a long conversation history, the [portrait Journal](ui-proof/v2-field-notes-portrait.jpg) kept its full navigation row. A native tap returned to Active. The repeated menu run also pinched the Chart with two contacts before using its buttons.
- The earned level-three [Pack portrait](ui-proof/v2-pack-turned-portrait.jpg) rendered the current build’s heroine rig with her equipped blade, lash and bow. A native touch rotated the render while the game was paused.
- The [desktop reading surfaces](ui-proof/v2-reading-desktop.jpg) were checked at 1440 × 900 through the live HUD and tab buttons. The new Chart, Journal sheet and grouped Audio controls use the same route, quest and settings data as the phone layouts.
