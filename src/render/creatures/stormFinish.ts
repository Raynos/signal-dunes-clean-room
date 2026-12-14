import { Vector4, type MeshStandardMaterial } from 'three';
import { replaceChunk } from '../air';

/** Layered glass over a rough basalt root. No sorted transparency or
 * screen copy. Inclusions and the seams belong to individual columns. */
export function stormFinish(mat:MeshStandardMaterial){
  const flow = new Vector4(0,0,0,0);
  const prev=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+':fulgurite';
  mat.onBeforeCompile=(sh,r)=>{
    prev.call(mat,sh,r);
    sh.uniforms.uCircuit={value:flow};
    sh.vertexShader='attribute vec4 mineral; varying vec4 vMineral;\n'+
      replaceChunk(sh.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\nvMineral=mineral;');
    sh.fragmentShader='varying vec4 vMineral; uniform vec4 uCircuit;\n'+sh.fragmentShader;
    const add=(chunk:string,code:string)=>{
      const anchor='#include <'+chunk+'>';
      sh.fragmentShader=replaceChunk(sh.fragmentShader,anchor,anchor+'\n'+code);
    };
    add('roughnessmap_fragment',/*glsl*/`
      float mPart=vMineral.w;
      float mHeart=1.-step(.45,abs(mPart-1.));
      float mSocket=1.-step(.45,abs(mPart-2.));
      float mArm=1.-step(.45,abs(mPart-3.));
      float mHead=1.-step(.45,abs(mPart-4.));
      float mRib=1.-step(.45,abs(mPart-5.));
      float mSide=sign(vRest.x)*uCircuit.x;
      float mOpen=uCircuit.y*mSocket*(1.-step(.5,mSide));
      float mLoad=uCircuit.z*step(.5,mSide);
      float mPulse=.5+.5*sin(uCircuit.w*5.8);
      float mStone=step(.5,abs(vMineral.z));
      float mH=clamp(abs(vMineral.z)-1.,0.,1.);
      float mRaw=step(.5,vMineral.z);
      float mRadius=dot(vMineral.xy,vMineral.xy);
      float mAA=min(.077,fwidth(mRadius)*.58);
      float mLip=smoothstep(.912-mAA,.993+mAA,mRadius)*mStone;
      float mRock=1.-mRaw;
      float mIce=max(mRaw*smoothstep(.07,.46,mH+.111*(bnA.g-.5)),max(mSocket*.73,mHeart));
      // Fine bands align across a column, then stop at its shattered
      // end. The distant faces keep the larger cloudy inclusions.
      float mLevel=mH+.044*bnA.b+.021*bnB.r+.014*vMineral.x;
      float mSheet=mLevel*16.7;
      float mFine=1.-smoothstep(.19,.69,fwidth(mSheet));
      float mLine=(1.-smoothstep(.015,.089,abs(fract(mSheet)-.5)))*mFine;
      float mCrack=abs(bnA.g*.46+bnB.b*.32+bnC.r*.17+.045*mH-.538);
      float mFault=(1.-smoothstep(.004,.019,mCrack))*bgK;
      float mBubble=smoothstep(.64,.807,bgA.b*.69+bnC.g*.31)*bgK;
      float mCloud=smoothstep(.258,.764,.46*bnA.r+.32*bnB.b+.22*bnC.a);
      float mPillar=smoothstep(.34,.82,mLevel-.114*mCloud);
      float mSalt=smoothstep(.553,.834,bnA.r*.61+bnB.b*.29+bgA.g*.1);
      float mWear=smoothstep(.46,.77,.37*bnB.g+.28*bnC.b+.35*bgB.a);
      float mWall=dot(vRest,vec3(.43,5.82,-1.91))+.181*bnA.g+.083*bnB.b;
      float mBed=1.-smoothstep(.016,.074+clamp(.43*fwidth(mWall),.003,.14),abs(fract(mWall)-.5));
      vec3 mTint=normalize(uGlowCol);
      vec3 mPigment=max(diffuseColor.rgb,vec3(.005));
      vec3 mSkin=mPigment*vec3(.91,.93,1.14)*(.86+.93*mCloud+.6*mSalt);
      mSkin+=vec3(.012,.014,.022)*(.42+.8*mCloud);
      mSkin+=vec3(.22,.125,.062)*mSalt*mWear;
      mSkin*=1.-.54*mBed-.25*mBubble;
      vec3 mCut=mix(vec3(.013,.007,.034),mPigment*vec3(.67,.51,.91),.23+.63*mPillar);
      mCut*=.56+.89*mCloud+.36*mLine;
      mCut+=mTint*(.083*mPillar+.039*mBubble+.048*mFault);
      diffuseColor.rgb=mix(mSkin,mCut,mIce);
      diffuseColor.rgb+=vec3(.28,.232,.194)*mLip*(.53+.47*mWear);
      roughnessFactor=clamp(mix(.62+.18*mWear,.126+.22*mBubble+.054*mLine,mIce)-mLip*.11,.094,.95);
      float mRelief=mRock*(.0024*(bnB.g-.5)+.0009*(bgB.a-.5)*bgK-.0014*mBed)
        +mIce*(-.0008*mFault+.00023*mLine-.0006*mBubble);
    `);
    add('normal_fragment_maps',/*glsl*/`
      vec3 mx=dFdx(-vViewPosition), my=dFdy(-vViewPosition);
      vec3 mS=cross(my,normal), mT=cross(normal,mx);
      float mDet=dot(mx,mS);
      vec3 mBump=sign(mDet)*(dFdx(mRelief)*mS+dFdy(mRelief)*mT)/max(abs(mDet),1.e-10);
      normal=normalize(normal-mBump*min(.93,.26/max(.0001,length(mBump))));
    `);
    // Reduce the central light as the charged arm unloads. Only the
    // crystal whose hinge has opened can flare white at the centre.
    add('lights_physical_fragment',/*glsl*/`
      totalEmissiveRadiance*=.035+.41*mHead+.049*mHeart*(1.-uCircuit.y);
      totalEmissiveRadiance*=1.-.93*mHeart*uCircuit.y;
      totalEmissiveRadiance+=mTint*mIce*(.058+.24*mPillar)*(.46+.72*mCloud);
      float mRun=fract(.421*vRest.y+.32*abs(vRest.x)+.18*vRest.z+uCircuit.w*.91);
      float mTrace=1.-smoothstep(.01,.13,abs(mRun-.42));
      float mFeed=mLoad*(mArm+.39*mRib);
      vec3 mBolt=vec3(.135,.641,2.51);
      totalEmissiveRadiance+=mBolt*mFeed*(.039+mTrace*.41+mFault*.35+mLip*.78
        +mIce*(.36*mPillar+.173*mLine)+.8*smoothstep(.2,.82,vGlow));
      float mSeed=smoothstep(.27,1.24,vGlow);
      float mGold=mOpen*smoothstep(.053,.343,vGlow);
      float mTooth=mOpen-mGold;
      totalEmissiveRadiance+=mGold*mix(vec3(2.86,.471,.015),vec3(9.62,5.12,.81),mSeed)
        *(.097+.79*mSeed+.51*mLip+.18*mFault)*(.85+.27*mPulse);
    `);
    sh.fragmentShader=replaceChunk(sh.fragmentShader,'#include <opaque_fragment>',/*glsl*/`
      #ifdef USE_FOG
      {
        vec3 n=normalize((vec4(normal,0.)*viewMatrix).xyz);
        vec3 eye=normalize(cameraPosition-vAtmoWorld);
        vec3 reflected=reflect(-eye,n);
        float fres=pow(1.-clamp(dot(n,eye),0.,1.),3.);
        float ridge=reflected.y+.076*reflected.z+.061*sin(14.*reflected.x+3.*reflected.z);
        vec3 upper=mix(uSkyHorizon,uSkyZenith,smoothstep(.03,.92,reflected.y));
        vec3 lower=vec3(.63,.49,.37)*uAmbGround;
        vec3 world=mix(lower,upper,smoothstep(-.065,.154,ridge));
        world*=.2+.8*smoothstep(.012,.124,abs(ridge-.081));
        float sun=pow(max(0.,dot(reflected,uSunDir)),165.);
        float bevel=mLip*(.19+.81*smoothstep(-.17,.8,n.y));
        float split=smoothstep(.46,.72,mCloud+reflected.x*.119-.062*reflected.z);
        vec3 tint=mix(mTint,vec3(.32,.57,.98),split)*(.37+.63*mPillar);
        outgoingLight+=(1.-uUnderground)*((world*(.083+.53*fres+.36*bevel)+uSunColor*sun*1.7)
          *(.29+.71*mIce)+tint*mIce*(.05+.33*mLip+.084*mCloud));
        vec3 mBounce=mix(uAmbGround,uSkyHorizon,.53+.44*n.y);
        outgoingLight+=mBounce*(.026+.096*fres+.072*mLip)*(.49+.51*mCloud)*mRock;
        // Once the branch is spent its dark, glassy recess frames the
        // warm core. The central stone stops competing with the open side.
        outgoingLight*=1.-.68*mHeart*uCircuit.y;
        outgoingLight*=1.-(.43+.405*clamp(uFlash,0.,1.))*mTooth;
        outgoingLight+=vec3(.21,.071,.009)*mTooth*(.04+.81*mLip+.23*mCloud);
        outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.13,1.08,.292)
           +vec3(.39,.116,.005)*(.28+mSeed),mGold);
      }
      #endif
      #include <opaque_fragment>`);
  };
  return flow;
}
