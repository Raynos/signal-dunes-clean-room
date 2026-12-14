import { Vector3 } from 'three';
import { expect,it } from 'vitest';
import { makeBrute,makeEcho } from '../src/render/creatures/critters';

const up=new Vector3(0,1,0);
const axis=(v:ReturnType<typeof makeEcho>,name:string)=>up.clone()
  .transformDirection(v.bones.find(b=>b.name===name)!.matrixWorld);

it.each([true,false])('the hovering note warns by plane and goes dark on the floor, Discord %s',rare=>{
  const v=makeEcho({rare});
  const at=new Vector3();
  const update=()=>{
    for(let j=0;j<24;j++)v.update(1/60);
    v.root.updateMatrixWorld(true);
    expect(v.point('center',at)).toBe(true);
  };
  try{
    Object.assign(v.pose,{beat:'echo_ring',action:'cast',actionT:.77,opening:.77,altitude:1.4});
    update();
    expect(Math.abs(at.y-(1.4+v.height*.625))).toBeLessThan(.065);
    for(const name of ['ringA','ringB','ringC'])expect(axis(v,name).y).toBeGreaterThan(.98);
    v.pose.beat='echo_pulses';
    update();
    for(const name of ['ringA','ringB','ringC'])expect(axis(v,name).z).toBeGreaterThan(.98);
    expect(v.fx.uGlowCol.value.length()).toBeGreaterThan(1);
    Object.assign(v.pose,{action:'die',dead:1,altitude:0});
    update();
    expect(at.y).toBeLessThan(.18);
    expect(v.fx.uGlowCol.value.length()).toBe(0);
    const q=new Vector3();
    let min=Infinity,max=-Infinity;
    for(let j=0;j<v.mesh.geometry.attributes.position.count;j++){
      v.mesh.getVertexPosition(j,q).applyMatrix4(v.mesh.matrixWorld);
      min=Math.min(min,q.y);max=Math.max(max,q.y);
    }
    expect(min).toBeGreaterThan(-.02);
    expect(max).toBeLessThan(.32);
    expect(v.mesh.geometry.index!.count/3).toBeLessThan(3000);
  }finally{v.dispose();}
});

it.each([30,60,120])('the gilded fan follows the block angle and maintains hand contact at %i Hz',hz=>{
  const v=makeBrute('warden',{rare:true});
  const at=new Vector3(),hold=new Vector3(),wrist=new Vector3(),core=new Vector3();
  let worst=0,atWorst='',error=0,span=0;
  const sample=(label:string)=>{
    v.update(1/hz);
    v.root.updateMatrixWorld(true);
    if(!v.point('grip',hold)||!v.point('handL',wrist)||!v.point('guard',at)||!v.point('weak',core))throw Error('Missing socket');
    const gap=wrist.distanceTo(hold);
    if(gap>worst){worst=gap;atWorst=label;}
  };
  try{
    const pose=v.pose;
    pose.beat='ward_guard';
    for(const action of ['idle','windup','slam','attack','charge','idle'] as const){
      pose.action=action;
      for(let j=0;j<hz;j++){
        pose.actionT=j/hz;
        pose.side=.64*Math.sin(j*2*Math.PI/hz);
        sample(action+' '+j);
        error=Math.max(error,Math.abs(Math.atan2(-at.x,-at.z)-pose.side));
        span=Math.max(span,Math.abs(at.x));
      }
    }
    expect(error).toBeLessThan(.001);
    expect(span).toBeGreaterThan(.55);
    Object.assign(pose,{beat:'ward_lower',opening:1,action:'idle'});
    for(let j=0;j<Math.ceil(hz*.13);j++)sample('recovery '+j);
    expect(at.y).toBeLessThan(core.y-.58);
    expect(at.x).toBeLessThan(-.8);
    if(process.env.DUEL_TRACE)console.log({worst,atWorst,error,span,tris:v.mesh.geometry.index!.count/3});
    expect(worst,atWorst).toBeLessThan(.02);
    expect(v.mesh.geometry.index!.count/3).toBeLessThan(14500);
  }finally{v.dispose();}
});
