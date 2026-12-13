// A bias-cut upper wrap. The border, mended seam and appliqué sample the
// same fold field, so they neither float over the back nor lag a turn.
import { B, type MeshBuilder, type Outfit } from './humanoidKit';
import { ink, mix, panel, type Pin, type Sample } from './tailor';
import { bodyPin } from './travellingCoat';
import { bannerCape } from './bannerCoat';
import { smoothstep } from '../core/math';
const {sin,cos,abs,PI,max}=Math;
const tau=2*PI;

export function mantle(m:MeshBuilder,o:Outfit,hero:boolean) {
  if(!o.mantle)return;
  const c=o.colors,k=o.build,ar=o.armour;
  const keeper=o.pauldron==='both'&&ar?.kind==='jack';
  const top=hero?(keeper?ink(0xe9dab9,c.cloak,.15):ink(c.cloak,0x29243e,.32)):c.cloak;
  const shade=ink(top,0x100e19,.32),weft=ink(top,0x887068,.20);
  const deep=ink(top,0x180f23,.46),gold=ink(c.trim,0xd9b372,keeper?.1:.46);
  const line=hero?gold:ink(top,c.trim,.67);
  const warm=ink(line,c.leather,.26);
  const light=ink(line,0xffe4a8,.26);
  const n=hero||o.captain?64:32;
  function shell(a:number,t:number,h=0):Sample{
    const x=sin(a),z=cos(a),front=z>0;
    const cap=abs(x)**2.8,shoulder=abs(x)**7;
    const cross=front?sin(a-.16):sin(a-.63);
    const lift=keeper?-29:ar?.kind==='scale'?31:!hero?0:7;
    const cut=front?1187+56*cross-82*max(0,cos(a-.49))**8:
      1171+52*x-40*max(0,-cos(a+.49))**4;
    const end=mix(cut+lift,1355+33*x+16*sin(a*3),cap);
    const fall=t*(.32+.68*t);
    const roll=sin(a*7+.8*sin(a*3-.4)+1.5*t)+.46*sin(a*13-2.3*t+.3);
    const crease=1.6*cos(a*4+2.4*t)+roll*(2.7+6*t);
    const y=mix(1504,end,fall)+sin(a-.26)*7*t+sin(a*4-1.2*t)*4*t+2.8*roll*t;
    const flare=(1-(1-t)**3);
    const w=mix(114,211+19*cap,flare)+9*shoulder+5*t+crease+h;
    const l=mix(96,171,flare)-12*shoulder-14*fall+crease+h;
    const tuck=1+.088*sin(2*a)**2*flare;
    const inside=mix(4,front?-14:1,flare);
    const p:[number,number,number]=[x*w*k*tuck,y,inside-z*l*k*tuck];
    const arm=.52*shoulder*smoothstep(.09,.85,t);
    const pin:Pin=arm>.014?[B.chest,x>0?B.armR:B.armL,arm]:bodyPin(y);
    const base=ink(top,weft,.23+roll*.1);
    const light=(.89+.138*roll+.048*sin(4*a+9*t))*(.55+.45*smoothstep(.04,.52,t));
    return {p,col:base,pin,light,finish:0};
  }
  const rows=hero||o.captain?[0,.105,.19,.27,.32,.372,.44,.53,.63,.74,.82,.89,.95,.99,1]:[0,.21,.36,.54,.72,.89,1];
  panel(m,n,rows.length-1,(u,_,i,j)=>{
    const t=rows[j],sample=shell(u*tau,t,j===4&&hero?-5:0);
    if(j===rows.length-1)sample.col=shade;
    return sample;
  },true,true);
  // Turn under the hem. The embroidery is thread with two values of gold,
  // not a polished metal edge. The dark underside is visible while climbing.
  const edge=hero?[[.922,2,shade],[.93,3,warm],[.935,2,deep],[.943,2,deep],
    [.976,3,shade],[.982,4,line],[.989,4,deep],[.995,4,shade],
    [1.002,3,warm],[1.006,1,line],[1.004,-6,deep],[.94,-5,deep]]:
    [[.939,3,top],[.953,4,shade],[.974,4,line],[.982,4,top],[1.003,3,shade],[1,-6,deep],[.931,-6,deep]];
  panel(m,n,edge.length-1,(u,_,i,j)=>{
    const [t,h,col]=edge[j];
    const q=shell(u*tau,t,h);
    return {...q,col,light:(q.light??1)*(j>=edge.length-2?.43:1)};
  },true,true);
  if(o.captain)bannerCape(m,shell);
  if(!hero)return;
  // A broken fret follows the scalloped hem round the back to the chest.
  // Small crosses lean with the warp, brighter along their sun-facing leg.
  panel(m,n*3,2,(u,_,i,j)=>{
    const row=[.938,.958,.977][j], q=shell(u*tau,row,5.5);
    const h=i%6;
    const col=(h===0&&j===1)||(h===2&&j!==1)||(h===4&&j!==1)?line:
      h===3&&j===1?warm:deep;
    return {...q,col};
  },true,true);
  // A diagonal sun-faded patch across the left shoulder, mended with
  // the same overhand knots that hold Imra's harness together.
  const track=(t:number,w:number,h:number)=>shell(PI+.24+.76*t+w,.38+.539*t,h);
  panel(m,6,19,(u,v,i)=>{
    const q=track(v,(u-.5)*.14,i===0||i===6?1:4);
    q.col=[deep,shade,weft,shade,shade,weft,deep][i];
    return q;
  },false,true);
  for(let j=0;j<11;j++) {
    const t=(j+.62)/12,half=.046+.014*sin(j*3.5);
    panel(m,3,1,(u,v)=>{
      const q=track(t-.025+u*.05+(v-.5)*.012,(.5-u)*half*2,6+3*sin(PI*u));
      return {...q,col:j===7||j===8?light:warm};
    });
  }
}
