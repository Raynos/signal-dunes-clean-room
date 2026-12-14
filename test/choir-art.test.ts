import {expect,test} from 'vitest';
import {BELL_TAG,bellOcclusion,bellRail,PIVOT_Y,singingBell} from '../src/render/chimeRail';
import {answerDust,GalleryDust} from '../src/render/galleryDust';
import {apertures} from '../src/render/galleryLight';
import {oculus,OCULUS} from '../src/render/oculus';
import {Counterweight} from '../src/dungeon/balance';
import {roomAt} from '../src/dungeon/layout';
import {balanceHouses,hangingHand} from '../src/render/balanceHouse';
import {Vector3} from 'three';
import {UNDERCROFT_LAYOUT as L} from '../src/dungeon/layout';
import {Builder,MAT_ID as M} from '../src/render/undercroftStone';
import {greatMural} from '../src/render/greatMural';
import {foot,resonator} from '../src/render/acousticMetal';

function audit(b:Builder) {
  const g=b.build(),p=g.attributes.position,n=g.attributes.normal;
  const material=g.attributes.aMat;
  const idx=g.index!.array;
  const v=new Vector3(),s=new Vector3(),e=new Vector3();
  let shortest=1, invalid=0, small=0;
  for(let i=0;i<p.count;i++){
    shortest=Math.min(shortest,v.fromBufferAttribute(n,i).length());
  }
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],z=idx[i+1],c=idx[i+2];
    if(a>=p.count||z>=p.count||c>=p.count||material.getX(z)!==material.getX(a)||material.getX(c)!==material.getX(a))invalid++;
    v.fromBufferAttribute(p,a);
    s.fromBufferAttribute(p,z).sub(v);
    e.fromBufferAttribute(p,c).sub(v);
    if(s.cross(e).lengthSq()<1e-16)small++;
  }
  for(const prop of Object.values(g.attributes)){
    expect(prop.count).toBe(p.count);
    expect(prop.array.every(Number.isFinite)).toBe(true);
  }
  expect(shortest).toBeGreaterThan(.998);
  expect(invalid).toBe(0);
  expect(small).toBe(0);
  g.dispose();
}

test('the story panel fits the wall, with four separate figures above the mountain and the lower socket in reach',()=>{
  const wall=L.shapes.find(s=>s.mat==='mural');
  if(wall?.kind!=='box')throw Error('missing mural');
  const b=new Builder(), xy=new Vector3();
  greatMural(b,wall);
  audit(b);
  const tall=new Set<number>();
  let socket=0;
  const floor=wall.cy-wall.hy;
  for(let i=0;i<b.mat.length;i++){
    xy.fromArray(b.pos,i*3);
    const u=xy.x-wall.cx,y=xy.y-floor;
    if(y>9.5&&Math.abs(u)<3.95&&Math.abs(u)>1.91&&b.mat[i]===M.gilt)tall.add(Math.sign(u)*(Math.abs(u)>2.84?2:1));
    if(y>.85&&y<1.36&&Math.abs(u)<.22&&b.mat[i]===M.cavity)socket++;
  }
  expect(tall.size).toBe(4);
  expect(socket).toBeGreaterThan(1);
  expect(b.idx.length/3).toBeLessThan(30000);
});

test('the arcades belong to the actual metronomes and the cradle has an open mouth',()=>{
  const b=new Builder();
  const p=L.points.heart;
  foot(b,p.x,p.y,p.z,1,true);
  for(const c of L.shapes)if(c.kind==='cyl'&&c.mat==='signal_glass')resonator(b,c);
  audit(b);
  const here=new Set<number>(),v=new Vector3();
  let mouth=0;
  b.mat.forEach((mat,i)=>{
    v.fromArray(b.pos,i*3);
    if(Math.hypot(v.x-p.x,v.z-p.z)<.16&&v.y>p.y+.97)mouth++;
    if(mat!==M.signal_glass||v.y> -70)return;
    const j=L.arena.pillars.findIndex(a=>Math.hypot(v.x-a.x,v.z-a.z)<1.33);
    here.add(j);
  });
  expect([...here].sort()).toEqual([0,1,2,3]);
  expect(mouth).toBe(0);
});

test.each([30,60,120])('the weight reaches the next visible gallery in one descent at %i Hz',hz=>{
  const arm=new Counterweight(L);
  for(let i=0;i<4;i++){
    let dark=0,high=arm.y;
    for(let j=0;j<hz*4;j++){
      arm.update(i,1/hz);
      if(arm.y>high+.00001)throw Error('weight jumped back uphill');
      high=arm.y;
      if(!arm.visible)dark++;
    }
    const gate=arm.stops[i];
    expect([arm.x,arm.y,arm.z,arm.yaw]).toEqual([gate.x,gate.y,gate.z,gate.yaw]);
    expect(arm.visible).toBe(true);
    expect(roomAt(arm.x,arm.y,arm.z)?.id).toBe(gate.room);
    expect(arm.station).toBe(i);
    expect(dark/hz).toBeCloseTo(i===0?0:1.46,1);
    arm.set(0);
    arm.set(i);
    expect(arm.travel).toBe(i);
    expect(arm.y).toBe(gate.y);
  }
});

test('grilles and hanging casting leave the keeper route open below them',()=>{
  const g=new Builder(), h=new Builder(),arm=new Counterweight(L);
  hangingHand(h);
  audit(h);
  balanceHouses(g,L);
  audit(g);
  const shape=new Vector3();
  let clearance=10;
  for(const stop of arm.stops){
    const room=L.rooms.find(r=>r.id===stop.room)!;
    for(let i=0;i<h.mat.length;i++){
      shape.fromArray(h.pos,3*i);
      clearance=Math.min(clearance,stop.y-room.floorY+shape.y);
    }
  }
  expect(clearance).toBeGreaterThan(2.56);
  expect((g.idx.length+h.idx.length)/3).toBeLessThan(9000);
});

test('every live chime hangs above its own socket with a matching crest, the thirteenth is silent',()=>{
  const unique=new Set<number>();
  for(let chord=1;chord<=3;chord++){
    const rail=new Builder();
    bellRail(rail,L,chord);
    audit(rail);
    let previous=Infinity;
    L.chimes.forEach((c,i)=>{
      if(c.chord!==chord)return;
      const tag=BELL_TAG+i,g=new Builder();
      singingBell(g,c,tag);
      if(c.voice==='fifth'){
        expect(g.idx.length).toBe(0);
        expect(rail.mat.includes(tag)).toBe(false);
        return;
      }
      audit(g);
      expect(g.mat.includes(tag)).toBe(true);
      unique.add(tag);
      let count=0,seat=0,peak=0,top=-Infinity,below=0;
      rail.mat.forEach((mat,j)=>{
        if(mat!==tag)return;
        const h=rail.pos[3*j+1]-c.y;
        if(h<.5)seat++;
        if(h>3) {count++;peak+=h;}
      });
      g.mat.forEach((_,j)=>{
        top=Math.max(top,g.pos[3*j+1]);
        if(PIVOT_Y+g.pos[3*j+1]<.257)below++;
      });
      expect(seat).toBeGreaterThan(25);
      expect(count).toBeGreaterThan(10);
      if(chord===2)expect(peak/count).toBeLessThan(previous);
      previous=peak/count;
      expect(top).toBeLessThan(.026);
      expect(top).toBeGreaterThan(-.001);
      expect(below).toBe(0);
    });
  }
  expect(unique.size).toBe(12);
});

test('each shaft projects back onto a real ceiling, with its luminous face looking down',()=>{
  const g=new Builder();
  const v=new Vector3();
  apertures.forEach(({base,slope},i)=>{
    const [x,y,z,h]=base, [u,w,rx,rz]=slope;
    const xx=x+h*u, zz=z+h*w;
    const ceiling=L.shapes.some(s=>s.kind==='box' &&
      (s.role==='ceiling'||s.id==='loft_floor') && Math.abs(s.cy-s.hy-y-h)<.001 &&
      Math.abs(xx-s.cx)<s.hx && Math.abs(zz-s.cz)<s.hz);
    expect(ceiling,'ceiling for aperture '+i).toBe(true);
    const first=g.mat.length;
    oculus(g,i);
    let face=0, worst=0, down=0;
    for(let j=first;j<g.mat.length;j++){
      if(g.mat[j]!==OCULUS+i)continue;
      v.fromArray(g.pos,3*j);
      const rise=v.y-y;
      const f=Math.hypot((v.x-x-rise*u)/rx,(v.z-z-rise*w)/rz);
      worst=Math.max(worst,f);
      down=Math.min(down,g.nor[3*j+1]);
      face++;
    }
    expect(face).toBeGreaterThan(30);
    expect(worst).toBeCloseTo(.787);
    expect(down).toBeLessThan(-.99);
  });
  audit(g);
  expect(g.idx.length/3).toBeLessThan(15500);
});

test('the four loft currents come from the chimes and meet the silent socket',()=>{
  const mesh=new GalleryDust(L).mesh;
  const {position:p,aPath:t}=mesh.geometry.attributes;
  const seats=L.chimes.filter(c=>c.chord===3);
  const found=new Set<number>();
  let bad=0;
  for(let i=0;i<p.count;i+=4){
    const j=t.getZ(i);
    if(j<0)continue;
    const s=seats[j];
    if(Math.hypot(p.getX(i)-s.x,p.getZ(i)-s.z)>.11)bad++;
    found.add(j);
  }
  expect(bad).toBe(0);
  expect([...found]).toEqual([0,1,2,3]);
  const hole=mesh.material.uniforms.uHollow.value;
  expect([hole.x,hole.z]).toEqual([seats[4].x,seats[4].z]);
  expect(answerDust(2,false,null,seats[1].id,1)).toBeGreaterThan(.5);
  expect(answerDust(0,false,null,seats[1].id,1)).toBe(0);
  expect(answerDust(0,false,{id:seats[1].id,age:.3},seats[1].id,1)).toBeGreaterThan(.5);
  expect(answerDust(4,true,null,seats[1].id,1)).toBeLessThan(.2);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('the sockets stay in the floor while the castings travel clear of a chase camera',()=>{
  for (const chord of [1,2,3]) {
    const rack=new Builder(),fixed=new Builder();
    bellRail(rack,L,chord,fixed);
    audit(rack);audit(fixed);
    const c=L.chimes.find(c=>c.chord===chord)!;
    const bottom=(b:Builder)=>b.pos.reduce((min,n,i)=>i%3===1?Math.min(min,n):min,Infinity);
    expect(bottom(fixed)-c.y).toBeCloseTo(.006,3);
    expect(bottom(rack)-c.y).toBeGreaterThan(2);
    expect(fixed.mat.includes(BELL_TAG+L.chimes.indexOf(c))).toBe(true);
  }
});

test('a low orbit clears intervening bells while retaining the next chime and the raised row',()=>{
  for(const side of [-1,1]){
    const eye={x:70-5.46*side,y:-64.7,z:152+side*.44}, feet={x:70,y:-68,z:152};
    const cut=(x:number,z=152,y=-66.54)=>bellOcclusion(eye,feet,{x:70+x*side,y,z});
    expect(cut(-4)).toBe(1);
    expect(cut(-1)).toBe(1);
    expect(cut(.75)).toBe(0);
    expect(cut(4)).toBe(0);
    expect(cut(-2,155)).toBe(0);
    expect(cut(-4,152,-60.84)).toBe(0);
    const ramp=Array.from({length:160},(_,k)=>cut(-1+k*.01));
    expect(ramp.some(p=>p>0 && p<1)).toBe(true);
    for(let i=1;i<ramp.length;i++)expect(Math.abs(ramp[i]-ramp[i-1])).toBeLessThan(.03);
    expect(bellOcclusion(eye,eye,eye)).toBe(1);
  }
});
