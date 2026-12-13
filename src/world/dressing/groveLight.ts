import * as THREE from 'three';
import { atmo, U } from '../../render/atmosphere';
import { replaceChunk } from '../../render/air';
import { dateAtlas } from './pinnae';

const stem=/* glsl */`
attribute vec4 aPalm;
varying vec2 vLeaf;
varying float vKind;
uniform float uTime;
uniform vec4 uWind;`;

const bend=/* glsl */`
  vKind=aPalm.x;
  vLeaf=uv;
  // A gust crosses the whole basin. Stalk, fruit, fresh spears and
  // hanging tips follow the same impulse with different lag and flex.
  float w=aPalm.y;
  float front=dot(position.xz,uWind.xz)*.215-uTime*1.59;
  float phase=front+w*1.84;
  float beat=sin(phase)*.65+sin(phase*1.71+1.62)*.35;
  float bend=(.33+.49*uWind.y+uWind.w)*w;
  float loose=sin(3.63*front+aPalm.z+position.y*2.14);
  transformed.xz+=uWind.xz*(.33+.29*beat+.057*loose*aPalm.w)*bend;
  transformed.y+=bend*(.16*beat+.061*loose)*aPalm.w;
`;

const chart=/* glsl */`
varying vec2 vLeaf;
varying float vKind;
uniform sampler2D uPinnae;`;

const cut=/* glsl */`
  float ink=1.;
  vec3 fibre=vec3(.68,0.,.5);
  if(abs(vKind-2.)<.4) {
    vec4 sampleP=texture2D(uPinnae,vLeaf);
    fibre=sampleP.rgb/max(sampleP.a,.083);
    vec2 px=vLeaf*1024.;
    vec2 sx=dFdx(px),sy=dFdy(px);
    float lod=.5*log2(max(.00001,max(dot(sx,sx),dot(sy,sy))));
    float threshold=mix(.36,.224,smoothstep(2.,5.3,lod));
    float cover=clamp((sampleP.a-threshold)/max(.0001,fwidth(sampleP.a))+.5,0.,1.);
    ink=mix(cover,min(1.,sampleP.a*1.47),smoothstep(2.8,4.96,lod));
  }`;

const pigment=/* glsl */`
  vec3 p=vAtmoWorld;
  vec3 wN=normalize((vec4(normal,0.)*viewMatrix).xyz);
  vec3 V=normalize(cameraPosition-p);
  vec3 c=diffuseColor.rgb;
  if(vKind<1.5) {
    // A chevron of old leaf bases. Sockets under the upper lip hold
    // dust. Long cracks open along the fibres and die out at the scar.
    vec2 uv=vLeaf;
    vec4 grain=texture2D(uNoiseTex,uv*vec2(.48,.144));
    vec4 pit=texture2D(uNoiseTex,uv*vec2(2.87,.39)+grain.rg*.31);
    vec2 cell=uv+vec2(grain.a-.5,pit.b-.5)*.23;
    cell.x+=.5*mod(floor(cell.y),2.);
    vec2 q=fract(cell);
    float side=abs(q.x-.5);
    float v=q.y-.34*side;
    float gap=1.-smoothstep(.013,.136,abs(v-.076));
    float lip=1.-smoothstep(.047,.224,abs(v-.239));
    float split=smoothstep(.415,.512,side)*(1.-smoothstep(.34,.87,q.y));
    float k=1.-smoothstep(.06,.65,max(fwidth(uv.x),fwidth(uv.y)));
    float splitF=abs(pit.r*.61+grain.g*.39-.515);
    float narrow=(1.-smoothstep(.012,.072,splitF))*k;
    float edge=(1.-.76*gap)*(1.-.54*split);
    float bark=.28+grain.b*.72+pit.r*.67+.26*(grain.r-.5);
    c*=bark*mix(1.,edge*(.78+.58*lip),k)*(1.-.48*narrow);
    c+=vec3(.069,.032,.014)*lip*(.39+pit.b)*k;
    float bump=(.012*lip-.013*gap-.008*split)*k+.013*grain.r+.008*pit.g-.003*narrow;
    vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
    vec3 s=cross(b,normal),t=cross(normal,a);
    float detP=dot(a,s);
    vec3 grad=sign(detP)*(dFdx(bump)*s+dFdy(bump)*t)/max(abs(detP),.00000001);
    normal=normalize(normal-grad*min(.75,.68/max(.0001,length(grad))));
  } else if(abs(vKind-3.)<.4) {
    vec2 u=vLeaf;
    u.x+=.5*floor(u.y);
    vec2 cell=fract(u)-.5;
    float d=length(cell);
    float drop=1.-smoothstep(.33,.59,d);
    c*=.42+.84*drop;
    float peak=1.-smoothstep(.045,.23,length(cell-vec2(.14)));
    c+=vec3(.27,.096,.023)*peak;
  } else if(vKind<4.5) {
    // Each exposed side of the leaflet sees the same warm sun through
    // the back. A folded edge reflects a thin cool line from the sky.
    float fold=fibre.b-.5;
    normal=normalize(normal+vec3(.37,.16,.2)*fold);
    c=mix(c,c*vec3(1.69,1.04,.57),clamp(fibre.g,0.,1.));
    c*=.34+fibre.r*.97;
    float through=max(0.,dot(-wN,uSunDir));
    float shine=pow(max(0.,dot(reflect(-uSunDir,wN),V)),18.);
    float farSide=pow(max(0.,dot(-V,uSunDir)),3.2);
    float shade=terrainShadow(p,p.y-.46);
    totalEmissiveRadiance+=(c*vec3(1.,1.01,.48)*(.16+.13*farSide)*through
      +vec3(.094,.091,.056)*shine)*uSunColor*shade;
  }
  diffuseColor.rgb=c;`;

type Shader=Parameters<THREE.Material['onBeforeCompile']>[0];
function hook(shader:Shader,depth:boolean) {
  Object.assign(shader.uniforms,{uPinnae:{value:dateAtlas()},uWind:U.uWind,uTime:U.uTime,uNoiseTex:U.uNoiseTex});
  shader.vertexShader=replaceChunk(shader.vertexShader,'#include <common>','#include <common>\n'+stem);
  shader.vertexShader=replaceChunk(shader.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\n'+bend);
  shader.fragmentShader=replaceChunk(shader.fragmentShader,'#include <common>','#include <common>\n'+chart+
    (depth?'':'\nuniform sampler2D uNoiseTex;'));
  shader.fragmentShader=replaceChunk(shader.fragmentShader,'#include <alphatest_fragment>',cut+(depth?
    '\nif(ink<.48)discard;':
    '\nif(ink<.045)discard; diffuseColor.a=ink;'));
  if(!depth){
    shader.fragmentShader=replaceChunk(shader.fragmentShader,'#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{'+pigment+'\n}');
  }
}

let leaf:THREE.MeshLambertMaterial|undefined, shade:THREE.MeshDepthMaterial|undefined;
export function canopyLight(){
  if(!leaf){
    leaf=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true,alphaToCoverage:true});
    leaf.onBeforeCompile=shader=>hook(shader,false);
    leaf.customProgramCacheKey=()=> 'date and palm';
    atmo(leaf,{rim:.019,groundContact:true});
  }
  return leaf;
}
export function canopyShade(){
  if(!shade) {
    shade=new THREE.MeshDepthMaterial({side:THREE.DoubleSide,depthPacking:THREE.RGBADepthPacking});
    shade.onBeforeCompile=shader=>hook(shader,true);
    shade.customProgramCacheKey=()=> 'date and palm depth';
  }
  return shade;
}
