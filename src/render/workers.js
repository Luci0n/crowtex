"use strict";

// Reuse compiled generators across edits. Retire idle previews and release
// full-resolution workers immediately so their large scratch buffers can go.
const idleGenerators = [];
let generatorBlob, idleLayerWorker;
// Canvas-dependent generators use the same API on both sides of the worker boundary.
function createSurfaceCanvas() {
  return typeof document === "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
}

// Serialized into the worker. All inputs are explicit, except for the kernel
// dependencies listed in generatorSource. Retain noise fields between requests.
// Frame the region where the proposed top layer changes the existing stack.
// The checkpoint contains the unmodified pixels in linear array order.
function layerDetailPreview(rgba,surface,checkpoint,w,type,inspect=false) { const data=inspect?new Uint8ClampedArray(8*w*w):null;
  const before=checkpoint.prefix || checkpoint.base, {height,roughness,metallic}=surface;
  const bins=new Float64Array(64), tile=w/8;
  const cal=surface.heightCalibration;
  const gain=cal ? w*cal.range/Math.max(.01,Math.min(cal.width,cal.height)) : 2;
  for(let y=0;y<w;y++) for(let x=0;x<w;x++) {
    const k=y*w+x, j=k*4, i=k*8;
    if (!rgba[j+3]) continue;
    const delta=Math.abs(rgba[j]-before[i])+Math.abs(rgba[j+1]-before[i+1])+Math.abs(rgba[j+2]-before[i+2])
      +90*Math.abs(roughness[k]-before[i+4])+65*Math.abs(metallic[k]/255-before[i+5]);
    bins[Math.floor(y/tile)*8+Math.floor(x/tile)]+=Math.max(0,delta-2)*rgba[j+3]/255;
    // A grazing key and broad softbox reveal both relief and finish on a flat swatch.
    const dx=(height[k+(x<w-1?1:0)]-height[k-(x?1:0)])*gain;
    const dy=(height[k+(y<w-1?w:0)]-height[k-(y?w:0)])*gain;
    const slope=(dx+dy*.65)/Math.sqrt(1+dx*dx+dy*dy);
    const gloss=1-roughness[k], metal=metallic[k]/255;
    if(data){const a=k*8;data[a]=rgba[j];data[a+1]=rgba[j+1];data[a+2]=rgba[j+2];data[a+3]=rgba[j+3];data[a+4]=128+127*dx/Math.sqrt(1+dx*dx+dy*dy);data[a+5]=128+127*dy/Math.sqrt(1+dx*dx+dy*dy);data[a+6]=255*roughness[k];data[a+7]=255*metal;} const band=(x+.56*y)/w-.72+slope*.38;
    const shine=Math.exp(-band*band/(.008+.085*roughness[k]))*gloss*(.38+.68*metal);
    const light=clamp(.97+.61*slope-.21*metal+shine*metal,.39,1.83);
    for(let c=0;c<3;c++) rgba[j+c]=rgba[j+c]*light+126*shine*(1-metal);
  }
  const span=["cracks","edge","pits","scratches","rain","speckles"].includes(type)?4:6;
  let best=-1,left=0,top=0;
  for(let y=0;y<=8-span;y++) for(let x=0;x<=8-span;x++) {
    let score=0;
    for(let b=0;b<span;b++) for(let a=0;a<span;a++)
      score+=bins[(y+b)*8+x+a]*(1-.06*((a-(span-1)/2)**2+(b-(span-1)/2)**2));
    if(score>best) {best=score;left=x*tile;top=y*tile;}
  }
  return {rgba,data,heights:inspect?height:null,left,top,side:best>0?span*tile:w};
}

function startGenerator() {
  const fields = [];
  const checkpoints = new Map();
  let layerNoise;
  self.onmessage = ({ data: { g, W, start, end, incremental, layerPreview, noise, masksOnly } }) => {
    try {
      const surface = makeSurfaceBuffers(W, end - start);
      if (masksOnly) surface.layerMasks=g.layers.map(l=>l.enabled?new Uint8Array(W*W):null);
      const checkpoint = incremental ? layerCheckpoint(g, W, checkpoints.get(W)) : null;
      if (incremental && W===512) {
        if (noise) layerNoise={seed:g.seed,data:noise};
        else if (layerNoise?.seed===g.seed) noise=layerNoise.data;
      }
      const rgba = makeProcedural(g, W, surface, start, end, fields, checkpoint, noise);
      if (masksOnly) {
        const masks=surface.layerMasks;
        self.postMessage({masks},masks.filter(Boolean).map(m=>m.buffer));
        return;
      }
      if (checkpoint) {
        checkpoint.input = null;
        checkpoints.set(W, checkpoint);
      }
      if (layerPreview && checkpoint) {
        self.postMessage(layerDetailPreview(rgba,surface,checkpoint,W,g.layers.at(-1).type,layerPreview==="inspect"),[rgba.buffer]);
        return;
      }
      const maps = Object.values(surface)
        .filter(ArrayBuffer.isView)
        .map((field) => field.buffer);
      self.postMessage({ rgba, surface }, [rgba.buffer, ...maps]);
    } catch (error) {
      checkpoints.delete(W);
      self.postMessage({ error: String(error) });
    }
  };
}

function generatorSource() {
  const data = { camoPrints, boardLayouts, customDialUnit, dialBands, dialRanges, gaugeUnits, mechanicalPanels, materials, patternMetalSlots, materialDetails, fixtureDetails, grassStyles, roadLayouts, markerFont, layerExtraValues };
  const helpers = { clamp, frac, mod, mix, smooth, smoothstep, hexRGB, luma };
  const kernels = [
    createSurfaceCanvas,
    hash2,
    periodicField,
    detailDefaults,
    blendChannel,
    roadValue,
    connectedRoad,
    roadPaintMask,
    fieldBlade,
    leafProfile,
    makeGrassTerrain,
    makeTerrainStamps,
    makeFoliageCard,
    patternCell,
    clayBrick,
    panelProfile,
    ceilingBays,
    flatConnection,
    renderConnection,
    makeHardwareSampler,
    makeElectricalSampler,
    makeCeilingSampler,
    cleanDialText,
    dialLabels,
    makeDialPrint,
    boardCount,
    boardQrModules,
    makeBoardSampler,
    makeMechanicalSampler,
    componentParams,
    panelLayout,
    makePanelSampler,
    wallpaperInk,
    camouflageSampler,
    paintPalette,
    paintedPattern,
    paintLayer,
    makeRainField,
    waterLightField,
    makeMetalSampler,
    waveSpectrum,
    makeWaterSampler,
    advancedPixel,
    fabricLayout,
    fabricIsSheer,
    fabricLace,
    fabricYarnCoverage,
    fabricMotifCoordinate,
    curtainDesign,
    makeCurtainSampler,
    fabricPatternPixel,
    carpetRosette,
    carpetStroke,
    carpetLeaf,
    carpetFloralCell,
    carpetFieldMotif,
    persianCarpetPixel,
    carpetDeformationBudget,
    carpetDeformation,
    architectureScale,
    materialHeightScale,
    layerReliefMeters,
    facadeProfile,
    apartmentBay,
    stainedPalette,
    stainedGrid,
    glassPanelConfig,
    glassPanelPixel,
    windowConfig,
    stainedRose,
    glassLace,
    glassMedallion,
    glassSprig,
    stainedHills,
    stainedSidelight,
    stainedFan,
    stainedPendant,
    stainedPanel,
    facadeAirConditioner,
    facadeWindowPixel,
    archDistance,
    frameRoughness,
    windowPixel,
    openingWallSample,
    doorConfig,
    prepareDoor,
    doorPixel,
    frameRelief,
    glazingRelief,
    glazingReflection,
    makeGlassBake,
    makeTemperedFracture,
    makeGlassCrackWriter,
    glassPaneRatio,
    makeBrokenGlassFracture,
    makeGlassFracture,
    depositRuns,
    paintBloodDecal,
    bloodPatch,
    settleBlood,
    depositSplatter,
    traceMarkerGlyph,
    paintGraffitiDecal,
    alphaEdgeDistance,
    paintStreetDecal,
    weatherDecal,
    makeDecal,
    blurField,
    geometryBase,
    geometryLayerSampler,
    structuralEdgeSampler,
    makeScratchMask,
    brickCrackRoute,
    crackChips,
    layerContactGain,
    layerContact,
    layerSilhouette,
    ivyLayer,
    frostGrowth,
    runningDrops,
    surfaceFinishLayer,
    weatherLayer,
    makeLayerMarkMask,
    layerDetailPreview,
    layerCheckpoint,
    saveLayerPixel,
    makeSurfaceBuffers,
    makeAggregateSampler,
    mineralMarks,
    makeMineralFinish,
    makeProcedural,
  ];
  return [
    '"use strict";',
    ...Object.entries(data).map(([name, value]) => "const " + name + "=" + JSON.stringify(value) + ";"),
    ...Object.entries(helpers).map(([name, fn]) => "const " + name + "=" + fn.toString() + ";"),
    ...kernels.map((fn) => fn.toString()),
    "(" + startGenerator.toString() + ")();",
  ].join("\n");
}

function createGeneratorWorker() {
  generatorBlob ??= new Blob([generatorSource()], { type: "text/javascript" });
  const url = URL.createObjectURL(generatorBlob);
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function renderBand(g, W, start, end, incremental = false, signal, noise, masksOnly = false) {
  return new Promise((resolve, reject) => {
    // Reuse the worker holding this strip's intermediate data when possible.
    const slot = g.type === "grass" ? idleGenerators.findIndex((w) => w.grassStart === start) : -1;
    const idle = incremental ? idleLayerWorker : slot < 0 ? idleGenerators.pop() : idleGenerators.splice(slot, 1)[0];
    if (incremental) idleLayerWorker = null;
    const worker = idle || createGeneratorWorker();
    worker.grassStart = g.type === "grass" ? start : undefined;
    clearTimeout(worker.retire);
    const abort=()=>finish(signal.reason);
    signal?.addEventListener("abort",abort,{once:true});
    function finish(error, data) {
      signal?.removeEventListener("abort",abort);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (error || W > PREVIEW_MAX) worker.terminate();
      else if (incremental) {
        // Pin both draft and settled checkpoints to one worker. Thumbnails and
        // full renders cannot steal or overwrite them.
        idleLayerWorker = worker;
        worker.retire = setTimeout(() => {
          if (idleLayerWorker === worker) idleLayerWorker = null;
          worker.terminate();
        }, 30000);
      } else if (idleGenerators.length >= 8) worker.terminate();
      else {
        idleGenerators.push(worker);
        worker.retire = setTimeout(() => {
          const index = idleGenerators.indexOf(worker);
          if (index !== -1) {
            idleGenerators.splice(index, 1);
            worker.terminate();
          }
        }, 60000);
      }
      if (error) reject(error);
      else resolve(data);
    }
    worker.onmessage = ({ data }) => finish(data.error ? new Error(data.error) : null, data);
    worker.onerror = worker.onmessageerror = (ev) => finish(new Error(ev.message || "Worker error"));
    try {
      if (incremental && noise) worker.noiseSeed=g.seed;
      worker.postMessage({ g, W, start, end, incremental, noise, masksOnly },noise?[noise.buffer]:[]);
    } catch (err) {
      finish(err);
    }
  });
}
// One reusable preview slab (4 MiB). The seed determines all four fields.
let previewNoise;
function sharedNoise(seed) {
  if (typeof materialGPU==="undefined" || !materialGPU.enabled.has("noise")) return null;
  if (previewNoise?.seed!==seed) previewNoise={seed,data:materialGPU.run("noise",512,seed)};
  return previewNoise.data;
}
async function generateInWorker(g, W, stale = null, signal) {
  // Stamp, fracture and layer passes require whole-image buffers. Run them
  // once. Independent rows use global coordinates and local output offsets.
  const parallel =
    W >= 256 &&
    W <= 2048 &&
    !g.wallLink && !g.layers.some((l) => l.enabled) &&
    !["decal", "leaves", "foliage", "road", "glass"].includes(g.type);
  // Large renders have an extra assembled output in memory. Bound concurrent
  // strips and leave one core free for the UI, especially on mobile devices.
  const full = W > PREVIEW_MAX;
  const limit = full ? (navigator.deviceMemory <= 4 ? 2 : 6)
    : (g.type === "door" || g.type === "window") ? 8 : 4;
  const count = parallel ? Math.max(1, Math.min(limit, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  if (stale?.()) return;
  // Keep the layer worker's copy across edits. Smaller previews and native
  // jobs skip staging, and parallel workers receive only their own rows.
  if (stale && (W === 256 || W === PREVIEW_MAX) && g.layers.length) {
    const send=W===512 && idleLayerWorker?.noiseSeed!==g.seed;
    return renderBand(g,W,0,W,true,signal,send?sharedNoise(g.seed)?.slice():null);
  }
  const noise=stale && W===512 ? sharedNoise(g.seed) : null;
  if (count === 1) return renderBand(g, W, 0, W, false, signal,noise?.slice());
  const bands = count * (!full && stale && W >= 512 && g.type !== "grass" ? Math.ceil(16 / count) : 1);
  const rows = Math.ceil(W / bands);
  let cursor = 0,
    output;
  async function consume() {
    while (cursor < W) {
      if (stale?.()) return;
      const start = cursor,
        end = Math.min(W, start + rows);
      cursor = end;
      signal?.throwIfAborted();
      const { rgba, surface } = await renderBand(g, W, start, end, false, signal,noise?.slice(start*W*4,end*W*4));
      if (stale?.()) return;
      if (!output) {
        const maps = { ...surface };
        for (const [key, value] of Object.entries(surface)) {
          if (ArrayBuffer.isView(value)) maps[key] = new value.constructor(W * W);
        }
        output = { rgba: new Uint8ClampedArray(W * W * 4), surface: maps };
      }
      output.rgba.set(rgba, start * W * 4);
      for (const [key, value] of Object.entries(surface)) {
        if (ArrayBuffer.isView(value)) output.surface[key].set(value, start * W);
      }
    }
  }
  await Promise.all(Array.from({ length: count }, consume));
  return output;
}

// The native postprocess runs separately from row generators. A single
// worker owns the complete image so diffusion and tiled effects cross rows.
function finishPixels(pixels,w,h,geo,cfg,palette,tile) {
  const fields=captureMapSource(pixels,w,h,geo,cfg.alpha,tile);
  process(pixels,w,h,cfg,palette);
  if (palette.length) {
    paletteEmissionTint(fields.rgb,pixels);
    fields.paletteEmission=true;
  }
  for (let i=0;i<w*h;i++) fields.alpha[i]=pixels[4*i+3];
  return fields;
}

function imageBuffers(value, buffers=new Set()) {
  if (ArrayBuffer.isView(value)) buffers.add(value.buffer);
  else if (value && typeof value==="object")
    for (const child of Object.values(value)) imageBuffers(child,buffers);
  return buffers;
}

function prepareNativeMesh(maps,params,light) {
  const {type,q,amount,repeat,mappedInfluence}=params;
  const main={maps,height:maps.height,w:maps.w,h:maps.h};
  const paneRatio=type==="plane" || type==="floorPlane" ? previewPlaneAspect(main) : 1;
  const mesh=displaceMesh(makeMesh(type,q,amount ? {main} : null,repeat,paneRatio),
    {main},amount,repeat,mappedInfluence);
  mesh.baked={key:JSON.stringify(light),values:getVisibility(mesh,light)};
  return {mesh,paneRatio,key:JSON.stringify(params)};
}

function finishNativeJob({data}) {
  const {generated,bitmap,w,h,filter,crop,config,palette,tile,mapConfig,kernels,geometry}=data;
  materialGPU.initWorker(kernels);
  const ctx=new OffscreenCanvas(w,h).getContext("2d",{willReadFrequently:true});
  if (generated) ctx.putImageData(new ImageData(generated.rgba,w,h),0,0);
  else {
    ctx.imageSmoothingEnabled=filter;
    const sw=bitmap.width,sh=bitmap.height,side=Math.min(sw,sh);
    if (crop) ctx.drawImage(bitmap,(sw-side)/2,(sh-side)/2,side,side,0,0,w,h);
    else ctx.drawImage(bitmap,0,0,w,h);
    bitmap.close();
  }
  const pixels=ctx.getImageData(0,0,w,h).data;
  const fields=finishPixels(pixels,w,h,generated?.surface || geometry,config,palette,tile);
  const stats=data.motion ? null : countPalette(pixels);
  const maps=createMaps(fields,mapConfig);
  const material={...maps,source:fields,cfg:mapConfig,scalars:{}};
  maps.aux=previewAux(material);
  maps.scalars=material.scalars;
  if (data.params) maps.preparedMesh=prepareNativeMesh(material,data.params,data.light);
  const output={generated:data.draft ? null : generated,pixels,fields,stats,maps,mapConfig};
  self.postMessage(output,[...imageBuffers(output)]);
}

let nativeJobBlob;
function nativeWorkerSource() {
  // Match generatorSource: use the exact loaded kernels without network
  // requests, including when a drag cancels a worker during startup.
  const shared={clamp,frac,mod,mix,smooth,smoothstep,luma,unit,cross,dot,isComplex};
  return [
    '"use strict";',
    "const matrices="+JSON.stringify(matrices)+", diffusionKernels="+JSON.stringify(diffusionKernels)+";",
    "const materialGPU=materialBackend();",
    "let visibilityCache=null;const isScene=()=>false;",
    ...Object.entries(shared).map(([key,fn])=>"const "+key+"="+fn.toString()+";"),
    ...[materialBackend,createMaterialGPU,hash2,blurField,resizeField,createMaps,sampleScalar,
      process,edgeBlend,bakeEffects,closest,captureMapSource,paletteEmissionTint,
      finishPixels,imageBuffers,topPalette,countPalette,previewAux,finishNativeJob,
      prepareNativeMesh,makeMesh,displaceMesh,sampleHeight,reliefGridAxis,previewPlaneAspect,
      glassPaneRatio,isCardMesh,visibilityInputs,getVisibility,buildRayTree,rayOccluded,bakeAO,bakeShadows
    ].map(fn=>fn.toString()),
    "self.onmessage=finishNativeJob;",
  ].join("\n");
}

async function prepareNativeFrame(generated,size,signal,draft=false) {
  nativeJobBlob ??= new Blob([nativeWorkerSource()],{type:"text/javascript"});
  const [w,h]=generated ? [size,size] : targetDimensions(size);
  const bitmap=generated ? null : await createImageBitmap(source);
  if (signal.aborted) { bitmap?.close(); return null; }
  const url=URL.createObjectURL(nativeJobBlob);
  let worker;
  try {
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      const abort=()=>reject(signal.reason);
      signal.addEventListener("abort",abort,{once:true});
      const finish=(fn,value)=>{
        signal.removeEventListener("abort",abort);
        fn(value);
      };
      worker.onmessage=ev=>finish(resolve,ev.data);
      worker.onerror=worker.onmessageerror=ev=>finish(reject,new Error(ev.message || "Image processing failed"));
      try {
        const params=$("previews").dataset.view==="three" && !isScene(meshState.type) ? meshParameters() : null;
        worker.postMessage({
          params,light:params ? visibilityInputs(currentLighting()) : null,
          draft,generated,bitmap,w,h,geometry:!generated && genActive ? generatedSurface : null,
          filter:e.filter.value==="smooth",crop:e.sizing.value==="crop",
          config:getConfig(),palette:getPalette(),tile:e.tile.checked,mapConfig:getMapConfig(),
          kernels:draft ? [] : materialGPU.verifiedMaps(w*h),
        },bitmap?[bitmap]:draft?[]:[...imageBuffers(generated)]);
      } catch (err) { finish(reject,err); }
    });
  } finally {
    worker?.terminate();
    bitmap?.close();
    URL.revokeObjectURL(url);
  }
}
