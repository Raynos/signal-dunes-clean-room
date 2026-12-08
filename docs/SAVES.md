# Saves, the world stamp and the way out

How Signal Dunes keeps a game between sessions, and why a save can never
leave the hero stuck in the world.

## What is saved

One localStorage key, `signal-dunes.save.v2`, holds one envelope:

```
{ v: 2, world: "<16 hex>", savedAt, sections: { story, collectibles,
  quests, bounties, happenings, rpg, mounts, worldlogic, undercroft, uzur } }
```

- Progress: story flags, quests, collectibles, bounties, happenings, level,
  xp, gold, bag, gear, upgrades, lit spires, discovery and fog of war,
  weather, Undercroft doors / chests / chords, the Sleeper's broken cores.
- Places: only two. The owned camel (Patience) `{x, z, yaw}` and the
  Sleeper's stride `{x, z, yaw}` once it is awake or dead.
- The hero's own position is NOT saved. Continue always starts at the gate
  (`PLAYER_START`); the rest point is not saved either.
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
places load only when the stamp matches; otherwise the camel stays at her
pen and the Sleeper wakes on its own ledge.

## The rules

- Change the world: nothing to do, the stamp changes by itself.
- Change the shape of a section: bump `SAVE_VERSION` and add a step to
  `migrate()`, or older files are dropped (key removed, fresh game).
  A file is never half-loaded.
- Every key an older build wrote with progress or places goes in
  `LEGACY_KEYS`; they are removed on the first storage access, before
  anything reads a save, so the title screen never offers a stale Continue.
  Today: `signal-dunes.save` (every build up to the v2 envelope).

## Open ground

`src/core/openGround.ts`. A spot is open ground when it is finite, inside
the play area, the hero's body overlaps no solid (boxes by overlap, closed
rock meshes by ray parity), there is walkable ground within 1.2 m under the
feet, it is not under the terrain (outside the Undercroft) and not deep in
the Lastwater pool. `findOpenGround` searches rings out to 10 m.

Used by: the camel's load (nearest open terrain, else the pen) and save
(a camel in a solid saves as "at home"), the start gate and New Game
(`startSpot`), respawns (`respawnSpot`), the motor's last safe spot and
its rescues, and the Unstuck button.

## The unstuck facility

The motor's safety net (`src/entities/playerMotor.ts`, every frame):

| State                              | Goes to                         |
| ---------------------------------- | ------------------------------- |
| buried: body in a solid for 0.5 s  | nearest open ground, else below |
| wedged / crease: airborne or       | nearest open ground, else below |
| sliding, not moving, 0.6 s         |                                 |
| outside the play area              | last safe spot, else respawn    |
| under the terrain / below kill y   | last safe spot, else respawn    |
| NaN position or velocity           | the designed respawn            |

The last safe spot is only recorded on open ground, never by a teleport
into a solid. The designed respawn is the Undercroft checkpoint while
inside it, else the rest point, else the gate, each resolved to open
ground in the current world.

The player's escape: Pause, then Unstuck. The first press moves the hero to
the nearest open ground (at least a step away if they already stand on
some). A second press within 8 s, or nothing open nearby, goes to the
respawn. Not while riding or dead (the death screen has Rise).

There is no swimming or drowning here: the pool is wading depth at its
edge, so "under water with no exit" does not apply; deep pool spots are
simply not open ground.

## Audit (2026-12-08)

Shipped pins 031edbe .. 3568c8c all wrote `signal-dunes.save` v1 with the
same schema; no field changed. The world changed once (b1801c2, the Red
Road re-route): stamps ef705a0a18f9f185 (031edbe, c61bd61) and
bfe63fb51b80b74a (aa92536 .. 3568c8c). Of 8507 open grid points (5 m) in
the old world, 36 are not open in the current one (28 under the new road
bed or the Narrows mesa, 3 in a solid, 4 too steep, 1 no ground). The hero
was never saved, so no player could load into them; the camel could.

Tests: `test/stamp.test.ts`, `test/save.test.ts`,
`test/openGround.test.ts`, `test/unstuck.test.ts` (`pnpm test`).
