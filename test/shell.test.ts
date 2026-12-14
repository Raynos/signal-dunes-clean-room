import { Vector3, Group } from 'three';
import { beforeAll, test, expect } from 'vitest';
import { G } from '../src/core/g';
import { Clatter } from '../src/render/creatures/clatter';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120_000);
test('the level-five encounter catches a moving shoulder, including its physical skin', () => {
  const d=new Duel(-222,136);
  const old=G.visuals;
  const visual=new Clatter();
  G.visuals={enemy:()=>visual} as any;
  try {
    const e=d.spawn({id:'old_clatter',x:-222,z:128,yaw:Math.PI});
    expect(e.visual).toBe(visual);
    e.aimPoint(d.aim);
    d.combat.lockOn(e);
    d.until(()=>e.atkPh===2);
    d.hold('jump',true);
    d.until(()=>e.atkPh===3);
    d.hold('jump',false);
    expect(d.received).toBe(0);
    const mark = new Vector3();
    expect(visual.point('plate_r',mark)).toBe(true);
    expect(mark.distanceTo(e.weak!.center)).toBeLessThan(1e-4);
    d.aim.copy(mark);
    d.frame(3);
    expect(d.combat.lashHint).toBe('Shell seam');
    d.tap('alt');
    d.frame(20);
    expect(d.latches).toBe(1);
    expect(d.motor.pos.distanceTo(e.pos)).toBeLessThan(3.3);
    d.tap('attack');
    d.frame(13);
    expect(e.pose.broken).toBe(2);
    expect(visual.bones.find(b=>b.name==='shield_r')!.scale.x).toBeLessThan(.001);
    expect(visual.bones.find(b=>b.name==='shield_l')!.scale.x).toBe(1);
  } finally { G.visuals=old;d.close(); }
});
test('the lash grip is held at the correct paw and six toes find sand at every compass heading', () => {
  const e=new Clatter(), root=new Group();
  const h=(x:number,z:number)=>G.terrain.heightAt(x,z);
  root.position.set(-222,h(-222,128),128);
  root.add(e.root);
  const v=new Vector3();
  let min=10, max=-10, slip=0, miss=0, low=10, high=-10;
  try {
    for(let k=0;k<16;k++){
      root.rotation.y=Math.PI*k/8;
      const s=k%2?1:-1;
      Object.assign(e.pose,{beat:'shell_rake',side:s,action:'block',actionT:.48,opening:1});
      for(let i=0;i<50;i++) e.update(1/60);
      for (const side of ['l','r']) for(let i=0;i<3;i++){
        expect(e.point('foot_'+side+i,v)).toBe(true);
        const gap=v.y-h(v.x,v.z);
        min=Math.min(min,gap);max=Math.max(max,gap);
      }
      expect(e.point(s>0?'claw_r':'claw_l',v)).toBe(true);
      const gap=v.y-h(v.x,v.z);
      low=Math.min(low,gap);high=Math.max(high,gap);
      const p=v.clone();
      root.worldToLocal(v);
      miss=Math.max(miss,Math.hypot(v.x-s*1.45,v.z+2.1));
      for(let i=0;i<13;i++) e.update(1/60);
      e.point(s>0?'claw_r':'claw_l',v);
      slip=Math.max(slip,p.distanceTo(v));
    }
    if(process.env.SHELL_TRACE)console.log({min,max,low,high,miss,slip,tri:e.mesh.geometry.index!.count/3});
    expect(min).toBeGreaterThan(-.055);
    expect(max).toBeLessThan(.06);
    expect(low).toBeGreaterThan(.18);
    expect(high).toBeLessThan(.85);
    expect(miss).toBeLessThan(.45);
    expect(slip).toBeLessThan(.055);
  } finally { e.dispose(); }
});

test.each([30,60,120])('at %i ticks the passing carapace clears the jumping player',hz=>{
  const d=new Duel(-222,136,5,undefined,hz);
  const old=G.visuals;
  const visual=new Clatter();
  G.visuals={enemy:()=>visual} as any;
  try {
    const e=d.spawn({id:'old_clatter',x:-222,z:128,yaw:Math.PI});
    e.aimPoint(d.aim);
    d.combat.lockOn(e);
    d.until(()=>e.atkPh===2);
    d.hold('jump',true);
    const mark = new Vector3(), v=visual.mesh, count=v.geometry.attributes.position.count;
    let lowest=10, samples=0, under=0;
    for(let k=0;k<hz*2&&e.atkPh===2;k++) {
      d.frame();
      const p=d.motor.pos;
      if (Math.hypot(e.pos.x-p.x,e.pos.z-p.z)>2.9)continue;
      e.root.updateMatrixWorld(true);
      if(!e.targetable && e.trackable)under++;
      for(let i=0;i<count;i++) {
        v.getVertexPosition(i,mark).applyMatrix4(v.matrixWorld);
        if((mark.x-p.x)**2+(mark.z-p.z)**2>.44**2)continue;
        samples++;
        lowest=Math.min(lowest,p.y-mark.y);
      }
    }
    if(process.env.SHELL_TRACE) console.log({hz,lowest,samples,under});
    expect(samples).toBeGreaterThan(0);
    expect(lowest).toBeGreaterThan(.02);
    expect(under).toBeGreaterThan(0);
    expect(e.targetable).toBe(true);
    expect(e.weak?.active).toBe(true);
    expect(d.received).toBe(0);
  } finally { G.visuals=old;d.close(); }
});

test.each([30,60,120])('both valves leave the last intact hinge and settle on the incline at %i Hz',hz=>{
  const c=new Clatter(), root=new Group();
  root.add(c.root);
  const dt=1/hz;
  const floor=(x:number,z:number)=>G.terrain.heightAt(x,z);
  const p=new Vector3(), at=new Vector3();
  try{
    for(const s of [-1,1]) {
      root.position.set(-222,floor(-222,141),141);
      root.rotation.y=s<0?.4:Math.PI;
      Object.assign(c.pose,{beat:'shell_cut',side:s,action:'block',actionT:.43,opening:1,broken:0});
      for(let i=0;i<hz;i++)c.update(dt);
      const name=s<0?'shield_l':'shield_r';
      const panel=c.root.getObjectByName('Detached nacre · '+name) as import('three').Mesh;
      expect(panel.visible).toBe(false);
      const i=c.bones.findIndex(b=>b.name===name);
      const bind=c.bones[i].matrixWorld.clone().multiply(c.mesh.skeleton.boneInverses[i]);
      const v=panel.geometry.attributes.position;
      // A broken valve must carry its teeth and every attached growth.
      // Match referenced vertices rather than the packed skin's unused
      // copies for hard edges. Both carry the same growth coordinates.
      const src=c.mesh.geometry, skin=src.attributes.skinIndex;
      const onBone=new Set<number>();
      for(let j=0;j<src.index!.count;j++){
        const k=src.index!.getX(j);
        if(skin.getX(k)===i)onBone.add(k);
      }
      expect(v.count).toBe(onBone.size);
      const coords=src.attributes.valve;
      const sourceUV=Array.from(onBone,k=>[coords.getX(k),coords.getY(k),coords.getZ(k)]).flat();
      expect(Array.from(panel.geometry.attributes.valve.array)).toEqual(sourceUV);
      c.pose.broken=s>0?2:1;
      root.position.x+=.17;
      c.update(dt);root.updateMatrixWorld(true);
      expect(panel.visible).toBe(true);
      expect(v.count).toBeGreaterThan(800);
      let error=0;
      for(let j=0;j<v.count;j++){
        p.fromBufferAttribute(v,j);
        at.copy(p).applyMatrix4(bind);
        error=Math.max(error,at.distanceTo(p.applyMatrix4(panel.matrixWorld)));
      }
      expect(error).toBeLessThan(.001);
      const pivot=()=>at.set(s*1.266,1.641,.282).applyMatrix4(panel.matrixWorld);
      const start=pivot().clone();
      let peak=0;
      for(let j=0;j<Math.floor(hz*1.55);j++) {
        root.rotation.y+=dt*2;root.position.x+=dt*3;
        c.update(dt);root.updateMatrixWorld(true);
        peak=Math.max(peak,pivot().y-start.y);
      }
      expect(peak).toBeGreaterThan(.48);
      expect(Math.hypot(start.x-at.x,start.z-at.z)).toBeGreaterThan(1.2);
      let contact=Infinity;
      for(let j=0;j<v.count;j++){
        p.fromBufferAttribute(v,j).applyMatrix4(panel.matrixWorld);
        contact=Math.min(contact,p.y-floor(p.x,p.z));
      }
      expect(contact).toBeGreaterThan(-.21);
      expect(contact).toBeLessThan(.035);
      const stopped=pivot().clone();
      for(let j=0;j<hz*.14;j++) {
        root.position.x-=dt*4;
        c.update(dt);root.updateMatrixWorld(true);
      }
      expect(pivot().distanceTo(stopped)).toBeLessThan(.004);
      for(let j=0;j<hz*1.4;j++)c.update(dt);
      expect(panel.visible).toBe(false);
    }
  } finally { c.dispose(); }
});
