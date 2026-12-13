import { replaceChunk } from '../air';

// All the surfaces of a mount share a skin and one regular draw. The
// unscaled rest coordinates carry the cloth grain all the way through a bend.
export function tackFinish(shader:{vertexShader:string;fragmentShader:string}) {
  shader.vertexShader='attribute float finish; varying float vFinish;\n'+
    replaceChunk(shader.vertexShader,'#include <begin_vertex>', '#include <begin_vertex>\nvFinish=finish;');
  shader.fragmentShader='varying float vFinish;\n'+shader.fragmentShader;
  const inject=(chunk:string,code:string)=>{
    const anchor='#include <'+chunk+'>';
    shader.fragmentShader=replaceChunk(shader.fragmentShader,anchor,anchor+'\n'+code);
  };
  inject('roughnessmap_fragment',/* glsl */`
    // 0 coat, 1 oiled leather, 2 wool, 3 worn alloy, 4 wet eye.
    float coat=1.-smoothstep(.08,.84,vFinish);
    float hide=max(0.,1.-abs(vFinish-1.));
    float wool=max(0.,1.-abs(vFinish-2.));
    float alloy=max(0.,1.-abs(vFinish-3.));
    float eye=smoothstep(3.1,4.,vFinish);
    float nap=(bgA.r-.5)*.82+(bgB.g-.5)*.47;
    float skinLines=bnB.a*.67+bnC.g*.33;
    float creases=smoothstep(.48,.61,skinLines);
    float ragged=(.14*nap+.23*(bnC.g-.51));
    // Laid wool and the short fibres over the crest run in different directions.
    vec2 loom=vec2(vRest.z+.57*vRest.x,vRest.y+.45*vRest.x)*vec2(262.,152.);
    float weave=.5*sin(6.28318*loom.x)*cos(6.28318*loom.y);
    weave*=1.-smoothstep(.07,.47,max(fwidth(loom.x),fwidth(loom.y)));
    float pit=smoothstep(.55,.72,bnB.g*.47+bnC.g*.38+bgB.a*.15);
    float rub=clamp(1.17-bnB.a*.73-pit*.71,0.,1.);
    vec3 patina=mix(vec3(.26,.52,.46),vec3(1.),rub);
    diffuseColor.rgb*=mix(vec3(1.),patina,alloy);
    diffuseColor.rgb*=1.+coat*(ragged*.59+.28*(creases-.5)+.18*nap*bgK)
      +hide*(ragged*.44-.11*pit)+wool*(weave*.34+ragged*.57);
    float micro=coat*(.0013*creases+.0023*nap*bgK)
      +wool*(.00083*weave+.00044*nap)+hide*(.00058*nap+.00125*pit)
      +alloy*(.00032*nap-.00145*pit);
    roughnessFactor=clamp(.94-.35*hide-.08*wool+alloy*(-.37-.29*rub)-.82*eye+.08*ragged,.095,1.);
  `);
  inject('normal_fragment_maps',/* glsl */`
    vec3 du=dFdx(-vViewPosition), dv=dFdy(-vViewPosition);
    vec3 dbx=cross(dv,normal), dby=cross(normal,du);
    float area=dot(du,dbx);
    vec3 dn=sign(area)*(dFdx(micro)*dbx+dFdy(micro)*dby)/max(abs(area),1.e-9);
    normal=normalize(normal-dn*min(.63,.33/max(length(dn),.0001)));
  `);
  // The bridle and hammered discs catch the horizon in shade. Use the same
  // sky and the same ground as the land. Nothing added in darkness below it.
  const target='#include <opaque_fragment>';
  shader.fragmentShader=replaceChunk(shader.fragmentShader,target,/* glsl */`
    #ifdef USE_FOG
      vec3 viewT=normalize(vViewPosition);
      float edgeT=1.-clamp(dot(normal,viewT),0.,1.);
      vec3 reflT=(vec4(reflect(-viewT,normal),0.)*viewMatrix).xyz;
      vec3 skyT=mix(uAmbGround*.62,uSkyHorizon,smoothstep(-.16,.06,reflT.y));
      skyT=mix(skyT,uSkyZenith,smoothstep(.06,1.,reflT.y))*(1.-.96*uUnderground);
      float grazing=edgeT*edgeT;
      vec3 tintT=mix(vec3(.48),normalize(diffuseColor.rgb+vec3(.001)),.65);
      outgoingLight+=skyT*(alloy*tintT*(.088+.346*grazing)*rub+eye*(.018+.156*grazing));
      outgoingLight+=uSkyHorizon*(1.-uUnderground)*grazing*(.043*coat+.019*wool)*(.37+diffuseColor.rgb);
    #endif
    #include <opaque_fragment>`);
}
