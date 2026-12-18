"use strict";
// CTEX + little-endian manifest size + UTF-8 manifest + ordered binary payloads.
// Keep full-resolution imports separate from the editable, normalized PNG.
const projectMaps = ["albedo", "normal", "height", "roughness", "aux"];
async function projectBlob() {
  const snapshot = { ...captureSession(), savedAt: Date.now(), assetKey: "portable" };
  const parts = [],
    manifest = { format: "crowtex", version: 1, app: APP_VERSION, snapshot, pins: {} };
  for (const slot of ["wall", "floor"]) {
    const pin = sessionPinData(scenePins[slot]);
    if (!pin) continue;
    validSessionPin(pin);
    for (const key of projectMaps) {
      if (!pin[key] && key === "aux") continue;
      if (pin[key].byteLength !== pin.w * pin.h * 4) throw Error("Invalid material buffer");
      parts.push(pin[key]);
      pin[key] = true;
    }
    manifest.pins[slot] = pin;
  }
  if (!snapshot.state.generated) {
    const original = originalImport;
    const png =
      sessionSourcePending || !sessionSourceBlob
        ? await new Promise((resolve) => source.toBlob(resolve))
        : sessionSourceBlob;
    if (!png) throw Error("Unable to encode image");
    parts.push(png);
    manifest.png = png.size;
    if (original) {
      manifest.original = { name: original.name, type: original.type, size: original.size };
      parts.push(original);
    }
  }
  const json = new TextEncoder().encode(JSON.stringify(manifest)),
    header = new Uint8Array([67, 84, 69, 88, 0, 0, 0, 0]);
  new DataView(header.buffer).setUint32(4, json.length, true);
  return new Blob([header, json, ...parts], { type: "application/octet-stream" });
}
async function readProject(file) {
  const invalid = () => {
    throw Error("Invalid or incomplete CrowTex project");
  };
  if (file.size < 9 || file.size > 240 * 1024 ** 2) invalid();
  const header = new DataView(await file.slice(0, 8).arrayBuffer()),
    size = header.getUint32(4, true);
  if (header.getUint32(0) !== 0x43544558 || size > 2 ** 20) invalid();
  let offset = 8 + size;
  const info = JSON.parse(await file.slice(8, offset).text());
  if (info.format !== "crowtex" || info.version !== 1) throw Error("Unsupported project version");
  const saved = parseSession(JSON.stringify(info.snapshot)),
    assets = { pins: {} };
  function take(n, type) {
    if (!Number.isSafeInteger(n) || n <= 0 || offset + n > file.size) invalid();
    const chunk = file.slice(offset, offset + n, type);
    offset += n;
    return chunk;
  }
  for (const slot of ["wall", "floor"]) {
    const pin = info.pins?.[slot];
    if (!pin) continue;
    for (const v of [pin.w, pin.h]) if (!Number.isInteger(v) || v < 1 || v > 2048) invalid();
    for (const key of projectMaps) {
      if (key === "aux" && pin[key] == null) continue;
      if (pin[key] !== true) invalid();
      pin[key] = new Uint8ClampedArray(await take(pin.w * pin.h * 4).arrayBuffer());
    }
    pin.name = String(pin.name || slot).slice(0, 120);
    assets.pins[slot] = validSessionPin(pin);
  }
  if (!saved.state.generated) {
    assets.source = take(info.png, "image/png");
    const h = new DataView(await assets.source.slice(0, 24).arrayBuffer());
    if (h.byteLength < 24 || h.getUint32(0) !== 0x89504e47 || h.getUint32(16) > 2048 || h.getUint32(20) > 2048)
      invalid();
    const o = info.original;
    if (o) assets.original = new File([take(o.size)], String(o.name), { type: String(o.type) });
  }
  if (offset !== file.size) invalid();
  return { saved, assets };
}
async function openProject(file) {
  if (!file || document.body.inert) return;
  document.body.inert = true;
  try {
    const { saved, assets } = await readProject(file);
    if (sessionAssetWrite) await sessionAssetWrite;
    clearTimeout(sessionTimer);
    job++;
    await restoreSession(saved, assets);
    sessionAssets = null;
    sessionLastSignature = "";
    sessionWritable = true;
    queueSessionSave();
    notify("Opened " + file.name);
  } catch (error) {
    notify("Could not open project · " + error.message);
  } finally {
    document.body.inert = false;
  }
}
async function saveProject() {
  $("options").open = false;
  try {
    const name = genActive ? projectGenerator().type + "-" + projectGenerator().seed : filename;
    download(await projectBlob(), name + ".crowtex");
  } catch (error) {
    notify("Could not save project · " + error.message);
  }
}
$("projectOpen").onclick = () => {
  $("options").open = false;
  $("projectFile").click();
};
$("projectSave").onclick = saveProject;
$("projectFile").onchange = (ev) => {
  openProject(ev.target.files[0]);
  ev.target.value = "";
};
