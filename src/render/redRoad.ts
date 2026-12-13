// On the Red Road, wheel dust and the low talus are ground from
// the same wall. Use one footprint on both independently lit meshes.
export const RED_ROAD = `
float redRoad(vec3 p) {
  vec3 fade = smoothstep(vec3(17.,7.,-2.82),vec3(38.,16.,1.1),
                         vec3(abs(p.x-190.),abs(p.z+2.),p.y));
  return (1.-fade.x)*(1.-fade.y)*(1.-fade.z);
}
`;
