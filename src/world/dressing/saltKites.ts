// The saltcutters fly the same folded shape as Brask, at the scale of
// a fishing boat. The red side faces the Erg. The only hole is the eye.
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage,
  Mesh, MeshLambertMaterial, Sphere, Vector3, type Object3D,
} from 'three';
import { atmo, U } from '../../render/atmosphere';
import { WIND_DIR } from '../zone';
import { lerp } from '../../core/math';

const {sin,cos,PI}=Math;
// x, z and height of the eye over sand, length of the horizontal run
// back to the peg, scale of the cloth, local deflection off the slope.
export const SALT_KITES=[
  [-176,85,14,4,0.9,-0.31],
  [-176,124,12,3.5,0.99,-0.29],
  [-152,167,23,8,1.18,0.26],
  [-102,148,33,12,1.27,-0.23],
  [-53,186,39,21,1.18,0.35],
  [25,186,15,12,0.97,0.16],
] as const;

const blue=0x182340, red=0xdf3014, wine=0x6f1016, gold=0xf1ac38, white=0xffe1a9;
const edge=[0,.024,.088,.094,.165,.183,.47,.64,.65,.80,.835,.927,.935,.978,1];
const dye=[blue,gold,gold,blue,blue,red,red,red,wine,wine,white,white,blue,blue,gold];
// Air comes through the open diamond at the centre. Each ring passes
// the same nine points at a different radius. Twin barbs carry the silk.
const sail=[
  [0,3.62,0],[2.31,1.86,.34],[4.22,.21,.73],[3.07,.28,.46],
  [2.21,-2.54,1.04],[1.13,-1.43,.39],[0,-2.06,.08],
  [-1.13,-1.43,.39],[-2.21,-2.54,1.04],[-3.07,.28,.46],
  [-4.22,.21,.73],[-2.31,1.86,.34],
];
const divisions=3, perimeter=sail.length*divisions, strands=20;
const hem=[-.5,-.395,.28,.405,.50];
const pigment=new Color(),point=new Vector3(),knot=new Vector3(),end=new Vector3();
const pin=new Vector3(), tangent=new Vector3(), rail=new Vector3(), width=new Vector3();
const worldUp=new Vector3(0,1,0);
const foot=new Vector3(0,-.59,0), collar=new Vector3(0,.94,0), crown=new Vector3(0,1.24,0);

export function saltCloth(){
  return atmo(new MeshLambertMaterial({vertexColors:true,side:DoubleSide}),{rim:.21});
}

export class SaltKite {
  readonly mesh: Mesh<BufferGeometry,MeshLambertMaterial>;
  readonly eye=new Vector3();
  readonly flight:number;
  private readonly size:number;
  private readonly tilt:number;
  private readonly yaw:number;
  private readonly fabric:number[]=[];
  private readonly seams:number[]=[];
  private readonly across=new Vector3();
  private readonly up=new Vector3();
  private readonly out=new Vector3();
  private readonly wind=new Vector3();
  private readonly lift=new Vector3();
  private readonly pos:BufferAttribute;
  private count=0;
  private setup=true;
  private last=-Infinity;
  private wave=0;

  constructor(readonly id:number,material:MeshLambertMaterial,floor:(x:number,z:number)=>number) {
    const [x,z,height,run,size,turn]=SALT_KITES[id];
    this.size=size;
    this.yaw=Math.atan2(WIND_DIR[1],WIND_DIR[0])+turn;
    const px=x-run*cos(this.yaw),pz=z-run*sin(this.yaw),py=floor(px,pz);
    const rise=floor(x,z)+height-py-collar.y;
    this.tilt=Math.atan2(rise,run);
    this.flight=Math.hypot(run,rise);
    const g=new BufferGeometry();
    this.mesh=new Mesh(g,material);
    this.mesh.position.set(px,py,pz);
    this.mesh.name='Salt road • silk '+(id+1);
    this.mesh.castShadow=this.mesh.receiveShadow=true;
    // Lay out the topology and dyes once. All seams share the same
    // centres as the spars on subsequent frames and in the depth pass.
    this.draw(0,.5);
    this.setup=false;
    this.pos=new BufferAttribute(new Float32Array(this.count*3),3).setUsage(DynamicDrawUsage);
    g.setAttribute('position',this.pos);
    g.setAttribute('color',new BufferAttribute(new Float32Array(this.fabric),3));
    g.setIndex(this.seams);
    this.fabric.length=this.seams.length=0;
    this.update(0,.5,0);
    g.boundingSphere=new Sphere(this.eye.clone().multiplyScalar(.55),this.flight*.6+size*17+2);
  }

  update(t:number,gust:number,rangeSq:number){
    // The pose is a function of world time. A distant kite can miss a
    // few updates and still be in phase on the approach from either end.
    if(t>=this.last && t-this.last<(rangeSq>210**2?.2:rangeSq>107**2?.066:1e-6))return;
    this.last=t;
    this.count=0;
    this.draw(t,gust);
    this.pos.needsUpdate=true;
    this.mesh.geometry.computeVertexNormals();
  }

  private stitch(p:Vector3,tint:number,k=1){
    if(this.setup){
      pigment.setHex(tint).multiplyScalar(k);
      this.fabric.push(pigment.r,pigment.g,pigment.b);
    }else this.pos.setXYZ(this.count,p.x,p.y,p.z);
    this.count++;
  }

  private quad(a:number,b:number,stride:number){
    this.seams.push(a-stride,b-stride,a,a,b-stride,b);
  }

  private frame(x:number,y:number,z:number,dest:Vector3){
    return dest.copy(this.eye).addScaledVector(this.across,this.size*x)
      .addScaledVector(this.up,this.size*y).addScaledVector(this.out,this.size*z);
  }

  private sheet(){
    for(let i=0;i<edge.length;i++)for(let j=0;j<perimeter;j++){
      const k=Math.floor(j/divisions),f=(j%divisions)/divisions;
      const a=sail[k],b=sail[(k+1)%sail.length];
      const x=lerp(a[0],b[0],f),y=lerp(a[1],b[1],f);
      const inner=1/(Math.abs(x)/.55+Math.abs(y)/.73);
      const tooth=i===4&&j%2===0;
      let r=edge[i];
      if(tooth)r+=.17;
      if(i===9&&j%3===0)r-=.12;
      const u=lerp(inner,1,r);
      const fold=.39*Math.sin(f*PI)*r+.074*Math.sin(8*r+this.wave+x)*sin(r*PI);
      const z=r*lerp(a[2],b[2],f)+fold;
      const c=tooth?gold:i>=5&&i<=7&&x<0?(i===5?gold:i===6?0xf95b17:red):dye[i];
      this.frame(x*u,y*u,z,point);
      if(this.setup&&i)this.quad(this.count,this.count+(j===perimeter-1?1-perimeter:1),perimeter);
      this.stitch(point,c,.84+.14*sin(i*1.29+j*1.44));
    }
  }

  private rod(start:Vector3,stop:Vector3,r:number,c:number,other=r){
    tangent.subVectors(stop,start).normalize();
    rail.set(-tangent.z,0,tangent.x);
    if(rail.lengthSq()<1e-7)rail.set(1,0,0);
    rail.normalize();
    width.crossVectors(rail,tangent);
    for(let i=0;i<=1;i++)for(let j=0;j<5;j++){
      const a=j*2*PI/5,w=i?other:r;
      point.copy(i?stop:start).addScaledVector(rail,w*cos(a)).addScaledVector(width,w*sin(a));
      if(this.setup&&i)this.quad(this.count,this.count+(j===4?-4:1),5);
      this.stitch(point,c);
    }
  }

  private tail(side:number,gust:number){
    const length=(side===1?11.5:8.8)*this.size;
    this.frame(side*2.21,-2.54,1.04,end);
    const cross=this.across;
    for(let i=0;i<=strands;i++){
      const u=i/strands,phi=this.wave-12*u+side;
      tangent.copy(this.wind).addScaledVector(cross,.16*side+.27*sin(phi*.68))
        .addScaledVector(worldUp,-.44+.19*gust+.41*sin(phi)+.12*sin(2.4*phi));
      tangent.normalize();
      if(i)end.addScaledVector(tangent,length/strands);
      // Transport a full-width hem down the moving curve. Twist at the
      // tips reveals both colours and makes the cut end visible edge-on.
      width.copy(cross).addScaledVector(worldUp,.69*sin(phi*.61)+.34*side);
      width.addScaledVector(tangent,-tangent.dot(width)).normalize();
      for(let j=0;j<hem.length;j++){
        const k=hem[j];
        point.copy(end).addScaledVector(width,k*this.size*(.69+.32*sin(u*PI)-.32*u));
        if(i===strands)point.addScaledVector(tangent,.75*k*side);
        const band=i===3||i===14||i===16||i===19;
        if(this.setup&&i&&j)this.quad(this.count-1,this.count,hem.length);
        this.stitch(point,j===0||j===4?blue:band?white:j===3?gold:side===1?red:0xc11b16);
      }
    }
  }

  private draw(t:number,gust:number){
    const phase=this.id*2.43+t*.72;
    const roll=.23*sin(phase)+.07*sin(t*2+phase);
    const yaw=this.yaw+.116*sin(phase*.67)+.042*sin(phase*1.72);
    const tilt=this.tilt+.061*cos(phase*.87)+.037*(gust-.5);
    const rake=.62+.095*sin(phase*1.21);
    this.wind.set(cos(yaw),0,sin(yaw));
    this.eye.copy(collar).addScaledVector(this.wind,this.flight*cos(tilt));
    this.eye.y+=this.flight*sin(tilt);
    this.lift.copy(worldUp).multiplyScalar(cos(rake)).addScaledVector(this.wind,-sin(rake));
    this.out.copy(this.wind).multiplyScalar(cos(rake)).addScaledVector(worldUp,sin(rake));
    this.across.set(-this.wind.z,0,this.wind.x).multiplyScalar(cos(roll)).addScaledVector(this.lift,sin(roll));
    this.up.crossVectors(this.across,this.out);
    this.wave=t*(4.24+this.id*.09)+this.id*3.6;
    this.sheet();
    this.tail(1,gust);
    this.tail(-1,gust);
    // Hemp bridle on the windward side. Three spars miss the diamond.
    this.frame(0,-.39,-1.03,pin);
    this.rod(foot,crown,.166,0x532a1b,.093);
    this.rod(collar,crown,.14,gold);
    this.rod(collar,pin,.029,0x642b20);
    for(const n of [0,4,8]){
      const a=sail[n];
      this.frame(a[0],a[1],a[2],end);
      this.rod(pin,end,.019,0x523121);
    }
    for(let i=0;i<sail.length;i++){
      const a=sail[i],b=sail[(i+1)%sail.length];
      this.frame(a[0],a[1],a[2],pin);
      this.frame(b[0],b[1],b[2],end);
      this.rod(pin,end,.043*this.size,i%3?0x552b16:gold);
    }
  }
}

export function flySaltKites(root:Object3D,floor:(x:number,z:number)=>number){
  const material=saltCloth();
  const kites=SALT_KITES.map((_,id)=>new SaltKite(id,material,floor));
  for(const kite of kites)root.add(kite.mesh);
  return (eye:Vector3,t:number)=>{
    const w=U.uWind.value;
    for(const kite of kites)kite.update(t,w.y+w.w,eye.distanceToSquared(kite.mesh.position));
  };
}
