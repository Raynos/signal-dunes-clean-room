// The leading tooth of a moving bank rolls over on itself. Its height and
// span are the physical attack. Behind it the load-bearing triangle strip
// is still authoritative. The airborne grains keep their launch velocity.
import * as THREE from 'three';
import type { Wake,WakeField } from '../combat/wakes';
import { clamp,clamp01,mulberry32,smoothstep } from '../core/math';
import { G } from '../core/g';
import { U,ATMO_PARS } from './atmosphere';
import { CutStones } from './cutStones';
import { ThrownSand } from './thrownSand';

export const COLUMNS=57;
const profile=[
  // travel, rise, light under the breaking edge
  [-2.31,-.18,0],[-1.67,.07,-.05],[-1.04,.39,.14],[-.62,.68,.41],[-.28,.92,.64],
  [-.04,1,.78],[.12,.964,.68],[.24,.89,.32],[.27,.76,-.19],[.19,.7,-.56],
  [.083,.687,-.89],[.023,.602,-1.22],[-.015,.42,-1.39],[.034,.26,-1.11],
  [.18,.149,-.44],[.39,.048,-.12],[.54,-.12,0],
];
export const LINES=profile.length;
const circle=Math.PI*2;
const N=1920,limit=4*N;
const random=mulberry32(128124);
const spots=Array.from({length:N},()=>({
  turn:random(),speed:.25+.75*random(),side:random()*2-1,
  steam:random(),size:.72*random()**2+.28,slope:random(),drift:random()*2-1,
  glow:.34+random()*1.4,
}));
const half=(w:Wake)=>w.frontWidth*.5;
function lift(w:Wake,s:number) {
  return smoothstep(.1,1.35,s)*smoothstep(.13,1.61,w.length-s);
}
function ripple(t:number,u:number) {
  return Math.sin(12*u+1.73*t)*.053+Math.sin(31*u-3.1*t)*.035+Math.cos(53*u+6.8*t)*.019;
}
function curl(t:number,u:number){
  return .047*Math.sin(14*u+t*1.89)+.027*Math.cos(23.9*u-3.82*t);
}

/** Write one shoulder into the terrain batch. Side coordinates ±1 are the
 * ends of the committed line. Sand beyond those points falls away rapidly. */
export function roll(w:Wake,pos:THREE.BufferAttribute,crest:THREE.BufferAttribute,start:number){
  const span=half(w),t=w.tip;
  const offset=w.shift[clamp(Math.round(t/w.step),0,w.rows)];
  const swell=lift(w,t);
  for(let i=0;i<COLUMNS;i++) {
    const side=2.44*(i/(COLUMNS-1)-.5);
    const edge=Math.abs(side),tail=smoothstep(.65,1.21,edge);
    const flare=Math.sin(circle*side*1.44-2.16*t);
    const arch=.128-.357*edge*edge-.075*side+curl(t,side);
    const crests=ripple(t,side);
    const h=w.frontHeight*swell*(1-.85*tail)*(1+crests+.074*flare);
    for(let j=0;j<LINES;j++){
      const [along,rise,light]=profile[j];
      const billow=smoothstep(-1.64,-.18,along);
      const peel=Math.max(0,-along);
      const swing=(1-billow)*.08*flare;
      const across=offset+span*side*(1+.065*peel)+swing;
      const s=t+along*(.84+.18*h)+arch*billow-.37*tail;
      const fragment=.043*billow*Math.sin(i*7.12+j*3.1+t*5.91);
      const x=w.cut.x+w.dx*s-w.dz*across;
      const z=w.cut.z+w.dz*s+w.dx*across;
      const hy=G.terrain.heightAt(x,z);
      const k=Math.max(0,rise);
      const r=h*rise-.24*tail-.085*(1-swell)+fragment*k;
      const at=start+j*COLUMNS+i;
      pos.setXYZ(at,x,hy+r,z);
      crest.setXYZ(at,k*swell*(1-tail),light*swell*(1-tail),3);
    }
  }
}

// Two fans leave the corners of the crest. Keep the centre and the
// long back clear. A spray has to fall behind the front, even downhill.
function fans(w:Wake,pos:THREE.BufferAttribute,grain:THREE.BufferAttribute,first:number,n:number){
  const width=half(w);
  let used=first;
  const force=w.cut.kind==='shell'?1:.73;
  for(let i=0;i<n && used<limit;i++){
    const k=spots[i],sign=(i&1)?1:-1;
    const time=.346+.145*k.speed;
    const q=(w.age/time+k.turn)%1,t=q*time;
    const s=(w.age-t)*w.speed;
    if(s<=0 || s>=w.length)continue;
    const power=lift(w,s);
    // The ribs of each plume leave in groups, breaking into lighter
    // dust to leeward. Steeper ribs lag behind the outer stream.
    const rib=(i%7)/6;
    const spray=.91+.09*Math.sin(4.6*s+2.3*rib+sign);
    const edge=.35+.336*rib+.105*k.side;
    const fwd=s+.13-.36*edge*edge;
    const side=w.shift[clamp(Math.round(s/w.step),0,w.rows)]+sign*edge*width;
    const x=w.cut.x+w.dx*fwd-w.dz*side,z=w.cut.z+w.dz*fwd+w.dx*side;
    const speed=w.speed*(.874+.24*rib+.062*k.drift);
    const peel=sign*(2.48+3.39*rib+.46*k.side)*force;
    const dx=w.dx*speed-w.dz*peel,dz=w.dz*speed+w.dx*peel;
    const y=G.terrain.heightAt(x,z);
    const pitch=(G.terrain.heightAt(x+dx*.08,z+dz*.08)-y)/.08;
    const altitude=power*force*spray*(6.45+2.86*(1.-rib)+k.slope*1.38);
    const drag=t*(1-.47*t);
    const h=w.frontHeight*power*(.97-.12*rib)+pitch*drag+t*(altitude-17*t);
    pos.setXYZ(used,x+dx*drag,y+h,z+dz*drag);
    const mist=k.steam<.48;
    const colour=mist ? .154+1.08*rib*rib+.11*k.side : k.glow*1.41;
    const opacity=power*smoothstep(0,.16,time-t)*(.71+.28*k.speed);
    grain.setXYZ(used++,mist ? .244*k.size : .047*k.size,colour,opacity*(mist ? .39 : .98));
  }
  return used;
}

/** One fine-grained stream per loaded contact. The phase within a grain's
 * short lifetime selects the portion still visible, independent of draw rate. */
export class Spindrift {
  readonly mesh:THREE.Points<THREE.BufferGeometry,THREE.ShaderMaterial>;
  private readonly pos=new THREE.BufferAttribute(new Float32Array(limit*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly grain=new THREE.BufferAttribute(new Float32Array(limit*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly height={value:720};
  private readonly spray=new ThrownSand();
  private readonly stones:CutStones;
  constructor(scene:THREE.Scene){
    this.stones=new CutStones(scene);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',this.pos);
    g.setAttribute('grain',this.grain);
    const mat=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,fog:false,
      uniforms:{...U,uHeight:this.height},
      vertexShader:/* glsl */`
      attribute vec3 grain;
      uniform float uHeight;
      varying vec3 vWorld;
      varying vec2 vGrain;
      void main(){
        vec4 eye=viewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        float radius=grain.x*uHeight*projectionMatrix[1][1]/max(.18,-eye.z);
        gl_PointSize=clamp(radius,1.2,34.);
        vWorld=position;
        vGrain=vec2(grain.y,grain.z*smoothstep(.13,.95,radius)*smoothstep(.44,1.34,-eye.z));
      }`,
      fragmentShader:/* glsl */`
      varying vec3 vWorld;
      varying vec2 vGrain;
      ${ATMO_PARS}
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float alpha=(1.-smoothstep(.13,.99,dot(p,p)))*vGrain.y;
        float sh=terrainShadow(vWorld,vWorld.y-.43);
        vec3 sun=uSunColor*sh*(1.-uUnderground);
        vec3 col=vec3(.84,.53,.258)*vGrain.x*(atmoAmbient(vec3(0.,1.,0.))+.73*sun);
        gl_FragColor=vec4(atmoFog(col,vWorld),alpha);
      }`,
    });
    this.mesh=new THREE.Points(g,mat);
    this.mesh.renderOrder=4;
    this.mesh.name='Wake • loose grains';
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    scene.add(this.mesh);
  }

  update(wakes?:WakeField){
    this.mesh.visible=false;
    const wind=U.uWind.value;
    const density=G.quality?.isMobile ? .62 : 1;
    const n=Math.round(N*density);
    this.height.value=G.canvas?.height??720;
    let used=0;
    for(const w of wakes?.list??[]){
      if(!w.throwing || w.age>w.length/w.speed+.42)continue;
      const width=half(w);
      for(let i=0;i<n && used<limit;i++){
        const k=spots[i];
        const life=.156+.231*k.speed;
        const u=(w.age/life+k.turn)%1,dt=u*life;
        const s=(w.age-dt)*w.speed;
        if(s<=0 || s>=w.length)continue;
        const swell=lift(w,s);
        const h=w.frontHeight*swell;
        const shift=w.shift[clamp(Math.round(s/w.step),0,w.rows)];
        const a=k.side;
        const adv=.128-.357*a*a-.075*a+curl(s,a)+s+.17*k.steam;
        const side=shift+a*width;
        const x=w.cut.x+w.dx*adv-w.dz*side,z=w.cut.z+w.dz*adv+w.dx*side;
        const y=G.terrain.heightAt(x,z)+h*(.9+ripple(s,a))*(1-.85*smoothstep(.65,1.21,Math.abs(a)));
        const f=dt*w.speed*(.57+k.steam*.56-.24*u);
        const spray=dt*(a*3.7+k.drift*2.8);
        const dx=wind.x*dt*dt*5.2,dz=wind.z*dt*dt*5.2;
        const climb=dt*((1.82+4.72*k.slope)*swell-18*dt);
        this.pos.setXYZ(used,x+w.dx*f-w.dz*spray+dx,y+climb,z+w.dz*f+w.dx*spray+dz);
        const mist=k.steam<.17;
        this.grain.setXYZ(used,mist ? .21*k.size : .029*k.size,mist?1.33:k.glow,
          (mist ? .136 : 1)*clamp01((1-u)*3)*swell);
        used++;
      }
    }
    if(!G.ui?.settings?.reduceMotion)for(const w of wakes?.list??[]){
      if(w.throwing && w.age<w.length/w.speed+.5)used=fans(w,this.pos,this.grain,used,n);
    }
    used=this.stones.update(wakes,this.pos,this.grain,used);
    // Give attack fronts first claim on the buffer. On foot and in the
    // saddle the loose grains persist after the last bank has dispersed.
    this.spray.update(G.time?.dt??0,G.singer,G.motor,G.terrain,density*(G.ui?.settings?.reduceMotion ? .25 : 1));
    used=this.spray.write(this.pos,this.grain,used,wind);
    if(!used)return;
    for(const a of [this.pos,this.grain]){
      a.clearUpdateRanges();
      a.addUpdateRange(0,used*3);
      a.needsUpdate=true;
    }
    this.mesh.geometry.setDrawRange(0,used);
    this.mesh.visible=true;
  }
}
