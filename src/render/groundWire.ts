import { BufferGeometry, BufferAttribute, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import { G } from '../core/g';
import { GLASS_CONDUCTOR_TIP } from '../world/spireAccess';
import { circuitPoint, CORE_DURATION, LEVER_DURATION, type Circuit } from '../world/glassCircuit';

const steps=32;
const rows=steps+1, count=5*4*rows;
// Height, half width and offset toward the handle on the mounting.
// Split along the two arms and meet again at the point.
const cap=[
  [1.48,0,.735],[1.67,.288,.52],[1.965,.638,.113],[2.49,.65,.09],[2.79,.54,.127],
  [3.26,.415,.21],[3.62,.389,.181],[4,.341,.204],[4.435,.16,.179],
  [4.64,.093,.19],[5,.047,.175],[GLASS_CONDUCTOR_TIP,0,0],
];
const widths=[-4.8,-.67,.67,4.8];

/** One steady connection under two loose strands, winding together
 * at the moving head. All three share one draw on the working lever. */
export class GroundWire {
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>;
  private readonly points=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  private readonly colors=new BufferAttribute(new Float32Array(count*4),4).setUsage(DynamicDrawUsage);
  private readonly p=new Vector3();
  private readonly along=new Vector3();
  private readonly side=new Vector3();
  private readonly cross=new Vector3();

  constructor(parent:Object3D){
    const geo=new BufferGeometry(),index:number[]=[];
    geo.setAttribute('position',this.points);
    geo.setAttribute('color',this.colors);
    for(let k=0;k<5;k++)for(let i=0;i<steps;i++)for(let j=0;j<3;j++){
      const a=(k*rows+i)*4+j;
      index.push(a,a+1,a+4,a+1,a+5,a+4);
    }
    geo.setIndex(index);
    this.mesh=new Mesh(geo,new MeshBasicMaterial({vertexColors:true,side:DoubleSide,transparent:true,
      depthWrite:false,forceSinglePass:true}));
    this.mesh.name='Charge from the Glass saddle';
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    parent.add(this.mesh);
  }

  update(c:Circuit,pulled:boolean){
    const duration=pulled?LEVER_DURATION:CORE_DURATION;
    const eye=G.camera?.position;
    const f=Math.min(1,c.age/duration);
    this.mesh.visible=c.active&&!!eye&&f>0;
    if(!this.mesh.visible)return;
    const quiet=G.ui?.settings?.reduceMotion;
    const flash=quiet?0:(G.ui?.settings?.flash??1);
    const {p,along,side,cross}=this;
    along.subVectors(c.to,c.from).normalize();
    cross.set(-along.z,0,along.x).normalize();
    side.subVectors(eye,c.from).cross(along);
    if(side.lengthSq()<1e-6)side.copy(cross);
    side.normalize();
    const leads=quiet?1:3, strands=pulled?leads+2:leads;
    const out=Math.hypot(along.x,along.z);
    if(out<1e-6){this.mesh.visible=false;return;}
    let n=0;
    for(let k=0;k<strands;k++)for(let i=0;i<=steps;i++){
      const t=f*i/steps, wave=Math.sin(Math.PI*t);
      const head=Math.max(0,1-(f-t)*12);
      const rod=k>=leads;
      if(rod){
        const q=(cap.length-1)*t,j=Math.min(cap.length-2,Math.floor(q)),a=cap[j],b=cap[j+1],u=q-j;
        const r=(a[1]+(b[1]-a[1])*u)*(k===leads?1:-1);
        const z=(a[2]+(b[2]-a[2])*u)/out;
        p.set(c.from.x-z*along.x,c.from.y-1.6+a[0]+(b[0]-a[0])*u,c.from.z-z*along.z).addScaledVector(cross,r);
        if(!i){
          side.set(eye.z-c.from.z,0,c.from.x-eye.x);
          if(side.lengthSq()<1e-6)side.copy(cross);
          side.normalize();
        }
      }else{
        circuitPoint(p,c,t);
        const phase=t*14-c.age*4.8+k*Math.PI;
        const flutter=quiet?0:.064*wave*(1-head)*Math.sin(t*137+c.age*9);
        if(k){
          const r=Math.min(1,(f-t)*7)*Math.min(1,t*11)*(.57-.25*t);
          p.addScaledVector(cross,Math.cos(phase)*r);
          p.y+=Math.sin(phase)*r;
        }
        p.addScaledVector(cross,flutter);
        p.y+=flutter*.7;
      }
      const taper=i===steps ? .08 : i===steps-1 ? .79 : 1;
      const filament=taper*(rod ? .013+.015*head : k ? .012 : .029+.028*head);
      const heat=.62+flash*(.3+head*1.75);
      for(let j=0;j<4;j++){
        const w=widths[j]*filament,bright=j===1||j===2;
        this.points.setXYZ(n,p.x+side.x*w,p.y+side.y*w,p.z+side.z*w);
        if(bright)this.colors.setXYZW(n,heat*.53,heat*1.57,heat*2,k&&!rod ? .68 : .97);
        else this.colors.setXYZW(n,.018,.24,.78,0);
        n++;
      }
    }
    this.points.needsUpdate=true;
    this.colors.needsUpdate=true;
    this.mesh.geometry.setDrawRange(0,strands*steps*18);
  }
}
