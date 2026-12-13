import { replaceChunk } from '../air';

// All the surfaces of a mount share a skin and one regular draw. The
// unscaled rest coordinates carry the cloth grain all the way through a bend.
export function tackFinish(shader:{vertexShader:string;fragmentShader:string}) {
  shader.vertexShader='attribute float finish; attribute vec2 weft; varying float vFinish; varying vec2 vWeft;\n'+
    replaceChunk(shader.vertexShader,'#include <begin_vertex>', '#include <begin_vertex>\nvFinish=finish; vWeft=weft;');
  shader.fragmentShader='varying float vFinish; varying vec2 vWeft;\n'+shader.fragmentShader;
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
    float eye=max(0.,1.-abs(vFinish-4.));
    float kilim=max(0.,1.-abs(vFinish-5.));
    float carpet=max(0.,1.-abs(vFinish-6.));
    wool+=kilim+carpet;
    float nap=(bgA.r-.5)*.82+(bgB.g-.5)*.47;
    float skinLines=bnB.a*.67+bnC.g*.33;
    float creases=smoothstep(.48,.61,skinLines);
    float ragged=(.14*nap+.23*(bnC.g-.51));
    // Laid wool and the short fibres over the crest run in different directions.
    vec2 loom=vec2(vRest.z+.57*vRest.x,vRest.y+.45*vRest.x)*vec2(262.,152.);
    loom=mix(loom,vWeft*vec2(220.,147.),kilim);
    float weave=.5*sin(6.28318*loom.x)*cos(6.28318*loom.y);
    weave*=1.-smoothstep(.07,.47,max(fwidth(loom.x),fwidth(loom.y)));
    float pit=smoothstep(.55,.72,bnB.g*.47+bnC.g*.38+bgB.a*.15);
    float rub=clamp(1.17-bnB.a*.73-pit*.71,0.,1.);
    vec3 patina=mix(vec3(.26,.52,.46),vec3(1.),rub);
    diffuseColor.rgb*=mix(vec3(1.),patina,alloy);
    diffuseColor.rgb*=1.+coat*(ragged*.59+.28*(creases-.5)+.18*nap*bgK)
      +hide*(ragged*.44-.11*pit)+wool*(weave*.34+ragged*.57);
    // The caravan blankets have dark wool bindings and the same paired
    // diamond as the woven bridle. Keep each row sharp until a pixel
    // covers a whole row, then settle to the base-dyed yarn.
    vec2 uvT=vWeft;
    vec2 fwT=fwidth(uvT);
    float widthT=max(.0016,min(.1,fwT.x+fwT.y));
    float fineT=1.-smoothstep(.004,.026,widthT);
    float rollT=1.-smoothstep(.006,.022,fwidth(vRest.x));
    vec3 indigoT=vec3(.014,.042,.084);
    vec3 flaxT=vec3(.766,.492,.201);
    vec3 rustT=vec3(.381,.067,.027);
    if(kilim>.5){
      vec2 t=uvT+vec2(.0019*nap,.0027*(bnC.r-.5))*fineT;
      float seam=min(min(t.x,1.-t.x),t.y*.88);
      vec2 square=abs(fract(vec2(7.*t.x,4.4*(t.y-.082)))-.5);
      float diamond=dot(square,vec2(1.));
      float da=widthT*3.2;
      vec3 baseT=diffuseColor.rgb;
      float crossT=smoothstep(.34-da,.34+da,diamond)-smoothstep(.435-da,.435+da,diamond);
      float studT=1.-smoothstep(.082-da,.142+da,diamond);
      vec3 bodyT=mix(baseT,baseT*.51,.34*(.5+.5*cos(39.*t.y)));
      bodyT=mix(bodyT,flaxT,.76*(crossT+studT)*fineT);
      bodyT=mix(bodyT,indigoT,.7*(1.-smoothstep(.16-da,.31+da,diamond))*(1.-studT)*fineT);
      float middle=1.-smoothstep(.048-widthT,.048+widthT,abs(t.y-.451));
      bodyT=mix(bodyT,indigoT,.78*middle);
      float needle=abs(fract(t.x*18.)-.5)*.087;
      float lace=1.-smoothstep(.004,.011+widthT,abs(abs(t.y-.451)+needle-.037));
      bodyT=mix(bodyT,flaxT,lace*fineT*.87);
      float border=1.-smoothstep(.083-widthT,.083+widthT,seam);
      float tick=step(.5,fract(89.*(t.x+t.y)));
      float lineT=1.-smoothstep(.004-widthT*.4,.007+widthT,abs(seam-.064));
      lineT+=1.-smoothstep(.004,.009+widthT,abs(seam-.022));
      vec3 tapeT=mix(indigoT,mix(flaxT,vec3(.934,.798,.489),tick),min(1.,lineT)*fineT);
      bodyT=mix(bodyT,tapeT,border);
      bodyT=mix(bodyT,rustT,(1.-smoothstep(.006,.011+widthT,abs(seam-.044)))*fineT);
      diffuseColor.rgb=bodyT*(1.+weave*.37+ragged*.69);
    } else if(carpet>.5) {
      // Tightly rolled blanket. The banding is transverse to its axis.
      float t=abs(vRest.x);
      float u=1.-smoothstep(.021,.032,abs(t-.143));
      float contrast=rollT;
      float narrow=1.-smoothstep(.004,.007,abs(abs(t-.143)-.041));
      float lineT=1.-smoothstep(.003,.006,abs(t-.079));
      diffuseColor.rgb=mix(diffuseColor.rgb,indigoT,u*.95);
      diffuseColor.rgb=mix(diffuseColor.rgb,flaxT,contrast*(narrow+lineT)*.83);
    }
    diffuseColor.rgb*=1.-coat*.53*(1.-smoothstep(.018,.19,vRest.y));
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
