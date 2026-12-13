import { describe, expect, test } from 'vitest';
import { Matrix4, Scene, Vector3 } from 'three';
import { Events } from '../src/core/events';
import { G } from '../src/core/g';
import { B, BONE_NAMES, OUTFITS, buildHumanoid, heroOutfit, humanoidGeometry } from '../src/entities/humanoidBody';
import { HumanoidAnimator, makeDrive } from '../src/entities/humanoidAnim';
import { PlayerRig } from '../src/entities/playerRig';
import { U } from '../src/render/atmosphere';

describe('the face and clothing share the moving body', () => {
  test('all five worn tiers, the helmets, wrapped faces and hoods carry finite weights and real eye motion', () => {
    const outfits = [1,2,3,4,5].map(heroOutfit).concat(Object.values(OUTFITS));
    for(const [i,o] of outfits.entries()) {
      const g=humanoidGeometry(o,i<5), a=g.attributes;
      const used=new Set<number>();
      let broken=0, lights=0;
      for(let j=0;j<a.position.count;j++) {
        const s=4*j;
        let sum=0;
        for(let k=0;k<4;k++) {
          const joint=a.skinIndex.array[s+k], weight=a.skinWeight.array[s+k];
          if(joint>=BONE_NAMES.length||weight<0)broken++;
          if(weight>.1)used.add(joint);
          sum+=weight;
        }
        if(!Number.isFinite(sum)||Math.abs(1-sum)>1e-5)broken++;
        if(a.aFin.getX(j)===5) lights++;
      }
      for(const attr of Object.values(a))if(!attr.array.every(Number.isFinite))broken++;
      expect(broken).toBe(0);
      expect(g.index!.array.every(n=>n<a.position.count)).toBe(true);
      expect(lights).toBeGreaterThan(60);
      for(const bone of [B.jaw,B.browL,B.browR,B.lidL,B.lidR,B.irisL,B.irisR])expect(used.has(bone)).toBe(true);
    }
  });

  test('a glance anticipates the turn, the jaw moves in speech and a blink closes then reopens',()=>{
    const body=buildHumanoid(OUTFITS.wanderer,{hero:true}), b=body.bones;
    const anim=new HumanoidAnimator(body), d=makeDrive();
    anim.time=anim.idleSeed=0;
    d.lookYaw=.8;
    anim.update(1/60,d);
    expect(b.irisL.position.x).toBeLessThan(-.0009);
    expect(b.head.rotation.y).toBeLessThan(.08);
    d.action='n_talk';
    let min=1,jaw=0;
    for(let i=1;i<=162;i++){
      d.actionT=i/60;
      anim.update(1/60,d);
      min=Math.min(min,b.lidR.scale.y);
      jaw=Math.max(jaw,-b.jaw.rotation.x);
      expect(b.irisL.position.x).toBe(b.irisR.position.x);
    }
    expect(min).toBeLessThan(.02);
    expect(b.lidR.scale.y).toBeGreaterThan(.86);
    expect(jaw).toBeGreaterThan(.055);
    expect(b.head.rotation.y).toBeGreaterThan(.15);
    body.dispose();
  });

  test.each([30,60,120])('scarves stay behind the face through a turn, roll, sprint and camera jump at %i Hz',hz=>{
    G.scene=new Scene();
    G.events=new Events();
    const wind=U.uWind.value.clone();
    try {
      const rig=new PlayerRig();
      rig.anim.time=rig.anim.idleSeed=0;
      const {bones}=rig.body, inv=new Matrix4(), v=new Vector3();
      let clips=0,maxLength=0;
      for(let i=1;i<=hz*3;i++){
        const t=i/hz, d=rig.drive;
        U.uWind.value.set(Math.cos(t*2),1,Math.sin(t*2),.6);
        rig.group.position.set(t>2?111:0,0,-t*6);
        rig.group.rotation.y=t*Math.PI*1.5;
        d.mode=t<1.34||t>1.78?'ground':'dodge';
        d.speed=t>2.5?0:7;
        d.modeT=t-1.34;
        d.turn=4.7;
        rig.anim.update(1/hz,d);
        (rig as any).dress(1/hz,t,true);
        inv.copy(bones.head.matrixWorld).invert();
        for (const sheet of [rig.scarfA,rig.scarfB]) {
          const p=sheet.mesh.geometry.attributes.position;
          for(let j=0;j<p.count;j++) {
            v.fromBufferAttribute(p,j).applyMatrix4(inv);
            if(Math.abs(v.x)<.09&&v.z<.035&&v.y>-.02&&v.y<.21)clips++;
            maxLength=Math.max(maxLength,v.length());
          }
        }
      }
      expect(clips).toBe(0);
      expect(maxLength).toBeLessThan(1.12);
    } finally { U.uWind.value.copy(wind); }
  });
});
