# The price of a crossing

[Both walls](toll.jpg) · [Under the lamps](wicks.jpg) · [Reading the rider](line.jpg)

![Loaded animals painted in chalk on one face and the toll keeper on the other](toll.jpg)

Rusk’s notice names the price. The first wall shows a string of animals with the goods strapped on. On the other side one camel is left and the rider holds its line. Count the scratches beneath the road. These are two studies with the camera held high in the cut. The stone above uses `909b4c0`. Below, `43480f5` draws both panels once on a 1,440 × 432 canvas. Only the two gate buttes and the arch sample it. Grit dents the lines. Light and shade pass across the paint with the seams.

## Where the head crosses

![The night approach and fall in portrait](wicks.jpg)

The upper row shows the old gate. With one small lamp at the outside post, the tack and armour disappeared together. A wider wick at each corner puts the return pass in a pool of amber. Moving the bracket out over the road brought a different problem. The lamp sometimes covered Rusk’s face. In a raised version, the line from the moving camera to the head joint entered the cage envelope for 118 of 945 portrait samples on the daylight crossing. The final brackets fit behind a cropped hem and at the outer end of the beam. Their throw stays fixed as the lamps dim. The four oil slots and the baked obstruction distances still serve the whole road.

![Two frames taken at the saddle, across three stages of the work](line.jpg)

At the top are ticks 214 and 227 of the old pass. In the middle the new lamps separate rider and stone, then a painted pack animal appears to climb onto the saddle. Put the string high above the rider. The lower row and the second portrait strip use the raised version. All three rows keep the ordinary camera and scripted controls. The edited night setup puts the HUD on the correct quest before applying the inputs.

At `6bf9493` the bracket test found zero contacts with a conservative envelope around the six lanterns in 4,371 samples. On the night approach the smallest gap was .370 m in portrait and .725 m in wide phone and desktop. In the exchange on foot the gaps were .267, .247 and .247 m. The test measures the shortest distance to the segment between the camera and the head marker. A positive result leaves other possible obstructions, including cloth and the edges of the helmet. The two phone captures hold 410 health through both openings in daylight. At `ce7a72f`, before this work, all 1,278 tests passed in 133 files. The build reported a 5,286.92 kB kit.

```sh
node tools/look/lenses.mjs --session toll --out shots/toll --views d --pair --profile proof/toll
node tools/look/lenses.mjs --session lamps --out shots/lamps --views p,l,d --pair --profile play/redGate play/gate-step
pnpm exec vitest run --maxWorkers=1 test/firelight.test.ts test/trestles.test.ts test/hunts.test.ts test/gate-duel.test.ts
```

## At the foot of the stage

![The bank, ring and two lamps before and after](shoes.jpg)

The same three held views on `909b4c0` and `e9ba6cf`. Both metal straps share the diamond under the grapple point. The stain in the soil follows the frame used to place the four posts. In `test/hunts.test.ts`, check each vertex of the new broken course against the terrain and the centre of the road. Every chip stays outside a 2.7 m half-width and under .19 m above its own ground sample. The gate uses the same collision geometry.

In the two phone layouts of `play/gate` the courier landed on the roof at tick 56, then earned the optional unseat at ticks 540 and 486. On `play/gate-step` both kept 410 health, with .229 and .247 m minimum gaps in the cage test. Timing of the strike can vary between runs. All 92 checks across the hunt, bracket, lights, duel and save files passed, as did type checking.
