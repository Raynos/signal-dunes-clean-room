// Hask checks circles, not individual bends. These are optional directions
// along rideable ground for the rider who has the race in their tracker.
type Bend = readonly [x:number,z:number];
interface Leg { name:string; gate:{ x:number; z:number; r:number }; line:readonly Bend[] }
export const DRY_RUN:readonly Leg[]=[
  {name:'Dry Sister', gate:{x:-84,z:62,r:16}, line:[
    [21,3],[16,4],[5,4],[-5,1],[-11,-5],[-24,-6],[-34,8],[-47,12],[-60,15],[-72,44],[-80,55],
  ]},
  // The tempting straight line from the water ends at a loose face.
  // Stay west of the bowl to gain height across the grade.
  {name:'Threadneedle', gate:{x:-112,z:110,r:14}, line:[
    [-72,44],[-80,55],[-95,54],[-106,52],[-112,54],[-118,64],[-125,71],[-134,82],[-128,91],
    [-120,94],[-111,103],[-111,110],
  ]},
  {name:'The low saddle', gate:{x:-44,z:72,r:18}, line:[
    [-120,94],[-111,103],[-111,110],[-103,102],[-89,90],[-63,88],[-45,75],
  ]},
  // Enter through the break on the Salt Road. Brask's stall projects
  // across the right side of the road before the turn to the pen.
  {name:'Hask’s pen', gate:{x:16,z:6,r:14}, line:[
    [-63,88],[-45,75],[-20,70],[0,70],[-3,56],[-5,42],[-3,28],[-4,14],[2,9],[12,7],[16,6],
  ]},
];

/** Join at the closest segment. A shortcut remains legal, including
 * taking a gate from the opposite side without touching any bend. */
export function raceTurns(x:number,z:number,index:number):readonly Bend[]|null{
  const line=DRY_RUN[index]?.line;
  if(!line)return null;
  let distance=Infinity,turn=1;
  for(let i=1;i<line.length;i++){
    const [ax,az]=line[i-1],[bx,bz]=line[i];
    const dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    const d=(ax+t*dx-x)**2+(az+t*dz-z)**2;
    if(d>distance)continue;
    distance=d;
    turn=(1-t)*Math.hypot(dx,dz)<1.7?i+1:i;
  }
  return distance<14*14?line.slice(turn):null;
}
