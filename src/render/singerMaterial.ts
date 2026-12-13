import * as THREE from 'three';
import { replaceChunk } from './air';
import { atmo } from './atmosphere';

/** Hard keratin outside, iron-stained folds and a wet mouth inside.
 * Every scratch is anchored to the rest skin. Negative amplitudes are
 * the inside of the throat, which lights up only as the mouth opens. */
export function singerMaterial() {
  const sight={value:0};
  const pulse = {value:new THREE.Vector3()};
  const m = new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.68,metalness:.008,side:THREE.DoubleSide,
  });
  m.customProgramCacheKey=()=>'singer-growth-2';
  m.onBeforeCompile=shader=>{
    shader.uniforms.uSight=sight;
    shader.uniforms.uCall=pulse;
    const shared='varying vec3 vCoil; varying vec2 vCoat;\n';
    shader.vertexShader=shared+'attribute vec2 aScale;\n'+replaceChunk(
      shader.vertexShader,'#include <begin_vertex>',
      '#include <begin_vertex>\nvCoil=position; vCoat=aScale;');
    shader.fragmentShader=shared+'uniform sampler2D uNoiseTex; uniform vec3 uCall; uniform float uSight;\n'+shader.fragmentShader;
    const after=(name:string,source:string)=>{
      const anchor='#include <'+name+'>';
      shader.fragmentShader=replaceChunk(shader.fragmentShader,anchor,anchor+'\n'+source);
    };
    // Only the colour pass. Use the same fixed coverage for every
    // layer of skin so the back faces cannot show through the near ones.
    after('alphatest_fragment',/*glsl*/ `
      if(uSight>0. && fract(dot(gl_FragCoord.xy,vec2(.7548777,.5698403))) < uSight) discard;
    `);
    after('roughnessmap_fragment',/*glsl*/ `
      vec2 flute = vec2(vCoil.x - .79*vCoil.y, vCoil.z + .32*vCoil.y);
      vec4 sap = texture2D(uNoiseTex, flute*vec2(.19,.083));
      vec4 flake = texture2D(uNoiseTex, flute*vec2(1.4,.97)+sap.gb*.08);
      vec4 grit = texture2D(uNoiseTex, vec2(vCoil.z-vCoil.y,vCoil.x+vCoil.z*.33)*4.5);
      float octave=1.-smoothstep(.012,.074,max(fwidth(flute.x),fwidth(flute.y)));
      float rings=(vCoil.z-.15*vCoil.x*vCoil.x+.11*vCoil.y+sap.g*.75+flake.a*.17)*4.7;
      float band=(1.-smoothstep(.016,.16,abs(fract(rings)-.5)))*(1.-smoothstep(.16,.56,fwidth(rings)));
      float rust=smoothstep(.31,.66,sap.g*.81+flake.b*.36-.11*grit.r);
      float pits=smoothstep(.55,.79,grit.g*.52+flake.g*.42+sap.a*.15)*octave;
      float chip=smoothstep(.45,.54,flake.z*.7+grit.b*.3)*smoothstep(.52,.63,sap.b);
      float hard=smoothstep(.31,.61,vCoat.x);
      float film=1.-.93*abs(vCoat.y);
      vec3 wear=mix(vec3(.88,.91,.98),vec3(1.27,.94,.65),rust);
      wear*=1.05+.53*(sap.a-.5)+.57*(flake.r-.5)+.44*(grit.b-.5)*octave;
      wear*=1.-.187*band-.22*chip-.47*pits;
      diffuseColor.rgb*=mix(vec3(1.),wear,film);
      diffuseColor.rgb+=smoothstep(.51,.76,sap.a+.21*flake.r)*vec3(.047,.031,.016)*hard;
      roughnessFactor=clamp(vCoat.x+.12*chip+.24*(grit.g-.47),.15,.92);
      float crust=film*(sap.g*.064+flake.r*.039+grit.g*.007*octave - .012*band-.021*chip-.012*pits);
    `);
    after('normal_fragment_maps',/*glsl*/ `
      vec3 dU=dFdx(-vViewPosition), dV=dFdy(-vViewPosition);
      vec3 axisS=cross(dV,normal), axisT=cross(normal,dU);
      float jac=dot(dU,axisS);
      vec3 delta=(dFdx(crust)*axisS + dFdy(crust)*axisT)*sign(jac)/max(abs(jac),1e-7);
      normal=normalize(normal-clamp(delta,vec3(-.56),vec3(.56))*.51);
    `);
    after('emissivemap_fragment',/*glsl*/ `
      float signal=.5+.5*cos(uCall.z*3.9-vCoil.z*.68);
      float flank=max(0.,vCoat.y)*(.14+uCall.x*1.92)*(.19+.81*signal);
      float throat=pow(max(0.,-vCoat.y),1.54)*smoothstep(.24,.9,uCall.y)*(.48+3.1*uCall.x+signal);
      totalEmissiveRadiance+=vec3(.11,.99,.84)*flank+vec3(.27,1.,.86)*throat;
    `);
  };
  return {material:atmo(m,{rim:.32}),pulse:pulse.value,sight};
}
