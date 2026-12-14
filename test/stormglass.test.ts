import { expect, test } from 'vitest';
import { ShaderLib, type Material, type WebGLRenderer } from 'three';
import { makeBrute } from '../src/render/creatures/critters';

test.each(['base','rare','elite'])('%s stormglass keeps its fracture and circuit on the moving bone',kind=>{
  const v=makeBrute('golem',{elite:kind==='elite',rare:kind==='rare'});
  try {
    const g=v.mesh.geometry;
    const a=g.getAttribute('mineral'), skin=g.getAttribute('skinIndex');
    expect(a.count).toBe(g.getAttribute('position').count);
    const counts=new Map<string,number>();
    let frosted=0, rock=0;
    const found=new Set<number>();
    for(let i=0;i<g.index!.count;i++){
      const j=g.index!.getX(i);
      if(!Number.isFinite(a.getX(j)+a.getY(j)+a.getZ(j)+a.getW(j)))throw Error('Lost a facet');
      const name=v.bones[skin.getX(j)].name;
      if(a.getZ(j)>0)frosted++;
      if(a.getZ(j)<0)rock++;
      if(a.getW(j)===2) counts.set(name,(counts.get(name)??0)+1);
      found.add(a.getW(j));
    }
    expect(frosted).toBeGreaterThan(3000);
    expect(rock).toBeGreaterThan(1000);
    expect([...found].sort()).toEqual([0,1,2,3,4,5]);
    expect([...counts.keys()].sort()).toEqual(['fault_l','fault_r']);
    expect(counts.get('fault_l')).toBe(counts.get('fault_r'));
    const sh={uniforms:{},vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader} as any;
    (v.mesh.material as Material).onBeforeCompile(sh,{} as WebGLRenderer);
    const flow=sh.uniforms.uCircuit.value;
    const read=()=>{ v.update(1/60); return flow.toArray().slice(0,3); };
    for(const side of [-1,1]){
      Object.assign(v.pose,{beat:'prism_charge',action:'windup',actionT:.63,side,opening:0});
      expect(read()).toEqual([side,0,1]);
      Object.assign(v.pose,{action:'slam',actionT:.9});
      expect(read()).toEqual([side,0,0]);
      Object.assign(v.pose,{opening:1,action:'stagger'});
      expect(read()).toEqual([side,1,0]);
    }
    Object.assign(v.pose,{action:'die',dead:.25});
    expect(read()).toEqual([0,0,0]);
  } finally {v.dispose();}
});

test.each([-1,1])('the marked hand opens at the fork, closes at the strike and releases on its own side %i',side=>{
  const v=makeBrute('golem',{elite:true});
  const lead=side>0?'r':'l';
  const still=side>0?'l':'r';
  const pose=(action:'windup'|'slam',t:number)=>{
    Object.assign(v.pose,{beat:'prism_charge',action,actionT:t,side});
    for(let i=0;i<20;i++)v.update(1/60);
  };
  const angle=(tag:string,i:number)=>v.bones.find(b=>b.name==='grip_'+tag+i)!.rotation.x;
  try{
    expect(v.mesh.geometry.index!.count/3).toBeLessThan(16_000);
    pose('windup',.53);
    for(const i of [0,1,2]){
      expect(angle(lead,i)).toBeGreaterThan(.31);
      expect(angle(still,i)).toBeLessThan(-.13);
    }
    pose('windup',.992);
    for(const i of [0,1,2])expect(angle(lead,i)).toBeLessThan(-.77);
    pose('slam',.61);
    for(const i of [0,1,2]){
      expect(angle(lead,i)).toBeGreaterThan(.29);
      expect(angle(still,i)).toBeLessThan(-.13);
    }
  } finally {v.dispose();}
});
