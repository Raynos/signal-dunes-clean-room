import * as THREE from 'three';
import { G } from '../core/g';
import { lerp, smoothstep } from '../core/math';
import type { HumanoidAnimator } from '../entities/humanoidAnim';
import { FENN_CUP, FENN_STALL } from '../world/townTrades';
import { type Batch, latheGeo, S, tubeGeo } from '../world/dressing/kit';

// Offset in the right hand's rest frame. The fired handle crosses the grip
// at x = -165 mm, clear of the wall of the jug and 18 mm into the fingers.
export const EWER = { lateral: .147, forward: .081, drop: .034, lip: .19 };

export function makeEwer(batch: Batch) {
  const clay = { surf: S.CERAMIC, color: 0x974329, ground: null };
  const body = latheGeo([[0,-.151],[.051,-.151],[.055,-.138],[.079,-.121],[.104,-.082],
    [.113,-.029],[.11,.039],[.093,.089],[.066,.122],[.043,.138],[.034,.155],
    [.034,.173],[.042,.178],[.043,EWER.lip],[.032,EWER.lip],[.026,.173],[.023,.15],[0,.12]], 18);
  const p = body.getAttribute('position'), uv = body.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const h = (p.getY(i) + .151) / (EWER.lip + .151);
    uv.setXY(i, 4 + uv.getX(i), uv.getY(i) > .83 ? 2 - h : h);
  }
  batch.add(body, null, clay);
  body.dispose();
  const path = [[-.043,.13],[-.092,.142],[-.136,.135],[-.165,.101],
    [-.165,.055],[-.165,-.005],[-.153,-.06],[-.131,-.08],[-.092,-.081]];
  const handle = tubeGeo(path.map(([x,y]) => new THREE.Vector3(x,y,0)), t => .015 + .006 * (2*t-1)**4, 7);
  batch.add(handle, null, { ...clay, color: 0x583a2a });
  handle.dispose();
}

const cup = new THREE.Vector3(), wrist = new THREE.Vector3(), axis = new THREE.Vector3();
const forward = new THREE.Vector3(0, 0, -1);

/** Lift, roll over the open cup, and withdraw before lowering. The jug
 * stays on the hand bone, so an unreachable cup will still miss. */
export function pourWater(anim: HumanoidAnimator, phase: number) {
  if (!G.terrain) return;
  const h = G.terrain.heightAt(FENN_STALL.x, FENN_STALL.z);
  cup.set(FENN_CUP.x, h + FENN_CUP.surface + .152, FENN_CUP.z);
  anim.body.group.worldToLocal(cup);
  if (Math.abs(cup.x) > .47 || Math.abs(cup.z) > .59) return;
  const raise = smoothstep(.024,.287,phase) * (1-smoothstep(.71,.958,phase));
  const roll = smoothstep(.19,.433,phase) * (1-smoothstep(.609,.821,phase));
  const theta = .056 + 1.92 * roll;
  const s = Math.sin(theta), c = Math.cos(theta);
  const x = lerp(.321, cup.x + .043 + EWER.lip*s, roll);
  const y = lerp(1.232, cup.y + .188 - EWER.lip*c, roll) + .138*raise*(1-roll);
  const z = lerp(-.294, cup.z, roll);
  wrist.set(x + EWER.lateral*c - EWER.drop*s, y + EWER.lateral*s + EWER.drop*c, z + EWER.forward);
  anim.reachHand(1, wrist, axis.set(s, -c, 0), forward, .81);
}
