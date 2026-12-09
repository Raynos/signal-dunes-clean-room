# Round 1: Signal Dunes

Signal Dunes scores 5.9 of 10 as an MMO zone (evidence in
`docs/REVIEW-R1.md`). The aim: 7 in every category. Weakest: animation
5.5 and HUD 5.5. Keep the waking mountain, the whip, camel and Singer
rides, and biomes that read at a glance.

## Fix first (confirm each is still broken)

1. Loading screen: still, lore, tip, toy, named steps.
2. Idle level-1 hero survives 120 s; no level-3 pack on the first road.
3. Nothing attacks the Singer rider.
4. Rusk stays bounded; Old Clatter winds up, returns after a kill.
5. Uzur-Tor punishes a standing archer; its roar plays.
6. Finale and saddle shots stay outside meshes.
7. Pins route round walls; Talk beats Shop; whole board front works.
8. Patience trots 7.5 m/s, never stalls or throws.
9. Dry Run opens after a ride; retries start mounted.
10. Desktop right-click aim toggles.
11. Stop tracking works; one distance label; Chart unclipped.
12. Speakers face the hero.
13. Feet plant, cape clears the body, 25 m drops hurt.

## 1. Fair fights, taught once

At most two attackers outside bosses, one at the wreck; the rest circle
at 6 to 8 m. Attacks tell 0.6 s, elites 1 s. Five one-line
tips once each: move, attack, dodge, drink, lock on.
Check: a level-1 bot reaching Lastwater never meets three attackers.

## 2. A camera that never hides the hero

Fade anything between camera and hero in 0.15 s; pull the arm in
smoothly, never entering rock. Keep hero and target in the middle
70 % of the frame.
Check: orbits at Nettle's awning and the wreck cart never clip.

## 3. A HUD that rests

At rest: menu, compass, one next-step line, thumbs. Health
only in fights; seven fight buttons at most; one 2.5 s toast; banners
at the top edge.
Check: a still at rest shows four things.

## 4. Desert-folk and zone chat

Eight to ten named wanderers travel, fight and drink at the Well-Pool.
A badged chat speaks every 45 to 90 s about real events; six quick
replies get named answers.
Check: in 15 minutes, meet three wanderers and four real-event lines.

## 5. Lastwater at work

Fenn pours, Hask brushes camels, Nettle plaits lash; four to six porters
loop and queue. Speakers turn within 0.5 s and react at hand-ins.
Check: four people move 5 m in 60 s.
