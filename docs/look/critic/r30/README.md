# A climb on glass

[Five frames of the last climb](last-climb.jpg) · [The old and new Wormgrave](wormgrave.jpg)

## The final ascent

The travelling bow and the lash are both useful here. From left to right, the Cantor's second phase in the vault, a shot at an exposed chest core, the catch on the crown, planting the Heart and the fall seen over Lastwater. The five frames come from one earned character at different times in the [portrait journey](../../../../tools/look/touch/README.md). The controls disappear for the last two shots because the game takes the camera.

A pilot reads the scene and objectives, then uses touch contacts in a 402 × 874 Chromium viewport. It reached the Cantor with an empty waterskin. The last chord gave it time to recover from 435 health to 485. It finished the duel at 313 after two ring jumps and four lash attempts at the free arm. In the open world it rode through the two rear cores, turned west around Lastwater and went after the forelegs from the saddle. It jumped off for the chest, climbed the right side and planted the Heart with 306 health and three drinks. This was an assisted run with stops and a rescue. Device performance and independent play remain open.

## The eldest Singer

The left column shows the old shelf, ribs and landing. The right shows the same cameras at `63787ad`. The broken crown and articulated spine frame the Spire. The skin of a jaw now continues through the fracture to its marrow. The socket is one swept arch over a timber step with a ring and a woven signal visible from either side. The previous hold, collider and world stamp `5f6a7bfbf74ec45e` stayed in place.

The engine tests each distant moving silhouette against the actual vertices of a row of sand between it and the camera. A low spot that might reveal a hand keeps the whole character. This changes the camera pass only. The shadow, collision and actor continue as before. The audit renders the same pose with and without the test, reads both scene buffers before colour grading and compares every RGB value.

```sh
node tools/look/lenses.mjs --views l,p,d --pair --profile --audit-dunes proof/wormgrave
```

Nine poses at each size, zero differing scene pixels. The peak landscape shot used 184 draws and 575,968 triangles. Portrait peaked at 134 draws and 414,070 triangles. These counts cover the fixed views only.
