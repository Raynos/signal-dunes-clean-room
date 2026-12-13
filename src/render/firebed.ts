// A campfire comprises rising, twisting skins and sparks. Each tongue is
// rooted between the actual timbers. Faces depth-test independently, so
// stepping over a log cuts a hole in the right place, even from above.
import * as THREE from 'three';
import { raycastWorld } from '../core/physics';
import { mulberry32 } from '../core/math';
import { U, ATMO_PARS } from './atmosphere';
import { HearthLight } from './firelight';

const flameVS = /* glsl */ `
  uniform float uTime;
  uniform vec4 uWind;
  attribute vec4 aStem;
  attribute vec3 aSeed;
  varying vec3 vPoint;
  varying vec4 vPlume;
  void main(){
    vec3 home = modelMatrix[3].xyz;
    float seed = aSeed.x + dot(home.xz, vec2(2.3,7.2));
    float t = uTime;
    float phase = seed+t*aSeed.y;
    vec2 wind = uWind.xz*(.2+.8*uWind.y);
    float h=position.y;
    vec3 p;
    float heat,fade;
    vec2 root=aStem.xy;
    if(aSeed.z < 1.5){
      // A narrow throat fed by the core. Animate the convolutions at
      // different speeds, with a coherent lean from the wind field.
      float wave = phase - 7.6*h;
      float growth=.93+.18*sin(phase*.78)+.13*cos(phase*1.27)+.11*sin(phase*.43);
      float hot = aSeed.z;
      float lift = h*aStem.z*growth;
      float pinch=1.+.19*sin(wave)+.17*cos(1.7*wave+seed);
      float rad = aStem.w*pow(1.-h,.72)*(.54+.46*smoothstep(0.,.18,h))*pinch;
      vec2 turn=vec2(sin(wave)+.47*cos(wave*1.65),cos(wave*.73+seed));
      vec2 center=root*(1.-.72*h)+wind*lift*lift*.54+turn*(.014+.059*h);
      float angle=2.*h+.35*sin(wave);
      vec2 ellipse=position.xz*vec2(1.,.72);
      center+=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*ellipse*rad;
      p=vec3(center.x,.11+lift,center.y);
      heat=clamp((1.-h)*.7+.35*hot-.12*sin(wave),0.,1.);
      fade=(.54+.24*hot)*smoothstep(.01,.12,h)*(1.-smoothstep(.49,1.,h));
    }else{
      // Embers pop from the edge, trail the wind and cool as they rise.
      float life=fract(t*aSeed.y+.11*seed);
      float rise=(1.-(1.-life)*(1.-life))*aStem.z;
      float k=life*life;
      vec2 center=root+wind*rise*(.17+k*.35)+
        life*vec2(.18*sin(phase*11.),.25*cos(phase*7.));
      center+=position.xz*aStem.w;
      p=vec3(center.x,.16+rise+h*.033,center.y);
      heat=(1.-life)*.91;
      fade=1.56*smoothstep(.05,.18,life)*(1.-smoothstep(.45,1.,life));
    }
    vPoint=home+p;
    vPlume=vec4(heat,fade,h,phase);
    gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);
  }
`;

const flameFS=/* glsl */ `
  ${ATMO_PARS}
  uniform sampler2D uNoiseTex;
  varying vec3 vPoint;
  varying vec4 vPlume;
  void main(){
    float h=vPlume.z;
    vec2 uv=vec2(.13*(vPoint.x+vPoint.z),.21*vPoint.y-.32*uTime);
    vec2 curl=texture2D(uNoiseTex,uv*1.7).rg;
    float cut=texture2D(uNoiseTex,uv+curl*.063).r;
    float heat=clamp(vPlume.x+.28*(curl.x-.5),0.,1.);
    vec3 flame=mix(vec3(.63,.043,.006),vec3(1.42,.37,.025),smoothstep(.07,.55,heat));
    flame=mix(flame,vec3(2.12,1.37,.52),smoothstep(.59,1.,heat));
    float alpha = vPlume.y * (1.-smoothstep(.4,1.,h+(cut-.5)*.79));
    alpha *= 1.-smoothstep(65.,95.,distance(cameraPosition,vPoint));
    // Premultiplied emission. The far side may add heat through the thin
    // tips, but the opaque wood and stone still cut the flame.
    gl_FragColor=vec4(flame*alpha,.24*min(1.,alpha));
  }
`;

export function flameGeometry() {
  const rnd=mulberry32(0x441);
  const pos:number[]=[], stems:number[]=[], seeds:number[]=[], index:number[]=[];
  for(let i=0;i<29;i++){
    const kind=i<10?0:i<16?1:2;
    const steps=kind===2?2:10, sides=kind===2?3:6;
    const root=(kind===1?.16:.30)*Math.sqrt(rnd());
    const angle=i*2.39996;
    const x=root*Math.sin(angle), z=root*Math.cos(angle);
    const rise=kind===2?.71+rnd()*1.21:kind===1?.25+rnd()*.25:.84+rnd()*.35-root*1.04;
    const r=kind===2?.005+rnd()*.007:kind===1?.072+rnd()*.038:.102+.095*rnd();
    const phase=rnd()*100, speed=kind===2?.53+rnd()*.74:3.7+5.8*rnd();
    for(let k=0;k<=steps;k++){
      const base=pos.length/3;
      for(let s=0;s<sides;s++){
        const phi=s*2*Math.PI/sides+angle;
        const w=kind===2?(k===1?1:0):1;
        pos.push(w*Math.sin(phi),k/steps,w*Math.cos(phi));
        stems.push(x,z,rise,r);
        seeds.push(phase,speed,kind);
        if(!k)continue;
        const a=base+s,b=base+(s+1)%sides;
        index.push(a-sides,b-sides,a,a,b-sides,b);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('aStem',new THREE.Float32BufferAttribute(stems,4));
  g.setAttribute('aSeed',new THREE.Float32BufferAttribute(seeds,3));
  g.setIndex(index);
  g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.95,0),2.42);
  return g;
}

export function campfires(scene:THREE.Scene) {
  const bases: THREE.Vector3[]=[];
  scene.traverse(o=>{
    for(const p of o.userData.hearths ?? []) {
      if(!bases.some(q=>q.distanceToSquared(p)<.4))bases.push(p);
    }
  });
  const light=new HearthLight(bases,raycastWorld);
  const geo=flameGeometry();
  const mat=new THREE.ShaderMaterial({
    vertexShader:flameVS,fragmentShader:flameFS,uniforms:{...U},
    transparent:true,depthWrite:false,premultipliedAlpha:true,toneMapped:false,
  });
  const flames=bases.map(p=>{
    const fire=new THREE.Mesh(geo,mat);
    fire.name='Fire • coals and embers';
    fire.position.copy(p);
    fire.renderOrder=3;
    scene.add(fire);
    return fire;
  });
  return (eye:THREE.Vector3,t:number)=>{
    light.update(eye,t);
    for(const mesh of flames)mesh.visible=mesh.position.distanceToSquared(eye)<96*96;
  };
}
