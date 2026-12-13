# Combat play review

This register connects the [original scoring rows](../../REVIEW-R1.md), [borrowed fixes](../../BORROW-R1.md) and [remaster checks](../../REMASTER-PLAN.md#r1-repair-contract). The baseline observations in R1 came from V1. The [combat notebook](../combat.md) records reproductions and the builds they used. The [second keyboard journey](journey.md) is assisted input on one unchanged game build. The simulation tests supply positions, gear and button edges. Neither kind of evidence establishes how a new player reads a tell.

## Required checks

| Fix | Rows | Observed | Further work |
| --- | --- | --- | --- |
| 2. First road | W1, M7, U11, A5 | Reproduced incoming hits before input. A two-minute idle passed at 264c562. threats.test.ts bounds warnings and counts an attack until the last delayed impact. | Real New, Pause and Continue passed below. Audit the one-time controls in the interface review. |
| 3. Singer | M7, M8, W7 | threats.test.ts starts a hostile volley and area just before a protected mode. singer-landing.test.ts carries an actual catch, voluntary leap and handback. The second journey finished the ride. | The [Gilt Finback replay](../combat.md#release-and-plate-clearance) now combines all six with a live event pack and two different lock attempts. [The rematch](rematch.md) cleared the first band by altitude. A later [mounted dive](rematch.md#diving-and-bearing-weight) registered at +3.44 m. A live crossing at ground level is still open. |
| 4. Hunts | W4, W5, M7, A4, A5 | Reproduced the abrupt shell ambush. hunts.test.ts checks the Captain's boundary, retreat, lethal attempt and two ways to win. clatter.test.ts has three level-five wins with the same kit. The second journey pulled Rusk in a live fight. | Check all nine approaches, retreat, death and return with streamed actors. Capture real Clatter attempts. Review silhouettes separately from timing. |
| 5. Range | W5, M7, M10 | The second journey brought all six cores down at full health with active steering, diving, ramming and boarding. The mobile bow is viable. | Stationary bow now checked below. Check the audio review for roar coverage at distance. |
| 6. Lens | G4, P3, P4, M12 | The earlier skitter, roof-post and elbow occlusions have measured repairs in the notebook. The second journey kept the ascent and fall visible. | [Steep descent and dismount](../combat.md#release-and-plate-clearance) now have a reproduction and measured repairs. Audit both orbit directions, mesh clearance and ordinary lock occupancy across the required encounters. |
| 10. Aim | M9 | The original hold behavior was present in combat.ts. lash.test.ts checks first release, second press, cancellation and stance change. The desktop journey uses a click while shooting on the move. | The actual pointer, pause, blur and holster transitions passed below. Cross-check the interface lane's moving kite captures. |
| 13. Body | A2, A3, P4 | wake.test.ts covers the 25 m drop, protected exits and moving support. The keyboard run boarded from a leap and completed seven casts. | Recheck planted slip at the moving shoulder and wake and ordinary slide runout. Cloth and foot appearance remain part of the body pass. |

## Beyond the repair list

- W6 and W11. New defense waves, bounties, cleared-fight memories and the road shelter have specific rules. The second journey reached a real shelter. Review repeated play with unchanged equipment and compare the original failed approaches.
- G6, A3 and A5. Inspect the leg flare, the light after a Stair kill, and muted ordinary attack starts. A damage number can establish a hit but cannot establish whether there was enough room to see it.
- P7. The in-game ledger, save and pilot trace confirm an unboosted ending without death or an automatic movement rescue. This leaves the fresh player and physical handset checks open.
- The other R1 items involve startup, town, mounts, routing, interface and speakers. See the [world](../story.md), [interface](../ui.md) and [integration](../../LOOK.md) records for their evidence.

## Stationary bow, both phases

I kept the original Horn Bow regression and added two level 15 comparisons using the second campaign's final equipment and the southern sand (−75, −81). The simulation starts with the target already in position. No movement, dodging or healing is requested, but every shot tracks the nearest exposed core and adds elevation for range. On the Banner Longbow it holds for 21 ticks out of 29 at 30 Hz. The tests check that arrows actually deal damage and that an intact target remains when the shooter dies.

On decb796 the limb attempt dealt 24,840 damage and the chest attempt 11,411. First incoming damage was at 10.4 s and 8.2 s respectively. The rider build had 535 HP in both. It fell at 36.1 s and 28.8 s. In the paired footprint controls, taking a step after the first marker avoided the damage at impact. Staying on it did not. The [active journey](journey.md) had more than two minutes in chest phase without taking damage. It used quite different positions and timings.

Reproduce with `DUEL_TRACE=1 pnpm exec vitest run --maxWorkers=1 --disableConsoleIntercept test/uzur.test.ts -t 'stationary archer|the fall waits'`.

## Opening replay

The desktop pilot used an empty profile and 1280 × 800 on decb796. The observer read the current hostile actors, active attack reservations, warnings and HP on each animation frame. The trace shows no skipped game frame indices in any interval below. The three waits began with player control. No combat input until the final wait ended.

| Interval | Frames | Lowest HP | Peak simultaneous attacks | Peak warnings |
| --- | ---: | ---: | ---: | ---: |
| New and hands off for 120.03 s | 3,505 | 120 | 0 | 0 |
| Resume after Pause, 10.03 s | 302 | 120 | 0 | 0 |
| Reload and click Continue, 10.03 s | 302 | 120 | 0 | 0 |
| Engage, clear, talk and travel through z 54, 36.03 s | 993 | 120 | 1 | 1 |

The Continue page clock started again. At +12.17 the courier hit the first skitter. By +12.82 one attack slot was held. Skitter 83 began its bite warning at +14.695, struck at +15.312 and began recovery at +15.514. The slot cleared at +16.101. The last skitter died at +16.952. The courier took no damage. During the walk the highest hostile level within 18 m was one. Tamsin's objective opened at +48.10 at level two, 145 HP. This is one successful approach. The one-slot rule also needs to hold if a second pack is deliberately brought in.

Reproduce with [the opening option](../../../tools/look/desktop/README.md#opening-replay). The full transition trace stays in the chosen output directory.

## Pointer and sight

The desktop observer used the earned ending profile and Banner Longbow at 1280 × 800 on 118f760. The first check had to stop because the media client pinned focus to the game even while another tab was active. After disabling the focus override, moving to a blank tab triggered the real window event. The observer never dispatches an artificial blur.

At 1.966 s the drawn bow had a 64° field of view. After a right click at 2.316 s the button was already up, aim was at 1 and the view had tightened to 48.10°. At 2.916 s it was still 1. The next click lowered it to 0. Each later check raised the sight first. Escape paused at 3.599 s with no lock and no aim. At 4.315 s the blank tab had focus, lock was gone and aim was 0 even though the client had yet to pause. At 4.365 s focus returned and the game was paused. After resuming, the last click brought up the sight. Holding Tab for .68 s holstered the weapon. At 5.765 s the view was back at 52° in third person with no aim. These are sampled simulation times. Run the [sight check](../../../tools/look/desktop/README.md#check-ranged-aim) to write a new trace.
