import * as THREE from 'three';
import { expect, it } from 'vitest';
import { HumanVisual, makeHumanKind, makeNpc } from '../src/render/humans';
import type { WalkerAppearance } from '../src/core/contracts';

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
