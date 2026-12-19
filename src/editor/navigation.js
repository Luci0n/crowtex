"use strict";

const cleanOutputLook = { mode: "full" };
const outputColorIds = ["brightness", "contrast", "saturation", "gamma"];
const outputEffectNames = {
  fxPixel: "Pixelation",
  fxInvert: "Invert",
  fxPoster: "Posterize",
  fxHue: "Hue",
  fxSolar: "Solarize",
  fxSepia: "Sepia",
  fxChroma: "Chromatic offset",
  fxBleed: "Color bleed",
  fxJitter: "Jitter",
  fxGrain: "Grain",
  fxSharp: "Sharpen",
  fxBlur: "Blur",
  fxScan: "Scanlines",
  fxVignette: "Vignette",
};
function activeOutputEffects() {
  const effects = [];
  const add = (label, panel, key) => effects.push({ label, panel, key });
  if (e.mode.value === "palette") add("Fixed palette", "palette");
  if (e.mode.value === "mono") add("Greyscale", "palette");
  if (e.mode.value === "rgb" && +e.bits.value < 8) add("RGB quantization", "palette");
  if (e.mode.value !== "full" && e.ditherMode.value !== "none" && +e.dither.value > 0) add("Dithering", "dither");
  for (const [id, label] of Object.entries(outputEffectNames)) if (+e[id].value) add(label, "fx", id);
  if (outputColorIds.some((id) => e[id].value !== defaults[id])) add("Color adjustments", "adjust");
  return effects;
}
function activePostEffects() {
  const p = getPostSettings(),
    s = $("previewMode").value;
  if (s !== "lit" && s !== "unlit") return [];
  const enabled = {
    Bloom: p.bloom,
    Chroma: p.chroma,
    Grain: p.grain,
    Vignette: p.vignette,
    Scan: p.scan,
    Pixel: p.pixel > 1,
    Grade: p.tone || p.exposure || p.saturation !== 1 || p.contrast !== 1 || p.gamma !== 1 || p.brightness,
    Balance: p.balance && [...p.shadows, ...p.midtones, ...p.highlights].some(Boolean),
    AO: s === "lit" && $("postAO").checked && +$("postAOStrength").value && (previewMapUsage().occlusion || (meshState.aoEnabled && meshState.aoStrength)),
  };
  return [...document.querySelectorAll("[data-post-select]")]
    .filter((b) => enabled[b.dataset.postSelect])
    .map((b) => ({ label: b.querySelector("span").textContent, panel: "post", key: b.dataset.postSelect }));
}
function openEffectSettings(effect) {
  $("activeEffectsDialog").close();
  if (effect.panel === "post") {
    openPreviewPanel("post");
    selectPostEffect(effect.key);
    revealEffectControl($("post-controls-" + effect.key));
    return;
  }
  selectPanel(effect.panel);
  if (effect.panel === "palette") {
    setPaletteTab("edit");
    return;
  }
  if (effect.panel === "fx") {
    const choice = fxChoices("texture").find((row) => row.key === effect.key);
    if (choice) {
      collapsedFxSections.delete("texture:" + choice.value);
      if (!desktopInspector()) selectMobileEffect("texture", choice.key);
      syncFxFields();
      revealEffectControl(e[choice.key].closest(".field"));
    }
  }
}
function revealEffectControl(field) {
  const inspector = document.querySelector(".settings-grid"),
    frame = inspector.getBoundingClientRect(),
    rect = field.getBoundingClientRect();
  if (rect.top < frame.top || rect.bottom > frame.bottom) inspector.scrollTop += rect.top - frame.top - 8;
}
function renderEffectsList(list, items, empty) {
  const signature = items.map((item) => item.label).join("|");
  if (list.dataset.signature === signature) return;
  list.dataset.signature = signature;
  if (!items.length) {
    const li = document.createElement("li");
    li.className = "effects-empty";
    li.textContent = empty;
    list.replaceChildren(li);
    return;
  }
  list.replaceChildren(
    ...items.map((effect) => {
      const row = document.createElement("li"),
        b = document.createElement("button"),
        label = document.createElement("span");
      b.type = "button";
      label.textContent = effect.label;
      b.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      b.prepend(label);
      b.addEventListener("click", () => openEffectSettings(effect));
      row.append(b);
      return row;
    }),
  );
}
// Derive badges from values, so reset, history and project restore need no dirty flags.
let dockFrame=0, dockTip=null, dockTarget=null;
function scheduleDockChanges() {
  scheduleSettingMarkers();
  if (!dockFrame) dockFrame=requestAnimationFrame(syncDockChanges);
}
function showDockChanges(button) {
  hideDockChanges();
  if (!button.dataset.summary) return;
  dockTarget=button;
  dockTip=document.createElement("div");
  dockTip.className="dock-summary";
  dockTip.setAttribute("aria-hidden","true");
  dockTip.textContent=button.dataset.summary;
  document.body.append(dockTip);
  const box=button.getBoundingClientRect(), tip=dockTip.getBoundingClientRect();
  const left=desktopInspector()?box.left-tip.width-10:box.left+(box.width-tip.width)/2;
  dockTip.style.left=clamp(left,8,innerWidth-tip.width-8)+"px";
  dockTip.style.top=clamp(desktopInspector()?box.top:box.top-tip.height-10,8,innerHeight-tip.height-8)+"px";
}
function hideDockChanges() {
  dockTip?.remove();
  dockTip=dockTarget=null;
}
function syncDockChanges() {
  dockFrame=0;
  const groups={generate:[],resize:[],palette:[],adjust:[],dither:[],fx:[],maps:[],texture:[]};
  const text=id=>$(id).selectedOptions?.[0]?.textContent.trim() ?? $(id).value;
  const label=id=>$(id).labels?.[0]?.textContent.trim() || id.replace(/([A-Z])/g," $1");
  const changed=(group,id,def=defaults[id],name=label(id))=>{
    const node=$(id), check=node.type==="checkbox";
    if ((check ? node.checked : node.value)!==def)
      groups[group].push(name+" "+(check ? node.checked?"on":"off" : text(id)));
  };
  if (genActive) {
    const current=validateGenerator(gen), base=validateGenerator({type:gen.type});
    const names=new Set();
    for (const [key,value] of Object.entries(current)) {
      if (key==="layers" || JSON.stringify(value)===JSON.stringify(base[key])) continue;
      if (key==="seed") names.add("Seed "+value);
      else if (key==="surfacePattern") names.add(surfacePatterns[gen.type]?.[value] || "Layout");
      else if (typeof value==="string" && value.startsWith("#")) names.add("Colors");
      else if (key==="detail") names.add("Surface details");
      else names.add("Design");
    }
    groups.generate.push(...names,...current.layers.map(l=>l.name+(l.enabled?"":" (hidden)")));
  }
  changed("resize","resolution",String(DEFAULT_RESOLUTION),"Resolution");
  changed("resize","sizing",defaults.sizing,"Sizing");
  changed("resize","filter",defaults.filter,"Resampling");
  changed("palette","mode",defaults.mode,"Color mode");
  changed("palette","bits",defaults.bits,"Bits");
  changed("palette","palette",defaults.palette,"Palette");
  if (e.mode.value==="palette" && e.palette.value===defaults.palette) groups.palette.push(text("palette"));
  for(const id of outputColorIds) changed("adjust",id);
  for (const id of outputGroups.dither) changed("dither",id);
  for(const [id,name] of Object.entries(outputEffectNames)) changed("fx",id,defaults[id],name);
  changed("fx","fxSolarLimit",defaults.fxSolarLimit,"Solarize threshold");
  for (const [id,def] of Object.entries(mapDefaults)) {
    const name=id.replace(/^mapAO/, "AO").replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^AO/, "AO ");
    changed("maps",id,def,name.charAt(0).toUpperCase()+name.slice(1));
  }
  changed("texture","seam");
  changed("texture","alpha");
  if (e.tile.checked) groups.texture.push("Tiled preview");
  for (const button of document.querySelectorAll(".dock [data-panel]")) {
    const changes=groups[button.dataset.panel], count=changes.length;

    const summary=changes.join(" · ");
    if (summary===button.dataset.summary) continue;
    button.dataset.summary=summary;
    if (count) button.dataset.changes=String(count);
    else delete button.dataset.changes;
    if (count) button.setAttribute("aria-description",summary);
    else button.removeAttribute("aria-description");
    if (button===dockTarget) showDockChanges(button);
  }
}
for (const button of document.querySelectorAll(".dock [data-panel]")) {
  button.addEventListener("pointerenter",event=>{if (event.pointerType==="mouse") showDockChanges(button);});
  button.addEventListener("focus",()=>{if (button.matches(":focus-visible")) showDockChanges(button);});
  for(const type of ["blur","pointerleave","click"]) button.addEventListener(type,hideDockChanges);
}
document.addEventListener("keydown",event=>{if(event.key==="Escape") hideDockChanges();});
window.addEventListener("resize",hideDockChanges);

function syncOutputLook() {
  scheduleDockChanges();
  const output = activeOutputEffects(),
    post = activePostEffects(),
    count = output.length + post.length;
  const button = $("outputLook");
  $("activeEffectsCount").textContent = count;
  button.dataset.active = String(count > 0);
  button.setAttribute("aria-label", "Active effects (" + count + ")");
  const panel = $("activeEffectsDialog");
  if (!panel.open) return;
  renderEffectsList($("outputEffectsList"), output, "No texture effects active");
  renderEffectsList($("postEffectsList"), post, "No 3D post effects active");
  $("clearListedEffects").disabled = !output.length;
  $("clearListedPostEffects").disabled = !Object.keys(postFxSamples).some((key) => $("post" + key).checked);
}
function placeEffectsDialog() {
  const button = $("outputLook"),
    panel = $("activeEffectsDialog");
  if (!panel.open) return;
  const rect = button.getBoundingClientRect();
  panel.style.bottom = Math.max(10, innerHeight - rect.top + 7) + "px";
  panel.style.maxHeight = Math.floor(Math.max(140, rect.top - 18)) + "px";
  panel.style.left =
    Math.max(10, Math.min(innerWidth - panel.offsetWidth - 10, rect.left + (rect.width - panel.offsetWidth) / 2)) +
    "px";
}
function initActiveEffects() {
  const panel = $("activeEffectsDialog"),
    button = $("outputLook");
  button.addEventListener("click", () => {
    panel.showModal();
    button.setAttribute("aria-expanded", "true");
    syncOutputLook();
    placeEffectsDialog();
    revealUI(panel, 0.72, 4);
  });
  $("closeActiveEffects").addEventListener("click", () => panel.close());
  panel.addEventListener("click", (event) => {
    if (event.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
      panel.close();
  });
  panel.addEventListener("close", () => button.setAttribute("aria-expanded", "false"));
  $("clearListedEffects").addEventListener("click", () => {
    clearOutputLook();
    $("closeActiveEffects").focus();
  });
  $("clearListedPostEffects").addEventListener("click", () => {
    historyCommit();
    for (const key of Object.keys(postFxSamples)) $("post" + key).checked = false;
    syncPostUI();
    queueMeshUpdate(false);
    historyCommit();
    $("closeActiveEffects").focus();
  });
  window.addEventListener("resize", placeEffectsDialog);
}
function clearOutputLook() {
  historyCommit();
  for (const id of [
    ...outputColorIds,
    ...Object.keys(outputEffectNames),
    "fxSolarLimit",
    "ditherScale",
    "scanOrder",
  ])
    e[id].value = defaults[id];
  for (const [id, value] of Object.entries(cleanOutputLook)) e[id].value = value;
  clearPreset();
  syncOutputLook();
  setVisibility();
  syncFxFields();
  schedule();
  historyCommit();
  $("options").open = false;
  notify("Output color and texture effects cleared");
}
$("clearOutputLook").addEventListener("click", clearOutputLook);
function setPreset(name) {
  if (!Object.hasOwn(presets, name)) return;
  $("presetSelect").value = name;
  for (const [id, value] of Object.entries({ ...defaults, ...presets[name] })) e[id].value = value;
  lastPreset = name;
  document
    .querySelectorAll("[data-preset]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.preset === name)));
  schedule();
}
function clearPreset() {
  $("presetSelect").value = "";
  lastPreset = "";
  document.querySelectorAll("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", "false"));
}
function loadFile(f) {
  if (!f) return;
  if (/\.crowtex$/i.test(f.name)) return openProject(f);
  const myJob = ++job;
  $("error").textContent = "";
  if (f.size > 40 * 1024 * 1024) {
    $("error").textContent = "Choose an image smaller than 40 MB.";
    return;
  }
  const u = URL.createObjectURL(f),
    img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(u);
    if (myJob !== job) return;
    finishConnection();
    genActive = false;
    releaseFabricPreview();
    $("genResume").hidden = false;
    originalW = img.naturalWidth;
    originalH = img.naturalHeight;
    if (!originalW || !originalH) {
      $("error").textContent = "Could not read image.";
      return;
    }
    const sc = Math.min(1, 2048 / Math.max(originalW, originalH));
    source.width = Math.max(1, Math.round(originalW * sc));
    source.height = Math.max(1, Math.round(originalH * sc));
    source.getContext("2d").drawImage(img, 0, 0, source.width, source.height);
    filename = f.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "-") || "texture";
    $("fileinfo").textContent = f.name;
    render();
    resetMaterialHistory();
    if (typeof sessionSourceChanged === "function") {
      originalImport = f;
      sessionSourceChanged();
    }
  };
  img.onerror = () => {
    URL.revokeObjectURL(u);
    if (myJob === job) $("error").textContent = "Unsupported image. Try PNG, JPEG or WebP.";
  };
  img.src = u;
}
function download(blob, name) {
  if (!blob) {
    $("error").textContent = "Export failed.";
    return;
  }
  const u = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  notify(
    name.endsWith(".crowtex")
      ? "Project download started"
      : name.endsWith(".gpl")
        ? "Palette exported"
        : name.endsWith(".json")
          ? "Material preset exported"
          : name.endsWith(".zip")
            ? "Material ZIP export started"
            : "Image export started",
  );
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
function setResolution(size) {
  size = clamp(Math.round(Number(size) || DEFAULT_RESOLUTION), 16, MAX_RESOLUTION);
  if (!Array.from(e.resolution.options).some((o) => +o.value === size)) {
    const extra = e.resolution.querySelector("[data-custom-size]");
    if (extra) extra.remove();
    const opt = new Option(String(size), String(size));
    opt.dataset.customSize = "true";
    e.resolution.add(opt);
  }
  e.resolution.value = String(size);
  $("resolutionNumber").value = size;
  clearPreset();
  schedule();
  syncResolution();
}
$("resolutionNumber").addEventListener("change", (ev) => setResolution(ev.target.value));
$("resolutionNumber").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter") {
    ev.preventDefault();
    ev.target.blur();
  }
});
$("resolutionReset").addEventListener("click", () => setResolution(DEFAULT_RESOLUTION));
$("renderFull").addEventListener("click", async () => {
  if (await ensureFullRender()) notify("Full resolution ready");
});
document
  .querySelectorAll("button[data-resolution]")
  .forEach((b) => b.addEventListener("click", () => setResolution(+b.dataset.resolution)));
if ("ResizeObserver" in window) {
  let observer = new ResizeObserver(() => updateZoom());
  for (const c of [e.before, e.after]) observer.observe(c.parentElement);
} else window.addEventListener("resize", updateZoom);
document.addEventListener("click", (ev) => {
  const menu = $("options");
  if (menu.open && !menu.contains(ev.target)) menu.open = false;
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    $("options").open = false;
    stopPick();
  }
});
for (const id of paramIds)
  e[id].addEventListener("input", () => {
    if (id === "mode") setVisibility();
    if (textureFxIds.includes(id) && previewFxDrag()) {
      if(lastPreset) clearPreset();
      return;
    }
    syncOutputLook();
    clearPreset();
    schedule();
  });
const outputGroups = {
  palette: ["mode", "bits", "palette"],
  adjust: outputColorIds,
  dither: ["ditherMode", "dither", "ditherScale", "scanOrder"],
};
function shuffleOutputGroup(group) {
  const vary = (id, min, max) => {
    e[id].value = shuffledRange(min, max, 1, +e[id].value);
  };
  if (group === "adjust") {
    vary("brightness", 86, 114);
    vary("contrast", 84, 126);
    vary("saturation", 58, 145);
    vary("gamma", 85, 118);
  } else if (group === "palette") {
    // Leave the user's custom swatches intact when trying other color modes.
    const choices = [...e.palette.options]
      .map(option => option.value)
      .filter(value => value !== "custom" && !(e.mode.value === "palette" && e.palette.value === value));
    choices.push("rgb", "mono");
    const next = choices[Math.floor(Math.random() * choices.length)];
    if (next === "rgb" || next === "mono") {
      e.mode.value = next;
      vary("bits", 2, 5);
      e.palette.value = defaults.palette;
    } else {
      e.mode.value = "palette";
      e.palette.value = next;
      e.bits.value = defaults.bits;
    }
  } else {
    const methods = [...e.ditherMode.options].map(option => option.value)
      .filter(value => value !== "none" && value !== e.ditherMode.value);
    e.ditherMode.value = methods[Math.floor(Math.random() * methods.length)];
    vary("dither", 45, 100);
    if (diffusionKernels[e.ditherMode.value]) {
      e.scanOrder.value = Math.random() < 0.5 ? "forward" : "serpentine";
      e.ditherScale.value = defaults.ditherScale;
    } else {
      vary("ditherScale", 1, 3);
      e.scanOrder.value = defaults.scanOrder;
    }
  }
}
function changeOutputGroup(group, reset) {
  historyCommit();
  if (reset) {
    for (const id of outputGroups[group]) e[id].value = defaults[id];
  } else shuffleOutputGroup(group);
  if (group === "palette") setPaletteTab("edit");
  clearPreset();
  setVisibility();
  syncOutputLook();
  schedule();
  historyCommit();
}
for (const group of Object.keys(outputGroups)) {
  $(group + "Shuffle").addEventListener("click", () => changeOutputGroup(group, false));
  $(group + "Reset").addEventListener("click", () => changeOutputGroup(group, true));
}
$("ditherColorMode").addEventListener("click", () => {
  selectPanel("palette");
  setPaletteTab("edit");
  $("paletteQuick").querySelector('[aria-pressed="true"]')?.focus();
});
e.customPalette.addEventListener("input", () => {
  const parsed = parsePalette(e.customPalette.value);
  if (!parsed) {
    $("paletteError").textContent = "Enter 2–64 valid hex colors. Keeping the last valid palette.";
    return;
  }
  customColors = parsed.map(rgbHex);
  selectedColor = 0;
  refreshCustomUI(false);
  $("paletteError").textContent = "";
  clearPreset();
  schedule();
});
$("paletteColor").addEventListener("input", (ev) => changeColor(ev.target.value));
$("paletteHex").addEventListener("input", (ev) => {
  let value = ev.target.value.trim();
  if (/^#?[0-9a-f]{6}$/i.test(value)) changeColor(value.startsWith("#") ? value : "#" + value);
});
$("paletteHex").addEventListener("blur", () => {
  $("paletteHex").value = customColors[selectedColor];
});
$("paletteAdd").addEventListener("click", () => {
  const color =
    ["#ffffff", "#000000", "#808080", "#c8c8c8"].find((c) => !customColors.includes(c)) ||
    customColors[selectedColor];
  if (!addColor(color)) return;
  const picker = $("paletteColor");
  if (typeof picker.showPicker === "function") {
    try {
      picker.showPicker();
    } catch {
      picker.focus();
    }
  } else picker.focus();
});
$("paletteRemove").addEventListener("click", () => {
  if (customColors.length <= 2) return;
  customColors.splice(selectedColor, 1);
  refreshCustomUI();
  clearPreset();
  schedule();
});
$("editCustom").addEventListener("click", () => {
  setPaletteTab("edit");
  e.mode.value = "palette";
  e.palette.value = "custom";
  clearPreset();
  setVisibility();
  schedule();
});
$("paletteSample").addEventListener("click", togglePick);
for (const canvas of [e.before, e.after]) canvas.addEventListener("click", pickCanvas);
refreshCustomUI();
$("presetSelect").addEventListener("change", () => {
  if ($("presetSelect").value) setPreset($("presetSelect").value);
  $("options").open = false;
});
let lastTexturePanel = "generate";
function setPanelUI(name) {
  editorEvents.dispatchEvent(new Event("before-panel-change"));
  const changed = name !== activePanel;
  if (changed && activePanel === "maps") finishMapInspection();
  activePanel = name;
  if (name !== "preview3d") lastTexturePanel = name;
  document.body.classList.toggle("generator-open", name === "generate");
  document.body.classList.toggle("maps-open", name === "maps");
  document.body.classList.toggle("preview-inspector", name === "preview3d");
  document.querySelectorAll("[data-inspector]").forEach((p) => (p.hidden = p.id !== "panel-" + name));
  document
    .querySelectorAll("button[data-panel]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.panel === name)));
  setVisibility();
  document.querySelector(".settings-grid").scrollTop = 0;
  syncViewportTools();
  if (changed) revealUI($("panel-" + name));
}
function selectPanel(name) {
  if (name !== "palette" && picking) stopPick();
  setPanelUI(name);
  if (name === "maps") activateMapTab(mapTab);
  else if (name === "preview3d") selectView("three");
  // Editing panels leave the current texture channel and playback intact.
}
let editorScrollBefore3D = 0,
  lastSettingsTab = "scene",
  introducedSettings = false;
function openPreviewPanel(tab) {
  if (meshFullscreenActive) exitMeshFullscreen();
  if (activePanel !== "preview3d") editorScrollBefore3D = document.querySelector(".settings-grid").scrollTop;
  introducedSettings = true;
  selectPanel("preview3d");
  setPreviewTab(tab);
}
function closePreviewPanel(restoreFocus = true) {
  const trigger = $(previewTab === "post" ? "meshPost" : "meshSettings");
  setPanelUI(lastTexturePanel);
  document.querySelector(".settings-grid").scrollTop = editorScrollBefore3D;
  if (restoreFocus && trigger.getClientRects().length) trigger.focus({ preventScroll: true });
}
function togglePreviewPanel(post) {
  if (activePanel === "preview3d" && (previewTab === "post") === post) closePreviewPanel();
  else openPreviewPanel(post ? "post" : lastSettingsTab);
}
function show3DView() {
  if ($("previews").dataset.view === "three") return;
  selectView("three");
  if (introducedSettings || previewMotion.matches) return;
  introducedSettings = true;
  // Draw attention to the controls once, without moving the editor or blocking input.
  $("meshSettings").animate?.(
    [
      { outline: "2px solid transparent" },
      { outline: "2px solid #ffffffad", offset: 0.32 },
      { outline: "2px solid transparent" },
    ],
    { duration: 1400, easing: "ease-in-out" },
  );
}
function syncViewportTools() {
  if (!$("meshSettings")) return;
  $("meshSettings").setAttribute("aria-pressed", String(activePanel === "preview3d" && previewTab !== "post"));
  $("meshPost").setAttribute("aria-pressed", String(activePanel === "preview3d" && previewTab === "post"));
}

document
  .querySelectorAll("button[data-panel]")
  .forEach((b) => b.addEventListener("click", () => selectPanel(b.dataset.panel)));
e.tile.addEventListener("input", schedule);
e.zoom.addEventListener("change", () => {
  updateZoom();
  $("options").open = false;
});
document
  .querySelectorAll("[data-preset]")
  .forEach((b) => b.addEventListener("click", () => setPreset(b.dataset.preset)));
function selectView(view) {
  if (view !== "three" && activePanel === "preview3d") closePreviewPanel(false);
  const preview = $("previews"),
    changed = preview.dataset.view !== view;
  preview.dataset.view = view;
  $("textureMotion").hidden=true;
  window.syncSplit?.();
  syncMapViewToggle();
  document.body.classList.toggle("mesh-active", view === "three");
  if (view !== "three") {
    pauseMaterialMotion();
    meshState.walkKeys.clear();
    clearJoystick();
    if (meshFullscreenActive) exitMeshFullscreen();
    if (meshState.cameraMode === "walk") setCameraMode("orbit");
  }
  if (changed) revealUI(preview);
  document
    .querySelectorAll("button[data-view]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.view === view || (view === "map" && b.dataset.view === "converted")),
      ),
    );
  if (view === "converted" || view === "compare" || view === "map") drawOutput();
  syncOutputLook();
  updateZoom();
  updateMaterialView();
}
document
  .querySelectorAll("button[data-view]")
  .forEach((b) =>
    b.addEventListener("click", () => (b.dataset.view === "three" ? show3DView() : selectView(b.dataset.view))),
  );
