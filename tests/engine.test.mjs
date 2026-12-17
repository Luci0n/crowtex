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

test("masonry, timber and panel profiles tile and reproduce every worker band", () => {
  const {surfacePatterns, patternCell} = vm.runInContext("({surfacePatterns,patternCell})",context);
  for (const type of ["brick","wood","panel"]) for (const surfacePattern of Object.keys(surfacePatterns[type])) {
    const g = validateGenerator({type, surfacePattern, cols:5, rows:4, seed:8241});
    const name = type + " " + surfacePattern;
    const s = makeSurfaceBuffers(48), band = makeSurfaceBuffers(48, 24);
    const rgba = makeProcedural(g, 48, s);
    assert.deepEqual(makeProcedural(g, 48, band, 24, 48), rgba.slice(24*48*4), name);
    for (const key of ["height", "microHeight", "roughness", "metallic"]) {
      assert.ok(s[key].every(Number.isFinite), name + " " + key);
      assert.deepEqual(band[key], s[key].slice(24*48), name + " " + key);
    }
    for (const [u,v] of [[0.013,0.217],[0.483,0.927],[0.961,0.528]]) {
      const cell = (x,y) => patternCell(type,surfacePattern,x,y,5,4,g.seed,0.5,0.24,0.3);
      const base = cell(u,v);
      for (const neighbor of [cell(u+1,v),cell(u,v+1)]) {
        for (const key of ["ix","row","fx","fy","ex","ey"])
          assert.ok(Math.abs(base[key]-neighbor[key]) < 1e-8, name + " " + key);
      }
    }
  }
});

test("wood oil, recessed mortar and raised fields affect the intended channels", () => {
  function pair(type, surfacePattern, index) {
    const g = validateGenerator({type,surfacePattern});
    return [0,100].map(v => {
      g.detail[index] = v;
      const s = makeSurfaceBuffers(80);
      makeProcedural(g,80,s);
      return s;
    });
  }
  const [dry, oil] = pair("wood","classic",13);
  assert.deepEqual(dry.height,oil.height);
  assert.ok(oil.roughness[120] < dry.roughness[120]);
  const [flush, recessed] = pair("brick","basket",4);
  assert.ok(Math.min(...flush.height) > Math.min(...recessed.height));
  for (const layout of ["raised","shaker","batten","ribbed"]) {
    const [flat, profiled] = pair("panel",layout,0);
    assert.notDeepEqual(flat.height,profiled.height,layout);
  }
});

test("pattern metal uses local masks, keeps relief and survives worker rendering", () => {
  const slots = vm.runInContext("patternMetalSlots", context);
  const worker = vm.createContext({self:{}});
  vm.runInContext(generatorSource(), worker);
  const renderWorker = vm.runInContext("makeProcedural", worker);
  for (const [type, surfacePattern, channel] of [
    ["brick","basket",0], ["wood","endgrain",1], ["panel","raised",0],
    ["tile","classic",0], ["checker","classic",1], ["marble","terrazzo",0],
    ["wallpaper","fan",1], ["fabric","damask",0], ["fabric","laceCurtain",0],
    ["fabric","persianMedallion",1],
  ]) {
    const g = validateGenerator({type,surfacePattern,cols:3,rows:4,gap:8});
    const render = (fn) => {
      const s = makeSurfaceBuffers(80);
      const rgba = fn(g, 80, s);
      return {s,rgba};
    };
    const base = render(makeProcedural);
    g.detail[slots[type]+channel] = 100;
    g.detail[g.detail.length-1] = 8;
    const {s,rgba} = render(renderWorker);
    assert.equal(hash(rgba),hash(base.rgba),surfacePattern);
    assert.deepEqual(s.height,base.s.height,surfacePattern);
    assert.deepEqual(Array.from(s.microHeight ?? []),Array.from(base.s.microHeight ?? []),surfacePattern);
    let changed = 0, untouched = 0;
    for (let i=0;i<s.metallic.length;i++) {
      if (s.metallic[i] > base.s.metallic[i]+25) {
        changed++;
        assert.ok(s.roughness[i] < base.s.roughness[i],surfacePattern);
      }
      if (s.metallic[i] === 0) {
        untouched++;
        assert.equal(s.roughness[i],base.s.roughness[i],surfacePattern);
      }
    }
    assert.ok(changed && untouched,surfacePattern);
  }
});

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

test("ceiling layouts produce distinct relief and isolate lighting from ventilation", () => {
  const size = 96;
  const styles = [...vm.runInContext("Object.keys(surfacePatterns.ceiling)", context), "led", "fluorescent", "downlight"];
  const signatures = new Set();
  function render(surfacePattern, vents = 0, brightness = 95) {
    const g = validateGenerator({ type: "ceiling", seed: 34, cols: 3, rows: 4,
      surfacePattern, detail: [38, 70, 40, 25], layers: [] });
    assert.equal(g.detail.length, vm.runInContext("materialDetails.ceiling.length",context));
    g.detail[4] = brightness;
    g.detail[6] = vents;
    if(vents) g.ceilingVent="diffuser";
    const s = makeSurfaceBuffers(size);
    makeProcedural(g, size, s);
    return s;
  }
  for (const style of styles) {
    const s = render(style);
    assert.ok(s.height.every(Number.isFinite), style);
    assert.ok(Math.max(...s.height) > Math.min(...s.height), style);
    assert.ok(s.roughness.every((x) => x >= 0 && x <= 1), style);
    assert.equal(s.emission.some(Boolean), ["linear", "led", "downlight", "fluorescent"].includes(style), style);
    signatures.add(s.height.join(","));
  }
  assert.equal(signatures.size, styles.length);
  const panel = render("led"), ventilated = render("led", 100);
  assert.deepEqual(panel.emission, ventilated.emission);
  assert.notDeepEqual(panel.height, ventilated.height);
  assert.equal(render("led", 100, 0).emission.some(Boolean), false);
  assert.ok(render("perforated").metallic.some((x) => x > 128));
});

test("fixture plans work on every ceiling and standalone cutouts have clear margins", () => {
  const styles = vm.runInContext("surfacePatterns", context);
  for (const surfacePattern of Object.keys(styles.ceiling)) {
    const g = validateGenerator({ type: "ceiling", surfacePattern, cols: 2, rows: 2,
      ceilingPlan: "12".padEnd(256,"0"), ceilingLight: "downlight", ceilingVent: "grille", layers: [] });
    const s = makeSurfaceBuffers(64);
    makeProcedural(g,64,s);
    assert.ok(s.emission[16*64+16] > 0, surfacePattern);
    assert.ok(s.metallic[16*64+48] > 0, surfacePattern);
    for (const [i,pixel] of s.emission.entries()) {
      if (i%64>=32 || i>=32*64) assert.equal(pixel,0);
    }
  }
  for (const surfacePattern of Object.keys(styles.fixture)) {
    const g = validateGenerator({type:"fixture",surfacePattern,layers:[]});
    const s = makeSurfaceBuffers(64);
    const pixels = makeProcedural(g,64,s);
    assert.equal(pixels[3],0,surfacePattern);
    assert.equal(pixels[4*(32*64+32)+3],255,surfacePattern);
    assert.equal(s.emission.some(Boolean),["classic","led","strip","fluorescent"].includes(surfacePattern));
    assert.ok(s.height.every(Number.isFinite));
  }
});

test("extractor hub and bezel hide the blades in every surface channel", () => {
  const size = 128;
  function fan(count) {
    const g = validateGenerator({type:"fixture", surfacePattern:"fan", seed:8241, layers:[]});
    g.detail[7] = count;
    const surface = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g, size, surface);
    return {rgba, ...surface};
  }
  const a = fan(3), b = fan(16);
  assert.notDeepEqual(a.height, b.height);
  assert.notDeepEqual(a.microHeight, b.microHeight);
  for (let i = 0; i < size * size; i++) {
    const radius = Math.hypot(i % size + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2);
    if (radius > 10 && radius < 52) continue;
    for (const key of ["height","roughness","metallic","materialId"]) assert.equal(a[key][i], b[key][i], key);
    for (let j = 4*i; j < 4*i+4; j++) assert.equal(a.rgba[j], b.rgba[j]);
  }
});

test("fan settings migrate and clamp, and zero spokes remove the entire guard", () => {
  function fan(detail) {
    return validateGenerator({type:"fixture", surfacePattern:"fan", seed:8241, layers:[], detail});
  }
  const legacy = [94,100,85,38,42,55,100];
  assert.equal(fan(legacy).detail[7],10);
  assert.equal(fan([...legacy, 99]).detail[7],16);
  const g = fan([...legacy, 3, 55, -35, 60, 40, 7, 90, 0]);
  assert.equal(g.detail[9], -35);
  assert.equal(g.detail[14],0);
  const a = makeSurfaceBuffers(128), b = makeSurfaceBuffers(128);
  const pixels = makeProcedural(g,128,a);
  assert.ok(a.height.every(Number.isFinite));
  g.detail[15] = 0;
  assert.deepEqual(makeProcedural(g,128,b),pixels);
  g.detail[14] = 9;
  makeProcedural(g,128,b);
  // Adding the guard limits blade lift to avoid bending the wire pattern.
  assert.notDeepEqual(a.height,b.height);
  assert.notDeepEqual(a.microHeight,b.microHeight);
});

test("fluorescent fixtures have separate tubes and opaque, unlit sockets and baffles", () => {
  const size = 128;
  const controls = vm.runInContext("fixtureDetails", context);
  function render(type, options) {
    const g = validateGenerator({ type, surfacePattern:type==="fixture" ? "fluorescent" : "coffer",
      cols:1, rows:1, ceilingLight:"fluorescent", layers:[] });
    for (const [key, value] of Object.entries(options)) {
      const i = controls.findIndex(row => row[7] === key);
      assert.ok(i >= 0);
      g.detail[g.detail.length - controls.length + i] = value;
    }
    const s = makeSurfaceBuffers(size);
    makeProcedural(g,size,s);
    return s;
  }
  for(const type of ["ceiling","fixture"]) {
    for(const axis of [1,2]) {
      const options = {tubes:3, bars:0, frost:0, lightAxis:axis};
      const s=render(type,options);
      const at=(field,x,y)=>field[axis===1?y*size+x:x*size+y];
      let tubes=0;
      for(let y=1;y<size;y++) if(at(s.emission,64,y)>64 && at(s.emission,64,y-1)<=64) tubes++;
      assert.equal(tubes,3);
      assert.ok(at(s.emission,64,64)>100);
      assert.equal(at(s.emission,1,64),0);
      const blocked=render(type,{...options,bars:1});
      assert.ok(at(blocked.emission,64,64)<at(s.emission,64,64)/2);
      assert.ok(at(blocked.height,64,64)>at(s.height,64,64));
    }
  }
});

test("every lighting and ventilation profile renders both standalone and mounted at control limits", () => {
  const controls=vm.runInContext("fixtureDetails",context);
  for(const kind of ["downlight","fluorescent","led","strip","grille","diffuser","roundVent","fan"]) {
    const lamp=["downlight","fluorescent","led","strip"].includes(kind);
    for(const type of ["ceiling","fixture"]) for(const limit of [2,3]) {
      const g=validateGenerator({type,seed:29,layers:[],rows:1,cols:2,
        surfacePattern:type==="ceiling"?"woodslats":kind==="downlight"?"classic":kind,
        ceilingLight:lamp?kind:"none",ceilingVent:lamp?"none":kind});
      controls.forEach((row,i)=>g.detail[g.detail.length-controls.length+i]=row[limit]);
      const s=makeSurfaceBuffers(64);
      makeProcedural(g,64,s);
      assert.ok(s.height.every(Number.isFinite) && s.roughness.every(Number.isFinite),kind);
      assert.equal(s.emission.some(Boolean),lamp,kind);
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

test("idle resolution upgrade waits for release, joins exports and cancels on new edits",async()=>{
  let timer,finish,aborted=false,calls=0;
  const state=vm.createContext({
    genActive:true,genDirty:false,gen:{},queued:false,job:1,renderSequence:1,fullRendering:false,
    renderedFull:false,renderedTarget:2048,historyDragging:true,PREVIEW_MAX:512,source:{width:512},
    e:{resolution:{value:2048}},Worker:class {},OffscreenCanvas:class {},AbortController,
    setTimeout(fn){timer=fn;return 1;},clearTimeout(){},afterPaint(fn){fn();},
    showRenderHint(){},finishRenderHint(){},console,
    generateInWorker(g,w,stale,signal) {
      calls++;
      return new Promise((resolve,reject)=>{
        finish=resolve;
        signal.addEventListener("abort",()=>{aborted=true;reject(signal.reason);});
      });
    }
  });
  vm.runInContext(read("src/render/pipeline.js"),state);
  state.syncResolution=()=>{};
  state.applyGeneratedPreview=(_,size)=>state.source.width=size;
  state.render=full=>state.renderedFull=full;
  state.queueUpgrade();
  timer();
  assert.equal(calls,0);
  state.historyDragging=false;
  timer();
  await new Promise(setImmediate);
  const first=state.ensureFullRender();
  assert.equal(calls,1);
  state.cancelUpgrade();
  assert.ok(aborted);
  assert.equal(await first,false);
  assert.equal(state.source.width,512);
  state.queueUpgrade();
  timer();
  await new Promise(setImmediate);
  const joined=state.ensureFullRender();
  finish({});
  assert.equal(await joined,true);
  assert.equal(calls,2);
  assert.equal(state.source.width,2048);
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

test("Gothic glazing and its dividers move together as inset increases", () => {
  const g = validateGenerator({type: "window", surfacePattern: "gothic", windowGlass: "stained",
    stainPattern: "rose", wallMaterial: "brick", cols: 1, rows: 1});
  const render = inset => {
    g.detail[1] = inset;
    const s = makeSurfaceBuffers(128);
    makeProcedural(g, 128, s);
    return s.height.map(h => (h - 0.5) * s.heightCalibration.range);
  };
  const normal = render(62), deep = render(100);
  assert.ok(Math.min(...normal) > -0.023 && Math.min(...normal) < -0.019);
  assert.ok(Math.min(...deep) > -0.049 && Math.min(...deep) < -0.044);
  let glass = 0, bars = 0;
  for (let y = 75; y < 96; y++) for (let x = 47; x < 81; x++) {
    const i = y * 128 + x;
    assert.ok(Math.abs(deep[i] - normal[i] + 0.0258552) < 0.0001);
    if (normal[i] < -0.019) glass++;
    if (normal[i] > -0.010) bars++;
  }
  assert.ok(glass > 50 && bars > 5);
});

test("stained mottling changes color without adding bumps to glass, windows or doors", () => {
  for (const [type, index, settings] of [
    ["glass", 17, {surfacePattern: "stained"}],
    ["window", 17, {surfacePattern: "gothic", windowGlass: "stained"}],
    ["door", 25, {surfacePattern: "flush", doorGlass: "stained", doorPane: "full"}],
  ]) {
    const g = validateGenerator({type, ...settings, stainPattern: "rose"});
    const render = (amount) => {
      g.detail[index] = amount;
      const s = makeSurfaceBuffers(96);
      return {s, rgba: makeProcedural(g, 96, s)};
    };
    const plain = render(0), mottled = render(100);
    assert.notDeepEqual(plain.rgba, mottled.rgba, type);
    for (const key of ["height", "microHeight", "paneTiltX", "paneTiltY"])
      assert.deepEqual(plain.s[key], mottled.s[key], type + " " + key);
  }
  const relief = vm.runInContext("glazingRelief", context);
  for (const kind of ["stained", "stainedLit"]) {
    const h = relief(kind, 0.36, 0.72, 0, 0);
    assert.equal(h, relief(kind, 0.36, 0.72, 1, 1));
    assert.ok(Math.abs(h - relief(kind, 1.36, 1.72, 0, 0)) < 1e-10);
  }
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

test("fixture power scales only the chosen lamp and tube, preserving the housing", () => {
  for (const type of ["fixture","ceiling"]) {
    const g = validateGenerator({type, surfacePattern:type==="fixture"?"fluorescent":"classic",
      cols:1, rows:2, ceilingLight:"fluorescent", ceilingPlan:"1".padEnd(16,"0")+"1".padEnd(240,"0"), layers:[]});
    const size=128;
    const render = levels => {
      const surface=makeSurfaceBuffers(size);
      makeProcedural(validateGenerator({...g, lightLevels:levels}),size,surface);
      return surface;
    };
    const normal=render({}), dim=render({0:[100,0,25,100]});
    assert.deepEqual(normal.height,dim.height);
    const peaks=[0,0,0];
    for (let i=0; i<size*size; i++) {
      const x=i%size,y=Math.floor(i/size);
      if (type==="ceiling" && y>=64) {
        assert.equal(dim.emission[i],normal.emission[i]);
        continue;
      }
      const lane = type==="fixture" ? x : y*2;
      const j = lane<48 ? 0 : lane<80 ? 1 : 2;
      if(Math.abs(lane-[32,64,96][j])<9) peaks[j]=Math.max(peaks[j],dim.emission[i]);
    }
    assert.equal(peaks[0],0);
    assert.ok(peaks[2]>100 && Math.abs(peaks[1]/peaks[2]-.25)<.03, String(peaks));
  }
});

test("fan height exports match the mesh while guard detail stays in the normal map", () => {
  const size = 128;
  for (const type of ["ceiling", "fixture"]) {
    const g = validateGenerator({type, surfacePattern:type === "fixture" ? "fan" : "classic",
      ceilingVent:"fan", ceilingLight:"none", ceilingPlan:"2".padEnd(256,"0"), cols:1, rows:1, layers:[]});
    const offset = type === "fixture" ? 7 : 12;
    function render(depth, rings) {
      g.detail[offset + 14] = depth;
      g.detail[offset + 8] = rings;
      const s = makeSurfaceBuffers(size);
      const rgba = makeProcedural(g, size, s);
      const m = createMaps({w:size, h:size, geometry:s.height, heightCalibration:s.heightCalibration,
        microGeometry:s.microHeight, roughness:s.roughness, luminance:s.height, wrap:s.wrap,
        alpha:rgba.filter((v,i)=>i%4===3)}, mapDefaults);
      assert.deepEqual(m.heightField, m.displacement);
      assert.ok(m.heightField.every((v,i)=>Math.round(v*255) === m.height[i*4]));
      return m;
    }
    const shallow = render(0,3), deep = render(100,3), dense = render(100,14);
    assert.ok(deep.heightField.some((v,i)=>shallow.heightField[i]-v > .03));
    assert.deepEqual(deep.height,dense.height);
    assert.notDeepEqual(deep.normal,dense.normal);
  }
});

test("office LED fills a rectangular bay, preserves rails and respects individual power", () => {
  const size = 192;
  const g = validateGenerator({type:"ceiling", surfacePattern:"suspended", ceilingLight:"ledTile",
    cols:2, rows:3, ceilingPlan:"11".padEnd(256,"0"), lightLevels:{1:[0]}, layers:[]});
  assert.equal(g.ceilingLight,"ledTile");
  const render = () => {
    const surface=makeSurfaceBuffers(size);
    makeProcedural(g,size,surface);
    return surface;
  };
  const a=render();
  const at=(x,y)=>a.emission[y*size+x];
  for(const [x,y] of [[4,4],[91,59],[48,32]]) assert.ok(at(x,y)>120);
  for(const [x,y] of [[0,32],[95,32],[48,63],[144,32],[48,96]]) assert.equal(at(x,y),0);
  g.detail[10] = 0;
  const b=render();
  assert.deepEqual(a.emission,b.emission);
  assert.deepEqual(a.height,b.height);
  g.lightLevels={};
  const c=render();
  assert.ok(c.emission[32*size+144]>120);
  assert.deepEqual(a.height,c.height);
});

test("full tile lights and vents replace the field, preserve the rail and ignore inset sizes", () => {
  const size = 128;
  for (const ceilingVent of ["grilleTile","diffuserTile","fanTile","roundVentTile"]) {
    const g = validateGenerator({type:"ceiling",surfacePattern:"perforated",cols:2,rows:3,
      ceilingLight:"fluorescentTile",ceilingVent,ceilingPlan:"12".padEnd(256,"0"),layers:[]});
    assert.equal(g.ceilingVent,ceilingVent);
    assert.equal(g.ceilingLight,"fluorescentTile");
    const draw=()=>{
      const s=makeSurfaceBuffers(size);
      makeProcedural(g,size,s);
      return s;
    };
    const a=draw();
    g.detail[10]=g.detail[11]=0;
    const b=draw();
    assert.deepEqual(a.height,b.height);
    assert.deepEqual(a.emission,b.emission);
    assert.ok(a.emission.some(Boolean));
    g.lightLevels={0:[0]};
    assert.ok(!draw().emission.some(Boolean));
    g.ceilingPlan="0".repeat(256);
    const empty=draw();
    for (const x of [0,63,64,127]) assert.equal(a.height[10*size+x],empty.height[10*size+x]);
    for (const x of [3,67]) assert.notEqual(a.height[10*size+x],empty.height[10*size+x]);
  }
});

test("fan blades affect the finish and cavity maps on every mounting", () => {
  for (const type of ["fixture","fan","fanTile"]) {
    const standalone=type==="fixture";
    const g=validateGenerator({type:standalone?"fixture":"ceiling",surfacePattern:standalone?"fan":"suspended",
      ceilingLight:"none",ceilingVent:type,ceilingPlan:"2".padEnd(256,"0"),cols:1,rows:1,layers:[]});
    function draw(count){
      g.detail[standalone?7:12]=count;
      const s=makeSurfaceBuffers(96);
      makeProcedural(g,96,s);
      return s;
    }
    const a=draw(3), b=draw(9);
    for(const name of ["roughness","metallic","contactShadow","thickness"]){
      assert.notDeepEqual(a[name],b[name],type+" "+name);
      assert.equal(a[name][48*96+48],b[name][48*96+48]);
    }
  }
});

test("mechanical modules retain relief, material separation and selective openings", () => {
  const patterns = vm.runInContext("surfacePatterns.mechanical", context);
  const sampler = vm.runInContext("makeMechanicalSampler", context);
  for (const surfacePattern of Object.keys(patterns)) {
    const g = validateGenerator({ ...materials.mechanical, type: "mechanical", surfacePattern,
      surfaceCutout: true, cols: 2, rows: 2, seed: 8241, layers: [] });
    // Resolve the 12-unit PCB margin even at two repetitions.
    const size = surfacePattern.startsWith("pcb") ? 192 : 96;
    const surface = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g, size, surface);
    for (const key of ["height", "roughness", "metallic"]) {
      const data = surface[key];
      assert.ok(data.every(Number.isFinite) && Math.max(...data)-Math.min(...data) > .04,
        surfacePattern + " " + key);
    }
    assert.equal(rgba.some((v,i) => i%4===3 && v<50),
      ["honeycomb", "classic", "turbine"].includes(surfacePattern) || surfacePattern.startsWith("pcb"), surfacePattern);
    assert.deepEqual(makeProcedural(g, size, null, 31, 53), rgba.slice(31*size*4, 53*size*4));
    const sample = sampler(g, 512, [100,100,100], [150,120,90], [20,20,20], g.detail);
    for (const u of [.125, .375, .6875]) {
      assert.deepEqual(sample(u,.375,0,0,.4), sample(u+1,-.625,0,0,.4));
    }
  }
});

test("PCB outlines cut the laminate and mounting holes at every resolution",()=>{
  const make=vm.runInContext("makeBoardSampler",context);
  const g=validateGenerator({type:"mechanical",surfacePattern:"pcbCustom",surfaceCutout:true,cols:1,rows:1});
  g.detail[2]=50;
  g.detail[18]=50;
  for(const [profile,x,y] of [[1,40,40],[2,26,26],[3,30,30],[4,50,490],[5,120,950],[6,37,490]]) {
    g.detail[17]=profile;
    for(const size of [512,2048]) {
      const sample=make(g,size,[30,60,55],[176,142,52],[13,17,17],g.detail);
      assert.equal(sample(x/1000,y/1000,0,0,0).alpha,0);
      assert.equal(sample(.5,.5,0,0,0).alpha,1);
      g.surfaceCutout=false;
      assert.equal(sample(x/1000,y/1000,0,0,0).alpha,1);
      g.surfaceCutout=true;
    }
  }
});

test("copper leaves the actual chip pads when pin count and size change",()=>{
  const make=vm.runInContext("makeBoardSampler",context);
  for(const [count,width] of [[8,12],[21,48],[32,87]]) {
    const g=validateGenerator({type:"mechanical",cols:1,rows:1,surfacePattern:"pcbCustom",
      panelPlan:[["chip",0,0,100,100,{count,width}]]});
    g.detail[12]=0;
    const sample=make(g,2048,[30,60,55],[176,142,52],[13,17,17],g.detail);
    const size=920*(.54+width*.0039);
    for (let i=0;i<count;i++) for(const side of [-1,1]) for(const vertical of [false,true]) {
      const d=((i+.5)/count-.5)*.89*size;
      const read=offset=>{
        const pos=side*(size/2+offset);
        return sample(.5+(vertical?d:pos)/1000,.5+(vertical?pos:d)/1000,0,0,0);
      };
      assert.ok(read(8).metallic>.7);
      assert.ok(read(18).rgb[1]>65,"expected copper at the foot of each lead");
    }
  }
});

test("PCB lid etching stays flush and socket hardware adds relief at 2K",()=>{
  const make=vm.runInContext("makeBoardSampler",context);
  const g=validateGenerator({type:"mechanical",cols:1,rows:1,surfacePattern:"pcbCustom",
    panelPlan:[["socket",0,0,100,100,{width:46}]]});
  const sample=make(g,2048,[30,60,55],[176,142,52],[13,17,17],g.detail);
  const read=(x,y)=>sample(x/2048,y/2048,0,0,0);
  const d=2048*.92*(.54+.0039*46);
  const lid=read(1024,1024);
  let dark=0,light=0;
  for(let i=0;i<140;i++) for(let j=0;j<62;j++) {
    const pixel=read(Math.round(1024-.155*d)+i,Math.round(1024-.121*d)+j);
    assert.equal(pixel.h,lid.h);
    assert.equal(pixel.metallic,lid.metallic);
    if(pixel.rgb[0]<120) dark++;
    if(pixel.rgb[0]>160) light++;
  }
  assert.ok(dark>50 && light>50);
  const rod=read(1024+Math.round(d*.489),1024);
  assert.ok(rod.h>lid.h && rod.metallic>.7);
});

test("board layouts share one surface, validate regions and render consistently in workers",()=>{
  const {boardLayouts,boardParts,validPanelPlan}=vm.runInContext("({boardLayouts,boardParts,validPanelPlan})",context);
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const results=new Set();
  for(const [surfacePattern,plan] of Object.entries(boardLayouts)) {
    assert.ok(validPanelPlan(plan,boardParts),surfacePattern);
    const g=validateGenerator({type:"mechanical",surfacePattern,cols:1,rows:1});
    const result=Buffer.from(makeProcedural(g,96));
    results.add(result.toString("base64"));
    assert.deepEqual(Buffer.from(render(g,96)),result);
  }
  assert.equal(results.size,Object.keys(boardLayouts).length);
  const raw={type:"mechanical",surfacePattern:"pcbCustom",cols:1,rows:1,
    panelPlan:[["header",0,0,100,50,{count:15,turn:true}],["sensor",0,50,100,50]]};
  const g=validateGenerator(JSON.parse(JSON.stringify(raw)));
  assert.equal(g.panelPlan[0][5].turn,true);
  assert.equal(g.panelPlan[0][5].count,15);
  assert.ok(!validateGenerator({...raw,surfacePattern:"console"}).panelPlan);
  assert.ok(!validateGenerator({...raw,panelPlan:[["gauge",0,0,100,100]]}).panelPlan);
  const a=makeProcedural(g,128);
  g.panelPlan[0][5].turn=false;
  const makeB=makeProcedural(g,128);
  assert.ok(a.some((v,i)=>v!==makeB[i]));
});

test("mechanical indicator power affects emission independently of relief", () => {
  for (const surfacePattern of ["electronic", "breaker", "machinery", "console", "driveBay", "powerRack"]) {
    const g = validateGenerator({ ...materials.mechanical, type: "mechanical", surfacePattern,
      cols: 2, rows: 2, seed: 8241, layers: [] });
    const lit = makeSurfaceBuffers(128), dark = makeSurfaceBuffers(128);
    g.detail[11] = 100;
    makeProcedural(g, 128, lit);
    g.detail[10] = 0;
    makeProcedural(g, 128, dark);
    assert.ok(lit.emission.some(Boolean) && !dark.emission.some(Boolean), surfacePattern);
    assert.deepEqual(lit.height, dark.height);
  }
});

test("console harness, switches and slats edit only their own bays", () => {
  const g = validateGenerator({ ...materials.mechanical, type: "mechanical", surfacePattern: "console",
    cols: 1, rows: 1, seed: 8242, layers: [] });
  const size = 128;
  const original = makeProcedural(g, size);
  for (const [index,value,y0,y1] of [[13,7,.47,.66],[4,5,.26,.47],[14,4,.66,1],[15,0,.26,.47]]) {
    const detail = [...g.detail];
    detail[index] = value;
    const changed = makeProcedural({...g,detail}, size);
    let count = 0;
    for (let i=0; i<changed.length; i++) {
      if (original[i] === changed[i]) continue;
      count++;
      const y = ((Math.floor(i/(size*4))+.5)/size-.02)/.96;
      assert.ok(y>=y0 && y<y1, "unrelated part changed at "+y);
    }
    assert.ok(count>10, "inactive control "+index);
  }
});

test("custom mechanical partitions survive validation, seed changes and worker rendering", () => {
  const {validPanelPlan,panelLayout} = vm.runInContext("({validPanelPlan,panelLayout})",context);
  const plan=[["gear",0,0,60,100],["gauge",60,0,40,40],["blank",60,40,40,60]];
  assert.ok(validPanelPlan(plan));
  for (const bad of [[],[["console",0,0,100,100]],plan.slice(1),[...plan,plan[0]],
    [["gauge",0,0,90,100],["blank",90,0,10,100]]]) assert.ok(!validPanelPlan(bad));
  const g=validateGenerator({type:"mechanical",surfacePattern:"console",cols:1,rows:1,panelPlan:plan});
  assert.equal(JSON.stringify(panelLayout(g,3,2)),JSON.stringify(plan));
  assert.equal(JSON.stringify(validateGenerator(JSON.parse(JSON.stringify(g))).panelPlan),JSON.stringify(plan));
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  assert.deepEqual(Buffer.from(render(g,64)),Buffer.from(makeProcedural(g,64)));
  assert.notDeepEqual(makeProcedural(g,64),makeProcedural({...g,panelPlan:null},64));
});

test("panel edges stay watertight across T junctions", () => {
  const code=read("src/editor/panel.js").split("function initPanelEditor")[0];
  const divider=vm.runInContext(code+";panelDivider",context);
  const layouts=vm.runInContext("mechanicalPanels",context);
  const valid=vm.runInContext("validPanelPlan",context);
  for(const plan of Object.values(layouts)) {
    for(const i of plan.keys()) for(const axis of [1,2]) for(const far of [true,false]) {
      const edge=divider(plan,i,axis,far);
      if(edge) for (const v of [0,50,100]) assert.ok(valid(edge.move(v)));
    }
  }
});

test("panel overrides are local, survive serialization and agree with the worker", () => {
  const plan=[["gauge",0,0,50,50],["gauge",50,0,50,50],["classic",0,50,50,50],["breaker",50,50,50,50]];
  const raw={type:"mechanical",surfacePattern:"console",panelPlan:plan,cols:1,rows:1,seed:8242};
  const render=g=>makeProcedural(g,96);
  const original=render(validateGenerator(raw));
  for (const [index,settings] of [[0,{position:0}],[1,{position:100}],[2,{count:12}],[3,{switches:[{color:"#00ff00",on:true}]}]]) {
    const copy=structuredClone(plan);
    copy[index].push(settings);
    const g=validateGenerator({...raw,panelPlan:copy});
    const output=render(g);
    let pixels=0;
    for(let i=0;i<output.length;i++) if (output[i]!==original[i]) {
      const p=Math.floor(i/4);
      assert.equal((p%96>=48?1:0)+(p>=96*48?2:0),index);
      pixels++;
    }
    assert.ok(pixels>5);
    assert.deepEqual(render(validateGenerator(JSON.parse(JSON.stringify(g)))),output);
  }
  plan[3].push({count:3,switches:[{on:true,color:"#ff0000"},{on:false,color:"#00ff00"}]});
  const g=validateGenerator(raw), s=makeSurfaceBuffers(96);
  makeProcedural(g,96,s);
  const peak=x=>Math.max(...Array.from({length:48},(_,i)=>s.emission[(48+i)*96+x]));
  assert.ok(peak(59)>peak(71));
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  assert.deepEqual(Buffer.from(vm.runInContext("makeProcedural",worker)(g,96)),Buffer.from(render(g)));
});

test("panel shuffles keep boundaries, blank plates, per-part edits and switch states",()=>{
  const source=read("src/editor/panel.js").split("function initPanelEditor")[0];
  const {shufflePanelColors,shufflePanelParts}=vm.runInNewContext(source+";({shufflePanelColors,shufflePanelParts})");
  const plan=[["gauge",0,0,50,50,{position:23}],["blank",50,0,50,50],
    ["classic",0,50,50,50,{count:5}],["breaker",50,50,50,50,{count:4,switches:[{on:false},{on:true}]}]];
  for(let i=0;i<20;i++){
    const result=shufflePanelParts(plan);
    assert.deepEqual(result[1],plan[1]);
    assert.notEqual(JSON.stringify(result),JSON.stringify(plan));
    result.forEach((rect,j)=>{
      assert.deepEqual(Array.from(rect).slice(1,5),plan[j].slice(1,5));
      assert.deepEqual(rect[5],plan.find(r=>r[0]===rect[0])[5]);
    });
    const finish=shufflePanelColors("breaker",plan[3][5],"#384957",4);
    assert.notEqual(finish.base,"#384957");
    assert.equal(finish.count,4);
    assert.equal(finish.switches[0].on,false);
    assert.equal(finish.switches[1].on,true);
    assert.notEqual(finish.switches[3].color,finish.accent);
  }
});

test("panel generator partitions the full sheet and can replace parts independently",()=>{
  const code=read("src/editor/panel.js").split("function initPanelEditor")[0];
  const {generatePanelRegions,fillPanelRegions}=vm.runInNewContext(code+";({generatePanelRegions,fillPanelRegions})");
  const valid=vm.runInContext("validPanelPlan",context);
  let state=333;
  const random=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const layouts=new Set(), types=new Set();
  for(let i=0;i<400;i++){
    const rects=generatePanelRegions(random);
    assert.ok(valid(rects) && rects.length>=5 && rects.length<=10);
    layouts.add(JSON.stringify(rects));
    const first=fillPanelRegions(rects,1+i%4,1+i%3,random);
    const next=fillPanelRegions(first,1+i%4,1+i%3,random);
    assert.ok(valid(first) && valid(next));
    next.forEach((part,j)=>{
      types.add(part[0]);
      assert.notEqual(first[j][0],part[0]);
      assert.deepEqual(part.slice(1),rects[j].slice(1));
    });
  }
  assert.ok(layouts.size>390 && types.size===12);
});

test("printed dial and pointer stay under glass across readings",()=>{
  const g=validateGenerator({type:"mechanical",surfacePattern:"gauge",rows:1,cols:1,seed:8241});
  const render=reading=>{
    const s=makeSurfaceBuffers(128);
    g.detail[11]=reading;
    const image=makeProcedural(g,128,s);
    return {image,s};
  };
  const a=render(12),b=render(84);
  assert.notDeepEqual(a.image,b.image);
  for (const k of ["height","roughness","metallic","microHeight"]) assert.deepEqual(a.s[k],b.s[k],k);
});

test("dial labels are distinct, optional and independently saved per gauge",()=>{
  const units=vm.runInContext("gaugeUnits",context);
  const stamps=new Set();
  const g=validateGenerator({type:"mechanical",surfacePattern:"gauge",rows:1,cols:1});
  const makePrint=vm.runInContext("makeDialPrint",context);
  for (let unit=1;unit<units.length;unit++) {
    const print=makePrint(10,.38,1/512,unit);
    let bits="";
    for (let j=50;j<75;j++) for (let i=-32;i<32;i++)
      bits+=print(i/512,j/512,Math.hypot(i,j)/512)>0?"1":"0";
    assert.equal(bits.includes("1"),unit!==1);
    stamps.add(bits);
    g.detail[16]=unit;
    assert.equal(validateGenerator(g).detail[16],unit);
  }
  assert.equal(stamps.size,units.length-1);
  const panel=validateGenerator({...g,surfacePattern:"console",panelPlan:[
    ["gauge",0,0,50,100,{unit:1}],["gauge",50,0,50,100,{unit:4}]]});
  const restored=validateGenerator(JSON.parse(JSON.stringify(panel)));
  assert.equal(restored.panelPlan[0][5].unit,1);
  assert.equal(restored.panelPlan[1][5].unit,4);
});

test("custom dial lettering renders independently in workers and survives validation",()=>{
  const g=validateGenerator({type:"mechanical",surfacePattern:"gauge",cols:1,rows:1});
  g.detail[16]=11;
  g.dialText="Oil PSI";
  const saved=validateGenerator(JSON.parse(JSON.stringify(g)));
  assert.equal(saved.dialText,"Oil PSI");
  const panel=validateGenerator({...saved,surfacePattern:"console",panelPlan:[
    ["gauge",0,0,50,100,{unit:11,label:"L/min"}],["gauge",50,0,50,100]]});
  assert.equal(panel.panelPlan[0][5].label,"L/min");
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const original=makeProcedural(saved,256);
  assert.deepEqual(Buffer.from(vm.runInContext("makeProcedural",worker)(saved,256)),Buffer.from(original));
  const other=makeProcedural({...saved,dialText:"kW"},256);
  assert.ok(original.some((v,i)=>v!==other[i]));
});

test("gauge bands persist, override the shared sweep and render in workers",()=>{
  const {validDialBands,dialBands}=vm.runInContext("({validDialBands,dialBands})",context);
  const bands=dialBands.map(([a,b,c])=>[a,b,c,true]);
  assert.ok(validDialBands(bands));
  for(const bad of [[.6,.4,"#ffffff",true],[0,2,"#112233",true],[0,1,"invalid",true]]) {
    assert.ok(!validDialBands([bad,...bands.slice(1)]));
  }
  const g=validateGenerator(JSON.parse(JSON.stringify({type:"mechanical",surfacePattern:"console",cols:1,rows:1,
    dialBands:bands,panelPlan:[["gauge",0,0,50,100],["gauge",50,0,50,100,{bands:dialBands}]]})));
  assert.equal(g.dialBands[0][3],true);
  assert.equal(g.panelPlan[1][5].bands[0][3],false);
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const original=makeProcedural(g,256);
  assert.deepEqual(Buffer.from(vm.runInContext("makeProcedural",worker)(g,256)),Buffer.from(original));
  delete g.dialBands;
  const changed=makeProcedural(g,256);
  assert.ok(original.some((v,i)=>v!==changed[i]));
  assert.ok(original.every((v,i)=>i%1024<512 || v===changed[i]));
});

test("gauge scales follow units, preserve endpoints at every tick count and survive projects",()=>{
  const {dialLabels,dialRanges,validDialRange}=vm.runInContext("({dialLabels,dialRanges,validDialRange})",context);
  assert.deepEqual(Array.from(dialRanges[4]),[0,6000]);
  assert.deepEqual(Array.from(dialRanges[9]),[0,100]);
  for(const range of [...dialRanges,[-30.5,85],[0,.01],[-9999,99999]]) {
    assert.ok(validDialRange(range));
    for(let count=3;count<=24;count++){
      const labels=dialLabels(count,range).map(Number);
      assert.equal(labels[0],range[0]);
      assert.equal(labels.at(-1),range[1]);
      assert.ok(labels.every((v,i)=>!i || v>labels[i-1]));
    }
  }
  for(const range of [[1,0],[0,0],["3",4],[NaN,1],[0,1.003],[0,100000]]) assert.ok(!validDialRange(range));
  const g=validateGenerator({type:"mechanical",surfacePattern:"console",cols:1,rows:1,
    dialRange:[0,4200],panelPlan:[["gauge",0,0,50,100],["gauge",50,0,50,100,{unit:5,range:[-30.5,85]}]]});
  const restored=validateGenerator(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(Array.from(restored.dialRange),[0,4200]);
  assert.deepEqual(Array.from(restored.panelPlan[1][5].range),[-30.5,85]);
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const original=makeProcedural(restored,256);
  assert.deepEqual(Buffer.from(vm.runInContext("makeProcedural",worker)(restored,256)),Buffer.from(original));
  restored.panelPlan[1][5].range=[0,200];
  const changed=makeProcedural(restored,256);
  assert.ok(original.some((v,i)=>v!==changed[i]));
  assert.ok(original.every((v,i)=>v===changed[i] || (i>>2)%256>=128));
});

test("mineral finishes preserve row-worker output and independent height control", () => {
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const paint=vm.runInContext("makeProcedural",worker);
  const patterns=vm.runInContext("surfacePatterns",context);
  for(const type of ["concrete","plaster"]) {
    const distinct=new Set();
    for(const surfacePattern of Object.keys(patterns[type])) {
      const g=validateGenerator({...materials[type],type,surfacePattern,seed:1204,detail:[55,54,52,44]});
      assert.equal(g.detail[4],55);
      const full=makeSurfaceBuffers(48),band=makeSurfaceBuffers(48,8);
      const pixels=makeProcedural(g,48,full);
      distinct.add(hash(pixels));
      assert.deepEqual(Buffer.from(paint(g,48,band,15,23)),Buffer.from(pixels.slice(15*192,23*192)),surfacePattern);
      for(const key of ["height","roughness"]) {
        assert.ok(Math.max(...full[key])-Math.min(...full[key])>.0001,surfacePattern+" "+key);
        assert.deepEqual(band[key],full[key].slice(15*48,23*48));
      }
      g.detail[4]=0;
      const flat=makeSurfaceBuffers(48);
      assert.deepEqual(makeProcedural(g,48,flat),pixels);
      assert.ok(flat.height.every(v=>v===.5),surfacePattern);
    }
    assert.equal(distinct.size,Object.keys(patterns[type]).length);
  }
});

test("mineral marks wrap across both axes",()=>{
  const make=vm.runInContext("mineralMarks",context);
  for(const strokes of [false,true]) {
    const marks=make(501,strokes,.83,.65);
    for(let j=0;j<128;j++) for(let i=0;i<128;i++) {
      const u=i/128,v=j/128;
      assert.equal(marks(u,v,.001,.2),marks(u+1,v-1,.001,.2));
    }
  }
});

test("fine mineral grain matches between adjacent high-resolution bands",()=>{
  for (const [type,surfacePattern] of [["concrete","aggregate"],["concrete","spalled"],["plaster","exposed"]]) {
    const g=validateGenerator({...materials[type],type,surfacePattern,seed:934});
    const full=makeSurfaceBuffers(1024,4);
    const pixels=makeProcedural(g,1024,full,448,452);
    const strip=makeSurfaceBuffers(1024,2);
    assert.deepEqual(makeProcedural(g,1024,strip,450,452),pixels.slice(8192));
    assert.deepEqual(strip.height,full.height.slice(2048));
    assert.deepEqual(strip.roughness,full.roughness.slice(2048));
  }
});

test("mineral cracks retain their coverage when reduced to a preview",()=>{
  const make=vm.runInContext("mineralMarks",context);
  const sample=make(8241,false,.56,.5);
  const coverage=size=>{
    let sum=0;
    for(let y=0;y<size;y++) for(let x=0;x<size;x++)
      sum+=sample((x+.5)/size,(y+.5)/size,.58/size,0);
    return sum/(size*size);
  };
  const preview=coverage(256),full=coverage(1024);
  assert.ok(full>0 && Math.abs(preview/full-1)<.15,JSON.stringify({preview,full}));
});

test("exposed masonry keeps a thin coat over independently recessed mortar",()=>{
  const size=128;
  for(const [cols,rows] of [[4,10],[3,7]]) {
    function render(coat,rake) {
      const g=validateGenerator({type:"plaster",surfacePattern:"exposed",cols,rows,seed:8241,
        detail:[61,66,59,52,69,50,coat,rake]});
      const maps=makeSurfaceBuffers(size);
      const color=makeProcedural(g,size,maps);
      return {color,...maps};
    }
    const base=render(35,70), thin=render(0,70), flush=render(35,0);
    assert.deepEqual(base.color,thin.color);
    assert.deepEqual(base.color,flush.color);
    const scale=base.heightCalibration;
    assert.equal(scale.width,.225*cols);
    assert.equal(scale.height,.075*(rows+rows%2));
    let coat=0,mortar=0;
    for(let i=0;i<base.height.length;i++) {
      const top=(base.height[i]-thin.height[i])*scale.range;
      const joint=(flush.height[i]-base.height[i])*scale.range;
      // Boundary pixels blend the two layers. A fully covered pixel cannot
      // simultaneously receive the full joint recess.
      assert.ok(top>=-1e-7 && joint>=-1e-7);
      assert.ok(top/.0044+joint/.01025<1.01);
      coat=Math.max(coat,top);
      mortar=Math.max(mortar,joint);
    }
    assert.ok(coat>.003 && coat<.0045);
    assert.ok(mortar>.009 && mortar<.011);
  }
});

test("wallpaper prints repeat at both boundaries and render identically in workers",()=>{
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const {wallpaperInk,surfacePatterns}=vm.runInContext("({wallpaperInk,surfacePatterns})",context);
  const seen=new Set();
  for(const pattern of Object.keys(surfacePatterns.wallpaper)){
    const sample=(x,y)=>wallpaperInk(pattern,x,y,.6,.003);
    for(let i=0;i<157;i++){
      const t=(i+.37)/157;
      for(const [a,b] of [[sample(0,t),sample(1-1e-9,t)],[sample(t,0),sample(t,1-1e-9)]])
        assert.ok(a.every((v,k)=>Math.abs(v-b[k])<.001),pattern+" "+t);
    }
    const g=validateGenerator({type:"wallpaper",surfacePattern:pattern,cols:3,rows:5});
    const maps=makeSurfaceBuffers(96);
    const pixels=Buffer.from(makeProcedural(g,96,maps));
    assert.deepEqual(pixels,Buffer.from(render(g,96)));
    assert.ok(maps.height.every(Number.isFinite) && maps.roughness.every(Number.isFinite));
    seen.add(pixels.toString("base64"));
  }
  assert.equal(seen.size,12);
});

test("calibrated mesh normals retain the slope missing from the normal map",()=>{
  const geometry=read("src/preview/geometry.js");
  const displace=vm.runInContext(geometry.slice(geometry.indexOf("function sampleHeight("),
    geometry.indexOf("const neutralMaterial ="))+"\ndisplaceMesh",context);
  const mesh={plane:true,vertices:new Float32Array([
    0,0,0, 0,0,1, 1,0,0, 0,0,
    1,0,0, 0,0,1, 1,0,0, 1,0,
    0,1,0, 0,0,1, 1,0,0, 0,1]),
    indices:[0,1,2],taper:[1,1,1],groups:[{surface:"main",vertexStart:0,vertexCount:3,uvWidth:1}]};
  const main={w:2,h:1,height:[0,0,0,255,255,0,0,255],maps:{calibration:{range:.1,width:1}}};
  function slope(depth,influence) {
    const v=displace(mesh,{main},depth,1,influence).vertices;
    return Math.round(-v[3]/v[5]*1000);
  }
  assert.ok(slope(.16,1)===0);
  assert.equal(slope(.16,0),100);
  assert.equal(slope(.16,.5),50);
  assert.equal(slope(.32,1),100);
  assert.equal(slope(.32,0),200);
});

test("PCB trimmer has three terminals and a recessed insulated adjuster in both orientations",()=>{
  const make=vm.runInContext("makeBoardSampler",context);
  for(const turn of [false,true]){
    const g=validateGenerator({type:"mechanical",cols:1,rows:1,surfacePattern:"pcbCustom",
      panelPlan:[["trimmer",0,0,100,100,{width:46,turn}]]});
    g.detail[12]=0;
    const sample=make(g,2048,[30,60,55],[176,142,52],[13,17,17],g.detail);
    const size=.92*(.54+.0039*46)*.69;
    const read=(a,b)=>sample(.5+(turn?a:b)*size,.5+(turn?b:a)*size,0,0,0);
    for(const [a,b] of [[-.302,.5],[.302,.5],[0,-.5]])
      assert.ok(read(a,b).metallic>.75);
    const slot=read(0,0),face=[read(.12,0),read(0,.12)].sort((a,b)=>b.h-a.h)[0];
    assert.ok(slot.h<face.h && slot.rgb[0]<face.rgb[0]);
    assert.equal(face.metallic,0);
    assert.ok(read(.3,0).metallic>.75 && read(.3,0).rough<face.rough);
  }
});

test("matte wallpaper keeps paper grain out of displacement and separates ink sheen", () => {
  const g = validateGenerator({type:"wallpaper",surfacePattern:"fan",cols:6,rows:6,
    detail:[57,19,44,26,35,8,28]});
  function sample(fiber,sheen) {
    g.detail[4]=fiber;
    g.detail[5]=sheen;
    const s=makeSurfaceBuffers(128);
    return {s,rgba:makeProcedural(g,128,s)};
  }
  const matte=sample(35,8), coarse=sample(100,8), glossy=sample(35,100);
  assert.deepEqual(matte.s.height,coarse.s.height);
  assert.notDeepEqual(matte.rgba,coarse.rgba);
  assert.deepEqual(matte.s.height,glossy.s.height);
  assert.ok(Math.min(...matte.s.roughness) > 0.8);
  assert.ok(Math.min(...glossy.s.roughness) < 0.65);
  assert.ok(!matte.s.metallic.some(Boolean));
});

test("wallpaper shape controls change every layout and offset stamps wrap",()=>{
  const {wallpaperInk,surfacePatterns}=vm.runInContext("({wallpaperInk,surfacePatterns})",context);
  for(const name of Object.keys(surfacePatterns.wallpaper)){
    const g=validateGenerator({type:"wallpaper",surfacePattern:name,detail:[46,38,18,24,46,38,10]});
    assert.equal(g.detail[12],0);
    const sample=(x,y)=>wallpaperInk(name,x,y,.46,.006,g.detail);
    for(const k of [7,8,9]){
      let changed=0;
      for(let j=0;j<1200;j++){
        const x=(j*.75487766)%1,y=(j*.56984029)%1;
        g.detail[k]=0;
        const a=sample(x,y);
        g.detail[k]=100;
        const b=sample(x,y);
        if(a.some((v,i)=>Math.abs(v-b[i])>.02)) changed++;
      }
      assert.ok(changed>2,name+" "+k);
      g.detail[k]=50;
    }
    for(let stamp=1;stamp<=5;stamp++){
      g.detail[12]=stamp;
      g.detail[14]=g.detail[15]=0;
      assert.ok(sample(0,0)[1]>.9);
      for(let i=0;i<101;i++){
        const t=i/101;
        for(const [a,b] of [[sample(0,t),sample(1-1e-9,t)],[sample(t,0),sample(t,1-1e-9)]])
          assert.ok(a.every((v,k)=>Math.abs(v-b[k])<.001),name+" "+stamp+" "+t);
      }
    }
  }
});

test("curtain sampler wraps every channel and keeps sheer embroidery attached",()=>{
  const make=vm.runInContext("makeCurtainSampler",context);
  for(const surfacePattern of ["drawnCurtains","drapes","sheerCurtain","laceCurtain","stripedVoile","dotVoile"]){
    const g=validateGenerator({type:"fabric",surfacePattern,cols:7,rows:1,surfaceCutout:true,curtainEdges:"tile"});
    const sample=make(g,512,[154,120,95],[119,85,76],[188,152,110],g.detail);
    const read=(u,v)=>{
      const s=sample(u,v,0,0,.5);
      return [...s.rgb,s.h,s.microHeight,s.rough,s.alpha,s.thickness];
    };
    for(let i=0;i<93;i++){
      const t=(i+.41)/93;
      for(const [a,b] of [[read(0,t),read(1,t)],[read(t,0),read(t,1)]])
        assert.ok(a.every((n,j)=>Math.abs(n-b[j])<1e-6),surfacePattern+" "+t);
    }
    if(surfacePattern==="drawnCurtains") assert.equal(sample(.5,.6,0,0,.5).alpha,0);
    if(surfacePattern==="laceCurtain"){
      const alpha=Array.from({length:160},(_,i)=>sample((i+.5)/160,.5,0,0,.5).alpha);
      assert.ok(Math.min(...alpha)>.01 && Math.max(...alpha)>.6);
    }
  }
});

test("curtain finishes preserve folds and worker bands reproduce full renders",()=>{
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const g=validateGenerator({type:"fabric",surfacePattern:"drawnCurtains",cols:6,rows:1,
    curtainEdges:"hemmed",surfaceCutout:true});
  g.detail[25]=4;
  const a=makeSurfaceBuffers(128),b=makeSurfaceBuffers(128);
  const rgba=makeProcedural(g,128,a);
  assert.deepEqual(Buffer.from(rgba),Buffer.concat([Buffer.from(render(g,128,null,0,61)),Buffer.from(render(g,128,null,61,128))]));
  g.detail[24]=3;
  makeProcedural(g,128,b);
  assert.deepEqual(a.height,b.height);
  assert.ok(a.roughness.some((n,i)=>n>b.roughness[i]+.25));
  assert.ok(a.microHeight.some(n=>n>0));
  const meters=(Math.max(...a.height)-Math.min(...a.height))*a.heightCalibration.range;
  assert.ok(meters>.035 && meters<.11, String(meters));
});
