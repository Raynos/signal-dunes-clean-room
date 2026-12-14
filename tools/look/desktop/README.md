# Desktop journey

This assisted pilot plays the running game in real time. It reads the objective, route and actor positions, can read enemy warnings and selected targets, then sends ordinary keyboard and pointer events. It clicks New on the real title screen for a fresh profile. It never sets game variables, controls the clock, imports a save, writes to browser storage or injects logical input. The saved copies on disk are receipts. No gameplay code imports this tooling.

From the repo root, start a Vite server on an unused loopback port and run the pilot against a new session name and output directory. This example stops at the Warden.

```sh
pnpm exec vite --host 127.0.0.1 --port 5473 --strictPort
```

In a second shell run

```sh
AGENT_BROWSER_IDLE_TIMEOUT_MS=3600000 node tools/look/desktop/journey.mjs \
  --session signal-dunes-desktop --url http://127.0.0.1:5473/ \
  --out shots/desktop-journey --fresh --until warden --seconds 180
```

To resume, keep the session, browser window, URL and output directory. Remove `--fresh` and use another quest step ID or panel ID with `--until`. Each invocation has its own wall-time bound. Press Ctrl+C once to stop after the current action. The pilot releases held inputs and asks for Pause unless a menu or conversation is already open. A conversation can leave the world clock running. With an existing save, `--reload` asks for a normal title Continue and returns to the earned checkpoint. It is unnecessary for ordinary resumes.

The step names and route decisions correspond to the current campaign. Read the append-only trace.jsonl for sample times, objective progress, selected equipment, warnings, nearby enemies, current cooldown, grip and player position. The title, step, milestone and stop images use a timestamp and local sequence number. The normal game has variable frame times, actor paths, weather and rolls. This is a reproducible input driver for supervised runs. A traversal miss, blocked path, death or dialog choice can need a different approach on another run.

When the run is done, close only the isolated session.

```sh
agent-browser --session signal-dunes-desktop close
```

## Through the ending

Use `--until ending` to include the three epilogue conversations and stop at the journey record. The final campaign steps also accept `climb_out`, `it_walks`, `legs`, `chest`, `crown`, `fall`, `victory` and `epilogue`. The optional stop `--until sheltered` stops on resolution of the evacuation. Check the record for its actual result.

The pilot holds F on sand, casts for the passing Singer, steers relative to the head, draws on exposed joints, then looks for an opening to jump off near a broken side. The second chest shot is across the body from the released rib. On the way up it waits for the intended anchor to win the normal cast selection. It can reach the other route from the ground or fall back to an elbow. During the final quiet beat the pilot releases all controls and waits.

Each invocation appends to the same trace. Key, mouse and pointer records use the last observed simulation time and include a separate wall timestamp. A frame records the currently presented state about every 400 ms. A cast entry records an attempt. A land entry identifies the support reached. The saved section and closing screen confirm the result. Automatic safety-net movements appear as `rescues` on frames, distinct from the road rescue count in the journey record. Pausing and continuing a saved game change the relationship of wall time, page time and accumulated gameplay time. The wall-time cap includes title loading.

## Opening replay

For a fresh profile, add `--opening` to the first command that runs the pilot. Keep `--fresh --until warden --seconds 180`. The extra observer waits 120 simulation seconds after New, then another ten after Pause and a further ten after reloading to the title and clicking Continue. The post-Continue clock starts again. Input begins only after the last wait. Use a separate session and output directory for this run.

The trace includes an `opening` summary per interval. The `opening-walk` entry records any change to hostile HP, attack state, active warning source, attack slot count or player health until crossing z 54 on the Salt Road. A skipped frame count means a change could have gone unseen. A clear before the first warning leaves the length of the tell unmeasured, and the pilot asks for a new attempt.

## Check ranged aim

With a ranged weapon equipped on the current save, run `node tools/look/desktop/sight.mjs` using the same `--session`, `--url` and `--out` after the journey has stopped. Use a dedicated browser session with one tab. The check opens a single blank tab and closes it to test real focus loss. The pilot releases the media client's focus override first.

The check clicks Continue, draws the current weapon, toggles aim twice, then repeats the first click before Pause, before losing focus and before holding Tab to holster. It verifies button release, lens state and pointer lock in the trace and records the sight, Pause and the final free view.

## Rematch

With a completed campaign in the profile, use the journey command with `--memory uzur --seconds 580` in place of `--fresh --until warden --seconds 180`. Supply an empty output directory. The pilot reloads, clicks Continue, walks from Lastwater to the rubbing and chooses the named memory. Keep the normal controls and watch for blocked approaches. The attempt spends the available water inside the memory and updates the real record on the save. Inspect `result.last`, not the pilot exit code, for a clear. Other accepted names are `rusk`, `cantor` and `relay`. Allow a longer time for the relay.

The `band` records sample live expanding rings while riding. Gap is the signed horizontal distance to the moving front. Compare its magnitude with width and the feet's height above the floor with reach. The dive button and the observed safe flag are separate from the hazard's hit result. These samples use the pilot's observation rate. They can miss a brief overlap.

The late transfer trace adds a `flight` entry on samples after release near the moving body. Eye, camera quaternion and field are the actual rendered view. Each section contains the xyz centre, xyz forward tangent and radius. A negative gap to a sphere is an approximation to a skin overlap. Confirm the angle in the image and check the rig mesh separately.

On the way back to Ysolde, a nearby rim can be nearly 40 m above the return path. The shared observation's `d` is horizontal. Both pilots now limit the vertical search for an ordinary cliff to 34 m and continue toward the route's lower stage if the top is too high. The game makes the actual selection from the hand. The mountain's longer casts have their own driver. The Chapter IV return test at `a2d6a07` paused at (−105.57, −5.56, −186.05). With this change the same session reached Ysolde by three casts on the next approach.

## Moving limbs

Use `--memory uzur --ram-view` to record the riding intervals. The observer takes a sample after rendering each active mounted frame. It looks up the current mount and boss each time because entering a memory can replace them. The short rays at boot and normal eye height test the moving rock hulls. The near ray starts at the actual camera and follows its view out to 18 m. A hit beside a planted foot can be entirely legitimate. An origin inside the stone needs a closer look.

The `mounted` row includes pose, joint angles and the first six Singer sections when near a limb or an obstruction. Check adjacent frames against the simulation clock. The physics world can be one placement behind the visible rig. Check both placements in a reproduction. The observer holds 360 samples at a time and reports any overflow at `mounted-end`. It leaves the requested look and mount controls alone.
