import { beforeAll, expect, test } from 'vitest';
import { G } from '../src/core/g';
import { Camels } from '../src/mounts/camels';
import { Routes, type RoutePin } from '../src/worldlogic/routes';
import { RAZOR_RIDE_STOP, RAZOR_WAYMARKS } from '../src/world/razorTrail';
import { POI } from '../src/world/zone';
import { Duel } from './duel';
import { buildWorld } from './world';

const crest = { ...POI.razor_crest, name: 'Climb to the Razor’s Edge' };
const camp = { x: -119, z: 28, name: 'Bone Road Camp', near: 2.6 };
const ground = (x: number, z: number) => ({ x, y: G.terrain.heightAt(x,z), z });
const distance = (a: {x:number,z:number}, b: {x:number,z:number}) => Math.hypot(a.x-b.x,a.z-b.z);

beforeAll(buildWorld, 120_000);

test('the line from the Bone Road to the dismount has room on both sides and a shallow return', () => {
  const routes = new Routes();
  for (let i = 1; i < RAZOR_WAYMARKS.length; i++) {
    const a = RAZOR_WAYMARKS[i-1], b = RAZOR_WAYMARKS[i];
    const run = distance(a,b), dx = (b.x-a.x)/run, dz = (b.z-a.z)/run;
    const offsets = i === 1 ? [0] : [-1.15, 0, 1.15]; // The gate rock narrows the paved mouth.
    for (const offset of offsets) {
      const start = ground(a.x+dz*offset,a.z-dx*offset);
      const end = ground(b.x+dz*offset,b.z-dx*offset);
      expect(routes.rideLine(start,end), `${i} ${offset} outbound`).toBe(true);
      expect(routes.rideLine(end,start), `${i} ${offset} return`).toBe(true);
      for (let t = 0; t <= run; t += .55) {
        expect(G.terrain.slopeAt(start.x+dx*t,start.z+dz*t)).toBeLessThan(.47);
      }
    }
  }
});

function course(x: number,z: number,yaw: number,hz: number, bodySpeed = 0) {
  const previous = {...G};
  G.story = G.singer = G.interact = G.happenings = G.dungeon = G.paused = null;
  const cliff = z > 80;
  const firstZ = cliff ? 74 : z;
  const d = new Duel(x+1,firstZ,3,[],hz);
  G.cam.punch = () => {};
  const camels = G.camels = new Camels();
  const camel = camels.owned!;
  const routes = new Routes();
  camel.placeAt(x,firstZ,yaw);
  camel.stay(false);
  d.beforeActors = dt => camels.update(dt);
  d.tap('interact');
  d.frame();
  d.until(() => camels.phase==='riding',1.5);
  if (cliff) {
    camel.placeAt(x,z,yaw);
    camels.writeRider(camel);
  }
  camel.speed=bodySpeed;
  return {
    d,camels,camel,routes,
    drive(pin: RoutePin, done: () => boolean, seconds: number, canter = false) {
      const marks = new Set<string>();
      const end = G.time.now + seconds;
      while (!done() && G.time.now < end) {
        const path = routes.routeTo(pin)!;
        const next = path.next;
        marks.add(next.name);
        const near = distance(camel.pos,next);
        d.aim.set(next.x,d.motor.pos.y+1.55,next.z);
        d.walk(0,near > 7 ? 1 : .46);
        d.hold('dash',canter && near>19);
        d.frame();
      }
      d.walk(0,0);
      d.hold('dash',false);
      expect(done(), JSON.stringify({x:camel.pos.x,z:camel.pos.z,speed:camel.speed,marks:[...marks]})).toBe(true);
      return marks;
    },
    close() {
      camels.dispose();
      d.close();
      Object.assign(G,previous);
    },
  };
}

test.each([30,60])('Patience takes the western road to the Razor and hands control back on dismount at %i Hz', hz => {
  const ride = course(21,3,-2.2,hz);
  const { d, camels, camel, routes } = ride;
  try {
    const result = ride.drive(crest,() => routes.routeTo(crest)?.next.name.startsWith('Dismount') ?? false,48,true);
    expect(result).toContain('Turn at the Bone Road pennant');
    expect(result).toContain('Curve around the dune’s nose');
    expect(distance(camel.pos,RAZOR_RIDE_STOP)).toBeLessThan(3.25);
    d.until(() => Math.abs(camel.speed)<.15,1.5);
    d.tap('interact');
    d.frame();
    d.until(() => d.motor.state==='ground' && d.motor.grounded,1.3);
    expect(camels.riding).toBe(false);
    const stepOff = d.motor.pos.clone();
    const next = routes.routeTo(crest)!.next;
    d.aim.set(next.x,stepOff.y+1.55,next.z);
    d.walk(0,1);
    d.frame(Math.ceil(.3*hz));
    expect(d.motor.pos.distanceTo(stepOff)).toBeGreaterThan(.5);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
  } finally { ride.close(); }
});

test.each([30,60])('the mounted slip face offers a downhill exit in either direction at %i Hz', hz => {
  for (const [x,z,pin] of [[-168.59,81.64,crest],[-169,83,crest],[-165,83,crest],[-161,83,camp],[-178,85,camp]] as const) {
    const ride = course(x,z,Math.PI,hz,-.3);
    const { routes, camel, d } = ride;
    try {
      const initial = routes.routeTo(pin)!;
      expect(initial.blocked).toBe(false);
      expect(initial.next.name).toBe('Turn downhill to the low sand');
      expect(initial.next.z).toBeLessThan(z-5);
      const reached = pin === crest
        ? () => routes.routeTo(crest)?.next.name.startsWith('Dismount') ?? false
        : () => distance(camel.pos,camp)<7;
      ride.drive(pin,reached,27,true);
      expect(d.rpg.hp).toBe(d.rpg.maxHp);
    } finally { ride.close(); }
  }
});
