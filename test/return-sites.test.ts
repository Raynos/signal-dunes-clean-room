import { beforeAll, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { groundNear, spotProblem } from '../src/core/openGround';
import { raycastWorld, stampOfWorld } from '../src/core/physics';
import { SideScenes } from '../src/worldlogic/sideScenes';
import { Interactables } from '../src/worldlogic/interact';
import { Routes } from '../src/worldlogic/routes';
import { buildWorld } from './world';

beforeAll(buildWorld, 120000);

it('leaves open approaches to the rewards with a clear view from the prompt', () => {
  const actions = new Interactables();
  const side = new SideScenes(actions, new Routes());
  G.motor = {pos:new Vector3(),yaw:0} as typeof G.motor;
  G.quests = {isDone: () => true};
  G.rpg = {hasItem: () => true} as typeof G.rpg;
  G.collectibles = {counts: () => ({tablet:{have:12}})};
  for (const entry of ['ysolde_clutch','kesh_hem','ring_vigil_bell','courier_ledger','hull_water','survey_rubbing','onnoway_voice_fragment']) {
    const it = actions.get(entry)!;
    const p = G.motor.pos;
    const target = new Vector3(it.x,it.gy + (entry === 'ysolde_clutch' ? .25 : entry === 'ring_vigil_bell' ? 1.9 : .89),it.z);
    let seen = 0;
    for (let i = 0; i < 24; i++) {
      const yaw = G.motor.yaw = Math.PI * i / 12;
      const d = Math.min(it.radius - .22, 1.9);
      const x = it.x + d * Math.sin(yaw), z = it.z + d * Math.cos(yaw);
      const y = groundNear(x,z,G.terrain.heightAt(x,z));
      if (y == null || spotProblem(x,y,z)) continue;
      p.set(x,y,z);
      if (!actions.alternatives().some(a=>a.id === it.id)) continue;
      const eye = p.clone(); eye.y += 1.58;
      const dir = target.clone().sub(eye).normalize();
      if (!raycastWorld(eye.x,eye.y,eye.z,dir.x,dir.y,dir.z,eye.distanceTo(target) - .17).hit) seen++;
    }
    if (process.env.TRACE_SITES) console.log(entry, it.x, it.gy, it.z, seen, 'of 24');
    expect.soft(seen, entry).toBeGreaterThanOrEqual(20);
  }
  if (process.env.TRACE_SITES) console.log('stamp',stampOfWorld(),side.markers.length);
});
