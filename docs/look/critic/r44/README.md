# Fused salt

![A first strike, the answering branch and the cooling material](cooling.jpg)

At `1e68320` the fork leaves two seams. The first runs from the planted mark to the Tyrant and the second runs from that same mark to the answering point. The raised blue lip darkens with time. Walking back across the cold edge does no extra damage. The sequence uses a fixed inspection camera above the fight at ticks 153, 165, 186, 206, 314 and 465.

The [slope tests](../../../../test/fused-salt.test.ts) constrain both branches to the live attack lanes. The separate stationary gameplay run took one hit at tick 158 in portrait, landscape and desktop. The damage rolls were 126, 115 and 125 respectively. Both captures ran in all three browser layouts. Compare the [earlier hand poses](../r43/README.md) to see how to avoid that first hit.

```sh
node tools/look/lenses.mjs --session sd-fused --views p,l,d --pair --profile proof/fused play/stand-glass
```
