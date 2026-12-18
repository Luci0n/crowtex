"use strict";

function doorConfig(g) {
  const joinery = g.surfacePattern,
    screen = joinery === "shoji" || joinery === "koshi",
    french = joinery === "frenchPair";
  const P = screen || french ? "double" : joinery || "classic",
    styles = {
      classic: [2, 3, "wood", "knob", "none", "flat"],
      four: [2, 2, "painted", "knob", "none", "flat"],
      two: [1, 2, "wood", "lever", "none", "flat"],
      plank: [0, 0, "wood", "thumb", "none", "flat"],
      flush: [0, 0, "painted", "lever", "none", "flat"],
      steel: [0, 0, "paintedMetal", "lever", "none", "flat"],
      glazed: [1, 1, "painted", "lever", "frosted", "flat"],
      fullglass: [0, 0, "metal", "pull", "clear", "flat"],
      double: [2, 3, "wood", "pull", "none", "flat"],
      arched: [0, 0, "wood", "ring", "none", "round"],
      gothic: [0, 0, "wood", "ring", "none", "pointed"],
      louver: [0, 0, "painted", "knob", "none", "flat"],
      garage: [0, 4, "paintedMetal", "none", "none", "flat"],
      shutter: [0, 0, "paintedMetal", "none", "none", "flat"],
      service: [0, 0, "paintedMetal", "lever", "wired", "flat"],
    },
    style = screen
      ? [0, 0, "wood", "none", "none", "flat"]
      : french
        ? [0, 0, "painted", "lever", "clear", "flat"]
        : styles[P] || styles.classic;
  const p = detailDefaults("door").map((v, i) => (g.detail?.[i] ?? v) / 100),
    [
      frame,
      inset,
      relief,
      rail,
      width,
      height,
      rise,
      bevel,
      hardware,
      handleY,
      glassWidth,
      glassHeight,
      muntin,
      kick,
      threshold,
      grain,
      damage,
      tarnish,
      glassOpacity,
      finishDetail,
      contact,
    ] = p;
  const wide = ["double", "garage", "shutter"].includes(P),
    A = wide ? 0.28 + width * 0.12 : 0.155 + width * 0.105,
    B = ["garage", "shutter"].includes(P) ? 0.22 + height * 0.1 : 0.32 + height * 0.14;
  const frameKind = g.doorFrameMaterial && g.doorFrameMaterial !== "auto" ? g.doorFrameMaterial : style[2];
  const trimKind = g.doorOuterMaterial && g.doorOuterMaterial !== "auto" ? g.doorOuterMaterial : frameKind;
  const rolling = P === "shutter" || P === "garage";
  const handle = g.doorHardware && g.doorHardware !== "auto" ? g.doorHardware : style[3];
  const pane = french
    ? "full"
    : P === "garage"
      ? "wide"
      : g.doorPane && g.doorPane !== "auto"
        ? g.doorPane
        : P === "fullglass"
          ? "full"
          : P === "service"
            ? "wide"
            : "half";
  const glass = screen
    ? "none"
    : P === "shutter"
      ? "none"
      : g.doorGlass && g.doorGlass !== "auto"
        ? g.doorGlass
        : !rolling && style[4] === "none" && g.doorPane && g.doorPane !== "auto"
          ? "clear"
          : style[4];
  const slim = g.doorFrameProfile === "slim",
    frameWidth = slim ? 0.008 + frame * 0.028 : 0.011 + frame * 0.036,
    casing = slim ? 0.003 + frame * 0.011 : 0.012 + frame * 0.027,
    leafAtEdge = g.openingPlacement === "leafBottom";
  const thresholdDepth = !leafAtEdge && threshold > 0.01 ? 0.006 + threshold * 0.012 : 0;
  const bottomExtent = leafAtEdge ? B - frameWidth : Math.max(B + casing, B + frameWidth * 0.22 + thresholdDepth);
  const verticalOffset = leafAtEdge || g.openingPlacement === "bottom" ? 0.5 - bottomExtent : 0;
  const hardwareType = rolling && handle !== "pull" ? "none" : handle;
  const hasHinges = !rolling && !screen && g.doorHingeStyle !== "hidden",
    hasHandle = hardwareType !== "none";
  const hasPlate =
    !screen &&
    !rolling &&
    (g.doorKick === "metal" || (g.doorKick !== "none" && ["steel", "service", "fullglass"].includes(P)));
  const canStrap = ["plank", "arched", "gothic"].includes(P);
  const straps =
    canStrap && g.doorStraps !== "none"
      ? g.doorStraps && g.doorStraps !== "auto"
        ? g.doorStraps
        : { plank: "spear", arched: "scroll", gothic: "lily" }[P]
      : null;
  const hasMetal = hasHinges || hasHandle || hasPlate || straps || thresholdDepth > 0;
  const partColors = {};
  for (const part of ["Grip", "Mount", "Lock", "Hinge", "Plate", "Strap"]) {
    const color = g["door" + part + "Color"];
    if (color) partColors[part] = hexRGB(color);
  }
  const config = {
    P,
    screen,
    french,
    canStrap,
    partColors,
    hasMetal,
    hasHandle,
    hasHinges,
    hasPlate,
    straps,
    style,
    p,
    A,
    B,
    frame: frameWidth,
    casing,
    leafAtEdge,
    verticalOffset,
    inset,
    relief,
    rail: 0.014 + rail * 0.035,
    rise,
    bevel,
    hardware,
    handleY,
    glassWidth,
    glassHeight,
    muntin: 0.0018 + muntin * 0.006,
    kick,
    thresholdDepth,
    grain,
    damage,
    tarnish,
    glassOpacity,
    finishDetail,
    contact,
    frameKind,
    trimKind,
    material: g.doorMaterial && g.doorMaterial !== "auto" ? g.doorMaterial : style[2],
    rolling,
    hardwareType,
    slim,
    glass,
    pane,
    head: rolling || screen ? "flat" : g.doorHead && g.doorHead !== "auto" ? g.doorHead : style[5],
    hinge: g.doorHinge === "right" ? -1 : 1,
    colors: [
      hexRGB(g.base),
      hexRGB(g.alt),
      hexRGB(g.joint),
      hexRGB(g.doorWall || "#9d9789"),
      hexRGB(g.doorMetal || "#ad9d75"),
      hexRGB(g.doorTint || "#919592"),
      hexRGB(g.doorTrim || g.joint),
    ],
  };
  return prepareDoor(config, g);
}
// All leaves in a texture share the same clearances, panels and hardware.
function prepareDoor(c, g) {
  const {
      P,
      A,
      B,
      frame,
      rail,
      rise,
      hardware,
      handleY,
      glassWidth,
      glassHeight,
      kick,
      hardwareType,
      glass,
      head,
      pane,
    } = c,
    narrow = pane === "narrow";
  const arch =
      head === "flat" ? 0 : Math.min(B * 0.72, A * (head === "pointed" ? 1.15 + rise * 0.55 : 0.75 + rise * 0.35)),
    spring = -B + arch;
  const double = P === "double",
    leafHalf = double ? (A - frame) * 0.5 : A - frame,
    hasGlass = glass !== "none",
    kickHeight = c.hasPlate ? kick * B * 0.34 : 0;
  const keyed =
    hardwareType === "knob" ||
    hardwareType === "lever" ||
    hardwareType === "squareLever" ||
    hardwareType === "scrollLever" ||
    hardwareType === "flutedKnob";
  const barHandle = hardwareType === "pad" || hardwareType === "panic";
  const handleVertical = -B * 0.05 + (handleY - 0.5) * B * 0.75;
  const fullGlass = hasGlass && pane === "full",
    visionSlit = narrow || pane === "wide",
    paneShape =
      P === "garage"
        ? "flat"
        : g.doorGlazingShape && g.doorGlazingShape !== "auto"
          ? g.doorGlazingShape
          : visionSlit
            ? "flat"
            : head,
    paneTop =
      P === "garage"
        ? -B * (0.43 + 0.105 * glassHeight)
        : Math.max(
            fullGlass ? -B + frame + rail * 0.8 : visionSlit ? -B * 0.67 : -B + frame + rail * 1.1,
            head !== "flat" && paneShape === "flat" ? spring + frame + rail * 0.25 : -B,
          ),
    requestedBottom =
      P === "garage"
        ? -B * (0.37 - 0.105 * glassHeight)
        : fullGlass
          ? B - frame - rail - kickHeight - B * (1 - glassHeight) * 0.22
          : visionSlit
            ? paneTop + B * (0.28 + glassHeight * 0.27)
            : mix(-B * 0.16, B * 0.22, glassHeight),
    // Keep the glazing bead above an exit bar. Full glazing instead carries the
    // bar between the stiles, and the hardware stays at the leaf surface.
    barClearance = 0.023 * (0.7 + hardware * 0.75) + 0.022,
    paneBottom =
      barHandle && !fullGlass
        ? Math.max(paneTop + 0.035, Math.min(requestedBottom, handleVertical - barClearance))
        : requestedBottom,
    paneHalf =
      P === "garage"
        ? (leafHalf - 0.025) * (0.55 + 0.44 * glassWidth)
        : Math.max(
            0.018,
            Math.min(
              leafHalf - (fullGlass && barHandle ? 0.05 + hardware * 0.029 : 0.032 + hardware * 0.019),
              (leafHalf - rail) *
                (visionSlit
                  ? (narrow ? 0.19 : 0.38) * (0.65 + glassWidth * 0.6)
                  : fullGlass
                    ? 0.72 + glassWidth * 0.2
                    : 0.62 + glassWidth * 0.34),
            ),
          ),
    paneCenter = (paneTop + paneBottom) * 0.5,
    paneRadius = Math.min(paneHalf, (paneBottom - paneTop) * 0.5),
    actualPaneTop = ["circle", "diamond"].includes(paneShape) ? paneCenter - paneRadius : paneTop,
    actualPaneBottom = ["circle", "diamond"].includes(paneShape) ? paneCenter + paneRadius : paneBottom,
    panelTop = hasGlass ? actualPaneBottom + rail * 0.55 : head === "flat" ? -B + frame : spring + frame * 0.25,
    panelBottom = B - frame - kickHeight - (kickHeight > 0 ? rail * 0.6 : 0);
  const localHeight = panelBottom - panelTop,
    nx = c.style[0],
    ny = hasGlass
      ? Math.max(1, Math.round((c.style[1] * Math.max(0, localHeight)) / (2 * (B - frame))))
      : c.style[1];
  // Center the mounting point on the existing stile without changing the panel layout.
  const hasInsets = nx && ny && localHeight > rail * 2 && !fullGlass;
  const panelStile = hasInsets ? Math.min(rail, leafHalf / nx - 0.008) : Infinity;
  const slatStile = P === "louver" ? rail * 1.5 : Infinity;
  const glazingHalf = ["circle", "diamond"].includes(paneShape) ? paneRadius : paneHalf;
  const glazingBorder = paneShape === "diamond" ? 0.017 : narrow ? 0.009 : 0.012;
  const glazedStile = hasGlass ? leafHalf - glazingHalf - glazingBorder : Infinity;
  const stile = Math.min(panelStile, slatStile, glazedStile, c.screen ? rail : Infinity);
  const sideMounted = c.hasHandle && !barHandle;
  // A narrow vision panel leaves a broad flat leaf, not a full-width stile.
  // Limit the latch backset to the door edge, centering on narrower stiles.
  const forged = hardwareType === "ring" || hardwareType === "thumb";
  const backset = forged ? Math.min(leafHalf * 0.27, B * 0.12) : Math.min(leafHalf * 0.15, B * 0.061);
  const handleOffset = sideMounted ? Math.min(stile * 0.5, backset) : backset;
  const hardwareScale = 0.7 + hardware * 0.75;
  const mountHalf =
    hardwareType === "ring"
      ? 0.035
      : hardwareType === "thumb"
        ? 0.021
        : hardwareType === "flutedKnob"
          ? 0.019
          : hardwareType === "knob"
            ? 0.0165
            : hardwareType === "squareLever"
              ? 0.015
              : 0.013;
  const k = sideMounted ? Math.min(hardwareScale, handleOffset / mountHalf) : hardwareScale;
  const hingeTop =
      head === "flat" ? -B * 0.66 : Math.max(-B * 0.66, spring + frame + 0.023 * hardwareScale + 0.012),
    hingeBottom = c.straps && kickHeight > 0.002
      ? Math.min(B * 0.62, B - frame - kickHeight - 0.012 - (c.straps === "scroll" ? 0.06 : 0.036) * hardwareScale)
      : B * 0.62;
  const hingeRows = c.hasHinges ? [hingeTop, (hingeTop + hingeBottom) * 0.5, hingeBottom] : [];
  // Fit the entire forged silhouette (including the tip and scrolls) on
  // solid timber. Both straps stay aligned to their own hinge knuckles.
  function fitStrap(row) {
    const nominal = leafHalf * (c.straps === "spear" ? 1.68 : 1.52);
    const scale = Math.min(hardwareScale, leafHalf * 6.4);
    const reach = 0.012 * scale * (c.straps === "scroll" ? 5 : 3);
    let room = leafHalf * 2 - 0.006;
    if (hasGlass && row + reach >= actualPaneTop - glazingBorder - 0.006 &&
        row - reach <= actualPaneBottom + glazingBorder + 0.006) {
      const dy = Math.max(0, Math.abs(row - paneCenter) - reach);
      const radius = paneRadius + glazingBorder + 0.006;
      const half = paneShape === "circle" ? Math.sqrt(Math.max(0, radius * radius - dy * dy))
        : paneShape === "diamond" ? Math.max(0, radius - dy) : paneHalf + glazingBorder + 0.006;
      room = Math.min(room, leafHalf - half);
    }
    const fitted = Math.min(scale, room / (c.straps === "scroll" ? 0.16 : 0.115));
    return { row, scale: fitted, end: Math.min(nominal, room - 0.024 * fitted) };
  }
  const strapRows = c.straps ? [fitStrap(hingeTop),fitStrap(hingeBottom)] : null;
  const realistic = g.doorDetailStyle !== "stylized",
    finishRough = { matte: 0.76, satin: 0.54, gloss: 0.28 }[g.doorFinish] ?? 0.54;
  const stain = c.glass === "stained" ? glassPanelConfig(g) : null;
  if (stain) {
    stain.aperture = true;
    stain.head = paneShape;
    stain.leadColor = hexRGB(g.doorTint || "#494242");
    if (paneShape === "diamond") stain.fit = Math.SQRT1_2;
    else if (paneShape === "pointed") stain.fit = Math.min(1, (paneBottom - paneTop) / (2.6 * paneHalf));
  }
  return Object.assign(c, {
    stain,
    strapRows,
    hingeTop,
    hingeBottom,
    arch,
    spring,
    double,
    keyed,
    keyhole: keyed && g.doorKeyhole !== "off",
    leafHalf,
    hasGlass,
    kickHeight,
    fullGlass,
    visionSlit,
    paneShape,
    paneTop,
    paneBottom,
    paneHalf,
    paneCenter,
    paneRadius,
    actualPaneTop,
    actualPaneBottom,
    panelTop,
    panelBottom,
    localHeight,
    nx,
    ny,
    handleVertical,
    handleOffset,
    glazedStile,
    hardwareScale,
    k,
    hingeRows,
    realistic,
    finishRough,
  });
}
function doorPixel(g, c, u, v, W, n, m, a, f, q, tex, fb) {
  const {
    P,
    A,
    B,
    frame,
    casing,
    leafAtEdge,
    verticalOffset,
    inset,
    relief,
    rail,
    rise,
    bevel,
    hardware,
    handleY,
    glassWidth,
    glassHeight,
    muntin,
    kick,
    thresholdDepth,
    grain,
    damage,
    tarnish,
    glassOpacity,
    finishDetail,
    contact,
    frameKind,
    material,
    hardwareType,
    glass,
    head,
    hinge,
    colors,
  } = c;
  const { slim, pane, trimKind } = c,
    narrow = pane === "narrow";
  const [base, alt, frameCol, wallCol, metalCol, glassCol, trimCol] = colors,
    x = frac(u * Math.max(1, g.cols)) - 0.5,
    y = frac(v * Math.max(1, g.rows)) - 0.5 - verticalOffset,
    aa = Math.max(0.0013, Math.min(0.015, (Math.max(g.cols, g.rows) / W) * 0.42));
  const cover = (d) => smoothstep(-aa, aa, d),
    line = (d, w) => 1 - smoothstep(w - aa, w + aa, Math.abs(d)),
    rect = (px, py, hx, hy) => Math.min(hx - Math.abs(px), hy - Math.abs(py)),
    mixcol = (a, b, t) => {
      t = clamp(t, 0, 1);
      return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
    };
  const roundedPlate = (px, py, hx, hy, r) =>
    r - Math.hypot(Math.max(0, Math.abs(px) - hx + r), Math.max(0, Math.abs(py) - hy + r));
  const {
    arch,
    spring,
    double,
    leafHalf,
    hasGlass,
    kickHeight,
    fullGlass,
    visionSlit,
    paneShape,
    paneTop,
    paneBottom,
    paneHalf,
    paneCenter,
    paneRadius,
    actualPaneTop,
    actualPaneBottom,
    panelTop,
    panelBottom,
    localHeight,
    nx,
    ny,
    handleVertical,
    handleOffset,
    glazedStile,
    hardwareScale,
    k,
    hingeRows,
    realistic,
    finishRough,
  } = c;
  function opening(px, py, half, bottom) {
    let d = Math.min(half - Math.abs(px), bottom - py);
    if (head === "flat") return Math.min(d, py + B);
    if (py < spring) {
      if (head === "pointed") {
        const offset = Math.max(0, (arch * arch - half * half) / (2 * Math.max(0.01, half))),
          radius = half + offset;
        d = Math.min(d, radius - Math.hypot(Math.abs(px) + offset, py - spring));
      } else
        d = Math.min(d, (1 - Math.hypot(px / half, (py - spring) / Math.max(0.01, arch))) * Math.min(half, arch));
    }
    return d;
  }
  const d = opening(x, y, A, leafAtEdge ? Infinity : B),
    outer = cover(d + casing),
    inside = cover(d),
    leaf = cover(d - frame),
    frameMask = inside - leaf,
    casingMask = outer - inside;
  const localX = double ? (x < 0 ? x + leafHalf : x - leafHalf) : x,
    hingeSide = double ? (x < 0 ? 1 : -1) : hinge;
  const lx = localX,
    leafX = (lx + leafHalf) / (2 * leafHalf),
    handleX = hingeSide * (leafHalf - handleOffset);
  const thresholdMask = thresholdDepth ? cover(rect(x, y - B - frame * 0.22, A + casing * 0.7, thresholdDepth)) : 0;
  const wall = !g.surfaceCutout && outer < 1 ? openingWallSample(g, u, v, W, n, m, a, f, q) : null;
  let h = 0,
    rough = 0.85,
    rgb = wallCol.map((value) => value + (wall ? wall.shade : fb * 30 + tex * 16)),
    id = 1,
    metallic = 0,
    emission = 0;
  const edgeDamage = 1 - smoothstep(frame, frame + 0.035, d),
    footWear = smoothstep(B * 0.45, B, y),
    touchWear = Math.exp(-((lx - handleX) ** 2 * 1800 + (y - handleVertical) ** 2 * 340));
  const damageMask =
    ((smoothstep(realistic ? 0.53 : 0.68, realistic ? 0.82 : 0.87, f * 0.55 + q * 0.45) * damage * g.wear) / 100) *
    (realistic ? 0.18 + edgeDamage * 0.6 + footWear * 0.3 + touchWear * 0.45 : 1);
  const topShading = mix(0.38, 0.8, 1 - smoothstep(-B * 0.7, B * 0.85, y));
  const wallContact = (1 - outer) * (1 - smoothstep(0.001, 0.023, Math.max(0, -d - casing))) * topShading * 0.64;
  if (!outer && !thresholdMask) {
    const shadow = wallContact * contact;
    rgb = rgb.map(
      (value) => (value - (m - 0.5) * g.wear * 0.23 + tex * g.grain * 0.14 - damageMask * 18) * (1 - shadow * 0.26),
    );
    return {
      rgb,
      wallMask: 1,
      h: -damageMask * 0.004 + (wall?.height ?? 0),
      microHeight: 0,
      fittingHeight: 0,
      contact: shadow,
      rough: clamp((wall?.rough ?? 0.85) + (realistic ? damageMask * 0.17 : 0), 0, 1),
      alpha: g.surfaceCutout ? 0 : 1,
      metallic: wall?.metallic ?? 0,
      emission: 0,
      id: 1,
      thickness: 1,
    };
  }
  function paneDistance(px, py) {
    if (paneShape === "circle") return paneRadius - Math.hypot(px, py - paneCenter);
    if (paneShape === "diamond") return (paneRadius - Math.abs(px) - Math.abs(py - paneCenter)) * 0.7071;
    let d = Math.min(paneHalf - Math.abs(px), paneBottom - py);
    if (paneShape === "flat") return Math.min(d, py - paneTop);
    const paneRise = Math.min((paneBottom - paneTop) * 0.62, paneHalf * (paneShape === "pointed" ? 1.45 : 1)),
      paneSpring = paneTop + paneRise;
    if (py < paneSpring) {
      if (paneShape === "pointed") {
        const offset = Math.max(0, (paneRise * paneRise - paneHalf * paneHalf) / (2 * paneHalf)),
          radius = paneHalf + offset;
        d = Math.min(d, radius - Math.hypot(Math.abs(px) + offset, py - paneSpring));
      } else
        d = Math.min(
          d,
          (1 - Math.hypot(px / paneHalf, (py - paneSpring) / paneRise)) * Math.min(paneHalf, paneRise),
        );
    }
    return d;
  }

  let panelMask = 0,
    panelEdge = 0,
    slat = 0,
    glassMask = 0,
    glazingTrim = 0,
    glazingSeal = 0,
    paneContact = 0,
    paneMicro = 0,
    paneKey = 0,
    stainLead = 0,
    stainLight = 0,
    railGrain = 0,
    hardwareMask = 0,
    hardwareContact = 0,
    handleRound = 0,
    handleGlint = 0,
    hinges = 0,
    plate = 0,
    mullions = 0,
    screwMask = 0,
    screwSlot = 0,
    darkHardware = 0;

  const woodV = (y + B) / (2 * B),
    freq = Math.min(
      realistic ? 32 : 46,
      Math.max(4, ((leafHalf * W) / Math.max(1, g.cols)) * (realistic ? 0.31 : 0.58)),
    ),
    knotX = 0.2 + hash2(2, 0, g.seed) * 0.6,
    knotY = 0.18 + hash2(3, 0, g.seed) * 0.64,
    knotDX = (leafX - knotX) * 5,
    knotDY = (woodV - knotY) * 16,
    knotR = Math.hypot(knotDX, knotDY),
    knotWarp = realistic ? Math.exp(-knotR * knotR * 0.7) * Math.sin(Math.atan2(knotDY, knotDX) * 2) * 1.3 : 0,
    woodPhase =
      leafX * freq + Math.sin(y * (realistic ? 7 : 17) + g.seed * 0.01) * (realistic ? 0.19 : 0.65) + knotWarp,
    woodLine = Math.sin(woodPhase * Math.PI * 2) * 0.5 + 0.5,
    lateWood = woodLine ** 8,
    fiberFreq = Math.min(240, Math.max(8, ((leafHalf * W) / Math.max(1, g.cols)) * 0.4)),
    fiber =
      (Math.sin(((woodPhase / freq) * fiberFreq + Math.sin(woodV * 39 + g.seed) * 0.12) * Math.PI * 2) * 0.5 +
        0.5) **
      14,
    grainTone = realistic
      ? ((lateWood - 0.25) * -10 + (f - 0.5) * 7 + (q - 0.5) * 2 - fiber * 4 - Math.exp(-knotR * knotR * 25) * 22) *
        grain
      : (woodLine - 0.5) * grain * 8 + (f - 0.5) * grain * 8,
    horizontalGrain =
      (Math.sin((woodV * freq * 0.7 + Math.sin(lx * 11) * 0.16) * Math.PI * 2) * 0.5 - 0.25) * grain * 4 +
      (q - 0.5) * grain * 4;
  let leafRGB = mixcol(base, alt, 0.18 + (m - 0.5) * 0.35).map(
    (value) => value + (material === "wood" ? grainTone : material === "metal" ? (f - 0.5) * 10 : (q - 0.5) * 7),
  );
  const panelY = (y - panelTop) / Math.max(0.01, localHeight);
  if (nx && ny && localHeight > rail * 2 && !fullGlass) {
    const py = clamp(panelY, 0, 0.9999) * ny;
    const cellW = (2 * leafHalf) / nx,
      cellH = localHeight / ny,
      px = (((leafX * nx) % 1) - 0.5) * cellW,
      cy = ((py % 1) - 0.5) * cellH;
    const hx = Math.max(0.008, cellW * 0.5 - rail),
      hy = Math.max(0.008, cellH * 0.5 - rail),
      pd = rect(px, cy, hx, hy),
      edgeX = hx - Math.abs(px),
      edgeY = hy - Math.abs(cy),
      facing = edgeX < edgeY ? Math.sign(px) : Math.sign(cy);
    panelMask = cover(pd) * cover(panelY) * cover(1 - panelY);
    if (realistic) {
      const profile = Math.max(0.005, Math.min(0.024, Math.min(hx, hy) * 0.48)),
        bead = line(pd - profile * 0.12, Math.max(aa * 0.45, 0.0011)),
        groove = line(pd - profile * 0.34, Math.max(aa * 0.28, 0.0008)),
        innerBead = line(pd - profile * 0.88, Math.max(aa * 0.3, 0.001)),
        slope = 1 - smoothstep(profile * 0.26, profile * 0.88, pd),
        rawMask = panelMask;
      const verticalStile = Math.abs(lx) > leafHalf - rail * 1.1 || (nx > 1 && Math.abs(lx) < rail * 1.1);
      railGrain = verticalStile ? 0 : 1 - rawMask;
      if (material === "wood") leafRGB = leafRGB.map((value) => value + (horizontalGrain - grainTone) * railGrain);
      leafRGB = leafRGB.map(
        (value) =>
          value -
          rawMask * (5 + relief * 9 + inset * 4) +
          rawMask *
            (bead * (5 + bevel * 9) - groove * 13 + innerBead * facing * 7 + slope * facing * (5 + bevel * 10)),
      );
      panelMask *= smoothstep(profile * 0.12, profile * 0.86, pd);
      panelEdge = bead * rawMask * 0.24;
    } else {
      panelEdge = line(pd - 0.006, Math.max(aa, 0.005 + bevel * 0.006)) * panelMask;
      const cavity = 1 - smoothstep(0.006, 0.033, pd),
        innerBevel = line(pd - 0.018, 0.008) * bevel;
      leafRGB = leafRGB.map(
        (value) =>
          value -
          panelMask * (6 + relief * 24 + inset * 8) +
          panelEdge * facing * (10 + bevel * 26) +
          innerBevel * facing * 10 -
          cavity * panelMask * inset * 12,
      );
    }
  }
  // A continuous backing is recessed behind the lattice, with a solid lower rail.
  let paper = 0;
  if (c.screen) {
    const slats = g.surfacePattern === "koshi",
      w = Math.max(0.01, leafHalf - rail),
      top = -B + frame + rail;
    const bottom = B - frame - rail - B * (slats ? 0.18 : 0.3),
      height = Math.max(0.02, bottom - top);
    const dx = w - Math.abs(lx),
      dy = Math.min(y - top, bottom - y),
      opening = cover(Math.min(dx, dy));
    const vx = frac(((lx + w) / (2 * w)) * (slats ? 12 : 4)),
      vy = frac(((y - top) / height) * (slats ? 3 : 8));
    const vertical = (Math.min(vx, 1 - vx) * 2 * w) / (slats ? 12 : 4) - muntin * (slats ? 1.32 : 0.72);
    const horizontal = (Math.min(vy, 1 - vy) * height) / (slats ? 3 : 8) - muntin * (slats ? 2 : 0.72);
    const gap = Math.min(vertical, horizontal, dx, dy);
    paper = opening * cover(gap);
    const shade = 1 - smoothstep(0, 0.013, gap);
    const backing = glassCol.map((value) => value + (q - 0.5) * 11 + (m - 0.5) * 7 - shade * 37);
    leafRGB = mixcol(leafRGB, backing, paper);
    const apron = rect(lx, y - (bottom + B - frame) * 0.5, w, (B - frame - bottom) * 0.5 - rail * 0.42);
    panelMask = paper * 0.82 + cover(apron) * 0.42;
    panelEdge = line(apron, 0.002) * 0.46;
    leafRGB = leafRGB.map(
      (value) =>
        value + panelEdge * 25 - cover(apron) * 11 + opening * (1 - paper) * (line(gap + 0.001, 0.001) * 16 - 9),
    );
    paneContact = paper * shade * 0.78;
  }
  let strapHeight = 0,
    strapTone = 0,
    strapShadow = 0;
  if (c.canStrap) {
    const groove = line(Math.min(frac(leafX * 6), 1 - frac(leafX * 6)) * ((2 * leafHalf) / 6), 0.0027);
    leafRGB = leafRGB.map((value) => value - groove * 32 + (hash2(Math.floor(leafX * 6), 0, g.seed) - 0.5) * 15);
    panelMask = groove * 0.4;
    panelEdge = groove * 0.1;
    // Taper from the hinge knuckle toward a forged finial. Mirror with the leaf.
    if (c.straps) {
      const {row, scale, end} = c.strapRows[y < (c.hingeTop + c.hingeBottom) * 0.5 ? 0 : 1];
      const dy = y - row, w = 0.012 * scale;
      if (end > 0 && Math.abs(dy) < w * 6.5) {
        const along = leafHalf + lx * hingeSide;
        const t = clamp(along / end, 0, 1),
          xTip = along - end,
          ay = Math.abs(dy);
        const half = w * (1.21 - 0.81 * t + 0.24 * (1 - smoothstep(0, 0.16, t)));
        let edge = Math.min(half - ay, along - 0.003, end - along);
        // A lancet tip and stepped ferrules.
        const tip = Math.min((xTip + w) * 0.82, 1.12 * w - xTip * 0.56) - ay;
        edge = Math.max(edge, tip, Math.min(0.78 * w - ay, 0.34 * w - Math.abs(xTip + 1.15 * w)));
        if (c.straps !== "spear") {
          const scroll = c.straps === "scroll";
          const center = end - w * (scroll ? 4.3 : 1.45),
            radius = w * (scroll ? 1.68 : 0.93);
          const dx = along - center,
            py = ay - radius - w * 0.32;
          const bend = Math.hypot(dx, py) - radius;
          const curl = Math.min(w * 0.29 - Math.abs(bend), Math.max(dx, py + 0.12 * w));
          const bud = w * 0.52 - Math.hypot(dx + radius, py);
          edge = Math.max(edge, curl, bud);
          if (scroll) {
            const root = along - end * 0.22;
            const branch = Math.min(
              0.34 * w -
                Math.abs(ay - half + 0.52 * w - 2.82 * w * Math.sin(Math.PI * clamp(root / (end * 0.45), 0, 1))),
              root,
              end * 0.45 - root,
            );
            edge = Math.max(edge, branch);
          }
        }
        const strap = cover(edge),
          bead = 1 - smoothstep(0, 0.0023, edge);
        const pitch = end * 0.22,
          bolt = clamp(Math.round((along - end * 0.095) / pitch), 0, 3);
        const dx = along - end * (0.095 + 0.22 * bolt),
          r = Math.hypot(dx, dy) / (0.005 * scale);
        const boss = 1 - smoothstep(0.8, 1.3, r),
          dome = Math.sqrt(Math.max(0, 1 - r * r));
        const rim = line((r - 1.16) * 0.005 * scale, 0.00065 * scale);
        hardwareMask = Math.max(hardwareMask, strap);
        strapHeight = strap * (0.0065 - 0.002 * bead + 0.002 * boss + 0.004 * dome - 0.0009 * rim);
        strapTone =
          strap *
          (bead * (dy < 0 ? 38 : -22) +
            dome * 54 -
            rim * 36 +
            boss * clamp(-(dx + dy) / (0.005 * scale), -1, 1) * 31 +
            (f - 0.5) * 16);
        strapShadow = (1 - strap) * smoothstep(-0.008, 0.001, edge) * (dy > 0 ? 0.48 : 0.23);
      }
    }
  }
  if (P === "louver") {
    const area = cover(
      rect(
        lx,
        y - (panelTop + panelBottom) * 0.5,
        leafHalf - rail * 1.5,
        Math.max(0.01, (panelBottom - panelTop) * 0.5 - rail),
      ),
    );
    slat = frac((y + B) * 32);
    leafRGB = leafRGB.map((value) => value + area * ((slat - 0.5) * 30 - (1 - smoothstep(0.06, 0.23, slat)) * 28));
    panelMask = area * (1 - slat) * 0.45;
  }
  if (P === "garage" || P === "shutter") {
    const count = P === "shutter" ? 30 : 5,
      t = frac(((y + B) / (2 * B)) * count),
      seam = line(Math.min(t, 1 - t) * ((2 * B) / count), P === "shutter" ? 0.0017 : 0.003);
    leafRGB = leafRGB.map(
      (value) => value - seam * (P === "shutter" ? 23 : 32) + (t - 0.5) * (P === "shutter" ? 17 : 7),
    );
    panelMask = seam * 0.35;
    if (P === "garage" && g.garageProfile === "ribbed") {
      const rib = frac(t * 4),
        groove = line((rib - 0.5) * B * 0.1, 0.0017);
      panelMask += groove * 0.23;
      leafRGB = leafRGB.map((value) => value - groove * 18 + line((rib - 0.5) * B * 0.1 - 0.003, 0.0014) * 10);
    } else if (P === "garage" && g.garageProfile === "raised") {
      const dx = (0.5 - Math.abs(frac(leafX * 4) - 0.5)) * leafHalf * 0.5 - 0.011;
      const dy = (0.5 - Math.abs(t - 0.5)) * B * 0.4 - 0.011,
        edge = Math.min(dx, dy);
      const bevel = smoothstep(0, 0.011, edge),
        lip = line(edge, 0.0015);
      panelMask += lip * 0.19 - bevel * 0.42;
      leafRGB = leafRGB.map(
        (value) =>
          value +
          bevel * 7 -
          lip * 21 +
          (dx < dy ? Math.sign(0.5 - frac(leafX * 4)) : Math.sign(0.5 - t)) * line(edge - 0.006, 0.004) * 14,
      );
    } else if (P === "garage" && g.garageProfile !== "flat") {
      const rib = Math.max(line(lx, aa), line(Math.abs(lx) - leafHalf * 0.55, aa));
      leafRGB = leafRGB.map((value) => value - rib * 10);
    }
  }
  if (hasGlass) {
    const gd = paneDistance(lx, y),
      rim = narrow ? 0.009 : 0.012,
      border = cover(gd + rim) - cover(gd);
    glassMask = cover(gd);
    hardwareMask *= 1 - glassMask;
    panelMask *= 1 - glassMask;
    panelEdge *= 1 - glassMask;
    glazingTrim = border * smoothstep(-rim, -rim * 0.5, gd);
    glazingSeal = glass === "boarded" ? 0 : glassMask * (1 - smoothstep(0.001, narrow ? 0.004 : 0.007, gd));
    paneContact = glassMask * (1 - smoothstep(0.002, 0.025, gd)) * (glass === "boarded" ? 0.26 : 0.65);
    paneMicro = glazingRelief(
      glass,
      leafX,
      (y - actualPaneTop) / Math.max(0.01, actualPaneBottom - actualPaneTop),
      f,
      q,
    );
    const paneWidth = c.french
        ? 2
        : P === "garage"
          ? 4
          : visionSlit
            ? narrow
              ? 1
              : 2
            : P === "glazed" && !fullGlass
              ? 3
              : 1,
      paneHeight = c.french ? 5 : paneWidth === 3 ? 2 : 1,
      gw = paneHalf,
      gh = (paneBottom - paneTop) * 0.5,
      gy = paneCenter;
    if (glass !== "boarded" && (paneWidth > 1 || paneHeight > 1)) {
      const vx = ((lx + gw) / (2 * gw)) * paneWidth,
        vy = ((y - actualPaneTop) / (actualPaneBottom - actualPaneTop)) * paneHeight;
      mullions =
        Math.max(
          paneWidth > 1 ? line((Math.min(frac(vx), 1 - frac(vx)) * 2 * gw) / paneWidth, muntin) : 0,
          paneHeight > 1
            ? line((Math.min(frac(vy), 1 - frac(vy)) * (actualPaneBottom - actualPaneTop)) / paneHeight, muntin)
            : 0,
        ) * glassMask;
    }
    const reflection = clamp(
      0.35 + (((y - gy) / Math.max(0.01, gh)) * 0.2 + 0.085 * Math.sin((lx * 2 + y) * 7)) * c.p[21],
      0,
      1,
    );
    let glassRGB =
      glass === "warm"
        ? mixcol([199, 146, 75], [93, 67, 36], reflection)
        : mixcol(
            glassCol.map((value) => value + 20),
            glassCol.map((value) => value * 0.4),
            reflection,
          );
    if (c.stain && glassMask > 0) {
      const s = c.stain,
        hw = paneShape === "circle" || paneShape === "diamond" ? paneRadius : gw,
        hh = (actualPaneBottom - actualPaneTop) * 0.5,
        U = 0.5 + lx / (2 * hw),
        V = 0.5 + (y - gy) / (2 * hh);
      // Fit medallions between flat dividing bars. Landscapes span the entire leaf.
      const split = s.rose && paneShape === "flat",
        cols = split ? paneWidth : 1,
        rows = split ? paneHeight : 1,
        width = hw / cols,
        height = hh / rows,
        pixels = (2 * Math.min(width, height) * W) / Math.max(g.cols, g.rows),
        piece = glassPanelPixel(s, frac(U * cols), frac(V * rows), pixels, width, height, gd, U, V);
      const lightIndex = Math.floor(U * paneWidth) + paneWidth * Math.floor(V * paneHeight);
      paneKey = piece.paneKey + (lightIndex + (double && x > 0 ? 32 : 0)) * 0x1000000;
      stainLead = piece.lead;
      stainLight = piece.light;
      const neutral = luma(...piece.color),
        cloud = (m - 0.5) * 0.68 + (f - 0.5) * 0.32,
        tint = 1 + piece.variation * 0.15 + s.mottle * cloud * 0.95 + stainLight * 0.21;
      glassRGB = piece.color.map((value, k) =>
        mix(
          mix(neutral, value, s.strength) * tint * (1 + (1 - k) * (s.warmth - 0.5) * stainLight * 0.65),
          s.leadColor[k] * 0.55,
          stainLead,
        ),
      );
      paneMicro *= 1 - stainLead;
    }
    if (realistic && glass !== "boarded") {
      const reflection =
        glazingReflection(leafX, woodV, m, glass === "frosted" ? 0.18 : 0.02) *
        (glass === "warm" ? 0.34 : 0.83) *
        c.p[21];
      glassRGB = glassRGB.map((value) => value + reflection - glazingSeal * 38);
    }
    if (glass === "frosted")
      glassRGB = mixcol(glassRGB, [165, 168, 166], 0.55).map((value) => value + (q - 0.5) * 15 + (f - 0.5) * 6);
    if (glass === "wired") {
      const wire = Math.max(line(Math.sin((lx + y) * 90), 0.08), line(Math.sin((lx - y) * 90), 0.08));
      glassRGB = glassRGB.map((value) => value - wire * 27);
    }
    if (glass === "boarded") {
      const board = ((y - actualPaneTop) / Math.max(0.01, actualPaneBottom - actualPaneTop)) * 4,
        seam = line(Math.min(frac(board), 1 - frac(board)), 0.05);
      glassRGB = mixcol(base, alt, 0.38).map(
        (value) => value + grainTone + (hash2(0, Math.floor(board), g.seed) - 0.5) * 16 - seam * 35,
      );
    }
    let retainer = frameCol;
    if (narrow) {
      const lip = line(gd + rim * 0.78, 0.0011),
        gasket = 1 - smoothstep(0.0014, 0.003, -gd);
      const screwDistance = Math.hypot(Math.abs(lx) - (paneHalf + rim * 0.55), Math.abs(y - gy) - gh * 0.59);
      const screw = cover(0.0014 - screwDistance);
      retainer = mixcol(base, frameCol, 0.22).map((value) => value + lip * 18 + screw * 25);
      retainer = mixcol(retainer, [31, 29, 29], gasket * 0.92);
    }
    leafRGB = mixcol(leafRGB, retainer, border);
    leafRGB = mixcol(leafRGB, glassRGB, glassMask);
    leafRGB = mixcol(leafRGB, frameCol, mullions);
  }

  let handleDepth = 0,
    lockDepth = 0,
    hingeDepth = 0;
  // Resolve machined edges at native texel scale. Fade narrow cuts on small previews.
  const fineAA = Math.max(0.00018, (0.5 * Math.max(g.cols, g.rows)) / W);
  let groove = 0,
    lip = 0,
    cavity = 0,
    gripCoverage = 0,
    mountCoverage = 0,
    lockCoverage = 0;
  function score(distance, width, weight = 1) {
    if (!realistic || Math.abs(distance) > width + fineAA) return;
    const coverage = 1 - smoothstep(width - fineAA, width + fineAA, Math.abs(distance));
    groove = Math.max(groove, coverage * weight * Math.min(1, width / fineAA));
  }
  function fastener(dx, dy, r) {
    if (!realistic || Math.abs(dx) > r + fineAA || Math.abs(dy) > r + fineAA) return;
    const d = Math.hypot(dx, dy),
      head = 1 - smoothstep(r - fineAA, r + fineAA, d);
    const a = Math.abs(dx + 0.38 * dy) * 0.935,
      b = Math.abs(dy - 0.38 * dx) * 0.935;
    const slot = Math.max(Math.min(a, b) - r * 0.115, Math.max(a, b) - r * 0.63);
    screwMask = Math.max(screwMask, head);
    screwSlot = Math.max(
      screwSlot,
      head * (1 - smoothstep(-fineAA, fineAA, slot)) * Math.min(1, (r * 0.22) / fineAA),
    );
    score(d - r * 0.86, r * 0.13);
    lip = Math.max(lip, head * smoothstep(0.4 * r, 0.78 * r, d) * clamp(0.5 - dy / r, 0, 1));
  }
  // Avoid evaluating grips, keyholes and their shadows outside the fitting.
  if (hardwareType !== "none" && ((hardwareType === "pull" && c.rolling) || Math.abs(y - handleVertical) < 0.16)) {
    // Local dimensions are thousandths of a door tile. Positive x points toward the hinges.
    const unit = Math.max(0.000001, k * 0.001),
      hx = ((handleX - lx) * hingeSide) / unit,
      hy = (y - handleVertical) / unit;
    if ((hardwareType === "ring" || hardwareType === "thumb") && Math.abs(hx) < 55 && Math.abs(hy) < 93) {
      // Forged fittings share a pair of domed rivets and a chamfered, scalloped plate.
      const ring = hardwareType === "ring",
        ax = Math.abs(hx),
        py = hy + (ring ? 21 : 0);
      const bossY = ring ? py : Math.abs(py) - 42;
      const r = Math.hypot(hx, bossY),
        rim = ring ? 18 : 13;
      const plateD = Math.max(
        rim - r,
        ring ? 23 - ax - Math.abs(py) : Math.min(8 - ax, 53 - Math.abs(py)),
        (ring ? 24 : 19) - ax * 1.5 - Math.abs(bossY),
      );
      const plateMask = cover(plateD * unit),
        pinR = ring ? Math.hypot(hx, Math.abs(py) - 13) : Math.hypot(ax - 8, bossY);
      const pin = Math.sqrt(Math.max(0, 1 - (pinR / 2.65) ** 2));
      const plateH = plateMask * (0.015 + 0.011 * smoothstep(0, 2, plateD) + pin * 0.013);
      let gripD, crown, collar, shadowD, highlight;
      if (ring) {
        // The open loop hangs from a rolled eye. Thicken the lower arc.
        const cy = hy - 4,
          rad = Math.hypot(hx, cy),
          width = 4.1 + 1.65 * smoothstep(-12, 22, cy);
        const tube = rad - 25;
        gripD = width - Math.abs(tube);
        crown = Math.sqrt(Math.max(0, 1 - (tube / width) ** 2));
        collar = roundedPlate(hx, py, 6.5, 9, 2.8);
        shadowD = width - Math.abs(Math.hypot(hx + 3, cy - 5) - 25);
        highlight = (-tube * (cy - hx)) / 120;
        if (collar > 0) score((ax - 4.2) * unit, 0.68 * unit);
        if (cy > 0 && gripD > 0) score((Math.abs(ax - 12) - 1.65) * unit, 0.62 * unit);
        score((r - 14.5) * unit, 0.6 * unit, 1 - cover(gripD * unit));
      } else {
        // Suffolk latch with a bowed grip, a pivot and a flared thumb piece.
        const t = clamp((hy + 42) / 84, 0, 1),
          bend = 4 * Math.sin(Math.PI * t);
        const radius = 5.1 + 1.4 * Math.cos(Math.PI * t) ** 8,
          side = hx - bend;
        gripD = radius - Math.hypot(side, Math.max(0, Math.abs(hy) - 42));
        crown = Math.sqrt(Math.max(0, 1 - (side / radius) ** 2)) * (0.55 + 0.45 * Math.sin(Math.PI * t));
        shadowD = radius - Math.hypot(side + 4, Math.max(0, Math.abs(hy - 6) - 42));
        const tongue = roundedPlate(hx, hy + 54, 4.5, 12, 2);
        collar = Math.max(tongue, 9 - Math.hypot(hx, (hy + 65) * 1.25));
        highlight = (side / radius) * 0.65;
        if (gripD > 0) score((Math.abs(Math.abs(hy) - 33) - 2) * unit, 0.72 * unit);
        if (collar > 0) score((hy + 58) * unit, 0.65 * unit);
      }
      const grip = cover(gripD * unit),
        eye = cover(collar * unit);
      gripCoverage = grip * (1 - eye);
      mountCoverage = Math.max(plateMask, eye);
      hardwareMask = Math.max(hardwareMask, grip, mountCoverage);
      handleDepth = Math.max(
        plateH,
        grip * (0.052 + 0.067 * crown),
        eye * (0.12 + 0.022 * smoothstep(0, 3, collar)),
      );
      handleRound = grip * crown * (1 - eye);
      handleGlint = pin * 1.65 + grip * highlight * (1 - eye) + eye * (1 - smoothstep(0, 2, collar)) * 0.86;
      darkHardware = 0.24 * plateMask * (1 - grip) * (1 - eye);
      hardwareContact = 0.89 * (1 - smoothstep(0, 9, -Math.max(shadowD, plateD, collar)));
      score((plateD - 1.7) * unit, 0.58 * unit, (1 - grip) * (1 - eye));
      score((pinR - 2.8) * unit, 0.52 * unit, (1 - grip) * (1 - eye));
    } else if (hardwareType === "squareLever" || hardwareType === "scrollLever") {
      const ornate = hardwareType === "scrollLever",
        r = Math.hypot(hx, hy);
      const plateD = ornate
        ? Math.max(roundedPlate(hx, hy - 12, 10, 43, 9), 13 - r, 11 - Math.hypot(hx, hy - 32))
        : roundedPlate(hx, hy, 14, 14, 1.8);
      const rose = cover(plateD * unit),
        hub = cover((8 - r) * unit);
      const length = ornate ? 49 : 47,
        t = clamp(hx / length, 0, 1);
      const bend = ornate ? 6 * Math.sin(5.5 * t) * t + 3 * t : 0;
      const width = ornate ? 3.6 + 2.4 * Math.sin(Math.PI * t) ** 2 : 5;
      const gripD = roundedPlate(hx - length * 0.5, hy - bend, length * 0.5 + 3, width, ornate ? 3 : 1.2);
      const grip = cover(gripD * unit),
        crown = ornate ? Math.sqrt(Math.max(0, 1 - ((hy - bend) / width) ** 2)) : smoothstep(0, 1.4, gripD);
      hardwareMask = Math.max(hardwareMask, rose, hub, grip);
      gripCoverage = Math.max(hub, grip);
      mountCoverage = rose;
      handleDepth = Math.max(
        rose * (0.017 + 0.01 * smoothstep(0, 2, plateD)),
        hub * 0.091,
        grip * (0.1 + 0.062 * crown),
      );
      darkHardware = rose * (1 - hub) * (1 - grip) * (ornate ? 0.31 : 0.17);
      handleRound = grip * crown * 0.74;
      handleGlint = grip * (hy < bend ? 1 : -0.55) * (1 - crown) * 0.85;
      const shadowD = roundedPlate(hx - length * 0.5 + 2, hy - bend - 5, length * 0.5 + 3, width, ornate ? 3 : 1.2);
      hardwareContact = 0.84 * (1 - smoothstep(0, 10, -Math.max(plateD, shadowD)));
      if (realistic && rose) {
        score((plateD - 1.7) * unit, 0.48 * unit, 1 - grip);
        score((r - 8) * unit, 0.72 * unit, 1 - grip);
        if (ornate) fastener(hx * unit, (Math.abs(hy - 12) - 37) * unit, 2.35 * unit);
        else fastener((Math.abs(hx) - 9) * unit, (Math.abs(hy) - 9) * unit, 1.95 * unit);
      }
      if (grip) {
        score((hx - 10) * unit, 0.75 * unit, grip);
        if (ornate) score((Math.abs(hx - 42) - 2) * unit, 0.55 * unit, grip);
        else score((gripD - 1.45) * unit, 0.35 * unit, grip * 0.6);
      }
    } else if (hardwareType === "flutedKnob") {
      const r = Math.hypot(hx, hy),
        rose = cover((18 - r) * unit),
        knob = cover((13.5 - r) * unit);
      const crown = Math.sqrt(Math.max(0, 1 - (r / 13.5) ** 2));
      const flute =
        realistic && knob
          ? smoothstep(4, 10, r) * (0.5 + 0.5 * Math.cos(14 * Math.atan2(hy, hx))) * smoothstep(1, 4, unit / fineAA)
          : 0;
      hardwareMask = Math.max(hardwareMask, rose, knob);
      gripCoverage = knob;
      mountCoverage = rose;
      handleDepth = Math.max(rose * 0.027, knob * (0.066 + 0.108 * crown - 0.012 * flute));
      handleRound = knob * crown;
      handleGlint = knob * (Math.exp(-((hx + 4) ** 2 + (hy + 5) ** 2) / 30) - flute * 0.72);
      darkHardware = rose * (1 - knob) * 0.36;
      score((r - 16) * unit, 0.65 * unit);
      score((r - 5) * unit, 0.49 * unit);
      hardwareContact = 0.8 * (1 - smoothstep(13, 27, Math.hypot(hx + 3, hy - 4)));
    } else if (hardwareType === "knurledPull") {
      const end = Math.abs(hy),
        r = Math.hypot(hx, end - 70),
        mount = cover((12 - r) * unit);
      const grip = cover(roundedPlate(hx, hy, 6.6, 83, 2) * unit),
        crown = Math.sqrt(Math.max(0, 1 - (hx / 6.6) ** 2));
      hardwareMask = Math.max(hardwareMask, mount, grip);
      gripCoverage = grip;
      mountCoverage = mount;
      const gripZone = grip * (1 - smoothstep(52, 54, end));
      const knurl =
        realistic && gripZone
          ? gripZone * smoothstep(1, 3.5, unit / fineAA) * (0.5 + 0.5 * Math.cos(hy * 1.7) * Math.cos(hx * 1.9))
          : 0;
      handleDepth = Math.max(mount * 0.04, grip * (0.092 + 0.068 * crown) - knurl * 0.003);
      darkHardware = Math.max(mount * (1 - grip) * 0.36, gripZone * 0.25 + knurl * 0.29);
      handleRound = grip * crown;
      handleGlint = grip * Math.exp(-((hx - 2) ** 2) / 3) * 0.63;
      if (mount) fastener((Math.abs(hx) - 9) * unit, (end - 70) * unit, 1.85 * unit);
      score((end - 55) * unit, 0.8 * unit, grip);
      score((end - 79) * unit, 0.72 * unit, grip);
      hardwareContact = 0.75 * (1 - smoothstep(6, 18, Math.hypot(hx + 4, Math.max(0, Math.abs(hy - 5) - 83))));
    } else if (hardwareType === "cupPull") {
      const rim = roundedPlate(hx, hy, 12, 38, 4),
        well = roundedPlate(hx, hy, 8, 27, 6);
      const face = cover(rim * unit),
        inside = cover(well * unit);
      hardwareMask = Math.max(hardwareMask, face);
      gripCoverage = inside;
      mountCoverage = face;
      cavity = inside * smoothstep(0, 5, well);
      handleDepth = face * 0.011;
      darkHardware = inside * (0.46 + 0.42 * smoothstep(-7, 6, hx));
      handleGlint = inside * (1 - cavity) * (hx < 0 ? 0.85 : -0.55);
      score((rim - 1.6) * unit, 0.44 * unit);
      fastener(hx * unit, (Math.abs(hy) - 32) * unit, 2.55 * unit);
      hardwareContact = 0.55 * (1 - smoothstep(0, 4, -rim));
    } else if (hardwareType === "knob") {
      const nx = (lx - handleX) / (0.012 * k),
        ny = (y - handleVertical) / (0.012 * k),
        radius = Math.hypot(nx, ny);
      const knob = cover((1 - radius) * 0.012 * k);
      hardwareContact = (1 - smoothstep(1, 1.8, Math.hypot(nx - 0.37, ny - 0.43))) * 0.84;
      const backplate = cover((1.32 - radius) * 0.012 * k);
      darkHardware = line(radius - 1.18, 0.054) * backplate * 0.48;
      hardwareMask = Math.max(hardwareMask, knob, backplate);
      gripCoverage = knob;
      mountCoverage = backplate;
      handleRound = knob * Math.sqrt(Math.max(0, 1 - radius * radius));
      handleGlint = knob * Math.exp(-((nx + 0.34) ** 2 * 16 + (ny + 0.26) ** 2 * 10));
      if (realistic && backplate) score((radius - 1.03) * 0.012 * k, 0.00062 * k);
      handleDepth = Math.max(backplate * 0.023, knob * 0.059 + handleRound * 0.109);
    } else if (hardwareType === "lever") {
      const dx = hingeSide * (lx - handleX),
        dy = y - handleVertical,
        reach = 0.041 * k,
        gripRadius = 0.0055 * k,
        hubRadius = 0.0085 * k;
      const rose = Math.hypot(dx, dy);
      const backplate = cover(0.012 * k - rose);
      darkHardware = line(rose - 0.01 * k, 0.00085 * k) * backplate * 0.54;
      const progress = clamp(-dx / reach, 0, 1),
        bend = 0.004 * k * progress ** 2;
      const armDistance = Math.hypot(dx + progress * reach, dy - bend),
        hubDistance = Math.hypot(dx, dy);
      const arm = cover(gripRadius - armDistance),
        hub = cover(hubRadius - hubDistance);
      const armCrown = arm * Math.sqrt(Math.max(0, 1 - (armDistance / gripRadius) ** 2));
      const hubCrown = hub * (1 - smoothstep(hubRadius * 0.55, hubRadius, hubDistance));
      hardwareMask = Math.max(hardwareMask, backplate, arm, hub);
      gripCoverage = Math.max(arm, hub);
      mountCoverage = backplate;
      darkHardware *= 1 - arm;
      handleRound = Math.max(armCrown, hubCrown);
      handleGlint = Math.max(
        arm * Math.exp(-13 * ((dy - bend + gripRadius * 0.35) / gripRadius) ** 2),
        hubCrown * 0.46,
      );
      if (realistic && backplate) {
        if (arm) score(dx + 0.009 * k, 0.00064 * k, arm);
        else score(rose - hubRadius, 0.00063 * k);
      }
      handleDepth = Math.max(backplate * 0.025, hub * 0.069 + hubCrown * 0.051, arm * 0.083 + armCrown * 0.105);
      const shadowDistance = Math.hypot(dx + clamp(-dx, 0, reach), dy - bend - 0.005 * k);
      hardwareContact = Math.max(
        0.74 * (1 - smoothstep(gripRadius, gripRadius + 0.012 * k, shadowDistance)),
        0.85 * (1 - smoothstep(hubRadius, hubRadius + 0.01 * k, hubDistance)),
      );
    } else if (hardwareType === "pull") {
      const cx = P === "garage" || P === "shutter" ? 0 : handleX,
        cy = P === "garage" || P === "shutter" ? B * 0.56 : handleVertical,
        nx = (lx - cx) / (0.006 * k);
      const mountRadius = Math.hypot(lx - cx, Math.abs(y - cy) - 0.047 * k);
      const grip = cover(0.006 * k - Math.hypot(lx - cx, Math.max(0, Math.abs(y - cy) - 0.047 * k))),
        mount = cover(0.011 * k - mountRadius);
      darkHardware = mount * (1 - grip) * (0.24 + 0.33 * line(mountRadius - 0.009 * k, 0.0008 * k));
      hardwareMask = Math.max(hardwareMask, grip, mount);
      gripCoverage = grip;
      mountCoverage = mount;
      hardwareContact =
        (1 - smoothstep(0.004, 0.016, Math.abs(lx - cx - 0.004))) *
        (1 - smoothstep(0.043, 0.073, Math.abs(y - cy - 0.005))) *
        0.72;
      handleRound = grip * Math.sqrt(Math.max(0, 1 - nx * nx));
      handleGlint = grip * Math.exp(-((nx + 0.34) ** 2) * 12) + mount * 0.14;
      if (realistic && mount) {
        fastener(Math.abs(lx - cx) - 0.008 * k, Math.abs(y - cy) - 0.047 * k, 0.00175 * k);
        if (grip) score(Math.abs(y - cy) - 0.041 * k, 0.00072 * k, grip);
        else score(mountRadius - 0.01 * k, 0.00045 * k);
      }
      handleDepth = Math.max(mount * 0.058, grip * 0.073 + handleRound * 0.103);
    } else if (hardwareType === "pad") {
      // The push pad, mechanism case and latch end have different heights and finishes.
      const side = lx * hingeSide,
        barY = y - handleVertical,
        span = leafHalf * 0.87,
        barHalf = 0.017 * k;
      const padStart = -span * 0.74,
        padEnd = span * 0.53,
        padMid = (padStart + padEnd) * 0.5;
      const caseD = (x, y) => roundedPlate(x, y, span, barHalf, 0.004 * k);
      const latchD = (x, y) => roundedPlate(x - span * 0.79, y, span * 0.21, barHalf * 1.31, 0.004 * k);
      const padD = roundedPlate(side - padMid, barY, (padEnd - padStart) * 0.5, barHalf * 0.74, 0.0035 * k);
      const body = cover(caseD(side, barY)),
        latch = cover(latchD(side, barY)),
        pad = cover(padD);
      const padFace = pad * smoothstep(0, 0.003 * k, padD),
        cap = body * (1 - smoothstep(-fineAA, fineAA, side + span * 0.83));
      if (realistic && Math.max(body, latch) > 0) {
        const end = side < 0 ? -span + 0.011 * k : span - 0.01 * k;
        fastener(side - end, Math.abs(barY) - (side < 0 ? 0.0095 : 0.0135) * k, 0.0025 * k);
        score(padD + 0.0011 * k, 0.00078 * k);
        score(side + span * 0.83, 0.00085 * k);
        score(latchD(side, barY) - 0.0022 * k, 0.00048 * k, 0.68);
        if (side > span * 0.58) score(side - span * 0.68, 0.00072 * k);
        else if (!cap) score(Math.abs(barY) - 0.0157 * k, 0.00044 * k, 0.74);
        lip = Math.max(lip, latch * (1 - smoothstep(0.0004 * k, 0.002 * k, latchD(side, barY))) * 0.8);
      }
      const joint = body * line(side - span * 0.56, 0.0012) * line(barY, barHalf * 0.91);
      hardwareMask = Math.max(hardwareMask, body, latch, pad);
      gripCoverage = pad;
      mountCoverage = Math.max(body, latch);
      darkHardware = Math.max(cap * 0.9, latch * 0.89, joint * 0.86) * (1 - pad);
      handleDepth = Math.max(body * 0.039, latch * 0.068, pad * 0.067 + padFace * 0.05) - joint * 0.012;
      handleGlint = pad * (1 - padFace) * (barY < 0 ? 0.22 : -0.16);
      hardwareContact =
        smoothstep(-0.01, 0.002, Math.max(caseD(side, barY - 0.006 * k), latchD(side, barY - 0.006 * k))) * 0.65;
    } else if (hardwareType === "panic") {
      const mountX = fullGlass ? leafHalf - Math.min(glazedStile * 0.5, 0.032) : leafHalf * 0.65;
      const barY = y - handleVertical,
        shaft = (x, y) => 0.008 * k - Math.hypot(Math.max(0, Math.abs(x) - mountX), y);
      const mount = (x, y) => roundedPlate(Math.abs(x) - mountX, y, 0.016 * k, 0.019 * k, 0.003 * k);
      const grip = cover(shaft(lx, barY)),
        mountMask = cover(mount(lx, barY));
      hardwareMask = Math.max(hardwareMask, grip, mountMask);
      gripCoverage = grip;
      mountCoverage = mountMask;
      handleRound = grip * Math.sqrt(Math.max(0, 1 - (barY / (0.008 * k)) ** 2)) * 0.68;
      handleGlint = grip * Math.exp(-((barY / (0.008 * k) + 0.38) ** 2) * 13) * 0.61;
      if (realistic && mountMask) {
        fastener(Math.abs(lx) - mountX, Math.abs(barY) - 0.0135 * k, 0.00245 * k);
        score(mount(lx, barY) - 0.0018 * k, 0.00046 * k, 1 - grip);
        score(Math.abs(lx) - mountX + 0.009 * k, 0.00085 * k, grip);
      }
      handleDepth = Math.max(mountMask * 0.073, grip * 0.077 + handleRound * 0.115);
      hardwareContact =
        smoothstep(-0.016, 0.001, Math.max(shaft(lx - 0.004, barY - 0.007), mount(lx - 0.004, barY - 0.007))) *
        0.87;
    }
    // On a pair the selected hinge side identifies the active leaf. Mirror just the grip.
    if (c.keyhole && (!double || hingeSide === hinge)) {
      const dx = lx - handleX,
        dy = y - handleVertical - 0.032 * k,
        radius = Math.hypot(dx, dy);
      const lock = cover(0.0085 * k - radius),
        plug = cover(0.0045 * k - radius),
        keyway = realistic
          ? plug *
            smoothstep(
              -fineAA,
              fineAA,
              Math.max(
                0.00126 * k - Math.hypot(dx, dy + 0.0011 * k),
                rect(dx - 0.00024 * k, dy - 0.001 * k, 0.00061 * k, 0.00165 * k),
              ),
            )
          : cover(roundedPlate(dx, dy - 0.0004 * k, 0.00065 * k, 0.0017 * k, 0.0005 * k)) * plug;
      if (realistic && lock) {
        score(radius - 0.0047 * k, 0.00045 * k);
        score(radius - 0.0076 * k, 0.00043 * k, 0.72);
        groove = Math.max(groove, keyway);
      }
      hardwareMask = Math.max(hardwareMask, lock);
      lockCoverage = lock;
      lockDepth = lock * 0.027 + plug * 0.016 - keyway * 0.023;
      darkHardware = Math.max(darkHardware, keyway, line(radius - 0.005 * k, 0.0007 * k) * lock * 0.6);
      handleGlint += lock * line(radius - 0.007 * k, 0.0007 * k) * 0.25;
    }
  }
  if (Math.abs(lx + hingeSide * leafHalf) < 0.05)
    for (const hy of hingeRows) {
      const hx = -hingeSide * (leafHalf - 0.006),
        hinge = cover(rect(lx - hx, y - hy, 0.007 * hardwareScale, 0.023 * hardwareScale));
      hinges = Math.max(hinges, hinge);
      const barrelX = lx - hx + hingeSide * 0.004 * hardwareScale,
        barrelY = y - hy,
        barrelRadius = 0.0035 * hardwareScale;
      const barrel = cover(
        roundedPlate(barrelX, barrelY, barrelRadius, 0.023 * hardwareScale, 0.002 * hardwareScale),
      );
      const knuckle = barrel * Math.sqrt(Math.max(0, 1 - (barrelX / barrelRadius) ** 2)),
        seams = Math.max(
          line(barrelY - 0.008 * hardwareScale, 0.0008 * hardwareScale),
          line(barrelY + 0.008 * hardwareScale, 0.0008 * hardwareScale),
        );
      hingeDepth = Math.max(hingeDepth, hinge * 0.019 + barrel * 0.023 + knuckle * (0.04 - seams * 0.017));
      if (realistic && hinge) {
        fastener(
          lx - hx - hingeSide * 0.003 * hardwareScale,
          Math.abs(barrelY) - 0.014 * hardwareScale,
          0.00265 * hardwareScale,
        );
        fastener(lx - hx - hingeSide * 0.003 * hardwareScale, barrelY, 0.00265 * hardwareScale);
        if (barrel) score(Math.abs(barrelY) - 0.02 * hardwareScale, 0.00065 * hardwareScale);
      }
    }
  const kickMask =
    kickHeight > 0.002
      ? cover(rect(lx, y - (B - frame - kickHeight * 0.5 - 0.004), leafHalf - rail * 0.55, kickHeight * 0.5))
      : 0;
  plate = kickMask;
  let plateEdge = 0;
  if (realistic && plate > 0) {
    const jointY = B - frame - kickHeight * 0.5 - 0.004,
      plateHalf = leafHalf - rail * 0.55;
    plateEdge = plate * line(rect(lx, y - jointY, plateHalf, kickHeight * 0.5) - 0.002, 0.002);
    if (kickHeight > 0.022)
      for (const px of [-plateHalf + 0.01, plateHalf - 0.01])
        for (const py of [-kickHeight * 0.26, kickHeight * 0.26]) {
          fastener(lx - px, y - jointY - py, 0.0028);
        }
  }
  const leafShadow = line(d - frame * 0.97, slim ? 0.0023 : 0.004) * 0.9,
    edgeShade = line(d - frame - 0.008, 0.009) * bevel * (slim ? 0.42 : 1);
  leafRGB = leafRGB.map((value) => value - leafShadow * 32 + edgeShade * 11);
  const stop = slim ? line(d - frame * 0.88, Math.max(0.0011, frame * 0.075)) : 0;
  const frameRGB =
    frameMask &&
    frameCol.map(
      (value) =>
        value +
        (slim
          ? line(d - frame * 0.14, 0.0017) * 15 - stop * 25
          : (line(d - frame * 0.18, 0.003) - line(d - frame * 0.78, 0.004)) * bevel * 23) +
        (f - 0.5) * 6,
    );
  const casingT = clamp(-d / casing, 0, 1);
  const returnLip = 1 - smoothstep(0.035, 0.15, Math.abs(casingT - 0.74));
  const stoneJoint =
    trimKind === "stone"
      ? 1 - smoothstep(0.01, 0.037, Math.abs(frac((A - Math.abs(x) < B - Math.abs(y) ? y : x) / 0.153 + 0.5) - 0.5))
      : 0;
  const trimShade =
    trimKind === "stone"
      ? (m - 0.5) * 24 - stoneJoint * 36
      : trimKind === "metal" || trimKind === "paintedMetal"
        ? returnLip * 24 - casingT * 12
        : 0;
  const trimRGB =
    casingMask &&
    trimCol.map(
      (value) =>
        value +
        trimShade +
        (slim ? -9 : line(d + casing * 0.38, 0.003) * bevel * 16 - line(d + casing * 0.87, 0.003) * 19),
    );
  if (casingMask) rgb = mixcol(rgb, trimRGB, casingMask);
  if (frameMask) rgb = mixcol(rgb, frameRGB, frameMask);
  rgb = mixcol(rgb, leafRGB, leaf);
  const paneMask = Math.max(0, glassMask - mullions) * leaf,
    doorBead = line(d - frame * 0.2, 0.0023) * frameMask,
    doorGroove = line(d - frame * 0.77, 0.0025) * frameMask;
  const frameReliefHeight =
    casingMask * ((slim ? 0.008 : 0.017) - stoneJoint * 0.004) +
    frameMask * (0.015 + bevel * 0.02 - stop * 0.005) +
    (doorBead - doorGroove) * bevel * 0.006;
  const glassSeat = slim ? 0.019 : 0.015;
  h =
    frameReliefHeight -
    leaf * mix(0.014, 0.082, inset) -
    panelMask * leaf * relief * (realistic ? 0.014 : 0.026) +
    panelEdge * leaf * (realistic ? 0.003 : 0.009) -
    paneMask * glassSeat -
    leaf * glazingSeal * 0.004;
  const frameRough = frameRoughness(frameKind);
  rough =
    (wall?.rough ?? 0.85) * (1 - outer) +
    frameRough * frameMask +
    frameRoughness(trimKind) * casingMask +
    (realistic ? finishRough : material === "metal" ? 0.36 : material === "wood" ? 0.74 : 0.52) * leaf;
  metallic =
    (material === "metal" ? leaf * 0.65 : 0) +
    (frameKind === "metal" ? frameMask * 0.72 : 0) +
    (trimKind === "metal" ? casingMask * 0.72 : 0);
  if (paper) {
    rough = mix(rough, 0.86, paper);
    metallic *= 1 - paper;
  }
  const hardwareAll = Math.max(hardwareMask, hinges, plate) * leaf,
    fittings = Math.max(hardwareAll, thresholdMask);
  // Keep the grip face planar. Longitudinal brushing changes the finish, not the geometry.
  darkHardware *= 1 - screwMask * 0.72;
  groove *= hardwareAll;
  const verticalGrip =
    (hardwareType === "pull" || hardwareType === "knurledPull" || hardwareType === "cupPull") && !plate && !hinges;
  const brushLine = fittings
    ? Math.floor((verticalGrip ? lx : y) * Math.min(900, (W * 0.45) / Math.max(g.cols, g.rows)))
    : 0;
  const brushed = fittings ? (hash2(brushLine, 7, g.seed) - 0.5) * finishDetail * (1 - darkHardware) : 0;
  // Composite the same part masks used for relief, keeping unedited parts linked to Hardware.
  const parts = c.partColors;
  let alloy = metalCol,
    custom = 0;
  if (hardwareAll) {
    if (parts.Strap && c.straps) alloy = parts.Strap;
    if (hinges) alloy = parts.Hinge || metalCol;
    if (plate) alloy = parts.Plate || metalCol;
    if (mountCoverage) {
      alloy = parts.Mount || metalCol;
      custom = parts.Mount ? 1 : 0;
    }
    if (gripCoverage) {
      const face = parts.Grip || metalCol;
      alloy = gripCoverage < 1 && alloy !== face ? mixcol(alloy, face, gripCoverage) : face;
      custom = mix(custom, parts.Grip ? 1 : 0, gripCoverage);
    }
    if (lockCoverage) {
      alloy = parts.Lock || metalCol;
      custom = 0;
    }
  }
  if (hardwareAll) {
    const metalTone = alloy.map((value) => value + brushed * 10 - tarnish * smoothstep(0.42, 0.75, a) * 26);
    rgb = mixcol(
      rgb,
      metalTone.map((value) => mix(value, 29 + value * 0.13, darkHardware * (1 - custom * 0.82))),
      hardwareAll,
    );
  }
  if (realistic) {
    const barrel = line(lx + hingeSide * (leafHalf - 0.001), 0.0022) * hinges;
    rgb = rgb.map(
      (value) =>
        value +
        screwMask * leaf * 11 -
        screwSlot * leaf * 98 +
        lip * hardwareAll * 32 -
        groove * 80 +
        barrel * leaf * 12 +
        leaf * (strapTone + handleRound * 19 + handleGlint * 29 + plateEdge * 17),
    );
  }
  if (thresholdMask) {
    rgb = mixcol(
      rgb,
      mixcol(frameCol, metalCol, 0.24).map((value) => value + line(y - B - frame * 0.22 + 0.005, 0.003) * 14),
      thresholdMask,
    );
  }

  const leafWear = damageMask * (1 - fittings);
  rgb = rgb.map(
    (value) => value + (-(m - 0.5) * g.wear * 0.23 + tex * g.grain * 0.14) * (1 - fittings) - leafWear * 18,
  );
  rgb = mixcol(rgb, alt, leafWear * leaf * 0.45);
  // A grip can extend across the glazing without following the pane down into its recess.
  const gripProjection = handleDepth * 0.36 * k,
    lockProjection = lockDepth * 0.29,
    hingeProjection = hingeDepth * 0.22;
  const plateProjection = plate * 0.0025 + plateEdge * 0.0012;
  const fittingSeat =
    hardwareAll *
    (paneMask * glassSeat +
      leaf * glazingSeal * 0.004 +
      panelMask * leaf * relief * (realistic ? 0.014 : 0.026) -
      panelEdge * leaf * (realistic ? 0.003 : 0.009));
  const fittingHeight =
    leaf *
      (glazingTrim * 0.008 +
        mullions * 0.01 +
        Math.max(gripProjection, lockProjection, hingeProjection, plateProjection, strapHeight) +
        screwMask * 0.0007 -
        screwSlot * 0.0011 -
        cavity * 0.016 * k -
        groove * 0.00165 +
        lip * 0.00055) +
    fittingSeat +
    thresholdMask * (0.008 + thresholdDepth * 0.54);
  h -= leafWear * 0.004 * (1 - paneMask);
  if (realistic)
    rough = clamp(
      rough + ((f - 0.5) * 0.06 + (material === "wood" ? fiber * grain * 0.05 : 0)) * leaf + damageMask * 0.17,
      0,
      1,
    );
  if (paneMask > 0.001) {
    rough = mix(rough, glass === "boarded" ? 0.77 : c.p[22], paneMask);
    metallic *= 1 - paneMask;
    const leadMask = stainLead * paneMask * (1 - hardwareAll);
    h += 0.004 * leadMask;
    rough = mix(rough, 0.53, leadMask);
    metallic += 0.55 * leadMask;
    emission = (glass === "warm" ? 0.86 : stainLight) * paneMask * (1 - hardwareAll);
  }
  rough = mix(
    rough,
    0.28 + tarnish * 0.23 + darkHardware * 0.25 + brushed * 0.064 + groove * 0.19 + screwSlot * 0.16,
    fittings,
  );
  metallic = Math.max(metallic, hardwareAll * (0.88 - darkHardware * 0.64), thresholdMask * 0.65);
  const wallMask = (1 - outer) * (1 - thresholdMask);
  if (wall) {
    h += wall.height * wallMask;
    metallic += wall.metallic * wallMask;
  }
  if (double) {
    const meeting = line(x, 0.0035) * leaf;
    rgb = rgb.map((value) => value - meeting * 38);
    h -= meeting * 0.01;
  }
  id =
    hardwareAll > 0.45 || thresholdMask > 0.5 || stainLead * paneMask > 0.5
      ? 8
      : paneMask > 0.5
        ? glass === "boarded"
          ? 10
          : 4
        : frameMask + casingMask > 0.5
          ? 5
          : leaf > 0.5
            ? material === "metal"
              ? 8
              : 10
            : 1;
  const alpha = g.surfaceCutout
    ? clamp(
        outer +
          thresholdMask -
          paneMask * (1 - hardwareAll) * (glass === "boarded" ? 0 : (1 - glassOpacity) * (1 - stainLead)),
        0,
        1,
      )
    : 1;

  const jambContact = leaf * (1 - smoothstep(0, 0.024, Math.max(0, d - frame))) * topShading;
  const localContact =
    Math.max(
      wallContact,
      jambContact,
      strapShadow * leaf,
      paneContact * leaf,
      hardwareContact * leaf * (1 - hardwareAll),
    ) * contact;
  rgb = rgb.map((value) => value * (1 - localContact * 0.26));
  let microHeight = 0;
  if (finishDetail) {
    const pitch = Math.min(138, Math.max(5, (W / Math.max(g.cols, g.rows)) * 0.32));
    const jamb =
      A - Math.abs(x) < Math.min(y + B, leafAtEdge ? Infinity : B - y) && (head === "flat" || y >= spring);
    const curved = head !== "flat" && y < spring,
      cross = curved ? d : jamb ? x : y,
      along = curved ? Math.atan2(x, spring - y) * A : jamb ? y : x;
    const frameMicro =
      frameMask || leaf * (glazingTrim + mullions) || (casingMask && trimKind === frameKind)
        ? frameRelief(frameKind, cross, along, pitch, a, f, q)
        : 0;
    const leafMicro =
      leaf <= paneMask + leaf * (glazingTrim + mullions)
        ? 0
        : material === "wood"
          ? mix(
              (0.24 - lateWood) * 0.037 - fiber * 0.022 + (f - 0.5) * 0.016,
              frameRelief("wood", y, lx, pitch, a, f, q),
              railGrain,
            ) *
            (0.22 + grain * 0.78)
          : frameRelief(material, y, lx, pitch, a, f, q);
    const casingMicro = !casingMask
      ? 0
      : trimKind === frameKind
        ? frameMicro
        : frameRelief(trimKind, cross, along, pitch, a, f, q);
    const finishRelief =
      casingMask * casingMicro +
      (frameMask + leaf * (glazingTrim + mullions)) * frameMicro +
      Math.max(0, leaf - paneMask - leaf * (glazingTrim + mullions)) * leafMicro;
    microHeight = (finishRelief + paneMask * paneMicro) * (1 - fittings) * (1 - paper);
    microHeight *= finishDetail * (realistic ? 1 : 0.65);
    if (realistic) rgb = rgb.map((value) => value + finishRelief * finishDetail * (1 - fittings) * 210);
  }
  return {
    rgb,
    h,
    wallMask,
    microHeight: microHeight * 0.12,
    fittingHeight,
    contact: localContact,
    rough: clamp(rough, 0, 1),
    fittings,
    alpha,
    metallic,
    emission,
    id,
    paneKey, paneCoverage: paneMask * (1 - hardwareAll) * (1 - stainLead),
    glazing: glass === "boarded" ? 0 : c.p[21] * paneMask * (1 - hardwareAll) * (1 - stainLead),
    thickness:
      paneMask > 0.5 && hardwareAll < 0.5
        ? glass === "boarded"
          ? 0.7
          : 0.18 + stainLead * 0.5
        : leaf > 0.5
          ? 0.76
          : 1,
  };
}
