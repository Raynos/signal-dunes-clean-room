import { G } from '../core/g';
import type { CreaturePose } from '../core/contracts';
import type { HumanoidDrive, HumanoidExpression } from '../entities/humanoidAnim';
import { defineClip, type Clip } from '../entities/humanoidClips';
import { clamp01 } from '../core/math';
import type * as THREE from 'three';
import { VOICE_COLOR } from '../dungeon/signals';
import { Batch, makePropMaterial, S } from '../world/dressing/kit';

const TETHER = defineClip('field:tether', [
  [0, { hL:[-.20,-.24,-.31], dL:[.65,-.32,-.67], hR:[.06,-.20,-.37], dR:[-.58,-.57,-.58], headX:.10 }],
  [.25, { hR:[.01,-.17,-.44], dR:[-.62,-.43,-.62], chestX:-.073, headX:.15 }],
  [.56, { hR:[.32,-.15,-.31], dR:[-.72,-.35,-.58], chestY:-.09, headY:-.12, headX:.092 }],
  [.77, { hR:[.29,-.19,-.34], headX:.055 }],
  [1, { hL:[-.20,-.24,-.31], dL:[.65,-.32,-.67], hR:[.06,-.20,-.37], dR:[-.58,-.57,-.58], chestY:0, headY:0, headX:.10 }],
]);
const KITE = defineClip('field:kite', [
  [0, { hR:[.22,-.44,-.11], dR:[-.51,-.75,-.39], chestY:-.04, headX:-.04 }],
  [.28, { hR:[.34,-.10,-.29], dR:[.42,.07,-.90], chestY:-.17, headY:-.15, headX:-.10 }],
  [.55, { hR:[.31,-.058,-.36], dR:[.35,.15,-.91], headX:-.14 }],
  [.78, { hR:[.27,-.29,-.26], dR:[-.57,-.35,-.62], headY:-.06 }],
  [1, { hR:[.22,-.44,-.11], dR:[-.51,-.75,-.39], chestY:-.04, headY:0, headX:-.04 }],
]);
const COUNT = defineClip('field:count', [
  [0, { hL:[-.22,-.19,-.33], dL:[.4,-.39,-.81], hR:[.13,-.15,-.39], dR:[-.69,-.58,-.43], headX:.11 }],
  [.20, { hR:[-.045,-.226,-.39], chestY:.06, headX:.13 }],
  [.33, { hR:[.12,-.12,-.36], dR:[-.70,-.31,-.63] }],
  [.48, { hR:[-.065,-.194,-.41], headX:.088 }],
  [.62, { hR:[.14,-.16,-.38], dR:[-.58,-.41,-.7] }],
  [.73, { hR:[-.049,-.209,-.43], headX:.098 }],
  [.87, { hL:[-.22,-.22,-.28], hR:[.22,-.04,-.29], dR:[.28,.21,-.93], headX:-.105, chestX:.085 }],
  [1, { hL:[-.22,-.19,-.33], dL:[.4,-.39,-.81], hR:[.13,-.15,-.39], dR:[-.69,-.58,-.43], headX:.11 }],
]);
const SKY = defineClip('field:check-sky', [
  [0, { hR:[.23,-.44,-.11], headX:0 }],
  [.27, { hR:[.25,.045,-.25], dR:[.26,.05,-.96], headX:-.145, chestX:.075 }],
  [.68, { hR:[.29,.08,-.235], dR:[.24,.03,-.97], headX:-.16, chestY:-.07 }],
  [1, { hR:[.23,-.44,-.11], headX:0 }],
]);
const WATCH = defineClip('field:watch', [
  [0, { hR:[.21,-.34,-.15], dR:[-.61,-.51,-.61], chestY:-.075, headY:-.06 }],
  [.47, { hR:[.23,-.28,-.20], dR:[-.57,-.65,-.49], headY:.16, headX:-.032, chestY:.09 }],
  [.79, { hR:[.23,-.34,-.17], headY:.10, headX:.016 }],
  [1, { hR:[.21,-.34,-.15], dR:[-.61,-.51,-.61], chestY:-.075, headY:-.06 }],
]);
const FOLD = defineClip('field:fold-banner', [
  [0, { hL:[-.21,-.26,-.31], dL:[.48,-.50,-.72], hR:[.16,-.20,-.34], dR:[-.54,-.68,-.5], headX:.085 }],
  [.25, { hL:[-.28,-.20,-.36], dL:[.45,-.38,-.80], hR:[.24,-.17,-.42], headX:.12, chestX:-.06 }],
  [.57, { hL:[-.15,-.15,-.36], dL:[.34,-.19,-.92], hR:[-.012,-.16,-.40], dR:[-.68,-.44,-.58], headX:.105 }],
  [.79, { hL:[-.19,-.24,-.34], hR:[.13,-.23,-.36], chestY:.07 }],
  [1, { hL:[-.21,-.26,-.31], dL:[.48,-.50,-.72], hR:[.16,-.20,-.34], dR:[-.54,-.68,-.5], headX:.085 }],
]);
const CAUTION = defineClip('field:caution', [
  [0, { hR:[.21,-.33,-.12], dR:[-.58,-.53,-.62], chestY:-.12 }],
  [.26, { hR:[.24,-.063,-.42], dR:[-.18,.89,-.43], uR:[.19,.41,.89], headX:.034, chestY:-.02 }],
  [.58, { hR:[.26,-.098,-.39], dR:[-.18,.75,-.64], uR:[.15,.58,.80], headX:.044 }],
  [1, { hR:[.20,-.37,-.16], dR:[-.51,-.57,-.64], chestY:-.04 }],
]);
const HAND_OVER = defineClip('field:hand-over', [
  [0, { hR:[.23,-.35,-.12], dR:[-.55,-.56,-.61], chestY:-.04 }],
  [.31, { hR:[.105,-.23,-.42], dR:[-.27,.36,-.88], uR:[.1,.94,.32], headX:.05, chestX:-.055 }],
  [.63, { hR:[.12,-.25,-.45], dR:[-.18,.36,-.92], uR:[.09,.93,.35] }],
  [1, { hR:[.18,-.4,-.14], dR:[-.52,-.72,-.46], headX:.02 }],
]);
const LISTEN = defineClip('field:listen', [
  [0, { hR:[.18,-.35,-.23], hL:[-.18,-.36,-.25], dR:[-.6,-.49,-.60], dL:[.42,-.55,-.71], headX:.065 }],
  [.34, { hR:[.20,.125,-.11], dR:[.03,.92,-.38], uR:[-.87,.22,-.44], chestX:-.062, headY:-.14, headX:-.033 }],
  [.71, { hR:[.18,.151,-.10], dR:[.04,.96,-.26], uR:[-.84,.15,-.52], headY:-.11, headX:-.035 }],
  [1, { hR:[.18,-.35,-.23], dR:[-.6,-.49,-.60], headY:0, headX:.065 }],
]);
const SHOW_STONES = defineClip('field:show-stones', [
  [0, { hL:[-.18,-.36,-.25], dL:[.42,-.55,-.71], headX:.052 }],
  [.28, { hL:[-.32,-.12,-.26], dL:[-.45,.41,-.79], uL:[.03,.93,.35], headY:.14, headX:-.055 }],
  [.62, { hL:[-.32,-.098,-.31], dL:[-.48,.39,-.79], headY:.22, headX:-.038 }],
  [1, { hL:[-.18,-.36,-.25], dL:[.42,-.55,-.71], headX:.052, headY:0 }],
]);

interface Beat { clip: Clip; seconds: number; pitch?: number; grip?: HumanoidDrive['grip'] }
const BEATS: Record<string, Beat | undefined> = {
  mend_kite_tether: { clip:TETHER, seconds:3.8, grip:[.76,.37] },
  watch_kites: { clip:KITE, seconds:3.7, pitch:.085 },
  recall_singer: { clip:KITE, seconds:2.45, pitch:.07 },
  count_strikes: { clip:COUNT, seconds:3.45, grip:[.68,.19] },
  check_sky: { clip:SKY, seconds:2.7, pitch:.085 },
  check_banner_rim: { clip:WATCH, seconds:6.4 },
  fold_banner: { clip:FOLD, seconds:4.15, pitch:-.07, grip:[.57,.34] },
  check_hands: { clip:CAUTION, seconds:1.6 },
  give_voice_key: { clip:HAND_OVER, seconds:1.8, pitch:-.05, grip:[.07,.29] },
  offer_bell: { clip:HAND_OVER, seconds:2.35, pitch:.03, grip:[.10,.42] },
  cup_ear: { clip:LISTEN, seconds:3.75 },
  hush: { clip:LISTEN, seconds:2.55 },
  show_stones: { clip:SHOW_STONES, seconds:3.2, pitch:.04 },
};

const FACES: Record<string, readonly [HumanoidExpression, HumanoidExpression, HumanoidExpression] | undefined> = {
  onnoway: [
    { attention:.63, voice:0, squint:.13, brow:-.14 },
    { attention:.92, voice:.68, squint:.11, brow:.04 },
    { attention:.78, voice:0, squint:.18, brow:-.09 },
  ],
  ysolde: [
    { attention:.37, voice:0, squint:.20, brow:-.26 },
    { attention:.84, voice:.74, squint:.13, brow:.18 },
    { attention:.70, voice:0, squint:.21, brow:-.34 },
  ],
  jun: [
    { attention:.52, voice:0, squint:.25, brow:-.13 },
    { attention:.96, voice:.82, squint:.16, brow:.30 },
    { attention:.74, voice:0, squint:.18, brow:.17 },
  ],
  kesh: [
    { attention:.72, voice:0, squint:.18, brow:-.35 },
    { attention:.88, voice:.61, squint:.17, brow:-.26 },
    { attention:.87, voice:0, squint:.22, brow:-.49 },
  ],
  pilgrim: [
    { attention:.56, voice:0, squint:.057, brow:.04 },
    { attention:.72, voice:.50, squint:.044, brow:.24 },
    { attention:.75, voice:0, squint:.075, brow:.21 },
  ],
};

export function poseFieldResident(id: string, drive: HumanoidDrive, pose: CreaturePose): boolean {
  const faces = FACES[id];
  if (!faces || pose.dead >= 0 || pose.speed > .24) return false;
  if (id === 'onnoway' && (pose.action !== 'talk' ||
    (pose.gesture !== 'show_stones' && pose.gesture !== 'give_voice_key'))) return false;
  const speaking = pose.action === 'talk';
  const listening = speaking && pose.gesture === 'listen_to_courier';
  const time = pose.taskTime ?? 0;
  drive.expression = faces[listening ? 2 : speaking ? 1 : 0];
  if (listening) {
    drive.action = null;
    drive.lookPitch = id === 'pilgrim' ? .062 : -.033;
    return true;
  }
  const beat = BEATS[pose.gesture ?? pose.task ?? ''];
  if (beat) {
    drive.action = beat.clip.name;
    drive.grip = beat.grip;
    drive.actionT = speaking ? clamp01(time/beat.seconds) : (time/beat.seconds)%1;
    drive.lookPitch = (drive.lookPitch ?? 0) + (beat.pitch ?? 0);
  } else if (speaking) {
    drive.lookPitch = (drive.lookPitch ?? 0) + .043*Math.sin(time*2.4) * Math.exp(-time*.55);
  }
  return true;
}

const KEYS: Record<string, string | undefined> = { onnoway:'erg', ysolde:'marrow', jun:'glass', kesh:'high' };
const KEY_BRASS = { color:0x826345, color2:0xc9a76b, surf:S.METAL };
const KEY_LEATHER = { color:0x51382c, color2:0x866551, surf:S.CLOTH };

/** A held story item follows the speaking actor's palm and leaves with that page. */
export class FieldHandProp {
  private constructor(private readonly mesh: THREE.Mesh, private readonly gesture: string, private readonly scribe: boolean) {}

  static make(id: string, hand: THREE.Bone): FieldHandProp | undefined {
    const bell = id === 'pilgrim', voice = KEYS[id];
    const scribe = id === 'rahe';
    if (!bell && !voice && !scribe) return undefined;
    const batch = new Batch();
    if (bell) {
      batch.cyl(0,-.058,0,.027,.041,.066,{ ...KEY_BRASS, open:true, seg:14 });
      batch.cyl(0,-.092,0,.041,.045,.012,{ ...KEY_BRASS, open:true, seg:14 });
      batch.cyl(0,-.021,0,.018,.028,.013,{ ...KEY_BRASS, seg:14 });
      batch.beam(0,-.045,0,.011,-.096,.005,.008,{ ...KEY_LEATHER, round:true });
      batch.cyl(.011,-.092,.005,.008,.01,.016,{ ...KEY_BRASS, seg:7 });
      batch.beam(-.012,-.021,0,-.003,.017,.017,.009,{ ...KEY_LEATHER, round:true });
    } else if (voice) {
      const color = VOICE_COLOR[voice];
      batch.cyl(0,.004,0,.037,.030,.020,{ ...KEY_BRASS, seg:6, rx:Math.PI/2 });
      batch.cyl(0,.004,.013,.019,.025,.025,{ color, color2:color, surf:voice==='marrow'?S.STONE:S.GLASS, seg:6, rx:Math.PI/2 });
      batch.beam(.003,-.029,0,.011,-.114,.005,.024,KEY_BRASS);
      batch.box(.026,-.081,.003,.026,.017,.016,KEY_BRASS);
      batch.box(.024,-.110,.003,.019,.021,.017,KEY_BRASS);
      batch.beam(-.012,-.024,.013,.016,-.046,.014,.007,{ ...KEY_LEATHER, round:true });
    }
    if (scribe) {
      const reed = { color: 0xb7975f, color2: 0xd0b280, surf: S.WOOD };
      batch.beam(0, .048, 0, 0, -.084, 0, .008, { ...reed, round:true, t2: .006 });
      batch.beam(0, -.069, 0, .003, -.122, 0, .006, { ...KEY_BRASS, round:true, t2: .0025 });
      for (let i = 0; i < 3; i++) batch.cyl(0, -.044 + .01 * i, 0, .010, .01, .006, { ...KEY_LEATHER, seg: 5 });
    }
    const mesh = batch.build(makePropMaterial(),
      scribe ? 'Rahe’s split-reed stylus' : bell ? 'The Pilgrim’s bell' : `Voice-Key · ${voice}`);
    mesh.position.set(.015,-.07,-.04);
    mesh.rotation.set(bell ? .35 : -.48,.27,-.16);
    if (scribe) {
      mesh.position.set(.008,-.078,-.061);
      mesh.rotation.set(.62,-.17,.3);
      mesh.castShadow = false;
    }
    // Batch meshes keep their local matrix fixed. Compose the palm offset once.
    mesh.updateMatrix();
    mesh.visible = false;
    hand.add(mesh);
    return new FieldHandProp(mesh, bell ? 'offer_bell' : 'give_voice_key', scribe);
  }

  update(pose: CreaturePose): void {
    if (!this.scribe) {
      this.mesh.visible = pose.action === 'talk' && pose.gesture === this.gesture && pose.dead < 0;
      return;
    }
    const job = pose.gesture;
    const eye = G.camera?.position;
    const at = G.npcs?.get('rahe')?.pos;
    this.mesh.visible = pose.action === 'work' && pose.dead < 0 &&
      (job === 'check_names' || job === 'scratch_name' || job === 'count_evacuation') &&
      (!eye || !at || (eye.x - at.x) ** 2 + (eye.z - at.z) ** 2 < 19 ** 2);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    // The wearer's body owns all material bindings.
  }
}
