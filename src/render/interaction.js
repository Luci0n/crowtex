"use strict";

// Device hints only seed the budget. Keep it fixed throughout a gesture.
// Use consecutive busy frames to include GPU backpressure without gl.finish().
function motionBudget(device) {
  let tier=(device.deviceMemory<=4 || device.hardwareConcurrency<=4) ? 0 : 2;
  let fast=0,slow=0;
  return {
    get limit(){return [768,1024,1400][tier];},
    get sprite(){return [192,320,512][tier];},
    sample(ms) {
      slow=ms>32 ? slow+1 : 0;
      fast=ms<21 ? fast+1 : 0;
      if (slow>=4 || fast>=24) {
        tier=Math.max(0,Math.min(2,tier+(slow ? -1 : 1)));
        fast=slow=0;
      }
    },
  };
}
const previewBudget=motionBudget(navigator);
let motionLimit=1400;
const requestViewDraw=(()=>{
  let frame,settle,limit,last;
  return ()=>{
    if (frame) return;
    if (!settle) limit=previewBudget.limit;
    clearTimeout(settle);
    const requested=performance.now();
    frame=requestAnimationFrame(now=>{
      frame=0;
      const start=performance.now();
      motionLimit=limit;
      try { drawMesh(); }
      finally { motionLimit=1400; }
      const cost=performance.now()-start;
      if (last && now>last && requested-last<25) previewBudget.sample(Math.max(cost,now-last));
      else if (cost>32) previewBudget.sample(cost);
      last=now;
      settle=setTimeout(()=>{
        last=settle=0;
        if (limit<1400) drawMesh();
      },160);
    });
  };
})();

// Reproject the last lit frame onto a detached moving object once per drag.
// Keep this pass isolated from the main renderer's bindings and framebuffer.
let placementPass;
function createPlacementPass() {
  const canvas=document.createElement("canvas");
  const gl=canvas.getContext("webgl",{antialias:false,depth:false,premultipliedAlpha:false});
  if (!gl) return null;
  const program=gl.createProgram();
  function attach(type,src) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,`
    attribute vec2 a;
    varying highp vec2 uv;
    void main(){ uv=a; gl_Position=vec4(a.x*2.-1.,1.-a.y*2.,0.,1.); }`);
  attach(gl.FRAGMENT_SHADER,`
    precision highp float;
    varying vec2 uv;
    uniform sampler2D part, lit, ids;
    uniform mat3 frame;
    uniform vec4 pose;
    uniform float target;
    uniform bool repeatEdges;
    bool inside(vec2 p){return all(greaterThanEqual(p,vec2(0.))) && all(lessThan(p,vec2(1.)));}
    void main(){
      vec2 p=pose.xy+mat2(pose.z,pose.w,-pose.w,pose.z)*(uv-.5);
      if(repeatEdges) p=fract(p);
      vec3 q=frame*vec3(p,1.);
      vec2 st=q.xy/q.z;
      vec4 color=texture2D(part,uv);
      if (q.z>0. && inside(p) && inside(st) && abs(texture2D(ids,p).r*255.-target)<.5)
        color.rgb=texture2D(lit,st).rgb;
      gl_FragColor=color;
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
  const a=gl.getAttribLocation(program,"a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  const location=name=>gl.getUniformLocation(program,name);
  const tex=gl.TEXTURE_2D,max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  ["part","lit","ids"].forEach((name,i)=>{
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(tex,gl.createTexture());
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,i===2 ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,i===2 ? gl.NEAREST : gl.LINEAR);
    gl.uniform1i(location(name),i);
  });
  const pose=location("pose"),frame=location("frame"),target=location("target"),repeat=location("repeatEdges");
  return (ctx,part,source,mask,N,id,drag,wrap,bounds,rect)=>{
    if (gl.isContextLost() || Math.max(N,source.width,source.height,part.width)>max) return false;
    const point=(x,y)=>{
      const [u,v]=drag.projection.screen(x,y),z=drag.projection.depth(x,y);
      return [(u+bounds.left-rect.left)*z/rect.width,(v+bounds.top-rect.top)*z/rect.height,z];
    };
    const origin=point(0,0),delta=(x,y)=>point(x,y).map((n,i)=>n-origin[i]);
    const {x,y,rotation,size}=drag.start,r=rotation*Math.PI/180;
    if (canvas.width!==part.width) canvas.width=canvas.height=part.width;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniformMatrix3fv(frame,false,[...delta(100,0),...delta(0,100),...origin]);
    gl.uniform4f(pose,x/100,y/100,Math.cos(r)*size/100,Math.sin(r)*size/100);
    gl.uniform1f(target,id);
    gl.uniform1i(repeat,wrap?1:0);
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,part);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage2D(tex,0,gl.LUMINANCE,N,N,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,mask);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    if (gl.isContextLost() || gl.getError()!==gl.NO_ERROR) return false;
    ctx.drawImage(canvas,0,0);
    return true;
  };
}
function preparePlacementGPU() {
  if (renderer && placementPass===undefined) {
    try { placementPass=createPlacementPass(); }
    catch { placementPass=null; }
  }
}
