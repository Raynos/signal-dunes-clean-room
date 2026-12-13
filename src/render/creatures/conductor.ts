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

// Four coplanar keys slide into the bezel. Read the opening directly
// from the attack, so a hit cannot be valid before the colour arrives.
export class Conductor extends Beast {
  readonly score=new CantorPose();
  readonly song={value:new THREE.Vector4()};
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
    this.song.value.set(ready,q.anchor+1,p.broken??0,time);
    chest.position.set(0,2.55+dy,0);
    chest.rotation.set(-fall*.58,0,rolling);
    const hem=b[rig.skirt];
    hem.scale.set(1+.18*sink,1+dy/2.05,1+.195*sink);
    hem.rotation.y=.028*Math.sin(time*1.48)+p.aimYaw*.19;
    const mask=b[rig.head];
    mask.position.set(.028*Math.sin(time*1.83),3.586+dy,-.136-.06*sink-.42*fall);
    mask.rotation.set(-.15+p.aimPitch*.37+.12*cue-.34*sink,p.aimYaw*.52,rolling*.62);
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
        hand.rotateY(.5*Math.PI);
      } else {
        side.set(s*(.86-.42*close),high?.61+.42*cue:.17+.48*cue,-.193-.55*close);
        side.lerp(aim,.26);
        frame(hand,side);
        hand.rotateY(s*(high?.35:1.01));
      }
      fingers.position.set(0,.158,0).applyQuaternion(hand.quaternion).add(H);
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
      float thread=atan(rest.x,-rest.z+.05)*7.63944;
      float hem=rest.y*7.3+.07*sin(thread*5.);
      float motif=abs(abs(fract(thread)-.5)+abs(fract(hem)-.5)-.4);
      float sharp=1.-smoothstep(.09,.45,max(fwidth(thread),fwidth(hem)));
      float textile=(1.-min(1.,vBell.x))*(1.-castMetal);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.36,.15),textile*sharp*.46*(1.-smoothstep(.021,.075,motif)));
      float polish=smoothstep(.25,.58,bnA.g+.27*(bnC.r-.5));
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
        outgoingLight+=vec3(.108,.26,.28)*edge*(.26+textile*.63);
        if(vBell.y>4.5) {
          outgoingLight=mix(vec3(.002,.002,.003),vec3(.43,3.81,3.67)*vGlow,uSong.x);
        } else if(vBell.y>.5) {
          float free=1.-step(.33,abs(vBell.y-uSong.y));
          float note=1.-step(.33,abs(vBell.y-uSong.z));
          outgoingLight+=vec3(.53,2.14,2.)*vGlow*note;
          outgoingLight+=vec3(3.82,1.96,.38)*free*(vGlow*3.+.14+.62*edge);
        }
      }
      #endif
      #include <opaque_fragment>`);
  };
}
