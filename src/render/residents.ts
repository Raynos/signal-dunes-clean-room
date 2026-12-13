import type { CreaturePose, WalkerAppearance } from '../core/contracts';
import type { HumanoidDrive } from '../entities/humanoidAnim';
import type { Outfit } from '../entities/humanoidKit';
import { defineCarry, defineClip } from '../entities/humanoidClips';
import { poseTraveler } from './travelerGestures';
import { poseFieldResident } from './fieldPerformances';
import { fennServingPhase } from '../world/townTrades';

type Fitting = Partial<Omit<Outfit, 'colors' | 'resident'>> & {
  colors: Partial<Outfit['colors']>;
  resident: NonNullable<Outfit['resident']>;
};

interface ResidentLook {
  fitting: Fitting;
  kit: readonly [WalkerAppearance['garment'], WalkerAppearance['gear']];
  idle: string;
  /** Time between gestures, in seconds. */
  rhythm: number;
  listen: number;
}

const RESIDENTS: Record<string, ResidentLook | undefined> = {
  rahe: {
    kit: ['jacket','slate'], idle: 'pose:warden-watch', rhythm: 4.8, listen: .035,
    fitting: { seed: 621, build: 1.035, head: 'wrap', pauldron: 'left', skirt: .37,
      colors: { tunic: 0x29524f, cloak: 0x284341, scarf: 0x773b37, head: 0x344441, skin: 0x915735,
        trim: 0xaa8758, metal: 0x917045, trousers: 0x413d3a, leather: 0x3c2924 },
      resident: { headwear: 'watch-cap', face: { jaw: .08, cheeks: .08, nose: 1.10, mouth: .92,
        brow: -3, eyes: .82, weathering: .53, hair: 0x292325, iris: 0x553425, scar: 1 } } },
  },
  nettle: {
    kit: ['sash','reel'], idle: 'pose:maker-rest', rhythm: 4.2, listen: -.024,
    fitting: { seed: 633, build: .94, head: 'wrap', skirt: .55,
      colors: { tunic: 0x866348, cloak: 0x614d3c, scarf: 0x796545, head: 0xa58966, skin: 0xaa755d,
        trim: 0x594b39, leather: 0x3d2920, metal: 0x8b7658 },
      resident: { headwear: 'knot-wrap', face: { jaw: -.12, cheeks: .15, nose: 1.18, mouth: .82,
        brow: 1, eyes: .78, weathering: .88, hair: 0x77736a, iris: 0x5b5442, jewelry: 'left' } } },
  },
  fenn: {
    kit: ['sash','jug'], idle: 'pose:water-stall', rhythm: 2.8, listen: -.038,
    fitting: { seed: 654, build: .965, head: 'wrap', skirt: .59,
      colors: { tunic: 0x376477, cloak: 0x345886, scarf: 0xb9a27d, head: 0x324e75, skin: 0xb47b56,
        trim: 0xa9916d, metal: 0xa4764a, trousers: 0x645747, leather: 0x553d30 },
      resident: { headwear: 'veil-band', face: { jaw: -.05, cheeks: .11, nose: .86, mouth: 1.14,
        brow: 2.5, eyes: 1.02, weathering: .19, hair: 0x33201b, iris: 0x513d22, jewelry: 'both' } } },
  },
  brask: {
    kit: ['apron','hammer'], idle: 'pose:crossed', rhythm: 3.6, listen: .042,
    fitting: { seed: 644, build: 1.19, head: 'wrap', skirt: .29,
      colors: { tunic: 0x6a5749, cloak: 0x4b443a, scarf: 0x5c3e35, head: 0x49352d, skin: 0x9c6148,
        trim: 0x796048, leather: 0x4a3126, metal: 0x70635b, trousers: 0x373733 },
      resident: { headwear: 'forge-band', face: { jaw: .18, cheeks: .06, nose: 1.03, mouth: 1.10,
        brow: -2.2, eyes: .83, weathering: .67, hair: 0x302521, iris: 0x473128, beard: 'trimmed', scar: -1 } } },
  },
  hask: {
    kit: ['jacket','brush'], idle: 'pose:lead-rail', rhythm: 3.7, listen: .026,
    fitting: { seed: 665, build: 1.05, head: 'wrap', goggles: false, veil: false, pack: false,
      colors: { tunic: 0x9b794d, cloak: 0x675240, scarf: 0x8a553e, head: 0x847775, skin: 0xa66945,
        trim: 0xa47f55, leather: 0x4d3c32, metal: 0x98754e },
      resident: { headwear: 'lens-wrap', face: { jaw: .03, cheeks: -.04, nose: 1.13, mouth: .97,
        brow: 0, eyes: .90, weathering: .65, hair: 0x4b3d34, iris: 0x4b4933, beard: 'stubble' } } },
  },
  onnoway: {
    kit: ['jacket','slate'], idle: 'pose:archive-stand', rhythm: 5.1, listen: -.014,
    fitting: { seed: 676, build: .97, head: 'turban', skirt: .61,
      colors: { tunic: 0x353b54, cloak: 0x3d4057, scarf: 0xaa8961, head: 0xc5b59a, skin: 0xa47157,
        trim: 0x896a4a, leather: 0x43352b, metal: 0xad8752, trousers: 0x383941 },
      resident: { headwear: 'archive-roll', face: { jaw: -.07, cheeks: -.03, nose: 1.26, mouth: .86,
        brow: .8, eyes: .85, weathering: .77, hair: 0x746b62, iris: 0x57443b, beard: 'trimmed' } } },
  },
  imra: {
    kit: ['sash','trace'], idle: 'pose:caravan-rest', rhythm: 3.3, listen: -.032,
    fitting: { seed: 617, build: .994, head: 'hood', skirt: .37,
      colors: { tunic: 0x3d6265, cloak: 0x2b4653, scarf: 0x956037, head: 0x3d5266, skin: 0x9e5f43,
        trim: 0xad8554, leather: 0x3e2d25, metal: 0x9a7b58, trousers: 0x363a40 },
      resident: { headwear: 'road-hood', face: { jaw: .04, cheeks: .16, nose: 1.09, mouth: 1.08,
        brow: -.6, eyes: .87, weathering: .66, hair: 0x342420, iris: 0x58372a, jewelry: 'right' } } },
  },
  ysolde: {
    kit: ['shawl','reel'], idle: 'pose:roost-keeper', rhythm: 5.4, listen: .055,
    fitting: { seed: 688, build: .91, head: 'wrap', veil: false, goggles: false, mantle: true, skirt: .63,
      colors: { tunic: 0x675881, cloak: 0x55506d, scarf: 0x93614d, head: 0x565579, skin: 0xa87863,
        trim: 0xc5ae8a, trousers: 0x494446, wraps: 0x8a776a, leather: 0x50392d, metal: 0x9d805b },
      resident: { headwear: 'roost-wrap', face: { jaw: -.08, cheeks: .03, nose: 1.29, mouth: .84,
        brow: -1.9, eyes: .79, weathering: .98, hair: 0x918679, iris: 0x444237, scar: -1 } } },
  },
  jun: {
    kit: ['apron','slate'], idle: 'pose:salt-count', rhythm: 2.8, listen: -.045,
    fitting: { seed: 695, build: 1.10, head: 'wrap', veil: false, goggles: false, mantle: false, skirt: .34,
      colors: { tunic: 0xbbad98, cloak: 0x66727c, scarf: 0x849da5, head: 0xc0b2a0, skin: 0xa96d4e,
        trim: 0x436b79, trousers: 0x6d6258, wraps: 0xc9b9a4, leather: 0x4e4238, metal: 0x927759 },
      resident: { headwear: 'salt-wrap', face: { jaw: .11, cheeks: .08, nose: .89, mouth: 1.04,
        brow: .6, eyes: .84, weathering: .64, hair: 0x382c26, iris: 0x523829, beard: 'stubble' } } },
  },
  kesh: {
    kit: ['jacket','banner_strip'], idle: 'pose:deserter-watch', rhythm: 4.7, listen: .012,
    fitting: { seed: 709, build: 1.035, head: 'wrap', veil: false, goggles: false, pauldron: 'left', skirt: .37,
      colors: { tunic: 0x6a5050, cloak: 0x594746, scarf: 0x884e46, head: 0x655040, skin: 0x905a45,
        trim: 0x917967, trousers: 0x484041, wraps: 0x897263, leather: 0x4b3933, metal: 0x68594f },
      resident: { headwear: 'banner-cap', face: { jaw: .21, cheeks: -.05, nose: 1.16, mouth: .95,
        brow: -3.3, eyes: .85, weathering: .71, hair: 0x292325, iris: 0x483632, beard: 'trimmed', scar: 1 } } },
  },
  pilgrim: {
    kit: ['sash','patch'], idle: 'pose:pilgrim-rest', rhythm: 5.7, listen: -.05,
    fitting: { seed: 716, build: .93, head: 'wrap', veil: false, goggles: false, mantle: true, skirt: .68,
      colors: { tunic: 0x6e7764, cloak: 0x69655d, scarf: 0x7d7773, head: 0xa19788, skin: 0xae7e62,
        trim: 0xb9a484, trousers: 0x6c655c, wraps: 0x9b937c, leather: 0x625047, metal: 0x948877 },
      resident: { headwear: 'pilgrim-wrap', face: { jaw: -.13, cheeks: .08, nose: 1.21, mouth: .84,
        brow: 1.6, eyes: .86, weathering: .62, hair: 0x6b6264, iris: 0x554233, jewelry: 'left' } } },
  },
};

export function residentLook(id: string, base: Outfit) {
  const person = RESIDENTS[id];
  if (!person) return undefined;
  const { fitting, idle, kit: [garment, gear] } = person;
  const outfit = { ...base, ...fitting, colors: { ...base.colors, ...fitting.colors } };
  const tools: WalkerAppearance = { color: outfit.colors.leather, trim: outfit.colors.trim, garment, gear,
    head: outfit.head === 'helm' ? 'wrap' : outfit.head };
  return { outfit, idle, tools };
}

defineCarry('pose:warden-watch', { spineX: .035, chestY: -.055, headX: -.035, hL: [-.21,-.40,-.15], dL: [.6,-.6,-.5] }, .16);
defineCarry('pose:maker-rest', { chestX: -.08, headX: -.075, hipsX: -.023, hR: [.11,-.31,-.25], hL: [-.13,-.35,-.23], dR: [-.75,-.4,-.4], dL: [.7,-.42,-.45] }, .37);
defineCarry('pose:water-stall', { spineY: .07, chestX: .04, hR: [.25,-.46,-.11], hL: [-.15,-.29,-.25], dL: [.5,.15,-.8] }, .46);
defineCarry('pose:lead-rail', { hipsX: .038, spineY: -.10, chestX: .045, hR: [.16,-.47,-.08], dR: [-.5,-.9,-.26] }, .64);
defineCarry('pose:archive-stand', { headX: -.055, chestX: -.045, hR: [.08,-.40,-.17], hL: [-.1,-.43,-.14], dR: [-.7,-.7,-.2], dL: [.8,-.6,-.4] }, .14);
defineCarry('pose:caravan-rest', { hipsX: -.035, spineY: -.09, hL: [-.27,-.41,.012], dL: [.25,-.9,-.25], hR: [.15,-.43,-.14], dR: [-.5,-.75,-.4] }, .69);
defineCarry('pose:roost-keeper', { chestX: -.047, headX: .052, chestY: -.08, hL: [-.24,-.33,-.18], dL: [.4,-.5,-.77], hR: [.22,-.49,-.08], dR: [-.4,-.84,-.36] }, .88);
defineCarry('pose:salt-count', { hipsX: .025, spineY: .075, chestX: -.035, hL: [-.2,-.34,-.27], dL: [.5,-.54,-.68], hR: [.22,-.42,-.17], dR: [-.68,-.56,-.47] }, .25);
defineCarry('pose:deserter-watch', { hipsX: -.055, chestY: -.11, headX: -.012, hR: [.24,-.38,-.11], dR: [-.6,-.4,-.6], hL: [-.24,-.47,-.07], dL: [.74,-.62,-.22] }, .42);
defineCarry('pose:pilgrim-rest', { spineX: -.05, chestX: -.07, headX: .083, hR: [.19,-.37,-.25], dR: [-.58,-.58,-.52], hL: [-.19,-.39,-.21], dL: [.61,-.59,-.48] }, .73);

const INSPECT = defineClip('resident:brush', [
  [0, { hR: [.19,-.15,-.32], dR: [.4,-.45,-.85], hL: [-.21,-.19,-.38], dL: [.04,-.65,-.8], chestX: -.09, headX: -.12 }],
  [.25, { hR: [.23,-.2,-.42], dR: [.45,-.67,-.63], chestX: -.18 }],
  [.58, { hR: [.22,-.32,-.41], dR: [.34,-.8,-.4], headX: -.22 }],
  [1, { hR: [.19,-.15,-.32], dR: [.4,-.45,-.85], hL: [-.21,-.19,-.38], dL: [.04,-.65,-.8], chestX: -.09, headX: -.12 }],
]);
const RECEIVE = defineClip('resident:receive', [
  [0, { hL: [-.18,-.35,-.18], dL: [.11,-.8,-.58] }],
  [.35, { hL: [-.10,-.22,-.46], dL: [.04,-.85,-.54], headX: -.075, chestX: -.055 }],
  [.68, { hL: [-.07,-.22,-.40], dL: [.55,-.32,-.76], headX: -.14 }],
  [1, { hL: [-.12,-.32,-.25], dL: [.3,-.75,-.56], headX: -.03 }],
]);

const FORGE_STRIKE = defineClip('resident:forge', [
  [0, { hR: [.3,.20,-.10], dR: [.2,.9,.3], hL: [-.14,-.38,-.39],
    dL: [.2,-.2,-.96], chestX: .06, spineX: 0, headX: -.19, hipsY: -.04 }],
  [.30, { hR: [.30,.24,-.05], dR: [.20,.80,.50], chestX: .10 }, 'o'],
  [.416, { hR: [.20,-.131,-.43], dR: [0,-.25,-.97], chestX: -.26, spineX: -.14, hipsY: -.08 }, 'x'],
  [.448, { hR: [.20,-.131,-.43], dR: [0,-.25,-.97], chestX: -.26, spineX: -.14 }],
  [.506, { hR: [.22,-.012,-.35], dR: [.11,.28,-.95], chestX: -.17, spineX: -.12 }, 'o'],
  [.565, { hR: [.20,-.131,-.43], dR: [0,-.25,-.97], chestX: -.26, spineX: -.14 }, 'i'],
  [.605, { hR: [.20,-.131,-.43], dR: [0,-.25,-.97], chestX: -.26, spineX: -.14 }],
  [.69, { hR: [.25,-.031,-.30], dR: [.10,.36,-.92], chestX: -.16, spineX: -.07 }],
  [1, { hR: [.30,.20,-.10], dR: [.20,.90,.30], chestX: .06, spineX: 0, hipsY: -.04 }],
]);

const SERVE_WATER = defineClip('resident:serve-water', [
  [0, { hR: [.23, -.36, -.18], hL: [-.14, -.33, -.28], dR: [.17,-.99,-.08], dL: [.14,.24,-.96],
    spineY: .042, headY: -.03, headX: -.12 }],
  [.21, { hR: [.18,-.16,-.35], hL: [-.10,-.27,-.37], dR: [.21,-.91,-.32], spineX: -.043, headX: -.17 }],
  [.40, { hR: [.19,-.13,-.41], hL: [-.09,-.29,-.41], dR: [.34,-.59,-.74], spineX: -.087, headX: -.26 }],
  [.61, { hR: [.19,-.14,-.41], hL: [-.09,-.28,-.41], dR: [.36,-.55,-.75], spineX: -.082, headX: -.24 }],
  [.73, { hR: [.19,-.16,-.40], hL: [-.08,-.29,-.39], dR: [.23,-.82,-.52], spineX: -.079, headX: -.23 }],
  [.92, { hR: [.23,-.34,-.21], hL: [-.14,-.32,-.29], dR: [.16,-.98,-.12], spineX: -.016, headX: -.12 }],
  [1, { hR: [.23,-.36,-.18], hL: [-.14,-.33,-.28], dR: [.17,-.99,-.08], spineX: 0, headX: -.12 }],
]);

const REVIEW_ROLL = defineClip('resident:review-roll', [
  [0, { hL: [-.134,-.282,-.366], hR: [.117,-.187,-.35], dL: [.44,.75,-.49],
    dR: [-.24,-.60,-.77], chestX: -.08, spineY: -.07, headX: -.255, headY: -.047 }],
  [.22, { hR: [.047,-.218,-.423], hL: [-.131,-.266,-.384], headX: -.31, spineY: -.041 }],
  [.44, { hR: [.083,-.231,-.393], hL: [-.126,-.277,-.372], headX: -.269, headY: .023 }],
  [.64, { hR: [.178,-.281,-.332], chestX: -.039, headX: -.066, headY: .042 }],
  [.84, { hR: [.157,-.232,-.361], hL: [-.13,-.287,-.363], headX: -.107, headY: -.025 }],
  [1, { hL: [-.134,-.282,-.366], hR: [.117,-.187,-.35], dL: [.44,.75,-.49],
    dR: [-.24,-.60,-.77], chestX: -.08, spineY: -.07, headX: -.255, headY: -.047 }],
]);

const MARK_ROLL = defineClip('resident:mark-roll', [
  [0, { hL: [-.128,-.264,-.373], hR: [.112,-.172,-.33], dL: [.42,.76,-.49],
    dR: [-.31,-.47,-.83], chestX: -.061, spineY: -.038, headX: -.22 }],
  [.18, { hR: [.048,-.212,-.406], hL: [-.121,-.26,-.386], chestX: -.091, headX: -.29 }],
  [.30, { hR: [.018,-.251,-.391], headX: -.30 }, 'i'],
  [.46, { hR: [.077,-.194,-.435], spineY: -.066 }],
  [.57, { hR: [.025,-.246,-.379], headX: -.277 }],
  [.71, { hR: [.085,-.198,-.391], hL: [-.128,-.272,-.379], chestX: -.061 }],
  [.87, { hR: [.177,-.294,-.326], headX: -.066, headY: .068, chestX: -.028 }],
  [1, { hL: [-.134,-.282,-.366], hR: [.151,-.23,-.362], dL: [.44,.75,-.49],
    dR: [-.24,-.60,-.77], chestX: -.033, spineY: -.031, headX: -.08, headY: -.042 }],
]);

const BRAID_LASH = defineClip('resident:braid-lash', [
  [0, { hR: [.16,-.24,-.37], hL: [-.134,-.217,-.356], dR: [-.58,-.08,-.81],
    dL: [.59,.05,-.81], chestX: -.09, spineX: -.035, headX: -.245 }],
  [.17, { hR: [.052,-.197,-.392], hL: [-.121,-.213,-.345], chestX: -.119, headX: -.29 }],
  [.32, { hR: [.102,-.274,-.391], hL: [-.08,-.23,-.382], dR: [-.74,.21,-.64], spineY: -.038 }],
  [.51, { hR: [.194,-.234,-.434], hL: [-.162,-.214,-.352], dR: [-.48,.13,-.86], spineY: .054, headX: -.196 }],
  [.67, { hR: [.193,-.235,-.433], hL: [-.156,-.213,-.35], headX: -.193, chestX: -.075 }],
  [.84, { hR: [.115,-.229,-.369], hL: [-.101,-.252,-.376], spineY: .022, headX: -.221 }],
  [1, { hR: [.16,-.24,-.37], hL: [-.134,-.217,-.356], dR: [-.58,-.08,-.81],
    dL: [.59,.05,-.81], spineY: 0, chestX: -.09, spineX: -.035, headX: -.245 }],
]);

const TEST_KNOT = defineClip('resident:test-knot', [
  [0, { hR: [.127,-.275,-.33], hL: [-.11,-.274,-.368], dR: [-.49,.05,-.86],
    dL: [.48,.07,-.87], chestX: -.058, headX: -.211 }],
  [.22, { hR: [.132,-.136,-.369], hL: [-.091,-.169,-.394], headX: -.14 }],
  [.44, { hR: [.214,-.082,-.361], hL: [-.161,-.158,-.406], spineY: .052, headX: -.098 }],
  [.65, { hR: [.215,-.083,-.362], hL: [-.162,-.159,-.405], chestX: -.049, headX: -.104 }],
  [.83, { hR: [.158,-.24,-.313], hL: [-.124,-.24,-.382], spineY: .02, headX: -.171 }],
  [1, { hR: [.127,-.275,-.33], hL: [-.11,-.274,-.368], dR: [-.49,.05,-.86],
    dL: [.48,.07,-.87], chestX: -.058, spineY: 0, headX: -.211 }],
]);

const HOLD_INJURED_RIBS = defineClip('resident:wreck-recovery', [
  [0, { hipsX: -.052, hipsY: -.064, spineX: -.172, spineY: -.04, chestX: -.057, headX: -.095,
    hL: [.087,-.267,-.238], dL: [.72,-.24,-.64], hR: [.228,-.422,-.148], dR: [-.09,-.92,-.374] }],
  [.34, { hipsY: -.069, spineX: -.191, headX: -.121, hL: [.096,-.267,-.232], hR: [.23,-.419,-.146] }],
  [.75, { hipsY: -.063, spineX: -.158, headX: -.068, hL: [.087,-.263,-.235], hR: [.228,-.414,-.145] }],
  [1, { hipsX: -.052, hipsY: -.064, spineX: -.172, spineY: -.04, chestX: -.057, headX: -.095,
    hL: [.087,-.267,-.238], dL: [.72,-.24,-.64], hR: [.228,-.422,-.148], dR: [-.09,-.92,-.374] }],
]);

const INDICATE_CART = defineClip('resident:indicate-water-cart', [
  [0, { hL: [.087,-.267,-.238], dL: [.72,-.24,-.64], hR: [.228,-.42,-.15], dR: [-.09,-.92,-.37],
    hipsY: -.060, spineX: -.16, headX: -.072 }],
  [.22, { hR: [.267,-.15,-.31], dR: [.14,-.29,-.95], spineX: -.13, headX: -.078 }],
  [.40, { hR: [.261,-.048,-.487], dR: [.09,.93,-.35], uR: [.11,.29,-.951], spineX: -.094, headX: -.095 }],
  [.72, { hR: [.270,-.069,-.464], dR: [.09,.93,-.35], uR: [.11,.29,-.951], spineX: -.107 }],
  [1, { hR: [.237,-.398,-.166], dR: [-.10,-.81,-.57], spineX: -.151, headX: -.081 }],
]);

const TASKS: Record<string, string | undefined> = {
  check_names: REVIEW_ROLL.name, scratch_name: MARK_ROLL.name, count_evacuation: MARK_ROLL.name,
  copy_wall: 'n_work@write', carry_ledger: 'n_work@write',
  braid_lash: BRAID_LASH.name, test_knot: TEST_KNOT.name,
  tend_forge: FORGE_STRIKE.name, hold_flank: 'pose:crossed',
  brush_camel: INSPECT.name, calm_camel: INSPECT.name, pour_cups: SERVE_WATER.name, steady_wreck: HOLD_INJURED_RIBS.name,
};

export function poseResident(id: string, drive: HumanoidDrive, pose: CreaturePose, seed: number): void {
  const look = RESIDENTS[id];
  drive.expression = undefined;
  drive.grip = undefined;
  if (!look || pose.dead >= 0) return;
  if (!pose.gesture?.startsWith('receive_') && poseFieldResident(id, drive, pose)) return;
  if (pose.action === 'talk') {
    drive.actionT = ((pose.taskTime ?? 0) / look.rhythm + (seed % 5) * .13) % 1;
    drive.lookPitch = look.listen;
    if (pose.gesture === 'listen_to_courier') drive.action = null;
    if (id === 'imra' && (pose.gesture === 'steady_wreck' || pose.gesture === 'show_wreck_cart')) {
      const pointing = pose.gesture === 'show_wreck_cart';
      drive.expression = pointing ? { attention:.82, voice:.72, squint:.24, brow:.09 }
        : { attention:.69, voice:.63, squint:.31, brow:-.40 };
      drive.action = (pointing ? INDICATE_CART : HOLD_INJURED_RIBS).name;
      drive.actionT = pointing ? Math.min(1, (pose.taskTime ?? 0) / 3.5) : ((pose.taskTime ?? 0) / 3.5) % 1;
      drive.lookPitch = pointing ? pose.aimPitch : look.listen;
    }
    if (pose.gesture?.startsWith('receive_')) {
      drive.action = RECEIVE.name;
      drive.actionT = pose.progress ?? 0;
    }
    return;
  }
  const job = pose.gesture || pose.task || '';
  if (pose.speed > .24) {
    if (job === 'carry_jug') poseTraveler(drive, pose, seed, false);
    return;
  }
  const clip = TASKS[job];
  if (!clip) {
    poseTraveler(drive, pose, seed, false);
    return;
  }
  if (id === 'rahe' && (job === 'check_names' || job === 'scratch_name' || job === 'count_evacuation')) {
    drive.grip = [.64, .71];
    drive.expression = { attention: .72, voice: 0, brow: -.17, squint: .17 };
  }
  if (id === 'nettle' && (job === 'braid_lash' || job === 'test_knot')) {
    drive.grip = [.74, job === 'test_knot' ? .79 : .61];
    drive.expression = { attention: .81, voice: 0, brow: -.16, squint: .24 };
  }
  if (clip.startsWith('pose:')) drive.weapon = clip;
  else {
    drive.action = clip;
    const t = pose.taskTime ?? 0;
    drive.actionT = job === 'pour_cups' ? fennServingPhase(t)
      : job === 'scratch_name' ? Math.min(1, t / 3.45)
        : ((t / look.rhythm) + (seed % 7) * .097) % 1;
  }
}
