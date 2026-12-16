"use strict";

// Detail indices stay stable because saved presets store their values as arrays.
const detailLayouts = {
  metal: { 1: ["classic", "stagger"] },
  plaster: { 0: ["stucco"], 2: ["peeling", "exposed", "cracked"] },
  bark: {
    0: ["classic", "pine", "stripped"],
    1: ["classic", "pine", "stripped"],
    2: ["classic"],
    3: ["classic", "pine"],
  },
  rock: { 3: ["slate", "sandstone", "limestone"] },
  mechanical: { 0: ["classic", "heatsink"], 1: ["pipes"], 2: ["machinery"] },
  sand: { 0: ["classic", "dunes", "wet"], 3: ["classic", "wet"] },
  snow: { 0: ["drifts"], 3: ["classic", "drifts"] },
  lava: { 0: ["classic", "flow", "cooled"], 1: ["classic", "flow", "cooled"] },
  glass: {
    1: ["cracked", "broken", "tempered"],
    2: ["cracked", "broken", "tempered", "stained", "wire", "fluted", "hammered", "block"],
    8: ["cracked", "broken"],
    9: ["cracked", "broken"],
    10: ["broken"],
    14: ["broken"],
  },
  leather: {
    0: ["classic", "stitched", "reptile"],
    1: ["classic", "stitched", "reptile"],
    2: ["classic", "stitched", "reptile"],
    3: ["stitched"],
  },
  rubber: { 0: ["classic", "tire", "mat"], 1: ["classic", "tire"] },
  plastic: { 0: ["classic"], 2: ["scratch"] },
  fence: { 0: ["classic", "mesh", "expanded", "grate"] },
  organic: { 0: ["scales", "chitin"], 1: ["scales", "chitin", "bone"] },
  ceiling: { 0: ["classic", "suspended", "fluorescent"], 1: ["classic", "fluorescent"], 3: ["fluorescent"] },
};

// Each part combines its style selectors with the matching detail sliders.
// Keep the same inputs, IDs and generator state when changing parts.
const repeats = ["gencols", "genrows", "gengap"],
  wear = ["genwear", "gengrain"];
const designGroups = {
  brick: { Bond: [...repeats, 0], Clay: [2, 3], Wear: [1, ...wear] },
  wood: { Boards: [...repeats, 4, 5, 6], Grain: [0, 1, 3, 7], Joinery: [8, 9, 10], Wear: [2, 11, ...wear] },
  panel: { Panels: [...repeats, 0, 1, 3], Wear: [2, ...wear] },
  metal: { Plates: [...repeats, 1], Finish: [0, 2, 3, ...wear] },
  concrete: { Forms: [...repeats, 0, 1], Wear: [2, 3, ...wear] },
  asphalt: { Aggregate: [0, 1], Wear: [2, 3, ...wear] },
  cobble: { Stones: [...repeats, 0, 1, 2], Wear: [3, ...wear] },
  tile: { Tiles: [...repeats, 0, 1], Wear: [2, 3, ...wear] },
  stone: { Blocks: [...repeats, 0, 2], Finish: [1, 3, ...wear] },
  dirt: { Ground: [0, 1, 2], Finish: [3, ...wear] },
  grass: { Growth: ["grassStyle", 0, 1, 2, 3], Blades: [4, 5, 6, 8], Light: [7, 9], Wear: wear },
  leaves: { Leaves: [0, 1, 4], Finish: [2, 3, 5, ...wear] },
  foliage: {
    Growth: [0, 1, 2, 6, 7],
    Shape: [3, 4, 11, 12, 13, 14, 18, 19],
    Flowers: [15, 16, 17],
    Surface: [5, 8, 9, 10, ...wear],
  },
  roof: { Courses: [...repeats, 0, 6], Tiles: [4, 5], Wear: [1, 2, 3, ...wear] },
  checker: { Tiles: [...repeats, 0, 1], Wear: [2, 3, ...wear] },
  flat: { Clouds: [0, 1, 2, 3], Finish: wear },
  plaster: { Plaster: [...repeats, 0, 1], Wear: [2, 3, ...wear] },
  fabric: {
    Weave: [0, 1, 2, 3, 5],
    Motif: ["rugFieldLayout", "rugFieldMotif", "rugMedallionShape", 4, 12, 15],
    Tiling: [
      ...repeats,
      "fabricMotifWidth",
      "fabricMotifHeight",
      "fabricPatternRotation",
      "fabricOffsetX",
      "fabricOffsetY",
    ],
    Drape: ["curtainEdges", 6, 7, 8, 9, 10],
    Border: ["rugBorderMotif", 11, 13, 21, 14],
    Folds: [16, 17, 18, 19, 20],
    Wear: wear,
  },
  fence: { Mesh: [...repeats, 0, 1, 2], Finish: [3, ...wear] },
  bark: { Bark: [...repeats, 0, 1, 2], Wear: [3, ...wear] },
  rock: { Formation: [0, 1, 3], Finish: [2, ...wear] },
  mechanical: { Parts: [...repeats, 0, 1, 2], Wear: [3, ...wear] },
  sand: { Ripples: [0, 1], Surface: [2, 3, ...wear] },
  snow: { Drifts: [0, 1], Surface: [2, 3, ...wear] },
  ice: { Cracks: [0, 1], Surface: [2, 3, ...wear] },
  moss: { Growth: [0, 1], Surface: [2, 3, ...wear] },
  lava: { Crust: [0, 1, 2], Finish: [3, ...wear] },
  water: { Waves: [0, 1, 2], Surface: [3, ...wear] },
  glass: {
    Pane: ["glassPaneAspect", 0, 2, 4],
    Stain: ["stainPattern","stainPalette","stainColor0",15,16,17,18,19,29],
    Motif: ["roseMotif","roseFlower",24,25,26,27,28],
    Light: ["windowLight",20,21,22,23],
    Reflection: ["glassReflection", 3, 5, 6, 7],
    Impact: ["glassCrackReach", 1, 8, 9, 10, 14],
    Grime: [11, 12, 13, ...wear],
  },
  leather: { Leather: [...repeats, 0, 1, 3], Wear: [2, ...wear] },
  rubber: { Tread: [...repeats, 0, 1], Finish: [2, 3, ...wear] },
  plastic: { Mold: [...repeats, 0, 1], Finish: [2, 3, ...wear] },
  paper: { Paper: [...repeats, 0, 1], Wear: [2, 3, ...wear] },
  marble: { Veins: [0, 1, 2], Finish: [3, ...wear] },
  organic: { Shape: [0, 1], Surface: [2, 3, ...wear] },
  crystal: { Facets: [0, 1], Finish: [2, 3, ...wear] },
  ceiling: { Grid: [...repeats, 0, 1, 3], Surface: [2, ...wear] },
  decal: {
    Size: [0, 5, 13],
    Position: [6, 11, 12],
    Shape: [1, 4, 7, 8, 14, 17],
    Finish: [2, 3, 9, 10, 15, 16, ...wear],
  },
  road: { Shape: [], Position: [], Paint: [2], Asphalt: [0, 1, 3] },

  door: {
    Size: ["openingPlacement", 4, 5, "gencols", "genrows"],
    Frame: ["doorHead", "doorFrameMaterial", "doorOuterMaterial", "doorFrameProfile", 0, 1, 6, 7, 14],
    Leaf: ["doorMaterial", "garageProfile", "doorKick", 2, 3, 13, 15],
    Hardware: ["doorHardware", "doorKeyhole", "doorStraps", "doorHingeStyle", "doorHinge", 8, 9, 17],
    Glass: ["doorGlass", "doorPane", "doorGlazingShape", 18, 21, 22, 10, 11, 12],
    Stain: ["stainPattern", "stainPalette", "stainColor0", 23, 24, 25, 26, 27, 37],
    Motif: ["roseMotif", "roseFlower", 32, 33, 34, 35, 36],
    Light: ["windowLight", 28, 29, 30, 31],
    Finish: ["doorDetailStyle", "doorFinish", "genwear", "gengrain", 16, 19, 20],
  },
  window: {
    Size: ["openingPlacement", 4, 5, "gencols", "genrows"],
    Frame: ["windowHead", "windowFrame", "windowOuterMaterial", 0, 1, 6],
    Trim: [10, 11, 12],
    Panes: [8, 9, 7],
    Glass: ["windowGlass", 13, 2, 29],
    Stain: ["stainPalette", "stainColor0", "stainPattern", 16, 17, 18, 19, 30],
    Motif: ["roseMotif", "roseFlower", 24, 25, 26, 27, 28],
    Light: ["windowLight", 20, 21, 22, 23],
    Finish: [3, 14, 15],
  },
  facade: {
    Grid: ["gencols", "genrows", "apartmentBayLayout", "balconyRecess", 5],
    Frame: [0, 7, 11, 12],
    Glass: [13, 1, 2, 29, 4, 9],
    Interior: [6, 20, 8, 10],
    "AC units": [
      "facadeACType",
      "facadeACMount",
      "facadeACPosition",
      "facadeACCoverage",
      "facadeACProjection",
      "facadeACSize",
    ],
    Finish: [3, 14, 15],
  },
};
const partIcons = {
  Size: "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5M5 5l14 14",
  Frame: "M4 21V3h16v18M8 21V7h8v14",
  Trim: "M3 19h18v3H3zM6 16V3h12v13M9 16V6h6v10",
  Leaf: "M5 21V3h14v18zM9 7h6v6H9zm5 10h1",
  Hardware: "M16 13a4 4 0 1 0 0-8 4 4 0 0 0-4 4M4 9h12v3H4zM16 16v3",
  Glass: "M4 3h16v18H4zM8 13l6-6m-3 10 5-5",
  Finish: "M3 4h15v6H3zM18 7h3v6l-10 2v3m-2 0h4v4H9z",
  Grid: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18m6-18v18",
  Interior: "M4 4h16v16H4zM4 8h16M4 12h16M4 16h16",
  "AC units": "M3 5h18v10H3zM6 12h12M8 18v2m4-2v3m4-3v2",
};
const designIcons = {
  boards: "M3 4h18v16H3zM3 10h18M3 15h18M10 4v6m5 0v5m-7 0v5",
  surface: "m3 7 9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4",
  wear: "m4 15 11-11m-6 16L20 9m-5 11 5-5M4 9l5-5",
  leaf: "M20 4C10 3 3 7 5 17c9 5 16-2 15-13ZM3 21l12-12",
  weave: "M3 7h18M3 17h18M7 3v18M17 3v18m-5-12v6M3 12h6m6 0h6",
  target: "M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  wave: "M2 7q5-5 10 0t10 0M2 12q5-5 10 0t10 0M2 17q5-5 10 0t10 0",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  gem: "M3 9l5-5h8l5 5-9 12zM3 9h18M9 9l3 12 3-12-3-5z",
  border: "M3 3h18v18H3zM7 7h10v10H7z",
  grain: "M4 4v16M9 4c-4 6 4 9 0 16M15 4c4 6-4 9 0 16m5-16v16",
  motif: "M12 3l9 9-9 9-9-9zM12 9l3 3-3 3-3-3z",
};
for (const [icon, names] of Object.entries({
  surface: "Surface Clay Stones Blocks Asphalt Aggregate Ground Crust Formation Paper Leather Plaster Forms",
  wear: "Wear Grime Cracks",
  leaf: "Growth Blades Leaves",
  weave: "Weave Mesh",
  target: "Impact Position",
  wave: "Folds Drape Waves Ripples Drifts",
  sun: "Light Reflection",
  gem: "Facets",
  border: "Border Panels Plates Mold",
  boards: "Boards Courses",
  grain: "Grain Bark Veins Tread Marking",
  motif: "Motif Shape Parts Joinery",
}))
  for (const name of names.split(" ")) partIcons[name] = designIcons[icon];
partIcons.Paint = partIcons.Finish;
partIcons.Stain = "M12 2 22 12 12 22 2 12Z M7 7 17 17 M17 7 7 17 M12 2V22 M2 12H22";
partIcons.Light =
  "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0";
partIcons.Pane = partIcons.Glass;
partIcons.Blades = "M3 21Q5 13 3 7q6 4 7 14M10 21Q8 10 14 3q-1 9 0 18m0 0q1-10 8-12-4 6-4 12";
partIcons.Aggregate = "M4 5h4v4H4zM14 4h5v5h-5zM8 14h5v6H8zM18 14h2v3h-2z";
partIcons.Tiling = partIcons.Grid;
const selectedPart = new Map();
let designKind = null;
function selectDesignPart(name, animate = false) {
  const previous = selectedPart.get(designKind),
    parts = [...$("designParts").children].map((b) => b.dataset.part);
  const direction = Math.sign(parts.indexOf(name) - parts.indexOf(previous));
  selectedPart.set(designKind, name);
  window.refreshWorkspaceMode?.();
  for (const button of $("designParts").children)
    button.setAttribute("aria-pressed", String(button.dataset.part === name));
  for (const row of document.querySelectorAll("[data-design-part]")) {
    const active = row.dataset.designPart === name;
    row.classList.toggle("design-away", !active && !document.body.classList.contains("simple-design"));
    if (animate && direction && active && !row.hidden) revealUI(row, 0.08, 0, 14 * direction);
  }
  window.revealPartButton?.(animate);
  const tools = document.querySelector('.gen-section-tools[aria-label="Design settings actions"]');
  for (const button of tools.querySelectorAll("[data-gen-action]")) {
    const action = button.dataset.genAction === "reset" ? "Reset" : "Shuffle";
    button.title =
      action +
      " " +
      (document.body.classList.contains("simple-design") ? "visible" : name.toLowerCase()) +
      " settings";
    button.setAttribute("aria-label", button.title);
  }
}
function refreshDoorPalette() {
  const swatches = $("doorPartSwatches").querySelectorAll("input");
  let count = 0;
  for (const input of swatches) {
    const custom = !!gen[input.id];
    if (custom) count++;
    input.dataset.custom = String(custom);
    input.parentElement.title = custom ? "Custom color" : "Uses shared hardware color";
    input.parentElement.firstChild.textContent = input.dataset.name + (custom ? " •" : "");
    input.value = gen[input.id] || gen.doorMetal;
  }
  $("partCount").textContent = count ? "Parts · " + count + " custom" : "Part colors";
  $("doorLinkColors").disabled = !count;
}
function syncDoorSwatches(door) {
  const parts = {
    Grip: door.hasHandle,
    Mount: door.hasHandle,
    Lock: door.keyhole,
    Hinge: door.hasHinges,
    Plate: door.hasPlate,
    Strap: door.straps,
  };
  const names = {
    Grip: door.hardwareType === "cupPull" ? "Inset" : "Grip",
    Mount: door.hardwareType === "pad" ? "Housing" : "Mount",
    Lock: "Lock",
    Hinge: "Hinges",
    Plate: "Kick plate",
    Strap: "Straps",
  };
  const box = $("doorPartSwatches");
  box.replaceChildren();
  for (const [part, visible] of Object.entries(parts)) {
    if (!visible) continue;
    const key = "door" + part + "Color",
      label = document.createElement("label"),
      input = document.createElement("input");
    label.textContent = names[part];
    input.type = "color";
    input.id = key;
    input.dataset.name = names[part];
    input.addEventListener("input", () => {
      gen[key] = input.value;
      refreshDoorPalette();
      genChange();
    });
    label.append(input);
    box.append(label);
  }
  $("doorPartsToggle").hidden = !box.childElementCount;
  setDisclosure(
    $("doorPartColors"),
    !!box.childElementCount && $("doorPartsToggle").getAttribute("aria-expanded") === "true",
  );
  refreshDoorPalette();
}
function syncDesignParts(kind) {
  const nav = $("designParts"),
    groups = new Map();
  designKind = kind === "fabric" ? fabricLayout(gen.surfacePattern) : kind;
  for (const row of document.querySelectorAll("[data-design-part]")) {
    row.classList.remove("design-away");
    delete row.dataset.designPart;
  }
  function assign(row, name) {
    if (row.hidden || row.closest("fieldset[hidden]")) return;
    row.dataset.designPart = name;
    groups.set(name, (groups.get(name) || 0) + 1);
  }
  for (const [name, controls] of Object.entries(designGroups[kind])) {
    for (const id of controls) {
      const control = $(typeof id === "number" ? "materialDetail" + id : id);
      assign(control.closest(".field"), name);
    }
  }
  if (kind === "road") {
    for (const [id, name] of [
      ["roadShape", "Shape"],
      ["roadPlacement", "Position"],
      ["roadPaint", "Paint"],
    ]) {
      for (const row of $(id).children) assign(row, name);
    }
    for (const key of ["grain", "wear"]) assign($("roadControl-" + key).closest(".field"), "Asphalt");
    if (groups.has("Shape")) $("roadHint").dataset.designPart = "Shape";
  }
  // A short panel needs no navigation. Keep a single scope for Shuffle and Reset.
  if ([...groups.values()].reduce((a, b) => a + b, 0) <= 4) {
    for (const row of document.querySelectorAll("[data-design-part]")) row.dataset.designPart = "Design";
    groups.clear();
    groups.set("Design", 1);
  }
  const names = groups.has("Design")
    ? ["Design"]
    : Object.keys(designGroups[kind]).filter((name) => groups.has(name));
  const signature = names.join("|");
  if (nav.dataset.parts !== signature) {
    nav.dataset.parts = signature;
    nav.hidden = names.length < 2;
    nav.style.setProperty("--design-cols", names.length === 2 || names.length === 4 ? 2 : 3);
    nav.replaceChildren(
      ...names.map((name) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.part = name;
        button.innerHTML =
          '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
          (partIcons[name] || partIcons.Grid) +
          '"/></svg>' +
          name;
        button.onclick = () => selectDesignPart(name, true);
        return button;
      }),
    );
  }
  const last = selectedPart.get(designKind);
  selectDesignPart(groups.has(last) ? last : names[0]);
}
function varyDesignPart(reset, defaults) {
  for (const row of document.querySelectorAll(
    document.body.classList.contains("simple-design")
      ? ".field[data-design-part]:not(.basic-away)"
      : ".field[data-design-part]:not(.design-away)",
  )) {
    const input = row.querySelector("select,input[type=range],input[type=checkbox]");
    if (row.id === "stainColors") {
      if (reset) gen.stainColors = defaults.stainColors.slice();
      else if (gen.stainPalette === "personal") gen.stainColors = gen.stainColors.map((v) => varyColor(v, 40));
      continue;
    }
    if (!input || input.disabled || row.hidden || row.classList.contains("basic-away")) continue;
    const road = input.id.startsWith("roadControl-") ? roadControlDefs[input.id.slice(12)] : null;
    if (road) {
      gen[road.key] = reset ? roadDefault(road.key) : road.toggle ? !input.checked : +varySectionControl(input);
      continue;
    }
    const detail = input.id.startsWith("materialDetail");
    const key = detail ? Number(input.id.slice("materialDetail".length)) : input.id.replace(/^gen/, "");
    if (key === "roseMotif" && !reset) gen.stainPattern = "rose";
    const target = detail ? gen.detail : gen;
    if (reset && key === "curtainEdges") target[key] = gen.surfacePattern === "drawnCurtains" ? "hemmed" : "tile";
    else if (reset) target[key] = (detail ? defaults.detail : defaults)[key];
    else if (
      input.type === "range" &&
      ["gencols", "genrows", "gengap"].includes(input.id) &&
      ["door", "window"].includes(gen.type)
    ) {
      const limit = gen.type === "window" && facadeProfile(gen.surfacePattern) ? 8 : 3;
      target[key] = shuffledRange(1, limit, 1, +input.value);
    } else target[key] = storedSliderValue(input, varySectionControl(input));
  }
}
function windowHasBars({ P, head, nx, ny }) {
  if (head === "circle") return true;
  if (P === "bay") return ny > 1;
  if (P === "louver") return nx > 1;
  if (["roman", "fanlight"].includes(P) && head !== "flat") return true;
  return (
    nx > 1 ||
    ny > 1 ||
    ![
      "classic",
      "industrial",
      "residential",
      "georgian",
      "picture",
      "segmental",
      "lancet",
      "oculus",
      "gothic",
      "stained",
      "roman",
      "fanlight",
    ].includes(P)
  );
}
// Filter only the displayed options. A layout switch must be reversible.
function layoutOptions(id, selected, blocked) {
  const input = $(id);
  for (const option of input.options) option.disabled = option.hidden = blocked.includes(option.value);
  input.value = blocked.includes(selected) ? "auto" : selected;
}
function materialDetailsUI() {
  $("flowerTypeField").hidden = gen.type !== "foliage" || gen.foliageType !== "wildflower";
  $("flowerType").value = gen.flowerType || "daisy";
  const ds = materialDetails[gen.type].map((row) => row.slice());
  if (gen.type === "foliage") {
    const k = gen.foliageType;
    ds[3][0] = k === "grass" || k === "reeds" ? "Blade width" : "Leaf width";
    ds[11][0] = k === "grass" ? "Base thickness" : "Stem thickness";
    ds[12][0] = k === "grass" || k === "reeds" ? "Fanning" : "Leaf spacing";
    const labels =
      k === "branches"
        ? [
            "Crown density",
            "Height",
            "Crown spread",
            "Limb width",
            "Crookedness",
            "Bark variation",
            "Trunk count",
            "Growth variation",
            "Bark aging",
            "Buds & bark",
            "Bark roughness",
            "Twig thickness",
            "Twig spacing",
            "Crown droop",
            "Branching",
          ]
        : k === "mushrooms"
          ? [
              "Mushroom count",
              "Height",
              "Spread",
              "Cap width",
              "Stem bend",
              "Cap variation",
              "Cluster count",
              "Age variation",
              "Faded caps",
              "Gills & texture",
              "Rim irregularity",
              "Stem thickness",
              "Cap spacing",
              "Cap curvature",
            ]
          : null;
    if (labels) labels.forEach((name, i) => (ds[i][0] = name));
  }
  if (gen.type === "fence") {
    const labels = {
      classic: ["Wire width", "Opening size", "Weave relief"],
      mesh: ["Wire width", "Opening size", "Wire relief"],
      expanded: ["Strand width", "Opening size", "Strand relief"],
      grate: ["Bearing bar width", "Opening size", "Bar relief"],
      perforated: ["Wire width", "Hole size", "Edge bevel"],
    };
    for (const [i, label] of (labels[gen.surfacePattern] || labels.classic).entries()) ds[i][0] = label;
  }
  if (gen.type === "decal") {
    const P = gen.surfacePattern || "classic",
      paint = ["graffiti", "graffitiTag", "graffitiThrow", "graffitiFlare", "graffitiHollow", "stencil"].includes(P),
      blood = [
        "classic",
        "spray",
        "smear",
        "dripping",
        "bloodPool",
        "bloodPerimeter",
        "bloodAbsorb",
        "bloodSpatter",
        "bloodArc",
        "bloodDrops",
        "bloodTrail",
        "bloodWipe",
        "bloodTransfer",
      ].includes(P),
      labels = {
        bootPrint: ["Lug rows", "Sipe width", "Lug depth"],
        tireTrack: ["Tread rows", "Sipes", "Tread width"],
        roller: ["Roller passes", "Paint streaks", "Roller width"],
        poster: ["Line count", "Wave height", "Line weight"],
        cupRing: ["Deposits", "Droplets", "Ring thickness"],
        assetLabel: ["Bar density", "Bar height", "Bar spacing"],
        classic: ["Droplet count", "Droplet elongation", "Droplet size"],
        spray: ["Droplet count", "Droplet stretch", "Droplet size"],
        smear: ["Smear strands", "Drag length", "Strand width"],
        dripping: ["Drip count", "Drip detail", "Drip width"],
        bullet: ["Impact count", "Fracture rays", "Fracture width"],
        impact: ["Impact count", "Fracture rays", "Fracture width"],
        cracks: ["Crack count", "Branch density", "Crack width"],
        fissure: ["Branch count", "Branch density", "Fissure width"],
        oil: ["Satellite drops", "Reflection streaks", "Streak width"],
        oilDrips: ["Drip count", "Runoff detail", "Drip width"],
        grime: ["Granule count", "Texture detail", "Grain width"],
        dust: ["Particle count", "Particle detail", "Grain width"],
        scorch: ["Soot particles", "Scorch detail", "Ray width"],
        blast: ["Soot particles", "Blast rays", "Ray width"],
        leaks: ["Streak count", "Streak detail", "Streak width"],
        rustLeaks: ["Streak count", "Rust detail", "Streak width"],
        scratches: ["Scratch count", "Scratch detail", "Scratch width"],
        paintChips: ["Chip count", "Chip detail", "Chip width"],
        warning: ["Symbol density", "Symbol detail", "Border width"],
        hazard: ["Stripe count", "Black stripe ratio", "Band height"],
        hazardTile: ["Stripe count", "Black stripe ratio", "Band height"],
        arrow: ["Arrow density", "Head length", "Shaft width"],
        sign: ["Bolt density", "Text size", "Border width"],
        metalSign: ["Bolt density", "Text size", "Border width"],
        graffiti: ["Drip count", "Letter size", "Outline width"],
        stencil: ["Letter density", "Letter size", "Stencil cuts"],
      }[P];
    if (labels) {
      ds[1][0] = labels[0];
      ds[7][0] = labels[1];
      ds[8][0] = labels[2];
    }
    const spreadLabel = {bootPrint:"Lug spacing",tireTrack:"Tread columns",roller:"Pass spacing",
      poster:"Sun radius",cupRing:"Ring radius",assetLabel:"Label height"}[P];
    if (spreadLabel) ds[4][0] = spreadLabel;
    if (paint) {
      ds[1][0] = "Runoff count";
      ds[4][0] = "Overspray spread";
      ds[7][0] = "Letter height";
      ds[8][0] = "Outline / stroke";
      ds[14][0] = "Run length";
      ds[15][0] = "Paint buildup";
      ds[16][0] = "Overspray amount";
      ds[17][0] = "Letter irregularity";
    }
    if (blood) {
      ds[1][0] = ["dripping"].includes(P)
        ? "Flow count"
        : ["bloodPool", "bloodAbsorb", "smear", "bloodWipe"].includes(P)
          ? "Stain coverage"
          : "Droplet count";
      ds[7][0] = ["dripping", "smear", "bloodWipe"].includes(P) ? "Flow length" : "Droplet elongation";
      ds[8][0] = "Droplet size";
    }
    if (P === "bloodTransfer") {
      ds[1][0] = "Contact pressure";
      ds[4][0] = "Finger spread";
      ds[7][0] = "Skin creases";
      ds[8][0] = "Finger width";
      ds[15][0] = "Patchy transfer";
      ds[17][0] = "Skin ridge detail";
    }
    if (["hazard", "hazardTile"].includes(P)) ds[4][0] = "Stripe angle";
  }
  if (!Array.isArray(gen.detail) || gen.detail.length !== ds.length)
    gen.detail = detailDefaults(gen.type).map((v, i) => gen.detail?.[i] ?? v);
  const door = gen.type === "door" ? doorConfig(gen) : null,
    win = gen.type === "window" ? windowConfig(gen) : null;
  const pane = door?.stain || (gen.type === "glass" && gen.surfacePattern === "stained" ? glassPanelConfig(gen) : null);
  const panelOffset = door ? 8 : 0;
  const stain = pane || win,
    enabled = !!(pane || win?.stained),
    legacy = pane?.pattern === "auto";
  const patternSelect = $("stainPattern");
  patternSelect.options[0].hidden = patternSelect.options[0].disabled = !!door;
  patternSelect.querySelector("optgroup").label = pane ? "Whole panel" : "Whole window";
  patternSelect.querySelector('[value="auto"]').textContent = pane ? "Original diamonds" : "Follow layout";
  patternSelect.querySelector('[value="plain"]').textContent = pane ? "Square panes" : "Existing panes";
  patternSelect.closest(".field").hidden = !enabled;
  $("stainPalette").closest(".field").hidden = !enabled || legacy;
  $("stainColors").hidden = !enabled || legacy;
  $("roseMotif").closest(".field").hidden = !enabled || (!!pane && !pane.rose);
  $("roseFlower").closest(".field").hidden =
    !enabled || !(pane ? pane.rose && pane.roseMotif === "garden" : win?.hasFlowers);
  $("windowLight").closest(".field").hidden = !pane || legacy;
  if (pane && !door) {
    $("genJointLabel").textContent = "Lead";
    $("genbase").closest("label").hidden = $("genalt").closest("label").hidden =
      !legacy && gen.stainPalette !== "custom";
  }
  $("windowLight").options[0].textContent = pane ? "Unlit" : "Glazing default";
  $("windowLight").options[4].disabled = $("windowLight").options[4].hidden = !!pane;
  if (enabled) {
    patternSelect.value = gen.stainPattern;
    $("stainPalette").value = gen.stainPalette;
    $("roseMotif").value = stain.rose ? stain.roseMotif : "";
    $("roseFlower").value = gen.roseFlower;
    $("windowLight").value = pane && gen.windowLight === "off" ? "auto" : gen.windowLight;
    stain.palette.forEach((color, i) => ($("stainColor" + i).value = rgbHex(color)));
  }
  if (win) {
    layoutOptions("windowHead", gen.windowHead, win.P === "palladian" ? ["circle", "flat"] : []);
    $("windowWall").closest("label").hidden = !win.facade && gen.surfaceCutout;
    $("windowGlass").closest(".field").hidden = !!win.facade || win.glass === "closed";
    $("windowLight").closest(".field").hidden = !!win.facade || win.glass === "boarded" || win.glass === "closed";
  }
  if (door) {
    const { rolling, P, glass } = door;
    layoutOptions(
      "doorHardware",
      gen.doorHardware,
      rolling
        ? [
            "knob",
            "flutedKnob",
            "lever",
            "squareLever",
            "scrollLever",
            "knurledPull",
            "ring",
            "thumb",
            "cupPull",
            "panic",
            "pad",
          ]
        : [],
    );
    for (const id of ["doorHead", "doorKick", "doorHingeStyle"])
      $(id).closest(".field").hidden = rolling || door.screen;
    $("garageProfile").closest(".field").hidden = P !== "garage";
    $("doorStraps").closest(".field").hidden = !door.canStrap;
    $("doorKeyhole").closest(".field").hidden = !door.keyed;
    syncDoorSwatches(door);
    const sideField = $("doorHinge").closest(".field");
    sideField.querySelector("label").textContent = P === "double" ? "Keyhole side" : "Hinge side";
    sideField.hidden = rolling || (P === "double" ? !door.keyhole : !door.hasHinges && !door.hasHandle);
    $("doorGlass").closest(".field").hidden = P === "shutter" || door.screen;
    $("doorGlazingShape").closest(".field").hidden = rolling || glass === "none";
    $("doorPane").closest(".field").hidden = rolling || door.french || glass === "none";
    $("doorFinish").closest(".field").hidden = gen.doorDetailStyle === "stylized";
    $("doorTint").closest("label").hidden = !door.screen && ["none", "boarded", "warm"].includes(glass);
    $("doorTint").parentElement.firstChild.textContent = door.screen ? "Backing" : door.stain ? "Lead" : "Glass";
    $("doorTint").setAttribute("aria-label", door.screen ? "Lattice backing color" : door.stain ? "Lead color" : "Door glass tint");
    $("doorWall").closest("label").hidden = gen.surfaceCutout;
    $("doorHardwarePalette").hidden = !door.hasMetal;
  }
  $("materialDetailControls").replaceChildren(
    ...ds.map(([label, def], i) => {
      const row = document.createElement("div"),
        lab = document.createElement("label"),
        group = document.createElement("div"),
        input = document.createElement("input"),
        out = document.createElement("output");
      row.className = "field";
      const allowedLayouts = detailLayouts[gen.type]?.[i];
      row.hidden = !!allowedLayouts && !allowedLayouts.includes(gen.surfacePattern || "classic");
      if (gen.type === "fabric") {
        const pattern = gen.surfacePattern,
          kind = fabricLayout(pattern),
          lace = ["lace", "laceCurtain"].includes(pattern);
        if (i === 4)
          row.hidden =
            kind === "weave" || (kind === "curtain" && !lace && !["dotVoile", "stripedVoile"].includes(pattern));
        if (i === 5) row.hidden = !lace;
        if (i >= 6 && i <= 10)
          row.hidden =
            kind !== "curtain" ||
            (i === 8 && pattern !== "drawnCurtains") ||
            (i === 9 && (!gen.surfaceCutout || !fabricIsSheer(pattern))) ||
            (i === 10 && gen.curtainEdges === "tile");
        if (i >= 11)
          row.hidden =
            kind !== "rug" ||
            (i === 12 && pattern !== "persianMedallion") ||
            (i === 17 && !gen.detail[16]) ||
            ([19, 20].includes(i) && !gen.detail[18]);
      }
      if (gen.type === "brick" && i === 0 && ["stack", "basket", "flemish"].includes(gen.surfacePattern))
        row.hidden = true;
      if (gen.type === "wood") {
        const p = gen.surfacePattern;
        if ([4, 5].includes(i) && ["basket", "chevron", "herringbone", "endgrain"].includes(p)) row.hidden = true;
        if ([5, 11].includes(i) && (p === "lap" || (gen.rows === 1 && !["basket", "herringbone"].includes(p))))
          row.hidden = true;
        if (p === "endgrain" && [1, 9, 10, 11].includes(i)) row.hidden = true;
      }
      if (gen.type === "flat") {
        if (i === 0 && (gen.surfacePattern === "gradient" || (gen.surfacePattern === "classic" && !gen.detail[1])))
          row.hidden = true;
        if (i === 0 && gen.surfacePattern === "bands") label = "Band count";
        if (i === 0 && gen.surfacePattern === "marbled") label = "Vein frequency";
        if (i === 1 && gen.surfacePattern !== "classic") label = "Contrast";
      }
      if (gen.type === "marble" && gen.surfacePattern === "terrazzo" && i === 1) label = "Chip spacing";
      if (gen.type === "asphalt" && gen.surfacePattern === "coarse" && i === 1) label = "Aggregate relief";
      if (
        gen.type === "glass" &&
        [3, 5, 6, 7].includes(i) &&
        (!gen.glassReflection || gen.glassReflection === "none")
      )
        row.hidden = true;
      const panelIndex = i - panelOffset;
      if (gen.type === "glass" || door) {
        if (!door && i === 2 && pane) row.hidden = !legacy;
        if (panelIndex >= 15) {
          const garden = pane?.roseMotif === "garden";
          row.hidden = !pane || (legacy && panelIndex !== 29);
          if (pane && !legacy) {
            if (panelIndex === 18) row.hidden = pane.rose && garden;
            if (panelIndex >= 20 && panelIndex < 24) row.hidden = !pane.lit || (panelIndex === 22 && pane.mode === "on");
            if (panelIndex === 29) row.hidden = !pane;
            else if (panelIndex >= 24) row.hidden = !pane.rose || (panelIndex < 26 ? garden : !garden);
          }
        }
      }
      if (gen.type === "window") {
        const cfg = win;
        if (cfg.facade) {
          const names = {
            0: "Mullion width",
            1: "Glass recess",
            2: "Glass reflection",
            29: "Glass roughness",
            3: "Surface dirt",
            4: "Pane variation",
            5: cfg.facade.slab ? "Slab band height" : "Spandrel height",
            6: "Lit interiors",
            7: "Transom width",
            8: "Interior blinds",
            9: "Ceramic frit",
            10: "Glazed awning vents",
            11: "Gasket width",
            13: "Glass opacity",
            14: "Material relief",
            15: "Contact shadows",
            20: "Brightness",
          };
          row.hidden = !names[i] || (i === 10 && !!cfg.facade.piers) || (i === 20 && cfg.lit === 0);
          label = names[i] || label;
        } else if (i === 30) row.hidden = !cfg.stained;
        else if (i === 29) row.hidden = ["boarded", "closed"].includes(cfg.glass);
        else if (i >= 24) {
          row.hidden = !cfg.rose || (i < 26 ? cfg.roseMotif === "garden" : !cfg.hasFlowers);
        } else if (i >= 20) row.hidden = !cfg.lit;
        else if (i >= 16) {
          row.hidden = !cfg.stained || (i >= 18 && cfg.pattern === "plain");
          if (
            i === 18 &&
            cfg.rose &&
            cfg.roseMotif === "garden" &&
            !cfg.fanRose &&
            !(["gothic", "stained"].includes(cfg.P) && cfg.head === "pointed")
          )
            row.hidden = true;
          if (i === 18 && ["rose", "deco", "dawn"].includes(cfg.pattern))
            label = { rose: "Jewel size", deco: "Chevron count", dawn: "Sun rays" }[cfg.pattern];
        } else if (
          (i === 2 && cfg.glass === "boarded") ||
          (i === 6 && (cfg.head === "circle" || (cfg.head === "flat" && cfg.P !== "palladian"))) ||
          (i === 10 && cfg.head === "circle" && cfg.P !== "palladian") ||
          (i === 13 && cfg.glass === "boarded") ||
          (cfg.glass === "closed" && [2, 13].includes(i))
        )
          row.hidden = true;
        if (!cfg.facade) {
          const circle = cfg.head === "circle",
            twin = cfg.head === "pointed" && ["gothic", "stained"].includes(cfg.P);
          if (i === 8) {
            if (circle) label = "Radial spokes";
            else if (twin || cfg.P === "bay") row.hidden = true;
          }
          if (i === 9) {
            if ((circle && !["louver", "shutter"].includes(cfg.P)) || (!circle && cfg.P === "craftsman"))
              row.hidden = true;
            if (twin) label = "Lancet rows";
          }
          if (i === 7) row.hidden = !windowHasBars(cfg);
        }
        if (cfg.P === "shutter" || cfg.P === "louver") {
          if (i === 8 && cfg.head !== "circle") label = cfg.P === "shutter" ? "Shutter panels" : "Sections across";
          if (i === 9) label = "Slat density";
        }
      }
      if (gen.type === "glass" && i === 4 && !gen.surfaceCutout) row.hidden = true;
      if (gen.type === "door") {
        const cfg = door,
          hasGlass = cfg.glass !== "none",
          hasPanels = cfg.style[0] > 0 && cfg.style[1] > 0;
        const { rolling, hasHandle, hasHinges, hasPlate, straps } = cfg;
        if (i === 16 && gen.wear === 0) row.hidden = true;
        if (i === 8 && !hasHandle) label = straps ? "Ironwork size" : "Hinge size";
        if (i === 2 && (straps || rolling || cfg.P === "louver" || cfg.screen)) {
          label = cfg.screen ? "Backing depth" : rolling ? "Seam depth" : straps ? "Groove depth" : "Slat depth";
          row.hidden = false;
        } else if (i === 2 && (!hasPanels || (hasGlass && cfg.pane === "full"))) row.hidden = true;
        if (i === 12 && cfg.screen) label = "Lattice thickness";
        if (i === 3 && !cfg.screen && !hasPanels && cfg.P !== "louver" && !hasPlate && (!hasGlass || rolling))
          row.hidden = true;
        if (
          (i === 8 && !hasHandle && !hasHinges && !straps) ||
          (i === 9 && (!hasHandle || (rolling && cfg.hardwareType === "pull"))) ||
          (i === 17 && !hasHandle && !hasHinges && !hasPlate && !straps) ||
          ([10, 11, 18].includes(i) && !hasGlass) ||
          ((i === 21 || i === 22) && (!hasGlass || cfg.glass === "boarded")) ||
          (i === 18 && (!gen.surfaceCutout || cfg.glass === "boarded")) ||
          (i === 12 &&
            !cfg.screen &&
            (!hasGlass ||
              cfg.glass === "boarded" ||
              !(cfg.french || cfg.pane === "wide" || (cfg.pane === "half" && cfg.P === "glazed")))) ||
          (i === 13 && !hasPlate) ||
          (i === 14 && cfg.leafAtEdge) ||
          (i === 15 && cfg.material !== "wood" && cfg.glass !== "boarded") ||
          (i === 6 && cfg.head === "flat")
        )
          row.hidden = true;
      }
      if (gen.type === "decal") {
        const P = gen.surfacePattern || "classic";
        const unused = {
          warning: [4],
          sign: [4],
          scorch: [4, 7, 8],
          spray: [14],
          smear: [14],
          fissure: [4],
          blast: [4],
          arrow: [4],
          metalSign: [4],
          stencil: [14, 15, 17],
          bloodPool: [1, 8],
          bloodPerimeter: [1, 4, 7, 8, 14, 15],
          bloodAbsorb: [1, 4, 7, 8, 14],
          bloodWipe: [14],
          bloodTransfer: [17],
        };
        if (unused[P]?.includes(i)) row.hidden = true;
        if (P === "bloodTransfer" && i === 14) row.hidden = true;
        if (
          i >= 14 &&
          ![
            "classic",
            "spray",
            "smear",
            "dripping",
            "bloodPool",
            "bloodPerimeter",
            "bloodAbsorb",
            "bloodSpatter",
            "bloodArc",
            "bloodDrops",
            "bloodTrail",
            "bloodWipe",
            "bloodTransfer",
            "graffiti",
            "graffitiTag",
            "graffitiThrow",
            "graffitiFlare",
            "graffitiHollow",
            "stencil",
          ].includes(P)
        )
          row.hidden = true;
        if (
          (["warning", "arrow", "impact", "sign", "metalSign"].includes(P) && i === 1) ||
          (["warning"].includes(P) && i === 7) ||
          (["dust", "grime", "paintChips"].includes(P) && i === 8) ||
          (P === "hazardTile" && [0, 5, 6, 11].includes(i))
        )
          row.hidden = true;
      }
      if (
        gen.type === "foliage" &&
        gen.foliageType === "mushrooms" &&
        mushroomDisplay(gen.detail[0]) === 1 &&
        [2, 6, 12].includes(i)
      )
        row.hidden = true;
      if (
        gen.type === "foliage" &&
        ((i === 14 && !["broadleaf", "wildflower", "bush", "branches"].includes(gen.foliageType)) ||
          (i >= 15 && gen.foliageType !== "wildflower") ||
          (i >= 18 && !["sunflower", "foxglove"].includes(gen.flowerType)))
      )
        row.hidden = true;
      group.className = "range-set";
      lab.textContent = label;
      lab.htmlFor = "materialDetail" + i;
      input.type = "range";
      input.id = lab.htmlFor;
      const lobes = (win || pane) && panelIndex === 25,
        repeats = (gen.type === "glass" || door) && panelIndex === 15;
      input.min = lobes ? 4 : repeats ? 1 : 0;
      input.max = lobes ? 12 : repeats ? 6 : (win || pane) && panelIndex === 20 ? 400 : 100;
      input.value = gen.detail[i];
      const unit = lobes || repeats ? "" : gen.type === "fabric" && i === 19 ? "°" : "%";
      const mushroomCount = gen.type === "foliage" && gen.foliageType === "mushrooms" && i === 0;
      if (mushroomCount) {
        input.min = 1;
        input.max = 15;
        input.value = mushroomDisplay(gen.detail[i]);
      }
      const readout = () =>
        mushroomCount ? input.value : unit === "°" ? Math.round(+input.value * 1.8) + unit : input.value + unit;
      out.textContent = readout();
      input.setAttribute("aria-label", label);
      input.addEventListener("input", () => {
        gen.detail[i] = storedSliderValue(input, +input.value);
        if (gen.type === "flat" && gen.surfacePattern === "classic" && i === 1) {
          $("materialDetail0").closest(".field").hidden = !+input.value;
          syncDesignParts("flat");
        }
        if (gen.type === "fabric" && (i === 16 || i === 18)) {
          for (const j of i === 16 ? [17] : [19, 20])
            $("materialDetail" + j).closest(".field").hidden = !+input.value;
          syncDesignParts("fabric");
        }
        if (mushroomCount)
          for (const j of [2, 6, 12]) $("materialDetail" + j).closest(".field").hidden = +input.value === 1;
        out.textContent = readout();
        genChange();
      });
      if ((win && (win.facade ? i === 6 : i === 8 || i === 9)) || (door && i === 14)) {
        input.addEventListener("input", () => {
          const cfg = win ? windowConfig(gen) : doorConfig(gen);
          if (win) {
            const target = $("materialDetail" + (win.facade ? 20 : 7)).closest(".field");
            const hide = win.facade ? cfg.lit === 0 : !windowHasBars(cfg);
            if (target.hidden !== hide) {
              target.hidden = hide;
              syncDesignParts(win.facade ? "facade" : "window");
            }
          } else $("doorHardwarePalette").hidden = !cfg.hasMetal;
        });
      }
      group.append(input, out);
      row.append(lab, group);
      return row;
    }),
  );
  if (gen.type === "fabric" && fabricLayout(gen.surfacePattern) === "rug") {
    $("materialDetail13").closest(".field").after($("materialDetail21").closest(".field"));
  }
  if (gen.type === "road") $("materialDetailControls").append(roadControl("wear"), roadControl("grain"));
  syncDesignParts(win?.facade ? "facade" : gen.type);
}
// Grid counts are only useful on layouts with repeated geometry or a directional weave.
const repeatLayouts = {
  plaster: { cols: ["exposed"], rows: ["exposed"] },
  fabric: {
    cols: [
      "classic",
      "twill",
      "burlap",
      "knit",
      "upholstery",
      "gingham",
      "tartan",
      "herringbone",
      "damask",
      "lace",
      "drapes",
      "drawnCurtains",
      "sheerCurtain",
      "laceCurtain",
      "stripedVoile",
      "dotVoile",
      "pinstripe",
      "houndstooth",
      "argyle",
      "basketweave",
      "seersucker",
      "persianMedallion",
      "persianHerati",
      "persianGarden",
      "persianBoteh",
    ],
    rows: [
      "classic",
      "twill",
      "burlap",
      "knit",
      "upholstery",
      "gingham",
      "tartan",
      "herringbone",
      "damask",
      "lace",
      "houndstooth",
      "argyle",
      "basketweave",
      "seersucker",
      "persianMedallion",
      "persianHerati",
      "persianGarden",
      "persianBoteh",
    ],
  },
  fence: { rows: ["mesh", "grate", "perforated"] },
  bark: { cols: ["classic", "pine"], rows: ["pine"] },
  leather: { cols: ["stitched"], rows: ["stitched"] },
  rubber: { cols: ["classic", "tire", "mat"], rows: ["classic", "tire"] },
  plastic: { cols: ["classic", "ribbed"], rows: ["classic"] },
  paper: { cols: ["wallpaper", "corrugated"], rows: ["wallpaper"] },
};
const repeatingSurfaces = new Set([
  "brick",
  "wood",
  "panel",
  "metal",
  "cobble",
  "tile",
  "stone",
  "roof",
  "checker",
  "mechanical",
  "window",
  "door",
  "ceiling",
]);

function generatorShowsRepeat(type, layout, axis) {
  if (type === "concrete") return layout === "slabs" || (axis === "rows" && layout === "boardform");
  if (type === "metal" && ["polished", "brushed", "hammered"].includes(layout)) return false;
  if (type === "metal" && ["corrugated", "ribbed", "tread"].includes(layout))
    return axis === "cols" || layout === "tread";
  if (type === "panel" && ["slats", "ribbed"].includes(layout)) return axis === "cols";
  if (
    axis === "rows" &&
    ((["brick", "checker", "tile"].includes(type) && layout === "basket") ||
      (type === "ceiling" && layout === "woodslats"))
  )
    return false;
  const layouts = repeatLayouts[type];
  return layouts ? (layouts[axis]?.includes(layout) ?? true) : repeatingSurfaces.has(type);
}

function syncFabricDesign(kind, pattern) {
  const controls = $("fabricDesign"),
    narrow = ["pinstripe", "stripedVoile"].includes(pattern);
  const repeats = kind === "pattern",
    rug = kind === "rug";
  const printCurtain = kind === "curtain" && ["laceCurtain", "stripedVoile", "dotVoile"].includes(pattern);
  controls.hidden = !repeats && !rug && !printCurtain;
  for (const [key, value] of Object.entries(fabricDesignDefaults)) {
    const input = $(key);
    input.value = gen[key] ?? value;
    if (input.type === "range") $(key + "Out").textContent = input.value + "%";
    const hidden =
      key === "fabricPatternRotation"
        ? !repeats
        : key === "rugFieldLayout"
          ? !rug || pattern === "persianGarden"
          : ["rugBorderMotif", "rugFieldMotif"].includes(key)
            ? !rug
            : key === "rugMedallionShape"
              ? pattern !== "persianMedallion"
              : narrow && ["fabricMotifHeight", "fabricOffsetY"].includes(key);
    input.closest(".field").hidden = hidden;
  }
}
function updateGenControls() {
  $("materialType").value = gen.type;
  $("genSeed").value = gen.seed;
  const layouts =
    gen.type === "decal"
      ? Object.fromEntries(
          decalGroups[decalGroupKey(gen.surfacePattern)].patterns.map((k) => [k, surfacePatterns.decal[k]]),
        )
      : surfacePatterns[gen.type];
  $("surfacePatternField").hidden = !layouts;
  $("surfacePattern").replaceChildren(...Object.entries(layouts || {}).map(([k, label]) => new Option(label, k)));
  const facade = gen.type === "window" ? facadeProfile(gen.surfacePattern) : null;
  $("surfacePattern").value = gen.surfacePattern || "classic";
  $("openingPlacementField").hidden = !!facade || !["door", "window"].includes(gen.type);
  const acType = gen.facadeACType || "none";
  $("apartmentBayLayoutField").hidden = !facade?.piers;
  $("apartmentBayLayout").value = gen.apartmentBayLayout || "mixed";
  $("balconyColorField").hidden = $("balconyRecessField").hidden = !facade?.piers;
  $("balconyColor").value = gen.balconyColor || gen.windowWall || facadeDefaults.balconyColor;
  $("balconyRecess").value = gen.balconyRecess ?? facadeDefaults.balconyRecess;
  $("balconyRecessOut").value = $("balconyRecess").value + "%";
  $("facadeACPositionField").hidden = !facade || acType === "none";
  $("facadeACPosition").value = gen.facadeACPosition || "auto";
  $("facadeACTypeField").hidden = !facade;
  $("facadeACType").value = acType;
  $("facadeACMountField").hidden = !facade || acType === "none";
  $("facadeACMount").value = gen.facadeACMount || "varied";
  for (const id of ["facadeACCoverage", "facadeACProjection", "facadeACSize"]) {
    const input = $(id);
    $(id + "Field").hidden = !facade || acType === "none";
    input.value = gen[id] ?? facadeDefaults[id];
    $(id + "Out").value = input.value + "%";
  }
  const placement = $("openingPlacement"),
    isDoor = gen.type === "door";
  placement.options[1].textContent = isDoor ? "Frame at bottom" : "Bottom edge";
  placement.options[2].hidden = placement.options[2].disabled = !isDoor;
  placement.value = !isDoor && gen.openingPlacement === "leafBottom" ? "center" : gen.openingPlacement || "center";
  $("glassReflectionField").hidden = gen.type !== "glass";
  $("glassReflection").value = gen.type === "glass" ? gen.glassReflection || "none" : "none";
  const brokenPane = gen.type === "glass" && gen.surfacePattern === "broken";
  $("glassPaneAspectField").hidden = $("glassCrackReachField").hidden = !brokenPane;
  $("glassPaneAspect").value = brokenPane ? gen.glassPaneAspect || "square" : "square";
  $("glassCrackReach").value = brokenPane ? gen.glassCrackReach || "mixed" : "mixed";
  const textDecal =
    gen.type === "decal" &&
    ["sign", "graffiti", "graffitiTag", "graffitiThrow", "graffitiFlare", "graffitiHollow", "poster", "assetLabel", "metalSign", "stencil"].includes(gen.surfacePattern);
  $("decalTextField").hidden = !textDecal;
  $("decalSubtextField").hidden = !textDecal;
  $("decalText").value = gen.decalText || "";
  $("decalSubtext").value = gen.decalSubtext || "";
  document.querySelectorAll(".door-field").forEach((el) => (el.hidden = gen.type !== "door"));
  $("doorColors").hidden = gen.type !== "door";
  if (gen.type === "door") $("doorTrim").value = gen.doorTrim || gen.joint;
  if (gen.type === "door")
    for (const id of [
      "doorHead",
      "doorMaterial",
      "doorFrameMaterial",
      "doorOuterMaterial",
      "doorFrameProfile",
      "doorPane",
      "doorHardware",
      "doorKeyhole",
      "doorStraps",
      "garageProfile",
      "doorGlass",
      "doorHingeStyle",
      "doorHinge",
      "doorKick",
      "doorGlazingShape",
      "doorDetailStyle",
      "doorFinish",
      "doorWall",
      "doorMetal",
      "doorTint",
    ])
      $(id).value = gen[id] || materials.door[id];
  document.querySelectorAll(".window-field").forEach((el) => (el.hidden = gen.type !== "window" || !!facade));
  $("windowColors").hidden = gen.type !== "window";
  if (gen.type === "window") {
    for (const id of [
      "windowHead",
      "windowFrame",
      "windowOuterMaterial",
      "windowGlass",
      "stainPalette",
      "stainPattern",
      "roseMotif",
      "roseFlower",
      "windowLight",
      "windowWall",
      "windowTrim",
    ])
      $(id).value = gen[id] || materials.window[id];
  }
  for (const [id, name] of [
    ["windowWall", facade?.slab ? "Slab cover" : facade ? "Spandrel" : "Wall"],
    ["windowTrim", facade ? "Frame highlight" : "Outer"],
  ]) {
    const color = $(id);
    color.parentElement.firstChild.nodeValue = name;
    color.setAttribute("aria-label", name + " color");
  }

  syncSurfaceDiscovery();
  for (const key of ["base", "alt", "joint", "cols", "rows", "gap", "wear", "grain"]) {
    const el = $("gen" + key);
    el.value = gen[key];
    const out = $("gen" + key + "Out");
    if (out) out.textContent = gen[key] + (["cols", "rows"].includes(key) ? "" : "%");
  }
  const fabric = gen.type === "fabric" ? fabricLayout(gen.surfacePattern) : null;
  syncFabricDesign(fabric, gen.surfacePattern);
  $("curtainEdgesField").hidden = fabric !== "curtain";
  $("materialColorControls").dataset.layout = gen.type === "door" ? "door" : fabric || "";
  const frameSwatch = $("genjoint").closest("label"),
    glassSwatch = $("doorTint").closest("label");
  if (gen.type === "door") $("doorColors").prepend(frameSwatch);
  else {
    glassSwatch.before(frameSwatch);
    glassSwatch.hidden = true;
  }
  $("cutoutModeField").classList.toggle("fabric-cutout", !!fabric);
  $("rugAccentField").hidden = fabric !== "rug";
  $("rugAccent").value = gen.rugAccent || materials.fabric.rugAccent;
  $("curtainEdges").value = gen.curtainEdges === "tile" ? "tile" : "hemmed";
  const advanced = !!materials[gen.type].advanced,
    structuredConcrete = gen.type === "concrete" && ["slabs", "boardform"].includes(gen.surfacePattern),
    flat =
      ["concrete", "asphalt", "road", "dirt", "grass", "leaves", "foliage", "flat"].includes(gen.type) &&
      !structuredConcrete,
    terrain = ["grass", "leaves"].includes(gen.type),
    road = gen.type === "road",
    cutoutSurface =
      ["fence", "glass", "window", "door", "plastic", "decal"].includes(gen.type) ||
      fabric === "curtain" ||
      fabric === "rug" ||
      (gen.type === "fabric" && gen.surfacePattern === "lace");
  $("grassStyleField").hidden = gen.type !== "grass";
  $("grassStyle").value = gen.grassStyle || "natural";
  $("leafShapeField").hidden = gen.type !== "leaves";
  $("leafShape").value = gen.leafShape || "mixed";
  $("foliageTypeField").hidden = gen.type !== "foliage";
  $("foliageType").value = gen.foliageType || "grass";
  $("cutoutModeField").hidden = !!facade || (!road && !terrain && !cutoutSurface);
  $("genCutout").checked = road
    ? !!gen.roadCutout
    : terrain
      ? !!gen.terrainCutout
      : cutoutSurface
        ? !!gen.surfaceCutout
        : false;
  $("genCutout").disabled = gen.type === "decal";
  $("cutoutModeText").textContent = road
    ? "Markings only"
    : terrain
      ? "Details only"
      : gen.type === "decal"
        ? "Decal only"
        : gen.type === "window"
          ? "Window cutout"
          : gen.type === "door"
            ? "Door cutout"
            : "Transparent areas";
  $("genalt").closest("label").hidden=false;
  $("genbase").closest("label").hidden = road && !!gen.roadCutout;
  const showWall = (gen.type === "window" || gen.type === "door") && (facade ? !!facade.slab : !gen.surfaceCutout);
  const wallMaterial = gen.wallMaterial || openingWallDefaults.wallMaterial;
  $("openingWallMaterialField").hidden = !showWall;
  $("openingWallMaterial").value = wallMaterial;
  document.querySelector('label[for="openingWallMaterial"]').textContent = facade?.slab
    ? "Slab cover material"
    : "Wall material";
  for (const [id, label] of [
    ["wallScale", "Wall scale"],
    ["wallRelief", "Wall relief"],
  ]) {
    const input = $(id);
    input.closest(".field").hidden = !showWall || wallMaterial === "smooth";
    document.querySelector('label[for="' + id + '"]').textContent = facade?.slab
      ? label.replace("Wall", "Slab cover")
      : label;
    input.value = gen[id] ?? openingWallDefaults[id];
    $(id + "Out").value = input.value + "%";
  }
  for (const axis of ["cols", "rows"]) {
    $("gen" + axis).closest(".field").hidden = !generatorShowsRepeat(
      gen.type,
      gen.surfacePattern || "classic",
      axis,
    );
  }
  const continuousRibs =
    (gen.type === "metal" &&
      ["corrugated", "ribbed", "tread", "polished", "brushed", "hammered"].includes(gen.surfacePattern)) ||
    (gen.type === "panel" && gen.surfacePattern === "ribbed");
  $("gengap").closest(".field").hidden = flat || advanced || continuousRibs || gen.type === "roof";
  $("genjoint").closest("label").hidden = road
    ? !gen.roadEdges && !roadLayouts[gen.roadLayout]?.network
    : flat && !["grass", "leaves", "foliage"].includes(gen.type);
  $("genBaseLabel").textContent =
    gen.type === "window"
      ? gen.surfacePattern === "shutter"
        ? "Slats"
        : "Glass"
      : gen.type === "door"
        ? "Door leaf"
        : road ? "Asphalt" : "Base";
  $("genAltLabel").textContent =
    gen.type === "road"
      ? "Paint"
      : gen.type === "window"
        ? gen.surfacePattern === "shutter"
          ? "Slat shade"
          : "Glass tint"
        : "Variation";
  $("genJointLabel").textContent =
    gen.type === "road"
      ? roadLayouts[gen.roadLayout]?.network ? "Edge & lane" : "Edge lines"
      : terrain
        ? "Ground"
        : gen.type === "foliage"
          ? "Accent"
          : gen.type === "window" || gen.type === "door"
            ? facade
              ? "Frame"
              : gen.type === "door"
                ? "Inner frame"
                : "Inner"
            : advanced
              ? "Detail color"
              : "Joints";
  if (gen.type === "decal" && gen.surfacePattern === "graffitiHollow") {
    $("genJointLabel").textContent = "Outline ink";
    $("genAltLabel").textContent = "Subtext";
    $("genbase").closest("label").hidden = true;
  }

  document.querySelector('label[for="gencols"]').textContent =
    gen.type === "wood"
      ? "Plank count"
      : gen.type === "roof"
        ? "Tiles per course"
        : gen.type === "window"
          ? facade
            ? "Bays across"
            : "Windows across"
          : gen.type === "door"
            ? "Doors across"
            : "Columns";
  document.querySelector('label[for="genrows"]').textContent =
    gen.type === "wood"
      ? "Segments"
      : gen.type === "roof"
        ? "Courses"
        : gen.type === "window"
          ? facade
            ? "Floors down"
            : "Windows down"
          : gen.type === "door"
            ? "Doors down"
            : "Rows";
  $("genPatternHint").textContent =
    gen.type === "foliage"
      ? "Choose a single upright card or crossed cards in 3D Settings."
      : ["brick", "checker", "cobble", "roof", "stone"].includes(gen.type)
        ? "Even repeats preserve the pattern when tiled."
        : "";
  if (fabric && fabric !== "weave") {
    $("genBaseLabel").textContent = fabric === "rug" ? "Field" : "Cloth";
    $("genAltLabel").textContent = "Pattern";
    $("genJointLabel").textContent = fabric === "rug" ? "Border trim" : "Trim / accent";
    document.querySelector('label[for="gencols"]').textContent =
      fabric === "curtain"
        ? gen.surfacePattern === "drawnCurtains"
          ? "Folds per side"
          : "Folds across"
        : "Repeats across";
    document.querySelector('label[for="genrows"]').textContent = "Repeats down";
    if (cutoutSurface)
      $("cutoutModeText").textContent =
        fabric === "rug"
          ? "Rug and fringe cutout"
          : fabricIsSheer(gen.surfacePattern)
            ? "Sheer fabric and cutout"
            : gen.surfacePattern === "lace"
              ? "Open lace gaps"
              : "Curtain cutout";
    $("genPatternHint").textContent =
      fabric === "curtain"
        ? gen.curtainEdges === "tile"
          ? "The cloth and openings repeat at every edge. Export PNG to keep alpha."
          : "The curtain has finished borders for a standalone cutout. Export PNG to keep alpha."
        : fabric === "rug"
          ? "Adjust the field repeats, border, fringe, and pile. Export PNG to keep the cutout."
          : "";
    if (fabric === "rug") $("genPatternHint").textContent = "Use Mesh relief in 3D to see the carpet deform.";
  }
  $("genResume").hidden = genActive;
  $("genwear").closest(".field").hidden = ["road", "window", "decal"].includes(gen.type);
  $("gengrain").closest(".field").hidden = ["road", "window"].includes(gen.type);
  $("genPatternHint").hidden = gen.type !== "glass" && !$("genPatternHint").textContent;
  updateRoadUI();
  materialDetailsUI();
  refreshLayers();
  syncPrecise();
  if (gen.type === "glass")
    $("genPatternHint").textContent = brokenPane
      ? !gen.surfaceCutout
        ? "Enable Transparent areas for holes in the pane."
        : gen.glassCrackReach === "release"
          ? "Set Missing glass to 100 to open the break all the way to the frame."
          : "Match Pane proportions to the surface you’ll apply the texture to."
      : "Baked reflections appear in the color texture. Studio reflections change with the 3D view.";
}
function eyeIcon(enabled) {
  return enabled
    ? '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.8"/></svg>'
    : '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M3 12s3.6-6 9-6c5.4 0 9 6 9 6a20 20 0 0 1-2.6 3.1M6.7 16.7c1.5.9 3.3 1.3 5.3 1.3"/><path d="M9.4 9.4a3.7 3.7 0 0 0 5.2 5.2"/></svg>';
}
function layerAction(label, text, fn, disabled = false) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.setAttribute("aria-label", label);
  b.title = label;
  b.disabled = disabled;
  b.addEventListener("click", fn);
  return b;
}
function duplicateLayer(i, open = false) {
  if (!gen.layers[i] || gen.layers.length >= 8) return;
  historyCommit();
  const current = gen.layers[i];
  gen.layers.splice(i + 1, 0, {
    ...current,
    id: ++layerSerial,
    maskSeed: current.maskSeed ?? current.id,
    name: (current.name + " copy").slice(0, 36),
  });
  if (open) openLayer(i + 1, "manage");
  else {
    selectedLayer = -1;
    editingLayer = false;
    refreshLayers();
  }
  genChange();
  historyCommit();
}
function deleteLayer(i) {
  if (!gen.layers[i]) return;
  historyCommit();
  gen.layers.splice(i, 1);
  selectedLayer = -1;
  editingLayer = false;
  refreshLayers();
  genChange();
  historyCommit();
}
function moveLayer(i, delta) {
  const next = i + delta;
  if (next < 0 || next >= gen.layers.length) return;
  const selected = gen.layers[selectedLayer]?.id;
  [gen.layers[next], gen.layers[i]] = [gen.layers[i], gen.layers[next]];
  selectedLayer = gen.layers.findIndex((l) => l.id === selected);
  refreshLayers();
  genChange();
}
function openLayer(index, page = "look") {
  selectedLayer = index;
  editingLayer = true;
  setLayerPage(page);
  refreshLayers();
  if (!desktopInspector()) document.querySelector(".settings-grid").scrollTop = 0;
  else scrollGenSection("layers");
}
function closeLayer() {
  editingLayer = false;
  refreshLayers();
  if (!desktopInspector()) document.querySelector(".settings-grid").scrollTop = 0;
  else scrollGenSection("layers");
}

function updateGlazingDefault(key, value) {
  if (gen.type !== "door" && gen.type !== "window") return;
  const i = gen.type === "door" ? 22 : 29;
  if (gen.detail[i] === glazingDefault(gen)) gen.detail[i] = glazingDefault({ ...gen, [key]: value });
}
