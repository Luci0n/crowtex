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
  selectView("three");
  $("export").click();
  check(imageExportKind === "texture", "3D view changed the default export");
  await until(() => renderPreviewFile, "texture preview");
  check($("renderExportImage").naturalWidth === renderPreviewFile.width, "preview width");
  $("imageExportRatio").value = "16:9";
  $("imageExportRatio").dispatchEvent(new Event("input", { bubbles: true }));
  await until(() => renderPreviewFile, "padded preview");
  check(renderPreviewFile.width * 9 === renderPreviewFile.height * 16, "export padding");
  $("exportClose").click();
  return { workerSurfaces: types.length, tutorial: true, texturePreview: true };
}
