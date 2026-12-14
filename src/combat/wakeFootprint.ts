// The motor contributes the last footprint to the moving lip in both
// directions. Use the same limits when the creature commits on the sand.
export const WAKE_REACH=.42;
export function wakeHalfWidth(width:number){return width*.5+.28;}

export function wakeWarning(x:number,z:number,yaw:number,length:number,width:number){
  return {
    x:x+Math.sin(yaw)*WAKE_REACH,
    z:z+Math.cos(yaw)*WAKE_REACH,
    length:length+WAKE_REACH*2,
    width:wakeHalfWidth(width)*2,
  };
}
