// The Salt Road's little scavenger. The dark hinge with the pale cut
// edge grows into the large mantle on the white shell further west.
import { Geo, R, RigDef, hash, lerp, mixc, type BeastModel, type V3 } from './beastKit';

export type ShellColour='base'|'rare'|'elite';
const dye={
  base:{upper:0xa7421b, crown:0xef8b31, rim:0xffdb8b, joint:0x472029, cheek:0x225251},
  rare:{upper:0xbe701b, crown:0xffcc4b, rim:0xfff2af, joint:0x372033, cheek:0x662c43},
  elite:{upper:0xad8967, crown:0xe1c497, rim:0xffefd3, joint:0x342534, cheek:0x316578},
};
type Dye=typeof dye.base;
const sole=0x211725, amber=0xd56323;
const {sin,cos}=Math;

export const rig=new RigDef();
const root=rig.bone('root',-1,[0,0,0]);
export const chest=rig.bone('chest',root,[0,.31,0]);
export const head=rig.bone('head',chest,[0,.31,-.235]);
export const tail=rig.bone('mantle',chest,[0,.31,.09]);
export const legs=Array.from({length:6},(_,i)=>{
  const side=i%2?1:-1, pair=i>>1;
  const z=[-.211,-.004,.232][pair];
  const hip:V3=[side*(pair===0?.132:.161),.291,z];
  const knee:V3=[side*(pair===1?.456:.401),.515+(.028-.016*pair),z*1.57];
  const foot:V3=[side*(pair===1?.678:.575),0,z*1.95-.02];
  const upper=rig.bone('femur'+i,chest,hip);
  const lower=rig.bone('tibia'+i,upper,knee);
  return {side,pair,hip,knee,foot,upper,lower};
});
export const cheeks=[-1,1].map(side=>({
  side,
  jaw:rig.bone('pincer'+side,head,[side*.091,.284,-.495]),
  whisker:rig.bone('feeler'+side,head,[side*.103,.401,-.41]),
}));

// A succession of vaulted bands. Overlap shingle-fashion and turn
// back under the free edge. Two worn scallops follow each side ridge.
function shingle(g:Geo,c:Dye,bone:number,z:number,y:number,len:number,w:number,h:number,seed:number) {
  const edge=[0,.23,.56,.72,.81,.963,1,.97,.7];
  const bulge=[.61,.86,.985,1,.95,1.02,.992,.866,.44];
  const finish=[c.joint,c.upper,c.crown,c.upper,c.joint,c.rim,c.rim,c.joint,sole];
  g.sheet(edge.length,17,(i,j)=>{
    const t=edge[i], a=(j-8)*.201;
    const crest=cos(a), flank=sin(a);
    const point=Math.pow(Math.abs(flank),6);
    const flute=.043*cos(6*a)+.036*crest;
    const wear=hash(87*j+seed*.87);
    const chip=wear>.92?.067:0;
    const radius=bulge[i]*(1+flute-.027*(wear-.5)-chip*t*t);
    const scallop=.18*cos(4*a)-.25*point;
    const x=w*flank*radius;
    const height=y+h*(crest*radius-.13*point+.016*sin(2*a+seed));
    const tip=z+len*(t-.5+scallop*t+.1*crest-.13*point-chip*t);
    const freckle=(j===4||j===12) && (i===2||i===3);
    const patina=freckle?c.cheek:mixc(finish[i],c.joint,.23*point+.09*wear);
    return {p:[x,height,tip],skin:bone,col:patina,shade:(.56+.44*crest)*(.89+.11*wear)};
  });
}

function mantle(g:Geo,c:Dye) {
  // Soft underside between the hard overlapping scales.
  g.tube([R([0,.301,-.25],.124,.099,c.joint,head),
    R([0,.285,-.109],.196,.127,c.joint,chest),
    R([0,.291,.084],.205,.151,sole,[chest,tail,.5]),
    R([0,.336,.25],.269,.162,c.joint,tail),
    R([0,.339,.427],.23,.128,sole,tail),
    R([0,.316,.573],.099,.074,c.joint,tail)],
    {under:0xe79c58,radial:14,cap1:.8});
  shingle(g,c,chest,-.141,.302,.257,.221,.186,11);
  shingle(g,c,chest,.015,.337,.25,.244,.182,12);
  shingle(g,c,tail,.166,.328,.26,.303,.267,13);
  shingle(g,c,tail,.32,.336,.251,.323,.29,14);
  shingle(g,c,tail,.463,.317,.227,.251,.231,15);
  shingle(g,c,tail,.551,.307,.232,.176,.153,16);
  for(let i=0;i<4;i++) {
    const z=.158+.13*i, y=[.575,.615,.586,.462][i];
    g.tube([R([0,y-.075,z-.034],.044,.061,c.joint,tail),
      R([0,y+.016,z],.038,.058,c.upper,tail),
      R([0,y+.081,z+.057],.016,.028,c.rim,tail),
      R([0,y+.11,z+.106],.002,.002,sole,tail)],{side:[1,0,0],radial:7});
  }
}

function mask(g:Geo,c:Dye) {
  g.tube([R([0,.311,-.212],.142,.103,c.joint,head),
    R([0,.318,-.351],.194,.13,c.cheek,head),
    R([0,.315,-.437],.176,.123,sole,head),
    R([0,.283,-.52],.117,.076,c.joint,head),
    R([0,.291,-.54],.052,.062,sole,head)],
    {under:amber,radial:14,cap0:.3,cap1:.28});
  shingle(g,c,head,-.358,.354,.216,.185,.142,7);
  for(const {side:s,jaw,whisker} of cheeks) {
    // Eye sockets and a pair of smaller lateral ocelli.
    for(let i=0;i<3;i++){
      const x=[.087,.151,.181][i], y=[.357,.355,.351][i], z=[-.499,-.458,-.404][i];
      const r=[.044,.029,.019][i];
      g.blob([x*s,y,z],r*1.32,r*1.32,r*1.24,sole,head,7,4);
      const X=x+.33*r, Y=y+.3*r, Z=z-.74*r;
      // Low lids, copper iris, a recessed black centre and a tiny glint.
      // The outermost eyes are simple amber lenses at this scale.
      if(i===0){
        const lid=(d:number,w:number,colour:number,light:number)=>
          R([(X+.39*r*d)*s,Y+.16*r*d,Z-r*d],r*w,.89*r*w,colour,head,light);
        g.tube([lid(-.35,.96,sole,0),lid(.11,1.06,0x472029,.008),
          lid(.49,.98,0xad4318,.055),lid(.765,.76,0xffae27,.18),
          lid(.855,.59,0xa13411,.042),lid(.92,.54,sole,0),lid(.998,.17,0x15101b,0)],
          {radial:12,cap0:.1,cap1:.2,shade:(_,a)=>.8+.2*cos(6*a)});
        g.blob([(X+.19*r)*s,Y+.431*r,Z-.948*r],.005,.004,.005,0xffdfa5,head,6,3,
          {glow:()=>.47});
      } else g.blob([X*s,Y,Z],r*.9,r*.86,.84*r,amber,head,8,5,
        {glow:(k,a)=>.13+.07*sin(a+k)});
    }
    // The raised brow curls over the eye without hiding its light
    // when the head faces the player. A narrow ridge divides the pair.
    g.tube([R([.009*s,.356,-.549],.017,.011,sole,head),
      R([.056*s,.385,-.544],.039,.019,c.cheek,head),
      R([.137*s,.419,-.493],.059,.031,c.upper,head),
      R([.185*s,.422,-.398],.049,.023,c.rim,head),
      R([.212*s,.424,-.331],.006,.007,c.joint,head)],
      {radial:8,under:sole,cap0:.15,cap1:.2});
    // Narrow feelers turn independently with the mouth.
    g.limb([[.103*s,.401,-.41],[.14*s,.526,-.484],[.2*s,.589,-.61],
      [.221*s,.569,-.714],[.223*s,.541,-.786]],.018,.004,c.rim,whisker,
      {col1:sole,radial:5});
    g.blob([.223*s,.541,-.786],.009,.01,.017,c.rim,whisker,5,3);
    g.tube([R([.085*s,.282,-.483],.046,.041,c.joint,jaw),
      R([.154*s,.256,-.529],.063,.056,c.upper,jaw),
      R([.188*s,.226,-.591],.047,.068,c.crown,jaw),
      R([.171*s,.21,-.653],.035,.047,c.rim,jaw),
      R([.088*s,.194,-.709],.022,.033,c.cheek,jaw),
      R([.009*s,.206,-.735],.004,.006,sole,jaw)],{radial:9,cap0:.1});
    g.shard([.166*s,.21,-.613],[.084*s,.192,-.632],.023,c.joint,jaw,
      {sides:5,col1:c.rim});
    g.shard([.131*s,.202,-.67],[.077*s,.201,-.677],.015,c.joint,jaw,
      {sides:5,col1:c.rim});
    g.limb([[.052*s,.257,-.494],[.064*s,.22,-.544],[.027*s,.241,-.595]],
      .024,.008,c.cheek,head,{radial:6,col1:c.rim});
  }
}

function carry(g:Geo,c:Dye) {
  for(const {side:s,upper,lower,hip,knee,foot,pair} of legs){
    const strong=pair===0?1.2:1;
    const along=(a:V3,b:V3,t:number):V3=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
    const cuff=along(hip,knee,.56);
    cuff[1]+=.046;
    g.tube([R(hip,.051,.043,sole,upper),
      R(along(hip,knee,.29),.068*strong,.042,c.upper,upper),
      R(cuff,.059*strong,.046,c.crown,upper),
      R(along(hip,knee,.74),.053,.038,c.joint,upper),
      R(along(hip,knee,.82),.055,.037,c.rim,upper),
      R(knee,.036,.026,sole,upper)],{radial:7,under:c.joint});
    g.blob(knee,.058,.059,.057,c.joint,lower,7,4);
    const barb=along(knee,foot,.24);
    barb[0]+=.032*s;
    g.tube([R(knee,.049,.045,sole,lower),
      R(along(knee,foot,.113),.048,.036,c.rim,lower),
      R(barb,.041,.033,c.upper,lower),
      R(along(knee,foot,.62),.024,.022,c.cheek,lower),
      R(along(knee,foot,.81),.029,.025,c.crown,lower),
      R(along(knee,foot,.87),.021,.02,sole,lower),
      R(foot,.008,.009,sole,lower)],{side:[0,0,1],radial:7});
    const hook=along(knee,foot,.86);
    g.shard(hook,[foot[0]-.03*s,.008,foot[2]-.066],.017,sole,lower,
      {sides:4,col1:c.rim});
    g.shard(barb,[barb[0]+.071*s,barb[1]-.06,barb[2]+.024],.029,c.joint,lower,
      {sides:5,col1:c.rim});
  }
}

export function skitterBody(v:ShellColour):BeastModel{
  const g=new Geo(), c=dye[v];
  mantle(g,c);
  mask(g,c);
  carry(g,c);
  const geometry=g.build();
  geometry.name='Skitter · rust shell';
  return {geometry,rig,mat:{kind:'shell',glow:[5.1,1.65,.23],glowBase:.7,glowPower:.95,
    detail:6.1,detailAmt:.26,dustY:.16},
    points:{center:[chest,[0,.05,0]],head:[head,[0,0,-.175]],weak:[tail,[0,.1,.23]],
      back:[tail,[0,.25,.2]],muzzle:[head,[0,-.03,-.31]]},
    radius:.55,height:.7};
}
