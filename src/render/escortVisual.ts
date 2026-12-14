// The evacuation uses the same patched water wagon that breaks on the road.
// Local front = -Z. The wheel axle is the point shelter is tested against.
import * as THREE from 'three';
import { G } from '../core/g';
import { damp, smoothstep } from '../core/math';
import type { Escort } from '../mounts/escort';
import { Batch, makePropMaterial, M, S, sheetGeo, type AddOpts } from '../world/dressing/kit';
import { PAL, sack, crate, pot, lanternBody } from '../world/dressing/furniture';

const timber={color:PAL.wood,surf:S.WOOD,tint:.13};
const dark={color:PAL.woodDark,surf:S.WOOD,tint:.1};
const strap={color:0x582c1c,surf:S.CLOTH};
const bronze={color:0xaa783c,surf:S.METAL};
const iron={color:PAL.iron,surf:S.METAL};
const fibre={color:PAL.rope,surf:S.CLOTH,round:true};
const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);

function makeWagon(){
  const b=new Batch(307);
  for(let i=-3;i<=3;i++)b.box(i*.225,.735,0,.222,.078,2.96,timber);
  for(const d of [-1,1]) {
    b.beam(d*.66,.62,1.46,d*.569,.818,-1.32,.086,dark);
    for(let i=0;i<4;i++) {
      const z=1.3-i*.88;
      b.box(d*.822,.725,z,.091,.71,.096,dark);
      for(let j=0;j<3;j++) b.cyl(d*.884,.917+j*.147,z,.026,.023,.035,{...bronze,seg:5,rz:d*Math.PI*.5});
    }
    for(let i=0;i<3;i++) {
      b.box(d*.777,.819+i*.147,0,.068,.142,2.94,timber);
      b.box(0,.815+i*.147,d*1.415,1.51,.142,.051,timber);
    }
    b.box(d*.772,1.257,0,.096,.078,3.02,dark);
    for(const z of [-1.25,1.14]) {
      b.beam(d*.776,1.32,z,d*.84,2.11,z,.05,dark);
      b.beam(d*.84,2.11,z,0,2.53,z,.054,timber);
      b.beam(d*.84,2.14,z,d*.73,1.34,z+.25*d,.016,fibre);
    }
    b.beam(d*.84,2.11,-1.34,d*.84,2.11,1.26,.045,timber);
    // Quilt with a faded bib, a loose tasselled edge and visible lashing.
    b.add(sheetGeo(v(0,2.57,-1.41),v(0,2.57,1.31),v(d*.94,2.12,1.31),
      v(d*.94,2.12,-1.41),12,6,{sag:.13,stripes:[0x2d685e,0x9eb09a,4]}),null,{surf:S.CLOTH,double:true,sway:.09});
    b.add(sheetGeo(v(d*.94,2.12,-1.41),v(d*.94,2.12,1.31),v(d*.976,1.97,1.31),
      v(d*.976,1.97,-1.41),18,3,{sag:.05,scallop:.065,stripes:[0x8f3422,0xe2ba74,9]}),
      null,{surf:S.CLOTH,double:true,sway:.29});
    for (let i=0;i<4;i++){
      const z=-1.2+i*.74;
      b.beam(d*.94,2.12,z,d*.795,1.34,z+.22,.013,fibre);
      b.beam(d*.795,1.34,z+.22,d*.94,2.12,z+.42,.013,fibre);
    }
    b.box(d*.781,1.29,.9,.01,.112,.59,bronze);
  }
  b.beam(0,2.53,1.5,0,2.53,-1.58,.064,timber);
  b.beam(-1.13,.683,0,1.13,.683,0,.15,iron);
  for(let i=0;i<3;i++) {
    pot(b,-.31,.82,-.98+i*.86,2,1.16,i===2?PAL.clayPale:PAL.clay);
    b.beam(-.61,.96,-1.32+i*.86,-.48,1.58,-.96+i*.86,.026,fibre);
  }
  crate(b,.36,.812,.865,.62,.1);
  sack(b,.28,.836,-.16,1.15,1.3);
  sack(b,.38,.82,-.873,1.1,.4);
  b.beam(-.867,1.51,-1.26,-1.073,1.97,-1.26,.03,dark);
  lanternBody(b,-1.073,1.68,-1.26,.64);
  return b.build(makePropMaterial(),'Kettle String • water and salt');
}

function shafts(){
  // Pivot at the rail so a kneeling animal takes the harness with it.
  const b=new Batch(183);
  for(const d of [-1,1]) {
    b.beam(d*.569,0,0,d*.51,.242,-2.36,.086,dark);
    b.beam(d*.485,.243,-2.26,d*.295,.792,-2.05,.062,strap);
    for(let i=0;i<4;i++)b.beam(d*.514,.278,-2.142-i*.046,d*.514,.171,-2.142-i*.046,.023,fibre);
    b.beam(d*.547,.05,-.14,d*.404,.712,-2.23,.018,fibre);
  }
  return b.build(makePropMaterial(),'Swivelling shafts');
}

function rollingStock(){
  const b=new Batch(112);
  const rim=(x:number,r:number,t:number,o:AddOpts)=>{
    b.add(new THREE.TorusGeometry(r,t,6,26),M(x,0,0,Math.PI/2),o);
  };
  for(const side of [-1,1]){
    const x=side*1.03;
    rim(x,.604,.077,timber);
    rim(x,.659,.027,iron);
    rim(x+side*.039,.646,.023,bronze);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6, y=Math.cos(a), z=Math.sin(a);
      b.beam(x,0,0,x,y*.599,z*.599,.064,{...timber,t2:.041});
      b.beam(x,y*.485,z*.485,x,y*.564,z*.564,.072,dark);
    }
    b.cyl(x+side*.16,0,0,.15,.117,.32,{...dark,rz:side*Math.PI*.5,seg:10});
    b.cyl(x+side*.218,0,0,.106,.093,.085,{...bronze,rz:side*Math.PI*.5,seg:12});
    b.beam(x+side*.196,-.13,0,x+side*.196,.145,0,.031,iron);
  }
  return b.build(makePropMaterial(),'Nadi’s axle');
}

function trace(){
  const b=new Batch(659);
  b.cyl(1.9,-.27,-5.5,.036,.08,1.3,dark);

  for(let i=0;i<4;i++)b.cyl(1.9,.67+i*.046,-5.5,.076,.076,.042,{...fibre,seg:9});
  b.add(sheetGeo(v(1.9,1.04,-5.5),v(2.38,.926,-5.37),v(2.335,.744,-5.3),v(1.9,.886,-5.5),
    6,4,{sag:.06}),null,{color:PAL.saffron,surf:S.CLOTH,sway:.83,double:true});
  return b.build(makePropMaterial(),'Caught trace');
}

function freeEnd(){
  const b=new Batch(661);
  b.cyl(0,0,0,.026,.036,1,{...fibre,seg:8});
  for(let j=0;j<4;j++)b.cyl(0,.82+j*.035,0,.052,.055,.027,{...strap,seg:7});
  return b.build(makePropMaterial(),'Linen trace');
}

function wheelPin(){
  const b=new Batch(138);
  b.cyl(-.061,0,0,.169,.184,.163,{...bronze,rz:-Math.PI*.5,seg:10});
  b.add(new THREE.TorusGeometry(.198,.035,6,19),M(-.104,0,0,Math.PI/2),iron);
  b.beam(-.095,-.225,0,-.095,.242,0,.062,bronze);
  for(const s of [-1,1]){
    b.beam(-.091,.241,0,-.091,.311,s*.08,.053,bronze);
    b.add(sheetGeo(v(-.108,.01,0),v(-.115,.025,.126*s),v(-.164,-.36,.24*s),v(-.171,-.436,.14*s),
      3,7,{sag:.046}),null,{surf:S.CLOTH,sway:.34,double:true,color:s<0?0xfaa948:0x44b8ad});
  }
  return b.build(makePropMaterial(),'Nadi’s wheel pin');
}

export function escortVisual(){
  const root=new THREE.Group();
  let current:Escort|null=null;
  const up=v(0,1,0),line=v(0,0,0);
  let halter:THREE.Mesh,stake:THREE.Mesh,pin:THREE.Mesh;
  function end(mesh:THREE.Mesh,x:number,y:number,z:number,dx:number,dy:number,dz:number){
    mesh.position.set(x,y,z);
    line.set(dx-x,dy-y,dz-z);
    mesh.scale.y=line.length();
    mesh.quaternion.setFromUnitVectors(up,line.normalize());
    mesh.updateMatrix();
  }
  let frame:THREE.Mesh, wheels:THREE.Mesh, snag:THREE.Mesh, hitch:THREE.Mesh;
  return (dt:number)=>{
    const w:Escort|undefined=G.caravans?.wagon;
    const p=G.motor.pos;
    if(!w||G.dungeon?.inside||Math.hypot(p.x-w.wheel.x,p.z-w.wheel.z)>139){
      root.visible=false;
      return;
    }
    if(!frame) {
      frame=makeWagon();
      wheels=rollingStock();
      snag=trace();
      hitch=shafts();
      hitch.position.set(0,.818,-1.32);
      halter=freeEnd();stake=freeEnd();pin=wheelPin();
      root.add(frame,wheels,snag,hitch,halter,stake,pin);
      G.scene.add(root);
    }
    const {x,z,tx,tz}=w.wheel;
    const floor=(dx:number,dz:number)=>{
      const a=x-tz*dx+tx*dz,b=z+tx*dx+tz*dz;
      return G.terrain.heightAt(a,b)+(w.run?G.wakes?.heightAt?.(a,b)??0:0);
    };
    const l=floor(-1.03,0),r=floor(1.03,0);
    const bank=Math.atan2(r-l,2.06), pitch=Math.atan2(floor(0,1.55)-floor(0,-1.55),3.1);
    const y=(l+r)*.5;
    root.visible=true;
    root.position.set(x,current===w?damp(root.position.y,y,35,dt):y,z);
    root.rotation.set(pitch,Math.atan2(-tx,-tz),bank,'YXZ');
    current=w;
    wheels.position.y=.681;
    wheels.rotation.x=-w.distance/.68;
    wheels.updateMatrix();
    const event=G.happenings?.caravan;
    frame.rotation.z=-.0013*(100-(event?.condition??100));
    const leadHeight=floor(0,3.45)-y-3.45*Math.sin(pitch);
    hitch.rotation.x=Math.max(-.326,Math.min(.2,leadHeight/2.34-.308*w.shelter));
    hitch.updateMatrix();
    frame.rotation.x=.018*Math.sin(w.distance*6.8)*Math.min(w.speed,1)-w.shelter*.022;
    frame.updateMatrix();
    // Let go at the knot. The post stays in the sand as the team
    // moves, and the two free ends fall about their own anchors.
    snag.visible=halter.visible=stake.visible=!!event&&!w.run;
    if(snag.visible){
      const age=Math.max(0,event.traceAge??0), t=smoothstep(0,.33,age);
      const dip=Math.sin(Math.PI*t);
      snag.position.z=w.draw;
      snag.updateMatrix();
      end(halter,.45,1.09,-3.65,1.02-.44*t,.58-.39*t+.29*dip,-4.7+.85*t);
      end(stake,1.9,.77,-5.5+w.draw,1.02+.57*t,.58-.52*t+.12*dip,-4.7-.43*t+w.draw);
    }
    pin.visible=!!event?.repairs&&!w.run;
    if(pin.visible){
      const t=10-event.braced;
      const show=smoothstep(0,.18,t);
      const slide=.17*smoothstep(.15,.28,t)+.13*smoothstep(.5,.62,t);
      pin.position.set(-1.59+slide,.681,0);
      pin.scale.setScalar(.02+.98*show);
      pin.rotation.x=-.48*(1-smoothstep(.48,.67,t));
      pin.updateMatrix();
    }
  };
}
