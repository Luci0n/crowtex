"use strict";

$("reset").addEventListener("click", () => {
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
  $("imageExportWidthField").hidden = !options.render;
  $("imageExportHeightField").hidden = !options.render || $("imageExportRatio").value !== "custom";
  $("imageExportColorField").hidden = !options.solid;
  background.disabled = options.format === "jpg" && sky.disabled;
  background.options[0].disabled = options.format === "jpg" && !sky.disabled;
  if (background.options[0].disabled && background.value === "transparent") background.value = "solid";
  $("imageExportFrameField").hidden = $("imageExportFXField").hidden = !options.render;
  $("imageExportPaddingField").hidden = !options.trim;
  $("renderExportImage").alt = options.render ? "Final 3D export" : "Final texture export";
  $("imageExportHint").textContent = options.render
    ? options.trim
      ? "Trim uses the rendered alpha bounds. Glow outside the silhouette is clipped."
      : "Uses the current 3D camera and lighting."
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
  if (right < 0) throw Error("No visible content. Adjust the 3D camera and try again.");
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

async function buildImageExport(options) {
  checkExportSize(options.width, options.height);
  if (!options.trim) checkExportSize(options.width * options.scale, options.height * options.scale);
  if (!(await ensureFullRender())) throw Error("The material could not be rendered. Try a smaller texture.");
  let source = result;
  if (options.render) {
    const capture = { ...options, transparent: !options.solid || options.trim };
    try {
      source = drawMesh(capture);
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
  const name = filename + (options.render ? "-render-" : "-psx-") + width + "x" + height + "." + options.format;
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
  if (!$("exportDialog").open || imageExportKind === "maps") {
    clearRenderExportPreview();
    return;
  }
  const options = imageExportOptions();
  const key = JSON.stringify(options);
  if (renderPreviewJob?.key === key) return;
  clearRenderExportPreview();
  renderPreviewJob = { key, options };
  $("imageExportStart").disabled = true;
  showRenderPreviewStatus("Preparing preview…");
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
    if (renderPreviewJob === request) showRenderPreviewStatus(error.message || "Preview failed.");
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
  if (kind === "maps") syncMapExport();
  else $("imageExportRatio").value = imageExportRatios[kind];
  updateImageExport();
  scheduleRenderExportPreview();
  document.querySelector("#exportDialog .export-body").scrollTop = 0;
  if (changed && $("exportDialog").open) revealUI($(kind === "maps" ? "mapExportPanel" : "imageExportPanel"));
}

$("export").addEventListener("click", () => {
  $("imageExportStatus").textContent = "";
  selectImageExportKind("texture");
  $("exportDialog").showModal();
  scheduleRenderExportPreview();
});
for (const button of document.querySelectorAll("[data-export-kind]")) {
  button.addEventListener("click", () => selectImageExportKind(button.dataset.exportKind));
}
$("exportDialog").addEventListener("input", () => {
  updateImageExport();
  scheduleRenderExportPreview();
});
$("exportDialog").addEventListener("close", () => {
  if (!$("exportDialog").open) clearRenderExportPreview();
});
window.addEventListener("resize", scheduleRenderExportPreview);
$("exportClose").addEventListener("click", () => $("exportDialog").close());
$("imageExportStart").addEventListener("click", exportImage);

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
