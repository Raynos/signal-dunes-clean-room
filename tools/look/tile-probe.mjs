// Dev server, stopped camera. Keep the same selection calls, world transforms
// and detail thresholds for both passes. This times CPU visibility work only.
export async function tileProbe(){
  const {VisibleTiles}=await import('/src/render/visibility.ts');
  const {render:{post},scene,camera,time}=G;
  const tick=time.frame, saved=structuredClone(window.__sample);
  const original=VisibleTiles.prototype.select, seen=[];
  const now=Performance.prototype.now.bind(performance);
  const user=camera.userData, show=user.showBehindDunes;
  try {
    VisibleTiles.prototype.select=function(lens,world,eye,footprint,reach){
      if(lens===camera && this.table.fixed && !reach){
        seen.push([this,world.clone(),eye?.clone(),footprint]);
      }
      original.call(this,lens,world,eye,footprint,reach);
    };
    post.render(scene,camera,0,time.now);
    VisibleTiles.prototype.select=original;
    if(!seen.length)throw Error('No static tile lists found');
    const repeat=16, measure=all=>{
      user.showBehindDunes=all;
      const run=()=>{
        let n=0;
        for(const [v,w,e,f] of seen) {
          v.select(camera,w,e,f);
          n+=v.count;
        }
        return n/3;
      };
      const tris=run();
      const start=now();
      for(let r=0;r<repeat;r++)if(run()!==tris)throw Error('Unstable triangle count');
      return {ms:(now()-start)/repeat,tris};
    };
    const rows=[];
    for(let i=-3;i<10;i++)for(const full of i%2?[true,false]:[false,true]){
      const d=measure(full);
      if(i>=0)rows.push({full,...d});
    }
    measure(false);
    if(tick!==time.frame)throw Error('Tile probe needs a stopped clock');
    return {tick,lists:seen.length,cells:seen.reduce((n,[v])=>n+v.table.tiles.length,0),repeat,rows};
  } finally {
    VisibleTiles.prototype.select=original;
    if(show===undefined)delete user.showBehindDunes;
    else user.showBehindDunes=show;
    Object.assign(window.__sample,saved);
  }
}
