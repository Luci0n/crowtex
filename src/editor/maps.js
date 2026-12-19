"use strict";

/* Material maps use the pre-quantization source. Procedural materials carry their
   own geometry and roughness buffers; imported images use a luminance estimate. */

// Recolor emission with the actual dithered palette result. Preserve peak
// radiance because both bloom paths threshold the brightest RGB channel.
// A black palette entry is achromatic, so it supplies no tint.
function paletteEmissionTint(rgb, output) {
  for (let i=0,k=0; i<rgb.length; i+=3,k+=4) {
    const peak = Math.max(rgb[i],rgb[i+1],rgb[i+2]);
    const mapped = Math.max(output[k],output[k+1],output[k+2]);
    for (let c=0;c<3;c++) rgb[i+c] = mapped ? Math.round(output[k+c]*peak/mapped) : peak;
  }
}

function captureMapSource(data, w, h, geo, threshold, tiled) {
  const luminance = new Float32Array(w * h),
    alpha = new Uint8Array(w * h);
  for (let j = 0; j < w * h; j++) {
    const i = j * 4;
    luminance[j] = luma(data[i], data[i + 1], data[i + 2]) / 255;
    alpha[j] = threshold > 0 ? (data[i + 3] >= threshold ? 255 : 0) : data[i + 3];
  }
  const ids = geo?.materialId ? new Uint8Array(w * h) : null;
  if (ids)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        ids[y * w + x] =
          geo.materialId[
            Math.min(geo.size - 1, Math.floor(((y + 0.5) * geo.size) / h)) * geo.size +
              Math.min(geo.size - 1, Math.floor(((x + 0.5) * geo.size) / w))
          ];
  const rgb = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    rgb[i * 3] = data[i * 4];
    rgb[i * 3 + 1] = data[i * 4 + 1];
    rgb[i * 3 + 2] = data[i * 4 + 2];
  }
  const mapSource = {
    w,
    h,
    luminance,
    alpha,
    rgb,
    ids,
    heightCalibration: geo?.heightCalibration,
    glassProfile: geo?.glassProfile,
    emissionGain: geo?.emissionGain,
    metallic: geo?.metallic ? resizeField(geo.metallic, geo.size, geo.size, w, h) : null,
    emission: geo?.emission ? resizeField(geo.emission, geo.size, geo.size, w, h) : null,
    thickness: geo?.thickness ? resizeField(geo.thickness, geo.size, geo.size, w, h) : null,
    geometry: geo ? resizeField(geo.height, geo.size, geo.size, w, h) : null,
    paneTiltX: geo?.paneTiltX ? resizeField(geo.paneTiltX, geo.size, geo.size, w, h) : null,
    paneTiltY: geo?.paneTiltY ? resizeField(geo.paneTiltY, geo.size, geo.size, w, h) : null,
    microGeometry: geo?.microHeight ? resizeField(geo.microHeight, geo.size, geo.size, w, h) : null,
    fittingGeometry: geo?.fittingHeight ? resizeField(geo.fittingHeight, geo.size, geo.size, w, h) : null,
    contactShadow: geo?.contactShadow ? resizeField(geo.contactShadow, geo.size, geo.size, w, h) : null,
    roughness: geo ? resizeField(geo.roughness, geo.size, geo.size, w, h) : null,
    wrap: geo?.wrap ?? (!!geo || tiled),
  };
  for (const key of ["normalGeometry","normalDetail","occlusionGeometry","occlusionDetail"])
    if (geo?.[key]) mapSource[key]=resizeField(geo[key],geo.size,geo.size,w,h);
  if (geo?.glazing) mapSource.glazing = resizeField(geo.glazing, geo.size, geo.size, w, h);
  if (geo?.glassCutout) mapSource.glassCutout = resizeField(geo.glassCutout, geo.size, geo.size, w, h);
  if (geo?.glassPaneAspect) mapSource.glassPaneAspect = geo.glassPaneAspect;
  if (geo?.planeAspect) mapSource.planeAspect = geo.planeAspect;
  return mapSource;
}
function getMapConfig() {
  let cfg = {};
  for (const [id, def] of Object.entries(mapDefaults))
    cfg[id] = typeof def === "boolean" ? $(id).checked : $(id).value;
  return cfg;
}
const mapNames = {
  lit: "Lit texture",
  height: "Height",
  normal: "Normal",
  roughness: "Roughness",
  occlusion: "Ambient occlusion",
  metallic: "Metallic",
  emission: "Emission",
  opacity: "Opacity",
  thickness: "Thickness",
  materialId: "Material ID",
  packed: "Packed RGBA",
};
const idPalette = [
  [0, 0, 0],
  [197, 88, 59],
  [86, 135, 192],
  [211, 178, 76],
  [72, 194, 199],
  [171, 119, 211],
  [236, 198, 63],
  [93, 163, 84],
  [139, 163, 182],
  [247, 116, 91],
  [145, 106, 62],
];
function idColor(id) {
  return id < idPalette.length
    ? idPalette[id]
    : [60 + ((id * 73) % 190), 60 + ((id * 113) % 190), 60 + ((id * 151) % 190)];
}
function sampleScalar(m, kind) {
  if (m.scalars[kind]) return m.scalars[kind];
  const { w, h } = m,
    src = m.source,
    cfg = m.cfg,
    N = w * h,
    out = new Uint8Array(N);
  if (kind === "occlusion") {
    const field=m.occlusionField || m.heightField;
    const r = Math.max(1, Math.round((+cfg.mapAORadius * Math.max(w, h)) / 512)),
      ao = typeof materialGPU!=="undefined" && N>=65536 && Math.max(w,h)<=2048 && r<=Math.min(w,h,32) &&
        materialGPU.run("cavity",w,h,src.wrap!==false,field,r,+cfg.mapAOStrength/100),
      near = !ao && blurField(field, w, h, Math.max(1, r >> 1), src.wrap),
      far = !ao && blurField(field, w, h, r, src.wrap);
    for (let i = 0; i < N; i++) {
      if (ao) {
        const shadow=(src.contactShadow?.[i] ?? 0)*.45*+cfg.mapAOStrength/100;
        out[i]=src.alpha[i]===0?255:Math.min(ao[i*4],Math.round(Math.max(255*.04,255-shadow)));
        continue;
      }
      const cavity =
        Math.max(0, near[i] - field[i]) * 0.65 + Math.max(0, far[i] - field[i]) * 0.95;
      const contact = ((src.contactShadow?.[i] ?? 0) / 255) * 0.45;
      out[i] =
        src.alpha[i] === 0
          ? 255
          : Math.round(255 * (1 - clamp((Math.max(contact, cavity * 2.9) * +cfg.mapAOStrength) / 100, 0, 0.96)));
    }
  } else
    for (let i = 0; i < N; i++) {
      let v = 0;
      switch (kind) {
        case "metallic":
          v =
            ((cfg.metallicMode === "uniform"
              ? 1
              : cfg.metallicMode === "bright"
                ? src.luminance[i]
                : (src.metallic?.[i] ?? 0) / 255) *
              +cfg.metallicAmount) /
            100;
          break;
        case "emission":
          v =
            ((cfg.emissionMode === "off"
              ? 0
              : cfg.emissionMode === "uniform"
                ? 1
                : cfg.emissionMode === "bright"
                  ? smoothstep(
                      +cfg.emissionThreshold / 100,
                      Math.min(1, +cfg.emissionThreshold / 100 + 0.16) + 0.00001,
                      src.luminance[i],
                    )
                  : (src.emission?.[i] ?? 0) / 255) *
              +cfg.emissionAmount) /
            100;
          break;
        case "opacity":
          v = src.alpha[i] / 255;
          break;
        case "thickness":
          v =
            ((cfg.thicknessMode === "uniform"
              ? 1
              : cfg.thicknessMode === "height"
                ? m.heightField[i]
                : (src.thickness?.[i] ?? 255) / 255) *
              +cfg.thicknessAmount) /
            100;
          break;
        case "roughness":
          v = m.roughness[i * 4] / 255;
          break;
        case "smoothness":
          v = 1 - m.roughness[i * 4] / 255;
          break;
        case "height":
          v = m.heightField[i];
          break;
        case "luminance":
          v = src.luminance[i];
          break;
        case "one":
          v = 1;
          break;
      }
      if (src.alpha[i] === 0 && ["metallic", "emission", "thickness"].includes(kind)) v = 0;
      out[i] = Math.round(clamp(v, 0, 1) * 255);
    }
  m.scalars[kind] = out;
  return out;
}
function getMapPixels(m, kind) {
  if (m[kind]) return m[kind];
  const { w, h, source, cfg } = m,
    N = w * h,
    out = new Uint8ClampedArray(N * 4);
  if (kind === "packed") {
    const channels = "RGBA".split("").map((k) => sampleScalar(m, cfg["pack" + k]));
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = channels[k][i];
  } else if (kind === "materialId") {
    for (let i = 0; i < N; i++) {
      const id = source.alpha[i] === 0 ? 0 : source.ids?.[i] || 1;
      out.set(idColor(id), i * 4);
      out[i * 4 + 3] = 255;
    }
  } else {
    const values = sampleScalar(m, kind);
    for (let i = 0; i < N; i++) {
      const k = i * 4,
        v = values[i];
      if (kind === "emission") {
        const rgb = source.rgb;
        for (let c = 0; c < 3; c++) out[k + c] = Math.round((rgb[i * 3 + c] * v) / 255);
      } else out[k] = out[k + 1] = out[k + 2] = v;
      out[k + 3] = 255;
    }
  }
  m[kind] = out;
  return out;
}
function updateIdLegend(source) {
  const labels = [
      "Background",
      "Base",
      "Joints",
      "Accents",
      "Glass",
      "Trim & frame",
      "Paint",
      "Vegetation",
      "Metal",
      "Emission",
      "Door leaf",
    ],
    ids = new Set();
  for (let i = 0; i < source.alpha.length; i++) ids.add(source.alpha[i] === 0 ? 0 : source.ids?.[i] || 1);
  $("idLegend").replaceChildren(
    ...Array.from(ids)
      .sort((a, b) => a - b)
      .map((id) => {
        const item = document.createElement("span"),
          sw = document.createElement("i");
        sw.style.backgroundColor = "rgb(" + idColor(id).join(",") + ")";
        item.append(sw, labels[id] || "Layer " + (id - 15));
        return item;
      }),
  );
}
const litControls=Object.keys(mapDefaults).filter(id=>id.startsWith("lit"));
let litUpdateFrame=0,litSettle=0;
function syncLitControls(){
  const linked=$("litSource").value==="scene";
  $("litSimpleControls").hidden=linked;
  $("litSceneControls").hidden=!linked;
  $("litSceneNote").textContent=$("litEffects").value==="all"
    ? "Screen effects such as vignette can reveal tile edges."
    : "Uses the 3D lights and skybox without the background. The texture stays flat.";
  for(const id of litControls)if($(id+"Out"))
    $(id+"Out").textContent=$(id).value+(id==="litDirection" || id==="litElevation" ? "°" : "%");
}
function updateLitTexture(){
  syncLitControls();
  scheduleDockChanges();
  if($("previews").dataset.view!=="map" || mapTab!=="lit")return;
  // Dragging the light only changes this composite, never the other maps.
  clearTimeout(litSettle);
  const redraw=()=>{
    litUpdateFrame=0;
    if($("previews").dataset.view==="map" && mapTab==="lit")drawOutput();
  };
  if(!litUpdateFrame)litUpdateFrame=requestAnimationFrame(redraw);
  litSettle=setTimeout(()=>{
    litSettle=0;
    if(Math.max(result.width,result.height)>512)redraw();
  },150);
}
// Freeze the lighting inputs for a whole export. Keep the image projection
// perpendicular to the UV plane even when sampling oblique reflections.
function linkedLighting(){
  const light=currentLighting(true),mask=previewMapUsage();
  const orientation=$("litOrientation").value;
  const floor=orientation==="floor" || (orientation==="auto" && meshState.type==="floorPlane");
  const front=floor?[0,1,0]:[0,0,1];
  const target=orbitTarget();
  const angle=unit(currentCamera().map((v,i)=>v-target[i]));
  const reflection=$("litReflection").value;
  if(reflection==="off")light.studio=0;
  const direction=reflection==="camera" && dot(angle,front)>.02 ? angle : front;
  const effects=$("litEffects").value;
  const post=renderPostOptions({transparent:true,color:"#000000"});
  if(effects!=="all")Object.assign(post,{bloom:0,chroma:0,grain:0,vignette:0,scan:0,pixel:1});
  // Lighting and map AO are controlled in the 3D panel independently of grading.
  mask.opacity=true;
  const amount=mask.height && meshState.reliefMode==="mesh" ? meshState.displacement : 0;
  return {light,mask,floor,direction,front,post,effects,amount,quality:meshState.quality};
}
function renderLinkedTexture(maps,pixels,settings,width=maps.w,height=maps.h){
  const {floor,direction,front,light,mask,amount,quality,effects}=settings;
  const live=previewMaterialFromMaps(maps,pixels);
  const ratio=previewPlaneAspect(live),x=1.4*Math.min(1,ratio),y=1.4*Math.min(1,1/ratio);
  const mats={main:live},eye=front.map(v=>v*5);
  const camera={eye,orthoDirection:direction,
    mvp:matMultiply(orthographic(-x,x,-y,y,.05,16),lookAt(eye))};
  const mesh=displaceMesh(makeMesh(floor?"floorPlane":"plane",amount?quality:1,
    amount?mats:null,1,ratio),mats,amount,1,mask.normal?light.normalInfluence:0);
  const bake={live,mesh,camera,light:{...light},mask,post:settings.post};
  const saved=visibilityCache;
  try{
    return drawMesh({render:true,bake,width,height,post:effects!=="off",skybox:false,transparent:true});
  }finally{
    visibilityCache=saved;
  }
}
async function prepareLinkedLighting(){
  if($("litSource").value==="scene")await loadSkybox($("skyboxPreset").value);
}
function litCanvas(m,display){
  const limit=display ? (litSettle ? 512 : 1024) : Infinity;
  const step=Math.max(1,Math.ceil(Math.max(m.w,m.h)/limit));
  const cfg=Object.fromEntries(litControls.map(id=>[id,$(id).value]));
  const linked=cfg.litSource==="scene"?linkedLighting():null;
  const key=JSON.stringify([step,cfg,linked],(name,value)=>
    name==="environment" || name==="atlas" ? !!value : value);
  if(m.canvases.lit && m.litKey===key && m.litSky===linked?.light.environment)return m.canvases.lit;
  const color=m.albedo ?? result.getContext("2d").getImageData(0,0,m.w,m.h).data;
  if(linked){
    const baked=renderLinkedTexture(m,color,linked,Math.ceil(m.w/step),Math.ceil(m.h/step));
    m.litKey=key;
    m.litSky=linked.light.environment;
    return m.canvases.lit=baked;
  }
  m.litSky=null;
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil(m.w/step);
  canvas.height=Math.ceil(m.h/step);
  const pixels=bakeLitMap(m,color,cfg,step);
  canvas.getContext("2d").putImageData(new ImageData(pixels,canvas.width,canvas.height),0,0);
  m.litKey=key;
  return m.canvases.lit=canvas;
}
function getMapCanvas(m, kind, display = false) {
  if(kind==="lit")return litCanvas(m,display);
  if (kind === "materialId" && display) updateIdLegend(m.source);
  const key = kind === "packed" && display ? "packed-" + $("packView").value : kind;
  if (m.canvases[key]) return m.canvases[key];
  let pixels = getMapPixels(m, kind);
  if (kind === "packed" && display) {
    pixels = new Uint8ClampedArray(pixels);
    for (let i = 0; i < pixels.length; i += 4) {
      if ($("packView").value === "alpha") pixels[i] = pixels[i + 1] = pixels[i + 2] = pixels[i + 3];
      pixels[i + 3] = 255;
    }
  }
  const c = document.createElement("canvas");
  c.width = m.w;
  c.height = m.h;
  c.getContext("2d").putImageData(new ImageData(pixels, m.w, m.h), 0, 0);
  return (m.canvases[key] = c);
}
function getMaps() {
  if (!mapSource) return null;
  if (mapCache) return mapCache;
  const cfg = getMapConfig(),
    data = createMaps(mapSource, cfg);
  return installMaps(data,cfg);
}
function installMaps(data,cfg) {
  const scale = data.calibration;
  $("materialPhysicalScaleField").hidden = !scale;
  $("materialPhysicalScaleOut").value = cfg.materialPhysicalScale + "%";
  $("heightScaleHint").textContent = scale
    ? scale.width.toFixed(3) +
      " Ã— " +
      scale.height.toFixed(3) +
      " m. Mid-gray is the reference surface; the 16-bit height PNG spans " +
      parseFloat(scale.range.toPrecision(3)) +
      " m from black to white."
    : "White is raised and black is recessed. Image heights are estimated from luminance.";
  return (mapCache = { scalars: {}, ...data, source: mapSource, cfg, canvases: {} });
}
function drawOutput() {
  if (!renderedTarget) return;
  const view = $("previews").dataset.view,
    m = view === "map" ? getMaps() : null,
    canvas = m ? getMapCanvas(m, mapTab, true) : result,
    // Keep zoom and scroll stable when interactive lighting uses a smaller bake.
    w = m?.w ?? canvas.width,
    h = m?.h ?? canvas.height;
  if (!w || !h) return;
  const snapshot = placementJob===job || (m && mapTab==="lit") ? null : capturePreviewTransition(e.after);
  const n = e.tile.checked ? 3 : 1,
    scale = Math.min(1, 1024 / Math.max(w, h)),
    pw = Math.max(1, Math.round(w * scale)),
    ph = Math.max(1, Math.round(h * scale));
  e.after.width = pw * n;
  e.after.height = ph * n;
  const ac = e.after.getContext("2d");
  ac.imageSmoothingEnabled = false;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) ac.drawImage(canvas, x * pw, y * ph, pw, ph);
  e.after.setAttribute("aria-label", view === "map" ? mapTab + " map" : "Converted texture");
  updateZoom();
  finishPreviewTransition(e.after, snapshot);
  window.syncSplit?.();
  syncTextureMotion();
  editorEvents.dispatchEvent(new Event("output-drawn"));
}
function setMapTabUI(tab) {
  if(tab==="lit")syncLitControls();
  const changed = tab !== mapTab;
  mapTab = tab;
  $("mapPanelTitle").textContent = "Material maps";
  $("mapSelectorField").hidden = false;
  $("mapSelector").value = tab;
  document.querySelectorAll("[data-map-panel]").forEach((p) => {
    p.hidden = p.dataset.mapPanel !== tab;
    if (changed && !p.hidden) revealUI(p);
  });
}
function syncMapViewToggle() {
  const b = $("mapViewToggle");
  b.textContent = $("previews").dataset.view === "three" ? "Show map" : "Show 3D";
  b.setAttribute("aria-label", b.textContent);
}
// The inspector borrows the canvas. Only explicit canvas selections replace
// the user's preferred view, even across several consecutive map edits.
let mapReturnView = null;
function previewInspectorMap(tab) {
  const view = $("previews").dataset.view;
  mapReturnView ??= view === "map" ? mapTab : view;
  setMapTabUI(tab);
  selectView("map");
}
function finishMapInspection() {
  const key = mapReturnView;
  mapReturnView = null;
  if (!key || $("previews").dataset.view !== "map") return;
  if (Object.hasOwn(mapNames,key)) {
    if (mapTab === key) return;
    setMapTabUI(key);
    selectView("map");
  } else selectView(key);
}
function activateMapTab(tab) {
  if ($("previews").dataset.view !== "three") previewInspectorMap(tab);
  else {
    setMapTabUI(tab);
    syncMapViewToggle();
  }
  document.querySelector(".settings-grid").scrollTop = 0;
}
function updateMaterialView() {
  if (historyRestoring || !renderedTarget) return;
  const view = $("previews").dataset.view;
  if (view === "map") {
    const names = { ...mapNames, normal: "Normal Â· " + ($("normalFormat").value === "dx" ? "DirectX" : "OpenGL") };
    $("summary").textContent = result.width + " Ã— " + result.height + " Â· " + names[mapTab];
  } else if (view === "three") {
    $("summary").textContent =
      result.width + " Ã— " + result.height + " Â· " + $("meshSelect").selectedOptions[0].textContent + " preview";
    $("previewStatus").textContent = "3D";
    queueMeshUpdate(true);
  } else {
    $("summary").textContent = result.width + " Ã— " + result.height + " Â· " + outputColorMode();
  }
}
function updateMapSetting() {
  syncLitControls();
  scheduleDockChanges();
  for (const id of [
    "heightStrength",
    "normalStrength",
    "roughnessBase",
    "roughnessVariation",
    "mapAOStrength",
    "metallicAmount",
    "emissionThreshold",
    "emissionAmount",
    "thicknessAmount",
  ])
    $(id + "Out").textContent = $(id).value + "%";
  $("heightSmoothOut").textContent = $("heightSmooth").value + " px";
  $("mapAORadiusOut").textContent = $("mapAORadius").value;
  syncPackingUI();
  // Keep the last complete maps usable during a native upgrade. Edits
  // return to the cached preview, then rebuild native maps off-thread.
  if (fullRendering || result.width>PREVIEW_MAX || result.height>PREVIEW_MAX) {
    schedule();
    return;
  }
  mapCache=null;
  if ($("previews").dataset.view === "map") {
    drawOutput();
    updateZoom();
  }
  updateMaterialView();
}

function previewMapUsage() {
  const m = Object.fromEntries(previewKinds.map((kind) => [kind, $("previewUse_" + kind).checked]));
  m.occlusion = m.occlusion && $("postAO").checked ? (+$("postAOStrength").value * +$("postAOMap").value) / 10000 : 0;
  return m;
}
const allPreviewMaps = Object.fromEntries(previewKinds.map((k) => [k, true]));
function emissionGain(material) {
  return material.maps?.cfg?.emissionMode === "auto" ? material.maps.source.emissionGain || 1 : 1;
}
function previewMaskFor(surface, mask) {
  if (["main", "wall", "floor"].includes(surface)) return mask;
  return /^prop_(p14|b2)_/.test(surface)
    ? { ...allPreviewMaps, emission: meshState.sceneLights ? Math.min(1, meshState.lampPower) : 0 }
    : allPreviewMaps;
}
function previewMapsChanged() {
  syncOutputLook();
  if (!historyRestoring) queueMeshUpdate(true);
}
function initMapUsage() {
  try {
    const saved = JSON.parse(localStorage.getItem("crowtex.exportMaps"));
    if (Array.isArray(saved)) for (const kind of mapKinds) $("exportUse_" + kind).checked = saved.includes(kind);
  } catch {}
  for (const kind of mapKinds) {
    $("exportUse_" + kind).addEventListener("change", () => syncMapExport(true));
    if (previewKinds.includes(kind)) $("previewUse_" + kind).addEventListener("input", previewMapsChanged);
  }
  $("exportSelectAll").addEventListener("click", () => {
    for (const kind of mapKinds) $("exportUse_" + kind).checked = true;
    syncMapExport(true);
  });
  $("exportSelectNone").addEventListener("click", () => {
    for (const kind of mapKinds) $("exportUse_" + kind).checked = false;
    syncMapExport(true);
  });
  $("resetPreviewMaps").addEventListener("click", () => {
    for (const id of previewMapIds) $(id).checked = true;
    previewMapsChanged();
  });
  initPainterExport();
  $("downloadMapZip").addEventListener("click", exportBundle);
  $("animationOptions").addEventListener("input",()=>syncMapExport());
  matchMedia("(max-width: 599px)").addEventListener("change",()=>{
    if($("exportDialog").open && animationFormat() && !mapExportBusy)syncMapExport();
  });
  $("cancelAnimationExport").onclick=()=>stopAnimationExport("Export cancelled.");
  $("exportDialog").addEventListener("close",()=>stopAnimationExport(""));
  syncMapExport();
}
const packingPresets = {
  urp: ["metallic", "occlusion", "zero", "smoothness"],
  hdrp: ["metallic", "occlusion", "one", "smoothness"],
  terrain: ["metallic", "occlusion", "height", "smoothness"],
  orm: ["occlusion", "roughness", "metallic", "one"],
};
function syncPackingUI() {
  const values = "RGBA".split("").map((k) => $("pack" + k).value);
  $("packPreset").value =
    Object.keys(packingPresets).find((k) => packingPresets[k].every((v, i) => v === values[i])) || "custom";
  $("emissionThreshold").closest(".field").hidden = $("emissionMode").value !== "bright";
}

function initMaps() {
  $("litOpenLight").onclick=()=>openPreviewPanel("light");
  $("litOpenPost").onclick=()=>openPreviewPanel("post");
  syncLitControls();
  $("mapSelector").addEventListener("change", () => activateMapTab($("mapSelector").value));
  $("mapViewToggle").addEventListener("click", () =>
    $("previews").dataset.view === "three" ? previewInspectorMap(mapTab) : selectView("three"),
  );
  $("packPreset").addEventListener("change", () => {
    const p = packingPresets[$("packPreset").value];
    if (!p) return;
    "RGBA".split("").forEach((k, i) => ($("pack" + k).value = p[i]));
    queueMapUpdate();
  });
  $("packView").addEventListener("change", () => {
    if (mapTab === "packed") {
      drawOutput();
      updateZoom();
    }
  });
  $("idLegend").replaceChildren(
    ...[
      "Background",
      "Base",
      "Joints",
      "Accents",
      "Glass",
      "Trim & frame",
      "Paint",
      "Vegetation",
      "Metal",
      "Emission",
      ...Array.from({ length: 8 }, (_, i) => "Layer " + (i + 1)),
    ].map((name, i) => {
      const item = document.createElement("span"),
        sw = document.createElement("i");
      sw.style.backgroundColor = "rgb(" + idColor(i < 10 ? i : i + 6).join(",") + ")";
      item.append(sw, name);
      return item;
    }),
  );
  for (const [i, k] of "RGBA".split("").entries()) $("pack" + k).value = packingPresets.urp[i];
  syncPackingUI();

  for (const id of Object.keys(mapDefaults)) $(id).addEventListener("input", litControls.includes(id) ? updateLitTexture : queueMapUpdate);
  $("mapsReset").addEventListener("click", () => {
    for (const [id, val] of Object.entries(mapDefaults)) {
      if (typeof val === "boolean") $(id).checked = val;
      else $(id).value = val;
    }
    updateMapSetting();
  });

  document
    .querySelectorAll("[data-export-map]")
    .forEach((b) => b.addEventListener("click", () => exportMap(b.dataset.exportMap)));
  $("exportMapBundle").addEventListener("click", showMapExport);
  initMapUsage();
  initMeshControls();
}
