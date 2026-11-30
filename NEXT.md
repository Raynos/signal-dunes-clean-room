# Signal Dunes: where V1 stands and what comes next

Written 2026-11-30, at the end of the V1 build.

## Where V1 stands

The whole zone is built and the main quest can be finished, level 1 to the
final boss. Type checks and the production build pass.

What has been checked, and how:

- The main quest, start to end, by the autoplay bot (`tools/autoplay.js`). The
  bot cannot whip-hook, ride the Singer, slide or path around walls, so it
  skips those steps. They were checked by hand, one at a time.
- The three bosses, by a bot that dodges, jumps rings and drinks, with no cheat
  heals: Captain Rusk at level 9 (226 s, 1 death), the Cantor at level 11
  (308 s, 1 death), Uzur-Tor at level 11-12 in three pieces (legs 343 s, heart
  212 s, climb 44 s, no deaths).
- Every NPC and interactable can be walked to (`tools/reach.js`).
- Looks, in a phone-sized headless browser, portrait and landscape, including
  close-up passes over the hero, the enemies and the creatures.

What has never been checked:

- A real phone. No frame rate, heat, touch or iOS Safari result exists.
- A person playing it through. Every "it feels good" so far is my judgement
  from screenshots and a bot.

## Next, in order

1. **Play it on the test phone** (iPhone 17 Pro, iOS Safari), portrait first.
   Note the frame rate in Lastwater, in a big fight and at Uzur-Tor; whether
   first-person thumb aiming holds a moving kite; whether Safari's bars or the
   home indicator cover any HUD button; whether sound starts on first touch.
   Everything below may be reordered by what this finds.
2. **One human run of the main quest**, level 1 to the kill, with no cheats.
   Write down every place the next step was unclear, every death that felt
   unfair, and every stretch that dragged.
3. **Uzur-Tor, judged by a person.**
   - Kill it in one unbroken fight. This has only been done in pieces.
   - The climb: can a player read the whip route to the crown without help?
   - The shrug throws the climber about every 28 s. Fair on a phone, or
     maddening?
   - The hind-leg cores: easy enough to see and hit?
   - After the kill the camps near the player stay empty for a while
     (`clearAround` in `src/boss/uzurTor.ts`). That last change was not re-run.
4. **Desktop HUD pass.** The phone layouts got most of the attention. Check
   the toast stacking rule and the full desktop UI at 1440p and ultrawide.
5. **Another harsh look pass**, slice by slice, against the bar in the README:
   anything that still reads as flat, empty or toy-like at the gameplay camera.

## How to pick the work back up

- Look server: `npx vite --config vite.look.config.ts` (port 5462), then
  `./shot.sh` from the repo root for phone-sized shots and in-page evals.
- Bots and checks are in `tools/`; each file starts with how to run it.
- Ports are this project's own: 5460 dev (`pnpm dev`), 5461 preview, 5462
  look. Other projects in this folder restart their servers by killing
  whatever listens on 5183 and 5184, which this project used to use.
- `ZONE-DESCRIPTION.md` has a local change that is not part of this work. It
  was left uncommitted on purpose.
- The repo has no git remote, so nothing has been pushed anywhere.
