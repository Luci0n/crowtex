// Evaluated in a fresh browser context by audit-catalog.mjs --smoke.
async function checkBrowser(reference) {
  function check(ok, message) {
    if (!ok) throw Error(message);
  }
  async function until(predicate, label) {
    for (let i = 0; i < 200; i++) {
      if (predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw Error("Timeout: " + label);
  }
  const hash = (data) => data.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261);
  await until(() => $("welcome")?.open, "welcome");
  $("welcome").querySelector('[value="tutorial"]').click();
  check($("tutorial"), "tutorial failed to start");
  $("export").click();
  check(!$("exportDialog").open, "dimmed export button accepted a click");
  $("tutorialSkip").click();
  $("tutorialBack").click();
  $("tutorialExit").click();
  check(!$("tutorial"), "tutorial did not release the editor");

  const types = Object.keys(materials);
  for (const type of types) {
    const g = validateGenerator({ ...materials[type], type, seed: 8241, layers: [] });
    const { rgba, surface: s } = await generateInWorker(g, 64);
    check(rgba.length === 64 * 64 * 4, type + " RGBA size");
    check(s.height.every(Number.isFinite), type + " invalid height");
    if (type === "road") {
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
      const actual = [rgba, maps.height, maps.normal, maps.roughness].map(hash);
      check(actual.join() === reference.road.join(), "road reference changed: " + actual);
    }
  }
  check(needsLightBacking(new Uint8ClampedArray([15, 16, 18, 255, 255, 255, 255, 0])), "dark ink on clear pixels");
  check(!needsLightBacking(new Uint8ClampedArray([220, 212, 201, 255, 0, 0, 0, 0])), "light ink on clear pixels");
  const roads = new Set(), masks = new Set(), numbers = new Set();
  const coverage = data => {
    let area = 0;
    for (let i=0; i<data.length; i+=4) area += data[i]+data[i+1];
    return area / (data.length / 4 * 255);
  };
  for (const card of builtinMaterials.road) {
    const recipe = builtinGenerator("road",card);
    const layout = roadLayouts[recipe.roadLayout];
    roads.add(recipe.roadLayout);
    const {rgba,surface} = await generateInWorker({...recipe, roadCutout:true},128);
    check(surface.height.every(Number.isFinite) && surface.roughness.every(Number.isFinite), card.name+" maps");
    check(rgba.some((value,i) => i%4===3 && value>100) && rgba.some((value,i)=>i%4===3 && !value), card.name+" alpha");
    const mask = roadPaintMask(recipe,128);
    masks.add(hash(mask));
    const rotated = roadPaintMask({...recipe,roadRotation:90,roadX:25,roadY:-25},128);
    for (let y=0;y<128;y++) for (let x=0;x<128;x++) {
      const i=4*(y*128+x), j=4*(((x+96)%128)*128+(159-y)%128);
      check(mask[i]===rotated[j] && mask[i+1]===rotated[j+1],card.name+" rotation and wrap");
    }
    const variants = layout.full ? [0,1,2] : layout.repeat ? [0,1] : [0];
    for (const span of variants) {
      const g = {...recipe, roadRepeat:span>0, roadFullSpan:span===2};
      const a=coverage(roadPaintMask(g,96)), b=coverage(roadPaintMask(g,256));
      check(a>0 && a<0.95 && Math.abs(a-b)<0.012,card.name+" resolution drift "+a+" / "+b);
      for (const amount of [10,100]) {
        const dense = roadPaintMask({...g, roadSize:amount, roadWidth:10,roadCount:12,roadLanes:6},128);
        check(coverage(dense)>0 && coverage(dense)<0.98, card.name+" dense markings");
      }
    }
  }
  // Check both paint channels on every open end after quarter turns.
  // A closed end must contain no paint.
  const sidePixel = (side,i) => 4 * [i,128*i+127,127*128+i,128*i][side];
  const ports = {multiLane:[0,2],curve:[1,2],corner:[1,2],junction:[0,1,2,3],tJunction:[0,1,3]};
  for(const roadLanes of [2,3,4,5,6]) for(const roadDivider of [0,1,2,3,4]){
    const profile={...materials.road,...roadLayoutDefaults("twoLane"),roadLanes,roadDivider};
    const straight=roadPaintMask({...profile,roadLayout:roadLanes===2?"twoLane":"multiLane"},128);
    for(const [roadLayout,arms] of Object.entries(ports)) for(let rot=0;rot<4;rot++){
      const tile=roadPaintMask({...profile,roadLayout,roadRotation:rot*90},128);
      for(let side=0;side<4;side++){
        const connected=arms.includes((side+4-rot)%4);
        let error=0;
        for(let i=0;i<128;i++) for(let channel=0;channel<=1;channel++) {
          const actual=tile[sidePixel(side,i)+channel];
          const expected=connected ? straight[4*i+channel] : 0;
          error+=Math.abs(actual-expected);
        }
        check(error === 0, "Road seam "+[roadLayout,roadLanes,roadDivider,rot,side,error]);
      }
    }
  }
  for(const roadSpeed of roadControlDefs.speed.options)
    numbers.add(hash(roadPaintMask({...materials.road,roadLayout:"speedText",roadSpeed},128)));
  check(numbers.size===roadControlDefs.speed.options.length,"duplicate number markings");
  check(roads.size===Object.keys(roadLayouts).length && masks.size===roads.size,"missing or duplicate road layouts");
  const panels = builtinMaterials.glass.filter(card => card.settings.surfacePattern === "stained");
  const panelImages = new Set();
  for (const card of panels) {
    const g = builtinGenerator("glass", card);
    const { rgba, surface } = await generateInWorker(g, 128);
    panelImages.add(hash(rgba));
    check(surface.height.every(Number.isFinite) && surface.roughness.every(Number.isFinite), card.name + " invalid glass maps");
    check(surface.emission.some(Boolean) === ["on", "top", "center"].includes(g.windowLight), card.name + " backlight");
  }
  check(panelImages.size === panels.length && panels.length >= 12, "missing or duplicate stained glass panels");
  const entrances = builtinMaterials.door.filter(card => card.settings.doorGlass === "stained");
  check(entrances.length >= 6, "stained door presets");
  for (const card of entrances) {
    const g = builtinGenerator("door", card);
    const { surface } = await generateInWorker(g, 128);
    check(surface.height.every(Number.isFinite) && surface.roughness.every(Number.isFinite), card.name + " door maps");
    check(surface.emission.some(Boolean) === ["on", "top", "center"].includes(g.windowLight), card.name + " door light");
  }
  const testedPaint = new Set(), testedBlood = new Set();
  for (const card of builtinMaterials.decal) {
    const g = builtinGenerator("decal", card);
    const { rgba, surface } = await generateInWorker(g, 128);
    const pixels = rgba.filter((a, i) => i % 4 === 3);
    check(pixels.some(a => a > 0) && pixels.includes(0), card.name + " missing decal cutout");
    check(surface.height.every(Number.isFinite) && surface.roughness.every(Number.isFinite), card.name + " invalid maps");
    check(surface.height.some(h => h !== surface.height[0]), card.name + " missing relief");
    const pattern = g.surfacePattern;
    check(pattern === card.settings.surfacePattern && decalGroups[decalGroupKey(pattern)].patterns.includes(pattern),
      card.name + " missing decal layout");
    if (decalGroupKey(pattern) === "blood") {
      testedBlood.add(pattern);
      const age = async drying => {
        const detail = [...g.detail];
        detail[16] = drying;
        return generateInWorker({ ...g, detail }, 128);
      };
      const fresh = await age(0), dried = await age(100);
      const within = fresh.surface.roughness.findIndex((r, k) =>
        fresh.rgba[4*k+3] > 35 && dried.surface.roughness[k] > r + 0.25 &&
        fresh.surface.height[k] > dried.surface.height[k]);
      check(within >= 0, pattern + " dry blood should lose gloss and relief");
      const again = await generateInWorker(g, 128);
      const larger = await generateInWorker(g, 512);
      const area = data => data.reduce((sum, v, i) => sum + (i % 4 === 3 ? v : 0), 0) / (data.length * 255 / 4);
      check(hash(rgba) === hash(again.rgba), pattern + " did not reproduce the seed");
      check(Math.abs(area(larger.rgba) - area(rgba)) < 0.01, pattern + " coverage changed with size " + area(larger.rgba) + " vs " + area(rgba));
      check(hash(rgba) !== hash((await generateInWorker({ ...g, seed: 912 }, 128)).rgba), pattern + " ignored seed");
    }
    if (card.name === "Graffiti tag") {
      const ink = generatedPreviewMaps(surface, rgba, 128);
      const original = [hash(rgba), hash(ink.aux), hash(ink.normal)];
      const {signal} = new AbortController();
      const brick = await loadDecalWall("brick", signal);
      const concrete = await loadDecalWall("concrete", signal);
      const composite = await overlayDecal(ink, brick, () => signal.aborted);
      check(composite.wallPreview && composite.aux.every((v, i) => i % 4 !== 3 || v === 255), "wall cutout");
      check(hash(composite.albedo) !== hash((await overlayDecal(ink, concrete, () => signal.aborted)).albedo), "wall selection ignored");
      check(original.join() === [hash(rgba), hash(ink.aux), hash(ink.normal)].join(), "wall changed decal maps");
    }
    if (pattern === "graffitiHollow") {
      const alternate = await generateInWorker({ ...g, base: "#ffcc33" }, 128);
      check(hash(rgba) === hash(alternate.rgba), "unused base color leaked into hollow ink");
    }
    if (pattern.startsWith("graffiti") && !testedPaint.has(pattern)) {
      testedPaint.add(pattern);
      const recipe = { ...g, decalText: "ROOT", decalSubtext: "07" };
      const first = await generateInWorker(recipe, 128);
      const changed = await generateInWorker({ ...recipe, seed: 53 }, 128);
      const repeat = await generateInWorker(recipe, 128);
      check(hash(first.rgba) === hash(repeat.rgba), pattern + " seed not reproducible");
      const silhouette = image => image.rgba.filter((_, i) => i % 4 === 3).map(a => a > 100 ? 1 : 0);
      check(hash(silhouette(first)) !== hash(silhouette(changed)), pattern + " seed did not affect paint");
      for (const decalText of ["ABCDEF", "GHIJKL", "MNOPQR", "STUVWX", "yz 09"]) {
        const custom = await generateInWorker({ ...g, decalText }, 128);
        check(custom.rgba.some((v, i) => i % 4 === 3 && v > 128), "empty lettering " + decalText);
        check(hash(custom.rgba) !== hash(rgba), "ignored custom text " + decalText);
      }
    }
    if (["cracks", "scratches", "fissure"].includes(g.surfacePattern)) {
      const recolored = await generateInWorker({ ...g, base: "#808080", alt: "#808080", joint: "#808080" }, 128);
      check(surface.height.every((h, i) => h === recolored.surface.height[i]), card.name + " color changed relief");
    }
  }
  selectView("three");
  if (!previewMotion.matches) {
    $("skyboxPreset").value = "daylight";
    $("showSkybox").checked = true;
    await until(() => !meshUpdateQueued && !queued && !startupCover, "3D ready");
    clearPreviewFades();
    drawMesh();
    const canvas = $("meshCanvas").hidden ? $("meshSoftCanvas") : $("meshCanvas");
    const sky = $("meshSkybox");
    check(!sky.hidden, "daylight sky missing");
    // The sky may be backed by either WebGL or a 2D context.
    const probe = document.createElement("canvas").getContext("2d");
    probe.drawImage(sky, 0, 0);
    const expected = probe.getImageData(0, 0, 1, 1).data;
    check(expected[3] === 255, "empty sky buffer");
    for (let i = 0; i < 2; i++) {
      const snapshot = capturePreviewTransition(canvas, true);
      check(snapshot, "missing 3D transition");
      const pixel = snapshot.overlay.getContext("2d").getImageData(0, 0, 1, 1).data;
      check(expected.every((v, k) => Math.abs(v - pixel[k]) <= 3), "skybox flash " + expected + " vs " + pixel);
      finishPreviewTransition(canvas, snapshot);
    }
    clearPreviewFades();
    $("skyboxPreset").value = "studio";
    drawMesh();
  }
  $("export").click();
  check(imageExportKind === "texture", "3D view changed the default export");
  await until(() => renderPreviewFile, "texture preview");
  check($("renderExportImage").naturalWidth === renderPreviewFile.width, "preview width");
  $("imageExportRatio").value = "16:9";
  $("imageExportRatio").dispatchEvent(new Event("input", { bubbles: true }));
  await until(() => renderPreviewFile, "padded preview");
  check(renderPreviewFile.width * 9 === renderPreviewFile.height * 16, "export padding");
  $("exportClose").click();
  check(decalGroups.blood.patterns.every(p => testedBlood.has(p)), "missing blood layout test");
  return { roadLayouts:roads.size, speedNumbers:numbers.size, stainedPanels: panels.length, bloodLayouts: testedBlood.size, workerSurfaces: types.length, decalPresets: builtinMaterials.decal.length, tutorial: true, texturePreview: true };
}
