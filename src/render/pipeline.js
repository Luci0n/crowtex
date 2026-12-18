"use strict";

// Carry the interaction through worker completion and the final resolution
// upgrade, even if the pointer has already been released.
let placementJob=-1, skipMeshFade=false;
function placementChange() {
  genChange();
  placementJob=job;
}
function queueMeshUpdate(heavy = false, direct = false) {
  if ($("previews").dataset.view==="three" && (direct || placementJob===job)) {
    skipMeshFade=true;
    cancelStageFade($("meshCanvas").parentElement);
  }
  if (historyRestoring || $("previews").dataset.view !== "three" || meshUpdateQueued || (queued && genDirty))
    return;
  meshUpdateQueued = true;
  const slow = heavy || lastMeshMs > 85;
  if (slow && !fullRendering && !skipMeshFade) showRenderHint("Updating 3D");
  const run = () => {
    meshUpdateQueued = false;
    const now = performance.now();
    try {
      if ($("previews").dataset.view === "three") {
        const oldCanvas = $("meshCanvas").hidden ? $("meshSoftCanvas") : $("meshCanvas"),
          snapshot = skipMeshFade ? null : capturePreviewTransition(oldCanvas, true);
        skipMeshFade=false;
        $("transformArea").finishPlacement?.();
        refreshMeshTextures();
        drawMesh();
        finishPreviewTransition($("meshCanvas").hidden ? $("meshSoftCanvas") : $("meshCanvas"), snapshot);
        startMeshSpin();
      }
    } finally {
      lastMeshMs = performance.now() - now;
      finishRenderHint();
    }
  };
  if (slow) afterPaint(run);
  else requestAnimationFrame(run);
}
function queueMapUpdate() {
  // Never invalidate a displayed 2K map before the replacement is ready.
  if (fullRendering || result.width>PREVIEW_MAX || result.height>PREVIEW_MAX) {
    updateMapSetting();
    return;
  }
  mapCache=null;
  if (mapUpdateQueued) return;
  mapUpdateQueued = true;
  const slow = +e.resolution.value >= 512 || $("previews").dataset.view === "three";
  if (slow && !fullRendering) showRenderHint("Updating maps");
  const run = () => {
    mapUpdateQueued = false;
    try {
      updateMapSetting();
    } finally {
      finishRenderHint();
    }
  };
  if (slow) afterPaint(run);
  else requestAnimationFrame(run);
}
function targetDimensions(size = +e.resolution.value) {
  const sw = source.width || 1,
    sh = source.height || 1,
    ratio = size / Math.max(sw, sh);
  return e.sizing.value === "fit"
    ? [Math.max(1, Math.round(sw * ratio)), Math.max(1, Math.round(sh * ratio))]
    : [size, size];
}
function syncResolution() {
  const size = +e.resolution.value;
  if (document.activeElement !== $("resolutionNumber")) $("resolutionNumber").value = size;
  document
    .querySelectorAll("button[data-resolution]")
    .forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.resolution === size)));
  $("highResNote").hidden = size <= PREVIEW_MAX;
  $("renderFull").textContent = fullRendering
    ? "Rendering full resolutionâ€¦"
    : renderedFull && renderedTarget === size
      ? "Full resolution rendered"
      : "Render now";
  $("renderFull").disabled = fullRendering || (renderedFull && renderedTarget === size);
}

// One idle upgrade per settled preview. Exports can join the same promise.
let upgradeTimer, activeUpgrade;
function cancelUpgrade() {
  clearTimeout(upgradeTimer);
  activeUpgrade?.controller.abort();
}
function queueUpgrade() {
  clearTimeout(upgradeTimer);
  const seq=renderSequence;
  function settle() {
    if (queued || seq!==renderSequence || renderedFull || fullRendering) return;
    if (historyDragging) {
      upgradeTimer=setTimeout(settle,200);
      return;
    }
    ensureFullRender(true);
  }
  upgradeTimer=setTimeout(settle,850);
}
function ensureFullRender(automatic=false) {
  clearTimeout(upgradeTimer);
  if (activeUpgrade && !activeUpgrade.controller.signal.aborted) return activeUpgrade.promise;
  const controller=new AbortController();
  const task={controller};
  activeUpgrade=task;
  task.promise=renderNative(controller.signal,automatic).finally(()=>{
    if(activeUpgrade===task) activeUpgrade=null;
  });
  return task.promise;
}
async function renderNative(signal,automatic) {
  if (!queued && renderedFull && renderedTarget === +e.resolution.value) return true;
  fullRendering = true;
  syncResolution();
  showRenderHint("Rendering full resolution");
  try {
    await new Promise((r) => afterPaint(r));
    if (signal.aborted) return false;
    let generated=null, prepared=null;
    const desired = +e.resolution.value,
      revision = job;
    if (
      genActive &&
      desired > PREVIEW_MAX &&
      typeof Worker !== "undefined" &&
      typeof OffscreenCanvas !== "undefined" &&
      (genDirty || source.width !== desired)
    ) {
      try {
        generated = await generateInWorker(projectGenerator(), desired, null, signal);
        if (signal.aborted) return false;
        if (revision !== job || desired !== +e.resolution.value || !genActive) {
          notify("Settings changed. Render again for the new texture.");
          return false;
        }

      } catch (err) {
        if (signal.aborted) return false;
        if (automatic) throw err;
        console.warn("Background renderer unavailable; rendering locally.", err);
      }
    }
    if (desired>PREVIEW_MAX && typeof Worker!=="undefined" && typeof OffscreenCanvas!=="undefined" &&
        typeof prepareNativeFrame==="function" && (generated || !genActive || (!genDirty && source.width===desired))) {
      try {
        prepared=await prepareNativeFrame(generated,desired,signal);
        if (signal.aborted || revision!==job || desired!==+e.resolution.value) return false;
        generated=prepared.generated;
        try { await stageNativeTextures(prepared,signal); }
        catch (error) { console.warn("Using direct texture upload",error); }
        if (signal.aborted || revision!==job || desired!==+e.resolution.value) return false;
      } catch (error) {
        if (signal.aborted) return false;
        // Transferred buffers are no longer owned here. An explicit render
        // can regenerate locally. Idle upgrades must never lock the editor.
        if (automatic) throw error;
        generated=null;
        console.warn("Native worker unavailable; rendering locally.",error);
      }
    }
    if (generated) applyGeneratedPreview(generated,desired);
    queued = false;
    render(true,0,prepared);
    return true;
  } catch (err) {
    $("error").textContent = "Full-resolution render failed. Try a smaller resolution.";
    console.error(err);
    return false;
  } finally {
    if (activeUpgrade?.controller.signal===signal) {
      fullRendering = false;
      syncResolution();
      if (queued) schedule();
      else finishRenderHint();
    }
  }
}

function render(full = false, draftSize = 0, prepared = null) {
  if (!full) cancelUpgrade();
  const start = performance.now();
  try {
    const requested = +e.resolution.value,
      size = draftSize || (full ? requested : Math.min(requested, PREVIEW_MAX));
    if (genActive && source.width !== Math.max(256, size)) genDirty = true;
    regenerate(size);
    if (!source.width || !source.height) return;
    const sw = source.width,
      sh = source.height,
      ratio = size / Math.max(sw, sh),
      fit = e.sizing.value === "fit",
      w = fit ? Math.max(1, Math.round(sw * ratio)) : size,
      h = fit ? Math.max(1, Math.round(sh * ratio)) : size;
    renderedTarget = requested;
    renderedFull = size === requested;
    result.width = w;
    result.height = h;
    const rc = result.getContext("2d", { willReadFrequently: true });
    let image;
    if (prepared) {
      image=new ImageData(prepared.pixels,w,h);
      mapSource=prepared.fields;
      installMaps(prepared.maps,prepared.mapConfig);
    } else {
      rc.imageSmoothingEnabled = e.filter.value === "smooth";
      if (e.sizing.value === "crop") {
        const crop = Math.min(sw, sh);
        rc.drawImage(source, (sw - crop) / 2, (sh - crop) / 2, crop, crop, 0, 0, w, h);
      } else rc.drawImage(source, 0, 0, w, h);
      image=rc.getImageData(0,0,w,h);
      mapSource=finishPixels(image.data,w,h,genActive ? generatedSurface : null,getConfig(),getPalette(),e.tile.checked);
      mapCache=null;
    }
    if(motionLoop?.paused && motionLoop.ink.maps.source!==mapSource){
      const kind=genActive && motionKind(projectGenerator());
      if(!kind || motionLoop.key!==motionRecipe(kind).key)clearMaterialMotion();
    }
    rc.putImageData(image, 0, 0);
    if ($("previews").dataset.view!=="three") $("transformArea").finishPlacement?.();
    refreshTransformImage();
    const sourceFade = capturePreviewTransition(e.before),
      sourceScale = Math.min(1, 1024 / Math.max(sw, sh));
    e.before.width = Math.max(1, Math.round(sw * sourceScale));
    e.before.height = Math.max(1, Math.round(sh * sourceScale));
    e.before.getContext("2d").drawImage(source, 0, 0, e.before.width, e.before.height);
    drawOutput();
    $("sourceSize").textContent = originalW + " Ã— " + originalH;
    $("resultSize").textContent = w + " Ã— " + h;
    $("summary").textContent = w + " Ã— " + h + " Â· " + outputColorMode();
    for (const k of ["brightness", "contrast", "saturation", "dither", "seam", ...textureFxIds])
      $(k + "Out").textContent = e[k].value + (k === "fxHue" ? "Â°" : k === "fxPoster" ? "" : "%");
    syncFxFields();
    $("ditherScaleOut").textContent = e.ditherScale.value + "Ã—";
    $("bitsOut").textContent = e.bits.value;
    $("gammaOut").textContent = (+e.gamma.value / 100).toFixed(2);
    $("alphaOut").textContent = +e.alpha.value === 0 ? "Off" : e.alpha.value;
    setVisibility();
    syncOutputLook();
    syncResolution();
    updatePalette(image.data,prepared?.stats);
    updateZoom();
    finishPreviewTransition(e.before, sourceFade);
    updateMaterialView();
    syncPrecise();
    if (!renderedFull) {
      if (!draftSize) queueUpgrade();
      const [tw, th] = targetDimensions();
      $("summary").textContent = tw + " Ã— " + th + " Â· " + size + " px preview";
    }
  } finally {
    lastRenderMs = performance.now() - start;
    finishRenderHint();
  }
}
function applyGeneratedPreview(data, W) {
  source.width = source.height = W;
  generatedSurface = data.surface;
  source.getContext("2d").putImageData(new ImageData(data.rgba, W, W), 0, 0);
  originalW = originalH = W;
  filename = projectGenerator().type + "-" + projectGenerator().seed;
  $("fileinfo").textContent = filename + ".png";
  genDirty = false;
}
// Keep raw buffers before palette, FX and map processing. One entry per exact recipe and size.
const previewLRU = new Map();
let previewBytes = 0;
function rememberPreview(key, data) {
  const bytes = data.rgba.byteLength + Object.values(data.surface).reduce((n, v) => n + (v?.byteLength || 0), 0);
  const budget = (navigator.deviceMemory <= 4 ? 12 : 32) * 1024 * 1024;
  if (bytes > budget) return;
  while (previewBytes + bytes > budget) {
    const oldest = previewLRU.keys().next().value;
    previewBytes -= previewLRU.get(oldest).bytes;
    previewLRU.delete(oldest);
  }
  previewLRU.set(key, { data, bytes });
  previewBytes += bytes;
}
async function rawPreview(g, w, stale) {
  const key = w + ":" + JSON.stringify(g),
    hit = previewLRU.get(key);
  if (hit) {
    previewLRU.delete(key);
    previewLRU.set(key, hit);
    return hit.data;
  }
  const data = await generateInWorker(g, w, stale);
  if (data && !stale()) rememberPreview(key, data);
  return data;
}
// The preview cache owns its buffers. Copy the small draft into the
// finishing worker, transfer only dedicated native jobs.
let draftController;
async function finishDraft(data,w) {
  const controller=draftController=new AbortController();
  try {
    return await prepareNativeFrame(data,w,controller.signal,true);
  } catch (error) {
    if (!controller.signal.aborted) console.warn("Using local preview processing",error);
    return null;
  } finally {
    if (draftController===controller) draftController=null;
  }
}
async function renderScheduled(seq) {
  if (!queued || fullRendering || seq !== renderSequence || previewWorkerBusy) return;
  const W = Math.max(256, Math.min(+e.resolution.value, PREVIEW_MAX)),
    revision = job,
    background = +e.resolution.value>PREVIEW_MAX && typeof prepareNativeFrame==="function" &&
      typeof Worker!=="undefined" && typeof OffscreenCanvas!=="undefined" &&
      $("previews").dataset.view==="three";
  let prepared=null;
  if (
    genActive &&
    (genDirty || source.width !== W) &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined"
  ) {
    previewWorkerBusy = true;
    const placing=placementJob===revision;
    if (!placing) showRenderHint("Updating texture");
    try {
      const stale = () => !queued || fullRendering || seq !== renderSequence || revision !== job || !genActive;
      const recipe = structuredClone(projectGenerator());
      if (
        !placing && W === 512 &&
        historyDragging &&
        ["door", "window", "grass", "fabric"].includes(recipe.type) &&
        !previewLRU.has(W + ":" + JSON.stringify(recipe))
      ) {
        // Allow one in-flight draft to finish during a continuous drag. Only
        // the exact current revision can ever become the settled preview.
        const drag = historyDragging;
        const cancelled = () => stale() && (!queued || fullRendering || !genActive ||
          historyDragging !== drag || projectGenerator().type !== recipe.type || projectGenerator().seed !== recipe.seed);
        const draft = await rawPreview(recipe, 256, cancelled);
        if (cancelled()) return;
        applyGeneratedPreview(draft, 256);
        render(false, 256);
        if (stale()) {
          genDirty = true;
          return;
        }
        await new Promise((resolve) => afterPaint(resolve));
        if (stale()) return;
      }
      // Finish one stable-resolution sample during a continuous drag instead
      // of cancelling every worker band as the next pointer event arrives.
      const gesture=placing && historyDragging;
      const cancelled=()=>stale() && (!gesture || historyDragging!==gesture ||
        !queued || fullRendering || !genActive || placementJob!==job);
      const data = await rawPreview(recipe, W, cancelled);
      if (gesture && stale() && !cancelled()) {
        applyGeneratedPreview(data,W);
        render(false,Math.min(+e.resolution.value,PREVIEW_MAX));
        genDirty=true;
        return;
      }
      if (!queued || fullRendering || seq !== renderSequence || revision !== job || !genActive) return;
      if (background) {
        prepared=await finishDraft(data,W);
        if (stale()) return;
      }
      applyGeneratedPreview(data, W);
    } catch (err) {
      console.warn("Background preview unavailable; rendering locally.", err);
    } finally {
      previewWorkerBusy = false;
      if (queued && !fullRendering && (seq !== renderSequence || revision !== job)) schedule();
      else finishRenderHint();
    }
  } else if (background && (!genActive || source.width===W)) {
    prepared=await finishDraft(null,W);
  }
  if (!queued || fullRendering || seq !== renderSequence) return;
  queued = false;
  render(false,0,prepared);
}
let renderTimer;
function schedule() {
  draftController?.abort();
  scheduleDockChanges();
  cancelUpgrade();
  historySchedule();
  renderedFull = false;
  queued = true;
  ++renderSequence;
  // Sample the latest input once per frame instead of postponing every
  // preview until the pointer stops. The running worker schedules its successor.
  const dragging = historyDragging && genActive && genDirty;
  if (dragging && (renderTimer || previewWorkerBusy)) return;
  clearTimeout(renderTimer);
  const slow =
    (genDirty && projectGenerator().type === "door") ||
    lastRenderMs > 85 ||
    +e.resolution.value >= 512 ||
    $("previews").dataset.view === "three" ||
    (genDirty && (projectGenerator().type === "foliage" || projectGenerator().type === "leaves"));
  renderTimer = setTimeout(
    () => {
      renderTimer = null;
      const seq = renderSequence;
      if (!queued || fullRendering || previewWorkerBusy) return;
      if (slow && !(genActive && genDirty)) {
        showRenderHint("Updating texture");
        afterPaint(() => renderScheduled(seq));
      } else renderScheduled(seq);
    },
    genDirty && genActive && !dragging ? 42 : 16,
  );
}
