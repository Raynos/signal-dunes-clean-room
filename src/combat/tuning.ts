// Player combat feel numbers. Every number the combat layer uses that is not authored per move
// in rpg/moves.ts lives here, so it can be tuned live from the console:
//   G.combatTuning.killHitStopBonusMs = 80
// Units: metres, seconds, radians (names ending in Deg are degrees), ms where the name says so.

const DEG = Math.PI / 180;

export const COMBAT_TUNING = {
  // --- input ---------------------------------------------------------------------------------
  /** A press made during an action is remembered this long and fires at the next opening. */
  inputBuffer: 0.12,
  /** Holding attack (or alt for the whip) this long turns the swing into a heavy charge. */
  heavyDecide: 0.15,
  /** After a full charge the heavy fires on its own after this much extra hold. */
  heavyMaxHold: 0.55,
  /** Hold swap this long to holster. A tap cycles melee <-> ranged. */
  swapHoldHolster: 0.35,

  // --- melee ---------------------------------------------------------------------------------
  /** Floor on attackSpeed * weapon.speed (timings are divided by it). */
  minAttackSpeed: 0.5,
  /** Soft target search: range and half-angle of the forward cone. */
  softRange: 9,
  softConeDeg: 70,
  /** Magnetism: close up to this many metres beyond the step's own lunge to reach the target. */
  magnetRange: 2.5,
  /** Stop the lunge this far short of the target's surface. */
  magnetStandoff: 0.35,
  /** Fraction of windup+active over which the lunge plays. */
  lungeTimeFrac: 1,
  /** Movement scale used when the moveset has none (whip / skills). */
  defaultAttackMoveScale: 0.35,
  /** Hit stop: +ms per combo index, + for the finisher, crit and kill bonuses, overall cap. */
  comboHitStopRampMs: 8,
  finisherHitStopBonusMs: 5,
  /** Combo finishers / heavies push harder than the authored knockback. */
  finisherKnockbackMult: 1.5,
  critHitStopBonusMs: 20,
  killHitStopBonusMs: 60,
  maxHitStopMs: 260,
  /** Extra shake on crit / kill, and a floor for any connecting hit. */
  critShakeBonus: 0.08,
  killShakeBonus: 0.25,
  shakeDuration: 0.22,
  /** Hit shape vertical extent when the move does not author one, and how far below the feet it reaches. */
  shapeHeightDefault: 2.2,
  shapeBelow: 0.7,
  /** Allow hitting 'neutral' actors (wildlife). Friendlies are never hit. */
  hitNeutral: false,
  /** A dash pressed during the active frames is held and fires as soon as they end. */
  dodgeBuffer: 0.3,
  /** Hyper-armour heavy charges ignore stagger below this. */
  armorStaggerIgnore: 2.5,
  /** Knockback (m/s) is multiplied by this before it reaches the target. */
  knockbackScale: 1,

  // --- whip ----------------------------------------------------------------------------------
  /** Hand height the whip leaves from, and how long the tip takes to come back. */
  whipHandHeight: 1.45,
  whipRecover: 0.2,
  /** Grapple point search: cone half-angle (deg) around the aim, and pitch weighting (lower = forgiving vertically). */
  grappleConeDeg: 26,
  grapplePitchWeight: 0.35,
  /** Points lower than this relative to the feet are ignored (grapple pulls you up, not down). */
  grappleMinUp: 1.2,
  /** Grapple range (weapon.grappleRange) is horizontal; a point may sit up to this high above the hand. */
  grappleMaxRise: 34,
  /** Prefer a grapple point over an enemy when the point is this much better aligned (rad). */
  grapplePreferAngle: 4 * DEG,
  /** Heavy (non-yankable) targets pull the player to them instead (a short zip). */
  whipPullHeavyZip: true,
  whipZipStandoff: 1.6,
  /** Pull damage/stagger multipliers for riders (pulled off the camel). */
  riderPullStagger: 3,
  /** The cord stays latched this long into the pull's recovery (the yank). */
  whipPullHold: 0.16,

  // --- ranged --------------------------------------------------------------------------------
  /** Drawing a ranged weapon / switching back: no firing until this has passed. */
  drawRangedTime: 0.28,
  drawMeleeTime: 0.18,
  /** Bow draw time = weapon.drawTime * this (feel target ~0.6 s for the horn bow). */
  bowDrawScale: 0.8,
  /** Bow spread multiplier at full draw (snap shots use the full spread). */
  bowDrawSteady: 0.4,
  /** Rifle bolt cycle = weapon.reload * this (feel target ~1.1 s). */
  rifleCycleScale: 0.8,
  /** Repeater interval = weapon.fireInterval * this (feel target ~6 shots/s). */
  repeaterIntervalScale: 1.28,
  /** Hip-fire bloom from moving at run speed, and how fast bloom recovers (rad/s). */
  moveBloomDeg: 1.6,
  bloomRecoverDeg: 9,
  /** Rifle shot bloom (stacks with the repeater's per-shot bloom from moves.ts). */
  rifleShotBloomDeg: 2.5,
  bowShotBloomDeg: 0.6,
  /** Reference FOV for ADS look-sensitivity scaling (lookScale = zoomFov / baseFov while ADS). */
  baseFov: 70,
  /** Muzzle offset from the camera (first person): forward, down, right. */
  muzzleFwd: 0.55,
  muzzleDown: 0.14,
  muzzleRight: 0.16,
  /** Without hit zones, a ray hit above this fraction of body height is a headshot. */
  headFrac: 0.8,
  /** Auto-reload a part-empty magazine after this long without firing. */
  autoReloadIdle: 2.2,
  /** Ranged hit stop is the move's authored ms times this. */
  rangedHitStopScale: 0.7,
  /** Rifle recoil yaw jitter (fraction of pitch kick) and FOV punch. */
  recoilYawJitter: 0.25,
  rifleFovPunch: 4,
  /** Hitscan beyond weapon range is allowed up to range * this (with falloff). */
  hitscanRangeMult: 2,

  // --- skills --------------------------------------------------------------------------------
  /** Leap skills: vertical launch speed (m/s). */
  leapUp: 9.56,
  slamUp: 6.46,
  /** A planted spear can interrupt the approach once it is half drawn. */
  braceCharge: .52,
  braceAngle: .44,
  /** Keep the pole planted through one approach from the end of a charge lane. */
  braceHold: 1.78,
  /** Projectile skill default speed and gravity. */
  skillProjectileGravity: 6,

  // --- drink (waterskin) ---------------------------------------------------------------------
  drinkTime: 0.75,
  /** The sip is committed (charge spent, heal starts) at this point; dodging before it cancels. */
  drinkCommit: 0.4,
  drinkMoveScale: 0.45,
  /** If true, dodge-cancelling before the commit still spends the charge. */
  drinkCancelSpendsCharge: false,

  // --- lock-on -------------------------------------------------------------------------------
  lockRange: 26,
  lockConeDeg: 40,
  lockBreakRange: 34,
  /** Lose lock after this long without line of sight. */
  lockLosGrace: 1.2,
  /** Look rate (rad/s) that counts as a flick to switch target, and the cooldown between flicks. */
  lockFlickRate: 3,
  lockFlickCooldown: 0.4,

  // --- combat state --------------------------------------------------------------------------
  combatQuietTime: 6,
  /** DoT tick interval. */
  dotTick: 0.5,

  // --- player damage -------------------------------------------------------------------------
  /** Respawn delay after death, invulnerability after respawn. */
  respawnDelay: 3.2,
  respawnInvuln: 2.5,
  /** Incoming stagger >= this (and not armoured) knocks the player into motor.stagger. */
  playerPoise: 1,
  playerStaggerTime: 0.42,
  /** Knockback below the poise threshold still nudges the body (m/s scale). */
  playerNudge: 0.35,
  /** Shake on taking damage: base + per fraction of max hp. */
  hurtShakeBase: 0.18,
  hurtShakePerHp: 1.2,
  /** Big hits (>= this fraction of max hp) also freeze a few frames. */
  hurtHitStopFrac: 0.2,
  hurtHitStopMs: 55,
  /** Perfect dodge: a hit negated by i-frames slows time briefly. 0 disables. */
  perfectDodgeSlowMo: 0.35,
  perfectDodgeTime: 0.35,
  perfectDodgeCooldown: 2.5,
};

export type CombatTuning = typeof COMBAT_TUNING;
