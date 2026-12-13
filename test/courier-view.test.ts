import { Bone, Euler, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { B, buildHumanoid, heroOutfit, humanoidGeometry } from '../src/entities/humanoidBody';
import { CourierEye, courierSleeves } from '../src/render/courierView';
import { CourierCuff } from '../src/render/courierCuff';
import { BOW_POSE, BOW_STRING } from '../src/render/viewmodel';

describe('the courier at the eye', () => {
  test('every garb keeps its exact sleeve, skin, finish and finger influences', () => {
    const hero = buildHumanoid(heroOutfit(1), { hero: true, unique: true });
    const eye = new CourierEye(hero);
    const handJoints = [B.handL, B.thumbL, B.knuckleL, B.middleL, B.tipL,
      B.handR, B.thumbR, B.knuckleR, B.middleR, B.tipR];
    const sourceHierarchy = hero.bones;
    const eyeMesh = eye.body.mesh;
    for (const tier of [1, 2, 3, 4, 5]) {
      const source = humanoidGeometry(heroOutfit(tier), true);
      hero.mesh.geometry = source;
      eye.pose(new Matrix4(), BOW_STRING.y, 0);
      const sleeves = eyeMesh.geometry;
      expect(sleeves).toBe(courierSleeves(source));
      expect(sleeves.getIndex()!.count).toBeLessThan(source.getIndex()!.count / 3);
      for (const [name, value] of Object.entries(source.attributes)) expect(sleeves.getAttribute(name)).toBe(value);
      const skin = sleeves.getAttribute('skinIndex');
      const used = new Set<number>();
      for (const i of sleeves.getIndex()!.array) used.add(skin.getX(i));
      for (const joint of handJoints) expect(used.has(joint)).toBe(true);
      for (const joint of [B.head, B.jaw, B.footL, B.footR]) expect(used.has(joint)).toBe(false);
    }
    expect(eyeMesh.castShadow).toBe(false);
    expect(eye.body.bones.handR).not.toBe(sourceHierarchy.handR);
    expect(eye.body.material.customProgramCacheKey()).toBe(hero.material.customProgramCacheKey());
    hero.dispose();
    eye.body.dispose();
    eye.body.material.dispose();
  });

  test('posture keeps the same palm contact while the wrists draw, and takes all live finger poses', () => {
    const hero = buildHumanoid(heroOutfit(1), { hero: true, unique: true });
    const eye = new CourierEye(hero);
    const hold = new Matrix4();
    const q = new Quaternion();
    const v = new Vector3();
    const p = new Vector3();
    const scale = new Vector3(1, 1, 1);
    const nocking = (y: number) => { p.fromArray(BOW_POSE.r.c); p.y += y; return p.applyMatrix4(hold); };
    let contactError = 0;
    for (const e of [0, 0.5, 1]) {
      for (const charge of [0, 0.4, 1]) {
        v.set(0.075 - 0.045 * e, -0.2 + 0.06 * e, -0.5 + 0.03 * (e + charge));
        q.setFromEuler(new Euler(-Math.PI / 2, 0.16 * (1 - 0.5 * e), -0.52 * (1 - 0.5 * e), 'ZYX'));
        hold.compose(v, q, scale);
        const nock = BOW_STRING.y - 0.006 - 0.2 * charge;
        hero.bones.knuckleR.rotation.z = -0.11 - 0.45 * charge;
        hero.bones.thumbL.rotation.x = -0.35 - 0.42 * charge;
        eye.pose(hold, nock, 0);
        eye.body.group.updateMatrixWorld(true);
        const bones = eye.body.bones;
        const leftError = bones.handL.localToWorld(v.set(0.014, -0.075, -0.02)).distanceTo(p.fromArray(BOW_POSE.l.c).applyMatrix4(hold));
        const rightError = bones.handR.localToWorld(v.set(-0.014, -0.075, -0.02)).distanceTo(nocking(nock));
        contactError = Math.max(contactError, leftError, rightError);
        expect(bones.knuckleR.quaternion.angleTo(hero.bones.knuckleR.quaternion)).toBeLessThan(1e-6);
        expect(bones.thumbL.quaternion.angleTo(hero.bones.thumbL.quaternion)).toBeLessThan(1e-6);
      }
    }
    expect(contactError).toBeLessThan(0.009);
    eye.pose(hold, BOW_STRING.y, 1);
    // The right hand travels back/down through its recovery, the left keeps the hold.
    const bones = eye.body.bones;
    eye.body.group.updateMatrixWorld(true);
    expect(bones.handR.localToWorld(v.set(-0.014, -0.075, -0.02)).distanceTo(nocking(BOW_STRING.y))).toBeGreaterThan(0.065);
    hero.dispose();
    eye.body.dispose();
    eye.body.material.dispose();
  });

  test.each([30, 60, 120])('the cuff has a short secondary swing and settles at %i Hz', hz => {
    const wrist = new Bone();
    const material = new MeshStandardMaterial();
    const tally = new CourierCuff(wrist, material);
    const travel = new Vector3();
    const facingOut = new Vector3(-0.87, 0, -0.49).normalize();
    const resting = new Quaternion();
    const stopped = new Quaternion();
    const settled = new Quaternion();
    tally.update(1 / hz);
    resting.copy(tally.mesh.quaternion);
    let leastClearance = 1;
    for (let i = 1; i <= hz * 2; i++) {
      const t = i / hz;
      wrist.position.x = 2.4 * Math.min(0.5, t);
      tally.update(1 / hz);
      if (i === 0.5 * hz) stopped.copy(tally.mesh.quaternion);
      if (i === Math.ceil(0.63 * hz)) settled.copy(tally.mesh.quaternion);
      travel.set(0, -1, 0).applyQuaternion(tally.mesh.quaternion);
      leastClearance = Math.min(leastClearance, travel.dot(facingOut));
    }
    expect(stopped.angleTo(settled)).toBeGreaterThan(0.14);
    expect(stopped.angleTo(settled)).toBeLessThan(0.26);
    expect(resting.angleTo(tally.mesh.quaternion)).toBeLessThan(0.01);
    expect(leastClearance).toBeGreaterThan(0.12);
    wrist.position.z += 100;
    tally.update(1 / hz);
    expect(resting.angleTo(tally.mesh.quaternion)).toBeLessThan(1e-6);
    const eye = new CourierCuff(new Bone(), material);
    expect(eye.mesh.geometry).toBe(tally.mesh.geometry);
    expect(tally.mesh.geometry.getIndex()!.count / 3).toBeLessThan(750);
    material.dispose();
  });
});
