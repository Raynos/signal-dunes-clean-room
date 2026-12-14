// Grazing light under the market stalls, between the ribs and against
// boots on moving surfaces. Reuse the empty alpha channels at the two
// half-resolution ends of the bloom pyramid. No normals buffer or
// previous frame. A custom perspective projection changes with every
// aim, aspect change or push through a doorway.
export const contactView = /* glsl */ `
uniform highp sampler2D tRelief;
uniform vec4 uRelief;   // near, near / far, view metres per pixel at 1 m (xy)
uniform float uContact;

float eyeDepth(ivec2 px) {
  float d=texelFetch(tRelief,px,0).r;
  return uRelief.x/((1.-d)+d*uRelief.y);
}
`;

export const measureContact = /* glsl */ `
// Camera rays have positive forward Z. Single-sided differences stay on
// this surface when a boot, peg or tassel ends part way across the tap.
float localRise(float z, ivec2 p, ivec2 ax) {
  float a=z-eyeDepth(p-ax), b=eyeDepth(p+ax)-z;
  return abs(a)<abs(b)?a:b;
}

float shelter(ivec2 p, ivec2 limit, vec3 view, float z, vec3 n, vec2 stepPx) {
  ivec2 xy=clamp(p+ivec2(round(stepPx)),ivec2(0),limit);
  float h=eyeDepth(xy);
  vec3 delta=view*(h-z)+vec3(vec2(xy-p)*uRelief.zw*h,0.);
  float r2=dot(delta,delta);
  // Ignore coplanar relief and bound each occluder in world space.
  // A hand against the cliff half a valley away must cast nothing.
  return max(0.,(dot(n,delta)-.0025)*inversesqrt(r2+.00008)-.052)
    * max(0.,1.-r2*.78)/(1.+r2*3.);
}

float contact(ivec2 p) {
  ivec2 size=textureSize(tRelief,0);
  if(any(lessThan(p,ivec2(1)))||any(greaterThanEqual(p,size-1)))return 0.;
  float z=eyeDepth(p);
  if(z>48.)return 0.;
  vec3 view=vec3((vec2(p)+.5-vec2(size)*.5)*uRelief.zw,1.);
  vec2 slope=vec2(localRise(z,p,ivec2(1,0)),localRise(z,p,ivec2(0,1)));
  if(max(abs(slope.x),abs(slope.y))>.032*z+.032)return 0.;
  vec2 g=slope/((z+slope)*uRelief.zw);
  vec3 n=normalize(vec3(g,-1.-dot(g,view.xy)));

  // Adjacent cells interleave the bearings. There is no clock jitter
  // as a player studies a still subject.
  float cell=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float a=cell*1.04719755;
  vec2 ray=vec2(cos(a),sin(a));
  float extent=clamp(.51/(z*uRelief.w),5.,46.);
  float travel=.76+.44*fract(cell*4.517);
  vec2 nearTap=vec2(max(1.5,extent*.083),max(3.,extent*.37))*travel;
  float sum=0.;
  for(int i=0;i<6;i++){
    float h0=shelter(p,size-1,view,z,n,ray*nearTap.x);
    float h1=shelter(p,size-1,view,z,n,ray*nearTap.y);
    float h2=shelter(p,size-1,view,z,n,ray*extent*travel);
    sum+=max(max(h0,h1),h2);
    ray=mat2(.5,.8660254,-.8660254,.5)*ray;
  }
  return min(.69,sum*.237)*(1.-smoothstep(17.,48.,z));
}
`;

export const filterContact = /* glsl */ `
float quietContact(float centre) {
  ivec2 p=ivec2(gl_FragCoord.xy)*2+1;
  float z=eyeDepth(p);
  if(z>48.)return 0.;
  float weight=2.;
  float sum=weight*centre;
  ivec2 cell=ivec2(gl_FragCoord.xy);
  ivec2 extent=textureSize(tBase,0)-1;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    if(x==0&&y==0)continue;
    ivec2 q=clamp(cell+ivec2(x,y),ivec2(0),extent);
    float dz=abs(eyeDepth(p+(q-cell)*2)-z)/(.028+z*.008);
    float w=(x*y==0?1.6:1.)*(1.-smoothstep(.16,1.,dz));
    sum+=w*texelFetch(tBase,q,0).a;
    weight+=w;
  }
  return sum/weight;
}
`;

// The half-size lattice samples the second pixel of each pair. At a
// discontinuity do not let the final bilinear read borrow a dark crease
// from a ledge behind the foreground silhouette.
export const resolveContact = /* glsl */ `
float readContact(vec2 uv, float raw) {
  if(raw<.0005)return 0.;
  ivec2 size=textureSize(tRockDepth,0);
  ivec2 px=clamp(ivec2(uv*vec2(size)),ivec2(0),size-1);
  float d=texelFetch(tRockDepth,px,0).x;
  float z=uRelief.x/((1.-d)+d*uRelief.y);
  if(z>=48.)return 0.;
  ivec2 hi=textureSize(tBloom,0)-1;
  vec2 tc=vec2(px-1)*.5;
  ivec2 base=ivec2(floor(tc));
  vec2 part=fract(tc);
  float sum=0., weight=0.;
  for(int i=0;i<4;i++){
    ivec2 off=ivec2(i%2,i/2);
    vec2 k=mix(1.-part,part,vec2(off));
    if(k.x*k.y==0.)continue;
    ivec2 tap=clamp(base+off,ivec2(0),hi);
    float s=texelFetch(tRockDepth,tap*2+1,0).r;
    float dz=abs(uRelief.x/((1.-s)+s*uRelief.y)-z)/(.026+z*.006);
    float w=k.x*k.y*(1.-smoothstep(.25,1.,dz));
    sum+=texelFetch(tBloom,tap,0).a*w;
    weight+=w;
  }
  return sum/max(.26,weight);
}
`;
