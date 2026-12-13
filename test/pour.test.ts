import { expect, it } from 'vitest';
import { Group, Mesh, Vector3 } from 'three';
import { G } from '../src/core/g';
import { HumanVisual, makeNpc } from '../src/render/humans';
import { FENN_CUP, fennServingPhase } from '../src/world/townTrades';
import { makeServingStream, pouringInto } from '../src/world/dressing/fennWater';
import { type Area, Batch, S, makePropMaterial } from '../src/world/dressing/kit';
import { earthenware } from '../src/world/dressing/lastwaterCeramics';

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

it.each([true, false])('fits the pool to the inside of the wheel (detail %s)', detail => {
  const batch = new Batch();
  earthenware(batch, 0, 0, 0, { kind: 2, seat: 0, scale: .52, base: 0x965128, yaw: .86, water: true, detail });
  const { geometry } = batch.build(makePropMaterial());
  const p = geometry.getAttribute('position'), uv = geometry.getAttribute('aUv');
  const surf = geometry.getAttribute('aSurf'), n = geometry.getAttribute('normal');
  const line = .52 * .168;
  const wall: Vector3[] = [];
  const edge: Vector3[] = [];
  for (let i = 0; i < p.count; i++) {
    if (surf.getX(i) === S.CERAMIC && uv.getY(i) > 1 && p.getY(i-1) > line && p.getY(i) < line) {
      const f = (line-p.getY(i-1))/(p.getY(i)-p.getY(i-1));
      wall.push(new Vector3().fromBufferAttribute(p, i-1).lerp(new Vector3().fromBufferAttribute(p, i), f));
    }
    if (surf.getX(i) === S.GLASS) {
      expect(p.getY(i)).toBeCloseTo(line, 6);
      expect(n.getY(i)).toBeGreaterThan(.99);
      expect(uv.getX(i)).toBeGreaterThanOrEqual(1023);
      if (Math.hypot(p.getX(i),p.getZ(i)) > .001) edge.push(new Vector3().fromBufferAttribute(p,i));
    }
  }
  expect(edge).toHaveLength(detail ? 13 : 8);
  expect(wall).toHaveLength(edge.length+1);
  for (const [i, v] of edge.entries()) {
    expect(v.length()).toBeGreaterThan(wall[i].length());
    expect(v.distanceTo(wall[i])).toBeLessThan(.0013);
  }
  geometry.dispose();
});

it('disturbs the water only on impact, then lets the rings decay through a conversation', () => {
  const old = G.npcs, parent = new Group(), ripple = new Vector3();
  const pose = { task: 'pour_cups', taskTime: 0, action: 'work' };
  let aim = true;
  const body = { pose, point: (id: string, p: Vector3) => {
    p.set(FENN_CUP.x + (aim ? 0 : .26), 1.22 + (id === 'tool_base' ? .13 : 0), FENN_CUP.z);
    return true;
  }};
  try {
    G.npcs = { get: () => ({ body, path: { moving: false } }) } as unknown as typeof G.npcs;
    const run = makeServingStream({ h: () => 0 } as unknown as Area, parent, ripple);
    const step = (phase: number) => {
      pose.taskTime = 2.8 * (phase - .291);
      run(true, 1/60);
      return parent.children[0].visible;
    };
    expect(step(.393)).toBe(true);
    expect(ripple.z).toBe(0);
    aim = false;
    expect(step(.51)).toBe(false);
    expect(ripple.z).toBe(0);
    aim = true;
    for (let i=0; i<9; i++) expect(step(.52+i*.006)).toBe(true);
    expect(ripple.z).toBe(1);
    pose.action = 'talk';
    expect(step(.61)).toBe(false);
    expect(ripple.z).toBeGreaterThan(.9);
    for (let i=0; i<30; i++) run(true, 1/60);
    expect(ripple.z).toBe(0);
  } finally {
    G.npcs = old;
    const mesh = parent.children[0] as Mesh;
    mesh.geometry.dispose();
    if (!Array.isArray(mesh.material)) mesh.material.dispose();
  }
});
