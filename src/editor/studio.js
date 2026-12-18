(()=>{
const summaryNode=document.getElementById("summary");
new MutationObserver(()=>{let txt=summaryNode.textContent.replace(/^(\d+)\s+[^\d\s]+\s+(\d+)\s+[^\d\s]+\s+/,"$1×$2 · ");if(compactMedia.matches)txt=txt.replace(/^(\d+)×\1 /,"$1 px ").replace("Fixed palette","Palette");if(txt!==summaryNode.textContent)summaryNode.textContent=txt}).observe(summaryNode,{childList:true});
summaryNode.textContent=summaryNode.textContent;
const q=s=>document.querySelector(s), grid=q(".settings-grid"), dock=q(".dock"), make=$("panel-generate");
const elem=(tag,cls,txt)=>{const n=document.createElement(tag);n.className=cls;if(txt)n.textContent=txt;return n};
const btn=(txt,fn,cls="")=>{const b=elem("button",cls,txt); b.type="button";b.onclick=fn;return b};
const old=k=>q('.dock [data-panel="'+k+'"]'), colors={palette:"Palette",adjust:"Adjust",dither:"Dither",fx:"FX"},size={resize:"Resize",texture:"Tile"};
let lastColor="palette",lastSize="resize",lastMake="material";
const destinations={generate:["Make","M3 6h18v12H3zM3 10h18M3 14h18M9 6v4m6 0v4m-6 0v4"],layers:["Layers","m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"],color:["Color","M12 3a9 9 0 0 0 0 18c4 0-1-5 4-5 8 0 6-13-4-13ZM7 12h.1M10 8h.1M15 8h.1M17 12h.1"],maps:["Maps","M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],size:["Size & tile","M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M8 8h8v8H8z"]};
function go(k){
 if(k==="layers"||k==="generate"){selectPanel("generate");setGenPage(k==="layers"?"layers":lastMake)}
 else selectPanel(k==="color"?lastColor:k==="size"?lastSize:k);
 sync();
}
for(const [k,[name,path]] of Object.entries(destinations)){
 const b=btn(name,()=>go(k),"studioDest"); b.dataset.dest=k;
 b.insertAdjacentHTML('afterbegin','<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>');
 dock.append(b);
}
function tabs(labels){
 const wrap=elem("div","studioTabs");
 for(const [k,v] of Object.entries(labels)){const b=btn(v,()=>go(k));b.dataset.sub=k;wrap.append(b)}
 return wrap
}
const sub=elem("div","studioSub"), colorTabs=tabs(colors), sizeTabs=tabs(size);
sub.append(colorTabs,sizeTabs);grid.prepend(sub);
const layerHead=elem("div","studioHead"),actions=elem("div","studioActions");
layerHead.append(elem("h2","","Layers"),actions);make.prepend(layerHead);
const quick=elem("div","studioQuick");
$("layerStack").append(quick);
$("layerEmpty").hidden=true;
let preview=null,recipe="", stackWorker=null, stackStamp="", lastList;
const thumbCache=new Map();
function stackThumbs(visible){
 const head=$("layerList").firstElementChild;
 if(!visible||!head||!genActive){stackWorker?.stop();stackWorker=null;stackStamp="";return}
 const base=validateGenerator({...gen,layers:[]}),stamp=JSON.stringify(base);
 if(stackStamp===stamp&&head===lastList)return;
 lastList=head;stackStamp=stamp;stackWorker?.stop();
 stackWorker=layerGallerySession(base,{has:()=>false,set:()=>{}});
 for(const [index,row] of Array.from($("layerList").children).entries()){
  const l=gen.layers[gen.layers.length-1-index],dot=row.querySelector(".layer-color-dot, .studioThumb");
  if(!dot||!l||l.type==="placed")continue;
  const c=elem("canvas","studioThumb");c.width=c.height=48;c.style.background=l.color;
  c.title=l.name+" on base material";dot.replaceWith(c);
  const key=stamp+JSON.stringify(l);
  if(thumbCache.has(key)){c.getContext("2d").drawImage(thumbCache.get(key),0,0,48,48);continue}
  const host=elem("div",""),tmp=elem("canvas","");host.append(tmp,elem("span",""));
  const observer=new MutationObserver(()=>{observer.disconnect();if(tmp.dataset.rendered!=="lit")return;
   c.getContext("2d").drawImage(tmp,0,0,48,48);
   if(thumbCache.size>=32)thumbCache.delete(thumbCache.keys().next().value);thumbCache.set(key,c);
  });
  observer.observe(tmp,{attributes:true,attributeFilter:["data-rendered"]});
  stackWorker.paint({canvas:tmp,layer:{...l,enabled:true}},()=>c.isConnected);
 }
}
// Keep one mounted set, including its lighting and map data, across inspector changes.
const quickDone=new MutationObserver(()=>{
 if(quick.querySelector("button canvas:not(.detailPass):not([data-rendered])"))return;
 quickDone.disconnect();
 preview?.stop();preview=null;
});
function previews(show){
 if(!show)return;
 quick.hidden=gen.layers.length>=MAX_SURFACE_LAYERS||!genActive;
 if(quick.hidden)return;
 const base=validateGenerator(gen),key=JSON.stringify([base,layerSerial]);
 if(key===recipe){window.lightMissing?.();return}
 recipe=key;quickDone.disconnect();preview?.stop();preview=layerGallerySession(base,new Map());
 const cards=elem("div","studioCards");
 if(!quick.firstElementChild)quick.append(elem("h3","","Quick add"),cards);
 else quick.lastElementChild.replaceWith(cards);
 quickDone.observe(cards,{attributes:true,subtree:true,attributeFilter:["data-rendered"]});
 for(const type of ["ivy","moss","cracks","paint","rust","rain"]){
  const l=proposedLayer(type,layerPatternValue(type,"",true,gen.type),layerSerial+1);
  const card=btn("",()=>{if(gen.layers.length>=MAX_SURFACE_LAYERS)return;historyCommit();layerSerial=l.id;gen.layers.push(l);openLayer(gen.layers.length-1);genChange()});
  const canvas=elem("canvas","");canvas.width=canvas.height=96;
  if(source.width)canvas.getContext("2d").drawImage(source,0,0,96,96);
  card.append(canvas,elem("span","",l.name));cards.append(card);
  preview.paint({canvas,layer:l},()=>card.isConnected);
 }
}
const more=elem("dialog","studioMenu");document.body.append(more);
more.addEventListener("click",ev=>{if(ev.target===more)more.close()});
function arrange(){
 for(const row of $("layerList").children){
 if(row.querySelector(".studioMore"))continue;
 const extras=Array.from(row.children).slice(2);
 for(const b of extras)b.hidden=true;
 const button=btn("•••",()=>{
  const name=row.querySelector("strong").textContent;
  const inner=elem("div","");inner.append(elem("h3","",name));
  extras.forEach((b,i)=>{const action=btn(["Move up","Move down","Duplicate","Delete"][i],()=>{more.close();b.click()}); action.disabled=b.disabled;inner.append(action)});
  inner.append(btn("Cancel",()=>more.close()));more.replaceChildren(inner);more.showModal();
 },"studioMore");button.setAttribute("aria-label","Actions for "+row.querySelector("strong").textContent);row.append(button);
 }
}
new MutationObserver(arrange).observe($("layerList"),{childList:true});arrange();
const lookGrid=elem("div","studioCards looks"),methodGrid=elem("div","studioCards methods");
q('[data-palette-pane="edit"]').append(lookGrid);
$("ditherControls").append(methodGrid);
function samples(){
 const fixed=activePanel==="palette";lookGrid.hidden=fixed&&e.mode.value==="palette"&&e.palette.value==="custom";
 if(!fixed&&activePanel!=="dither")return;
 const box=fixed?lookGrid:methodGrid;
 if(!e.before.width||!e.before.height||(!fixed&&e.mode.value==="full"))return;
 const keys=fixed?["industrial","earth","green","noir"]:["bayer4","cluster","noise","diffusion","atkinson","sierra"];
 const config=getConfig();
 if(!box.children.length)for(const key of keys){
  const label=(fixed?e.palette:e.ditherMode).querySelector('[value="'+key+'"]').textContent;
  const card=btn("",()=>{
   if(fixed)choosePalette(key);
   else {e.ditherMode.value=key;e.ditherMode.dispatchEvent(new Event("input",{bubbles:true}));}
   samples();
  });
  card.dataset.key=key;
  const canvas=elem("canvas","");canvas.width=fixed?144:54;canvas.height=fixed?66:30;
  card.append(canvas,elem("span","",label));
  if(fixed){const bar=elem("i","");bar.style.background=paletteStrip(palettes[key]);canvas.after(bar)}
  box.append(card);
 }
 for(const card of box.children){
  const key=card.dataset.key,canvas=card.firstChild,w=canvas.width,h=canvas.height,c=canvas.getContext("2d",{willReadFrequently:true});
  const scale=fixed?Math.min(e.before.width/w,e.before.height/h):Math.min(1,e.before.width/w,e.before.height/h);
  c.clearRect(0,0,w,h);
  c.drawImage(e.before,(e.before.width-w*scale)/2,(e.before.height-h*scale)/2,w*scale,h*scale,0,0,w,h);
  const im=c.getImageData(0,0,w,h);
  process(im.data,w,h,fixed?{...config,mode:"palette"}:{...config,method:key},fixed?parsePalette(palettes[key].join(" ")):getPalette());
  c.putImageData(im,0,0);
  card.setAttribute("aria-pressed",String(fixed?e.mode.value==="palette"&&e.palette.value===key:e.ditherMode.value===key));
 }
}
let sampleTimer;
function sampleLater(){clearTimeout(sampleTimer);sampleTimer=setTimeout(samples,110)}
editorEvents.addEventListener("output-drawn",sampleLater);
function openPaletteHere(){const back=activePanel;go("palette");$("paletteDialog").addEventListener("close",()=>go(back),{once:true});$("browsePalettes").click()}
const modes=elem("div","studioTabs");
for(const [key,title] of Object.entries({rgb:"RGB",mono:"Grey",fixed:"Palettes"}))modes.append(btn(title,()=>key==="fixed"?openPaletteHere():choosePalette(key)));
$("ditherBypass").append(modes);
const histogram=elem("canvas","studioGraph");histogram.width=512;histogram.height=112;
histogram.setAttribute("aria-label","Luminance of texture output");
$("panel-adjust").querySelector(".gen-top").after(histogram);
const sampler=elem("canvas","");sampler.width=sampler.height=128;
function chart(){
 if(activePanel!=="adjust"||!e.after.width)return;
 const c=sampler.getContext("2d",{willReadFrequently:true});c.clearRect(0,0,128,128);c.drawImage(e.after,0,0,128,128);
 const a=c.getImageData(0,0,128,128).data,bins=new Float32Array(128);
 for(let i=0;i<a.length;i+=4)if(a[i+3])bins[Math.min(127,(a[i]*.2126+a[i+1]*.7152+a[i+2]*.0722)/2|0)]++;
 const ctx=histogram.getContext("2d"),max=Math.max(1,...bins);ctx.clearRect(0,0,512,112);
 ctx.fillStyle="#303134"; for(let i=1;i<4;i++)ctx.fillRect(i*128,0,1,112);
 ctx.fillStyle="#bbbcbf";bins.forEach((n,i)=>ctx.fillRect(i*4,112,4,-104*Math.sqrt(n/max)));
}
editorEvents.addEventListener("output-drawn",chart);
const band=btn("",()=>go("palette"),"studioBand");band.title="Edit output colors";band.setAttribute("aria-label",band.title);sub.append(band);
function strip(){
 const fixed=e.mode.value==="palette";
 const list=fixed?(e.palette.value==="custom"?customColors:palettes[e.palette.value]):currentPalette.slice(0,12).map(([n])=>n.toString(16).padStart(6,"0"));
 band.hidden=activePanel==="palette"||!colors[activePanel]||!list?.length;
 if(!band.hidden){const chip=elem("i","");chip.style.background=paletteStrip(list);band.replaceChildren(chip,document.createTextNode(outputColorMode()))}
}
new MutationObserver(strip).observe($("swatches"),{childList:true});
function sync(){
 const k=activePanel;
 if(colors[k])lastColor=k;if(size[k])lastSize=k;
 if(k==="generate"&&genPage!=="layers")lastMake=genPage;
 const dest=colors[k]?"color":size[k]?"size":k==="generate"&&genPage==="layers"?"layers":k;
 const layers=dest==="layers";
 make.classList.toggle("studioLayers",layers);
 if(layers&&$("genTabTools").parentElement!==actions)actions.append($("genTabTools"));
 else if(!layers&&$("genTabTools").parentElement===actions)q(".make-header .gen-tabs").append($("genTabTools"));
 for(const b of dock.querySelectorAll(".studioDest")){
 const name=b.dataset.dest;
 b.setAttribute("aria-pressed",String(name===dest));
 const summary=name==="layers"?gen.layers.map(l=>l.name).join(" · "):(name==="color"?Object.keys(colors):name==="size"?Object.keys(size):name==="layers"?[]:[name]).map(id=>id==="generate"?old(id)?.dataset.summary?.split(" · ").filter(v=>!gen.layers.some(l=>v===l.name||v===l.name+" (hidden)")).join(" · "):old(id)?.dataset.summary).filter(Boolean).join(" · ");
 b.dataset.summary=summary;if(summary)b.setAttribute("aria-description",summary);else b.removeAttribute("aria-description");b.toggleAttribute("data-changes",!!summary);
 }
 sub.hidden=!colors[k]&&!size[k];colorTabs.hidden=!colors[k];sizeTabs.hidden=!size[k];
 for(const b of sub.querySelectorAll("[data-sub]"))b.setAttribute("aria-pressed",String(b.dataset.sub===k));
 stackThumbs(layers&&!editingLayer);previews(layers&&!editingLayer);strip();chart();sampleLater();
}
let tick=0;const trigger=()=>{if(!tick)tick=requestAnimationFrame(()=>{tick=0;sync()})};
const watch=new MutationObserver(trigger);
for(const el of document.querySelectorAll("[data-inspector], [data-gen-page], #layerStack, .dock [data-panel]"))watch.observe(el,{attributes:true,attributeFilter:["hidden","aria-pressed","data-summary"]});
watch.observe($("layerList"),{childList:true});
for(const b of dock.querySelectorAll('.studioDest')){
 b.addEventListener("pointerenter",ev=>{if(ev.pointerType==="mouse")showDockChanges(b)});
 b.addEventListener("focus",()=>{if(b.matches(":focus-visible"))showDockChanges(b)});
 for(const ev of ["blur","pointerleave","click"])b.addEventListener(ev,hideDockChanges);
}
q(".make-header h2").textContent="Make";
q("#panel-adjust h2").textContent="Adjust";
q("#panel-texture h2").textContent="Tile";
q("#panel-fx h2").textContent="Texture FX";
$("layerAdd").textContent="+ Add layer";
$("placeMaterial").textContent="+ Place material";
$("layerCount").parentElement.firstChild.textContent="Stack ";
q(".layer-base").onclick=()=>{lastMake="material";go("generate")};
q(".layer-base").setAttribute("role","button");q(".layer-base").tabIndex=0;
q(".layer-base").onkeydown=ev=>{if(["Enter"," "].includes(ev.key)){ev.preventDefault();go("generate")}};
sync();
})();
