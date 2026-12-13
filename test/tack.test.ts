import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { reducedSkin } from '../src/render/crowd';
import { lidBone } from '../src/render/creatures/dromedary';
import { makeCamel } from '../src/render/creatures/camel';

it('cuts the Hollow Banner through the cloth and keeps its edge sewn to the pole',()=>{
  const v=makeCamel({armoured:true,captain:true});
  try{
    const g=v.mesh.geometry;
    const p=g.attributes.position;
    const ind=g.index!.array, skin=g.attributes.skinIndex;
    expect(g.attributes.finish.count).toBe(p.count);
    const mast=v.bones.findIndex(b=>b.name==='Red Gate · cloth 1');
    const hem=mast+5;
    expect(mast).toBeGreaterThan(0);
    const a=new Vector3(),b=new Vector3(),c=new Vector3();
    // Project the actual triangles orthographically onto the side elevation.
    const covered=(y:number,z:number)=>{
      const side=(u:Vector3,w:Vector3)=>(w.y-u.y)*(z-u.z)-(y-u.y)*(w.z-u.z);
      for(let i=0;i<ind.length;i+=3){
        if(skin.getX(ind[i])<mast)continue;
        a.fromBufferAttribute(p,ind[i]);b.fromBufferAttribute(p,ind[i+1]);c.fromBufferAttribute(p,ind[i+2]);
        const s=side(a,b), t=side(b,c), u=side(c,a);
        if(Math.min(s,t,u)>=0||Math.max(s,t,u)<=0)return true;
      }
      return false;
    };
    expect(covered(3.298,1.1)).toBe(false);
    for(const [y,z] of [[3.5,1.1],[3.074,1.1],[3.3,.86],[3.3,1.345]])expect(covered(y,z)).toBe(true);
    const post=v.bones[mast], edge=v.bones[hem];
    v.update(1/60);
    const first=edge.getWorldPosition(a);
    const peak=post.position.clone();
    let travel=0;
    for(let i=0;i<120;i++){
      v.pose.speed=Math.min(i/8,11.5);
      v.update(1/60);
      expect(post.position.distanceTo(peak)).toBeLessThan(1.e-6);
      travel=Math.max(travel,first.distanceTo(edge.getWorldPosition(b)));
    }
    expect(travel).toBeGreaterThan(.15);
  }finally{v.dispose();}
});

it.each([{saddled:false},{saddled:true},{packs:true},{armoured:true},{armoured:true,captain:true}])('keeps finishes on their own pieces for %o',options=>{
  const body=makeCamel(options);
  try {
    const geo=body.mesh.geometry, idx=geo.index!.array;
    const surface=geo.attributes.finish;
    expect(surface.count).toBe(geo.attributes.position.count);
    let mixed=0;
    for(let i=0;i<idx.length;i+=3){
      const f=surface.getX(idx[i]);
      if(f!==surface.getX(idx[i+1])||f!==surface.getX(idx[i+2]))mixed++;
    }
    expect(mixed).toBe(0);
    const low=geo.userData.silhouette;
    let out=0;
    for(let i=0;i<low.length;i+=3){
      const a=surface.getX(low[i]),b=surface.getX(low[i+1]),c=surface.getX(low[i+2]);
      if(a!==b || b!==c || a===undefined)out++;
    }
    expect(out).toBe(0);
    const levels=[.014,.028,.059,.123].map(step=>reducedSkin(geo,step).index!.count/3);
    expect(levels[0]).toBeLessThan(idx.length*.15);
    expect(levels[0]).toBeGreaterThan(levels[1]);
    // The well and the stranded wagons can show a whole string at once.
    // A richer close skin must not multiply the intermediate profile.
    if(options.saddled)expect(levels[0]).toBeLessThan(3750);
    if(options.packs)expect(levels[0]).toBeLessThan(3250);
    const shadow=[.014,.028].map(step=>reducedSkin(geo,step,false).index!.count/3);
    expect(levels[2]).toBeLessThan(idx.length*.12);
    if(process.env.TACK_TRACE)console.log({options,vertices:surface.count,triangles:idx.length/3,levels,shadow});
  } finally {body.dispose();}
});

it('blinks from the brow without shifting either rein attachment',()=>{
  const body=makeCamel({seed:7001});
  try {
    const lid=body.bones[lidBone],bone=body.bones.find(b=>b.name==='head')!;
    expect(lid.parent).toBe(bone);
    const p=lid.position.clone();
    const local=new Vector3(),socket=new Vector3();
    let closed=0,open=0,max=0;
    for(let frame=0;frame<480;frame++){
      body.root.position.set(Math.sin(frame*.14),0,-frame*.11);
      body.root.rotation.y=frame*.027;
      body.update(1/60);
      const d=p.y-lid.position.y;
      if(d>=.026)closed++;
      if(d<=.00001)open++;
      expect(body.point('halter',socket)).toBe(true);
      bone.worldToLocal(socket);
      if(!frame)local.copy(socket);
      max=Math.max(max,socket.distanceTo(local));
    }
    expect(max).toBeLessThan(.00001);
    expect(closed).toBeGreaterThan(1);
    expect(open).toBeGreaterThan(408);
  }finally {body.dispose();}
});
