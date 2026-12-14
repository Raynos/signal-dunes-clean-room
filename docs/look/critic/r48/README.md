# The stranded wagon, the buried find and the clerk’s thread

These 21 scripted takes use the desktop and two phone layouts in a browser, with prepared starts and a 60 Hz simulation. A player still needs to spot the clues and decide what to do unaided.

## B08 · The trace goes slack

![Cutting the trace, movement at the wheel, the brace, the flank and the departing team](wagon.jpg)

At [00241b6](https://github.com/Raynos/signal-dunes-clean-room/commit/00241b6) the first interaction cuts the trace at tick 46. The loose ends hang from the stake and halter. The team pulls 1.16 m, moving the wheel, drovers and interaction together by tick 140. Follow the lead camel around to the wheel and brace it at 382 or 383. Watch Nadi work the pin.

The script responds to the offered actions, fights four waves and drinks from the waterskin. With a prepared level 5 courier the cart survived at 83.5% condition on desktop, 88.2% in landscape and 87.7% in portrait. Its wheels travelled 8.9–9.2 m by the last frame. Walking away instead lost the wagon at 1155 in all three. The original Roost objective stayed tracked. The [caravan tests](../../../../test/string.test.ts) follow the wagon at 30, 60 and 120 Hz.

## B09 · On the way to Hask

![A buried cache, an echo tablet and a salt shard before approach, in reach and after recovery](finds.jpg)

The old book knew about 72 objects that lacked a field pickup. Walking within 64 cm of the first cache twice produced no offer or marks. [3be014c](https://github.com/Raynos/signal-dunes-clean-room/commit/3be014c) puts them into the scene. In these nine takes the cloth and the incised stone both appear before the prompt at 176. Interact at 196 for 29 marks or a rubbing. The crystal comes away by contact at 191. A second approach pays nothing.

[434d20e](https://github.com/Raynos/signal-dunes-clean-room/commit/434d20e) fits the shard to the eye deck and brings the rib and pool clues to traversable spots. The [field test](../../../../test/finds.test.ts) places the courier on each resolved spot in the collision world. It exercises 40 touches, 12 rubbings and 20 digs, the blocked trial and outdoor cases, 72 save requests and a second pass after serializing and restoring the book. The first four voices sound before the fall. The Heart requires the ending. Finding all four kinds, including vistas, without directions remains open.

## B10 and L16 · What the clerk remembers

![Matching crops of the same cast with a fresh cord and eight knots after Continue](threads.jpg)

At [bc6b228](https://github.com/Raynos/signal-dunes-clean-room/commit/bc6b228) the plain cast is followed by two claims each for horns, feathers, glass and brass. The capture supplies the hit events and materials. Acceptance, clause matching, payment, the mark balance on a repeat, saving and the next page’s Continue use the game. All three layouts reached eight knots during the next cast and four entries of two in the board. Colours follow the compacted cord from the throwing hand. The visible section carries up to twelve knots, showing each earned colour before doubling it. The board keeps the full count after rotation.

The [rotation test](../../../../test/board-records.test.ts) runs all nine one-time notices, waits for the three-slot rotation, supplies qualifying combat events and goes around all eight contracts twice. It checks proof consumption, the second time, zero repeat marks, a denied duplicate claim and 16 restored stamps. The [cast tests](../../../../test/lash-line.test.ts) check the hand, hook, directions, retraction and draw limit. One additional draw carries all the knots on an extended line. The plan calls for nine named bounties and eight contracts with clauses. The first checklist transposed those counts.

## Reproduce

Use a dedicated browser session for each pair. The first cast starts clean, then the second page retains that session’s save.

```sh
node tools/look/lenses.mjs --session sd-wagon --views p,l,d --pair --profile play/cut-trace play/leave-wagon
node tools/look/lenses.mjs --session sd-book --views p,l,d --pair --profile play/cache-lee play/first-rubbing play/salt-shard
for view in p l d
do
  node tools/look/lenses.mjs --session "sd-cord-$view" --views "$view" --pair --profile play/plain-cord play/returned-cord
done
pnpm exec vitest run --maxWorkers=1 test/string.test.ts test/finds.test.ts test/board-records.test.ts test/lash-line.test.ts
```
