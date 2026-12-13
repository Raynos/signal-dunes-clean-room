// The leading lip of the Echo and the static that the Stormwing leaves in its
// track. Slice positions come directly from the contacts still owned by the
// attack. An interrupt may shorten the burn, a roll can spend it completely.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { G } from '../core/g';
import { hazardGround, hazards, ringRadius, type Hazard } from '../enemies/hazards';
import { TOKEN_MAX } from '../enemies/tokens';

const N=96;
const section=[0,.039,.064,.09,.13,.24,.32,.45,.58,.77,.856,.915,.964,.985,1];
const C=section.length;
const I=N*(C-1)*6;
const V=(N+1)*C;
// Each caster or bird may leave only one strip per attack.
const MAX=TOKEN_MAX.melee+TOKEN_MAX.ranged;

export class GroundShock {
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>;
  private readonly pos=new BufferAttribute(new Float32Array(V*MAX*3),3).setUsage(DynamicDrawUsage);
  private readonly col=new BufferAttribute(new Float32Array(V*MAX*4),4).setUsage(DynamicDrawUsage);

  constructor(parent:Object3D) {
    const geo=new BufferGeometry(),ii=[];
    geo.setAttribute('position',this.pos);
    geo.setAttribute('color',this.col);
    for(let n=0;n<MAX;n++)for(let i=0;i<N;i++)for(let j=0;j<C-1;j++){
      const k=n*V+i*C+j;
      ii.push(k,k+1,k+C,k+C,k+1,k+C+1);
    }
    geo.setIndex(ii);
    this.mesh=new Mesh(geo,new MeshBasicMaterial({
      transparent:true,depthWrite:false,vertexColors:true,side:DoubleSide,forceSinglePass:true,
      polygonOffset:true,polygonOffsetFactor:-1,fog:false,
    }));
    this.mesh.renderOrder=11;
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    parent.add(this.mesh);
  }

  update(){
    const flash=G.ui?.settings?.flash??1;
    let n=0;
    for(const h of hazards){
      if(!h.lease.live || h.t<h.delay || h.hit || h.r<=0 || n===MAX)continue;
      if(h.shape==='ring')this.sound(h,n++*V,flash);
      if(h.shape==='line')this.static(h,n++*V,flash);
    }
    this.mesh.visible=n>0;
    this.mesh.geometry.setDrawRange(0,n*I);
    if(n)this.pos.needsUpdate=this.col.needsUpdate=true;
  }

  private sound(h:Hazard,k:number,flash:number) {
    const progress=(h.t-h.delay)/h.life;
    const inward=h.reverse && progress>=.4 && progress<.65;
    const r=ringRadius(h);
    const inner=Math.max(0,r-h.w);
    const outer=r+h.w;
    // Fold the crest as the wave turns, without sliding either boundary.
    const turn=h.reverse?Math.min(1,Math.min(Math.abs(progress-.4),Math.abs(progress-.65))*19):1;
    const gain=1+.55*flash;
    for(let i=0;i<=N;i++){
      const a=2*Math.PI*i/N;
      const sx=Math.sin(a),cz=Math.cos(a);
      const note=.5+.5*Math.sin(a*12-h.t*6);
      const harmonic=.5+.5*Math.cos(a*24+h.t*9);
      const crest=.14+(.16*note+.074*harmonic)*turn;
      for(let j=0;j<C;j++){
        const t=section[j];
        const d=inward?outer-(outer-inner)*t:inner+(outer-inner)*t;
        const x=h.x+sx*d,z=h.z+cz*d;
        const y=hazardGround(h,x,z)+.048;
        const height=j===10?.44*crest:j===11?crest:j===12?.91*crest:j===9?.045:j===2?.055:0;
        this.pos.setXYZ(k,x,y+height,z);
        if(j===0||j===14)this.col.setXYZW(k,.25,.025,.012,.18);
        else if(j===11||j===12)this.col.setXYZW(k,gain*1.58,gain*(inward?.97:.73),.26+note*.33,.98);
        else if(j===2)this.col.setXYZW(k,1.82,.66,.22,.74);
        else if(j>=4 && j<=8){
          const comb=Math.max(0,harmonic-.58)*Math.max(0,1-Math.abs(t-.57)*4);
          this.col.setXYZW(k,.72+comb,.13+comb,.055+comb,.12+comb);
        }
        else this.col.setXYZW(k,1.35,.16,.044,j===9?.45:.83);
        k++;
      }
    }
  }

  private static(h:Hazard,k:number,flash:number) {
    const fx=-Math.sin(h.yaw),fz=-Math.cos(h.yaw);
    for(let i=0;i<=N;i++){
      const d=h.r*i/N;
      const px=h.x+fx*d,pz=h.z+fz*d;
      // Anchor the branching track to distance so it stays put as the dive
      // extends. A travelling pulse feeds the two strands in alternation.
      const pulse=.5+.5*Math.sin(d*2.8-h.t*8);
      const fork=Math.pow(Math.max(0,Math.cos(d*2.34-.2)),3);
      const ash=.5+.5*Math.sin(23*d+Math.sin(11*d));
      const forkAt=.5+.099*Math.sin(7*d);
      const a=(.26+.096*Math.sin(8*d)+.045*Math.cos(18*d))*(1-fork)+(forkAt-.045)*fork;
      const b=(.73+.084*Math.sin(13*d)-.061*Math.sin(7*d))*(1-fork)+(forkAt+.045)*fork;
      const sideX=-fz*h.w*.5,sideZ=fx*h.w*.5;
      const lo=hazardGround(h,px-sideX,pz-sideZ),mid=hazardGround(h,px,pz),hi=hazardGround(h,px+sideX,pz+sideZ);
      for(let j=0;j<C;j++){
        const t=j<3?section[j]:j===3?a-.041:j===4?a-.011:j===5?a+.012:j===6?a+.041:
          j===7?forkAt:j===8?b-.04:j===9?b-.011:j===10?b+.012:j===11?b+.04:1-section[14-j];
        const q=t*2-1;
        const y=mid+Math.abs(q)*((q<0?lo:hi)-mid);
        const wire=j===4||j===5||j===9||j===10;
        const glow=j<7?pulse:1-pulse;
        const arc=(.043+.34*fork)*(.3+glow)+.047*ash;
        // Lift the transparent fringes with each wire. A strip stretched
        // down to the sand from a bright point would look like a wall.
        const rise=j<3||j>11?0:j===7?fork*.16:arc;
        this.pos.setXYZ(k,px+sideX*q,y+.076+rise,pz+sideZ*q);
        if(wire)this.col.setXYZW(k,.56+glow*.77,1.17+.39*glow*flash,1.45+flash*.89*glow,1);
        else if(j===1||j===13)this.col.setXYZW(k,1.64,.25,.05,.45+ash*.52);
        else if(j===3||j===6||j===8||j===11)this.col.setXYZW(k,.02,.12,.36,.17);
        else if(j===7)this.col.setXYZW(k,.03,.02,.07,.22+ash*.32);
        else this.col.setXYZW(k,.024,.018,.034,j===0||j===14?.22:.38+ash*.37);
        k++;
      }
    }
  }
}
