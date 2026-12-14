import { expect,it } from 'vitest';
import { Vector3 } from 'three';
import { makeFinback } from '../src/render/creatures/critters';

for(const side of [-1,1])it.each([30,60,120])('shows the hinge on turn '+side+' and follows the moving jaws at %i Hz',hz=>{
  const v=makeFinback({elite:true,seed:71});
  const mouth=new Vector3(),lo=new Vector3(),hi=new Vector3();
  const track=(turn:boolean)=>{
    Object.assign(v.pose,{beat:turn?'fin_turn':'fin_dive',side,opening:1,action:turn?'down':'stagger',actionT:1,
      aimYaw:-side*.79,buried:0,dead:-1,pitch:.13});
    for(let i=0;i<hz;i++){
      v.root.position.set(-64+i/hz,16,201);
      v.root.rotation.y=Math.PI+side*i/hz;
      v.update(1/hz);
      expect(v.point('maw',mouth)).toBe(true);
      // Including the first tick before any render has populated matrices.
      v.root.updateMatrixWorld(true);
      hi.set(0,-.108,-.411).applyMatrix4(v.bones[3].matrixWorld);
      lo.set(0,0,-.405).applyMatrix4(v.bones[4].matrixWorld);
      expect(mouth.distanceTo(hi.clone().lerp(lo,.43))).toBeLessThan(1e-6);
    }
    return {low:lo.y-16,top:hi.y-16,width:lo.distanceTo(hi),height:mouth.y-16};
  };
  const open=track(false),turn=track(true);
  if(process.env.FIN_TRACE)console.log({hz,side,open,turn});
  expect(turn.height).toBeGreaterThan(open.height+.6);
  expect(turn.low).toBeGreaterThan(1.45);
  expect(turn.width).toBeGreaterThan(open.width+.2);
  expect(turn.top).toBeLessThan(3.05);
  expect(v.mesh.geometry.index!.count/3).toBeLessThan(5200);
  v.dispose();
});
