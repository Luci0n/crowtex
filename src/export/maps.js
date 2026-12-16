"use strict";

function pngBytes(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(async (b) => {
      if (!b) {
        reject(new Error("PNG encoding failed"));
        return;
      }
      try {
        resolve(new Uint8Array(await b.arrayBuffer()));
      } catch (e) {
        reject(e);
      }
    }, "image/png"),
  );
}
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const v of bytes) c = crcTable[(c ^ v) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeMaterialZip(files) {
  const encoder = new TextEncoder(),
    chunks = [],
    directory = [];
  let offset = 0,
    centralSize = 0;
  for (const [name, bytes] of files) {
    const nm = encoder.encode(name),
      crc = crc32(bytes),
      local = new Uint8Array(30 + nm.length),
      lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x800, true);
    lv.setUint16(12, 33, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, bytes.length, true);
    lv.setUint32(22, bytes.length, true);
    lv.setUint16(26, nm.length, true);
    local.set(nm, 30);
    const central = new Uint8Array(46 + nm.length),
      cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x800, true);
    cv.setUint16(14, 33, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, bytes.length, true);
    cv.setUint32(24, bytes.length, true);
    cv.setUint16(28, nm.length, true);
    cv.setUint32(42, offset, true);
    central.set(nm, 46);
    chunks.push(local, bytes);
    directory.push(central);
    offset += local.length + bytes.length;
    centralSize += central.length;
  }
  const end = new Uint8Array(22),
    dv = new DataView(end.buffer);
  dv.setUint32(0, 0x06054b50, true);
  dv.setUint16(8, files.length, true);
  dv.setUint16(10, files.length, true);
  dv.setUint32(12, centralSize, true);
  dv.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end], { type: "application/zip" });
}
async function rawRGBApng(pixels, w, h) {
  const raw = new Uint8Array(h * (1 + w * 4));
  for (let y = 0; y < h; y++) raw.set(pixels.subarray(y * w * 4, (y + 1) * w * 4), y * (1 + w * 4) + 1);
  return encodeRawPNG(raw, w, h, 8, 6);
}
async function calibratedHeightPNG(m) {
  const stride = 1 + m.w * 4,
    raw = new Uint8Array(m.h * stride),
    view = new DataView(raw.buffer);
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const pixel = y * m.w + x,
        offset = y * stride + 1 + x * 4;
      view.setUint16(offset, Math.round(m.heightField[pixel] * 65535));
      view.setUint16(offset + 2, m.source.alpha[pixel] * 257);
    }
  const { width, height, range } = m.calibration;
  return encodeRawPNG(
    raw,
    m.w,
    m.h,
    16,
    4,
    new TextEncoder().encode(
      "CrowTex Height\0Width " +
        width.toFixed(4) +
        " m; height " +
        height.toFixed(4) +
        " m; black to white " +
        range +
        " m; reference surface at 0.5.",
    ),
  );
}
async function encodeRawPNG(raw, w, h, depth, colorType, metadata) {
  let compressed;
  if (typeof CompressionStream !== "undefined")
    compressed = new Uint8Array(
      await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer(),
    );
  else {
    const pieces = [new Uint8Array([0x78, 0x01])];
    let a = 1,
      b = 0;
    for (let off = 0; off < raw.length; off += 65535) {
      const n = Math.min(65535, raw.length - off),
        head = new Uint8Array([off + n === raw.length ? 1 : 0, n & 255, n >>> 8, ~n & 255, (~n >>> 8) & 255]);
      const part = raw.subarray(off, off + n);
      pieces.push(head, part);
      for (const v of part) {
        a = (a + v) % 65521;
        b = (b + a) % 65521;
      }
    }
    pieces.push(new Uint8Array([b >>> 8, b & 255, a >>> 8, a & 255]));
    compressed = new Uint8Array(await new Blob(pieces).arrayBuffer());
  }
  const chunk = (type, bytes) => {
    const out = new Uint8Array(bytes.length + 12),
      dv = new DataView(out.buffer);
    dv.setUint32(0, bytes.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(bytes, 8);
    dv.setUint32(out.length - 4, crc32(out.subarray(4, out.length - 4)));
    return out;
  };
  const ihdr = new Uint8Array(13),
    dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = depth;
  ihdr[9] = colorType;
  const chunks = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr)];
  if (metadata) chunks.push(chunk("tEXt", metadata));
  chunks.push(chunk("IDAT", compressed), chunk("IEND", new Uint8Array(0)));
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
async function mapPNGBytes(m, kind) {
  if (kind === "packed") return rawRGBApng(getMapPixels(m, kind), m.w, m.h);
  if (kind === "height" && m.calibration) return calibratedHeightPNG(m);
  const canvas = getMapCanvas(m, kind),
    bytes = await pngBytes(canvas);
  if (m.w * m.h > 512 * 512 && mapTab !== kind) {
    delete m.canvases[kind];
    canvas.width = canvas.height = 1;
    if (!["height", "normal", "roughness"].includes(kind)) delete m[kind];
  }
  return bytes;
}
function mapFileName(kind) {
  return (
    filename +
    "-" +
    kind +
    (kind === "normal" ? "-" + $("normalFormat").value : kind === "packed" ? "-" + $("packPreset").value : "") +
    "-" +
    result.width +
    "x" +
    result.height +
    ".png"
  );
}
async function exportMap(kind) {
  if (!(await ensureFullRender())) return;
  const maps = getMaps();
  if (!maps) return;
  try {
    download(new Blob([await mapPNGBytes(maps, kind)], { type: "image/png" }), mapFileName(kind));
  } catch (err) {
    console.error(err);
    notify("Map export failed");
  }
}

let mapExportBusy = false;
function selectedExportMaps() {
  return mapKinds.filter((kind) => $("exportUse_" + kind).checked);
}
function syncMapExport(save = false) {
  const kinds = selectedExportMaps(),
    n = kinds.length;
  $("mapExportStatus").textContent = mapExportBusy
    ? "Preparing native-resolution maps…"
    : n
      ? n + " PNG" + (n === 1 ? "" : "s") + " selected"
      : "Select at least one map.";
  $("downloadMapZip").disabled = mapExportBusy || !n;
  $("downloadMapZip").querySelector("span").textContent = mapExportBusy
    ? "Preparing…"
    : "Export ZIP" + (n ? " · " + n + " PNG" + (n === 1 ? "" : "s") : "");
  if (save)
    try {
      localStorage.setItem("crowtex.exportMaps", JSON.stringify(kinds));
    } catch {}
}
function showMapExport() {
  selectImageExportKind("maps");
  if (!$("exportDialog").open) $("exportDialog").showModal();
}
async function exportBundle() {
  const kinds = selectedExportMaps();
  if (!kinds.length || mapExportBusy) return;
  mapExportBusy = true;
  syncMapExport();
  let failure = "";
  try {
    if (!(await ensureFullRender())) {
      failure = "Render failed. Try a smaller resolution.";
      return;
    }
    const maps = kinds.some((k) => k !== "albedo") ? getMaps() : null;
    if (kinds.some((k) => k !== "albedo") && !maps) throw Error("Maps unavailable");
    const name = filename + "-material-" + result.width + "x" + result.height + ".zip",
      files = [];
    for (const kind of kinds)
      files.push([mapFileName(kind), kind === "albedo" ? await pngBytes(result) : await mapPNGBytes(maps, kind)]);
    download(makeMaterialZip(files), name);
    if (imageExportKind === "maps") $("exportDialog").close();
    notify("Material ZIP export started");
  } catch (err) {
    failure = "Material export failed. Try a smaller resolution.";
    console.error(err);
  } finally {
    mapExportBusy = false;
    syncMapExport();
    if (failure) $("mapExportStatus").textContent = failure;
  }
}
