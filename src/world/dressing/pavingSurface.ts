// The cut at the top of a step shows soft lime, pock marks and fine
// bands from the old bed. Salts wick a few centimetres above the water.
export const pavingSurface=/* glsl */`
  vec2 stp=vPUv-vec2(1024.5,.5);
  vec2 slab=vec2(wp.x*.81+wp.z*.61,wp.x*-.43+wp.z*.93+wp.y*1.21);
  vec4 lime=texture2D(uNoiseTex,slab*.48+nB.bg*.13);
  vec4 chisel=texture2D(uNoiseTex,slab*vec2(2.72,6.38)+lime.gr*.57);
  vec4 pits=texture2D(uNoiseTex,slab*18.2+chisel.rb*.073);
  float edge=max(abs(stp.x),abs(stp.y));
  float smoothEdge=smoothstep(.31,.51,edge+(chisel.g-.5)*.081);
  float polish=clamp((.55-smoothEdge)+.9*(lime.r-.56),0.,1.);
  float scale=1.-smoothstep(.047,.29,max(fwidth(stp.x),fwidth(stp.y)));
  float grit=smoothstep(.58,.78,chisel.b*.48+pits.b*.59)*scale;
  float fissure=(1.-smoothstep(.006,.037,abs(lime.r-.58+(chisel.r-.54)*.26)))*smoothstep(.4,.69,nB.b);
  float high=wp.y+14.1+(nB.r-.57)*.21+(chisel.a-.5)*.078;
  float wet=1.-smoothstep(.04,.21,high);
  float algae=(1.-smoothstep(.08,.42,high)) * smoothstep(.38,.71,nA.g*.39+lime.g*.61);
  float salt=(1.-smoothstep(.019,.09,abs(high-.19)))*smoothstep(.32,.76,lime.b*.66+chisel.g*.34);
  c*=.73+.53*lime.g+.71*(chisel.r-.51)+.66*(pits.r-.5)*scale;
  c*=1.-.38*fissure-.25*grit;
  c*=mix(vec3(1.),vec3(.42,.56,.67),wet);
  c=mix(c,c*vec3(.24,.69,.39),algae);
  c+=vec3(.13,.101,.072)*salt+vec3(.069,.047,.028)*smoothEdge*scale*chisel.g;
  float height=.021*lime.g+.008*chisel.b+.005*scale*pits.a-.004*grit-.013*fissure-.015*smoothEdge;
  vec3 eyeU=dFdx(-vViewPosition),eyeV=dFdy(-vViewPosition);
  vec3 gradS=cross(eyeV,normal),gradT=cross(normal,eyeU);
  float jac=dot(eyeU,gradS);
  vec3 change=sign(jac)*(dFdx(height)*gradS+dFdy(height)*gradT)/max(abs(jac),.0000001);
  normal=normalize(normal-change*min(.62,.73/max(.0001,length(change))));
  vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
  float gloss=pow(max(dot(N,normalize(Vw+uSunDir)),0.),mix(19.,58.,wet));
  float rim=pow(1.-abs(dot(N,Vw)),3.);
  totalEmissiveRadiance+=uSunColor*(.05+.21*wet+.061*polish)*gloss*objectShadow(wp,wN)
    +uAmbSky*(.078+.28*wet)*rim;
  dustK=0.;
`;
