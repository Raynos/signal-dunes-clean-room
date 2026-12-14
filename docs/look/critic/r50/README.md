# Field visits after the work is done

The quest list said a flag had gone up. The fire was still bare. A survey of the actual scene showed **all eleven** local side-story meshes at the world origin, up to 222 m from the interaction. Placement now survives the batch builder, including clones left by road events, the moving caravan signal and the second toll arm.

## The visits

Each pair reads left to right, from fc298e6 to 75cbe03. Both builds load a prepared journal with the side stories completed. These are staged browser views with daylight held. The camera follows the site, so it moves with objects relocated to clear the tent, crate and wagon. Hask’s board is photographed from the rider’s side in the second view.

![Pairs of before and after game views of Ysolde’s nest, Kesh’s cloth, the ledger, surveys, bell and trace](sites-1.jpg)

The first row follows Ysolde and Kesh. Four blue shells have different speckling. Each vanishes from its original nest when picked up, including across Continue. Burning the Banner leaves the mast standing. Bringing the family keepsake home raises a plain cloth with one crooked stitch. Both visits have different responses after the mountain falls.

The second row shows Mardin’s entry in red and the surveyor’s two profiles. Below them, the bell stands clear of the Pilgrim’s tent and the repaired trace hangs beside the wagon.

![Before and after views of the braid, cutters’ rack, race tally, cistern and Brask’s rack](sites-2.jpg)

Onnoway’s twelfth display uses its own wall. The placement fixture covers the eleven local meshes. Passing these views does not establish that someone found them without help.

## Checks to repeat

- In `tools/look/lenses.mjs`, run `--views d,p --pair --profile proof/keepsakes`. All 22 visits resolved at the requested position. `proof/landmark-approaches` gives the overhead view. [Render checks](../../../../test/road-story.test.ts) exercise copies, the toll, the signal and visibility changes.
- [Open approaches](../../../../test/return-sites.test.ts) samples 24 bearings with the built collision world, active prompt and a ray from standing eye height. Six sites have 24 clear positions each. Onnoway’s wall has 20. The world stamp remains `8a7f068ae12e19f0`.
- [Two debts and three farewells](../../../../test/lastwater-return.test.ts) uses the game’s registered sections with in-memory storage. Quest events stand in for finds and Vane’s defeat. Actual dialogues, hand-ins, reloads, changed greetings and new interactions run on both sides of the ending. The separate finale suite resumes from the fall, interrupts the silence twice and checks all six speaker orders with and without Old Salt. Leaving during a reply earns nothing. Closing the page after a finished conversation keeps its credit. The chapter pays once. [Mountain tests](../../../../test/uzur.test.ts) cover the physical phases.
- [The speaker survey](../../../../test/speakers.test.ts) measures all eleven animated speakers from behind and off one shoulder at 30, 60 and 120 Hz. After half a second the greatest error was 2.7° at the root, 9.0° at the chest and 13.4° at the head, rounded up. Checks follow the left iris, the actual head and chest bones, a cancelled conversation, the two-second hand-in reaction and resumption of the paused work. These are timing and pose checks. They cannot judge acting quality.
- [The rematch](../../../../test/dry-run.test.ts) returns to Hask after a 66.62 s run, then a slower 72.19 s run. He remembers the first time and gives one saddle.
