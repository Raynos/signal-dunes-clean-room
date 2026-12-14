import { expect,it } from 'vitest';
import { Vector3 } from 'three';
import { makeFlyer } from '../src/render/creatures/critters';

it('keeps the primaries on their own wing and the feet forward on the downstroke',()=>{
  const v=makeFlyer('kite',{elite:true,seed:2});
  const point=new Vector3();
  const skin=v.mesh.geometry.getAttribute('skinIndex');
  const weights=v.mesh.geometry.getAttribute('skinWeight');
  const pos=v.mesh.geometry.getAttribute('position');
  const span=(fold:number,reach:number,poised:number)=>{
    Object.assign(v.pose,{altitude:7,pitch:0,flight:{fold,reach,poised},dead:-1,
      action:reach?'swoop':'hover'});
    for(let i=0;i<33;i++)v.update(1/60);
    v.root.updateMatrixWorld(true);
    let min=0,max=0;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i);
      if(Math.abs(x)>1.2)for(const joint of [weights.getX(i)>.001?skin.getX(i):-1,weights.getY(i)>.001?skin.getY(i):-1]){
        if(joint===-1)continue;
        if(x<0)expect(joint===6 || joint===7).toBe(true);
        else expect(joint===8 || joint===9).toBe(true);
      }
      v.mesh.getVertexPosition(i,point).applyMatrix4(v.mesh.matrixWorld);
      min=Math.min(min,point.x);max=Math.max(max,point.x);
    }
    expect(min).toBeCloseTo(-max,1);
    return {half:max,ankle:v.bones[11].getWorldPosition(point).z};
  };
  const perch=span(1,0,0),mark=span(0,0,1),attack=span(0,1,0);
  expect(perch.half).toBeLessThan(2.38);
  expect(mark.half).toBeGreaterThan(perch.half+.8);
  expect(attack.ankle).toBeLessThan(mark.ankle-.24);
  v.dispose();
});
