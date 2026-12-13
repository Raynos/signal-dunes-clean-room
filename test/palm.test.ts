import { Mesh, Scene, Vector3, Matrix4 } from 'three';
import { describe, it, expect } from 'vitest';
import { PlayerRig } from '../src/entities/playerRig';
import { driveFromCombat } from '../src/entities/humanoidAnim';
import { MOVESETS } from '../src/rpg/moves';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { makeHeldWeapon } from '../src/render/viewmodel';

function take(kit:string,clip:string,grade:number,bank:number) {
  G.scene=new Scene(); G.events=new Events();
  const rig=new PlayerRig(),d=rig.drive;
  d.weapon=kit; d.armed='melee';
  rig.anim.idleSeed=rig.anim.time=0;
  d.support=new Vector3(bank,1,grade).normalize();
  d.slope=grade; d.floorOffset=0;
  const gear=makeHeldWeapon(kit)!;
  rig.handR.add(gear);
  const points:Vector3[]=[];
  gear.traverse(obj=>{
    if(!(obj instanceof Mesh))return;
    const pos=obj.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)points.push(new Vector3().fromBufferAttribute(pos,i));
  });
  let gap=0,lowest=4,under=0,biggest=0,first=-1;
  let step=1e6,high=0;
  const last=new Vector3(),tip=new Vector3(),left=new Vector3(),axis=new Vector3(),v=new Vector3(),inv=new Matrix4();
  let activeZ=0,land=Infinity;
  const at=clip==='maul_1'?80:clip==='maul_slam'?102:clip==='spear_vault'?119:60;
  for(let i=-120;i<=180;i++){
    d.action=i<0?null:clip;
    d.actionT=Math.max(0,i/60);
    rig.anim.update(1/120,d);
    if(i<0)continue;
    rig.group.updateMatrixWorld(true);
    const hand=rig.handR.matrixWorld;
    left.setFromMatrixPosition(rig.handL.matrixWorld).applyMatrix4(inv.copy(hand).invert());
    gap=Math.max(gap,Math.hypot(left.x,left.y));
    step=Math.min(step,Math.abs(left.z));
    tip.set(0,0,kit==='maul'?-1.10:-1.734).applyMatrix4(hand);
    if(i===60)activeZ=tip.z;
    if(i)biggest=Math.max(biggest,tip.distanceTo(last));
    last.copy(tip);
    high=Math.max(high,tip.y);
    axis.copy(d.support).transformDirection(inv);
    const y=v.setFromMatrixPosition(hand).dot(d.support);
    let min=Infinity;
    for(const p of points)min=Math.min(min,y+axis.dot(p));
    if(min<.035&&first<0)first=i/60;
    if(min<-.008)under++;
    lowest=Math.min(min,lowest);
    if(i===at)land=min;
  }
  if(process.env.HANDS)console.log(clip,grade,bank,'gap,lowest,count,speed,first,step,high',...[gap,lowest,under,biggest,first,step,high].map(v=>v.toFixed(3)),activeZ,land);
  return {gap,lowest,under,biggest,first,step,high,activeZ,land};
}

describe('courier hand and ground contacts',()=>{
  it.each(['maul_1','maul_heavy','maul_2','maul_slam','spear_1','spear_2','spear_3','spear_lunge','spear_sweep','spear_vault'])('%s',clip=>{
    for(const [g,b] of [[0,0],[.34,.18],[-.32,-.11],[.12,.4],[.13,-.46]]) {
      const q=take(clip.split('_')[0],clip,g,b);
      expect(q.gap).toBeLessThan(.001);
      expect(q.step).toBeGreaterThan(.119);
      expect(q.lowest).toBeGreaterThan(-.005);
      expect(q.biggest).toBeLessThan(.67);
      if(['maul_1','maul_heavy','maul_slam','spear_vault'].includes(clip)){
        expect(q.land).toBeLessThan(.038);
      }
      if(!['maul_slam','spear_vault','spear_sweep'].includes(clip)){
        expect(q.activeZ).toBeLessThan(-1.06);
      }
    }
  });
});

// Freeze at the *first* active combat tick, as a confirmed hit can do.
// A later forward frame won't correct a freeze on a windup silhouette.
describe.each([30,60,120])('first strike at %d Hz',hz=>{
  it.each(['scimitar','daggers','maul','spear'] as const)('%s',kit=>{
    G.scene=new Scene(); G.events=new Events();
    const rig=new PlayerRig(),d=rig.drive;
    d.support=new Vector3(0,1,0);
    rig.anim.idleSeed=rig.anim.time=0;
    for(let i=0;i<hz*.4;i++)rig.anim.update(1/hz,d);
    const m=MOVESETS[kit];
    if(!('combo'in m))throw Error(kit);
    const action={...m.combo[0],t:0,dur:0};
    action.dur=action.windup+action.active+action.recovery;
    for(let i=1;i<=Math.ceil(hz*action.windup);i++){
      action.t=i/hz;
      driveFromCombat(d,{stance:'melee',weaponClass:kit,charge:0,action});
      rig.anim.update(1/hz,d);
    }
    rig.group.updateMatrixWorld(true);
    const tip=new Vector3(0,0,-({maul:1.1,spear:1.734,scimitar:.845,daggers:.368}[kit])).applyMatrix4(rig.handR.matrixWorld);
    expect(tip.z).toBeLessThan(kit==='daggers'?-.64:kit==='scimitar'?-1.12:-1.4);
    if(kit==='spear'||kit==='maul'){
      const left=rig.handR.worldToLocal(rig.handL.getWorldPosition(new Vector3()));
      expect(Math.hypot(left.x,left.y)).toBeLessThan(.001);
    }
  });
});
