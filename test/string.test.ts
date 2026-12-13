import { Vector3 } from 'three';
import { beforeAll, beforeEach, expect, test } from 'vitest';
import { buildWorld } from './world';
import { G } from '../src/core/g';
import { hashString } from '../src/core/math';
import { Events } from '../src/core/events';
import { Story } from '../src/quests/story';
import { Camels } from '../src/mounts/camels';
import { isOpenGround } from '../src/core/openGround';

beforeAll(buildWorld,120000);
beforeEach(()=>{
  G.events=new Events();
  G.story=new Story();
});

test('the last rope follows a loan, its return and the rescued camel on reload',()=>{
  const m=new Camels(), p=new Vector3();
  G.story.set('sleeper_defeated');
  G.events.emit('story:cue',{id:'epilogue_borrowed_camel'});
  const loan=m.storyLead!;
  expect(m.canRide(loan)).toBe(false);
  expect(m.getLeadHalter(p)).toBe(true);
  expect(Math.hypot(p.x+11.25,p.z-51.45)).toBeLessThan(1.7);
  for(let i=-3;i<=3;i++)for(let j=-5;j<=5;j++) {
    const x=loan.pos.x+i*.4,z=loan.pos.z+j*.4;
    expect(isOpenGround(x,G.terrain.heightAt(x,z),z)).toBe(true);
  }
  const stray=m.spawn({x:-68,z:121,role:'stray',seed:hashString('lost_camel_oldsalt')});
  stray.playerRiding=true;
  G.story.set('caravans_return');
  G.events.emit('story:cue',{id:'old_salt_reunion'});
  expect(stray.remove).toBeFalsy();
  expect(m.storyLead).toBe(loan);
  stray.playerRiding=false;
  m.update(.51);
  expect(loan.remove&&stray.remove).toBe(true);
  const salt=m.storyLead!;
  expect(salt.displayName).toBe('Old Salt');
  G.events.emit('story:cue',{id:'epilogue_old_salt'});
  expect(m.storyLead).toBe(salt);
  const save=m.saveState();
  expect(save?.x).toBeCloseTo(m.owned!.pos.x,2);
  m.dispose();
  const fresh=new Camels();
  fresh.loadState(save);
  fresh.update(.51);
  expect(fresh.storyLead?.seed).toBe(salt.seed);
  expect(fresh.list.filter(c=>c.seed===salt.seed)).toHaveLength(1);
  fresh.resetState();
  expect(fresh.getLeadHalter(p)).toBe(false);
  fresh.dispose();
});
