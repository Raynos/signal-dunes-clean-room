import * as THREE from 'three';
import { CantorPose } from '../../combat/duelPose';
import { Beast, cachedModel, ramp } from './beastKit';
import { choirRig as rig, buildChoir, keySeats } from './carillon';
import { replaceChunk } from '../air';

const V=THREE.Vector3, basis=new THREE.Matrix4();
const xAxis=new V(), yAxis=new V(), zAxis=new V(), plane=new V(0,0,1);
const elbow=new V(), pole=new V(), aim=new V(), shoulder=new V(), along=new V(), stick=new V();
const side=new V(), tip=new V(), H=new V();

// Local +Y travels up the casting. Roll it toward the viewer on the
// authored plane. No twist ambiguity when the baton turns through vertical.
function frame(b:THREE.Bone, direction:THREE.Vector3, back=plane){
  yAxis.copy(direction).normalize();
  xAxis.crossVectors(yAxis,back);
  if(xAxis.lengthSq()<1e-5) xAxis.set(1,0,0).addScaledVector(yAxis,-yAxis.x);
  xAxis.normalize(); zAxis.crossVectors(xAxis,yAxis).normalize();
  b.quaternion.setFromRotationMatrix(basis.makeBasis(xAxis,yAxis,zAxis));
}

function span(b:THREE.Bone, from:THREE.Vector3, to:THREE.Vector3) {
  b.position.copy(from);
  along.subVectors(to,from);
  b.scale.y=along.length();
  frame(b,along);
}

// Keep the last planted heel in world space. A short turn on the spot
// leads with the outside foot. The dash can outrun a step, in which
// case the shoes skim the ground inside the flared hem.
class Footwork {
  private last=new V();
  private sample=[new V(),new V()];
  private land=[new V(),new V()];
  private turn=[0,0];
  private from=new V();
  private to=new V();
  private startYaw=0;
  private endYaw=0;
  private age=0;
  private free=-1;
  private previous=0;
  private length=.22;
  private ready=false;
  update(dt:number,root:THREE.Group,shoes:THREE.Bone[],drop:number){
    root.updateWorldMatrix(true,false);
    const pos=H.setFromMatrixPosition(root.matrixWorld);
    const m=root.matrixWorld.elements;
    const a=Math.atan2(m[8],m[10]), velocity=side.subVectors(pos,this.last).setY(0);
    const d=velocity.length();
    const speed=d/Math.max(.001,dt);
    velocity.multiplyScalar(1/Math.max(.001,d));
    const snap=!this.ready||d>.84||speed>7.2||drop>1.24;
    let next=-1, far=.14;
    for(let i=0;i<2;i++) {
      const s=2*i-1;
      const target=this.sample[i].set(.313*s,0,-.312+.075*s).applyMatrix4(root.matrixWorld);
      if(snap) {
        this.land[i].copy(target);
        this.turn[i]=a;
        this.free=-1;
      } else {
        const score=this.land[i].distanceTo(target)+.38*(1-Math.cos(this.turn[i]-a))+(i===this.previous?0:.057);
        if(score>far){far=score;next=i;}
      }
    }
    if(this.free<0&&next>=0){
      this.free=this.previous=next;
      this.age=0;
      this.length=THREE.MathUtils.clamp(.29-.064*speed,.112,.261);
      this.from.copy(this.land[next]);
      this.to.copy(this.sample[next]).addScaledVector(velocity,Math.min(.337,speed*this.length*1.36));
      this.startYaw=this.turn[next];
      this.endYaw=this.startYaw+Math.atan2(Math.sin(a-this.startYaw),Math.cos(a-this.startYaw));
    }
    this.age+=dt;
    const t=ramp(this.age,0,this.length);
    for(let i=0;i<2;i++) {
      const s=2*i-1, shoe=shoes[rig.feet[i]],heel=this.land[i];
      const lift=this.free===i?Math.sin(t*Math.PI):0;
      if(this.free===i){
        heel.lerpVectors(this.from,this.to,t);
        this.turn[i]=this.startYaw+t*(this.endYaw-this.startYaw);
      }
      const target=this.sample[i];
      // A step must stay connected under a sudden switch of attack.
      if(heel.distanceToSquared(target)>.059)heel.sub(target).setLength(.242).add(target);
      root.worldToLocal(shoe.position.copy(heel));
      const angle=this.turn[i]-a;
      const yaw=THREE.MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.225,.225)-.087*s;
      shoe.rotation.set(lift*.136,yaw,0,'YXZ');
      shoe.position.y=.064*lift;
      const travel=shoe.position.z+.313;
      shoe.position.x=s*THREE.MathUtils.clamp(s*shoe.position.x,.247,.477);
      shoe.position.z=THREE.MathUtils.clamp(travel,-.107,.113)-.305;
      shoe.position.addScaledVector(tip.set(Math.sin(yaw),0,Math.cos(yaw)),.313);
    }
    if(t>=.9999)this.free=-1;
    this.ready=true;
    this.last.copy(pos);
  }
}

// Four coplanar keys slide into the bezel. Read the opening directly
// from the attack, so a hit cannot be valid before the colour arrives.
export class Conductor extends Beast {
  readonly score=new CantorPose();
  readonly song={value:new THREE.Vector4()};
  private feet=new Footwork();
  private lastSink=0;
  private motion=new Float32Array(6);
  private velocity=new Float32Array(6);
  constructor(scale=1) {
    super(cachedModel('cantor:voice',buildChoir),scale);
    this.mesh.boundingSphere=new THREE.Sphere(new V(0,2.3,0),6);
    bronze(this.mesh.material as THREE.MeshStandardMaterial,this.song);
    this.animate(0);
  }

  protected animate(dt:number){
    const p=this.pose, q=this.score.solve(p), b=this.bones;
    const stage=p.beat, time=this.t, cue=p.telegraph, ready=p.opening??0;
    const fall=p.dead<0?0:ramp(p.dead,.05,1.56);
    const breath=Math.sin(time*2.9+.7)*.025;
    const sink=q.sink+fall*1.5, dy=breath-sink, chest=b[rig.coat];
    const rolling=.026*Math.sin(this.t*1.68);
    const voice=p.broken??0;
    const voiceAge=(p.progress??0)*4-voice+1;
    const pulse=stage==='crescendo'&&p.gesture==='windup'&&voice>0?1-ramp(voiceAge,.08,.96):0;
    this.song.value.set(ready,q.anchor+1,voice,pulse);
    chest.position.set(0,2.55+dy,0);
    chest.rotation.set(-fall*.58,0,rolling);
    this.feet.update(dt,this.root,b,sink);
    const hem=b[rig.skirt];
    hem.scale.set(1+.18*sink,1+dy/2.05,1+.195*sink);
    hem.rotation.y=.028*Math.sin(time*1.48)+p.aimYaw*.19;
    const mask=b[rig.head];
    mask.position.set(.028*Math.sin(time*1.83),3.601+dy,-.262-.06*sink-.42*fall);
    mask.rotation.set(-.08+p.aimPitch*.27+.14*cue-.19*sink,p.aimYaw*.52,rolling*.62);
    const crown=b[rig.collar];
    crown.position.set(0,3.55+dy,.08);
    crown.rotation.set(.055-.21*sink,p.aimYaw*.14,rolling*.52);
    const socket=b[rig.socket];
    socket.position.copy(q.chest);
    socket.position.y-=fall*1.5;
    for(let i=0;i<4;i++){
      const leaf=b[rig.leaves[i]], a=i*.5*Math.PI;
      leaf.position.set(ready*.21,ready*.21,ready*.033-.002*i).applyAxisAngle(yAxis.set(0,0,1),a);
      leaf.position.add(socket.position);
      leaf.rotation.z=a+.05*ready;
    }
    // A weight overshoots once on the drop. Bounded substeps keep it
    // stable during slow frames and after returning from a pause.
    const kick=THREE.MathUtils.clamp(sink-this.lastSink,-.2,.2);
    this.lastSink=sink;
    for(let i=0;i<6;i++){
      const k=b[rig.tails[i]];
      k.position.fromArray(keySeats[i]).multiply(hem.scale).applyQuaternion(hem.quaternion);
      this.velocity[i]+=kick*(2.18+i*.23);
      const force=.081*Math.sin(time*2.84+i*.7)+Math.min(1,this.spd/3)*.32;
      for(let left=Math.min(.1,dt);left>0;left-=1/90) {
        const h=Math.min(left,1/90);
        this.velocity[i]+=((force-this.motion[i])*(39+3*i)-this.velocity[i]*3.1)*h;
        this.motion[i]+=this.velocity[i]*h;
      }
      k.rotation.set(.28+this.motion[i],i<3?.57:-.57,(i<3?-1:1)*(.23+.043*(i%3))+.49*this.motion[i]);
    }

    const wand=b[rig.baton];
    stick.subVectors(q.tip,q.wrist[3]).normalize();
    for(let i=0;i<4;i++){
      const a=rig.arms[i], upper=b[a.upper], fore=b[a.fore], hand=b[a.palm], fingers=b[a.digits], hook=b[a.loop];
      const s=i%2?1:-1, high=i<2, bearer=i===3;
      shoulder.set(s*(high?.586:.526),(high?3.10:2.18)+dy,high?-.05:-.103);
      H.copy(q.wrist[i]);
      if(fall)H.lerp(tip.set(s*(high?1.14:.69),.25,-(high?.63:1.02)),fall);
      // The upper elbows rise clear of the lower pair. The lower arms
      // rest under the wrist line. Solve both segments together.
      aim.subVectors(H,shoulder);
      const d=aim.length(); aim.normalize();
      pole.set(s*.746,high?.027:-.78,high?.83:.64);
      pole.addScaledVector(aim,-pole.dot(aim)).normalize();
      const reach=high?.966:1.022;
      const arch=Math.sqrt(Math.max(.075,reach*reach-d*d*.25));
      elbow.copy(shoulder).lerp(H,.49).addScaledVector(pole,arch);
      span(upper,shoulder,elbow);
      span(fore,elbow,H);
      hand.position.copy(H);
      const close=stage==='crescendo' ? 1-ramp(q.sink,.03,.56):0;
      if(bearer) {
        // The palm folds over the shaft. The annulus at 2.1 m meets
        // the projected floor ring on exactly the same score frame.
        wand.position.copy(H);
        frame(wand,stick);
        hand.quaternion.copy(wand.quaternion);
        hand.rotateZ(.5*Math.PI);
      } else {
        side.set(s*(.86-.42*close),high?.61+.42*cue:.17+.48*cue,-.193-.55*close);
        side.lerp(aim,.26);
        frame(hand,side);
        hand.rotateY(s*(high?.35:1.01));
      }
      fingers.position.set(0,bearer?.052:.158,bearer?.092:0).applyQuaternion(hand.quaternion).add(H);
      fingers.quaternion.copy(hand.quaternion);
      fingers.rotateX(bearer?-.17:-.07+.16*Math.sin(time*2+i*2)-.59*close+.095*cue);
      hook.position.copy(H);
      hook.quaternion.copy(hand.quaternion);
      const free=q.anchor===i;
      hook.scale.setScalar(free?1.21:.68);
      if(free) hook.quaternion.identity();
      else hook.rotateX(Math.PI*.5);
    }
    this.root.updateWorldMatrix(true,true);
  }
}

// Hammered copper, lacquer and cut enamel share the same skinned draw.
// Reflections follow the vertical chimes of the vault instead of open sky.
function bronze(mat:THREE.MeshStandardMaterial,song:{value:THREE.Vector4}) {
  const prev=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+':choir';
  mat.onBeforeCompile=(sh,r)=>{
    prev.call(mat,sh,r);
    sh.uniforms.uSong=song;
    sh.vertexShader='attribute vec2 aBell;\nvarying vec2 vBell;\n'+
      replaceChunk(sh.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\nvBell=aBell;');
    sh.fragmentShader='uniform vec4 uSong;\nvarying vec2 vBell;\n'+sh.fragmentShader;
    sh.fragmentShader=replaceChunk(sh.fragmentShader,'#include <roughnessmap_fragment>',/* glsl */ `
      #include <roughnessmap_fragment>
      diffuseColor.rgb=clamp(diffuseColor.rgb,.0001,1.);
      float bellMetal=1.-smoothstep(.1,.46,abs(vBell.x-1.));
      float bellIvory=smoothstep(1.51,1.9,vBell.x);
      vec3 rest=vRest;
      float castMetal=smoothstep(.017,.14,diffuseColor.r-diffuseColor.b);
      // Woven lozenges on outer pleats. Preserve the coarser course
      // when the individual diagonal threads have gone subpixel.
      float thread=atan(rest.x,-rest.z+.05)*10.1859;
      float hem=rest.y*7.3+.07*sin(thread*5.);
      float motif=abs(abs(fract(thread)-.5)+abs(fract(hem)-.5)-.4);
      float sharp=1.-smoothstep(.09,.45,max(fwidth(thread),fwidth(hem)));
      float textile=(1.-min(1.,vBell.x))*(1.-castMetal);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.36,.15),textile*sharp*.112*(1.-smoothstep(.021,.075,motif)));
      float polish=smoothstep(.25,.58,bnA.g+.27*(bnC.r-.5));
      diffuseColor.rgb*=1.+(.22*bnC.r+.23*bgA.b-.227)*bgK;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.,1.08,1.016),textile);
      roughnessFactor=mix(.89,mix(.49,.27,polish),bellMetal);
      roughnessFactor=mix(roughnessFactor,.48,bellIvory);
    `);
    sh.fragmentShader=replaceChunk(sh.fragmentShader,'#include <opaque_fragment>',/* glsl */ `
      #ifdef USE_FOG
      {
        vec3 n=normalize((vec4(normal,0.)*viewMatrix).xyz), v=normalize(cameraPosition-vAtmoWorld);
        vec3 reflection=reflect(-v,n);
        float arc=atan(reflection.z,reflection.x);
        float glint=pow(abs(cos(2.*arc-.5)),7.)*(1.-abs(reflection.y));
        float side=pow(max(0.,dot(n,normalize(vec3(-.62,.61,.45)))),1.9);
        float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
        vec3 bounced=vec3(.33,.196,.10)+side*vec3(.61,.56,.44);
        vec3 shine=vec3(.6,1.,.94)*glint*.61+vec3(.71,.55,.4)*edge*.58;
        outgoingLight+=diffuseColor.rgb*bounced*(.35+bellMetal*.22+bellIvory*.61);
        outgoingLight+=bellMetal*shine*(.05+sqrt(diffuseColor.rgb))*(.42+.65*polish);
        outgoingLight=max(vec3(0.),outgoingLight)*.82;
        outgoingLight+=vec3(.123,.287,.29)*edge*(.16+textile*.42);
        outgoingLight+=textile*(vec3(.011,.022,.029)*(.17+.83*side)+diffuseColor.rgb*(.39+1.16*side));
        outgoingLight+=bellIvory*diffuseColor.rgb*vec3(.73,.91,1.07)*(.62+.41*side);
        if(vBell.y>4.5) {
          outgoingLight=mix(vec3(.002,.002,.003),vec3(.43,3.81,3.67)*vGlow,uSong.x);
        } else if(vBell.y>.5) {
          float free=1.-step(.33,abs(vBell.y-uSong.y));
          float note=1.-step(.33,abs(vBell.y-uSong.z));
          outgoingLight+=vec3(.53,2.14,2.)*vGlow*note*uSong.w;
          outgoingLight+=vec3(3.82,1.96,.38)*free*(vGlow*3.+.14+.62*edge);
        }
      }
      #endif
      #include <opaque_fragment>`);
  };
}
