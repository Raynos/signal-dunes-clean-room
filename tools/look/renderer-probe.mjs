// Use on the dev server only. Run the real scene and the room's GLSL composite on disposable
// renderers after the archived view. A successful draw with missing materials is still a fail.
export async function rendererProbe() {
  const THREE = await import('/node_modules/three/build/three.webgpu.js');
  const tested = [];
  for (const forceWebGL of [true,false]) {
    const r = new THREE.WebGPURenderer({forceWebGL});
    const data = {forceWebGL,errors:[],unported:[],passes:[]};
    tested.push(data);
    const err = console.error, warn = console.warn;
    console.error = console.warn = (...args) => data.errors.push(args.map(x=>String(x)).join(' ').slice(0,400));
    try {
      await r.init();
      data.backend = r.backend.constructor.name;
      r.setSize(innerWidth,innerHeight,false);
      r.shadowMap.enabled=true;
      for(const [pass,scene,camera] of [['land',G.scene,G.camera],['post',G.render.post.quadScene,G.render.post.quadCam]]) {
        const seen=new Set();
        scene.traverseVisible(o=>{
          for(const m of o.material ? [].concat(o.material) : []) {
            if(seen.has(m))continue;
            seen.add(m);
            if(m.isShaderMaterial||Object.hasOwn(m,'onBeforeCompile'))
              data.unported.push([pass,o.name||o.parent?.name||m.type,m.isShaderMaterial?'glsl':'hook']);
          }
        });
        try {
          r.render(scene,camera);
          data.passes.push({pass,calls:r.info.render.drawCalls,triangles:r.info.render.triangles});
        } catch(e) {data.errors.push(pass+' '+String(e));}
      }
    } catch(e) {data.errors.push(String(e));}
    finally {
      try { r.dispose(); } catch(e) {data.errors.push(String(e));}
      console.error=err;console.warn=warn;
    }
    data.errors=[...new Set(data.errors)].slice(0,8);
  }
  return tested;
}
