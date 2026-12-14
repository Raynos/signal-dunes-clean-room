// A plan in x/z metres inside the existing north-up compass. Ramps
// belong to the level they descend into but can start on the one above.
import { G } from '../core/g';
import { UNDERCROFT_LAYOUT as layout } from '../dungeon/layout';
import { charted, floorAt, showsRamp, type Floor } from '../dungeon/floors';
import { drawIcon } from './zoneMap';

const open=(id:string)=>!!G.dungeon?.doorOpen?.(id);

export function underMap(c:CanvasRenderingContext2D,floor:Floor,unit:number){
  c.save();
  c.lineCap='butt';
  // Fine survey hatching outside the excavated rooms.
  c.beginPath();
  for(let t=0;t<302;t+=3.3){
    c.moveTo(t,45);
    c.lineTo(t-175,220);
  }
  c.strokeStyle='#253342';c.lineWidth=.5*unit;c.stroke();
  for(const r of layout.rooms){
    if(!charted(floor,r.id,open))continue;
    const {min:a,max:b}=r;
    c.fillStyle='#b5a480';
    c.fillRect(a.x,a.z,b.x-a.x,b.z-a.z);
    c.strokeStyle='#f2dba4';
    c.lineWidth=1.35*unit;
    c.strokeRect(a.x,a.z,b.x-a.x,b.z-a.z);
    if(r.id==='chamber'){
      c.beginPath();
      c.arc(layout.points.cantor.x,layout.points.cantor.z,8,0,2*Math.PI);
      c.strokeStyle='#8c7251';c.lineWidth=.8*unit;c.stroke();
    }
  }
  // A raised gallery may precede the turn onto the next flight.
  for(const s of layout.shapes){
    if(!s.solid)continue;
    if(s.role==='pillar'&&s.kind==='cyl'&&charted(floor,s.room,open)){
      c.fillStyle='#28313c';c.beginPath();c.arc(s.cx,s.cz,Math.max(s.r,unit),0,2*Math.PI);c.fill();
    }else if(s.kind==='box'&&s.role==='floor'&&s.hy>2&&floorAt(s.cy+s.hy)===floor){
      c.fillStyle='#a08f72';c.fillRect(s.cx-s.hx,s.cz-s.hz,s.hx*2,s.hz*2);
    }
  }
  for(const r of layout.ramps){
    if(!showsRamp(floor,r))continue;
    const length=Math.hypot(r.x1-r.x0,r.z1-r.z0);
    c.save();c.translate(r.x0,r.z0);c.rotate(Math.atan2(r.z1-r.z0,r.x1-r.x0));
    c.fillStyle='#775037';c.fillRect(0,-r.w/2,length,r.w);
    c.fillStyle='#f1ce8a';
    for(let x=.3;x<length;x+=2.65*unit)c.fillRect(x,-r.w/2,.92*unit,r.w);
    c.restore();
  }
  for(const bell of layout.chimes)if(floorAt(bell.y)===floor){
    c.beginPath();c.arc(bell.x,bell.z,2.02*unit,0,Math.PI*2);
    c.fillStyle=bell.voice==='fifth'?'#c4ad88':'#a6f1ed';c.fill();
    c.strokeStyle='#24303e';c.lineWidth=1.05*unit;c.stroke();
  }
  for(const d of layout.doors){
    if(floorAt(d.y)!==floor||d.kind==='secret'&&!open(d.id))continue;
    if(open(d.id)){
      c.save();c.translate(d.x,d.z);c.rotate(-d.yaw);
      c.fillStyle='#b5a480';c.fillRect(-d.w*.5,-1.21,d.w,2.42);c.restore();
    }else drawIcon(c,'padlock',d.x,d.z,11*unit,'#ffd192');
  }
  for(const rope of [layout.points.exit_rope,layout.points.exit_shortcut]){
    if(charted(floor,rope.room,open))drawIcon(c,'w_whip',rope.x,rope.z,11*unit,'#faf0bf');
  }
  c.restore();
}
