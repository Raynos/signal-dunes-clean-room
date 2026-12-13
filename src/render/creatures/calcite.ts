import { replaceChunk } from '../air';

/** A growth coordinate belongs to the valve, even when it hinges into the light.
 * The relief is already modelled. Here the thin growth rings split and pick up
 * fine red sand in the lee. Keep the smooth wet finish on the mouth and gills. */
export function calcite(shader: {vertexShader:string;fragmentShader:string}) {
  shader.vertexShader='attribute vec3 valve; varying vec3 vValve;\n'+
    replaceChunk(shader.vertexShader,'#include <begin_vertex>', '#include <begin_vertex>\nvValve=valve;');
  shader.fragmentShader='varying vec3 vValve;\n'+shader.fragmentShader;
  const apply=(chunk:string,code:string)=>{
    const anchor='#include <'+chunk+'>';
    shader.fragmentShader=replaceChunk(shader.fragmentShader,anchor,anchor+'\n'+code);
  };
  apply('roughnessmap_fragment',/*glsl*/ `
    float mantle=step(.5, vValve.z);
    vec2 shell=vValve.xy;
    float reach=length(shell+vec2(.005));
    float wave=(reach+shell.y*.119+bnA.g*.153+bnB.b*.05+bnC.a*.016);
    float phase=wave*22.;
    float grow=1.-smoothstep(.08,.22,abs(fract(phase)-.5));
    float lod=1.-smoothstep(.175,.6, fwidth(phase));
    float column=atan(shell.y+.00001,shell.x+.00001)*3.024 + bnB.a*.69 + vValve.z*.267;
    float vein=sin(column*6.28318);
    float shade=sin(4.*phase*.38+.18*vein)*.5+.5;
    float rust=smoothstep(.445,.76,bnA.a*.5+bnB.r*.32+bnC.b*.18+.13*vein);
    float edge=smoothstep(.82,.973,reach);
    float chalk=mantle*(1.-vGlow);
    float damage=smoothstep(.49,.54,bnC.b*.82+bgA.r*.18) * rust;
    float pores=smoothstep(.595,.75,bgA.b*.31+bnC.g*.69);
    vec3 worn=mix(vec3(.947,.953,.94),vec3(.63,.34,.19),rust);
    worn*= (1.+.072*vein+.091*shade + .177*(bnC.a-.55)) * (1.-.36*damage);
    worn*= 1.-.27*grow*lod-.41*pores*bgK;
    worn=mix(worn,vec3(1.05,.989,.882),edge*.8);
    diffuseColor.rgb*=mix(vec3(1.),worn,chalk);
    diffuseColor.rgb += (1.-mantle)*vec3(.013,.009,.006);
    float micro = chalk * (.004*grow*lod + .0075*damage + .003*pores*bgK + .014*rust + .007*vein);
  `);
  apply('lights_physical_fragment',/*glsl*/ `
    material.roughness=mix(material.roughness,.62+.20*rust-.22*edge,mantle);
    material.roughness=mix(material.roughness,.216,clamp(vGlow,0.,1.));
    material.roughness=max(.12, material.roughness);
  `);
  apply('normal_fragment_maps',/*glsl*/ `
    // Screen derivatives of the material's own height. The skinned position supplies
    // the tangent plane, so the sun still travels across the teeth when the arm turns.
    vec3 dpU=dFdx(-vViewPosition), dpV=dFdy(-vViewPosition);
    vec3 crossU=cross(dpV,normal), crossV=cross(normal,dpU);
    float dv=dot(dpU,crossU);
    vec3 grad=dFdx(micro)*crossU+dFdy(micro)*crossV;
    normal=normalize(normal - sign(dv)*grad / max(abs(dv),1e-7)*.26);
  `);
}
