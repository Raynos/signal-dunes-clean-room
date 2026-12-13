import type * as THREE from 'three';
import { smoothstep } from '../core/math';
import { replaceChunk } from '../render/air';

/** A wall can leave less space than the diameter of the hood. In that
 * case let the orbit pass through the courier, keeping the wall, the
 * player's aim and the shadow intact. Include the lifted hem on a slide. */
export function hoodCoverage(eye: THREE.Vector3, feet: THREE.Vector3, pitch=0) {
  const dy = eye.y-feet.y;
  const d = Math.hypot(eye.x-feet.x,eye.z-feet.z,Math.max(.22-dy,dy-1.82,0));
  // In a steep pull the lens is already beside the head, aimed above it.
  // Retain the arm and the hand against the sky while the feet are low.
  const climb=smoothstep(.48,1.08,pitch);
  return smoothstep(.61-.15*climb,1.12-.46*climb,d);
}

const coverage = {value:1};
const attached = new WeakSet<THREE.Material>();

export function hoodFabric(mat:THREE.Material) {
  if (attached.has(mat)) return;
  attached.add(mat);
  const before=mat.onBeforeCompile, name=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>name+':hood';
  mat.onBeforeCompile=(sh,r)=>{
    before.call(mat,sh,r);
    sh.uniforms.uCoverage=coverage;
    // The same screen sample on the skin and every fold prevents layers
    // adding back to a solid surface. Only the colour pass is perforated.
    sh.fragmentShader='uniform float uCoverage;\n'+replaceChunk(sh.fragmentShader,
      '#include <clipping_planes_fragment>', /* glsl */ `
      #include <clipping_planes_fragment>
      if (uCoverage<1.) {
        float k=fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        if(k>=uCoverage)discard;
      }
      `);
  };
}

export function setHoodCoverage(value:number) { coverage.value=value; }
