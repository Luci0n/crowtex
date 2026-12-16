"use strict";

// Reuse compiled generators across edits. Retire idle previews and release
// full-resolution workers immediately so their large scratch buffers can go.
const idleGenerators = [];
let generatorBlob;
// Canvas-dependent generators use the same API on both sides of the worker boundary.
function createSurfaceCanvas() {
  return typeof document === "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
}

// Serialized into the worker. All inputs are explicit, except for the kernel
// dependencies listed in generatorSource. Retain noise fields between requests.
function startGenerator() {
  const fields = [];
  self.onmessage = ({ data: { g, W, start, end } }) => {
    try {
      const surface = makeSurfaceBuffers(W, end - start);
      const rgba = makeProcedural(g, W, surface, start, end, fields);
      const maps = Object.values(surface)
        .filter(ArrayBuffer.isView)
        .map((field) => field.buffer);
      self.postMessage({ rgba, surface }, [rgba.buffer, ...maps]);
    } catch (error) {
      self.postMessage({ error: String(error) });
    }
  };
}

function generatorSource() {
  const data = { materials, materialDetails, grassStyles, roadLayouts, markerFont, layerExtraValues };
  const helpers = { clamp, frac, mod, mix, smooth, smoothstep, hexRGB };
  const kernels = [
    createSurfaceCanvas,
    hash2,
    periodicField,
    detailDefaults,
    blendChannel,
    roadValue,
    roadPaintMask,
    fieldBlade,
    leafProfile,
    makeGrassTerrain,
    makeTerrainStamps,
    makeFoliageCard,
    patternCell,
    advancedPixel,
    fabricLayout,
    fabricIsSheer,
    fabricLace,
    fabricYarnCoverage,
    fabricMotifCoordinate,
    fabricPatternPixel,
    carpetRosette,
    carpetStroke,
    carpetLeaf,
    carpetFloralCell,
    carpetFieldMotif,
    persianCarpetPixel,
    carpetDeformationBudget,
    carpetDeformation,
    architectureScale,
    materialHeightScale,
    layerReliefMeters,
    facadeProfile,
    apartmentBay,
    windowConfig,
    stainedRose,
    glassMedallion,
    glassSprig,
    stainedHills,
    stainedSidelight,
    stainedFan,
    stainedPendant,
    stainedPanel,
    facadeAirConditioner,
    facadeWindowPixel,
    archDistance,
    frameRoughness,
    windowPixel,
    openingWallSample,
    doorConfig,
    prepareDoor,
    doorPixel,
    frameRelief,
    glazingRelief,
    glazingReflection,
    makeGlassBake,
    makeTemperedFracture,
    makeGlassCrackWriter,
    glassPaneRatio,
    makeBrokenGlassFracture,
    makeGlassFracture,
    paintBloodDecal,
    traceMarkerGlyph,
    paintGraffitiDecal,
    alphaEdgeDistance,
    makeDecal,
    blurField,
    geometryBase,
    geometryLayerSampler,
    structuralEdgeSampler,
    makeScratchMask,
    makeLayerMarkMask,
    makeSurfaceBuffers,
    makeAggregateSampler,
    makeProcedural,
  ];
  return [
    '"use strict";',
    ...Object.entries(data).map(([name, value]) => "const " + name + "=" + JSON.stringify(value) + ";"),
    ...Object.entries(helpers).map(([name, fn]) => "const " + name + "=" + fn.toString() + ";"),
    ...kernels.map((fn) => fn.toString()),
    "(" + startGenerator.toString() + ")();",
  ].join("\n");
}

function createGeneratorWorker() {
  generatorBlob ??= new Blob([generatorSource()], { type: "text/javascript" });
  const url = URL.createObjectURL(generatorBlob);
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function renderBand(g, W, start, end) {
  return new Promise((resolve, reject) => {
    const worker = idleGenerators.pop() || createGeneratorWorker();
    clearTimeout(worker.retire);
    function finish(error, data) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (error || W > PREVIEW_MAX || idleGenerators.length >= 8) worker.terminate();
      else {
        idleGenerators.push(worker);
        worker.retire = setTimeout(() => {
          const index = idleGenerators.indexOf(worker);
          if (index !== -1) {
            idleGenerators.splice(index, 1);
            worker.terminate();
          }
        }, 60000);
      }
      if (error) reject(error);
      else resolve(data);
    }
    worker.onmessage = ({ data }) => finish(data.error ? new Error(data.error) : null, data);
    worker.onerror = worker.onmessageerror = (ev) => finish(new Error(ev.message || "Worker error"));
    try {
      worker.postMessage({ g, W, start, end });
    } catch (err) {
      finish(err);
    }
  });
}
async function generateInWorker(g, W, stale = null) {
  // Stamp, fracture and layer passes require whole-image buffers. Run them
  // once. Independent rows use global coordinates and local output offsets.
  const parallel =
    W >= 256 &&
    W <= PREVIEW_MAX &&
    !g.layers.some((l) => l.enabled) &&
    !["decal", "leaves", "foliage", "road", "glass"].includes(g.type);
  const limit = W >= 512 && (g.type === "door" || g.type === "window") ? 8 : 4;
  const count = parallel ? Math.max(1, Math.min(limit, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  if (stale?.()) return;
  if (count === 1) return renderBand(g, W, 0, W);
  const bands = count * (stale && W >= 512 && g.type !== "grass" ? Math.ceil(16 / count) : 1);
  const rows = Math.ceil(W / bands);
  let cursor = 0,
    output;
  async function consume() {
    while (cursor < W) {
      if (stale?.()) return;
      const start = cursor,
        end = Math.min(W, start + rows);
      cursor = end;
      const { rgba, surface } = await renderBand(g, W, start, end);
      if (stale?.()) return;
      if (!output) {
        const maps = { ...surface };
        for (const [key, value] of Object.entries(surface)) {
          if (ArrayBuffer.isView(value)) maps[key] = new value.constructor(W * W);
        }
        output = { rgba: new Uint8ClampedArray(W * W * 4), surface: maps };
      }
      output.rgba.set(rgba, start * W * 4);
      for (const [key, value] of Object.entries(surface)) {
        if (ArrayBuffer.isView(value)) output.surface[key].set(value, start * W);
      }
    }
  }
  await Promise.all(Array.from({ length: count }, consume));
  return output;
}
