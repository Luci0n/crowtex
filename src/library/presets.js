"use strict";

// Hand-authored generator recipes. Each starts from material defaults and
// deliberately sets color, construction, aging and optional surface layers.
const recipe = (name, base, alt, joint, cols, rows, gap, wear, grain, detail, extra = {}) => ({
  name,
  settings: { base, alt, joint, cols, rows, gap, wear, grain, detail, ...extra },
});
const presetLayer = (type, color, opacity, scale, coverage = 55) => ({
  type,
  color,
  opacity,
  scale,
  coverage,
  enabled: true,
  ...(type === "scratches" ? { pattern: "directional" } : {}),
});
const builtinMaterials = {
  brick: [
    recipe("Old red brick", "#ad6f50", "#704633", "#938774", 4, 8, 7, 48, 42, [50, 45, 65, 70]),
    recipe("Painted white brick", "#c8c5b9", "#a19d8b", "#66645a", 5, 10, 5, 19, 20, [50, 18, 42, 25]),
    recipe("Dark clinker", "#694641", "#392c2b", "#302b29", 4, 8, 5, 35, 50, [50, 33, 72, 85]),
    recipe("Mossy masonry", "#a46142", "#634235", "#887e69", 4, 8, 8, 54, 46, [50, 42, 64, 70, 32, 28, 45, 21, 9], {
      layers: [presetLayer("moss", "#565e37", 65, 6, 53)],
    }),
  ],
  wood: [
    recipe("Oak floorboards", "#b58a55", "#76512f", "#443421", 7, 3, 2, 22, 55, [58, 36, 20, 55]),
    recipe("Weathered fence", "#8c897a", "#5c5547", "#36332e", 8, 1, 4, 78, 78, [73, 70, 68, 78]),
    recipe("Dark walnut", "#76533b", "#3b291e", "#28211c", 6, 2, 2, 15, 48, [62, 35, 16, 72]),
    recipe("Pale pine", "#c1a37b", "#9a7547", "#766247", 5, 2, 2, 18, 48, [48, 75, 19, 53]),
  ],
  panel: [
    recipe("Industrial green", "#717f6b", "#46574b", "#33392f", 3, 3, 4, 32, 20, [60, 42, 42, 50]),
    recipe("Laboratory enamel", "#c9cbc2", "#a1a9a3", "#515853", 4, 4, 3, 8, 8, [45, 28, 8, 10]),
    recipe("Dark sci-fi plating", "#485563", "#252d35", "#161d25", 4, 3, 5, 22, 22, [75, 55, 20, 65]),
    recipe("Peeling painted panels", "#9d8362", "#66584a", "#48423a", 3, 3, 5, 70, 35, [48, 35, 85, 35], {
      layers: [presetLayer("peel", "#785843", 55, 12, 45)],
    }),
  ],
  metal: [
    recipe("Brushed steel", "#9ba4a9", "#596269", "#393f42", 4, 4, 3, 12, 38, [78, 36, 6, 15]),
    recipe("Rusty iron", "#77716a", "#403d38", "#2c2824", 3, 4, 4, 80, 76, [38, 66, 90, 68], {
      layers: [presetLayer("rust", "#95613d", 52, 10, 55)],
    }),
    recipe("Blackened steel", "#474c50", "#25292c", "#171a1c", 4, 4, 3, 32, 32, [52, 80, 13, 28, 41, 97, 48, 52, 55, 47]),
    recipe("Aluminum sheet", "#c5c7c4", "#858f94", "#535b60", 2, 3, 2, 8, 15, [90, 15, 0, 10, 30, 98, 42, 30, 49, 23]),
    recipe("Polished stainless steel", "#d5dde1", "#a8b3bd", "#6c7781", 1, 1, 0, 4, 10, [14, 0, 0, 13,8,100,58,0,0,0,6], {
      surfacePattern: "polished",
    }),
    recipe("Brushed aluminum", "#b6c0c6", "#8796a3", "#626b73", 1, 1, 0, 8, 17, [75, 0, 0, 14], {
      surfacePattern: "brushed",
    }),
    recipe("Polished brass", "#e7bf72", "#ab743c", "#795027", 1, 1, 0, 6, 10, [20, 0, 2, 13,12,100,64,0,0,0,8], {
      surfacePattern: "polished",
    }),
    recipe("Hammered copper", "#c78b67", "#944d37", "#6b3a2f", 1, 1, 0, 18, 18, [32, 0, 12, 40], {
      surfacePattern: "hammered",
    }),
  ],
  concrete: [
    recipe("Cast concrete", "#a49f96", "#757670", "#55534d", 1, 1, 0, 39, 47, [52, 62, 9, 32, 63]),
    recipe("Weathered bunker", "#81877d", "#50594e", "#434a43", 1, 2, 1, 45, 45, [66, 61, 27, 49, 73], {
      layers: [presetLayer("water", "#4d5648", 16, 11, 34)],
    }),
    recipe("Pitted cement", "#a29c8d", "#6e6557", "#554e45", 1, 1, 0, 28, 47, [68, 58, 14, 24, 74]),
    recipe("Fine plaster", "#b6b3a9", "#8c887b", "#615d54", 3, 3, 2, 18, 25, [31, 30, 9, 26]),
  ],
  asphalt: [
    recipe("Fresh asphalt", "#45494b", "#292c2e", "#242729", 1, 1, 0, 12, 66, [28, 68, 5, 8]),
    recipe("Faded road", "#777977", "#525552", "#353936", 1, 1, 0, 70, 75, [48, 70, 60, 75]),
    recipe("Coarse gravel asphalt", "#64635c", "#363b39", "#2a2d29", 1, 1, 0, 47, 92, [88, 88, 20, 35]),
    recipe("Cracked parking lot", "#555750", "#343930", "#262922", 1, 1, 0, 86, 75, [45, 66, 94, 82], {
      layers: [presetLayer("cracks", "#262a25", 58, 5, 40)],
    }),
  ],
  road: [
    recipe("Center dashed line", "#525658", "#e0c86a", "#e4e1d5", 2, 4, 0, 28, 48, [32, 50, 22, 16], {
      roadLayout: "dashed",
      roadCount: 3,
      roadWidth: 3.2,
      roadColorMode: "custom",
    }),
    recipe("Two-lane highway", "#464a4b", "#ddc264", "#e4e1d5", 2, 4, 0, 35, 58, [36, 58, 30, 20], {
      roadLayout: "twoLane",
      roadWidth: 2.6,
      roadCount: 3,
      roadSpacing: 12,
    }),
    recipe("Zebra crossing", "#4d5050", "#e4e1d5", "#e4e1d5", 2, 4, 0, 32, 52, [32, 50, 25, 16], {
      roadLayout: "crosswalk",
      roadCount: 7,
      roadSize: 53,
      roadStripeWidth: 50,
      roadRepeat: true,
      roadFullSpan: false,
    }),
    recipe("Double yellow", "#494d4e", "#ddc264", "#e4e1d5", 2, 4, 0, 25, 50, [32, 50, 20, 16], {
      roadLayout: "doubleSolid",
      roadWidth: 2.6,
      roadSpacing: 5,
    }),
    recipe("Parking bays", "#555756", "#e4e1d5", "#e4e1d5", 2, 4, 0, 36, 58, [32, 50, 40, 24], {
      roadLayout: "parking",
      roadCount: 4,
      roadSize: 54,
      roadWidth: 1.6,
    }),
    recipe("Hatched island decal", "#505355", "#e4e1d5", "#e4e1d5", 2, 4, 0, 24, 38, [32, 50, 12, 15], {
      roadLayout: "hatch",
      roadCount: 5,
      roadWidth: 3,
      roadSize: 100,
      roadRepeat: true,
      roadFullSpan: true,
      roadCutout: true,
    }),
    recipe("Turn arrow decal", "#505355", "#e4e1d5", "#e4e1d5", 2, 4, 0, 10, 32, [32, 50, 8, 10], {
      roadLayout: "left",
      roadSize: 82,
      roadWidth: 3.6,
      roadCutout: true,
    }),
  ],
  cobble: [
    recipe("Old European street", "#8d877c", "#555951", "#3e4039", 7, 10, 10, 55, 48, [82, 55, 72, 18]),
    recipe("Rounded river stones", "#8d9286", "#586861", "#454b43", 5, 6, 16, 35, 35, [95, 85, 80, 12]),
    recipe("Granite setts", "#96938d", "#68675e", "#4b4841", 8, 10, 7, 45, 55, [24, 20, 54, 8]),
    recipe("Mossy cobbles", "#8c8a70", "#535c44", "#3b432d", 7, 8, 12, 76, 63, [78, 65, 72, 78], {
      layers: [presetLayer("moss", "#59683d", 42, 9)],
    }),
  ],
  tile: [
    recipe("White subway", "#d5d4c9", "#aaa99e", "#6d6c62", 4, 8, 4, 12, 12, [20, 25, 8, 12]),
    recipe("Hospital green", "#a1b19b", "#617d69", "#454d42", 6, 6, 5, 32, 22, [35, 35, 28, 40]),
    recipe("Terracotta floor", "#b87c5a", "#764f3c", "#615042", 5, 5, 5, 42, 42, [66, 35, 48, 42]),
    recipe("Dark glazed ceramic", "#3d4c58", "#222d39", "#171e26", 5, 5, 3, 8, 10, [25, 44, 8, 10]),
  ],
  stone: [
    recipe("Sandstone ashlar", "#b7a58a", "#817057", "#625746", 4, 6, 6, 50, 50, [34, 28, 60, 55]),
    recipe("Dungeon blocks", "#73786d", "#444a43", "#30362e", 3, 4, 8, 75, 65, [66, 68, 85, 30]),
    recipe("Rough limestone", "#a29f87", "#696e5d", "#515448", 4, 4, 10, 45, 58, [85, 55, 72, 28]),
    recipe("Dark basalt", "#5c6062", "#303738", "#262b2b", 4, 6, 5, 55, 56, [40, 60, 58, 15]),
  ],
  dirt: [
    recipe("Dry trail", "#a58762", "#6b573e", "#53442f", 1, 1, 0, 55, 63, [45, 30, 60, 5]),
    recipe("Forest soil", "#67543a", "#3b3524", "#30271d", 1, 1, 0, 75, 80, [42, 35, 80, 48]),
    recipe("Wet mud", "#615647", "#38352b", "#332e25", 1, 1, 0, 80, 46, [24, 12, 70, 92]),
    recipe("Rocky ground", "#8d7960", "#4f4939", "#473e30", 1, 1, 0, 55, 88, [85, 90, 62, 25]),
  ],
  grass: [
    recipe(
      "Fresh meadow",
      "#8eac4c",
      "#395f2c",
      "#59452d",
      1,
      1,
      0,
      28,
      42,
      [100, 58, 0, 66, 54, 68, 63, 36, 64],
      { grassStyle: "meadow" },
    ),
    recipe(
      "Dry summer grass",
      "#b5a068",
      "#817c45",
      "#6a5436",
      1,
      1,
      0,
      62,
      55,
      [100, 38, 0, 78, 36, 55, 46, 27, 58],
      { grassStyle: "coarse" },
    ),
    recipe("Patchy lawn", "#809349", "#43552a", "#796447", 1, 1, 0, 42, 55, [68, 65, 48, 72, 62, 66, 36, 54, 65, 22]),
    recipe(
      "Short dense turf",
      "#688c46",
      "#354e29",
      "#443a2b",
      1,
      1,
      0,
      20,
      38,
      [100, 20, 0, 38, 48, 30, 32, 18, 50],
      { grassStyle: "fine" },
    ),
    recipe(
      "Sports pitch turf",
      "#79a74d",
      "#37652f",
      "#3b3225",
      1,
      1,
      0,
      7,
      16,
      [100, 16, 0, 19, 29, 46, 67, 14, 38, 24],
      { surfacePattern: "classic", grassStyle: "fine" },
    ),
    recipe(
      "Spring courtyard lawn",
      "#a1b956",
      "#4f752f",
      "#53432b",
      1,
      1,
      0,
      16,
      23,
      [98, 53, 4, 71, 64, 71, 36, 50, 63, 23],
      { surfacePattern: "classic", grassStyle: "natural" },
    ),
    recipe(
      "Shaded woodland grass",
      "#52744b",
      "#213c36",
      "#302c22",
      1,
      1,
      0,
      33,
      29,
      [93, 42, 19, 77, 67, 24, 63, 48, 57, 15],
      { surfacePattern: "tufts", grassStyle: "coarse" },
    ),
    recipe(
      "Riverbank grass",
      "#78a867",
      "#2c6852",
      "#39362c",
      1,
      1,
      0,
      25,
      32,
      [96, 70, 17, 64, 43, 62, 72, 42, 71, 42],
      { surfacePattern: "tufts", grassStyle: "meadow" },
    ),
    recipe(
      "Sun-bleached pasture",
      "#c2ad6c",
      "#8b723d",
      "#634934",
      1,
      1,
      0,
      69,
      33,
      [90, 51, 12, 83, 34, 51, 49, 17, 54, 19],
      { surfacePattern: "classic", grassStyle: "meadow" },
    ),
    recipe(
      "Frost-tipped field",
      "#a6b4a0",
      "#526e64",
      "#545954",
      1,
      1,
      0,
      12,
      42,
      [100, 30, 0, 72, 50, 32, 67, 21, 61, 12],
      {
        surfacePattern: "classic",
        grassStyle: "coarse",
        layers: [
          {
            ...presetLayer("noise", "#c7d8d4", 31, 37, 73),
            maskMode: "height",
            maskThreshold: 60,
            maskFalloff: 22,
          },
        ],
      },
    ),
    recipe(
      "Dusty trail margins",
      "#8c8e50",
      "#5b6336",
      "#977655",
      1,
      1,
      0,
      58,
      42,
      [78, 46, 37, 55, 42, 31, 30, 17, 45, 22],
      { surfacePattern: "patchy", grassStyle: "natural" },
    ),
    recipe(
      "Coastal dune grass",
      "#a4a95f",
      "#587555",
      "#c6af81",
      1,
      1,
      0,
      46,
      29,
      [78, 72, 60, 61, 36, 88, 61, 20, 69, 41],
      { surfacePattern: "wind", grassStyle: "meadow" },
    ),
    recipe(
      "Alpine shortgrass",
      "#92a36c",
      "#4b674e",
      "#6a665d",
      1,
      1,
      0,
      41,
      44,
      [87, 43, 29, 82, 58, 65, 40, 56, 72, 23],
      { surfacePattern: "tufts", grassStyle: "natural" },
    ),
    recipe(
      "Autumn hillside",
      "#b69b55",
      "#78633f",
      "#514039",
      1,
      1,
      0,
      63,
      34,
      [100, 47, 0, 84, 57, 51, 59, 32, 63, 29],
      { surfacePattern: "wind", grassStyle: "coarse" },
    ),
  ],
  leaves: [
    recipe("Autumn oak litter", "#b58043", "#744629", "#41352a", 1, 1, 0, 52, 46, [82, 66, 75, 75, 60, 50], {
      leafShape: "oak",
    }),
    recipe("Green forest leaves", "#7d984e", "#3f5d33", "#453828", 1, 1, 0, 28, 38, [75, 56, 76, 65, 56, 46], {
      leafShape: "oval",
    }),
    recipe("Red maple fall", "#b26339", "#7b392a", "#423126", 1, 1, 0, 45, 40, [72, 57, 80, 82, 70, 45], {
      leafShape: "maple",
    }),
    recipe("Pine forest floor", "#8c7147", "#5c4127", "#43352a", 1, 1, 0, 48, 62, [92, 48, 60, 72, 20, 58], {
      leafShape: "needle",
    }),
  ],
  foliage: [
    recipe(
      "Meadow grass",
      "#8ca651",
      "#41612e",
      "#b7a168",
      1,
      1,
      0,
      14,
      20,
      [76, 75, 80, 50, 78, 68, 30, 65, 10, 72, 40, 40, 48, 36, 52, 46],
      { foliageType: "grass" },
    ),
    recipe(
      "Dry reeds",
      "#a4a06b",
      "#6f7742",
      "#c4a775",
      1,
      1,
      0,
      22,
      28,
      [52, 90, 63, 42, 35, 65, 22, 60, 48, 60, 28, 40, 42, 25, 52, 46],
      { foliageType: "reeds" },
    ),
    recipe(
      "Woodland fern",
      "#78974e",
      "#325e33",
      "#a9a16c",
      1,
      1,
      0,
      10,
      15,
      [70, 71, 88, 63, 65, 64, 20, 68, 5, 82, 32, 35, 32, 55, 52, 46],
      { foliageType: "fern" },
    ),
    recipe(
      "Broadleaf weeds",
      "#819548",
      "#3e5c31",
      "#b1a267",
      1,
      1,
      0,
      18,
      20,
      [65, 68, 72, 66, 65, 65, 35, 70, 18, 82, 38, 44, 46, 35, 65, 46],
      { foliageType: "broadleaf" },
    ),
    recipe(
      "White clover",
      "#8ca54c",
      "#42632d",
      "#aaa16c",
      1,
      1,
      0,
      12,
      17,
      [55, 75, 84, 57, 48, 60, 25, 80, 5, 82, 32, 38, 30, 22, 52, 46],
      { foliageType: "clover" },
    ),
    recipe(
      "Daisy wildflowers",
      "#85934c",
      "#405e31",
      "#e4d5a0",
      1,
      1,
      0,
      12,
      20,
      [55, 78, 78, 62, 68, 64, 28, 75, 8, 84, 28, 42, 45, 32, 66, 68],
      { foliageType: "wildflower" },
    ),
  ],
  roof: [
    recipe("Terracotta shingles", "#a76a50", "#633f32", "#352b26", 8, 6, 2, 42, 36, [68, 35, 63, 54, 48, 34, 50]),
    recipe("Scalloped slate", "#6e7780", "#3c454e", "#252c33", 8, 6, 2, 40, 42, [75, 30, 70, 48, 92, 12, 50]),
    recipe("Curved clay tiles", "#b57958", "#704634", "#47302a", 6, 6, 2, 38, 38, [78, 30, 55, 44, 25, 100, 0]),
    recipe("Flat asphalt shingles", "#656365", "#353638", "#252627", 6, 10, 1, 38, 78, [60, 25, 94, 66, 0, 0, 50]),
  ],
  checker: [
    recipe("Classic black and white", "#d0d0c7", "#333637", "#33332f", 6, 6, 2, 12, 15, [18, 20, 8, 12]),
    recipe("Diner red and cream", "#ded0a8", "#9b3936", "#665248", 6, 6, 2, 18, 19, [24, 25, 16, 20]),
    recipe("Faded industrial floor", "#96988b", "#454c46", "#45473d", 8, 8, 4, 65, 45, [48, 33, 66, 70]),
    recipe("Blue porcelain", "#bec4c4", "#354c68", "#465365", 4, 4, 3, 12, 10, [15, 34, 10, 12]),
  ],
  flat: [
    recipe("Neutral gray", "#898989", "#656565", "#353535", 1, 1, 0, 0, 0, [40, 0, 0, 0]),
    recipe("Warm plaster", "#c0ab8b", "#928069", "#645744", 1, 1, 0, 30, 22, [24, 72, 25, 48]),
    recipe("Blue painted surface", "#536d86", "#334d65", "#253344", 1, 1, 0, 18, 12, [42, 35, 16, 32]),
    recipe("Dark stained surface", "#5f5a52", "#302f2c", "#23221f", 1, 1, 0, 60, 45, [36, 85, 50, 78], {
      layers: [presetLayer("stains", "#383632", 50, 7)],
    }),
  ],
};

// Structural choices augment the original curated color recipes.
const recipePatterns = {
  brick: ["classic", "stack", "flemish", "basket"],
  wood: ["classic", "horizontal", "diagonal", "basket"],
  panel: ["classic", "slats", "ribbed", "stagger"],
  metal: ["brushed", "stagger", "tread", "corrugated"],
  concrete: ["classic", "boardform", "aggregate", "slabs"],
  asphalt: ["classic", "patches", "coarse", "cracked"],
  cobble: ["classic", "random", "stack", "hex"],
  tile: ["stagger", "classic", "hex", "diagonal"],
  stone: ["classic", "random", "ledge", "stack"],
  dirt: ["classic", "gravel", "cracked", "furrows"],
  grass: ["classic", "wind", "patchy", "tufts"],
  leaves: ["classic", "tufts", "wind", "patchy"],
  roof: ["classic", "scalloped", "barrel", "square"],
  checker: ["classic", "diagonal", "stagger", "basket"],
  flat: ["classic", "gradient", "bands", "marbled"],
};
for (const [type, patterns] of Object.entries(recipePatterns))
  patterns.forEach((pattern, i) => {
    builtinMaterials[type][i].settings.surfacePattern = pattern;
  });
// Additional named recipes for previously unavailable geometry.
const extraPatterns = {
  brick: [["Soldier course", "vertical"]],
  wood: [
    ["Chevron parquet", "chevron"],
    ["Herringbone oak", "herringbone"],
    ["Aligned floorboards", "aligned"],
    ["Staggered nailed floor", "staggered"],
    ["Overlapping timber siding", "lap"],
    ["End-grain block floor", "endgrain"],
  ],
  panel: [["Horizontal cladding", "horizontal"]],
  metal: [["Standing-seam metal", "ribbed"]],
  cobble: [["Diagonal setts", "diagonal"]],
  tile: [["Basket mosaic", "basket"]],
  stone: [["Vertical stonework", "vertical"]],
};
// Structure-first labels for recipes whose layout changed.
for (const [type, names] of Object.entries({
  wood: ["Oak floorboards", "Weathered horizontal fence", "Diagonal walnut", "Pine basket parquet"],
  panel: ["Industrial green", "Laboratory slats", "Fluted sci-fi plating", "Peeling offset panels"],
  metal: ["Brushed steel", "Offset rusty iron", "Black diamond tread", "Corrugated aluminum"],
  concrete: ["Cast concrete", "Board-formed bunker", "Exposed aggregate", "Concrete slabs"],
  dirt: ["Dry trail", "Forest gravel", "Cracked dry mud", "Plowed ground"],
  grass: ["Fresh meadow", "Wind-swept dry grass", "Sparse lawn", "Grass tufts"],
  cobble: ["Old European street", "Irregular river stones", "Granite setts", "Hexagonal cobbles"],
  asphalt: ["Fresh asphalt", "Repaired asphalt", "Coarse aggregate asphalt", "Cracked parking lot"],
}))
  names.forEach((name, i) => (builtinMaterials[type][i].name = name));
for (const [type, items] of Object.entries(extraPatterns))
  for (const [name, pattern] of items) {
    const base = builtinMaterials[type][0],
      settings = { ...base.settings, detail: [...base.settings.detail], surfacePattern: pattern, layers: [] };
    if (type === "wood") {
      settings.detail = [58, 40, 28, 62, 25, 28, 40, 65, 25, 0, 14, 38];
      if (pattern === "staggered") {
        settings.rows = 4;
        settings.detail[9] = 90;
        settings.detail[5] = 65;
      }
      if (pattern === "aligned") {
        settings.rows = 3;
        settings.detail[4] = 0;
        settings.detail[5] = 0;
      }
      if (pattern === "lap") {
        settings.rows = 1;
        settings.detail[9] = 35;
      }
      if (pattern === "endgrain") {
        settings.rows = 6;
        settings.detail[4] = 0;
        settings.detail[5] = 0;
      }
    }
    if (type === "panel" && pattern === "horizontal") {
      settings.cols = 8;
      settings.rows = 2;
    }
    builtinMaterials[type].push({ name, settings });
  }
Object.assign(builtinMaterials, {
  wallpaper: [
    recipe("Olive silk damask","#e5d7b8","#475e4c","#b49151",4,4,0,14,17,[48,62,9,20,31,67,4],{surfacePattern:"classic"}),
    recipe("Claret flock","#6d2736","#3a1124","#bb8e59",3,3,0,18,26,[60,86,6,25,54,21,7],{surfacePattern:"classic"}),
    recipe("Cottage rose","#ece3cf","#637252","#b85c65",4,4,0,20,31,[42,25,16,18,46,15,12],{surfacePattern:"botanical"}),
    recipe("Midnight garden","#1e353a","#789788","#e4c08e",5,5,0,17,19,[53,32,8,16,29,44,8],{surfacePattern:"botanical"}),
    recipe("Brass scallops","#123943","#277177","#d4ad69",4,4,0,8,14,[42,46,7,14,24,65,0],{surfacePattern:"fan"}),
    recipe("Dusty cinema", "#603b3d", "#955745", "#d6b281", 6, 6, 0, 42, 22, [57, 19, 44, 26, 35, 8, 28], {
      surfacePattern: "fan",
      layers: [{ ...presetLayer("dust", "#c9b394", 9, 4, 71), softness: 92, detail: 24 }],
    }),
    recipe("Porcelain trellis","#f2e9d6","#476880","#c3955b",5,5,0,9,18,[38,45,8,17,26,47,3],{surfacePattern:"lattice"}),
    recipe("Faded foyer","#ab9874","#5a604d","#ead7ab",4,5,0,68,47,[51,26,51,76,78,14,78],{surfacePattern:"lattice"}),
    recipe("Sage ticking","#dfd3b9","#849173","#a38968",7,2,0,21,33,[34,18,19,18,63,14,9],{surfacePattern:"stripe"}),
    recipe("Smoky parlour","#a5896b","#69433e","#dbbe8a",5,2,0,67,38,[69,33,33,62,69,37,73],{surfacePattern:"stripe"}),
    recipe("Seventies motel","#ebc888","#a65325","#5c3927",4,4,0,28,27,[57,37,14,24,38,39,8],{surfacePattern:"arch"}),
    recipe("Peacock silk","#143e43","#3b8580","#e5ba70",5,4,0,8,17,[37,65,6,14,27,63,2,71,23,40,0,0,1,54,50,50],{surfacePattern:"ogee"}),
    recipe("Pearl brocade","#e4dbca","#857b70","#b79860",6,4,0,10,15,[54,72,4,14,37,59,4,38,72,62,0,0,5,15,0,0],{surfacePattern:"ogee"}),
    recipe("Marigold linen","#efe4c6","#b04c26","#e59a36",4,4,0,12,22,[48,36,5,18,56,16,4,83,31,53],{surfacePattern:"dahlia"}),
    recipe("Indigo chrysanthemum","#1c2942","#516992","#dfd1ab",3,3,0,6,13,[22,49,5,12,39,48,2,96,94,24,0,0,3,47,0,0],{surfacePattern:"dahlia"}),
    recipe("Palm Springs","#ece1bf","#274c50","#c9542d",5,5,0,14,20,[36,15,9,24,28,14,4,88,18,85],{surfacePattern:"atomic"}),
    recipe("Sputnik lounge","#203142","#e0bd89","#72b5b1",4,4,0,12,15,[25,41,5,22,29,61,4,69,81,31,0,0,2,29,0,0],{surfacePattern:"atomic"}),
    recipe("Tangerine surf","#f7d694","#b54922","#693333",3,7,0,19,25,[57,25,9,9,37,32,6,66,70,0],{surfacePattern:"wave"}),
    recipe("Sea glass waves","#e4ebde","#448b8e","#204f60",3,6,0,6,15,[31,48,5,8,21,62,2,42,16,51],{surfacePattern:"wave"}),
    recipe("Cherry gingham","#fff1db","#aa3032","#a1583f",7,7,0,14,19,[25,23,11,14,72,7,3,79,27,59],{surfacePattern:"check"}),
    recipe("Blue kitchen check","#f0eddf","#537c9d","#233852",4,4,0,8,17,[33,22,8,10,64,15,2,34,65,35,0,0,4,33,0,0],{surfacePattern:"check"}),
    recipe("Cobalt courtyard","#f4e5c9","#204f82","#c28d3e",4,4,0,10,13,[35,54,4,11,32,67,3,84,28,63],{surfacePattern:"zellige"}),
    recipe("Emerald salon","#123534","#518073","#d3b169",5,5,0,6,16,[27,68,7,12,29,58,2,77,89,40,0,0,1,32,50,50],{surfacePattern:"zellige"}),
    recipe("Poolside vinyl","#d5e0cc","#427576","#88aba1",6,6,0,12,13,[59,68,5,18,17,72,4],{surfacePattern:"arch"}),
  ],
  plaster: [
    recipe("Fine painted plaster", "#d8cdbb", "#a29680", "#786555", 4, 8, 0, 14, 21, [28, 17, 0, 12, 33], {surfacePattern:"classic"}),
    recipe("Coarse stucco", "#c49c76", "#957452", "#896345", 4, 8, 0, 35, 61, [69, 58, 0, 21, 78], {surfacePattern:"stucco"}),
    recipe("Peeling plaster", "#c4c8bd", "#827a6a", "#9f7551", 4, 8, 0, 62, 48, [38, 53, 47, 65, 79], {surfacePattern:"peeling"}),
    recipe("Exposed brick", "#d3cabc", "#a2927f", "#9b5237", 4, 10, 0, 58, 58, [61, 66, 59, 52, 69], {surfacePattern:"exposed"}),
    recipe("Cracked wall", "#c5b8a4", "#786955", "#5c5043", 4, 8, 0, 43, 39, [44, 42, 49, 45, 67], {surfacePattern:"cracked"}),
  ],
  fabric: [
    {
      name: "Plain canvas",
      settings: { base: "#9e8e72", alt: "#645640", joint: "#4c4538", surfacePattern: "classic" },
    },
    {
      name: "Denim twill",
      settings: { base: "#637c96", alt: "#2f4059", joint: "#233044", surfacePattern: "twill" },
    },
    {
      name: "Burlap",
      settings: {
        base: "#ad956d",
        alt: "#6b5438",
        joint: "#4b3a28",
        surfacePattern: "burlap",
        detail: [25, 64, 35, 70],
      },
    },
    {
      name: "Carpet pile",
      settings: { base: "#786451", alt: "#433c34", joint: "#39322c", surfacePattern: "carpet" },
    },
    {
      name: "Knitted textile",
      settings: { base: "#a3aaa2", alt: "#616d64", joint: "#4b534b", surfacePattern: "knit" },
    },
    {
      name: "Upholstery",
      settings: { base: "#9e8e72", alt: "#645640", joint: "#4c4538", surfacePattern: "upholstery" },
    },
  ],
  fence: [
    {
      name: "Chain link",
      settings: {
        base: "#92958c",
        alt: "#555a56",
        joint: "#252827",
        surfacePattern: "classic",
        surfaceCutout: true,
      },
    },
    {
      name: "Square wire mesh",
      settings: { base: "#92958c", alt: "#555a56", joint: "#252827", surfacePattern: "mesh", surfaceCutout: true },
    },
    {
      name: "Expanded metal",
      settings: {
        base: "#92958c",
        alt: "#555a56",
        joint: "#252827",
        surfacePattern: "expanded",
        surfaceCutout: true,
      },
    },
    {
      name: "Drainage grate",
      settings: {
        base: "#92958c",
        alt: "#555a56",
        joint: "#252827",
        surfacePattern: "grate",
        surfaceCutout: true,
      },
    },
    {
      name: "Perforated sheet",
      settings: {
        base: "#92958c",
        alt: "#555a56",
        joint: "#252827",
        surfacePattern: "perforated",
        surfaceCutout: true,
      },
    },
  ],
  bark: [
    {
      name: "Rough oak bark",
      settings: { base: "#88715a", alt: "#44382f", joint: "#30291f", surfacePattern: "classic" },
    },
    {
      name: "Pine plates",
      settings: { base: "#88715a", alt: "#44382f", joint: "#30291f", surfacePattern: "pine" },
    },
    {
      name: "Birch bark",
      settings: { base: "#c7c5b7", alt: "#8c8b77", joint: "#36362d", surfacePattern: "birch" },
    },
    {
      name: "Exposed wood",
      settings: { base: "#b4986c", alt: "#77604b", joint: "#5c4633", surfacePattern: "stripped" },
    },
  ],
  rock: [
    {
      name: "Cliff face",
      settings: { base: "#818178", alt: "#494d48", joint: "#333a34", surfacePattern: "classic" },
    },
    {
      name: "Granite",
      settings: { base: "#a5a097", alt: "#68635e", joint: "#45403d", surfacePattern: "granite" },
    },
    {
      name: "Slate layers",
      settings: { base: "#656b70", alt: "#454b50", joint: "#30363b", surfacePattern: "slate" },
    },
    {
      name: "Sandstone",
      settings: { base: "#bb9c73", alt: "#8d6748", joint: "#624f3e", surfacePattern: "sandstone" },
    },
    {
      name: "Limestone",
      settings: { base: "#818178", alt: "#494d48", joint: "#333a34", surfacePattern: "limestone" },
    },
  ],
  mechanical: [
    {
      name: "Ventilation grille",
      settings: { base: "#777f80", alt: "#41494c", joint: "#22272a", surfacePattern: "classic" },
    },
    {
      name: "Pipe manifold",
      settings: { base: "#777f80", alt: "#41494c", joint: "#22272a", surfacePattern: "pipes" },
    },
    {
      name: "Circuit panel",
      settings: { base: "#777f80", alt: "#41494c", joint: "#22272a", surfacePattern: "electronic" },
    },
    {
      name: "Heat sink",
      settings: { base: "#777f80", alt: "#41494c", joint: "#22272a", surfacePattern: "heatsink" },
    },
    {
      name: "Machine access panel",
      settings: { base: "#777f80", alt: "#41494c", joint: "#22272a", surfacePattern: "machinery" },
    },
  ],
  sand: [
    {
      name: "Wind ripples",
      settings: { base: "#c3a475", alt: "#94764f", joint: "#675338", surfacePattern: "classic" },
    },
    {
      name: "Fine beach sand",
      settings: { base: "#c3a475", alt: "#94764f", joint: "#675338", surfacePattern: "smooth" },
    },
    {
      name: "Desert dunes",
      settings: { base: "#c3a475", alt: "#94764f", joint: "#675338", surfacePattern: "dunes" },
    },
    { name: "Wet sand", settings: { base: "#c3a475", alt: "#94764f", joint: "#675338", surfacePattern: "wet" } },
  ],
  snow: [
    {
      name: "Fresh powder",
      settings: { base: "#d9dfe1", alt: "#a9bbc2", joint: "#7f939d", surfacePattern: "classic" },
    },
    {
      name: "Wind drifts",
      settings: { base: "#d9dfe1", alt: "#a9bbc2", joint: "#7f939d", surfacePattern: "drifts" },
    },
    {
      name: "Packed snow",
      settings: { base: "#d9dfe1", alt: "#a9bbc2", joint: "#7f939d", surfacePattern: "packed" },
    },
    {
      name: "Dirty slush",
      settings: { base: "#d9dfe1", alt: "#a9bbc2", joint: "#7f939d", surfacePattern: "slush" },
    },
  ],
  ice: [
    {
      name: "Cracked lake ice",
      settings: { base: "#b8d9de", alt: "#5b899f", joint: "#3b647a", surfacePattern: "classic" },
    },
    {
      name: "Frosted ice",
      settings: { base: "#b8d9de", alt: "#5b899f", joint: "#3b647a", surfacePattern: "frosted" },
    },
    {
      name: "Clear blue ice",
      settings: { base: "#8fb9cf", alt: "#3e7898", joint: "#31526d", surfacePattern: "clear" },
    },
    {
      name: "Layered glacier ice",
      settings: { base: "#b8d9de", alt: "#5b899f", joint: "#3b647a", surfacePattern: "layered" },
    },
  ],
  moss: [
    {
      name: "Cushion moss",
      settings: { base: "#819043", alt: "#40562d", joint: "#3d392b", surfacePattern: "classic" },
    },
    {
      name: "Dense moss carpet",
      settings: { base: "#819043", alt: "#40562d", joint: "#3d392b", surfacePattern: "carpet" },
    },
    {
      name: "Patchy moss",
      settings: { base: "#819043", alt: "#40562d", joint: "#3d392b", surfacePattern: "patches" },
    },
    {
      name: "Crusty lichen",
      settings: { base: "#b0ab88", alt: "#696b50", joint: "#45433c", surfacePattern: "lichen" },
    },
  ],
  lava: [
    {
      name: "Crusted lava",
      settings: { base: "#f99a38", alt: "#ce3d1c", joint: "#241f20", surfacePattern: "classic" },
    },
    {
      name: "Molten flow",
      settings: { base: "#f99a38", alt: "#ce3d1c", joint: "#241f20", surfacePattern: "flow" },
    },
    {
      name: "Rope lava",
      settings: { base: "#f99a38", alt: "#ce3d1c", joint: "#241f20", surfacePattern: "pahoehoe" },
    },
    {
      name: "Cooling basalt",
      settings: { base: "#f99a38", alt: "#ce3d1c", joint: "#241f20", surfacePattern: "cooled" },
    },
  ],
  water: [
    recipe("Rippling water","#77b3b9","#154360","#eefbf4",5,5,3,32,42,[45,48,46,12,61,76,27,68,11,72],{surfacePattern:"classic"}),
    recipe("Ocean waves","#428f9c","#031733","#ebf6fc",5,5,3,41,62,[42,69,47,41,76,41,71,80,13,85],{surfacePattern:"waves"}),
    recipe("Shallow caustics","#7be4da","#148598","#f5ffdc",5,5,3,48,24,[30,32,54,0,29,78,12,52,7,56,92,14],{surfacePattern:"caustics"}),
    recipe("Foamy water","#38818a","#082d47","#f4faf1",5,5,3,43,64,[48,62,73,53,65,68,67,88,15,67],{surfacePattern:"foam"}),
    recipe("Willow pond","#819673","#132f2d","#d4e1bd",5,5,3,76,19,[29,22,34,0,94,28,12,54,6,43],{surfacePattern:"classic"}),
    recipe("Copper dusk","#f5b175","#30283e","#ffe1a9",5,5,3,32,58,[67,40,22,8,90,16,37,82,9,78],{surfacePattern:"classic"}),
    recipe("North Atlantic","#586e7d","#07172c","#e2edf0",5,5,3,61,83,[66,81,76,55,122,67,82,94,19,77],{surfacePattern:"waves"}),
    recipe("Long Pacific swell","#216888","#001737","#aedadd",5,5,3,18,23,[19,62,26,11,58,23,46,72,8,87],{surfacePattern:"waves"}),
    recipe("Pool light","#43c9ec","#0856a9","#ebffff",5,5,3,19,16,[49,29,66,0,119,75,25,50,6,47,99,41],{surfacePattern:"caustics"}),
    recipe("Sandbar","#dbd39b","#509d92","#fff7cd",5,5,3,78,34,[24,23,63,0,50,56,8,52,8,53,73,8],{surfacePattern:"caustics"}),
    recipe("First drops","#829caa","#233f50","#dfe8ef",5,5,3,28,14,[19,64,51,0,72,78,18,53,6,89,82,33,26,86,88],{surfacePattern:"rain"}),
    recipe("Monsoon","#497582","#0b2437","#bdd2cb",5,5,3,50,48,[48,68,68,0,133,78,54,78,13,81,82,33,90,68,92],{surfacePattern:"rain"}),
    recipe("Glacial run","#70c4bf","#155361","#ecfcfb",5,5,3,50,70,[46,75,56,39,68,43,68,87,16,74,82,33,46,69,73],{surfacePattern:"rapids"}),
    recipe("Whitewater","#597067","#10292c","#fff9e6",5,5,3,49,84,[67,72,92,67,155,80,86,95,19,84,82,33,46,69,91],{surfacePattern:"rapids"}),
    recipe("Reef break","#56d4c4","#005169","#f1ffff",5,5,3,51,53,[31,65,49,39,104,54,62,87,12,87,82,33,46,69,89],{surfacePattern:"surf"}),
    recipe("Beach wash","#b7b99c","#306c72","#fffbee",5,5,3,77,64,[43,42,66,55,90,35,48,95,14,53,82,33,46,69,69],{surfacePattern:"surf"}),
    recipe("Tidal whirl","#438996","#002935","#c7e5db",5,5,3,35,46,[35,52,32,42,18,39,61,64,12,91,82,33,46,69,91],{surfacePattern:"eddy"}),
    recipe("Tea creek","#b08a50","#271d1b","#edd4a7",5,5,3,74,30,[16,41,46,23,112,28,42,86,8,79,82,33,46,69,57],{surfacePattern:"eddy"}),
  ],
  glass: [
    {
      name: "Frosted glass",
      settings: { base: "#a5c4cb", alt: "#4d707b", joint: "#d0e2dc", surfacePattern: "classic" },
    },
    {
      name: "Cracked glass",
      settings: { base: "#a5c4cb", alt: "#4d707b", joint: "#d0e2dc", surfacePattern: "cracked" },
    },
    {
      name: "Stained glass",
      settings: { base: "#9b695e", alt: "#536d9b", joint: "#45433f", surfacePattern: "stained" },
    },
    {
      name: "Reinforced glass",
      settings: { base: "#a5c4cb", alt: "#4d707b", joint: "#d0e2dc", surfacePattern: "wire" },
    },
    {
      name: "Clear glass",
      settings: {
        base: "#a5c4cb",
        alt: "#4d707b",
        joint: "#d0e2dc",
        surfacePattern: "clear",
        surfaceCutout: true,
        detail: [3, 0, 45, 36],
      },
    },
  ],
  cane: [
    { name: "Honey Vienna cane", settings: { surfacePattern: "classic", detail: [56,56,46,51] } },
    { name: "Walnut chair back", settings: { surfacePattern: "classic", base: "#a16c40", alt: "#442319", cols: 5, rows: 6, detail: [71,75,39,57] } },
    { name: "Bleached basket reed", settings: { surfacePattern: "basket", base: "#ebd7a9", alt: "#a88b63", detail: [72,62,53,61] } },
    { name: "Seagrass mat", settings: { surfacePattern: "basket", base: "#aeac75", alt: "#65542c", cols: 10, rows: 6, surfaceCutout: false, detail: [95,40,71,76] } },
    { name: "Smoked rattan twill", settings: { surfacePattern: "twill", base: "#966446", alt: "#462418", cols: 5, rows: 5, detail: [82,58,57,51] } },
    { name: "Linen strap twill", settings: { surfacePattern: "twill", base: "#d9ccb2", alt: "#877969", cols: 3, rows: 4, detail: [59,29,65,23] } },
  ],
  upholstery: [
    { name: "Chesterfield green", settings: { surfacePattern: "classic", cols: 3, rows: 3, detail: [78,38,73,59,12,90,25] } },
    { name: "Oxblood lounge", settings: { surfacePattern: "classic", base: "#843b32", alt: "#270d10", joint: "#57201b", cols: 3, rows: 2, detail: [90,28,89,63,0] } },
    { name: "Ivory quilt", settings: { surfacePattern: "square", base: "#e8dfcc", alt: "#b7a18a", joint: "#fff8e8", detail: [45,24,25,0,94] } },
    { name: "Midnight booth", settings: { surfacePattern: "square", base: "#344968", alt: "#0b1527", joint: "#a7a6a0", detail: [67,38,68,58,15,95,19] } },
    { name: "Cognac seat", settings: { surfacePattern: "channel", base: "#b56335", alt: "#5d2915", joint: "#efd4a1", cols: 7, rows: 2, detail: [61,36,22,0,91] } },
    { name: "Rose velvet headboard", settings: { surfacePattern: "channel", base: "#b88083", alt: "#612e41", joint: "#763445", cols: 6, rows: 3, detail: [81,46,83,40,0] } },
  ],
  leather: [
    { name: "Chesterfield tobacco", settings: { surfacePattern: "chester", cols: 3, rows: 2, base: "#99532f", alt: "#32150e", joint: "#63311c", detail: [61,65,88,0,92,35,65,58,0,0,26] } },
    { name: "Bordeaux club chair", settings: { surfacePattern: "chester", cols: 4, rows: 3, base: "#782936", alt: "#260b13", joint: "#d39d51", detail: [48,52,77,0,81,34,61,70,0,91,28] } },
    { name: "Black patent tufting", settings: { surfacePattern: "chester", cols: 3, rows: 3, base: "#393637", alt: "#0e0c0e", joint: "#aaa6a1", detail: [50,32,68,0,84,26,49,88,0,96,19] } },
    { name: "Saddle diamond", settings: { surfacePattern: "diamond", cols: 4, rows: 3, base: "#bc7043", alt: "#5b2813", joint: "#ffdeb0", detail: [60,50,42,98,61,35,0,51,0] } },
    { name: "Champagne handbag", settings: { surfacePattern: "diamond", cols: 5, rows: 5, base: "#e5cbb0", alt: "#aa7e59", joint: "#fff1d7", detail: [72,34,26,76,78,29,0,57,0] } },
    { name: "Midnight double stitch", settings: { surfacePattern: "doubleDiamond", cols: 3, rows: 3, base: "#263b4b", alt: "#0e1821", joint: "#bcaaa1", detail: [55,44,27,90,45,38,0,47,0] } },
    { name: "Racing red piping", settings: { surfacePattern: "doubleDiamond", cols: 4, rows: 2, base: "#38373a", alt: "#141313", joint: "#ec412e", detail: [61,48,31,98,58,42,0,67,0] } },
    { name: "Perforated graphite", settings: { surfacePattern: "ventilated", cols: 3, rows: 2, base: "#484648", alt: "#151517", joint: "#aaa39c", detail: [54,50,24,66,42,34,0,46,72] } },
    { name: "Caramel touring seat", settings: { surfacePattern: "ventilated", cols: 3, rows: 3, base: "#af6941", alt: "#5b321e", joint: "#f8c387", detail: [58,49,29,86,54,42,0,54,62] } },
    { name: "Olive chevron", settings: { surfacePattern: "chevron", cols: 3, rows: 6, base: "#656348", alt: "#332f24", joint: "#d2c39a", detail: [45,70,38,75,65,36,0,47,0] } },
    { name: "Ivory chevron clutch", settings: { surfacePattern: "chevron", cols: 4, rows: 9, base: "#ebdfcd", alt: "#aa957d", joint: "#fff7e7", detail: [67,46,32,96,78,33,0,62,0] } },
    {
      name: "Pebbled leather",
      settings: { base: "#886044", alt: "#482e22", joint: "#b18b69", surfacePattern: "classic" },
    },
    {
      name: "Smooth leather",
      settings: { base: "#886044", alt: "#482e22", joint: "#b18b69", surfacePattern: "smooth" },
    },
    {
      name: "Stitched leather",
      settings: { base: "#886044", alt: "#482e22", joint: "#b18b69", surfacePattern: "stitched" },
    },
    {
      name: "Reptile leather",
      settings: { base: "#826f50", alt: "#4a4e32", joint: "#393329", surfacePattern: "reptile" },
    },
  ],
  rubber: [
    {
      name: "Anti-slip studs",
      settings: { base: "#484b4a", alt: "#252626", joint: "#202322", surfacePattern: "classic" },
    },
    {
      name: "Tire tread",
      settings: { base: "#484b4a", alt: "#252626", joint: "#202322", surfacePattern: "tire", cols: 4, rows: 8 },
    },
    { name: "Ribbed mat", settings: { base: "#484b4a", alt: "#252626", joint: "#202322", surfacePattern: "mat" } },
    {
      name: "Smooth rubber",
      settings: { base: "#484b4a", alt: "#252626", joint: "#202322", surfacePattern: "smooth" },
    },
  ],
  plastic: [
    {
      name: "Molded plastic",
      settings: { base: "#a1a39c", alt: "#626a66", joint: "#383d3a", surfacePattern: "classic" },
    },
    {
      name: "Smooth plastic",
      settings: { base: "#a1a39c", alt: "#626a66", joint: "#383d3a", surfacePattern: "smooth" },
    },
    {
      name: "Scratched plastic",
      settings: { base: "#a1a39c", alt: "#626a66", joint: "#383d3a", surfacePattern: "scratch" },
    },
    {
      name: "Translucent plastic",
      settings: { base: "#a1a39c", alt: "#626a66", joint: "#383d3a", surfacePattern: "translucent" },
    },
    {
      name: "Ribbed plastic",
      settings: { base: "#a1a39c", alt: "#626a66", joint: "#383d3a", surfacePattern: "ribbed" },
    },
  ],
  paper: [
    {
      name: "Cardboard",
      settings: { base: "#c5b18c", alt: "#8f7553", joint: "#6b5340", surfacePattern: "classic" },
    },
    {
      name: "Parchment",
      settings: { base: "#c5b18c", alt: "#8f7553", joint: "#6b5340", surfacePattern: "parchment" },
    },
    {
      name: "Patterned wallpaper",
      settings: { base: "#c0b496", alt: "#78836f", joint: "#494a3a", surfacePattern: "wallpaper" },
    },
    {
      name: "Corrugated cardboard",
      settings: { base: "#c5b18c", alt: "#8f7553", joint: "#6b5340", surfacePattern: "corrugated" },
    },
    {
      name: "Torn paper",
      settings: { base: "#c5b18c", alt: "#8f7553", joint: "#6b5340", surfacePattern: "torn" },
    },
  ],
  marble: [
    {
      name: "White veined marble",
      settings: { base: "#d6d1c7", alt: "#777878", joint: "#484d50", surfacePattern: "classic" },
    },
    {
      name: "Dark marble",
      settings: { base: "#484b50", alt: "#20262b", joint: "#c0c5c4", surfacePattern: "dark" },
    },
    {
      name: "Layered onyx",
      settings: { base: "#d3a980", alt: "#98684b", joint: "#614b3e", surfacePattern: "onyx" },
    },
    {
      name: "Terrazzo chips",
      settings: { base: "#b4aa9b", alt: "#726d66", joint: "#514b45", surfacePattern: "terrazzo" },
    },
  ],
  organic: [
    {
      name: "Skin pores",
      settings: { base: "#a77e68", alt: "#6d5143", joint: "#48382e", surfacePattern: "classic" },
    },
    {
      name: "Reptilian scales",
      settings: { base: "#8a9a63", alt: "#455c41", joint: "#263e2d", surfacePattern: "scales" },
    },
    { name: "Bone", settings: { base: "#c7b992", alt: "#81765d", joint: "#6b6049", surfacePattern: "bone" } },
    {
      name: "Chitin plates",
      settings: { base: "#7c5640", alt: "#3e2f29", joint: "#29201d", surfacePattern: "chitin" },
    },
  ],
  crystal: [
    {
      name: "Faceted crystals",
      settings: { base: "#8daeb5", alt: "#405e6e", joint: "#303847", surfacePattern: "classic" },
    },
    {
      name: "Quartz clusters",
      settings: { base: "#8daeb5", alt: "#405e6e", joint: "#303847", surfacePattern: "quartz" },
    },
    { name: "Gem facets", settings: { base: "#8a77b6", alt: "#48426f", joint: "#302b4b", surfacePattern: "gem" } },
    {
      name: "Geode layers",
      settings: { base: "#b1a6be", alt: "#675b84", joint: "#3e3d59", surfacePattern: "geode" },
    },
  ],
  window: [
    {
      name: "Office windows",
      settings: { base: "#667f8a", alt: "#273b48", joint: "#5b5147", surfacePattern: "classic" },
    },
    {
      name: "Residential sash",
      settings: {
        base: "#84949b",
        alt: "#394750",
        joint: "#d1c5af",
        surfacePattern: "residential",
        surfaceCutout: true,
      },
    },
    {
      name: "Industrial factory",
      settings: { base: "#798a87", alt: "#313b3b", joint: "#414b46", surfacePattern: "industrial" },
    },
    {
      name: "Closed shutters",
      settings: { base: "#667f8a", alt: "#273b48", joint: "#5b5147", surfacePattern: "shutter" },
    },
  ],
  ceiling: [
    {
      name: "Acoustic tiles",
      settings: {
        surfacePattern: "classic", base: "#e6e1d5", alt: "#a99880", joint: "#a8a49a",
        cols: 4, rows: 4, wear: 15, grain: 31, detail: [23, 32, 88, 0, 86, 36, 0, 37, 46, 29],
      },
    },
    {
      name: "Suspended grid",
      settings: {
        surfacePattern: "suspended", base: "#d9dcd9", alt: "#798582", joint: "#f3f1e9",
        cols: 3, rows: 6, wear: 15, grain: 31, detail: [51, 72, 46, 0, 86, 36, 18, 37, 62, 40],
      },
    },
    {
      name: "Fluorescent panels",
      settings: {
        surfacePattern: "suspended", ceilingLight: "fluorescent", ceilingVent: "diffuser", base: "#bbbfb8", alt: "#736854", joint: "#d6d5cd",
        cols: 3, rows: 5, wear: 15, grain: 31, detail: [48, 66, 58, 26, 93, 16, 9, 37, 58, 48],
      },
    },
    {
      name: "Slatted ceiling",
      settings: {
        surfacePattern: "woodslats", base: "#be8a59", alt: "#61371d", joint: "#241e1b",
        cols: 4, rows: 3, wear: 15, grain: 72, detail: [49, 81, 0, 0, 86, 36, 0, 28, 65, 85],
      },
    },
    {
      name: "Gallery spotlights",
      settings: {
        surfacePattern: "suspended", ceilingLight: "downlight", ceilingVent: "none", base: "#f5efe1", alt: "#c7b9ac", joint: "#948878",
        cols: 3, rows: 3, wear: 15, grain: 31, detail: [9, 13, 9, 45, 96, 82, 0, 43, 44, 16, 40],
      },
    },
    {
      name: "Daylight office",
      settings: {
        surfacePattern: "suspended", ceilingLight: "led", ceilingVent: "diffuser", base: "#cdd3d4", alt: "#7e868b", joint: "#e2e6ea",
        cols: 4, rows: 4, wear: 15, grain: 31, detail: [36, 48, 43, 25, 94, 24, 17, 30, 56, 33],
      },
    },
    {
      name: "Bronze light fins",
      settings: {
        surfacePattern: "linear", ceilingLight: "strip", base: "#b48b60", alt: "#604938", joint: "#201d1a",
        cols: 3, rows: 2, wear: 15, grain: 31, detail: [61, 77, 0, 100, 95, 89, 0, 60, 63, 69],
      },
    },
    {
      name: "Perforated aluminum",
      settings: {
        surfacePattern: "perforated", base: "#c4c6c3", alt: "#898e8e", joint: "#363838",
        cols: 3, rows: 3, wear: 15, grain: 31, detail: [14, 60, 70, 0, 86, 36, 0, 35, 45, 25],
      },
    },
    {
      name: "Graphite eggcrate",
      settings: {
        surfacePattern: "openCell", base: "#787875", alt: "#404044", joint: "#1b191a",
        cols: 12, rows: 12, wear: 15, grain: 31, detail: [46, 76, 0, 0, 86, 36, 0, 37, 54, 38],
      },
    },
    {
      name: "Plaster coffers",
      settings: {
        surfacePattern: "coffer", base: "#f1ebde", alt: "#b8a68e", joint: "#d6c5aa",
        cols: 3, rows: 3, wear: 15, grain: 31, detail: [51, 89, 0, 0, 86, 36, 0, 37, 73, 28],
      },
    },
    {
      name: "Walnut library",
      settings: {
        surfacePattern: "coffer", base: "#926140", alt: "#492819", joint: "#c59858",
        cols: 3, rows: 4, wear: 15, grain: 31, detail: [65, 76, 0, 0, 86, 36, 0, 37, 65, 65],
      },
    },
    {
      name: "Mechanical return bank",
      settings: {
        surfacePattern: "suspended", base: "#959590", alt: "#5b6265", joint: "#292e31",
        cols: 4, rows: 4, wear: 15, grain: 31, detail: [55, 78, 36, 0, 86, 36, 50, 37, 65, 50],
      },
    },
    {
      name: "Night shift",
      settings: {
        surfacePattern: "suspended", ceilingLight: "fluorescent", ceilingVent: "diffuser", base: "#777970", alt: "#53534b", joint: "#3f4444",
        cols: 4, rows: 3, wear: 73, grain: 31, detail: [36, 83, 62, 17, 81, 34, 21, 37, 66, 68],
      },
    },
    {
      name: "Black acoustic steel",
      settings: {
        surfacePattern: "perforated", base: "#49494a", alt: "#242732", joint: "#101010",
        cols: 2, rows: 4, wear: 15, grain: 31, detail: [24, 46, 89, 0, 86, 36, 0, 64, 59, 48],
      },
    },
    {
      name: "Pale oak battens",
      settings: {
        surfacePattern: "woodslats", base: "#dfbb88", alt: "#ae7d4c", joint: "#463525",
        cols: 3, rows: 2, wear: 15, grain: 72, detail: [18, 56, 0, 0, 86, 36, 0, 78, 58, 72],
      },
    },
    {
      name: "Warm lobby",
      settings: {
        surfacePattern: "suspended", ceilingLight: "downlight", ceilingVent: "none", base: "#b4a38f", alt: "#7b674f", joint: "#473c31",
        cols: 4, rows: 4, wear: 15, grain: 31, detail: [20, 58, 17, 25, 88, 96, 0, 24, 54, 46, 22],
      },
    },
    {
      name: "Oak with recessed spots",
      settings: {surfacePattern:"woodslats", ceilingLight:"downlight", ceilingVent:"grille", cols:3,rows:3,
        base:"#c8986b",alt:"#69442b",joint:"#241e1d",grain:69,detail:[42,70,0,44,92,79,20,64,57,68,36,54]},
    },
    {
      name: "Library reading room",
      settings: {surfacePattern:"coffer", ceilingLight:"downlight", ceilingVent:"roundVent", cols:3,rows:3,
        base:"#925d3b",alt:"#51341c",joint:"#c09454",detail:[52,71,0,45,77,85,22,30,65,58,52,62]},
    },
    {
      name: "Workshop extraction",
      settings: {surfacePattern:"perforated", ceilingLight:"strip", ceilingVent:"fan", cols:3,rows:2,
        base:"#9eaaad",alt:"#727e84",joint:"#242628",detail:[35,65,61,33,85,15,49,27,59,43,88,61]},
    },
  ],
  hardware: [
    {name:"Satin brass lever",settings:{surfacePattern:"classic",base:"#84643a",alt:"#b9985f",joint:"#dfc08d"}},
    {name:"Blackened steel lever",settings:{surfacePattern:"classic",base:"#333539",alt:"#42464b",joint:"#97938b",detail:[90,54,38,86,87,46]}},
    {name:"Brushed steel grab rail",settings:{surfacePattern:"bar",base:"#76797b",alt:"#a7aaac",joint:"#d2d3cf",detail:[92,75,52,94,94,61]}},
    {name:"Leather wrapped pull",settings:{surfacePattern:"bar",base:"#605142",alt:"#643925",joint:"#b28a55",detail:[90,50,67,78,0,32]}},
    {name:"Forged iron ring",settings:{surfacePattern:"ring",base:"#3b3733",alt:"#55514c",joint:"#807366",wear:47}},
    {name:"Fluted brass knob",settings:{surfacePattern:"knob",base:"#79512d",alt:"#c29653",joint:"#e7c486"}},
    {name:"Chrome toggle",settings:{surfacePattern:"toggle",base:"#30343b",alt:"#c9cacf",joint:"#979896",detail:[83,50,52,62,95,82]}},
    {name:"Red push button",settings:{surfacePattern:"button",base:"#222224",alt:"#c62d1d",joint:"#babbb6",detail:[92,50,71,50,0,78]}},
    {name:"Green start button",settings:{surfacePattern:"button",base:"#303333",alt:"#248454",joint:"#8d928b",detail:[88,50,42,50,0,64]}},
    {name:"Safety isolator",settings:{surfacePattern:"isolator",base:"#e2ab2f",alt:"#bf3023",joint:"#333031",detail:[90,62,56,64,0,43]}},
  ],
  electrical: [
    {name:"USA · Ivory duplex", settings:{surfacePattern:"classic"}},
    {name:"Canada · Double duplex", settings:{surfacePattern:"classic",base:"#b5b6b1",alt:"#282927",detail:[89,1,2,14,34,1]}},
    {name:"Japan · Porcelain pair", settings:{surfacePattern:"japan",base:"#d9d1bc",alt:"#eee7d7",detail:[82,0,1,24,68,2]}},
    {name:"Chile · Triple outlet", settings:{surfacePattern:"italy",base:"#f0ede5",alt:"#d6d4cb",detail:[94,2,0,43,66,0]}},
    {name:"Italy · Graphite twin", settings:{surfacePattern:"italy",base:"#444344",alt:"#242425",detail:[83,1,0,13,32,0]}},
    {name:"UK · Switched double", settings:{surfacePattern:"uk",base:"#ede9e1",alt:"#e0ddd5",joint:"#b52e1e",detail:[90,1,1,15,49,1]}},
    {name:"Hong Kong · Brushed brass", settings:{surfacePattern:"uk",base:"#b99a61",alt:"#242528",joint:"#ab4428",detail:[84,0,2,21,24,1,54,0]}},
    {name:"Germany · White Schuko", settings:{surfacePattern:"schuko",base:"#edece8",alt:"#dfded9",detail:[81,0,1,36,61,2]}},
    {name:"Spain · Black Schuko pair", settings:{surfacePattern:"schuko",base:"#575552",alt:"#292a2c",detail:[88,1,2,18,44,1]}},
    {name:"France · Vertical pair", plateText:"legrand", settings:{surfacePattern:"france",base:"#e5d7bc",alt:"#d2c5ac",wear:38,detail:[88,3,0,59,73,0,57,1,0,0,50,0,0,0,76,50]}},
    {name:"Belgium · Nickel socket", settings:{surfacePattern:"france",base:"#acaca4",alt:"#373537",detail:[79,0,2,23,51,0]}},
    {name:"Australia · Twin switched", plateText:"CLIPSAL", settings:{surfacePattern:"au",base:"#f0eeeb",alt:"#e0dfd9",joint:"#b6321b",detail:[94,1,1,68,68,0,57,1,0,0,50,0,0,0,76,50]}},
    {name:"China · Type I wall plate", settings:{surfacePattern:"china",base:"#92908c",alt:"#383b40",detail:[83,0,2,16,30,0]}},
    {name:"India · Aged bakelite", settings:{surfacePattern:"india",base:"#70473b",alt:"#392824",grain:39,wear:53,detail:[82,0,1,45,78,1]}},
    {name:"Switzerland · Alpine white", settings:{surfacePattern:"swiss",base:"#ebeae9",alt:"#dadbd9",detail:[86,0,0,24,38,0]}},
    {name:"Brazil · Triple stack", settings:{surfacePattern:"brazil",base:"#d7d5c8",alt:"#ecebe3",detail:[95,4,0,72,63,0]}},
    {name:"USA · Workshop 20 A", plateText:"LEVITON", settings:{surfacePattern:"tslot",base:"#8e908d",alt:"#ce592d",grain:27,wear:22,detail:[91,0,2,16,34,1,68,1,0,0,50,0,0,0,76,50]}},
    {name:"Mexico · Sandstone duplex", settings:{surfacePattern:"classic",base:"#c5ac89",alt:"#e7d5b7",detail:[88,0,0,53,49,2]}},
    {name:"Portugal · Vintage two-pin", settings:{surfacePattern:"europlug",base:"#e5dabd",alt:"#eee2cd",grain:26,wear:33,detail:[80,0,1,83,78,1,70]}},
    {name:"Netherlands · Ungrounded pair", settings:{surfacePattern:"europlug",base:"#edece8",alt:"#c7c6bf",detail:[89,3,0,33,45,0,41]}},
    {name:"Nepal · Round-pin pair", settings:{surfacePattern:"india",base:"#bbae99",alt:"#524538",detail:[89,1,0,44,62,2]}},
    {name:"Poland · Double earth pin", settings:{surfacePattern:"france",base:"#f3f2eb",alt:"#e0ded4",detail:[91,3,1,48,39,2]}},
    {name:"South Korea · Recessed twin", settings:{surfacePattern:"schuko",base:"#d4d2c8",alt:"#eeeae4",detail:[91,3,0,58,37,0,87]}},
    {name:"Singapore · Switched outlet", settings:{surfacePattern:"uk",base:"#e5e9ea",alt:"#eff1ee",joint:"#da482b",detail:[85,0,1,24,38,1,52,1]}},
    {name:"Israel · Chalk white", settings:{surfacePattern:"israel",base:"#f2f0ed",alt:"#dcdad4",detail:[83,0,0,23,45,0]}},
    {name:"Israel · Double graphite", settings:{surfacePattern:"israel",base:"#858883",alt:"#393b3e",detail:[93,1,2,18,39,1]}},
    {name:"New Zealand · Switched single", settings:{surfacePattern:"au",base:"#343330",alt:"#52504e",joint:"#f09942",detail:[86,0,0,62,64,0,68,1]}},
    {name:"China · Five-hole outlet", settings:{surfacePattern:"fivePin",base:"#e6ddd1",alt:"#f0eee8",detail:[87,0,1,18,31,0]}},
    {name:"China · Hotel charging plate", settings:{surfacePattern:"fivePin",base:"#a98961",alt:"#37312e",joint:"#d79b54",detail:[94,2,2,11,29,0],electricalSlots:[{kind:"rocker"},{kind:"fivePin"},{kind:"usb"}]}},
    {name:"Denmark · Porcelain white", settings:{surfacePattern:"denmark",base:"#ebece7",alt:"#fbfaf4",detail:[79,0,1,24,54,0]}},
    {name:"Denmark · Charcoal pair", settings:{surfacePattern:"denmark",base:"#545454",alt:"#35383a",detail:[90,1,0,31,31,0]}},
    {name:"Italy · Wide 16 A", settings:{surfacePattern:"italy16",base:"#ae9372",alt:"#342e26",detail:[84,0,2,32,54,0]}},
    {name:"Italy · Twin bipasso", settings:{surfacePattern:"bipasso",base:"#d4d0c5",alt:"#f4f1eb",detail:[94,1,1,54,63,0]}},
    {name:"South Africa · Large round pins", settings:{surfacePattern:"southAfrica",base:"#e7e5db",alt:"#f6f3ea",detail:[86,0,0,32,44,1,67]}},
    {name:"South Africa · Dual standard", settings:{surfacePattern:"southAfrica",base:"#f0eee6",alt:"#e0dfd9",detail:[93,1,1,23,36,2],electricalSlots:[{kind:"southAfrica"},{kind:"zaCompact"}]}},
    {name:"South Africa · Compact twin", settings:{surfacePattern:"zaCompact",base:"#747778",alt:"#313335",detail:[92,1,2,20,43,0]}},
    {name:"Thailand · Type O reference", settings:{surfacePattern:"thai",base:"#eff0e9",alt:"#e0ded4",detail:[83,0,0,36,35,0]}},
    {name:"Mongolia · Worn universal", plateText:"SOK", settings:{surfacePattern:"universal",base:"#d2cec6",alt:"#c6c1b8",detail:[92,0,0,11,46,0,69,0,18,41,78,88,83,12,76,46],wear:18,grain:22}},
    {name:"Pakistan · Universal twin", settings:{surfacePattern:"universal",base:"#f2efdf",alt:"#e5e1d4",detail:[90,1,1,22,38,1,62,0,65,36,44,25,30,24,0,70]}},
    {name:"Argentina · Angled hybrid", settings:{surfacePattern:"argentina",base:"#e6e1d1",alt:"#faf7ef",detail:[91,3,0,25,44,0,55,0,12,52,54,32,27,16,0,41]}},
    {name:"India · Five pin combination", settings:{surfacePattern:"dualDM",base:"#d4c6a9",alt:"#f5edda",detail:[90,0,0,33,58,1,67,0,14,54,75,51,39,39,0,62]}},
    {name:"Italy · P40 combination", plateText:"BTicino", settings:{surfacePattern:"p40",base:"#474542",alt:"#f8f5ed",detail:[92,0,0,22,44,0,76,0,48,32,62,11,18,7,76,38]}},
    {name:"Peru · Flat and round duplex", settings:{surfacePattern:"twinAC",base:"#e3dfd3",alt:"#fbf6ee",detail:[89,3,1,42,47,2,64,0,0,58,52,24,37,18,0,60]}},
    {name:"Lebanon · Vintage hybrid", settings:{surfacePattern:"twinAC",base:"#d9d1bf",alt:"#d1cabc",detail:[84,0,0,52,61,1,61,0,0,68,84,81,76,72,0,71],wear:28}},
    {name:"South Africa · Four outlets",settings:{surfacePattern:"rsaBank",base:"#333235",alt:"#49484b",detail:[93,0,0,20,42,0,69,0,11,26,58,13,20,0,0,47]}},
    {name:"Travel · Compact adapter",settings:{surfacePattern:"travelMulti",base:"#25262a",alt:"#38393b",detail:[82,0,0,93,86,0,71,0,63,48,50,19,45,0,0,82]}},
    {name:"Aircraft · Seat power",settings:{surfacePattern:"cabin",base:"#35383b",alt:"#252629",joint:"#777a7c",detail:[87,0,0,62,45,2,65,1,15,52,53,23,32,0,0,60]}},
    {name:"Hotel · International bedside",settings:{surfacePattern:"universal",base:"#aa8e62",alt:"#353332",joint:"#e4bb73",detail:[93,2,2,18,42,0,55,1,21,30,58,22,29,5,0,45],electricalSlots:[{kind:"rocker"},{kind:"universal"},{kind:"usb"}]}},
    {name:"Travel · Switched power strip",settings:{surfacePattern:"stripUnit",base:"#e2e2dd",alt:"#fafafa",joint:"#f37d36",detail:[95,2,0,68,48,2,63,1,6,42,65,36,45,12,0,68],electricalSlots:[{kind:"stripUnit",on:1},{kind:"stripUnit",on:0},{kind:"stripUnit",on:1}]}},
    {name:"Vietnam · Grounded hybrid",settings:{surfacePattern:"thaiHybrid",base:"#d2dbdc",alt:"#f7f6f4",detail:[92,1,1,40,46,0,49,0,0,60,52,35,50,17,0,58]}},
    {name:"Thailand · Hybrid pair", settings:{surfacePattern:"thaiHybrid",base:"#d9d7d2",alt:"#fbfaf6",detail:[91,3,1,49,47,2]}},
    {name:"Thailand · Bedside charger", settings:{surfacePattern:"thaiHybrid",base:"#716960",alt:"#2e2e2e",joint:"#3d94b3",detail:[89,1,2,16,32,0],electricalSlots:[{kind:"thaiHybrid"},{kind:"usb"}]}},
    {name:"Hallway · Illuminated rocker", settings:{surfacePattern:"rocker",base:"#343638",alt:"#222324",joint:"#e39642",detail:[80,0,0,31,40,0]}},
    {name:"Hotel · Brass switch bank", settings:{surfacePattern:"rocker",base:"#b89a61",alt:"#302d2b",joint:"#c0a471",detail:[91,2,2,19,32,1,50,0]}},
    {name:"Bedside · USB charging", settings:{surfacePattern:"usb",base:"#9e9f9e",alt:"#292b2c",joint:"#427eac",detail:[84,0,2,14,33,2]}},
    {name:"Office · Twin Ethernet", settings:{surfacePattern:"data",base:"#e1dfd5",alt:"#b7b5a9",joint:"#456888",detail:[88,1,0,30,60,2]}},
  ],
  fixture: [
    { name:"Warm recessed spot", settings:{surfacePattern:"classic",detail:[91,100,88,85,61,54,45]} },
    { name:"Frosted LED panel", settings:{surfacePattern:"led"} },
    { name:"Fluorescent troffer", settings:{surfacePattern:"fluorescent",detail:[95,37,74,20,28,70,45]} },
    { name:"Amber light bar", settings:{surfacePattern:"strip",detail:[94,100,86,94,53,52,45]} },
    { name:"Four-way diffuser", settings:{surfacePattern:"diffuser"} },
    { name:"Aluminum return grille", settings:{surfacePattern:"grille",detail:[91,39,0,0,45,58,39]} },
    { name:"Round air diffuser", settings:{surfacePattern:"roundVent",detail:[90,100,0,0,49,67,29]} },
    { name:"Guarded extractor", settings:{surfacePattern:"fan",base:"#adb3b5",alt:"#5e6567",joint:"#181b1c"} },
    { name:"Three-blade workshop fan", settings:{surfacePattern:"fan",base:"#bec5bc",alt:"#637570",joint:"#1b2525",
      detail:[95,100,0,0,65,57,45, 3,38,-17,74,70,7,34, 0,0,38,0, 19,3,6,62]} },
    { name:"Brass cage fan", settings:{surfacePattern:"fan",base:"#c59b61",alt:"#885f39",joint:"#221d18",
      detail:[91,100,0,0,28,61,45, 5,78,28,53,86,10,16, 12,10,27,15, 28,5,4,51]} },
    { name:"Graphite turbine", settings:{surfacePattern:"fan",base:"#8d969e",alt:"#414c54",joint:"#121519",
      detail:[93,100,0,0,58,60,45, 13,56,-38,79,25,5,0, 5,2,62,18, 34,8,8,70]} },
  ],
  decal: [
    {
      name: "Blood splatter",
      settings: {
        base: "#762d24",
        alt: "#3c1c19",
        joint: "#c4b48b",
        surfacePattern: "classic",
        surfaceCutout: true,
      },
    },
    {
      name: "Graffiti tag",
      settings: {
        base: "#8bbabc",
        alt: "#c08742",
        joint: "#232329",
        surfacePattern: "graffiti",
        surfaceCutout: true,
      },
    },
    {
      name: "Bullet holes",
      settings: {
        base: "#3b3530",
        alt: "#141515",
        joint: "#b1a18c",
        surfacePattern: "bullet",
        surfaceCutout: true,
      },
    },
    {
      name: "Surface cracks",
      settings: {
        base: "#37322d",
        alt: "#211f1c",
        joint: "#5e574b",
        surfacePattern: "cracks",
        surfaceCutout: true,
      },
    },
    {
      name: "Warning symbol",
      settings: {
        base: "#dab858",
        alt: "#2e2b27",
        joint: "#eee4cf",
        surfacePattern: "warning",
        surfaceCutout: true,
      },
    },
    {
      name: "Oil spill",
      settings: { base: "#302b27", alt: "#101317", joint: "#858c77", surfacePattern: "oil", surfaceCutout: true },
    },
    {
      name: "Dirt and grime",
      settings: {
        base: "#675647",
        alt: "#302a25",
        joint: "#b1a18c",
        surfacePattern: "grime",
        surfaceCutout: true,
      },
    },
    {
      name: "Industrial sign",
      settings: { base: "#d3c49f", alt: "#9c352a", joint: "#272b28", surfacePattern: "sign", surfaceCutout: true },
    },
    {
      name: "Water leaks",
      settings: {
        base: "#726a54",
        alt: "#363e34",
        joint: "#a6ab97",
        surfacePattern: "leaks",
        surfaceCutout: true,
      },
    },
    {
      name: "Scorch marks",
      settings: {
        base: "#52453a",
        alt: "#1b1b1b",
        joint: "#9a7751",
        surfacePattern: "scorch",
        surfaceCutout: true,
      },
    },
  ],
});
// Use named fixture settings so presets do not depend on the order of the controls.
function fixtureRecipe(type, name, settings, overrides) {
  const detail = Object.assign(detailDefaults(type), settings.detail);
  const start = detail.length - fixtureDetails.length;
  for (const [key, value] of Object.entries(overrides)) {
    const i = fixtureDetails.findIndex((d) => d[7] === key);
    if (i < 0) throw Error("Unknown fixture control " + key);
    detail[start + i] = value;
  }
  builtinMaterials[type].push({ name, settings: { ...settings, detail } });
}
fixtureRecipe(
  "fixture",
  "Failing ballast",
  { surfacePattern: "fluorescent", base: "#8c8c7e", joint: "#282724", wear: 65,
    detail: [94, 40, 83, 26, 35, 62], lightLevels: {0: [100, 100, 0, 27, 84]} },
  { tubes: 4, diameter: 37, bars: 2, frost: 4, reflector: 76 },
);
fixtureRecipe(
  "fixture",
  "Twin workshop tubes",
  { surfacePattern: "fluorescent", base: "#a0aaa9", joint: "#262e2b", detail: [96, 11, 68, 19, 34, 70] },
  { tubes: 2, diameter: 28, socket: 53, bars: 0, frost: 0, reflector: 83 },
);
fixtureRecipe(
  "fixture",
  "Four-lamp office louver",
  { surfacePattern: "fluorescent", base: "#bec5ca", detail: [96, 50, 63, 38, 23, 68] },
  { tubes: 4, diameter: 25, bars: 10, reflector: 98, frost: 0 },
);
fixtureRecipe(
  "fixture",
  "Opal corridor light",
  { surfacePattern: "fluorescent", base: "#727a78", detail: [93, 6, 67, 79, 56, 72] },
  { tubes: 2, diameter: 52, bars: 2, frost: 93, lightScrews: 6 },
);
fixtureRecipe(
  "fixture",
  "Prismatic LED array",
  { surfacePattern: "led", base: "#636a72", detail: [94, 74, 63, 14, 24, 75] },
  { panelsX: 3, panelsY: 2, prism: 82 },
);
fixtureRecipe(
  "fixture",
  "Segmented task bar",
  { surfacePattern: "strip", base: "#5a6268", detail: [96, 100, 72, 21, 60, 62] },
  { barWidth: 15, segments: 12, caps: 37, lightAxis: 1, lightScrews: 2 },
);
fixtureRecipe(
  "fixture",
  "Black deep baffle",
  { surfacePattern: "classic", base: "#4a4c4d", joint: "#191817", detail: [93, 100, 84, 84, 31, 68] },
  { baffles: 7, aperture: 40, cone: 92, lightScrews: 0 },
);
fixtureRecipe(
  "fixture",
  "Triple slot return",
  { surfacePattern: "grille", base: "#a8aeac", joint: "#111315", detail: [93, 2, 0, 0, 34, 80] },
  { slats: 3, braces: 0, tilt: 62, opening: 68, drop: 85 },
);
fixtureRecipe(
  "fixture",
  "Vertical register",
  { surfacePattern: "grille", base: "#6a747a", joint: "#191d20", detail: [93, 54, 0, 0, 28, 74] },
  { slats: 22, braces: 2, ventAxis: 1, opening: 43, tilt: 58 },
);
fixtureRecipe(
  "fixture",
  "Concentric supply valve",
  { surfacePattern: "roundVent", base: "#e7e3d8", joint: "#44413c", detail: [92, 100, 0, 0, 64, 59] },
  { vanes: 2, core: 63, tilt: 70, opening: 32, ventScrews: 0 },
);
fixtureRecipe(
  "fixture",
  "Deep square register",
  { surfacePattern: "diffuser", base: "#9fa9ad", joint: "#343a39", detail: [94, 88, 0, 0, 36, 72] },
  { vanes: 6, core: 15, opening: 24, tilt: 55, drop: 92 },
);
fixtureRecipe(
  "ceiling",
  "Office troffers and returns",
  { surfacePattern: "suspended", ceilingLight: "fluorescentTile", ceilingVent: "grilleTile",
    cols: 2, rows: 4, base: "#c7c9c0", alt: "#88857c", joint: "#e1e2db", fixtureFinish: "#bfc3bf",
    ceilingPlan: ["10", "02", "20", "01"].map(row => row.padEnd(16, "0")).join("").padEnd(256, "0"),
    detail: [29, 38, 58, 25, 79, 28, 24, 45, 56, 25], wear: 14 },
  { tubes: 3, diameter: 35, bars: 6, frost: 9, lightTrim: 17, ventTrim: 20, slats: 13, braces: 2 },
);
fixtureRecipe(
  "ceiling",
  "Extraction tiles",
  { surfacePattern: "perforated", ceilingLight: "fluorescentTile", ceilingVent: "fanTile",
    cols: 3, rows: 3, base: "#969997", alt: "#555954", joint: "#c5c7c0", fixtureFinish: "#afb4af",
    ceilingPlan: ["010", "202", "010"].map(row => row.padEnd(16, "0")).join("").padEnd(256, "0"),
    detail: [30, 58, 44, 31, 73, 25, 24, 26, 66, 38] },
  { tubes: 2, diameter: 23, bars: 0, frost: 18, lightTrim: 28, ventTrim: 22 },
);
fixtureRecipe(
  "ceiling",
  "Office LED tiles",
  { surfacePattern: "suspended", ceilingLight: "ledTile", ceilingVent: "diffuser",
    cols: 3, rows: 4, base: "#bbbdb8", alt: "#88908c", joint: "#e0e2dc", fixtureFinish: "#e0e1de",
    ceilingPlan: ["010", "202", "101", "000"].map(row => row.padEnd(16, "0")).join("").padEnd(256, "0"),
    detail: [30, 40, 63, 25, 80, 32, 22, 48, 62, 31, 100, 83], wear: 9 },
  { prism: 22, vanes: 4 },
);
fixtureRecipe(
  "ceiling",
  "Aging tube bank",
  { surfacePattern: "suspended", ceilingLight: "fluorescent", ceilingVent: "grille",
    cols: 2, rows: 4, base: "#8e8d80", alt: "#373832", joint: "#515149", fixtureFinish: "#979686",
    ceilingPlan: ["12", "01", "10", "21"].map(row => row.padEnd(16, "0")).join("").padEnd(256, "0"),
    lightLevels: {0: [100, 92, 0, 30], 17: [100, 73, 95, 86], 32: [0], 49: [100, 0, 32, 100]},
    detail: [40, 58, 46, 50, 85, 34, 25], wear: 58 },
  { tubes: 3, diameter: 34, bars: 1, frost: 0, slats: 9 },
);
fixtureRecipe(
  "ceiling",
  "Transit hall",
  {
    surfacePattern: "suspended",
    ceilingLight: "fluorescent",
    ceilingVent: "grille",
    cols: 2,
    rows: 4,
    base: "#abb6ba",
    alt: "#646766",
    joint: "#676d70",
    fixtureFinish: "#b7bfc2",
    detail: [42, 59, 28, 38, 68, 23, 40],
  },
  { tubes: 2, diameter: 31, bars: 0, frost: 0, slats: 7, braces: 2, ventAspect: 66, lightTrim: 27 },
);
fixtureRecipe(
  "ceiling",
  "Coffered light wells",
  {
    surfacePattern: "coffer",
    ceilingLight: "led",
    ceilingVent: "diffuser",
    cols: 3,
    rows: 3,
    base: "#d5c3ac",
    alt: "#655649",
    joint: "#978368",
    detail: [25, 73, 0, 45, 55, 77, 40],
  },
  { panelsX: 2, panelsY: 2, vanes: 3, core: 43, drop: 70, lightTrim: 15 },
);
for (const [name, kind, pal] of [
  ["Ivy", "ivy", ["#668443", "#314d32", "#8b7952"]],
  ["Woodland shrub", "bush", ["#7b994b", "#3c5e32", "#8c7753"]],
  ["Bare branches", "branches", ["#8f7757", "#514735", "#a38b66"]],
  ["Climbing vines", "vines", ["#7d9a4f", "#3f6536", "#aa946b"]],
  ["Forest mushrooms", "mushrooms", ["#b48a55", "#785338", "#c5b797"]],
]) {
  builtinMaterials.foliage.push({
    name,
    settings: {
      base: pal[0],
      alt: pal[1],
      joint: pal[2],
      foliageType: kind,
      detail: [60, 74, 80, 64, 62, 65, 30, 68, 15, 76, 35, 48, 45, 35, 67, 46],
    },
  });
}
for (const [layout, base, alt, joint, detail] of [
  ["classic", "#c9cbc9", "#a4a7a5", "#525d5d", [79, 0, 48, 52, 76]],
  ["cracked", "#b1b5b2", "#7d827e", "#4b4d48", [11, 57, 55, 64, 48]],
  ["stained", "#b78445", "#3b6466", "#464245", [18, 0, 31, 49, 69]],
  ["wire", "#b5b9b4", "#7e837e", "#434948", [22, 0, 46, 46, 62]],
  ["clear", "#c5c8c5", "#939894", "#575e60", [3, 0, 48, 70, 21]],
]) {
  Object.assign(builtinMaterials.glass.find((p) => p.settings.surfacePattern === layout).settings, {
    base,
    alt,
    joint,
    detail,
    surfaceCutout: true,
  });
}
// Unframed stained panels share their leadwork and color vocabulary with Windows.
for (const [
  name,
  stainPattern,
  stainPalette,
  roseMotif = "rosette",
  roseFlower = "rose",
  windowLight = "off",
  repeats = 1,
  count = 8,
] of [
  ["Cobalt cathedral rose", "rose", "azure", "rosette", "rose", "center"],
  ["Amber starburst", "rose", "fire", "star", "rose", "on", 1, 10],
  ["Grisaille lace", "rose", "pearl", "lace", "rose", "off", 1, 12],
  ["Wild rose trellis", "rose", "forest", "garden", "rose", "top", 2],
  ["Botanical lily", "rose", "forest", "garden", "lily", "center"],
  ["Ruby poppy", "rose", "fire", "garden", "poppy", "on"],
  ["Sunrise over hills", "dawn", "fire", "rosette", "rose", "top"],
  ["Deco chevrons", "deco", "forest"],
  ["Jeweled lattice", "jewel", "azure"],
  ["Quatrefoil mosaic", "flower", "auto"],
  ["Colored square panes", "plain", "pearl"],
]) {
  const detail = detailDefaults("glass");
  Object.assign(detail, { 0: 12, 4: 82, 15: repeats, 16: 94, 17: 32, 18: 30, 19: 32, 20: 92, 23: 12, 25: count });
  builtinMaterials.glass.push({
    name,
    settings: {
      surfacePattern: "stained",
      stainPalette,
      stainPattern,
      roseMotif,
      roseFlower,
      windowLight,
      detail,
      base: "#6a9da1",
      alt: "#963340",
      joint: "#252327",
      surfaceCutout: true,
      wear: 7,
      grain: 8,
    },
  });
}
builtinMaterials.glass.push(
  recipe("Smoked gray glazing", "#6c7378", "#364044", "#383d40", 1, 1, 0, 7, 7, [9, 0, 45, 74, 69], {
    surfacePattern: "clear",
    surfaceCutout: true,
  }),
  recipe("Greenhouse glass", "#bccbbb", "#769582", "#4e6551", 1, 1, 0, 18, 10, [8, 0, 50, 67, 31], {
    surfacePattern: "clear",
    surfaceCutout: true,
  }),
  recipe("Bronze shopfront glass", "#a9926f", "#62544a", "#4c4740", 1, 1, 0, 9, 9, [10, 0, 45, 72, 59], {
    surfacePattern: "clear",
    surfaceCutout: true,
  }),
  recipe("Satin shower glass", "#d1d3d1", "#a8aaa8", "#627975", 1, 1, 0, 7, 12, [68, 0, 45, 56, 67], {
    surfacePattern: "classic",
    surfaceCutout: true,
  }),
  recipe("Fluted cabinet glass", "#c8cbc7", "#7c827d", "#465953", 1, 1, 0, 8, 10, [27, 0, 72, 67, 50], {
    surfacePattern: "fluted",
    surfaceCutout: true,
  }),
  recipe("Amber reeded glass", "#ddad67", "#8e5634", "#6b4e34", 1, 1, 0, 13, 12, [39, 0, 52, 69, 66], {
    surfacePattern: "fluted",
    surfaceCutout: true,
  }),
  recipe("Hammered privacy glass", "#bdc1bd", "#808680", "#4b6262", 1, 1, 0, 13, 14, [40, 0, 50, 62, 49], {
    surfacePattern: "hammered",
    surfaceCutout: true,
  }),
  recipe("Glass block wall", "#bdc4bf", "#858d87", "#818380", 1, 1, 0, 16, 12, [33, 0, 42, 68, 56], {
    surfacePattern: "block",
    surfaceCutout: true,
  }),
  recipe(
    "Storefront impact glass",
    "#b8bcb8",
    "#787e7a",
    "#47534e",
    1,
    1,
    0,
    12,
    11,
    [9, 79, 64, 58, 36, 50, 50, 50, 45, 54],
    { surfacePattern: "cracked", surfaceCutout: true },
  ),
  recipe(
    "Broken storefront pane",
    "#b7bbb7",
    "#6d746e",
    "#484c47",
    1,
    1,
    0,
    15,
    12,
    [13, 77, 51, 58, 46, 50, 50, 50, 53, 48, 71],
    { surfacePattern: "broken", surfaceCutout: true },
  ),
  recipe("Tempered safety glass fragments", "#b9bdb9", "#747a75", "#505650", 1, 1, 0, 9, 8, [8, 72, 60, 58, 48], {
    surfacePattern: "tempered",
    surfaceCutout: true,
  }),
  recipe(
    "Grimy storefront glass",
    "#b8bbb5",
    "#7e847b",
    "#6d6b5d",
    1,
    1,
    0,
    19,
    12,
    [14, 0, 48, 58, 22, 50, 50, 50, 50, 50, 52, 73, 61, 56],
    { surfacePattern: "clear", surfaceCutout: true },
  ),
  recipe(
    "Weathered broken pane",
    "#bbc0b7",
    "#787e76",
    "#5d5949",
    1,
    1,
    0,
    22,
    16,
    [11, 83, 62, 58, 31, 50, 50, 50, 47, 56, 70, 48, 57, 82],
    { surfacePattern: "broken", surfaceCutout: true },
  ),
  recipe(
    "Shattered storefront pane",
    "#b7bbb7",
    "#6d746e",
    "#484c47",
    1,
    1,
    0,
    15,
    12,
    [13, 49, 41, 30, 16, 97, 13, 100, 50, 50, 100, 27, 27, 100, 75],
    { surfacePattern: "broken", surfaceCutout: true, glassReflection: "strips" },
  ),
);
builtinMaterials.plastic.find((p) => p.settings.surfacePattern === "translucent").settings.surfaceCutout = true;
builtinMaterials.sand.find((p) => p.settings.surfacePattern === "wet").settings.base = "#aa9274";
builtinMaterials.snow.find((p) => p.settings.surfacePattern === "slush").settings.joint = "#726b5d";
builtinMaterials.lava.find((p) => p.settings.surfacePattern === "cooled").settings.base = "#6b5750";
builtinMaterials.fabric.find((p) => p.settings.surfacePattern === "carpet").settings.detail = [52, 65, 80, 40];
builtinMaterials.fabric.push(
  recipe("Rust and cream gingham", "#f1d9b0", "#ad492d", "#72331e", 6, 6, 0, 6, 32, [60, 52, 17, 38, 92], {
    surfacePattern: "gingham",
  }),
  recipe("Forest wool tartan", "#276254", "#132536", "#d2a358", 4, 4, 0, 12, 47, [49, 71, 48, 55, 94], {
    surfacePattern: "tartan",
  }),
  recipe("Charcoal herringbone suiting", "#919596", "#353f45", "#20242b", 11, 9, 0, 7, 30, [71, 51, 22, 51, 84], {
    surfacePattern: "herringbone",
  }),
  recipe("Gold-on-indigo damask", "#28364b", "#d4aa63", "#f0d39a", 5, 4, 0, 7, 28, [68, 62, 12, 33, 100], {
    surfacePattern: "damask",
  }),
  recipe("Ivory openwork lace", "#e7d8bd", "#f1e4cf", "#9b866f", 6, 6, 0, 8, 21, [65, 57, 13, 38, 72, 46], {
    surfacePattern: "lace",
    surfaceCutout: true,
  }),
  recipe(
    "Burgundy velvet drapes",
    "#9e3946",
    "#4e1627",
    "#521a29",
    10,
    1,
    0,
    8,
    28,
    [66,70,40,47,61,48,88,28,55,100,57,...detailDefaults("fabric").slice(11,22),83,76,2],
    { surfacePattern: "drapes", surfaceCutout: true },
  ),
  recipe(
    "Tiling teal stage curtains",
    "#386c68",
    "#1b3538",
    "#625041",
    6,
    1,
    0,
    6,
    23,
    [67, 65, 18, 47, 60, 48, 71, 29, 57, 100, 40],
    { surfacePattern: "drawnCurtains", surfaceCutout: true, curtainEdges: "tile" },
  ),
  recipe(
    "Burgundy tieback curtains",
    "#a9373e",
    "#40141c",
    "#c69255",
    6,
    1,
    0,
    8,
    26,
    [68,66,22,51,60,48,88,32,60,100,40,...detailDefaults("fabric").slice(11,22),84,61,2],
    { surfacePattern: "drawnCurtains", surfaceCutout: true, curtainEdges: "hemmed" },
  ),
  recipe(
    "Sunlit sheer linen curtain",
    "#eee4cb",
    "#b3a185",
    "#8a795f",
    12,
    1,
    0,
    4,
    17,
    [80, 44, 14, 40, 61, 48, 38, 26, 52, 62, 55],
    { surfacePattern: "sheerCurtain", surfaceCutout: true },
  ),
  recipe(
    "Vintage floral lace curtain",
    "#e6d9c1",
    "#f6eedb",
    "#a58f76",
    9,
    1,
    0,
    6,
    17,
    [78,53,15,37,92,63,49,27,52,55,56,...detailDefaults("fabric").slice(11,22),59,43,1,1,57,42,23],
    { surfacePattern: "laceCurtain", surfaceCutout: true },
  ),
  recipe("Navy chalk-stripe wool", "#233347", "#152131", "#d3cabb", 11, 1, 0, 6, 26, [68, 48, 15, 36, 100], {
    surfacePattern: "pinstripe",
  }),
  recipe("Black and ivory houndstooth", "#e9ddc4", "#cabd9d", "#282729", 7, 8, 0, 7, 25, [55, 64, 23, 43, 100], {
    surfacePattern: "houndstooth",
  }),
  recipe("Oxblood and sage argyle", "#4e6763", "#922f41", "#e2bd82", 5, 7, 0, 6, 29, [67, 60, 20, 48, 95], {
    surfacePattern: "argyle",
  }),
  recipe("Oat basket-weave linen", "#d1bb95", "#a08a62", "#66513b", 10, 10, 0, 12, 30, [58, 68, 30, 53, 83], {
    surfacePattern: "basketweave",
  }),
  recipe("Blue cotton seersucker", "#e5ddc7", "#6285a3", "#4c708a", 8, 12, 0, 9, 25, [65, 53, 21, 55, 100], {
    surfacePattern: "seersucker",
  }),
  recipe(
    "Narrow-stripe cream voile",
    "#f0e3cb",
    "#faf1da",
    "#b69e71",
    11,
    1,
    0,
    5,
    16,
    [81, 52, 15, 39, 88, 48, 42, 27, 52, 57, 43],
    { surfacePattern: "stripedVoile", surfaceCutout: true },
  ),
  recipe(
    "Ivory Swiss-dot voile",
    "#e8e0ce",
    "#f8efdc",
    "#bbad93",
    12,
    1,
    0,
    5,
    14,
    [80, 54, 14, 36, 96, 48, 39, 27, 52, 56, 45],
    { surfacePattern: "dotVoile", surfaceCutout: true },
  ),
  ...[
    ["Palace damask","drawnCurtains","#47192b","#a66047","#e6bb6d",5,83,65,2,4,28,100],
    ["Indigo linen","drapes","#254258","#a2bdc0","#ddc7a5",8,64,79,1,2,24,100],
    ["Champagne satin","drapes","#d2b78e","#f9e2bc","#a9804e",7,86,68,3,0,40,100],
    ["Sage botanical sheer","sheerCurtain","#f5ecda","#628062","#c18256",7,48,61,1,5,14,42],
    ["Art Deco velvet","drawnCurtains","#143739","#397270","#cfac6b",5,80,69,2,6,33,100],
    ["Porcelain lace","laceCurtain","#d9d8cf","#f9f6ef","#fcf4db",9,52,52,0,1,8,34],
    ["Tiling olive jacquard","drapes","#505338","#a59868","#d9c08b",6,71,42,0,4,29,100],
  ].map(([name,surfacePattern,cloth,ink,trim,folds,depth,variation,finish,pattern,density,opacity])=>
    recipe(name,cloth,ink,trim,folds,1,0,5,17,
      [76,52,21,44,87,58,depth,34,64,opacity,53,...detailDefaults("fabric").slice(11,22),74,variation,finish,pattern,53,42,density],
      {surfacePattern,surfaceCutout:true,curtainEdges:name.startsWith("Tiling")?"tile":"hemmed"})),
  recipe(
    "Crimson Persian medallion rug",
    "#872e35",
    "#243d58",
    "#e6c89e",
    9,
    12,
    0,
    15,
    26,
    [67, 66, 26, 48, 91, 48, 55, 34, 52, 100, 43, 53, 52, 41, 69, 83],
    { surfacePattern: "persianMedallion", surfaceCutout: true, rugAccent: "#688b74" },
  ),
  recipe(
    "Relaxed crimson Persian carpet",
    "#872e35",
    "#243d58",
    "#e6c89e",
    9,
    12,
    0,
    15,
    26,
    [67, 66, 26, 48, 91, 48, 55, 34, 52, 100, 43, 53, 52, 57, 74, 83, 57, 61, 55, 26, 59],
    { surfacePattern: "persianMedallion", surfaceCutout: true, rugAccent: "#688b74" },
  ),
  recipe(
    "Indigo Persian Herati rug",
    "#253a47",
    "#7f3a45",
    "#e3c59b",
    9,
    12,
    0,
    14,
    29,
    [70, 62, 24, 43, 92, 48, 55, 34, 52, 100, 43, 49, 54, 35, 66, 80],
    { surfacePattern: "persianHerati", surfaceCutout: true, rugAccent: "#819065" },
  ),
  recipe(
    "Four-garden Persian carpet",
    "#96543b",
    "#294c61",
    "#e2c29b",
    9,
    12,
    0,
    12,
    23,
    [72, 59, 20, 38, 89, 48, 55, 34, 52, 100, 43, 50, 51, 38, 61, 86],
    { surfacePattern: "persianGarden", surfaceCutout: true, rugAccent: "#567657" },
  ),
  recipe(
    "Saffron Persian boteh rug",
    "#a46f36",
    "#642e45",
    "#eee0b7",
    8,
    10,
    0,
    13,
    24,
    [66, 63, 23, 44, 93, 48, 55, 34, 52, 100, 43, 49, 50, 36, 61, 79],
    { surfacePattern: "persianBoteh", surfaceCutout: true, rugAccent: "#4c7572" },
  ),
);
builtinMaterials.window = [
  {
    name: "Office glazing",
    settings: {
      surfacePattern: "classic",
      base: "#969b98",
      alt: "#454846",
      joint: "#555b58",
      windowWall: "#777973",
      windowTrim: "#a1a79a",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 92, 80, 58, 40, 50, 50, 58, 16, 28, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Double-hung sash",
    settings: {
      surfacePattern: "residential",
      base: "#a6a7a1",
      alt: "#50534f",
      joint: "#ded3bc",
      windowWall: "#817461",
      windowTrim: "#b7aa96",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Industrial steel window",
    settings: {
      surfacePattern: "industrial",
      base: "#969b98",
      alt: "#454846",
      joint: "#555b58",
      windowWall: "#777973",
      windowTrim: "#a1a79a",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 92, 80, 58, 40, 50, 50, 58, 16, 28, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Closed shutters",
    settings: {
      surfacePattern: "shutter",
      base: "#95978c",
      alt: "#4a4c45",
      joint: "#6c6747",
      windowWall: "#796b57",
      windowTrim: "#b0a38c",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Picture window",
    settings: {
      surfacePattern: "picture",
      base: "#969b98",
      alt: "#454846",
      joint: "#555b58",
      windowWall: "#777973",
      windowTrim: "#a1a79a",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 92, 80, 58, 40, 30, 30, 58, 16, 28, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Casement window",
    settings: {
      surfacePattern: "casement",
      base: "#a6a7a1",
      alt: "#50534f",
      joint: "#ded3bc",
      windowWall: "#817461",
      windowTrim: "#b7aa96",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Georgian divided sash",
    settings: {
      surfacePattern: "georgian",
      base: "#a6a7a1",
      alt: "#50534f",
      joint: "#ded3bc",
      windowWall: "#817461",
      windowTrim: "#b7aa96",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Sliding window",
    settings: {
      surfacePattern: "slider",
      base: "#969b98",
      alt: "#454846",
      joint: "#555b58",
      windowWall: "#777973",
      windowTrim: "#a1a79a",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 92, 80, 58, 40, 50, 50, 58, 16, 28, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Awning window",
    settings: {
      surfacePattern: "awning",
      base: "#969b98",
      alt: "#454846",
      joint: "#555b58",
      windowWall: "#777973",
      windowTrim: "#a1a79a",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 92, 80, 58, 40, 50, 50, 58, 16, 28, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Craftsman window",
    settings: {
      surfacePattern: "craftsman",
      base: "#a6a7a1",
      alt: "#50534f",
      joint: "#ded3bc",
      windowWall: "#817461",
      windowTrim: "#b7aa96",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Queen Anne sash",
    settings: {
      surfacePattern: "queen",
      base: "#a6a7a1",
      alt: "#50534f",
      joint: "#ded3bc",
      windowWall: "#817461",
      windowTrim: "#b7aa96",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Transom window",
    settings: {
      surfacePattern: "transom",
      base: "#a6a7a1",
      alt: "#50534f",
      joint: "#ded3bc",
      windowWall: "#817461",
      windowTrim: "#b7aa96",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Roman round arch",
    settings: {
      surfacePattern: "roman",
      base: "#929591",
      alt: "#404440",
      joint: "#50473c",
      windowWall: "#71655a",
      windowTrim: "#b19a78",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Segmental brick arch",
    settings: {
      surfacePattern: "segmental",
      base: "#a0a49f",
      alt: "#4a4e4b",
      joint: "#645e50",
      windowWall: "#8e6149",
      windowTrim: "#aa7556",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Gothic lancet",
    settings: {
      surfacePattern: "lancet",
      base: "#929591",
      alt: "#404440",
      joint: "#50473c",
      windowWall: "#71655a",
      windowTrim: "#b19a78",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 46, 92, 88, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Gothic tracery",
    settings: {
      surfacePattern: "gothic",
      base: "#929591",
      alt: "#404440",
      joint: "#50473c",
      windowWall: "#71655a",
      windowTrim: "#b19a78",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 52, 92, 85, 40, 50, 50, 30, 65, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Fanlight window",
    settings: {
      surfacePattern: "fanlight",
      base: "#929591",
      alt: "#404440",
      joint: "#50473c",
      windowWall: "#71655a",
      windowTrim: "#b19a78",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 45, 90, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Palladian window",
    settings: {
      surfacePattern: "palladian",
      base: "#929591",
      alt: "#404440",
      joint: "#50473c",
      windowWall: "#71655a",
      windowTrim: "#b19a78",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 97, 78, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Oculus / bull's eye",
    settings: {
      surfacePattern: "oculus",
      base: "#929591",
      alt: "#404440",
      joint: "#50473c",
      windowWall: "#71655a",
      windowTrim: "#b19a78",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 75, 48, 58, 40, 55, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Tripartite bay window",
    settings: {
      surfacePattern: "bay",
      base: "#a6a7a1",
      alt: "#50534f",
      joint: "#ded3bc",
      windowWall: "#817461",
      windowTrim: "#b7aa96",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Stained glass arch",
    settings: {
      surfacePattern: "stained",
      base: "#929591",
      alt: "#404440",
      joint: "#50473c",
      windowWall: "#71655a",
      windowTrim: "#b19a78",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 52, 92, 85, 40, 50, 50, 30, 65, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
  {
    name: "Louvered window",
    settings: {
      surfacePattern: "louver",
      base: "#969b98",
      alt: "#454846",
      joint: "#555b58",
      windowWall: "#777973",
      windowTrim: "#a1a79a",
      cols: 1,
      rows: 1,
      detail: [48, 62, 53, 26, 83, 75, 58, 40, 50, 50, 58, 48, 55, 36],
      windowHead: "auto",
      windowFrame: "auto",
      windowGlass: "auto",
    },
  },
];
builtinMaterials.decal = [
  {
    name: "Blood splatter",
    settings: {
      surfacePattern: "classic",
      base: "#8b342d",
      alt: "#4b191b",
      joint: "#b55a41",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Graffiti tag",
    settings: {
      surfacePattern: "graffiti",
      base: "#91c3b9",
      alt: "#b3895d",
      joint: "#262a29",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Bullet cluster",
    settings: {
      surfacePattern: "bullet",
      base: "#494037",
      alt: "#171717",
      joint: "#b9ad96",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Branching surface cracks",
    settings: {
      surfacePattern: "cracks",
      base: "#484039",
      alt: "#191b1c",
      joint: "#9a8d76",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 35, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Warning triangle",
    settings: {
      surfacePattern: "warning",
      base: "#daa83e",
      alt: "#272b28",
      joint: "#e7d8b6",
      surfaceCutout: true,
      detail: [76, 55, 18, 100, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Oil puddle",
    settings: {
      surfacePattern: "oil",
      base: "#40382f",
      alt: "#14171a",
      joint: "#8d9181",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Ground-in grime",
    settings: {
      surfacePattern: "grime",
      base: "#74634d",
      alt: "#3f3328",
      joint: "#93816a",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Industrial sign",
    settings: {
      surfacePattern: "sign",
      base: "#d4c7a1",
      alt: "#a0382e",
      joint: "#282b27",
      surfaceCutout: true,
      detail: [76, 55, 18, 100, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Water streaks",
    settings: {
      surfacePattern: "leaks",
      base: "#8b8066",
      alt: "#4b5047",
      joint: "#b0aa93",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 65, 50, 50, 55, 40, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Scorch stain",
    settings: {
      surfacePattern: "scorch",
      base: "#5c4c3e",
      alt: "#161717",
      joint: "#90765a",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 74, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Fine blood spray",
    settings: {
      surfacePattern: "spray",
      base: "#8b342d",
      alt: "#4b191b",
      joint: "#ce775c",
      surfaceCutout: true,
      detail: [76, 85, 26, 90, 85, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Dragged blood smear",
    settings: {
      surfacePattern: "smear",
      base: "#81342c",
      alt: "#421719",
      joint: "#b6654f",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Blood drips",
    settings: {
      surfacePattern: "dripping",
      base: "#88302a",
      alt: "#4a1719",
      joint: "#bc5a45",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 65, 50, 50, 55, 40, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Single impact crater",
    settings: {
      surfacePattern: "impact",
      base: "#4b463e",
      alt: "#151718",
      joint: "#c3bcaa",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Long fissure",
    settings: {
      surfacePattern: "fissure",
      base: "#4c4438",
      alt: "#181919",
      joint: "#b6ab98",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 35, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Oil drips",
    settings: {
      surfacePattern: "oilDrips",
      base: "#40382f",
      alt: "#14171a",
      joint: "#8d9181",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 65, 50, 50, 55, 40, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Dust deposit",
    settings: {
      surfacePattern: "dust",
      base: "#9c8d68",
      alt: "#655b47",
      joint: "#d4c6a7",
      surfaceCutout: true,
      detail: [76, 85, 26, 90, 85, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Radial blast scorch",
    settings: {
      surfacePattern: "blast",
      base: "#5b4b3b",
      alt: "#161718",
      joint: "#988367",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 74, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Rust runoff",
    settings: {
      surfacePattern: "rustLeaks",
      base: "#b07842",
      alt: "#69402a",
      joint: "#bb8d58",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 65, 50, 50, 55, 40, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Parallel scratches",
    settings: {
      surfacePattern: "scratches",
      base: "#9f9d90",
      alt: "#333734",
      joint: "#d0cfc0",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 35, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Chipped paint",
    settings: {
      surfacePattern: "paintChips",
      base: "#816a50",
      alt: "#594a39",
      joint: "#c7bba7",
      surfaceCutout: true,
      detail: [76, 55, 26, 90, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Hazard stripes",
    settings: {
      surfacePattern: "hazard",
      base: "#d2a641",
      alt: "#272b28",
      joint: "#e7d8b6",
      surfaceCutout: true,
      detail: [76, 55, 18, 100, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Directional arrow",
    settings: {
      surfacePattern: "arrow",
      base: "#ded9cc",
      alt: "#4b514b",
      joint: "#7c8579",
      surfaceCutout: true,
      detail: [76, 55, 18, 100, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "",
      decalSubtext: "",
    },
  },
  {
    name: "Bolted metal sign",
    settings: {
      surfacePattern: "metalSign",
      base: "#d2d6cf",
      alt: "#214252",
      joint: "#252e2d",
      surfaceCutout: true,
      detail: [76, 55, 18, 100, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "AUTHORIZED",
      decalSubtext: "PERSONNEL ONLY",
    },
  },
  {
    name: "Stencil lettering",
    settings: {
      surfacePattern: "stencil",
      base: "#e1dfd1",
      alt: "#6f6859",
      joint: "#292d2a",
      surfaceCutout: true,
      detail: [76, 55, 18, 100, 56, 50, 50, 55, 45, 52, 50, 50, 50, 50],
      decalText: "SECTOR 04",
      decalSubtext: "",
    },
  },
];
for (const card of builtinMaterials.window) {
  const key = card.settings.surfacePattern;
  if (key === "gothic" || key === "stained") {
    card.settings.joint = "#a19477";
    card.settings.windowTrim = "#b5a184";
    card.settings.windowWall = "#6c655b";
    card.settings.detail[0] = 35;
    card.settings.detail[4] = 65;
    card.settings.detail[5] = 84;
    card.settings.detail[6] = 82;
    card.settings.detail[7] = 28;
    card.settings.detail[9] = 50;
  } else if (key === "lancet") {
    card.settings.joint = "#9a8a70";
    card.settings.windowTrim = "#b2a087";
    card.settings.detail[4] = 44;
    card.settings.detail[5] = 88;
    card.settings.detail[7] = 34;
  } else if (["fanlight", "palladian", "oculus", "roman"].includes(key)) {
    card.settings.detail[7] = 49;
  }
}
for (const [key, name, glass] of [
  ["residential", "Warm-lit sash window", "warm"],
  ["industrial", "Illuminated industrial window", "warm"],
  ["stained", "Illuminated stained glass", "stainedLit"],
]) {
  const original = builtinMaterials.window.find((p) => p.settings.surfacePattern === key);
  builtinMaterials.window.push({
    name,
    settings: { ...original.settings, detail: original.settings.detail.slice(), windowGlass: glass },
  });
}
for (const [
  surfacePattern,
  name,
  cols,
  rows,
  base,
  alt,
  joint,
  windowWall,
  windowTrim,
  band,
  lit,
  reflection,
  shades,
  frit,
  vents,
  frame,
] of [
  [
    "curtainCaptured",
    "Silver office curtain wall",
    5,
    3,
    "#687b81",
    "#3a4b4e",
    "#838b8c",
    "#4e5c60",
    "#b0b8ba",
    78,
    0,
    72,
    56,
    52,
    6,
    37,
  ],
  [
    "curtainFlush",
    "Charcoal flush-glazed tower",
    6,
    3,
    "#656d70",
    "#2d3a41",
    "#24282b",
    "#485054",
    "#656e70",
    68,
    0,
    100,
    25,
    8,
    0,
    54,
  ],
  [
    "windowWall",
    "Residential high-rise glazing",
    5,
    3,
    "#777f76",
    "#465753",
    "#525957",
    "#9e9a8e",
    "#b2b0a2",
    74,
    10,
    52,
    64,
    0,
    82,
    38,
  ],
  [
    "ribbonGlazing",
    "Concrete and ribbon glazing",
    6,
    4,
    "#6d7b80",
    "#414d52",
    "#4b5154",
    "#aca99d",
    "#beb9aa",
    76,
    0,
    64,
    52,
    38,
    14,
    36,
  ],
  [
    "curtainCaptured",
    "Office tower after hours",
    6,
    4,
    "#39474f",
    "#202e36",
    "#34393e",
    "#253039",
    "#687374",
    79,
    43,
    30,
    39,
    16,
    0,
    40,
  ],
  [
    "curtainFins",
    "Champagne fins and fritted glass",
    4,
    3,
    "#778580",
    "#485750",
    "#8b7e66",
    "#62665b",
    "#c7b695",
    78,
    0,
    69,
    45,
    88,
    6,
    60,
  ],
  [
    "windowWall",
    "Hotel tower with operable vents",
    4,
    3,
    "#5c7177",
    "#384c50",
    "#3f4747",
    "#726d65",
    "#91948c",
    95,
    23,
    65,
    81,
    12,
    100,
    45,
  ],
]) {
  builtinMaterials.window.push({
    name,
    settings: {
      surfacePattern,
      cols,
      rows,
      base,
      alt,
      joint,
      windowWall,
      windowTrim,
      detail: [frame, 33, reflection, 16, 48, band, lit, 39, shades, frit, vents, 55, 55, 46, 53, 55],
      surfaceCutout: false,
    },
  });
}
for (const [
  name,
  facadeACType,
  apartmentBayLayout,
  cols,
  rows,
  base,
  alt,
  joint,
  windowWall,
  windowTrim,
  wallMaterial,
  coverage,
  size,
  detail,
] of [
  [
    "Hong Kong tiled flats",
    "mixed",
    "mixed",
    5,
    5,
    "#727b68",
    "#333b30",
    "#767b69",
    "#a99b83",
    "#a8a18b",
    "tile",
    85,
    67,
    [48, 49, 34, 42, 71, 57, 9, 45, 57, 0, 0, 58, 55, 43, 62, 71],
  ],
  [
    "Kowloon flats with window AC",
    "window",
    "estate",
    5,
    5,
    "#727a6f",
    "#333c37",
    "#747769",
    "#a89878",
    "#bcb29c",
    "stucco",
    93,
    70,
    [36, 52, 31, 49, 72, 55, 6, 40, 64, 0, 0, 53, 55, 55, 63, 71],
  ],
  [
    "Residential tower with split AC",
    "split",
    "tower",
    5,
    5,
    "#69756f",
    "#36433f",
    "#758079",
    "#8b9b94",
    "#b1bbad",
    "tile",
    88,
    72,
    [43, 56, 36, 35, 59, 73, 7, 41, 58, 0, 0, 55, 55, 47, 56, 65],
  ],
]) {
  builtinMaterials.window.push({
    name,
    settings: {
      surfacePattern: "apartmentBays",
      cols,
      rows,
      base,
      alt,
      joint,
      windowWall,
      windowTrim,
      wallMaterial,
      wallScale: 26,
      wallRelief: 48,
      apartmentBayLayout,
      balconyColor: windowWall,
      facadeACType,
      facadeACCoverage: coverage,
      facadeACProjection: 77,
      facadeACSize: size,
      detail,
      surfaceCutout: false,
    },
  });
}
const queenAnne = builtinMaterials.window.find((card) => card.settings.surfacePattern === "queen");
queenAnne.settings.detail[7] = 23;
builtinMaterials.window.push({
  name: "Queen Anne art glass sash",
  settings: { ...queenAnne.settings, detail: queenAnne.settings.detail.slice(), windowGlass: "stained" },
});
builtinMaterials.foliage.push(
  recipe(
    "Single chestnut mushroom",
    "#ac6036",
    "#613823",
    "#e3c898",
    1,
    1,
    0,
    10,
    14,
    [0, 93, 50, 97, 35, 48, 0, 12, 0, 88, 34, 61, 30, 26, 0, 0],
    { foliageType: "mushrooms" },
  ),
  recipe(
    "Rose foxgloves",
    "#7d9346",
    "#304627",
    "#bc5887",
    1,
    1,
    0,
    8,
    15,
    [18, 96, 78, 72, 40, 58, 52, 54, 2, 94, 31, 72, 45, 28, 18, 74, 77, 66],
    { foliageType: "wildflower", flowerType: "foxglove" },
  ),
  recipe(
    "Queen Anneâ€™s lace",
    "#83954c",
    "#395425",
    "#fffbe6",
    1,
    1,
    0,
    7,
    12,
    [34, 88, 80, 53, 52, 57, 44, 62, 3, 91, 27, 35, 46, 22, 52, 79, 81, 48],
    { foliageType: "wildflower", flowerType: "lace" },
  ),
  recipe(
    "Solitary blush poppy",
    "#92a469",
    "#44573c",
    "#f5b4a8",
    1,
    1,
    0,
    8,
    14,
    [0, 98, 45, 87, 41, 64, 0, 0, 0, 95, 32, 49, 36, 22, 0, 100, 64, 0],
    { foliageType: "wildflower", flowerType: "poppy" },
  ),
  recipe(
    "Scarlet field poppies",
    "#789451",
    "#344b2d",
    "#cd3320",
    1,
    1,
    0,
    8,
    14,
    [32, 87, 87, 48, 63, 60, 52, 68, 0, 90, 40, 24, 56, 30, 35, 89],
    { foliageType: "wildflower", flowerType: "poppy" },
  ),
  recipe(
    "Rose cosmos",
    "#88a158",
    "#385632",
    "#de77a4",
    1,
    1,
    0,
    7,
    12,
    [38, 78, 85, 34, 62, 56, 60, 63, 0, 83, 32, 22, 42, 23, 59, 77],
    { foliageType: "wildflower", flowerType: "cosmos" },
  ),
  recipe(
    "Golden sunflowers",
    "#73934b",
    "#344923",
    "#f4b622",
    1,
    1,
    0,
    7,
    14,
    [18, 79, 76, 94, 32, 61, 41, 53, 0, 95, 32, 92, 63, 18, 2, 98],
    { foliageType: "wildflower", flowerType: "sunflower" },
  ),
  recipe(
    "Blue cornflowers",
    "#7e9957",
    "#3f5f3b",
    "#5374d4",
    1,
    1,
    0,
    8,
    12,
    [54, 86, 86, 35, 61, 62, 42, 75, 0, 91, 25, 19, 58, 32, 41, 69],
    { foliageType: "wildflower", flowerType: "cornflower" },
  ),
);
builtinMaterials.door = doorDefinitions.presets;
for (const [name, surfacePattern, palette, wallMaterial, doorHardware, extra] of [
  ["Cedar shoji screens", "shoji", "a47549 694329 694529 aea089 eadfc3", "stucco", "none", {}],
  [
    "Black ash shoji",
    "shoji",
    "413935 1f1918 342925 e1dacc f3eee1",
    "smooth",
    "cupPull",
    { doorMetal: "#473d37" },
  ],
  ["Kyoto lattice entrance", "koshi", "72432a 432519 502f1e 9c8d77 27221e", "timber", "none", {}],
  [
    "Smoked oak lattice",
    "koshi",
    "554a3d 28221c 332e27 c5bda8 897965",
    "stucco",
    "cupPull",
    { doorMetal: "#967250" },
  ],
  [
    "French garden doors",
    "frenchPair",
    "e6e0cc afa99b dcd6c9 ad9f89 909da0",
    "stone",
    "lever",
    { doorKeyhole: "off" },
  ],
  [
    "Paris courtyard pair",
    "frenchPair",
    "33483f 24352e 33483f c8bca3 89928d",
    "stucco",
    "scrollLever",
    { doorGlass: "warm" },
  ],
  [
    "Moroccan blue courtyard gate",
    "arched",
    "20558b 133656 d6c4a2 d7b687 969493",
    "stucco",
    "ring",
    { doorStraps: "lily", doorMaterial: "painted", doorFrameMaterial: "stone", doorStrapColor: "#232628" },
  ],
  [
    "English cottage entrance",
    "plank",
    "526753 344636 e6d6be 908474 827f74",
    "stone",
    "thumb",
    { doorStraps: "spear", doorMaterial: "painted" },
  ],
  [
    "Tuscan walnut arch",
    "arched",
    "805037 452814 9b8066 c18455 887863",
    "brick",
    "ring",
    { doorFrameMaterial: "stone", doorStraps: "none" },
  ],
]) {
  const [base, alt, joint, doorWall, doorTint] = palette.split(" ").map((c) => "#" + c);
  builtinMaterials.door.push({
    name,
    settings: {
      regional: true,
      surfacePattern,
      base,
      alt,
      joint,
      doorWall,
      doorTint,
      wallMaterial,
      doorHardware,
      doorMetal: "#45382b",
      wear: 15,
      openingPlacement: "leafBottom",
      ...extra,
    },
  });
}
for (const [name, surfacePattern, doorPane, doorGlazingShape, stainPattern, stainPalette, base, extra] of [
  ["Chapel rose in oak", "two", "half", "circle", "rose", "azure", "#805230", {doorMaterial:"wood", windowLight:"on"}],
  ["Poppy garden entrance", "flush", "full", "pointed", "rose", "forest", "#28433b", {roseMotif:"garden",roseFlower:"poppy",windowLight:"top"}],
  ["Amber sunrise arch", "arched", "full", "round", "dawn", "fire", "#542e22", {doorStraps:"none",doorHardware:"lever"}],
  ["Deco double doors", "double", "full", "flat", "deco", "pearl", "#21323c", {windowLight:"center"}],
  ["Jewel cottage diamond", "four", "half", "diamond", "jewel", "azure", "#522532", {}],
  ["Leaded French pair", "frenchPair", "full", "flat", "diamond", "forest", "#c2ac88", {}],
]) {
  builtinMaterials.door.push({name, settings:{
    surfacePattern,doorPane,doorGlazingShape,stainPattern,stainPalette,base,
    alt:"#513926",joint:"#493326",doorWall:"#a89c86",doorTint:"#544945",doorMetal:"#b0915b",
    doorGlass:"stained",wear:14,wallMaterial:"stucco",...extra,
  }});
}
for (const [type, layout, name, wallMaterial, color, scale] of [
  ["window", "industrial", "Factory window in brick masonry", "brick", "#89614f", 54],
  ["window", "casement", "Casement in cream stucco", "stucco", "#b2a48d", 45],
  ["door", "arched", "Chapel door in ashlar stone", "stone", "#a29b8a", 53],
  ["door", "service", "Service door in cast concrete", "concrete", "#92958f", 45],
]) {
  const original = builtinMaterials[type].find((card) => card.settings.surfacePattern === layout);
  builtinMaterials[type].push({
    name,
    settings: { ...original.settings, [type + "Wall"]: color, wallMaterial, wallScale: scale, wallRelief: 61 },
  });
}
for (const { settings } of builtinMaterials.window) {
  if (!settings.surfaceCutout && settings.detail) settings.detail[13] = 100;
}
// Coordinated window surrounds. Keep the original names as stable preset keys.
const windowFinishes = {
  classic: "concrete metal 777d80 343d40 717472",
  residential: "brick timber 955948 efe2c9 d4c1a6",
  industrial: "concrete steel 83817b 363e3b 595d57",
  shutter: "stucco timber e0ccad 496454 8e9075",
  picture: "timber metal 956d50 26282b 403c39",
  casement: "brick timber 895545 e3d7bc d5bc99",
  georgian: "brick molded 794739 e5dbc4 bca688",
  slider: "tile metal cabba7 727879 555650",
  awning: "concrete steel a9a69c 435153 696965",
  craftsman: "timber timber 697060 654830 bca77f",
  queen: "timber timber 784734 e6d5ac 374e46",
  transom: "stucco timber c7b598 533a2b 856244",
  roman: "stone stone a18b70 5c4936 c7ac86",
  segmental: "brick brick 985438 3f5049 d8986b",
  lancet: "stone stone 6e6960 554838 aba088",
  gothic: "stone stone 827966 6b5b49 b7ac98",
  fanlight: "stucco molded cbbaa7 45534e e1d5bc",
  palladian: "stucco timber b9916c 503a2a dfc8a5",
  oculus: "brick stone 794539 887659 d7b68c",
  bay: "timber timber 647477 eae2d3 b8b7aa",
  stained: "stone stone 756b60 6c5d4d b8a389",
  louver: "metal steel 53595b 363b3e 848783",
};
function dressWindow(settings, finish) {
  const [wallMaterial, windowFrame, wall, frame, trim] = finish.split(" ");
  Object.assign(settings, {
    wallMaterial,
    windowFrame,
    windowWall: "#" + wall,
    joint: "#" + frame,
    windowTrim: "#" + trim,
    wallScale: wallMaterial === "brick" ? 42 : 56,
    wallRelief: 48,
  });
}
for (const { settings: g } of builtinMaterials.window.slice(0, 25)) {
  const p = g.surfacePattern;
  dressWindow(g, windowFinishes[p]);
  g.detail = g.detail.slice();
  g.detail[2] = p === "picture" ? 81 : 65;
  g.detail[3] = p === "industrial" ? 36 : 12;
  g.detail[7] = Math.min(g.detail[7], 35);
  if (["industrial", "residential", "picture", "casement", "slider", "georgian"].includes(p)) {
    g.base = "#777f7f";
    g.alt = "#283336";
  }
  if (["residential", "georgian", "lancet"].includes(p)) g.detail[4] = Math.min(56, g.detail[4]);
  if (p === "awning") g.windowGlass = "frosted";
  if (p === "stained")
    Object.assign(
      g,
      g.windowGlass === "stainedLit"
        ? { stainPattern: "dawn", stainPalette: "fire" }
        : { stainPattern: "rose", stainPalette: "azure", roseMotif: "lace" },
    );
  if (g.windowGlass === "warm") Object.assign(g.detail, { 20: 73, 21: 68, 22: 74, 23: 32 });
}
for (const [name, surfacePattern, finish, windowGlass, shape, options] of [
  [
    "London brick sash",
    "georgian",
    "brick timber 763e32 e9e3d5 d3bd9c",
    "daylight",
    [45, 91, 50, 50],
    { cols: 2 },
  ],
  ["Frosted bathroom casement", "casement", "tile upvc b2bebe f1efe9 cdccc6", "frosted", [61, 55, 50, 50]],
  ["Cedar cabin picture window", "picture", "timber timber 644739 462f21 a57149", "warm", [94, 54, 50, 50]],
  ["White vinyl double slider", "slider", "stucco upvc d2c3a9 eeece4 b5ac9d", "daylight", [94, 53, 50, 50]],
  [
    "Green shutters on limewash",
    "shutter",
    "stucco timber e3dac5 325546 797658",
    "auto",
    [47, 85, 50, 50],
    { cols: 2 },
  ],
  [
    "Prairie leaded transom",
    "transom",
    "timber timber 684631 362922 a1784d",
    "stained",
    [95, 39, 70, 50],
    { stainPattern: "deco", stainPalette: "forest" },
  ],
  [
    "Paris courtyard casements",
    "casement",
    "stone timber c3af95 303a36 e0ccb0",
    "daylight",
    [57, 95, 50, 83],
    { cols: 2 },
  ],
  ["Warehouse steel grid", "industrial", "brick steel 753d2f 252b2c 49413a", "dark", [95, 72, 80, 65]],
  [
    "Machine shop clerestory",
    "awning",
    "concrete steel 8c8b80 414c47 747772",
    "warm",
    [94, 34, 86, 30],
    { rows: 2 },
  ],
  [
    "Black steel storefront",
    "classic",
    "stone metal 968e82 222526 49433f",
    "daylight",
    [96, 94, 50, 34],
    { cols: 2 },
  ],
  ["Amber brick fanlight", "fanlight", "brick timber 874936 3d3025 bf9671", "warm", [83, 79, 50, 50]],
  ["Tuscan arch", "roman", "stucco stone ca9160 574230 edcc99", "daylight", [56, 89, 50, 32]],
  ["Garden conservatory", "palladian", "stone timber b9b19f 3e5348 cfc9ad", "daylight", [96, 87, 50, 50]],
  [
    "Cobalt rose lancets",
    "gothic",
    "stone stone 6d675d 655545 a8997e",
    "stainedLit",
    [69, 98, 50, 50],
    { stainPattern: "rose", stainPalette: "azure", roseMotif: "star" },
  ],
  [
    "Forest lily tracery",
    "stained",
    "stone stone 837d6b 514c3c bab099",
    "stainedLit",
    [76, 97, 50, 50],
    { stainPattern: "rose", stainPalette: "forest", roseMotif: "garden", roseFlower: "lily" },
  ],
  [
    "Art deco lobby",
    "picture",
    "stone metal 676057 493e34 c4a26d",
    "stainedLit",
    [67, 84, 50, 50],
    { stainPattern: "deco", stainPalette: "pearl" },
  ],
  [
    "Ruby rose chapel",
    "lancet",
    "brick stone 603e32 825c42 c8ab86",
    "stainedLit",
    [38, 100, 50, 33],
    { stainPattern: "rose", stainPalette: "fire", roseMotif: "lace" },
  ],
  [
    "Pearl bullâ€™s-eye",
    "oculus",
    "stucco molded 9caaac 4c5754 e8e2d2",
    "stained",
    [74, 75, 67, 50],
    { stainPattern: "jewel", stainPalette: "pearl" },
  ],
]) {
  const [width, height, x, y] = shape;
  const settings = {
    surfacePattern,
    windowGlass,
    base: "#788487",
    alt: "#283437",
    wear: 17,
    grain: 18,
    cols: 1,
    rows: 1,
    detail: [
      34,
      65,
      72,
      12,
      width,
      height,
      70,
      26,
      x,
      y,
      55,
      36,
      65,
      100,
      75,
      78,
      87,
      24,
      55,
      31,
      82,
      58,
      100,
      16,
      60,
      10,
      61,
      59,
      62,
    ],
    ...options,
  };
  dressWindow(settings, finish);
  builtinMaterials.window.push({ name, settings });
}
surfacePatterns.decal.hazardTile = "Seamless hazard band";
const hazard = builtinMaterials.decal.find((p) => p.settings.surfacePattern === "hazard");
hazard.settings.detail[1] = 42;
hazard.settings.detail[4] = 50;
hazard.settings.detail[7] = 50;
hazard.settings.detail[8] = 56;
hazard.settings.detail[2] = 12;
builtinMaterials.decal.push({
  name: "Seamless hazard band",
  settings: { ...hazard.settings, surfacePattern: "hazardTile", detail: hazard.settings.detail.slice() },
});
const bloodLayouts = {
  bloodPool: "Blood pool",
  bloodPerimeter: "Dried perimeter stain",
  bloodAbsorb: "Absorbed blood stain",
  bloodSpatter: "Scattered spatter",
  bloodArc: "Curved spatter",
  bloodDrops: "Passive drops",
  bloodTrail: "Drip trail",
  bloodWipe: "Wiped stain",
  bloodTransfer: "Contact handprint",
};
const graffitiLayouts = { graffitiTag: "Marker handstyle", graffitiThrow: "Painted throw-up" };
Object.assign(surfacePatterns.decal, bloodLayouts, graffitiLayouts, { graffitiFlare: "Fat cap signature", graffitiHollow: "Hollow throw-up" });
materialDetails.decal.push(
  ["Satellite droplets", 42],
  ["Surface absorption", 36],
  ["Drying", 40],
  ["Contour variation", 60],
);
const bloodColors = ["#a43430", "#42191a", "#aa6854"],
  paintColors = ["#96ead3", "#008695", "#19112b"];
Object.assign(materials.decal, { base: bloodColors[0], alt: bloodColors[1], joint: bloodColors[2] });
const bloodSettings = (pattern) => {
  const d = [80, 55, 15, 94, 58, 50, 50, 45, 42, 60, 64, 50, 50, 55, 52, 36, 38, 70];
  if (pattern === "spray") {
    d[1] = 80;
    d[4] = 70;
    d[8] = 48;
    d[16] = 24;
  }
  if (pattern === "bloodSpatter") {
    d[1] = 65;
    d[4] = 74;
    d[8] = 53;
  }
  if (pattern === "bloodArc") {
    d[1] = 62;
    d[4] = 68;
    d[8] = 42;
  }
  if (pattern === "bloodPool" || pattern === "bloodAbsorb") {
    d[0] = 78;
    d[14] = 18;
    d[15] = pattern === "bloodAbsorb" ? 95 : 28;
    d[16] = pattern === "bloodAbsorb" ? 75 : 20;
  }
  if (pattern === "bloodPerimeter") {
    d[16] = 95;
    d[15] = 40;
  }
  if (pattern === "bloodDrops" || pattern === "bloodTrail") {
    d[1] = 36;
    d[8] = 60;
    d[14] = 50;
  }
  if (pattern === "bloodTransfer") {
    d[0] = 100;
    d[1] = 72;
    d[2] = 26;
    d[4] = 60;
    d[7] = 64;
    d[8] = 50;
    d[15] = 55;
    d[16] = 32;
    d[17] = 72;
  }
  if (pattern === "dripping") {
    d[1] = 45;
    d[8] = 63;
    d[4] = 85;
    d[7] = 70;
  }
  if (pattern === "smear" || pattern === "bloodWipe") {
    d[0] = 87;
    d[7] = 76;
    d[8] = 57;
  }
  return {
    surfacePattern: pattern,
    base: bloodColors[0],
    alt: bloodColors[1],
    joint: bloodColors[2],
    surfaceCutout: true,
    detail: d,
    decalText: "",
    decalSubtext: "",
  };
};
const graffitiSettings = (pattern) => {
  const d = [94, 62, 13, 100, 55, 50, 50, 75, 55, 52, 40, 50, 50, 60, 74, 68, 74, 65];
  if (pattern === "graffitiTag") {
    d[1] = 45;
    d[8] = 34;
    d[14] = 18;
    d[15] = 22;
    d[16] = 5;
    d[17] = 42;
  }
  if (pattern === "graffitiThrow") {
    d[1] = 70;
    d[8] = 75;
    d[14] = 78;
    d[15] = 78;
    d[16] = 68;
  }
  if (pattern === "stencil") {
    d[1] = 18;
    d[14] = 28;
    d[15] = 30;
    d[16] = 88;
    d[17] = 0;
    d[8] = 48;
  }
  const cols =
    pattern === "graffitiThrow"
      ? ["#ffbb61", "#dc483e", "#281e32"]
      : pattern === "stencil"
        ? ["#d7d3c3", "#9e927a", "#32322e"]
        : paintColors;
  return {
    surfacePattern: pattern,
    base: cols[0],
    alt: cols[1],
    joint: cols[2],
    surfaceCutout: true,
    detail: d,
    decalText:
      pattern === "graffitiTag"
        ? "CROW"
        : pattern === "graffitiThrow"
          ? "VOID"
          : pattern === "stencil"
            ? "SECTOR 04"
            : "ZERO",
    decalSubtext: "",
  };
};
for (const card of builtinMaterials.decal) {
  const k = card.settings.surfacePattern;
  if (["classic", "spray", "smear", "dripping"].includes(k)) card.settings = bloodSettings(k);
  if (["graffiti", "stencil"].includes(k)) card.settings = graffitiSettings(k);
}
for (const [key, name] of Object.entries(bloodLayouts))
  builtinMaterials.decal.push({ name, settings: bloodSettings(key) });
for (const [key, name] of Object.entries(graffitiLayouts))
  builtinMaterials.decal.push({ name, settings: graffitiSettings(key) });

// Street lettering recipes share editable text, stroke and paint controls.
for (const [name, surfacePattern, decalText, base, alt, joint, stroke, density, buildup, jitter, rotation] of [
  ["Silver freight", "graffitiThrow", "RUSH", "#d8d4c9", "#929eae", "#17181a", 54, 23, 32, 79, 49],
  ["Blackbook", "graffitiTag", "RIFT", "#171221", "#2a1f24", "#292225", 42, 15, 20, 88, 48],
  ["Chalk white signature", "graffitiFlare", "ECHO", "#fffbec", "#e9dbbb", "#161517", 68, 41, 68, 85, 48],
  ["Red cap", "graffitiFlare", "JET", "#c62c29", "#792218", "#171518", 88, 64, 87, 99, 53],
  ["Midnight outline", "graffitiHollow", "VOID", "#1c1923", "#101218", "#1c1923", 48, 15, 26, 90, 50],
  ["Blue hollow", "graffitiHollow", "LOOP", "#153b7a", "#1a2641", "#153b7a", 72, 27, 55, 63, 49],
  ["Sunset freight", "graffiti", "WEST", "#ffd98c", "#ea473c", "#321932", 48, 21, 24, 96, 50],
  ["Night train", "graffiti", "RAIL", "#cfacff", "#8441c6", "#1c1227", 71, 31, 65, 84, 48],
]) {
  const settings = graffitiSettings(surfacePattern);
  Object.assign(settings, { decalText, base, alt, joint });
  Object.assign(settings.detail, { 1:density, 6:rotation, 8:stroke, 15:buildup, 17:jitter });
  builtinMaterials.decal.push({ name, settings });
}
Object.assign(surfacePatterns.decal, {
  bootPrint:"Boot print", tireTrack:"Tire tread", roller:"Roller paint",
  cupRing:"Cup ring", poster:"Torn flyposter", assetLabel:"Inventory label",
});
for(const [name,surfacePattern,base,alt,joint,density,wear,spread,rotation,detail,stroke,decalText="",decalSubtext=""] of [
  ["Muddy work boot","bootPrint","#493827","#9c7955","#473a2e",35,57,35,47,68,65],
  ["Dusty hiking sole","bootPrint","#c8b794","#634e3b","#d1c0a6",81,72,85,54,98,46],
  ["Off-road track","tireTrack","#2b2421","#857766","#5c4533",21,60,8,45,48,66],
  ["Wet asphalt tread","tireTrack","#171719","#68676b","#211f23",78,39,86,52,84,71],
  ["Coffee on paper","cupRing","#743f24","#915126","#532e20",53,38,45,51,73,48],
  ["Dried water ring","cupRing","#d7cfb7","#c5c3ba","#aca99d",83,31,25,50,24,20],
  ["Painted over","roller","#dbd4bc","#918f7e","#9b9784",41,47,18,53,71,42],
  ["Primer stripe","roller","#783025","#bc5740","#602116",6,52,62,49,37,24],
  ["Static gig poster","poster","#e9d6ac","#dc4325","#1d2021",44,46,54,49,71,35,"STATIC","LIVE   /   08.24"],
  ["Night shift flyer","poster","#c7e2cf","#5685ee","#1a1b35",12,71,95,52,28,62,"NIGHT SHIFT","ROOM 02   â€¢   23.00"],
  ["Warehouse inventory","assetLabel","#f3ead2","#2d4d63","#202120",67,18,65,50,79,51,"WAREHOUSE  04","A  00318  09"],
  ["Salvage sticker","assetLabel","#edc76a","#922f1b","#252122",14,55,35,48,51,31,"SALVAGE","LOT 07   221-A"],
]) {
  const detailValues = detailDefaults("decal");
  Object.assign(detailValues,{0:87,1:density,2:wear,3:97,4:spread,6:rotation,7:detail,8:stroke});
  builtinMaterials.decal.push({name,settings:{surfacePattern,base,alt,joint,detail:detailValues,surfaceCutout:true,decalText,decalSubtext}});
}



// Creator essentials: complete, editable recipes for common environment and prop work.
const creatorPresets = {
  brick: [
    recipe("London stock and lime", "#c59b64", "#856244", "#c5b99f", 5, 14, 10, 47, 48, [50,63,65,74,35,43,76,48,8], {surfacePattern:"english"}),
    recipe("Kiln-fired herringbone", "#a95032", "#59372f", "#988470", 6, 6, 6, 24, 32, [50,25,54,84,26,22,39,18,52], {surfacePattern:"herringbone"}),
    recipe("Roman terracotta", "#c47b57", "#9a4935", "#c9bba9", 3, 16, 9, 26, 41, [33,37,58,68,31,20,54,35,17], {surfacePattern:"classic"}),
    recipe("Wire-cut charcoal", "#57514b", "#272729", "#89837a", 5, 12, 7, 12, 32, [50,10,43,62,38,6,18,7,96], {surfacePattern:"stack"}),
    recipe("Reclaimed courtyard pavers", "#a76a50", "#593c39", "#796a59", 6, 6, 7, 44, 54, [50,74,71,91,33,76,75,35,6], {surfacePattern:"basket"}),
    recipe("Yellow stock warehouse brick", "#b49b68", "#807044", "#625e4e", 4, 8, 6, 35, 28, [50, 32, 54, 48], {
      surfacePattern: "classic",
    }),
    recipe("Soot-stained factory brick", "#825845", "#513c34", "#383834", 4, 8, 7, 61, 38, [50, 58, 68, 66], {
      surfacePattern: "flemish",
      layers: [presetLayer("stains", "#363430", 32, 3, 42)],
    }),
    recipe("Damp sewer masonry", "#74735c", "#484e3d", "#333a31", 4, 8, 9, 63, 38, [50, 55, 58, 36], {
      surfacePattern: "classic",
      layers: [
        { ...presetLayer("moss", "#465637", 36, 5, 44), maskMode: "low", maskThreshold: 58 },
        presetLayer("water", "#343e35", 23, 5, 40),
      ],
    }),
    recipe("Faded blue painted brick", "#7f9c9b", "#4b6c6c", "#575b50", 5, 10, 5, 27, 18, [50, 22, 30, 25], {
      surfacePattern: "stack",
      layers: [presetLayer("peel", "#9b7258", 24, 8, 30)],
    }),
  ],
  wood: [
    recipe("Oiled cathedral oak", "#c29663", "#865433", "#50311e", 5, 2, 2, 16, 44, [44,25,9,71,13,41,21,57,13,0,3,16,96,82,59], {surfacePattern:"classic"}),
    recipe("Quarter-sawn maple", "#e1c096", "#bc8f62", "#977753", 7, 3, 2, 10, 27, [69,5,4,28,4,35,14,42,6,0,0,8,3,69,16], {surfacePattern:"horizontal"}),
    recipe("Smoked walnut parquet", "#916047", "#3c2119", "#2b1915", 6, 2, 2, 13, 32, [36,12,5,48,0,0,14,89,5,0,0,8,76,84,32], {surfacePattern:"herringbone"}),
    recipe("Rough-sawn cedar", "#ac744c", "#653f28", "#49372c", 6, 1, 4, 60, 71, [39,87,63,62,38,0,40,79,39,72,74,0,84,8,85], {surfacePattern:"horizontal"}),
    recipe(
      "Shipping crate boards",
      "#ac8b57",
      "#705532",
      "#453a28",
      5,
      2,
      3,
      48,
      50,
      [56, 55, 38, 60, 14, 12, 28, 55, 15, 88, 44, 54],
      { surfacePattern: "aligned" },
    ),
    recipe(
      "Salt-bleached pier planks",
      "#a6a797",
      "#74796c",
      "#464d45",
      6,
      3,
      4,
      67,
      54,
      [65, 35, 62, 44, 15, 22, 40, 48, 34, 70, 18, 65],
      { surfacePattern: "staggered", layers: [presetLayer("water", "#54665b", 18, 4, 34)] },
    ),
    recipe(
      "School gym parquet",
      "#bd9255",
      "#846037",
      "#57432a",
      6,
      6,
      2,
      18,
      35,
      [52, 18, 10, 48, 8, 8, 18, 38, 10, 0, 8, 16],
      { surfacePattern: "herringbone" },
    ),
    recipe(
      "Charred timber siding",
      "#4b4640",
      "#292927",
      "#202220",
      6,
      1,
      4,
      62,
      48,
      [65, 22, 72, 48, 18, 15, 35, 35, 20, 0, 24, 55],
      { surfacePattern: "lap", layers: [presetLayer("dust", "#8b8170", 13, 5, 25)] },
    ),
  ],
  metal: [
    recipe("Shipyard steel","#75818a","#384858","#192029",3,4,7,52,39,[45,76,37,28,43,100,40,52,70,47,57,65],{surfacePattern:"classic"}),
    recipe("Riveted boiler brass","#bf934c","#69462b","#382b22",3,3,6,41,32,[28,84,19,37,32,99,51,56,68,75,51,71],{surfacePattern:"stagger"}),
    recipe("Machine access panels","#567271","#293837","#172022",2,3,6,29,27,[38,85,14,18,36,99,48,63,62,0,21,56,0,97],{surfacePattern:"bolted"}),
    recipe("Bolted gunmetal","#48505a","#262729","#101419",3,2,9,29,21,[43,98,10,22,27,100,56,48,62,25,33,49],{surfacePattern:"bolted"}),
    recipe("Arc-welded hull","#7a7c82","#44414a","#302f35",2,3,7,37,31,[54,0,22,34,38,100,69,0,84,31,44,47],{surfacePattern:"welded"}),
    recipe("Welded weathering steel","#875337","#4c2d22","#412718",3,2,5,87,56,[13,0,80,43,61,78,33,0,72,56,35,22],{surfacePattern:"welded"}),
    recipe("Red oxide cladding","#a04332","#62251b","#32211e",4,3,4,44,29,[20,0,24,30,42,99,42,22,84,51,22,53,90,95],{surfacePattern:"boxRib"}),
    recipe("Hangar siding","#a1a7a5","#6e7a83","#383e41",5,3,4,32,28,[39,0,13,16,38,98,63,28,74,26,26,46,100,14],{surfacePattern:"boxRib"}),
    recipe("Aluminum five-bar","#b9bfc1","#717a83","#363e43",2,2,3,33,32,[45,0,4,16,32,100,46,53,62,62,35,63],{surfacePattern:"fiveBar"}),
    recipe("Oily workshop tread","#564d41","#312f2a","#242420",3,3,3,69,41,[25,0,49,36,47,92,48,71,76,77,67,82],{surfacePattern:"fiveBar"}),
    recipe("Speaker grille","#292932","#13151a","#121217",6,6,2,24,32,[34,0,4,21,48,98,57,67,49,75,12,48,0,87],{surfacePattern:"perforated"}),
    recipe("Punched stainless screen","#b3b4b7","#7c848d","#40434a",4,4,4,14,16,[81,0,2,15,27,100,72,44,56,49,21,41],{surfacePattern:"perforated"}),
    recipe("Spangled zinc","#b9c5cc","#697681","#4b555b",1,1,0,18,25,[18,0,6,12,44,94,35,0,0,0,11],{surfacePattern:"galvanized"}),
    recipe("Galvanized duct","#a7acab","#58656a","#353635",1,1,0,37,25,[21,0,12,21,47,97,76,0,0,0,38],{surfacePattern:"galvanized"}),
    recipe("Turned titanium","#898793","#575461","#393641",1,1,0,14,11,[74,0,0,5,29,100,76,0,0,0,12],{surfacePattern:"turned"}),
    recipe("Machined brass","#e2b465","#9b6632","#493328",1,1,0,13,14,[66,0,0,4,24,100,47,0,0,0,9],{surfacePattern:"turned"}),
    recipe("Watchmaker silver","#c3c6cb","#767f86","#3b4147",8,8,0,8,12,[73,0,0,3,23,100,12,0,0,0,7],{surfacePattern:"perlage"}),
    recipe("Engine-turned nickel","#bba88e","#8a765c","#4d4134",5,5,0,21,14,[81,0,2,6,29,100,20,0,0,0,11],{surfacePattern:"perlage"}),
    recipe("Blue mill scale","#656674","#202b39","#141517",1,1,0,56,43,[35,0,24,43,46,91,48,0,0,0,41,46],{surfacePattern:"mill"}),
    recipe("Black forge iron","#443e37","#1d1918","#151312",1,1,0,73,64,[26,0,38,74,56,90,19,0,79,0,38,31],{surfacePattern:"hammered"}),
    recipe("Galvanized warehouse roofing", "#a7b0af", "#737e7e", "#4a5557", 5, 2, 2, 16, 32, [70, 18, 12, 20], {
      surfacePattern: "corrugated",
    }),
    recipe("Worn loading-bay diamond plate", "#777d78", "#464f4d", "#2e3735", 4, 4, 3, 56, 38, [48, 42, 40, 35, 47, 93, 53, 46, 54, 53], {
      surfacePattern: "tread",
      layers: [{ ...presetLayer("rust", "#91613e", 27, 7, 35), maskMode: "low", maskThreshold: 50 }],
    }),
    recipe("Patinated copper standing seam", "#6d9690", "#436c65", "#364d47", 5, 2, 3, 51, 29, [42, 18, 52, 22, 54, 87, 40, 35, 60, 20], {
      surfacePattern: "ribbed",
      layers: [presetLayer("stains", "#4b6654", 22, 4, 35)],
    }),
    recipe(
      "Scratched freight-container steel",
      "#637e86",
      "#3b5159",
      "#283b43",
      3,
      3,
      4,
      49,
      32,
      [56, 70, 36, 42],
      {
        surfacePattern: "classic",
        layers: [presetLayer("scratches", "#b0afa0", 22, 14, 37), presetLayer("rust", "#8a573c", 20, 6, 30)],
      },
    ),
  ],
  concrete: [
    recipe("Museum formwork", "#b9b6ab", "#777872", "#514e49", 2, 3, 1, 21, 30, [43, 41, 0, 23, 60], {surfacePattern:"ties"}),
    recipe("Rain-darkened underpass", "#898982", "#494f49", "#393930", 2, 2, 4, 69, 47, [70, 66, 35, 94, 67], {surfacePattern:"ties",seed:3788}),
    recipe("Ivory ground aggregate", "#e8dec7", "#837b6f", "#706d62", 1, 1, 0, 9, 19, [78, 16, 0, 5, 31], {surfacePattern:"honed"}),
    recipe("Charcoal polished screed", "#676866", "#2e3334", "#393935", 1, 1, 0, 17, 17, [32, 26, 4, 8, 37], {surfacePattern:"honed"}),
    recipe("Spalled coastal pier", "#aca89d", "#696a65", "#625d54", 1, 1, 0, 68, 58, [77, 72, 49, 71, 87], {surfacePattern:"spalled",seed:3045}),
    recipe("Sandstone ribbed precast", "#c8b08e", "#8e775e", "#675044", 14, 1, 0, 26, 29, [32, 37, 0, 17, 81], {surfacePattern:"fluted"}),
    recipe("Broomed sidewalk", "#a8a498", "#716c5e", "#545249", 1, 1, 0, 37, 53, [64, 45, 22, 23, 72], {surfacePattern:"broom"}),
    recipe("Parking-garage expansion slabs", "#a09f94", "#787a70", "#50574e", 4, 4, 3, 34, 37, [38, 40, 20, 27], {
      surfacePattern: "slabs",
    }),
    recipe("Timber-form retaining wall", "#939b90", "#626f66", "#48574d", 3, 6, 1, 36, 29, [40, 30, 18, 22], {
      surfacePattern: "boardform",
    }),
    recipe("Watermarked service tunnel", "#878e7c", "#535e4f", "#3b4539", 1, 1, 0, 57, 40, [47, 52, 30, 62], {
      surfacePattern: "classic",
      layers: [presetLayer("water", "#405744", 30, 5, 44)],
    }),
  ],
  tile: [
    recipe("Aged turquoise pool mosaic", "#78aaa5", "#477e7e", "#6c796b", 8, 8, 5, 29, 15, [28, 32, 23, 35], {
      surfacePattern: "classic",
    }),
    recipe("Cracked ivory bathroom tiles", "#c9c6b4", "#9d9f8d", "#626755", 4, 4, 4, 46, 17, [22, 37, 44, 46], {
      surfacePattern: "classic",
      layers: [presetLayer("cracks", "#535747", 24, 4, 26)],
    }),
    recipe("Glazed terracotta hex floor", "#b78462", "#805941", "#6c6151", 6, 6, 4, 23, 23, [47, 34, 22, 30], {
      surfacePattern: "hex",
    }),
  ],
  stone: [
    recipe("Cold fortress granite", "#8a9699", "#55636b", "#3d4d54", 3, 4, 8, 48, 39, [45, 42, 70, 30], {
      surfacePattern: "stack",
    }),
    recipe("Moss-lined garden ledgestone", "#a09c7d", "#6d7358", "#49543c", 4, 6, 8, 61, 39, [65, 43, 68, 42], {
      surfacePattern: "ledge",
      layers: [{ ...presetLayer("moss", "#536739", 32, 6, 42), maskMode: "low", maskThreshold: 60 }],
    }),
  ],
  plaster: [
    recipe(
      "Nicotine-stained hallway plaster",
      "#b6ad8a",
      "#898267",
      "#6d614b",
      4,
      8,
      2,
      37,
      26,
      [30, 35, 23, 58],
      { surfacePattern: "classic", layers: [presetLayer("stains", "#7e7148", 22, 3, 35)] },
    ),
    recipe("Burnished terracotta", "#c87e5e", "#80392b", "#643b27", 4, 8, 0, 18, 18, [75, 16, 0, 9, 38], {surfacePattern:"venetian"}),
    recipe("Deep teal marmorino", "#508181", "#173737", "#202825", 4, 8, 0, 23, 12, [39, 11, 0, 5, 42], {surfacePattern:"venetian",seed:1605}),
    recipe("Chalk limewash", "#efe4cf", "#bda88f", "#958571", 4, 8, 0, 24, 28, [94, 24, 0, 15, 34], {surfacePattern:"limewash"}),
    recipe("Ochre courtyard render", "#d5a050", "#98562c", "#76472c", 4, 8, 0, 52, 54, [42, 61, 0, 54, 84], {surfacePattern:"skip"}),
    recipe("White knockdown stucco", "#d9d6cb", "#9e9a8b", "#786856", 4, 8, 0, 23, 25, [86, 29, 0, 12, 77], {surfacePattern:"skip"}),
    recipe("Dragged sand finish", "#b3a18d", "#85725d", "#695039", 4, 8, 0, 36, 54, [52, 58, 0, 29, 68], {surfacePattern:"drag"}),
    recipe("Faded blue over brick", "#8ba7ae", "#74746a", "#9d553e", 3, 8, 0, 67, 57, [47, 61, 51, 65, 82], {surfacePattern:"exposed",seed:1903}),
    recipe("Chipped mint-painted plaster", "#9db3a0", "#6b8a78", "#9c8067", 4, 8, 3, 48, 29, [40, 38, 62, 29], {
      surfacePattern: "peeling", seed: 35882,
    }),
  ],
  panel: [
    recipe("Sage Shaker wainscot", "#899283", "#626f65", "#485649", 4, 2, 0, 8, 7, [70,24,4,0,47,8,34,20], {surfacePattern:"shaker"}),
    recipe("Library walnut", "#916248", "#4f2e20", "#402517", 3, 2, 1, 20, 23, [82,69,9,0,53,94,63,62], {surfacePattern:"raised"}),
    recipe("Ivory boiserie", "#e1d5bc", "#b9ab99", "#a89d87", 3, 3, 1, 7, 8, [88,46,3,0,35,4,42,19], {surfacePattern:"raised"}),
    recipe("Charred cedar battens", "#494440", "#23211e", "#1e1916", 8, 1, 0, 16, 28, [82,21,7,45,42,78,17,57], {surfacePattern:"batten"}),
    recipe("Fluted honey oak", "#c89560", "#875534", "#594233", 5, 1, 0, 9, 19, [65,85,0,0,73,68,48,32], {surfacePattern:"ribbed"}),
    recipe("Worn cargo-bay wall panels", "#637f7e", "#3e5d5c", "#283d3c", 3, 3, 5, 39, 25, [62, 42, 42, 74], {
      surfacePattern: "stagger",
      layers: [presetLayer("edge", "#b0ab8d", 17, 9, 30)],
    }),
    recipe("Aged elevator wall cladding", "#aaa58f", "#777c6d", "#474f46", 4, 2, 3, 22, 18, [54, 36, 26, 34], {
      surfacePattern: "horizontal",
    }),
  ],
  mechanical: [
    recipe("Server-rack ventilation grille", "#4f5c66", "#2f3c48", "#1c2934", 6, 6, 3, 22, 20, [70, 65, 45, 20], {
      surfacePattern: "classic",
    }),
    recipe("Olive electrical access cabinet", "#7b8562", "#4b563f", "#303b2d", 3, 3, 4, 36, 24, [54, 61, 72, 38], {
      surfacePattern: "machinery",
      layers: [presetLayer("scratches", "#a3a18a", 15, 11, 26)],
    }),
  ],
  fence: [
    recipe("Oxidized storm-drain grate", "#82755d", "#4d4d40", "#292f29", 5, 5, 3, 49, 34, [45, 57, 70, 63], {
      surfacePattern: "grate",
      surfaceCutout: true,
    }),
    recipe("Galvanized utility wire mesh", "#a6b2ac", "#6d8079", "#354a43", 8, 8, 2, 12, 17, [30, 58, 52, 10], {
      surfacePattern: "mesh",
      surfaceCutout: true,
    }),
  ],
  fabric: [
    recipe("Burgundy train-seat upholstery", "#8e5362", "#573747", "#352a36", 8, 8, 3, 32, 22, [48, 66, 35, 56], {
      surfacePattern: "upholstery",
    }),
    recipe("Olive equipment canvas", "#8d9468", "#59613e", "#3d462f", 10, 10, 2, 28, 26, [58, 62, 32, 48], {
      surfacePattern: "classic",
    }),
    recipe("Blue office carpet", "#607184", "#3c4e62", "#293e50", 8, 8, 2, 31, 29, [44, 62, 71, 38], {
      surfacePattern: "carpet",
      layers: [presetLayer("stains", "#3b4449", 15, 3, 25)],
    }),
  ],
  leather: [
    recipe("Worn oxblood chair leather", "#86504a", "#4d302e", "#b38c69", 7, 7, 3, 35, 25, [55, 46, 58, 62], {
      surfacePattern: "stitched",
    }),
  ],
  rubber: [
    recipe("Factory anti-slip rubber mat", "#545c55", "#303b34", "#263129", 6, 8, 3, 29, 25, [62, 52, 44, 26], {
      surfacePattern: "mat",
    }),
  ],
  plastic: [
    recipe("Yellowed computer casing", "#c7bea0", "#a19b80", "#6c7162", 4, 4, 2, 28, 19, [44, 30, 32, 25], {
      surfacePattern: "scratch",
    }),
  ],
  paper: [
    recipe("Used corrugated shipping carton", "#b79762", "#896b42", "#625137", 5, 5, 2, 42, 29, [62, 45, 37, 60], {
      surfacePattern: "corrugated",
      layers: [presetLayer("stains", "#6f6546", 16, 3, 25)],
    }),
  ],
  marble: [
    recipe("Mid-century lobby terrazzo", "#beb9a3", "#7b877c", "#56645d", 5, 5, 1, 15, 14, [94, 35, 30, 65], {
      surfacePattern: "terrazzo",
    }),
    recipe("Black-and-gold hotel marble", "#353c3c", "#4c5048", "#af9860", 4, 4, 1, 10, 9, [32, 18, 45, 15], {
      surfacePattern: "dark",
    }),
  ],
  dirt: [
    recipe("Compacted park gravel path", "#9a9076", "#6d705b", "#4e5744", 1, 1, 0, 40, 55, [48, 65, 38, 20], {
      surfacePattern: "gravel",
    }),
    recipe("Dry clay riverbed", "#ad8762", "#815f42", "#5e4934", 1, 1, 0, 50, 39, [25, 18, 57, 23], {
      surfacePattern: "cracked",
    }),
  ],
  grass: [
    recipe(
      "Overgrown industrial verge",
      "#87934e",
      "#4a6033",
      "#7d6746",
      1,
      1,
      0,
      41,
      37,
      [68, 68, 44, 58, 38, 66],
      { surfacePattern: "patchy" },
    ),
  ],
  rock: [
    recipe("Layered canyon sandstone", "#b9936c", "#866043", "#624c3a", 5, 6, 3, 45, 35, [54, 53, 64, 77], {
      surfacePattern: "sandstone",
    }),
    recipe("Dark volcanic cliff face", "#697472", "#3e4f4d", "#2d3e3e", 5, 5, 3, 54, 40, [57, 66, 69, 38], {
      surfacePattern: "classic",
    }),
  ],
  sand: [
    recipe("Wind-rippled dune sand", "#cbb17c", "#a18756", "#776642", 5, 5, 1, 21, 33, [62, 59, 38, 28], {
      surfacePattern: "dunes",
    }),
  ],
  snow: [
    recipe("Dirty packed roadside snow", "#c9d0c9", "#98a89f", "#747d6a", 4, 4, 1, 45, 30, [42, 32, 30, 77], {
      surfacePattern: "slush",
    }),
  ],
  bark: [
    recipe("Weathered pine trunk", "#927b5a", "#594732", "#3c3327", 6, 5, 3, 46, 39, [60, 68, 61, 43], {
      surfacePattern: "pine",
    }),
  ],
  moss: [
    recipe("Lichen-covered old stone", "#a5a17a", "#6e7d50", "#58614a", 7, 7, 2, 34, 30, [48, 56, 55, 40], {
      surfacePattern: "lichen",
    }),
  ],
  foliage: [
    recipe(
      "Climbing ivy card",
      "#7c9b57",
      "#355b3b",
      "#9e9264",
      1,
      1,
      0,
      14,
      16,
      [62, 81, 75, 64, 58, 63, 25, 68, 8, 74, 30, 38, 55, 44, 70, 40],
      { foliageType: "ivy" },
    ),
    recipe(
      "Woodland mushroom cluster",
      "#ae8f6b",
      "#65543c",
      "#dbcb9e",
      1,
      1,
      0,
      14,
      18,
      [48, 59, 71, 68, 38, 57, 35, 68, 12, 63, 27, 52, 45, 26, 44, 64],
      { foliageType: "mushrooms" },
    ),
    recipe(
      "Dry scrub bush card",
      "#a49b62",
      "#666c3d",
      "#a3865a",
      1,
      1,
      0,
      29,
      20,
      [62, 67, 86, 56, 62, 71, 38, 75, 48, 62, 44, 42, 55, 45, 75, 40],
      { foliageType: "bush" },
    ),
  ],
};
for (const [type, recipes] of Object.entries(creatorPresets)) builtinMaterials[type].push(...recipes);

// The first five mechanical names retain their favorite keys.
for (const [name, surfacePattern, palette, cols, rows, detail, wear=24, grain=27] of [
  ["Ventilation grille","classic","91999a 4b5659 161c1c",2,3,[62,48,42,33,6,33,44]],
  ["Pipe manifold","pipes","788889 b28759 20292c",4,2,[75,57,54,43,4,51,50]],
  ["Desktop motherboard","pcbDesktop","194937 bda77e 101716",1,1,[48,61,58,28,12,39,46,18,75,0,0,0,64],14,13],
  ["Graphics card","pcbGraphics","233437 d6ae56 0f1113",1,1,[48,61,58,28,18,39,46,18,75,0,0,0,64],14,13],
  ["CPU socket module","pcbProcessor","255440 c8ad68 151919",1,1,[48,61,58,28,20,39,46,18,75,0,0,0,64],14,13],
  ["Transistor radio","pcbRadio","837132 dea036 201710",1,1,[48,61,58,28,5,39,46,18,75,0,0,0,64],14,13],
  ["DVD player","pcbDisc","226349 d6a14d 141b17",1,1,[48,61,58,28,12,39,46,18,75,0,0,0,64],14,13],
  ["Digital camera","pcbCamera","214b41 da8731 101612",1,1,[48,61,58,28,15,39,46,18,75,0,0,0,64],14,13],
  ["Vehicle ECU","pcbVehicle","305d48 9aa8ab 151b19",1,1,[48,61,58,28,11,39,46,18,75,0,0,0,64],14,13],
  ["TV power supply","pcbPower","996b32 ecb933 221917",1,1,[48,61,58,28,5,39,46,18,75,0,0,0,64],14,13],
  ["Television mainboard","pcbTV","24533a c5ad6e 181c19",1,1,[48,61,58,28,10,39,46,18,75,0,0,0,64],14,13],
  ["Circuit panel","electronic","28604c c69d49 101616",3,3,[52,54,31,23,8,28,22,11,72,0,94]],
  ["Heat sink","heatsink","9da8ac 37414a 191e23",2,2,[46,64,44,25,11,23,36]],
  ["Machine access panel","machinery","647d85 394954 151b20",2,2,[44,62,70,34,5,38,32]],
  ["Compressor station","console","547573 b44327 151c20",1,1,[66,60,69,47,6,43,50,48,62,0,86,64,68,4,7,68]],
  ["Submarine controls","console","394954 edab48 11151c",1,1,[56,63,48,55,9,51,26,63,47,0,91,35,91,6,12,36],64,57],
  ["Auxiliary power rack","powerRack","c5c1ad 99372a 1b252b",1,1,[59,51,67,41,4,23,37,32,59,0,78,56,47,3,6,62]],
  ["Server room wall","powerRack","566374 52bdba 131920",2,2,[68,61,44,39,6,34,43,21,60,0,100,46,99,5,4,80]],
  ["Mill drive","driveBay","53605c c59650 171a19",1,1,[62,66,68,62,5,51,57,69,70,0,91,37,60,4,9,45],64,51],
  ["Foundry machinery","driveBay","865738 dba04c 271d18",2,1,[83,69,76,66,4,48,44,73,46,0,56,62,91,3,6,72],76,61],
  ["Brass reduction drive","gear","455355 bd8442 171816",2,2,[80,63,76,43,11,33,36,54,70,0,0,22,78]],
  ["Pitted iron gears","gear","574339 807669 1d1917",3,3,[59,78,80,89,7,53,71,86,31,0,0,48,95],87,82],
  ["Precision watch wheel","gear","6f5140 d6b677 231e1a",1,1,[43,49,32,14,23,16,24,16,91,0,0,9,12],9,14],
  ["Air handler rotor","turbine","909c9e b56833 171d22",1,1,[75,72,72,46,17,36,57,30,71,0,0,33,0]],
  ["Cooling cartridge","turbine","526068 889496 161b22",3,3,[42,46,29,17,9,28,28,19,52,0,0,9,91]],
  ["Boiler pressure dials","gauge","5c6963 b03019 1e2320",2,2,[50,55,74,47,10,37,48,38,68,0,0,59,92,4,7,62,2],54,36],
  ["Marine instrument","gauge","ae8253 952c22 20272a",1,1,[77,69,61,37,12,39,64,39,77,0,0,68,0,4,7,62,4]],
  ["Tank level","gauge","55675e 963b23 181c1b",1,1,[53,62,54,33,10,35,39,21,65,0,0,73,0,4,7,62,9]],
  ["Air line pressure","gauge","434950 b12b16 181b20",1,1,[61,50,56,41,8,46,42,28,68,0,0,55,0,4,7,62,3]],
  ["Coolant temperature","gauge","50697a b12d24 161e23",1,1,[44,53,57,22,14,41,54,30,71,0,0,77,0,4,7,62,5]],
  ["Switchboard voltmeter","gauge","353734 96291c 171911",1,1,[58,56,31,34,12,49,50,45,66,0,0,74,0,4,7,62,7]],
  ["Service disconnects","breaker","d3cec0 a83b24 232426",1,3,[62,46,36,23,8,27,47,16,67,0,78,70,44]],
  ["Emergency switchboard","breaker","4f565b ec9c22 0f1619",2,2,[73,61,39,49,5,44,32,40,63,0,95,55,80]],
  ["Braided signal loom","cables","667781 c57836 1a2327",2,2,[72,62,64,31,9,33,36,23,54,0,0,0,87]],
  ["Insulated power runs","cables","9f3825 d8bf8a 2a2721",2,3,[84,73,68,50,5,52,63,33,52,1,0,0,86]],
  ["Oxidized copper lines","pipes","9b6340 527d73 2e2622",2,4,[89,54,81,68,4,59,81,63,44,1],72,59],
  ["Stainless coolant lines","pipes","abb3b6 304760 12181b",6,1,[81,49,34,15,12,19,39,21,89],11,14],
  ["Black honeycomb intake","honeycomb","3e4548 837e73 121617",2,2,[86,42,42,33,13,18,23,24,61]],
  ["Perforated safety screen","honeycomb","c98a33 6b5041 161e20",3,2,[64,51,76,58,8,52,55,62,53],61,54],
  ["Copper cooling fins","heatsink","a56a47 b29a79 2a211d",2,3,[63,71,52,51,16,14,31,40,66,1]],
  ["Relay logic board","electronic","253748 d47c34 10161c",2,2,[34,53,0,19,13,23,38,10,75,1,89],15,17],
  ["Yellow service hatches","machinery","bc852e 50524b 26221c",3,2,[64,65,88,74,4,52,64,88,51],72,62],
]) {
  const [base,alt,joint]=palette.split(" ").map(s=>"#"+s);
  const card=recipe(name,base,alt,joint,cols,rows,3,wear,grain,detail,{surfacePattern});
  if (surfacePattern==="powerRack") card.settings.detail[16]=name==="Server room wall"?8:7;
  if (surfacePattern==="driveBay") card.settings.detail[16]=4;
  if (surfacePattern.startsWith("pcb")) card.settings.surfaceCutout=true;
  if (name==="Compressor station") card.settings.seed=8242;
  const existing=builtinMaterials.mechanical.find(c=>c.name===name);
  if (existing) existing.settings=card.settings;
  else builtinMaterials.mechanical.push(card);
}

// Keep the original preset names and order for existing favorites.
for (const [roadLayout, layout] of Object.entries(roadLayouts)) {
  const original = builtinMaterials.road.find(card => card.settings.roadLayout === roadLayout);
  if (layout.network) {
    const connected = recipe(original?.name || layout.label, "#464a4b", "#ddc264", "#e4e1d5", 2,4,0,
      35,58,[36,58,30,20],{roadLayout,...roadLayoutDefaults(roadLayout)});
    if (original) original.settings = connected.settings;
    else builtinMaterials.road.push(connected);
    continue;
  }
  if (original) continue;
  const {alt,joint} = roadPaintDefaults(roadLayout);
  const worn = ["slowText","busText","angleParking","edge"].includes(roadLayout);
  builtinMaterials.road.push(recipe(layout.label,worn ? "#55534e" : "#414447",alt,joint,2,4,0,
    worn ? 58 : 26, 50,[35,54,worn ? 47 : 19,worn ? 40 : 14],
    {roadLayout,...roadLayoutDefaults(roadLayout)}));
}

for (const [name,pattern,inks,detail] of Object.values(camoPrints)) {
  const [base,alt,joint,camo4,camo5,camo6]=inks.split(" ").map(s=>"#"+s);
  for (const type of ["flat","fabric"]) {
    const cloth=type==="fabric";
    builtinMaterials[type].push({name, settings:{surfacePattern:"camo"+pattern,base,alt,joint,camo4,camo5,camo6,
      detail:[...detail],cols:8,rows:8,grain:cloth?58:0,wear:cloth?14:0}});
  }
}
