// Executed in the paused page with the same HDR scene and depth still
// resident. Time the whole post chain. Rendering, encoding the pictures
// and polling for results never enter the elapsed-time query.
export async function contactProbe(){
  const {renderer,render:{post},camera,time} = G;
  const gl=renderer.getContext(), timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const start=time.frame, mode=post.contacts, saved=structuredClone(window.__sample);
  const {width,height}=post.sceneTarget;
  const resolve=state=>{
    post.contacts=state;
    post.resolve(camera,0,time.now);
    if(time.frame!==start)throw Error('Contact probe needs a stopped clock');
  };
  const passes=6;
  const result={width,height,frame:start,passes,extension:!!timer,discarded:0,rows:[]};
  try {
    if(!timer)return result;
    gl.getParameter(timer.GPU_DISJOINT_EXT);
    // Symmetric order mitigates changes in GPU clock. Settle the shader
    // and command queue in the first two rounds before collecting data.
    for(let round=-2;round<12;round++){
      const states=round%2===0?['off','on','on','off']:['on','off','off','on'];
      const qs=[];
      try {
        for(const state of states){
          const q=gl.createQuery();
          qs.push(q);
          gl.beginQuery(timer.TIME_ELAPSED_EXT,q);
          try{
            for(let i=0;i<passes;i++)resolve(state);
          }finally{gl.endQuery(timer.TIME_ELAPSED_EXT);}
        }
        gl.flush();
        const deadline=performance.now()+6000;
        do {
          await new Promise(done=>setTimeout(done,5));
          if(performance.now()>deadline)throw Error('GPU timer timeout');
        }while(!qs.every(q=>gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)));
        if(gl.getParameter(timer.GPU_DISJOINT_EXT)){result.discarded++;continue;}
        if(round<0)continue;
        const values=qs.map(q=>gl.getQueryParameter(q,gl.QUERY_RESULT)*1e-6/passes);
        if(!values.every(ms=>Number.isFinite(ms)&&ms>0))throw Error('Empty GPU timing');
        result.rows.push({states,ms:values});
      }finally{for(const q of qs)gl.deleteQuery(q);}
    }
    if(gl.getError()!==gl.NO_ERROR)throw Error('GPU timer failed');
    return result;
  }finally{
    resolve(mode);
    Object.assign(window.__sample,saved);
  }
}

// Draw known surfaces into the real multisampled target at the current
// gameplay FOV. Read pixels synchronously in the task that drew them.
export function contactSurfaces(){
  const {renderer:r,render:{post},camera,time,THREE:T}=G;
  const gl=r.getContext(), frame=time.frame;
  const {width:w,height:h}=post.sceneTarget;
  if(w!==gl.drawingBufferWidth||h!==gl.drawingBufferHeight)throw Error('Run the surface test at full scale');
  const mode=post.contacts, saved=structuredClone(window.__sample);
  const scene=new T.Scene();
  const shape=new T.PlaneGeometry(2,2);
  const material=new T.ShaderMaterial({
    uniforms:{uLevels:{value:new T.Vector3()}},
    vertexShader:`varying vec2 vTc;
      void main() {vTc=uv;gl_Position=vec4(position.xyz,1.);}`,
    fragmentShader:`varying vec2 vTc;
      uniform mat4 projectionMatrix;
      uniform vec3 uLevels;
      void main() {
        float d=vTc.x<.5?uLevels.x:uLevels.y;
        float w=(1.+uLevels.z*(vTc.y-.5))/d;
        float a=projectionMatrix[2][2], b=projectionMatrix[3][2];
        gl_FragDepth=(1.-a+b*w)*.5;
        gl_FragColor=vec4(.35,.24,.14,1.);
      }`,
  });
  const mesh=new T.Mesh(shape,material);
  mesh.frustumCulled=false;
  scene.add(mesh);
  const read=new Uint8Array(w*h*4);
  try {
    post.contacts='field';
    const out={};
    for(const [name,front,back,slope] of [
      ['flat',5,5,0],['bank',8,8,1.27],['sky',5,camera.far,0],
      ['far',112,112.2,0],['gap',5,7,0],['edge',5,5.14,0],['return',5.14,5,0],
    ]){
      material.uniforms.uLevels.value.set(front,back,slope);
      post.render(scene,camera,0,time.now);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,read);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Field read failed');
      let strongest=0, sum=0, samples=0, leaked=0, edge=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const at=4*(y*w+x), strength=255-read[at];
        if(read[at]!==read[at+1]||read[at]!==read[at+2])throw Error('Expected greyscale');
        strongest=Math.max(strongest,strength);
        const dx=(x+.5-w*.5)*(name==='return'?-1:1);
        if(dx>=0&&dx<8){sum+=strength;samples++;}
        if(dx<0)edge=Math.max(edge,strength);
        if(dx< -2||dx>64)leaked+=strength;
      }
      out[name]={strongest,inner:sum/samples,edge,leaked};
      if(name==='edge'||name==='return'){
        if(sum/samples<12||leaked||edge)throw Error(name+' contact missing or leaking '+JSON.stringify(out[name]));
      }else if(strongest)throw Error(name+' unexpected contact '+JSON.stringify(out[name]));
    }
    if(time.frame!==frame)throw Error('Clock advanced during surface probe');
    return out;
  }finally{
    post.contacts=mode;
    shape.dispose();
    material.dispose();
    post.render(G.scene,camera,0,time.now);
    Object.assign(window.__sample,saved);
  }
}
