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
