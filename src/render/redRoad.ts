import { GATES, postSpacing } from '../world/trestles';

// On the Red Road, wheel dust and the low talus are ground from
// the same wall. Use one footprint on both independently lit meshes.
export const RED_ROAD = `
float redRoad(vec3 p) {
  vec3 fade = smoothstep(vec3(17.,7.,-2.82),vec3(38.,16.,1.1),
                         vec3(abs(p.x-190.),abs(p.z+2.),p.y));
  return (1.-fade.x)*(1.-fade.y)*(1.-fade.z);
}
`;

// Invert the exact frame used by the anchor and the four posts. The
// footprint on the dirt stays fixed when the caster leaves the sun map.
function local(p:typeof GATES[number]){
  const c=Math.cos(p.yaw).toFixed(8),s=Math.sin(p.yaw).toFixed(8);
  return `mat2(${c},${s},${(-Math.sin(p.yaw)).toFixed(8)},${c})*(wp.xz-vec2(${p.x.toFixed(4)},${p.z}))`;
}

export const TRESTLE_BED=/* glsl */`
  if(narrows>.01){
    vec2 seat=wp.x<190.5 ? ${local(GATES[0])} : ${local(GATES[1])};
    vec2 end=abs(seat)-vec2(${postSpacing.halfWidth},${postSpacing.halfDepth});
    float grain=(grains.a-.5)*.17+(gravel.b-.5)*.16;
    float socket=length(end)+grain*.28;
    float cover=1.-smoothstep(.08,1.78,length(max(end,0.))+grain);
    float edge=1.-smoothstep(.27,1.06,socket);
    float scour=1.-smoothstep(.27,.77,abs(seat.y+1.38)+grain);
    scour*=1.-smoothstep(.6,1.77,abs(seat.x));
    float oxide=smoothstep(.23,.65,gravel.a+.21*n3.g);
    float powder=edge*(.32+.43*oxide);
    alb=mix(alb,vec3(.119,.047,.028)*(.57+.74*n3.g),powder);
    alb*=1.-.22*cover-.11*scour;
    alb*=1.-.79*(1.-smoothstep(.24,.51,socket));
  }
`;
