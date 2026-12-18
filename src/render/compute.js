"use strict";

// Optional WebGL2 kernels. No renderer state is shared with the viewport.
// Rows are uploaded and read back in the same order, including NPOT images.
function createMaterialGPU(canvas) {
  const gl=canvas.getContext("webgl2",{antialias:false,depth:false,failIfMajorPerformanceCaveat:true});
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  const T=gl.TEXTURE_2D,F=gl.FRAMEBUFFER;
  const programs=new Map(), textures=[];
  gl.bindFramebuffer(F,gl.createFramebuffer());
  gl.disable(gl.DITHER);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.pixelStorei(gl.PACK_ALIGNMENT,1);
  function program(body) {
    if (!programs.has(body)) {
      const p=gl.createProgram();
      function attach(type,src) {
        const shader=gl.createShader(type);
        gl.shaderSource(shader,"#version 300 es\n"+src);
        gl.compileShader(shader);
        gl.attachShader(p,shader);
        gl.deleteShader(shader);
      }
      attach(gl.VERTEX_SHADER,`
        void main(){
          vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
          gl_Position=vec4(p,0.,1.);
        }`);
      attach(gl.FRAGMENT_SHADER,`
        precision highp float;
        precision highp int;
        uniform highp sampler2D src, aux;
        uniform vec4 params;
        uniform ivec2 dims;
        uniform bool tile;
        out vec4 result;
        ivec2 edge(ivec2 p){
          return tile ? ((p+dims)%dims) : clamp(p,ivec2(0),dims-1);
        }
        float at(ivec2 p){return texelFetch(src,edge(p),0).r;}
        `+body);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      programs.set(body,p);
    }
    const p=programs.get(body);
    gl.useProgram(p);
    return name=>gl.getUniformLocation(p,name);
  }
  function texture(slot,w,h,format,data=null) {
    gl.activeTexture(gl.TEXTURE0+slot);
    let t=textures[slot];
    if (!t) {
      t=textures[slot]={handle:gl.createTexture()};
      gl.bindTexture(T,t.handle);
      gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    } else gl.bindTexture(T,t.handle);
    const red=format===gl.R32F;
    if (t.w!==w || t.h!==h || t.format!==format) {
      gl.texImage2D(T,0,format,w,h,0,red?gl.RED:gl.RGBA,format===gl.RGBA8?gl.UNSIGNED_BYTE:gl.FLOAT,data);
      Object.assign(t,{w,h,format});
    } else if(data) gl.texSubImage2D(T,0,0,0,w,h,gl.RED,gl.FLOAT,data);
    return t.handle;
  }
  function pass(body,w,h,wrap,params,src,aux,format,seed,estimate) {
    const loc=program(body);
    if (estimate!==undefined) gl.uniform1i(loc("estimateRoughness"),estimate?1:0);
    if (seed!==undefined) gl.uniform1ui(loc("salt"),seed);
    gl.uniform2i(loc("dims"),w,h);
    gl.uniform1i(loc("tile"),wrap?1:0);
    gl.uniform4fv(loc("params"),params);
    gl.uniform1i(loc("src"),0);
    gl.uniform1i(loc("aux"),1);
    if (src) texture(0,w,h,gl.R32F,src);
    if (aux) texture(1,w,h,gl.R32F,aux);
    const out=texture(format===gl.RGBA32F?3:2,w,h,format);
    gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,out,0);
    gl.viewport(0,0,w,h);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function read(w,h,float=false) {
    const data=float?new Float32Array(w*h*4):new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,float?gl.FLOAT:gl.UNSIGNED_BYTE,data);
    if (gl.isContextLost() || gl.getError()!==gl.NO_ERROR) throw Error("Material compute unavailable");
    return data;
  }
  return {
    noise(w,seed) {
      pass(`
        uniform highp uint salt;
        float hash(ivec2 p,uint s){
          uint n=(uint(p.x)+s*71u)*374761393u+(uint(p.y)+s*119u)*668265263u;
          n=(n^(n>>13u))*1274126177u;
          return float(n^(n>>16u))/4294967295.;
        }
        float field(int size,uint offset){
          vec2 p=gl_FragCoord.xy*float(size)/vec2(dims);
          ivec2 i=ivec2(p),j=(i+1)%size;
          vec2 f=smoothstep(vec2(0.),vec2(1.),fract(p));
          uint s=salt+offset;
          return mix(mix(hash(i,s),hash(ivec2(j.x,i.y),s),f.x),
                     mix(hash(ivec2(i.x,j.y),s),hash(j,s),f.x),f.y);
        }
        void main(){result=vec4(field(4,1u),field(9,2u),field(12,6u),field(12,7u));}
      `,w,w,true,[0,0,0,0],null,null,gl.RGBA32F,seed);
      return read(w,w,true);
    },
    gradients(w,h,wrap,height,rough,scaleX,scaleY,variation,bias,estimate=false) {
      pass(`
        uniform bool estimateRoughness;
        void main(){
          ivec2 p=ivec2(gl_FragCoord.xy);
          float a=at(p+ivec2(-1,-1)),b=at(p+ivec2(0,-1)),c=at(p+ivec2(1,-1));
          float d=at(p+ivec2(-1,0)),e=at(p+ivec2(1,0));
          float f=at(p+ivec2(-1,1)),g=at(p+ivec2(0,1)),h=at(p+ivec2(1,1));
          vec2 slope=vec2((c-a)+2.*(e-d)+(h-f),(f-a)+2.*(g-b)+(h-c))*.125;
          vec3 n=normalize(vec3(slope*params.xy,1.));
          float base=texelFetch(aux,p,0).r;
          if(estimateRoughness) base=min(1.,.58+abs(base-.5)*.28+length(slope)*.22);
          float r=base*params.z+params.w;
          result=floor(clamp(vec4(n*.5+.5,r),0.,1.)*255.+.5)/255.;
        }
      `,w,h,wrap,[scaleX,scaleY,variation,bias],height,rough,gl.RGBA8,undefined,estimate);
      return read(w,h);
    },
    cavity(w,h,wrap,height,r,strength) {
      // Keep both blur radii in one floating point intermediate.
      pass(`
        void main(){
          ivec2 p=ivec2(gl_FragCoord.xy);
          int r=int(params.x),s=max(1,r/2);
          vec2 sum=vec2(0.);
          for(int i=-r;i<=r;i++){
            float v=at(p+ivec2(i,0));
            sum+=vec2(abs(i)<=s?v:0.,v);
          }
          result=vec4(sum/vec2(2*s+1,2*r+1),at(p),1.);
        }
      `,w,h,wrap,[r,0,0,0],height,null,gl.RGBA32F);
      // Bind the intermediate without copying it through JS.
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(T,textures[3].handle);
      pass(`
        void main(){
          ivec2 p=ivec2(gl_FragCoord.xy);
          int r=int(params.x),s=max(1,r/2);
          vec2 sum=vec2(0.);
          for(int i=-r;i<=r;i++){
            vec2 v=texelFetch(src,edge(p+ivec2(0,i)),0).rg;
            sum+=vec2(abs(i)<=s?v.r:0.,v.g);
          }
          vec2 delta=max(vec2(0.),sum/vec2(2*s+1,2*r+1)-texelFetch(src,p,0).b);
          float ao=dot(delta,vec2(.65,.95))*2.9*params.y;
          result=vec4(floor((1.-clamp(ao,0.,.96))*255.+.5)/255.,0.,0.,1.);
        }
      `,w,h,wrap,[r,strength,0,0],null,null,gl.RGBA8);
      return read(w,h);
    }
  };
}

// Time complete passes including uploads and readback. Test each kernel
// independently against the reference implementation before enabling it.
function materialBackend() {
  let gpu, maxPixels=2048*2048;
  const enabled=new Set(), timings={};
  function run(name,...args) {
    const pixels=args[0]*(name==="noise"?args[0]:args[1]);
    if (!enabled.has(name) || pixels>maxPixels) return null;
    try {
      const t=performance.now(),data=gpu[name](...args);
      const cost=performance.now()-t;
      if (timings[name] && cost>Math.max(12,1.35*timings[name].cpu*data.length/(4*256*256))) enabled.delete(name);
      return data;
    } catch {
      enabled.delete(name);
      return null;
    }
  }
  function probe(name) {
    const w=256,N=w*w;
    const height=Float32Array.from({length:N},(_,i)=>hash2(i%w,i>>8,71));
    const alpha=new Uint8Array(N).fill(255);
    const fields=[1,2,6,7].map((k,i)=>periodicField(8241+k,[4,9,12,12][i]));
    const cfg={...mapDefaults,heightSmooth:0,mapAORadius:16};
    const args={
      noise:[w,8241],
      gradients:[w,w,true,height,height,-6,6,1,0],
      cavity:[w,w,true,height,8,1],
    }[name];
    const start=performance.now();
    let ref;
    if (name==="noise") {
      ref=new Float32Array(4*N);
      for(let i=0;i<N;i++) for(let j=0;j<4;j++)
        ref[i*4+j]=fields[j]((i%w+.5)/w,((i>>8)+.5)/w);
    } else if(name==="gradients") {
      ref=createMaps({w,h:w,geometry:height,roughness:height,alpha,wrap:true},cfg).normal;
    } else {
      ref=sampleScalar({w,h:w,source:{alpha,wrap:true},heightField:height,cfg,scalars:{}},"occlusion");
    }
    // Discount work that remains on the CPU (edge reductions, packing
    // and distributing worker bands) so marginal wins stay on the CPU.
    const cpu=(performance.now()-start)*({gradients:.55,noise:.6,cavity:.85})[name];
    gpu[name](...args);
    const t=performance.now(),result=gpu[name](...args);
    const ms=performance.now()-t;
    let error=0;
    for(let i=0;i<result.length;i++) {
      if(name==="cavity" && i%4) continue;
      const expected=name==="cavity"?ref[i>>2]:name==="gradients" && i%4===3?Math.round(height[i>>2]*255):ref[i];
      error=Math.max(error,Math.abs(expected-result[i]));
    }
    timings[name]={cpu,ms,error};
    if (error<=(name==="noise"?0.000001:1) && ms<cpu) enabled.add(name);
  }
  function init() {
    if (navigator.deviceMemory<=2 || navigator.hardwareConcurrency<=2) return;
    // Float render targets plus input and readback buffers can exceed 100 MiB at 2K.
    if ((navigator.deviceMemory || 4)<=4 || navigator.hardwareConcurrency<=4) maxPixels=1024*1024;
    try {
      gpu=createMaterialGPU(document.createElement("canvas"));
      if (!gpu) return;
      const pending=["gradients","noise","cavity"];
      function next() {
        try {probe(pending.shift());} catch { /* This operation stays on the CPU. */ }
        if (pending.length) idle(next);
      }
      idle(next);
    } catch { /* WebGL is optional. */ }
  }
  function idle(fn) {
    if (typeof requestIdleCallback==="function") requestIdleCallback(fn);
    else setTimeout(fn,250);
  }
  if (typeof window!=="undefined") window.addEventListener("load",()=>idle(init),{once:true});
  // A worker has its own context. Only opt into kernels verified by the
  // browser probe on this device. A lost context falls back inside run().
  function initWorker(names) {
    if (!names.length || typeof OffscreenCanvas==="undefined") return;
    try {
      gpu=createMaterialGPU(new OffscreenCanvas(1,1));
      if (gpu) for (const name of names) enabled.add(name);
    } catch { /* CPU worker */ }
  }
  function verifiedMaps(pixels) {
    return pixels>maxPixels ? [] : [...enabled].filter(name=>name!=="noise");
  }
  return {run,timings,enabled,initWorker,verifiedMaps};
}
const materialGPU=materialBackend();
