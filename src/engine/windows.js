"use strict";

// Front-elevation architecture: an opening, reveal, trim, perimeter frame,
// sash/muntins and glazing are separate geometric masks, not a painted grid.
Object.assign(surfacePatterns.window, {
  curtainCaptured: "Captured curtain wall",
  curtainFlush: "Flush glazed curtain wall",
  curtainFins: "Finned curtain wall",
  windowWall: "Slab-to-slab window wall",
  ribbonGlazing: "Ribbon glazing",
  apartmentBays: "Apartment window bays",
});
function facadeProfile(pattern) {
  return {
    curtainCaptured: { spandrel: 0.22, upright: 1.0, transom: 0.8, cap: true },
    curtainFlush: { spandrel: 0.18, upright: 0.32, transom: 0.36, cap: false },
    curtainFins: { spandrel: 0.25, upright: 0.67, transom: 0.54, cap: true, fins: true },
    windowWall: { spandrel: 0.16, upright: 0.74, transom: 0.9, cap: true, slab: true },
    ribbonGlazing: { spandrel: 0.46, upright: 0.49, transom: 0.55, cap: true, slab: true },
    apartmentBays: { spandrel: 0.2, upright: 0.76, transom: 0.75, cap: true, slab: true, piers: true },
  }[pattern];
}
function apartmentBay(g, bx, by, spandrel) {
  const plan = g.apartmentBayLayout || "mixed",
    column = mod(bx, 5),
    tenant = hash2(bx, by, g.seed + 1859);
  // Keep service and balcony stacks vertically aligned. Individual flats vary within them.
  const kind = (
    plan === "estate"
      ? ["balcony", "paired", "utility", "balcony", "casement"]
      : plan === "tower"
        ? ["paired", "casement", "utility", "paired", "balcony"]
        : ["casement", "utility", "balcony", "paired", "casement"]
  )[column];
  const balcony = kind === "balcony",
    utility = kind === "utility",
    paired = kind === "paired";
  const enclosed = balcony && tenant > (plan === "estate" ? 0.82 : 0.51);
  let [left, right] = balcony
    ? [0.055, 0.944]
    : utility
      ? [0.39, 0.779]
      : paired
        ? [0.125, 0.906]
        : [0.107, 0.852];
  const sideChoice = hash2(bx, by, g.seed + 1949);
  const acHand =
    g.facadeACMount === "left" ? -1 : g.facadeACMount === "right" ? 1 : utility ? -1 : sideChoice < 0.5 ? -1 : 1;
  if (
    g.facadeACType &&
    g.facadeACType !== "none" &&
    g.facadeACPosition === "beside" &&
    hash2(bx, by, g.seed + 1907) < (g.facadeACCoverage ?? 66) / 100
  ) {
    if (acHand < 0) left = Math.max(left, 0.42);
    else right = Math.min(right, 0.58);
  }
  const top = clamp(spandrel + (utility ? 0.135 : balcony ? 0.035 : 0.055) + (tenant - 0.5) * 0.037, 0.14, 0.56);
  const bottom = utility ? 0.684 : balcony ? 0.872 : paired ? 0.774 : 0.795;
  const divisions = utility
    ? [0.51]
    : paired
      ? [0.38, 0.67]
      : balcony
        ? enclosed
          ? [0.23, 0.5, 0.77]
          : [0.52]
        : tenant > 0.66
          ? [0.51]
          : [0.28, 0.67];
  const transom = balcony && !enclosed ? 0 : top + (bottom - top) * (utility ? 0.47 : tenant > 0.67 ? 0.35 : 0.25);
  return {
    kind,
    left,
    right,
    top,
    bottom,
    divisions: divisions.map((x) => mix(left, right, x)),
    transom,
    enclosed,
    acHand,
    barred: !balcony && !utility && tenant < 0.2,
    shaded: !utility && tenant > 0.24,
    tenant,
  };
}
function stainedPalette(g, colors) {
  const palettes = {
    auto: [
      [143, 49, 42],
      [54, 82, 124],
      [203, 163, 64],
      [53, 106, 79],
      [108, 76, 122],
    ],
    azure: [
      [23, 44, 109],
      [37, 112, 154],
      [242, 183, 64],
      [158, 211, 202],
      [71, 60, 139],
    ],
    fire: [
      [127, 16, 45],
      [212, 69, 24],
      [255, 192, 62],
      [245, 145, 69],
      [88, 27, 54],
    ],
    forest: [
      [27, 81, 61],
      [116, 150, 68],
      [236, 202, 110],
      [56, 131, 125],
      [112, 49, 77],
    ],
    pearl: [
      [204, 211, 207],
      [166, 181, 185],
      [181, 77, 50],
      [235, 227, 198],
      [40, 83, 130],
    ],
    personal: g.stainColors?.map(hexRGB),
    custom: [colors[0], colors[1], colors[0].map((v, i) => mix(v, colors[1][i], 0.5)), colors[0], colors[1]],
  };
  return palettes[g.stainPalette] || palettes.auto;
}
function stainedGrid(pattern, X, Y, seed, period = 0) {
  const dist = (x) => Math.abs(x - Math.round(x));
  const sample = (x, y, key) => (period ? hash2(mod(x, period), mod(y, period), key) : hash2(x, y, key));
  const ix = Math.round(X),
    iy = Math.round(Y);
  const dx = Math.abs(X - ix),
    dy = Math.abs(Y - iy);
  let edge,
    cell,
    accent = -1;
  if (pattern === "flower") {
    // Four rounded lobes, a central jewel, and a continuous outer band.
    const r = Math.hypot(dx, dy),
      petal = Math.hypot(Math.max(dx, dy) - 0.231, Math.min(dx, dy));
    edge = Math.min(
      0.5 - Math.max(dx, dy),
      Math.abs(r - 0.444),
      Math.abs(r - 0.093),
      r < 0.093 ? 1 : Math.abs(petal - 0.158),
    );
    accent = r < 0.093 ? 2 : petal < 0.158 ? (dx > dy ? 1 : 0) : r < 0.444 ? 3 : 4;
    cell = sample(ix, iy, seed + 721);
  } else {
    const du = X + Y,
      dv = X - Y;
    edge = Math.min(dist(du), dist(dv)) * Math.SQRT1_2;
    cell = sample(Math.floor(du), Math.floor(dv), seed + 721);
    if (pattern === "jewel") {
      const radius = Math.hypot(dist(du), dist(dv)) * Math.SQRT1_2;
      edge = radius < 0.115 ? 0.115 - radius : Math.min(edge, radius - 0.115);
      accent = radius < 0.115 ? 2 : (Math.floor(du) + Math.floor(dv)) & 1 ? 0 : 3;
      if (radius < 0.115) cell = sample(Math.round(du), Math.round(dv), seed + 722);
    }
  }
  // Distinguish the four separate petals without splitting the central jewel.
  const facet = pattern === "flower" && (accent === 0 || accent === 1)
    ? (accent === 1 ? (X < ix ? 1 : 2) : (Y < iy ? 3 : 4)) : 0;
  return [edge, accent, cell, facet];
}

function windowConfig(g) {
  const P = g.surfacePattern || "classic",
    p = detailDefaults("window").map((v, i) => (g.detail?.[i] ?? v) / 100),
    [
      frame,
      inset,
      reflect,
      dirt,
      width,
      height,
      rise,
      bar,
      across,
      down,
      sill,
      surround,
      bevel,
      glassOpacity,
      finishDetail,
      contact,
    ] = p;
  const colors = [
    hexRGB(g.base),
    hexRGB(g.alt),
    hexRGB(g.joint),
    hexRGB(g.windowWall || "#70695d"),
    hexRGB(g.windowTrim || "#a79d87"),
  ];
  const facade = facadeProfile(P);
  if (facade) {
    const spandrel = clamp(facade.spandrel + (height - 0.75) * 0.42, 0.09, 0.66);
    const bays = facade.piers
      ? Array.from({ length: g.cols * g.rows }, (_, i) =>
          apartmentBay(g, i % g.cols, Math.floor(i / g.cols), spandrel),
        )
      : null;
    return {
      glassRoughness: p[29],
      facade,
      bays,
      colors,
      intensity: p[20],
      balconyColor: hexRGB(g.balconyColor || g.windowWall || "#a99b83"),
      balconyRecess: (g.balconyRecess ?? 58) / 100,
      frame,
      inset,
      reflect,
      dirt,
      glassOpacity,
      finishDetail,
      contact,
      spandrel,
      variation: width,
      lit: rise,
      transom: bar,
      shades: across,
      frit: down,
      vents: facade.piers ? 0 : sill,
      sealDetail: surround,
      acType: g.facadeACType || "none",
      acMount: g.facadeACMount || "varied",
      acPosition: g.facadeACPosition || "auto",
      acCoverage: (g.facadeACCoverage ?? 66) / 100,
      acDepth: (g.facadeACProjection ?? 65) / 100,
      acSize: (g.facadeACSize ?? 50) / 100,
    };
  }
  const styles = {
      classic: ["flat", "metal", "daylight", 3, 2],
      residential: ["flat", "timber", "daylight", 1, 2],
      industrial: ["flat", "steel", "daylight", 4, 4],
      shutter: ["flat", "timber", "dark", 2, 1],
      picture: ["flat", "metal", "daylight", 1, 1],
      casement: ["flat", "timber", "daylight", 2, 1],
      georgian: ["flat", "molded", "daylight", 3, 4],
      slider: ["flat", "metal", "daylight", 2, 1],
      awning: ["flat", "metal", "daylight", 1, 3],
      craftsman: ["flat", "timber", "daylight", 3, 2],
      queen: ["flat", "molded", "daylight", 3, 3],
      transom: ["flat", "timber", "daylight", 2, 2],
      roman: ["round", "stone", "daylight", 2, 3],
      segmental: ["segmental", "brick", "daylight", 2, 2],
      lancet: ["pointed", "stone", "dark", 1, 2],
      gothic: ["pointed", "stone", "dark", 3, 3],
      fanlight: ["round", "molded", "daylight", 2, 2],
      palladian: ["round", "stone", "daylight", 2, 2],
      oculus: ["circle", "stone", "daylight", 6, 1],
      bay: ["flat", "timber", "daylight", 3, 2],
      stained: ["pointed", "stone", "stained", 3, 3],
      louver: ["flat", "steel", "dark", 2, 5],
    },
    style = styles[P] || styles.classic;
  const requestedHead = g.windowHead && g.windowHead !== "auto" ? g.windowHead : style[0];
  const head = P === "palladian" && ["circle", "flat"].includes(requestedHead) ? "round" : requestedHead,
    kind = g.windowFrame && g.windowFrame !== "auto" ? g.windowFrame : style[1],
    glass = P === "shutter" ? "closed" : g.windowGlass && g.windowGlass !== "auto" ? g.windowGlass : style[2];
  const a = 0.18 + width * 0.27,
    b = 0.24 + height * 0.22;
  // Controls are relative to the selected style's characteristic pane count.
  // Fixed tracery and rails also determine the glass and lighting regions.
  const twin = (P === "gothic" || P === "stained") && head === "pointed";
  const nx =
    head === "circle"
      ? Math.max(3, Math.round((P === "oculus" ? 6 : 7) + (across - 0.5) * 8))
      : twin
        ? 2
        : P === "bay"
          ? 3
          : Math.max(1, Math.round(style[3] + (across - 0.5) * 6));
  const ny = head === "circle" || P === "craftsman" ? 1 : Math.max(1, Math.round(style[4] + (down - 0.5) * 6));
  const stained = glass === "stained" || glass === "stainedLit",
    mode = g.windowLight || "auto";
  const lit =
    glass !== "closed" &&
    glass !== "boarded" &&
    (mode === "auto" ? glass === "warm" || glass === "stainedLit" : mode !== "off");
  const [strength, mottle, density, leadWidth, intensity, warmth, coverage, variation] = p.slice(16);
  const decorated =
    ((P === "stained" || P === "gothic") && head === "pointed") ||
    (P === "picture" && nx === 1 && ny === 1 && head !== "circle");
  const pattern = g.stainPattern && g.stainPattern !== "auto" ? g.stainPattern : decorated ? "diamond" : "plain";
  const [medallionScale, , bloomScale, stemBend, foliage] = p.slice(24);
  const petals = clamp(Math.round(p[25] * 100), 4, 12);
  const fanRose =
    pattern === "rose" &&
    ["palladian", "roman", "fanlight"].includes(P) &&
    head !== "circle" &&
    (head !== "flat" || P === "palladian");
  const rose = stained && pattern === "rose";
  const hasFlowers =
    rose &&
    (g.roseMotif === "garden" || P === "palladian" || ((P === "stained" || P === "gothic") && head === "pointed"));
  return {
    glassRoughness: p[29],
    stained,
    pattern,
    fanRose,
    rose,
    hasFlowers,
    seed: g.seed,
    roseMotif: g.roseMotif,
    roseFlower: g.roseFlower,
    medallionScale,
    petals,
    bloomScale,
    stemBend,
    foliage,
    palette: stainedPalette(g,colors),
    strength,
    mottle,
    density,
    leadWidth,
    lit,
    mode,
    intensity,
    warmth,
    coverage,
    variation,
    P,
    head,
    kind,
    trimKind: g.windowOuterMaterial && g.windowOuterMaterial !== "auto" ? g.windowOuterMaterial : kind,
    glass,
    nx,
    ny,
    a,
    b,
    rise, // A single jamb width across all three lights, sized to the narrow sidelights.
    paneWeight: bar,
    frame: P === "palladian" ? a * 0.22 * (0.13 + 0.34 * frame) : 0.012 + frame * 0.045,
    bar: 0.004 + bar * 0.025,
    inset,
    reflect,
    dirt,
    sill,
    surround,
    bevel,
    glassOpacity,
    finishDetail,
    contact,
    colors,
  };
}
function facadeAirConditioner(g, c, x, y, bx, by, aa, windowBottom, bay) {
  if (c.acType === "none" || hash2(bx, by, g.seed + 1907) >= c.acCoverage) return null;
  const variant = hash2(bx, by, g.seed + 1931),
    side = hash2(bx, by, g.seed + 1949);
  const split = c.acType === "split" || (c.acType === "mixed" && variant > 0.56);
  const hand = bay?.acHand ?? (c.acMount === "left" ? -1 : c.acMount === "right" ? 1 : side < 0.5 ? -1 : 1);
  // Size the casing in square texture space. Physical bay dimensions only set relief.
  const bayRatio = Math.max(1, g.rows) / Math.max(1, g.cols);
  const aspect = split ? mix(1.38, 1.62, side) : mix(1.25, 1.49, side);
  const width =
    mix(0.125, 0.203, c.acSize) *
    (split ? 1 : 0.79) *
    mix(0.9, 1.07, variant) *
    (bay?.kind === "utility" ? 0.78 : 1);
  const left = bay?.left ?? 0.08,
    right = bay?.right ?? 0.92,
    top = bay?.top ?? c.spandrel;
  const jamb = hand < 0 ? left : right;
  const wallWidth = hand < 0 ? left : 1 - right;
  const mount =
    c.acPosition !== "auto"
      ? c.acPosition
      : bay?.kind === "utility" && split && wallWidth >= 0.34
        ? "beside"
        : bay?.kind === "balcony" && split
          ? "ledge"
          : split
            ? "below"
            : side > 0.76
              ? "above"
              : "window";
  const position = mount === "beside" && wallWidth < 0.27 ? "below" : mount;
  const hx = Math.min(width, position === "beside" ? (wallWidth - 0.073) / 2 : width, (0.143 * aspect) / bayRatio);
  const hy = (hx * bayRatio) / aspect;
  const cx = clamp(
    position === "beside" ? jamb + hand * (hx + 0.023) : jamb - hand * hx * 1.07,
    0.037 + hx,
    0.963 - hx,
  );
  const fitted = position === "window" || position === "above";
  const targetY =
    position === "beside"
      ? mix(top, windowBottom, 0.57)
      : position === "ledge"
        ? windowBottom - hy * 1.12
        : position === "above"
          ? top + hy * 0.73
          : position === "window"
            ? windowBottom - hy * 0.91
            : windowBottom + hy * 0.71;
  const cy = clamp(targetY, 0.07 + hy, 0.943 - hy);
  const dx = x - cx,
    dy = y - cy;
  if (Math.abs(dx) > hx + 0.09 || dy < -hy - 0.035 || dy > hy + 0.112) return null;
  const cover = (d) => smoothstep(-aa, aa, d),
    line = (d, w) => cover(w - Math.abs(d));
  const rect = (horiz, vert, r = 0) =>
    r - Math.hypot(Math.max(0, Math.abs(dx) - horiz + r), Math.max(0, Math.abs(dy) - vert + r));
  const signedBox = (horiz, vert, r) => Math.min(horiz - Math.abs(dx), vert - Math.abs(dy), rect(horiz, vert, r));
  const { cellWidth, cellHeight } = c.calibration;
  const cabinetWidth = hx * 2 * cellWidth,
    cabinetHeightM = hy * 2 * cellHeight;
  const depth =
    Math.min(cabinetWidth * (split ? 0.62 : 0.93), cabinetHeightM * (split ? 0.87 : 1.72)) *
    mix(0.32, 1.12, c.acDepth);
  const edge = signedBox(hx, hy, split ? 0.013 : 0.006),
    body = cover(edge);
  const guard = cover(signedBox(hx + 0.012, hy + 0.009, 0.004)),
    rim = 1 - smoothstep(0.002, 0.015 + aa, Math.max(0, edge));
  const topLip = line(dy + hy * 0.91, 0.004) * body,
    bottomPan = line(dy - hy * 0.91, 0.0065) * body;
  const shadow =
    smoothstep(-0.02, 0.025, Math.min(hx + 0.023 - Math.abs(dx - 0.019), dy + hy * 0.45, hy + 0.06 - dy)) *
    (1 - guard);
  const offset = Math.abs(dx) - hx * 0.67,
    bracketArea = cover(Math.min(dy - hy + 0.013, hy + 0.066 - dy));
  const bracket = Math.max(line(offset, 0.01), line(offset + (dy - hy) * 0.32, 0.005)) * bracketArea * (1 - body);
  const sleeve = fitted ? guard * (1 - body) : 0;
  const pipeX = dx - hand * (hx + 0.016 + Math.max(0, dy - hy * 0.6) * 0.32);
  const pipe = split ? line(pipeX, 0.0054) * cover(Math.min(dy + hy * 0.46, hy + 0.088 - dy)) * (1 - body) : 0;
  const tie = pipe * line(dy - hy * 1.22, 0.004);

  const fanX = dx + hx * 0.25,
    fanR = Math.min(hx * bayRatio * 0.59, hy * 0.77);
  const radius = Math.hypot(fanX * bayRatio, dy),
    rr = radius / fanR;
  const fan = split ? cover(fanR - radius) : 0,
    ring = split ? line(radius - fanR * 0.96, 0.0035) : 0,
    hub = split ? cover(fanR * 0.21 - radius) : 0;
  const angle = split && fan > 0 ? Math.atan2(dy, fanX * bayRatio) : 0;
  const rotor = split
    ? smoothstep(0.05, 0.55, Math.cos(angle * (variant > 0.49 ? 5 : 3) + rr * 3.8)) * (1 - hub) * fan
    : 0;
  const wire = (phase, freq) =>
    mix(1 - smoothstep(0.105, 0.23, Math.abs(frac(phase) - 0.5)), 0.31, smoothstep(0.08, 0.32, aa * freq));
  const grille = wire((dy / (hy * 2) + 0.5) * (split ? 13 : 12), 7 / hy);
  const concentric = wire(rr * 8.5, 8.5 / fanR);
  const spokes = 1 - smoothstep(0.009, 0.06, Math.abs(Math.sin(angle * 4)) * rr);
  const fanGuard = variant < 0.57 ? Math.max(concentric, spokes * 0.81) : grille;
  const coil = cover(signedBox(hx * 0.843, hy * 0.69, 0.005));
  const fins = wire(dx * (24 / hx), 24 / hx),
    coilRibs = Math.max(line(dx, 0.0045), line(Math.abs(dx) - hx * 0.64, 0.003));
  const blade = split ? Math.max(ring, fan * fanGuard) : Math.max(coilRibs, grille) * coil,
    face = split ? fan : coil;
  const access = split ? line(dx - hx * 0.52, 0.0028) : line(dy + hy * 0.8, 0.0028);
  const screw = line(Math.abs(dx) - hx * 0.9, 0.004) * line(Math.abs(dy) - hy * 0.79, 0.004);
  const badges = split ? cover(Math.min(0.1 - Math.abs(dx / hx - 0.7), 0.015 - Math.abs(dy + hy * 0.6))) : 0;
  const rust = (screw * 0.39 + bottomPan * smoothstep(0.03, 0.84, variant) * 0.61) * (1 - split * 0.54);
  const cabinet = split ? mix(151, 202, side) : mix(104, 158, side);
  const darkFace = split ? 26 + rotor * 26 + hub * 38 + blade * 70 : 27 + fins * 21 + blade * 64;
  const shade = mix(
    cabinet + rim * 15 + topLip * 17 - bottomPan * 24 - access * 21 - screw * 27 + badges * 16,
    darkFace,
    face,
  );
  const cabinetHeight = depth + rim * 0.004 + topLip * 0.004 + bottomPan * 0.005;
  const grilleDepth = clamp(cabinetHeightM * 0.065, 0.009, 0.024);
  const faceHeight = cabinetHeight - grilleDepth + blade * grilleDepth * 0.84 + hub * 0.003;
  const height = mix((split ? 0.014 : 0.008) + bracket * depth * 0.62 + tie * 0.004, cabinetHeight, body);
  return {
    mask: Math.max(body, sleeve, bracket, pipe),
    height: mix(height, faceHeight, face * body),
    shade: mix(48 + pipe * 23 + tie * 13 + sleeve * 14, shade, body),
    rust,
    rough: mix(0.46 + rust * 0.17, 0.79, face * (1 - blade)),
    metallic: mix(0.39, 0.15, face * (1 - blade)),
    contact: Math.max(shadow * 0.7, face * (1 - blade) * 0.74),
    shadow,
  };
}
function facadeWindowPixel(g, c, u, v, W, n, m, a, f, q) {
  const cols = Math.max(1, g.cols),
    rows = Math.max(1, g.rows),
    bay = u * cols,
    floor = v * rows,
    x = frac(bay),
    y = frac(floor);
  const {
    facade,
    spandrel,
    frame,
    transom,
    variation,
    lit,
    reflect,
    dirt,
    inset,
    finishDetail,
    contact,
    glassOpacity,
    shades,
    frit,
    vents,
    sealDetail,
  } = c;
  const [base, tint, metal, opaque, accent] = c.colors;
  const aa = Math.max(0.001, Math.min(0.045, (Math.max(cols, rows) * 0.52) / W));
  const cover = (d) => smoothstep(-aa, aa, d),
    line = (distance, width) => cover(width - Math.abs(distance));
  const bx = Math.floor(bay),
    by = Math.floor(floor),
    tone = hash2(bx, by, g.seed + 1127),
    room = hash2(bx, by, g.seed + 1169);
  const tenant = hash2(bx, by, g.seed + 1171),
    isLit = room > 1 - lit;
  const dx = Math.min(x, 1 - x),
    dy = Math.min(y, 1 - y);
  const bayPlan = c.bays?.[by * cols + bx],
    apartment = !!bayPlan,
    balcony = bayPlan?.kind === "balcony",
    utility = bayPlan?.kind === "utility";
  const windowTop = bayPlan?.top ?? spandrel,
    windowBottom = bayPlan?.bottom ?? 1;
  const serviceChase = utility ? cover(0.29 - x) : 0;
  const jambDistance = apartment ? Math.min(x - bayPlan.left, bayPlan.right - x) : dx;
  const windowMargin = Math.min(jambDistance, y - windowTop, windowBottom - y);
  const band = apartment ? 1 - cover(windowMargin) : cover(spandrel - y);
  const frameWidth = mix(0.012, 0.06, frame) * facade.upright,
    railWidth = mix(0.01, 0.053, transom) * facade.transom;
  const apartmentMullion = apartment
    ? bayPlan.divisions.reduce((closest, divider) => Math.min(closest, Math.abs(x - divider)), 1)
    : dx;
  const upright = apartment
    ? Math.min(jambDistance, apartmentMullion) - frameWidth * 0.65
    : (facade.slab ? mix(dx, 0.5, band) : dx) - frameWidth;
  const apartmentTransom = bayPlan?.transom ?? 0;
  const head = apartment
    ? Math.min(y - windowTop, windowBottom - y, Math.abs(y - apartmentTransom)) - railWidth * 0.56
    : Math.min(dy, Math.abs(y - spandrel)) - railWidth;
  const stackSeam = apartment ? 0 : line(dy, facade.cap ? 0.004 : 0.007);
  const slabJoint = facade.slab && !apartment ? band * line(frac(bay + 0.5) - 0.5, 0.006) : 0;
  const visionY = clamp((y - windowTop) / (windowBottom - windowTop), 0, 1);
  // A glazed awning vent spans the lower part of its bay and shares the main sill and jambs.
  const hasVent =
    hash2(bx, by, g.seed + 1181) < (facade.slab ? vents : vents * mix(0.42, 1, smoothstep(0.5, 1, vents)));
  const toJoint = Math.min(upright, head),
    cap = (1 - cover(toJoint)) * (apartment ? cover(windowMargin + Math.min(0.018, frameWidth * 0.7)) : 1);
  const ventRail = (visionY - (facade.slab ? 0.74 : 0.81)) * (1 - spandrel);
  const vent = hasVent ? cover(ventRail) * (1 - band) : 0;
  const ventFrame = hasVent ? line(ventRail, 0.009) * (1 - cap) : 0;
  const trimMask = Math.max(cap, ventFrame),
    gasketWidth = mix(0.004, 0.018, sealDetail);
  const gasket =
    (1 - trimMask) *
    Math.max(
      cover(gasketWidth - toJoint) * (apartment ? 1 - band : 1),
      hasVent ? line(ventRail, 0.009 + gasketWidth * 0.52) : 0,
    );
  const raisedCap = cap * smoothstep(0, Math.max(aa * 0.9, 0.008), -toJoint);
  const split = facade.cap
    ? Math.max(stackSeam * 0.75, line(dx, 0.003) * cap * 0.67)
    : Math.max(line(dx, frameWidth * 0.6), stackSeam);
  const drain = facade.cap
    ? line(y - spandrel - railWidth * 0.46, 0.003) * line(Math.abs(x - 0.5) - 0.275, 0.022) * cap
    : 0;
  const exposedEdge = facade.cap
    ? Math.max(line(toJoint + 0.006, 0.003) * cap, line(ventRail + 0.004, 0.003) * ventFrame)
    : 0;
  const fin = facade.fins ? cover(frameWidth * 0.63 - dx) * (1 - stackSeam) * raisedCap : 0;
  const vision = (1 - band) * (1 - trimMask),
    opaquePanel = band * (1 - trimMask);
  const service = facadeAirConditioner(g, c, x, y, bx, by, aa, windowBottom, bayPlan);
  const serviceMask = service?.mask ?? 0;
  const sill = apartment
    ? line(y - windowBottom - 0.01, balcony ? 0.017 : 0.011) * cover((balcony ? 0.026 : 0.016) + jambDistance)
    : 0;
  const pipeX = x - 0.135,
    pipe = utility ? line(pipeX, 0.01) : 0;
  const pipeRidge = pipe * clamp(1 - Math.abs(pipeX) * 80, 0, 1);
  const pipeCollar = pipe * line(y - 0.27, 0.013);
  const runOff = apartment
    ? cover(0.026 - Math.abs(x - 0.78 - (m - 0.5) * 0.035)) * smoothstep(windowBottom, windowBottom + 0.058, y)
    : 0;
  const balconyBottom = windowBottom - (bayPlan?.enclosed ? 0.106 : 0.178);
  const parapetEdge = Math.min(jambDistance + 0.019, y - balconyBottom, windowBottom - y);
  const parapet = balcony ? cover(parapetEdge) : 0;
  const railSpan =
    balcony && !bayPlan.enclosed ? cover(Math.min(jambDistance, y - balconyBottom + 0.14, balconyBottom - y)) : 0;
  const rail = railSpan * Math.max(line(y - balconyBottom + 0.138, 0.005), line(frac(x * 13) - 0.5, 0.045));
  const guardBars = bayPlan?.barred
    ? (1 - band) * Math.max(line(frac(x * 19) - 0.5, 0.048), line(y - windowBottom + 0.097, 0.005))
    : 0;
  const guards = Math.max(rail, guardBars);
  const balconyOpening = balcony ? cover(windowMargin + frameWidth * 0.55) : 0;
  const balconyWallShadow =
    balconyOpening *
    (1 - parapet) *
    Math.max(
      1 - smoothstep(0.007, 0.053, Math.max(0, jambDistance)),
      (1 - smoothstep(0.008, 0.062, Math.max(0, y - windowTop))) * 0.82,
      (1 - smoothstep(0.007, 0.042, Math.abs(y - balconyBottom))) * 0.32,
    );

  // Reflections span many bays. A slight shift per insulating unit breaks up long reflections at the seams.
  const angle = (u + (tone - 0.5) * 0.014 + (a - 0.5) * 0.004) * Math.PI * 2;
  const reflectedY = v + (room - 0.5) * 0.009;
  const sky = Math.sin(reflectedY * Math.PI * 2 + 0.32 * Math.sin(angle - 0.6)) * 0.5 + 0.5;
  const alignment = facade.fins ? 0.12 : facade.slab ? -0.14 : facade.cap ? 0.025 : 0.15;
  const reflectedX = frac(angle / (Math.PI * 2) + alignment + (v - 0.5) * 0.105);
  const reflectEdge = 0.006;
  const towerProfile = (center, half, roof) => {
    const off = reflectedX - center;
    const edge = half * (0.86 + reflectedY * 0.23) - Math.abs(off);
    const top = reflectedY - roof - off * 0.38;
    return smoothstep(-reflectEdge, reflectEdge, Math.min(edge, top)) * (1 - smoothstep(0.91, 1, v));
  };
  const towerA = towerProfile(0.3, 0.093, 0.49),
    towerB = towerProfile(0.494, 0.066, 0.32);
  const reflectedRows = 0.91 + 0.09 * Math.sin((v * 24 + reflectedX * 0.29) * Math.PI * 2);
  const reflectedWall = 0.84 + 0.16 * smoothstep(0.28, 0.318, reflectedX);
  const reflection =
    reflect *
    (sky * 43 -
      15 +
      (m - 0.5) * 16 -
      (towerA * 25 + towerB * 18) * reflectedRows * reflectedWall +
      vent * (tenant - 0.45) * 14) *
    (apartment ? 0.68 : 1);

  // Objects behind the glass affect color and emission. Keep them out of the surface relief.
  const ceilingDepth = 0.16 + 0.043 * (x - 0.5) * (tenant - 0.5);
  const ceiling = 1 - smoothstep(ceilingDepth - 0.017, ceilingDepth + 0.023, visionY);
  const sillShadow = smoothstep(0.79, 0.995, visionY);
  const blindBottom = mix(0.21, 0.94, hash2(bx, by, g.seed + 1187));
  const blind =
    tenant < shades
      ? smoothstep(0.038, 0.075, visionY) *
        (1 - smoothstep(blindBottom - 0.01, blindBottom + 0.01, visionY)) *
        smoothstep(0.04, 0.13, dx)
      : 0;
  const curtainX = (x - (bayPlan?.left ?? 0)) / Math.max(0.1, (bayPlan?.right ?? 1) - (bayPlan?.left ?? 0));
  const curtain = bayPlan?.shaded
    ? smoothstep(0.03, 0.09, visionY) *
      (1 - smoothstep(0.9, 0.97, visionY)) *
      (1 - smoothstep(0.12, 0.4, Math.min(curtainX, 1 - curtainX))) *
      (1 - blind)
    : 0;
  const folds = 0.56 + 0.44 * Math.sin((curtainX * 19 + 0.32 * Math.sin(visionY * 6)) * Math.PI * 2);
  const pleatPeriod = 1 / (21 + Math.round(room * 9));
  const pleat = 1 - smoothstep(0.09, 0.39, Math.abs(frac(visionY / pleatPeriod) - 0.5));
  const pleatVisible = 1 - smoothstep(pleatPeriod * 0.15, pleatPeriod * 0.45, aa);
  const blindRail = blind * line((visionY - blindBottom) * 0.77, 0.007);
  // Interior light is bounced from a wall and ceiling behind the pane, with blinds interrupting the view.
  const depth = hash2(bx, by, g.seed + 1199),
    lightX = mix(0.17, 0.83, depth);
  const bounce = 1 - smoothstep(0.1, 0.66, Math.hypot((x - lightX) * 0.74, (visionY - 0.24) * 0.94));
  const corner = 1 - smoothstep(0.018, 0.19, dx);
  const partition = 1 - smoothstep(0.02, 0.09, Math.abs(x - mix(0.24, 0.78, tenant)));
  const interiorShade =
    1 - corner * 0.32 - sillShadow * 0.25 - partition * smoothstep(0.46, 0.8, visionY) * 0.22 * depth;
  const roomFill = isLit
    ? mix(0.52, 0.92, depth) * (0.18 + bounce * 0.66 + ceiling * 0.09) * interiorShade * (1 - blind * 0.66)
    : 0;
  const glow = vision * roomFill * (0.7 / 0.82) * Math.min(1, c.intensity) * (1 - parapet) * (1 - guards);
  const fritZone = (1 - smoothstep(spandrel + 0.025, spandrel + 0.18 * frit + 0.025, y)) * (1 - band);
  const dotY = floor * 45,
    dotX = bay * 32 + (Math.floor(dotY) % 2) * 0.5;
  const dotRadius = 0.1 + 0.13 * frit,
    dotSoft = Math.min(0.25, aa * 35);
  const dots =
    1 - smoothstep(dotRadius - dotSoft, dotRadius + dotSoft, Math.hypot(frac(dotX) - 0.5, frac(dotY) - 0.5));
  const fritPattern = frit * fritZone * mix(dots, dotRadius * dotRadius * Math.PI, smoothstep(0.1, 0.26, dotSoft));
  const shade = clamp(0.21 + (tone - 0.5) * variation * 0.43, 0, 1);
  const runnel = 1 - smoothstep(0.012, 0.047, dx) * (1 - smoothstep(0.93, 1, visionY));
  const grime =
    dirt * (smoothstep(0.49, 0.83, m * 0.52 + a * 0.4 + f * 0.08) * 12 + runnel * (0.6 + 3 * sillShadow));
  const shadow =
    contact *
    Math.max(
      gasket * 0.55,
      (1 - trimMask) * (apartment ? 1 - band : 1) * cover(0.045 - toJoint) * (facade.cap ? 0.39 : 0.16),
      slabJoint * 0.56,
      balconyWallShadow * 0.39,
    );
  const aluminum = facade.cap ? raisedCap : 0;
  const slabFace = smoothstep(0, 0.037, y) * (1 - smoothstep(spandrel - 0.035, spandrel + 0.004, y));
  const wallRepeat = apartment && g.wallMaterial === "tile" ? 3 : 1;
  const slabWall =
    facade.slab && opaquePanel > 0
      ? openingWallSample(g, frac(u * wallRepeat), frac(v * wallRepeat), W / wallRepeat, n, m, a, f, q)
      : null;
  const wallStreak = apartment
    ? dirt * (m * 0.42 + a * 0.22 + smoothstep(0.65, 0.98, y) * 0.24 + runOff * 0.48) * 34 + serviceChase * 13
    : 0;
  const panelSheen = facade.slab
    ? (apartment ? 0 : (slabFace - 0.73) * 14 - slabJoint * 17) + (slabWall?.shade ?? 0) - wallStreak
    : reflection * 0.55 + ceiling * 4;
  const warmth = hash2(bx, by, g.seed + 1223);
  const roomColor = [mix(179, 213, warmth), mix(174, 181, warmth), mix(158, 132, warmth)];
  const rgb = base.map((value, i) => {
    const backdrop = mix(value, tint[i], shade) - ceiling * 13 - sillShadow * 11;
    const drape = blind * (1 - reflect * 0.48) * (9 + pleat * pleatVisible * 9 + blindRail * 8);
    const light = mix(backdrop, roomColor[i], roomFill);
    const glass =
      light +
      reflection * (1 - roomFill * 0.55) +
      drape +
      fritPattern * (58 - light * 0.12) +
      curtain * (13 + folds * 13 + (i === 0 ? 4 : 0)) +
      (utility ? 8 + (f - 0.5) * 10 : 0);
    const panel =
      mix(opaque[i], accent[i], facade.slab ? 0.15 : 0.06) + panelSheen + (n - 0.5) * (facade.slab ? 8 : 4);
    const extrusion =
      mix(metal[i], accent[i], exposedEdge * 0.37 + fin * 0.35) +
      aluminum * 4 -
      split * (facade.cap ? 18 : 11) -
      drain * 35;
    const windowColor = mix(mix(glass, panel, band), extrusion, trimMask) - grime - gasket * 24 - shadow * 12;
    const frontage = mix(
      mix(mix(windowColor, opaque[i] + 11, sill), c.balconyColor[i], parapet),
      metal[i] * 0.68,
      guards,
    );
    const wallColor =
      mix(frontage, opaque[i] * 0.69 + pipeRidge * 24 + pipeCollar * 12, pipe) -
      (service?.shadow ?? 0) * 27 * (1 - parapet);
    return serviceMask
      ? mix(
          wallColor,
          service.shade + mix(metal[i], accent[i], 0.5) * 0.22 - grime + service.rust * [11, -13, -28][i],
          serviceMask,
        )
      : wallColor;
  });
  const slabRise = facade.slab
    ? opaquePanel * (0.018 + slabFace * 0.021 - slabJoint * 0.008 + (slabWall?.height ?? 0))
    : 0;
  const glassInset = apartment ? 0.125 : facade.cap ? 0.056 : 0.018;
  const balconySpan = bayPlan ? (bayPlan.right - bayPlan.left) * c.calibration.cellWidth : 0;
  const balconyDepth = balconyOpening * c.balconyRecess * balconySpan * (bayPlan?.enclosed ? 0.3 : 0.7);
  const backHeight =
    aluminum * 0.027 +
    fin * 0.123 +
    ventFrame * 0.013 +
    slabRise +
    pipeRidge * 0.06 +
    pipeCollar * 0.01 -
    serviceChase * 0.049 -
    balconyDepth -
    vision * (mix(0.009, glassInset, inset) - vent * 0.01) -
    gasket * 0.006 -
    split * cap * (facade.cap ? 0.004 : 0.01) -
    drain * 0.006;
  const sillHeight = mix(backHeight, balcony ? 0.148 : 0.054, sill);
  const parapetHeight = mix(sillHeight, 0.104 + 0.028 * smoothstep(0, 0.018, parapetEdge), parapet);
  const height = mix(parapetHeight, balcony ? 0.154 : 0.044, guards);
  // Let the preview mesh place extra vertices at balcony edges. Keep the wall plane flat
  // under the recess so coarse displacement filtering cannot bleed window lines into the parapet.
  const baseHeight = balcony ? mix(height, 0, Math.max(balconyOpening, parapet, rail, sill)) : backHeight;
  const rough = clamp(
    vision *
      (mix(0.105, c.glassRoughness, (1 - parapet) * (1 - guards) * (1 - pipe) * (1 - sill) * (1 - fritPattern)) +
        fritPattern * 0.16) +
      (slabWall?.rough ?? (facade.slab ? 0.56 : 0.18)) * opaquePanel +
      0.27 * aluminum +
      0.64 * (trimMask - aluminum) +
      gasket * 0.2 +
      grime * 0.005,
    0,
    1,
  );
  const metallic =
    aluminum * 0.72 + ventFrame * 0.28 + opaquePanel * (slabWall?.metallic ?? (facade.slab ? 0.12 : 0));
  const clearVision = vision * (1 - parapet) * (1 - guards);
  return {
    rgb,
    wallMask: facade.slab ? opaquePanel*(1-serviceMask)*(1-parapet)*(1-guards)*(1-sill)*(1-pipe) : 0,
    h: baseHeight,
    microHeight:
      finishDetail *
      ((f - 0.5) * aluminum * 0.00006 +
        (f - 0.5) * opaquePanel * (facade.slab ? 0.004 : 0.0005) +
        vision * (m - 0.5) * 0.0003) *
      (1 - serviceMask) *
      (1 - parapet) *
      (1 - guards),
    fittingHeight: mix(height - baseHeight, (service?.height ?? baseHeight) - baseHeight, serviceMask),
    contact: Math.max(
      mix(shadow, service?.contact ?? 0, serviceMask * contact),
      (service?.shadow ?? 0) * contact * 0.6,
    ),
    alpha: mix(1, glassOpacity, clearVision * (1 - serviceMask)),
    rough: mix(mix(rough, 0.79, parapet), service?.rough ?? rough, serviceMask),
    metallic: mix(Math.max(metallic, guards * 0.57), service?.metallic ?? metallic, serviceMask),
    glazing: reflect * clearVision * (1 - serviceMask) * (1 - pipe) * (1 - sill) * (1 - fritPattern),
    emission: glow * (1 - serviceMask),
    id:
      serviceMask > 0.5 || pipe > 0.5
        ? 8
        : trimMask > 0.5 || guards > 0.5
          ? 5
          : parapet > 0.5 || band > 0.5
            ? facade.slab
              ? 1
              : 4
            : 4,
    thickness: mix(clearVision > 0.5 ? 0.18 : 0.9, 0.72, serviceMask),
  };
}
// Sample the same hills in all three openings, including the gaps behind the jambs.
function stainedHills(X, Y, unit) {
  const hill = 0.16 + 0.08 * Math.sin(X * 4);
  const ridge = 0.43 + 0.12 * Math.cos(4 * X + 0.62);
  const base = 0.72 + 0.09 * Math.sin(5 * X - 0.4);
  const layer = Y < hill ? 0 : Y < ridge ? 1 : Y < base ? 2 : 3;
  return [
    Math.min(Math.abs(Y - hill), Math.abs(Y - ridge), Math.abs(Y - base)) * unit,
    [3, 4, 1, 0][layer],
    40 + layer,
  ];
}
// Each vertical strip is continuous behind the horizontal rails.
function stainedSidelight(c, x, y, w, h, column, aa) {
  const u = x / w,
    v = (y / h + 1) * 0.5;
  const index = 100 + column * 10;
  if (c.pattern === "deco") {
    // Mirrored stepped brass inlay and blocks of contrasting glass.
    const step = Math.abs(v - 0.5),
      knee = 0.16 + 0.09 * c.density;
    const rail = step < knee ? -0.28 : 0.27;
    const corner = Math.abs(step - knee) * 2 * h;
    const jog = Math.hypot(corner, Math.max(0, Math.abs(u) - 0.275) * w);
    const edge = Math.min(Math.abs(u - rail) * w, jog, Math.abs(step - 0.39) * 2 * h);
    const tone = step > 0.39 ? (u < rail ? 2 : 4) : step < knee ? (u < rail ? 0 : 3) : u < rail ? 1 : 2;
    return [edge, tone, index + tone];
  }
  return glassSprig(c, x, y, w, h, column, aa);
}
// Fit the crown to the actual radial bars, including the curved hub.
function stainedFan(c, x, y, sx, arch, count) {
  const X = x / sx,
    Y = y / arch,
    r = Math.hypot(X, Y),
    unit = Math.min(sx, arch);
  const a = (Math.atan2(Y, X) * count) / Math.PI,
    k = Math.floor(a);
  const arc = (Math.PI * r) / count,
    t = Math.abs(a - k - 0.5) * arc;
  if (c.pattern === "dawn") {
    if (r < 0.36) return [Infinity, 2, 0];
    const rays = 1 + Math.round(c.density * 2);
    const stripe = (Math.abs(a * rays - Math.round(a * rays)) * Math.PI * r) / rays / count;
    const band = (r - 0.36) / 0.64;
    const ring = Math.abs(band - 0.78) * 0.64;
    const ray = Math.floor(a * rays);
    return [Math.min(stripe, ring) * unit, band > 0.78 ? 0 : ray % 2 ? 2 : 3, ray + 1];
  }
  if (r < 0.36) {
    const ray = Math.abs(a - Math.round(a)) * arc;
    return [Math.min(Math.abs(r - 0.18), r > 0.18 ? ray : 1) * unit, r < 0.18 ? 2 : k % 2 ? 3 : 1, 10 + k];
  }
  const span = 0.64,
    v = (r - 0.36) / span;
  const border = Math.abs(v - 0.82) * span;
  if (v > 0.82) return [border * unit, 2, k];
  const radius = Math.min(0.31 * span, 0.86 / count);
  const leaf = Math.hypot((v - 0.405) * span * 0.75, t) - radius;
  const gem = Math.hypot((v - 0.43) * span, t) - radius * (0.19 + c.density * 0.43);
  const detail = Math.min(Math.abs(leaf), Math.abs(gem), border);
  return [detail * unit, gem < 0 ? 2 : leaf < 0 ? (k % 2 ? 0 : 1) : 3, 20 + k];
}
// A braid of two scalloped paths. Each crossing is centered halfway between
// lobes. The rising path passes over the falling one, including at the wrap.
function glassLace(c, r, phase, count, unit, index) {
  const lobe = Math.floor(phase + 0.5),
    offset = phase - lobe,
    pitch = (2 * Math.PI) / count,
    hub = 0.125 + 0.08 * c.density,
    rim = 0.87,
    spoke = (0.5 - Math.abs(offset)) * pitch * r,
    id = 20000 + index * 128;
  if (r <= hub) return [(hub - r) * unit, 2, id];
  const cell = mod(lobe, count);
  if (r >= rim) return [Math.min(r - rim, spoke) * unit, cell & 1 ? 2 : 3, id + 1 + cell];

  const mid = 0.535,
    amplitude = 0.196 - count * 0.002,
    wave = amplitude * Math.cos(Math.PI * offset),
    slope = amplitude * count * 0.5 * Math.sin(Math.PI * offset),
    scale = Math.hypot(1, slope / mid),
    half = 0.047 * Math.pow(scale, 0.56),
    outer = r - mid - wave,
    inner = r - mid + wave,
    over = offset < 0 ? outer : inner,
    under = offset < 0 ? inner : outer,
    onTop = Math.abs(over) < half;
  let edge = Math.min(r - hub, rim - r, Math.abs(Math.abs(over) - half) / scale);
  if (!onTop) edge = Math.min(edge, Math.abs(Math.abs(under) - half) / scale);
  if (onTop || Math.abs(under) < half) {
    // A single piece runs from one underpass to the next. Keep its ID
    // through both extrema, even when the lobe count is odd.
    const run = mod(onTop ? Math.floor(phase) : offset < 0 ? lobe : lobe - 1, count);
    return [edge * unit, count % 2 || run % 2 ? 2 : 3, id + 20 + run];
  }
  if (inner < 0 || outer > 0) {
    const outside = outer > 0;
    return [Math.min(edge, spoke) * unit, outside ? 1 : 0, id + (outside ? 40 : 60) + cell];
  }
  const bead = Math.hypot(r - mid, offset * pitch * mid) - Math.min(0.078, 0.185 * pitch * mid);
  return [Math.min(edge, Math.abs(bead)) * unit, bead < 0 ? 2 : 4, id + (bead < 0 ? 80 : 100) + cell];
}
// Fold a radial motif into a single sector, with nested rings and colored insets.
function glassMedallion(c, X, Y, count, unit, index) {
  const radius = Math.hypot(X, Y),
    phase = (Math.atan2(X, -Y) * count) / (2 * Math.PI);
  if (c.roseMotif === "lace") return glassLace(c, radius, phase, count, unit, index);
  const sector = Math.floor(phase + 0.5),
    t = Math.abs(phase - sector) * 2,
    arc = (Math.PI * radius) / count;
  const rim = 0.87,
    center = 0.13 + 0.085 * c.density;
  let edge = Math.min(Math.abs(radius - rim), Math.abs(radius - center)),
    tone = 2;
  if (radius > rim) {
    edge = Math.min(edge, (1 - t) * arc);
    tone = sector & 1 ? 2 : 3;
  } else if (radius > center) {
    const base = sector & 1 ? 0 : 4;
    if (c.roseMotif === "star") {
      const point = 0.43 + 0.39 * (1 - t),
        inlay = 0.3 + 0.29 * (1 - t);
      edge = Math.min(edge, Math.abs(radius - point) * 0.6, Math.abs(radius - inlay) * 0.65, (1 - t) * arc);
      tone = radius < inlay ? base : radius < point ? 2 : 1;
    } else {
      const petal = 0.44 + 0.37 * Math.sqrt(1 - t * t);
      const gem = Math.hypot(radius - 0.445, t * arc) - 0.087;
      edge = Math.min(
        edge,
        Math.abs(radius - petal) * 0.68,
        Math.abs(radius - petal + 0.105) * 0.66,
        (1 - t) * arc,
        Math.abs(gem),
      );
      tone = gem < 0 ? 2 : radius < petal - 0.105 ? base : radius < petal ? 3 : 1;
    }
  }
  return [edge * unit, tone, index * 200 + tone * 24 + (radius < center ? 0 : sector)];
}
// A curved stem, tapered leaves and a bloom in local coordinates. Keep the
// bloom nearly circular even when the glass strip is very tall.
function glassSprig(c, x, y, w, h, column, aa, frieze = false) {
  const seed = hash2(column, 41, c.seed),
    phase = seed * 6.283;
  const bend = c.stemBend * w * 0.47,
    turn = column % 2 ? -1 : 1;
  const v = (y / h + 1) * 0.5,
    stem = bend * Math.sin(v * 6.8 + phase),
    stemWidth = Math.max(0.035 * w, 0.48 * aa);
  // A short panel holds a centered bloom with two lateral sprays. Its
  // radius includes clearance for the irregular petal tips and lead.
  const size = frieze
    ? Math.min(w, h) * (0.46 + 0.36 * c.bloomScale)
    : Math.min(w * (0.52 + 0.43 * c.bloomScale), h * 0.31);
  const slender = !frieze && h > w * 5;
  const top = frieze ? 0.5 : Math.max(0.135 + seed * 0.105, size / (2 * h) + 0.035);
  const cx = frieze ? 0 : bend * Math.sin(top * 6.8 + phase);
  // Stagger a second, smaller bloom below the rail on long stems.
  const bud = slender && v > 0.5,
    level = bud ? 0.68 + 0.08 * seed : top;
  const bloom = bud ? size * 0.82 : size;
  const X = (x - (bud ? bend * Math.sin(level * 6.8 + phase) : cx)) / bloom,
    Y = ((v - level) * 2 * h) / (bloom * (slender ? 1.52 : 1));
  const r = Math.hypot(X, Y),
    angle = Math.atan2(X, -Y) + 0.28 * turn + 0.19 * Math.sin(phase);
  const petals = c.roseFlower === "lily" ? 6 : c.roseFlower === "poppy" ? 4 : 5;
  const a = (angle * petals) / (2 * Math.PI),
    k = Math.round(a),
    t = Math.abs(a - k) * 2;
  const shape =
    c.roseFlower === "lily"
      ? 1 - 0.66 * t
      : c.roseFlower === "poppy"
        ? 0.98 - 0.23 * t * t
        : 0.62 + 0.37 * Math.sqrt(1 - t * t);
  const petal = r - shape * (1 + 0.095 * Math.cos(angle * 3 + phase) + 0.035 * Math.sin(7 * angle)),
    eye = r - 0.23;
  let edge = Math.abs(petal) * size * 0.65,
    tone = 3,
    piece = 0;
  if (petal < 0) {
    edge = Math.min(edge, Math.abs(eye) * size);
    if (eye < 0) tone = 2;
    else {
      edge = Math.min(edge, ((1 - t) * Math.PI * r * size) / petals);
      tone = k & 1 ? 4 : 0;
      if (size > aa * 13) {
        const vein = r - 0.43 * shape;
        edge = Math.min(edge, Math.abs(vein) * size);
        if (vein < 0) tone = 1;
      }
      piece = (bud ? 20 : 10) + k;
    }
  } else if (frieze) {
    const start = size * 0.48,
      span = Math.max(aa, w - start);
    const progress = clamp((Math.abs(x) - start) / span, 0, 1);
    const curve = h * c.stemBend * 0.47 * Math.sin(progress * Math.PI * 1.45) * turn;
    const distance = y - curve;
    if (Math.abs(x) > start) {
      edge = Math.min(edge, Math.abs(distance));
      const count = Math.min(
        3,
        Math.ceil(c.foliage * 2.5),
        Math.max(1, Math.floor(span / (1.7 * h))),
        Math.floor(span / (aa * 5)),
      );
      if (count) {
        const t = progress * count,
          j = Math.floor(t),
          f = t - j;
        const dir = (j % 2 ? 1 : -1) * turn;
        const blade = dir * h * (0.56 + 0.14 * Math.cos(Math.PI * f)) * Math.pow(Math.sin(Math.PI * f), 1.2);
        edge = Math.min(edge, Math.abs(distance - blade) * 0.8);
        if (distance * (distance - blade) < 0) {
          tone = dir > 0 ? 1 : 4;
          piece = 30 + j;
        }
      }
    }
  } else if (v > top) {
    const stemEdge = Math.abs(x - stem) - stemWidth;
    edge = Math.min(edge, Math.abs(stemEdge));
    if (stemEdge < 0) tone = 1;
    const leaves = Math.round(c.foliage * 6),
      start = top + (size * 0.34) / h;
    for (let j = 0; j < leaves; j++) {
      const dir = j % 2 ? -turn : turn,
        root = start + ((0.94 - start) * (j + 1)) / leaves;
      const len = Math.min(0.24, ((0.94 - start) * 1.54) / leaves);
      const s = (root - v) / len;
      if (s <= 0 || s >= 1) continue;
      const rootX = bend * Math.sin(root * 6.8 + phase),
        tip = dir * w * (0.77 + 0.18 * hash2(j, column, c.seed));
      const mid = mix(rootX, tip, s) + dir * w * 0.21 * Math.sin(s * Math.PI);
      const taper =
        w *
        (0.23 + 0.095 * hash2(j, column, c.seed + 42)) *
        Math.pow(Math.sin(s * Math.PI), 0.86) *
        (1.28 - 0.6 * s);
      const gap = Math.abs(x - mid) - taper;
      if (gap < 0) {
        edge = Math.min(-gap, Math.abs(x - mid) * 0.85);
        tone = (x - mid) * dir < 0 ? 1 : 4;
        piece = 30 + j;
        break;
      }
      edge = Math.min(edge, gap);
    }
  }
  return [edge, tone, 5000 + column * 300 + piece * 5 + tone];
}

// The central panels are bounded by the existing rails. Fit the ornament
// to the clear opening and use the remaining ends for mirrored lancet tips.
function stainedPendant(c, x, y, w, h, row, column, aa) {
  const unit = Math.min(w, h),
    index = column + row * 32;
  if (unit < aa * 3) return [Infinity, row % 2 ? 1 : 3, index];
  if (h < w * 0.37) {
    const strip = Math.abs(y) - h * 0.41;
    return [Math.abs(strip), strip < 0 ? 2 : 1, index];
  }
  if (c.roseMotif === "garden") return glassSprig(c, x, y, w, h, index, aa);
  const vertical = h > w,
    across = Math.abs(vertical ? x : y) / unit,
    along = Math.abs(vertical ? y : x) / unit;
  const length = Math.max(w, h) / unit;
  const border = Math.min(1 - across, length - along);
  const size = 0.56 + c.medallionScale * 0.3;
  const radius = Math.hypot(across, along);
  if (radius < size) {
    const count = c.petals;
    const result = glassMedallion(c, x / (size * unit), y / (size * unit), count, size * unit, index);
    result[0] = Math.min(result[0], (size - radius) * unit);
    return result;
  }
  let edge = Math.min(radius - size, Math.abs(border - 0.1)),
    tone = 2;
  if (border > 0.1) {
    const tip = length - 0.13;
    const reach = (along - size) / (tip - size);
    const arch = across - 0.77 * Math.sqrt(Math.max(0, 1 - (along / tip) ** 2));
    edge = Math.min(edge, Math.abs(arch) * 0.75, Math.abs(arch - 0.1) * 0.73);
    tone = arch > 0 ? (arch < 0.1 ? 3 : 4) : 1;
    if (arch < 0 && length > size + 0.54) {
      const leaf = across - 0.37 * Math.sin(Math.PI * clamp(reach, 0, 1));
      edge = Math.min(edge, Math.abs(leaf) * 0.74, across);
      if (leaf < 0) tone = x * y < 0 ? 0 : 3;
    }
  }
  return [edge * unit, tone, 10000 + index * 10 + tone];
}

// Position the main ornament in the clear part of the opening. In paired
// lancets, the spring line and the first saddle bar bound the head panel.
function stainedRose(c, x, y, w, h, rim, anchor, round, twin, aa, rails, railHalf) {
  const unit = Math.min(w, h),
    band = rim / unit;
  const floral = c.roseMotif === "garden";
  if (band < 0.105) {
    const edge = Math.min(Math.abs(band - 0.105), Math.abs(band - 0.041));
    return [edge * unit, band < 0.041 ? 0 : 2, 900];
  }
  const border = rim - 0.105 * unit;
  let piece;
  if (floral) {
    // Keep the bloom below the pointed tip and inside the circular rim.
    const inset = twin ? 0.58 * w : round ? 0.32 * h : c.head === "flat" ? 0.1 * h : 0.34 * h;
    const height = Math.max(0.001, h - inset * 0.5);
    piece = glassSprig(c, x, y - inset * 0.5, w * 0.85, height, 0, aa);
  } else {
    const size = 0.49 + 0.36 * c.medallionScale;
    // An inscribed circle tangent to the two crown arcs and the spring
    // line has radius rise² / (2 * arcRadius).
    const rise = h + anchor;
    const arcRadius = (rise * rise + w * w) / (2 * w);
    const fit = twin ? Math.min(h, (rise * rise) / (2 * arcRadius)) : unit;
    const radius = fit * size * (c.fit ?? 1);
    const center = round ? 0 : twin ? anchor - fit : anchor;
    const dy = y - center,
      r = Math.hypot(x, dy);
    if (r < radius) {
      piece = glassMedallion(c, x / radius, dy / radius, c.petals, radius, 0);
      piece[0] = Math.min(piece[0], radius - r);
    } else if (twin && y > anchor) {
      // Use the same saddle spacing as the frame, subtracting the bar on
      // both sides and allowing for the lower border on the last row.
      const pitch = (h - anchor) / rails,
        row = clamp(Math.floor((y - anchor) / pitch), 0, rails - 1);
      const top = anchor + row * pitch + railHalf;
      const bottom = anchor + (row + 1) * pitch - Math.max(railHalf, row === rails - 1 ? 0.105 * unit : 0);
      const half = (bottom - top) * 0.5 - aa;
      const width = w * 0.86;
      piece =
        half < aa * 2
          ? [Infinity, 3, 901 + row]
          : glassSprig(c, x, y - (top + bottom) * 0.5, width, half, 2 + row, aa, half < width * 1.25);
      piece[0] = Math.min(piece[0], r - radius);
    } else {
      // Extend the petals to the inset border, aligned to the radial bars.
      const count = round ? clamp(c.nx, 3, 16) : c.petals;
      const a = (Math.atan2(dy, x) * count) / (Math.PI * 2);
      const k = Math.floor(a),
        t = Math.abs(a - k - 0.5) * 2;
      const rib = ((1 - t) * Math.PI * r) / count;
      const arc = r - radius - (0.87 - size) * fit * (1 - t * t);
      const edge = Math.min(r - radius, rib, Math.abs(arc) * 0.68);
      // atan2 wraps inside a petal for odd counts. Keep both halves on the same pane.
      const sector = c.roseMotif === "lace" ? mod(k, count) : k;
      const pane = 950 + sector + (c.roseMotif === "lace" && arc >= 0 ? 20 : 0);
      piece = [edge, arc < 0 ? (sector & 1 ? 1 : 4) : 3, pane];
    }
  }
  piece[0] = Math.min(piece[0], border);
  return piece;
}

// One composition in opening coordinates. All distances return in window units.
function stainedPanel(c, x, y, w, h, rim, anchor, spokes) {
  const unit = Math.max(0.001, Math.min(w, h)),
    X = x / w,
    Y = y / h,
    U = Math.abs(X),
    tau = Math.PI * 2;
  const band = rim / unit,
    detail = c.density;
  let edge = Infinity,
    accent = 0,
    piece = 0;
  // Narrow double border follows the actual jambs, crown and sill.
  if (band < 0.115) {
    edge = Math.min(Math.abs(band - 0.115), Math.abs(band - 0.078), Math.abs(band - 0.023));
    accent = band < 0.023 ? 4 : band < 0.078 ? 2 : 0;
    if (band > 0.023 && band < 0.078) {
      const a = (Math.atan2(Y, X) / tau) * (spokes || 12) * 2;
      edge = Math.min(edge, (Math.abs(a - Math.round(a)) * tau * 0.86) / ((spokes || 12) * 2));
      if (Math.floor(a) & 1) accent = 3;
    }
    return [edge * unit, accent, 90 + accent];
  }
  edge = band - 0.115;
  if (c.pattern === "dawn") {
    // Rays fan out from the spring line. Landscape contours cross adjacent lights.
    const dx = x / unit,
      dy = (y - anchor) / unit,
      r = Math.hypot(dx, dy);
    const rays = spokes ? spokes * (1 + Math.round(detail * 2)) : Math.round(7 + detail * 12);
    const a = (Math.atan2(dx, -dy) * rays) / Math.PI + rays * 0.5;
    const hills = [
      0.05 + 0.11 * Math.cos(4 * X + 0.4),
      0.25 + 0.13 * Math.sin(4 * X - 0.7),
      0.49 + 0.085 * Math.cos(5 * X + 1),
      0.69 + 0.05 * Math.sin(6 * X),
    ];
    const v = (y - anchor) / Math.max(0.001, h - anchor);
    if (v < hills[0]) {
      edge = Math.min(edge, Math.abs(r - 0.232), Math.abs(r - 0.285), Math.abs(v - hills[0]) * 0.8);
      if (r < 0.285) accent = r < 0.232 ? 2 : 0;
      else {
        const stripe = (Math.abs(a - Math.round(a)) * Math.PI * r) / rays;
        edge = Math.min(edge, stripe, Math.abs(r - 0.67));
        piece = 30 + Math.floor(a);
        accent = r < 0.67 ? (piece & 1 ? 3 : 2) : piece & 1 ? 1 : 3;
      }
    } else {
      for (const hill of hills) edge = Math.min(edge, Math.abs(v - hill) * 0.84);
      piece = hills.filter((hill) => v >= hill).length;
      accent = [0, 4, 1, 0, 4][piece];
    }
  } else {
    // Art Deco chevrons meet the centerline and step down into paired side rails.
    const tiers = 3 + Math.round(detail * 4),
      v = ((Y + 0.76 - 0.93 * U) * tiers) / 1.56;
    const diamond = U * 1.44 + Math.abs(Y + 0.015) * 0.84;
    edge = Math.min(edge, Math.abs(diamond - 0.346) * 0.6, Math.abs(diamond - 0.276) * 0.6);
    if (diamond < 0.346) {
      edge = Math.min(edge, Math.abs(diamond - 0.134) * 0.6);
      accent = diamond < 0.134 ? 2 : diamond < 0.276 ? 0 : 2;
    } else if (U > 0.61) {
      const rail = Math.abs(U - 0.73);
      edge = Math.min(edge, U - 0.61, Math.abs(rail - 0.05), Math.abs(Y - 0.43), Math.abs(Y + 0.43));
      accent = rail < 0.05 ? 2 : Math.abs(Y) < 0.43 ? 4 : 1;
    } else {
      piece = Math.floor(v) + 20;
      const step = v - Math.floor(v);
      edge = Math.min(edge, 0.61 - U, U, (Math.min(step, 1 - step, Math.abs(step - 0.18)) * 1.12) / tiers);
      accent = step < 0.18 ? 2 : [0, 1, 3, 4][piece % 4];
    }
  }
  return [edge * unit, accent, piece * 5 + accent];
}

// Convert normalized elliptical radius to distance along the local normal.
// At the spring this matches the jamb distance on both sides of the contour.
function archDistance(x, y, rx, ry) {
  const u = x / rx,
    v = y / ry,
    r = Math.hypot(u, v);
  return r < 1e-7 ? Math.min(rx, ry) : (r * (1 - r)) / Math.hypot(u / rx, v / ry);
}
function windowPixel(g, c, u, v, W, n, m, a, f, q, tex, fb) {
  if (c.facade) return facadeWindowPixel(g, c, u, v, W, n, m, a, f, q);
  const {
    P,
    head,
    kind,
    trimKind,
    glass,
    nx,
    ny,
    rise,
    frame,
    bar: requestedBar,
    inset,
    reflect,
    dirt,
    sill,
    surround,
    bevel,
    glassOpacity,
    finishDetail,
    contact,
    colors,
  } = c;
  const [base, alt, frameCol, wallCol, trimCol] = colors,
    cols = Math.max(1, g.cols),
    rows = Math.max(1, g.rows),
    fx = frac(u * cols),
    fy = frac(v * rows),
    x = fx - 0.5,
    casingDepth = 0.007 + surround * 0.045,
    bottomExtent =
      head === "circle"
        ? c.b + (casingDepth * c.b) / Math.min(c.a, c.b)
        : c.b + Math.max(casingDepth, 0.013 + sill * 0.021),
    y = fy - 0.5 - (g.openingPlacement === "bottom" ? 0.5 - bottomExtent : 0);
  const aa = Math.max(0.002, Math.min(0.025, (Math.max(cols, rows) / W) * 0.55)),
    cover = (d) => smoothstep(-aa, aa, d),
    line = (d, w) => 1 - smoothstep(w - aa, w + aa, Math.abs(d)),
    dist = (t) => Math.min(frac(t), 1 - frac(t)),
    mixcol = (a, b, t) => {
      return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
    };
  const A = c.a,
    B = c.b;
  // The upper opening is defined by the same distance field as the frame.
  // Circle-intersection pointed arches join the vertical jambs at the spring
  // line; the distance remains continuous, without a rectangular shoulder.
  function pointedDistance(px, py, half, spring, arch) {
    const cx = Math.max(0, (arch * arch - half * half) / (2 * Math.max(0.001, half))),
      r = half + cx;
    return py < spring ? r - Math.hypot(Math.abs(px) + cx, py - spring) : half - Math.abs(px);
  }
  function opening(px, py, sx, sy, form) {
    const arch =
      form === "round"
        ? Math.min(1.45 * sy, sx * (0.72 + 0.48 * rise))
        : form === "segmental"
          ? Math.min(sx * 0.72, sy * (0.2 + 0.45 * rise))
          : form === "pointed"
            ? Math.min(sy * 1.75, Math.max(sx, sx * (1.12 + 0.72 * rise)))
            : 0;
    const spring = -sy + arch;
    let d = Math.min(sx - Math.abs(px), sy - py);
    if (form === "circle") d = (1 - Math.hypot(px / sx, py / sy)) * Math.min(sx, sy);
    else if (form === "flat") d = Math.min(d, py + sy);
    else if (py < spring) {
      if (form === "pointed") d = Math.min(d, pointedDistance(px, py, sx, spring, arch));
      else if (form === "segmental") {
        const R = (sx * sx + arch * arch) / (2 * Math.max(0.001, arch)),
          cy = spring + R - arch;
        d = Math.min(d, R - Math.hypot(px, py - cy));
      } else d = archDistance(px, py - spring, sx, arch);
    }
    return { d, arch, spring, sx, sy, px, py, form };
  }
  function segmentDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax,
      dy = by - ay,
      t = clamp(((px - ax) * dx + (py - ay) * dy) / Math.max(1e-9, dx * dx + dy * dy), 0, 1);
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  }
  let o, centerSpring;
  if (P === "palladian") {
    const ca = A * 0.51,
      sideA = A * 0.22,
      sideOffset = A * 0.76,
      sideB = B * 0.7,
      sideY = B * 0.3,
      left = opening(x + sideOffset, y - sideY, sideA, sideB, "flat"),
      right = opening(x - sideOffset, y - sideY, sideA, sideB, "flat"),
      center = opening(x, y, ca, B, head === "flat" ? "round" : head);
    centerSpring = center.spring;
    o = left.d > center.d ? left : center;
    if (right.d > o.d) o = right;
  } else {
    o = opening(x, y, A, B, head);
    centerSpring = o.spring;
  }
  const { d, arch, spring, sx, sy, px, py, form } = o,
    inside = cover(d),
    inner = cover(d - frame),
    outer = inside - inner;
  const casing = 0.007 + surround * 0.045,
    trim = cover(d + casing) - inside,
    outerEdge = cover(d + casing) - cover(d + casing * 0.76);
  const wallMaterial = !g.surfaceCutout && inside < 1 ? openingWallSample(g, u, v, W, n, m, a, f, q) : null;
  const wall = wallCol.map((v) => v + (wallMaterial ? wallMaterial.shade : fb * 35 + tex * 22));
  // Outside the casing and the sill shadow only the wall contributes.
  if (
    d <= -casing - aa &&
    (!sill || form === "circle" || py < sy - 0.045 || py > sy + 0.075 || Math.abs(px) > sx + casing * 1.45 + aa)
  ) {
    const shadow = contact * ((1 - smoothstep(0, 0.014 + surround * 0.028, -d - casing)) * 0.76);
    const rgb = wall.map(
      (v) =>
        (v - smoothstep(0.46, 0.82, m * 0.6 + a * 0.4) * dirt * 21 + (q - 0.5) * dirt * 9) * (1 - shadow * 0.55),
    );
    return {
      rgb,
      wallMask: 1,
      h: wallMaterial?.height ?? 0,
      microHeight: 0,
      fittingHeight: 0,
      contact: shadow,
      alpha: g.surfaceCutout ? 0 : 1,
      rough: wallMaterial?.rough ?? 0.78,
      metallic: wallMaterial?.metallic ?? 0,
      emission: 0,
      id: 1,
      thickness: 0.9,
    };
  }
  const bar =
    P === "palladian"
      ? (0.13 + 0.87 * c.paneWeight) * Math.min(0.023, ((sx - frame) * 0.55) / Math.max(2, nx))
      : requestedBar;
  let sxn = clamp((px + sx - frame) / (2 * sx - 2 * frame), 0, 1),
    syn = clamp((py + sy - frame) / (2 * sy - 2 * frame), 0, 1);
  // Keep signed clearance before antialiasing. Coverage alone cannot
  // distinguish glass next to a raised bar from glass in the pane center.
  let barGap = Infinity;
  function frameLine(distance, half, active = 1) {
    if (active > 0.5) barGap = Math.min(barGap, Math.abs(distance) - half);
    return line(distance, half);
  }
  // Only interior divisions are bars. The perimeter already has a frame.
  function divider(t, span, count) {
    if (count <= 1) return 0;
    const nearest = clamp(Math.round(t * count), 1, count - 1);
    return frameLine((t - nearest / count) * span, bar);
  }
  const vbars = (count) => divider(sxn, 2 * (sx - frame), count),
    hbars = (count) => divider(syn, 2 * (sy - frame), count);
  let bars = 0,
    hardware = 0,
    queenUpright = false;
  const closed = P === "shutter",
    slatted = closed || P === "louver";
  let slatPhase = 0,
    slatIndex = 0,
    slatPitch = 0,
    slatCoverage = 0;
  const rail = line(py, frame * 0.66);
  if (P === "residential" || P === "georgian") barGap = Math.abs(py) - frame * 0.66;
  if (P === "classic" || P === "industrial" || P === "georgian")
    bars = Math.max(vbars(nx), hbars(ny), P === "georgian" ? rail : 0);
  if (P === "residential") bars = Math.max(rail, vbars(nx), hbars(ny));
  if (P === "picture") bars = Math.max(vbars(nx), hbars(ny));
  if (form !== "circle" && (P === "casement" || P === "slider")) {
    bars = Math.max(frameLine(px, frame * 0.62), vbars(nx), hbars(ny));
    hardware = line(Math.abs(px) - frame * 1.5, bar * 0.62) * line(py - sy * 0.23, bar * 2.4);
  }
  if (form !== "circle" && P === "awning") {
    bars = Math.max(hbars(Math.max(2, ny)), vbars(nx));
    hardware = line(py + sy * 0.25, bar) * line(px, bar * 2);
  }
  if (P === "transom") {
    bars = Math.max(frameLine(py + sy * 0.45, frame * 0.7), vbars(nx));
    if (py < -sy * 0.45) bars = Math.max(bars, hbars(ny + 1));
  }
  if (P === "craftsman")
    bars = Math.max(frameLine(py + sy * 0.12, frame * 0.7), syn < 0.44 ? vbars(Math.max(2, nx)) : 0);
  if (P === "queen") {
    // Use one perimeter lattice on the upper sash. Each short muntin ends on a rail or stile.
    const paneW = 2 * (sx - frame),
      paneH = 2 * (sy - frame),
      meeting = 0.49;
    const wide = Math.max(3, nx + 2),
      high = Math.max(3, ny + 1),
      side = 1 / wide,
      rim = meeting / high;
    const inUpper = cover((meeting - syn) * paneH),
      topBottom = Math.max(cover((rim - syn) * paneH), cover((syn - meeting + rim) * paneH));
    const sideBands = cover((side - Math.min(sxn, 1 - sxn)) * paneW);
    const upright = frameLine((Math.min(sxn, 1 - sxn) - side) * paneW, bar * 0.72, inUpper);
    const rimRails = frameLine((Math.min(syn, meeting - syn) - rim) * paneH, bar * 0.72, inUpper);
    const rimBars = frameLine((dist(sxn * wide) * paneW) / wide, bar * 0.72, inUpper * topBottom);
    const sideBars = frameLine(dist(syn / rim) * paneH * rim, bar * 0.72, inUpper * sideBands);
    const vertical = inUpper * Math.max(upright, topBottom * rimBars),
      horizontal = Math.max(
        frameLine((syn - meeting) * paneH, frame * 0.75),
        inUpper * Math.max(rimRails, sideBands * sideBars),
      );
    queenUpright = vertical > horizontal;
    bars = Math.max(vertical, horizontal);
  }
  if (P === "bay") {
    bars = Math.max(frameLine(Math.abs(px) - sx * 0.46, frame * 0.72), hbars(ny));
  }
  if (slatted) {
    const count = Math.round((closed ? 8 : 5) + (g.detail?.[9] ?? 50) * 0.22);
    slatPitch = Math.max(0.001, ((sy - frame) * 2) / count);
    const coord = syn * count;
    slatIndex = Math.floor(coord);
    const opening = closed ? 1 : 0.72;
    slatPhase = clamp(frac(coord) / opening, 0, 1);
    slatCoverage = closed ? 1 : cover((opening * 0.5 - Math.abs(frac(coord) - opening * 0.5)) * slatPitch);
    bars = vbars(nx);
    if (closed && form !== "circle") {
      bars = Math.max(bars, frameLine(d - frame, frame * 0.54), frameLine(py - sy * 0.06, bar * 1.25));
      if (nx > 1) {
        const offset = (Math.ceil(nx / 2) / nx - 0.5) * 2 * (sx - frame);
        const knob = Math.hypot(px - offset, py - sy * 0.06);
        hardware = cover(bar * 0.76 - knob);
      }
    }
  }
  // Radial glazing bars use Euclidean distance to full-length segments, not
  // an angular sine mask. This keeps them attached and visible even at 80px.
  const fanHead = arch > 0 && ["roman", "fanlight", "palladian"].includes(P);
  const fanX = Math.max(0.001, sx - frame),
    fanY = Math.max(0.001, arch - frame);
  const sectors = clamp(nx + 3, 3, 12);
  // Leave room for glass between the hub, spring rail, spokes and arch.
  const fanLimit = Math.min(fanX, fanY) * Math.min(0.091, 0.42 / sectors);
  const strokeHalf = fanHead
    ? mix(Math.min(aa * 0.55 + 0.001, fanLimit * 0.42), Math.min(0.019, fanLimit), c.paneWeight)
    : Math.max(bar, aa * 0.92);
  let paneId = null,
    roseAperture = 0,
    lead = 0,
    lancetCenter = 0,
    lancetHalf = 0,
    lancetRim = 0,
    lancetTop = 0,
    lancetSpring = 0,
    saddleCount = 1,
    foilY = 0,
    foilR = 0,
    foilRim = 0;
  if (P === "queen" && form !== "circle") {
    const wide = Math.max(3, nx + 2),
      high = Math.max(3, ny + 1),
      y = syn / 0.49;
    paneId =
      y >= 1
        ? 0
        : sxn >= 1 / wide && sxn < 1 - 1 / wide && y >= 1 / high && y < 1 - 1 / high
          ? 1
          : 2 + Math.floor(sxn * wide) + Math.floor(y * high) * wide;
  }
  if (["roman", "segmental", "lancet", "fanlight", "palladian", "oculus"].includes(P))
    bars = Math.max(vbars(nx), hbars(ny));
  if (fanHead && py < spring) {
    barGap = Infinity;
    const hub = 0.36;
    bars = frameLine(archDistance(px, py - spring, fanX * hub, fanY * hub), strokeHalf);
    for (let j = 1; j < sectors; j++) {
      const theta = (Math.PI * j) / sectors,
        ex = fanX * Math.cos(theta),
        ey = -fanY * Math.sin(theta);
      bars = Math.max(
        bars,
        frameLine(segmentDist(px, py, ex * hub, spring + ey * hub, ex * 1.6, spring + ey * 1.6), strokeHalf),
      );
    }
  }
  // The transom straddles the spring line, joining both sets of bars.
  if (fanHead) bars = Math.max(bars, frameLine(py - spring, strokeHalf));
  // An early Gothic two-light plate: two complete lancet apertures and a
  // pierced quatrefoil above. All the remaining stone is one connected plate.
  // The central mullion and both arched lights meet the perimeter stone.
  if ((P === "gothic" || P === "stained") && form === "pointed") {
    const half = Math.max(0.032, (sx - frame * 0.97 - strokeHalf * 1.2) * 0.5),
      center = half + strokeHalf * 0.65,
      localX = Math.abs(px) - center,
      bottom = sy - frame * 0.95,
      top = -sy + frame * 1.45,
      lacTip = mix(top, bottom, 0.32),
      lacRise = Math.max(half, Math.min(half * 1.66, arch * 0.43)),
      lacSpring = lacTip + lacRise;
    lancetCenter = center;
    lancetHalf = half;
    const lightDistance = Math.min(
      half - Math.abs(localX),
      bottom - py,
      pointedDistance(localX, py, half, lacSpring, lacRise),
    );
    lancetRim = lightDistance;
    lancetTop = lacTip;
    lancetSpring = lacSpring;
    const lightA = cover(lightDistance);
    // The circular/quatrefoil opening sits in the head masonry; use an
    // actual union of lobes (negative space), never floating rings or strokes.
    const roseY = mix(top, lacTip, 0.55),
      roseR = Math.max(0.019, Math.min(sx * 0.3, (lacTip - top) * 0.38)),
      lobeR = roseR * 0.61,
      lobeOff = roseR * 0.43,
      dy = py - roseY;
    const roseDist = Math.max(
      lobeR - Math.hypot(px - lobeOff, dy),
      lobeR - Math.hypot(px + lobeOff, dy),
      lobeR - Math.hypot(px, dy - lobeOff),
      lobeR - Math.hypot(px, dy + lobeOff),
    );
    const rose = cover(roseDist);
    roseAperture = rose;
    foilY = dy;
    foilR = roseR;
    foilRim = roseDist;
    saddleCount = Math.max(1, Math.min(6, ny - 1));
    const lowT = (py - lacSpring) / Math.max(0.001, bottom - lacSpring),
      saddle =
        py >= lacSpring && py <= bottom && saddleCount > 1
          ? line((dist(lowT * saddleCount) * (bottom - lacSpring)) / saddleCount, strokeHalf * 0.7)
          : 0;
    barGap = Math.max(lightDistance, roseDist);
    if (py >= lacSpring && saddleCount > 1 && lightDistance > 0)
      barGap = Math.min(
        barGap,
        (dist(lowT * saddleCount) * (bottom - lacSpring)) / saddleCount - strokeHalf * 0.7,
      );
    bars = clamp(1 - Math.max(lightA * (1 - saddle), rose), 0, 1);
    // Distinct light/rose panes, even before adding lead came to stained glass.
    paneId = rose > lightA ? 100 : Math.floor(clamp(lowT, 0, 0.999) * saddleCount) + (px < 0 ? 0 : 20);
  } else if ((P === "gothic" || P === "stained") && form !== "pointed") bars = Math.max(vbars(nx), hbars(ny));
  if (form === "circle") {
    hardware = 0;
    queenUpright = false;
    const count = Math.max(3, Math.min(16, nx)),
      r = Math.hypot(px / sx, py / sy),
      hub = 0.13,
      ring = 0.48;
    barGap = (r - hub) * Math.min(sx, sy);
    bars = Math.max(cover(-barGap), frameLine((r - ring) * Math.min(sx, sy), strokeHalf));
    for (let j = 0; j < count; j++) {
      const theta = (2 * Math.PI * j) / count,
        ex = sx * Math.cos(theta),
        ey = sy * Math.sin(theta);
      bars = Math.max(bars, frameLine(segmentDist(px, py, ex * hub, ey * hub, ex, ey), strokeHalf));
    }
  }
  const { stained, pattern } = c,
    structuralBars = clamp(bars, 0, 1);
  let accent = -1, facet = 0;
  if ((stained || c.lit) && hardware < 0.5) {
    // Follow the actual panel boundaries. A second lattice over divided lights
    // would slice through the sash and create tiny disconnected pieces of glass.
    if (form === "circle") {
      const count = Math.max(3, Math.min(16, nx)),
        r = Math.hypot(px / sx, py / sy);
      paneId = Math.floor(frac(Math.atan2(py / sy, px / sx) / (2 * Math.PI)) * count) + (r < 0.48 ? 0 : count);
    } else if (arch > 0 && py < spring && ["roman", "fanlight", "palladian"].includes(P)) {
      const count = sectors,
        dx = px / fanX,
        dy = (spring - py) / fanY;
      paneId = Math.hypot(dx, dy) < 0.36 ? 100 : 101 + Math.floor((Math.atan2(dy, dx) * count) / Math.PI);
    } else if (P === "bay") {
      paneId = (Math.abs(px) < sx * 0.46 ? 1 : px < 0 ? 0 : 2) + 3 * Math.floor(syn * ny);
    } else if (P === "craftsman") {
      paneId = py < -sy * 0.12 ? Math.floor(sxn * Math.max(2, nx)) : 100;
    } else if (P === "transom") {
      paneId = Math.floor(sxn * nx) + nx * (py < -sy * 0.45 ? 1 + Math.floor(syn * (ny + 1)) : 0);
    } else if (P === "awning") {
      paneId = Math.floor(sxn * nx) + nx * Math.floor(syn * Math.max(2, ny));
    } else if (P === "louver" || P === "shutter") {
      paneId = Math.floor(sxn * nx) * 2 + (px < 0 ? 0 : 1);
    }
    // Small lead cames sit in the glazing plane. Preserve the full structural mask.
    if (stained && inner > 0 && structuralBars < 1 && pattern !== "plain" && roseAperture > 0.5) {
      // The crown is a separate four-lobed light. Nest a pointed petal in each
      // lobe and carry the outer lead border through the cusps.
      const X = Math.abs(px) / foilR,
        Y = Math.abs(foilY) / foilR;
      const r = Math.hypot(X, Y),
        axis = Math.max(X, Y),
        cross = Math.min(X, Y),
        rim = foilRim / foilR;
      const leaf =
        pattern === "deco" || (pattern === "rose" && c.roseMotif === "star")
          ? Math.abs(axis - 0.54) * 0.67 + cross - 0.218
          : Math.hypot((axis - 0.54) * 0.7, cross) - 0.223;
      const core = pattern === "dawn" || (pattern === "rose" && c.roseMotif === "lace") ? r * 0.88 : axis + cross;
      let edge = Math.min(Math.abs(rim - 0.115), Math.abs(core - 0.255) * 0.707);
      if (core < 0.255) accent = 2;
      else if (rim < 0.115) accent = 2;
      else {
        edge = Math.min(edge, Math.abs(leaf), Math.abs(axis - cross) * 0.707);
        accent = leaf < 0 ? (X > Y ? 0 : 1) : 4;
        if (leaf < 0) {
          const bead = Math.hypot(axis - 0.55, cross) - (pattern === "rose" ? 0.06 + 0.1 * c.density : 0.106);
          edge = Math.min(edge, Math.abs(bead));
          if (bead < 0) accent = 3;
        }
      }
      paneId = 1000 + accent;
      lead = line(edge * foilR, Math.max(aa * 0.5, foilR * (0.017 + c.leadWidth * 0.036))) * (1 - structuralBars);
      bars += lead;
    } else if (stained && inner > 0 && structuralBars < 1 && ["rose", "dawn", "deco"].includes(pattern)) {
      const twin = lancetHalf > 0 && pattern !== "dawn",
        round = form === "circle",
        fan = arch > 0 && ["roman", "fanlight", "palladian"].includes(P);
      const w = Math.max(0.001, twin ? lancetHalf : sx - frame),
        h = Math.max(0.001, twin ? (sy - frame * 0.95 - lancetTop) / 2 : sy - frame);
      const dx = twin ? Math.abs(px) - lancetCenter : px,
        dy = twin ? py - lancetTop - h : py;
      const spokes = round ? clamp(nx, 3, 16) : fan ? clamp(nx + 3, 3, 12) : 0;
      const anchor = round ? 0 : fan ? spring : twin ? -0.25 * h : clamp((h - w) * -0.66, -0.36 * h, 0.12 * h);
      const rim = lancetHalf > 0 ? lancetRim : d - frame;
      const side = P === "palladian" && form === "flat",
        roseFan = fan && pattern === "rose";
      let ornament;
      if (fan && pattern !== "deco" && py < spring) {
        ornament = stainedFan(c, px, spring - py, fanX, fanY, spokes);
      } else if (side && pattern === "dawn") {
        const centerWidth = Math.max(0.001, A * 0.51 - frame),
          depth = Math.max(0.001, B - frame - centerSpring);
        ornament = stainedHills(x / centerWidth, (y - centerSpring) / depth, Math.min(centerWidth, depth));
      } else if (side || roseFan) {
        const column = Math.min(nx - 1, Math.floor(sxn * nx)),
          row = Math.min(ny - 1, Math.floor(syn * ny));
        const left = -w + (2 * w * column) / nx + (column > 0 ? bar : 0);
        const right = -w + (2 * w * (column + 1)) / nx - (column < nx - 1 ? bar : 0);
        const half = Math.max(0.001, (right - left) * 0.5),
          localX = px - (left + right) * 0.5;
        if (side) {
          ornament = stainedSidelight(
            c,
            x < 0 ? -localX : localX,
            py,
            half,
            h,
            x < 0 ? nx - 1 - column : column,
            aa,
          );
        } else {
          const top = Math.max(spring + strokeHalf, -h + (2 * h * row) / ny + (row > 0 ? bar : 0));
          const bottom = -h + (2 * h * (row + 1)) / ny - (row < ny - 1 ? bar : 0);
          ornament = stainedPendant(
            c,
            localX,
            py - (top + bottom) * 0.5,
            half,
            Math.max(0.001, (bottom - top) * 0.5),
            row,
            column,
            aa,
          );
        }
      } else if (fan && pattern === "dawn") {
        const depth = Math.max(0.001, h - spring);
        ornament = stainedHills(px / w, (py - spring) / depth, Math.min(w, depth));
      } else if (pattern === "rose") {
        ornament = stainedRose(
          c,
          dx,
          dy,
          w,
          h,
          rim,
          twin ? lancetSpring - lancetTop - h : anchor,
          round,
          twin,
          aa,
          saddleCount,
          saddleCount > 1 ? strokeHalf * 0.7 : 0,
        );
      } else ornament = stainedPanel(c, dx, dy, w, h, rim, anchor, spokes);
      const [edge, tone, piece] = ornament;
      accent = tone;
      paneId = piece;
      const lowerRose = twin && pattern === "rose" && c.roseMotif !== "garden" && py > lancetSpring;
      const leadScale = lowerRose
        ? Math.min(w, ((sy - frame * 0.95 - lancetSpring) / saddleCount) * 1.35)
        : Math.min(w, h);
      const width = Math.max(
        aa * (0.32 + 0.38 * c.leadWidth),
        leadScale * (roseFan && py >= spring ? 0.002 + c.leadWidth * 0.007 : 0.004 + c.leadWidth * 0.012),
      );
      lead = line(edge, width) * (1 - roseAperture) * (1 - structuralBars);
      bars += lead;
    } else if (stained && pattern !== "plain" && inner > 0 && structuralBars < 1 && roseAperture < 1) {
      const scale = clamp(nx + 1, 3, 9) * Math.pow(3, 2 * c.density - 1);
      const size = Math.max(0.01, (Math.min(sx - frame, sy - frame) * 2) / scale);
      const width = Math.max(aa * 0.55, Math.min(size * 0.045, 0.001 + c.leadWidth * 0.006));
      // Center whole motifs inside regular divided lights, even with even pane counts.
      const grid =
        form !== "circle" &&
        ["industrial", "classic", "georgian", "residential", "picture", "segmental", "lancet"].includes(P);
      const repeatX = grid ? Math.max(1, Math.round(scale / nx)) : 1,
        repeatY = grid ? Math.max(1, Math.round(scale / ny)) : 1;
      const floral = lancetHalf > 0 && pattern === "flower";
      const span = floral ? (2 * lancetHalf) / Math.max(1, Math.round((2 * lancetHalf) / size)) : size;
      const X = grid
        ? sxn * nx * repeatX - 0.5
        : floral
          ? (Math.abs(px) - lancetCenter + lancetHalf) / span - 0.5
          : px / size;
      const Y = grid ? syn * ny * repeatY - 0.5 : floral ? (sy - frame - py) / span - 0.5 : py / size;
      const [edge, gridAccent, cell, petal] = stainedGrid(pattern, X, Y, g.seed);
      facet = petal;
      if (gridAccent >= 0) accent = gridAccent;
      const spacing = grid
        ? Math.min(((sx - frame) * 2) / (nx * repeatX), ((sy - frame) * 2) / (ny * repeatY))
        : span;
      lead = line(edge * spacing, width) * (1 - roseAperture) * (1 - structuralBars);
      bars += lead;
      if (roseAperture < 0.5) paneId = Math.floor(cell * 65535) + 65536 * (accent + 1);
    }
  }
  const slatMask = inner * (1 - structuralBars) * slatCoverage;
  const muntins = inner * clamp(bars, 0, 1),
    glassMask = clamp(inner - muntins, 0, 1),
    frameMask = clamp(outer + muntins, 0, 1),
    sillMask =
      form === "circle"
        ? 0
        : line(py - sy - 0.009, 0.004 + sill * 0.021) * cover(sx + casing * 1.45 - Math.abs(px)) * sill;
  // Distances in metres. Glazing bars sit on the pane, not on the wall plane.
  const glassInset = closed ? 0 : 0.004 + 0.042 * inset * inset;
  const paneX = Math.floor(sxn * Math.max(1, nx)),
    paneY = Math.floor(syn * Math.max(1, ny)),
    pane = hash2(paneId === null ? paneX : Math.floor(paneId), paneId === null ? paneY : 0, g.seed + 640),
    light = Math.sin((sxn - syn * 0.65) * Math.PI * 2) * 0.5 + 0.5;
  let glassTone = clamp(0.22 + pane * 0.09 + light * reflect * 0.17 + fb * 0.16, 0, 1),
    glassRGB = mixcol(base, alt, glassTone);
  let gloss =
    glazingReflection((x + A) / (2 * A), (y + B) / (2 * B), m, glass === "frosted" ? 0.18 : 0.02) * reflect * 0.82;
  if (glass === "dark") {
    glassRGB = mixcol(glassRGB, [22, 23, 23], 0.65);
    gloss *= 0.5;
  }
  if (glass === "warm") {
    glassRGB = mixcol(glassRGB, [222, 177, 99], 0.75);
    gloss *= 0.55;
  }
  if (glass === "frosted") {
    glassRGB = mixcol(glassRGB, [187, 190, 188], 0.53);
    gloss = gloss * 0.66 + (q - 0.5) * 21 + (f - 0.5) * 8;
  }
  const tinted = stained && (P !== "queen" || form === "circle" || pattern !== "plain" || paneId > 1);
  const paneKey = tinted ? Math.floor(pane * 0xffffff) + facet * 0x1000000 : 0;
  const paneMicro = glazingRelief(glass, sxn, syn, f, q);
  let backlight = 0;
  if (tinted) {
    const color = c.palette[accent < 0 ? Math.floor(pane * c.palette.length) % c.palette.length : accent];
    // Vary absorption within each piece, with softly streaked opalescent patches.
    const swirl = Math.sin(32 * (sxn + syn * 0.48) + pane * 13 + 9 * m + f * 4);
    const fleck = c.mottle * clamp((m - 0.5) * 0.75 + (f - 0.5) * 0.28 + swirl * 0.14, -0.65, 0.65);
    glassRGB = mixcol(glassRGB, color, c.strength).map((v) => v * (1 + fleck * 0.66) + Math.max(0, fleck) * 45);
  }
  if (c.lit && glassMask > 0) {
    const sample = hash2(
      Math.floor(pane * 65535),
      Math.floor(u * cols) + cols * Math.floor(v * rows),
      g.seed + 1901,
    );
    const falloff =
      c.mode === "top"
        ? 1 - 0.86 * smoothstep(0, 1, syn)
        : c.mode === "center"
          ? 1 - 0.88 * smoothstep(0.06, 0.64, Math.hypot(sxn - 0.5, syn - 0.5))
          : 1;
    // Preserve the original warm preset at the default intensity.
    const power =
      c.intensity >= 1
        ? 1
        : c.mode === "auto" && glass === "warm"
          ? c.intensity <= 0.82
            ? (c.intensity * 0.95) / 0.82
            : 0.95 + ((c.intensity - 0.82) * 0.05) / 0.18
          : c.intensity;
    backlight =
      sample < c.coverage
        ? power * falloff * (1 - c.variation * hash2(72, Math.floor(sample * 65535), g.seed + 1902))
        : 0;
    const heat = (c.warmth - 0.5) * 2 * backlight;
    if (heat) glassRGB = glassRGB.map((v, i) => v * (1 + heat * [0.54, 0.08, -0.55][i]));
  }
  if (glass === "boarded") {
    glassRGB = mixcol(glassRGB, [103, 76, 47], 0.85);
    gloss = paneMicro * 260 + (hash2(0, Math.floor(syn * 4), g.seed) - 0.5) * 14;
  }
  const bed = (1 - smoothstep(frame, frame + 0.014, d)) * glassMask,
    muntinLip = muntins * (1 - smoothstep(0.28, 0.99, bars));
  const modern = ["metal", "steel", "upvc"].includes(kind),
    seal = glass === "boarded" ? 0 : bed * 0.68 + muntinLip * 0.88;
  glassRGB = glassRGB.map((v) => v + gloss - bed * inset * 24 - seal * (modern ? 42 : 23));
  const latch = hardware * inner;
  const upperShade = mix(0.68, 1, 1 - smoothstep(-sy * 0.72, sy * 0.92, py));
  const spread = Math.max(aa * 1.5, Math.min(0.012 + inset * 0.027, Math.min(sx, sy) * 0.19));
  const gap = Math.min(d - frame, barGap);
  const paneContact =
    (glassMask + inner * lead) *
    (0.42 * (1 - smoothstep(0, spread * 0.28, gap)) + 0.58 * (1 - smoothstep(0, spread, gap)));
  // Fully exposed glass has no joinery, sill, latch or blended edge.
  if (glassMask === 1 && !lead && !slatCoverage && !sillMask && !latch && !closed && !seal) {
    const shadow = contact * (paneContact * upperShade);
    const rgb = glassRGB.map(
      (v) =>
        (v - smoothstep(0.46, 0.82, m * 0.6 + a * 0.4) * dirt * 21 + (q - 0.5) * dirt * 9) * (1 - shadow * 0.55),
    );
    const boarded = glass === "boarded";
    return {
      rgb,
      h: -glassInset,
      microHeight: finishDetail * paneMicro * 0.075,
      fittingHeight: 0,
      contact: shadow,
      alpha: boarded ? 1 : glassOpacity,
      rough: boarded ? 0.78 : c.glassRoughness,
      metallic: 0,
      emission: backlight * (1 - contact * paneContact * 0.54),
      paneKey, paneCoverage: tinted ? 1 : 0,
      glazing: boarded ? 0 : reflect,
      id: boarded ? 10 : 4,
      thickness: boarded ? 0.74 : 0.18,
    };
  }
  let frameRGB = frameCol.map(
    (v) =>
      v + (bevel * 0.6 + 0.4) * (line(d - frame * 0.2, aa * 0.8) * 24 - line(d - frame * 0.77, aa * 0.8) * 23),
  );
  if (kind === "timber")
    frameRGB = frameRGB.map((v) => v + (f - 0.5) * 16 + (Math.sin(py * 140 + px * 40) * 0.5 + 0.5) * 8);
  if (kind === "steel" || kind === "metal" || kind === "upvc")
    frameRGB = frameRGB.map(
      (v) =>
        v +
        (f - 0.5) * 9 +
        line(d - frame * 0.32, aa) * 18 +
        line(d - frame * 0.56, aa * 0.65) * (kind === "upvc" ? 10 : 4),
    );
  let trimRGB = trimCol.map(
    (v) =>
      v -
      outerEdge * 22 +
      line(d + casing * 0.4, aa * 0.9) * bevel * 23 +
      (f - 0.5) * (trimKind === "stone" ? 23 : 10),
  );
  let mortar = 0;
  if (trimKind === "brick") {
    const segment =
      form === "flat" ? (px / Math.max(0.02, sx)) * 4 : Math.atan2(px, Math.max(0.001, spring - py)) * 3.8;
    mortar = line(dist(segment), 0.07);
    trimRGB = trimRGB.map((v) => v - mortar * 36);
  } else if (trimKind === "molded") {
    trimRGB = trimRGB.map((v) => v + line(d + casing * 0.36, aa) * 20 - line(d + casing * 0.64, aa) * 24);
  }
  if (trimKind === "plain" && !g.surfaceCutout) {
    trimRGB = mixcol(trimRGB, wallCol, 0.55);
  }
  const surroundMask = trim * (trimKind === "plain" ? 0.4 : 1);

  const jamb = sx - Math.abs(px) < Math.min(py + sy, sy - py) && (form === "flat" || py >= spring),
    pitch = Math.min(145, Math.max(5, (W / Math.max(cols, rows)) * 0.35));
  const curved = form === "circle" || (form !== "flat" && py < spring),
    cross = curved ? d : jamb ? px : py;
  const along = curved ? Math.atan2(px, (form === "circle" ? 0 : spring) - py) * sx : jamb ? py : px;
  const verticalDistance = nx > 1 ? (dist(sxn * nx) * (2 * sx - 2 * frame)) / nx : Infinity;
  const horizontalDistance = ny > 1 ? (dist(syn * ny) * (2 * sy - 2 * frame)) / ny : Infinity;
  const verticalBar =
    P === "queen"
      ? queenUpright
      : verticalDistance < horizontalDistance && !(rail > 0.5 && Math.abs(py) < verticalDistance);
  const sashMicro =
    finishDetail && frameMask > 0
      ? frameRelief(
          kind,
          muntins > outer ? (verticalBar ? px : py) : cross,
          muntins > outer ? (verticalBar ? py : px) : along,
          pitch,
          a,
          f,
          q,
        )
      : 0;
  const trimMicro =
    finishDetail && (surroundMask > 0 || sillMask > 0)
      ? frameRelief(
          trimKind,
          sillMask > surroundMask ? py : cross,
          sillMask > surroundMask ? px : along,
          pitch,
          a,
          f,
          q,
        )
      : 0;
  const jointLine =
    form === "flat" ? line(sx - Math.abs(px) - (sy - Math.abs(py)), 0.0015) * (outer + trim * 0.4) : 0;
  // Distance to the glass edge drives the same molding in color and relief.
  // Use the union of the bars at intersections to keep the joint continuous.
  const structure = outer + inner * structuralBars;
  const face = outer > muntins,
    halfWidth = face ? frame * 0.5 : fanHead && py > spring + strokeHalf ? bar : strokeHalf;
  const edgeDepth = face ? Math.min(d, frame - d) : -barGap;
  const edgeT = clamp(edgeDepth / halfWidth, 0, 1);
  const masonry = kind === "stone" || kind === "brick",
    wooden = kind === "timber" || kind === "molded";
  const cut = finishDetail * (0.48 + 0.52 * bevel);
  let faceShade = 0,
    faceDepth = 0,
    roughDetail = 0,
    trimShade = 0,
    trimDepth = 0;
  if (finishDetail > 0 && structure > 0) {
    const slope = smoothstep(0, modern ? 0.25 : 0.49, edgeT);
    const groove = 1 - smoothstep(0.015, 0.15, Math.abs(edgeT - (modern ? 0.32 : 0.46)));
    const bead = 1 - smoothstep(0, 0.21, Math.abs(edgeT - (modern ? 0.56 : 0.72)));
    const gasket = (1 - smoothstep(0.06, 0.25, edgeT)) * (modern ? 1 : 0.4);
    const widthFactor = smoothstep(0.55, 3, halfWidth / aa);
    faceDepth = cut * widthFactor * halfWidth * (0.58 * slope - 0.22 * groove + 0.19 * bead - 0.21 * gasket);
    faceShade = cut * widthFactor * ((slope - 0.62) * 49 - 32 * groove + 23 * bead - 34 * gasket);
    roughDetail = finishDetail * (groove * 0.115 + gasket * 0.17 - bead * 0.08);
    const axis = face ? along : verticalBar ? py : px;
    const grainCoord = face ? cross : verticalBar ? px : py;
    if (wooden) {
      const wave = grainCoord * pitch * 0.37 + Math.sin(axis * 12 + m * 3) * 0.29 + a * 0.75;
      const bands = Math.sin(wave * 6.283 + f * 0.8) * 0.5 + 0.5;
      const grain = 12 - 25 * bands ** 3 - 12 * smoothstep(0.76, 0.94, q);
      faceShade += grain * finishDetail;
      faceDepth += grain * 0.000066 * finishDetail;
      roughDetail += (bands - 0.5) * 0.13 * finishDetail;
    } else if (masonry) {
      const pores = smoothstep(0.58, 0.86, 0.55 * q + 0.45 * f);
      faceShade += finishDetail * ((m - 0.5) * 30 + (f - 0.5) * 22 - 20 * pores);
      faceDepth -= pores * 0.0024 * finishDetail;
      roughDetail += pores * 0.15 * finishDetail;
    } else if (kind === "metal" || kind === "steel") {
      const brush = Math.sin(grainCoord * pitch * 6.28 + a + f * 3);
      faceShade += finishDetail * (brush * 6 + (q - 0.5) * 12 + bead * 19);
      roughDetail += finishDetail * ((q - 0.5) * 0.16 - 0.09);
    }
  }
  if (finishDetail > 0 && surroundMask > 0) {
    const depth = clamp(-d / casing, 0, 1);
    const fillet = 1 - smoothstep(0.025, 0.15, Math.abs(depth - 0.72));
    const step = smoothstep(0.06, 0.34, depth) * (1 - smoothstep(0.78, 0.99, depth));
    trimShade = cut * (step * 28 - fillet * 24 - 12);
    trimDepth = cut * casing * (step * 0.3 - fillet * 0.14);
    if (trimKind === "metal" || trimKind === "steel" || trimKind === "upvc") {
      trimShade += cut * (fillet * 41 - depth * 16);
      trimDepth += cut * casing * fillet * 0.1;
    } else if (trimKind === "stone") {
      // Radial voussoirs in the crown, level courses on the jambs.
      const radial = curved && form !== "pointed";
      const part = radial
        ? (Math.atan2(px, form === "circle" ? -py : spring - py) / Math.PI) * 12 + 0.5
        : jamb
          ? (py - (form === "flat" ? -sy : spring)) / 0.155
          : px / 0.155 + 0.5;
      const joint = 1 - smoothstep(0.005, 0.036, dist(part));
      const variation = hash2(Math.floor(part), radial ? 7 : 8, g.seed) - 0.5;
      trimShade += finishDetail * (variation * 23 - joint * 49 + (m - 0.5) * 23);
      trimDepth += finishDetail * (variation * 0.003 - joint * 0.005);
    }
  }
  frameRGB = frameRGB.map(
    (v) => v + faceShade + sashMicro * finishDetail * 235 - jointLine * 23 - muntinLip * (modern ? 36 : 28),
  );
  trimRGB = trimRGB.map((v) => v + trimShade + trimMicro * finishDetail * 250 - jointLine * 17);
  if (lead > 0) {
    const shade = 35 + lead * 19 + (f - 0.5) * 9;
    frameRGB = mixcol(frameRGB, [shade, shade + 1, shade + 3], (inner * lead) / Math.max(0.001, frameMask));
  }

  let rgb = mixcol(wall, trimRGB, surroundMask);
  rgb = mixcol(rgb, frameRGB, frameMask);
  rgb = mixcol(rgb, glassRGB, glassMask);
  rgb = mixcol(
    rgb,
    trimRGB.map((v) => v + (py < sy + 0.009 ? 12 : -13)),
    sillMask,
  );
  rgb = mixcol(rgb, [156, 151, 130], latch * 0.85);
  rgb = rgb.map((v) => v - smoothstep(0.46, 0.82, m * 0.6 + a * 0.4) * dirt * 21 + (q - 0.5) * dirt * 9);
  const wallMask = wallMaterial ? (1 - surroundMask) * (1 - inside) * (1 - sillMask) : 0;
  const paneOpacity = closed || glass === "boarded" ? 1 : mix(glassOpacity, 1, latch);
  let alpha = g.surfaceCutout
      ? clamp(surroundMask + frameMask + sillMask + glassMask * paneOpacity, 0, 1)
      : mix(1, paneOpacity, glassMask * (1 - sillMask)),
    profile = outer * (line(d - frame * 0.24, 0.003) - line(d - frame * 0.65, 0.0028)) * (0.003 + bevel * 0.005),
    // A sloped rebate spreads the step around curved openings over the
    // inside of the jamb. Keep narrow dividers shallow even at maximum inset.
    rebate = smoothstep(0.66, 1, d / frame),
    barRise = Math.min(0.016, bar * c.calibration.cellWidth * 0.86),
    frameHeight =
      outer * mix(0.006 + bevel * 0.009 + faceDepth * 0.5, 0.003 - glassInset, rebate) +
      inner * structuralBars * (barRise + faceDepth * 0.44 - glassInset) +
      inner * lead * (0.003 - glassInset),
    h =
      surroundMask * (0.009 + surround * 0.018 + trimDepth * 0.65 - mortar * 0.006) +
      frameHeight -
      glassMask * glassInset +
      profile -
      seal * 0.004 -
      jointLine * 0.002 +
      (wallMaterial?.height ?? 0) * wallMask,
    fittingHeight =
      latch * (0.014 + hardware * 0.034) + sillMask * (0.016 + sill * 0.044),
    microHeight =
      finishDetail *
      (sashMicro * frameMask + trimMicro * Math.max(surroundMask, sillMask) + paneMicro * glassMask),
    surfaceRough = frameRoughness(kind),
    rough = mix(
      clamp(
        mix(
          mix(0.78, frameRoughness(trimKind), Math.max(surroundMask, sillMask)),
          surfaceRough + roughDetail,
          frameMask,
        ) *
          (1 - glassMask) +
          (glass === "boarded" ? 0.78 : c.glassRoughness) * glassMask +
          ((wallMaterial?.rough ?? 0.78) - 0.78) * wallMask,
        0,
        1,
      ),
      0.33,
      latch,
    );
  // Two scales of occlusion: tight glazing bead and softer recess.
  // Decorative lead sits inside the pane and does not cast a frame shadow.

  const reveal = frameMask * (1 - smoothstep(0, Math.min(frame, 0.021), d)) * upperShade;
  const trimContact = (1 - cover(d + casing)) * (1 - smoothstep(0, 0.014 + surround * 0.028, -d - casing)) * 0.76;
  const sillGap = py - sy - 0.013 - sill * 0.021;
  const sillContact =
    form === "circle"
      ? 0
      : sill *
        (1 - sillMask) *
        cover(sx + casing * 1.45 - Math.abs(px)) *
        (1 - smoothstep(0, 0.023, sillGap)) *
        smoothstep(-0.01, 0, sillGap);
  let localContact = contact * Math.max(paneContact * upperShade, reveal, trimContact, sillContact);
  rgb = rgb.map((value) => value * (1 - localContact * 0.55));
  // The slat face is in front of the glazing. Composite it last in every
  // channel so the lead and backlight are visible only in open gaps.
  if (slatMask > 0) {
    const t = slatPhase,
      lip = smoothstep(0.79, 0.92, t) * (1 - smoothstep(0.94, 1, t));
    const shadow = 1 - smoothstep(0.025, 0.36, t);
    const strip = hash2(slatIndex, Math.floor(sxn * nx), g.seed + 771);
    const grain = finishDetail * frameRelief(kind, py, px, pitch, a, f, q);
    const shade = (strip - 0.5) * 12 + grain * 260 + lip * 17 - (1 - t) * 14 - shadow * (19 + contact * 27);
    const slatColor = closed ? mixcol(base, alt, 0.12 + shadow * 0.36 + (1 - strip) * 0.14) : frameCol;
    const edgeShadow = contact * (1 - smoothstep(0, 0.018, Math.min(d - frame, barGap)));
    rgb = mixcol(
      rgb,
      slatColor.map((value) => (value + shade) * (1 - edgeShadow * 0.46)),
      slatMask,
    );
    const depth = 0.012 - inset * 0.017 + slatPitch * (0.22 * t + 0.045 * lip - 0.045 * shadow);
    h = slatMask === 1 ? depth : mix(h, depth, slatMask);
    microHeight = mix(microHeight, grain, slatMask);
    rough = mix(rough, clamp(surfaceRough + 0.09 * shadow + 0.07 * (strip - 0.5), 0, 1), slatMask);
    alpha = mix(alpha, 1, slatMask);
    localContact = mix(localContact, Math.max(edgeShadow, shadow * contact * 0.76), slatMask);
  }

  const visibleGlass = glassMask * (1 - slatCoverage),
    isPane = visibleGlass > 0.5 && latch < 0.5;
  return {
    rgb,
    h,
    wallMask,
    microHeight: microHeight * 0.075,
    fittingHeight,
    contact: localContact,
    alpha,
    rough,
    metallic: Math.max(
      latch * 0.8,
      ["metal", "steel"].includes(trimKind) ? Math.max(surroundMask, sillMask) * 0.77 : 0,
      ["metal", "steel"].includes(kind) ? (frameMask + glassMask * slatCoverage) * 0.77 : 0,
      (wallMaterial?.metallic ?? 0) * wallMask,
    ),
    paneKey, paneCoverage: tinted ? visibleGlass * (1 - latch) * (1 - sillMask) : 0,
    glazing: glass === "boarded" ? 0 : reflect * visibleGlass * (1 - latch) * (1 - sillMask),
    emission: backlight * visibleGlass * (1 - latch) * (1 - contact * paneContact * 0.54),
    id:
      latch > 0.5
        ? 8
        : isPane
          ? glass === "boarded"
            ? 10
            : 4
          : frameMask + slatMask > 0.5 || surroundMask > 0.5 || sillMask > 0.5
            ? 5
            : 1,
    thickness: isPane ? (glass === "boarded" ? 0.74 : 0.18) : 0.9,
  };
}
