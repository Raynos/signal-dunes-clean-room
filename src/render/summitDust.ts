// The largest chips drag loose sand into the sky. Release points stay
// on the chip's ballistic arc. The air strips momentum from the fines.
import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry,
  InstancedBufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import { smoothstep } from '../core/math';
import { ATMO_PARS,U } from './atmosphere';

const capacity=420, life=1.79;
const step=.128;
const vertex=/* glsl */`
  attribute vec4 aCentre;
  attribute vec4 aSand;
  varying vec3 vRay;
  varying vec4 vCentre;
  varying vec4 vSand;
  void main(){
    vSand=aSand;
    vCentre=aCentre;
    vec4 p=viewMatrix*vec4(aCentre.xyz,1.);
    p.xy+=position.xy*aCentre.w*1.24;
    vRay=p.xyz*mat3(viewMatrix);
    gl_Position=projectionMatrix*p;
  }
`;
const fragment=/* glsl */`
  ${ATMO_PARS}
  uniform sampler2D uNoiseTex;
  varying vec3 vRay;
  varying vec4 vCentre;
  varying vec4 vSand;
  float roll(vec3 p){
    vec4 a=texture2D(uNoiseTex,p.xy*.153+p.z*vec2(.097,.047));
    vec4 b=texture2D(uNoiseTex,p.zy*.31+p.x*vec2(.18,.144)+a.gr*.134);
    return dot(vec4(a.rb,b.ga),vec4(.47,.16,.26,.11));
  }
  void main(){
    vec3 rd=normalize(vRay),oc=vCentre.xyz-cameraPosition;
    float r=vCentre.w;
    vec3 across=(dot(rd,oc)*rd-oc)/r;
    float d=1.-dot(across,across);
    if(d<0.)discard;
    // Integrate three points down the actual chord. Advect the folds
    // inside each packet and leave the shorter sunward path brighter.
    float edge=sqrt(d);
    vec3 q=across+vec3(vSand.y, vSand.w+vSand.x*.24, vSand.y*.37);
    vec3 ext=rd*(.63*edge);
    float nearBed=roll(q-ext),mid=roll(q),farBed=roll(q+ext);
    float body=d*.69+1.64*(nearBed*.46+mid*.38+farBed*.16-.508);
    float mass=smoothstep(.026,.63,body)*edge;
    float a=(1.-exp(-mass*vSand.z));
    if(a<.004)discard;
    vec3 n=normalize(across-rd*edge);
    float light=smoothstep(-.53,.92,dot(n,uSunDir)+nearBed*.68-.34);
    float glare=pow(max(0.,dot(rd,uSunDir)),8.);
    float rim=(1.-mass*.86)*(.17+glare*.81);
    vec3 sky=atmoAmbient(n)*(.28+.77*mid);
    vec3 sun=uSunColor*(.037+light*.29+rim*.48);
    vec3 col=(sky+sun)*mix(vec3(.185,.11,.082),vec3(.633,.406,.281),nearBed);
    col=atmoFog(col,vCentre.xyz+(across-rd*edge)*r);
    gl_FragColor=vec4(col,a);
  }
`;

class Packet {
  readonly from=new Vector3();
  readonly velocity=new Vector3();
  readonly draft=new Vector3();
  salt=0;
  age=0;
  size=0;
}

export class SummitDust {
  private readonly packets=Array.from({length:capacity},()=>new Packet());
  private readonly centres=new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(DynamicDrawUsage);
  private readonly sand=new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(DynamicDrawUsage);
  private readonly p=new Vector3();
  private used=0;
  readonly mesh:Mesh<InstancedBufferGeometry,ShaderMaterial>;

  constructor(){
    const g=new InstancedBufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    g.setIndex([0,1,2,0,2,3]);
    g.setAttribute('aCentre',this.centres);
    g.setAttribute('aSand',this.sand);
    g.instanceCount=0;
    const m=this.mesh=new Mesh(g,new ShaderMaterial({
      uniforms:U,vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false,
    }));
    m.name='Summit • trailing sand';
    m.visible=false;
    m.frustumCulled=false;
    m.renderOrder=9;
  }

  // Solve at fixed emission times even if a frame crosses two of them.
  trail(p:Vector3,v:Vector3,gravity:number,size:number,t:number,dt:number){
    if(size<2.1||p.y<60||t>4.82)return;
    const wind=U.uWind.value;
    const salt=p.x*.27+p.z*.31;
    for(let i=Math.floor((t-dt)/step)+1;i<=Math.floor(t/step);i++){
      if(this.used===capacity)return;
      const u=i*step;
      const packet=this.packets[this.used++];
      packet.from.copy(p).addScaledVector(v,u);
      packet.from.y-=gravity*u*u*.5;
      packet.velocity.copy(v);
      packet.velocity.y-=gravity*u;
      packet.age=t-u-dt;
      const phase=salt+i*2.38;
      const blow=4.7+wind.y*4.32+wind.w*5.28;
      packet.draft.set(wind.x*blow+Math.sin(phase)*2.58,-3.42+Math.cos(phase)*1.62,
        wind.z*blow+Math.cos(phase)*2.58);
      packet.size=size*(.91+.16*Math.sin(phase));
      packet.salt=phase;
    }
  }

  update(dt:number,eye:Vector3|undefined,reset:boolean){
    const m=this.mesh;
    if(!this.used&&!m.visible)return;
    if(reset)this.used=0;
    let k=0;
    for(let i=0;i<this.used;){
      const b=this.packets[i],t=b.age+=dt;
      if(t>=life){
        this.packets[i]=this.packets[--this.used];
        this.packets[this.used]=b;
        continue;
      }
      i++;
      const h=(1-Math.exp(-2.06*t))/2.06;
      const p=this.p.copy(b.from).addScaledVector(b.velocity,h).addScaledVector(b.draft,t-h);
      const f=t/life;
      const radius=b.size*(.36+1.14*f)+.54+2.46*f;
      const distance=eye?eye.distanceTo(p):300;
      const alpha=.49*smoothstep(.01,.16,t)*(1-smoothstep(.17,1,f))*smoothstep(24,68,distance);
      if(alpha<.007)continue;
      this.centres.setXYZW(k,p.x,p.y,p.z,radius);
      this.sand.setXYZW(k++,f,b.salt,alpha,b.salt*.72);
    }
    m.geometry.instanceCount=k;
    m.visible=k>0;
    if(k){
      this.centres.needsUpdate=true;
      this.sand.needsUpdate=true;
    }
  }
}
