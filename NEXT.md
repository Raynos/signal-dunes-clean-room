# Signal Dunes · what’s left after V2

**The V2 tech demo is complete at [`b5521f8`](https://github.com/Raynos/signal-dunes-clean-room/commit/b5521f814c2f4d96daa33b3df99344f26cf3bed5).** The ten-chapter campaign caps at level 15. The [finish pass](docs/look/critic/r55/README.md) passed 1,557 tests in 159 files, type checking, the production build and a short browser check against both development and production. The [earlier finale](docs/look/critic/r52/README.md) covers both climbs, credits and Continue.

**If work resumes, start with the five evidence reviews below.** For the next coding session, prioritize any reproducible phone or desktop HUD problems, then investigate startup cost. Use the saved scenes for quick checks. Reserve full playthroughs for a separate release review.

The [formal board](docs/V2-PROGRESS.md) covers an older build, `e147376`. It verified 95 of 124 outcomes, leaving 22 partial and 7 open. All 29 are indexed below. An unchecked audit ID means the evidence still needs review or collection. It does not necessarily indicate a missing game feature.

## First pass · review evidence already collected

Check these against the original acceptance criteria before repeating any work. Record the revision and any remaining gap in the [audit source](tools/plan/outcomes.txt).

- [ ] **W13 · Close camera.** Review the [two full turns beside the axle](docs/look/critic/r54/README.md) and [lens tests](test/lens.test.ts) for both directions, loss of sight behind cover and the return after releasing look.
- [ ] **H11 · Market traffic.** Compare [all four approaches](test/market-roads.test.ts) at noon and night against the vendor list. Check any uncovered trade prompts while crossing traffic from either side.
- [ ] **H13 · Touch.** Reconcile [moving-target and cancellation tests](test/touch-tracking.test.ts) with the portrait and landscape checks for Chart zoom, pinning, aim, lock, swipe, rotation and returning to the tracked job. Retain a repeatable browser trace for any uncovered combination.
- [ ] **S14 · East road.** Review [Red Road storm coverage](test/red-road-storm.test.ts) for both directions, both service shifts, trade, shelter and access to all four gates.
- [ ] **R03 · Lock visibility.** Review the [30 takes](docs/look/critic/r55/camera.json) against the 95% visibility threshold. Of 7,176 locked frames, 7,123 were central. No obstruction, solid-camera frame or render-budget overrun was recorded. Preserve the distinction between centering and visibility. Inspect any exceptions on the chosen release revision.

## Practical engineering follow-ups

- [ ] **Startup and bundle size.** Vite reports a 5,295.75 kB minified kit chunk against a 4,000 kB warning threshold. Measure cold load, parse time and first playable frame on a phone before changing loading or bundling. Keep the boot failure recovery path working.
- [ ] **Desktop HUD.** Check 1440p and ultrawide with concurrent combat cues, toasts, events, prompts, boss bars and large text. Look for overlap with the compass, reticle and target.
- [ ] **R04 · Movement and contact.** Check hands, boots and landings on slopes, moving supports, both mounts and the giant. Inspect the 25 m fall, damage, safe recovery and cast clearance at 30, 60 and 120 Hz.
- [ ] **R05 · Sound.** Listen on hardware across the release routes. Check the [sound inventory](docs/look/audio-inventory.md), mix, first gesture, interruptions, resume and equivalent visual signals with audio muted.
- [ ] **R06 · Visual quality.** Compare Old Clatter, the Lastwater well and Uzur-Tor with the [registered targets](docs/look/targets/README.md) on one build. Review noon orbits, ordinary moving play and stills. Include the courier’s hands, street crowds, mount contact, the Singer’s tail, Rusk in shadow and the leg-core break.

## Gameplay coverage still due

Use short encounters or saved checkpoints where possible. Keep staged results separate from earned progression.

- [ ] **T04 · Traversal.** Cover each major face from the side and halfway up. Try early launches, missed landings, safe returns and uninterrupted runouts.
- [ ] **T17 · Western loop.** Collect across the west, dismount voluntarily and return to the wreck in one continuous trip with ordinary controls.
- [ ] **S12 · Equipment.** Complete the mastery checks for all eight kits in earned gear. Include moving targets, interruptions and resuming after a canceled action.
- [ ] **S13 · Hunts.** On one build, pass by, engage, flee, lose, return and win against each of the nine named hunts. Verify each retry position.
- [ ] **L09 · Contracts.** Complete The Dry Run, Gut and Glass and The Proving Contract on one earned character. The [combined hand-in test](test/dry-run.test.ts) stages travel and drops. Check real collection, dialogue, payouts and saved rewards.
- [ ] **L19 · Economy.** Add a completionist ledger to the two existing earning paths. Compare actual prices, earnings, purchases and when each upgrade becomes affordable.
- [ ] **L23 · Population.** Review every rare variant, ordinary enemy role and incidental animation at gameplay distance. Record missing or repeated behavior and where to reproduce it.
- [ ] **R07 · Roads.** Travel each road in both directions. Record gaps between discoveries, interactions, service access and representative unstaged clips.

## Fresh-player and device checks

These need people or hardware. Group observations within the same sessions where practical.

- [ ] **W14 · First hunt.** See whether a new player can explain the sand bank and choose a different rematch route without prompting.
- [ ] **H10 · First visit.** Ask a first-time player to find the watch-post, range, shop and pen while keeping the tracked route.
- [ ] **H14 · Public rescue.** Observe whether someone notices an unannounced caravan attack, joins it and changes the result by cutting the trace or bracing the wheel.
- [ ] **M20 · Dungeon and finale.** Observe a muted puzzle solve and whether the player recognizes the climb from First Sight. Check hind-leg visibility, the timing of the shrug, both ribs, planting the Heart and safety around the player after victory.
- [ ] **L14 · Discoveries.** Observe unaided discovery of each collectible kind and playback of the assembled Voice fragment. Existing checks cover the 72 physical objects and saved book.
- [ ] **R11 · Five new players.** Record predictions about muted threats, unclear directions, unfair deaths, slow stretches, changed tactics and voluntary rematches.
- [ ] **R09 · Physical phone.** Play on iPhone 17 Pro in Safari, portrait first, then landscape. Check the first audio gesture, simultaneous controls, tracking a moving kite, rotation, browser bars, home indicator, interruption recovery and saved return. Complete an independent earned journey if pursuing release approval.
- [ ] **R10 · Sustained performance.** During that phone session, compare cold and 20-minute readings in Lastwater, a crowded fight and Uzur-Tor. Record heat, frame times, stalls, memory and input delay.
- [ ] **R08 · Desktop campaign.** On the selected release build, have an independent player finish in earned gear. Cover deaths, retries, phase restores, credits, Continue and postgame. Retain any failures with their saves.

## Formal release work

- [ ] **E08 · Inventory.** Reconcile world objects, actors, equipment, [UI](docs/look/ui-inventory.md) and audio into one list with weaknesses, owners and evidence.
- [ ] **E09 · Original repairs.** Reproduce the [13 repair cases](docs/REMASTER-PLAN.md#r1-repair-contract) on the preserved baseline and the candidate under matched conditions.
- [ ] **R12 · Independent review.** Complete two consecutive blind visual rounds and reconcile two independent reviews of all 56 criteria. Keep severity ratings and unresolved findings.
- [ ] **R13 · Handoff.** Choose the exact release commit. Follow the [receipt instructions](tools/plan/README.md) in a clean worktree, update the board from evidence, validate media, document remaining risks and obtain owner sign-off.

## Quick checks

Run `pnpm dev` on port 5460. In another terminal, the [short browser check](tools/look/touch/v2-finish.mjs) uses an isolated Chromium session with the saved Chapter 9 journey. It exercises Continue, draw timing, Journal selection, autosave, rotation and reload.

```sh
node tools/look/touch/v2-finish.mjs
pnpm exec vitest run --maxWorkers=5
pnpm build
git diff --check
```

For production, start `pnpm preview` after building and pass `--url http://127.0.0.1:5461/` to the browser check. Screenshots go to `shots/v2-finish/`. Run `node tools/media/check.mjs` when updating the media collection.

[Original V2 scope](docs/V2-PLAN.md) · [Release criteria](docs/REMASTER-PLAN.md) · [Visual and gameplay records](docs/LOOK.md) · [Save compatibility](docs/SAVES.md) · [Archived checkpoint log and V1 notes](https://github.com/Raynos/signal-dunes-clean-room/blob/b5521f814c2f4d96daa33b3df99344f26cf3bed5/NEXT.md)
