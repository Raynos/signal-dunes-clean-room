import type { MeshStandardMaterial } from 'three';
import { replaceChunk } from '../air';

// The ranks stand well out of the light shaft. Take a broad return from
// the brass cases and the same narrow blue slits as the Cantor. Pigment
// and hammer marks stay in the bind coordinates of the moving castings.
export function wardFinish(mat:MeshStandardMaterial){
  const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+':ward';
  mat.onBeforeCompile=(sh,r)=>{
    prev.call(mat,sh,r);
    sh.fragmentShader=replaceChunk(sh.fragmentShader,'#include <roughnessmap_fragment>',/* glsl */`
      #include <roughnessmap_fragment>
      float warmPlate=smoothstep(.026,.186,diffuseColor.r-diffuseColor.b);
      float wardRim=smoothstep(.141,.71,diffuseColor.r)*warmPlate;
      float wardBlue=smoothstep(.012,.094,diffuseColor.b-diffuseColor.r);
      float wardDark=1.-smoothstep(.006,.063,max(diffuseColor.r,diffuseColor.b));
      float metalWear=smoothstep(.53,.776,bnA.g*.41+bnB.b*.32+bnC.g*.27+.055*bgK*(bgB.r-.55));
      float underOxide=smoothstep(.566,.77,bnB.g*.42+bnC.a*.25+bnA.r*.33);
      float pit=smoothstep(.55,.75,bgA.g*.7+bgB.r*.3);
      float wardPolish=clamp(.22+wardRim*.56+.52*metalWear-.51*underOxide-.18*pit*bgK,.03,1.);
      vec3 baseWard=max(vec3(.0001),diffuseColor.rgb);
      vec3 bronzeWard=mix(baseWard*vec3(1.,.82,.67),vec3(.029,.214,.175),underOxide*.87);
      vec3 enamelWard=mix(baseWard*(1.+vec3(.03,.29,.32)),vec3(.28,.117,.056),metalWear*.33);
      diffuseColor.rgb=mix(enamelWard,bronzeWard,warmPlate);
      // Fine staggered incisions around the turned parts. Lose the
      // small marks first and preserve the silhouette at distance.
      float wardLine=35.*vRest.y+.078*bnA.r+.165*sin(24.*vRest.x+12.*vRest.z);
      float groove=1.-smoothstep(.037,.104,abs(fract(wardLine)-.5));
      float incised=groove*warmPlate*wardRim*(1.-smoothstep(.075,.41,fwidth(wardLine)));
      float wardGrain=(bgA.r-.5)*.91+(bgB.r-.5)*.84;
      diffuseColor.rgb*=max(.19,1.+.55*bgK*wardGrain+.17*(bnA.g-.5)-.26*incised-.47*pit*bgK);
      roughnessFactor=clamp(.63-.349*wardPolish+.14*wardDark+.32*pit*bgK,.205,.95);
      float wardHeight=bgK*(.0021*wardGrain-.0029*pit)-.00063*incised+.0014*(bnC.r-.5);
    `);
    sh.fragmentShader=replaceChunk(sh.fragmentShader,'#include <normal_fragment_maps>',/* glsl */`
      #include <normal_fragment_maps>
      vec3 vxWard=dFdx(-vViewPosition),vyWard=dFdy(-vViewPosition);
      vec3 sxWard=cross(vyWard,normal),syWard=cross(normal,vxWard);
      float detWard=dot(vxWard,sxWard);
      vec3 hWard=sign(detWard)*(dFdx(wardHeight)*sxWard+dFdy(wardHeight)*syWard)/max(abs(detWard),1.e-9);
      normal=normalize(normal-hWard*min(.69,.34/max(.0001,length(hWard))));
    `);
    sh.fragmentShader=replaceChunk(sh.fragmentShader,'#include <opaque_fragment>',/* glsl */`
      #ifdef USE_FOG
      {
        vec3 n=normalize((vec4(normal,0.)*viewMatrix).xyz);
        vec3 v=normalize(cameraPosition-vAtmoWorld);
        vec3 r=reflect(-v,n);
        float e=1.-clamp(dot(n,v),0.,1.);
        float flank=max(0.,dot(n,normalize(vec3(-.6,.55,.58))));
        float upLight=.11+.89*smoothstep(-.49,.76,n.y);
        float window=abs((r.x*r.x-r.z*r.z)*.81+r.z*r.x*1.12);
        float stripe=smoothstep(.71,.976,window)*(.79+.21*wardPolish);
        vec3 tint=sqrt(max(vec3(0.),diffuseColor.rgb));
        vec3 fill=vec3(.111,.049,.024)+flank*vec3(.341,.39,.43)+vec3(.063,.09,.126)*upLight;
        float rolled=smoothstep(.79,.96,1.-abs(r.y-.51))*smoothstep(.47,.961,window);
        float shadowBand=1.-.73*smoothstep(-.057,.17,r.y)*(1.-smoothstep(.24,.43,r.y));
        float lacquer=wardBlue*(1.-wardDark);
        vec3 reflection=vec3(.59,.76,.94)*(.029+stripe)*(.163+.837*upLight)*shadowBand
          +vec3(.81,.37,.098)*smoothstep(.87,.976,-r.z)+rolled*vec3(1.54,1.46,1.24);
        outgoingLight+=diffuseColor.rgb*fill*(.29+.29*warmPlate+.48*lacquer);
        outgoingLight+=reflection*(.04+tint)*(.024+.39*wardPolish+.46*e*e)
          *(.16+.79*warmPlate+.53*lacquer)*(1.-.65*wardDark);
        outgoingLight+=vec3(.102,.218,.264)*e*e*(.23+lacquer);
      }
      #endif
      #include <opaque_fragment>`);
  };
}
