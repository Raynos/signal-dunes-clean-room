// Look-dev: creature line-up. ?dev=beasts
import { G } from '../core/g';
import type { Stage } from '../stage';
import type { CreatureVisual, CreatureAction } from '../core/contracts';
import { PLAYER_START } from '../world/zone';
import { makeJackal, makeStrider } from '../render/creatures/jackalStrider';
import { makeCamel } from '../render/creatures/camel';
import { makeBeast, BEAST_IDS } from '../render/creatures/beasts';
import { makeHumanEnemy } from '../render/humans';

export default function beasts(stage: Stage) {
  const list: { id: string; v: CreatureVisual; x: number; z: number }[] = [];
  const x0 = PLAYER_START.x - 14, z0 = PLAYER_START.z - 10;
  let col = 0;
  const put = (id: string, v: CreatureVisual | null, gap = 4) => {
    if (!v) return;
    const x = x0 + col, z = z0;
    col += gap;
    v.root.position.set(x, stage.terrain.heightAt(x, z), z);
    v.root.rotation.y = 2.4;
    G.scene.add(v.root);
    list.push({ id, v, x, z });
  };
  put('jackal', makeJackal({}), 3);
  put('jackal_pale', makeJackal({ rare: true }), 3);
  put('strider', makeStrider({}), 5);
  put('strider_ironhorn', makeStrider({ rare: true }), 5);
  put('camel', makeCamel({ saddled: true, packs: true }), 5);
  for (const id of BEAST_IDS) put(id, makeBeast(id, {}), 4.5);
  // people: a second row behind the beasts
  let pc = 0;
  for (const id of ['raider', 'raider_duelist', 'marksman', 'marksman_deadeye', 'rider', 'captain_rusk', 'bonepicker', 'bonepicker_elder', 'cantor']) {
    const v = makeHumanEnemy(id);
    if (!v) continue;
    const x = x0 + pc, z = z0 - 9;
    pc += 2.6;
    v.root.position.set(x, stage.terrain.heightAt(x, z), z);
    v.root.rotation.y = 2.4;
    G.scene.add(v.root);
    list.push({ id: 'h_' + id, v, x, z });
  }

  let walk = 0;
  G.dev = {
    list,
    /** Aim the free camera at one creature. */
    show(id: string, dist = 6, ang = 0.6, h = 1.6, fov = 40) {
      const e = list.find((l) => l.id === id);
      if (!e) return 'no ' + id;
      G.lookAt(e.x, e.v.root.position.y, e.z, dist, ang, h, fov, e.v.root.rotation.y);
      return id;
    },
    all(dist = 30, h = 6) {
      const mid = x0 + col / 2;
      G.look(mid, z0 + dist, h, mid, stage.terrain.heightAt(mid, z0) + 1, z0, 50);
    },
    act(action: CreatureAction, t = -1) {
      for (const l of list) {
        l.v.pose.action = action;
        l.v.pose.actionT = Math.max(0, t);
      }
      G.dev.scrub = t;
    },
    scrub: -1,
    pose(p: Record<string, number | boolean>) {
      for (const l of list) Object.assign(l.v.pose, p);
    },
    speed(s: number) {
      walk = s;
      for (const l of list) l.v.pose.speed = s;
    },
  };
  stage.update.push((dt) => {
    for (const l of list) {
      if (G.dev.scrub < 0) l.v.pose.actionT += dt;
      l.v.update(dt);
    }
    void walk;
  });
  G.dev.all();
}
