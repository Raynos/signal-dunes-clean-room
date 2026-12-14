import { expect, it } from 'vitest';
import { Vector3, Scene, Mesh } from 'three';
import { flySaltKites, SaltKite, SALT_KITES, saltCloth } from '../src/world/dressing/saltKites';

const floor=(x:number,z:number)=>.16*x-.25*z;
const eye=new Vector3(),collar=new Vector3(0,.94,0);
const mat=saltCloth();

it('anchors every length of hemp at the metal collar even when the frame rolls',()=>{
  for(let i=0;i<SALT_KITES.length;i++){
    const k=new SaltKite(i,mat,floor),p=k.mesh.position;
    expect(p.y).toBeCloseTo(floor(p.x,p.z),7);
    const g=k.mesh.geometry;
    const xyz=g.getAttribute('position'),uv=g.getAttribute('uv'),dye=g.getAttribute('color');
    expect(uv.count).toBe(xyz.count);
    expect(dye.count).toBe(xyz.count);
    expect(g.index!.count/3).toBeLessThan(1600);
    let far=0,slip=0,spread=0;
    const rest=k.eye.clone();
    for(let t=0;t<68;t+=.71){
      k.update(t,Math.sin(t)*.9+1,0);
      slip=Math.max(slip,Math.abs(k.flight-collar.distanceTo(k.bridle)));
      spread=Math.max(spread,rest.distanceTo(k.eye));
      for(let j=0;j<xyz.count;j++){
        far=Math.max(far,eye.fromBufferAttribute(xyz,j).distanceTo(g.boundingSphere!.center));
      }
    }
    expect(spread).toBeGreaterThan(.4);
    expect(slip).toBeLessThan(.00001);
    expect(far).toBeLessThan(g.boundingSphere!.radius);
  }
});

it('rejoins the same wind on approach and across a time reset',()=>{
  const a=new SaltKite(2,mat,floor),b=new SaltKite(2,mat,floor);
  const pa=a.mesh.geometry.getAttribute('position'),pb=b.mesh.geometry.getAttribute('position');
  const same=()=>pa.array.every((value,i)=>pb.array[i]===value);
  for(let i=1;i<86;i++){
    a.update(i/60,1,0);
    b.update(i/60,1,1000000);
  }
  expect(same()).toBe(false);
  a.update(1.5,.6,6);
  b.update(1.5,.6,6);
  expect(same()).toBe(true);
  a.update(109,1,0);
  a.update(1.5,.6,50000);
  expect(same()).toBe(true);
});

it('shares a single patterned textile with no transparent sorting or extra silhouette passes',()=>{
  const scene=new Scene();
  const draw=flySaltKites(scene,floor);
  draw(new Vector3(13,1,150),0);
  const cloth=scene.children.map(x=>(x as Mesh).material);
  expect(cloth).toHaveLength(6);
  expect(new Set(cloth).size).toBe(1);
  expect(cloth[0]).toMatchObject({transparent:false,map:{generateMipmaps:true}});
  for(const item of scene.children)expect(item.castShadow&&item.receiveShadow).toBe(true);
});

// In the first pass the final tie ran diagonally across the skyline as
// the camera settled behind the courier after passing the Kettle String.
it('keeps the shore tether off both ends of the First Sight camera arm',()=>{
  const k=new SaltKite(5,mat,floor);
  const a=k.mesh.position,b=new Vector3();
  let shoulder=Infinity;
  // Full swept rectangle from the turn through the last stationary frame
  // of reel/wreck. Test both ends of the horizontal projection of the line.
  for(let i=0;i<140;i++){
    k.update(i*.67,i%2,0);
    b.addVectors(a,k.bridle);
    for(let j=0;j<=24;j++){
      const x=a.x+(b.x-a.x)*j/24,z=a.z+(b.z-a.z)*j/24;
      shoulder=Math.min(shoulder,Math.hypot(Math.max(0,x-15.3,6.9-x),Math.max(0,183.7-z,z-215.4)));
    }
  }
  expect(shoulder).toBeGreaterThan(9);
});
