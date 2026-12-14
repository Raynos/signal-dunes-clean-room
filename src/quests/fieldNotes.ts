import { G } from '../core/g';
import type { ActorRef } from '../core/events';
import { BOSSES, ELITES, ENEMIES } from '../world/cast';
import { actorIds } from './runtime';
import { requestSave } from '../rpg/save';

export interface FieldNote { id: string; name: string; tell: string; answer: string; kind: 'common' | 'rare' | 'hunt' | 'boss' }
const COMMON: Record<string, readonly [tell: string, answer: string]> = {
  skitter: ['The shell tilts before the front claws rake.', 'Cross the line as it commits and cut along the side.'],
  duneray: ['The ray dips its outer wing before the swoop.', 'Keep it at the edge of the sight and loose a shot as it climbs.'],
  strider: ['It paws the sand and points both horns down the lane.', 'Turn across the line and pass its outside shoulder, or plant a charged spear square to the horns.'],
  jackal: ['A crouch pulls both ears back and sends the tail straight out.', 'Move sideways into the gap in the circle. A standing dog has less reach.'],
  burrower: ['A dark ridge holds a direction before the fin breaks through.', 'Rock interrupts the cut. Turn along the bank after the nose passes.'],
  kite: ['The shadow folds to a narrow wedge before the dive.', 'Step clear of the wedge and let it pass through a line from the bow.'],
  bonepicker: ['A bare elbow shows outside the bone guard before a cut.', 'Intercept the elbow or move around the far side of the guard.'],
  glassling: ['The shard fan closes at one shoulder before it opens along the ground.', 'Step past the closed shoulder while it spreads.'],
  golem: ['Pale charge traces the glass toward a warm seam.', 'Change sides as the light arrives and strike the exposed core.'],
  raider: ['A shoulder twist carries the first cut farther than the hand looks.', 'Give the first cut room. Return against the heel as it plants.'],
  marksman: ['A glint crosses the rifle before the air cracks.', 'Dash through the glint’s line or approach under the rim.'],
  rider: ['The pennant leads the camel’s shoulder through the lane.', 'Step across its path or catch the rider at saddle height.'],
  warden: ['The guard leans over the arm it is about to plant.', 'Pass the arm and attack the joint from outside its reach.'],
  echo: ['Light draws together low before the floor begins to ring.', 'Jump the first ring and turn in during the pause.'],
  torspawn: ['A seam pulses through the stones before the shoulders rise.', 'Wait for the shell to split and cut through the dark joint.'],
};
const RARE: Record<string, readonly [string, string]> = {
  skitter_gilded: ['Dust gathers at the edge of the gilded shell before a fan goes out.', 'Use the clear flank. The dust stays where the shell faced.'],
  duneray_sunback: ['A gold wing drags a visible line behind the dive.', 'Leave the trail as well as the wing’s path.'],
  strider_ironhorn: ['A failed charge plants the back hoof far out to the side.', 'Save room for its return pass.'],
  jackal_pale: ['A white throat swells before the pack call carries.', 'Interrupt the howl or put a rib between yourself and the answers.'],
  burrower_gilt: ['A split wake closes behind the first lunge.', 'Stay off the second cut until both ridges settle.'],
  kite_storm: ['Blue light tracks the line under its folded wing.', 'Land clear of the static after the kite passes.'],
  bonepicker_elder: ['A carved javelin lifts above the mask.', 'Cross before the throw or interrupt the hand.'],
  glassling_prism: ['Two colored seams meet where the prism will crack.', 'Give the broken body room until its two halves finish moving.'],
  golem_stormheart: ['Blue branches answer one another over the shoulder.', 'Move away from the first branch and turn back after it grounds.'],
  raider_duelist: ['The point turns outward to catch the next quick cut.', 'Let the riposte pass. Commit while the sword arm comes back.'],
  marksman_deadeye: ['A shorter, colder glint follows a change of perch.', 'Use solid stone before the aim settles.'],
  rider_gilded: ['The armored camel keeps the rider upright through a shot.', 'Catch the rider with the lash when the saddle crosses your sight.'],
  warden_gilded: ['The bronze leaves overlap to protect one direction.', 'Move around the open back as the shield takes its weight.'],
  echo_discord: ['The ring draws back into the Echo after it travels out.', 'Keep room for the second outward pass.'],
  torspawn_heart: ['Red seams widen through the dying shell.', 'Move away before the stone breaks out.'],
};
const HUNTS: Record<string, readonly [string, string]> = {
  old_clatter: ['A pale claw taps twice, and its third movement cuts a bank.', 'Jump the rake, ride the soft back or catch the embedded claw.'],
  greyfin: ['Two ridges approach. Only one fin has to turn at stone.', 'Read the false wave from hard ground, then take the true side.'],
  marrowjaw: ['The alpha looks for where the pack can answer.', 'Separate it at a rib and interrupt the answering howl.'],
  mother_carrion: ['Her shadow narrows across the Skull.', 'Swing out of the eye as she commits below it.'],
  old_longhorn: ['The good horn lowers first. The broken side lags.', 'Draw it past a salt shoulder and return on that side.'],
  prism_tyrant: ['One branch grounds before the others.', 'Take the unlit flank while the current changes.'],
  deadeye_vane: ['The shot flashes, then the silhouette leaves the rim.', 'Move through shade in the pause and swing to the lip.'],
  captain_rusk: ['The lance pennant enters the gate before the camel.', 'Unseat him on the pass. After the feint, slide at the high snap. Jump at the heel stamp.'],
  heartstone: ['Three Listeners answer in sequence. The fallen one is silent.', 'Step out of the converging lines or jump the echoes. Break the heart in the pause.'],
};
const INDEX: Readonly<Record<string, FieldNote>> = Object.fromEntries([
  ...ENEMIES.flatMap((e) => [entry(e.id, e.name, COMMON[e.id], 'common'), entry(e.rare.id, e.rare.name, RARE[e.rare.id], 'rare')]),
  ...ELITES.map((e) => entry(e.id, e.name, HUNTS[e.id], 'hunt')),
  entry(BOSSES.cantor.id, BOSSES.cantor.name, ['The fourth arm closes its fingers and the room waits.', 'Use the silence while the seams at the chest are open.'], 'boss'),
  entry(BOSSES.sleeper.id, BOSSES.sleeper.name, ['One foot falls while the sand runs up the opposite slope.', 'Use the bank to approach the next joint, or the Singer’s trough to pass beneath a sweep.'], 'boss'),
]);

function entry(id: string, name: string, [tell, answer]: readonly [string, string], kind: FieldNote['kind']): [string, FieldNote] {
  return [id, { id, name, tell, answer, kind }];
}

export class FieldJournal {
  private readonly seen = new Set<string>();
  version = 0;

  constructor() {
    G.events?.on('combat:hit', ({ attacker, target, amount }) => {
      if (amount > 0 && target.kind === 'player' && attacker) this.observe(attacker);
      if (amount > 0 && attacker?.kind === 'player') this.observe(target);
    });
    G.events?.on('actor:died', ({ actor, killer }) => { if (killer?.kind === 'player') this.observe(actor); });
  }

  notes(): FieldNote[] { return [...this.seen].map((id) => INDEX[id]); }

  private observe(a: ActorRef): void {
    if (G.trials?.current) return;
    const candidates = actorIds(a).filter((id) => INDEX[id]);
    const id = candidates.find((id) => INDEX[id].kind !== 'common') ?? candidates[0];
    if (!id || this.seen.has(id)) return;
    this.seen.add(id);
    this.version++;
    requestSave();
  }

  serialize(): unknown { return [...this.seen]; }
  load(data: unknown): void {
    this.seen.clear();
    if (Array.isArray(data)) for (const value of data) if (typeof value === 'string' && Object.hasOwn(INDEX, value)) this.seen.add(value);
    this.version++;
  }
}
