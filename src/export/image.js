"use strict";

$("reset").addEventListener("click", () => {
  finishConnection();
  if (genActive) {
    gen = { type: gen.type, seed: 8241, ...materials[gen.type], layers: [], detail: detailDefaults(gen.type) };
    selectedLayer = -1;
    editingLayer = false;
    genDirty = true;
    updateGenControls();
  }
  e.tile.checked = false;
  e.zoom.value = "fit";
  setPreset("full");
  $("options").open = false;
});
$("open").addEventListener("click", () => e.file.click());
e.file.addEventListener("change", () => loadFile(e.file.files[0]));
e.sample.addEventListener("change", () => {
  if (!e.sample.value) return;
  job++;
  e.file.value = "";
  $("error").textContent = "";
  sample(e.sample.value);
  e.sample.value = "";
  $("options").open = false;
});
const work = $("workspace");
work.addEventListener("dragover", (ev) => {
  ev.preventDefault();
  work.classList.add("drop");
});
work.addEventListener("dragleave", (ev) => {
  if (!work.contains(ev.relatedTarget)) work.classList.remove("drop");
});
work.addEventListener("drop", (ev) => {
  ev.preventDefault();
  work.classList.remove("drop");
  loadFile(ev.dataTransfer.files[0]);
});
let imageExportKind = "texture";
const imageExportRatios = { texture: "native", render: "native" };
let renderPreviewTimer = 0,
  renderPreviewJob = null,
  renderPreviewRunning = false,
  renderPreviewFile = null;

const renderAngles={
  front:[0,0],left:[-35,20],right:[35,20],iso:[45,Math.atan(1/Math.sqrt(2))*180/Math.PI],
  top:[0,90],bottom:[0,-90],side:[90,0],back:[180,0],
};
// Offset in fractions of the export frame (positive right and down).
let exportPan=[0,0];
function zoomExportPan(pan,anchor,ratio){
  return pan.map((v,i)=>anchor[i]+(v-anchor[i])*ratio);
}
function exportYaw(value){
  return +((value+540)%360-180).toFixed(2);
}
function resetExportCamera(){
  exportPan=[0,0];
  $("renderFill").value=100;
  const walk=meshState.cameraMode==="walk" && isScene(meshState.type);
  $("renderAngle").value="current";
  $("renderProjection").value=walk?"perspective":meshState.projection;
  $("renderFov").value=Math.round(meshState.fov);
  $("renderYaw").value=exportYaw((walk?meshState.walkYaw+Math.PI:meshState.yaw)*180/Math.PI%360);
  $("renderPitch").value=+((walk?-meshState.walkPitch:meshState.pitch)*180/Math.PI).toFixed(2);
}
function exportCameraOptions(trim){
  if($("imageExportFrame").value==="canvas")return null;
  const selected=$("renderAngle").value;
  const [yaw,pitch]=renderAngles[selected] || [
    clamp(+$("renderYaw").value,-360,360),clamp(+$("renderPitch").value,-90,90)];
  return {yaw:yaw*Math.PI/180,pitch:pitch*Math.PI/180,
    ortho:$("renderProjection").value==="orthographic",
    fov:clamp(+$("renderFov").value,15,110),
    pan:trim ? [0,0] : exportPan,
    fill:.98,zoom:trim ? 1 : clamp(+$("renderFill").value,10,400)/100};
}
function changeExportCamera(event){
  const id=event.target.id;
  if(id==="imageExportFrame" && event.target.value==="canvas")resetExportCamera();
  if(id==="imageExportFrame"){
    $("renderFill").value=100;
    exportPan=[0,0];
  }
  if(id==="renderFill")$("imageExportFrame").value="fit";
  if(id==="renderYaw" || id==="renderPitch")$("renderAngle").value="custom";
  if(!["renderAngle","renderProjection","renderFov","renderYaw","renderPitch"].includes(id))return;
  if($("imageExportFrame").value==="canvas")$("imageExportFrame").value="fit";
  if(id==="renderAngle"){
    const angle=event.target.value;
    if(angle==="current")resetExportCamera();
    if(renderAngles[angle]){
      const [yaw,pitch]=renderAngles[angle];
      $("renderYaw").value=yaw;
      $("renderPitch").value=+pitch.toFixed(2);
      if(angle==="iso")$("renderProjection").value="orthographic";
    }
  }
}
function imageExportOptions() {
  const render = imageExportKind === "render";
  const ratio = $("imageExportRatio").value;
  const viewport = $("previews").getBoundingClientRect();
  const sourceSize = render ? [Math.max(1, viewport.width), Math.max(1, viewport.height)] : targetDimensions();
  const [rw, rh] = ratio.includes(":") ? ratio.split(":").map(Number) : sourceSize;
  let [width, height] = sourceSize;
  if (render) {
    width = Math.round(clamp(+$("imageExportWidth").value || 1024, 16, 2048));
    height =
      ratio === "custom"
        ? Math.round(clamp(+$("imageExportHeight").value || 768, 16, 2048))
        : Math.round(clamp((width * rh) / rw, 16, 2048));
  } else if (ratio !== "native") {
    const multiplier = Math.ceil(Math.max(width / rw, height / rh));
    width = rw * multiplier;
    height = rh * multiplier;
  }
  const format = $("imageExportFormat").value;
  const trim = render && $("imageExportFrame").value === "trim",
    background = $("imageExportBackground").value;
  const skybox = render && !trim && background === "skybox" && $("skyboxPreset").value !== "studio";
  return {
    render,
    camera:render ? exportCameraOptions(trim) : null,
    lit: !render && $("textureSource").value==="lit",
    width,
    height,
    format,
    scale: +$("imageExportScale").value,
    trim,
    skybox,
    padding: Math.round(clamp(+$("imageExportPadding").value || 0, 0, 256)),
    solid: !skybox && (format === "jpg" || background === "solid"),
    color: $("imageExportColor").value,
    post: $("imageExportFX").checked,
  };
}

function updateImageExport() {
  const maps = imageExportKind === "maps";
  $("imageExportPanel").hidden = maps;
  $("mapExportPanel").hidden = !maps;
  for (const button of document.querySelectorAll("[data-export-kind]")) {
    button.setAttribute("aria-pressed", String(button.dataset.exportKind === imageExportKind));
  }
  if (maps) return;
  const background = $("imageExportBackground"),
    sky = background.querySelector('[value="skybox"]');
  sky.hidden = sky.disabled =
    imageExportKind !== "render" || $("imageExportFrame").value === "trim" || $("skyboxPreset").value === "studio";
  if (sky.disabled && background.value === "skybox") background.value = "transparent";
  const options = imageExportOptions();
  const custom = $("imageExportRatio").querySelector('[value="custom"]');
  custom.hidden = custom.disabled = !options.render;
  $("imageExportRatio").options[0].textContent = options.render ? "Current viewport" : "Texture ratio";
  $("textureSourceField").hidden = options.render;
  $("imageExportWidthField").hidden = !options.render;
  $("imageExportHeightField").hidden = !options.render || $("imageExportRatio").value !== "custom";
  $("imageExportColorField").hidden = !options.solid;
  background.disabled = options.format === "jpg" && sky.disabled;
  background.options[0].disabled = options.format === "jpg" && !sky.disabled;
  if (background.options[0].disabled && background.value === "transparent") background.value = "solid";
  $("imageExportFrameField").hidden = $("imageExportFXField").hidden = !options.render;
  $("imageExportPaddingField").hidden = !options.trim;
  $("renderAngleField").hidden=$("renderProjectionField").hidden=!options.render;
  $("renderFovField").hidden=!options.render || $("renderProjection").value!=="perspective";
  $("renderTools").hidden=$("renderSections").hidden=!options.render;
  $("renderStage").tabIndex=options.render?0:-1;
  $("renderStage").classList.toggle("interactive",options.render);
  const cameraOpen=options.render && $("renderSections").firstElementChild.getAttribute("aria-pressed")==="true";
  $("renderCameraPanel").hidden=!cameraOpen;
  $("renderOutputPanel").hidden=cameraOpen;
  for(const key of ["Yaw","Pitch","Fov","Fill"])$("render"+key+"Range").value=$("render"+key).value;
  $("renderFit").setAttribute("aria-pressed",String(options.trim));
  $("renderExportImage").alt = options.render ? "Final 3D export" : "Final texture export";
  $("imageExportHint").textContent = options.render
    ? !cameraOpen ? "The preview shows the final file, including post processing."
      : options.trim ? "Auto-fit removes empty space. Zooming switches to manual framing."
      : options.camera ? "Zoom above 100% to crop the subject. Fit restores automatic trimming."
      : "Matches your workspace view. Drag to adjust the export camera."
    : "Keeps the texture resolution and adds padding for a different aspect ratio.";
  if (options.format === "jpg") $("imageExportHint").textContent += " JPEG uses a solid background.";
  if (options.format !== "png") $("imageExportHint").textContent += " Use PNG to preserve exact pixel colors.";
  $("imageExportStart").textContent =
    "Export " + (options.format === "jpg" ? "JPEG" : options.format.toUpperCase());
  $("imageExportStart").disabled = !renderPreviewFile;
}

function checkExportSize(width, height) {
  if (width > 8192 || height > 8192 || width * height > 16777216)
    throw Error("Choose a smaller canvas or pixel scale.");
}

function exportCanvas(width, height) {
  checkExportSize(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function alphaBounds(canvas) {
  const { width, height } = canvas;
  const pixels = canvas.getContext("2d").getImageData(0, 0, width, height).data;
  let left = width,
    top = height,
    right = -1,
    bottom = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!pixels[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  if (right < 0) throw Error("No visible content. Try another camera angle or zoom out.");
  return [left, top, right - left + 1, bottom - top + 1];
}

function composeImageExport(source, options) {
  const { trim, padding, scale, solid, color } = options;
  const [x, y, w, h] = trim ? alphaBounds(source) : [0, 0, source.width, source.height];
  const width = trim ? w + 2 * padding : options.width;
  const height = trim ? h + 2 * padding : options.height;
  if (!trim && width === w && height === h && scale === 1 && !solid) return source;
  const output = exportCanvas(width * scale, height * scale);
  const ctx = output.getContext("2d");
  if (solid) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, output.width, output.height);
  }
  ctx.imageSmoothingEnabled = false;
  const dx = trim ? padding : Math.floor((width - w) / 2);
  const dy = trim ? padding : Math.floor((height - h) / 2);
  ctx.drawImage(source, x, y, w, h, dx * scale, dy * scale, w * scale, h * scale);
  return output;
}

function imageExportFormatLabel(format) {
  return format === "jpg" ? "JPEG" : format.toUpperCase();
}

// Measure the subject before applying manual zoom. A small cutout may
// occupy only a fraction of the underlying mesh.
function renderSubjectBounds(source){
  const [x,y,w,h]=alphaBounds(source);
  return {rect:[x,y,w,h],x:(2*x+w)/source.width-1,y:1-(2*y+h)/source.height,
    scale:.98*Math.min(source.width/w,source.height/h)};
}
function exportProbe(options,limit){
  const ratio=Math.min(1,limit/Math.max(options.width,options.height));
  return {...options,width:Math.max(1,Math.round(options.width*ratio)),
    height:Math.max(1,Math.round(options.height*ratio)),post:false,
    transparent:true,skybox:false,camera:{...options.camera,zoom:1}};
}
async function buildImageExport(options) {
  checkExportSize(options.width, options.height);
  if (!options.trim) checkExportSize(options.width * options.scale, options.height * options.scale);
  if (!(await ensureFullRender())) throw Error("The material could not be rendered. Try a smaller texture.");
  if(options.lit)await prepareLinkedLighting();
  let source = options.lit ? getMapCanvas(getMaps(),"lit") : result;
  if (options.render) {
    const capture = { ...options, transparent: !options.solid || options.trim };
    try {
      await loadSkybox($("skyboxPreset").value);
      if(options.camera && !options.trim){
        const probe=drawMesh(exportProbe(options,384));
        if(probe){
          const crop=renderSubjectBounds(probe);
          crop.scale*=options.camera.zoom;
          crop.x-=2*options.camera.pan[0]/crop.scale;
          crop.y+=2*options.camera.pan[1]/crop.scale;
          capture.camera={...options.camera,zoom:1,crop};
        }
      }
      source=drawMesh(capture);
      if(source && options.trim){
        const crop=renderSubjectBounds(source);
        if(crop.scale>1.04)source=drawMesh({...capture,camera:{...options.camera,crop}});
      }
    } finally {
      drawMesh();
    }
    if (!source) throw Error("No 3D render is available.");
  }
  const target = composeImageExport(source, options);
  const mime = "image/" + (options.format === "jpg" ? "jpeg" : options.format);
  const blob = await new Promise((resolve) => target.toBlob(resolve, mime, 0.95));
  if (blob?.type !== mime)
    throw Error("This browser could not encode " + imageExportFormatLabel(options.format) + ". Try PNG.");
  const { width, height } = target;
  const name = filename + (options.render ? "-render-" : options.lit ? "-lit-" : "-psx-") + width + "x" + height + "." + options.format;
  return { blob, width, height, name };
}

function showRenderPreviewStatus(message) {
  const status = $("renderExportStatus");
  status.textContent = message;
  status.hidden = !message;
}

function clearRenderExportPreview() {
  clearTimeout(renderPreviewTimer);
  renderPreviewJob = null;
  $("renderDraft").hidden=true;
  const image = $("renderExportImage");
  image.hidden = true;
  image.removeAttribute("src");
  if (renderPreviewFile) URL.revokeObjectURL(renderPreviewFile.url);
  renderPreviewFile = null;
  $("renderExportMeta").textContent = "";
}

function canvasRatioLabel(width, height) {
  let a = width,
    b = height;
  while (b) {
    [a, b] = [b, a % b];
  }
  if (width / a <= 32 && height / a <= 32) return width / a + ":" + height / a;
  for (const [horizontal, vertical] of [
    [1, 1],
    [4, 3],
    [16, 9],
    [9, 16],
  ]) {
    if (Math.abs(height - (width * vertical) / horizontal) <= 1) return "≈" + horizontal + ":" + vertical;
  }
  return (width / height).toFixed(2) + ":1";
}

function scheduleRenderExportPreview() {
  scheduleMapProof();
  if (!$("exportDialog").open || imageExportKind === "maps") {
    clearRenderExportPreview();
    return;
  }
  const options = imageExportOptions();
  const key = JSON.stringify(options);
  if (renderPreviewJob?.key === key) return;
  if(options.render && renderPreviewJob?.options.render){
    clearTimeout(renderPreviewTimer);
    if(renderPreviewFile)URL.revokeObjectURL(renderPreviewFile.url);
    renderPreviewFile=null;
  }else clearRenderExportPreview();
  renderPreviewJob = { key, options };
  $("imageExportStart").disabled = true;
  if($("renderExportImage").hidden && $("renderDraft").hidden)showRenderPreviewStatus("Preparing preview…");
  const ratio = canvasRatioLabel(options.width, options.height);
  $("renderExportMeta").textContent = "Canvas " + options.width + " × " + options.height + " px (" + ratio + ")";
  renderPreviewTimer = setTimeout(refreshRenderExportPreview, 150);
}

async function refreshRenderExportPreview() {
  if (renderPreviewRunning || !renderPreviewJob) return;
  const request = renderPreviewJob;
  const { options } = request;
  renderPreviewRunning = true;
  let url;
  try {
    const file = await buildImageExport(options);
    if (renderPreviewJob !== request) return;
    url = URL.createObjectURL(file.blob);
    const image = $("renderExportImage");
    image.src = url;
    await image.decode();
    if (renderPreviewJob !== request) return;
    renderPreviewFile = { ...file, url };
    url = null;
    image.hidden = false;
    $("renderDraft").hidden=true;
    showRenderPreviewStatus("");
    const output = file.width + " × " + file.height + " px (" + canvasRatioLabel(file.width, file.height) + ")";
    const base =
      options.width + " × " + options.height + " px (" + canvasRatioLabel(options.width, options.height) + ")";
    const details = [
      output,
      imageExportFormatLabel(options.format),
      options.skybox ? "Skybox" : options.solid ? "Solid background" : "Transparent",
      options.scale + "×",
    ];
    if (options.trim || options.scale > 1) details.push("Canvas " + base);
    $("renderExportMeta").textContent = details.join(" · ");
    $("imageExportStart").disabled = false;
  } catch (error) {
    if (renderPreviewJob === request) {
      $("renderDraft").hidden=$("renderExportImage").hidden=true;
      showRenderPreviewStatus(error.message || "Preview failed.");
    }
  } finally {
    if (url) URL.revokeObjectURL(url);
    renderPreviewRunning = false;
    if (renderPreviewJob && renderPreviewJob !== request) {
      clearTimeout(renderPreviewTimer);
      renderPreviewTimer = setTimeout(refreshRenderExportPreview, 150);
    }
  }
}

function exportImage() {
  // Both image tabs download the exact file shown, including padding and compression.
  if (!renderPreviewFile || imageExportKind === "maps") return;
  download(renderPreviewFile.blob, renderPreviewFile.name);
  $("exportDialog").close();
}

function selectImageExportKind(kind) {
  const changed = kind !== imageExportKind;
  if (imageExportKind !== "maps") imageExportRatios[imageExportKind] = $("imageExportRatio").value;
  imageExportKind = kind;
  if (kind === "maps") { syncMapExport(); $("materialFormat").onchange?.(); }
  else $("imageExportRatio").value = imageExportRatios[kind];
  updateImageExport();
  scheduleRenderExportPreview();
  document.querySelector("#exportDialog .export-body").scrollTop = 0;
  if (changed && $("exportDialog").open) revealUI($(kind === "maps" ? "mapExportPanel" : "imageExportPanel"));
}

$("export").addEventListener("click", () => {
  $("imageExportStatus").textContent = "";
  $("textureSource").value=$("previews").dataset.view==="map" && mapTab==="lit" ? "lit" : "albedo";
  resetExportCamera();
  $("imageExportFrame").value="trim";
  setRenderSection($("renderSections").firstElementChild);
  selectImageExportKind("texture");
  $("exportDialog").showModal();
  scheduleRenderExportPreview();
});
for (const button of document.querySelectorAll("[data-export-kind]")) {
  button.addEventListener("click", () => selectImageExportKind(button.dataset.exportKind));
}
$("exportDialog").addEventListener("input", (event) => {
  if(imageExportKind==="render"){
    if(event.target.matches(".render-axis input[type=range]")){
      const input=$(event.target.id.replace("Range",""));
      input.value=event.target.value;
      changeExportCamera({target:input});
      requestExportDraft();
    }else changeExportCamera(event);
  }
  updateImageExport();
  scheduleRenderExportPreview();
});
$("exportDialog").addEventListener("close", () => {
  if (!$("exportDialog").open) {clearRenderExportPreview(); clearMapProof();}
});
window.addEventListener("resize", scheduleRenderExportPreview);
$("exportClose").addEventListener("click", () => $("exportDialog").close());
$("imageExportStart").addEventListener("click", exportImage);
// Keep pointer motion off the encoding path. Only the settled view becomes
// the downloadable file, and it always uses the requested export dimensions.
let exportDraftFrame=0;
function requestExportDraft(){
  if(exportDraftFrame)return;
  exportDraftFrame=requestAnimationFrame(()=>{
    exportDraftFrame=0;
    if(imageExportKind!=="render" || !$("exportDialog").open || renderPreviewFile)return;
    const options=imageExportOptions();
    if(!options.camera)return;
    const source=drawMesh(exportProbe(options,384));
    if(!source)return;
    const draft=$("renderDraft");
    let bounds;
    try { bounds=renderSubjectBounds(source); }
    catch { return; } // Edge-on planes can be invisible for a single tick.
    const {width,height}=source;
    const ctx=draft.getContext("2d");
    if(options.trim){
      const [x,y,w,h]=bounds.rect;
      const pad=Math.round(options.padding*width/options.width);
      draft.width=w+2*pad;
      draft.height=h+2*pad;
      ctx.drawImage(source,x,y,w,h,pad,pad,w,h);
    }else{
      draft.width=width;
      draft.height=height;
      if(options.solid){
        ctx.fillStyle=options.color;
        ctx.fillRect(0,0,width,height);
      }
      const scale=bounds.scale*options.camera.zoom;
      const [px,py]=options.camera.pan;
      ctx.drawImage(source,width*(px+(1-(1+bounds.x)*scale)/2),height*(py+(1-(1-bounds.y)*scale)/2),
        width*scale,height*scale);
    }
    draft.hidden=false;
    showRenderPreviewStatus("");
  });
}
function setRenderSection(active){
  for(const button of $("renderSections").children)button.setAttribute("aria-pressed",String(button===active));
}
function initExportOrbit(){
  const stage=$("renderStage"),points=new Map();
  stage.setAttribute("aria-label","Export camera. Arrow keys rotate, plus and minus zoom, Home resets.");
  stage.title="Drag to orbit, middle-drag to pan, scroll to zoom at the pointer";
  const enabled=()=>imageExportKind==="render" && $("exportDialog").open;
  function update(){
    updateImageExport();
    scheduleRenderExportPreview();
    requestExportDraft();
  }
  function orbit(dx,dy){
    if($("imageExportFrame").value==="canvas")$("imageExportFrame").value="fit";
    $("renderAngle").value="custom";
    $("renderYaw").value=exportYaw(+$("renderYaw").value-dx);
    $("renderPitch").value=+clamp(+$("renderPitch").value+dy,-90,90).toFixed(2);
    update();
  }
  function framePoint(x,y){
    const rect=stage.getBoundingClientRect();
    const {width,height}=imageExportOptions();
    const scale=Math.min(stage.clientWidth/width,stage.clientHeight/height);
    return [(x-rect.left-rect.width/2)/(width*scale),(y-rect.top-rect.height/2)/(height*scale)];
  }
  function manualZoom(){
    // The trimmed PNG can have a different aspect ratio and display scale.
    // Carry its displayed subject size into the first manual gesture.
    const options=renderPreviewJob?.options;
    if(!options?.trim || !renderPreviewFile)return +$("renderFill").value || 100;
    const w=renderPreviewFile.width/options.scale,h=renderPreviewFile.height/options.scale;
    const scale=(x,y)=>Math.min(stage.clientWidth/x,stage.clientHeight/y);
    const span=Math.max((w-2*options.padding)/options.width,(h-2*options.padding)/options.height);
    return 100*span/.98*scale(w,h)/scale(options.width,options.height);
  }
  function zoom(factor,anchor=[0,0]){
    const before=manualZoom();
    const after=+clamp(before*factor,10,400).toFixed(1);
    if(before===after)return;
    exportPan=zoomExportPan(exportPan,anchor,after/before);
    $("imageExportFrame").value="fit";
    $("renderFill").value=after;
    update();
  }
  function pan(from,to){
    $("renderFill").value=+clamp(manualZoom(),10,400).toFixed(1);
    $("imageExportFrame").value="fit";
    exportPan=exportPan.map((v,i)=>v+to[i]-from[i]);
    update();
  }
  function fit(reset){
    exportPan=[0,0];
    if(reset)resetExportCamera();
    $("imageExportFrame").value="trim";
    $("renderFill").value=100;
    update();
  }
  for(const button of $("renderSections").children)button.onclick=()=>{
    setRenderSection(button);
    updateImageExport();
    revealUI($(button.getAttribute("aria-controls")));
  };
  $("renderFit").onclick=()=>fit(false);
  $("renderReset").onclick=()=>fit(true);
  $("renderMinus").onclick=()=>zoom(1/1.15);
  $("renderPlus").onclick=()=>zoom(1.15);
  stage.setAttribute("aria-describedby","renderGestureHint");
  stage.onwheel=event=>{
    if(!enabled())return;
    event.preventDefault();
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?240:1);
    zoom(Math.exp(-clamp(delta,-240,240)*.0016),framePoint(event.clientX,event.clientY));
  };
  stage.onmousedown=stage.onauxclick=event=>{
    if(enabled() && event.button===1)event.preventDefault();
  };
  stage.onpointerdown=event=>{
    if(!enabled() || ![0,1].includes(event.button) || points.size>=2)return;
    event.preventDefault();
    stage.focus({preventScroll:true});
    stage.setPointerCapture(event.pointerId);
    points.set(event.pointerId,event);
    stage.classList.add("dragging");
    stage.classList.toggle("panning",event.button===1);
  };
  stage.onpointermove=event=>{
    const last=points.get(event.pointerId);
    if(!enabled() || !last)return;
    points.set(event.pointerId,event);
    if(points.size===2){
      const other=[...points.values()].find(p=>p!==event);
      const distance=p=>Math.max(1,Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY));
      zoom(distance(event)/distance(last),framePoint((event.clientX+other.clientX)/2,(event.clientY+other.clientY)/2));
    }else if(event.buttons & 4){
      pan(framePoint(last.clientX,last.clientY),framePoint(event.clientX,event.clientY));
    }else{
      const speed=event.shiftKey ? .12 : .45;
      orbit((event.clientX-last.clientX)*speed,(event.clientY-last.clientY)*speed);
    }
  };
  stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=event=>{
    points.delete(event.pointerId);
    if(!points.size)stage.classList.remove("dragging","panning");
  };
  stage.onkeydown=event=>{
    if(!enabled())return;
    const step=event.shiftKey?1:5;
    const actions={ArrowLeft:()=>orbit(step,0),ArrowRight:()=>orbit(-step,0),
      ArrowUp:()=>orbit(0,step),ArrowDown:()=>orbit(0,-step),"+":()=>zoom(1.1),"=":()=>zoom(1.1),
      "-":()=>zoom(1/1.1),Home:()=>fit(true)};
    if(!Object.hasOwn(actions,event.key))return;
    event.preventDefault();
    event.stopPropagation();
    actions[event.key]();
  };
  if(matchMedia("(pointer:coarse)").matches)$("renderGestureHint").textContent="Drag to orbit \u00b7 Pinch to zoom";
}
initExportOrbit();

$("exportPalette").addEventListener("click", () => {
  let lines = ["GIMP Palette", "Name: " + filename + " PSX", "Columns: 8", "#"];
  for (const [v] of currentPalette.slice(0, 256)) {
    lines.push(
      [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((n) => String(n).padStart(3, " ")).join(" ") +
        "\t#" +
        v.toString(16).padStart(6, "0"),
    );
  }
  download(new Blob([lines.join("\n") + "\n"], { type: "text/plain" }), filename + "-palette.gpl");
});
