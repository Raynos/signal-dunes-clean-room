# Native touch journey

The pilot plays Signal Dunes in a desktop Chromium phone viewport through CDP touch contacts. It reads live positions, objectives and the same route service as the player’s Chart to decide where to walk and what to frame. Every interaction, lock, strike, rest, dialogue and menu action still goes through the touch surface. No fake clock, teleports, virtual input actions, forged items, quest writes or edits to the browser’s saved game. This is assisted navigation by a pilot that knows the route. It is a separate check from a person playing on a handset.

Use Node 22 or newer, Chromium through `agent-browser`, and an ordinary running game server.

```sh
node tools/look/touch/journey.mjs --url http://127.0.0.1:5474/ --fresh --verifyMenus --until warden
node tools/look/touch/journey.mjs --url http://127.0.0.1:5474/ --reload --until warden
node tools/look/touch/journey.mjs --orientation landscape --until razor --verifyMount
node tools/look/touch/journey.mjs --orientation landscape --until cradle --seconds 350
node tools/look/touch/journey.mjs --orientation portrait --until jun --rest rest_saltcutters --seconds 440
node tools/look/touch/journey.mjs --orientation portrait --until kesh --rest rest_kesh --seconds 440
node tools/look/touch/journey.mjs --orientation portrait --until gate --seconds 440
node tools/look/touch/journey.mjs --orientation portrait --until tremor --seconds 480
node tools/look/touch/journey.mjs --orientation portrait --until rest_pulpit_delivery --seconds 180
```

The first pass walks from the title to Lastwater and earns the town checkpoint. The second returns through the real title, chooses Continue and reports the restored position. Add `--rest` with an actual camp or bed ID to walk there and take that checkpoint through its interaction. Keep the same URL, session and output directory for a continuation. The output directory defaults to the ignored `shots/touch-journey/` path. It holds screenshots and a JSONL trace next to an isolated Chromium profile. Keep saves in that profile. A different output directory and session start a distinct run. `--fresh` refuses a browser with a save.

Select portrait or landscape with `--orientation`. `--verifyMenus` checks the actual Chart, rotates the viewport, pinches to zoom, uses the zoom and recenter buttons, toggles Mono and restores it, then checks the Journal, Pack portrait rotation and Road Channel. `--verifyMount` is for the `razor` stop at the pen. It waits for the saddle and taps Dismount in each orientation, recording pad size and overlaps, then mounts again. Repeat `--equip <item_id>` to equip specific items already earned into the Pack. Gameplay is paused at a successful stop, when the pause button is available. `--seconds` is a wall-time limit. A stalled objective is recorded with its last state and a screenshot. Ctrl+C lets the pilot finish its current contact sequence and pause.

`--until rest_pulpit_delivery` follows the real compass to the windlass, presses its offered interaction, and waits for the lower landing checkpoint to appear in the native save. It records boarding only after the player enters the carriage. The safety check can refuse an occupied landing.

`--until ending` follows the final storyline through its completion record, opens the credits and returns to Lastwater. The pilot opens the record again from Pause and checks the same completed summary. After a natural finish, `--reload --until ending` verifies that the existing title Continue restores that saved record and repeats the same checks.

On an earned save use `--reload --until ending --full-credits` to let the roll finish. Omit `--full-credits` to exercise the button on Continue. Wait for the pilot process to finish before reloading the same tab. The ledger screenshot is taken before the return and position checks.

The [portrait campaign](../../../docs/look/critic/r30/README.md) reached level 15 with two deaths, one rescue and several interruptions. The trace records the actual position before and after the credits. Previously completed saves may start from an earlier camp, in which case the button says “Resume journey”. Completing the last meeting now records Lastwater once. Later camps take precedence.

The native campaign completed the landscape credits roll and repeated the same ledger in portrait after title Continue. The [look log](../../../docs/look/ui.md#the-crown-ending-and-postgame-on-touch) has the actual record, device sizes, gameplay stops and the subsequent touch relay entry and exit.

Use `--until chest` or `--until crown` to pause at the next Uzur-Tor phase. Add `--ram-legs` to call and climb the Singer before steering through leg contacts, or `--ram-chest` to line up a chest ram and shoot while the mountain slumps. `--rib-chest` attempts the optional diagonal shot from the broken side before the final chest core. The regular path shoots from the ground if the two rear legs are already down. The pilot reads world collision and available core positions to pick a firing position. It then walks, aims, draws and releases normally. Continue using the same profile and the same earned equipment when switching approaches.

The pilot can also be driven by individual touches. Run one command at a time while the automated route is stopped. `state` reads the live trace and `tap close Resume` continues from a pause. `look` takes yaw and pitch radians. `walk` takes horizontal and forward stick axes and a duration in milliseconds. An optional fourth argument is a pad to hold alongside the stick. `press` uses visible screen coordinates and a duration. `shot` saves the complete frame.

```sh
node tools/look/touch/gesture.mjs state
node tools/look/touch/gesture.mjs tap close Resume
node tools/look/touch/gesture.mjs look -0.32 0.12
node tools/look/touch/gesture.mjs walk 0 1 420
node tools/look/touch/gesture.mjs pad attack 650
node tools/look/touch/gesture.mjs rotate landscape
node tools/look/touch/gesture.mjs shot practice-kites
```

The route has crossed the Wreck, Lastwater, the Razor and Threadneedle, Erg, the Roost, the Marrow hold, the Singer voyage, the Glass circuits and the Red Gate duel. Finish the chapter-IV defense before using the portrait Singer command from `cradle`. `--rest` accepts live sites such as `rest_lastwater`, `rest_camp_bone`, `rest_roost`, `rest_saltcutters` and `rest_kesh`. Follow it with `--reload` to verify that Continue returns to the expected place. Keep the same profile through the later chapters. Record actual gameplay failures separately from pilot navigation failures.

## HUD pressure check

```sh
node tools/look/touch/hud-audit.mjs --url http://127.0.0.1:5474/ --save /path/to/completed-journey.json
```

Use a copy of a completed save. The tool loads it into a separate profile, chooses Continue on the title, sets reading and pad scale through Settings, then enters each memory through Onnoway’s actual choices. It samples the painted HUD at 402 × 874, 874 × 402, 360 × 740 and 640 × 360 in both handedness settings. `--fights rusk,cantor,uzur` and `--hands right,left` select a subset. Use `--skill-tray` to test the optional named choices and `--strict` to fail on measured intersections, blocked controls or clipped bounds.

Each sample records HUD rectangles, intersections, painted controls below 48 CSS pixels and five real hit-test points per action. The browser also holds actions with the movement stick, uses the target lock and leaves through the pause menu. The report and screenshots live under the ignored `shots/touch-hud-audit/` directory by default. Ship room for the target handset’s safe insets and check physical reach and response on that device.

Use `--safe-area` to run the same HUD audit with explicit CSS insets. The portrait fixture uses 47 px above and 34 px below. Landscape uses 47 px on each side and 21 px below. Each report records those values and checks the actual painted bounds inside them. This fixture checks layout clearance in Chromium. It leaves the handset’s system bars and physical reach for device testing.

To verify the three combat skills, add `--exercise-skills --fights rusk --sizes 360x740,640x360`. With `--skill-tray`, the pilot opens the named choices and taps each one. The regular mode uses tap, up and in, and up and out. The trace checks each activation against the live skill and its resulting cooldown. Add `--record-burst` to capture the output of the browser’s actual mix during the final gesture.

## Wardrobe and trader check

```sh
node tools/look/touch/wardrobe.mjs --url http://127.0.0.1:5474/ --save /path/to/completed-journey.json
```

Use the completed route with Banner-Breaker's Mail, Bonepicker Harness, and both earned bows. This audit imports the supplied file into a disposable Chromium profile, selects Continue and uses native touch. It verifies the actual coat and bow fittings, rotation, Equip and restore, terrain rubbings and observed creatures. It walks to Brask, opens the racks through dialogue and buys, sells and buys back the Caravan Sabre. The JSON records live equipment, marks, bag counts, size checks and the untouched input file's hash. The title must load zero item atlases. The first Pack must load one.

The four phone sizes match the HUD pressure check. Reading size is set to 130% through the actual Settings panel for the fittings, Journal and vendor. The matching 1440 × 900 captures show the desktop layout. The control checks measure rendered gear and trade targets at each phone size. Scroll both panes during manual review to see the complete bag, descriptions and all item measures.

Regenerate the original illustrated inventory atlas with `node tools/look/item-art/bake.mjs`. The local bake uses Vite's item registry, `rsvg-convert` and `cwebp`. It fails if a registered item has no profile or shares identical drawing markup.

## First play and conversation

```sh
node tools/look/touch/interface.mjs --url http://127.0.0.1:5474/ --strict
node tools/look/touch/interface.mjs --url http://127.0.0.1:5474/ --save /path/to/completed-journey.json --out shots/touch-reading --strict
```

Start the first command with an empty browser profile. It starts the journey, photographs the opening notice and settled HUD, then rotates the viewport during a simultaneous touch movement and Strike hold. The second command uses a separate copy of an earned completed save. It cancels New Game, uses Continue, sets 130% reading size and walks to the rubbing wall. All five revealed memory choices must survive native size changes and be reachable by touch. The same run searches for Lastwater in Chart, rotates the open map, tracks the filtered place and clears the pin. Both write the browser measurements and screenshots under the specified output directory.

For the Undertow, use `--until saltcutters` or `--until jun --rest rest_saltcutters` from the already earned Cradle or ride step. After an ordinary Continue at the Roost, the pilot can renew the Caller and take the usual Hook and Climb controls. It steers by the live next route turn computed for the Singer saddle. The final region pin stays available for identification. Preserve the end capture even if camera clearance fails during the final turn.

Pass `--board` with the completed save to take an actual offered bounty through the long Clerk dialogue at 130% reading size. Use `--desktop` with that save for the 2560 × 1440 and 3440 × 1440 pointer-free mouse, keyboard Chart, dialogue, ledger, credits and return checks. Choose separate `--out` and `--session` values for each check.

At Hask’s gate the alignment point and the way out are only a few strides apart. The mounted pilot uses .37 to .50 of the stick for 280 ms at a time. A full trot crossed the alignment point in both directions and turned back six times without leaving the pen. On the fresh portrait run at `4522a06` this change brought the same camel out through the west gate on the next attempt, without a reload.

## Coming back up the Erg

If the last sentry draws the courier down the south slope, follow the compass back by the striped posts. Turn toward the survey ring with the whip ready. Cast when the ring is selected and lift both thumbs until the feet touch. Repeat at the haulers’ deck and the upper bank. The pilot records the actual movement during each catch under `haul`. Run with `--lash-receipt` to photograph the pull. A previous pilot stepped towards a temporary waypoint while still in the air and dropped off the deck four times.
