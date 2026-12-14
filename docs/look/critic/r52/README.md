# One life up the moving mountain

[Ten frames at full size](one-life.jpg) · [Starting save](before.json) · [Portrait trace](portrait.jsonl.gz) · [Second route in landscape](landscape.jsonl.gz)

![The rising hill, the evacuation clock, the mounted chase, broken cores and three stages of the final climb. The last picture shows the reopened journey ledger.](one-life.jpg)

**The courier planted the Heart with 486 health.** The starting save is from a level 14 character who earned the Banner bow, Banner-Breaker’s Mail and Singer-gut lash on the earlier assisted desktop journey. No charm. The character had reached the supply rope. The evacuation had yet to start.

This run used `d98a6e1` with the [touch pilot](../../../../tools/look/touch/README.md) from `c0c9fc9`. On loading the older world stamp the game placed the courier at the town rest. The pilot walked out through the gate, used the reached landing at the Sink and ascended by the supply rope. The second frame shows the active evacuation deadline.

| Elapsed wall time from Continue | What happened |
|---|---|
| 0:00 | Left Lastwater with 510 health. |
| 0:25 | Emerged on the rim as the Sleeper rose. |
| 0:35 | Went looking for sand to plant the Caller. |
| 0:50 | Began the leg fight aboard the Singer at level 15. |
| 4:21 | The last leg broke. A leap put the courier back on foot. |
| 5:44 | The last chest core broke on the right rib. |
| 6:02 | The courier crossed the gap at the crown and planted the Heart. |
| 6:21 | Returned to the gate for three conversations. |
| 7:02 | Received the journey record, then watched the credits and reopened the same record. |

The ledger shows **26m 35s of total play, zero falls, one road rescue and five vistas**. That time includes the saved expedition before this run. All 66 bow actions and seven ledge approaches are in the trace. The route from the right rib crosses the cleft, cheek, brow, shoulder, saddle and gap. The pilot reads the game state and operates the normal controls in desktop Chromium at 402 × 874. There was no restart, reload, Unstuck, operator input or equipment grant between intercept and completion. These are assisted results. A person on a handset still needs to try it.

The second trace starts later, with the wagon already moving and 57.7 seconds on its clock. The landscape pilot used a mounted charge and reached the Heart with 283 health. It recorded zero rescues. Earlier attempts stalled in the courtyard, at the dungeon return and beside the last foreleg. The first two exposed missing navigation choices in the pilot. Even with those fixed the mount can lose the line on a moving foreleg. The [earlier full game](../r51/README.md) also stopped during the leg fight.

## The other rib

[The left rib at full size](left-rib.jpg) · [Landscape trace](left-rib.jsonl.gz) · [Reload](reload.jsonl.gz)

![The Sleeper rising at the rim, the left rib, the final ledges and the ending opened after a browser reload](left-rib.jpg)

A further landscape run on `485b8ee` started with the same pre-evacuation save as portrait. It used a mounted charge and 56 bow actions. The left rib carried the courier into the last climb with 334 health. The courier crossed the gap with the same 334 health, reached Imra and watched the credits roll. A browser reload and Continue reopened the matching record at the town rest with **28m 04s, zero falls, zero rescues and five vistas**. In a previous landscape attempt the browser was closed after reaching the record, before confirming the return. Only the completed run is used here.

To repeat this route, use the command below with a fresh session, `--orientation landscape`, a separate output folder and the additional `--ram-legs` flag. Then run it again in the same session with `--reload` in place of `--seed` and its path. Use another output folder to preserve the first trace.

## Repeat the check

Run `node tools/look/touch/verify-finale.mjs` from the repository root. It checks the earned starting section, the order and count of the recorded actions, absence of deaths and pilot stops, support on the gap and matching completion records. To replay from the same save, serve the recorded game build and use an empty browser profile.

```sh
node tools/look/touch/journey.mjs --session dunes-portrait-repeat --out shots/portrait-repeat \
  --url http://127.0.0.1:5474/ --orientation portrait --rib-chest --seconds 2500 \
  --seed docs/look/critic/r52/before.json --until ending
```

Real-time inputs, chase direction and the positions of the moving actors can vary between attempts.
