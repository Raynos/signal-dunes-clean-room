import * as THREE from 'three';
import { expect, it } from 'vitest';
import { HumanVisual, makeHumanKind, makeNpc } from '../src/render/humans';
import type { WalkerAppearance } from '../src/core/contracts';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { Dialogue } from '../src/quests/dialogue';
import { QuestSystem } from '../src/quests/questSystem';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { NPC_SCRIPTS } from '../src/quests/content/npcDialogue';

const jarRunner: WalkerAppearance = { color: 0xaa793b, trim: 0x864639, head: 'turban', garment: 'sash', gear: 'jug' };
const wayfinder: WalkerAppearance = { color: 0xc9956e, trim: 0x5f6467, head: 'hood', garment: 'jacket', gear: 'slate' };
const set = (human: HumanVisual, pose: Partial<HumanVisual['pose']>) => {
  Object.assign(human.pose, pose);
  for (let i = 0; i < 30; i++) human.update(1 / 60);
};

it('uses the live worker look and leaves an unprofiled caravan guard’s original model and spear available', () => {
  const worker = makeHumanKind('villager', 3458, jarRunner) as HumanVisual;
  const guard = makeHumanKind('guard', 4856) as HumanVisual;
  try {
    expect(worker.body.outfit).toMatchObject({ seed: 3458, head: 'turban', mantle: false });
    expect(worker.body.outfit.colors.tunic).not.toBe(guard.body.outfit.colors.tunic);
    expect(worker.root.getObjectByName('Walker kit · jug')).toBeDefined();
    expect(guard.root.getObjectByName('Walker kit · jug')).toBeUndefined();
    expect(guard.body.bones.handR.children.some(o => o instanceof THREE.Mesh)).toBe(true);
    expect(guard.body.outfit.head).toBe('helm');
  } finally {
    worker.dispose(); guard.dispose();
  }
});

it('extends the hand during a map signal and transfers a jug continuously into a moving hand', () => {
  const guide = makeHumanKind('pilgrim', 1120, wayfinder) as HumanVisual;
  const worker = makeHumanKind('villager', 3458, jarRunner) as HumanVisual;
  const wrist = new THREE.Vector3(), previous = new THREE.Vector3();
  try {
    set(guide, { action: 'idle' });
    guide.point('hand_r', previous);
    set(guide, { action: 'talk', gesture: 'point_trail', taskTime: .9 });
    guide.point('hand_r', wrist);
    expect(wrist.z).toBeLessThan(previous.z - .23);
    expect(wrist.y).toBeGreaterThan(previous.y + .23);

    const jar = worker.root.getObjectByName('Walker kit · jug')!;
    set(worker, { action: 'idle' });
    expect(jar.parent).toBe(worker.body.bones.spine);
    jar.getWorldPosition(previous);
    Object.assign(worker.pose, { action: 'work', gesture: 'fill_jug', taskTime: .3, progress: .28 });
    worker.update(1 / 60);
    expect(jar.parent).toBe(worker.body.bones.handR);
    expect(jar.getWorldPosition(new THREE.Vector3()).distanceTo(previous)).toBeLessThan(.05);
    set(worker, { action: 'idle', gesture: 'carry_jug', speed: 1.9, taskTime: .5 });
    expect(jar.position.distanceTo(new THREE.Vector3(0, -.09, -.04))).toBeLessThan(.00001);
    set(worker, { action: 'idle', gesture: '', speed: 1.9, taskTime: 1 });
    expect(jar.parent).toBe(worker.body.bones.spine);
  } finally {
    guide.dispose(); worker.dispose();
  }
});

it('fits the named heads, takes up work tools, and sets them aside to speak', () => {
  const guard = makeNpc('rahe') as HumanVisual;
  const smith = makeNpc('brask') as HumanVisual;
  try {
    expect(guard.body.outfit.resident?.headwear).toBe('watch-cap');
    expect(smith.body.outfit.resident?.headwear).toBe('forge-band');
    expect(guard.body.outfit.resident?.face.jaw).not.toBe(smith.body.outfit.resident?.face.jaw);
    const tally = guard.root.getObjectByName('Walker kit · slate')!;
    const hammer = smith.root.getObjectByName('Walker kit · hammer')!;
    expect(tally.parent).toBe(guard.body.bones.spine);
    expect(hammer.parent).toBe(smith.body.bones.spine);
    set(guard, { action: 'work', task: 'check_names', taskTime: 1.7 });
    set(smith, { action: 'work', task: 'tend_forge', taskTime: .45 });
    expect(tally.parent).toBe(guard.body.bones.handL);
    expect(hammer.parent).toBe(smith.body.bones.handR);
    set(guard, { action: 'talk', taskTime: .7 });
    set(smith, { action: 'talk', taskTime: .7 });
    expect(tally.parent).toBe(guard.body.bones.spine);
    expect(hammer.parent).toBe(smith.body.bones.spine);
  } finally {
    guard.dispose(); smith.dispose();
  }
});


it('carries Kesh’s authored caution and actual Voice-Key into the speaking pose', () => {
  const previous = { events:G.events, quests:G.quests, dialog:G.dialog };
  G.events = new Events();
  const quest = 'main_07_hollow_banner';
  const quests = G.quests = new QuestSystem(MAIN_QUEST.filter(q => q.id === quest));
  const dialog = G.dialog = new Dialogue(NPC_SCRIPTS);
  const human = makeNpc('kesh') as HumanVisual;
  try {
    quests.deserialize({ v:2, quests:[{ id:quest, status:'active', stepId:'kesh', prog:[0] }] });
    expect(dialog.start('kesh')).toBe(true);
    expect(dialog.current).toMatchObject({ speaker:'Kesh', gesture:'check_hands' });
    // The gesture must read above the breastplate at both ends of the breathing
    // and weight-shift cycles. A single random idle offset hid the lowest dip.
    const wrist = new THREE.Vector3();
    let lowest = Infinity, highest = -Infinity;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 12; i++) {
      human.anim.idleSeed = j * Math.PI / 4;
      human.anim.time = i * .8;
      set(human, { action:'talk', gesture:dialog.current?.gesture, taskTime:.71 });
      human.point('hand_r',wrist);
      lowest = Math.min(lowest,wrist.y);
      highest = Math.max(highest,wrist.y);
    }
    expect(lowest).toBeGreaterThan(1.30);
    expect(highest).toBeLessThan(1.45);
    const key = human.root.getObjectByName('Voice-Key · high')!;
    expect(key.visible).toBe(false);
    for (let i = 0; i < 4; i++) dialog.advance();
    expect(dialog.current).toMatchObject({ speaker:'Kesh', gesture:'give_voice_key' });
    set(human,{ action:'talk', gesture:dialog.current?.gesture, taskTime:.91 });
    expect(key.visible).toBe(true);
    expect(key.parent).toBe(human.body.bones.handR);
    dialog.close();
    set(human,{ action:'idle', gesture:'' });
    expect(key.visible).toBe(false);
  } finally {
    human.dispose();
    quests.dispose();
    Object.assign(G, previous);
  }
});

const storyProps = [
  { npc:'onnoway', item:'Voice-Key · erg', gesture:'give_voice_key', action:'talk' },
  { npc:'ysolde', item:'Voice-Key · marrow', gesture:'give_voice_key', action:'talk' },
  { npc:'jun', item:'Voice-Key · glass', gesture:'give_voice_key', action:'talk' },
  { npc:'kesh', item:'Voice-Key · high', gesture:'give_voice_key', action:'talk' },
  { npc:'pilgrim', item:'The Pilgrim’s bell', gesture:'offer_bell', action:'talk' },
  { npc:'rahe', item:'Rahe’s split-reed stylus', gesture:'scratch_name', action:'work' },
] as const;

it.each(storyProps)('binds the authored palm transform for $item', ({ npc, item, gesture, action }) => {
  const human = makeNpc(npc) as HumanVisual;
  const prop = human.root.getObjectByName(item)!;
  const palm = human.body.bones.handR;
  const authored = new THREE.Matrix4();
  if (npc === 'rahe') {
    authored.makeRotationFromEuler(new THREE.Euler(.62,-.17,.30)).setPosition(.008,-.078,-.061);
  } else {
    const pitch = npc === 'pilgrim' ? .35 : -.48;
    authored.makeRotationFromEuler(new THREE.Euler(pitch,.27,-.16)).setPosition(.015,-.07,-.04);
  }
  try {
    expect(prop.visible).toBe(false);
    expect(prop.parent).toBe(palm);
    human.root.position.set(5,1.2,-9.8);
    for (const [yaw, taskTime] of [[.81,.62],[1.34,1.05]]) {
      human.root.rotation.y = yaw;
      set(human, { action, gesture, taskTime });
      expect(prop.visible).toBe(true);
      human.root.updateMatrixWorld(true);
      const expected = palm.matrixWorld.clone().multiply(authored);
      for (const [i, value] of prop.matrixWorld.elements.entries())
        expect(value, `world matrix at ${i}`).toBeCloseTo(expected.elements[i], 7);
    }
    set(human, { action:'idle', gesture:'' });
    expect(prop.visible).toBe(false);
  } finally {
    human.dispose();
  }
});

it('keeps the Pilgrim seated while listening and the Kite-Mother’s reel in the working hand', () => {
  const pilgrim = makeNpc('pilgrim') as HumanVisual;
  const ysolde = makeNpc('ysolde') as HumanVisual;
  try {
    const head = new THREE.Vector3();
    set(pilgrim,{ action:'sit', gesture:'cup_ear', taskTime:1.6 });
    pilgrim.point('head',head);
    const seated = head.y;
    set(pilgrim,{ action:'talk', gesture:'listen_to_courier', taskTime:.93 });
    pilgrim.point('head',head);
    expect(head.y).toBeCloseTo(seated, 1);
    expect(Math.abs(pilgrim.body.bones.jaw.rotation.x)).toBeLessThan(.015);

    const reel = ysolde.root.getObjectByName('Walker kit · reel')!;
    set(ysolde,{ action:'work', gesture:'mend_kite_tether', taskTime:1.3 });
    expect(reel.parent).toBe(ysolde.body.bones.handL);
    expect(Math.abs(ysolde.body.bones.jaw.rotation.x)).toBeLessThan(.015);
    set(ysolde,{ action:'talk', gesture:'recall_singer', taskTime:1.15 });
    expect(reel.parent).toBe(ysolde.body.bones.spine);
  } finally {
    pilgrim.dispose();
    ysolde.dispose();
  }
});
