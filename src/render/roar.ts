import type { Vector3, Vector4 } from 'three';
import type { UzurTor } from '../boss/uzurTor';

/** The wake is the only non-combat cry. Fix its origin to the jaw at
 * the instant of release. A later turn must not drag the front with it. */
export function firstRoar(out:Vector4,actor:Pick<UzurTor,'state'|'stateT'|'firstCry'>|undefined,eye:Vector3,quiet:boolean){
  out.w=-1;
  const cry=actor?.firstCry;
  if(quiet||actor?.state!=='waking'||!cry||cry.w<0)return;
  const age=actor.stateT-cry.w;
  if(age<0||age>2.12)return;
  out.set(cry.x-eye.x,cry.y-eye.y,cry.z-eye.z,age);
}

// Signed distance from the view ray to a spherical front in world
// metres. Only bend light coming from behind the tangent. Both samples
// must clear the foreground, including the courier and the camel.
export const pressureFront=/* glsl */`
uniform vec4 uCry;
uniform mat4 uBackProject;
uniform sampler2D tRockDepth,tAirGrain;
uniform vec2 uProjection;

vec3 toEye(vec2 tc,float depth) {
  vec4 p=uBackProject*vec4(tc*2.-1.,depth*2.-1.,1.);
  return p.xyz/max(.00001,p.w);
}

float shellLip(float off,float w){
  float t=off/w;
  return exp(-t*t);
}

vec3 airDisplacement(vec2 tc) {
  vec3 jaw=uCry.xyz;
  vec3 ray=normalize(toEye(tc,.5));
  float along=dot(jaw,ray);
  if(along<9.)return vec3(0.);
  vec3 miss=ray*along-jaw;
  float d=length(miss);
  vec2 grain=texture2D(tAirGrain,vec2(miss.x-miss.z*.65,miss.y)*.0094).rg;
  vec3 bearing=miss/max(1.,d);
  vec2 seam=texture2D(tAirGrain,(bearing.xy+vec2(.17,.74)*bearing.z)*1.81+grain*.057).rg;
  float radius=8.+uCry.w*173.;
  float width=1.72+.029*radius;
  float offset=d-radius+width*(1.37*(grain.y-.51)+.81*(seam.x-.54));
  float crest=shellLip(offset,width);
  float tail=shellLip(offset+width*2.14,width*1.84);
  float echo=shellLip(offset+47.,width*.68);
  echo*=smoothstep(57.,89.,radius);
  float signal=crest+.46*tail+.58*echo;
  if(signal<.001)return vec3(0.);
  float edge=max(5.,.036*along);
  float view=length(toEye(tc,texture2D(tRockDepth,tc).r));
  float visible=smoothstep(along-edge,along+edge,view);
  float fall=visible*smoothstep(7.,22.,radius)*(1.-smoothstep(127.,346.,radius));
  fall*=(.28+.81*grain.x)*(.38+.89*smoothstep(.31,.691,seam.y));
  vec3 axisX=normalize(uBackProject[0].xyz);
  vec3 axisY=normalize(uBackProject[1].xyz);
  vec2 direction=vec2(dot(miss,axisX),dot(miss,axisY))/max(1.,d);
  vec2 offsetUv=direction*uProjection*.0054*fall*(crest-.6*tail+.39*echo);
  float tapped=length(toEye(tc+offsetUv,texture2D(tRockDepth,tc+offsetUv).r));
  offsetUv*=smoothstep(along-edge,along+edge,tapped);
  return vec3(offsetUv,fall*(crest-.42*tail+.39*echo));
}
`;
