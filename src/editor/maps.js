"use strict";

/* Material maps use the pre-quantization source. Procedural materials carry their
   own geometry and roughness buffers; imported images use a luminance estimate. */

function captureMapSource(data, w, h) {
  const luminance = new Float32Array(w * h),
    alpha = new Uint8Array(w * h);
  for (let j = 0; j < w * h; j++) {
    const i = j * 4;
    luminance[j] = luma(data[i], data[i + 1], data[i + 2]) / 255;
    alpha[j] = +e.alpha.value > 0 ? (data[i + 3] >= +e.alpha.value ? 255 : 0) : data[i + 3];
  }
  const geo = genActive && generatedSurface ? generatedSurface : null;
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
  mapSource = {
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
    wrap: geo?.wrap ?? (!!geo || e.tile.checked),
  };
  mapCache = null;
  if (geo?.glazing) mapSource.glazing = resizeField(geo.glazing, geo.size, geo.size, w, h);
  if (geo?.glassCutout) mapSource.glassCutout = resizeField(geo.glassCutout, geo.size, geo.size, w, h);
  if (geo?.glassPaneAspect) mapSource.glassPaneAspect = geo.glassPaneAspect;
  if (geo?.planeAspect) mapSource.planeAspect = geo.planeAspect;
}
function getMapConfig() {
  let cfg = {};
  for (const [id, def] of Object.entries(mapDefaults))
    cfg[id] = typeof def === "boolean" ? $(id).checked : $(id).value;
  return cfg;
}
const mapNames = {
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
    const r = Math.max(1, Math.round((+cfg.mapAORadius * Math.max(w, h)) / 512)),
      near = blurField(m.heightField, w, h, Math.max(1, r >> 1), src.wrap),
      far = blurField(m.heightField, w, h, r, src.wrap);
    for (let i = 0; i < N; i++) {
      const cavity =
        Math.max(0, near[i] - m.heightField[i]) * 0.65 + Math.max(0, far[i] - m.heightField[i]) * 0.95;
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
function getMapCanvas(m, kind, display = false) {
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
  const scale = data.calibration;
  $("materialPhysicalScaleField").hidden = !scale;
  $("materialPhysicalScaleOut").value = cfg.materialPhysicalScale + "%";
  $("heightScaleHint").textContent = scale
    ? scale.width.toFixed(3) +
      " × " +
      scale.height.toFixed(3) +
      " m. Mid-gray is the reference surface; the 16-bit height PNG spans " +
      parseFloat(scale.range.toPrecision(3)) +
      " m from black to white."
    : "White is raised and black is recessed. Image heights are estimated from luminance.";
  return (mapCache = { ...data, source: mapSource, cfg, canvases: {}, scalars: {} });
}
function drawOutput() {
  if (!renderedTarget) return;
  const view = $("previews").dataset.view,
    m = view === "map" ? getMaps() : null,
    canvas = m ? getMapCanvas(m, mapTab, true) : result,
    w = canvas.width,
    h = canvas.height;
  if (!w || !h) return;
  const snapshot = capturePreviewTransition(e.after);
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
  editorEvents.dispatchEvent(new Event("output-drawn"));
}
function setMapTabUI(tab) {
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
function activateMapTab(tab) {
  setMapTabUI(tab);
  if ($("previews").dataset.view !== "three") selectView("map");
  else syncMapViewToggle();
  document.querySelector(".settings-grid").scrollTop = 0;
}
function updateMaterialView() {
  if (historyRestoring || !renderedTarget) return;
  const view = $("previews").dataset.view;
  if (view === "map") {
    const names = { ...mapNames, normal: "Normal · " + ($("normalFormat").value === "dx" ? "DirectX" : "OpenGL") };
    $("summary").textContent = result.width + " × " + result.height + " · " + names[mapTab];
  } else if (view === "three") {
    $("summary").textContent =
      result.width + " × " + result.height + " · " + $("meshSelect").selectedOptions[0].textContent + " preview";
    $("previewStatus").textContent = "3D";
    queueMeshUpdate(true);
  } else {
    $("summary").textContent = result.width + " × " + result.height + " · " + outputColorMode();
  }
}
function updateMapSetting() {
  mapCache = null;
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
  if ($("previews").dataset.view === "map") {
    drawOutput();
    updateZoom();
  }
  updateMaterialView();
}

function previewMapUsage() {
  const m = Object.fromEntries(previewKinds.map((kind) => [kind, $("previewUse_" + kind).checked]));
  m.occlusion = m.occlusion && $("postAO").checked ? +$("postAOStrength").value / 100 : 0;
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
  $("downloadMapZip").addEventListener("click", exportBundle);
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
  $("mapSelector").addEventListener("change", () => activateMapTab($("mapSelector").value));
  $("mapViewToggle").addEventListener("click", () =>
    selectView($("previews").dataset.view === "three" ? "map" : "three"),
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

  for (const id of Object.keys(mapDefaults)) $(id).addEventListener("input", queueMapUpdate);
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
