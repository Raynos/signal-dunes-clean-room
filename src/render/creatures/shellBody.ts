// The Dune King. A filter-feeder carrying half the white coast on its back.
// Pale calcified plates, dark nacre at a fresh fracture, orange gills in the joint.
// All pieces share one indexed skin. No transparent fins or separate eyes.
import { Vector3, Float32BufferAttribute } from 'three';
import { Geo, RigDef, R, hash, lerp, mixc, ramp, type BeastModel, type V3 } from './beastKit';

class Carapace extends Geo {
  valves: number[] = [];
  mark(index:number,x:number,y:number,key:number) {
    while(this.valves.length < index*3) this.valves.push(0,0,0);
    this.valves.push(x,y,key);
  }
  override build() {
    const geometry=super.build();
    const packed=new Float32Array(geometry.attributes.position.count*3);
    packed.set(this.valves);
    geometry.setAttribute('valve',new Float32BufferAttribute(packed,3));
    return geometry;
  }
}

const blue = 0x28363d, black = 0x201e25, blood = 0x5c291e, hinge = 0x844634;
const chalk = 0xefdfc4, lip = 0xffefd0, sand = 0xc09a70, red = 0x91482d, ochre = 0xde823c;
const pearl = 0x93b1aa, ember = 0xff931c;
const PI = Math.PI;
const v = (a: V3) => new Vector3(...a);
const xyz = (p: Vector3) => p.toArray() as V3;
const lerp3 = (a: V3,b: V3,t: number) => xyz(v(a).lerp(v(b),t));

/** A limpet-like valve built from the inside out. At the edge the surface turns
 * through the pale lip and tucks back under a dark free rim. Angle is a material
 * coordinate, keeping each ridge aligned with its tooth even along a chipped edge. */
function scute(g: Carapace, bone: number, c: V3, axis: V3, normal: V3, w: number, l: number, h: number,
               color: number, seed: number, sides = 32, teeth = 7) {
  const n = v(normal).normalize(), u = v(axis).cross(n).normalize(), t = n.clone().cross(u);
  const pos = v(c);
  const rings = [
    [0.12,1.03], [.30,.98], [.54,.82], [.72,.61], [.81,.44], [.845,.345],
    [.852,.382], [.95,.19], [.986,.11], [1,.025], [.996,-.07], [.958,-.18], [.68,-.24],
  ];
  const colors = [sand,color,color,color,mixc(color,sand,.28),sand,color,color,lip,lip,sand,red,blue];
  const start = g.pos.length/3;
  const crown = g.vert(...xyz(pos.clone().addScaledVector(n,h*1.04)),color,bone);
  g.mark(crown,0,0,seed);
  for (let r = 0; r < rings.length; r++) {
    const [rad,z] = rings[r];
    for (let j = 0; j < sides; j++) {
      const a = 2*PI*j/sides;
      const s = Math.sin(a), b = Math.cos(a), f = hash(seed+j*7.14);
      const channel = Math.pow(.5+.5*Math.cos(a*teeth+.9*s+seed),3);
      const rib = Math.pow(1-channel,.36);
      const chip = f > .935 ? .091 : 0;
      const edge = ramp(rad,.6,1);
      const size = rad*(1+edge*(.05*channel-chip+.017*(f-.5)));
      // Bulbous leading side, pulled aft into a point.
      const x = w*b*size*(1-.29*s*rad);
      const y = l*size*(s + .11*Math.pow(Math.max(0,s),8)*rad);
      const profile = z + (.14*rib-.087 + .058*Math.sin(a*3+seed))*rad;
      const p = pos.clone().addScaledVector(t,y).addScaledVector(u,x).addScaledVector(n,h*profile);
      const stain = Math.pow(Math.max(0,Math.sin(a*3+seed+rad*.93)),6);
      const patina = mixc(colors[r], r<6?red:blue, (.32*stain+.21*channel)*rad+(chip>0?.22*edge:0));
      const id = g.vert(...xyz(p),patina,bone, (.80+rib*.21+.08*(f-.5))*(r===12?.42:1));
      g.mark(id,rad*b,rad*s,seed);
      const next = j===sides-1?id+1-sides:id+1;
      if (r===0) g.idx.push(crown,id,next);
      else g.idx.push(id-sides,id,next,next,next-sides,id-sides);
    }
  }
  const bottom = g.vert(...xyz(pos.addScaledVector(n,-h*.32)),black,bone,.48);
  g.mark(bottom,0,0,seed);
  const last = start+1+sides*(rings.length-1);
  for (let j=0; j<sides; j++) g.idx.push(bottom,last+(j+1)%sides,last+j);
}

/** Collars around the joint are separate growth layers of the white shell. */
function sleeve(g: Geo, part: number, a: V3, b: V3, r: number, k: number, col: number, tip=false) {
  g.tube([
    R(a,r*.57,r*.5,black,part), R(lerp3(a,b,.09),r*.76,r*.7,hinge,part),
    R(lerp3(a,b,.19),r*.75,r*.73,blue,part), R(lerp3(a,b,.22),r,r*.92,sand,part),
    R(lerp3(a,b,.25),r*1.08,r,lip,part), R(lerp3(a,b,.49),r,r*.87,col,part),
    R(lerp3(a,b,.78),r*k*1.14,r*k,tip?red:col,part), R(lerp3(a,b,.87),r*k*1.24,r*k*1.12,tip?blue:sand,part),
    R(lerp3(a,b,.91),r*k,r*k*.86,blue,part), R(b,r*k*.79,r*k*.7,black,part),
  ],{radial:12,side:[0,0,1],under:blue,underAmt:.69,shade:(i,a)=>.82+.14*Math.cos(4*a)+.05*Math.sin(a+1.7*i)});
}

export const suffix = (s: number) => s>0?'r':'l';
export function legOf(s: number, i: number) {
  const knee: V3 = [s*[1.87,2.06,1.76][i], [1.43,1.55,1.36][i], [-.64,.53,1.54][i]];
  const root: V3 = [s*[.86,.96,.77][i], .87, [-.37,.29,.84][i]];
  const foot: V3 = [s*[2.3,2.48,1.97][i], .03, [-1.08,.62,1.97][i]];
  return {root,knee,foot};
}
export function armOf(s: number) {
  return {
    root:[s*.76,.98,-.69] as V3, joint:[s*1.88,.64,-.89] as V3, palm:[s*1.52,.75,-1.89] as V3,
  };
}

function pincer(g: Carapace, rig: RigDef, torso: number, s: number, points: BeastModel['points']) {
  const side = suffix(s);
  const {root,joint,palm} = armOf(s);
  const shoulder = rig.bone('shoulder_'+side,torso,root);
  const elbow = rig.bone('elbow_'+side,shoulder,joint);
  const hand = rig.bone('hand_'+side,elbow,palm);
  const thumb = rig.bone('thumb_'+side,hand,[s*1.39,.68,-2.09]);
  points['claw_'+side] = [hand,[-s*.068,.015,-.193]];
  sleeve(g,shoulder,root,joint,.251,1.08,pearl);
  sleeve(g,elbow,joint,palm,.296,.72,red);
  // The broad claw base is swept back over the hinge. The inner thumb can move
  // independently while the main crescent keys into sand.
  g.tube([
    R([s*1.67,.69,-1.47],.17,.18,blue,hand),
    R([s*1.63,.72,-1.57],.31,.262,red,hand),
    R([s*1.59,.79,-1.72],.425,.331,sand,hand),
    R([s*1.55,.79,-1.94],.46,.36,chalk,hand),
    R([s*1.54,.74,-2.12],.407,.344,chalk,hand),
    R([s*1.58,.73,-2.26],.285,.306,sand,hand),
    R([s*1.56,.68,-2.4],.196,.255,red,hand),
    R([s*1.50,.58,-2.57],.146,.173,blue,hand),
    R([s*1.38,.49,-2.71],.11,.108,black,hand),
    R([s*1.22,.43,-2.78],.067,.059,black,hand),
    R([s*1.11,.39,-2.79],.01,.01,sand,hand),
  ],{side:[1,0,0],radial:20,under:blue,underAmt:.86,scale:(i,a)=>1+Math.cos(a*5)*.041,shade:(i,a)=>.84+.135*Math.sin(5*a+.2*i)});
  // Inlaid ridge. A worn groove continues around the hinge on the exposed face.
  scute(g,hand,[s*1.63,1.011,-1.965],[s*.18,0,1],[s*.42,1,-.15],.312,.5,.15,chalk,11+s,24,5);
  g.tube([
    R([s*1.4,.68,-1.98],.16,.22,blood,thumb),
    R([s*1.22,.677,-2.094],.16,.212,red,thumb),
    R([s*1.08,.63,-2.17],.156,.18,ochre,thumb),
    R([s*.962,.592,-2.326],.12,.14,blue,thumb),
    R([s*.921,.545,-2.49],.085,.105,black,thumb),
    R([s*.966,.468,-2.62],.049,.058,black,thumb),
    R([s*1.04,.417,-2.69],.013,.013,sand,thumb),
  ],{radial:14,under:black,underAmt:.8});
  for (let i=0; i<4; i++) {
    const j=i/3, h=.117-.06*j;
    g.shard([s*(1.425-.117*j),.694-j*.158,-2.31-j*.36],[s*(1.20-.053*j),.638-j*.14,-2.37-j*.35],h,red,hand,{sides:6,col1:lip});
    g.shard([s*(1.094-.13*j),.64-j*.123,-2.21-j*.29],[s*(1.246-.13*j),.59-j*.12,-2.26-j*.29],h*.7,blue,thumb,{sides:6,col1:lip});
    // Weathered teeth comb the outside of each claw. A missing tooth on the right.
    const x=1.974-.06*i;
    if (s<0||i!==2) g.shard([s*(x-.09),.77,-1.77-j*.46],[s*(x+.2),.85+h,-1.52-j*.54],h*1.2,sand,hand,{sides:8,col1:chalk,belly:.23});
  }
}

export function shellBody(): BeastModel {
  const g = new Carapace(), rig = new RigDef();
  const points: BeastModel['points'] = {};
  const torso = rig.bone('keel',-1,[0,1.12,0]);
  const face = rig.bone('mask',torso,[0,1.16,-.58]);
  const crown = rig.bone('mantle',torso,[0,1.64,.06]);
  const tail = rig.bone('tail',torso,[0,.98,.86]);
  points.center=[torso,[0,.12,0]];
  points.head=[face,[0,.12,-.66]];
  points.mouth=[face,[0,-.22,-.84]];
  // Pleated underside, a recessed face, then the arched stack of dorsal shields.
  g.tube([
    R([0,1,1.51],.48,.23,blood,torso), R([0,1.032,1.26],.86,.44,blue,torso),
    R([0,1.08,.79],1.13,.58,blood,torso), R([0,1.11,.17],1.28,.72,blue,torso),
    R([0,1.12,-.42],1.185,.701,black,torso), R([0,1.09,-.89],.863,.514,red,torso),
    R([0,1.085,-1.04],.66,.39,blue,torso),
  ],{radial:26,under:black,shade:(i,a)=>.61+.21*Math.cos(a*8)});
  for (let i=0;i<7;i++){
    const a=i/6;
    const k=.8+.33*Math.sin(a*PI);
    g.blob([0,.87+.16*a,-.68+a*1.76],1.05*k,.425*k,.16,i%2?hinge:blood,torso,14,6,{under:black});
  }
  scute(g,crown,[0,1.54,.58],[0,0,1],[0,1,.4],1.38,1.19,.61,pearl,20,48,11);
  scute(g,crown,[0,1.67,.06],[0,0,1],[0,1,.045],1.46,1.235,.656,chalk,8,64,13);
  scute(g,crown,[0,1.895,.345],[0,0,1],[0,1,.1],.84,1.18,.512,chalk,18,48,9);
  scute(g,face,[0,1.469,-.923],[0,1,.5],[0,.79,-.7],1.123,.641,.385,chalk,12,44,7);
  scute(g,tail,[0,1.152,1.266],[0,1,-.1],[0,.36,1],.92,.48,.36,sand,7,28,7);
  scute(g,tail,[0,.95,1.336],[0,1,-.1],[0,.17,1],.744,.336,.33,blue,13,24,6);
  // Roof keel: compressed strata in front, broken horns at the rear.
  g.tube([
    R([0,1.814,-.97],.198,.117,sand,crown),R([0,2.06,-.64],.245,.142,chalk,crown),
    R([0,2.31,-.23],.227,.178,chalk,crown),R([0,2.397,.27],.16,.164,chalk,crown),
    R([0,2.462,.78],.084,.126,pearl,crown),R([0,2.495,1.12],.015,.016,sand,crown),
  ],{side:[1,0,0],radial:12,scale:(_,a)=>1+.13*Math.cos(4*a),under:blue});
  g.blob([0,1.157,-1.103],.79,.418,.48,blue,face,22,9,{under:blood,shade:(i,a)=>.68+.24*Math.sin(7*a)});

  for(const s of [-1,1]) {
    const side=suffix(s);
    const panel = rig.bone('shield_'+side,torso,[s*.91,1.912,.186]);
    const gill = rig.bone('gill_'+side,torso,[s*1.187,1.31,.24]);
    const jaw = rig.bone('jaw_'+side,face,[s*.23,.99,-1.225]);
    const feeler = rig.bone('feeler_'+side,face,[s*.701,1.23,-1.155]);
    points['plate_'+side]=[gill,[s*.115,.182,.013]];
    // A glowing vent is never painted onto the plate. Its centre is the target when
    // the bony shutter lifts. The folds remain attached to the soft body when shed.
    g.blob([s*1.161,1.425,.214],.247,.46,.748,black,torso,18,9);
    for(let i=0;i<8;i++){
      const t=i/7, k=.5+.5*Math.sin(t*PI), z=-.26+t*1.033;
      const x=s*(1.39+.056*k);
      g.tube([
        R([x*.924,1.404-.281*k,z-.12],.05,.052,black,gill),
        R([x,1.404-.147*k,z-.057],.063,.061,blood,gill,.08),
        R([x*1.023,1.392+.085*k,z],.088,.047,ember,gill,1.02),
        R([x,1.404+.245*k,z+.069],.077,.058,ochre,gill,.7),
        R([x*.917,1.404+.37*k,z+.135],.039,.045,hinge,gill),
      ],{radial:9,side:[0,0,1]});
    }
    scute(g,panel,[s*1.266,1.641,.282],[0,.25,1],[s,.443,-.071],.644,1.002,.315,chalk,6+s,48,11);
    scute(g,panel,[s*1.18,1.83,.61],[0,.25,1],[s,.557,0],.364,.912,.326,pearl,4+s,32,7);
    for(let i=0;i<4;i++){
      const j=i/3, a=1.344+j*.211, h=1.95-j*.487;
      g.tube([
        R([s*a,h,.29+.35*j],.14,.17,sand,panel),
        R([s*(a+.106),h+.095,.662+j*.287],.14,.146,chalk,panel),
        R([s*(a+.206),h+.198,.92+j*.312],.102,.102,chalk,panel),
        R([s*(a+.24),h+.347,1.117+j*.36],.022,.014,red,panel),
      ],{radial:8,under:blue,underAmt:.7});
    }
    // Saw teeth along the crest frame the taller, swept centre of the shell.
    for (let i=0;i<5;i++) {
      const j=i/4, size=.6+.4*Math.sin(j*PI);
      const x=.494+.279*Math.sin(PI*j), y=2.066+.112*Math.sin(j*PI);
      g.shard([s*x,y,-.47+j*1.34],[s*(x+.29*size),y+.356*size,-.173+j*1.677],.177*size,sand,crown,{sides:8,col1:lip,belly:.24});
    }
    // The bar under the paired eyes is dark even under direct light.
    scute(g,face,[s*.635,1.159,-1.157],[s*.1,.4,.4],[s*.64,.02,-1],.256,.434,.229,pearl,12,22,5);
    for(let i=0;i<2;i++){
      const x=.294+i*.243, y=1.261+i*.047, z=-1.509+i*.083;
      const k=i===0?1:.64;
      g.blob([s*x,y,z],.184*k,.144*k,.111*k,blue,face,12,6);
      g.blob([s*x,y,z-.065],.138*k,.104*k,.089*k,black,face,12,8);
      g.blob([s*x,y,z-.099],.125*k,.051*k,.075*k,ember,face,20,11,{glow:(i,a)=>.16+.86*Math.max(0,Math.sin(a))**3});
      g.blob([s*x,y,z-.168*k],.014*k,.057*k,.016*k,blood,face,8,5);
    }
    g.tube([
      R([s*.225,1.064,-1.29],.172,.16,blue,jaw),R([s*.31,.99,-1.518],.134,.172,hinge,jaw),
      R([s*.284,.852,-1.66],.114,.12,sand,jaw),R([s*.203,.786,-1.756],.073,.084,blue,jaw),
      R([s*.097,.783,-1.795],.012,.015,black,jaw),
    ],{radial:10,under:black});
    for(let i=0;i<4;i++) g.shard([s*(.06+i*.098),1.09,-1.528+i*.044],[s*(.024+i*.101),.93,-1.635+i*.048],.054,sand,face,{col1:lip,sides:6});
    g.tube([
      R([s*.675,1.2,-1.1],.06,.068,blood,feeler),
      R([s*.814,1.23,-1.393],.045,.04,red,feeler),
      R([s*1.073,1.459,-1.628],.027,.025,black,feeler),
      R([s*1.313,1.638,-1.713],.016,.016,red,feeler),
      R([s*1.475,1.714,-1.727],.007,.007,lip,feeler),
    ],{radial:7});
    for(let i=0;i<3;i++) {
      const {root,knee,foot}=legOf(s,i);
      const up=rig.bone('upper_'+side+i,torso,root);
      const sh=rig.bone('shin_'+side+i,up,knee);
      points['foot_'+side+i]=[sh,xyz(v(foot).sub(v(knee)))];
      sleeve(g,up,root,knee,.204,.714,blue);
      sleeve(g,sh,knee,foot,.165,.332,chalk,true);
      g.blob(knee,.168,.178,.178,hinge,up,10,5);
      scute(g,up,knee,[s,.28,i*.4-.31],[s*.44,1,0],.207,.346,.181,chalk,42+s+i,16,4);
      g.shard(lerp3(knee,foot,.58),lerp3(knee,foot,1.051),.072,black,sh,{sides:7,col1:blue,belly:.224});
      g.shard(lerp3(knee,foot,.67),xyz(v(lerp3(knee,foot,.867)).add(new Vector3(-s*.118,0,.107))),.066,red,sh,{sides:6,col1:blue});
    }
    pincer(g,rig,torso,s,points);
  }
  return {
    geometry:g.build(), rig, points, radius:1.8,height:2.4,
    mat:{kind:'shell',calcite:true,glow:[3.08,.64,.131],glowBase:.61,glowPower:.38,detail:1.17,detailAmt:.35,dustY:.309},
  };
}
