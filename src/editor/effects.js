"use strict";

const textureFxIds = [
    "fxGrain",
    "fxSharp",
    "fxBlur",
    "fxPixel",
    "fxSolar",
    "fxSolarLimit",
    "fxInvert",
    "fxSepia",
    "fxHue",
    "fxPoster",
    "fxChroma",
    "fxBleed",
    "fxJitter",
    "fxScan",
    "fxVignette",
  ],
  postDefaults = {
    postBloom: false,
    postChroma: false,
    postGrain: false,
    postVignette: false,
    postScan: false,
    postPixel: false,
    postGrade: false,
    postAO: true,
    postBloomStrength: "45",
    postBloomThreshold: "72",
    postBloomRadius: "16",
    postChromaStrength: "25",
    postGrainStrength: "22",
    postVignetteStrength: "35",
    postScanStrength: "20",
    postPixelSize: "3",
    postExposure: "0",
    postSaturation: "100",
    postContrast: "100",
    postAOStrength: "100",
    postAOMap: "100",
    postAOContrast: "100",
    postAORadius: "100",
    postAOSamples: "6",
    postTone: "linear",
    postGamma: "100",
    postBrightness: "0",
    postBalance: false,
    postShadows: "#808080",
    postMidtones: "#808080",
    postHighlights: "#808080",
    postBalanceStrength: "100",
    postBalanceLuma: true,
    postGrainSize: "2",
    postGrainColor: "0",
    postGrainAnimated: false,
    postBloomKnee: "20",
    postChromaStart: "0",
    postGrainRate: "24",
    postGrainBias: "0",
    postVignetteStart: "22",
    postVignetteFeather: "78",
    postScanPitch: "2",
    postScanWidth: "50",
  };
let previewTab = "scene";
const fxPreviewCache = new Map(),
  fxMaterialSamples = new Map();
const collapsedFxSections = new Set(),
  expandedPostEffects = new Set(["Bloom"]);
const postFxSections = ["Lighting", "Color", "Lens & signal"];
const textureFxSections = { surface: "Surface", color: "Color", signal: "Signal & lens" };
const fxLayouts = {};
const textureFxSamples = {
  fxGrain: { grain: 0.85 },
  fxSharp: { sharp: 1 },
  fxBlur: { blur: 1 },
  fxPixel: { pixel: 1 },
  fxSolar: { solar: 0.85 },
  fxInvert: { invert: 0.9 },
  fxSepia: { sepia: 0.95 },
  fxHue: { hue: 112 },
  fxPoster: { poster: 4 },
  fxChroma: { chroma: 0.9 },
  fxBleed: { bleed: 1 },
  fxJitter: { jitter: 1 },
  fxScan: { scan: 0.7 },
  fxVignette: { vignette: 0.85 },
};
const postFxSamples = {
  Bloom: ["Lighting", { bloom: 1.5, threshold: 0.62, radius: 28 }],
  AO: ["Lighting", {}],
  Grade: ["Color", { tone: 2, exposure: 0.42, contrast: 1.35 }],
  Balance: [
    "Color",
    { balance: 0.85, shadows: [-0.4, 0, 0.75], midtones: [-0.15, 0.15, 0.62], highlights: [0.8, 0.21, -0.2] },
  ],
  Chroma: ["Lens & signal", { chroma: 1.6 }],
  Grain: ["Lens & signal", { grain: 0.95, grainSize: 1 }],
  Vignette: ["Lens & signal", { vignette: 0.9 }],
  Scan: ["Lens & signal", { scan: 0.75, scanPitch: 3 }],
  Pixel: ["Lens & signal", { pixel: 6 }],
};
function syncFxFields(animate = false) {
  syncFxSections("texture", animate);
  setDisclosure($("fxSolarLimit").closest(".field"), +e.fxSolar.value !== 0, animate === true, e.fxSolar);
}
function selectPostEffect(key, toggle = false) {
  if (!$("post-controls-" + key)) return;
  if (desktopInspector()) {
    collapsedFxSections.delete("post:" + postFxSamples[key][0]);
    if (toggle && expandedPostEffects.has(key)) expandedPostEffects.delete(key);
    else expandedPostEffects.add(key);
  } else selectMobileEffect("post", key, toggle);
  syncPostUI(true);
}
const toneFields = ["postTone", "postExposure", "postSaturation", "postContrast", "postGamma", "postBrightness"];
const toneLooks = {
  "Neutral": ["linear", 0, 100, 100, 100, 0],
  "ACES Â· Studio": ["aces", 0, 100, 100, 100, 0],
  "ACES Â· Daylight": ["aces", 25, 108, 103, 104, 1],
  "Filmic Â· Soft": ["filmic", 24, 84, 92, 112, 3],
  "Filmic Â· High contrast": ["filmic", 12, 92, 118, 103, -2],
  "Reinhard Â· Soft highlights": ["reinhard", 45, 108, 105, 110, 2],
  "Faded print": ["linear", -5, 74, 86, 108, 4],
  "Silver screen": ["aces", 8, 0, 117, 106, 0],
};
const balanceFields = ["postShadows", "postMidtones", "postHighlights", "postBalanceStrength", "postBalanceLuma"];
const balanceLooks = {
  "Neutral": ["#808080", "#808080", "#808080", 100, true],
  "Golden hour": ["#686986", "#ab866b", "#c89859", 68, true],
  "Blue hour": ["#4464ac", "#6686ae", "#9b9db3", 65, true],
  "Teal & amber": ["#328e9a", "#987665", "#c19251", 72, true],
  "Candlelight": ["#7d545b", "#b37345", "#d7a65e", 64, false],
  "Moonlight": ["#4a6298", "#57769f", "#88acc7", 74, false],
  "Forest shade": ["#507962", "#708c6d", "#a9a775", 62, true],
  "Rose dusk": ["#70578c", "#a07287", "#c39681", 65, true],
  "Neon nights": ["#703bb0", "#7769a8", "#40c4c9", 78, true],
};
const postLooks = [
  ["toneLook", "postGrade", toneFields, toneLooks],
  ["balanceLook", "postBalance", balanceFields, balanceLooks],
];
function syncPostUI(animate = false) {
  for (const [picker, , fields, looks] of postLooks) {
    $(picker).value = Object.keys(looks).find(name => fields.every((id, i) => {
      const input = $(id);
      return input.type === "checkbox" ? input.checked === looks[name][i] : input.value === String(looks[name][i]);
    })) || "";
  }
  $("postAONote").textContent = $("enableAO").checked
    ? "Radius and quality affect scene geometry. Texture AO uses the materialâ€™s occlusion map."
    : "Scene AO is off in Light â†’ Shadows. Texture AO still uses the material map.";
  syncFxSections("post", animate);
  for (const id of Object.keys(postDefaults)) {
    const out = $(id + "Out");
    if (out)
      out.textContent =
        $(id).value +
        (id === "postGrainRate"
          ? " Hz"
          : id === "postScanPitch"
            ? " px"
            : id.endsWith("Radius") || id.endsWith("Size")
              ? ""
              : "%");
  }
  syncPostGrainControls();
  syncOutputLook();
}
function syncPostGrainControls() {
  const animated = $("postGrainAnimated").checked,
    rate = $("postGrainRate"),
    bias = +$("postGrainBias").value;
  rate.disabled = !animated;
  $("postGrainBiasOut").textContent =
    bias === 0 ? "Midtones" : Math.abs(bias) + "% " + (bias < 0 ? "shadows" : "highlights");
}
function getPostSettings() {
  const on = (k) => $(k).checked,
    val = (k) => +$(k).value / 100,
    tint = (k) => hexRGB($(k).value).map((v) => (v - 128) / 127);
  return {
    bloom: on("postBloom") ? val("postBloomStrength") : 0,
    threshold: val("postBloomThreshold"),
    knee: val("postBloomKnee") * 0.5,
    radius: +$("postBloomRadius").value,
    chroma: on("postChroma") ? val("postChromaStrength") : 0,
    chromaStart: val("postChromaStart"),
    grain: on("postGrain") ? val("postGrainStrength") : 0,
    grainSize: +$("postGrainSize").value,
    grainColor: val("postGrainColor"),
    grainFrame: on("postGrainAnimated") ? Math.floor((performance.now() * +$("postGrainRate").value) / 1000) : 0,
    grainBias: val("postGrainBias"),
    grainAnimated: on("postGrainAnimated"),
    vignette: on("postVignette") ? val("postVignetteStrength") : 0,
    vignetteStart: val("postVignetteStart") * 1.14,
    vignetteFeather: val("postVignetteFeather") * 1.43,
    scan: on("postScan") ? val("postScanStrength") : 0,
    scanPitch: +$("postScanPitch").value,
    scanWidth: val("postScanWidth"),
    pixel: on("postPixel") ? +$("postPixelSize").value : 1,
    exposure: on("postGrade") ? val("postExposure") : 0,
    saturation: on("postGrade") ? val("postSaturation") : 1,
    contrast: on("postGrade") ? val("postContrast") : 1,
    tone: on("postGrade") ? { linear: 0, filmic: 1, aces: 2, reinhard: 3 }[$("postTone").value] || 0 : 0,
    gamma: on("postGrade") ? val("postGamma") : 1,
    brightness: on("postGrade") ? val("postBrightness") : 0,
    balance: on("postBalance") ? val("postBalanceStrength") : 0,
    shadows: tint("postShadows"),
    midtones: tint("postMidtones"),
    highlights: tint("postHighlights"),
    preserve: on("postBalanceLuma"),
    walk: meshState.cameraMode === "walk",
    background: hexRGB(meshState.sceneFog ? meshState.fogColor : "#121416").map((v) => v / 255),
  };
}
function postEnabled(p) {
  return (
    p.bloom ||
    p.chroma ||
    p.grain ||
    p.vignette ||
    p.scan ||
    p.pixel > 1 ||
    p.exposure ||
    p.saturation !== 1 ||
    p.contrast !== 1 ||
    p.tone ||
    p.gamma !== 1 ||
    p.brightness ||
    p.balance
  );
}
let postReplay = null,
  postFrame = 0,
  lastGrainFrame = -1;
function animatePost() {
  postFrame = 0;
  if ($("previews").dataset.view !== "three" || !$("postGrain").checked || !$("postGrainAnimated").checked) return;
  const p = getPostSettings();
  if (!postReplay || !p.grain) return;
  if (p.grainFrame !== lastGrainFrame && !meshUpdateQueued && !meshState.walkFrame && !meshState.frame) {
    lastGrainFrame = p.grainFrame;
    postReplay(p);
  }
  postFrame = requestAnimationFrame(animatePost);
}
function startPostAnimation() {
  if (
    !postFrame &&
    postReplay &&
    $("previews").dataset.view === "three" &&
    $("postGrain").checked &&
    $("postGrainAnimated").checked
  )
    postFrame = requestAnimationFrame(animatePost);
}
function fxChoices(mode) {
  if (mode === "post")
    return [...document.querySelectorAll("[data-post-select]")].map((button) => {
      const key = button.dataset.postSelect;
      return {
        key,
        label: button.querySelector("span").textContent,
        group: postFxSamples[key][0],
        active: $("post" + key).checked,
      };
    });
  return Object.keys(textureFxSamples).map((key) => {
    const field = e[key].closest(".field"),
      value = field.closest("[data-fx-group]").dataset.fxGroup;
    const group = textureFxSections[value];
    return {
      key,
      label: field.querySelector("label").textContent,
      group,
      value,
      active: +e[key].value !== +defaults[key],
    };
  });
}
function fxMaterialSample(mode) {
  if (fxMaterialSamples.has(mode)) return fxMaterialSamples.get(mode);
  const size = 96,
    isPost = mode === "post",
    type = isPost ? "window" : "brick";
  const preset = builtinMaterials[type].find(
    (card) => card.name === (isPost ? "Office tower after hours" : "Old red brick"),
  );
  const g = preset ? builtinGenerator(type, preset) : surfaceThumbnailRecipe(type),
    surface = makeSurfaceBuffers(size);
  const rgba = makeProcedural(g, size, surface);
  const sample = document.createElement("canvas");
  sample.width = sample.height = size;
  sample.getContext("2d").putImageData(new ImageData(rgba, size, size), 0, 0);
  const value = { sample, surface, size };
  fxMaterialSamples.set(mode, value);
  return value;
}
function paintFxPreview(canvas, mode, key) {
  const id = mode + ":" + key,
    w = 96,
    h = 64;
  if (!fxPreviewCache.has(id)) {
    const { sample: material, surface, size } = fxMaterialSample(mode),
      top = (size - h) / 2;
    const sample = document.createElement("canvas");
    sample.width = w;
    sample.height = h;
    const ctx = sample.getContext("2d");
    ctx.drawImage(material, 0, top, size, h, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h);
    if (key === "AO" && surface.contactShadow) {
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x,
            shadow = surface.contactShadow[(y + top) * size + x];
          for (let c = 0; c < 3; c++) pixels.data[i * 4 + c] *= 1 - shadow * 0.62;
        }
    }
    if (mode === "post")
      applyScreenEffects(pixels.data, w, h, {
        bloom: 0,
        threshold: 0.72,
        radius: 16,
        grain: 0,
        chroma: 0,
        scan: 0,
        pixel: 1,
        vignette: 0,
        exposure: 0,
        saturation: 1,
        contrast: 1,
        transparent: true,
        ...postFxSamples[key][1],
      });
    else bakeEffects(pixels.data, w, h, textureFxSamples[key]);
    ctx.putImageData(pixels, 0, 0);
    fxPreviewCache.set(id, sample);
  }
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  context.drawImage(fxPreviewCache.get(id), 0, 0, canvas.width, canvas.height);
}
function makeFxSection(mode, key, title, content) {
  const header = document.createElement("button");
  header.type = "button";
  header.className = "gen-section-head";
  header.dataset.fxSection = mode + ":" + key;
  header.innerHTML =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg><span></span>';
  header.querySelector("span").textContent = title;
  content.id = "fx-section-" + mode + "-" + key.toLowerCase().replace(/[^a-z]+/g, "-");
  content.classList.add("fx-section-content");
  header.setAttribute("aria-controls", content.id);
  content.before(header);
  header.addEventListener("click", () => {
    const id = header.dataset.fxSection;
    if (collapsedFxSections.has(id)) collapsedFxSections.delete(id);
    else collapsedFxSections.add(id);
    if (mode === "post") syncPostUI(true);
    else syncFxFields(true);
  });
  return { header, content };
}
function selectMobileEffect(mode, key, toggle = false) {
  const layout = fxLayouts[mode];
  layout.open = toggle && layout.open === key ? null : key;
  if (!toggle && !layout.rows.get(key).isOn()) layout.activeOnly = false;
}
function syncFxSections(mode, animate = false) {
  const layout = fxLayouts[mode];
  if (!layout) return;
  const desktop = desktopInspector(),
    post = mode === "post";
  if(mode==="texture" && ![...layout.rows.values()].some(r=>r.isOn())) layout.activeOnly=false;
  const { activeOnly, open, rows, sections, filter, empty } = layout;
  const enabled = [...rows.values()].filter((row) => row.isOn()).length;
  filter.firstChild.textContent = "Active (" + enabled + ")";
  filter.firstChild.setAttribute("aria-pressed", String(activeOnly));
  filter.lastChild.setAttribute("aria-pressed", String(!activeOnly));
  empty.hidden = desktop || !activeOnly || enabled > 0;
  for (const [key, row] of rows) {
    const shown = desktop || !activeOnly || row.isOn();
    const expanded = desktop ? !post || expandedPostEffects.has(key) : open === key && shown;
    if (!shown && !row.entry.hidden && row.entry.contains(document.activeElement))
      filter.firstChild.focus({ preventScroll: true });
    row.entry.hidden = !shown;
    row.button.setAttribute("aria-expanded", String(expanded));
    row.card.classList.toggle("is-selected", expanded && (!desktop || post));
    if (!post) row.toggle.checked = row.isOn();
    setDisclosure(row.panel, expanded, animate, row.button);
  }
  for (const [group, { header, content }] of sections) {
    const hasRows = [...content.children].some((el) => el.classList.contains("mobile-fx-entry") && !el.hidden);
    const visible = desktop ? !collapsedFxSections.has(mode + ":" + group) : hasRows;
    setDisclosure(content, visible, desktop && animate, header);
    header.setAttribute("aria-expanded", String(visible));
  }
}
// Keep per-effect rolls within useful ranges even when the full sliders allow extremes.
const postShuffleRanges = {
  postBloomStrength: [20, 105], postBloomThreshold: [48, 85], postBloomKnee: [8, 36], postBloomRadius: [5, 32],
  postAOMap: [50, 100], postAOContrast: [75, 175], postAORadius: [35, 155],
  postAOStrength: [25, 100], postChromaStrength: [8, 60], postChromaStart: [0, 60],
  postExposure: [-28, 32], postSaturation: [68, 132], postContrast: [85, 118],
  postGamma: [88, 115], postBrightness: [-9, 9], postBalanceStrength: [40, 90],
  postGrainStrength: [8, 43], postGrainSize: [1, 4], postGrainColor: [0, 55],
  postGrainBias: [-65, 65], postGrainRate: [12, 36],
  postVignetteStrength: [18, 68], postVignetteStart: [8, 48], postVignetteFeather: [42, 100],
  postScanStrength: [12, 54], postScanPitch: [2, 8], postScanWidth: [25, 70], postPixelSize: [2, 10],
};
function shufflePostValue(input) {
  if (input.type === "checkbox") return Math.random() < .5;
  if (input.type === "color") {
    const channel = () => (96 + Math.floor(Math.random() * 65)).toString(16);
    return "#" + channel() + channel() + channel();
  }
  if (input.tagName === "SELECT") {
    const choices = [...input.options].filter(o => o.value !== input.value && !(input.id === "postAOSamples" && +o.value > 12));
    return choices[Math.floor(Math.random() * choices.length)].value;
  }
  const [min, max] = postShuffleRanges[input.id] || [+input.min, +input.max];
  // Skip the current value, particularly for single-slider effects like Pixel.
  const current = +input.value;
  const skip = current >= min && current <= max;
  const roll = min + Math.floor(Math.random() * (max - min + (skip ? 0 : 1)));
  return skip && roll >= current ? roll + 1 : roll;
}
function addPostActions(card, panel, toggle, label) {
  const fields = [...panel.querySelectorAll("input[id], select[id]")].filter(input => Object.hasOwn(postDefaults, input.id));
  for (const action of ["shuffle", "reset"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "post-action";
    button.dataset.postAction = action;
    button.title = (action === "shuffle" ? "Shuffle " : "Reset ") + label;
    button.setAttribute("aria-label", button.title);
    button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + action + '"/></svg>';
    button.onclick = () => {
      historyCommit();
      const shuffle = action === "shuffle";
      if (shuffle) toggle.checked = true;
      for (const input of fields) assignControl(input, shuffle ? shufflePostValue(input) : postDefaults[input.id]);
      syncPostUI();
      syncPrecise();
      queueMeshUpdate(false);
      startPostAnimation();
      historyCommit();
    };
    card.append(button);
  }
}
function initFxSections(mode) {
  const post = mode === "post",
    anchor = post ? document.querySelector(".post-grid") : document.querySelector("[data-fx-group]");
  const container = anchor.parentElement,
    filter = document.createElement("div"),
    empty = document.createElement("p");
  filter.className = "mobile-fx-filter fx-switch";
  filter.setAttribute("role", "group");
  filter.setAttribute("aria-label", post ? "Filter 3D post effects" : "Filter texture effects");
  empty.className = "mobile-fx-empty";
  empty.textContent = post ? "No 3D post effects enabled." : "No texture effects enabled.";
  anchor.before(filter, empty);
  const layout = { activeOnly: true, open: null, rows: new Map(), sections: new Map(), filter, empty };
  fxLayouts[mode] = layout;
  for (const label of ["Active", "All effects"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.onclick = () => {
      layout.activeOnly = label === "Active";
      syncFxSections(mode);
    };
    filter.append(button);
  }
  const controls = post ? document.createElement("div") : container;
  if (post) {
    controls.id = "postFxSections";
    container.append(controls);
  }
  const choices = fxChoices(mode);
  const groups = post ? postFxSections.map((group) => [group, group]) : Object.entries(textureFxSections);
  for (const [key, group] of groups) {
    const content = post
      ? document.createElement("div")
      : container.querySelector('[data-fx-group="' + key + '"]');
    if (post) controls.append(content);
    layout.sections.set(key, makeFxSection(mode, key, group, content));
    const title = document.createElement("h3");
    title.className = "mobile-fx-group";
    title.textContent = group;
    content.prepend(title);
  }
  const thumbs = new Map();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries)
        if (isIntersecting) {
          paintFxPreview(target, mode, thumbs.get(target));
          observer.unobserve(target);
          thumbs.delete(target);
        }
    },
    { root: document.querySelector(".settings-grid") },
  );
  for (const { key, label, group, value } of choices) {
    const entry = document.createElement("div"),
      canvas = document.createElement("canvas");
    const card = post ? anchor.querySelector('[data-post-card="' + key + '"]') : document.createElement("div");
    const panel = post ? $("post-controls-" + key) : document.createElement("div");
    entry.className = post ? "fx-post-entry mobile-fx-entry" : "mobile-fx-entry";
    panel.classList.add("mobile-fx-controls");
    if (!post) {
      card.className = "post-card mobile-fx-row";
      card.innerHTML =
        '<label class="post-toggle"><input type="checkbox"></label><button type="button" class="post-effect-button"><span></span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>';
      card.querySelector("span").textContent = label;
      panel.id = "mobile-controls-" + key;
      panel.append(e[key].closest(".field"));
      if (key === "fxSolar") panel.append(e.fxSolarLimit.closest(".field"));
    }
    const button = card.querySelector("button"),
      toggle = card.querySelector("input");
    button.removeAttribute("aria-pressed");
    button.setAttribute("aria-controls", panel.id);
    const isOn = post ? () => toggle.checked : () => +e[key].value !== 0;
    if (!post) {
      toggle.setAttribute("aria-label", label);
      let strength = key === "fxPoster" ? 6 : key === "fxHue" ? 25 : 35;
      toggle.onchange = () => {
        const input = e[key];
        if (+input.value) strength = input.value;
        input.value = toggle.checked ? strength : 0;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        syncFxSections(mode);
      };
      button.onclick = () => {
        selectMobileEffect(mode, key, true);
        syncFxSections(mode, true);
      };
    }
    canvas.width = 42;
    canvas.height = 29;
    canvas.className = "mobile-fx-thumb";
    canvas.setAttribute("aria-hidden", "true");
    button.prepend(canvas);
    if (post) addPostActions(card, panel, toggle, label);
    thumbs.set(canvas, key);
    observer.observe(canvas);
    entry.append(card, panel);
    layout.sections.get(post ? group : value).content.append(entry);
    layout.rows.set(key, { entry, card, panel, button, toggle, isOn });
  }
  if (post) anchor.remove();
}
// During a gesture only color changes. Keep the source pixels and the mesh's
// geometry maps, and process at most one sample plus the latest pending value.
let fxDrag=null;
function startFxWorker() {
  let original;
  self.onmessage=({data:{pixels,w,h,config,palette}})=>{
    if(pixels) original=pixels;
    const output=original.slice();
    process(output,w,h,config,palette);
    self.postMessage(output,[output.buffer]);
  };
}
function makeFxWorker() {
  if(typeof Worker==="undefined") return null;
  const code=[
    "const matrices="+JSON.stringify(matrices)+",diffusionKernels="+JSON.stringify(diffusionKernels)+";",
    ...Object.entries({clamp,mix,mod,luma}).map(([key,fn])=>"const "+key+"="+fn.toString()+";"),
    ...[hash2,blurField,closest,edgeBlend,bakeEffects,process].map(fn=>fn.toString()),
    "("+startFxWorker.toString()+")();"
  ];
  const url=URL.createObjectURL(new Blob([code.join("\n")],{type:"text/javascript"}));
  try { return new Worker(url); } finally { URL.revokeObjectURL(url); }
}
function finishFxDrag() {
  if(!fxDrag) return;
  fxDrag.worker?.terminate();
  cancelAnimationFrame(fxDrag.frame);
  fxDrag=null;
  // Reuse an already generated 1K/2K source. Going back through the normal
  // generator queue would replace it with a 512px copy and rebuild it twice.
  if(!queued && !fullRendering && !genDirty && genActive && source.width>PREVIEW_MAX &&
      source.width===+e.resolution.value && typeof Worker!=="undefined" && typeof OffscreenCanvas!=="undefined") {
    syncOutputLook();
    ensureFullRender(true).then(ok=>{
      if(!ok && !queued && !fullRendering && !fxDrag && !renderedFull) schedule();
    });
  } else schedule();
}
function previewFxDrag() {
  const view=$("previews").dataset.view;
  if(!historyDragging || queued || fullRendering || !renderedTarget || (genActive && genDirty) ||
      view==="map" || (view==="three" && (!renderer || isScene(meshState.type) || decalComposite?.result))) return false;
  if(!fxDrag) {
    const [w,h]=targetDimensions(Math.min(+e.resolution.value,384));
    const canvas=document.createElement("canvas");
    canvas.width=w;
    canvas.height=h;
    const ctx=canvas.getContext("2d");
    ctx.imageSmoothingEnabled=e.filter.value==="smooth";
    const sw=source.width,sh=source.height,side=Math.min(sw,sh);
    if(e.sizing.value==="crop") ctx.drawImage(source,(sw-side)/2,(sh-side)/2,side,side,0,0,w,h);
    else ctx.drawImage(source,0,0,w,h);
    let worker;
    try { worker=makeFxWorker(); } catch { worker=null; }
    const state=fxDrag={worker,frame:0,pending:false,busy:false};
    cancelUpgrade();
    renderedFull=false;
    cancelStageFade(e.after.parentElement);
    let pixels=ctx.getImageData(0,0,w,h).data;
    function sample() {
      state.frame=0;
      if(state!==fxDrag || !state.pending || state.busy) return;
      state.pending=false;
      state.busy=true;
      const config=getConfig(),palette=getPalette();
      if(worker) {
        worker.postMessage({pixels,w,h,config,palette},pixels?[pixels.buffer]:[]);
        pixels=null;
      } else {
        const data=pixels.slice();
        process(data,w,h,config,palette);
        show(data);
      }
    }
    function show(data) {
      if(state!==fxDrag) return;
      state.busy=false;
      if(view!==$("previews").dataset.view || queued || fullRendering) return finishFxDrag();
      if(view==="three") drawMesh(null,{pixels:data,w,h});
      else {
        ctx.putImageData(new ImageData(data,w,h),0,0);
        const out=e.after.getContext("2d"),n=e.tile.checked?3:1;
        const pw=e.after.width/n,ph=e.after.height/n;
        out.clearRect(0,0,e.after.width,e.after.height);
        for(let y=0;y<n;y++) for(let x=0;x<n;x++) out.drawImage(canvas,x*pw,y*ph,pw,ph);
        window.syncSplit?.();
        editorEvents.dispatchEvent(new Event("output-drawn"));
      }
      if(state.pending) state.frame=requestAnimationFrame(sample);
    }
    if(worker) {
      worker.onmessage=event=>show(event.data);
      worker.onerror=worker.onmessageerror=finishFxDrag;
    }
    state.sample=sample;
  }
  fxDrag.pending=true;
  if(!fxDrag.busy && !fxDrag.frame) fxDrag.frame=requestAnimationFrame(fxDrag.sample);
  return true;
}

function initFx() {
  for(const kind of ["pointerup","pointercancel","blur"]) window.addEventListener(kind,finishFxDrag);
  for (const [picker, toggle, fields, looks] of postLooks) {
    const select = $(picker);
    for (const name of Object.keys(looks)) select.add(new Option(name, name));
    select.options[0].disabled = true;
    select.onchange = () => {
      const look = looks[select.value];
      if (!look) return;
      historyCommit();
      fields.forEach((id, i) => assignControl($(id), look[i]));
      $(toggle).checked = true;
      syncPostUI();
      syncPrecise();
      queueMeshUpdate(false);
      historyCommit();
    };
  }
  $("enableAO").addEventListener("input", () => syncPostUI());
  initFxSections("texture");
  initFxSections("post");
  e.fxSolar.addEventListener("input", () => syncFxFields(true));
  compactMedia.addEventListener?.("change", () => {
    syncFxFields();
    syncPostUI();
  });
  document
    .querySelectorAll("[data-post-select]")
    .forEach((b) => b.addEventListener("click", () => selectPostEffect(b.dataset.postSelect, true)));
  for (const id of Object.keys(postDefaults))
    $(id).addEventListener("input", () => {
      const key = id.slice(4);
      if ($(id).type === "checkbox" && $(id).checked && $("post-controls-" + key) && !historyRestoring) {
        expandedPostEffects.add(key);
      }
      syncPostUI(true);
      if (id === "postAORadius") requestLightingDraw({target: $(id)});
      else queueMeshUpdate(false);
      startPostAnimation();
    });
  $("fxReset").addEventListener("click", () => {
    historyCommit();
    for (const id of textureFxIds) e[id].value = defaults[id];
    syncFxFields();
    clearPreset();
    schedule();
    historyCommit();
  });
  $("postReset").addEventListener("click", () => {
    historyCommit();
    for (const [id, v] of Object.entries(postDefaults)) assignControl($(id), v);
    syncPostUI();
    syncPrecise();
    queueMeshUpdate(false);
    historyCommit();
  });
  $("meshSettings").addEventListener("click", () => togglePreviewPanel(false));
  $("meshPost").addEventListener("click", () => togglePreviewPanel(true));
  $("close3DSettings").addEventListener("click", () => closePreviewPanel());
  syncPostUI();
  syncFxFields();
}
