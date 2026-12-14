import { expect, it } from 'vitest';
import { Vector3, Mesh, Ray } from 'three';
import { NPCS } from '../src/world/cast';
import { makeNpc, makeHumanEnemy, HumanVisual } from '../src/render/humans';
import { reducedSkin } from '../src/render/crowd';
import { gesture, RuskPose } from '../src/combat/duelPose';

it('keeps the captain’s chased shins outside both boot fronts, even on the simpler skin',()=>{
  const v=makeHumanEnemy('captain_rusk') as HumanVisual;
  try {
    const g=v.body.mesh.geometry;
    const p=g.getAttribute('position'),f=g.getAttribute('aFin');
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3();
    const ray=new Ray(new Vector3(),new Vector3(0,0,1));
    for (const index of [g.index!.array, g.userData.street]) {
      for (const s of [-1,1]) for (const h of [.207,.258,.319,.348,.38]) for(const dx of [-.024,0,.024]){
        ray.origin.set(.1*s+dx,h,-.3);
        let iron=Infinity,boot=Infinity;
        for(let k=0;k<index.length;k+=3) {
          const i=index[k],j=index[k+1],l=index[k+2];
          if(p.getY(i)>.55)continue;
          a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,j);c.fromBufferAttribute(p,l);
          if(!ray.intersectTriangle(a,b,c,true,hit))continue;
          if(f.getX(i)===6)iron=Math.min(iron,hit.z);
          else boot=Math.min(boot,hit.z);
        }
        const side=[s,h,dx,index.length].join(' ');
        expect(boot-iron,side).toBeGreaterThan(.001);
        expect(boot-iron,side).toBeLessThan(.065);
      }
    }
  }finally{v.dispose();}
});

it.each(['pass','hook','return','feint','heel','return miss','feint miss','heel miss'])('shows the actual captain contact throughout %s',phrase=>{
  const [attack,miss]=phrase.split(' ');
  const v=makeHumanEnemy('captain_rusk',{elite:true}) as HumanVisual;
  const mounted=attack==='pass'||attack==='hook';
  const rig=new RuskPose();
  const staff=v.root.getObjectByName('captain · pennant') as Mesh;
  const p=v.pose, b=v.body.bones;
  const max={shoulder:0,face:0,hand:0,tip:0,tack:0,sole:0,corner:0};
  let n=0;
  try {
    for(const side of [-1,1])for(const phase of [1,2,3]) {
      Object.assign(p,{beat:'rusk_'+attack,mounted,side,overreach:!!miss&&phase===3,action:mounted?'ride':phase===2?'attack2':phase===1?'windup':'stagger'});
      for(let i=0;i<=60;i++) {
        p.actionT=i/60;
        gesture(p,phase,p.actionT);
        v.update(1/60);
        v.root.updateMatrixWorld(true);
        rig.solve(p);
        const hand=b.handR.localToWorld(new Vector3(0,-.075,-.02));
        const along=new Vector3().subVectors(rig.tip,rig.grip).normalize();
        const local=hand.sub(rig.grip);
        const slide=local.dot(along);
        max.hand=Math.max(max.hand,local.addScaledVector(along,-slide).length());
        max.shoulder=Math.max(max.shoulder,b.armR.getWorldPosition(new Vector3()).distanceTo(rig.shoulderR));
        max.face=Math.max(max.face,b.head.localToWorld(new Vector3(0,.082,-.089)).distanceTo(rig.weak));
        max.tip=Math.max(max.tip,staff.localToWorld(new Vector3(0,0,-staff.userData.reach)).distanceTo(rig.tip));
        if(mounted)max.tack=Math.max(max.tack,Math.abs(.145-b.hips.getWorldPosition(new Vector3()).y));
        else {
          const l=b.footL.localToWorld(new Vector3(0,-.075,0));
          const r=b.footR.localToWorld(new Vector3(0,-.075,0));
          max.sole=Math.max(max.sole,Math.abs(Math.min(l.y,r.y)));
          max.corner=Math.max(max.corner,Math.max(l.y,r.y));
        }
        n++;
      }
    }
    if(process.env.POSE_TRACE)console.log(phrase,n,max);
    expect(max.shoulder).toBeLessThan(mounted?.046:.126);
    expect(max.tip).toBeLessThan(.001);
    expect(max.hand).toBeLessThan(.001);
    expect(max.face).toBeLessThan(mounted?.075:.134);
    expect(max.tack).toBeLessThan(.04);
    expect(max.sole).toBeLessThan(.018);
    expect(max.corner).toBeLessThan(.077);
  }finally{v.dispose();}
});

// Compare the last saddle frame, arc, impact and first complete step in
// one actor convention. The trailing heel should never hit before the back.
it.each([30,60,120])('keeps the captain, pennant and hand together while falling at %i Hz',hz=>{
  const v=makeHumanEnemy('captain_rusk',{elite:true}) as HumanVisual;
  const p=v.pose,b=v.body.bones,rig=new RuskPose();
  const staff=v.root.getObjectByName('captain · pennant') as Mesh;
  try {
    for(const [phase,t,span] of [[1,.12,1.8],[2,.5,2.72],[3,.41,1.8]]) {
      const rise=.93,dt=1/hz, flight=(1.8+Math.sqrt(1.8**2+52*rise))/26;
      const max={head:0,grip:0,face:0,tip:0,hand:0,shoulder:0};
      let lowest=1,flat=1,lowAt=0;
      Object.assign(p,{beat:'rusk_hook',mounted:true,side:-1,action:'ride',actionT:t,unseat:undefined});
      gesture(p,phase,t);
      v.root.position.set(0,rise+1.04,0);
      v.update(dt);v.root.updateMatrixWorld(true);rig.solve(p);
      const prev=b.head.getWorldPosition(new Vector3());
      const grip=staff.getWorldPosition(new Vector3());
      p.unseat={lean:rig.lean,pressure:-rig.bow/.44};
      p.mounted=false;
      gesture(p,0,0);
      for(let i=0;i<=Math.ceil((span+.5)*hz);i++){
        const age=i*dt;
        p.action=age<span?'down':'getup';
        p.actionT=age<flight ? .35*age/flight :
          age<span ? .35+.65*(age-flight)/(span-flight) : Math.min(1,(age-span)*2);
        const y=Math.max(0,rise+1.8*age-13*age*age);
        v.root.position.y=y;
        v.update(dt);
        v.root.updateMatrixWorld(true);
        rig.solve(p);
        const head=b.head.getWorldPosition(new Vector3());
        const hand=b.handR.localToWorld(new Vector3(0,-.075,-.02));
        const point=staff.getWorldPosition(new Vector3());
        const tip=staff.localToWorld(new Vector3(0,0,-staff.userData.reach));
        const tail=staff.localToWorld(new Vector3(0,0,1));
        const along=new Vector3().subVectors(tip,point).normalize();
        const off=hand.sub(point);
        max.hand=Math.max(max.hand,off.addScaledVector(along,-off.dot(along)).length());
        max.head=Math.max(max.head,head.distanceTo(prev));
        max.grip=Math.max(max.grip,point.distanceTo(grip));
        const face=b.head.localToWorld(new Vector3(0,.082,-.089)).sub(v.root.position);
        max.face=Math.max(max.face,face.distanceTo(rig.weak));
        max.tip=Math.max(max.tip,tip.distanceTo(new Vector3().copy(rig.tip).add(v.root.position)));
        max.shoulder=Math.max(max.shoulder,b.armR.getWorldPosition(new Vector3()).sub(v.root.position).distanceTo(rig.shoulderR));
        const low=Math.min(head.y,tip.y,tail.y,b.footL.getWorldPosition(new Vector3()).y,b.footR.getWorldPosition(new Vector3()).y);
        if(low<lowest){lowest=low;lowAt=age;}
        if(age>=flight && age<flight+dt)flat=head.y;
        prev.copy(head);grip.copy(point);
      }
      if(process.env.POSE_TRACE)console.log('fall',hz,phase,{max,lowest,lowAt,flat});
      expect(max.tip).toBeLessThan(.001);
      expect(max.hand).toBeLessThan(.001);
      expect(max.shoulder).toBeLessThan(.071);
      expect(max.face).toBeLessThan(.003);
      expect(max.head).toBeLessThan(18/hz);
      expect(max.grip).toBeLessThan(18/hz);
      expect(lowest).toBeGreaterThan(.026);
      expect(flat).toBeLessThan(.54);
    }
  }finally{v.dispose();}
});

it('carries the cut end on the true tip and leaves a hole right through the cloth',()=>{
  const v=makeHumanEnemy('captain_rusk',{elite:true}) as HumanVisual;
  const staff=v.root.getObjectByName('captain · pennant') as Mesh;
  const flag=v.root.getObjectByName('Red Gate · the cut end') as Mesh;
  try {
    let end=0;
    staff.traverse(o=>{
      if(!(o instanceof Mesh))return;
      const g=o.geometry;
      g.computeBoundingBox();
      end=Math.max(end,-g.boundingBox!.min.z);
    });
    expect(end).toBeCloseTo(staff.userData.reach,5);
    const geo=flag.geometry,pos=geo.attributes.position,idx=geo.index!;
    // A closed band with one outer boundary and one open centre.
    const edges=new Map<number,number>();
    for(let i=0;i<idx.count;i+=3)for(let j=0;j<3;j++){
      const a=idx.getX(i+j),b=idx.getX(i+(j+1)%3);
      const key=Math.min(a,b)*pos.count+Math.max(a,b);
      edges.set(key,(edges.get(key)??0)+1);
    }
    expect(pos.count-edges.size+idx.count/3).toBe(0);
    expect(Math.max(...edges.values())).toBe(2);
    expect(flag.castShadow).toBe(true);
    const point=new Vector3(),pin=new Vector3(),last=new Vector3(),eye=new Vector3();
    let low=1e3,reach=0,flutter=0,signal=0;
    const p=v.pose;
    for(let i=0;i<=156;i++){
      const t=i/60;
      Object.assign(p,{beat:'rusk_feint',mounted:false,action:t<1.66?'windup':'attack3',
        actionT:t/2.6,dead:-1,overreach:t>=2.03});
      if(t<1.66)gesture(p,1,t/1.66);
      else if(t<2.03)gesture(p,2,(t-1.66)/.37);
      else gesture(p,3,(t-2.03)/2.86);
      v.root.position.set(187+.64*t,-4,-3);
      v.root.rotation.y=.42+t*.4;
      v.update(1/60);
      v.root.updateMatrixWorld(true);
      staff.localToWorld(pin.set(0,0,-1.632));
      let seams=0;
      for(let k=0;k<pos.count;k++){
        flag.localToWorld(point.fromBufferAttribute(pos,k));
        low=Math.min(low,point.y+4);
        reach=Math.max(reach,pin.distanceTo(point));
        staff.worldToLocal(eye.copy(point));
        if(Math.abs(eye.x)+Math.abs(eye.y)<.001 && eye.z< -1.41 && eye.z> -1.86)seams++;
      }
      if(seams<12)throw Error('Lost a pin at '+i);
      if(i===85)last.copy(point);
      if(i===104)flutter=point.distanceTo(last);
      if(i===90)signal=pin.y+4;
    }
    expect(low).toBeGreaterThan(.019);
    expect(reach).toBeLessThan(1.02);
    expect(flutter).toBeGreaterThan(1.3);
    expect(signal).toBeGreaterThan(2.1);
  } finally { v.dispose(); }
});

// At a 14 mm footprint, Rusk's embroidered rays and the eyelids of the
// waiting residents used to replace the face of a stitch with a zero normal.
it.each(['captain_rusk',...NPCS.map(p=>p.id).filter(id=>id!=='board')])(
  'keeps unit normals on every visible stitch of %s at all six distances',id=>{
  const actor=(id==='captain_rusk' ? makeHumanEnemy(id) : makeNpc(id)) as HumanVisual;
  try {
    const g=actor.body.mesh.geometry;
    const n=g.getAttribute('normal');
    for(const cell of [0,.014,.028,.059,.123,.236]){
      const index=(cell?reducedSkin(g,cell):g).index!.array;
      const invalid=new Set<number>();
      for(const i of index){
        const size=n.getX(i)**2+n.getY(i)**2+n.getZ(i)**2;
        if(!(size>.99&&size<1.01))invalid.add(i);
      }
      expect([...invalid],cell+' m').toEqual([]);
    }
  } finally {actor.dispose();}
});
