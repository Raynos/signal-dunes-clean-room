# The captain’s mark

The duel starts on a camel and ends at eye level. In the first pass the
weathered animal and the pierced flag had more character than their rider.
The helmet hid his eyebrows. Turn him around and the only clue to his rank
was a field of red.

![Old and new portraits and stance, then the brow and the retreat](captain.jpg)

The top two rows compare `af6b3c5` and `aeeb9d0` from matched cameras.
The bottom row shows what changed on either side of the head. The central
diamond of the pennant recurs in the brass on his brow and the cloth on his
back. From above, the bound red tail marks the turn of his head. From the
front, the fold under each eye and the damaged cheek come into view as his
guard opens. Nails and bright piping break up the overlap between black
plates. The captain still uses the same moving skeleton and combat contacts.

The first fit let the boot show through its guard. The test now casts across
both shins in the rest pose at three offsets and five heights, on the full
mesh and again on the cheaper one. All 60 intersections found metal between
1 and 65 mm in front of the boot. A passing rest fit says nothing about an
elbow crossing the cloth during a fall. Check a moving view as well.

## What Kesh saw

![The captain in the saddle, the Pulpit Key on foot and riding, then a fall and a defeat](key.jpg)

Kesh tells the courier to look at the captain’s belt. The Pulpit Key in the
pack already had a brass disc with a copper rim, a dark stamp and one tooth.
The same object now hangs below two studs on the rider’s right. Its face
uses the same aged metal as the crown. The thigh lifts it away from the
coat in the saddle. The key stays on at knockdown, bottom left. Only the
stitched leather remains at defeat, bottom right. The quest still owns the
reward. Its grant, once-only protection and gate check are unchanged.

In 150 poses across five attacks, both sides, all three phases and five
samples per phase, the centre of the upper loop stayed within 0.1 mm of
the last row of leather. The test compares a skinned vertex with the
world position of the separate casting after translating and turning the
captain. One small draw, no extra shadow caster. The standing landscape
view took **55 draws and 188,775 triangles** including post and shadow.

## Reproduce

```sh
node tools/look/lenses.mjs --views l,d,p --profile --out /tmp/duel-cloth proof/rusk proof/roadlight
pnpm exec vitest run test/pulpit-key.test.ts test/banner-pose.test.ts test/travelers.test.ts
```

All six series finished without browser errors. The 13 focused tests and
type checking passed. These are staged game captures in desktop Chrome.
The two camera layouts for phones simulate their size and quality settings.
Use `play/gate` and `play/redGate` for the moving fight. The unseat, fall
and camera clearance need a separate check there. The square edge under
the cliff, plain platforms, distant gate and cairns in these same frames
are the next environment work.
