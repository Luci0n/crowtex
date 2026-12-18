"use strict";

// Build a bounded loop with the same procedural and map kernels as static
// textures. Keep all temporary settings and frames outside project history.
function motionWorkerSource() {
  return nativeWorkerSource()+"\n(()=>{\n"+generatorSource()+`
    let job;
    self.onmessage=({data})=>{
      try{
      if(data.g) job=data;
      const {w,g}=job;
      const surface=makeSurfaceBuffers(w);
      const rgba=makeProcedural({...g,previewCycle:data.cycle},w,surface);
      finishNativeJob({data:{...job,motion:true,generated:{rgba,surface}}});
      }catch(err){self.postMessage({motionError:err.message})}
    };
  })();`;
}

let motionLoop=null;
function motionKind(g) {
  if (g.type==="water") return "water";
  if ((g.type==="fixture" && g.surfacePattern==="fan") ||
      (g.type==="ceiling" && ["fan","fanTile"].includes(g.ceilingVent))) {
    const parts=materialDetails[g.type].findIndex(d=>d[7]==="fanParts");
    return g.detail?.[parts]>=3 ? "" : "fan";
  }
  return "";
}
// Retain just the current material across view switches. In-flight workers
// can finish the loop, but a hidden preview never schedules a draw.
function pauseMaterialMotion() {
  if(!motionLoop)return;
  motionLoop.paused=true;
  cancelAnimationFrame(motionLoop.raf);
}
function clearMaterialMotion() {
  if (!motionLoop) return;
  for(const worker of motionLoop.workers)worker.terminate();
  motionLoop.shadowWorker?.terminate();
  cancelAnimationFrame(motionLoop.raf);
  motionLoop=null;
}
// A lighting change invalidates the baked shadows of every frame. Keep the
// previous shadows while a worker refreshes one visible frame at a time.
function motionVisibility(mesh,light,defer){
  const loop=motionLoop;
  if(!loop || !mesh.motion || !mesh.baked || light.lamps?.length || loop.shadowFailed)
    return getVisibility(mesh,light,defer);
  const inputs=visibilityInputs(light),key=JSON.stringify(inputs);
  if(mesh.baked.key===key || defer || loop.shadowBusy)return mesh.baked.values;
  const fail=()=>{
    loop.shadowWorker?.terminate();
    loop.shadowFailed=true;
  };
  try{
    if(!loop.shadowWorker){
      const source=nativeWorkerSource()+`
        self.onmessage=({data})=>{
          const values=getVisibility(data.mesh,data.light);
          self.postMessage(values,[values.buffer]);
        };`;
      const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
      try{loop.shadowWorker=new Worker(url)}finally{URL.revokeObjectURL(url)}
      loop.shadowWorker.onerror=loop.shadowWorker.onmessageerror=fail;
    }
    loop.shadowBusy=true;
    loop.shadowWorker.onmessage=({data})=>{
      loop.shadowBusy=false;
      if(loop===motionLoop)mesh.baked={key,values:data};
    };
    const {vertices,indices,scene}=mesh;
    loop.shadowWorker.postMessage({mesh:{vertices,indices,scene},light:inputs});
  }catch{fail()}
  return mesh.baked.values;
}
function motionLabel(text) {
  $("motionStatus").textContent=text;
  const play=$("texturePlay");
  if(play.querySelector){
    play.setAttribute("aria-pressed",String($("animateMaterial").checked));
    play.querySelector("span").textContent=text.startsWith("Preparing") ? text : $("animateMaterial").checked ? "Stop" : "Animate";
  }
  const quick=document.querySelector('.quick-sheet [data-source="animateMaterial"]');
  if (quick) quick.closest("label").firstChild.textContent=text.startsWith("Preparing") ? text : "Animate material";
}
function motionQualityPlan(kind,quality,requested,small){
  // Bound the entire loop, including map buffers and displaced meshes.
  const draft=small?128:kind==="fan"?192:160;
  const limit=quality==="fast"?draft:(quality==="high" || quality==="full")?(small?320:512):(small?224:320);
  const target=Math.min(requested || limit,limit);
  const count=kind==="fan"?(small?16:24):small || target>320?24:48;
  return {count,target,w:Math.min(draft,target)};
}
// A static draft and its native replacement have different map buffers but
// use the same animation recipe. Compare inputs only when the buffer changes.
function motionRecipe(kind){
  const small=(navigator.deviceMemory || 8)<=4 || innerWidth<600;
  const plan=motionQualityPlan(kind,$("motionQuality").value,+e.resolution?.value,small);
  const inputs={g:projectGenerator(),config:getConfig(),palette:getPalette(),
    tile:e.tile.checked,mapConfig:getMapConfig()};
  return {small,plan,inputs,key:JSON.stringify([plan,inputs])};
}
function startMaterialMotion(ink, kind, recipe=motionRecipe(kind)) {
  const {small,plan:{count,target,w},inputs,key}=recipe;
  const loop=motionLoop={ink,key,frames:[],index:0,raf:0,workers:new Set(),phase:0,stride:0};
  // Fill complete cycles at successively finer intervals. Switching stride
  // preserves the current phase even when workers finish out of order.
  const strides=kind==="fan"?[count/8,1]:[count/8,count/24,1];
  const order=[...new Set(strides.flatMap(step=>Array.from({length:count/step},(_,i)=>i*step)))];
  let cursor=0,received=0;
  const refined=[];
  const samples=count;
  const jobs=samples+(w<target?count:0);
  function status(text){
    motionLabel(text);
    const quality=$("textureQuality");
    quality.title="Playback quality · "+text;
  }
  function fail(err) {
    if(loop!==motionLoop)return;
    console.warn("Animation preview",err);
    if(loop.stride){
      for(const worker of loop.workers)worker.terminate();
      loop.workers.clear();
      refined.length=0;
      status("Preview "+w+" px · refinement unavailable");
      return;
    }
    $("animateMaterial").checked=false;
    const quick=document.querySelector('.quick-sheet [data-source="animateMaterial"]');
    if(quick) quick.checked=false;
    clearMaterialMotion();
    motionLabel("Preview unavailable");
    notify("Could not animate this material.");
    drawMotionFrame();
  }
  loop.resume=()=>{
    loop.paused=false;
    if(!loop.stride)return;
    loop.last=performance.now();
    loop.raf=requestAnimationFrame(tick);
  };
  function tick(now) {
    if(loop!==motionLoop || loop.paused)return;
    if($("exportDialog").open || $("surfaceDialog").open || $("materialPresetDialog").open || $("layerDialog").open){
      loop.last=now;
      loop.raf=requestAnimationFrame(tick);
      return;
    }
    const dt=Math.max(0,now-loop.last);
    loop.last=now;
    const advance=dt*+$("motionSpeed").value/(kind==="fan"?850:2400);
    loop.phase=(loop.phase+advance)%1;
    const next=Math.floor(loop.phase*count/loop.stride)*loop.stride;
    if(next!==loop.index){
      loop.index=next;
      drawMotionFrame();
    }
    if(loop===motionLoop && !loop.paused)loop.raf=requestAnimationFrame(tick);
  }
  try{
    motionLabel("Preparing…");
    const params=!isScene(meshState.type) && meshParameters().amount ? meshParameters() : null;
    const job={...inputs,w,h:w,draft:true,kernels:[],
      params,light:params ? visibilityInputs(currentLighting()) : null};
    function dispatch(worker,first=false) {
      if(cursor===jobs){
        loop.workers.delete(worker);
        worker.terminate();
        return;
      }
      const upgrade=cursor>=samples;
      const index=order[upgrade?cursor-samples:cursor],cycle=index/count;
      cursor++;
      const size=upgrade?target:w;
      worker.onmessage=({data})=>{
        if(loop!==motionLoop)return;
        if(data.motionError)return fail(new Error(data.motionError));
        const {pixels,fields,mapConfig}=data;
        const maps={...data.maps,source:fields,cfg:mapConfig,albedo:pixels,canvases:{}};
        // A slow draft worker may return after the entire second pass.
        if(!upgrade && loop.frames===refined){dispatch(worker);return;}
        const frames=upgrade?refined:loop.frames;
        frames[index]={maps,w:size,h:size,heightKey:maps.height,albedo:pixels,normal:maps.normal,
          height:maps.height,roughness:previewRoughness(maps),aux:maps.aux,flip:loop.ink.flip,
          name:loop.ink.name,emissionRGB:fields.paletteEmission?fields.rgb:null,motion:true};
        dispatch(worker);
        if(upgrade){
          // Swap only a complete loop, so playback never alternates resolutions.
          loop.ready=(loop.ready || 0)+1;
          if(loop.ready===count){
            loop.frames=refined;
            loop.stride=1;
            status("Preview "+target+" px");
          }else status("Refining to "+target+" px · "+Math.round(loop.ready/count*100)+"%");
          return;
        }
        received++;
        const previous=loop.stride;
        for(const step of strides){
          if(previous && step>=previous)continue;
          if(received>=count/step && order.slice(0,count/step).every(i=>loop.frames[i]))loop.stride=step;
        }
        if(received===samples)status(w===target?"Preview "+w+" px":"Refining to "+target+" px");
        else if(!loop.stride)motionLabel("Preparing "+Math.min(99,Math.round(received/8*100))+"%");
        if(!previous && loop.stride){
          if(received<samples)motionLabel("Preview "+w+" px");
          if(!loop.paused){
            loop.resume();
            drawMotionFrame();
          }
        }
      };
      worker.postMessage(first || worker.frameSize!==size?{...job,w:size,h:size,cycle}:{cycle});
      worker.frameSize=size;
    }
    const url=URL.createObjectURL(new Blob([motionWorkerSource()],{type:"text/javascript"}));
    const concurrency=Math.max(1,Math.min(small?2:3,Math.floor((navigator.hardwareConcurrency||2)/2)));
    try{
      for(let i=0;i<concurrency;i++){
        const worker=new Worker(url);
        loop.workers.add(worker);
        worker.onerror=worker.onmessageerror=fail;
        dispatch(worker,true);
      }
    }finally{URL.revokeObjectURL(url)}
  }catch(err){fail(err)}
}
function motionMaterial(ink) {
  const kind=genActive && motionKind(projectGenerator());
  const control=$("animateMaterial");
  if($("materialMotion").hidden!==!kind) $("materialMotion").hidden=!kind;
  if(!kind)control.checked=false;
  if(!control.checked){
    clearMaterialMotion();
    return null;
  }
  if(motionLoop?.ink!==ink){
    const recipe=motionRecipe(kind);
    if(motionLoop?.key===recipe.key)motionLoop.ink=ink;
    else{
      clearMaterialMotion();
      startMaterialMotion(ink,kind,recipe);
    }
  }
  if(motionLoop?.paused)motionLoop.resume();
  const frame=motionLoop?.stride ? motionLoop.frames[motionLoop.index] : null;
  return frame;
}
// Draw directly into the existing output backing store. Never resize the
// viewport, capture a transition or replace the static export on each tick.
function drawMotionFrame(){
  const view=$("previews").dataset?.view;
  if(!view || view==="three") return drawMesh();
  if(view!=="converted" && view!=="map") return;
  const frame=motionLoop?.frames[motionLoop.index];
  if(!frame)return;
  const kind=view==="map"?mapTab:"albedo";
  const ctx=e.after.getContext("2d"),n=e.tile.checked?3:1;
  const w=e.after.width/n,h=e.after.height/n;
  const canvas=getMapCanvas(frame.maps,kind,true);
  if(n===1){
    ctx.save();
    ctx.globalCompositeOperation="copy";
    ctx.drawImage(canvas,0,0,w,h);
    ctx.restore();
    return;
  }
  ctx.clearRect(0,0,e.after.width,e.after.height);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) ctx.drawImage(canvas,x*w,y*h,w,h);
}
function syncTextureMotion(){
  const view=$("previews").dataset.view;
  if(view!=="converted" && view!=="map")return;
  const available=genActive && !!motionKind(projectGenerator());
  $("textureMotion").hidden=!available;
  if(!available || !$("animateMaterial").checked){
    if(!available) $("animateMaterial").checked=false;
    clearMaterialMotion();
    motionLabel("");
    return;
  }
  const ink=getPreviewMaterial();
  if(ink && motionMaterial(ink))drawMotionFrame();
}
function initMaterialMotion(){
  const play=$("animateMaterial"), speed=$("motionSpeed"), textureSpeed=$("textureSpeed");
  textureSpeed.replaceChildren(...Array.from(speed.options,opt=>opt.cloneNode(true)));
  textureSpeed.value=speed.value;
  speed.addEventListener("input",()=>textureSpeed.value=speed.value);
  textureSpeed.onchange=()=>speed.value=textureSpeed.value;
  const quality=$("motionQuality"),quickQuality=$("textureQuality");
  quickQuality.replaceChildren(...Array.from(quality.options,opt=>opt.cloneNode(true)));
  quickQuality.value=quality.value;
  quickQuality.onchange=()=>{
    quality.value=quickQuality.value;
    quality.dispatchEvent(new Event("input"));
  };
  quality.addEventListener("input",()=>{
    quickQuality.value=quality.value;
    quickQuality.title="Playback quality";
    clearMaterialMotion();
    if(play.checked){
      if($("previews").dataset.view==="three")drawMesh();
      else drawOutput();
    }
    else motionLabel("");
  });
  $("texturePlay").onclick=()=>play.click();
  play.addEventListener("input",()=>{
    motionLabel("");
    quickQuality.title="Playback quality";
    if(play.checked && +e.resolution.value>512){
      const {target}=motionQualityPlan(motionKind(projectGenerator()),quality.value,+e.resolution.value,
        (navigator.deviceMemory || 8)<=4 || innerWidth<600);
      notify("Previewing at "+target+" px for smoother playback. Export size is unchanged.");
    }
    if($("previews").dataset.view==="three")drawMesh();
    else drawOutput();
  });
  for(const kind of mapKinds) $("animationMap").add(new Option($("exportUse_"+kind).nextElementSibling.textContent,kind));
  $("meshAnimationExport").onclick=$("textureAnimationExport").onclick=()=>{
    if(!animationFormat())$("materialFormat").value="sheets";
    const view=$("previews").dataset.view;
    const kind=view==="map" ? mapTab : view==="three" ? meshState.mode : "albedo";
    $("animationMap").value=mapKinds.includes(kind) ? kind : "albedo";
    showMapExport();
  };
}
