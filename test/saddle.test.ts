import { expect,it } from 'vitest';
import { Matrix4, Scene, Vector3 } from 'three';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { PlayerRig } from '../src/entities/playerRig';
import { saddleFrame, saddleHeight } from '../src/entities/saddle';
import { makeCamel } from '../src/render/creatures/camel';
import { makeHumanEnemy, type HumanVisual } from '../src/render/humans';

function pilot(bare=false) {
  G.scene=new Scene();
  G.events=new Events();
  G.time={now:0,real:0,dt:0,rawDt:0,frame:0,scale:1};
  const m={pos:new Vector3(62,2,34),vel:new Vector3(),groundNormal:new Vector3(0,1,0),
    yaw:0,state:'external',stateTime:0,grounded:false,speed:0,surface:'sand',carve:0};
  G.motor=m as any;
  const body=makeCamel({seed:7001,saddled:!bare});
  body.root.position.set(62,0,34);
  G.scene.add(body.root);
  const mount={body,saddled:!bare,yaw:0,pos:body.root.position};
  const ride=G.camels={mounted:mount,saddleProgress:1};
  const player=new PlayerRig();
  player.anim.time=player.anim.idleSeed=0;
  const loops=G.scene.getObjectByName('Saddle · hand loops')!;
  const step=(dt:number)=>{
    G.time.now+=dt;
    m.stateTime+=dt;
    body.update(dt);
    player.update(dt);
  };
  return {m,player,body,step,ride,loops};
}

it.each([false,true])('moves the courier and the worked hem on the actual body bone, bare=%s',bare=>{
  const {m,player,step,body,loops}=pilot(bare);
  const inverse=new Matrix4(),v=new Vector3(),origin=new Vector3(),hand=new Vector3();
  let gap=0,worst=0,loose=0,clips=0;
  try{
    for(let i=0;i<136;i++){
      const angle=Math.sin(i*.054);
      body.root.rotation.y=m.yaw=angle;
      body.root.position.z=m.pos.z=34-i*.17;
      body.pose.speed=m.speed=10.2;
      body.pose.bank=.13*Math.cos(i*.07);
      body.pose.pitch=.179*Math.sin(i*.055);
      body.pose.mounted=true;
      step(1/60);
      expect(saddleFrame(body,inverse)).toBe(true);
      player.body.bones.hips.getWorldPosition(v);
      gap=Math.max(gap,Math.abs(v.y-origin.setFromMatrixPosition(inverse).y-.122));
      inverse.invert();
      expect(loops.visible).toBe(!bare);
      if(loops.visible){
        const pts=(loops as any).geometry.attributes.position;
        for(const [id,wrist] of [[0,player.handL],[1,player.handR]] as const) {
          const end=(id+1)*pts.count/2;
          wrist.getWorldPosition(hand);
          for(let j=end-6;j<end;j++)loose=Math.max(loose,v.fromBufferAttribute(pts,j).distanceTo(hand));
        }
      }
      const attr=player.cloak.mesh.geometry.attributes.position;
      // Every second vertex is a simulated particle. Check the interpolated
      // surface independently at all the other vertices.
      for(let j=33;j<attr.count;j++){
        v.fromBufferAttribute(attr,j).applyMatrix4(inverse);
        const d=saddleHeight(v.x,v.z,bare)-v.y;
        if(d>.001 && Math.floor(j/33)%2===0&&j%2===0)clips++;
        worst=Math.max(worst,d);
      }
    }
    if(process.env.SEAT_TRACE)console.log({bare,gap,clips,loose,worst});
    expect(gap).toBeLessThan(1e-5);
    expect(loose).toBeLessThan(.013);
    expect(clips).toBe(0);
    expect(worst).toBeLessThan(.00002);
  } finally {body.dispose();player.body.dispose();}
});

it.each([30,60,120])('crosses each flank without a one-frame change of origin at %i Hz',hz=>{
  for(const side of [-1,1])for(const leap of [false,true]){
    const {player,m,step,ride,loops,body}=pilot();
    const hip=player.body.bones.hips;
    const dt=1/hz;
    for(let i=0;i<hz;i++)step(dt);
    const prev=hip.getWorldPosition(new Vector3()),v=new Vector3();
    ride.saddleProgress=0;
    m.state=leap?'air':'ground'; m.grounded=!leap;
    let speed=0;
    for(let i=1;i<=.45*hz;i++){
      const t=i/hz;
      m.pos.set(62+side*(leap?2.2*t:1.5),leap?2+7.5*t-14*t*t:0,34);
      if(leap)m.vel.set(side*2.2,7.5-28*t,0);
      step(dt);
      expect(loops.visible).toBe(false);
      speed=Math.max(speed,hip.getWorldPosition(v).distanceTo(prev)*hz);
      prev.copy(v);
    }
    if(process.env.SEAT_TRACE)console.log({side,leap,hz,speed});
    expect(speed).toBeLessThan(14);
    expect(player.group.position.distanceTo(m.pos)).toBeLessThan(.0001);
    body.dispose();player.body.dispose();
  }
});

it('leaves a lift alone, and fits the two road riders in world units',()=>{
  const {player,ride,step,body,m,loops}=pilot();
  ride.saddleProgress=0;
  for(let i=0;i<60;i++)step(1/60);
  const v=new Vector3();
  expect(player.body.bones.hips.getWorldPosition(v).y-m.pos.y).toBeGreaterThan(.6);
  expect(loops.visible).toBe(false);
  body.dispose();player.body.dispose();
  for(const enemy of ['rider','rider_gilded']){
    const human=makeHumanEnemy(enemy) as HumanVisual;
    human.pose.mounted=true;
    human.pose.action='ride';
    for(let i=0;i<45;i++)human.update(1/60);
    expect(human.body.bones.hips.getWorldPosition(v).y).toBeCloseTo(.122,4);
    human.dispose();
  }
});
