// This fixture changes the setup only. During the duel the actual rig supplies the view and
// the reticle, including the 180-degree reversal as the cut goes beneath the player.
import { beforeAll, expect, test } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { G } from '../src/core/g';
import { CameraRig } from '../src/entities/cameraRig';
import { Camels } from '../src/mounts/camels';
import { QUERY_WORLD, raycastWorld } from '../src/core/physics';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120_000);
function frame(d:Duel,rig:CameraRig){
  const dt=d.dt;
  G.time.now+=dt; G.time.real+=dt; G.time.frame++;
  d.rpg.update(dt);
  d.combat.update(dt);
  d.motor.update(dt,rig.yaw);
  G.physics.step();
  d.spawner.update(dt);
  G.actors.update(dt);
  G.projectiles.update(dt);
  rig.update(dt);
  d.up.clear(); d.down.clear();
}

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
      if (c.atk?.id==='shell_cut' && c.atkPh===2) {
        charge = true;
        if (!triggered) { d.hold('jump',true); triggered = true; }
      } else if (charge) d.hold('jump',false);
      frame(d,rig);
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

// Standing catch beside the post where the relay lost sight of the fall.
// Follow the kit through all three states. Only the controls and lock
// supply an aim. Collision, scrolling, shoulder swap and view remain live.
test.each([[.46,30],[1.6,60],[2.1,120]])('see the fall by the west post at aspect %f, %i Hz',(aspect,hz)=>{
  const kit=['scimitar_longsignal','bow_banner','whip_thundercrack','garb_bannerbreaker'];
  const d = new Duel(175,-3.7,15,kit,hz);
  try {
    G.camera = new PerspectiveCamera(55,aspect,.12,6000);
    G.ui = {settings:{shake:1}};
    G.paused = false;
    G.input.consumeLook = ()=>({yaw:0,pitch:0});
    G.camels = new Camels();
    const rig = G.cam = new CameraRig();
    rig.snap(-Math.PI/2,-.04);
    const e=d.spawn({id:'captain_rusk',x:190,z:-2,yaw:Math.PI/2,tag:'memory_rusk'});
    e.aggro();
    const dir=new Vector3(),p=new Vector3(),lens=new G.RAPIER.Ball(.15);
    let braced=false,cast=false;
    let hits=0,blocked=0,off=0,falling=0,recovered=false,brow=0,covered=0;
    const hero=new Vector3(),face=new Vector3();
    for(let i=0;i<9*hz;i++){
      if(!d.combat.lockTarget)d.combat.lockOn(e);
      const dx=181.04-d.motor.pos.x,dz=-6.43-d.motor.pos.z;
      const len=Math.hypot(dx,dz),yaw=rig.yaw;
      if(len<.17)braced=true;
      const scale=braced || i*d.dt<.4 ? 0 : Math.min(1,len/.64)/Math.max(.01,len);
      d.walk(scale*(dx*Math.cos(yaw)-dz*Math.sin(yaw)),scale*(-dx*Math.sin(yaw)-dz*Math.cos(yaw)));
      if(!cast && d.combat.lashHint==='Unseat') {
        d.hold('alt',true);
        cast=true;
      }else if(cast)d.hold('alt',false);
      frame(d,rig);
      const eye=G.camera.position;
      if(G.physics.intersectionWithShape(eye,G.camera.quaternion,lens,undefined,QUERY_WORLD))hits++;
      if(!cast)continue;
      if(e.bs.fall>0)falling++;
      if(!e.mounted && e.atk) {
        recovered=true;
        break;
      }
      if(e.lashSocket)p.copy(e.lashSocket);
      else p.copy(e.pos).y+=.38;
      dir.subVectors(p,eye);
      const reach=dir.length();
      dir.normalize();
      if(raycastWorld(eye.x,eye.y,eye.z,dir.x,dir.y,dir.z,reach-.04).hit)blocked++;
      p.project(G.camera);
      if(p.z>1 || Math.abs(p.x)>1 || Math.abs(p.y)>1)off++;
      if(e.pose.unseat){
        // Measure the actual line to the brow. The hood and shoulders
        // occupy very different fractions of the screen as the arm folds.
        face.copy(e.weak!.center);
        dir.subVectors(face,eye).normalize();
        hero.subVectors(d.motor.pos,eye);
        hero.y+=1.61;
        const hood=hero.lengthSq()-hero.dot(dir)**2;
        hero.y-=.26;
        const chest=hero.lengthSq()-hero.dot(dir)**2;
        face.project(G.camera);
        if(e.bs.fall>0)brow=Math.max(brow,Math.abs(face.x),Math.abs(face.y));
        if(hood<.21**2 || chest<.31**2) {
          covered++;
          if(process.env.LENS_TRACE)console.log('occlusion',aspect,i,Math.sqrt(hood),Math.sqrt(chest),e.pose.actionT);
        }
      }
    }
    if(process.env.LENS_TRACE)console.log('Unseat', {aspect,hz,braced,cast,hits,blocked,off,falling,recovered,brow,covered,p:d.motor.pos});
    expect(braced).toBe(true);
    expect(falling/hz).toBeGreaterThan(.25);
    expect(recovered).toBe(true);
    expect(hits).toBe(0);
    expect(blocked).toBe(0);
    expect(off).toBe(0);
    expect(brow).toBeLessThan(.97);
    expect(covered/hz).toBeLessThan(.12);
  } finally {d.close();G.camels=undefined;}
},30000);
