import { Group, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { buildRoadStory } from '../src/world/dressing/roadStory';
import { SideScenes } from '../src/worldlogic/sideScenes';
import { Interactables } from '../src/worldlogic/interact';
import { Routes } from '../src/worldlogic/routes';
import type { Happenings } from '../src/quests/happenings';
import type { WorldScript } from '../src/worldlogic/world';

it('places all eleven local rewards, both toll arms, the flank signal and separate aftermath copies in the rendered world', () => {
  const heightAt = (x: number,z: number) => .012 * x - z * .01;
  G.events = new Events();
  G.terrain = { heightAt } as typeof G.terrain;
  const root = new Group(), at = new Vector3();
  const scenes = new SideScenes(new Interactables(), new Routes());
  const marks = scenes.markers.filter(m => m.model !== 'rubbing_wall');
  expect(marks).toHaveLength(11);
  const site = {x:105, z:-49};
  const jars = [{x:60,z:2,kind:'broken_jar'}, {x:72,z:11,kind:'broken_jar'}];
  const events = {
    roadBlocked: () => true, active: {site}, aftermath:[{markers:jars}],
    intercept: {status:'moving',site,heading:.7},
  } as unknown as Happenings;
  const step = buildRoadStory(root, events, scenes, {glassSeeds:[]} as unknown as WorldScript);
  for (const active of [false, true, false]) {
    for (const mark of marks) mark.active = active;
    step(.3);
    root.updateMatrixWorld(true);
    for (const {model, x, z} of marks) {
      const obj = root.getObjectByName(model)!;
      expect(obj.visible, model).toBe(active);
      expect(obj.getWorldPosition(at).toArray(), model).toEqual([x,heightAt(x,z)+.061,z]);
    }
    const copies = root.children.filter(o=>o.name === 'broken_jar');
    expect(copies).toHaveLength(2);
    for (const [i,{x,z}] of jars.entries()) expect(copies[i].getWorldPosition(at).toArray()).toEqual([x,heightAt(x,z)+.03,z]);
    const flag = root.getObjectByName('caravan’s threatened flank')!;
    expect(flag.getWorldPosition(at).toArray()).toEqual([site.x,heightAt(site.x,site.z)+.06,site.z]);
    const rails = root.getObjectByName('Hollow Banner’s toll rails')!.parent!.children;
    const arms = rails.map(o => o.localToWorld(new Vector3(3.17,0,0)));
    expect(arms).toHaveLength(2);
    expect(arms[0].distanceTo(arms[1])).toBeCloseTo(6.34, 2);
    expect(arms[0].lerp(arms[1], .5).toArray()).toEqual([site.x,heightAt(site.x,site.z),site.z]);
  }
});
