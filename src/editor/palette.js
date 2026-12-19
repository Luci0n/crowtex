"use strict";

function sample(type) {
  finishConnection();
  genActive = false;
  releaseFabricPreview();
  $("genResume").hidden = false;
  const W = 512;
  source.width = W;
  source.height = W;
  const ctx = source.getContext("2d"),
    im = ctx.createImageData(W, W),
    d = im.data;
  const hash = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      let noise = (hash(x, y) - 0.5) * 26,
        stain = (Math.sin(x * 0.016) * Math.cos(y * 0.021) + 1) * 0.5,
        r,
        g,
        b;
      if (type === "brick") {
        const row = Math.floor(y / 64),
          off = (row % 2) * 64,
          xx = (x + off) % 128,
          yy = y % 64,
          col = Math.floor(((x + off) % 512) / 128),
          edge = Math.min(xx, 127 - xx, yy, 63 - yy),
          m = edge < 4,
          tone = hash(col, row) * 17,
          l = m
            ? 73 + noise * 0.6
            : 130 + tone + noise + Math.sin(x * 0.07 + Math.sin(y * 0.04) * 2) * 9 - (edge < 8 ? 25 : 0);
        r = l + 16 - stain * 24;
        g = l * 0.68 + stain * 15;
        b = l * 0.52 + stain * 7;
      } else if (type === "concrete") {
        let l = 126 + noise + Math.sin(x * 0.045 + y * 0.028) * 9 + Math.sin(y * 0.073) * 5 + stain * 16;
        r = l + 5;
        g = l + 2;
        b = l - 7;
      } else if (type === "metal") {
        let panel = x % 128 < 3 || y % 128 < 3,
          dx = (x % 128) - 9,
          dy = (y % 128) - 9,
          rivet = dx * dx + dy * dy < 12,
          brush = (hash(0, y) - 0.5) * 19,
          l = (panel ? 48 : rivet ? 174 : 115) + noise * 0.45 + brush + stain * 15;
        r = l;
        g = l + 5;
        b = l + 11;
      } else {
        let seam = x % 128 < 3,
          grain = Math.sin(x * 0.19 + Math.sin(y * 0.012) * 2 + Math.sin(y * 0.035) * 0.8) * 12,
          l = (seam ? 50 : 125) + noise * 0.5 + grain + hash(Math.floor(x / 128), 0) * 22;
        r = l + 10;
        g = l * 0.73;
        b = l * 0.47;
      }
      let i = (y * W + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
  ctx.putImageData(im, 0, 0);
  originalW = originalH = W;
  filename = type;
  $("fileinfo").textContent = type + ".png";
  render();
  resetMaterialHistory();
  if (typeof sessionSourceChanged === "function") {
    originalImport = null;
    sessionSourceChanged();
  }
}
function getConfig() {
  return {
    bits: +e.bits.value,
    mode: e.mode.value,
    method: e.ditherMode.value,
    dither: +e.dither.value / 100,
    scale: +e.ditherScale.value,
    serpentine: e.scanOrder.value === "serpentine",
    grain: +e.fxGrain.value / 100,
    sharp: +e.fxSharp.value / 100,
    scan: +e.fxScan.value / 100,
    vignette: +e.fxVignette.value / 100,
    blur: +e.fxBlur.value / 100,
    pixel: +e.fxPixel.value / 100,
    solar: +e.fxSolar.value / 100,
    solarLimit: +e.fxSolarLimit.value / 100,
    invert: +e.fxInvert.value / 100,
    sepia: +e.fxSepia.value / 100,
    hue: +e.fxHue.value,
    poster: +e.fxPoster.value,
    chroma: +e.fxChroma.value / 100,
    bleed: +e.fxBleed.value / 100,
    jitter: +e.fxJitter.value / 100,
    contrast: +e.contrast.value / 100,
    bright: +e.brightness.value / 100,
    sat: +e.saturation.value / 100,
    gamma: +e.gamma.value / 100,
    seam: +e.seam.value / 100,
    alpha: +e.alpha.value,
  };
}
let customColors = ["#15171b", "#46505a", "#8b9293", "#ded5b7"],
  selectedColor = 0,
  activePanel = "resize",
  picking = false,
  pickPreviousView = "converted",
  toastTimer;
const rgbHex = (rgb) => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
function notify(message, duration = 1800) {
  $("toast").textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").textContent = ""), duration);
}
function refreshCustomUI(writeText = true) {
  selectedColor = clamp(selectedColor, 0, customColors.length - 1);
  const row = $("customSwatches");
  row.replaceChildren(
    ...customColors.map((hex, index) => {
      let b = document.createElement("button");
      b.type = "button";
      b.className = "custom-swatch";
      b.style.backgroundColor = hex;
      b.setAttribute("aria-label", "Select color " + hex);
      b.setAttribute("aria-pressed", String(index === selectedColor));
      b.title = hex;
      b.addEventListener("click", () => {
        selectedColor = index;
        refreshCustomUI(false);
      });
      return b;
    }),
  );
  $("paletteColor").value = customColors[selectedColor];
  $("paletteHex").value = customColors[selectedColor];
  $("customCount").textContent = customColors.length + " colors";
  $("paletteRemove").disabled = customColors.length <= 2;
  $("paletteAdd").disabled = customColors.length >= 64;
  if (writeText) {
    e.customPalette.value = customColors.join(" ");
    $("paletteError").textContent = "";
  }
}
function changeColor(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
  customColors[selectedColor] = hex.toLowerCase();
  refreshCustomUI();
  clearPreset();
  schedule();
}
function addColor(hex) {
  if (customColors.length >= 64) {
    notify("Palette is full (64 colors)");
    return false;
  }
  customColors.push(hex.toLowerCase());
  selectedColor = customColors.length - 1;
  refreshCustomUI();
  const swatches = $("customSwatches");
  swatches.scrollLeft = swatches.scrollWidth;
  clearPreset();
  schedule();
  return true;
}
function stopPick(restore = true) {
  if (!picking) return;
  picking = false;
  $("paletteSample").setAttribute("aria-pressed", "false");
  $("sampleText").textContent = "Pick";
  $("workspace").classList.remove("sampling");
  $("pickStatus").textContent = "";
  if (restore) selectView(pickPreviousView);
}
function togglePick() {
  if (picking) {
    stopPick();
    return;
  }
  if (customColors.length >= 64) {
    notify("Palette is full (64 colors)");
    return;
  }
  picking = true;
  pickPreviousView = $("previews").dataset.view;
  $("paletteSample").setAttribute("aria-pressed", "true");
  $("sampleText").textContent = "Done";
  $("workspace").classList.add("sampling");
  $("pickStatus").textContent = "Tap the texture to add a color";
  selectView("source");
}
function pickCanvas(ev) {
  if (!picking) return;
  const canvas = ev.currentTarget,
    rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = clamp(Math.floor(((ev.clientX - rect.left) * canvas.width) / rect.width), 0, canvas.width - 1),
    y = clamp(Math.floor(((ev.clientY - rect.top) * canvas.height) / rect.height), 0, canvas.height - 1);
  const pixel = canvas.getContext("2d").getImageData(x, y, 1, 1).data;
  if (pixel[3] === 0) {
    notify("Transparent pixel");
    return;
  }
  const hex = rgbHex(Array.from(pixel).slice(0, 3)),
    existing = customColors.indexOf(hex);
  if (existing !== -1) {
    selectedColor = existing;
    refreshCustomUI(false);
    notify(hex + " already in palette");
  } else if (addColor(hex)) {
    notify("Added " + hex);
  }
}
function getPalette() {
  if (e.mode.value !== "palette") return [];
  return e.palette.value === "custom"
    ? parsePalette(customColors.join(" "))
    : parsePalette(palettes[e.palette.value].join(" "));
}
function outputColorMode() {
  return { full: "Full color", palette: "Fixed palette", mono: "Greyscale" }[e.mode.value] || "RGB" + e.bits.value;
}
// Render the same crop through each color mode at thumbnail resolution.
let paletteFrame = 0;
function paletteStrip(colors) {
  return "linear-gradient(90deg," + colors.map((c,i) =>
    "#" + c.replace("#","") + " " + (100*i/colors.length) + "% " + (100*(i+1)/colors.length) + "%").join(",") + ")";
}
function choosePalette(key) {
  if ($("paletteDialog").open) $("paletteDialog").close();
  historyCommit();
  if (key === "custom" || palettes[key]) {
    e.palette.value = key;
    e.mode.value = "palette";
  } else e.mode.value = key;
  e.mode.dispatchEvent(new Event("input", {bubbles:true}));
  historyCommit();
}
function initPaletteBrowser() {
  const grid = $("paletteChoices"), dialog = $("paletteDialog"), search = $("paletteSearch");
  for (const button of $("paletteQuick").querySelectorAll("[data-color-mode]"))
    button.onclick = () => choosePalette(button.dataset.colorMode);
  const keys = Object.keys(palettes);
  for (const [id, step] of [["palettePrev", -1], ["paletteNext", 1]]) {
    $(id).onclick = () => {
      const index = (keys.indexOf(e.palette.value) + step + keys.length) % keys.length;
      choosePalette(keys[index]);
    };
  }
  for (const key of keys) {
    const card = document.createElement("button");
    card.type = "button";
    card.dataset.choice = key;
    card.innerHTML = '<canvas width="144" height="60" aria-hidden="true"></canvas><i aria-hidden="true"></i><span></span>';
    card.querySelector("span").textContent = e.palette.querySelector('option[value="' + key + '"]').textContent;
    card.querySelector("i").style.background = paletteStrip(palettes[key]);
    card.onclick = () => choosePalette(key);
    grid.append(card);
  }
  const filter = () => {
    const query = search.value.trim().toLowerCase();
    let count = 0;
    for (const card of grid.children) {
      card.hidden = !card.textContent.toLowerCase().includes(query);
      if (!card.hidden) count++;
    }
    $("paletteEmpty").hidden = !!count;
    $("paletteResults").scrollTop = 0;
  };
  search.oninput = filter;
  $("browsePalettes").onclick = () => {
    search.value = "";
    filter();
    dialog.showModal();
    revealUI(dialog, .52, 4);
    syncPaletteChoices();
    grid.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:"nearest"});
  };
}
function syncPaletteChoices() {
  if (activePanel !== "palette") return;
  const grid = $("paletteChoices");
  const selected = e.mode.value === "palette" ? e.palette.value : e.mode.value;
  for (const card of grid.children) card.setAttribute("aria-pressed", String(card.dataset.choice === selected));
  for (const button of $("paletteQuick").querySelectorAll("[data-color-mode]"))
    button.setAttribute("aria-pressed", String(button.dataset.colorMode === selected));
  const fixed = palettes[selected], browse = $("browsePalettes");
  $("palettePrev").hidden = $("paletteNext").hidden = !fixed;
  browse.setAttribute("aria-pressed", String(!!fixed));
  browse.querySelector("span").textContent = fixed ? e.palette.selectedOptions[0].textContent : "Fixed palettes";
  browse.querySelector("i").style.background = paletteStrip(fixed || palettes.industrial);
  // Prioritize visible cards and yield between batches on slower devices.
  if (paletteFrame) cancelAnimationFrame(paletteFrame);
  if (!$("paletteDialog").open) return;
  const cards = [...grid.children];
  let next = 0;
  const renderCards = () => {
    paletteFrame = 0;
    if (!$("paletteDialog").open || !e.before.width || !e.before.height) return;
    const config = getConfig(), deadline = performance.now() + 6;
    if (!next) {
      const bounds = $("paletteResults").getBoundingClientRect();
      const visible = new Set(cards.filter(card => {
        const rect = card.getBoundingClientRect();
        return rect.bottom >= bounds.top && rect.top <= bounds.bottom;
      }));
      cards.sort((a,b) => Number(visible.has(b)) - Number(visible.has(a)));
    }
    do {
      const card = cards[next++];
      const colors = palettes[card.dataset.choice];
      const canvas = card.firstChild, ctx = canvas.getContext("2d", {willReadFrequently:true});
      const w = canvas.width, h = canvas.height, scale = Math.max(w/e.before.width, h/e.before.height);
      const sw = w/scale, sh = h/scale;
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(e.before, (e.before.width-sw)/2, (e.before.height-sh)/2, sw, sh, 0,0,w,h);
      const image = ctx.getImageData(0,0,w,h);
      process(image.data, w, h, {...config, mode: "palette"}, parsePalette(colors.join(" ")));
      ctx.putImageData(image, 0, 0);
    } while (next < cards.length && performance.now() < deadline);
    if (next < cards.length) paletteFrame = requestAnimationFrame(renderCards);
  };
  paletteFrame = requestAnimationFrame(renderCards);
}
let previousPaletteMode;
function setVisibility() {
  syncSurfaceFinish();
  syncPaletteChoices();
  const full = e.mode.value === "full",
    isPal = e.mode.value === "palette",
    custom = isPal && e.palette.value === "custom",
    isDiff = !!diffusionKernels[e.ditherMode.value];
  $("bitsField").hidden = isPal || full;
  $("ditherControls").hidden = full;
  $("ditherShuffle").disabled = full;
  $("ditherShuffle").title = full ? "Choose a reduced color mode to shuffle dithering" : "Shuffle dithering";
  $("ditherBypass").hidden = !full;
  $("paletteField").classList.toggle("hidden", !isPal);
  $("customField").classList.toggle("show", custom);
  $("editCustom").hidden = custom;
  document.body.classList.toggle("custom-palette-open", custom && activePanel === "palette");
  $("patternField").hidden = isDiff || e.ditherMode.value === "none";
  $("scanOrderField").hidden = !isDiff;
  e.dither.disabled = e.ditherMode.value === "none";
  const mode=custom?"custom":e.mode.value;
  if (mode!==previousPaletteMode && activePanel==="palette") {
    if (!CSS.supports("interpolate-size:allow-keywords")) {
      if (custom) revealUI($("customField"),0,5);
      if (!isPal && !full) revealUI($("bitsField"),0,5);
    }
    if (previousPaletteMode && (isPal || previousPaletteMode==="palette"))
      revealUI($("paletteStepper"),.45,3);
  }
  previousPaletteMode=mode;
  if (!custom && picking) stopPick();
}
// Keep the first 256 colors per frequency, preserving scan order for ties.
// Only these entries can reach the palette export or the swatches.
function topPalette(map) {
  const buckets = new Map();
  map.forEach((count, color) => {
    let bucket = buckets.get(count);
    if (!bucket) {
      bucket = [];
      buckets.set(count, bucket);
    }
    if (bucket.length < 256) bucket.push(color);
  });
  const top = [];
  for (const count of [...buckets.keys()].sort((a, b) => b - a)) {
    for (const color of buckets.get(count)) {
      top.push([color, count]);
      if (top.length === 256) return top;
    }
  }
  return top;
}
function countPalette(data) {
  const map = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    map.set(key, (map.get(key) || 0) + 1);
  }
  return {top:topPalette(map),count:map.size};
}
function updatePalette(data, stats=countPalette(data)) {
  currentPalette = stats.top;
  const shown = currentPalette.slice(0, 24),
    box = $("swatches");
  box.replaceChildren(
    ...shown.map(([v]) => {
      const s = document.createElement("span"),
        hex = "#" + v.toString(16).padStart(6, "0");
      s.className = "swatch";
      s.style.backgroundColor = hex;
      s.title = hex;
      s.setAttribute("aria-label", hex);
      return s;
    }),
  );
  $("swatchCount").textContent =
    stats.count +
    " colors" +
    (stats.count > 256
      ? " · 24 shown · top 256 exported"
      : currentPalette.length > 24
        ? " · 24 most common shown"
        : "");
  $("exportPalette").disabled = !currentPalette.length;
}
function updateZoom() {
  for (const canvas of [e.before, e.after]) {
    const parent = canvas.parentElement,
      fit = e.zoom.value === "fit";
    parent.classList.toggle("fit", fit);
    parent.classList.toggle("zoom", !fit);
    if (!parent.clientWidth || !parent.clientHeight || !canvas.width || !canvas.height) continue;
    const scale = fit
      ? Math.min(parent.clientWidth / canvas.width, parent.clientHeight / canvas.height)
      : +e.zoom.value;
    canvas.style.width = Math.max(1, Math.floor(canvas.width * scale)) + "px";
    canvas.style.height = Math.max(1, Math.floor(canvas.height * scale)) + "px";
  }
  if ($("previews").classList.contains("split")) {
    e.before.style.width = e.after.style.width;
    e.before.style.height = e.after.style.height;
  }
  $("previewStatus").textContent =
    (e.zoom.value === "fit" ? "Fit" : +e.zoom.value * 100 + "%") + (e.tile.checked ? " · tiled" : "");
}
