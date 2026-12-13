# The descent from Lastwater Rock

[![Looking from the camel pen, up the run and out through the flags. Earlier on the left and revised on the right.](slot.jpg)](slot.jpg)

The [uncoached player](../r18/visit/report.md) spotted a straight slab from the pen, then fell six points' worth of height onto a roof. The old strip of plaster was supposed to be a sandy trough. Above the roofs, the original bedrock actually came through its surface. Look up [from the yard](yard.jpg). The same dipping bands now cross both sides of the slot. Sand collects down the middle. An indigo flag and a saffron one mark the way through.

Run `node tools/look/lenses.mjs --out shots/slot --views d,l,p proof/chute`. Keep the sun-facing side, the far side, the dawn shadow and the lip of the slide in the set. At the pen the change took landscape from 114 draws and 518,691 triangles to 114 and 528,992. At the foot it went from 97 and 316,552 to 97 and 326,944. The two flags share the town material. The climb and walls use a single rock batch, with a lighter sandy centre, separate hollow and dust terms, eleven main capstones and a broken cobble shoulder. The exposed walls go into the collision body. Loose flakes sit between two samples of that exact deck.

## The first four metres

Three lines of 72 downward probes cross the chute. The first change passed all ten original waypoints. Between the waypoints, the old cliff could still intersect the run by over 1.5 m. Lowering the actual cap eliminated the obstruction. Two more probes read nearly vertical at the entrance. The old ground classifier borrowed the heightfield normal from just below the support even though the character was standing on the slide. Read the collider that was hit. The supporting triangle determines slope. The local covering still determines friction, which matters in the slide under Rusk's feint. In the first full run changing both at once lost this counter at 30, 60 and 120 Hz. After separating them, 78 pose and route checks passed, including all three counters. The 216 samples now check for bumps, steepness and an opening under the flags. The centre line checks for actual packed sand.

## What the pilot can see

[![Two passes on desktop and landscape. Earlier on the left, revised on the right.](surf.jpg)](surf.jpg)

Run `node tools/look/lenses.mjs --out shots/surf --hud --views d,l,p proof/sand-run`. The courier begins on the watch-post and receives a virtual movement stick and slide. The first attempt at measuring this held the camera pitch every frame. Discard it. Use the revised fixture from `5ce84a0` or later on both builds. It sets the starting pitch once. These frames compare `16dc328` and the follow camera and dust change in `42c4f48`. The flags rise behind the traveler and the next bend opens below. The downwind grit keeps part of the courier’s vertical speed.

Across 340 ticks in each orientation, the old pitch began at −0.28 rad and settled at −0.203 rad looking over the bend. The new view followed the fall line down to −0.79 and eased back to −0.284 after leaving the slide. Both achieved a peak 26.46 m/s horizontal speed, with five airborne ticks. Both ended beside the pen at x 21.24, z −7.52 within 2 cm. Retain the early releases and missed slides in future checks. These are staged game runs on a desktop browser. The [portrait approach](../../story-proof/razor/watchpost-input.jpg) used ordinary touch inputs in an emulated phone view.

The original bright wall of Lastwater still draws attention on the way out. Check the renewed parapet from below and from the pen, and run through after dark with the resident routines enabled.
