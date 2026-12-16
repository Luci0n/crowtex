import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const scripts = [...html.matchAll(/<script defer src="([^?"]+)\?v=/g)].map((m) => m[1]);
const engine = scripts.filter((s) => s.startsWith("src/engine/"));
const reference = JSON.parse(read("tests/reference.json").replace(/^\uFEFF/, ""));

// Run the same classic scripts, in page order, without an editor or browser.
const context = vm.createContext({});
for (const file of [...engine, "src/render/workers.js"]) {
  vm.runInContext(read(file), context, { filename: file });
}
const {
  materials,
  mapDefaults,
  generatorSource,
  validateGenerator,
  makeProcedural,
  makeSurfaceBuffers,
  createMaps,
  blurField,
} = vm.runInContext(
  "({materials,mapDefaults,generatorSource,validateGenerator,makeProcedural,makeSurfaceBuffers,createMaps,blurField})",
  context,
);

test("the page loads all runtime files exactly once, with no inline code", () => {
  assert.doesNotMatch(html, /<style\b|<script(?! defer src=)/);
  assert.equal(new Set(scripts).size, scripts.length);
  for (const file of readdirSync(new URL("../src/", import.meta.url), { recursive: true })) {
    if (file.endsWith(".js")) assert.ok(scripts.includes("src/" + file.replaceAll("\\", "/")), file);
  }
  for (const file of scripts) new vm.Script(read(file), { filename: file });
});

test("every surface has valid, stable defaults", () => {
  for (const type of Object.keys(materials)) {
    const g = validateGenerator({ type });
    assert.equal(g.type, type);
    assert.equal(g.seed, 8241);
    assert.ok(g.detail.every(Number.isFinite), type);
    assert.deepEqual(validateGenerator(g), g, type);
  }
});

test("legacy fire exits migrate and invalid parameters are bounded", () => {
  const g = validateGenerator({
    type: "door",
    surfacePattern: "fire",
    seed: -3,
    grain: 999,
    doorGripColor: "#ABCDEF",
  });
  assert.equal(g.surfacePattern, "steel");
  assert.equal(g.doorHardware, "pad");
  assert.equal(g.doorGripColor, "#abcdef");
  assert.equal(g.seed, 0);
  assert.equal(g.grain, 100);
  assert.throws(() => validateGenerator({ type: "toString" }), /Unknown material/);
});

test("a wrapped blur samples across both tile edges", () => {
  const field = Float32Array.of(1, 0, 0, 0);
  const wrapped = blurField(field, 4, 1, 1, true);
  assert.equal(wrapped[1], wrapped[3]);
  assert.ok(wrapped[3] > 0);
  assert.equal(blurField(field, 4, 1, 1, false)[3], 0);
});

const hash = (data) => data.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261);
for (const [type, expected] of Object.entries(reference)) {
  // Road markings use the browser's Canvas API and run in the browser suite.
  if (type === "road") continue;
  test(type + " matches reference color, height, normal and roughness", () => {
    const g = validateGenerator({ ...materials[type], type, seed: 8241, layers: [] });
    const s = makeSurfaceBuffers(64);
    const rgba = makeProcedural(g, 64, s);
    const maps = createMaps(
      {
        w: 64,
        h: 64,
        geometry: s.height,
        microGeometry: s.microHeight,
        fittingGeometry: s.fittingHeight,
        roughness: s.roughness,
        luminance: s.height,
        alpha: rgba.filter((v, i) => i % 4 === 3),
        wrap: true,
      },
      mapDefaults,
    );
    assert.deepEqual([rgba, maps.height, maps.normal, maps.roughness].map(hash), expected);
  });
}

test("worker row bands match the synchronous generator, including material channels", () => {
  const g = validateGenerator({ type: "door", seed: 1234 });
  const s = makeSurfaceBuffers(64);
  const rgba = makeProcedural(g, 64, s);
  let reply;
  const self = {
    postMessage(data) {
      reply = data;
    },
  };
  vm.runInNewContext(generatorSource(), { self });
  for (const [start, end] of [
    [0, 19],
    [19, 64],
  ]) {
    self.onmessage({ data: { g, W: 64, start, end } });
    assert.ifError(reply.error);
    assert.deepEqual([...reply.rgba], [...rgba.slice(start * 256, end * 256)]);
    for (const [key, value] of Object.entries(s)) {
      if (ArrayBuffer.isView(value))
        assert.deepEqual([...reply.surface[key]], [...value.slice(start * 64, end * 64)], key);
    }
  }
});

test("tiled storefront grime and fluorescent rails keep a continuous roughness finish", () => {
  const size = 128;
  for (const seed of [8241, 11]) {
    for (const [type, surfacePattern] of [["glass", "clear"], ["ceiling", "fluorescent"]]) {
      const g = validateGenerator({ ...materials[type], type, seed, surfacePattern, layers: [] });
      if (type === "glass") g.detail = [14, 0, 48, 58, 22, 50, 50, 50, 50, 50, 52, 73, 61, 56];
      const s = makeSurfaceBuffers(size);
      makeProcedural(g, size, s);
      assert.notEqual(s.wrap, false);
      for (const stride of [1, size]) {
        let jump = 0;
        for (let i = 0; i < size; i++) {
          const first = i * (size / stride);
          jump += Math.abs(s.roughness[first] - s.roughness[first + (size - 1) * stride]);
        }
        assert.ok(jump / size < 0.055, type + " seam " + jump / size);
      }
    }
  }
});

test("tempered fracture coverage stays consistent when downsampled", () => {
  const fracture = vm.runInContext("makeGlassFracture", context);
  const coverage = (size) => {
    const { lines } = fracture({ seed: 8241, surfacePattern: "tempered", detail: [0, 85, 62] }, size);
    return lines.reduce((sum, value) => sum + value, 0) / (255 * lines.length);
  };
  const preview = coverage(128);
  assert.ok(preview > 0.05 && Math.abs(preview - coverage(512)) < 0.025);
});

test("grass strips reuse blade data on recolor and invalidate it on growth changes", () => {
  const fields = [];
  const g = validateGenerator({ type: "grass", seed: 381 });
  const strip = () => {
    const s = makeSurfaceBuffers(64, 21);
    const rgba = makeProcedural(g, 64, s, 9, 30, fields);
    return { rgba, ...s };
  };
  strip();
  const cached = fields.grass.data;
  assert.equal(cached.coverage.length, 64 * 21);
  g.base = "#ad8b60";
  const colored = strip();
  assert.equal(fields.grass.data, cached);
  g.detail[0] = 0;
  const sparse = strip();
  assert.notEqual(fields.grass.data, cached);
  assert.notDeepEqual(colored.rgba, sparse.rgba);
  const full = makeSurfaceBuffers(64);
  const rgba = makeProcedural(g, 64, full);
  for (const [key, data] of Object.entries({ rgba, ...full })) {
    if (!ArrayBuffer.isView(data)) continue;
    const stride = key === "rgba" ? 256 : 64;
    assert.deepEqual(sparse[key], data.slice(9 * stride, 30 * stride), key);
  }
});

test("continuous edits display a draft, then settle on the latest recipe", async () => {
  let timer, finish;
  const frames = [];
  const state = vm.createContext({
    genActive: true, genDirty: true, gen: { type: "door", seed: 2, wear: 1 },
    queued: false, renderedFull: false, job: 1, renderSequence: 0, fullRendering: false, historyDragging: true,
    previewWorkerBusy: false, lastRenderMs: 0, PREVIEW_MAX: 512,
    e: { resolution: { value: 512 } }, navigator: { deviceMemory: 8 },
    Worker: class {}, OffscreenCanvas: class {}, structuredClone, console,
    historySchedule() {}, showRenderHint() {}, finishRenderHint() {},
    afterPaint: (fn) => fn(), setTimeout(fn) { timer = fn; return 1; }, clearTimeout() {},
    generateInWorker: (recipe, w) => new Promise((resolve) => {
      finish = () => resolve({ rgba: new Uint8Array(4), surface: {}, wear: recipe.wear, w });
    }),
  });
  vm.runInContext(read("src/render/pipeline.js"), state);
  state.applyGeneratedPreview = (frame) => { frames.push([frame.w, frame.wear]); state.genDirty = false; };
  state.render = () => {};
  state.schedule();
  const first = timer;
  state.gen.wear = 2;
  state.schedule();
  assert.equal(timer, first);
  timer();
  state.gen.wear = 3;
  state.job++;
  state.schedule();
  finish();
  await new Promise(setImmediate);
  assert.equal(state.genDirty, true);
  state.historyDragging = false;
  timer();
  finish();
  await new Promise(setImmediate);
  assert.deepEqual(frames, [[256, 2], [512, 3]]);
  assert.equal(state.queued, false);
  assert.equal(state.genDirty, false);
});

test("incremental layer edits match fresh rendering after mask, order, visibility and base changes", () => {
  const { layerDefaults, layerCheckpoint } = vm.runInContext("({layerDefaults, layerCheckpoint})", context);
  const g = validateGenerator({ type: "door", seed: 543 });
  g.layers = ["dust", "rust", "scratches"].map((type, i) => ({
    ...layerDefaults[type], id: i + 1, type, enabled: true, coverage: 67, softness: 44,
    pattern: type === "scratches" ? "directional" : "classic",
  }));
  let checkpoint;
  function compare(start, reused = true) {
    const size = 32;
    checkpoint = layerCheckpoint(g, size, checkpoint);
    assert.equal(checkpoint.start, start);
    assert.equal(!!checkpoint.input, reused);
    const actual = makeSurfaceBuffers(size), expected = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g, size, actual, 0, size, [], checkpoint);
    assert.deepEqual(rgba, makeProcedural(g, size, expected));
    assert.deepEqual(actual, expected);
    // Simulate postMessage transferring all output buffers away from the worker.
    structuredClone(actual, { transfer: Object.values(actual).filter(ArrayBuffer.isView).map((v) => v.buffer) });
  }
  compare(0, false);
  g.layers[2].opacity = 12;
  compare(2);
  g.layers[1].maskMode = "cavity";
  compare(0);
  g.layers[1].maskInvert = true;
  compare(1);
  g.layers[1].enabled = false;
  compare(1);
  g.layers.reverse();
  compare(0);
  g.layers.splice(1, 1);
  compare(0);
  g.layers.push({ ...layerDefaults.edge, type: "edge", id: 8, enabled: true });
  compare(1);
  g.layers[2].scale = 19;
  compare(2);
  g.seed++;
  compare(0, false);
  g.layers[2].color = "#fdfaf0";
  compare(2);
});


test("weather decals keep seeded coverage and surface properties at preview and export scales", () => {
  const render = (surfacePattern, size, seed = 8241) => {
    const g = validateGenerator({ ...materials.decal, type: "decal", surfacePattern, surfaceCutout: true, seed });
    const s = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g, size, s);
    const alpha = rgba.filter((_, i) => i % 4 === 3);
    const coverage = alpha.reduce((sum, a) => sum + a, 0) / (255 * alpha.length);
    assert.ok(coverage > 0 && coverage < 1, surfacePattern);
    assert.ok(s.height.every(Number.isFinite) && s.roughness.every(Number.isFinite));
    return { alpha, coverage, roughness: s.roughness };
  };
  for (const pattern of ["oil", "scorch", "rustLeaks", "impact", "paintChips"]) {
    const a = render(pattern, 64);
    assert.deepEqual(a.alpha, render(pattern, 64).alpha);
    assert.notDeepEqual(a.alpha, render(pattern, 64, 9876).alpha);
    assert.ok(Math.abs(a.coverage - render(pattern, 192).coverage) < 0.025, pattern);
  }
  const core = pattern => {
    const { alpha, roughness } = render(pattern, 64);
    const pixels = roughness.filter((_, i) => alpha[i] > 100);
    return pixels.reduce((sum, r) => sum + r, 0) / pixels.length;
  };
  assert.ok(core("oil") < core("scorch"));
});

test("frameless glass keeps custom colors, repeated leadwork and backlighting independent", () => {
  const recipe = validateGenerator({ ...materials.glass, type: "glass", surfacePattern: "stained",
    stainPattern: "rose", roseMotif: "lace", stainPalette: "personal", seed: 8241,
    stainColors: ["#853542", "#9c2235", "#ff8833", "#e52330", "#ae4110"] });
  recipe.detail[15] = 2;
  recipe.detail[20] = 260;
  recipe.detail[25] = 11;
  const render = (changes = {}) => {
    const g = validateGenerator({ ...recipe, ...changes });
    const surface = makeSurfaceBuffers(96);
    const rgba = makeProcedural(g, 96, surface);
    assert.ok(surface.height.every(Number.isFinite));
    return { surface, rgba };
  };
  const dark = render();
  const lit = render({ windowLight: "on" });
  assert.equal(lit.surface.emissionGain, 2.6);
  assert.ok(!dark.surface.emission.some(Boolean));
  assert.ok(lit.surface.emission.some(Boolean));
  assert.ok(lit.surface.emission.includes(0));
  assert.deepEqual(lit.surface.height, dark.surface.height);
  const changed = render({ stainPalette: "forest" });
  assert.notDeepEqual(dark.rgba, changed.rgba);
  assert.deepEqual(dark.surface.height, changed.surface.height);
  assert.notDeepEqual(dark.surface.height, render({ roseMotif: "star" }).surface.height);
  assert.notDeepEqual(dark.surface.height, render({ stainPattern: "dawn" }).surface.height);
  const old = validateGenerator({ type: "glass", surfacePattern: "stained" });
  assert.equal(old.stainPattern, "auto");
});

test("stained door glass follows the opening and preserves the surrounding leaf", () => {
  const recipe = validateGenerator({ ...materials.door, type: "door", surfacePattern: "flush",
    doorGlass: "stained", doorPane: "full", stainPattern: "rose", seed: 8241 });
  recipe.detail[28] = 240;
  recipe.detail[33] = 11;
  function render(changes) {
    const g = validateGenerator({ ...recipe, ...changes });
    const surface = makeSurfaceBuffers(96);
    const rgba = makeProcedural(g, 96, surface);
    assert.ok(surface.height.every(Number.isFinite));
    return { surface, rgba };
  }
  for (const doorGlazingShape of ["round", "pointed", "circle", "diamond", "flat"]) {
    const lit = render({ doorGlazingShape, windowLight: "on" });
    const dark = render({ doorGlazingShape, stainPalette: "forest" });
    assert.equal(lit.surface.emissionGain, 2.4);
    assert.deepEqual(lit.surface.height, dark.surface.height);
    assert.ok(!dark.surface.emission.some(Boolean));
    assert.ok(lit.surface.emission.some(Boolean));
    assert.notDeepEqual(lit.rgba, dark.rgba);
    assert.deepEqual(lit.rgba.slice(0, 96*4*8), dark.rgba.slice(0, 96*4*8));
  }
  const narrow = render({ doorPane: "narrow", windowLight: "center" });
  assert.ok(narrow.surface.emission.some(Boolean));
  for (const surfacePattern of ["shoji", "koshi", "shutter"])
    assert.ok(!render({ surfacePattern, windowLight: "on" }).surface.emission.some(Boolean));
});

test("pane tilt varies stained normals independently of relief, finish and lighting", () => {
  for (const [type, index, recipe] of [
    ["glass", 29, {surfacePattern: "stained"}],
    ["window", 30, {surfacePattern: "classic", windowGlass: "stained"}],
    ["door", 37, {surfacePattern: "flush", doorGlass: "stained", doorPane: "full"}],
  ]) {
    const g = validateGenerator({type, ...recipe, stainPattern: "plain", windowLight: "on"});
    const size = 96;
    const render = () => {
      const s = makeSurfaceBuffers(size);
      const rgba = makeProcedural(g, size, s);
      const source = { ...s, geometry: s.height, microGeometry: s.microHeight, w:size, h:size,
        alpha: rgba.filter((_, i) => i % 4 === 3), wrap: false };
      return {s, rgba, maps:createMaps(source, mapDefaults)};
    };
    const tilted = render();
    const {paneTiltX:x, paneTiltY:y} = tilted.s;
    assert.ok(new Set(x).size > 3 && new Set(y).size > 3, type);
    if (type === "glass") {
      assert.ok(x[2*size+2] || y[2*size+2]);
      for (const axis of [x,y]) assert.equal(axis[2*size+2], axis[6*size+6]);
    }
    const band = makeSurfaceBuffers(size, 48);
    makeProcedural(g, size, band, 48, 96);
    assert.deepEqual(band.paneTiltX, x.slice(48*size));
    assert.deepEqual(band.paneTiltY, y.slice(48*size));
    g.detail[index] = 0;
    const flat = render();
    assert.equal(flat.s.paneTiltX, undefined);
    assert.deepEqual(tilted.rgba, flat.rgba);
    for (const key of ["height","roughness","emission","metallic"]) assert.deepEqual(tilted.s[key], flat.s[key]);
    assert.notDeepEqual(tilted.maps.normal, flat.maps.normal);
    for(let i=0;i<x.length;i++) {
      if (!x[i] && !y[i]) assert.equal(tilted.maps.normal[4*i], flat.maps.normal[4*i]);
    }
  }
});

test("lace crossings keep the same glass on both sides of each join", () => {
  const { glassLace, stainedRose } = vm.runInContext("({glassLace,stainedRose})", context);
  for (let count = 4; count <= 12; count++) {
    const c = { density: 0.3, petals: count, roseMotif: "lace", head: "flat", medallionScale: 0.62 };
    const sample = (r, phase) => glassLace(c, r, phase, count, 1, 0);
    const cells = new Set();
    for (let k = 0; k < count; k++) {
      const top = sample(0.535, k + 0.5);
      cells.add(top[2]);
      for (const t of [-0.19, 0, 0.25, 0.5, 0.75, 1, 1.19]) {
        const r = 0.535 - (0.196 - 0.002 * count) * Math.cos(Math.PI * t);
        const piece = sample(r, k + t - count);
        assert.ok(piece[0] > 0.01, "crossing cut through ribbon");
        assert.deepEqual(piece.slice(1), top.slice(1));
      }
      assert.equal(sample(0.22, k + 0.5)[0], 0);
      assert.equal(sample(0.91, k + 0.5)[0], 0);
    }
    assert.equal(cells.size, count);
    if (count % 2) {
      const petal = y => stainedRose(c, -0.8, y, 1, 1, 0.2, 0, false, false, 0.001, 1, 0);
      assert.deepEqual(petal(-0.0001).slice(1), petal(0.0001).slice(1));
    }
  }
});
