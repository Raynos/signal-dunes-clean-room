// The pennant can turn edge-on. Echo its missing diamond in embroidery
// across the captain's chest, and again at the nape on the retreat.
import { B, type MeshBuilder, type Outfit } from './humanoidKit';
import { ink, panel, type Sample, type Pin } from './tailor';
const { sin, cos, abs, PI, max }=Math;
const tau=2*PI;
const leather=0x432729, dark=0x251923, black=0x291a24, indigo=0x283339;
const wine=0x781b25, madder=0xac3222, ochre=0xac722e, gold=0xd59b4a, light=0xf1d39a;

type Cut=(a:number,t:number,h:number)=>Sample;

export function bannerCape(m:MeshBuilder,cut:Cut) {
  // Two bands divide the border from the running points along the edge.
  const bands=[[.813,dark],[.831,wine],[.842,light],[.853,dark],[.917,black],
    [.932,ochre],[.938,light],[.946,black]];
  panel(m,64,bands.length-1,(u,v,i,j)=>{
    const [t,col]=bands[j];
    const q=cut(u*tau,t,4.5);
    q.col=col;
    return q;
  },true,true);
  panel(m,160,2,(u,_,i,j)=>{
    const q=cut(tau*u,.856+.03*j,6.5);
    const ix=i%4;
    q.col=(ix===0&&j===2)||(ix===2&&j===0)||(ix%2===1&&j===1)?gold:dark;
    return q;
  },true,true);
  for(const side of [0,PI]){
    const centre=side===0?.13:PI-.067;
    // Remnant of a diagonal baldric, tighter than the warp at the shoulder.
    // The long run is skinned to the underlying cloth at each stitch.
    const strap=[dark,gold,leather,0x66402d,0x76452c,leather,ochre,dark];
    panel(m,7,22,(u,v,i)=>{
      const a=side+(.81-1.5*v)*(side?1:-1)+(u-.5)*.223;
      const q=cut(a,.237+.732*v,6+sin(PI*u)*2);
      q.col=strap[i];q.finish=1;
      return q;
    },false,true);
    const patch=(x:number,y:number,h:number):Sample=>{
      const q=cut(centre+x*.387,.606+y*.235,h);
      q.col=black;
      return q;
    };
    const rim=[1.21,1.158,1.11,1.05,.991,.866,.791,.74,.57,.49,.41,.28,.011];
    const dye=[wine,black,dark,light,gold,ochre,light,black,black,wine,madder,wine,dark];
    panel(m,24,rim.length-1,(u,_v,i,j)=>{
      const a=tau*u;
      const r=rim[j]/(abs(cos(a))+abs(sin(a)));
      const q=patch(r*sin(a),r*cos(a),10+sin(PI*j/(rim.length-1))*2.5);
      q.col=dye[j];
      return q;
    },true);
    // Little triangular teeth, like the rays stitched to the flag.
    for(const s of [-1,1])for(const k of [-1,1])for(let i=1;i<6;i++) {
      const t=i/6;
      panel(m,2,2,(u,v,j)=>{
        const e=.067*(2*u-1)*(1-v),h=.144*v;
        const q=patch(s*((t+e)*1.077+h),k*((1-t-e)*1.077+h),12);
        q.col=j===1?light:ochre;
        return q;
      },false,s*k>0);
    }
    // A fastening below the throat, metal in a recess of oxblood leather.
    const radii=[1.04,1,.93,.83,.71,.65,.51,.43,.32,.05];
    panel(m,16,radii.length-1,(u,_v,i,j)=>{
      const a=u*tau,r=radii[j];
      const q=cut(side+(side?.41:-.47)+.136*sin(a)*r,.374+.097*cos(a)*r,9+1.89*j);
      q.col=[dark,leather,ochre,light,ochre,dark,indigo,indigo,ochre,gold][j];
      q.finish=6;
      return q;
    },true);
  }
}

// Each shell is pressed over the one below it. The rear shoulder is
// higher and longer, so the rider presents a different outline on each hand.
export function bannerShoulder(m:MeshBuilder,o:Outfit,s:number) {
  const arm=s<0?B.armL:B.armR;
  const tall=s<0;
  for(let j=0;j<3;j++) {
    const top=j===2;
    const cx=[254,239,211][j], base=[1317,1363,1417][j];
    const width=(top?96:j?85:72)*o.build;
    const length=(top?114:j?103:93)*o.build;
    const rows=[
      [-2,.79,dark],[0,.97,leather],[4,1.045,ochre],[9,1.05,light],
      [14,1.036,ochre],[16,1.017,black],[22,1.005,indigo],[39,.966,0x484048],
      [61,.868,0x414049],[77,.632,0x39363a],[88,.41,indigo],[96,.11,dark],[96,.01,dark],
    ];
    const fit=(a:number,k:number,offset:number):Sample=>{
      const [dy,r,col]=rows[k];
      const x=sin(a), f=cos(a), outside=max(0,x*s);
      const ridge=(.5+.5*cos(a*9))**4;
      const facet=(6*ridge+offset)*(1-k/15);
      const flare=18*outside*outside*(1-k/12);
      const y=base+dy*(top?(tall?1.29:1.08):.93)+outside*(tall?18:7)-12*f*f-
        29*max(0,-x*s)+(tall?9:3)*sin(k*.26)*cos(3*a);
      const pin:Pin=top?[B.chest,arm,.62+.16*outside-.2*(k/12)]:arm;
      return {p:[s*(cx+flare-16*k/12)+x*(width*r+facet),y,-f*(length*r+facet)],
        col,pin,finish:6,light:.83+.26*ridge-.22*(1-outside)};
    };
    panel(m,36,rows.length-1,(u,_v,_i,k)=>fit(u*tau,k,0),true);
    for(const a of [.247,1,1.816,2.6]){
      // Little fasteners at the bottom of each overlap.
      panel(m,7,3,(u,_v,i,k)=>{
        const angle=u*tau,r=[1,1,.68,.04][k];
        const q=fit(s*a+.07*r*sin(angle),6,3+2.65*k);
        q.p[1]+=7*r*cos(angle)+5;
        q.col=[leather,ochre,light,brass][k];
        return q;
      },true,true);
    }
    if(top) {
      for(const a of [.19,.84,1.54,2.24,2.94]){
        panel(m,4,6,(u,_v,i,k)=>{
          const q=fit(a*s+(u-.5)*(.074+.027*k),k+5,4+3*sin(PI*u));
          q.col=[leather,ochre,light,gold,leather][i];
          q.light=.79+.08*cos(4*k);
          return q;
        });
      }
    }
  }
}

const brass=ink(gold,0x825330,.42);

export function bannerGreaves(m:MeshBuilder,o:Outfit,s:number) {
  // Ties pass around the boot. The ribbed leather front leaves the
  // knee and ankle free to bend when Rusk is out of the saddle.
  const pin=s<0?B.shinL:B.shinR;
  const radius=o.build;
  for (const y of [211,318,349]) {
    const wide=y>250?69:56;
    panel(m,16,3,(u,_v,i,j)=>{
      const a=u*tau;
      const r=radius*(wide+[0,4,4,0][j]);
      return {p:[s*100+r*sin(a),y+4*j+5*s*sin(a),9-r*1.124*cos(a)],pin,finish:1,
        col:[dark,0x895234,0x643928,leather][j]};
    },true);
  }
  const rows=[[183,51,leather],[188,61,brass],[194,63,gold],[201,62,dark],
    [232,64,indigo],[279,69,0x484448],[328,76,0x494043],[369,80,indigo],
    [387,80,black],[393,81,brass],[397,80,light],[404,77,leather],[403,62,dark]];
  panel(m,16,rows.length-1,(u,v,i,j)=>{
    const [y,w,col]=rows[j];
    const a=(u-.5)*2.73,x=sin(a),f=cos(a),rim=abs(i-8);
    const r=radius*w+(rim===8?-16:rim===7?1.5:0);
    const rib=4*cos(5*a)+10*f**17;
    const raised=j>3&&j<9;
    return {p:[s*100+x*r,y+(v-.5)*34*f,9-f*(r+12+rib)],
      col:rim===8?leather:rim===7||(rim===0&&raised)?brass:col,
      pin,finish:6,light:.84+.14*cos(5*a)};
  });
}
