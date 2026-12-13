// A cheap conservative pass over each rock, then check individual vertices
// only where that bone could set a new extreme. Transforms include the
// rotating chest spire, the hulls supporting the bed and the prow stones.
import { Vector3, Matrix4 } from 'three';
import { G } from '../src/core/g';
import { BONE_NAMES } from '../src/boss/skeleton';
import type { SleeperRig } from '../src/entities/sleeperRig';
import type { UzurTor } from '../src/boss/uzurTor';
import { ZONE_HALF } from '../src/world/zone';

const v=new Vector3();

class Envelope {
  private readonly centre=new Vector3();
  private readonly extent=new Vector3();
  constructor(private readonly sets: Array<Float32Array|number[]>) {
    const lo=new Vector3(Infinity,Infinity,Infinity);
    const hi=new Vector3(-Infinity,-Infinity,-Infinity);
    for(const a of sets)for(let j=0;j<a.length;j+=3){
      v.fromArray(a,j);
      lo.min(v);
      hi.max(v);
    }
    this.centre.addVectors(lo,hi).multiplyScalar(.5);
    this.extent.subVectors(hi,lo).multiplyScalar(.5);
  }
  extreme(m:Matrix4,last:number) {
    const e=m.elements,h=this.extent;
    v.copy(this.centre).applyMatrix4(m);
    const projected=(i:number)=>Math.abs(e[i])*h.x+Math.abs(e[i+4])*h.y+Math.abs(e[i+8])*h.z;
    if(Math.abs(v.x)+projected(0)<=last && Math.abs(v.y)+projected(1)<=last && Math.abs(v.z)+projected(2)<=last)return last;
    for(const a of this.sets)for(let j=0;j<a.length;j+=3){
      v.fromArray(a,j).applyMatrix4(m);
      last=Math.max(last,Math.abs(v.x),Math.abs(v.y),Math.abs(v.z));
    }
    return last;
  }
}

export function surveyBody(u:UzurTor) {
  const rig=G.sleeperRig as SleeperRig;
  const rocks=BONE_NAMES.map(name=>({name,hull:new Envelope(rig.rockPoints(name))}));
  const joints=rig.grasp.stones.map(s=>({s,hull:new Envelope([s.points])}));
  const local=new Matrix4();
  const slip={lateral:0,drop:0,atLast:-Infinity,gone:0};
  const prior=new Vector3();
  const skin=rig.shell.map(c=>{
    const surfaces=[c.mesh,c.inside].map(m=>m.geometry.getAttribute('position'));
    return {mesh:c.mesh,surfaces,hull:new Envelope(surfaces.map(a=>a.array as Float32Array)),last:c.mesh.matrixWorld.clone(),live:false};
  });
  const beds=u.shoulder.beds.map(b=>({bed:b,hull:new Envelope([b.hull,b.anchorHull])}));
  const maxima:Record<string,number>={rock:0,bed:0,zone:0,rider:0,debris:0,shell:0};
  const worst:Record<string,string>={};
  const phases=new Set<string>();
  const limbs=[0,0,0,0];
  let samples=0;
  function record(key:string,current:number,part:string){
    if(!Number.isFinite(current))throw new Error('NaN at '+key+' '+part);
    if(current>maxima[key]){
      worst[key]=[part,u.state,u.phase,u.move,u.moveT.toFixed(2),u.root.x.toFixed(1),u.root.z.toFixed(1)].join(' ');
      maxima[key]=current;
    }
  }
  function sphere(key:string,xyz:Vector3,r:number,name:string) {
    record(key,Math.max(Math.abs(xyz.x),Math.abs(xyz.y),Math.abs(xyz.z))+r,name);
  }
  function sample(){
    samples++;
    phases.add(u.state==='fight'?u.move:u.state);
    if(u.state==='waking' && rig.shellGroup.visible) {
      rig.root.updateMatrixWorld(true);
      for(const piece of skin){
        const {mesh,hull,last}=piece;
        if(mesh.visible)record('shell',hull.extreme(mesh.matrixWorld,maxima.shell),'ridge');
        if(piece.live) {
          for(const attr of piece.surfaces)for(let i=0;i<attr.count;i++){
            v.fromBufferAttribute(attr,i);
            prior.copy(v).applyMatrix4(last);
            v.applyMatrix4(mesh.matrixWorld);
            slip.lateral=Math.max(slip.lateral,Math.hypot(prior.x-v.x,prior.z-v.z));
            slip.drop=Math.max(slip.drop,Math.abs(prior.y-v.y));
            if(!mesh.visible)slip.atLast=Math.max(slip.atLast,v.y-G.terrain.heightAt(v.x,v.z));
          }
          if(!mesh.visible)slip.gone++;
        }
        piece.live=mesh.visible;
        last.copy(mesh.matrixWorld);
      }
    }
    for(const {name,hull} of rocks)record('rock',hull.extreme(u.skel.bones[name].matrixWorld,maxima.rock),name);
    for(const {s,hull} of joints)if(s.mesh.visible){
      local.multiplyMatrices(u.skel.bones[s.bone].matrixWorld,s.mesh.matrix);
      record('rock',hull.extreme(local,maxima.rock),s.bone+' grasp');
    }
    for(const {bed,hull} of beds)if(bed.active){
      record('bed',hull.extreme(u.shoulder.matrix,maxima.bed),bed.id);
      sphere('bed',bed.grip,.65,bed.id);
    }
    for(const c of u.cores)for(const zone of c.zones){
      if(!zone.active)continue;
      if(zone!==c.zone)limbs[c.index]++;
      sphere('zone',zone.center,zone.radius,c.def.id+'/'+zone.id);
    }
    sphere('rider',G.motor.pos,2,'rider');
    if(u.settling.active)for(const f of u.settling.fragments)if(f.live)sphere('debris',f.pos,f.radius*1.45,f.bone);
  }
  return {
    sample,maxima,worst,slip,limbs,phases,get samples(){return samples;},
    get inside(){return Object.values(maxima).every(x=>x<ZONE_HALF);},
  };
}
