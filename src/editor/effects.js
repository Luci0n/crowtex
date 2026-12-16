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
let previewTab = "scene",
  postSelection = "Bloom",
  textureFxSelection = "fxGrain",
  fxPickerMode = "texture";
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
  const desktop = desktopInspector();
  syncFxSections("texture", animate);
  setDisclosure($("fxSolarLimit").closest(".field"), +e.fxSolar.value !== 0, animate === true, e.fxSolar);
  if (desktop) updateFxPicker("texture");
}
function selectPostEffect(key, toggle = false) {
  if (!$("post-controls-" + key)) return;
  postSelection = key;
  if (desktopInspector()) {
    collapsedFxSections.delete("post:" + postFxSamples[key][0]);
    if (toggle && expandedPostEffects.has(key)) expandedPostEffects.delete(key);
    else expandedPostEffects.add(key);
  } else selectMobileEffect("post", key, toggle);
  syncPostUI(true);
}
function syncPostUI(animate = false) {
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
  if (desktopInspector()) updateFxPicker("post");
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
function updateFxPicker(mode) {
  const post = mode === "post",
    button = $(post ? "postFxPicker" : "textureFxPicker"),
    key = post ? postSelection : textureFxSelection;
  const choice = fxChoices(mode).find((item) => item.key === key);
  if (!choice) return;
  button.querySelector(".fx-picker-name").textContent = choice.label;
  const canvas = button.querySelector("canvas");
  if (canvas.dataset.fxKey !== key) {
    paintFxPreview(canvas, mode, key);
    canvas.dataset.fxKey = key;
  }
}
function openFxPicker(mode) {
  fxPickerMode = mode;
  $("fxPickerTitle").textContent = mode === "post" ? "Choose post effect" : "Choose texture effect";
  const groups = [...new Set(fxChoices(mode).map((choice) => choice.group))];
  $("fxPickerGroup").replaceChildren(
    new Option("All effects", ""),
    ...groups.map((group) => new Option(group, group)),
  );
  $("fxPickerSearch").value = "";
  renderFxPicker();
  $("fxPickerDialog").showModal();
  revealUI($("fxPickerDialog"), 0.52, 4);
  $("fxPickerSearch").focus();
}
function renderFxPicker() {
  const mode = fxPickerMode,
    post = mode === "post",
    active = post ? postSelection : textureFxSelection;
  const group = $("fxPickerGroup").value,
    filter = $("fxPickerSearch").value.trim().toLowerCase();
  const matches = fxChoices(mode).filter(
    (choice) =>
      (!group || choice.group === group) &&
      (!filter || (choice.label + " " + choice.group).toLowerCase().includes(filter)),
  );
  $("fxPickerCount").textContent = matches.length ? String(matches.length) : "No effects";
  const grid = $("fxPickerGrid");
  grid.closest(".dialog-scroll").scrollTop = 0;
  grid.replaceChildren(
    ...matches.map((choice) => {
      const button = document.createElement("button"),
        canvas = document.createElement("canvas"),
        label = document.createElement("span");
      button.type = "button";
      button.className = "builtin-preset-card";
      button.classList.toggle("is-enabled", choice.active);
      button.setAttribute("aria-current", String(choice.key === active));
      if (choice.active) button.setAttribute("aria-label", choice.label + " (active)");
      canvas.width = 96;
      canvas.height = 64;
      canvas.setAttribute("aria-hidden", "true");
      label.textContent = choice.label;
      paintFxPreview(canvas, mode, choice.key);
      button.append(canvas, label);
      button.addEventListener("click", () => {
        $("fxPickerDialog").close();
        if (post) {
          selectPostEffect(choice.key);
          $("post-controls-" + choice.key).scrollIntoView({ block: "nearest" });
        } else {
          textureFxSelection = choice.key;
          collapsedFxSections.delete("texture:" + choice.value);
          syncFxFields(true);
          const field = e[choice.key].closest(".field");
          field.scrollIntoView({ block: "nearest" });
          revealUI(field);
        }
      });
      return button;
    }),
  );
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
    thumbs.set(canvas, key);
    observer.observe(canvas);
    entry.append(card, panel);
    layout.sections.get(post ? group : value).content.append(entry);
    layout.rows.set(key, { entry, card, panel, button, toggle, isOn });
  }
  if (post) anchor.remove();
}
function initFx() {
  initFxSections("texture");
  initFxSections("post");
  $("textureFxPicker").addEventListener("click", () => openFxPicker("texture"));
  $("postFxPicker").addEventListener("click", () => openFxPicker("post"));
  $("fxPickerSearch").addEventListener("input", renderFxPicker);
  $("fxPickerGroup").addEventListener("change", renderFxPicker);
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
        postSelection = key;
        expandedPostEffects.add(key);
      }
      syncPostUI(true);
      queueMeshUpdate(false);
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
