import * as THREE from 'three';
import type { SingerSegment } from '../core/contracts';
import { clamp, lerp, smoothstep } from '../core/math';
import { footHeight } from '../mounts/singerFrame';
import { arc, SingerSkin } from './singerSkin';

const root=0x2c1d28, fold=0x492831, sinew=0x855349, horn=0xc68a53;
const bronze=0x996042, flint=0x4e4142, chalk=0xf0d7a4, cream=0xd2b57e;
const gill=0x204a4a, salt=0x81dccc;
const {sin,cos,abs,PI} = Math;

/** A continuous layer under the shingled back. The protected folds
 * inside each joint remain red and unpolished. */
function muscle(s:SingerSkin) {
  s.panel(s.near?32:18,(s.n-1)*(s.near?6:3),(u,v)=>{
    const a=(u-.5)*arc, k=v*(s.n-1);
    const ring=.5-.5*cos(arc*k);
    const r=s.radius(k)*(.882+.021*sin(a*11+.9*k)-.047*ring);
    const lower=cos(a)<-.14;
    const tendon=smoothstep(.66,.97,cos(12*a+.27*sin(3*k)));
    const c=lower?(tendon>.9?cream:sinew):(ring>.6?root:fold);
    s.point(1.04*r*sin(a),r*cos(a)*(lower?.92:1),k*s.interval,c,.56+.34*tendon+.18*cos(arc*k),.78);
  });
  const r=s.radius(s.n-1);
  s.panel(14,6,(u,v)=>{
    const a=(u-.5)*arc, b=r*(1-v)*.868;
    s.point(sin(a)*b,cos(a)*b-.6*v*v,(s.n-1)*s.interval+3*v,flint,.84,.63);
  });
}

/** The smooth channel on the third scale carries a pair of feet. Its
 * inner surface is planar in the rider frame for the full stance. */
function keel(s:SingerSkin,i:number,seat:number) {
  const r=s.radius(i), seated=i===seat;
  const length=s.interval;
  s.panel(s.near?12:6,s.near?10:6,(u,v)=>{
    const a=2*u-1, b=abs(a);
    const rib=smoothstep(.47,.82,b)-smoothstep(.85,1,b);
    const notch=sin(i*7.3+4*a)*.033+.023*sin(i*2+8*a);
    const lip=smoothstep(.79,.92,v)-smoothstep(.92,1,v);
    const x=r*.286*a;
    const tail=.6-.22*b+.1*notch;
    const z=length*(i+lerp(i===0?-.05:-.66,tail,v));
    const face=.835+.159*smoothstep(0,.35,v)+.024*sin(PI*v)
      +.037*rib-.113*smoothstep(.9,1,v)+.008*lip-.12*smoothstep(.78,1,b);
    const bevel=smoothstep(.31,.71,b)+smoothstep(.62,1,abs(z-i*length));
    const y=seated?lerp(footHeight,face,clamp(bevel,0,1)):face+.033*(1-b);
    const stripe=(!seated&&b<.1&&v>.38&&v<.81)||rib>.92;
    const ink=v<.16||v>.95||b>.95?root:lip>.5?cream:stripe?horn:flint;
    const k=.72+.23*sin(v*PI)+.21*rib+notch-.36*smoothstep(.84,1,b);
    s.point(x,y*r,z,ink,k,.66,0,i);
  });
}

// Sweep each wing back across the next socket. Four growth ridges and a
// salt-polished return underneath the thick trailing edge. A few gaps let
// you see how far the plate continues beneath the one in front of it.
function scute(s:SingerSkin,i:number,side:number) {
  const r=s.radius(i), z=i*s.interval;
  const worn=sin(i*7.2+side*2.54);
  const split=worn<-.51;
  const missing=.24+.054*sin(i*4.17);
  const crown=smoothstep(8,1,i)*.62+smoothstep(12,19,i)*.32;
  const size=smoothstep(.68,1.9,r);
  const patina=sin(i*2.85+side*.38);
  s.panel(s.near?18:9,s.near?10:6,(u,v)=>{
    const t=side<0?1-u:u;
    const chip=split?smoothstep(.084,.008,abs(t-.71+missing*.68))*smoothstep(.67,1,v):0;
    const a=(.158+t*(1.22+sin(i*1.16)*.049)+.023*sin(v*PI))*side;
    const sweep=.22*(1-cos(t*3.65))+.11*sin(PI*t);
    const flute=.5+.5*cos(arc*(4*t+.46*v+.03*patina));
    const raised=sin(smoothstep(.02,.37,v)*PI*.46);
    const lower=smoothstep(.912,1,v);
    const bevel=smoothstep(.70,.9,v)*(1-lower);
    const rim=smoothstep(.77,.99,t);
    const joint=smoothstep(0,.16,t);
    const w=.832+.17*raised+.004*patina+.017*flute**3-.061*rim
      -.047*(1-joint)-.157*lower+.061*bevel-.07*chip+.048*crown;
    const tip=(.41+.03*flute+sin(PI*t)*.06)*(1-.14*(1-size));
    const offset=lerp(i?-.61:-.06,tip,v)-.049*lower + sweep*(.17+.91*v)+.019*worn-.23*chip;
    const ink=v<.19||lower>.8?root:bevel>.94?(chip>.15?horn:chalk):
      rim>.65?flint:v>.64?horn:(i%6===1?flint:bronze);
    const shade=(.75+.18*flute**3+.12*patina+.12*bevel+.09*joint)
      *(.53+.47*raised)*(.77+.23*joint)*(1-.37*chip);
    s.point(sin(a)*r*w*1.04,cos(a)*r*w,z+offset*s.interval,ink,shade,.71-.32*bevel,0,i);
  });
}

// The resonating valves run just below the plates. A wave of light
// moves beneath their ribs when the animal sounds.
function valve(s:SingerSkin,i:number,side:number) {
  const r=s.radius(i), z=i*s.interval;
  s.panel(s.near?8:5,s.near?9:6,(u,v)=>{
    const t=side<0?1-u:u;
    const b=t*2-1;
    const a=(1.62+.36*b*(.46+.54*sin(PI*v)))*side;
    const rim=abs(b);
    const fan=Math.pow(sin(PI*v),.48);
    const aperture=fan*(1-smoothstep(.04,.34,rim));
    const r0=r*(.843+.141*fan+.072*rim*fan+.013*sin(arc*3*v)-.038*aperture);
    const along=(v-.27)*s.interval+.52*b;
    const c=aperture>.48?salt:rim>.77?sinew:gill;
    s.point(sin(a)*r0*1.07,cos(a)*r0,z+along,c,.65+rim*.25,.37,aperture**3,i);
  });
}

// Paired keels comb the sand. An exposed, ribbed web joins the root
// to the back. Short and blunt beside a rider, taller towards the tail.
function crest(s:SingerSkin,i:number,side:number,seat:number) {
  const r=s.radius(i), z=i*s.interval;
  const h=(.31+.52*smoothstep(seat,seat+6,i))*(.9+.17*sin(i*.93+.65*side));
  const a=.315+.051*sin(PI*i/5), x=side*r*sin(a);
  const k=r*h;
  const rootAt=new THREE.Vector3(x,r*.882,z-.393*s.interval);
  const third=new THREE.Vector3(x+side*k*.145,r*.961+k*.56,z-.22*s.interval);
  const tip=new THREE.Vector3(x+side*k*.75,r*.953+k,z+k*.65+.31);
  const ledge=new THREE.Vector3(x+side*r*.15,r*.906,z+.51*s.interval);
  const top=new THREE.Vector3(), foot=new THREE.Vector3(), p=new THREE.Vector3();
  const offset=(u:number,v:number)=>{
    top.copy(rootAt).multiplyScalar((1-u)**2).addScaledVector(third,2*u*(1-u)).addScaledVector(tip,u*u);
    foot.copy(rootAt).lerp(ledge,Math.pow(u,.62));
    return p.copy(foot).lerp(top,v);
  };
  for(const face of [-1,1]) {
    s.panel(s.near?8:5,s.near?6:3,(u,v)=>{
      const a=face===1?u:1-u;
      const vein=.5+.5*cos(arc*(3*a+.29*v));
      offset(a,v);
      const spread=.072*r*(.81+.19*vein)*sin(v*PI)*(1-a)*a*3;
      const stained=smoothstep(.14,.91,v);
      // u=1 folds around the trailing edge and lands on the same seam.
      s.point(p.x+face*spread,p.y,p.z,v<.2?root:vein>.84?bronze:sinew,
        (.36+.56*stained)*(.58+.42*vein),.56,.03*vein,i);
    });
  }
  s.tine(rootAt,third,tip,r*.119,1.42,bronze,chalk,i);
  if(s.near) {
    const shoulder=offset(.53,.64).clone();
    s.tine(shoulder,tip.clone().lerp(ledge,.4),ledge,r*.047,1.24,sinew,horn,i);
  }
}

/** An eye is recessed under each cheek plate. There are no human
 * pupils or brows. The membrane closes around a narrow song light. */
function cheek(s:SingerSkin,side:number) {
  const r=s.radius(0);
  s.panel(s.near?18:12,s.near?12:8,(u,v)=>{
    const x=side<0?1-u:u;
    const a=(.5+x*.96)*side;
    const d=Math.hypot((x-.59)*2.41,(v-.37)*3.88);
    const eye=1-smoothstep(.31,.6,d);
    const orbit=1-smoothstep(.09,.27,abs(d-.66));
    const edge=smoothstep(.77,.92,v)-smoothstep(.92,.99,v);
    const plate=1.002+.137*orbit+.079*edge+.095*eye-.12*smoothstep(.91,1,v);
    const z=(v-.29)*1.08*r+.36*sin(x*4.7);
    const ink=eye>.67?gill:orbit>.4?cream:d<.7?root:edge>.6?chalk:bronze;
    const light=eye*(1-smoothstep(.018,.091,abs(v-.35)));
    s.point(sin(a)*r*plate*1.07,cos(a)*r*plate,z,ink,.89+.19*edge,eye>.4?.21:.64,light,0);
  });
  const start=new THREE.Vector3(r*.59*side,r*.63,.33);
  s.tine(start,new THREE.Vector3(r*.91*side,r*1.39,.46),
    new THREE.Vector3(r*1.07*side,r*1.32,3.34),.64,1.26,flint,chalk,0);
}

export function lipAxis(q:number,r:number,axis:THREE.Vector3,pivot:THREE.Vector3) {
  const a=q*PI*.5;
  axis.set(cos(a),-sin(a),0);
  pivot.set(sin(a)*r,cos(a)*r,0);
}

// Four overlapping scoops share a joint at the rim. The enamel wraps
// round each lip into red, ridged baleen on the opposite side.
function jaws(s:SingerSkin) {
  const r=s.radius(0), p=new THREE.Vector3();
  for(let q=0;q<4;q++){
    const joint=s.n+q;
    const centre=q*PI*.5;
    const long=q%2===1?1.33:q===0?1.51:1.39;
    const surface=(u:number,v:number,inner:number)=>{
      const wing=2*u-1;
      const a=centre+wing*.795;
      const top=1-.965*Math.pow(v,1.72);
      const curl=.068*cos(PI*wing) + .027*cos(PI*wing*5);
      const edge=1-smoothstep(.78,.99,abs(wing));
      const thick=sin(PI*v)*edge;
      const w=r*(top*(.994+curl*thick+.024*sin(PI*v))-.146*thick*inner);
      const z=-long*r*(v-.047)+.59*v*wing*wing+.073*sin(wing*7);
      p.set(sin(a)*w,cos(a)*w,z);
    };
    for(const inside of [0,1]){
      s.panel(s.near?16:10,s.near?15:9,(u,v)=>{
        surface(u,v,inside);
        const edge=abs(2*u-1);
        const channel=.5+.5*cos(arc*(4*u+.13*sin(v*5)));
        const tooth=smoothstep(.73,.86,v)+smoothstep(.8,.91,edge);
        const c=tooth>.9?chalk:inside?(channel>.76?sinew:fold):channel<.22?flint:bronze;
        const sheen=inside?.37:.68;
        s.point(p.x,p.y,p.z,c,(.73+.27*channel)*(inside?.79:1),sheen,inside*.017*channel,joint);
      },!inside);
    }
    const teeth=s.near?10:5;
    for(const side of [0,1])for(let i=0;i<teeth;i++){
      const v=.12+.68*i/teeth;
      surface(side?.96:.04,v,1);
      const start=p.clone(), size=.86+.083*sin(i*7.8+q);
      const end=p.clone().multiplyScalar(.76*size);
      end.z=p.z+.66;
      const mid=start.clone().lerp(end,.42);
      mid.z-=.33;
      s.tine(start,mid,end,.12,.83,horn,cream,joint);
    }
  }
  // A deep throat, bright only at the call. Successive folds recede
  // instead of a flat emissive disc at the front of the animal.
  s.panel(s.near?40:24,s.near?27:16,(u,v)=>{
    const a=u*arc, ring=.5+.5*cos(arc*(v*6+.089*sin(4*a)));
    const rib=.5+.5*sin(12*a+2*v);
    const w=r*(.97-.97*v**1.9)*(1-.138*ring-.061*rib);
    const light=smoothstep(.29,.94,v)*(.08+.79*ring**4+.13*rib);
    s.point(w*sin(a),w*cos(a),-r*.01+v*7.6,ring>.64?fold:root,.82+.3*rib,.4,-light,0);
  },true);
}

export function singerShell(segments:SingerSegment[],spacing:number,seat:number,near:boolean) {
  const s=new SingerSkin(segments,spacing,near);
  muscle(s);
  for(let i=0;i<s.n;i++) {
    keel(s,i,seat);
    for(const side of [-1,1]){
      scute(s,i,side);
      if(i>0&&i<s.n-1)valve(s,i,side);
      if(i>0&&i<s.n-2)crest(s,i,side,seat);
    }
  }
  for(const side of [-1,1])cheek(s,side);
  jaws(s);
  return s.geometry();
}
