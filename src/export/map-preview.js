"use strict";

// Only retain a single reduced animation. Its frame times and sheet packing
// come from the full export plan, even when previewing a later page.
let mapProof=null,proofTimer;
function clearMapProof(keepStrip=false){
  clearTimeout(proofTimer);
  if(!mapProof)return;
  mapProof.worker?.terminate();
  cancelAnimationFrame(mapProof.raf);
  $("proofPlay").onclick=$("proofSheet").onclick=$("proofFrame").oninput=null;
  if(!keepStrip)$("proofMaps").replaceChildren();
  $("proof3D").onclick=null;
  mapProof=null;
}
function scheduleMapProof(){
  clearTimeout(proofTimer);
  if(!$("exportDialog").open || imageExportKind!=="maps")return clearMapProof();
  proofTimer=setTimeout(refreshMapProof,100);
}
function proofBytes(n){
  return n>=1048576?(n/1048576).toFixed(1)+" MB":Math.max(1,Math.round(n/1024))+" KB";
}
function proofImage(kind,maps){
  return kind==="albedo"?result:getMapCanvas(maps,kind,kind==="lit");
}
function paintProof(source){
  const canvas=$("proofCanvas"),scale=Math.min(1,720/Math.max(source.width,source.height));
  canvas.width=Math.max(1,Math.round(source.width*scale));
  canvas.height=Math.max(1,Math.round(source.height*scale));
  canvas.getContext("2d").drawImage(source,0,0,canvas.width,canvas.height);
}
function showProofFrame(state){
  const {plan,frames,grid,index}=state;
  if(!frames.length)return;
  const perPage=plan.cols*plan.rows;
  const pos=grid?Math.floor(index/perPage):index;
  const slider=$("proofFrame");
  slider.max=grid?plan.pages-1:plan.count-1;
  slider.disabled=grid && plan.pages===1;
  slider.value=pos;
  slider.setAttribute("aria-label",grid?"Sheet page":"Preview frame");
  $("proofCounter").textContent=(grid?"Page ":"")+(pos+1)+" / "+(grid?plan.pages:plan.count);
  $("proofSheet").textContent=grid?"Frame":"Grid";
  $("proofPlay").textContent=state.playing?"Pause":"Play";
  if(!grid){
    paintProof(frames[index] || frames[0]);
    return;
  }
  const canvas=$("proofCanvas");
  const size=Math.floor(720/Math.max(plan.cols,plan.rows));
  canvas.width=size*plan.cols;canvas.height=size*plan.rows;
  const ctx=canvas.getContext("2d");
  for(let i=0;i<perPage;i++){
    const frame=frames[pos*perPage+i];
    if(frame)ctx.drawImage(frame,i%plan.cols*size,Math.floor(i/plan.cols)*size,size,size);
  }
}
function playProof(state,play){
  cancelAnimationFrame(state.raf);
  state.playing=play;
  if(play){
    state.grid=false;
    if(state.index===state.plan.count-1)state.index=0;
    const start=performance.now(),offset=state.index;
    function tick(now){
      if(mapProof!==state || !state.playing)return;
      const frame=offset+Math.floor(Math.max(0,now-start)*state.plan.fps/1000);
      if(frame>=state.plan.count && state.plan.loop===false){
        state.index=state.plan.count-1;
        return playProof(state,false);
      }
      const next=frame%state.plan.count;
      if(state.index!==next){state.index=next;showProofFrame(state);}
      state.raf=requestAnimationFrame(tick);
    }
    state.raf=requestAnimationFrame(tick);
  }
  showProofFrame(state);
}
function proofMessage(text){
  $("proofMessage").textContent=text;
  $("proofMessage").hidden=!text;
}
function proofFailure(state,error){
  if(state!==mapProof)return;
  state.worker?.terminate();
  proofMessage(error.message || "Preview unavailable");
  $("proofMeta").textContent="";
}
function proofScene(kinds){
  const mask=Object.fromEntries(previewKinds.map(id=>[id,kinds.includes(id)]));
  const motion=genActive && motionKind(projectGenerator());
  const floor=motion ? motion==="water" : meshState.type==="floorPlane";
  const eye=floor?[1.45,3.9,3.4]:[2.3,1.15,5];
  const x=floor?2.18:1.99,y=x*.75;
  return {floor,mask,light:currentLighting(true),
    post:renderPostOptions({transparent:true,color:"#000000"}),
    camera:{eye,orthoDirection:unit(eye),mvp:matMultiply(orthographic(-x,x,-y,y,.05,16),lookAt(eye))}};
}
function renderProofScene(scene,maps,rgba,size){
  const {floor,mask,light}=scene;
  const live=previewMaterialFromMaps(maps,rgba),materials={main:live};
  const depth=mask.height?meshState.displacement:0;
  const plane=makeMesh(floor?"floorPlane":"plane",depth?24:1,depth?materials:null,1,previewPlaneAspect(live));
  const mesh=displaceMesh(plane,materials,depth,1,mask.normal?light.normalInfluence:0);
  const saved=visibilityCache;
  try{
    return drawMesh({render:true,bake:{...scene,live,mesh,light:{...light}},
      width:size,height:size*.75,post:true,skybox:false,transparent:true});
  }finally{visibilityCache=saved;}
}

// Keep existing buttons in place so keyboard focus and scroll survive edits.
function updateProofStrip(state){
  const strip=$("proofMaps"),previews=new Map();
  const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timing={duration:190,easing:"cubic-bezier(.2,.8,.3,1)"};
  const collapsed={flexBasis:"0px",opacity:0,transform:"scale(.82)",paddingInline:"0px",marginRight:"-6px"};
  for(const button of [...strip.children]){
    if(button.inert || state.kinds.includes(button.dataset.map))continue;
    button.inert=true;
    button.onclick=null;
    if(motion)button.animate([{},collapsed],{...timing,fill:"forwards"}).onfinish=()=>{
      button.remove();
      strip.hidden=!strip.childElementCount;
    };
    else button.remove();
  }
  strip.hidden=!strip.childElementCount && !state.kinds.length;
  for(const [order,id] of state.kinds.entries()){
    let button=strip.querySelector('[data-map="'+id+'"]:not([inert])');
    if(!button){
      button=document.createElement("button");
      const label=$("exportUse_"+id).nextElementSibling.textContent;
      button.type="button";
      button.dataset.map=id;
      button.title="Preview "+label;
      button.append(document.createElement("canvas"),label);
      const next=[...strip.children].find(b=>state.kinds.indexOf(b.dataset.map)>order);
      strip.insertBefore(button,next || null);
      if(motion)button.animate([collapsed,{}],timing);
    }
    const thumb=button.firstChild;
    thumb.width=thumb.height=96;
    const source=proofImage(id,state.maps);
    thumb.getContext("2d").drawImage(source,0,0,96,96);
    previews.set(id,thumb);
    if(id===state.kind && !state.combined)paintProof(source);
    button.setAttribute("aria-pressed",String(!state.combined && id===state.kind));
    button.onclick=()=>{
      if(!state.combined && id===state.kind)return;
      state.kind=id;
      state.combined=false;
      refreshMapProof();
    };
  }
  return previews;
}

async function refreshMapProof(){
  if(!$("exportDialog").open || imageExportKind!=="maps" || mapExportBusy)return;
  const format=$("materialFormat").value, painter=["source","sbsar"].includes(format);
  const maps=getMaps();
  if(!maps)return;
  const kinds=painter ? ["lit",...painterChannels.map(([k])=>k).filter(k=>
    (k!=="opacity" || maps.source.alpha.some(a=>a<255)) &&
    (k!=="emission" || sampleScalar(maps,k).some(Boolean)))] : selectedExportMaps();
  const plan=animationFormat()?animationPlan(kinds):null;
  const kind=kinds.includes(mapProof?.kind) && mapProof.format===format ? mapProof.kind : kinds[0];
  const canCombine=!["gif","webp"].includes(format) && kinds.some(id=>previewKinds.includes(id));
  const combined=canCombine && !!mapProof?.combined;
  // Timing changes only affect playback, so keep any frames already prepared.
  const key=JSON.stringify([format,kinds,combined,plan && {...plan,fps:undefined,loop:undefined},kind]);
  if(mapProof?.key===key && mapProof.maps===maps){
    if(plan && !plan.error && (mapProof.plan.fps!==plan.fps || mapProof.plan.loop!==plan.loop)){
      Object.assign(mapProof.plan,{fps:plan.fps,loop:plan.loop});
      if(mapProof.playing)playProof(mapProof,true);
    }
    return;
  }
  const updating=combined && mapProof?.scene && format===mapProof.format && !plan?.error;
  const resume=updating && plan && mapProof.plan?.count===plan.count;
  const paused=resume && mapProof.playing===false;
  const position=resume ? mapProof.index : 0;
  clearMapProof(true);
  const state=mapProof={format,plan,kind,kinds,maps,key,combined,paused,frames:[],index:position,grid:!!plan?.sheets && !combined};
  const meta=$("proofMeta"),toggle=$("proof3D");
  toggle.hidden=!canCombine;
  toggle.setAttribute("aria-pressed",String(combined));
  toggle.onclick=()=>{
    state.combined=!combined;
    refreshMapProof();
  };
  if(!updating)$("proofCanvas").width=1;
  $("proofSize").textContent="";
  $("proofTransport").hidden=true;
  $("proofName").textContent=combined?"Material":mapNames[kind] || (kind?"Color":"Preview");
  meta.textContent="";
  proofMessage("");
  try{
    if(kinds.includes("lit") && $("litSource").value==="scene")await prepareLinkedLighting();
    if(state!==mapProof)return;
    const previews=updateProofStrip(state);
    if(!kind || plan?.error)return proofMessage(plan?.error || "Select a map to preview");
    if(combined){
      if(!updating)proofMessage("Preparing 3D preview…");
      await loadSkybox($("skyboxPreset").value);
      if(state!==mapProof)return;
      state.scene=proofScene(kinds);
      if(!plan){
        const rgba=maps.albedo ?? result.getContext("2d").getImageData(0,0,maps.w,maps.h).data;
        paintProof(renderProofScene(state.scene,maps,rgba,480));
        proofMessage("");
      }
    }
    const [w,h]=plan?[plan.w,plan.w]:targetDimensions();
    const info=plan?.sheets ? plan.cols*w+" × "+plan.rows*w+" px / sheet" :
      plan ? w+" × "+w+" px / frame" : w+" × "+h+" px";
    const details=combined?"3D · "+kinds.filter(id=>previewKinds.includes(id)).length+" material channels":painter?"Lit preview · "+(kinds.length-1)+" channels · PNG inputs":info;
    meta.textContent=details;
    if(!plan?.format){
      const blobs=await Promise.all(kinds.filter(id=>!painter || id!=="lit").map(id=>new Promise(resolve=>previews.get(id).toBlob(resolve))));
      if(state!==mapProof)return;
      const bytes=blobs.reduce((sum,b)=>sum+(b?.size || 0),0);
      $("proofSize").textContent="Est. "+proofBytes(bytes*w*h/(96*96)*(plan?.count || 1));
    }
    if(plan)startProofWorker(state,details);
    else if(maps.w!==w || maps.h!==h)meta.textContent+=" · "+maps.w+" × "+maps.h+" px preview";
  }catch(error){proofFailure(state,error);}
}
function startProofWorker(state,details){
  const {plan,kind}=state;
  // Longer loops retain more canvases. Keep the working set bounded.
  const small=(navigator.deviceMemory || 8)<=4 || innerWidth<600;
  const cap=small?224:320;
  const w=Math.min(plan.w,cap,Math.floor(Math.sqrt((small?3:6)*1024**2/plan.count)));
  const url=URL.createObjectURL(new Blob([animationWorkerSource()],{type:"text/javascript"}));
  try{state.worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
  const worker=state.worker,meta=$("proofMeta");
  const lighting=kind==="lit" && $("litSource").value==="scene"?linkedLighting():null;
  const caption=details+" · "+w+" px preview";
  meta.textContent="Preparing preview…";
  worker.onerror=worker.onmessageerror=error=>proofFailure(state,error);
  worker.onmessage=({data})=>{
    if(mapProof!==state)return;
    try{
      if(data.error)throw Error(data.error);
      if(data.sceneFrame){
        const size=plan.count>60?240:small?320:448;
        const frame=renderProofScene(state.scene,data.maps,data.rgba,size);
        state.frames.push(frame);
        if(state.frames.length===state.index+1){paintProof(frame);proofMessage("");}
        meta.textContent="Preparing 3D preview · "+state.frames.length+" / "+plan.count;
        worker.postMessage({ready:true});
      }else if(data.litFrame){
        const c=renderLinkedTexture(data.maps,data.rgba,lighting);
        const pixels=c.getContext("2d").getImageData(0,0,w,w).data;
        worker.postMessage({pixels},[pixels.buffer]);
      }else if(data.pixels){
        const frame=document.createElement("canvas");
        frame.width=frame.height=w;
        frame.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(data.pixels.buffer),w,w),0,0);
        state.frames.push(frame);
        if(state.grid || !data.frame)showProofFrame(state);
        meta.textContent="Preparing preview · "+state.frames.length+" / "+plan.count;
      }else if(data.complete){
        worker.terminate();
        if(data.bytes)$("proofSize").textContent="Est. "+proofBytes(data.bytes*(plan.w/w)**2);
        meta.textContent=caption;
        $("proofTransport").hidden=false;
        $("proofSheet").hidden=!plan.sheets || state.combined;
        $("proofPlay").onclick=()=>playProof(state,!state.playing);
        $("proofSheet").onclick=()=>{
          state.grid=!state.grid;
          playProof(state,false);
        };
        $("proofFrame").oninput=event=>{
          state.index=+event.target.value*(state.grid?plan.cols*plan.rows:1);
          playProof(state,false);
        };
        playProof(state,!state.paused && !state.grid && !matchMedia("(prefers-reduced-motion: reduce)").matches);
      }
    }catch(error){proofFailure(state,error);}
  };
  worker.postMessage({...plan,preview:true,combined:state.combined,w,kinds:[kind],cols:1,rows:1,pages:plan.count,
    g:projectGenerator(),config:getConfig(),palette:getPalette(),tile:e.tile.checked,mapConfig:getMapConfig()});
}
