"use strict";

function glazingRelief(kind, x, y, f, q) {
  if (kind === "frosted") return (f - 0.5) * 0.046 + (q - 0.5) * 0.029;
  if (kind === "stained" || kind === "stainedLit") {
    // Broad, tileable sheet distortion. Per-piece tilt is applied in createMaps.
    const u = x * Math.PI * 2, v = y * Math.PI * 2;
    return Math.sin(2 * u + v + Math.sin(2 * v) * 0.7) * 0.0012 +
      Math.sin(u - 3 * v + Math.cos(u) * 0.45) * 0.00045;
  }
  if (kind === "boarded") {
    const t = frac(y * 4),
      gap = 1 - smoothstep(0.016, 0.062, Math.min(t, 1 - t));
    const fiber = Math.sin((y * 77 + Math.sin(x * 10) * 0.2) * Math.PI * 2);
    return -0.088 * gap + 0.026 * (1 - (2 * t - 1) ** 2) + 0.013 * fiber + (f - 0.5) * 0.021;
  }
  return 0;
}
function glazingReflection(x, y, cloud, softness) {
  const skyline = 0.6 + Math.sin(x * 8) * 0.046 + Math.sin(x * 23 + 0.8) * 0.019 + (cloud - 0.5) * 0.11;
  const sky = 1 - smoothstep(skyline - 0.075 - softness, skyline + 0.055 + softness, y + x * 0.13);
  const sheen = 1 - smoothstep(0.055, 0.19 + softness, Math.abs(y + x * 0.24 - 0.26));
  return (sky - 0.5) * 29 + sheen * 11;
}
function frameRelief(kind, cross, along, pitch, a, f, q) {
  // Smooth finishes have broad, shallow waviness. Grain belongs in roughness.
  if (kind === "paintedMetal") return (a - 0.5) * 0.002 + (f - 0.5) * 0.0006;
  if (kind === "metal" || kind === "steel") return (a - 0.5) * 0.0016;
  const grain = Math.sin((cross * pitch + Math.sin(along * 17 + a * 2) * 0.21) * Math.PI * 2) * 0.5 + 0.5;
  if (kind === "wood" || kind === "timber" || kind === "molded")
    return 0.024 - grain ** 7 * 0.055 + (f - 0.5) * 0.024;
  if (kind === "painted") return (f - 0.5) * 0.021 + (q - 0.5) * 0.016 - grain ** 8 * 0.011;
  if (kind === "stone" || kind === "brick" || kind === "plain") {
    const pores = smoothstep(0.57, 0.85, 0.6 * f + 0.4 * q),
      carved = kind === "stone" ? 1 : kind === "brick" ? 0.85 : 0.6;
    return carved * ((a - 0.5) * 0.055 + (f - 0.5) * 0.056 - pores * 0.05);
  }
  return (f - 0.5) * 0.008;
}
function openingWallSample(g, u, v, W, n, m, a, f, q) {
  const kind = g.wallMaterial;
  if (!kind || kind === "smooth") return null;
  const scale = (g.wallScale ?? 50) / 100,
    relief = (g.wallRelief ?? 50) / 100;
  const size = Math.max(3, Math.round(18 - 15 * scale));
  let shade = 0,
    height = 0,
    rough = 0.8,
    metallic = 0;
  if (kind === "brick" || kind === "stone" || kind === "tile") {
    const rows = kind === "brick" ? size * 2 : kind === "stone" ? Math.max(2, Math.round(size * 0.65)) * 2 : size;
    const xCount = kind === "stone" ? Math.max(2, Math.round(size * 0.58)) : size;
    const row = Math.floor(v * rows),
      X = u * xCount + (kind === "tile" ? 0 : (row % 2) * 0.5),
      Y = frac(v * rows),
      x = frac(X);
    const chipped =
      kind === "stone" ? (0.5 - f) * 0.047 + (a - 0.5) * 0.05 : kind === "brick" ? (f - 0.5) * 0.019 : 0;
    const edge = Math.min(Math.min(x, 1 - x), Math.min(Y, 1 - Y)) + chipped;
    const aa = Math.min(0.065, Math.max(0.003, (Math.max(rows, xCount) * 0.55) / W));
    const face = smoothstep(0.026 - aa, 0.026 + aa, edge),
      lip = smoothstep(0.028, 0.077, edge);
    const tone = hash2(mod(Math.floor(X), xCount), row, g.seed + 1801) - 0.5,
      grain = (a - 0.5) * 0.6 + (f - 0.5) * 0.28 + (q - 0.5) * 0.12;
    const grout = kind === "brick" ? 17 : kind === "tile" ? -25 : -13;
    const faceTone =
      tone * (kind === "stone" ? 33 : kind === "brick" ? 27 : 10) +
      grain * (kind === "stone" ? 47 : kind === "brick" ? 24 : 9) -
      (1 - lip) * 15;
    shade = mix(grout + (f - 0.5) * 10, faceTone, face);
    height =
      face * (kind === "stone" ? 0.061 : 0.047) * (0.45 + lip * 0.55) -
      0.027 +
      grain * (kind === "stone" ? 0.062 : kind === "brick" ? 0.036 : 0.009) * face;
    rough = mix(0.87, kind === "tile" ? 0.24 : kind === "stone" ? 0.83 : 0.77, face) + grain * 0.07;
  } else if (kind === "timber" || kind === "metal") {
    const course = v * size,
      board = Math.floor(course),
      y = frac(course),
      aa = Math.max(0.001, Math.min(0.06, (size * 0.55) / W));
    const groove = 1 - smoothstep(0.012 - aa, 0.021 + aa, Math.min(y, 1 - y));
    const grade = hash2(0, board, g.seed + 1803) - 0.5;
    const fibers = Math.sin((y * 26 + (m - 0.5) * 1.9 + (n - 0.5) * 0.8) * Math.PI * 2) * 0.5 + 0.5;
    const grain = (fibers ** 6 - 0.2) * (1 - smoothstep(0.1, 0.34, aa * 26));
    const boardFace = (0.5 - y) * (kind === "timber" ? 1 : 0.43);
    shade = boardFace * 23 + grade * 15 - groove * 31 + (kind === "timber" ? -grain * 22 : (f - 0.5) * 7);
    height = boardFace * 0.045 - groove * 0.042 + (kind === "timber" ? -grain * 0.019 : 0);
    rough = kind === "timber" ? 0.65 + grain * 0.13 : mix(0.42, 0.76, groove);
    metallic = kind === "metal" ? 0.52 * (1 - groove) : 0;
  } else {
    const stucco = kind === "stucco",
      frequency = Math.max(8, Math.round(16 + size * (stucco ? 6 : 3)));
    const pX = u * frequency,
      pY = v * frequency;
    const pore = hash2(Math.floor(pX), Math.floor(pY), g.seed + 1811);
    const well =
      (1 - smoothstep(0.06, 0.18 + Math.min(0.18, frequency / W), Math.hypot(frac(pX) - 0.5, frac(pY) - 0.5))) *
      smoothstep(stucco ? 0.55 : 0.72, 0.96, pore);
    const grain = (f - 0.5) * 0.65 + (q - 0.5) * 0.25 + (a - 0.5) * 0.1;
    const joint = stucco
      ? 0
      : 1 -
        smoothstep(
          0.004,
          0.01,
          Math.min(frac(v * Math.max(2, Math.round(size / 4))), 1 - frac(v * Math.max(2, Math.round(size / 4)))),
        );
    shade = (n - 0.5) * 18 + (m - 0.5) * 15 + grain * (stucco ? 51 : 26) - well * 29 - joint * 18;
    height = grain * (stucco ? 0.09 : 0.04) - well * 0.037 - joint * 0.021;
    rough = (stucco ? 0.89 : 0.81) + grain * 0.08;
  }
  // Joint profiles and surface pores occupy different depth ranges even at the same texture scale.
  const wallDepthScale =
    kind === "stone"
      ? 0.37
      : kind === "brick"
        ? 0.25
        : kind === "tile"
          ? 0.065
          : kind === "stucco"
            ? 0.075
            : kind === "timber"
              ? 0.17
              : 0.19;
  return { shade, height: height * relief * wallDepthScale, rough, metallic };
}
function architectureScale(g, windowCfg, doorCfg) {
  if (!doorCfg && !windowCfg) return null;
  let cellWidth, cellHeight;
  if (windowCfg?.facade) {
    const residential = windowCfg.facade.piers;
    cellWidth = residential ? 1.65 : 1.72;
    cellHeight = residential ? 2.8 : 3.3;
  } else if (doorCfg) {
    const defaults = detailDefaults("door"),
      garage = ["garage", "shutter"].includes(doorCfg.P),
      double = doorCfg.P === "double";
    const referenceHalfWidth = garage || double ? 0.28 + defaults[4] * 0.0012 : 0.155 + defaults[4] * 0.00105;
    const referenceHalfHeight = garage ? 0.22 + defaults[5] * 0.001 : 0.32 + defaults[5] * 0.0014;
    cellWidth = (garage ? 2.7 : double ? 1.68 : 0.92) / (2 * referenceHalfWidth);
    cellHeight = (garage ? 2.25 : 2.06) / (2 * referenceHalfHeight);
  } else {
    const defaults = detailDefaults("window"),
      wide = ["picture", "bay", "palladian", "industrial"].includes(windowCfg.P);
    cellWidth = (wide ? 1.65 : 1.12) / (2 * (0.18 + defaults[4] * 0.0027));
    cellHeight = 1.24 / (2 * (0.24 + defaults[5] * 0.0022));
  }
  return { width: cellWidth * g.cols, height: cellHeight * g.rows, cellWidth, cellHeight, range: 2.4 };
}
function materialHeightScale(g, cols, rows, architecture, channel="height") {
  // Width, height, and relief for a reference feature, in meters. An axis with
  // repeats keeps the feature size fixed and grows the physical size of the tile.
  const references = {
    brick: [0.225, 0.075, 0.024, "xy"],
    wood: [0.155, 1.4, 0.012, "xy"],
    panel: [0.58, 0.62, 0.034, "xy"],
    metal: [0.46, 0.46, 0.024, "xy"],
    concrete: [1.25, 1.25, 0.014, ""],
    asphalt: [1.6, 1.6, 0.016, ""],
    road: [6.4, 6.4, 0.017, ""],
    cobble: [0.165, 0.145, 0.056, "xy"],
    tile: [0.25, 0.25, 0.011, "xy"],
    stone: [0.44, 0.29, 0.064, "xy"],
    dirt: [1.25, 1.25, 0.052, ""],
    grass: [1.0, 1.0, 0.088, ""],
    leaves: [0.72, 0.72, 0.047, ""],
    foliage: [0.64, 0.74, 0.017, ""],
    roof: [0.165, 0.1, 0.052, "xy"],
    checker: [0.28, 0.28, 0.008, "xy"],
    flat: [1, 1, 0.004, ""],
    wallpaper: [.265, .32, .0024, "xy"],
    plaster: [0.85, 0.85, 0.006, ""],
    fabric: [0.018, 0.018, 0.0018, "xy"],
    fence: [0.061, 0.061, 0.008, "x"],
    bark: [0.052, 0.78, 0.038, "x"],
    rock: [1.15, 1.15, 0.205, ""],
    mechanical: [0.25, 0.2, 0.054, "xy"],
    sand: [0.94, 0.94, 0.034, ""],
    snow: [1.25, 1.25, 0.117, ""],
    ice: [1.1, 1.1, 0.033, ""],
    moss: [0.52, 0.52, 0.046, ""],
    lava: [1.7, 1.7, 0.18, ""],
    water: [2.4, 2.4, 0.105, ""],
    glass: [0.9, 0.9, 0.009, ""],
    cane: [0.034, 0.034, 0.009, "xy"],
    upholstery: [0.24, 0.24, 0.092, "xy"],
    leather: [0.28, 0.28, 0.0055, ""],
    rubber: [0.091, 0.1, 0.012, "xy"],
    plastic: [0.46, 0.46, 0.012, ""],
    paper: [0.45, 0.45, 0.0022, ""],
    marble: [0.95, 0.95, 0.005, ""],
    organic: [0.38, 0.38, 0.043, ""],
    crystal: [0.38, 0.38, 0.13, ""],
    hardware: [0.2,0.2,0.036,""],
    electrical: [0.15, 0.15, 0.027, ""],
    fixture: [0.6, 0.6, 0.065, ""],
    ceiling: [0.6, 0.6, 0.035, "xy"],
    decal: [0.68, 0.68, 0.005, ""],
  };
  const variants = {
    ceiling: {
      coffer: [1.2, 1.2, 0.23, "xy"],
      woodslats: [0.45, 1.2, 0.10, "xy"],
      linear: [0.45, 1.2, 0.12, "xy"],
      openCell: [0.16, 0.16, 0.08, "xy"],
    },
    brick: { herringbone: [0.15, 0.15, 0.024, "xx"], vertical: [0.075, 0.225, 0.024, "xy"], basket: [0.225, 0.225, 0.024, "xx"] },
    wood: {
      horizontal: [1.4, 0.155, 0.012, "yx"],
      lap: [1.4, 0.155, 0.047, "yx"],
      basket: [0.38, 0.38, 0.01, "xx"],
      herringbone: [0.12, 0.12, 0.01, "xx"],
      chevron: [0.13, 0.15, 0.01, "xy"],
      endgrain: [0.1, 0.1, 0.009, "xy"],
    },
    panel: {
      batten: [0.26, 1.9, 0.032, "x"],
      slats: [0.11, 1.9, 0.026, "x"],
      horizontal: [1.2, 0.23, 0.028, "y"],
      ribbed: [0.39, 1.9, 0.043, "x"],
    },
    metal: {
      bolted: [.46,.46,.026,"xy"], welded: [.61,.61,.017,"xy"],
      boxRib: [.48,1.6,.068,"x"], fiveBar: [.045,.045,.008,"xy"],
      perforated: [.09,.09,.006,"xy"], galvanized: [.8,.8,.002,""],
      turned: [.17,.17,.001,"xy"], perlage: [.04,.04,.001,"xy"], mill: [1,1,.006,""],
      polished: [0.85, 0.85, 0.002, ""],
      brushed: [0.85, 0.85, 0.0028, ""],
      hammered: [0.55, 0.55, 0.013, ""],
      corrugated: [0.33, 1.4, 0.065, "x"],
      ribbed: [0.93, 2, 0.078, "x"],
      tread: [0.045, 0.045, 0.009, "xy"],
    },
    concrete: {
      slabs: [0.74, 0.74, 0.027, "xy"],
      boardform: [1.45, 0.19, 0.025, "y"],
      aggregate: [0.72, 0.72, 0.019, ""],
      ties: [1.2, .9, .043, "xy"], fluted: [.085, 1.5, .063, "x"],
      spalled: [1.1, 1.1, .051, ""], honed: [.8, .8, .004, ""],
    },
    asphalt: { patches: [2.1, 2.1, 0.028, ""], coarse: [1, 1, 0.022, ""] },
    dirt: { furrows: [2, 2, 0.23, ""], gravel: [0.88, 0.88, 0.063, ""] },
    roof: {
      barrel: [0.2, 0.27, 0.12, "xy"],
      scalloped: [0.16, 0.1, 0.038, "xy"],
      square: [0.24, 0.19, 0.032, "xy"],
    },
    checker: { basket: [0.48, 0.48, 0.01, "xx"] },
    tile: { basket: [0.23, 0.23, 0.011, "xx"] },
    plaster: { skip: [.8,.8,.014,""], drag: [.8,.8,.013,""], peeling: [.85,.85,.012,""], stucco: [0.7, 0.7, 0.015, ""], exposed: references.brick },
    fabric: {
      gingham: [0.085, 0.085, 0.0018, "xy"],
      tartan: [0.14, 0.14, 0.0018, "xy"],
      herringbone: [0.047, 0.065, 0.0024, "xy"],
      damask: [0.15, 0.19, 0.0028, "xy"],
      lace: [0.11, 0.11, 0.0025, "xy"],
      drapes: [1.35, 2.35, 0.095, ""],
      drawnCurtains: [1.75, 2.35, 0.11, ""],
      sheerCurtain: [1.35, 2.35, 0.075, ""],
      laceCurtain: [1.35, 2.35, 0.075, ""],
      stripedVoile: [1.35, 2.35, 0.075, ""],
      dotVoile: [1.35, 2.35, 0.075, ""],
      persianMedallion: [2, 2, 0.024, ""],
      persianHerati: [2, 2, 0.024, ""],
      persianGarden: [2, 2, 0.024, ""],
      persianBoteh: [2, 2, 0.024, ""],
    },
    fence: {
      mesh: [0.048, 0.048, 0.007, "xy"],
      expanded: [0.085, 0.055, 0.012, "x"],
      grate: [0.13, 0.13, 0.037, "xy"],
      perforated: [0.062, 0.062, 0.004, "xy"],
    },
    bark: { pine: [0.06, 0.1, 0.046, "xy"], birch: [0.45, 0.65, 0.006, ""], stripped: [0.45, 0.65, 0.011, ""] },
    rock: { granite: [0.75, 0.75, 0.05, ""], slate: [1.1, 0.9, 0.15, ""] },
    mechanical: {
      pipes: [0.15, 0.29, 0.175, "xy"],
      heatsink: [0.15, 0.23, 0.036, "xy"],
      ...Object.fromEntries(Object.keys(boardLayouts).map(key=>[key,[.24,.24,.024,"xy"]])),
      electronic: [0.022, 0.022, 0.006, "xy"],
      gear: [0.32, 0.32, 0.058, "xy"],
      turbine: [0.52, 0.52, 0.125, "xy"],
      gauge: [0.12, 0.12, 0.022, "xy"],
      cables: [0.19, 0.32, 0.042, "xy"],
      breaker: [0.28, 0.16, 0.045, "xy"],
      honeycomb: [0.32, 0.24, 0.018, "xy"],
    },
    sand: { smooth: [0.85, 0.85, 0.008, ""], wet: [0.85, 0.85, 0.014, ""], dunes: [6, 6, 0.9, ""] },
    snow: { packed: [1.1, 1.1, 0.064, ""], drifts: [3, 3, 0.56, ""] },
    water: { rain: [1,1,.014,""], surf: [8,8,.62,""], rapids: [4,4,.25,""], eddy: [3,3,.13,""], waves: [12, 12, 1.4, ""], foam: [2, 2, 0.061, ""], caustics: [2, 2, 0.026, ""] },
    glass: {
      classic: [0.9, 0.9, 0.004, ""],
      clear: [0.9, 0.9, 0.003, ""],
      cracked: [0.9, 0.9, 0.013, ""],
      broken: [0.9, 0.9, 0.023, ""],
      tempered: [0.9, 0.9, 0.024, ""],
      fluted: [0.9, 0.9, 0.011, ""],
      stained: [0.9, 0.9, 0.014, ""],
      block: [0.198, 0.198, 0.038, "xy"],
    },
    leather: {
      stitched: [0.045, 0.045, 0.006, "xy"], chester: [0.24,0.24,0.097,"xy"],
      diamond: [0.12,0.12,0.031,"xy"], doubleDiamond: [0.14,0.14,0.028,"xy"],
      ventilated: [0.17,0.17,0.023,"xy"], chevron: [0.14,0.072,0.025,"xy"],
    },
    rubber: { tire: [0.1, 0.095, 0.021, "xy"], smooth: [0.4, 0.4, 0.004, ""] },
    plastic: { ribbed: [0.082, 0.58, 0.031, "x"], smooth: [0.46, 0.46, 0.003, ""] },
    paper: {
      corrugated: [0.024, 0.42, 0.013, "x"],
      parchment: [0.45, 0.45, 0.0012, ""],
      wallpaper: [0.19, 0.19, 0.0017, "xy"],
    },
    decal: {
      impact: [0.52, 0.52, 0.038, ""],
      bullet: [0.52, 0.52, 0.024, ""],
      metalSign: [0.55, 0.42, 0.016, ""],
      sign: [0.65, 0.44, 0.009, ""],
    },
  };
  const start = variants[g.type]?.[g.surfacePattern] || references[g.type];
  const [unitWidth, unitHeight, relief, axes] = start ?? [1, 1, 0.025, ""];
  if (g.type === "glass" && g.surfacePattern === "block")
    cols = rows = Math.max(2, Math.round(2 + (g.detail?.[2] ?? 48) * 0.06));
  if (g.type === "metal" && ["tread","fiveBar"].includes(g.surfacePattern)) {
    cols = Math.max(4, 2 * Math.round(cols * 1.5));
    rows = Math.max(4, 2 * Math.round(rows * 1.5));
  }
  if (g.type === "plaster" && g.surfacePattern === "exposed") rows = Math.max(2, 2 * Math.round(rows / 2));
  const repeat = { x: cols, y: rows };
  const width = unitWidth * (axes === "y" ? 1 : (repeat[axes[0]] ?? 1));
  const height = unitHeight * (repeat[axes[1]] ?? (axes === "y" ? rows : 1));
  const scale = architecture || { width, height, range: relief * 3, relief };
  // Reserve headroom for stacked deposits and cuts, including 200% map relief.
  const contributes=l=>l.enabled && !l.excludedMaps?.includes(channel) && l.mapStrength?.[channel]!==0;
  const layerBudget = (g.layers ?? []).reduce(
    (sum, l) => sum + (contributes(l) ? (Math.abs(layerReliefMeters(l.type, 1, false, scale.relief)) * ((l.relief ?? 50) / 50) * (l.opacity ?? 100)) / 100 : 0),
    0,
  );
  const rugBudget =
    g.type === "fabric" && fabricLayout(g.surfacePattern) === "rug" ? 2 * carpetDeformationBudget(g.detail) : 0;
  const mounted=(g.layers || []).some(l=>l.type==="placed" && contributes(l));
  return { ...scale, range: Math.max(mounted ? .18 : 0, scale.range + layerBudget * 4 + rugBudget) };
}
function layerReliefMeters(type, grain, scratch, substrate = 0) {
  const range = {
    cracks: -0.0035,
    scratches: scratch ? -0.0007 : -0.0012,
    peel: -0.0016,
    ivy: 0.009,
    lichen: 0.0025,
    mold: 0.00055,
    salt: 0.0012,
    gilding: 0.00018,
    pits: -0.0026,
    snow: 0.023,
    sand: 0.005,
    oil: 0.00035,
    puddle: Math.max(0.012, substrate),
    rain: 0.014,
    frost: 0.0014,
    soot: 0.0004,
    patina: 0.0008,
    mud: 0.006,
    coats: 0.0017,
    moss: 0.008,
    rust: 0.0015,
    gravel: 0.037,
    dust: 0.00045,
    edge: -0.0025,
  };
  if (type === "noise") return (grain - 0.5) * 0.003;
  const amplitude = range[type] ?? 0;
  return amplitude > 0 ? amplitude * (0.45 + 0.55 * grain) : amplitude;
}
function frameRoughness(kind) {
  switch (kind) {
    case "metal":
    case "steel":
      return 0.49;
    case "stone":
      return 0.85;
    case "brick":
      return 0.78;
    case "wood":
      return 0.68;
    case "timber":
    case "molded":
      return 0.61;
    case "paintedMetal":
      return 0.64;
    case "upvc":
      return 0.46;
    default:
      return 0.57;
  }
}
