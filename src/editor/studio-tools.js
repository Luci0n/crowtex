(()=>{
const q=(s,root=document)=>root.querySelector(s),el=(tag,cls)=>{const n=document.createElement(tag);n.className=cls;return n};
const body=document.body,reduced=matchMedia("(prefers-reduced-motion:reduce)");
const options=[
 ["magnet","Magnetic icons","Icons follow the pointer within their buttons."],
 ["folders","Preset crossfades","Hover or swipe across a surface or preset folder."],
 ["frost","Frosted toolbars","Adjust the glass behind 3D and transform controls."],
 ["maps","Layer maps","Inspect relief and finish alongside Quick add."],
 ["resolve","Progressive thumbnails","Show a coarse preview as layer details arrive."]
];
const dialog=el("dialog","labPanel"),entry=el("button","labEntry");
entry.textContent="Visual experiments";entry.type="button";
q(".smoke-pref").before(entry);
entry.onclick=()=>{q("#options").open=false;dialog.showModal()};
dialog.innerHTML='<header><strong>Visual experiments</strong><button type="button" aria-label="Close">×</button></header>';
q("button",dialog).onclick=()=>dialog.close();
body.append(dialog);
const pref=preference("experiments",{}),checks={};
function enabled(key){return body.classList.contains("detailsOn")&&checks[key]?.checked}
for(const [key,title,hint] of options){
 const label=el("label",""),input=el("input",""),text=el("span","");
 input.type="checkbox";checks[key]=input;input.checked=pref[key]!==false;
 text.innerHTML="<strong>"+title+"</strong><small>"+hint+"</small>";
 label.append(text,input);dialog.append(label);
 const apply=()=>{body.classList.toggle("lab-"+key,input.checked)};
 apply();
 input.onchange=()=>{apply();pref[key]=input.checked;remember("experiments",pref);refresh()}
}
const master=q(".smoke-pref input");master?.addEventListener("change",refresh);
function refresh(){endCycle();resetIcon();if(!enabled("maps"))setMap("Lit");syncControl();entry.disabled=!body.classList.contains("detailsOn")}
let icon=null;
function resetIcon(){if(icon){icon.style.removeProperty("translate");icon=null}}
document.addEventListener("pointermove",ev=>{
 const b=ev.target.closest(".studioDest,.topbar>div>button,.inspector-actions button,#meshToolbar button,.layer-add button,.generator-tool");
 const glyph=b&&q("svg",b);
 if(glyph!==icon)resetIcon();
 if(!glyph||ev.pointerType==="touch"||reduced.matches||!enabled("magnet")||b.disabled)return;
 const box=b.getBoundingClientRect();
 icon=glyph;glyph.style.translate=((ev.clientX-box.left)/box.width-.5)*6+"px "+((ev.clientY-box.top)/box.height-.5)*5+"px"
},{passive:true});
document.addEventListener("pointerleave",resetIcon);window.addEventListener("blur",resetIcon);
let cycle=null;
function endCycle(){
 if(!cycle)return;
 clearTimeout(cycle.timer);
 const {b,overlay,badge}=cycle;cycle=null;b.classList.remove("cycling");
 overlay.classList.remove("lit");badge.remove();
 setTimeout(()=>overlay.remove(),230)
}
function showFolder(b,start=0,animate=true){
 if(!enabled("folders")||!b.isConnected||b.closest(".show-variety")||!b.labItems?.length)return;
 endCycle();
 const overlay=el("canvas","folderFrame"),badge=el("i","folderCaption");
 overlay.setAttribute("aria-hidden","true");badge.setAttribute("aria-hidden","true");
 b.append(overlay,badge);b.classList.add("cycling");
 const current=cycle={b,overlay,badge,index:start};
 const ok=()=>cycle===current&&b.isConnected&&b.closest("dialog")?.open;
 async function frame(i){
 if(!ok()){if(current===cycle)endCycle();return}
 const item=b.labItems[i],buffer=el("canvas","");
 await paintThumbnail(buffer,item.key,()=>builtinGenerator(item.type,item.card),ok,item.card.settings.base||materials[item.type].base);
 if(!ok())return;
 if(!buffer.width||!buffer.height){endCycle();return}
 const old=overlay.cloneNode(false);
 if(overlay.classList.contains("lit")){
 old.getContext("2d").drawImage(overlay,0,0);b.insertBefore(old,overlay);
 setTimeout(()=>old.remove(),340)
 }
 overlay.width=buffer.width;overlay.height=buffer.height;
 overlay.getContext("2d").drawImage(buffer,0,0);
 overlay.classList.add("lit");
 if(!reduced.matches)overlay.animate([{opacity:0},{opacity:1}],{duration:280,easing:"ease-out"});
 badge.textContent=item.card.name;
 if(animate)current.timer=setTimeout(()=>i+1<b.labItems.length?frame(i+1):endCycle(),1300);
 }
 frame(start)
}
window.prepareMaterialCard=(b,folder,surfaceId)=>{
 if(b.dataset.finishType)return;
 const first=folder.preview||folder.recipes[0],type=surfaceId||first.type;
 b.dataset.finishType=type;
 if(folder.recipes.length<2)return;
 const keys=folderCover(folder).key.slice(7).split("|");
 b.labItems=keys.map(key=>folder.recipes.find(item=>item.key===key)).filter(Boolean).filter(it=>it!==first);
 if(!b.labItems.length)b.labItems=folder.recipes.slice(1,3);
 let delay,swipe,block=0;
 const start=()=>{clearTimeout(delay);if(!reduced.matches)delay=setTimeout(()=>showFolder(b),330)};
 function stop(){clearTimeout(delay);if(cycle?.b===b)endCycle()}
 b.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch")start()});
 b.addEventListener("pointerleave",ev=>{if(ev.pointerType!=="touch")stop()});
 b.addEventListener("focus",()=>{if(b.matches(":focus-visible"))start()});
 b.addEventListener("blur",stop);
 b.addEventListener("pointerdown",ev=>{if(ev.pointerType==="touch")swipe=[ev.clientX,ev.clientY]});
 b.addEventListener("pointercancel",()=>swipe=null);
 b.addEventListener("pointerup",ev=>{
 if(!swipe||!enabled("folders")||b.closest(".show-variety"))return;
 const dx=ev.clientX-swipe[0],dy=ev.clientY-swipe[1];swipe=null;
 if(Math.abs(dx)>26&&Math.abs(dx)>Math.abs(dy)*1.4){
 block=performance.now()+500;
 const len=b.labItems.length,prev=cycle?.b===b?cycle.index:dx<0?-1:0;
 showFolder(b,(prev+(dx<0?1:-1)+len)%len,false)
 }
 });
 b.addEventListener("click",ev=>{if(ev.detail&&performance.now()<block){ev.preventDefault();ev.stopImmediatePropagation()}else stop()},true);
};
for(const id of ["surfaceDialog","materialPresetDialog"])q("#"+id).addEventListener("close",endCycle);
document.addEventListener("click",ev=>{if(ev.target.closest(".coverToggle"))endCycle()});
const dataByCard=new WeakMap(),picker=el("select","mapPeek");
const kinds=["Lit","Normal","Height","Roughness"];
picker.setAttribute("aria-label","Quick add preview map");picker.title="Layer preview only";
for(const kind of kinds)picker.add(new Option(kind,kind));
let mode="Lit";
picker.onchange=()=>setMap(picker.value);
function syncControl(){
 const h=q(".studioQuick h3");if(!h)return;
 if(!q("span",h)&&h.firstChild?.nodeType===3){const title=el("span","");title.textContent="Quick add";h.firstChild.replaceWith(title)}
 if(h.lastElementChild!==picker)h.append(picker);
 h.classList.toggle("inspecting",mode!=="Lit")
}
function setMap(kind){
 mode=kind;picker.value=kind;syncControl();
 for(const c of document.querySelectorAll(".studioQuick canvas")){
  const info=dataByCard.get(c);if(!info)continue;
  if(kind==="Lit"){if(info.restore)c.getContext("2d").putImageData(info.restore,0,0);info.restore=null}
  else draw(c,info,kind);
 }
 if(kind==="Lit")window.lightAgain?.()
}
function draw(canvas,info,kind){
 const ctx=canvas.getContext("2d");
 if(!info.restore)info.restore=ctx.getImageData(0,0,176,176);
 if(!info[kind]){
 const out=ctx.createImageData(176,176),dst=out.data,source=info.raw;
 for(let k=0;k<176*176;k++){
 const j=k*4,i=k*5;
 if(kind==="Normal"){
 const nx=(source[i]-128)/127,ny=(source[i+1]-128)/127;
 dst[j]=255-source[i];dst[j+1]=source[i+1];dst[j+2]=128+127*Math.sqrt(Math.max(0,1-nx*nx-ny*ny))
 }else dst[j]=dst[j+1]=dst[j+2]=source[i+(kind==="Height"?2:3)];
 dst[j+3]=source[i+4]
 }
 info[kind]=out
 }
 ctx.putImageData(info[kind],0,0)
}
window.canvasInMap=c=>(mode!=="Lit"||!!c.parentElement?.dataset.channel)&&dataByCard.has(c);
window.cardField=(canvas,packet,w)=>{
 const {data,heights,left,top,side}=packet;if(!heights)return;
 const raw=new Uint8ClampedArray(176*176*5);let min=Infinity,max=-Infinity;
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
 const i=(y+top)*w+left+x;if(!data[i*8+3])continue;
 min=Math.min(min,heights[i]);max=Math.max(max,heights[i])
 }
 for(let y=0;y<176;y++)for(let x=0;x<176;x++){
 const i=(top+Math.floor((y+.5)*side/176))*w+left+Math.floor((x+.5)*side/176),j=(y*176+x)*5;
 raw[j]=data[i*8+4];raw[j+1]=data[i*8+5];raw[j+2]=max>min?255*(heights[i]-min)/(max-min):128;
 raw[j+3]=data[i*8+6];raw[j+4]=data[i*8+3]
 }
 const info={raw};dataByCard.set(canvas,info);
 queueMicrotask(()=>{if(!canvas.isConnected)return;syncControl();if(mode!=="Lit")draw(canvas,info,mode)})
};
const quick=q(".studioQuick");
const hints=["Lit","Normal","Height","Roughness"];
quick.addEventListener("pointermove",ev=>{
 if(ev.pointerType==="touch"||!enabled("maps")||mode!=="Lit"||!ev.shiftKey)return;
 const b=ev.target.closest("button"),c=b&&q("canvas",b);
 if(!c||!dataByCard.has(c))return;
 const r=c.getBoundingClientRect(),i=Math.min(3,Math.max(1,Math.floor((ev.clientX-r.left)/r.width*3)+1));
 draw(c,dataByCard.get(c),hints[i]);b.dataset.channel=hints[i]
});
function release(){
 for(const b of quick.querySelectorAll("[data-channel]")){
 delete b.dataset.channel;
 const c=q("canvas",b),info=dataByCard.get(c);
 if(mode==="Lit"&&info?.restore){c.getContext("2d").putImageData(info.restore,0,0);info.restore=null;window.lightAgain?.()}
 }
}
quick.addEventListener("pointerout",ev=>{const b=ev.target.closest("[data-channel]");if(b&&!b.contains(ev.relatedTarget))release()});
window.addEventListener("keyup",ev=>{if(ev.key==="Shift")release()});window.addEventListener("blur",release);
new MutationObserver(()=>{if(!quick.children.length){mode="Lit";picker.value=mode}}).observe(quick,{childList:true});
function loading(c){
 if(!enabled("resolve")||reduced.matches||c.dataset.rendered||!c.parentElement)return;
 const ctx=c.getContext("2d");
 if(!c.closest(".studioQuick")&&source.width)ctx.drawImage(source,0,0,c.width,c.height);
 const tmp=el("canvas","");tmp.width=tmp.height=12;
 tmp.getContext("2d").drawImage(c,0,0,12,12);
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(tmp,0,0,c.width,c.height);ctx.restore();
 c.classList.add("unresolved")
}
function resolve(c){
 if(!c.classList.contains("unresolved"))return;
 c.classList.remove("unresolved");
 if(!enabled("resolve")||reduced.matches||!c.offsetWidth||c.dataset.rendered!=="lit")return;
 const temp=el("canvas","detailPass"),width=c.offsetWidth,height=c.offsetHeight;
 temp.setAttribute("aria-hidden","true");temp.style.width=width+"px";temp.style.height=height+"px";
 c.parentElement.append(temp);let level=0;
 const start=performance.now();
 function refine(now){
 if(!c.isConnected||now-start>=240||!enabled("resolve")){temp.remove();return}
 const next=Math.min(3,Math.floor((now-start)/60));
 if(next>=level){level=next+1;temp.width=temp.height=12<<next;temp.getContext("2d").drawImage(c,0,0,temp.width,temp.height)}
 temp.style.opacity=String(Math.max(0,.9-(now-start)/235));requestAnimationFrame(refine)
 }
 refine(start)
}
const monitor=new MutationObserver(changes=>{
 for(const change of changes){
 if(change.type==="attributes"){resolve(change.target);continue}
 for(const n of change.addedNodes)if(n.nodeType===1){
 if(n.matches("canvas:not(.detailPass)"))loading(n);
 else for(const c of n.querySelectorAll("canvas:not(.detailPass)"))loading(c)
 }
 }
});
for(const root of [quick,q("#layerDialog")])monitor.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["data-rendered"]});
refresh();
})();
;(()=>{
const paths={
 Edit:"M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4",
 Replace:"M3 7h17l-4-4M21 17H4l4 4",
 Transform:"M3 3h5v5H3zM16 3h5v5h-5zM3 16h5v5H3zM16 16h5v5h-5zM8 5.5h8M8 18.5h8M5.5 8v8M18.5 8v8",
 Duplicate:"M9 9h12v12H9zM15 6V3H3v12h3",
 Delete:"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
 Cancel:"M6 6l12 12M6 18 18 6",Done:"m4 12 5 5L20 6",
 Up:"M12 20V4m-7 7 7-7 7 7",Down:"M12 4v16m-7-7 7 7 7-7",
 Add:"M4 12h16M12 4v16",Place:"M3 3h14v14H3zM7 21h14V7M7 10h6M10 7v6",
 Grip:"M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1"
};
function icon(b,key){
 if(!b||b.querySelector('svg')||!paths[key])return;
 b.classList.add('labAction');
 b.insertAdjacentHTML("afterbegin",'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>');
}
for(const [id,key] of Object.entries({editMaterial:"Edit",editWall:"Edit",replaceMaterial:"Replace",placeCanvas:"Transform",layerDuplicate:"Duplicate",layerRemove:"Delete",layerDown:"Up",layerUp:"Down",endTransform:"Done",placeMaterial:"Place",layerAdd:"Add",deleteMaterialPreset:"Delete",panelApply:"Done"})){
 const b=document.getElementById(id);if(!b)continue;
 if(/^[+↑↓]/.test(b.textContent))b.textContent=b.textContent.slice(1).trim();
 icon(b,key);
}
const menu=document.querySelector(".studioMenu");
new MutationObserver(()=>menu.querySelectorAll("button").forEach(b=>{
 const label=b.textContent;icon(b,label==="Move up"?"Up":label==="Move down"?"Down":label)
})).observe(menu,{childList:true});
const list=document.getElementById("layerList"),grid=list.closest(".settings-grid");
let drag=null,raf;
function commit(from,to,focus){
 if(from===to||!gen.layers[from]||!gen.layers[to])return;
 const selected=gen.layers[selectedLayer],item=gen.layers.splice(from,1)[0];
 gen.layers.splice(to,0,item);
 selectedLayer=gen.layers.indexOf(selected);
 refreshLayers();genChange();
 if(focus)queueMicrotask(()=>list.children[list.children.length-1-to]?.querySelector(".labGrip")?.focus());
}
function grips(){
 if(drag)finish(false);
 const rows=[...list.children];
 rows.forEach((row,i)=>{
 if(row.querySelector(".labGrip"))return;
 const grip=document.createElement("button"),name=row.querySelector("strong").textContent;
 grip.type="button";grip.className="labGrip";grip.disabled=rows.length<2;
 grip.title="Drag to reorder · ↑ ↓ to move";grip.setAttribute("aria-label","Move "+name+", "+(i+1)+" of "+rows.length);
 icon(grip,"Grip");row.append(grip);
 grip.onkeydown=e=>{
 if(!["ArrowUp","ArrowDown"].includes(e.key)||drag)return;
 e.stopPropagation();e.preventDefault();const from=rows.length-1-i;
 commit(from,from+(e.key==="ArrowUp"?1:-1),true);
 };
 grip.onpointerdown=e=>{
 if(drag||e.button!==0||!e.isPrimary||grip.disabled)return;
 e.preventDefault();grip.setPointerCapture(e.pointerId);
 const box=row.getBoundingClientRect();
 drag={rows,row,i,target:i,id:e.pointerId,y:e.clientY,offset:e.clientY-box.top,pitch:rows[1].offsetTop-rows[0].offsetTop};
 row.classList.add("labLift");tick();
 };
 grip.onpointermove=e=>{if(drag?.id===e.pointerId)drag.y=e.clientY};
 grip.onpointerup=e=>{if(drag?.id===e.pointerId){drag.y=e.clientY;position();finish(true)}};
 grip.onlostpointercapture=grip.onpointercancel=e=>{if(drag?.id===e.pointerId)finish(false)};
 });
}
function position(){
 const d=drag,n=d.rows.length;
 const top=list.getBoundingClientRect().top;
 const y=Math.max(0,Math.min(d.y-top-d.offset,(n-1)*d.pitch));
 d.target=Math.round(y/d.pitch);
 d.rows.forEach((r,j)=>{
 const dy=j===d.i?y-d.i*d.pitch:j>d.i&&j<=d.target?-d.pitch:j<d.i&&j>=d.target?d.pitch:0;
 r.style.translate="0 "+dy+"px";
 });
}
function tick(){
 const r=grid.getBoundingClientRect(),y=drag.y;
 if(y<r.top+48)grid.scrollTop-=Math.min(13,(r.top+48-y)*.25);
 else if(y>r.bottom-48)grid.scrollTop+=Math.min(13,(y-r.bottom+48)*.25);
 position();raf=requestAnimationFrame(tick);
}
function finish(save){
 if(!drag)return;
 const d=drag;drag=null;cancelAnimationFrame(raf);
 d.row.classList.remove("labLift");d.rows.forEach(r=>r.style.removeProperty("translate"));
 if(save)commit(d.rows.length-1-d.i,d.rows.length-1-d.target,false);
}
window.addEventListener("keydown",e=>{if(drag&&e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();finish(false)}},true);
window.addEventListener("blur",()=>finish(false));
new MutationObserver(grips).observe(list,{childList:true});grips();
})();

;(()=>{
 const tabs=document.querySelector(".viewbar .tabs"),preview=$("previews"),texture=tabs.querySelector('[data-view=converted]');
 for(const b of tabs.querySelectorAll('[data-view=compare],[data-view=source]'))b.hidden=true;
 texture.textContent="Texture";
 const choose=document.createElement("select");choose.id="textureDisplay";
 choose.setAttribute("aria-label","Texture preview");
 choose.add(new Option("Base color","converted"));
 for(const opt of $("mapSelector").options)choose.add(opt.cloneNode(true));
 const inspect=document.createElement("optgroup");inspect.label="Inspect";
 inspect.append(new Option("Source","source"),new Option("Compare","compare"));choose.append(inspect);tabs.after(choose);
 const shading=$("previewMode"),mode=shading.cloneNode(true),summary=document.createElement("span");
 mode.id="viewportShading";
 mode.setAttribute("aria-label","3D shading or map");
 mode.querySelector('[value=lit]').textContent="Lit material";
 summary.id="viewportInfo";
 choose.after(mode,summary);
 function updateInfo(){
   const three=preview.dataset.view==="three";
   mode.hidden=summary.hidden=!three;
   if(!three)return;
   mode.value=shading.value;
   const geometry=$("meshSelect").selectedOptions[0]?.textContent;
   const relief=$("previewUse_height").checked && +$("meshDisplacement").value ?
     $("meshReliefMode").selectedOptions[0].textContent+" "+$("meshDisplacement").value : "Flat";
   const items=[geometry,$("meshRepeat").value+"×",relief];
   if($("meshWire").checked)items.push("Wireframe");
   const text=items.join("  ·  ");
   if(summary.textContent!==text)summary.textContent=text;
   mode.title=mode.selectedOptions[0]?.textContent+" · "+text;
 }
 mode.onchange=()=>{
   shading.value=mode.value;
   shading.dispatchEvent(new Event("change",{bubbles:true}));
 };
 for(const id of ["previewMode","meshSelect","meshReliefMode","meshRepeat","meshDisplacement","meshWire","previewUse_height"])
   for(const event of ["input","change"])$(id).addEventListener(event,updateInfo);
 new MutationObserver(updateInfo).observe($("previewStatus"),{childList:true});
 let last="converted";
 function sync(){
  const view=preview.dataset.view;
  updateInfo();
  choose.hidden=view==="three";
  if(view!=="three"){
   choose.value=view==="map"?mapTab:view;
   if (!mapReturnView) last=choose.value;
   if(texture.getAttribute("aria-pressed")!=="true")texture.setAttribute("aria-pressed","true");
  }
 }
 function show(key){
  mapReturnView=null;
  if(["source","compare","converted"].includes(key))selectView(key);
  else {setMapTabUI(key);selectView("map")}
  sync();
 }
 choose.onchange=()=>show(choose.value);
 texture.addEventListener("click",ev=>{
   ev.stopImmediatePropagation();
   show(preview.dataset.view==="three"?last:"converted");
 },true);
 new MutationObserver(sync).observe(preview,{attributes:true,attributeFilter:["data-view"]});
 editorEvents.addEventListener("output-drawn",sync);
 sync();
})();
