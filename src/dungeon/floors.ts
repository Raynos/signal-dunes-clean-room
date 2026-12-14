import { UNDERCROFT_LAYOUT as layout, type Ramp } from './layout';

// The chart, pocket map and route use the same names and landings.
export const FLOORS=['surface','hall','stair','loft','cantor'] as const;
export type Floor=typeof FLOORS[number];

export function floorAt(y?:number):Floor{
  if(y===undefined||y>-24)return 'surface';
  if(y>-46)return 'hall';
  if(y>-61)return 'stair';
  if(y>-75)return 'loft';
  return 'cantor';
}

const rooms:Record<Floor,readonly string[]>={
  surface:[],hall:['landing','descent','hall','passage','reliquary'],
  stair:['stair','hidden'],loft:['loft'],cantor:['chamber','supply'],
};
export type IsOpen=(id:string)=>boolean;
export function charted(floor:Floor,id:string,open:IsOpen){
  if(!rooms[floor].includes(id))return false;
  if(id==='hidden')return open('secret');
  if(id==='reliquary')return open('door1');
  if(id==='supply')return open('supply');
  return true;
}

// The same flight spans two chart pages. Keep both ends legible when
// "next" has already advanced to the bottom, or when climbing back up.
export function showsRamp(floor:Floor,r:Ramp){
  return floorAt(r.y0)===floor||floorAt(r.y1)===floor;
}

type Turn={ x:number; y:number; z:number; floor?:string };
export function showsTurn(floor:Floor,p:Turn){
  const page=p.floor??floorAt(p.y);
  if(page===floor)return true;
  if(page==='surface'||floor==='surface')return false;
  return layout.ramps.some(r=>showsRamp(floor,r) && (
    (p.x===r.x0&&p.y===r.y0&&p.z===r.z0) || (p.x===r.x1&&p.y===r.y1&&p.z===r.z1)
  ));
}
