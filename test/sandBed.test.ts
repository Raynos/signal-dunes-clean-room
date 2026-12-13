import { expect, test } from 'vitest';
import { Vector3 } from 'three';
import { sandCombs, sandMinerals } from '../src/render/sandBed';
import { buildHumanoid, OUTFITS } from '../src/entities/humanoidBody';
import { HumanoidAnimator, makeDrive } from '../src/entities/humanoidAnim';

test('the two sand surfaces have level average slope, occlusion and distinct grain', () => {
  for (const map of [sandCombs,sandMinerals]) {
    const tex=map();
    expect(tex).toBe(map());
    expect(tex.generateMipmaps).toBe(true);
    const { width, height, data: a }=tex.image;
    expect(width*height).toBe(512*512);
    const mean=[0,0,0,0];
    const lo=[255,255,255,255], hi=[0,0,0,0];
    for (let i=0;i<a.length;i++) {
      const c=i%4;
      mean[c]+=a[i]/(width*height);
      lo[c]=Math.min(lo[c],a[i]);
      hi[c]=Math.max(hi[c],a[i]);
    }
    for(let ch=0;ch<2;ch++)expect(Math.abs(mean[ch]-127.5)).toBeLessThan(.7);
    expect(hi[2]).toBe(255);
    expect(lo[2]).toBeLessThan(230);
    expect(hi[3]-lo[3]).toBeGreaterThan(150);
  }
});

test('both planted soles follow the supporting plane in all directions', () => {
  const rig=buildHumanoid(OUTFITS.wanderer,{unique:true,hero:true});
  const animator=new HumanoidAnimator(rig);
  animator.idleSeed=0;
  animator.time=0;
  const d=makeDrive();
  d.support=new Vector3();
  const boot=new Vector3(), pos=rig.mesh.geometry.attributes.position;
  for (const grade of [0,.28,.62])for(let i=0;i<16;i++) {
    d.support.set(Math.sin(i*Math.PI/8)*grade,1,Math.cos(i*Math.PI/8)*grade).normalize();
    for(let f=0;f<32;f++)animator.update(1/60,d);
    rig.group.updateMatrixWorld(true);
    let left=10, right=10;
    for(let j=0;j<pos.count;j++) {
      if(pos.getY(j)>.128)continue;
      rig.mesh.getVertexPosition(j,boot).applyMatrix4(rig.mesh.matrixWorld);
      const distance=boot.dot(d.support);
      if (pos.getX(j)<0) left=Math.min(left,distance);
      else right=Math.min(right,distance);
    }
    if(process.env.BOOT_TRACE)console.log(grade,i,left,right);
    expect(Math.max(Math.abs(left),Math.abs(right))).toBeLessThan(.015);
  }
});
