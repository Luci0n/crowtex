"use strict";

function matMultiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2),
    nf = 1 / (near - far);
  return new Float32Array([
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + near) * nf,
    -1,
    0,
    0,
    2 * far * near * nf,
    0,
  ]);
}
function orthographic(left, right, bottom, top, near, far) {
  return new Float32Array([
    2 / (right - left),
    0,
    0,
    0,
    0,
    2 / (top - bottom),
    0,
    0,
    0,
    0,
    -2 / (far - near),
    0,
    -(right + left) / (right - left),
    -(top + bottom) / (top - bottom),
    -(far + near) / (far - near),
    1,
  ]);
}
function lookAt(eye, target = [0, 0, 0], orbitYaw) {
  const z = unit(eye.map((v, i) => v - target[i])),
    // At a pole the horizontal eye offset can round to zero after panning.
    // Orbit cameras know the azimuth even when the eye position loses it.
    polarYaw = orbitYaw ?? Math.atan2(z[0], z[2]),
    up =
      Math.abs(z[1]) > 0.999999
        ? [-Math.sin(polarYaw) * Math.sign(z[1]), 0, -Math.cos(polarYaw) * Math.sign(z[1])]
        : [0, 1, 0],
    x = unit(cross(up, z)),
    y = cross(z, x);
  return new Float32Array([
    x[0],
    y[0],
    z[0],
    0,
    x[1],
    y[1],
    z[1],
    0,
    x[2],
    y[2],
    z[2],
    0,
    -dot(x, eye),
    -dot(y, eye),
    -dot(z, eye),
    1,
  ]);
}
const meshVS = `
attribute vec3 aPos;attribute vec3 aNormal;attribute vec3 aTangent;attribute vec2 aUV;attribute vec2 aVisibility;attribute vec3 aLampVisibility;
uniform mat4 uMVP;varying vec3 vPos;varying vec3 vN;varying vec3 vT;varying vec2 vUV;varying vec2 vVisibility;varying vec3 vLampVisibility;
void main(){vPos=aPos;vN=aNormal;vT=aTangent;vUV=aUV;vVisibility=aVisibility;vLampVisibility=aLampVisibility;gl_Position=uMVP*vec4(aPos,1.0);}
`;
const meshFS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uColor;uniform sampler2D uEmissionRGB;uniform float uPaletteEmission;uniform sampler2D uNormal;uniform sampler2D uRough;uniform sampler2D uAux;uniform vec4 uMapMask;uniform vec4 uAuxMask;uniform vec2 uGlassTexel;
uniform sampler2D uHeight;uniform vec2 uParallax;uniform vec3 uOrthoDirection;uniform float uParallaxClamp;
uniform sampler2D uSunDepth;
uniform mat4 uSunMatrix;
uniform vec3 uSunDir,uSunEnergy;
uniform vec2 uSunFilter;
uniform float uBloomBoost;uniform float uSkyPower;uniform float uHasAtlas;uniform sampler2D uEnvironment;uniform float uHasEnvironment;uniform vec4 uEnvironmentRotation;
uniform vec3 uEye;uniform vec3 uLight;uniform vec3 uLightColor;uniform float uPower;uniform float uAmbient;uniform float uFill;uniform float uPoint;uniform float uDistance;uniform float uNormalInfluence;uniform vec3 uLampShadow;uniform float uSpecularStrength;uniform float uSpecularMap;uniform float uShadowStrength;uniform float uAOStrength;uniform float uAOContrast;uniform vec3 uLampPos[3];uniform vec3 uLampColor[3];uniform float uLampPower[3];uniform float uFogDensity;uniform vec3 uFogColor;uniform float uEmissive;uniform float uSceneRange;uniform float uGlass;uniform float uGlazing;uniform float uStudio;uniform float uRepeat;uniform float uClampUV;uniform float uFlipY;uniform int uMode;uniform int uWire;
varying vec3 vPos;varying vec3 vN;varying vec3 vT;varying vec2 vUV;varying vec2 vVisibility;varying vec3 vLampVisibility;
vec3 studioLight(vec3 reflected,float roughness){
 float spread=.021+.30*roughness,front=smoothstep(.12,.64,reflected.z);
 float key=(1.0-smoothstep(.14,.14+spread,abs(reflected.x+.29-reflected.y*.34)))*(1.0-smoothstep(.38,.38+spread,abs(reflected.y-.22)));
 float strip=(1.0-smoothstep(.075,.075+spread,abs(reflected.x-.43+reflected.y*.23)))*(1.0-smoothstep(.38,.38+spread,abs(reflected.y+.15)));
 // Side softboxes carry the highlight through oblique views.
 float side=abs(reflected.x),h=reflected.y;
 float bank=smoothstep(.58-spread,.70,side)*(1.0-smoothstep(.28,.34+spread,abs(h-.10)));
 float rib=1.0-smoothstep(.015,.02+spread*.48,abs(reflected.z-.45+h*.16));
 float floorBounce=1.0-smoothstep(-.48,-.06,h);
 vec3 room=mix(vec3(.045,.05,.063),vec3(.23,.265,.31),smoothstep(-.08,.68,h))+vec3(.095,.078,.062)*floorBounce;
 vec3 panels=front*(vec3(1.32,1.26,1.17)*key+vec3(.72,.84,.98)*strip)+vec3(.76,.84,.93)*bank*(1.0-rib*.85);
 return room+panels*(1.0-roughness*.85);
}
vec3 skyRegion(float level){
 ${skyAtlasRects.map(([x,y,h],i) => "if(level<"+i+".5)return vec3("+x+".0,"+y+".0,"+h+".0);").join("\n ")}
 return vec3(0.0);
}
vec3 readSky(vec2 uv,float level){
 vec3 region=skyRegion(level);
 float w=region.z*2.0;
 float x=uv.x*w-.5;
 float y=region.y+clamp(uv.y*region.z,.5,region.z-.5);
 vec2 pixel=vec2(region.x+clamp(x+.5,.5,w-.5),768.0-y);
 vec3 code=texture2D(uEnvironment,pixel/vec2(1024.,768.)).rgb;
 if(x<0.0||x>w-1.0){
   pixel.x=region.x+(x<0.0?w-.5:.5);
   code=mix(code,texture2D(uEnvironment,pixel/vec2(1024.,768.)).rgb,max(-x,x-w+1.0));
 }
 return max(vec3(0.0),exp2(code*24.0-8.0)-1.0/256.0);
}
vec3 skyDirection(vec3 ray){
 vec2 xz=vec2(ray.x*uEnvironmentRotation.x-ray.z*uEnvironmentRotation.y,ray.x*uEnvironmentRotation.y+ray.z*uEnvironmentRotation.x);
 return vec3(xz.x,ray.y*uEnvironmentRotation.z-xz.y*uEnvironmentRotation.w,ray.y*uEnvironmentRotation.w+xz.y*uEnvironmentRotation.z);
}
vec2 skyUV(vec3 ray){
 vec3 d=skyDirection(ray);
 return vec2(atan(d.x,d.z)/6.2831853+.5,acos(clamp(d.y,-1.0,1.0))/3.14159265);
}
float skyShadow(){
 if(uSunFilter.x<=0.0)return 0.0;
 vec3 coord=(uSunMatrix*vec4(vPos,1.0)).xyz*.5+.5;
 float cosine=clamp(abs(dot(normalize(vN),uSunDir)),.08,1.);
 float slope=sqrt(1.-cosine*cosine)/cosine;
 float z=coord.z-uSunFilter.y-uSunFilter.x*slope*2.15;
 float blocked=0.0;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 rg=texture2D(uSunDepth,coord.xy+vec2(float(i),float(j))*uSunFilter.x).rg;
   blocked+=step(dot(rg,vec2(1.,1./255.)),z);
 }
 return blocked/9.;
}
vec3 skyDiffuse(vec3 normal,float blocked){
 if(uSkyPower<=0.0)return vec3(0.0);
 vec3 total=readSky(skyUV(normal),7.0);
 vec3 direct=uSunEnergy*max(0.,dot(normal,uSunDir));
 return (total-min(total*.9,direct)*blocked)*uSkyPower;
}
vec3 environmentLight(vec3 ray,float roughness){
 if(uHasEnvironment<.5)return studioLight(skyDirection(ray),roughness);
 vec2 uv=skyUV(ray);
 if(uHasAtlas>.5){
   float lod=clamp(roughness,0.0,1.0)*6.0;
   return mix(readSky(uv,floor(lod)),readSky(uv,ceil(lod)),fract(lod));
 }
 uv.y=1.0-uv.y;
 vec3 sky=texture2D(uEnvironment,uv,roughness*6.0).rgb;
 return mix(sky*sky*(1.55+1.65*smoothstep(vec3(.62),vec3(1.0),sky)),vec3(.23),roughness*.85);
}
vec2 reliefUV(vec2 uv){
 if(uParallax.x<=0.0)return uv;
 vec3 N=normalize(vN),T=normalize(vT-N*dot(vT,N)),B=cross(N,T);
 vec3 V=length(uOrthoDirection)>.5?uOrthoDirection:normalize(uEye-vPos);
 float facing=abs(dot(V,N));
 vec2 ray=clamp(vec2(dot(V,T),dot(V,B))*uParallax/max(.18,facing),vec2(-.18),vec2(.18));
 ray*=smoothstep(.045,.19,facing);
 float steps=mix(24.0,10.0,facing),stepSize=1.0/steps;
 vec2 base=vUV*uRepeat,at=base+.5*ray,delta=ray*stepSize;
 float layer=0.0,previous=-1.0;
 for(int i=0;i<=24;i++){
  vec2 sampleUV=uParallaxClamp>.5?clamp(at,0.0,1.0):fract(at);
  float hit=layer+texture2D(uHeight,sampleUV).r-1.0;
  if(hit>=0.0||layer>=1.0){
   vec2 resolved=at+delta*clamp(hit/max(.0001,hit-previous),0.0,1.0);
   return uParallaxClamp>.5?clamp(resolved,0.0,1.0):fract(resolved);
  }
  previous=hit;at-=delta;layer+=stepSize;
 }
 return uv;
}
void main(){
 if(uMode==7){
   vec2 uv=uClampUV>.5?clamp(vUV,0.,1.):fract(vUV*uRepeat);
   if(uAuxMask.w>.5 && texture2D(uAux,uv).a<.5)discard;
   float depth=gl_FragCoord.z*255.;
   gl_FragColor=vec4(floor(depth)/255.,fract(depth),0.,1.);
   return;
 }
 if(uWire==1){gl_FragColor=vec4(vec3(.72,.79,.81)/uSceneRange,1.0);return;}vec2 uv=uClampUV>0.5?clamp(vUV,vec2(0.0),vec2(1.0)):fract(vUV*uRepeat);uv=reliefUV(uv);vec4 albedo=mix(vec4(.64,.64,.64,1.0),texture2D(uColor,uv),uMapMask.x);vec4 aux=texture2D(uAux,uv);if(uMode==6){if(uClampUV>.5&&aux.a<.02)discard;gl_FragColor=vec4(aux.rgb,uClampUV>.5?aux.a:1.0);return;}albedo.a=mix(1.0,aux.a,uAuxMask.w);
 vec4 roughTex=texture2D(uRough,uv);
 if(uMode==0&&uGlassTexel.x>0.0&&uAuxMask.w>.5&&roughTex.a>.55){
  vec3 face=normalize(vN),tangent=normalize(vT-face*dot(vT,face)),bitangent=cross(face,tangent),view=length(uOrthoDirection)>.5?uOrthoDirection:normalize(uEye-vPos);
  vec2 shift=-.0046*vec2(dot(view,tangent),dot(view,bitangent))/max(.30,abs(dot(view,face)));
  vec2 inner=clamp(uv+shift,vec2(0.0),vec2(1.0));
  float wall=smoothstep(.10,.72,roughTex.a-texture2D(uRough,inner).a);
  if(wall>.015){
   vec2 edge=(uv+inner)*.5;
   vec2 normalUV=vec2(texture2D(uRough,edge+vec2(uGlassTexel.x,0.0)).a-texture2D(uRough,edge-vec2(uGlassTexel.x,0.0)).a,
    texture2D(uRough,edge+vec2(0.0,uGlassTexel.y)).a-texture2D(uRough,edge-vec2(0.0,uGlassTexel.y)).a);
   normalUV=length(normalUV)>.002?normalize(normalUV):normalize(-shift);
   vec3 wallN=normalize(tangent*normalUV.x+bitangent*normalUV.y+face*.22*sign(dot(view,face)));
   float f=.04+.96*pow(1.0-abs(dot(view,wallN)),5.0);
   vec3 delta=uLight*uDistance-vPos,L=normalize(mix(uLight,delta,uPoint));
   float attenuation=mix(1.0,1.0/(1.0+.19*dot(delta,delta)),uPoint);
   float key=pow(max(dot(wallN,normalize(L+view)),0.0),24.0)*.48*uPower*attenuation*mix(1.0,vVisibility.x,uShadowStrength);
   vec3 reflected=clamp(environmentLight(reflect(-view,wallN),.18)*uStudio*f*mix(1.0,vVisibility.y*mix(1.0,aux.r,uSpecularMap),uSpecularStrength)+key,0.0,.85);
   vec3 tint=mix(vec3(.48),texture2D(uColor,inner).rgb,uMapMask.x);
   float fog=1.0-exp(-uFogDensity*max(0.0,length(uEye-vPos)-.8));
   vec3 wallRGB=mix(tint*(vec3(.48,.56,.53)+skyDiffuse(wallN,skyShadow())*.35)+reflected,uFogColor,fog);
   gl_FragColor=vec4(wallRGB/uSceneRange,clamp(albedo.a+wall*(.28+dot(reflected,vec3(.2126,.7152,.0722))*.60),0.0,1.0));return;
  }
 }
 if(albedo.a<0.02&&uMode!=5)discard;
 vec3 ntex=mix(vec3(.5,.5,1.0),texture2D(uNormal,uv).xyz,uMapMask.y);float rough=mix(.65,roughTex.r,uMapMask.z);if(uMode==5)rough=.65;
 if(uMode==1){gl_FragColor=vec4(albedo.rgb/uSceneRange,albedo.a);return;}
 vec3 N=normalize(vN),T=normalize(vT-N*dot(vT,N)),B=normalize(cross(N,T));vec3 local=ntex*2.0-1.0;local.y*=uFlipY;
 local.xy*=uMode==5?0.0:uNormalInfluence;N=normalize(T*local.x+B*local.y+N*local.z);
 vec3 delta=uLight*uDistance-vPos;float atten=mix(1.0,1.0/(1.0+.19*dot(delta,delta)),uPoint);vec3 L=normalize(mix(uLight,delta,uPoint)),V=length(uOrthoDirection)>.5?uOrthoDirection:normalize(uEye-vPos),H=normalize(L+V);
 float vis=mix(1.0,vVisibility.x,uShadowStrength),occ=mix(1.0,pow(max(0.,vVisibility.y),uAOContrast),uAOStrength);float diffuse=max(dot(N,L),0.0)*uPower*atten*vis,fill=max(dot(N,normalize(vec3(-L.x,.35,-L.z))),0.0)*uFill,spec=pow(max(dot(N,H),0.0),mix(92.0,5.0,rough))*(1.0-rough)*.44*uPower*atten*vis;
 float ao=uMode==5?1.0:mix(1.0,pow(aux.r,uAOContrast),uAuxMask.x);float metal=uMode==5?0.0:aux.g*uAuxMask.y;vec3 base=uMode==5?vec3(.64):albedo.rgb;
 float fresnel=pow(1.0-clamp(dot(N,V),0.0,1.0),5.0),pane=uMode==5?0.0:step(1.5,uGlass);
 vec3 lampDiffuse=vec3(0.0),lampSpec=vec3(0.0);
 for(int i=0;i<3;i++){vec3 d=uLampPos[i]-vPos;float d2=dot(d,d),falloff=uLampPower[i]/(1.0+.85*d2),lv=mix(1.0,vLampVisibility[i],uLampShadow[i]);vec3 LL=normalize(d),HH=normalize(LL+V);lampDiffuse+=uLampColor[i]*max(dot(N,LL),0.0)*falloff*lv;lampSpec+=uLampColor[i]*pow(max(dot(N,HH),0.0),mix(92.0,5.0,rough))*(1.0-rough)*falloff*lv*.15;}
 float sunBlock=skyShadow();
 vec3 lin=pow(max(base,vec3(.001)),vec3(2.2));vec3 lit=lin*((vec3(uAmbient)+skyDiffuse(N,sunBlock))*occ+uLightColor*diffuse*.9+vec3(fill*.6,fill*.8,fill)*occ+lampDiffuse)*ao*(1.0-metal*.72)*mix(1.0,.53+.47*albedo.a,pane)+(uLightColor*spec*.37+lampSpec)*mix(vec3(.35),lin*3.0,metal);
 // Light behind a pane does not replace the front surface reflection.
 vec3 reflectedGlass=vec3(0.0);
 if(uMode!=5&&uStudio>0.0){
  float access=clamp(vVisibility.y*mix(1.0,aux.r,uSpecularMap),0.0,1.0);
  float specVis=mix(1.0,pow(access,1.0+(1.0-rough)*(1.0+fresnel)),uSpecularStrength);
  vec3 ray=reflect(-V,N);
  float sunLobe=smoothstep(1.-max(.002,rough*rough*.65),1.,dot(ray,uSunDir));
  vec3 studio=environmentLight(ray,rough)*uStudio*specVis*(1.-sunBlock*sunLobe*.92);
  float glazing=uGlazing*roughTex.g;
  vec3 reflectance=mix(mix(vec3(.04+.36*glazing),lin,metal),vec3(1.0),fresnel);
  lit*=1.0-clamp(glazing*uStudio*(.32+.36*fresnel)*(1.0-rough),0.0,.85);
  vec3 reflected=reflectance*studio*mix((1.0-rough)*(1.0-rough)*mix(.54,1.95,min(1.0,uGlass+sqrt(glazing)))*(1.0+glazing*rough),1.0,metal);
  // Smooth dielectrics have a narrow, bright environment lobe.
  // Preserve the existing metal and architectural glass responses.
  float gloss=(1.0-smoothstep(.065,.21,rough))*(1.0-metal)*(1.0-min(1.0,uGlass+glazing));
  vec3 coat=studio*mix(.125,.94,fresnel)*(1.0-rough);
  reflected=mix(reflected,coat,gloss);
  lit*=1.0-gloss*(.075+.70*fresnel)*min(1.0,uStudio);
  lit+=reflected;
  reflectedGlass=reflected*smoothstep(0.0,.12,glazing);
 }
 vec3 rgb=pow(clamp(lit,0.0,uHasAtlas>.5?pow(uSceneRange,2.2):1.0),vec3(1.0/2.2));if(uMode!=5){float emission=max(uEmissive,aux.b*uAuxMask.z);vec3 tint=uPaletteEmission>.5 ? texture2D(uEmissionRGB,uv).rgb : albedo.rgb;
 vec3 backlit=pow(min(vec3(uHasAtlas>.5?pow(uSceneRange,2.2):1.0),pow(tint,vec3(2.2))+reflectedGlass),vec3(1.0/2.2));
 rgb=mix(rgb,backlit,min(1.0,emission))+tint*(max(0.0,emission-1.0)+emission*.82*uBloomBoost);}
 float fog=1.0-exp(-uFogDensity*max(0.0,length(uEye-vPos)-.8));rgb=mix(rgb,uFogColor,fog);
 float opacity=albedo.a+(1.0-albedo.a)*fresnel*pane*smoothstep(.05,.28,albedo.a)*min(1.0,uStudio);
 gl_FragColor=vec4(rgb/uSceneRange,uMode==5?1.0:opacity);
}
`;
// A separate drawing buffer lets a texture bake run while 3D is visible
// without resizing it or replacing the live post-processing buffers.
let bakeRenderer;
// Only inspect the live preview context once. A masked renderer is inconclusive.
function softwareRenderer(gl) {
  try {
    const info=gl.getExtension("WEBGL_debug_renderer_info");
    const name=gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    return /\b(swiftshader|llvmpipe|softpipe|swrast|software rasterizer|microsoft basic render driver|microsoft warp)\b/i.test(name);
  } catch {
    return false;
  }
}
let graphicsTipShown=false;
function updateGraphicsAdvice(reason) {
  const advice=$("graphicsAdvice");
  advice.hidden=!reason;
  if (!reason) return;
  const software=reason==="software";
  $("graphicsStatus").textContent=software ? "Software rendering detected" : "WebGL preview unavailable";
  if (graphicsTipShown || $("previews").dataset.view!=="three") return;
  graphicsTipShown=true;
  try {
    if(sessionStorage.getItem("crowtex.graphicsTip")) return;
    sessionStorage.setItem("crowtex.graphicsTip","shown");
  } catch { /* Restrictive storage settings still allow one tip per page. */ }
  notify(software
    ? "3D is using software rendering. Check hardware acceleration in your browser for faster previews."
    : "3D is using the fallback renderer. See 3D Settings for performance tips.", 8500);
}
function initRenderer(bake=false) {
  if (bake && bakeRenderer!==undefined) return bakeRenderer;
  if (!bake && renderer) return renderer;
  if (meshUnsupported) return null;
  const canvas = bake ? document.createElement("canvas") : $("meshCanvas");
  let gl = null;
  try {
    gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error("WebGL unavailable");
    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    }
    const prog = gl.createProgram(),
      vs = shader(gl.VERTEX_SHADER, meshVS),
      fs = shader(gl.FRAGMENT_SHADER, meshFS);
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    const attrs = {},
      uniforms = {};
    for (const key of ["aPos", "aNormal", "aTangent", "aUV", "aVisibility", "aLampVisibility"])
      attrs[key] = gl.getAttribLocation(prog, key);
    for (const key of [
      "uMVP",
      "uColor",
      "uEmissionRGB",
      "uPaletteEmission",
      "uNormal",
      "uRough",
      "uAux",
      "uMapMask",
      "uAuxMask",
      "uEye",
      "uLight",
      "uLightColor",
      "uPower",
      "uAmbient",
      "uFill",
      "uPoint",
      "uDistance",
      "uNormalInfluence",
      "uHeight",
      "uParallax",
      "uOrthoDirection",
      "uParallaxClamp",
      "uShadowStrength",
      "uLampShadow",
      "uSpecularStrength",
      "uSpecularMap",
      "uAOStrength", "uAOContrast",
      "uLampPos[0]",
      "uLampColor[0]",
      "uLampPower[0]",
      "uFogDensity",
      "uFogColor",
      "uEmissive",
      "uSceneRange",
      "uGlass",
      "uGlazing",
      "uGlassTexel",
      "uStudio",
      "uEnvironment",
      "uBloomBoost",
      "uSkyPower",
      "uSunMatrix", "uSunDepth", "uSunDir", "uSunEnergy", "uSunFilter",
      "uHasAtlas",
      "uHasEnvironment",
      "uEnvironmentRotation",
      "uRepeat",
      "uClampUV",
      "uFlipY",
      "uMode",
      "uWire",
    ])
      uniforms[key] = gl.getUniformLocation(prog, key);
    const instance = {
      gl,
      prog,
      attrs,
      uniforms,
      textureSets: {},
      vbo: gl.createBuffer(),
      ibo: gl.createBuffer(),
      linebo: gl.createBuffer(),
      visbo: gl.createBuffer(),
    };
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(prog);
    for (let i = 0; i < 4; i++) gl.uniform1i(uniforms[["uColor", "uNormal", "uRough", "uAux"][i]], i);
    gl.uniform1i(uniforms.uEnvironment, 4);
    if(bake){
      canvas.addEventListener("webglcontextlost",()=>{bakeRenderer=undefined});
      return bakeRenderer=instance;
    }
    $("meshFallback").hidden = true;
    updateGraphicsAdvice(softwareRenderer(gl) ? "software" : null);
    return renderer=instance;
  } catch (err) {
    if(bake)return bakeRenderer=null;
    console.warn("3D preview unavailable", err);
    meshUnsupported = true;
    $("meshFallback").hidden = false;
    updateGraphicsAdvice("fallback");
    return null;
  }
}
function refreshMeshTextures() {
  if ($("previews").dataset.view === "three") {
    initRenderer();
    getPreviewMaterial();
  }
}
const materialTextureSizes=new WeakMap();
function uploadMaterialTexture(gl, texture, unit, pixels, w, h, linear = false, mipmaps = false) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  // Let the browser flip on upload instead of allocating another 16 MiB per 2K map.
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  try {
    const bytes=new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength);
    const previous=materialTextureSizes.get(texture);
    if(previous && previous.w===w && previous.h===h){
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    }else{
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      if(texture)materialTextureSizes.set(texture,{w,h});
    }
  } finally {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  const canMipmap = mipmaps && (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    canMipmap ? gl.LINEAR_MIPMAP_LINEAR : linear ? gl.LINEAR : gl.NEAREST,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (canMipmap) gl.generateMipmap(gl.TEXTURE_2D);
}
// Upload large maps one at a time without touching the visible texture set.
// Key by the exact normal buffer so a newer edit cannot consume stale uploads.
const stagedTextures=new WeakMap();
function materialFields(material) {
  const aux = material.aux || new Uint8Array(material.w * material.h * 4);
  if (!material.aux)
    for (let j = 0; j < aux.length; j += 4) {
      aux[j] = 255;
      aux[j + 3] = material.albedo[j + 3];
    }
  const cutout = material.maps?.source.glassCutout,
    roughness = cutout ? new Uint8Array(material.roughness) : material.roughness;
  if (cutout) for (let i = 0; i < cutout.length; i++) roughness[i * 4 + 3] = Math.round(cutout[i]);
  return [material.albedo, material.normal, roughness, aux];
}
function uploadField(gl,texture,i,field,material) {
    uploadMaterialTexture(
      gl,
      texture,
      i,
      field,
      material.w,
      material.h,
      !!(material.glassProfile
        ? i < 3 || material.glassProfile === "broken"
        : material.maps?.source.contactShadow && (i === 1 || i === 2)),
      !!material.glassProfile && i < 3,
    );
}

async function stageNativeTextures(frame,signal) {
  const r=renderer;
  if (!r || !frame.maps.preparedMesh || shadingMaps.has(meshState.mode) ||
      document.hidden || $("previews").dataset.view!=="three") return;
  const gl=r.gl, textures=[];
  const maps=frame.maps, source=frame.fields;
  const material={...maps,albedo:frame.pixels,roughness:previewRoughness({...maps,source}),
    glassProfile:source.glassProfile,maps:{source}};
  const fields=materialFields(material);
  try {
    for(let i=0;i<4;i++) {
      await new Promise(resolve=>setTimeout(resolve,0));
      if (signal.aborted || r!==renderer || gl.isContextLost()) return;
      const texture=gl.createTexture();
      if (!texture) return;
      textures.push(texture);
      uploadField(gl,texture,i,fields[i],material);
    }
    stagedTextures.set(maps.normal,{gl,textures});
  } finally {
    if (!stagedTextures.has(maps.normal)) for(const t of textures) gl.deleteTexture(t);
  }
}

function gpuTextures(r, material, slot) {
  const gl = r.gl,
    set = (r.textureSets[slot] ??= {});
  if (set.material === material) return set.textures;
  const staged=stagedTextures.get(material.normal);
  if (staged?.gl===gl && slot==="main" && !material.wallSubstrate) {
    stagedTextures.delete(material.normal);
    for(const old of set.textures || []) gl.deleteTexture(old);
    set.textures=staged.textures;
  } else {
    const textures = (set.textures ??= Array.from({ length: 4 }, () => gl.createTexture()));
    materialFields(material).forEach((field,i)=>uploadField(gl,textures[i],i,field,material));
  }
  if (material.emissionRGB && set.tintSource !== material.emissionRGB) {
    const rgb = material.emissionRGB, rgba = new Uint8Array(material.w*material.h*4);
    for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
      rgba[j]=rgb[i]; rgba[j+1]=rgb[i+1]; rgba[j+2]=rgb[i+2]; rgba[j+3]=255;
    }
    uploadMaterialTexture(gl, set.tint ??= gl.createTexture(), 7, rgba, material.w, material.h, !!material.glassProfile);
    set.tintSource=rgb;
  } else if (!material.emissionRGB && set.tint) {
    gl.deleteTexture(set.tint);
    set.tint=set.tintSource=null;
  }
  set.material = material;
  return set.textures;
}
function bindSkyboxTexture(r, light) {
  const gl = r.gl,
    u = r.uniforms,
    texture = (r.environmentTexture ??= gl.createTexture());
  if (r.environmentKey !== light.environment) {
    if (light.atlas) uploadMaterialTexture(gl, texture, 4, light.atlas, 1024, 768, true);
    else {
      uploadMaterialTexture(gl, texture, 4, light.environment || skyboxPixels("studio"), ...skyDimensions(light.environment), true, true);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    }
    r.environmentKey = light.environment;
  } else {
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }
  gl.uniform1f(u.uSkyPower, light.skyPower);
  gl.uniform1f(u.uHasAtlas, +!!light.atlas);
  gl.uniform1f(u.uHasEnvironment, +!!light.environment);
  gl.uniform4fv(u.uEnvironmentRotation, light.environmentRotation);
}
function bindDiagnosticTexture(r, material, slot, mode) {
  const gl = r.gl,
    set = (r.textureSets[slot] ??= {}),
    texture = (set.diagnostic ??= gl.createTexture());
  const cut = isCardMesh(meshState.type) && mode !== "opacity";
  if (set.diagnosticMaterial !== material || set.diagnosticMode !== mode || set.cut !== cut) {
    // Keep packed channel values intact in the export. Only the viewer copy
    // uses the card silhouette so both crossed planes remain visible.
    const src = diagnosticPixels(material, mode),
      pixels = cut ? new Uint8Array(src) : src;
    if (cut) for (let q = 3; q < pixels.length; q += 4) pixels[q] = (material.aux || material.albedo)[q];
    set.cut = cut;
    uploadMaterialTexture(gl, texture, 3, pixels, material.w, material.h);
    set.diagnosticMaterial = material;
    set.diagnosticMode = mode;
  }
  for (let i = 0; i < 4; i++) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }
}
function uploadMesh(r, mesh) {
  if (r.mesh === mesh) return;
  const gl = r.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, r.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  const i = mesh.indices,
    lines = new Uint16Array(i.length * 2);
  for (let t = 0, k = 0; t < i.length; t += 3) {
    lines[k++] = i[t];
    lines[k++] = i[t + 1];
    lines[k++] = i[t + 1];
    lines[k++] = i[t + 2];
    lines[k++] = i[t + 2];
    lines[k++] = i[t];
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.linebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, lines, gl.STATIC_DRAW);
  r.mesh = mesh;
}
const postVS = `attribute vec2 aPosition;varying vec2 vUV;void main(){vUV=aPosition*.5+.5;gl_Position=vec4(aPosition,0.0,1.0);}`;
// Extract the bright pass first, then blur a continuous low-resolution image.
// The old sparse offset sampling could reproduce recognizable textures as halos.
const bloomExtractFS = `precision mediump float;uniform sampler2D uInput;uniform vec2 uSourceSize;uniform float uThreshold;uniform float uKnee;varying vec2 vUV;
vec3 highlight(vec2 uv){vec4 s=texture2D(uInput,clamp(uv,vec2(0.0),vec2(1.0)));float v=max(max(s.r,s.g),s.b)*2.0,k=max(uKnee,.001);float gate=smoothstep(uThreshold-k,uThreshold+k,v);return s.rgb*s.a*gate*gate;}
void main(){vec2 d=vec2(1.25)/uSourceSize;vec3 b=(highlight(vUV+d)+highlight(vUV-d)+highlight(vUV+vec2(d.x,-d.y))+highlight(vUV+vec2(-d.x,d.y)))*.25;gl_FragColor=vec4(b,1.0);}`;
const bloomBlurFS = `precision mediump float;uniform sampler2D uInput;uniform vec2 uStep;varying vec2 vUV;
void main(){vec3 s=texture2D(uInput,vUV).rgb*.227027;s+=(texture2D(uInput,vUV+uStep).rgb+texture2D(uInput,vUV-uStep).rgb)*.1945946;s+=(texture2D(uInput,vUV+uStep*2.0).rgb+texture2D(uInput,vUV-uStep*2.0).rgb)*.1216216;s+=(texture2D(uInput,vUV+uStep*3.0).rgb+texture2D(uInput,vUV-uStep*3.0).rgb)*.054054;s+=(texture2D(uInput,vUV+uStep*4.0).rgb+texture2D(uInput,vUV-uStep*4.0).rgb)*.016216;gl_FragColor=vec4(s,1.0);}`;
const postFS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uScene;uniform sampler2D uBloom;uniform vec2 uSize;uniform vec4 uFx;uniform vec4 uMore;uniform vec3 uGrade;uniform vec4 uTone;uniform vec3 uShadows;uniform vec3 uMidtones;uniform vec3 uHighlights;uniform vec2 uBalance;uniform vec4 uGrain;uniform vec4 uLens;uniform float uScanWidth;uniform vec4 uBackdrop;uniform float uTransparent;varying vec2 vUV;
float luminance(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec4 readAt(vec2 uv){return texture2D(uScene,clamp(uv,vec2(0.0),vec2(1.0)));}
vec3 background(vec2 uv){if(uBackdrop.a>.5)return uBackdrop.rgb;float d=length((uv-vec2(.5,.58))/vec2(.71,.82));return d<.53?mix(vec3(.157,.161,.161),vec3(.078,.082,.082),clamp(d/.53,0.0,1.0)):mix(vec3(.078,.082,.082),vec3(.035),clamp((d-.53)/.32,0.0,1.0));}
vec3 sampleFrame(vec2 uv){vec4 s=readAt(uv);s.rgb*=uTone.w;return uTransparent>.5?s.rgb:mix(background(uv),s.rgb,s.a);}
float grainPermute(float x){return mod((x*13.0+19.0)*x,509.0);}
float rnd(vec2 x,float seed){
 float a=mod(x.x+grainPermute(mod(seed,509.0)),509.0);
 float b=grainPermute(mod(x.y*11.0+seed*17.0+a*3.0,509.0));
 return grainPermute(mod(a+b*13.0+grainPermute(mod(seed*3.0+x.y*7.0,509.0)),509.0))/508.0;
}
float noise2(vec2 uv,float seed){vec2 i=floor(uv),f=fract(uv);f=f*f*(3.0-2.0*f);return mix(mix(rnd(i,seed),rnd(i+vec2(1,0),seed),f.x),mix(rnd(i+vec2(0,1),seed),rnd(i+vec2(1,1),seed),f.x),f.y);}
float grain(vec2 uv,float seed){return ((noise2(uv,seed)-.5)*.7+(noise2(uv*1.9,seed+17.0)-.5)*.3);}
vec3 filmic(vec3 x){return ((x*(.15*x+.10*.50)+.20*.02)/(x*(.15*x+.50)+.20*.30))-.02/.30;}
vec3 grade(vec3 c){
 if(uTone.x>.5){vec3 x=pow(max(c,vec3(0.0)),vec3(2.2))*exp2(uGrade.x*2.0);if(uTone.x<1.5)x=filmic(x)/filmic(vec3(11.2));else if(uTone.x<2.5)x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);else x=x/(1.0+x);c=pow(clamp(x,0.0,1.0),vec3(1.0/2.2));}else c=c*exp2(uGrade.x*2.0/2.2);
 c=pow(max(c,vec3(0.0)),vec3(1.0/max(.5,uTone.y)));c=(c-.5)*uGrade.z+.5+uTone.z;float l=luminance(c);c=mix(vec3(l),c,uGrade.y);
 if(uBalance.x>0.0){l=clamp(luminance(c),0.0,1.0);float lo=1.0-smoothstep(.15,.56,l),hi=smoothstep(.45,.88,l),mid=max(0.0,1.0-lo-hi);vec3 t=(uShadows*lo+uMidtones*mid+uHighlights*hi)*uBalance.x*.33;if(uBalance.y>.5)t-=vec3(luminance(t));c+=t;}
 return clamp(c,0.0,1.0);
}
void main(){
 vec2 topUV=vec2(vUV.x,1.0-vUV.y),pixel=topUV*uSize;
 vec2 uv=vUV;float px=max(1.0,uMore.w);
 if(px>1.0){vec2 center=(floor(pixel/px)+.5)*px/uSize;uv=vec2(center.x,1.0-center.y);}
 float lensRadius=length((vUV-.5)*2.0);
 float aberration=uLens.x>0.0?smoothstep(uLens.x,1.0,lensRadius):1.0;
 vec2 d=(vUV-.5)*uFx.y*.018*aberration;
 vec3 base=sampleFrame(uv),col=base;
 float alpha=uTransparent>.5?readAt(uv).a:1.0;
 if(uFx.y>0.0&&aberration>0.0){
  vec3 red=sampleFrame(uv+d),blue=sampleFrame(uv-d);
  if(uTransparent>.5){
   red=mix(base,red,clamp(readAt(uv+d).a/max(.001,alpha),0.0,1.0));
   blue=mix(base,blue,clamp(readAt(uv-d).a/max(.001,alpha),0.0,1.0));
  }
  col=vec3(red.r,base.g,blue.b);
 }
 // Bloom is an additive optical halo in the camera image, never a translated
 // copy of geometry. Screen compositing rolls off the brightest highlights.
 if(uFx.x>0.0){
  vec3 b=texture2D(uBloom,vUV).rgb*uFx.x*1.5;
  col=col+b*(1.0-clamp(col,0.0,1.0)*.65);
  if(uTone.x<.5)col/=max(1.0,max(max(col.r,col.g),col.b));
 }
 col=grade(col);
 float edge=smoothstep(uLens.y,uLens.y+uLens.z,lensRadius);
 if(uFx.z>0.0){
  float l=luminance(col),mid=sqrt(max(0.0,4.0*l*(1.0-l)));
  float response=.25+.75*mix(mid,uGrain.w<0.0?1.0-l:l,abs(uGrain.w));
  vec2 q=pixel/max(1.0,uGrain.x);
  float g=grain(q,uGrain.z);
  vec3 colored=vec3(g);
  if(uGrain.y>0.0)colored=vec3(grain(q,uGrain.z+3.0),grain(q,uGrain.z+15.0),grain(q,uGrain.z+27.0));
  col+=mix(vec3(g),colored,uGrain.y)*response*uFx.z*.18;
 }
 float pitch=max(2.0,uLens.w),phase=mod(floor(pixel.y),pitch);
 float scan=clamp(phase+1.0-pitch*(1.0-uScanWidth),0.0,1.0);
 col*= (1.0-edge*uFx.w*.83)*(1.0-scan*uMore.x*.6);
 gl_FragColor=vec4(clamp(col,0.0,1.0),uTransparent>.5?alpha:1.0);
}`;
function postTarget(r, w, h) {
  const gl = r.gl;
  if (!r.post) {
    const compile = (t, src) => {
        const sh = gl.createShader(t);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
        return sh;
      },
      vs = compile(gl.VERTEX_SHADER, postVS);
    function program(source, keys) {
      const fs = compile(gl.FRAGMENT_SHADER, source),
        prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
      return {
        prog,
        uniforms: Object.fromEntries(keys.map((k) => [k, gl.getUniformLocation(prog, k)])),
        attr: gl.getAttribLocation(prog, "aPosition"),
      };
    }
    const final = program(postFS, [
        "uScene",
        "uBloom",
        "uSize",
        "uFx",
        "uMore",
        "uGrade",
        "uTone",
        "uShadows",
        "uMidtones",
        "uHighlights",
        "uBalance",
        "uGrain",
        "uLens",
        "uScanWidth",
        "uBackdrop",
        "uTransparent",
      ]),
      backdrop = program(`precision mediump float;
        uniform sampler2D uSky;
        uniform float uRange;
        varying vec2 vUV;
        void main(){gl_FragColor=vec4(texture2D(uSky,vec2(vUV.x,1.0-vUV.y)).rgb/uRange,1.0);}`,
        ["uSky", "uRange"]),
      extract = program(bloomExtractFS, ["uInput", "uSourceSize", "uThreshold", "uKnee"]),
      blur = program(bloomBlurFS, ["uInput", "uStep"]);
    gl.deleteShader(vs);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    r.post = {
      ...final,
      backdrop, skyTexture: gl.createTexture(),
      extract,
      blur,
      quad,
      fbo: gl.createFramebuffer(),
      tex: gl.createTexture(),
      depth: gl.createRenderbuffer(),
      bw: 0,
      bh: 0,
      bloom: [0, 1].map(() => ({ fbo: gl.createFramebuffer(), tex: gl.createTexture() })),
      w: 0,
      h: 0,
    };
  }
  const t = r.post;
  function sizeTexture(tex, width, height) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  if (t.w !== w || t.h !== h) {
    sizeTexture(t.tex, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, t.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Post-process framebuffer unavailable");
    t.w = w;
    t.h = h;
  }
  const bw = Math.max(1, Math.ceil(w / 4)),
    bh = Math.max(1, Math.ceil(h / 4));
  if (t.bw !== bw || t.bh !== bh) {
    for (const a of t.bloom) {
      sizeTexture(a.tex, bw, bh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw Error("Bloom framebuffer unavailable");
    }
    t.bw = bw;
    t.bh = bh;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
  return t;
}
function finishPost(r, w, h, p, reuseBloom = false) {
  const gl = r.gl,
    t = r.post,
    u = t.uniforms;
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.bindBuffer(gl.ARRAY_BUFFER, t.quad);
  function quad(stage) {
    gl.useProgram(stage.prog);
    gl.enableVertexAttribArray(stage.attr);
    gl.vertexAttribPointer(stage.attr, 2, gl.FLOAT, false, 0, 0);
  }
  function texture(tex, unit = 0) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }
  // The scene buffer stores straight alpha. Composite the sky behind the
  // mesh before bright-pass extraction, grading and the final screen effects.
  if (p.sky && !reuseBloom) {
    quad(t.backdrop);
    texture(t.skyTexture);
    const key = p.sky.dataset?.frame;
    if (!key || key !== t.skyFrame) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.sky);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      t.skyFrame = key;
    }
    gl.uniform1i(t.backdrop.uniforms.uSky, 0);
    gl.uniform1f(t.backdrop.uniforms.uRange, r.sceneRange);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.DST_ALPHA, gl.ONE, gl.ZERO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }
  if (p.bloom && !reuseBloom) {
    gl.viewport(0, 0, t.bw, t.bh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.bloom[0].fbo);
    quad(t.extract);
    texture(t.tex);
    gl.uniform1i(t.extract.uniforms.uInput, 0);
    gl.uniform2f(t.extract.uniforms.uSourceSize, w, h);
    gl.uniform1f(t.extract.uniforms.uThreshold, p.threshold);
    gl.uniform1f(t.extract.uniforms.uKnee, p.knee);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    quad(t.blur);
    gl.uniform1i(t.blur.uniforms.uInput, 0);
    const stride = Math.max(0.35, (p.radius * Math.max(w, h)) / 750 / 4 / 3);
    // First smooth neighboring pixels, then broaden the continuous field.
    for (const scale of [Math.min(1, stride), Math.max(0.35, stride)]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.bloom[1].fbo);
      texture(t.bloom[0].tex);
      gl.uniform2f(t.blur.uniforms.uStep, scale / t.bw, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.bloom[0].fbo);
      texture(t.bloom[1].tex);
      gl.uniform2f(t.blur.uniforms.uStep, 0, scale / t.bh);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  gl.clear(gl.COLOR_BUFFER_BIT);
  quad(t);
  texture(t.tex);
  texture(t.bloom[0].tex, 1);
  gl.uniform1i(u.uScene, 0);
  gl.uniform1i(u.uBloom, 1);
  gl.uniform2f(u.uSize, w, h);
  gl.uniform4f(u.uFx, p.bloom, p.chroma, p.grain, p.vignette);
  gl.uniform4f(u.uMore, p.scan, p.threshold, p.radius, p.pixel);
  gl.uniform3f(u.uGrade, p.exposure, p.saturation, p.contrast);
  gl.uniform4f(u.uTone, p.tone, p.gamma, p.brightness, r.sceneRange);
  gl.uniform3fv(u.uShadows, p.shadows);
  gl.uniform3fv(u.uMidtones, p.midtones);
  gl.uniform3fv(u.uHighlights, p.highlights);
  gl.uniform2f(u.uBalance, p.balance, +p.preserve);
  gl.uniform4f(u.uGrain, p.grainSize, p.grainColor, p.grainFrame % 509, p.grainBias);
  gl.uniform4f(u.uLens, p.chromaStart, p.vignetteStart, p.vignetteFeather, p.scanPitch);
  gl.uniform1f(u.uScanWidth, p.scanWidth);
  gl.uniform4f(u.uBackdrop, ...p.background, +p.walk);
  gl.uniform1f(u.uTransparent, +!!p.transparent);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.enable(gl.DEPTH_TEST);
}
// Render displaced geometry from the HDR disc direction. Reuse the mesh
// buffers and alpha masks, with a separate shadow target for the rotating sky.
function bindSunShadow(r, mesh, mats, live, light, eye, w, h, usePost, bake) {
  const repeat=bake?1:meshState.repeat;
  const {gl,uniforms:u} = r;
  const sun = light.sun;
  gl.uniform2f(u.uSunFilter,0,0);
  gl.uniform1i(u.uSunDepth,0);
  if (!sun || (!bake && !["lit","geometry"].includes(meshState.mode))) return;
  const size = 1024;
  const target = r.sunTarget ??= {tex:gl.createTexture(),depth:gl.createRenderbuffer(),fbo:gl.createFramebuffer()};
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D,target.tex);
  if (target.mesh !== mesh) {
    const v=mesh.vertices, lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
    for (let i=0;i<v.length;i+=11) for (let j=0;j<3;j++) {
      lo[j]=Math.min(lo[j],v[i+j]);
      hi[j]=Math.max(hi[j],v[i+j]);
    }
    target.center=lo.map((x,i)=>(x+hi[i])*.5);
    target.radius=Math.max(.01,Math.hypot(...lo.map((x,i)=>hi[i]-x))*.51);
    target.mesh=mesh;
    target.key=null;
  }
  const radius=target.radius, center=target.center;
  const visible=mesh.groups.map(group=>sceneGroupVisible(group,eye));
  const key=[...sun.dir, repeat, +(bake?.mask || previewMapUsage()).opacity,...visible].join(",");
  if (target.key !== key || target.materials?.some((m,i)=>m!==(mats[mesh.groups[i].surface]||live))) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);
    if (!target.ready) {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.bindRenderbuffer(gl.RENDERBUFFER,target.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target.tex,0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,target.depth);
      target.ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
      if (!target.ready) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,usePost?r.post.fbo:null);
        return;
      }
    }
    const eye=center.map((v,i)=>v+sun.dir[i]*radius*2);
    target.matrix=matMultiply(orthographic(-radius,radius,-radius,radius,radius,3*radius),lookAt(eye,center));
    gl.viewport(0,0,size,size);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(1,1,1,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.clearColor(0,0,0,0);
    gl.uniformMatrix4fv(u.uMVP,false,target.matrix);
    gl.uniform1i(u.uMode,7);
    gl.uniform1f(u.uClampUV,+(!bake && isCardMesh(meshState.type)));
    const masks=bake?.mask || previewMapUsage();
    target.materials=mesh.groups.map(group=>mats[group.surface]||live);
    mesh.groups.forEach((group,i)=>{
      if (!visible[i]) return;
      const mask=previewMaskFor(group.surface,masks);
      const textures=gpuTextures(r,target.materials[i],group.surface);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D,textures[3]);
      gl.uniform4f(u.uAuxMask,0,0,0,+mask.opacity);
      gl.uniform1f(u.uRepeat,group.imported?1:repeat);
      gl.drawElements(gl.TRIANGLES,group.count,gl.UNSIGNED_SHORT,group.start*2);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER,usePost?r.post.fbo:null);
    gl.viewport(0,0,w,h);
    if (mesh.scene) gl.enable(gl.CULL_FACE);
    target.key=key;
  }
  gl.uniformMatrix4fv(u.uSunMatrix,false,target.matrix);
  gl.uniform1i(u.uSunDepth,6);
  gl.uniform3fv(u.uSunDir,sun.dir);
  gl.uniform3fv(u.uSunEnergy,sun.energy);
  gl.uniform2f(u.uSunFilter,1/size,light.bias/(2*radius));
}
function drawMesh(capture = null, fxPreview = null) {
  capture = capture?.render ? capture : null;
  const bake=capture?.bake;
  if (historyRestoring && !bake) return;
  if(!bake)syncCameraTools();
  if (!capture && $("previews").dataset.view !== "three") return;
  const r = initRenderer(!!bake);
  if (!r) return drawSoftwareMesh(capture);
  const live = bake?.live || viewportMaterial(capture);
  if (!live) return;
  const canvas = r.gl.canvas;
  if (!capture) {
    canvas.hidden = false;
    $("meshSoftCanvas").hidden = true;
  }
  const rect = canvas.getBoundingClientRect();
  if (!capture && (!rect.width || !rect.height)) return;
  const mats = sceneMaterials(live),
    mesh = bake?.mesh || getDisplacedGeometry(mats),
    { gl, prog, attrs, uniforms: u } = r,
    scale = Math.min(devicePixelRatio || 1, 2, motionLimit / Math.max(rect.width, rect.height)),
    w = capture?.width ?? Math.max(1, Math.round(rect.width * scale)),
    h = capture?.height ?? Math.max(1, Math.round(rect.height * scale));
  if (capture && Math.max(w, h) > gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) return drawSoftwareMesh(capture);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const mode=bake?"lit":meshState.mode, repeats=bake?1:meshState.repeat;
  const post = renderPostOptions(capture),
    usePost =
      (capture ? capture.post : !bypassPost) &&
      (mode === "lit" || mode === "unlit") &&
      postEnabled(post);
  if (usePost) {
    try {
      postTarget(r, w, h);
    } catch (err) {
      if (capture) return drawSoftwareMesh(capture);
      console.warn("Post processing unavailable in WebGL; using software preview", err);
      meshUnsupported = true;
      updateGraphicsAdvice("fallback");
      renderer = null;
      drawSoftwareMesh();
      return;
    }
  } else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(prog);
  uploadMesh(r, mesh);
  if (mesh.scene) gl.enable(gl.CULL_FACE);
  else gl.disable(gl.CULL_FACE);
  gl.bindBuffer(gl.ARRAY_BUFFER, r.vbo);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.ibo);
  for (const [attr, size, offset] of [
    ["aPos", 3, 0],
    ["aNormal", 3, 12],
    ["aTangent", 3, 24],
    ["aUV", 2, 36],
  ]) {
    gl.enableVertexAttribArray(attrs[attr]);
    gl.vertexAttribPointer(attrs[attr], size, gl.FLOAT, false, 44, offset);
  }
  const camera = bake?.camera || cameraProjection(mesh, w, h, capture?.camera),
    { eye, mvp } = camera,
    light = bake?.light || currentLighting(capture),
    visibility = mesh.motion ? motionVisibility(mesh,light,lightingSettle) : getVisibility(mesh, light, !capture && lightingSettle),
    sky = paintSkybox(camera, w, h, light, capture);
  setMeshBackdrop(live, sky, capture, post);
  post.sky = sky;
  bindSkyboxTexture(r, light);
  const diagnostic = shadingMaps.has(mode),
    wireOnly = mode === "wireframe",
    wire = wireOnly || (!bake && meshState.wire);
  // Retain highlights for tone mapping without boosting non-bloom emissions.
  gl.uniform1f(u.uBloomBoost, usePost && post.bloom ? 1 : 0);
  r.sceneRange = usePost && (post.bloom || (light.atlas && post.tone)) ? 2 : 1;
  gl.uniform1f(u.uSceneRange, r.sceneRange);

  gl.bindBuffer(gl.ARRAY_BUFFER, r.visbo);
  if (r.visibility !== visibility) {
    gl.bufferData(gl.ARRAY_BUFFER, visibility, gl.STATIC_DRAW);
    r.visibility = visibility;
  }
  gl.enableVertexAttribArray(attrs.aVisibility);
  gl.vertexAttribPointer(attrs.aVisibility, 2, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(attrs.aLampVisibility);
  gl.vertexAttribPointer(attrs.aLampVisibility, 3, gl.FLOAT, false, 20, 8);
  bindSunShadow(r, mesh, mats, live, light, eye, w, h, usePost, bake);
  gl.uniformMatrix4fv(u.uMVP, false, mvp);
  gl.uniform1f(u.uShadowStrength, light.shadowStrength);
  gl.uniform3f(u.uLampShadow,...[0,1,2].map(i=>light.lamps[i]?.shadow.strength ?? 0));
  gl.uniform1f(u.uSpecularStrength,light.specularStrength);
  gl.uniform1f(u.uSpecularMap,+light.specularMap);
  gl.uniform1f(u.uAOStrength, light.aoStrength);
  gl.uniform1f(u.uAOContrast, light.aoContrast);
  const lp = new Float32Array(9),
    lc = new Float32Array(9),
    lw = new Float32Array(3);
  for (let i = 0; i < light.lamps.length; i++) {
    lp.set(light.lamps[i].pos, i * 3);
    lc.set(light.lamps[i].color, i * 3);
    lw[i] = light.lamps[i].power;
  }
  gl.uniform3fv(u["uLampPos[0]"], lp);
  gl.uniform3fv(u["uLampColor[0]"], lc);
  gl.uniform1fv(u["uLampPower[0]"], lw);
  gl.uniform1f(u.uFogDensity, light.fogDensity);
  gl.uniform3fv(u.uFogColor, light.fogColor);
  gl.uniform3fv(u.uEye, eye);
  gl.uniform3fv(u.uLight, light.dir);
  gl.uniform3fv(u.uLightColor, light.color);
  gl.uniform1f(u.uPower, light.power);
  gl.uniform1f(u.uAmbient, light.ambient);
  gl.uniform1f(u.uFill, light.fill);
  gl.uniform1f(u.uPoint, light.point ? 1 : 0);
  gl.uniform1f(u.uDistance, light.distance);
  gl.uniform1f(u.uNormalInfluence, light.normalInfluence);
  gl.uniform3fv(u.uOrthoDirection, camera.orthoDirection || [0, 0, 0]);
  gl.uniform1f(u.uStudio, light.studio);
  gl.uniform1f(u.uRepeat, repeats);
  gl.uniform1f(u.uClampUV, !bake && isCardMesh(meshState.type) ? 1 : 0);
  gl.uniform1i(u.uMode, diagnostic ? 6 : wireOnly || mode === "geometry" ? 5 : mode === "unlit" ? 1 : 0);
  gl.uniform1i(u.uWire, 0);
  if (wire) {
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);
  }
  if (wireOnly) gl.colorMask(false, false, false, false);
  const mapMask = bake?.mask || previewMapUsage();
  for (const group of mesh.groups) {
    if (!sceneGroupVisible(group, eye)) continue;
    const material = mats[group.surface] || live,
      mask = previewMaskFor(group.surface, mapMask);
    gl.uniform4f(u.uMapMask, +mask.albedo, +mask.normal, +mask.roughness, +mask.height);
    gl.uniform4f(
      u.uAuxMask,
      +mask.occlusion,
      +mask.metallic,
      +mask.emission * emissionGain(material),
      +mask.opacity,
    );
    const glassWall = !!material.maps?.source.glassCutout;
    gl.uniform2f(u.uGlassTexel, glassWall ? 1 / material.w : 0, glassWall ? 1 / material.h : 0);
    gl.uniform1f(u.uFlipY, material.flip);
    gl.uniform1f(u.uGlazing, material.hasGlazing ? 1 : 0);
    gl.uniform1f(u.uGlass, glassLightingProfile(material.glassProfile));
    gl.uniform1f(u.uEmissive, material.emissive ? 1 : 0);
    const repeat = group.imported ? 1 : repeats,
      parallax = bake ? null : parallaxDepth(group, material, mask, repeat, mode);
    gl.uniform1f(u.uRepeat,repeat);
    const clampRelief = repeat === 1 && mesh.plane && material.maps?.source.wrap === false;
    gl.uniform1i(u.uHeight, parallax ? 5 : 0);
    gl.uniform1f(u.uParallaxClamp, +clampRelief);
    gl.uniform2f(u.uParallax, parallax?.[0] ?? 0, parallax?.[1] ?? 0);
    if (parallax) {
      const slot = (r.textureSets[group.surface] ??= {}),
        height = (slot.height ??= gl.createTexture());
      if (slot.heightKey !== material.heightKey) {
        uploadMaterialTexture(gl, height, 5, material.height, material.w, material.h, true);
        slot.heightKey = material.heightKey;
      } else {
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, height);
      }
    }
    gl.uniform1f(u.uPaletteEmission,+!!material.emissionRGB);
    gl.uniform1i(u.uEmissionRGB, 0);
    if (diagnostic) bindDiagnosticTexture(r, material, group.surface, mode);
    else {
      const textures = gpuTextures(r, material, group.surface);
      if (material.emissionRGB) {
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D,r.textureSets[group.surface].tint);
        gl.uniform1i(u.uEmissionRGB,7);
      }
      for (let i = 0; i < 4; i++) {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      }
      if(fxPreview && material===live && !capture) {
        if(!fxPreview.uploaded) {
          uploadMaterialTexture(gl,r.fxColor ??= gl.createTexture(),0,fxPreview.pixels,fxPreview.w,fxPreview.h,true);
          fxPreview.uploaded=true;
        } else {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D,r.fxColor);
        }
      }
    }
    gl.drawElements(gl.TRIANGLES, group.count, gl.UNSIGNED_SHORT, group.start * 2);
  }
  if (wireOnly) gl.colorMask(true, true, true, true);
  if (wire) {
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.linebo);
    gl.uniform1i(u.uWire, 1);
    for (const group of mesh.groups)
      if (sceneGroupVisible(group, eye))
        gl.drawElements(gl.LINES, group.count * 2, gl.UNSIGNED_SHORT, group.start * 4);
    gl.uniform1i(u.uWire, 0);
  }
  if (capture) {
    if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) return drawSoftwareMesh(capture);
    if (usePost) finishPost(r, w, h, post);
    const output = exportCanvas(w, h);
    const context = output.getContext("2d");
    if (sky && !usePost) context.drawImage(sky, 0, 0, w, h);
    context.drawImage(canvas, 0, 0);
    return output;
  }
  if (usePost) {
    finishPost(r, w, h, post);
    postReplay = (p) => finishPost(r, w, h, { ...p, transparent: post.transparent }, true);
    startPostAnimation();
  } else postReplay = null;
  if (!lightingSettle && !environmentAnimating) rememberPreviewFrame(canvas);
  $("previewStatus").textContent = "3D · WebGL";
}
function animateMesh(time) {
  meshState.frame = 0;
  if (!meshState.spin || meshState.cameraMode === "walk" || $("previews").dataset.view !== "three") return;
  if (meshState.last) meshState.yaw += Math.min(50, time - meshState.last) * 0.00035;
  meshState.last = time;
  drawMesh();
  meshState.frame = requestAnimationFrame(animateMesh);
}
function startMeshSpin() {
  if (meshState.spin && !meshState.frame && $("previews").dataset.view === "three") {
    meshState.last = 0;
    meshState.frame = requestAnimationFrame(animateMesh);
  }
}
