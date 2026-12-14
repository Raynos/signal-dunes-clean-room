# Saves, the world stamp and the way out

How Signal Dunes keeps a game between sessions, and why a save can never
leave the hero stuck in the world.

## What is saved

One localStorage key, `signal-dunes.save.v2`, holds one envelope:

```
{ v: 3, world: "<16 hex>", savedAt, sections: { story, collectibles,
  quests, bounties, happenings, journey, field_notes, rpg, rest, mounts,
  memories, worldlogic, undercroft, uzur } }
```

- Progress: story flags, quests, collectibles, bounties, happenings, level,
  xp, gold, bag, gear, upgrades, lit spires, discovery and fog of war,
  weather, Undercroft doors / chests / chords, the Sleeper's broken cores.
- Patience and the waking Sleeper retain their own checked ground positions.
- Continue uses a named stop. First arrival in Lastwater establishes the town,
  and resting sets a specific bed or campfire. An active fight can move the
  next death retry without ever changing that stop. The hero's ordinary world
  coordinates never enter this section. Resolve the current site on load, find
  open ground within 6 m, and leave at least 1.5 m around a fire. If no valid
  stop is available, keep the gate. New Game clears the stop and town visit.
- Completing the last conversation with Imra makes Lastwater the stop once.
  Rereading the ledger or credits leaves your position and your next stop
  alone. Older completed journeys keep their last saved camp because the
  save cannot distinguish an earlier stop from one chosen after the ending.
- After a world change, a visited rest ID can still resolve at its current
  registered location. The candidate has to be within the current site's reach
  and reachable from the site, supported by open ground, and clear of bodies
  and nearby hostiles. A rest records its visit when used. Older saves can
  prove certain visits with discovery and quest progress. The Roost needs
  both discovery and completed ascent. Missing evidence or blocked ground
  leaves the start at the wreck.
- An interrupted postgame memory has a separate checked return on the ground
  by the rubbing. It takes precedence on arrival and preserves the rest stop.
  The banked game includes the attempt and the courier’s health and water at
  entry. Continue restores the expedition beside the rubbing. Returning during
  play also restores the Singer’s previous course or call.
- The Banner windlass saves its summit stop on boarding. It records the
  lower stop after the courier reaches supported ground. Continue during an
  interrupted descent therefore returns to the summit.
- Envelope 2 migrates on read. Only a recorded Lastwater discovery establishes
  an old stop. The file stays untouched until the next save. The storage key
  stays the same so cached builds recognize and protect a newer envelope.
- `signal-dunes.settings` is pure preferences (sound, look, controls) and
  is never touched by the save code.

Code: `src/rpg/save.ts` (envelope), each system's `registerSave` section.

## The world stamp

`src/core/worldStamp.ts`, taken by `stampOfWorld()` (`src/core/physics.ts`)
once at boot in `src/game.ts`, right after the whole world is built
(terrain heightfield, mesas, arches, town, sites, set pieces, the Undercroft
with its doors as a new game has them) and before `loadGame()`.

It hashes every enabled fixed collider that is world geometry (shape, size,
place, mesh data). It skips the hero's capsule, actors, triggers and the
Sleeper's moving rock (kinematic). Nobody bumps it by hand: change the world
and the stamp changes by itself.

On load, a section gets `{ sameWorld }`. Progress always loads. Saved
coordinates load only when the stamp matches. After a change the camel stays
at her pen and the Sleeper wakes on its own ledge. Continue resolves an
eligible named rest against the current world after quest and discovery data
load and before checking for a memory return.

At `1005203` the retaining wall at the chamber turn meets the handrail.
That metre of stone changes the built world from `5f6a7bfbf74ec45e` to
`8a7f068ae12e19f0`. The Choir, quest and broken-core records survive.
Check the camp against the current fire, Patience at the pen and the
Sleeper on its own ledge before making another save.

## The rules

- Change the world: nothing to do, the stamp changes by itself.
- Change the shape of a section: bump `SAVE_VERSION` and add a step to
  `migrate()`, or older files are dropped (key removed, fresh game).
  Newer files are left alone (see Newer saves).
  A file is never half-loaded.
- Every key an older build wrote with progress or places goes in
  `LEGACY_KEYS`; they are removed on the first storage access, before
  anything reads a save, so the title screen never offers a stale Continue.
  Today: `signal-dunes.save` (every build up to the v2 envelope).

## Open ground

`src/core/openGround.ts`. A spot is open ground when it is finite, inside
the play area, the hero's body overlaps no solid, there is walkable ground
within 1.2 m under the feet, it is not under the terrain (outside the
Undercroft) and not deep in the Lastwater pool. `findOpenGround` searches
rings out to 10 m; `reachFrom(spot)` keeps only spots a hero standing there
can walk to: no wall, gate, door or shell on the line at the knees or the
chest (the solids the hero stands in, and the terrain, do not count).

"Overlaps no solid" sees through Rapier 0.21's two blind spots:

- A body inside a closed trimesh touches nothing (Rapier sees its skin).
  `meshAround` counts ray crossings, per closed piece of a mesh (a run of
  triangles whose every edge has two faces): four of five rays odd means
  inside. Open pieces (a rock with no bottom, a single-sided wall, cloth)
  are passed through, so a roofless room never reads as inside.
- A capsule never touches the heightfield, even half sunk. "Under the
  terrain" is a height test against the collider's own surface (`landAt`,
  a ray: the bilinear `heightAt` is off by up to 0.22 m on walkable sand),
  0.3 m deep; props are probed with capsules and balls, which do see them.
- Feet sunk in a prop with the chest clear: a feet ball (r 0.2, 0.3 m over
  the feet) inside the hero's capsule.

Used by: every teleport, the camel's load (nearest open terrain, else the
pen) and save (a camel in a solid saves as "at home"), the start gate and
New Game (`startSpot`), respawns (`respawnSpot`, also the death respawn),
the camel's step-off (`stepOffSpot`), the motor's last safe spot and its
rescues, and the Unstuck button.

## Every teleport goes through open ground

`PlayerMotor.teleport` settles: a spot in a solid or under the land moves
to the nearest open ground reachable from it. Leaving a mount or a scripted
move (`setExternal(false)`) does the same. The last safe spot becomes the
new spot if it is open ground, else there is none until the hero walks.
Only tests and tools put a body somewhere unchecked (`placeUnchecked`).

Every designed spot (the gate, each rest site's respawn, the Undercroft's
checkpoints and entry, every camel home's step-off) is tested as open
ground at the exact height the hero is put, and the hero stands there.

## The unstuck facility

The motor's safety net (`src/entities/playerMotor.ts`, every frame):

| State                                    | Goes to                    |
| ---------------------------------------- | -------------------------- |
| buried 0.5 s: feet 0.3 m under the land, | nearest reachable open     |
| knee and chest balls in a solid, or      | ground, else last safe     |
| inside a closed mesh                     | spot, else the respawn     |
| a prop 6 cm into the body, or the feet   | same                       |
| ball, and going nowhere 0.5 s            |                            |
| wedged: air or slide, still 0.6 s        | same, or ground just left  |
| no progress (see below)                  | reachable open ground at   |
|                                          | least 1.5 m off, else same |
| outside the play area                    | last safe spot, else       |
| 2 m under the land / below kill y        | the respawn                |
| NaN position or velocity                 | the designed respawn       |

The no-progress watch (`src/core/unstuck.ts`, the same file in every
room) looks at no geometry: pushed 1.5 s within 0.2 m, moving under 5 cm,
and either two dead pushes 135 degrees or more apart (one way, then back),
or a prop in the body. A wall, a fence or a corner lets the hero go back
or along it, so pushing into one never fires (tested: 10 s into a wall, a
corner both ways, jumping at it). A jump that goes nowhere is never a trap
by itself (a dodge plus jump into a rock, a jump at a leaning rock), and
the watch is fed only jumps the motor really started, never a refused
press.

The last safe spot is open ground the hero stood on and then walked 0.5 m
off (a trap no test sees is never left, so never kept), never taken while
going nowhere, buried or sunk; every teleport resets it.

The player's escape: Pause, then Unstuck. The first press moves the hero to
the nearest reachable open ground (at least a step away if they already
stand on some). A second press within 8 s, or nothing reachable nearby,
goes to the respawn. Not while riding or dead (the death screen has Rise).

There is no swimming or drowning here: the pool is wading depth at its
edge, so "under water with no exit" does not apply; deep pool spots are
simply not open ground.

## Newer saves

A save written by a newer build (a higher `v`) is left alone: not loaded,
not removed (by load, New Game or a wipe) and never written over
(`saveGame` returns false), and the title screen offers no Continue. Only
older versions are dropped. An older cached build on the same origin can
no longer destroy a newer game.

## Audit (2026-12-08)

Shipped pins 031edbe .. 3568c8c all wrote `signal-dunes.save` v1 with the
same schema; no field changed. The world changed once (b1801c2, the Red
Road re-route): stamps ef705a0a18f9f185 (031edbe, c61bd61) and
bfe63fb51b80b74a (aa92536 .. 3568c8c). Of 8507 open grid points (5 m) in
the old world, 36 are not open in the current one (28 under the new road
bed or the Narrows mesa, 3 in a solid, 4 too steep, 1 no ground). The hero
was never saved, so no player could load into them; the camel could.

Tests: `test/stamp.test.ts`, `test/save.test.ts`,
`test/openGround.test.ts`, `test/unstuck.test.ts`,
`test/neverStuck.test.ts` (`pnpm test`).

### Falling on the Rib Walk

During the nest run, the walk to Marrow and the defense, a death within 45 metres of the Rib Walk can offer **Rise at the Roost**. The last two steps also cover the same radius around Marrow. The courier must have reached Ysolde’s summit. A closer or equally close camp wins. The game checks the live fire, reachable ground on the summit and room for the courier away from residents and hostiles. Hunt retries, memories, bosses and the Undercroft keep their own rules.

The retry faces the old hoist. It consumes no barbs and gives no credit for resting. Continue and Unstuck retain the player’s last stop. Use the fire in person to change it.
