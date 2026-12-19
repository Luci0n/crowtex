"use strict";

// Detail indices stay stable because saved presets store their values as arrays.
const quiltedLeather = ["chester","diamond","doubleDiamond","ventilated","chevron"];
const detailLayouts = {
  metal: {
    1:["classic","stagger","bolted"],
    7:["classic","stagger","bolted","ribbed","boxRib","tread","fiveBar","perforated"],
    8:["classic","stagger","bolted","welded","ribbed","boxRib","corrugated","tread","fiveBar","perforated","hammered"],
    9:["classic","stagger","bolted","welded","ribbed","boxRib","corrugated","tread","fiveBar","perforated"],
    11:["classic","stagger","bolted","welded","ribbed","boxRib","corrugated","tread","fiveBar","perforated","hammered","mill"],
  },
  concrete: { 5: ["ties", "aggregate", "honed", "spalled"] },
  plaster: { 2: ["peeling", "exposed", "cracked"], 5: ["venetian","skip","limewash"], 6: ["exposed"], 7: ["exposed"] },
  bark: {
    0: ["classic", "pine", "stripped"],
    1: ["classic", "pine", "stripped"],
    2: ["classic"],
    3: ["classic", "pine"],
  },
  rock: { 3: ["slate", "sandstone", "limestone"] },
  mechanical: {
    9: ["classic","heatsink","pipes","electronic","breaker","machinery","cables","honeycomb"],
    10: ["machinery","electronic","breaker","console","powerRack","driveBay"],
    11: ["gear","turbine","gauge","breaker","console","powerRack","driveBay"],
    13: ["console","powerRack","driveBay"],
    14: ["console","powerRack","driveBay"],
    15: ["console","powerRack","driveBay"],
    16: ["gauge","console","powerRack","driveBay"],
    17: Object.keys(boardLayouts), 18: Object.keys(boardLayouts), 19: Object.keys(boardLayouts),
  },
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
    0: ["classic", "stitched", "reptile", ...quiltedLeather],
    1: ["classic", "stitched", "reptile", ...quiltedLeather],
    2: ["classic", "stitched", "reptile", ...quiltedLeather],
    3: ["stitched", ...quiltedLeather],
    4: quiltedLeather, 5: quiltedLeather, 6: ["chester"], 7: quiltedLeather,
    8: ["ventilated"], 9: ["chester"], 10: ["chester"],
  },
  rubber: { 0: ["classic", "tire", "mat"], 1: ["classic", "tire"] },
  plastic: { 0: ["classic"], 2: ["scratch"] },
  fence: { 0: ["classic", "mesh", "expanded", "grate"] },
  organic: { 0: ["scales", "chitin"], 1: ["scales", "chitin", "bone"] },
  ceiling: {
    2: ["classic", "suspended", "fluorescent", "led", "downlight", "perforated"],
    7: ["woodslats", "linear", "perforated"],
  },
  fixture: {
    1: ["led", "fluorescent", "grille", "diffuser"],
    2: ["classic", "led", "strip", "fluorescent"],
    3: ["classic", "led", "strip", "fluorescent"],
    6: [], // Replaced by count controls. Keep the saved density slot.
  },
};

// Each part combines its style selectors with the matching detail sliders.
// Keep the same inputs, IDs and generator state when changing parts.
const repeats = ["gencols", "genrows", "gengap"],
  wear = ["genwear", "gengrain"];
const designGroups = {
  brick: { Bond: [...repeats, 0, 4, 5], Clay: [2, 3, 6, 8], Wear: [1, 7, ...wear] },
  wood: { Boards: [...repeats, 4, 5, 6], Grain: [0, 1, 3, 7, 12, 14], Joinery: [8, 9, 10], Wear: [2, 11, 13, ...wear] },
  panel: { Panels: [...repeats, 0, 1, 4, 3], Finish: [5, 6, 7], Wear: [2, ...wear] },
  metal: { Form: [...repeats, 7, 8, 1, 9], Finish: [4,5,13,0,6,12,"gengrain"], Wear: [2,3,10,11,"genwear"] },
  concrete: { Forms: [...repeats, 0, 5, 1, 4], Wear: [2, 3, ...wear] },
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
  wallpaper: {
    Print: [0,7,8,9,1,5], Tiling: [...repeats,10,11], Motif: [12,13,14,15], Paper: [3,4,2,6,...wear],
  },
  plaster: { Plaster: [...repeats, 6, 7, 0, 5, 1, 4], Wear: [2, 3, ...wear] },
  fabric: {
    Weave: [0, 1, 2, 3, 5, 24],
    Motif: ["rugFieldLayout", "rugFieldMotif", "rugMedallionShape", 4, 12, 15, 25, 28],
    Tiling: [
      ...repeats,
      "fabricMotifWidth",
      "fabricMotifHeight",
      "fabricPatternRotation",
      "fabricOffsetX",
      "fabricOffsetY",
    ],
    Drape: ["curtainEdges", 6, 7, 8, 9, 10, 22, 23, 26, 27],
    Border: ["rugBorderMotif", 11, 13, 21, 14],
    Folds: [16, 17, 18, 19, 20],
    Wear: wear,
  },
  fence: { Mesh: [...repeats, 0, 1, 2], Finish: [3, ...wear] },
  bark: { Bark: [...repeats, 0, 1, 2], Wear: [3, ...wear] },
  rock: { Formation: [0, 1, 3], Finish: [2, ...wear] },
  mechanical: { Grid: [...repeats, 9, 12], Parts: [0,4,13,14,11,16,15,10,19], Housing: [17,18,1,2,5,6], Finish: [3,7,8,...wear] },
  sand: { Ripples: [0, 1], Surface: [2, 3, ...wear] },
  snow: { Drifts: [0, 1], Surface: [2, 3, ...wear] },
  ice: { Cracks: [0, 1], Surface: [2, 3, ...wear] },
  moss: { Growth: [0, 1], Surface: [2, 3, ...wear] },
  lava: { Crust: [0, 1, 2], Finish: [3, ...wear] },
  water: { Waves: [0, 1, 2, 4, 5, 6, 14], Surface: [3, 7, 8, 9, ...wear], Caustics: ["waterCaustics",10,11], Rain: ["waterRain",12,13,15] },
  glass: {
    Pane: ["glassPaneAspect", 0, 2, 4],
    Stain: ["stainPattern","stainPalette","stainColor0",15,16,17,18,19,29],
    Motif: ["roseMotif","roseFlower",24,25,26,27,28],
    Light: ["windowLight",20,21,22,23],
    Reflection: ["glassReflection", 3, 5, 6, 7],
    Impact: ["glassCrackReach", 1, 8, 9, 10, 14],
    Grime: [11, 12, 13, ...wear],
  },
  cane: { Weave: [...repeats, 0, 1], Finish: [2, 3, ...wear] },
  upholstery: { Quilting: [...repeats, 0, 1, 2], Trim: [3, 4], Finish: [...wear] },
  leather: { Leather: [...repeats, 0, 1, 7], Quilting: [4, 5, 3, 6, 8], Wear: [2, ...wear] },
  rubber: { Tread: [...repeats, 0, 1], Finish: [2, 3, ...wear] },
  plastic: { Mold: [...repeats, 0, 1], Finish: [2, 3, ...wear] },
  paper: { Paper: [...repeats, 0, 1], Wear: [2, 3, ...wear] },
  marble: { Veins: [0, 1, 2], Finish: [3, ...wear] },
  organic: { Shape: [0, 1], Surface: [2, 3, ...wear] },
  crystal: { Facets: [0, 1], Finish: [2, 3, ...wear] },
  hardware: { Shape: [0,1,2,3], Finish: [4,5,...wear] },
  electrical: { Plate: [0,1,"slotEditor",3,4,5,15,"plateMarkEditor",14], Contacts: [6,8,9,10], Finish: [2,7,13,11,12,...wear] },
  fixture: { Shape: [0,1,4,5,6], Light: [2,3], Power: ["fixturePowerEditor"], Surface: [...wear] },
  ceiling: { Grid: [...repeats, 0, 1, 7], Fixtures: ["ceilingLight","ceilingVent","fixtureFinish",3,10,4,5,6,11], Placement: ["bayEditor"], Power: ["fixturePowerEditor"], Surface: [2, 8, 9, ...wear] },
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
for (const type of ["fixture", "ceiling"]) {
  const offset = materialDetails[type].length - fixtureDetails.length;
  fixtureDetails.forEach(([, , , , , part], index) => (designGroups[type][part] ??= []).push(offset + index));
}
for (const [type, start] of Object.entries(patternMetalSlots))
  designGroups[type].Metallic = materialDetails[type].slice(start).map((_, j) => start + j);
const partIcons = {
  Tubes: "M2 5h20v4H2zM2 15h20v4H2zM5 5v4m14-4v4M5 15v4m14-4v4",
  Louvers: "M2 4h20v16H2zM5 8h14M5 12h14M5 16h14",
  Optics: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10",
  Mount: "M3 4h18v16H3zM6 7h1m10 0h1M6 17h1m10 0h1",
  Rotor: "M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4M10 10Q3 1 12 2q5 0 1 8m1 1q12-4 7 4-2 4-8-1m-2 0q-2 12-8 5-3-4 7-7",
  Grille: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M2 12h20M12 2v20",
  Hub: "M12 2 21 7v10l-9 5-9-5V7zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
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
  sun: "Light Reflection Fixtures",
  gem: "Facets",
  border: "Border Panels Plates Mold",
  boards: "Boards Courses",
  grain: "Grain Bark Veins Tread Marking",
  motif: "Motif Shape Parts Joinery",
}))
  for (const name of names.split(" ")) partIcons[name] = designIcons[icon];
partIcons.Metallic = "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM6 17 17 6M10 19l9-9M5 13l8-8";
partIcons.Contacts = "M9 3v5m6-5v5M5 8h14v4a7 7 0 0 1-14 0ZM12 19v3";
partIcons.Paint = partIcons.Finish;
partIcons.Stain = "M12 2 22 12 12 22 2 12Z M7 7 17 17 M17 7 7 17 M12 2V22 M2 12H22";
partIcons.Light =
  "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0";
partIcons.Power = partIcons.Light;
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
    input.parentElement.firstChild.textContent = input.dataset.name;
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
  const camoParts = gen.surfacePattern?.startsWith("camo") ? {Print:[0,1,2,3], Weave:wear} : designGroups[kind];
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
  for (const [name, controls] of Object.entries(camoParts)) {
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
    : Object.keys(camoParts).filter((name) => groups.has(name));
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
    if (gen.type==="mechanical" && input?.id==="materialDetail19") {
      if (!reset) continue;
      delete gen.qrLink;
    }
    if (input?.id==="waterRain" || input?.id==="waterCaustics") {
      const layout=input.id==="waterRain" ? "rain" : "caustics";
      if (reset) gen[input.id]=gen.surfacePattern===layout;
      else if (!document.body.classList.contains("simple-design")) gen[input.id]=true;
      continue;
    }
    if (row.id === "plateMarkEditor") {
      if(reset){ delete gen.plateMark; gen.detail[14]=0; }
      continue;
    }
    if (row.id === "slotEditor") {
      if (reset) delete gen.electricalSlots;
      else if (gen.detail[1]) {
        const kinds = Object.keys(surfacePatterns.electrical);
        gen.electricalSlots = Array.from({length:3}, (_,i) => ({
          ...gen.electricalSlots?.[i], kind:kinds.splice(Math.floor(Math.random()*kinds.length),1)[0]
        }));
      }
      continue;
    }
    if(row=== $("fixtureFinish").closest(".field")){
      gen.fixtureFinish=reset?defaults.fixtureFinish:varyColor(gen.fixtureFinish,35);
      continue;
    }
    if (row.id === "fixturePowerEditor") {
      if (!row.hidden) changeLightAge(reset);
      continue;
    }
    if (row.id === "bayEditor") {
      if (reset) gen.ceilingPlan = "";
      else {
        // Shuffle only visible bays. Preserve fixture counts and the material seed.
        const slots = ceilingBays(gen).map(b => b.y * 16 + b.x);
        const cells = Array.from(gen.ceilingPlan || "0".repeat(256));
        if (!gen.ceilingPlan) ceilingBays(gen).forEach((b,i) => cells[slots[i]] = b.lit ? "1" : b.duct ? "2" : "0");
        for (let i = slots.length - 1; i > 0; i--) {
          const a = slots[i], b = slots[Math.floor(Math.random() * (i + 1))];
          [cells[a],cells[b]] = [cells[b],cells[a]];
        }
        gen.ceilingPlan = cells.join("");
      }
      continue;
    }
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
    if (gen.type==="mechanical" && detail && key===16) delete gen.dialRange;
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
    } else if (detail && input.tagName === "SELECT") target[key] = +varySectionControl(input);
    else target[key] = storedSliderValue(input, varySectionControl(input));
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
function syncCeilingPlan() {
  if (gen.type !== "ceiling") return;
  const manual = !!gen.ceilingPlan,
    grid = $("bayGrid");
  $("bayAuto").setAttribute("aria-pressed", String(!manual));
  $("bayManual").setAttribute("aria-pressed", String(manual));
  $("bayHint").textContent = manual
    ? "Tap a bay to cycle through the enabled fixtures and empty space."
    : "Tap a bay to customize this arrangement.";
  const bays = ceilingBays(gen);
  grid.style.gridTemplateColumns = "repeat(" + gen.cols + ", minmax(32px,1fr))";
  while (grid.children.length > bays.length) grid.lastElementChild.remove();
  for (const [i, bay] of bays.entries()) {
    let btn = grid.children[i];
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.onclick = () => editCeilingPlan(i);
      grid.append(btn);
    }
    const kind = bay.lit ? "Light" : bay.duct ? "Vent" : "Empty";
    btn.dataset.kind = kind;
    btn.title = "Row " + (bay.y + 1) + ", column " + (bay.x + 1) + ", " + kind;
    btn.setAttribute("aria-label", btn.title);
  }
}
function editCeilingPlan(index) {
  const cells = Array.from(gen.ceilingPlan || "0".repeat(256));
  if (!gen.ceilingPlan)
    for (const bay of ceilingBays(gen)) cells[bay.y * 16 + bay.x] = bay.lit ? "1" : bay.duct ? "2" : "0";
  if (index === "clear") cells.fill("0");
  if (typeof index === "number") {
    const k = Math.floor(index / gen.cols) * 16 + (index % gen.cols);
    const cycle = ["0"];
    if (gen.ceilingLight !== "none") cycle.push("1");
    if (gen.ceilingVent !== "none") cycle.push("2");
    cells[k] = cycle[(cycle.indexOf(cells[k]) + 1) % cycle.length];
  }
  gen.ceilingPlan = index === "auto" ? "" : cells.join("");
  materialDetailsUI();
  syncPrecise();
  genChange();
}
// Power overrides stay attached to grid coordinates, independently of placement.
let selectedLight = 0;
function lightSlots() {
  return gen.type === "fixture" ? [0] : ceilingBays(gen).filter(b => b.lit).map(b => b.y * 16 + b.x);
}
function lightTubeCount() {
  if ((gen.type === "fixture" ? gen.surfacePattern : gen.ceilingLight.replace(/Tile$/, "")) !== "fluorescent") return 0;
  return gen.detail[gen.detail.length - fixtureDetails.length + fixtureDetails.findIndex(d => d[7] === "tubes")];
}
function changeLightAge(reset) {
  gen.lightLevels = {};
  if (reset) return;
  const slots = lightSlots(), count = lightTubeCount();
  const failed = Math.floor(Math.random() * slots.length * (count || 1));
  for (const [i, slot] of slots.entries()) {
    const total = slots.length * (count || 1);
    const level = j => {
      if (total > 1 && j === failed) return 0;
      return Math.random() < 0.4 || total === 1 ? 18 + Math.floor(Math.random() * 45) : 80 + Math.floor(Math.random() * 21);
    };
    gen.lightLevels[slot] = count ? [100, ...Array.from({length:count}, (_, k) => level(i * count + k))] : [level(i)];
  }
}
function syncLightPower() {
  const panel = $("fixturePowerEditor"), grid = $("powerGrid"), sliders = $("powerSliders");
  const mounted = gen.type === "ceiling";
  panel.hidden = mounted ? gen.ceilingLight === "none" : gen.type !== "fixture" || gen.surfacePattern !== "fluorescent";
  if (panel.hidden) return;
  const slots = lightSlots(), count = lightTubeCount();
  if (!slots.includes(selectedLight)) selectedLight = slots[0] ?? 0;
  const levels = gen.lightLevels || {};
  const address = id => "Row " + (1 + Math.floor(id / 16)) + ", column " + (1 + id % 16);
  grid.hidden = !mounted || !slots.length;
  const signature = [gen.type,gen.cols,gen.rows, ...slots].join("-");
  if (grid.dataset.layout !== signature) {
    grid.dataset.layout = signature;
    grid.replaceChildren();
    if (!grid.hidden) {
      grid.style.gridTemplateColumns = "repeat(" + gen.cols + ", minmax(32px,1fr))";
      for (let i = 0; i < gen.rows * gen.cols; i++) {
        const id = Math.floor(i / gen.cols) * 16 + i % gen.cols;
        const lit = slots.includes(id);
        const cell = document.createElement(lit ? "button" : "span");
        if (lit) {
          cell.type = "button";
          cell.dataset.slot = id;
          cell.title = address(id);
          cell.onclick = () => { selectedLight = id; syncLightPower(); };
        }
        grid.append(cell);
      }
    }
  }
  for (const b of grid.querySelectorAll("button")) {
    const id = +b.dataset.slot, values = levels[id] || [];
    let sum = 0;
    for (let i = 1; i <= count; i++) sum += values[i] ?? 100;
    const pct = Math.round((values[0] ?? 100) * (count ? sum / (count * 100) : 1));
    b.style.setProperty("--glow", pct / 100);
    b.setAttribute("aria-pressed", String(selectedLight === id));
    b.setAttribute("aria-label", address(id) + ", " + pct + "%");
  }
  $("powerHint").textContent = !slots.length ? "Add a light in Placement or raise Light frequency." :
    (mounted ? address(selectedLight) + ". " : "") + (count ? "Tubes in order from the top or left. " : "") + "0% turns the light off.";
  $("ageLights").disabled = !slots.length;
  $("ageLights").onclick = () => { changeLightAge(false); genChange(); };
  $("restoreLights").onclick = () => { changeLightAge(true); genChange(); };
  const n = slots.length ? count + Number(mounted) : 0;
  if (sliders.dataset.layout !== gen.type + n) {
    sliders.dataset.layout = gen.type + n;
    sliders.replaceChildren();
    for (let k = 0; k < n; k++) {
      const j = mounted ? k : k + 1;
      const row = document.createElement("label");
      const name = j ? "Tube " + j : "Fixture";
      row.textContent = name;
      const input = document.createElement("input"), out = document.createElement("output");
      input.type = "range";
      input.dataset.channel = j;
      input.setAttribute("aria-label", name + " power");
      input.oninput = () => {
        const values = Array.from({length:7}, (_, i) => gen.lightLevels?.[selectedLight]?.[i] ?? 100);
        values[j] = +input.value;
        gen.lightLevels = {...gen.lightLevels, [selectedLight]:values};
        genChange();
      };
      row.append(input,out);
      sliders.append(row);
    }
  }
  for (const input of sliders.querySelectorAll("input")) {
    const value = levels[selectedLight]?.[input.dataset.channel] ?? 100;
    input.value = value;
    input.nextElementSibling.textContent = value ? value + "%" : "Off";
  }
}
function ceilingControls() {
  syncLightPower();
  const visible = gen.type === "ceiling";
  for (const key of ["ceilingLight", "ceilingVent"]) {
    const el = $(key);
    el.closest(".field").hidden = !visible;
    if (!visible) continue;
    el.value = gen[key];
    el.onchange = () => {
      const freq = key === "ceilingLight" ? 3 : 6;
      if (!gen.ceilingPlan && gen[key] === "none" && el.value !== "none" && !gen.detail[freq])
        gen.detail[freq] = detailDefaults("ceiling")[freq];
      gen[key] = el.value;
      updateGenControls();
      genChange();
    };
  }
  $("bayEditor").hidden = !visible || (gen.ceilingLight === "none" && gen.ceilingVent === "none");
  const finish = $("fixtureFinish");
  finish.closest(".field").hidden = $("bayEditor").hidden;
  if (!visible) return;
  finish.value = gen.fixtureFinish;
  finish.oninput = () => {
    gen.fixtureFinish = finish.value;
    genChange();
  };
  $("bayAuto").onclick = () => editCeilingPlan("auto");
  $("bayManual").onclick = () => editCeilingPlan("manual");
  $("bayClear").onclick = () => editCeilingPlan("clear");
  syncCeilingPlan();
}
function updateDialReading() {
  if (gen.type!=="mechanical" || gen.surfacePattern!=="gauge") return;
  const input=$("materialDetail11");
  if (!input) return;
  const unit=gen.detail[16], range=gen.dialRange || dialRanges[unit];
  const multiple=gen.cols*gen.rows>1;
  const offset=multiple ? 0 : (hash2(0,0,gen.seed+41)-.5)*gen.detail[12]*.4;
  const value=dialReadout(range,clamp(gen.detail[11]+offset,0,100),unit,gen.dialText);
  input.closest(".field").querySelector("label").textContent=(multiple?"Base reading":"Reading")+" · "+value;
  input.setAttribute("aria-valuetext",value);
}
// Rasterize only on edit. Projects carry the trimmed coverage rather than a file URL.
function plateMask(canvas,type){
  const {width:w,height:h}=canvas;
  const pixels=canvas.getContext("2d").getImageData(0,0,w,h).data;
  const gray=i=>pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114;
  let transparent=false;
  for(let i=3;i<pixels.length;i+=4) if(pixels[i]<128){transparent=true;break;}
  const bg=[0,w-1,w*(h-1),w*h-1].reduce((sum,k)=>sum+gray(k*4),0)/4;
  const mask=new Uint8Array(w*h);
  let left=w,right=-1,top=h,bottom=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    const value=transparent?pixels[4*i+3]:Math.abs(gray(4*i)-bg);
    mask[i]=Math.round(value/17);
    if(mask[i]>1){
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  if(right<0) return null;
  const scale=Math.min(256/(right-left+1),72/(bottom-top+1),1);
  const width=Math.max(1,Math.round((right-left+1)*scale)),height=Math.max(1,Math.round((bottom-top+1)*scale));
  const tmp=document.createElement("canvas");
  tmp.width=width;tmp.height=height;
  const ctx=tmp.getContext("2d");
  const src=canvas.getContext("2d"),data=src.createImageData(w,h);
  for(let i=0;i<mask.length;i++) data.data[i*4+3]=mask[i]*17;
  src.putImageData(data,0,0);
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(canvas,left,top,right-left+1,bottom-top+1,0,0,width,height);
  const result=ctx.getImageData(0,0,width,height).data;
  let bits="";
  for(let i=3;i<result.length;i+=4) bits+=Math.round(result[i]/17).toString(16);
  return {type,w:width,h:height,bits};
}
function plateTextMask(text){
  const canvas=document.createElement("canvas");
  canvas.width=1800;canvas.height=112;
  const ctx=canvas.getContext("2d");
  ctx.font="bold 72px Arial, sans-serif";
  ctx.fillText(text,12,82,1776);
  return {...(plateMask(canvas,"text") || {type:"text",w:1,h:1,bits:"0"}),text};
}
function boardLinkEditor() {
  const field=document.createElement("label");
  field.className="dial-text";
  field.innerHTML=`Destination URL
    <input id="boardLinkInput" type="text" inputmode="url" placeholder="https://example.com"
      autocomplete="off" spellcheck="false" autocapitalize="none" aria-describedby="boardLinkHint">
    <small class="hinttext" id="boardLinkHint" aria-live="polite"></small>`;
  const input=field.querySelector("input"),hint=field.querySelector("small");
  input.value=gen.qrLink || "";
  function update() {
    const text=input.value.trim(),link=boardLink(text);
    const error=!text ? "" : !link ? "Use a full http:// or https:// address without login details." :
      link.length>256 ? "Shorten the link to 256 characters or fewer after URL encoding." : "";
    input.setAttribute("aria-invalid",String(!!error));
    hint.textContent=error || "Short links scan best. Use 2K for small chips.";
    return error ? "" : link;
  }
  update();
  input.oninput=()=>{
    const link=update();
    if(link===(gen.qrLink || "")) return;
    if(link) gen.qrLink=link;
    else delete gen.qrLink;
    genChange();
  };
  return field;
}

function plateMarkEditor(){
  const row=document.createElement("div");
  row.id="plateMarkEditor";
  row.className="field";
  row.innerHTML=`<label for="plateMarkKind">Plate mark</label>
    <select id="plateMarkKind"><option value="none">None</option><option value="bars">Three bars</option><option value="text">Text</option><option value="logo">Logo</option></select>
    <input type="text" id="plateMarkText" aria-label="Embossed text" maxlength="24" placeholder="Enter your text" hidden>
    <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden>
    <button type="button" hidden>Replace logo</button>
    <small role="status" hidden></small>`;
  const kind=row.querySelector("select"),input=row.querySelector("input[type=text]"),file=row.querySelector("input[type=file]");
  const button=row.querySelector("button"),hint=row.querySelector("small");
  const strength=$("materialDetail14");
  const current=()=>gen.plateMark?.type || (gen.detail[14]?"bars":"none");
  function display(message=""){
    kind.value=current();
    input.hidden=kind.value!=="text";
    button.hidden=kind.value!=="logo";
    strength.closest(".field").hidden=kind.value==="none";
    hint.textContent=message || (button.hidden?"":"Use transparency or a high-contrast background.");
    hint.hidden=!hint.textContent;
  }
  function change(mark,level){
    if(mark) gen.plateMark=mark;
    else delete gen.plateMark;
    gen.detail[14]=level;
    updateGenControls();
    genChange();
    historyCommit();
  }
  input.value=gen.plateMark?.text||"";
  input.oninput=()=>{
    gen.plateMark=plateTextMask(input.value);
    genChange();
  };
  input.onchange=()=>historyCommit();
  kind.onchange=()=>{
    if(kind.value==="logo"){
      kind.value=current();
      file.click();
      return;
    }
    const text=kind.value==="text";
    change(text?plateTextMask(""):null,kind.value==="none"?0:gen.detail[14]||75);
    $(text?"plateMarkText":"plateMarkKind")?.focus({preventScroll:true});
  };
  button.onclick=()=>file.click();
  file.onchange=async()=>{
    const source=file.files[0];
    if(!source)return;
    const url=URL.createObjectURL(source);
    file.value="";
    try{
      const img=new Image();
      img.src=url;
      await img.decode();
      if(!row.isConnected)return;
      const scale=Math.min(1024/img.naturalWidth,512/img.naturalHeight);
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
      const mark=plateMask(canvas,"logo");
      if(!mark)return display("No shape found. Try a transparent or high-contrast logo.");
      change(mark,gen.detail[14]||75);
    }catch{
      display("Could not read the logo. Try PNG, JPEG, WebP or SVG.");
    }finally{URL.revokeObjectURL(url);}
  };
  display();
  return row;
}

let electricalPosition = 0;
function electricalEditor() {
  const row = document.createElement("div");
  row.id = "slotEditor";
  row.className = "field";
  const arrangement = gen.detail[1];
  row.hidden = !arrangement;
  if (!arrangement) return row;
  const positions = [[],["Left","Right"],["Left","Center","Right"],["Top","Bottom"],["Top","Middle","Bottom"]][arrangement];
  const index = electricalPosition = Math.min(electricalPosition,positions.length-1);
  const layouts = surfacePatterns.electrical;
  const slot = {...gen.electricalSlots?.[index]};
  const kind = slot.kind || gen.surfacePattern;
  function refresh(focus) {
    row.replaceWith(electricalEditor());
    $(focus)?.focus({preventScroll:true});
  }
  function change(key,value) {
    if (value === "") delete slot[key];
    else slot[key] = value;
    gen.electricalSlots ??= [];
    gen.electricalSlots[index] = slot;

    genChange();
  }
  const tabs = document.createElement("div");
  tabs.className = "slot-tabs";
  tabs.setAttribute("role","group");
  tabs.setAttribute("aria-label","Select a module");
  tabs.classList.toggle("vertical",arrangement>2);
  positions.forEach((label,i)=>{
    const button = document.createElement("button");
    const profile = gen.electricalSlots?.[i]?.kind || gen.surfacePattern;
    button.type = "button";
    button.id = "slotTab"+i;
    button.setAttribute("aria-pressed",String(i===index));
    button.setAttribute("aria-label",label+" · "+layouts[profile]);
    button.title = label+" · "+layouts[profile];
    const canvas = document.createElement("canvas");
    button.append(canvas);
    if (i === index) button.append(Object.assign(document.createElement("span"),{textContent:label}));
    button.onclick = ()=>{ electricalPosition=i; refresh(button.id); };
    tabs.append(button);
  });
  function drawModules() {
    const vertical=arrangement>2, count=positions.length;
    const sample=makeElectricalSampler(gen,80*count,hexRGB(gen.base),hexRGB(gen.alt),hexRGB(gen.joint),[100,...gen.detail.slice(1)]);
    const {hw,hh,span,extent}=sample.bounds;
    const edge=vertical ? hh : hw;
    const scale=80/(edge-span*(count/2-1));
    for(const [i,canvas] of [...tabs.querySelectorAll("canvas")].entries()) {
      const lo=i===0 ? -edge : (i-count/2)*span;
      const hi=i===count-1 ? edge : (i+1-count/2)*span;
      const left=vertical ? -hw : lo, top=vertical ? lo : -hh;
      const w=canvas.width=Math.round((vertical ? 2*hw : hi-lo)*scale);
      const h=canvas.height=Math.round((vertical ? hi-lo : 2*hh)*scale);
      if(vertical) canvas.parentElement.style.width=Math.round(w*.65)+"px";
      else canvas.parentElement.style.flex=w+" 1 0";
      const ctx=canvas.getContext("2d"), pixels=ctx.createImageData(w,h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const u=.5+(left+(x+.5)/scale)/extent;
        const v=.5+(top+(y+.5)/scale)/extent;
        const z=sample(u,v,0,0,0);
        const offset=(y*w+x)*4;
        pixels.data.set(z.rgb,offset);
        pixels.data[offset+3]=255*z.alpha;
      }
      ctx.putImageData(pixels,0,0);
    }
  }
  row.drawModules = drawModules;
  drawModules();
  row.append(tabs);
  function field(label,input) {
    const line = document.createElement("label");
    line.append(label,input);
    row.append(line);
  }
  const type = document.createElement("select");
  type.id = "slotType";

  for (const [value,name] of Object.entries(layouts)) type.add(new Option(name,value));
  type.value = kind;
  type.onchange = ()=>{ change("kind",type.value); updateGenControls(); $(type.id)?.focus({preventScroll:true}); };
  const choice=document.createElement("div");
  choice.className="layout-choice";
  type.setAttribute("aria-label","Module");
  const shuffle=$("shuffleLayout").cloneNode(true);
  shuffle.removeAttribute("id");
  shuffle.title="Shuffle module";
  shuffle.setAttribute("aria-label",shuffle.title);
  shuffle.onclick=()=>{
    const kinds=Object.keys(layouts).filter(k=>k!==kind);
    type.value=kinds[Math.floor(Math.random()*kinds.length)];
    type.onchange();
  };
  choice.append(type,shuffle);
  field("Module",choice);
  if (["uk","au","rocker","cabin","stripUnit"].includes(kind)) {
    const power = document.createElement("select");
    power.add(new Option("Off","0"));
    power.add(new Option("On","1"));
    power.value = slot.on ?? gen.detail[7];
    power.onchange = ()=>change("on",+power.value);
    field("Switch",power);
  }
  if (kind !== "rocker") {
    const depth = document.createElement("input");
    depth.type = "range";
    depth.value = slot.depth ?? gen.detail[6];
    depth.oninput = ()=>change("depth",+depth.value);
    field("Recess depth",depth);
  }
  const colors = document.createElement("div");
  colors.className="slot-colors";
  for (const [key,label,fallback] of [["insert","Insert",gen.alt],["trim","Trim",gen.joint]]) {
    const wrap = document.createElement("label"), input = document.createElement("input");
    input.type="color";
    input.value=slot[key] || fallback;
    input.oninput=()=>change(key,input.value);
    wrap.append(label,input);
    colors.append(wrap);
  }
  const reset = document.createElement("button");
  reset.type="button";
  reset.textContent="Reset";
  reset.title="Restore "+layouts[gen.surfacePattern]+" and plate colors";
  reset.onclick=()=>{
    if (gen.electricalSlots) gen.electricalSlots[index]={};
    genChange();
    updateGenControls(); $("slotTab"+index)?.focus({preventScroll:true});
  };
  colors.append(reset);
  row.append(colors);
  return row;
}

function fixtureHelp(type,index,details) {
  const offset=details.length-fixtureDetails.length;
  if (index<offset) {
    if (type==="fixture") return [
      "Scales the entire fixture, including its frame. Smaller values leave more space around it.",
      "Changes height while keeping the width fixed. Lower values make a wide rectangle. At 100 the frame is square.",
      "Changes the light output of the illuminated areas. Check the Emission map to see the strength.",
      "Shifts the lamp color from cool blue through white to warm amber.",
      "Widens the frame inward. On detached fans this leaves the same amount of space around the rotor.",
      "Scales raised edges and recessed parts together. Check Height or a side-lit 3D view to see the depth."
    ][index];
    return [
      "Changes the width of the dividers or gaps between ceiling elements.",
      "Changes the depth difference between the face and the space behind it.",
      "Adjusts the surface pores or perforations in the panel.",
      "Controls how often a ceiling bay gets a light in automatic layouts.",
      "Sets overall light output before individual fixture and tube adjustments.",
      "Shifts light color from cool blue to warm amber.",
      "Controls how often an available bay gets a vent in automatic layouts.",
      "Controls how many details repeat inside each bay.",
      "Scales the height differences of the ceiling and its fittings. Inspect the Height map for depth.",
      "Varies the appearance of neighboring panels.",
      "Scales each light inside its bay. The ceiling grid stays fixed.",
      "Scales each vent inside its bay. The ceiling grid stays fixed."
    ][index];
  }
  const key=details[index][7];
  if (!key) return [
    "Changes the number of blades behind the protective grille.",
    "Widens each blade, reducing the open space between blades.",
    "Curves the blades forward or backward from the hub to the tips.",
    "Tilts the blade faces, changing their shading and height across the blade.",
    "Softens the corners at the outer end of each blade.",
    "Changes the gap between the blade tips and the housing.",
    "Turns the blades around the hub while the grille stays fixed.",
    "Sets the number of radial supports. Zero removes the protective grille.",
    "Changes the number of circular wires supported by the spokes.",
    "Thickens both the spokes and the rings of the protective grille.",
    "Turns the protective spokes independently of the blades.",
    "Changes the diameter of the hub or the center opening when only the blades are visible.",
    "Sets the number of fasteners around the center cap.",
    "Sets the number of fasteners around the outer frame.",
    "Moves the blades deeper into the housing. Inspect the Height map to see the recess."
  ][index-offset];
  return {
    fanParts:"For a game engine, place the housing and grille over the spinning blades at the same size. Include the hub on just one part. Standalone gaps are transparent.",
    tubes:"Fits this many fluorescent tubes side by side inside the fixture.",
    diameter:"Adjusts the thickness of each tube within its allotted space.",
    socket:"Extends the holders inward from both ends, shortening the visible tube.",
    bars:"Adds protective bars across the tubes. Zero removes them.",
    frost:"Softens the visible tubes behind a translucent cover.",
    reflector:"Changes the depth of the reflector behind the tubes.",
    aperture:"Changes the lit opening inside the downlight rim.",
    baffles:"Adds concentric ridges around the downlight lens.",
    cone:"Recesses the reflector around the lens.",
    panelsX:"Divides the illuminated area into columns inside one frame.",
    panelsY:"Divides the illuminated area into rows inside one frame.",
    prism:"Strengthens the fine light-scattering pattern on the lens.",
    barWidth:"Widens the light strip across its short side.",
    segments:"Divides the light strip into separate illuminated sections.",
    caps:"Extends the unlit covers at both ends of the strip.",
    lightAxis:"Sets the direction of the tubes or strip. Automatic follows the longer side of the bay.",
    lightTrim:"Widens the frame inward around the light.",
    ventTrim:"Widens the frame inward around the vent opening.",
    lightAspect:"Shortens the light vertically. At 100 it uses the full available height.",
    ventAspect:"Shortens the vent vertically. At 100 it uses the full available height.",
    slats:"Fits more parallel slats into the same opening, reducing the space per slat.",
    braces:"Adds support bars across the slats. Zero removes them.",
    ventAxis:"Changes which way the parallel slats run.",
    vanes:"Sets the number of nested vanes around the center.",
    core:"Widens the solid center, leaving less space for the surrounding vanes.",
    tilt:"Tilts the slat faces. Look for the change in shading across each slat.",
    drop:"Deepens the gaps behind the slats. Inspect the Height map to see the recess.",
    opening:"Sets how much of each repeat is open space. Higher values leave narrower slats.",
    lightScrews:"Spaces fasteners around the light frame. Zero removes them.",
    ventScrews:"Spaces fasteners around the vent frame. Zero removes them."
  }[key];
}
function materialDetailsUI() {
  ceilingControls();
  for (const key of ["waterRain","waterCaustics"]) {
    $(key).closest(".field").hidden=gen.type!=="water";
    $(key).checked=!!gen[key];
  }
  $("flowerTypeField").hidden = gen.type !== "foliage" || gen.foliageType !== "wildflower";
  $("flowerType").value = gen.flowerType || "daisy";
  const ds = materialDetails[gen.type].map((row) => row.slice());
  if (gen.type==="fixture") {
    const round=["classic","downlight","fan","roundVent"].includes(gen.surfacePattern);
    ds[0][0]=round?"Outer diameter":"Fixture size";
    ds[1][0]="Frame height";
    ds[4][0]=gen.surfacePattern==="fan" && [1,2].includes(gen.detail[ds.findIndex(d=>d[7]==="fanParts")]) ? "Rotor inset" : "Frame width";
    ds[5][0]="Surface depth";
  }
  if (gen.type === "wallpaper") {
    const names = {
      classic:["Leaf width","Vine bend","Jewel size"], botanical:["Bloom size","Petal count","Leaf width"],
      fan:["Fan height","Rib count","Inner arc"], stripe:["Band width","Rail spacing","Pinstripe width"],
      arch:["Bend height","Band width","Border spacing"], lattice:["Flower size","Lobes","Diamond width"],
      ogee:["Waist","Curve tension","Twin line spacing"], dahlia:["Bloom size","Petal count","Petal depth"],
      atomic:["Ray length","Ray count","Satellite size"], wave:["Wave height","Band width","Ripples"],
      check:["Band width","Thread density","Ink overlap"], zellige:["Star size","Points","Star depth"],
    }[gen.surfacePattern || "classic"];
    if (names) names.forEach((label,i)=>ds[7+i][0]=label);
  }
  if (gen.type === "concrete" && gen.surfacePattern === "ties") ds[5][0] = "Tie size";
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
    $("windowWall").closest("label").hidden = (!win.facade && gen.surfaceCutout) || (!!gen.wallLink && (!win.facade || !!win.facade.slab));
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
    $("doorWall").closest("label").hidden = gen.surfaceCutout || !!gen.wallLink;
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
      if (gen.type==="hardware") {
        if(i===1 && ["knob","button"].includes(gen.surfacePattern)) row.hidden=true;
        if(i===3 && ["knob","ring","button"].includes(gen.surfacePattern)) row.hidden=true;
        if(i===1 && gen.surfacePattern==="bar") label="Orientation";
        if(i===2 && ["knob","button"].includes(gen.surfacePattern)) label="Diameter";
      }
      if (gen.type === "electrical") {
        const choices = {
          1: ["Single", "Double horizontal", "Triple horizontal", "Double vertical", "Triple vertical"],
          2: ["Satin plastic", "Gloss plastic", "Brushed metal", "Polished metal"],
          5: ["Concealed", "Slotted", "Cross head"],
          7: ["Off", "On"],
        }[i];
        if ([8,9,10,11,12].includes(i)) {
          const n=[1,2,3,2,3][gen.detail[1]];
          row.hidden=Array.from({length:n},(_,j)=>n>1 && gen.electricalSlots?.[j]?.kind || gen.surfacePattern)
            .every(k=>["rocker","data","usb"].includes(k));
        }
        if (i === 7) row.hidden = !!gen.detail[1] || !["uk","au","rocker","cabin","stripUnit"].includes(gen.surfacePattern);
        if (i === 6) row.hidden = !!gen.detail[1] || gen.surfacePattern === "rocker";
        if (choices) {
          const select = document.createElement("select");
          select.id = lab.htmlFor = "materialDetail" + i;
          lab.textContent = label;
          choices.forEach((name, j) => select.add(new Option(name, j)));
          select.value = gen.detail[i];
          select.onchange = () => {
            gen.detail[i] = +select.value;
            if (i === 1) updateGenControls();
            genChange();
          };
          row.append(lab, select);
          return row;
        }
      }
      if (gen.type === "wallpaper") {
        if (i === 12) {
          const select=document.createElement("select");
          select.id=lab.htmlFor="materialDetail12";
          lab.textContent=label;
          ["None","Rosette","Diamond","Sun","Four leaves","Pearl"].forEach((name,j)=>select.add(new Option(name,j)));
          select.value=gen.detail[i];
          select.onchange=()=>{gen.detail[i]=+select.value; updateGenControls(); genChange();};
          row.append(lab,select);
          return row;
        }
        if ((i>12 && i<16) || (i===11 && gen.surfacePattern==="stripe")) row.hidden=!gen.detail[12];
      }
      const mechanical = gen.type === "mechanical";
      if (mechanical) {
        const names = {
          ...Object.fromEntries(Object.keys(boardLayouts).map(key=>[key,["Trace width","Trace density"]])),
          classic:["Slat width","Slats"], heatsink:["Fin width","Fins"],
          pipes:["Pipe diameter","Collar density"], cables:["Cable diameter","Cables"],
          electronic:["Chip width","Pins per side"], machinery:["Vent width","Vent slots"],
          gear:["Tooth depth","Tooth pairs","Rotation"], turbine:["Vane width","Vanes","Rotation"],
          gauge:["Needle width","Major divisions","Reading"], breaker:["Switch width","Switches","Active share"],
          honeycomb:["Opening size","Cells across"],
          console:["Part width","Switches","Reading"],
          powerRack:["Part width","Switches","Reading"],
          driveBay:["Part width","Switches","Reading"],
        }[gen.surfacePattern];
        if (gen.surfacePattern.startsWith("pcb")) label=({2:"Mounting holes",3:"Contact shadows",6:"Package size",7:"Surface grain",12:"Passive density"})[i] || label;
        if (i === 0) label = names[0];
        if (i === 4) label = names[1];
        if (i === 11) label = names[2] || label;
        if (i === 9 || i === 16 || i === 17 || i === 19) {
          const select = document.createElement("select");
          select.id = lab.htmlFor = "materialDetail"+i;
          lab.textContent = label;
          if(i===19) select.title="Print product links on chips and RF shields. Use large components and 2K for easier scanning.";
          const choices=i===19 ? ["Alternate products","CrowTex","CrowPSX","Off","Custom link"] : i===9 ? ["Original","Quarter turn"] : i===17 ? ["Layout default","Rectangle","Rounded","Chamfered","Side notches","Stepped","Slotted"] : gaugeUnits;
          choices.forEach((name,j)=>select.add(new Option(name,j)));
          select.value = gen.detail[i];
          select.onchange = () => {
            const previous=gen.detail[i];
            gen.detail[i] = +select.value;
            if (i===17 || i===19) materialDetailsUI();
            if (i===16) {
              if (+select.value===customDialUnit) {
                const fallback=gen.surfacePattern==="powerRack"?7:gen.surfacePattern==="driveBay"?4:2;
                gen.dialRange ??= dialRanges[previous || fallback].slice();
              } else delete gen.dialRange;
              materialDetailsUI();
            }
            genChange();
          };
          row.hidden = !detailLayouts.mechanical[i].includes(gen.surfacePattern) ||
            (i===16 && !!gen.panelPlan && !gen.panelPlan.some(([part])=>part==="gauge"));
          row.append(lab,select);
          if (i===19 && !row.hidden && gen.detail[19]===4) row.append(boardLinkEditor());
          if (i===16 && !row.hidden) {
            if (gen.detail[16]===customDialUnit) row.append(dialTextEditor(gen.dialText,text=>{
              gen.dialText=text;
              genChange();
            }));
            const auto=gen.surfacePattern==="powerRack"?7:gen.surfacePattern==="driveBay"?4:2;
            if (gen.surfacePattern==="console" && !gen.detail[16]) {
              const hint=document.createElement("small");
              hint.className="hinttext";
              hint.style.gridColumn="1 / -1";
              hint.textContent="Automatic scales vary by gauge. Choose a unit here or edit a gauge in Arrange panel.";
              row.append(hint);
            } else row.append(dialRangeEditor(dialRanges[gen.detail[16] || auto],gen.dialRange,next=>{
              if (next) gen.dialRange=next;
              else delete gen.dialRange;
              genChange();
            },[dialBands,gen.dialBands,next=>{
              if (next) gen.dialBands=next;
              else delete gen.dialBands;
              genChange();
            }]));
          }
          return row;
        }
      }
      const fixtureControl = (gen.type === "fixture" || gen.type === "ceiling") && i >= ds.length - fixtureDetails.length;
      const fixtureStart = ds.length - fixtureDetails.length;
      if (fixtureControl) {
        const [, , , , , part, kinds = ["fan"], key, options] = ds[i];
        const standalone = gen.type === "fixture";
        const kind = gen.surfacePattern === "classic" ? "downlight" : gen.surfacePattern;
        if (key==="opening") label="Gap width";
        if (key==="drop") label="Recess depth";
        if (key==="tilt" && standalone && kind==="grille") label="Slat angle";
        if (standalone) row.hidden = !kinds.includes(kind);
        else {
          const light = gen.ceilingLight === "ledTile" ? "ledTile" : gen.ceilingLight.replace(/Tile$/, "");
          const vent = gen.ceilingVent.replace(/Tile$/, "");
          row.hidden = !kinds.includes(light) && !kinds.includes(vent);
          if (key === "lightAspect" && gen.ceilingLight.endsWith("Tile")) row.hidden = true;
          if (key === "ventAspect" && gen.ceilingVent.endsWith("Tile")) row.hidden = true;
        }
        if (standalone && part === "Mount" && /Trim|Aspect/.test(key)) row.hidden = true;
        if (i > fixtureStart + 7 && i <= fixtureStart + 10 && !gen.detail[fixtureStart + 7]) row.hidden = true;
        if (i === fixtureStart + 7) label = "Spokes (0 = off)";
        const parts = gen.detail[ds.findIndex(d => d[7] === "fanParts")];
        const j = i - fixtureStart;
        if (parts >= 3) {
          if (j < 7 || j === 14 || (parts === 3 && j === 12)) row.hidden = true;
          if (parts === 3 && j === 11) label = "Ring clearance";
        } else if (parts) {
          if (part === "Grille" || j === 13 || j === 14 || (parts === 2 && j === 12)) row.hidden = true;
          if (parts === 2 && j === 11) label = "Center opening";
          if (key === "ventTrim" && gen.ceilingVent?.startsWith("fan")) label = "Rotor inset";
        }
        if (key === "fanParts") row.style.order = "-1";
        if (options) {
          const select = document.createElement("select");
          select.id = lab.htmlFor = "materialDetail" + i;
          lab.textContent = label;
          lab.title=fixtureHelp(gen.type,i,ds);
          select.setAttribute("aria-description",lab.title);
          options.forEach((name, value) => select.add(new Option(name, value)));
          select.value = gen.detail[i];
          select.onchange = () => {
            gen.detail[i] = +select.value;
            if (key === "fanParts") updateGenControls();
            genChange();
          };
          row.append(lab, select);
          return row;
        }
      }
      if (gen.type === "ceiling") {
        const style = gen.surfacePattern;
        if ([3,4,5,10].includes(i)) row.hidden=gen.ceilingLight==="none" || (i===3 && !!gen.ceilingPlan) || (i===10 && gen.ceilingLight.endsWith("Tile"));
        if ([6,11].includes(i)) row.hidden=gen.ceilingVent==="none" || (i===6 && !!gen.ceilingPlan) || (i===11 && gen.ceilingVent.endsWith("Tile"));
        const slats = ["woodslats", "linear"].includes(style);
        if (i === 0) label = slats ? "Slat gap" : style === "coffer" ? "Beam width" : "Grid thickness";
        if (i === 1) label = slats || ["coffer", "openCell"].includes(style) ? "Cavity depth" : "Panel recess";
        if (i === 2 && style === "perforated") label = "Hole diameter";
        if (i === 7) label = slats ? "Slats per bay" : style === "downlight" ? "Light diameter" : "Hole density";
      }
      if (gen.type==="metal") {
        const p=gen.surfacePattern;
        if(i===9) label=({welded:"Weld ripples",ribbed:"Seam width",boxRib:"Rib width",corrugated:"Flute shape",
          perforated:"Hole diameter",tread:"Tread width",fiveBar:"Bar width"})[p] || label;
        if(i===6) label=({galvanized:"Spangle scale",hammered:"Dimple scale",turned:"Groove density",perlage:"Groove density"})[p] || "Brush density";
      }
      const allowedLayouts = detailLayouts[gen.type]?.[i];
      if (allowedLayouts) row.hidden = !allowedLayouts.includes(gen.surfacePattern || "classic");
      if (mechanical && i===18 && (gen.detail[17]===1 || (!gen.detail[17] && ["pcbDesktop","pcbCustom"].includes(gen.surfacePattern)))) row.hidden=true;
      if (mechanical && gen.panelPlan && !gen.surfacePattern.startsWith("pcb")) {
        const requires = {
          4:["breaker"],10:["breaker","machinery","electronic"],11:["gear","gauge","turbine"],
          13:["loom","cables"],14:["classic"],15:["breaker"],
        }[i];
        if (requires && !gen.panelPlan.some(([part])=>requires.includes(part))) row.hidden=true;
        if (i===11 && !gen.panelPlan.some(([part])=>part==="gauge")) label="Rotation";
      }
      if (gen.type === "fabric") {
        const pattern = gen.surfacePattern,
          kind = fabricLayout(pattern),
          design=kind==="curtain"?curtainDesign(pattern,gen.detail):0,
          lace = pattern==="lace" || design===1;
        if (kind==="curtain" && (i===24 || i===25)) {
          const select=document.createElement("select");
          select.id=lab.htmlFor="materialDetail"+i;
          lab.textContent=label;
          const options=i===24?["Cotton","Linen","Velvet","Satin"]:
            ["Layout default","Lace","Pinstripes","Swiss dots","Damask","Flowering vine","Ogee","Plain"];
          options.forEach((name,index)=>select.add(new Option(name,index)));
          select.value=gen.detail[i];
          select.onchange=()=>{gen.detail[i]=+select.value;updateGenControls();genChange();};
          row.append(lab,select);
          return row;
        }
        if (i === 4)
          row.hidden =
            kind === "weave" || (kind === "curtain" && !design);
        if (i === 5) row.hidden = !lace;
        if (i >= 6 && i <= 10)
          row.hidden =
            kind !== "curtain" ||
            (i === 8 && pattern !== "drawnCurtains") ||
            (i === 9 && (!gen.surfaceCutout || !fabricIsSheer(pattern))) ||
            (i === 10 && gen.curtainEdges === "tile");
        if (i >= patternMetalSlots.fabric) {
          const first = i === patternMetalSlots.fabric;
          const second = i === patternMetalSlots.fabric + 1;
          if (first && kind === "weave") label = "Yarn";
          if (first && kind === "curtain") {
            label = "Embroidery";
            row.hidden = !design;
          }
          if (second) {
            if (kind === "rug") label = "Border thread";
            if (kind === "curtain") row.hidden = gen.curtainEdges === "tile";
            if (kind === "pattern" || kind === "weave") row.hidden = true;
          }
          if (kind === "curtain" && !design && gen.curtainEdges === "tile") row.hidden = true;
        } else if (i>=22) row.hidden=kind!=="curtain" || (i===28 && !design) ||
          ((i===26 || i===27) && pattern!=="drawnCurtains") || (i===27 && gen.curtainEdges==="tile");
        else if (i >= 11)
          row.hidden =
            kind !== "rug" ||
            (i === 12 && pattern !== "persianMedallion") ||
            (i === 17 && !gen.detail[16]) ||
            ([19, 20].includes(i) && !gen.detail[18]);
      }
      if (gen.surfacePattern?.startsWith("camo")) {
        row.hidden=i>=4;
        if (i<4) label=["Patch size","Stretch","Breakup","Dark coverage"][i];
      }
      if (gen.type === "marble" && gen.surfacePattern === "terrazzo" && i === patternMetalSlots.marble)
        label = "Chips";
      if (gen.type === "panel" && ["ribbed", "batten"].includes(gen.surfacePattern) && i === patternMetalSlots.panel + 1)
        row.hidden = true;
      if (gen.type === "panel" && i === patternMetalSlots.panel)
        label = ({ribbed:"Ribs",batten:"Battens",slats:"Slat edges"})[gen.surfacePattern] || "Trim";
      if (gen.type === "panel" && i === 4 && gen.surfacePattern === "ribbed") label = "Rib width";
      if (gen.type === "brick" && i === 0 && ["stack", "basket", "flemish", "herringbone", "english"].includes(gen.surfacePattern))
        row.hidden = true;
      if (gen.type === "wood") {
        const p = gen.surfacePattern;
        if ([4, 5].includes(i) && ["basket", "chevron", "herringbone", "endgrain"].includes(p)) row.hidden = true;
        if ([5, 11].includes(i) && (p === "lap" || (gen.rows === 1 && !["basket", "herringbone"].includes(p))))
          row.hidden = true;
        if (p === "endgrain" && [1, 2, 9, 10, 11, 12].includes(i)) row.hidden = true;
      }
      if (gen.type === "flat") {
        if (i === 0 && (gen.surfacePattern === "gradient" || (gen.surfacePattern === "classic" && !gen.detail[1])))
          row.hidden = true;
        if (i === 0 && gen.surfacePattern === "bands") label = "Band count";
        if (i === 0 && gen.surfacePattern === "marbled") label = "Vein frequency";
        if (i === 1 && gen.surfacePattern !== "classic" && !gen.surfacePattern.startsWith("camo")) label = "Contrast";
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
      if (gen.type === "water") {
        const p = gen.surfacePattern;
        if (i === 14 && p === "eddy") lab.textContent = "Swirl";
        if ([10,11].includes(i) && !gen.waterCaustics || [12,13,15].includes(i) && !gen.waterRain ||
            i === 14 && !["surf","rapids","eddy"].includes(p)) row.hidden=true;
      }
      const lobes = (win || pane) && panelIndex === 25,
        repeats = (gen.type === "glass" || door) && panelIndex === 15;
      input.min = lobes ? 4 : repeats ? 1 : 0;
      input.max = gen.type === "water" && i === 4 ? 360 : lobes ? 12 : repeats ? 6 : (win || pane) && panelIndex === 20 ? 400 : 100;
      if (fixtureControl || (mechanical && [4,13,14].includes(i))) {
        input.min = ds[i][2];
        input.max = ds[i][3];
      }
      input.value = gen.detail[i];
      const unit = lobes || repeats || (mechanical && [4,13,14].includes(i)) ? "" : gen.type === "fabric" && i === 19 ? "°" : "%";
      const printCount=wallpaperCount(input);
      if(printCount) {
        [input.min,input.max,input.step]=printCount;
        input.value=wallpaperCountDisplay(printCount,gen.detail[i]);
      }
      const mushroomCount = gen.type === "foliage" && gen.foliageType === "mushrooms" && i === 0;
      if (mushroomCount) {
        input.min = 1;
        input.max = 15;
        input.value = mushroomDisplay(gen.detail[i]);
      }
      const readout = () =>
        gen.type === "water" && i === 4 ? input.value + "°" : fixtureControl ? input.value + ds[i][4] : mushroomCount || printCount ? input.value : unit === "°" ? Math.round(+input.value * 1.8) + unit : input.value + unit;
      out.textContent = readout();
      input.setAttribute("aria-label", lab.textContent);
      input.addEventListener("input", () => {
        gen.detail[i] = storedSliderValue(input, +input.value);
        if (fixtureControl && i === fixtureStart + 7) {
          for (let j = i + 1; j <= i + 3; j++)
            $("materialDetail" + j).closest(".field").hidden = !gen.detail[i];
          syncDesignParts(gen.type);
        }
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
      if (gen.type==="fixture" || gen.type==="ceiling") {
        input.dataset.help=fixtureHelp(gen.type,i,ds) || "";
        if (/depth|relief|recess/i.test(lab.textContent)) input.dataset.exampleMap="height";
        if (input.dataset.help) input.setAttribute("aria-description",input.dataset.help);
      }
      input.dataset.unit=fixtureControl ? ds[i][4] : mushroomCount || printCount ? "" :
        gen.type==="water" && i===4 ? "°" : unit==="°" ? "" : unit;
      bindSettingHelp(input,lab,"detail");
      group.append(input, out);
      row.append(lab, group);
      return row;
    }),
  );
  if (gen.type === "fabric" && fabricLayout(gen.surfacePattern) === "rug") {
    $("materialDetail13").closest(".field").after($("materialDetail21").closest(".field"));
  }
  if (gen.type === "road") $("materialDetailControls").append(roadControl("wear"), roadControl("grain"));
  if (gen.type === "electrical") {
    $("materialDetail1").closest(".field").after(electricalEditor());
    $("materialDetail14").closest(".field").before(plateMarkEditor());
  }
  updateDialReading();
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
  leather: { cols: ["stitched", ...quiltedLeather], rows: ["stitched", ...quiltedLeather] },
  rubber: { cols: ["classic", "tire", "mat"], rows: ["classic", "tire"] },
  plastic: { cols: ["classic", "ribbed"], rows: ["classic"] },
  paper: { cols: ["wallpaper", "corrugated"], rows: ["wallpaper"] },
};
const repeatingSurfaces = new Set([
  "cane", "upholstery",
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
  if (type === "wallpaper") return axis === "cols" || layout !== "stripe" || !!gen.detail[12];
  if (type === "concrete") return ["slabs","ties"].includes(layout) || (axis === "cols" && layout === "fluted") || (axis === "rows" && layout === "boardform");
  if (type==="metal") return ["classic","bolted","stagger","welded","tread","fiveBar","perforated","turned","perlage"].includes(layout) ||
    (axis==="cols" && ["boxRib","corrugated","ribbed"].includes(layout));
  if (type === "panel" && ["slats", "ribbed", "batten"].includes(layout)) return axis === "cols";
  if (type === "brick" && layout === "herringbone") return axis === "cols";
  if (
    axis === "rows" &&
    ["brick", "checker", "tile"].includes(type) && layout === "basket"
  )
    return false;
  const layouts = repeatLayouts[type];
  return layouts ? (layouts[axis]?.includes(layout) ?? true) : repeatingSurfaces.has(type);
}

function syncFabricDesign(kind, pattern) {
  const controls = $("fabricDesign"),
    narrow = pattern==="pinstripe" || (kind==="curtain" && curtainDesign(pattern,gen.detail)===2);
  const repeats = kind === "pattern",
    rug = kind === "rug";
  const printCurtain = kind === "curtain" && !!curtainDesign(pattern,gen.detail);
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
  syncSurfaceFinish();
  $("materialType").value = gen.type;
  $("genSeed").value = gen.seed;
  const layouts =
    gen.type === "decal"
      ? Object.fromEntries(
          decalGroups[decalGroupKey(gen.surfacePattern)].patterns.map((k) => [k, surfacePatterns.decal[k]]),
        )
      : surfacePatterns[gen.type];
  $("surfacePatternField").hidden = !layouts || (gen.type==="electrical" && !!gen.detail[1]);
  $("editPanel").textContent=gen.type==="mechanical" && gen.surfacePattern.startsWith("pcb")?"Arrange board":"Arrange panel";
  $("editPanel").hidden = gen.type!=="mechanical" || !Object.hasOwn(mechanicalPanels,gen.surfacePattern);
  $("surfacePattern").replaceChildren(...Object.entries(layouts || {}).map(([k, label]) => new Option(label, k)));
  const facade = gen.type === "window" ? facadeProfile(gen.surfacePattern) : null;
  $("surfacePattern").value = gen.surfacePattern || "classic";
  $("shuffleLayout").hidden = $("surfacePattern").options.length<2;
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
    structuredConcrete = gen.type === "concrete" && ["slabs", "boardform", "ties"].includes(gen.surfacePattern),
    flat =
      ["concrete", "asphalt", "road", "dirt", "grass", "leaves", "foliage", "flat"].includes(gen.type) &&
      !structuredConcrete,
    terrain = ["grass", "leaves"].includes(gen.type),
    road = gen.type === "road",
    cutoutSurface =
      (gen.type === "mechanical" && (["classic","honeycomb","turbine"].includes(gen.surfacePattern) || gen.surfacePattern.startsWith("pcb"))) ||
      ["cane", "fence", "glass", "window", "door", "plastic", "decal"].includes(gen.type) ||
      fabric === "curtain" ||
      fabric === "rug" ||
      (gen.type === "fabric" && gen.surfacePattern === "lace");
  $("grassStyleField").hidden = gen.type !== "grass";
  $("grassStyle").value = gen.grassStyle || "natural";
  $("leafShapeField").hidden = gen.type !== "leaves";
  $("leafShape").value = gen.leafShape || "mixed";
  $("foliageTypeField").hidden = gen.type !== "foliage";
  $("foliageType").value = gen.foliageType || "grass";
  const mounts=gen.type==="mechanical" && mechanicalMounts[gen.surfacePattern];
  $("mountingField").hidden=!mounts;
  if (mounts) {
    const select=$("mechanicalMount");
    if (select.dataset.layout!==gen.surfacePattern) {
      select.dataset.layout=gen.surfacePattern;
      select.replaceChildren(new Option("Panel","panel"), ...Object.entries(mounts).map(([v,label])=>new Option(label,v)));
    }
    select.value=gen.mounting || "panel";
  }
  $("cutoutModeField").hidden = (gen.surfacePattern==="turbine" && gen.mounting==="bare") || !!connectionEdit?.wall || !!facade || (!road && !terrain && !cutoutSurface);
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
  syncWallConnection(showWall);
  $("openingWallMaterialField").hidden = !showWall || !!gen.wallLink;
  $("openingWallMaterial").value = wallMaterial;
  document.querySelector('label[for="openingWallMaterial"]').textContent = facade?.slab
    ? "Slab cover material"
    : "Wall material";
  for (const [id, label] of [
    ["wallScale", "Wall scale"],
    ["wallRelief", "Wall relief"],
  ]) {
    const input = $(id);
    input.closest(".field").hidden = !showWall || !!gen.wallLink || wallMaterial === "smooth";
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
      !["classic","stagger","welded","bolted"].includes(gen.surfacePattern)) ||
    (gen.type === "panel" && ["ribbed", "batten"].includes(gen.surfacePattern));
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
  if (gen.type === "electrical") {
    $("genBaseLabel").textContent = "Plate";
    $("genAltLabel").textContent = "Insert";
    $("genJointLabel").textContent = "Trim";
  }
  if (gen.type === "hardware") {
    $("genBaseLabel").textContent = "Mount";
    $("genAltLabel").textContent = "Grip";
    $("genJointLabel").textContent = "Fittings";
  }
  if (gen.type === "wallpaper") {
    $("genBaseLabel").textContent = "Paper";
    $("genAltLabel").textContent = "Ink";
    $("genJointLabel").textContent = "Accent";
  }
  if (gen.type === "plaster" || gen.type === "concrete") {
    const substrate = ["exposed","peeling","spalled"].includes(gen.surfacePattern);
    $("genjoint").closest("label").hidden = !substrate && !structuredConcrete;
    $("genJointLabel").textContent = substrate ? (gen.surfacePattern==="exposed" ? "Brick" : "Undercoat") : "Joints";
  }
  if (gen.type === "mechanical") {
    $("genAltLabel").textContent = "Accent";
    $("genJointLabel").textContent = "Recess";
    $("cutoutModeText").textContent = gen.surfacePattern.startsWith("pcb") ? "Board cutout" : "Open gaps";
  }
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
      ? "Choose Plane for height displacement or Crossed foliage cards for grass in 3D Settings."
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
  if (gen.type==="metal") {
    $("genjoint").closest("label").hidden=continuousRibs;
    $("genJointLabel").textContent="Seams";
    $("genAltLabel").textContent="Alloy tint";
  }
  if (gen.type==="water") {
    $("genBaseLabel").textContent="Shallows";
    $("genAltLabel").textContent="Depth";
    $("genJointLabel").textContent="Foam & light";
  }
  document.querySelector('label[for="genwear"]').textContent=gen.type==="water"?"Depth variation":"Weathering";
  document.querySelector('label[for="gengrain"]').textContent=gen.type==="water"?"Fine ripples":"Surface grain";
  $("genResume").hidden = genActive;
  $("genwear").closest(".field").hidden = ["road", "window", "decal"].includes(gen.type);
  $("gengrain").closest(".field").hidden = ["road", "window"].includes(gen.type);
  const camoPrint=gen.surfacePattern?.startsWith("camo");
  for (const [i,id] of ["camo4","camo5","camo6"].entries()) {
    const count=gen.surfacePattern==="camoDesert"?6:gen.surfacePattern==="camoFleck"?5:4;
    $(id).closest("label").hidden=!camoPrint || i+4>count;
    $(id).value=gen[id] || ["#23231c","#879357","#f2e0c0"][i];
  }
  $("camo5Label").textContent=gen.surfacePattern==="camoDesert"?"Shadow":"Flecks";
  if (camoPrint) {
    $("genjoint").closest("label").hidden=false;
    $("genBaseLabel").textContent="Ground";
    $("genAltLabel").textContent="Field";
    $("genJointLabel").textContent="Patches";
    $("genPatternHint").textContent="";
    if (gen.type==="flat")
      $("genwear").closest(".field").hidden=$("gengrain").closest(".field").hidden=true;
  }
  $("genPatternHint").hidden = gen.type !== "glass" && !$("genPatternHint").textContent;
  updateRoadUI();
  materialDetailsUI();
  syncSettingHelp("surface");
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
  if (!gen.layers[i] || gen.layers.length >= MAX_SURFACE_LAYERS) return;
  historyCommit();
  const current = gen.layers[i];
  gen.layers.splice(i + 1, 0, {
    ...current,
    ...(current.link ? {link:structuredClone(current.link)} : {}),
    id: ++layerSerial,
    maskSeed: current.maskSeed ?? current.id,
    name: (current.name + " copy").slice(0, 36),
  });
  if (open) openLayer(i + 1, layerPage);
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
