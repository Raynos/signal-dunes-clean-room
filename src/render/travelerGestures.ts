import type { CreaturePose } from '../core/contracts';
import type { HumanoidDrive } from '../entities/humanoidAnim';
import { defineClip } from '../entities/humanoidClips';

// Nadi holds the hub with her left hand throughout the two blows.
// Time comes from the same brace that protects the wheel for ten seconds.
const PIN = defineClip('worker:wheel-pin', [
  [0,{hipsY:-.126,spineX:-.41,headX:-.19,hL:[-.153,-.42,-.331],hR:[.146,-.421,-.343],dL:[0,-.34,-.91],dR:[0,-.87,-.41]}],
  [.14,{spineX:-.27,hR:[.286,.065,-.245]}],
  [.28,{hipsY:-.18,spineX:-.496,hR:[.124,-.45,-.39]}],
  [.5,{hipsY:-.124,spineX:-.33,hR:[.319,-.118,-.187]}],
  [.62,{hipsY:-.187,spineX:-.477,hR:[.106,-.46,-.37]}],
  [1.08,{hipsY:-.145,spineX:-.41,hR:[.157,-.409,-.345]}],
  [1.62,{hipsY:0,spineX:0,headX:.04,hL:[-.25,-.39,-.11],hR:[.28,-.39,-.09]}],
]);
const POINT = defineClip('worker:point', [
  [0, { hR: [.25, -.39, -.08], dR: [0, -.8, -.6], spineY: 0, headY: 0, chestX: 0 }],
  [.16, { hR: [.29, -.25, -.24], dR: [0, -.3, -.95], spineY: .04, headY: .12, chestX: -.05 }],
  [.34, { hR: [.31, -.052, -.485], dR: [0, .99, -.1], uR: [0, .1, -.99], spineY: .08, headY: .05, chestX: -.08 }],
  [1.57, { hR: [.31, -.067, -.485], dR: [0, .99, -.1], uR: [0, .1, -.99], spineY: .07, headY: .02, chestX: -.07 }],
  [2.26, { hR: [.27, -.34, -.14], dR: [0, -.75, -.66], uR: [0, -.66, .75], spineY: 0, headY: 0, chestX: 0 }],
  [2.8, { hR: [.25, -.39, -.08], dR: [0, -.8, -.6] }],
]);

const WAVE = defineClip('worker:wave', [
  [0, { armR: [.15, 0, .18], foreR: .22, chestY: 0 }],
  [.45, { armR: [.42, -.14, 1.84], foreR: .86, chestY: .14 }],
  [.8, { armR: [.49, -.27, 2.03], foreR: .61 }],
  [1.16, { armR: [.51, .04, 1.78], foreR: 1.07 }],
  [1.6, { armR: [.39, -.24, 1.98], foreR: .76 }],
  [2.18, { armR: [.12, 0, .23], foreR: .28, chestY: 0 }],
]);

const POUR = defineClip('worker:pour', [
  [0, { hR: [.18, -.31, -.27], hL: [-.14, -.37, -.32], dR: [0, -1, 0], dL: [0, .24, -.97], spineX: -.02, headX: -.12 }],
  [.2, { hR: [.17, -.19, -.33], hL: [-.08, -.32, -.39], dR: [.1, -.9, -.32], spineX: -.05, headX: -.22 }],
  [.48, { hR: [.23, -.16, -.41], hL: [-.08, -.29, -.43], dR: [.56, -.61, -.56], spineX: -.11, headX: -.28 }],
  [.68, { hR: [.23, -.18, -.4], hL: [-.08, -.28, -.41], dR: [.59, -.56, -.57], spineX: -.09 }],
  [1, { hR: [.18, -.31, -.27], hL: [-.14, -.37, -.32], dR: [0, -1, 0], spineX: -.02, headX: -.12 }],
]);

const SET_JAR = defineClip('worker:set-jar', [
  [0, { hR: [.16, -.23, -.37], hL: [-.14, -.27, -.37], dR: [0, -1, 0], headX: -.12, hipsY: -.02 }],
  [.48, { hR: [.18, -.39, -.35], hL: [-.11, -.46, -.36], headX: -.32, spineX: -.31, chestX: -.16, hipsY: -.095 }],
  [1, { hR: [.2, -.35, -.16], hL: [-.13, -.37, -.19], headX: -.1, spineX: 0, chestX: 0, hipsY: 0 }],
]);

const LAMP = defineClip('worker:lamp', [
  [0, { hR: [.26, -.12, -.37], hL: [-.22, -.22, -.33], dR: [0, -1, 0], dL: [.39, .1, -.91], headX: -.18 }],
  [.43, { hR: [.26, -.055, -.39], hL: [-.01, -.14, -.43], dL: [.79, .16, -.59], headX: -.13 }],
  [.72, { hR: [.27, -.07, -.4], hL: [-.035, -.16, -.41], dL: [.76, -.01, -.65], headX: -.16 }],
  [1, { hR: [.26, -.12, -.37], hL: [-.22, -.22, -.33], dL: [.39, .1, -.91], headX: -.18 }],
]);

const CARRY_JAR = defineClip('worker:carry-jar', [
  [0, { hR: [.14, -.23, -.34], hL: [-.15, -.26, -.36], dR: [0, -1, 0], dL: [0, -.35, -.94], spineX: -.07 }],
  [1, { hR: [.14, -.24, -.34], hL: [-.15, -.27, -.36] }],
]);

const CARRY_LAMP = defineClip('worker:carry-lamp', [
  [0, { hR: [.3, -.16, -.33], dR: [0, -1, 0], headX: -.025 }],
  [1, { hR: [.3, -.17, -.335] }],
]);

const PORTER_R = defineClip('worker:porter-right', [
  [0, { hR: [.24, -.39, -.19], dR: [0, -.65, -.75], spineX: -.07, spineY: -.09 }],
  [1, { hR: [.24, -.4, -.2] }],
]);
const PORTER_L = defineClip('worker:porter-left', [
  [0, { hL: [-.24, -.39, -.19], dL: [0, -.65, -.75], spineX: -.07, spineY: .09 }],
  [1, { hL: [-.24, -.4, -.2] }],
]);

const JOBS: Record<string, string> = {
  check_trace: 'n_work@braid', stack_empty: 'n_work@braid', mend_skin: 'n_work@braid', mend_trace: 'n_work@braid',
  tie_evacuation: 'n_work@braid', reel_kite: 'n_work@braid', splice_kite: 'n_work@braid',
  patch_canopy: 'n_work@braid', bind_injury: 'n_work@braid', take_count: 'n_work@write',
  sort_buckets: 'n_work@tend', fetch_rags: 'n_work@tend', sort_salt: 'n_work@tend',
  unload_skin: 'n_work@tend', work_salt: 'n_work@cut',
};

export function poseTraveler(drive: HumanoidDrive, pose: CreaturePose, seed: number, leftPorter: boolean): void {
  if (pose.dead >= 0) return;
  const job = pose.gesture || pose.task;
  const t = pose.taskTime ?? 0;
  const progress = pose.progress ?? 0;
  const cycle = (t * (.64 + (seed % 7) * .036)) % 1;
  if (job==='set_pin') {
    drive.action=PIN.name;
    drive.actionT=t<0 ? .024 : Math.min(t,PIN.end);
  } else if(job==='lead_camel') {
    drive.action=t<0 ? 'n_work@braid' : WAVE.name;
    drive.actionT=t<0 ? pose.actionT : Math.min(WAVE.end,t);
  } else if (job === 'carry_jug' || job === 'carry_water_evacuation' || job === 'deliver_water') {
    drive.action = CARRY_JAR.name; drive.actionT = cycle;
  } else if (job === 'carry_lamp' || (job === 'signal_evacuation' && pose.speed > .15)) {
    drive.action = CARRY_LAMP.name; drive.actionT = cycle;
  } else if (job === 'carry_skin') {
    drive.action = (leftPorter ? PORTER_L : PORTER_R).name; drive.actionT = cycle;
  } else if (pose.speed <= .24) {
    if (job === 'point_trail' || job === 'show_workshop' || job === 'show_glyph') {
      drive.action = POINT.name; drive.actionT = Math.min(t, POINT.end);
    } else if (job === 'wave_string' || job === 'signal_evacuation') {
      drive.action = WAVE.name; drive.actionT = Math.min(t, WAVE.end);
    } else if (job === 'fill_jug' || job === 'pour_well' || job === 'pour_cups' || job === 'offer_water' || job === 'refilling' || job === 'drink_cup') {
      drive.action = POUR.name; drive.actionT = progress || cycle;
    } else if (job === 'set_jug') {
      drive.action = SET_JAR.name; drive.actionT = progress;
    } else if (job === 'trim_lamp' || job === 'polish_lamp') {
      drive.action = LAMP.name; drive.actionT = cycle;
    } else if (job && JOBS[job]) {
      drive.action = JOBS[job]; drive.actionT = cycle;
    }
  }
}
