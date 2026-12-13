import type { Action } from './contracts';

export type SkillGesture = Extract<Action, 'skill1' | 'skill2' | 'skill3'>;

/** The lower arc stays fixed. Up and toward the middle takes the second skill, up and out the Burst. */
export function skillGesture(dx: number, dy: number, mirrored: boolean): SkillGesture | null {
  const distance = Math.hypot(dx, dy);
  if (distance < 19) return 'skill1';
  if (dy > -10 || distance > 130) return null;
  const inward = mirrored ? dx : -dx;
  if (Math.abs(inward) < 7) return 'skill2';
  return inward > 0 ? 'skill2' : 'skill3';
}

export function slideGesture(dx: number, dy: number): boolean {
  return dy >= 14 && dy > Math.abs(dx) * 1.15;
}
