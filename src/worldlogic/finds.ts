import { G } from '../core/g';
import { findOpenGround, groundBelow, reachable, type Spot } from '../core/openGround';
import { EYE } from '../enemies/huntSites';
import { requestSave } from '../rpg/save';
import type { Collectibles } from '../quests/collectibles';
import type { CollectibleDef } from '../quests/types';
import type { Interactables } from './interact';
import { findModel } from '../world/dressing/finds';

export function findFooting(d:CollectibleDef):Spot|null {
  // The Choir Loft is the only item inside the dungeon. In the Skull
  // "underground" means through the jaw, above the outdoor terrain.
  const loft=d.id==='tablet_12';
  const {x,z}=d;
  const under=G.terrain.heightAt(x,z);
  const high=d.place==='mesa_top'||d.place==='high';
  const top=high?groundBelow(x,104,z,145):null;
  // A cast from the sky would put the shard on the brow above the socket.
  const y=loft?d.y!:d.id==='shard_11'?under+EYE.h:(top?.y??under);
  const accept=(p:Spot)=>loft?Math.abs(p.y-y)<1:p.y>under-5&&(!high||p.y>y-4);
  return findOpenGround(x,y,z,6,0,accept)??findOpenGround(x,y,z,11,6.75,accept);
}

export function fieldFinds(book:Collectibles,interact:Interactables) {
  const list=book.list().filter(d=>d.kind!=='vista');
  const scene=G.scene;
  const spots=list.map(d=>{
    const at=findFooting(d);
    const loft=d.id==='tablet_12';
    if(!at)return null;
    const present=()=>!book.isFound(d.id)&&!G.trials?.current&&!!G.dungeon?.inside===loft;
    const take=()=>{
      if(!present()||!book.collect(d.id))return false;
      G.events?.emit('fx:spawn',{kind:'pickup',x:at.x,y:at.y+.46,z:at.z,scale:1.12});
      requestSave();
      return true;
    };
    if(d.kind!=='shard')interact.add({id:d.id,...at,kind:d.kind==='tablet'?'rubbing':'dig',group:'find',
      radius:2.36,prompt:d.kind==='tablet'?'Take an echo rubbing':'Unearth '+d.name.toLowerCase(),enabled:present,onUse:take});
    return {d,at,present,take,mesh:null as ReturnType<typeof findModel>|null,heard:false};
  });
  return (dt:number)=>{
    const p=G.motor?.pos;
    if(!p)return;
    for(const s of spots){
      if(!s)continue;
      const {d,at}=s;
      const dist=(at.x-p.x)**2+(at.z-p.z)**2;
      if(dist>40**2||!s.present()){
        if(s.mesh)s.mesh.visible=false;
        s.heard=false;
        continue;
      }
      if(!s.mesh&&scene){
        s.mesh=findModel(d);
        s.mesh.position.set(at.x,at.y,at.z);
        s.mesh.updateMatrix();
        scene.add(s.mesh);
      }
      if(s.mesh)s.mesh.visible=true;
      if(dt<=0||G.player?.alive===false||G.motor?.state==='dead')continue;
      if(dist>18**2)s.heard=false;
      const height=Math.abs(at.y-p.y);
      if(dist>13**2||height>6)continue;
      if(!s.heard){
        G.audio?.play(d.kind==='cache'?'work_rope':d.kind==='shard'?'signal_ping':'town_chime',
          {...at,y:at.y+.52,pitch:d.kind==='shard'?1.29:.82,vol:.44});
        s.heard=true;
      }
      if(d.kind==='shard'&&dist<1.44**2&&height<1.81&&reachable(p,at)&&s.take()&&s.mesh)s.mesh.visible=false;
    }
  };
}
