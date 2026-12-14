import { G } from '../core/g';
import { DUNGEON } from './zone';

// The lowest patch in the old funnel lies just east of the map pin.
// Its worn screen is still the walking surface after the sand runs out.
export const SINK_MOUTH={
  x:DUNGEON.entrance.x+1,
  z:DUNGEON.entrance.z+.5,
  grate:2.31,
};

export function sinkOpen(){
  return !!G.story?.has?.('sink_open')&&!G.dungeon?.inside;
}

export function onSinkScreen(x:number,z:number){
  const m=SINK_MOUTH;
  return (x-m.x)**2+(z-m.z)**2<=m.grate*m.grate && sinkOpen();
}
