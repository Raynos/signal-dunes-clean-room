// Opening positions are repeatable. Everything after the start uses the real stick,
// action buttons, look input, weather, NPC simulation and gameplay camera.
const ROAD_BEATS = [0, 4, 42, 82, 120, 160, 200, 240, 300, 330, 390, 480, 540, 580, 600];
const within = (p, [x, z]) => Math.hypot(p.x - x, p.z - z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const bearing = (p, [x, z]) => Math.atan2(p.x - x, p.z - z);
const limit = (x, cap) => Math.max(-cap, Math.min(cap, x));

function look(g, at, tilt, cap = .045) {
  const p = g.motor.pos;
  const yaw = wrap(bearing(p, at) - g.cam.yaw);
  g.input.virtualLook(limit(yaw * .16, cap), limit((tilt - g.cam.pitch) * .14, .026));
}

function move(g, toward, magnitude) {
  const offset = wrap(bearing(g.motor.pos, toward) - g.cam.yaw);
  g.input.virtualMove(-Math.sin(offset) * magnitude, Math.cos(offset) * magnitude);
}

function pathTurn(reel, p, turns, reach) {
  while (reel.turn < turns.length - 1) {
    const next = turns[reel.turn], prior = turns[reel.turn-1] ?? reel.departure;
    const past = (p.x - next[0]) * (next[0] - prior[0]) + (p.z - next[1]) * (next[1] - prior[1]) > 0;
    const gap = within(p, next);
    if (gap > reach && (!past || gap > reach * 2.8)) break;
    reel.turn++;
  }
  return turns[reel.turn];
}

function roadReel({ id, hour, weather, story, departure, facing, pitch, act, prelude, observe }) {
  return {
    id: `reel/${id}`, hour, weather, keep:true, shake:true, sequence:ROAD_BEATS,
    async setup(M, A) {
      const g = A.g;
      A.story(story);
      A.place(...departure, A.face(...departure, ...facing));
      if (prelude) await prelude(M, g);
      g.cam.snap(A.face(...departure, ...facing), pitch);
      A.stick(null);
      this.turn = 0;
      this.departure = departure;
      this.events = [];
      g.events.on('player:slide', ({ active }) => this.events.push({ frame:g.time.frame - this.start, slide:active }));
      g.events.on('player:footstep', e => {
        if(e.surface==='water') this.events.push({ frame:g.time.frame - this.start, wet:[e.x,e.z] });
      });
      g.events.on('world:discover', e => this.events.push({ frame:g.time.frame - this.start, found:e.poi }));
      clearReelSetupNotices(g);
      if(!await M.freezeWhen(()=>true,6))throw Error('Missing road start');
      this.start = g.time.frame;
    },
    each(M, A) {
      if (this.start === undefined || A.g.time.frame - this.start >= 600) return;
      act(this, A.g, A.g.time.frame - this.start);
    },
    async take(frame, M, A) {
      const g = A.g;
      const pending = frame - (g.time.frame - this.start);
      if (pending > 0) await M.step(pending);
      return { frames:g.time.frame-this.start, feet:g.motor.pos.toArray(), speed:g.motor.speed,
        mode:g.motor.state, surface:g.motor.surface, life:g.rpg.hp, rescues:g.motor.rescues,
        quest:g.quests.getWaypoints().find(w=>w.kind==='main')?.label, turn:this.turn,
        events:this.events.splice(0), ...observe(g) };
    },
  };
}

const FORK = [138,-178];
const WAGON_EYE = [13.78,208.55];
const SADDLE = [[11.2,205.7],[13.8,199.6],[15.3,189.1],[15,183.1]];
const MARKET_PATH = [[-8.4,35.4],[-9.8,28.9],[-8.6,22.7],[-9.1,18.1],[-11.15,18.46],[-13.04,18.69]];
const WELL = [-22,20];
const EYE = [-111,109];
const THROUGH_EYE = [-92,97];
const archPlane = p => (p.x + 111) * 18 - (p.z - 109) * 14;
const ARCH = [[-145,128],[-133,125.5],[-121,120],[-111,111],[-106.5,111.5]];
const ERG_SPIRE = { x:-176, z:196, name:'Reach the Erg Spire', near:25 };

export const ROAD_REEL = [
  roadReel({
    id:'wreck', hour:'dawn', weather:{ kind:'wind', intensity:.74 }, story:'main_01_dead_air:first_sight',
    departure:[10.6,211.4], facing:WAGON_EYE, pitch:-.21,
    act(reel,g,frame) {
      if(frame<=240) {
        const shoulder = [12.15,209.62];
        look(g,WAGON_EYE,-.29);
        move(g,shoulder,within(g.motor.pos,shoulder)>.24?.19:0);
      } else {
        const turn=pathTurn(reel,g.motor.pos,SADDLE,1.25);
        look(g,frame < 345 ? turn : FORK,frame < 345 ? -.10 : .018);
        move(g,turn,within(g.motor.pos,SADDLE.at(-1)) > 1.1 ? .93 : 0);
      }
    },
    observe(g) {
      const line=g.caravans?.list.find(s=>s.id==='kettle');
      return { string:line?.members.slice(0,5).map(({x,y,z})=>[x,y,z]) };
    },
  }),
  roadReel({
    id:'market', hour:'golden', weather:'clear', story:'main_03_first_voice:report',
    departure:[-8.4,40.7], facing:[-10.2,34.4], pitch:-.11,
    async prelude(M,g) {
      const working=await M.until(()=>{
        const porter=g.life.people[0];
        return g.life.delivery.visible && porter.path.moving && porter.pos.z<35.65;
      },1140);
      if (!working) throw Error('The morning water delivery did not reach the market');
    },
    act(reel,g,frame) {
      const p=g.motor.pos;
      const turn=pathTurn(reel,p,MARKET_PATH,.86);
      const porter=g.life.people[0];
      const follow=frame<270 && within(p,[porter.pos.x,porter.pos.z])<12 && porter.pos.z<p.z+.4;
      look(g,follow?[porter.pos.x,porter.pos.z]:reel.turn>=4?WELL:turn,reel.turn>=4?-.34:-.09);
      const watch = reel.turn >= 4 && p.x < -10.45 && frame < 522;
      const reached = within(p,MARKET_PATH.at(-1)) < .16;
      const pace = reel.turn >= 4 ? .45 : frame < 240 ? .61 : .84;
      move(g,turn,watch || reached ? 0 : pace);
    },
    observe(g) {
      return { porters:g.life.people.slice(0,2).map(w=>({ worker:w.def.name, feet:w.pos.toArray(), task:w.task })),
        water:g.life.delivery.state };
    },
  }),
  roadReel({
    id:'razor', hour:'golden', weather:{ kind:'wind', intensity:.63 }, story:'main_03_first_voice:surf',
    departure:[-156.0,127.9], facing:EYE, pitch:-.21,
    act(reel,g,frame) {
      const p=g.motor.pos;
      const plane = archPlane(p);
      if (reel.arch && plane >= 0 && reel.arch.plane < 0 && !reel.crossed) {
        const previous = reel.arch;
        const t = -previous.plane / (plane - previous.plane);
        const feet = [previous.x + t * (p.x - previous.x), previous.y + t * (p.y - previous.y), previous.z + t * (p.z - previous.z)];
        reel.events.push({ frame, eye:feet, speed:g.motor.speed, mode:g.motor.state });
        reel.crossed = true;
      }
      reel.arch = { plane, x:p.x, y:p.y, z:p.z };
      if (reel.turn >= ARCH.length - 1 && p.x > -107.2 && p.z > 108) reel.exit = true;
      if (reel.exit) {
        const next=g.routes.routeTo(ERG_SPIRE)?.next;
        const turn=next?[next.x,next.z]:[-98.5,117.1];
        look(g,frame > 505 ? EYE : turn,frame > 505 ? -.04 : -.13);
        g.input.virtualPress('slide',false);
        move(g,turn,.92);
      } else {
        const turn=pathTurn(reel,p,ARCH,3.8);
        look(g,p.x < -123 ? EYE : THROUGH_EYE,-.16);
        g.input.virtualPress('slide',frame>=86);
        move(g,turn,frame<86?.57:1);
      }
    },
    observe(g) {
      const p=g.motor.pos;
      const next=g.routes.routeTo(ERG_SPIRE)?.next;
      const bells = ['low','high'].map(side => {
        const m=g.scene.getObjectByName(`Drovers’ ${side} bell`);
        return m && Math.hypot(m.rotation.x,m.rotation.z);
      });
      return { archPlane:archPlane(p), eyeOffset:within(p,EYE), next:next?.id ?? next?.name, bells };
    },
  }),
];
