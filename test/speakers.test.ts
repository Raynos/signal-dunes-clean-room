import { Vector3, type Bone } from 'three';
import { expect, it } from 'vitest';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { angleDelta } from '../src/core/math';
import { Dialogue } from '../src/quests/dialogue';
import { NPC_SCRIPTS } from '../src/quests/content/npcDialogue';
import { Story } from '../src/quests/story';
import { makeNpc, type HumanVisual } from '../src/render/humans';
import { Interactables } from '../src/worldlogic/interact';
import { Npcs } from '../src/worldlogic/npcs';
import { BRASK_ANVIL, BRASK_STANCE, FENN_ATTENTION } from '../src/world/townTrades';

const jobs: Record<string, [string, string]> = {
  imra: ['mend_trace', 'side_lost_string'], rahe: ['check_names', 'found_sealed_letter'],
  brask: ['tend_forge', 'side_proving'], hask: ['brush_camel', 'side_dry_run'],
  nettle: ['braid_lash', 'side_gut_and_glass'], fenn: ['pour_cups', 'side_water_run'],
  onnoway: ['copy_wall', 'side_rubbings'], ysolde: ['', 'side_kite_eggs'],
  jun: ['sort_salt', 'side_cutters'], kesh: ['', 'side_hole_in_flag'], pilgrim: ['', 'side_vigil'],
};

function facing(b: Bone) {
  b.updateWorldMatrix(true, false);
  const v = new Vector3(0, 0, -1).transformDirection(b.matrixWorld);
  return Math.atan2(-v.x, -v.z);
}

it.each([30, 60, 120])('the whole cast turns from work and picks up the same stroke at %i Hz', hz => {
  G.events = new Events();
  G.story = new Story();
  G.story.set('imra_at_lastwater');
  G.dialog = new Dialogue(NPC_SCRIPTS);
  G.motor = { pos: new Vector3() } as typeof G.motor;
  G.visuals = { npc: makeNpc } as typeof G.visuals;
  G.terrain = { heightAt: () => 0 } as unknown as typeof G.terrain;
  const npcs = new Npcs(new Interactables());
  const dt = 1 / hz;
  const worst = { head: 0, chest: 0, root: 0, speed: 0 };
  try {
    expect(npcs.actors.size).toBe(Object.keys(jobs).length);
    for (const [id, actor] of npcs.actors) {
      const [task, quest] = jobs[id];
      actor.task = task;
      if (id === 'brask') {
        actor.placeAt(BRASK_STANCE.x, BRASK_STANCE.z, 0);
        actor.workTarget = BRASK_ANVIL;
      }
      if (id === 'fenn') actor.workTarget = FENN_ATTENTION;
      if (id === 'nettle') actor.workTarget = { x: -22.6, z: .2 };
      const body = actor.body as HumanVisual;
      // Reproducible blink and breathing phases across different speakers and frame rates.
      body.anim.time = (id.length * hz / 13) % 10;
      body.anim.idleSeed = (id.charCodeAt(0) * hz / 17) % (2 * Math.PI);
      const { head, chest, irisL } = body.body.bones;
      const pose = body.pose;
      const pos = actor.pos.clone();
      const advance = (n: number) => { for (let i = 0; i < n; i++) actor.update(dt); };
      G.motor.pos.copy(pos).addScalar(10);
      advance(2 * hz);
      for (const offset of [Math.PI, -2.3]) {
        const yaw = actor.yaw;
        const goal = yaw + offset;
        const phase = pose.taskTime!;
        const stroke = pose.gesture;
        G.motor.pos.set(pos.x - Math.sin(goal) * 1.75, pos.y, pos.z - Math.cos(goal) * 1.75);
        expect(npcs.talk(id), id).toBe(true);
        expect(actor.yaw, id).toBe(yaw);
        expect(pose.action, id).toBe('talk');
        expect(Math.abs(pose.aimYaw), id).toBeGreaterThan(.6);
        const stillEye = irisL.position.x;
        let eyeTravel = 0;
        for (let i = 0; i < hz / 2; i++) {
          const before = actor.yaw;
          actor.update(dt);
          eyeTravel = Math.max(eyeTravel, Math.abs(stillEye - irisL.position.x));
          worst.speed = Math.max(worst.speed, Math.abs(angleDelta(before, actor.yaw)) * hz);
        }
        expect(eyeTravel, id + ' gaze').toBeGreaterThan(.00002);
        const angles = { head: facing(head), chest: facing(chest), root: actor.yaw };
        for (const part of ['head', 'chest', 'root'] as const) {
          const error = Math.abs(angleDelta(angles[part], goal));
          worst[part] = Math.max(worst[part], error);
          expect.soft(error, id + ' ' + part).toBeLessThan(part === 'root' ? .055 : .30);
        }
        if (offset < 0) G.events.emit('story:cue', { id: 'npc_handin', arg: id + ':' + quest });
        G.dialog.close();
        if (offset < 0) {
          advance(hz);
          expect(pose.gesture).toBe('receive_' + quest);
          expect(pose.action).toBe('talk');
          expect(pose.progress).toBeCloseTo(.5);
          advance(hz);
        }
        advance(hz / 2);
        expect(pose.gesture, id).toBe(stroke);
        expect(pose.taskTime, id).toBeGreaterThanOrEqual(phase);
        expect(pose.taskTime, id).toBeLessThanOrEqual(phase + .5 + dt * 2);
        expect(actor.pos.distanceTo(pos)).toBe(0);
        expect(Math.abs(angleDelta(actor.yaw, yaw)), id).toBeLessThan(.12);
        advance(hz);
      }
    }
    expect(worst.speed).toBeLessThanOrEqual(9.8001);
    if (process.env.TRACE_TURN) console.log(hz, worst);
  } finally {
    for (const actor of npcs.actors.values()) actor.dispose();
  }
});
