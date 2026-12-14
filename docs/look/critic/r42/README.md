# Two clicks at the wreck

[The old and new animal](shell.jpg) · [With and without a requested lock](rail.jpg) · [Stand, then jump](cut.jpg) · [Twelve runs](steps.json)

The shell is a close inspection of the same feeding animal. In the other sheets the courier starts a new game and walks into the actual four quest enemies. The inputs are scripted and the game clock runs at 60 Hz. The mobile captures use desktop browser emulation. All times below are measured from the start of the walk fixture, including 41 stationary ticks.

## The animal

At `5947f66` each skitter has a 5,296 triangle skin. Follow the feelers, the two closures of the jaw and the four legs carrying the body while the front pair handles a scrap. The new test sweeps all four feeding spots. The supporting feet were within 5 mm of the heightfield and the deepest jaw pass reached 8.5 mm into the sand. On the attack windup the lowest tooth rose more than 40 cm clear. A buried animal also has to hide its knees.

## Cover

The original skitter at the start of its first bite had walked inside the cart. With lock requested at tick 306 it was at (7.19, 216.50) and hit the courier at tick 310. With `c2b8a74` the pack follows the same three box colliders as the player. The body sweeps a square around its centre. The corners err on the side of extra space. Windup and contact check the jaw line separately. Walking round a corner after commitment can save you.

In [the rail sheet](rail.jpg) at `c8e91ed` both rows stop at the axle. The top requests the nearest combatant whenever the lock drops. The bottom leaves the camera alone. In both rows the skitter on the right gets the first bite. There is only one reservation through the recovery. The final two frames in the top row still show the camera pressed close by the rail. Check this turn with a deliberate tap on the second attacker.

## A smaller version of the boss move

On the right approach the skitter beyond the axle lifts both claws and clicks twice. A warning marks the first shallow cut. It has the same leading contact rule as Old Clatter and leaves a smaller bank which cannot lift a rider. The same five and a half metres of sand determine the path of its body and the warning. The dash ends at a cart if one lies in the way. A stagger can cancel the warning.

[The matched approaches](cut.jpg) show ticks 217, 236, 250, 264 and 274. The top row takes 8 damage. The lower row presses Jump once, five ticks after the rush begins. All three layouts finish the lower take at 120 HP. In all twelve runs the centre of the first attacker remained in the viewport throughout anticipation. Projection alone does not measure cover. The busiest sampled phone frame used 176 calls and the densest used 606,420 triangles.

```sh
WRECK_TRIALS=1 MEASURE_JAW=1 pnpm exec vitest run --maxWorkers=1 test/wreck-fight.test.ts test/skitter.test.ts test/threats.test.ts test/wake.test.ts test/audio-field.test.ts test/wreck-fit.test.ts
node tools/look/lenses.mjs --session sd-axle --views p,l,d --pair --profile play/axle play/loose-axle play/first-rut play/hop-rut
```

The cases include the whole pack at six starting points and three rates, all four sides of each cart, and standing, jumping, stepping away and interrupting the same cut. 53 tests across the six files passed. Independent play and physical phones are still open.
