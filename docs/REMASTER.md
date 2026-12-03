# Remaster: Signal Dunes

A graphics remaster takes this room to the maximum look and feel,
by `docs/HOW-TO-GRAPHICS-BIBLE.md`: its ten laws first, then each
area's whole section before building in it. It starts when Jake
says so.

## Keep

Sand ripples, strata and scale: the audit names these as the room's
strength. The cliffs' ledges are built in the mesh, which is what the
bible's first law asks for. The style is the zone's own, from
`ZONE-DESCRIPTION.md`, Look:

> Epic dunes. Oases. The sand is never still: it streams off dune
> crests, slides under your feet and fills your tracks in behind
> you. Dune: Part Two as the inspiration.

## What reads as prototype

Graphics scored 6.0 of 10 at `48708d7`, which is still the head;
the last five commits only shot `docs/media/`. The audit's read:
empty mid-ground, robe hero. The room's own notes add:

- Captions marked "Weak:" in `docs/media/` most often say the hero
  or the subject is small in the frame; the Narrows' near wall is
  "dark and soft".
- In the golden stills the cliff beds repeat at an even spacing and
  the clear sky is one flat blue.

## Where the picture is made today

- `src/render/`: `renderer.ts` (three's `WebGLRenderer`, one sun with
  one shadow map that follows the player), `atmosphere.ts` (one set of
  uniforms every material reads, patched into three's chunks, and the
  time-of-day and weather "moods"), `sky.ts`, `post.ts` (HDR, MSAA,
  bloom pyramid, sun shafts, a hue-keeping ACES blend, grade).
- `src/world/terrainMesh.ts`: a geometry clipmap displaced from a
  baked height texture, a far field past the zone for the horizon,
  and the sand shader ("the look of the whole game lives here").
- `src/world/rocks.ts`, `buildMassifGeometry`: the cliff recipe.
- 10 `ShaderMaterial` builds (the name is in 11 files); 11
  `onBeforeCompile` uses in 8 files (humans, creatures, cloth,
  dressing). three 0.187.

## The ledge recipe

`buildMassifGeometry` gives each height band a hardness shared round
the whole massif, with sharp steps between beds. Hard beds push the
wall out as ledges in the vertex positions; a caprock overhangs the
top; buttresses, chimneys and columnar joints set slabs back; a short
talus skirt sits at the foot. This is the model for bible law 1:
shape lives in the mesh. The shader then adds bed normals and grain
on top (`rocks.ts`, "normal detail").

## Numbers to hold

- Shadow map 2048 at tier 2 and up, 1024 below, 68 m wide; MSAA 4,
  2 or 0 by tier; camera far plane 6000 m.
- No phone measurement exists (`NEXT.md`): label every number
  "desktop viewport" until one does.

## Already in the room

- `tools/media/` shoots `docs/media/`; `shot.sh` and the look server
  (`npx vite --config vite.look.config.ts`, port 5462) for quick looks.
- `tools/autoplay.js`, `bossplay.js`, `reach.js` prove the quest, the
  bosses and every NPC still work. No git remote (`NEXT.md`).
- No `docs/LOOK.md` yet. Start it from the Look section above; the
  bible's read receipts go at its top.

## First five from the bible

1. **bible §2.1, sun shadows in tiers, redrawn only when needed.**
   One 68 m map cannot give dunes and mesas the long low-sun shadows
   Dune: Part Two is made of.
2. **bible §2.9, the sun desaturated, the colour put in the sky.**
   The clear sky is one saturated blue; this sets the palette first.
3. **bible §5.4–5.6, beds, ledges and outcrops in the mesh.** Fill the
   empty mid-ground with rock and ruins breaking through the sand, built
   with the massif recipe, not painted.
4. **bible §4.2–4.4, rock, near ground and ground by use.** The beds
   repeat evenly; vary them by a warped domain, in the mesh and the
   colour.
5. **bible §7.11, bodies in code (unproven).** The robe hero is the
   audit's other complaint, and most "Weak:" captions are about figures.

## Traps that apply

- **Law 1 inside the room.** The ledges are geometry; the bed normals in
  the shader are not. The Western room's rock relief in a shader was
  named in eight critic rounds. Add form to the mesh only.
- **Lattice noise (law 4).** the Western room's block grid read as a
  "flagstone" stencil. Warp the domain before cutting beds or joints.
- **The storm (law 8).** A storm as one colour mixed into sky, haze
  and cloud is mud. Sandstorm Front must keep near-dark, far-bright
  and a sky gap.
- **Far scrub by shader dots (law 5).** One dot per cell is a pixel
  at the game's lens; mid-ground fill must be several pixels.
- **Phone tier (law 10).** Below tier 2 the shadow map halves and
  MSAA drops; shoot the phone tier with every change.

## One night, in order

1. Shoot the baseline: the golden frames in `docs/media/golden/`,
   all three views, plus draws and triangles per frame.
2. Start `docs/LOOK.md` from the Look section; write read receipts
   for bible §2 and §5.
3. §2.9: move colour from the sun into the sky in `atmosphere.ts`'s
   moods; re-shoot First Sight, the Pulpit and Erg from Above.
4. §2.1: add a far shadow tier for the massifs, redrawn only when the
   sun or the focus moves; measure the draws it adds.
5. Open a normals view on one massif (law 2); note which bed reads
   are mesh and which are shader.
6. §5: place one run of breaking-through rock in the Great Erg's
   mid-ground with the massif recipe; re-shoot Erg from Above.
7. Shoot the phone tier of every changed frame; commit per step.
