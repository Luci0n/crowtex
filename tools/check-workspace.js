// Execute inside an isolated browser context via audit-catalog.mjs --workspace.
async function checkWorkspace() {
  function check(ok, label) {
    if (!ok) throw Error(label);
  }
  const results = {};
  const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const preset = builtinMaterials.door.find((c) => c.name === "French garden doors");
  applyBuiltinPreset("door", preset);
  e.resolution.value = 128;
  render(true);
  $("pinWalls").click();
  $("pinFloor").click();
  $("layerAdd").click();
  const choices=[...$("layerGrid").querySelectorAll("[data-layer-type]")].map(b=>b.dataset.layerType);
  check(choices.length===Object.keys(layerDefaults).length && Object.keys(layerDefaults).every(t=>choices.includes(t)), "Layer gallery coverage");
  $("layerSearch").value="melting";
  $("layerSearch").dispatchEvent(new Event("input"));
  const snowCard=$("layerGrid").querySelector('[data-layer-type="snow"]');
  const preview=snowCard.querySelector("canvas");
  for (let i=0;i<150 && !preview.dataset.rendered;i++) await tick(100);
  const pixels=preview.getContext("2d").getImageData(0,0,preview.width,preview.height).data;
  check(preview.dataset.rendered==="lit" && pixels.some((v,i)=>i%4===3 && v>0), "Visible layer preview");
  snowCard.click();
  check(gen.layers[0].pattern==="thaw" && !$("layerDialog").open, "Layer pattern search");
  gen.layers[0].maskMode = "height";
  gen.layers[0].maskSeed = 557;
  customColors = ["#123456", "#789abc"];
  meshState.yaw = 0.882;
  panOffset = [0.11, 0, 0.05];
  $("studioReflections").value = 95;
  e.brightness.value = 128;
  const p = await projectBlob(),
    snapshot = captureSession();
  let rejected = false;
  try {
    await readProject(p.slice(0, -7));
  } catch {
    rejected = true;
  }
  check(rejected, "Truncated project accepted");
  const blob = await new Promise((resolve) => source.toBlob(resolve, "image/jpeg"));
  loadFile(new File([blob], "photo.jpg", { type: "image/jpeg" }));
  for (let i = 0; i < 50 && genActive; i++) await tick(50);
  check(!genActive, "Image import");
  const img = await projectBlob(),
    b = await readProject(img);
  const orig = new Uint8Array(await blob.arrayBuffer()),
    saved = new Uint8Array(await b.assets.original.arrayBuffer());
  check(orig.length === saved.length && orig.every((v, i) => saved[i] === v), "Original bytes");
  await openProject(p);
  check(gen.layers[0].maskSeed === 557 && gen.layers[0].maskMode === "height", "Layer mask");
  check(scenePins.wall.w === 128 && scenePins.floor.h === 128, "Scene pins");
  check(customColors[1] === "#789abc" && meshState.yaw === 0.882 && panOffset[0] === 0.11, "Palette or camera");
  check($("studioReflections").value === "95" && e.brightness.value === "128", "Light or processing");
  check(gen.seed === snapshot.state.generator.seed, "Seed");
  await openProject(img);
  check(!genActive, "Image project");
  results.projectBytes = [p.size, img.size];
  $("findAction").click();
  query.value = "French garden";
  searchCommands();
  check(hits.firstChild.textContent.includes("French garden doors"), "Preset search");
  hits.querySelector("button").click();
  $("basicMode").click();
  setGenPage("pattern");
  selectView("compare");
  $("splitToggle").click();
  check(previews.classList.contains("split"), "Comparison");
  $("expertMode").click();
  applyBuiltinPreset("ceiling", builtinMaterials.ceiling.find(c=>c.name==="Oak with recessed spots"));
  selectDesignPart("Placement");
  $("bayClear").click();
  $("bayGrid").children[0].click();
  $("bayGrid").children[1].click();
  $("bayGrid").children[1].click();
  check(gen.ceilingPlan.startsWith("12"), "Manual light and vent");
  const ceilingProject=await projectBlob();
  $("bayAuto").click();
  check(!gen.ceilingPlan, "Reset placement");
  await openProject(ceilingProject);
  check(gen.ceilingPlan.startsWith("12") && gen.ceilingLight==="downlight" && gen.ceilingVent==="grille", "Fixture project");
  const controls = await (async function () {
    const bad = [],
      missing = [];
    let tested = 0,
      checks = 0;
    for (const { type, card } of builtinPresetCatalog) {
      try {
        gen = builtinGenerator(type, card);
        updateGenControls();
        const normal = structuredClone(gen);
        for (const part of [...$("designParts").children].map((b) => b.dataset.part)) {
          selectDesignPart(part);
          varyDesignPart(false, validateGenerator({ type }));
          checks++;
          if (gen.detail.some((v) => !Number.isFinite(v))) throw Error("Bad detail");
          const validated = validateGenerator(gen);
          for (const k of Object.keys(gen))
            if (typeof gen[k] === "string" && validated[k] !== undefined && validated[k] !== gen[k]) {
              missing.push([card.name, part, k, gen[k], validated[k]]);
              break;
            }
          gen = structuredClone(normal);
        }
        tested++;
      } catch (e) {
        bad.push([card.name, e.message]);
      }
    }
    return [tested, checks, bad.length, missing.length, bad.slice(0, 4), missing.slice(0, 6)];
  })();
  check(controls[2] === 0 && controls[3] === 0, JSON.stringify(controls));
  results.controls = controls;
  // Run recipes in the actual worker, including conditional layers and Canvas passes.
  results.renderedPresets = 0;
  for (const { type, card } of builtinPresetCatalog) {
    try {
      const { rgba, surface } = await generateInWorker(builtinGenerator(type, card), 64);
      check(rgba.length === 64 * 64 * 4, "RGBA dimensions");
      for (const [key, field] of Object.entries(surface)) {
        if (ArrayBuffer.isView(field)) check(field.every(Number.isFinite), "Nonfinite " + key);
      }
      results.renderedPresets++;
    } catch (error) {
      throw Error(type + " / " + card.name + ": " + error.message);
    }
  }
  for (const type of Object.keys(materials)) {
    const g = surfaceThumbnailRecipe(type);
    g.layers = [{ ...layerDefaults.dust, type: "dust", enabled: true, id: 1, maskMode: "height" }];
    await generateInWorker(g, 64);
  }
  const g = surfaceThumbnailRecipe("window"),
    raw = await rawPreview(g, 256, () => false);
  check(raw === (await rawPreview(g, 256, () => false)), "Preview cache");
  // Compare worker reuse with uncached generation, including Canvas-only
  // surfaces and transferred channels that must survive an opacity edit.
  results.layeredSurfaces = 0;
  for (const type of Object.keys(materials)) {
    const recipe = validateGenerator({ ...materials[type], type, seed: 8241, layers: [] });
    recipe.layers = ["dust", "scratches"].map((kind, i) => ({
      ...layerDefaults[kind], id: i + 1, enabled: true, type: kind,
      pattern: i ? "scattered" : "classic", coverage: 60, softness: 45,
    }));
    await generateInWorker(recipe, 256, () => false);
    recipe.layers[1].opacity = 28;
    const edited = await generateInWorker(recipe, 256, () => false);
    const reference = await generateInWorker(recipe, 256);
    for (const [key, value] of Object.entries({ rgba: reference.rgba, ...reference.surface })) {
      const actual = key === "rgba" ? edited.rgba : edited.surface[key];
      check(ArrayBuffer.isView(value)
        ? actual?.length === value.length && value.every((v, i) => v === actual[i])
        : JSON.stringify(actual) === JSON.stringify(value), type + " incremental " + key);
    }
    results.layeredSurfaces++;
  }
  results.probe = await (async function () {
    const gl = exportCanvas(512, 512).getContext("webgl2");
    if (!gl) return "no WebGL2";
    const program = gl.createProgram();
    for (const [type, src] of [
      [
        gl.VERTEX_SHADER,
        "void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}",
      ],
      [
        gl.FRAGMENT_SHADER,
        "precision highp float;out vec4 color;void main(){float u=gl_FragCoord.x/512.;float t=smoothstep(.35,.65,.5-.5*cos(37.6991118431*u));color=vec4(t,t,t,1.);}",
      ],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, "#version 300 es" + String.fromCharCode(10) + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return gl.getShaderInfoLog(s);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    let a = new Uint8Array(512 * 512 * 4),
      b = new Uint8ClampedArray(a.length);
    function gpu() {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, a);
    }
    function cpu() {
      for (let i = 0; i < 512 * 512; i++) {
        const t = smoothstep(0.35, 0.65, 0.5 - 0.5 * Math.cos((12 * Math.PI * ((i % 512) + 0.5)) / 512));
        b[i * 4] = b[i * 4 + 1] = b[i * 4 + 2] = 255 * t;
        b[i * 4 + 3] = 255;
      }
    }
    function time(f) {
      f();
      let start = performance.now();
      for (let i = 0; i < 15; i++) f();
      return (performance.now() - start) / 15;
    }
    function lookup() {
      const lut = new Uint8ClampedArray(512);
      for (let i = 0; i < 512; i++)
        lut[i] = 255 * smoothstep(0.35, 0.65, 0.5 - 0.5 * Math.cos((12 * Math.PI * (i + 0.5)) / 512));
      for (let i = 0; i < 512 * 512; i++) {
        b[i * 4] = b[i * 4 + 1] = b[i * 4 + 2] = lut[i % 512];
        b[i * 4 + 3] = 255;
      }
    }
    const result = [
      time(gpu),
      time(cpu),
      time(lookup),
      a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i])), 0),
    ];
    return result;
  })();
  return results;
}
