import { expect, test } from 'vitest';
import { rawHeight, GRID_CELL } from '../src/world/height';

test('a committed Clatter rake ends on a bank the player can walk back up', () => {
  const h = (x: number,z: number) => rawHeight(-222+x,128+z);
  let max = 0;
  for (let i=-37;i<=37;i++) for (let j=-37;j<=37;j++) {
    const x = i*GRID_CELL, z = j*GRID_CELL;
    if (x*x+z*z > 18*18) continue;
    const slope = Math.hypot(h(x+GRID_CELL,z)-h(x,z),h(x,z+GRID_CELL)-h(x,z))/GRID_CELL;
    max = Math.max(max,Math.atan(slope)*180/Math.PI);
  }
  expect(max).toBeGreaterThan(12); // a deliberate downhill slide is still possible
  expect(max).toBeLessThan(28);
  // There must still be walkable exits along the original dune ridge and up towards the Razor.
  for (const deg of [-12,-8,-4,0,4,8,12,16, 48,52,56,60,64,68,72,76]) {
    const dx = Math.sin(deg*Math.PI/180), dz = Math.cos(deg*Math.PI/180);
    let worst = 0;
    for (let t=18;t<=37;t+=.25) {
      const slope = Math.hypot(h(dx*t+.25,dz*t)-h(dx*t,dz*t),h(dx*t,dz*t+.25)-h(dx*t,dz*t))/.25;
      worst = Math.max(worst,Math.atan(slope)*180/Math.PI);
    }
    expect(worst, 'bearing from south '+deg).toBeLessThan(34.5);
  }
});

test('Greyfin has a walkable approach to the hard tongue and two exits', () => {
  const h = (x:number,z:number) => rawHeight(-64+x,196+z);
  let max = 0;
  const grade = (x:number,z:number) => Math.atan(Math.hypot(h(x+.4,z)-h(x,z),h(x,z+.4)-h(x,z))/.4)*180/Math.PI;
  for (let i=-35;i<=35;i++) for (let j=-35;j<=35;j++) {
    if (i*i+j*j<=35*35) max = Math.max(max,grade(i*.4,j*.4));
  }
  const grades = Array.from({length:24},(_,i)=>{
    const a = i * Math.PI / 12;
    let g = 0;
    for(let r=14;r<26;r+=.4) g=Math.max(g,grade(Math.sin(a)*r,Math.cos(a)*r));
    return g;
  });
  if (process.env.LENS_TRACE) {
    console.log(Array.from({length:9},(_,j)=>Array.from({length:9},(_,i)=>h(i*5-20,j*5-20).toFixed(1).padStart(5)).join(' ')).join('\n'));
    console.log(max,grades.map(Math.round));
  }
  expect(max).toBeLessThan(29);
  // Broad routes to the east and south cross the shoulder without reaching auto-slide.
  for (const sector of [5,6,7,22,23,0]) expect(grades[sector]).toBeLessThan(34.5);
});
