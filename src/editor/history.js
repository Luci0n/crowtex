"use strict";

/* Editable material history and portable, versioned preset files. */
const historyLimit = 60,
  presetStorageKey = "crowtex.materialPresets.v1";
let materialHistory = [],
  historyIndex = -1,
  historyTimer = 0,
  historyReady = false,
  historyRestoring = false,
  historyDragging = false,
  materialPresets = [];
const shadowControlDefaults = {
  shadowBias: 25, specularOcclusion: true, specularStrength: 75,
  ...Object.fromEntries([1,2,3].flatMap(i=>[
    ["lamp"+i+"CastShadows",true],["lamp"+i+"ShadowStrength",85],["lamp"+i+"ShadowSoftness",0]
  ])),
};
const environmentControlDefaults = {
  ...shadowControlDefaults,
  decalWall: "none",
  skyboxPreset: "studio",
  showSkybox: true,
  skyBlur: 28,
  skyPower: 100,
  skyOnly: false,
  skyShadows: true,
  reflectionYaw: 0,
  reflectionPitch: 0,
};
const presetPreviewIds = [
  ...previewMapIds,
  ...Object.keys(postDefaults),
  "meshSelect",
  "decalWall",
  "meshProjection",
  "meshFov",
  "meshAngleStep",
  "meshSnap",
  "sceneTarget",
  "previewMode",
  "meshRepeat",
  "meshReliefMode",
  "meshDisplacement",
  "meshDetail",
  "previewNormal",
  "meshWire",
  "studioReflections",
  "skyboxPreset",
  "showSkybox",
  "skyBlur",
  "skyPower",
  "skyOnly",
  "skyShadows",
  "reflectionYaw",
  "reflectionPitch",
  "lightPreset",
  "lightType",
  "lightColor",
  "lightPower",
  "lightAmbient",
  "lightFill",
  "meshLight",
  "lightElevation",
  "lightDistance",
  "castShadows",
  ...Object.keys(shadowControlDefaults),
  "enableAO",
  "shadowStrength",
  "shadowSoftness",
  "aoStrength",
  "sceneLights",
  "sceneFog",
  "lampPower",
  "fogDensity",
  "fogColor",
];
const deepCopy = (x) => JSON.parse(JSON.stringify(x));
function captureMaterialState() {
  return {
    generator: validateGenerator(projectGenerator()),
    generated: genActive,
    fabricPreviewReturn: normalizeFabricPreviewReturn(fabricPreviewReturn),
    processing: Object.fromEntries(paramIds.map((id) => [id, e[id].value])),
    palette: customColors.slice(),
    maps: getMapConfig(),
    preview: Object.fromEntries(
      presetPreviewIds.map((id) => {
        const node = $(id);
        return [id, node.type === "checkbox" ? node.checked : node.value];
      }),
    ),
  };
}
function syncHistoryButtons() {
  const back = historyIndex > 0,
    forward = historyIndex >= 0 && historyIndex < materialHistory.length - 1;
  for (const id of ["undoMaterial", "undoMenu"]) $(id).disabled = !back;
  for (const id of ["redoMaterial", "redoMenu"]) $(id).disabled = !forward;
}
function resetMaterialHistory() {
  if (!historyReady) return;
  clearTimeout(historyTimer);
  materialHistory = [captureMaterialState()];
  historyIndex = 0;
  syncHistoryButtons();
}
function historyCommit() {
  clearTimeout(historyTimer);
  if (!historyReady || historyRestoring) return;
  const state = captureMaterialState(),
    prev = materialHistory[historyIndex];
  if (prev && JSON.stringify(state) === JSON.stringify(prev)) return;
  if (prev && prev.generated !== state.generated) {
    resetMaterialHistory();
    return;
  }
  materialHistory.splice(historyIndex + 1);
  materialHistory.push(state);
  if (materialHistory.length > historyLimit) materialHistory.shift();
  historyIndex = materialHistory.length - 1;
  syncHistoryButtons();
}
function historySchedule() {
  if (!historyReady || historyRestoring || historyDragging) return;
  clearTimeout(historyTimer);
  historyTimer = setTimeout(historyCommit, 180);
}

function assignControl(node, value) {
  if (value === undefined || !node) return;
  // Projects and presets saved before single cards became displacement planes.
  if (node.id === "meshSelect" && value === "upright") value = "plane";
  if (node.type === "checkbox") {
    if (typeof value === "boolean") node.checked = value;
    return;
  }
  if (node.type === "color") {
    node.value = safeHex(value, node.value);
    return;
  }
  if (node.type === "range") {
    const { min, max } = sliderBounds(node);
    node.value = String(safeNum(value, +node.value, min, max));
    return;
  }
  if (node.tagName === "SELECT" && [...node.options].some((o) => o.value === String(value)))
    node.value = String(value);
}
function restoreMaterialState(state, asPreset = false, travel = false) {
  if (!travel && connectionEdit) finishConnection();
  historyRestoring = true;
  fabricPreviewReturn = normalizeFabricPreviewReturn(state.fabricPreviewReturn);
  try {
    job++;
    if (asPreset || state.generated) {
      bindConnection(validateGenerator(state.generator));
      genActive = true;
      genDirty = true;
      layerSerial = Math.max(0, ...gen.layers.flatMap((l) => [l.id, l.maskSeed]));
      selectedLayer = -1;
      editingLayer = false;
      updateGenControls();
    } else {
      genActive = false;
      genDirty = false;
      $("genResume").hidden = false;
    }
    for (const id of paramIds) {
      if (id === "resolution") setResolution(safeNum(state.processing?.[id], DEFAULT_RESOLUTION, 16, MAX_RESOLUTION));
      else assignControl(e[id], state.processing?.[id] ?? defaults[id]);
    }
    if (Array.isArray(state.palette)) {
      const colors = state.palette.filter((v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)).slice(0, 64);
      if (colors.length >= 2) customColors = colors;
      selectedColor = 0;
      refreshCustomUI();
    }
    for (const id of Object.keys(mapDefaults)) assignControl($(id), state.maps?.[id] ?? mapDefaults[id]);
    mapCache = null;
    for (const id of presetPreviewIds)
      assignControl(
        $(id),
        state.preview?.[id] ??
          (/^lamp[123]CastShadows$/.test(id) ? state.preview?.castShadows : undefined) ??
          (/^lamp[123]ShadowStrength$/.test(id) ? state.preview?.shadowStrength : undefined) ??
          (id === "meshFov"
            ? 60
            : id === "meshReliefMode"
              ? "mesh"
              : (environmentControlDefaults[id] ?? (previewMapIds.includes(id) ? true : postDefaults[id]))),
      );
    // Apply preview values through the existing handlers, without drawing intermediate states.
    for (const id of presetPreviewIds) {
      if (id === "lightPreset") continue;
      const el = $(id);
      if (id === "meshSelect" || id === "sceneTarget" || id === "previewMode")
        el.dispatchEvent(new Event("change", { bubbles: true }));
      else el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (
      !Object.hasOwn(state, "fabricPreviewReturn") &&
      genActive &&
      gen.type === "fabric" &&
      fabricLayout(gen.surfacePattern) === "rug" &&
      meshState.type === "plane" &&
      $("meshDetail").value === "64"
    ) {
      fabricPreviewReturn = { mesh: "cube", quality: "32" };
    }
    assignControl($("lightPreset"), state.preview?.lightPreset);
    syncPostUI();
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
    syncPrecise();
    clearPreset();
    schedule();
  } finally {
    historyRestoring = false;
  }
}
function historyTravel(delta) {
  historyCommit();
  const next = historyIndex + delta;
  if (next < 0 || next >= materialHistory.length) return;
  historyIndex = next;
  restoreMaterialState(materialHistory[next],false,true);
  syncHistoryButtons();
  notify(delta < 0 ? "Undo" : "Redo");
}
function presetStatus(msg = "") {
  $("presetError").textContent = msg;
}
function persistPresetList() {
  try {
    localStorage.setItem(presetStorageKey, JSON.stringify(materialPresets));
    return true;
  } catch (err) {
    presetStatus("Browser storage unavailable. Export a JSON backup.");
    return false;
  }
}
function refreshPresetList(selected = "") {
  const list = $("materialPresetList"),
    wanted = selected || list.value,
    visible = materialPresets.filter(
      (p) =>
        connectionAllowed(p.state.generator.type) && matchesPresetSearch(p.name, p.state.generator) &&
        (!favoritesOnly() || presetFavorites.has("saved:" + p.id)),
    );
  list.replaceChildren(
    ...visible.map((p) => new Option((presetFavorites.has("saved:" + p.id) ? "★ " : "") + p.name, p.id)),
  );
  if (visible.some((p) => p.id === wanted)) list.value = wanted;
  else if (visible.length) list.selectedIndex = 0;
  const p = visible.find((x) => x.id === list.value);
  for (const id of ["loadMaterialPreset", "exportMaterialPreset", "deleteMaterialPreset", "favoriteSavedPreset"])
    $(id).disabled = !p;
  const favorite = !!p && presetFavorites.has("saved:" + p.id);
  $("favoriteSavedPreset").setAttribute("aria-pressed", String(favorite));
  $("favoriteSavedPreset").innerHTML = '<span aria-hidden="true">' + (favorite ? "★" : "☆") + "</span> Favorite";
  $("presetInfo").textContent = p
    ? materials[p.state.generator.type].label +
      " · " +
      p.state.generator.layers.length +
      (p.state.generator.layers.length === 1 ? " layer · " : " layers · ") +
      p.state.processing.resolution +
      " px"
    : materialPresets.length
      ? "No matching saved presets. Clear search or turn off Favorites to see more."
      : "No saved presets. Save your current material to start a collection.";
  $("savedPresetCount").textContent = visible.length + " of " + materialPresets.length + " saved presets";
}
