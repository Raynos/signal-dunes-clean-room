import { afterAll,beforeAll,expect,it } from 'vitest';
import { Scene,Vector3,PerspectiveCamera } from 'three';
import { initPhysics } from '../src/core/physics';
import { G } from '../src/core/g';
import { TerrainData } from '../src/world/height';
import { SleeperRig } from '../src/entities/sleeperRig';
import { UzurTor } from '../src/boss/uzurTor';
import { Singer } from '../src/mounts/singer';
import { CameraRig } from '../src/entities/cameraRig';
import { arcs,arc,launch,pose } from './breachArc';
import { Events } from '../src/core/events';


let u:UzurTor;
beforeAll(async()=>{
  G.scene=new Scene();
  G.events=new Events();
  G.time={now:0,real:0,dt:0,rawDt:0,scale:1,frame:0};
  G.terrain=new TerrainData();
  G.terrain.build();
  await initPhysics();
  G.sleeperRig=new SleeperRig();
  u=G.uzur=new UzurTor();
  u.state='fight';
  u['buildColliders']();
},120000);
afterAll(()=>{
  u?.dispose();
  G.physics?.free();
});
const inside=(point:Vector3,bone?:string)=>u['plates'].find(k=>(!bone||bone===k.bone)&&k.cols.some(c=>c.isEnabled()&&c.containsPoint(point)))?.bone;

// The previous camera fallback could end 6.25 m above the feet and
// still be inside the stone. Test the same aim at normal eye
// height with the body, lens and arm clear in each layout.
it.each(arcs)('clears the mounted eye and rider on the $tag',f=>{
  pose(u,f.toPose);
  expect(inside(new Vector3().fromArray(f.p),f.bone)).toBe(f.bone);
  expect(inside(new Vector3().fromArray(f.eye),f.bone)).toBe(f.bone);
  const s=G.singer=new Singer();
  G.uzur=undefined;
  const open=launch(u,s,f);
  G.uzur=u;
  for(const hz of [30,60,120]){
    u.cores[1].hp=u.cores[1].maxHp;
    const {feet,ground,lead,gap,lostSpeed,kick,impacts}=arc(u,s,f,hz);
    if(f.bone==='foreR'){
      expect(kick).toBe(open);
      expect(lead).toBeGreaterThan(.5);
      expect(impacts).toBe(1);
      expect(gap).toBeLessThanOrEqual(0);
      expect(lostSpeed).toBeGreaterThan(0);
      expect(u.cores[1].hp).toBeLessThan(u.cores[1].maxHp);
    }else{
      expect(impacts).toBe(0);
      expect(kick).toBeLessThan(open);
    }
    const end=f.track.at(-1)!;
    expect(s.headPos.x).toBeCloseTo(end[0],4);
    expect(s.headPos.z).toBeCloseTo(end[2],4);
    expect(inside(feet)).toBeUndefined();
    expect(inside(feet.clone().setY(feet.y+1.6))).toBeUndefined();
    G.input={consumeLook:()=>({yaw:0,pitch:0})} as never;
    G.motor={pos:feet,vel:new Vector3(),state:'external'} as never;
    for(const aspect of [1.6,874/402,390/844]) {
      G.camera=new PerspectiveCamera(52,aspect,.12,2000);
      const rig=G.cam=new CameraRig();
      s['camFrame'](true);
      rig.setMode('first');rig.fpBlend=1;
      rig.yaw=f.yaw;rig.pitch=f.pitch;
      rig.update(1/hz);
      const eye=G.camera.position;
      if(process.env.SINGER_TRACE&&aspect===1.6)console.log(f.bone,hz,'rise',feet.y-ground,'eye',eye.y-feet.y,inside(eye),'ram',lead,gap);
      expect(inside(eye)).toBeUndefined();
      expect(eye.y-feet.y).toBeCloseTo(1.63,2);
      expect(rig.yaw).toBeCloseTo(f.yaw,5);
      expect(rig.pitch).toBeCloseTo(f.pitch,5);
      // Lift the view along the moving Singer's direction, then
      // holster on the same plate. Include intermediate eye placements.
      const turn=Math.atan2(Math.sin(s.heading-f.yaw),Math.cos(s.heading-f.yaw));
      for(let j=1;j<=hz;j++){
        const k=Math.min(j*2/hz,1);
        rig.yaw=f.yaw+turn*k;rig.pitch=f.pitch+(.12-f.pitch)*k;
        if(j===hz/2)rig.setMode('mount');
        rig.update(1/hz);
        expect(inside(eye)).toBeUndefined();
      }
      expect(rig.fpBlend).toBe(0);
    }
  }
});

// The timer, open-air launch speed and player input stay unmodified
// beside the overhang. Only passes heading into its footprint shorten.
it('keeps an unimpeded breach at the original height and angle',()=>{
  const f=arcs[2],s=G.singer=new Singer();
  u.phase=2;
  G.uzur=undefined;
  const open=launch(u,s,f);
  G.uzur=u;
  const high=structuredClone(f);
  high.fromPose.root[1]=48;
  expect(launch(u,s,high)).toBe(open);
  const away=structuredClone(f);
  away.fromPose.root[2]+=130;
  expect(launch(u,s,away)).toBe(open);
  expect(s.heading).toBe(f.track[0][3]);
  expect(s.speed).toBe(f.speed);
  expect(s['desiredYaw']).toBe(f.want);
  expect(s.riderInvulnerable).toBe(false);
});
