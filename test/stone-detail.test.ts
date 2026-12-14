import { beforeAll, test, expect } from 'vitest';
import * as THREE from 'three';
import { pieceIndices, prepareGeology } from '../src/render/geology';
import { SleeperRig } from '../src/entities/sleeperRig';

beforeAll(prepareGeology);

test('all three camera cuts keep the triangles along the broken edge connected at the same vertices',()=>{
  const slab=new THREE.PlaneGeometry(40,20,36,14);
  const index=slab.index!;
  const edgeSet=(ids:ArrayLike<number>)=>{
    const set = new Set<number>();
    for(let i=0;i<ids.length;i+=3) for(let k=0;k<3;k++){
      const a=ids[i+k],b=ids[i+(k+1)%3];
      const id=Math.min(a,b)*65536+Math.max(a,b);
      if(set.has(id))set.delete(id);else set.add(id);
    }
    return set;
  };
  const border=edgeSet(index.array);
  const levels=pieceIndices(slab);
  expect(levels.length).toBe(3);
  for(const reduced of levels) {
    expect(reduced.length).toBeLessThan(index.count*.5);
    expect(edgeSet(reduced)).toEqual(border);
  }
  expect(slab.index).toBe(index);
});

test('a moving hand changes camera cuts without changing the shadow proxy, piece ids or collision survey',()=>{
  const rig=new SleeperRig();
  const [body,shell]=rig.stone;
  const view=new THREE.PerspectiveCamera(62,1.9,.1,2000);
  const r={getRenderTarget:()=>({height:804})} as THREE.WebGLRenderer;
  const s=new THREE.Scene(), group={} as THREE.Group;
  const query=(z:number)=>{
    view.position.set(0,30,z);
    view.updateMatrixWorld();
    const m=body.mesh,g=m.geometry,src=g.index;
    const sun=body.shadow.index,range={...g.drawRange};
    m.onBeforeRender(r,s,view,g,m.material,group);
    const n=g.drawRange.count, ids=g.index!, owners=g.attributes.aPiece;
    let affected=0;
    for(let i=0;i<n;i+=3){
      const a=owners.getX(ids.getX(i));
      if(a!==owners.getX(ids.getX(i+1))||a!==owners.getX(ids.getX(i+2)))affected++;
    }
    expect(affected).toBe(0);
    m.onAfterRender(r,s,view,g,m.material,group);
    expect(body.shadow.index).toBe(sun);
    expect(g.index).toBe(src);
    expect(g.drawRange).toEqual(range);
    return n;
  };
  const hand=rig.rockPoints('handR');
  const dormant=query(330);
  rig.setShellIntact(false);
  rig.update(1/60,1);
  const full=body.mesh.geometry.drawRange.count;
  const far=query(360);
  expect(far).toBeGreaterThan(dormant);
  expect(far).toBeLessThan(.4*full);
  expect(query(146)).toBeGreaterThan(far);
  rig.bones.handR.position.y+=1000;
  rig.update(1/60,2);
  expect(query(360)).toBeLessThan(far);
  expect(rig.rockPoints('handR')).toEqual(hand);
  rig.setShellIntact(true);
  rig.update(1/60,3);
  expect(query(330)).toBe(dormant);
  expect(shell.mesh.visible).toBe(true);
});

test('the fused cracks on the moving beds remain darker than their lips and the summit shares its map',async()=>{
  const {releasedShale}=await import('../src/render/faultStone');
  const map=releasedShale();
  expect(releasedShale()).toBe(map);
  const {data,width,height}=map.image;
  expect(width*height).toBe(512*512);
  let n=0,m=0,deep=0,high=0;
  for(let i=0;i<data!.length;i+=4){
    if(data![i+2]<132){n++;deep+=data![i+3];}
    if(data![i+2]>219){m++;high+=data![i+3];}
  }
  expect(n).toBeGreaterThan(.02*width*height);
  expect(m).toBeGreaterThan(.25*width*height);
  expect(deep/n).toBeLessThan(high/m-25);
});

test('raises warning stones around the old footprint without crossing the eye',async()=>{
  const {G}=await import('../src/core/g');
  const {UzurTor}=await import('../src/boss/uzurTor');
  const {StrideStone,crownSeat}=await import('../src/render/strideStone');
  const before=G.terrain,rig=new SleeperRig(),u=new UzurTor();
  const fall=new StrideStone(rig,crownSeat(rig));
  const x=-106.4,z=-136.34;
  const floor=(a:number,b:number)=>-8.64+.25*(a-x)-.11*(b-z);
  G.terrain={heightAt:floor} as typeof G.terrain;
  try{
    u.state='fight';u.phase=2;
    const danger=u.hazards.add({shape:'circle',x,z,floorY:floor(x,z),r:5,delay:1.6,life:0,
      src:u.body,dmg:.2,percent:true,level:15,kind:'crush',fxKind:'stone_chips'});
    const stones=rig.root.getObjectByName('Uzur • loose plates')!;
    let clear=99,high=0;
    for(let i=0;i<=192;i++){
      danger.t=i/120;
      rig.root.position.set(15+i*.12,11,-139);
      rig.root.rotation.y=i*.004;
      fall.update(u);
      rig.root.updateMatrixWorld(true);
      const group=stones.children.filter(c=>c.visible) as THREE.Mesh[];
      expect(group).toHaveLength(6);
      for(const m of group){
        const sphere=m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld);
        const a=sphere.center;
        clear=Math.min(clear,Math.hypot(a.x-x,a.z-z)-sphere.radius);
        high=Math.max(high,a.y-floor(a.x,a.z));
      }
    }
    expect(clear).toBeGreaterThan(1.7);
    expect(high).toBeGreaterThan(8);
    danger.active=true;
    fall.update(u);
    expect(stones.visible).toBe(false);
  }finally{fall.dispose();G.terrain=before;}
});
