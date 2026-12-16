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
  test(type + " matches pre-refactor color, height, normal and roughness", () => {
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
