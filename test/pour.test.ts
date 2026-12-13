import { expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
import { G } from '../src/core/g';
import { HumanVisual, makeNpc } from '../src/render/humans';
import { FENN_CUP, fennServingPhase } from '../src/world/townTrades';
import { pouringInto } from '../src/world/dressing/fennWater';

it.each([30, 60, 120])('Fenn clears the rim and turns the live jug over the cup at %i Hz', hz => {
  const grade = G.terrain;
  const y = -12.99734;
  G.terrain = { heightAt: () => y } as unknown as typeof grade;
  const a = makeNpc('fenn') as HumanVisual;
  const foot = new Vector3(), lip = new Vector3(), p = new Vector3();
  const cup = new Vector3(FENN_CUP.x, y + FENN_CUP.surface + FENN_CUP.waterline, FENN_CUP.z);
  try {
    const jug = a.root.getObjectByName('Walker kit · jug') as Mesh;
    const pos = jug.geometry.getAttribute('position');
    a.root.position.set(-12, y, 30);
    a.root.rotation.y = .178;
    Object.assign(a.pose, { task: 'pour_cups', action: 'work', gesture: 'pour_cups' });
    let flowing = 0, clearance = Infinity, worstMiss = 0;
    for (let frame = -hz; frame < 2.8 * hz; frame++) {
      const time = 2.8 + frame / hz;
      a.pose.taskTime = time;
      a.update(1 / hz);
      if (frame < 0) continue;
      expect(a.point('tool_base', foot) && a.point('tool_tip', lip)).toBe(true);
      const phase = fennServingPhase(time);
      if (phase > .39 && phase < .65) {
        expect(pouringInto(lip, foot, cup)).toBe(true);
        worstMiss = Math.max(worstMiss, Math.hypot(lip.x - cup.x, lip.z - cup.z));
        flowing++;
      }
      for (let j = 0; j < pos.count; j++) {
        p.fromBufferAttribute(pos, j).applyMatrix4(jug.matrixWorld);
        if ((p.x - cup.x) ** 2 + (p.z - cup.z) ** 2 < .171 ** 2) {
          clearance = Math.min(clearance, p.y - y - FENN_CUP.surface - .152);
        }
      }
    }
    expect(flowing / hz).toBeGreaterThan(.68);
    expect(worstMiss).toBeLessThan(.06);
    expect(clearance).toBeGreaterThan(.027);
    expect(clearance).toBeLessThan(.09);
    a.pose.action = 'talk';
    a.pose.gesture = 'listen_to_courier';
    a.update(1 / hz);
    expect(a.point('tool_tip', lip)).toBe(false);
  } finally { a.dispose(); G.terrain = grade; }
});

it('an upright jug, a missed cup and a submerged mouth stay dry', () => {
  const cup = new Vector3();
  const lip = new Vector3(0, .2, 0), foot = new Vector3(0, .31, 0);
  expect(pouringInto(lip, foot, cup)).toBe(true);
  expect(pouringInto(foot, lip, cup)).toBe(false);
  expect(pouringInto(lip, foot, cup.set(.15, 0, 0))).toBe(false);
  expect(pouringInto(lip, foot, cup.set(0, .22, 0))).toBe(false);
});
