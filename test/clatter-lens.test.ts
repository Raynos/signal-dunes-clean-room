// This fixture changes the setup only. During the duel the actual rig supplies the view and
// the reticle, including the 180-degree reversal as the cut goes beneath the player.
import { beforeAll, expect, test } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { G } from '../src/core/g';
import { CameraRig } from '../src/entities/cameraRig';
import { QUERY_WORLD } from '../src/core/physics';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120_000);
test.each([[.46,30],[1.6,60],[2.1,120]])('jump Clatter in the live bowl at aspect %f, %i Hz', (aspect,hz)=>{
  const d = new Duel(-222,136,5,undefined,hz);
  try {
    G.camera = new PerspectiveCamera(55,aspect,.12,6000);
    G.ui = {settings:{shake:1}};
    G.paused = false;
    G.input.consumeLook = ()=>({yaw:0,pitch:0});
    const rig = new CameraRig();
    G.cam = rig;
    rig.snap(0,-.18);
    const c = d.spawn({id:'old_clatter',x:-222,z:128,yaw:Math.PI});
    d.combat.lockOn(c);
    let step = 0, longest = 0, lost = 0, slipped = 0, off = 0, hits = 0, past = false;
    const lens = new G.RAPIER.Ball(.15);
    const p = new Vector3();
    let charge = false, triggered = false;
    for (let i=0;i<hz*5;i++) {
      const dt = d.dt;
      G.time.now+=dt; G.time.real+=dt; G.time.frame++;
      if (c.atk?.id==='shell_cut' && c.atkPh===2) {
        charge = true;
        if (!triggered) { d.hold('jump',true); triggered = true; }
      } else if (charge) d.hold('jump',false);
      d.rpg.update(dt);
      d.combat.update(dt);
      d.motor.update(dt,rig.yaw);
      G.physics.step();
      d.spawner.update(dt);
      G.actors.update(dt);
      G.projectiles.update(dt);
      rig.update(dt);
      d.up.clear(); d.down.clear();
      if (d.motor.state==='slide') slipped++;
      if (c.pos.z>d.motor.pos.z+2) past = true;
      if (G.physics.intersectionWithShape(G.camera.position,G.camera.quaternion,lens,undefined,QUERY_WORLD)) hits++;
      c.aimPoint(p).project(G.camera);
      if (p.z>1 || Math.abs(p.x)>1 || Math.abs(p.y)>1) {step++;lost++;} else step=0;
      longest=Math.max(step,longest);
      p.copy(d.motor.pos); p.y+=1.1; p.project(G.camera);
      if (p.z>1 || Math.abs(p.x)>1 || Math.abs(p.y)>1) off++;
    }
    if (process.env.LENS_TRACE) console.log({aspect,hz,past,longest,lost,off,hits,slipped,hit:d.received});
    expect(past).toBe(true);
    expect(off).toBe(0);
    expect(hits).toBe(0);
    expect(longest/hz).toBeLessThan(.12);
    expect(d.combat.lockTarget===c).toBe(true);
  } finally {d.close();}
});
