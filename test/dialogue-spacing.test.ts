import { beforeEach, describe, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { Events } from '../src/core/events';
import { G } from '../src/core/g';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { HERO, isOpenGround } from '../src/core/openGround';
import { PlayerMotor } from '../src/entities/playerMotor';

const speaker = new Vector3(0,0,0);
let motor: PlayerMotor;
let dialog: { isOpen: boolean };

beforeEach(async () => {
  await initPhysics();
  addStaticBox(0,-1,0,12,1,12);
  G.terrain = { heightAt:() => 0, normalAt:(_x: number, _z: number, out: Vector3) => out.set(0,1,0), surfaceAt:() => 'rock' } as any;
  G.events = new Events();
  G.time = { now:0,real:0,frame:0,dt:0,rawDt:0,scale:1 };
  G.input = { move:{x:0,y:0},pressed:()=>false,held:()=>false,holdTime:()=>0 } as any;
  dialog = { isOpen:true };
  G.dialog = dialog as any;
  motor = new PlayerMotor();
  G.motor = motor;
  G.physics.step();
  motor.teleport(0,.02,.27,0);
  run(12);
});

function run(frames: number, hz=60) {
  let open = true;
  for(let i=0;i<frames;i++) {
    motor.update(1 / hz, 0);
    G.physics.step();
    open &&= isOpenGround(motor.pos.x,motor.pos.y,motor.pos.z);
  }
  expect(open).toBe(true);
  expect(motor.rescues).toBe(0);
  expect(motor.grounded).toBe(true);
}

describe('room for a conversation when the models touch', () => {
  test.each([30,60,120])('walks on the existing collider at %i Hz and stops at ordinary distance', hz => {
    const original = speaker.clone();
    expect(motor.makeConversationSpace(speaker)).toBe(true);
    run(hz + 12, hz);
    expect(motor.pos.z).toBeCloseTo(.93,1);
    expect(motor.body.translation().z).toBeCloseTo(motor.pos.z,5);
    expect(motor.body.translation().y - motor.pos.y).toBeCloseTo(HERO.feet,1);
    expect(motor.speed).toBeLessThan(.01);
    expect(speaker.equals(original)).toBe(true);
    expect(motor.makeConversationSpace(speaker)).toBe(false);
  });

  test('takes an open side when the wall blocks a step straight back', () => {
    addStaticBox(0,1,.89,4,1,.10);
    G.physics.step();
    expect(motor.makeConversationSpace(speaker)).toBe(true);
    run(72);
    expect(Math.abs(motor.pos.x)).toBeGreaterThan(.76);
    expect(motor.pos.z).toBeLessThan(.38);
    expect(motor.pos.distanceTo(speaker)).toBeGreaterThan(.89);
  });

  test('stays open and still when all the directions away are occupied', () => {
    addStaticBox(0,1,.89,4,1,.10);
    addStaticBox(-.58,1,0,.10,1,3);
    addStaticBox(.58,1,0,.10,1,3);
    G.physics.step();
    const original = motor.pos.clone();
    expect(motor.makeConversationSpace(speaker)).toBe(false);
    run(72);
    expect(motor.pos.distanceTo(original)).toBeLessThan(.015);
  });

  test('closing the dialogue mid-step releases control without residual movement', () => {
    expect(motor.makeConversationSpace(speaker)).toBe(true);
    run(9);
    const atClose = motor.pos.clone();
    expect(atClose.z).toBeGreaterThan(.31);
    dialog.isOpen = false;
    motor.cancelConversationStep();
    run(60);
    expect(motor.pos.distanceTo(atClose)).toBeLessThan(.015);
    G.input.move.y = -1;
    run(16);
    expect(motor.pos.z).toBeGreaterThan(atClose.z + .34);
  });
});
