(()=>{
const q=(s,p=document)=>p.querySelector(s),el=(tag,c)=>{const n=document.createElement(tag);n.className=c;return n};
const less=matchMedia("(prefers-reduced-motion:reduce)");
const label=el("label","smoke-pref");
label.innerHTML='<input type="checkbox" checked> Interactive details';
q(".smoke-pref").before(label);
const enabled=q("input",label);
let on=true,raf=0,lightPending=0,angle=-.58;
const samples=new WeakMap();
const slider=el("input","sunSlider");
slider.type="range";slider.min=-100;slider.max=100;slider.value=-58;
slider.title="Light direction for layer previews only";slider.setAttribute("aria-label",slider.title);
const light=el("label","sunControl");
light.innerHTML='<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>';
light.append(slider);
let renderer;
function initLight(){
 const surface=el("canvas","");surface.width=surface.height=176;
 const gl=surface.getContext("webgl2",{antialias:false,alpha:true,premultipliedAlpha:false,depth:false});
 if(!gl)return null;
 const program=gl.createProgram();
 function stage(kind,src){
 const s=gl.createShader(kind);gl.shaderSource(s,"#version 300 es\n"+src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
 gl.attachShader(program,s);gl.deleteShader(s)
 }
 stage(gl.VERTEX_SHADER,`out vec2 uv;void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}`);
 stage(gl.FRAGMENT_SHADER,`precision highp float;
 uniform sampler2D albedo, maps;
 uniform vec2 direction;
 in vec2 uv;out vec4 frag;
 void main(){
 vec4 base=texture(albedo,uv),m=texture(maps,uv);
 vec2 xy=(128.-255.*m.rg)/127.;
 vec3 n=normalize(vec3(xy,sqrt(max(.015,1.-dot(xy,xy)))));
 vec3 l=normalize(vec3(direction,.65));
 float rough=clamp(m.b,.065,1.),metal=m.a;
 vec3 h=normalize(l+vec3(0.,0.,1.));
 float diffuse=.55+.6*max(dot(n,l),0.);
 float peak=pow(max(dot(h,n),0.),mix(180.,5.,sqrt(rough)));
 vec3 r=reflect(normalize(vec3((uv-.5)*.64,-1.)),n);
 float d=abs(r.x+.34*r.y-direction.x*.52);
 float softbox=1.-smoothstep(.025,.09+rough*.52,d);
 vec3 tint=mix(vec3(1.),base.rgb,metal);
 vec3 rgb=base.rgb*(diffuse-.20*metal)+tint*(peak*.22+softbox*.5)*pow(1.-rough,1.25)*(.58+metal);
 frag=vec4(rgb,base.a);
 }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const dir=gl.getUniformLocation(program,"direction");
 ["albedo","maps"].forEach((key,i)=>{
 gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 for(const t of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,t,gl.CLAMP_TO_EDGE);
 gl.uniform1i(gl.getUniformLocation(program,key),i);
 });
 surface.addEventListener("webglcontextlost",()=>{renderer=null;light.remove();restore()});
 return (canvas,item,x,y)=>{
 if(gl.isContextLost())return;
 for(let i=0;i<2;i++){
 gl.activeTexture(gl.TEXTURE0+i);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,item.side,item.side,0,gl.RGBA,gl.UNSIGNED_BYTE,item.fields[i]);
 }
 gl.uniform2f(dir,x,y);gl.drawArrays(gl.TRIANGLES,0,3);
 const c=canvas.getContext("2d");c.clearRect(0,0,176,176);c.drawImage(surface,0,0);
 }
}
window.lightMissing=()=>{if([...document.querySelectorAll(".studioQuick canvas")].some(c=>samples.has(c)&&!samples.get(c).original))illuminate()};
window.lightAgain=()=>{lastAngle=null;illuminate()};function restore(){
 for(const c of document.querySelectorAll(".studioQuick canvas")){
 const item=samples.get(c);
 if(item?.original)c.getContext("2d").putImageData(item.original,0,0)
 }
}
let drawn=null, lastAngle=null;
function illuminate(target=null,x=angle,y=-.55){
 cancelAnimationFrame(lightPending);
 lightPending=requestAnimationFrame(()=>{
 if(!on||!renderer)return;
 for(const c of document.querySelectorAll(".studioQuick canvas")){
 const item=samples.get(c);if(!item||!c.offsetWidth)continue;
 if(window.canvasInMap?.(c))continue; if(item.original && c!==target && c!==drawn && lastAngle===angle)continue;
 if(!item.original)item.original=c.getContext("2d").getImageData(0,0,176,176);
 renderer(c,item,c===target?x:angle,c===target?y:-.55)
 }
 drawn=target;lastAngle=angle;
 })
}
window.fitLightCard=(canvas,packet,w)=>{
 window.cardField?.(canvas,packet,w);if(renderer===undefined){try{renderer=initLight()}catch(err){renderer=null;console.warn("Thumbnail lighting unavailable",err)}}
 if(!renderer)return;
 const {left,top,side,data}=packet;
 const fields=[new Uint8Array(side*side*4),new Uint8Array(side*side*4)];
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
 const src=((y+top)*w+x+left)*8,dst=(y*side+x)*4;
 for(let c=0;c<4;c++){fields[0][dst+c]=data[src+c];fields[1][dst+c]=data[src+4+c]}
 }
 samples.set(canvas,{fields,side});
 const title=q(".studioQuick h3");if(title&&light.parentNode!==title)title.append(light);
 illuminate()
};
slider.oninput=()=>{angle=+slider.value/100;illuminate()};
const picker=q("#surfacePicker"),band=el("canvas","materialBand");band.width=320;band.height=90;band.setAttribute("aria-hidden","true");picker.prepend(band);
let lastSource=null;
function updateBand(){
 if(!on||!genActive||!source.width){picker.classList.remove("hasBand");return}
 if(lastSource===generatedSurface&&picker.classList.contains("hasBand"))return;
 lastSource=generatedSurface;
 const c=band.getContext("2d");c.clearRect(0,0,320,90);
 const h=Math.round(source.height*.39);
 c.drawImage(source,0,(source.height-h)/2,source.width,h,0,0,320,90);
 picker.classList.add("hasBand")
}
editorEvents.addEventListener("output-drawn",updateBand);
const ribbon=el("div","navSelection"),dock=q(".dock");
ribbon.setAttribute("aria-hidden","true");dock.append(ribbon);
function moveRibbon(){
 const b=q('.studioDest[aria-pressed=true]');
 ribbon.hidden=!b;
 if(!b)return;
 ribbon.style.width=b.offsetWidth+"px";ribbon.style.height=b.offsetHeight+"px";
 ribbon.style.transform="translate("+b.offsetLeft+"px,"+b.offsetTop+"px)";
}
new ResizeObserver(moveRibbon).observe(dock);
const watcher=new MutationObserver(moveRibbon);
for(const b of dock.querySelectorAll(".studioDest"))watcher.observe(b,{attributes:true,attributeFilter:["aria-pressed"]});
const shineTargets="#layerAdd,#export,#materialPresets,#placeMaterial,.studioDest,#surfacePicker,.studioCards button,#browsePalettes";
let hover,oldSample;
function clear(){hover?.classList.remove("trackLight");hover=null;if(oldSample){oldSample=null;illuminate()}}
document.addEventListener("pointerover",ev=>{
 if(!on||less.matches||ev.pointerType==="touch")return;
 const b=ev.target.closest(shineTargets);if(hover===b)return;clear();if(b){hover=b;b.classList.add("trackLight")}
});
document.addEventListener("pointermove",ev=>{
 if(!hover||!on||less.matches||ev.pointerType==="touch")return;
 cancelAnimationFrame(raf);
 raf=requestAnimationFrame(()=>{
 if(!hover)return;
 const r=hover.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width,y=(ev.clientY-r.top)/r.height;
 hover.style.setProperty("--mx",100*x+"%");hover.style.setProperty("--my",100*y+"%");
 const canvas=q("canvas",hover);
 if(canvas&&samples.has(canvas)){oldSample=canvas;illuminate(canvas,x*2-1,y*1.7-1)}
 })
},{passive:true});
document.addEventListener("pointerleave",clear);
document.addEventListener("scroll",clear,true);window.addEventListener("blur",clear);
// Compare the original material and palette using the identical crop.
const split=el("div","compareCrop"),raw=el("canvas","");raw.width=144;raw.height=66;split.append(raw);
let shown=null;
function dismiss(){split.remove();shown=null}
function wipe(ev){
 if(!on||less.matches||ev.pointerType==="touch")return;
 const card=ev.target.closest(".studioCards.looks button");
 if(!card||!e.before.width||!e.before.height){if(shown)dismiss();return}
 if(card!==shown){
   const ctx=raw.getContext("2d"),scale=Math.min(e.before.width/144,e.before.height/66);
   const w=144*scale,h=66*scale;
   ctx.clearRect(0,0,144,66);ctx.drawImage(e.before,(e.before.width-w)/2,(e.before.height-h)/2,w,h,0,0,144,66);
   card.append(split);shown=card;
 }
 const r=card.firstChild.getBoundingClientRect();
 split.style.height=r.height+"px";split.style.width=Math.min(100,Math.max(0,(ev.clientX-r.left)*100/r.width))+"%";raw.style.width=r.width+"px";
}
document.addEventListener("pointermove",wipe,{passive:true});
document.addEventListener("click",dismiss,true);
document.addEventListener("scroll",dismiss,true);
document.addEventListener("pointerleave",dismiss);
window.addEventListener("blur",dismiss);
function toggle(){
 on=enabled.checked;document.body.classList.toggle("detailsOn",on);
 if(on){lastAngle=null;updateBand();moveRibbon();illuminate()}else{clear();restore()}
}
enabled.onchange=toggle;toggle();
})();
