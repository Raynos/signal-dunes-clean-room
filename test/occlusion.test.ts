import { expect, it } from 'vitest';
import { Box3, Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { blockers, projectBuildings, registerBuildings, Solid } from '../src/render/occlusion';
import { mulberry32 } from '../src/core/math';

const v=(x:number,y:number,z:number)=>new Vector3(x,y,z);
const tower=()=>new Solid(0,0,0,1,3,1);

it('retains the near face, a partial silhouette, the eye inside a wall and the near clip plane',()=>{
  const b=tower();
  expect(b.project(v(0,0,6),.12)).toBe(true);
  expect(b.hides(new Box3(v(-.55,0,-2),v(.5,1,-1.2)))).toBe(true);
  expect(b.hides(new Box3(v(.85,0,-2),v(1.8,1,-1.2)))).toBe(false);
  expect(b.hides(new Box3(v(-.55,0,.7),v(.55,1,1.3)))).toBe(false);
  expect(b.hides(new Box3(v(-.55,0,2),v(.5,1,3)))).toBe(false);
  expect(b.project(v(.25,0,.25),.12)).toBe(false);
  expect(b.project(v(-1.13,0,0),.12)).toBe(false);
  expect(b.hides(new Box3(v(2,0,0),v(4,.4,.7)))).toBe(false);
});

it('a hidden bound stays completely behind the solid seen from above, below or across an edge',()=>{
  const roll=mulberry32(12345),axis=v(0,1,0),centre=v(-53,-10,12),half=[1.31,2.99,1.16];
  const localEye=v(0,0,0),corner=v(0,0,0);
  let intersections=0;
  for(let i=0;i<70;i++){
    const yaw=roll()*Math.PI*2;
    const box=new Solid(centre.x,centre.y,centre.z,half[0],half[1],half[2],yaw);
    const eye=v(roll()-.5,roll()-.5,roll()-.5).normalize().multiplyScalar(4+12*roll()).add(centre);
    expect(box.project(eye,.12)).toBe(true);
    localEye.subVectors(eye,centre).applyAxisAngle(axis,-yaw);
    for(let j=0;j<130;j++) {
      const target=centre.clone().lerp(eye,.5-roll()*10);
      target.add(v(roll()-.5,roll()-.5,roll()-.5).multiplyScalar(34));
      const size=v(roll(),roll(),roll()).multiplyScalar(8);
      const bounds=new Box3().setFromCenterAndSize(target,size);
      if(!box.hides(bounds))continue;
      // Independently clip the eight eye rays against each local slab.
      for(let k=0;k<8;k++){
        corner.set(k&1?bounds.min.x:bounds.max.x,k&2?bounds.min.y:bounds.max.y,k&4?bounds.min.z:bounds.max.z);
        corner.sub(centre).applyAxisAngle(axis,-yaw).sub(localEye);
        let low=0,high=1;
        for(let t=0;t<3;t++){
          const origin=localEye.getComponent(t),direction=corner.getComponent(t);
          const a=(-half[t]-origin)/direction,b=(half[t]-origin)/direction;
          low=Math.max(low,Math.min(a,b));
          high=Math.min(high,Math.max(a,b));
        }
        if(low>=high)throw Error('A retained corner saw sky');
        intersections++;
      }
    }
  }
  expect(intersections).toBeGreaterThan(3000);
});

it('the near sun and reflected views never inherit the play camera’s occluders',()=>{
  const scene=new Scene(),owner=new Group(),main=new PerspectiveCamera(),other=new PerspectiveCamera();
  main.position.z=4;
  scene.add(owner);
  registerBuildings(scene,owner,[tower()]);
  projectBuildings(scene,main);
  expect(blockers(main)).toHaveLength(1);
  expect(blockers(other)).toBeUndefined();
  owner.visible=false;
  projectBuildings(scene,main);
  expect(blockers(main)).toHaveLength(0);
  owner.visible=true;
  main.position.z=30;
  projectBuildings(scene,main);
  expect(blockers(main)).toHaveLength(0);
});
