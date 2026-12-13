// Pose the Singer's shell and its tow. Game state lives in mounts/singer.
import * as THREE from 'three';
import { G } from '../core/g';
import { type Singer, SINGER_TUNING as T } from '../mounts/singer';
import { singerMaterial } from './singerMaterial';
import { SaddleSight } from '../entities/singerView';
import { SingerRig } from './singerRig';
import { TowLine } from './towLine';

export class SingerVisual {
  private readonly surface=singerMaterial();
  private readonly sight=new SaddleSight();
  private readonly line=new TowLine();
  private body?:SingerRig;
  private dustT=0;

  constructor(){
    G.scene.add(this.line.mesh);
  }

  update(dt:number) {
    const s=G.singer as Singer|undefined;
    if(!s||s.segments.length<4) {
      if(this.body)this.body.mesh.visible=false;
      this.line.mesh.visible=false;
      return;
    }
    if(!this.body) {
      this.body=new SingerRig(s.segments,T.length/(T.segments-1),T.riderSeg,this.surface.material);
      G.scene.add(this.body.mesh);
    }
    this.body.mesh.visible=true;
    this.body.update(s.segments,s.bank,s.mouthOpen,G.time.now,G.camera.position,s.hasPlayer);
    this.surface.sight.value=this.sight.update(s,G.camera,G.cam?.fpBlend??0,G.time.rawDt);
    if(s.riding && this.surface.sight.value>0){
      const v=s.segments[T.riderSeg].dir;
      G.fx?.saddleSpray?.(s.speed,s.heading,v.y*s.speed,this.surface.sight.value,dt);
    }
    this.surface.pulse.set(s.song,s.mouthOpen,G.time.now);
    const held=s.riding&&G.combat?.stance!=='none';
    this.line.follow(s,held?G.playerRig?.hip:G.playerRig?.handR);

    this.dustT-=dt;
    if(dt>0 && this.dustT<=0 && G.fx && s.crossingCount>0){
      this.dustT=.09;
      const cr=s.crossings;
      for(let i=0;i<s.crossingCount;i++) {
        const speed=cr[i*5+3];
        if(speed<.15)continue;
        G.fx.spawn(s.riding?'singer_wash':'sand_burst',cr[i*5],cr[i*5+1],cr[i*5+2],{scale:1.6+speed*1.6});
      }
    }
  }
}
