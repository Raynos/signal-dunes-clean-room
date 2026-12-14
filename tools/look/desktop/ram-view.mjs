// Observe the active game after rendering. The mounted aim and the
// collision query use the same world space. Never route a command back.
export function install() {
  const g=G;
  if(window.__sdRamView)throw Error('Already observing this rematch.');
  const dir=new g.THREE.Vector3(),eye=new g.THREE.Vector3();
  const rows=[];
  const rock=col=>g.uzur.plateOf.has(col.handle);
  const ray={origin:eye,dir};
  const cast=(p,distance)=>{
    ray.origin=p;
    const h=g.physics.castRay(ray,distance,true,undefined,undefined,undefined,undefined,rock);
    return h ? [g.uzur.plateOf.get(h.collider.handle)?.bone,h.timeOfImpact] : null;
  };
  let missed=0;
  const observe=()=>{
    // A memory can rebuild the mount and the mountain behind the fade.
    const s=g.singer,u=g.uzur,c=g.camera;
    if(!s?.riding||u?.state!=='fight'||g.paused)return;
    const feet=g.motor.pos;
    eye.copy(feet);eye.y+=1.63;
    c.getWorldDirection(dir);
    const near=cast(c.position,18),atEye=cast(eye,.01),atBoot=cast(feet,.01);
    const row={t:g.time.now,frame:g.time.frame,dt:g.time.dt,phase:u.phase,move:u.move,rams:u.log.rams,
      fp:g.cam.fpBlend,near,atEye,atBoot,look:[g.cam.yaw,g.cam.pitch],
      p:feet.toArray(),eye:c.position.toArray(),q:c.quaternion.toArray(),fov:c.fov,head:s.headPos.toArray(),
      recoil:u.bearing.feet.map(f=>f.recoil),weight:u.recoil.weight.slice(),fall:u.bearing.feet.map(f=>f.fall)};
    if(near||atEye||atBoot||u.contacts.some(p=>p.distanceToSquared(feet)<45**2)){
      row.root=u.root.toArray();
      row.angles=[u.pitch,u.yaw,u.roll];
      row.pose=structuredClone(u.final);
      row.sections=s.segments.slice(0,6).map(k=>k.pos.toArray());
      row.moveT=u.moveT;
      row.heading=s.heading;
      row.contacts=u.contacts.map(v=>v.toArray());
      row.bank=s.bank;
      row.speed=s.speed;
      row.hp=u.cores.map(k=>k.hp);
    }
    if(rows.length===360){rows.shift();missed++;}
    rows.push(row);
  };
  g.stage.end.push(observe);
  window.__sdRamView=stop=>{
    if(stop){
      const j=g.stage.end.indexOf(observe);
      if(j>=0)g.stage.end.splice(j,1);
      delete window.__sdRamView;
    }
    return {rows:rows.splice(0),missed};
  };
}

export async function watchRam(d){
  await d.page.eval('('+install.toString()+')()');
  return async stop=>{
    const batch=await d.page.eval('window.__sdRamView('+!!stop+')');
    for(const frame of batch.rows)d.log('mounted',frame);
    if(stop)d.log('mounted-end',{missed:batch.missed},true);
  };
}
