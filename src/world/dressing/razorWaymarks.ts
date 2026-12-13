import * as THREE from 'three';
import { G } from '../../core/g';
import { RAZOR_WAYMARKS } from '../razorTrail';
import { lanternBody, PAL } from './furniture';
import { Batch, DUST, makePropMaterial, S, sheetGeo } from './kit';

const TIMBER = { color: 0x806044, color2: 0xa88c64, surf: S.WOOD, ground: null };
const HEMP = { color: 0xa48b66, color2: 0x5c483a, surf: S.WOOD, ground: null };
const COPPER = { color: 0x646153, color2: 0x937654, surf: S.METAL, ground: null };

interface Stake { x: number; z: number; h: number; yaw: number }

function stakeAt(mark: number, dx: number, dz: number, h: number, yaw: number): Stake {
  const { x, z } = RAZOR_WAYMARKS[mark];
  return { x: x + dx, z: z + dz, h, yaw };
}

function stake(b: Batch, mark: Stake, i: number): void {
  const { x, z, h, yaw } = mark;
  const gy = G.terrain.heightAt(x,z);
  b.frame(x,gy,z,yaw,() => {
    // The stone chocks and post heel follow the actual dune at each binding point.
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let k=0; k<4; k++) {
      const ax = Math.cos(k*1.57+i) * (.19 + k*.028), az = Math.sin(k*1.57+i) * (.23 + k*.032);
      const bed = G.terrain.heightAt(x+ax*cy+az*sy,z-ax*sy+az*cy)-gy;
      b.box(ax,bed-.045,az,.36-k*.033,.18+k%2*.047,.27+k*.033,{
        color:0xac9675,color2:0x877359,surf:S.STONE,ground:null,ry:k*.91+i*.38,rz:Math.sin(i+k)*.17,taper:.23,
      });
    }
    b.cyl(0,-.22,0,.046,.074,h+.26,{...TIMBER,seg:7,rz:-.033});
    b.beam(-.02,h-.25,-.04,.44,h-.19,-.04,.029,{...TIMBER,round:true});
    for (let k=0; k<3; k++) {
      b.cyl(.008,h-.31+k*.031,-.009,.060,.060,.023,{...HEMP,seg:8,rz:.23});
    }
    const pennant = sheetGeo(new THREE.Vector3(.03,h-.34,-.024),new THREE.Vector3(.82,h-.41,.036),
      new THREE.Vector3(.71,h-.68,.12),new THREE.Vector3(.08,h-.84,-.021),8,4,
      {sag:.057,scallop:.06,stripes:[0xd9c9a1,0xa6ac9e,5]});
    b.add(pennant,null,{surf:S.CLOTH,ground:null,double:true,sway:t=>Math.max(0,t)*.3});
    pennant.dispose();
    const ly = h-1.37;
    b.beam(-.028,ly+.42,.012,-.17,ly+.29,.34,.025,{...COPPER,round:true});
    b.beam(-.17,ly+.29,.34,-.17,ly+.21,.34,.012,{...COPPER,round:true});
    lanternBody(b,-.17,ly,.34,1.24);
    for (const dx of [-.087,.087]) for (const dz of [-.084,.084]) {
      b.beam(-.17+dx,ly-.012,.34+dz,-.17+dx*.86,ly+.23,.34+dz*.86,.012,{...COPPER,round:true});
    }
    b.box(-.17,ly+.09,.34,.235,.022,.231,{...COPPER,color:PAL.brass,center:true});
  });
}

export function buildRazorWaymarks(parent: THREE.Object3D): void {
  const groups = [
    ['Bone Road gate stake',[stakeAt(1,5,-3.2,2.63,-.46)]],
    ['Bone Road camp and low-sand pennants', [
      stakeAt(2,.4,3.9,2.82,-.58), {x:-127.6,z:32.8,h:2.52,yaw:-.59}, stakeAt(3,1.4,3.4,2.65,-.82),
    ]],
    ['Razor windward stakes', [
      stakeAt(4,-2.85,1.6,2.75,-.91), stakeAt(5,-4.5,.5,2.60,-.65),
      stakeAt(6,1.15,-2.45,2.66,-.52), stakeAt(6,-1.90,1.82,2.46,-.73),
    ]],
  ] as const;
  const material = makePropMaterial(DUST.sand);
  for (let i=0; i<groups.length; i++) {
    const [name, marks] = groups[i];
    const batch = new Batch(9037+i);
    marks.forEach((mark,index)=>stake(batch,mark,index));
    const mesh = batch.build(material,name);
    mesh.userData.sunCaster = true;
    parent.add(mesh);
  }
}
