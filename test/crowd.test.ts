import { describe,expect,test } from 'vitest';
import { OrthographicCamera, PerspectiveCamera, Scene, WebGLRenderer, MeshDepthMaterial, Group } from 'three';
import { buildHumanoid, OUTFITS } from '../src/entities/humanoidBody';
import { B, MeshBuilder } from '../src/entities/humanoidKit';
import { panel } from '../src/entities/tailor';
import { Clatter } from '../src/render/creatures/clatter';
import { crowdDetail,reducedSkin } from '../src/render/crowd';

describe('distant skin',()=>{
  test('a shadow uses the live pose but restores the full costume before the eye draw',()=>{
    const hero=buildHumanoid(OUTFITS.wanderer,{hero:true});
    const scene=new Scene(), eye=new PerspectiveCamera(60,1,.1,400);
    const sun=new OrthographicCamera(-34,34,34,-34,1,260), material=new MeshDepthMaterial();
    scene.add(hero.group);
    eye.position.z=5;
    const mesh=hero.mesh, g=mesh.geometry, original=g.index!;
    const args=[{} as WebGLRenderer,mesh,eye,sun,g,material,new Group()] as const;
    try {
      crowdDetail(scene,eye,804);
      for(let i=0;i<2;i++) {
        mesh.onBeforeShadow(...args);
        expect(g.index!.count).toBeLessThan(original.count*.7);
        expect(mesh.geometry).toBe(g);
        mesh.onAfterShadow(...args);
        expect(mesh.geometry.index).toBe(original);
      }
      mesh.onBeforeShadow(...args);
      const desktop = g.index!.count;
      mesh.onAfterShadow(...args);
      crowdDetail(scene,eye,804,true);
      mesh.onBeforeShadow(...args);
      expect(g.index!.count).toBeLessThan(desktop);
      expect(g.attributes.skinWeight).toBe(mesh.geometry.attributes.skinWeight);
      mesh.onAfterShadow(...args);
      expect(mesh.geometry.index).toBe(original);
      expect(mesh.geometry.drawRange.count).toBe(Infinity);
    }finally{material.dispose();hero.dispose();}
  });
  test('a distant moving shadow gets a shorter phone index and leaves the visible costume alone',()=>{
    const porter=buildHumanoid(OUTFITS.villager);
    const scene=new Scene(), eye=new PerspectiveCamera(60,1,.1,400);
    const sun=new OrthographicCamera(-34,34,34,-34,1,260), material=new MeshDepthMaterial();
    scene.add(porter.group);
    const mesh=porter.mesh, source=mesh.geometry;
    const cast=(phone:boolean,lens:OrthographicCamera|PerspectiveCamera=sun)=>{
      crowdDetail(scene,eye,520,phone);
      const g=mesh.geometry, index=g.index!;
      const args=[{} as WebGLRenderer,mesh,eye,lens,g,material,new Group()] as const;
      mesh.onBeforeShadow(...args);
      const shadow=g.index!;
      expect(g.getAttribute('skinWeight')).toBe(source.getAttribute('skinWeight'));
      expect(g.getAttribute('skinIndex')).toBe(source.getAttribute('skinIndex'));
      mesh.onAfterShadow(...args);
      expect(mesh.geometry.index).toBe(index);
      return {index,shadow};
    };
    try{
      eye.position.z=32;
      const desktop=cast(false), mobile=cast(true);
      expect(mobile.index).toBe(desktop.index);
      expect(mobile.index.count).toBeLessThan(15000);
      expect(mobile.shadow.count).toBeLessThan(mobile.index.count*.55);
      expect(mobile.shadow.count).toBeGreaterThan(1500);
      expect(cast(true,eye).shadow).toBe(mobile.index);
      expect(cast(true).shadow).toBe(mobile.shadow);
      eye.position.z=4;
      const full=cast(true);
      expect(full.index).toBe(source.index);
      expect(full.shadow.count).toBeGreaterThan(mobile.index.count);
    }finally{material.dispose();porter.dispose();}
  });
  test('coarsens the existing skin without touching the bind samples or collapsing across moving joints',()=>{
    const actor=new Clatter();
    try {
      const g=actor.mesh.geometry;
      const reduced=reducedSkin(g,.123);
      expect(reduced.index!.count).toBeLessThan(.48*g.index!.count);
      expect(reduced.attributes.skinIndex).toBe(g.attributes.skinIndex);
      expect(reduced.attributes.skinWeight).toBe(g.attributes.skinWeight);
      expect(reduced.attributes.valve).toBe(g.attributes.valve);
      const a=reduced.index!.array;
      let valid=true;
      for(let i=0;i<a.length;i+=3){
        if(a[i]===a[i+1]||a[i]===a[i+2]||a[i+1]===a[i+2])valid=false;
      }
      expect(valid).toBe(true);
    }finally{actor.dispose();}
  });
  test('a distant porter can lose subpixel seams without cutting the lead or a face in dialogue',()=>{
    const porter=buildHumanoid(OUTFITS.villager),hero=buildHumanoid(OUTFITS.wanderer,{hero:true});
    const scene=new Scene(), camera=new PerspectiveCamera(60,1,.1,400);
    scene.add(porter.group,hero.group);
    const source=porter.mesh.geometry, player=hero.mesh.geometry;
    const move=(z:number)=>{
      camera.position.z=z;
      crowdDetail(scene,camera,600);
      return porter.mesh.geometry;
    };
    try{
      expect(move(9.99)).toBe(source);
      const mid=move(11);
      expect(mid.index!.count).toBeLessThan(source.index!.count*.7);
      expect(mid.attributes.skinIndex).toBe(source.attributes.skinIndex);
      expect(mid.attributes.aFin).toBe(source.attributes.aFin);
      expect(move(9.9)).toBe(mid);
      expect(move(8.31)).toBe(source);
      const street=move(18.5);
      expect(street.index!.count).toBeLessThan(mid.index!.count);
      expect(hero.mesh.geometry).toBe(player);
      expect(move(1)).toBe(source);
    }finally{porter.dispose();hero.dispose();}
  });
  test('keeps both sides of a two-millimetre hem when their grid cells overlap',()=>{
    const cloth = new MeshBuilder();
    const layer = (depth: number, flip: boolean) => panel(cloth, 24, 12, (u,v) => ({
      p: [120*u, 60*v, depth], pin: B.thighL, col: flip ? 0x263753 : 0x6085aa,
    }), false, flip);
    layer(0, false);
    const liner = layer(2, true);
    const full = cloth.build();
    full.userData.tailored = true;
    const seam = reducedSkin(full,.014);
    try {
      const indices = seam.index!.array;
      expect(indices.length).toBeLessThan(full.index!.count*.6);
      expect(indices.some(vertex=>vertex < liner)).toBe(true);
      expect(indices.some(vertex=>vertex >= liner)).toBe(true);
      for(let i=0;i<indices.length;i+=3) {
        const outside = indices[i] < liner;
        expect(indices[i+1] < liner).toBe(outside);
        expect(indices[i+2] < liner).toBe(outside);
      }
    } finally {
      seam.dispose();
      full.dispose();
    }
  });
  test('the street pattern joins both sides of the hem and leaves intervening parts intact',()=>{
    const m = new MeshBuilder();
    m.street = [];
    const parts: number[][] = [];
    const stud = (x: number) => {
      const start = m.idx.length;
      m.blob([x, 1, 0], .018, .01, .009, 0x6b727f, B.spine);
      parts.push(m.idx.slice(start));
    };
    const hem = (flip: boolean) => panel(m, 13, 7, (u, v) => ({
      p: [120 * Math.cos(u * 2 * Math.PI), 410 + v * 390, 104 * Math.sin(u * 2 * Math.PI)],
      col: 0x6f6231, pin: [B.spine, B.thighL, v],
    }), true, flip);
    stud(-.04);
    const front=hem(false);
    stud(0);
    const back=hem(true);
    stud(.04);
    const full=m.build();
    const stride=13*8;
    try {
      const street=Array.from(full.userData.street as Uint16Array);
      const band=(first:number)=>street.filter(i=>i>=first&&i<first+stride);
      expect(street.filter(i=>i<front||i>=back+stride||(i>=front+stride&&i<back))).toEqual(parts.flat());
      const outside=band(front),inside=band(back);
      expect(outside).toHaveLength(7*4*6);
      expect(outside).toContain(front+7*13);
      expect(outside.slice(36,42)).toContain(front);
      for (let i=0;i<outside.length;i+=3) {
        expect(inside.slice(i,i+3).map(k=>k-back)).toEqual([outside[i],outside[i+2],outside[i+1]].map(k=>k-front));
      }
    } finally { full.dispose(); }
  });
  test('the lens restores original geometry and respects a new outfit',()=>{
    const scene=new Scene(), cam=new PerspectiveCamera(60,1,.1,2000);
    const subject=new Clatter();
    scene.add(subject.root);
    try {
      const mesh=subject.mesh, original=mesh.geometry;
      cam.position.z=154;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).not.toBe(original);
      const far=mesh.geometry;
      cam.position.z=34;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).not.toBe(far);
      cam.position.z=8;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).toBe(original);
      const replacement=original.clone();
      cam.position.z=154;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).toBe(far);
      mesh.geometry=replacement;
      crowdDetail(scene,cam,520);
      cam.position.z=0;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).toBe(replacement);
      replacement.dispose();
    }finally{subject.dispose();}
  });
});
