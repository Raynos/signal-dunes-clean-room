import { it,expect } from 'vitest';
import { UNDERCROFT_LAYOUT as layout } from '../src/dungeon/layout';
import { FLOORS,charted,floorAt,showsRamp,showsTurn } from '../src/dungeon/floors';
import { floorAt as routeFloor } from '../src/worldlogic/routes';

it('every room belongs to one floor at the same depth as the route and the chart',()=>{
  for(const room of layout.rooms){
    const shown=FLOORS.filter(f=>charted(f,room.id,()=>true));
    expect(shown,room.id).toEqual([routeFloor(room.floorY)]);
  }
  expect(floorAt()).toBe('surface');
});

it('hides the west vault and the two back rooms until their doors open',()=>{
  const {exit_rope:landing,exit_shortcut:escape}=layout.points;
  expect(charted('hall',landing.room,()=>false)).toBe(true);
  for(const [room,key] of [['hidden','secret'],['supply','supply'],['reliquary','door1']]){
    const floor=floorAt(layout.rooms.find(r=>r.id===room)!.floorY);
    expect(charted(floor,room,k=>k!==key)).toBe(false);
    expect(charted(floor,room,k=>k===key)).toBe(true);
  }
  expect(charted('cantor',escape.room,()=>false)).toBe(false);
  expect(charted('cantor',escape.room,k=>k==='supply')).toBe(true);
});

it('includes both ends of a flight on the two pages it joins, even on the way back',()=>{
  for(const r of layout.ramps){
    const top={x:r.x0,y:r.y0,z:r.z0,floor:floorAt(r.y1)};
    const base={x:r.x1,y:r.y1,z:r.z1,floor:floorAt(r.y1)};
    for(const floor of FLOORS){
      const onPage=floor===floorAt(r.y0)||floor===floorAt(r.y1);
      expect(showsRamp(floor,r),r.id).toBe(onPage);
      expect(showsTurn(floor,top),r.id).toBe(onPage);
      expect(showsTurn(floor,base),r.id).toBe(onPage);
    }
    expect(showsTurn('surface',{...base,floor:'surface'})).toBe(true);
    expect(showsTurn(floorAt(r.y1),{...base,floor:'surface'})).toBe(false);
  }
});
