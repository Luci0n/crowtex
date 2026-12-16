"use strict";

function makeAggregateSampler(seed, grid, density) {
  const stones = Array.from({ length: grid * grid }, (_, index) => {
    const x = index % grid,
      y = Math.floor(index / grid),
      r = (salt) => hash2(x, y, seed + salt);
    const angle = r(3) * Math.PI * 2,
      rx = mix(0.3, 0.64, r(4)) * density,
      ry = rx * mix(0.64, 1, r(5));
    const c = Math.cos(angle),
      s = Math.sin(angle),
      a = 1 / (rx * rx),
      b = 1 / (ry * ry);
    return {
      x: mix(0.13, 0.87, r(1)),
      y: mix(0.13, 0.87, r(2)),
      xx: c * c * a + s * s * b,
      xy: 2 * c * s * (a - b),
      yy: s * s * a + c * c * b,
      tone: r(6),
      rise: mix(0.46, 1, r(7)),
    };
  });
  const sample = { distance: 0, tone: 0, rise: 0 };
  return (u, v) => {
    const px = frac(u) * grid,
      py = frac(v) * grid,
      x = Math.floor(px),
      y = Math.floor(py);
    let distance = Infinity,
      closest = null;
    for (let oy = -1; oy <= 1; oy++) {
      const row = mod(y + oy, grid) * grid;
      for (let ox = -1; ox <= 1; ox++) {
        const stone = stones[row + mod(x + ox, grid)],
          dx = px - x - ox - stone.x,
          dy = py - y - oy - stone.y;
        const d = dx * dx * stone.xx + dx * dy * stone.xy + dy * dy * stone.yy;
        if (d < distance) {
          distance = d;
          closest = stone;
        }
      }
    }
    sample.distance = distance;
    sample.tone = closest.tone;
    sample.rise = closest.rise;
    return sample;
  };
}
function makeProcedural(g, W = 512, surface = null, startRow = 0, endRow = W, fields = null, checkpoint = null) {
  const reuse = checkpoint?.input;
  const pixelCount = W * (endRow - startRow);
  const rgba = new Uint8ClampedArray(pixelCount * 4),
    base = hexRGB(g.base),
    alt = hexRGB(g.alt),
    joint = hexRGB(g.joint),
    seed = g.seed,
    wear = g.wear / 100,
    grain = g.grain / 100,
    T = g.type,
    P = g.surfacePattern || "classic",
    params = g.detail || detailDefaults(T),
    [p1, p2, p3, p4] = params.map((v) => v / 100);
  const rows = ["brick", "cobble", "roof", "checker", "stone"].includes(T)
      ? Math.max(2, 2 * Math.round(g.rows / 2))
      : g.rows,
    cols = T === "checker" ? Math.max(2, 2 * Math.round(g.cols / 2)) : g.cols;
  const advanced = !!materials[T].advanced,
    decalFinish = T === "decal" && !reuse ? {} : null,
    decalInk = decalFinish ? makeDecal(g, W, decalFinish) : null,
    panel =
      T === "glass" && P === "stained" && g.stainPattern && g.stainPattern !== "auto" ? glassPanelConfig(g) : null,
    windowCfg = T === "window" ? windowConfig(g) : null,
    doorCfg = T === "door" ? doorConfig(g) : null;
  const architecture = architectureScale(g, windowCfg, doorCfg);
  const calibration = materialHeightScale(g, cols, rows, architecture),
    heightRange = calibration.range;
  const rugPalette =
    T === "fabric" && fabricLayout(P) === "rug" ? [base, alt, joint, hexRGB(g.rugAccent || "#7b8d74")] : null;
  if (surface && doorCfg?.stain?.lit) surface.emissionGain = Math.max(1, doorCfg.stain.intensity);
  if (surface) surface.heightCalibration = calibration;
  if (windowCfg) windowCfg.calibration = calibration;
  // Keep relative luminance in the byte map and carry excess power to both renderers.
  if (surface && windowCfg && (windowCfg.lit || windowCfg.facade))
    surface.emissionGain = Math.max(1, windowCfg.intensity);
  if (
    surface &&
    (windowCfg || doorCfg || T === "glass" || (T === "fabric" && (P === "lace" || fabricIsSheer(P) || rugPalette)))
  )
    surface.microHeight = new Float32Array(pixelCount);
  // Signed tangent slopes, separate from displacement to avoid steps at the lead.
  const paneTilt = windowCfg?.stained ? params[30] : doorCfg?.stain ? params[37] :
    T === "glass" && P === "stained" ? params[29] : 0;
  if (surface && paneTilt) {
    surface.paneTiltX = new Int8Array(pixelCount);
    surface.paneTiltY = new Int8Array(pixelCount);
  }
  if (surface && T === "glass") {
    surface.glassProfile = P;
    if (P === "stained") surface.glazing = new Uint8Array(pixelCount);
    if (panel?.lit) surface.emissionGain = Math.max(1, panel.intensity);
    if (P === "broken") surface.glassPaneAspect = g.glassPaneAspect;
    if (P === "cracked" || P === "broken") surface.wrap = false;
  }
  if (surface && T === "fabric") {
    const layout = fabricLayout(P);
    if (layout === "curtain") surface.planeAspect = calibration.width / calibration.height;
    if (layout === "curtain" || layout === "rug") surface.wrap = layout === "curtain" && g.curtainEdges === "tile";
  }
  if (surface && (windowCfg || doorCfg)) {
    surface.contactShadow = new Uint8Array(pixelCount);
    surface.glazing = new Uint8Array(pixelCount);
    surface.fittingHeight = new Float32Array(pixelCount);
    surface.wrap = !doorCfg?.leafAtEdge;
  }
  const glassCracks =
      !reuse && T === "glass" && ["cracked", "broken", "tempered"].includes(P) ? makeGlassFracture(g, W) : null,
    glassBake = T === "glass" ? makeGlassBake(g) : null;
  if (surface && g.surfaceCutout && glassCracks?.gaps?.some((value) => value > 127))
    surface.glassCutout = glassCracks.gaps;
  const glassGapBlur =
    glassCracks?.gaps && (g.surfaceCutout || params[13]) && (params[1] ?? 30) > 0 && (params[10] ?? 52) > 0
      ? blurField(glassCracks.gaps, W, W, Math.max(1, Math.round(W * 0.01)), false)
      : null;
  // Geometry, canopy lighting and blade coverage are independent of color,
  // grain and cutout. Keep just the latest preview strip in each worker.
  function grassTerrain() {
    if (!fields || W > 512) return makeGrassTerrain(g, W, startRow, endRow);
    const key = JSON.stringify([W, startRow, endRow, seed, P, g.grassStyle, g.wear, g.detail]);
    if (fields.grass?.key !== key)
      fields.grass = { key, data: makeGrassTerrain(g, W, startRow, endRow) };
    return fields.grass.data;
  }
  const metalSheet = T === "metal" && ["polished", "brushed", "hammered"].includes(P);
  const patterned =
      !advanced &&
      !metalSheet &&
      !["concrete", "asphalt", "road", "dirt", "grass", "leaves", "foliage", "flat"].includes(T),
    gap = g.gap / 200,
    roadInk = reuse ? null : T === "road" ? roadPaintMask(g, W) : null,
    terrain =
      reuse ? null : T === "grass" ? grassTerrain() : T === "leaves" ? makeTerrainStamps(g, W) : null,
    cutout = T === "road" ? !!g.roadCutout : (T === "grass" || T === "leaves") && !!g.terrainCutout,
    foliageFields = surface && T === "foliage" ? {} : null,
    foliageInk = reuse ? null : T === "foliage" ? makeFoliageCard(g, W, foliageFields) : null,
    plant = foliageFields?.pixels;
  if (plant) {
    surface.wrap = false;
    surface.contactShadow = new Uint8Array(pixelCount);
  }
  // Nearby taller plant parts occlude recessed ones. Ignore clear texels
  // so a cutout never casts an artificial rim along the silhouette.
  const reach = Math.max(1, Math.round(W * 0.008));
  function plantContact(x, y) {
    const j = (y * W + x) * 4;
    if (!plant[j + 3]) return 0;
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        let horizon = 0;
        for (let d = reach; d <= 3 * reach; d += 2 * reach) {
          const px = x + d * dx,
            py = y + d * dy;
          if (px < 0 || px >= W || py < 0 || py >= W) continue;
          const k = (py * W + px) * 4;
          horizon = Math.max(horizon, ((((plant[k] - plant[j]) * plant[k + 3]) / 255) * reach) / d);
        }
        sum += Math.min(52, horizon);
      }
    return Math.round(Math.min(255, sum * 1.42));
  }
  // Each worker retains one noise grid per slot. A new seed or scale
  // replaces it, so dragging controls cannot grow the cache indefinitely.
  const field = (k, nx, ny = nx) => {
    if (!fields) return periodicField(seed + k, nx, ny);
    const old = fields[k];
    if (old && old.seed === seed && old.nx === nx && old.ny === ny) return old.sample;
    const sample = periodicField(seed + k, nx, ny);
    fields[k] = { seed, nx, ny, sample };
    return sample;
  };
  // The band profile is invariant along a column. Compute it once per worker band.
  const flatProfile =
    T === "flat" && ["gradient", "bands"].includes(P)
      ? Float64Array.from({ length: W }, (_, x) => {
          const phase = ((x + 0.5) / W) * 2 * Math.PI;
          return P === "gradient"
            ? 0.5 - 0.5 * Math.cos(phase)
            : smoothstep(0.35, 0.65, 0.5 - 0.5 * Math.cos(phase * Math.round(2 + p1 * 10)));
        })
      : null;
  const broad = field(1, 4),
    cloud = field(2, 9),
    mid = field(3, T === "glass" && P === "hammered" ? Math.round(10 + p3 * 16) : 27),
    fine = field(4, 83),
    micro = field(5, T === "fabric" ? 128 : Math.min(256, Math.max(72, W >> 1))),
    warpX = field(6, 12),
    warpY = field(7, 12),
    vertical = field(8, 24, 5),
    horizontal = field(9, 5, 33),
    grainField = field(10, 136, 8),
    brush = field(11, 8, 180);
  const aggregateSize = T === "moss" ? Math.round(6 + p1 * 14) : Math.max(12, Math.round(88 - 58 * p1)),
    aggregate = field(12, aggregateSize),
    aggregateDetail = field(13, Math.min(160, aggregateSize * 2)),
    crackField = field(14, 13),
    knots = field(15, cols * 2, rows * 3),
    flatCloud = field(16, Math.max(2, Math.round(2 + p1 * 22)));
  const boardGrain = T === "concrete" && P === "boardform" ? field(31, 12, 244) : null;
  const exposedAggregate = T === "concrete" && P === "aggregate",
    coarseAsphalt = T === "asphalt" && P === "coarse",
    gravelDirt = T === "dirt" && P === "gravel";
  const mineralStones =
    exposedAggregate || coarseAsphalt || gravelDirt
      ? makeAggregateSampler(
          seed + 174,
          Math.round(exposedAggregate ? mix(76, 34, p1) : coarseAsphalt ? mix(110, 51, p1) : mix(71, 30, p1)),
          exposedAggregate ? 1.24 : coarseAsphalt ? 1.06 : mix(0.72, 1.13, p2),
        )
      : null;
  const roughBase =
    {
      brick: 0.83,
      wood: 0.68,
      panel: 0.48,
      metal: 0.34,
      concrete: 0.87,
      asphalt: 0.92,
      road: 0.9,
      cobble: 0.8,
      tile: 0.29,
      stone: 0.78,
      dirt: 0.92,
      grass: 0.82,
      leaves: 0.84,
      foliage: 0.78,
      roof: 0.76,
      checker: 0.41,
      flat: 0.55,
    }[T] ??
    materials[T].rough ??
    0.72;
  const firstLayer = checkpoint?.start || 0;
  const needsEdge = g.layers.some((l, i) => i >= firstLayer && l.enabled && l.type === "edge"),
    complexEdges =
      needsEdge &&
      ((advanced &&
        [
          "window",
          "door",
          "fence",
          "mechanical",
          "ceiling",
          "bark",
          "crystal",
          "rubber",
          "plastic",
          "plaster",
          "glass",
          "decal",
        ].includes(T)) ||
        (T === "metal" && ["corrugated", "ribbed", "tread"].includes(P)) ||
        (T === "panel" && P === "ribbed") ||
        T === "foliage" ||
        cutout);
  const geometryMasks = g.layers.some((l, i) => i >= firstLayer && l.enabled && l.maskMode && l.maskMode !== "none"),
    baseGeometry = complexEdges || geometryMasks ? geometryBase(g, W) : null,
    edgeSample = complexEdges ? structuralEdgeSampler(g, W, baseGeometry) : null;
  const layerFns = g.layers
    .map((l, index) => {
      if (!l.enabled || index < firstLayer) return null;
      const s = Math.max(1, l.scale),
        freq = l.type === "edge" ? Math.max(8, Math.min(48, Math.max(cols, rows) * 3)) : s,
        salt = seed + 137 + (l.maskSeed ?? l.id) * 31,
        detail = (l.detail ?? 50) / 100,
        n = periodicField(salt, freq),
        n2 = periodicField(salt + 1, Math.min(192, Math.round(freq * (1 + detail * 4)))),
        wide = periodicField(salt + 2, Math.max(1, Math.round(freq / 3))),
        angle = (l.angle * Math.PI) / 180,
        color = hexRGB(l.color),
        op = l.opacity / 100,
        coverage = (l.coverage ?? 55) / 100,
        soft = (l.softness ?? 45) / 100;
      let dx = Math.round(Math.cos(angle) * 3),
        dy = Math.round(Math.sin(angle) * 3);
      if (!dx && !dy) dx = 1;
      const scratches = l.type === "scratches" && (l.pattern === "scattered" || l.pattern === "directional");
      let marks = null;
      if (scratches || l.pattern === "marks") {
        const draw = scratches ? makeScratchMask : makeLayerMarkMask;
        if (index === checkpoint?.target) {
          const key = JSON.stringify({ ...l, opacity: null, color: null, blend: null });
          if (checkpoint.marks?.key !== key) checkpoint.marks = { key, data: draw(l, W, salt) };
          marks = checkpoint.marks.data;
        } else marks = draw(l, W, salt);
      }
      const patch =
        l.placement === "patch"
          ? {
              x: (l.positionX ?? layerExtraValues.positionX) / 100,
              y: (l.positionY ?? layerExtraValues.positionY) / 100,
              radius: mix(0.028, 0.84, ((l.patchSize ?? layerExtraValues.patchSize) / 100) ** 1.33),
              fade: mix(0.035, 0.8, (l.patchFalloff ?? layerExtraValues.patchFalloff) / 100),
            }
          : null;
      const depthAtZero = layerReliefMeters(l.type, 0, scratches),
        depthAtOne = layerReliefMeters(l.type, 1, scratches);
      return {
        l,
        n,
        n2,
        wide,
        dx,
        dy,
        color,
        op,
        s,
        coverage,
        soft,
        detail,
        marks,
        patch,
        depthAtZero,
        depthAtOne,
        geometryMask:
          baseGeometry && l.maskMode && l.maskMode !== "none" ? geometryLayerSampler(baseGeometry, l) : null,
      };
    });
  if (reuse) {
    for (const [name, data] of Object.entries(checkpoint.fixed)) {
      if (surface[name]) surface[name].set(data);
      else surface[name] = data.slice();
    }
    if (T === "foliage") surface.wrap = false;
    const c = checkpoint.context;
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        const k = y * W + x, j = k * 7, i = k * 8;
        const u = (x + 0.5) / W, v = (y + 0.5) / W,
          wx = warpX(u, v) - 0.5, uu = u + wx * 0.021, vv = v + (warpY(u, v) - 0.5) * 0.021;
        composite(k, x, y, u, v, wx, uu, vv, fine(uu, vv), hash2(x, y, seed + 8),
          c[j], c[j + 1], c[j + 2], c[j + 3], c[j + 4], c[j + 5], c[j + 6],
          reuse[i], reuse[i + 1], reuse[i + 2], reuse[i + 3], reuse[i + 4], reuse[i + 5], reuse[i + 6], reuse[i + 7]);
      }
    return rgba;
  }
  for (let y = startRow; y < endRow; y++)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W,
        v = (y + 0.5) / W,
        n = broad(u, v),
        m = cloud(u, v),
        wx = warpX(u, v) - 0.5,
        wy = warpY(u, v) - 0.5,
        uu = u + wx * 0.021,
        vv = v + wy * 0.021,
        a = mid(uu, vv),
        f = fine(uu, vv),
        q = micro(u, v),
        pix = hash2(x, y, seed + 8);
      const fb = (n - 0.5) * 0.55 + (m - 0.5) * 0.48 + (a - 0.5) * 0.31,
        tex = (f - 0.5) * 0.48 + (q - 0.5) * 0.37 + (pix - 0.5) * 0.15;
      const pit = smoothstep(0.76, 0.91, q * 0.64 + f * 0.36),
        flake = smoothstep(0.62, 0.82, a * 0.5 + f * 0.5),
        stain = smoothstep(0.54, 0.78, m * 0.64 + a * 0.36),
        crack = advanced ? 0 : Math.abs(crackField(uu + wx * 0.016, vv + wy * 0.016) - 0.5);
      let t = clamp(0.24 + fb * wear, 0, 1),
        shade = 0,
        mask = 0,
        relief = 0,
        detail = 0,
        accent = 0,
        accentR = 0,
        accentG = 0,
        accentB = 0,
        roadPrimary = 0,
        roadSecondary = 0;
      let roofHeight = null,
        shapeHeight = null,
        advancedAlpha = 1,
        advancedRough = null,
        surfaceRGB = null,
        edgeDist = Infinity,
        edgeFace = 0,
        edgeScale = Math.max(1, cols),
        paneKey = 0,
        semantic = null,
        emission = 0,
        microHeight = 0,
        fabricThickness = null;
      if (windowCfg || doorCfg) {
        const z = doorCfg
          ? doorPixel(g, doorCfg, u, v, W, n, m, a, f, q, tex, fb)
          : windowPixel(g, windowCfg, u, v, W, n, m, a, f, q, tex, fb);
        surfaceRGB = z.rgb;
        shapeHeight = z.h;
        advancedAlpha = z.alpha;
        advancedRough = z.rough;
        semantic = z;
        emission = z.emission || 0;
        microHeight = z.microHeight;
      } else if (advanced && T !== "decal") {
        const i = y * W + x,
          z = advancedPixel(
            g,
            u,
            v,
            n,
            m,
            a,
            f,
            q,
            wx,
            wy,
            tex,
            fb,
            vertical,
            horizontal,
            aggregate,
            mid,
            cloud,
            p1,
            p2,
            p3,
            p4,
            W,
            glassCracks,
            i,
            glassBake?.(u, v) ?? 0,
            (glassGapBlur?.[i] ?? 0) / 255,
            rugPalette,
            panel,
          );
        t = z.t;
        mask = z.mask;
        shade = z.shade;
        shapeHeight = z.h;
        advancedAlpha = z.alpha;
        advancedRough = z.rough;
        emission = z.emission || 0;
        microHeight = z.microHeight;
        paneKey = z.paneKey;
        fabricThickness = z.thickness;
        surfaceRGB = z.rgb;
      } else if (T === "roof") {
        // Each course is a separate overlapping sheet. Its lower edge covers part
        // of the course below, rather than leaving a mortar joint on all four sides.
        const rounding = (params[4] ?? 48) / 100,
          crown = (params[5] ?? 34) / 100,
          stagger = (params[6] ?? 50) / 100;
        const py = v * rows + (wy * 0.045 + (f - 0.5) * 0.018) * p2,
          course = Math.floor(py),
          localY = frac(py);
        const courseTile = (row) => {
          const cy = mod(row, rows),
            px = (u + wx * p2 * 0.006) * cols + (cy % 2) * stagger,
            ix = mod(Math.floor(px), cols),
            fx = frac(px),
            variation = hash2(ix, cy, seed + 9),
            end = hash2(ix, cy, seed + 10),
            arch = Math.pow(Math.max(0, Math.sin(Math.PI * fx)), 0.72),
            chip = Math.max(0, f - 0.64) * p2 * 0.1,
            tail =
              0.025 +
              p1 * 0.13 +
              (P === "square" ? rounding * 0.035 : P === "scalloped" ? 0.18 + rounding * 0.22 : rounding * 0.23) *
                arch +
              (end - 0.5) * p2 * 0.045 -
              chip;
          return { fx, variation, tail, cy, ix };
        };
        const upper = courseTile(course - 1),
          covered = localY < upper.tail,
          shingle = covered ? upper : courseTile(course),
          fy = localY + (covered ? 1 : 0),
          fx = shingle.fx,
          tail = shingle.tail,
          endDistance = Math.max(0, 1 + tail - fy),
          underDistance = covered ? 1 : localY - upper.tail,
          side = Math.min(fx, 1 - fx),
          slit = 0.003 + gap * 0.28,
          sideShade = 1 - smoothstep(slit, slit + 0.028, side),
          ridge = P === "barrel" ? Math.pow(Math.sin(Math.PI * fx), 0.45) : Math.pow(Math.sin(Math.PI * fx), 0.82),
          rise = clamp((fy - 0.04) / (1 + tail - 0.04), 0, 1),
          shadow = 1 - smoothstep(0, 0.16 + p1 * 0.18, Math.max(0, underDistance)),
          lip = 1 - smoothstep(0.015, 0.063, endDistance),
          rim = smoothstep(0.004, 0.018, endDistance) * (1 - smoothstep(0.028, 0.065, endDistance));
        // Thin joints are gaps between individual shingles, not horizontal grout.
        mask = sideShade * 0.82;
        edgeDist = Math.min(Math.max(0, side - slit), (endDistance * cols) / rows);
        edgeFace = 1 - mask;
        relief =
          (ridge - 0.5) * Math.max(P === "barrel" ? 0.75 : 0, crown) * 47 +
          rise * p1 * 17 -
          shadow * (24 + p1 * 34) -
          lip * 23 +
          rim * 23;
        t = clamp(0.13 + shingle.variation * (0.2 + p4 * 0.43) + fb * 0.48, 0, 1);
        const flow = vertical(u, v),
          runoff = smoothstep(0.52, 0.8, flow * 0.65 + a * 0.35) * p4;
        detail = tex * (20 + p3 * 39) - pit * p3 * 30 + flake * p3 * 13 - (flow - 0.5) * p4 * 12;
        shade -= runoff * (14 + shadow * 12) + stain * p4 * 17;
        // The height profile ramps towards the exposed lower lip, then drops
        // abruptly to the next course. Crown gives curved tiles their relief.
        roofHeight = clamp(
          0.24 +
            rise * (0.23 + p1 * 0.27) +
            ridge * Math.max(P === "barrel" ? 0.75 : 0, crown) * 0.29 -
            lip * 0.035 +
            detail * 0.0018,
          0,
          1,
        );
        roofHeight = mix(roofHeight, 0.17, mask * 0.8);
      } else if (metalSheet) {
        const polished = P === "polished",
          hammered = P === "hammered",
          striations = brush(u, v) - 0.5;
        t = clamp(0.11 + fb * (polished ? 0.16 : 0.34), 0, 1);
        detail = striations * p1 * (polished ? 4 : hammered ? 8 : 28) + tex * (polished ? 4 : 12);
        const dents = hammered
          ? Math.cos((aggregate(u, v) * 0.64 + aggregateDetail(u, v) * 0.36) * Math.PI) * 0.075
          : 0;
        // Polishing leaves fine directional finish variation without ridges in the normal map.
        shapeHeight = polished ? 0.54 : 0.54 + (a - 0.5) * p4 * 0.1 + striations * p1 * 0.027 + dents;
        advancedRough = clamp(
          (polished ? 0.068 + p1 * 0.1 + (a - 0.5) * p4 * 0.035 : hammered ? 0.25 + p1 * 0.14 : 0.22 + p1 * 0.19) +
            striations * (polished ? 0.012 : 0.11),
          0.045,
          0.62,
        );
        accent = smoothstep(0.54, 0.83, m * 0.48 + a * 0.35 + f * 0.17) * p3 * 0.76;
        accentR = 141;
        accentG = 86;
        accentB = 52;
        advancedRough = mix(advancedRough, 0.79, accent);
      } else if (
        (T === "metal" && ["corrugated", "ribbed", "tread"].includes(P)) ||
        (T === "panel" && P === "ribbed")
      ) {
        const wave = frac(u * Math.max(2, cols * 3)),
          ridge =
            P === "ribbed"
              ? smoothstep(0.34, 0.46, wave) * (1 - smoothstep(0.54, 0.66, wave))
              : 0.5 - 0.5 * Math.cos(wave * Math.PI * 2);
        let h = ridge;
        if (P === "tread") {
          const nx = Math.max(4, 2 * Math.round(cols * 1.5)),
            ny = Math.max(4, 2 * Math.round(rows * 1.5)),
            px = u * nx,
            py = v * ny,
            ix = Math.floor(px),
            iy = Math.floor(py),
            x = frac(px) - 0.5,
            y = frac(py) - 0.5,
            sign = mod(ix + iy, 2) ? 1 : -1,
            along = (x + sign * y) * 0.7071,
            cross = (x - sign * y) * 0.7071;
          h = (1 - smoothstep(0.1, 0.17, Math.abs(cross))) * (1 - smoothstep(0.27, 0.39, Math.abs(along)));
        }
        t = clamp(0.22 + fb * 0.35, 0, 1);
        detail = tex * (18 + grain * 33) + (brush(u, v) - 0.5) * p1 * 32;
        relief = (h - 0.38) * 62;
        shapeHeight = 0.28 + h * 0.48 + detail * (T === "metal" ? 0.00006 : 0.002);
        if (T === "panel") {
          const lip = smoothstep(0.02, 0.34, h) * (1 - smoothstep(0.68, 0.99, h));
          const fix = (1 - smoothstep(0.014, 0.032, Math.hypot(wave - 0.5, frac(v * rows) - 0.5))) * p4;
          shapeHeight += lip * (p2 - 0.5) * 0.14 + fix * 0.12;
          detail += fix * 32 + lip * (p2 - 0.5) * 16;
          accent = smoothstep(0.53, 0.84, a * 0.6 + f * 0.4) * p3 * (0.25 + lip * 0.5);
          accentR = joint[0];
          accentG = joint[1];
          accentB = joint[2];
        }
        if (T === "metal") {
          const dent = smoothstep(0.64, 0.93, m * 0.72 + a * 0.28) * p4;
          shapeHeight -= dent * 0.085;
          detail -= dent * 12;
          accent = smoothstep(0.52, 0.8, m * 0.5 + a * 0.35 + f * 0.15) * p3 * 0.48;
          accentR = 137;
          accentG = 80;
          accentB = 43;
        }
      } else if (patterned) {
        const irregular =
          T === "stone"
            ? p1
            : T === "cobble"
              ? p2
              : T === "brick"
                ? p2
                : T === "roof"
                  ? p2
                  : T === "tile" || T === "checker"
                    ? p3
                    : T === "wood"
                      ? p3
                      : 0.1;
        // Warp the seam coordinates before looking up a cell. Periodic fields and wrapped
        // cell indices prevent the geometry from jumping at either texture boundary.
        const edgeWarp = irregular * (T === "wood" ? 0.012 : T === "metal" || T === "panel" ? 0.006 : 0.03);
        const pu = u + wx * edgeWarp + (f - 0.5) * edgeWarp * 0.13,
          pv = v + wy * edgeWarp + (f - 0.5) * edgeWarp * 0.11;
        // Wood uses fixed long columns. End joints are independently staggered per board,
        // rather than offsetting whole rows like brick. One segment means no end seams.
        const stagger = T === "brick" ? p1 : ["cobble", "stone"].includes(T) ? 0.5 : 0,
          tile = patternCell(
            T,
            P,
            pu,
            pv,
            cols,
            rows,
            seed,
            stagger,
            T === "wood" ? (params[4] ?? 24) / 100 : 0,
            T === "wood" ? (params[5] ?? 30) / 100 : 0,
          ),
          { ix, row, fx, fy } = tile,
          cell = hash2(ix, row, seed + 9),
          cell2 = hash2(ix, row, seed + 10);
        let ex = tile.ex,
          ey = tile.ey,
          edge = Math.min(ex, ey);
        let chip = (f - 0.5) * 0.042 * irregular + Math.max(0, a - 0.62) * 0.18 * irregular;
        if ((T === "cobble" || T === "stone") && !["hex", "random"].includes(P)) {
          const radius =
            T === "cobble" ? (P === "stack" ? 0.012 + p1 * 0.15 : 0.04 + p1 * 0.29) : 0.025 + p1 * 0.11;
          if (ex < radius && ey < radius) edge = Math.min(edge, radius - Math.hypot(radius - ex, radius - ey));
        }
        if (T === "wood") {
          ey =
            rows === 1 && !["basket", "herringbone", "endgrain"].includes(P)
              ? 1
              : ["basket", "herringbone", "endgrain"].includes(P)
                ? ey
                : (ey * cols) / rows;
          edge = Math.min(ex, ey);
          chip = (f - 0.5) * 0.008 * p3 + Math.max(0, a - 0.78) * 0.021 * p3;
        }
        edge -= chip;
        const bevel =
          T === "wood"
            ? 0.005 + gap * 0.23 + ((params[6] ?? 24) / 100) * 0.04
            : T === "tile" || T === "checker"
              ? mix(0.012, 0.1, p2)
              : T === "panel"
                ? mix(0.01, 0.09, p2)
                : T === "stone"
                  ? mix(0.025, 0.13, p3)
                  : T === "cobble"
                    ? mix(0.02, 0.12, p3) * (["hex", "random"].includes(P) ? 0.55 + p1 : 1)
                    : Math.max(0.018, gap * 0.65);
        mask =
          gap > 0
            ? 1 - smoothstep(Math.max(0, gap * 0.6), gap + (T === "wood" ? 0.006 : 0.013) + bevel * 0.28, edge)
            : 0;
        edgeDist = Math.max(0, edge - gap - bevel * 0.12);
        edgeFace = 1 - mask;
        const near = 1 - smoothstep(gap * 0.8, gap + bevel * 1.65, edge),
          normal = ex < ey ? (fx < 0.5 ? 1 : -1) : fy < 0.5 ? 1 : -1;
        relief =
          near *
          (normal > 0 ? 15 : -26) *
          (1 - mask) *
          (T === "wood" ? 0.3 : T === "stone" || T === "cobble" ? 1.0 : 0.8);
        const tone = T === "checker" ? tile.parity : clamp(0.16 + (cell - 0.28) * 0.52 + fb * 0.34 * wear, 0, 1);
        t = tone;
        switch (T) {
          case "brick":
            t = clamp(0.16 + cell * p4 * 0.78 + fb * 0.54, 0, 1);
            detail = tex * (22 + grain * 32) - pit * (14 + p3 * 44) + flake * p3 * 9;
            relief *= 0.8 + p2 * 0.4;
            shade -= (1 - smoothstep(gap, gap + 0.045, edge)) * stain * 13 * wear;
            break;
          case "wood": {
            // Longitudinal grain follows each ply, with eccentric growth lines, fine
            // open pores and occasional spindle-shaped knots that bend the fibres.
            const knotX = 0.19 + 0.62 * hash2(ix, row, seed + 33),
              knotY = 0.18 + 0.64 * hash2(ix, row, seed + 34),
              hasKnot = hash2(ix, row, seed + 35) < p2 * 0.92;
            const dy0 = fy - knotY,
              dy = ((rows === 1 ? mod(dy0 + 0.5, 1) - 0.5 : dy0) * cols) / rows,
              dx = fx - knotX,
              knotRadius = Math.hypot(dx * 1.2, dy * 0.44);
            const knotBend = hasKnot ? Math.sign(dx) * 0.19 * Math.exp(-knotRadius * knotRadius * 19) : 0;
            const gu = tile.x,
              gv = tile.y,
              flow = fx + (vertical(gu, gv) - 0.5) * 0.12 + (grainField(gu, gv) - 0.5) * 0.018 + knotBend;
            const frequency = 3 + p1 * 9,
              phase = flow * frequency * 2 * Math.PI + cell2 * 6.283;
            const rings = Math.sin(phase + Math.sin(phase * 0.43 + (vertical(u, v) - 0.5) * 2) * 0.65),
              fineLines = grainField(gu + Math.sin(2 * Math.PI * gv + cell2 * 6.283) * 0.0025, gv);
            const ringDark = Math.pow((rings + 1) * 0.5, 5),
              fiber = smoothstep(0.6, 0.88, fineLines),
              split = smoothstep(0.8, 0.97, fineLines) * smoothstep(0.48, 0.73, knots(u, v));
            detail =
              (fineLines - 0.5) * (26 + grain * 28) -
              ringDark * (5 + p4 * 19) -
              fiber * grain * 14 +
              tex * 9 -
              split * p3 * 34;
            if (hasKnot)
              detail -=
                Math.exp(-knotRadius * knotRadius * 75) * p2 * 58 +
                Math.pow((Math.sin(knotRadius * 43) + 1) * 0.5, 6) *
                  Math.exp(-knotRadius * knotRadius * 13) *
                  p2 *
                  15;
            const boardTone = (params[7] ?? 62) / 100,
              cup = (params[8] ?? 18) / 100,
              nails = (params[9] ?? 0) / 100,
              saw = (params[10] ?? 12) / 100,
              endWear = (params[11] ?? 28) / 100;
            const cupShape = Math.pow(Math.abs(fx * 2 - 1), 2),
              edgeEnd =
                rows === 1 && !["basket", "herringbone", "endgrain"].includes(P)
                  ? 0
                  : 1 - smoothstep(0.025, 0.16, Math.min(fy, 1 - fy)),
              grainDir = frac(fy * (22 + Math.round(p1 * 30)) + (f - 0.5) * 0.16),
              sawMark = (1 - smoothstep(0.02, 0.13, Math.min(grainDir, 1 - grainDir))) * saw * (0.6 + 0.4 * cell2);
            detail -= sawMark * 26 + edgeEnd * endWear * 18;
            relief += (cupShape - 0.45) * cup * 42;
            let nail = 0;
            if (nails > 0.005 && P !== "endgrain") {
              const nx = Math.min(Math.abs(fx - 0.18), Math.abs(fx - 0.82)),
                ny = Math.min(Math.abs(fy - 0.1), Math.abs(fy - 0.9)),
                rr = Math.hypot(nx, ny * Math.max(1, cols / Math.max(1, rows)));
              nail = (1 - smoothstep(0.015, 0.048, rr)) * nails;
              detail -= nail * 76;
              detail += nail * 22 * (fx < 0.5 ? 1 : 0);
            }
            t = clamp(
              0.12 + cell * boardTone * 0.86 + (vertical(gu, gv) - 0.5) * 0.15 + fb * 0.17 + ringDark * 0.12 * p4,
              0,
              1,
            );
            shapeHeight = mix(
              0.6 + (cupShape - 0.45) * cup * 0.28 + detail * 0.002 - sawMark * 0.045 - nail * 0.07,
              0.12,
              mask,
            );
            if (P === "lap") {
              const rise = fx,
                lip = 1 - smoothstep(0.015, 0.08, fx);
              relief += rise * 31 - lip * 50;
              shapeHeight = mix(0.25 + rise * 0.47 + detail * 0.0015, 0.14, mask * 0.55);
            }
            if (P === "endgrain") {
              // Most blocks intersect only an arc of the original log.
              const dx = fx - 0.5 + (cell2 - 0.5) * 2.8,
                dy = fy - 0.5 + (cell - 0.5) * 2.8,
                eccentricity = hash2(ix, row, seed + 31),
                rad = Math.hypot(dx + dy * (cell - 0.5) * 0.36, dy * (0.77 + eccentricity * 0.46)),
                rings2 = Math.sin(rad * (27 + p1 * 76) * (0.8 + eccentricity * 0.37) +
                  Math.sin(rad * 13 + cell * 6) + (a - 0.5) * 1.8 + wx * 3);
              detail = tex * 27 - Math.pow((rings2 + 1) * 0.5, 5) * (16 + p4 * 32);
              t = clamp(0.18 + cell * boardTone * 0.55 + fb * 0.25, 0, 1);
              shapeHeight = mix(0.62 + detail * 0.002, 0.14, mask);
            }
            break;
          }
          case "metal": {
            detail = (brush(u, v) - 0.5) * p1 * 42 + tex * 17 + (a - 0.5) * p4 * 28;
            const rx = Math.min(Math.abs(fx - 0.105), Math.abs(fx - 0.895)),
              ry = Math.min(Math.abs(fy - 0.105), Math.abs(fy - 0.895)),
              rr = Math.hypot(rx, ry),
              rivet = 0.012 + p2 * 0.038;
            const rivetProfile =
              p2 > 0.01 && rr < rivet * 1.45
                ? rr < rivet * 0.48
                  ? 26
                  : rr < rivet
                    ? -19 + (rx < ry ? 12 : 0)
                    : -25
                : 0;
            shapeHeight =
              mix(0.68, 0.12, mask) +
              rivetProfile * 0.004 +
              (m - 0.5) * p4 * 0.075 +
              (brush(u, v) - 0.5) * p1 * 0.001;
            detail += rivetProfile;
            accent = smoothstep(0.48, 0.78, m * 0.45 + a * 0.34 + f * 0.21) * p3 * 0.65;
            accentR = 141 + f * 20;
            accentG = 77 + f * 15;
            accentB = 40 + q * 12;
            break;
          }
          case "panel": {
            const inner = Math.min(ex, ey),
              inset = 0.08 + p1 * 0.19;
            detail += (1 - smoothstep(0.008, 0.028, Math.abs(inner - inset))) * (inner < inset ? -22 : 17) * p1;
            accent = smoothstep(0.59, 0.8, a * 0.45 + f * 0.55) * p3 * (near * 0.6 + 0.25);
            accentR = joint[0] * 1.45;
            accentG = joint[1] * 1.45;
            accentB = joint[2] * 1.45;
            const rx = Math.min(Math.abs(fx - 0.06), Math.abs(fx - 0.94)),
              ry = Math.min(Math.abs(fy - 0.06), Math.abs(fy - 0.94));
            if (p4 > 0.01 && Math.hypot(rx, ry) < 0.012 + p4 * 0.03) detail -= 38;
            break;
          }
          case "cobble":
            t = clamp(0.1 + cell * 0.72 + fb * 0.48, 0, 1);
            detail = tex * 41 + fb * 25 - pit * 31;
            relief *= 0.4 + 1.4 * p3;
            accent = smoothstep(0.41, 0.72, a * 0.7 + f * 0.3) * p4 * clamp(mask + near * 0.5, 0, 1);
            accentR = 75;
            accentG = 88;
            accentB = 42;
            break;
          case "stone":
            t = clamp(0.18 + cell * 0.56 + fb * 0.8, 0, 1);
            detail = tex * 42 + fb * p3 * 40 - (1 - smoothstep(0.005, 0.019, crack)) * p2 * 46 * (1 - mask);
            detail += Math.sin((v * rows * (3 + p4 * 8) + a) * 6.283) * p4 * 12;
            relief *= 0.5 + p3;
            break;
          case "tile":
          case "checker":
            if (T === "tile") t = clamp(0.2 + (cell - 0.5) * p1 * 0.9 + fb * p1 * 0.6, 0, 1);
            else if (p1 > 0) detail += (cell - 0.5) * p1 * 22;
            shapeHeight = mix(0.68 - near * 0.055, 0.12, mask) + fb * 0.004 - near * pit * p3 * 0.136;
            detail += tex * 12 + flake * p1 * 10 - near * pit * p3 * 34;
            shade -= stain * p4 * 22 * (0.42 + near);
            break;
        }
      } else {
        const agg = aggregate(uu, vv),
          agg2 = aggregateDetail(uu, vv),
          pebbles = smoothstep(0.6, 0.79, agg * 0.72 + agg2 * 0.28),
          smallCrack = 1 - smoothstep(0.005, 0.022, crack),
          damp = smoothstep(0.46, 0.82, m * 0.7 + a * 0.3);
        switch (T) {
          case "concrete": {
            const aggregateGrain = smoothstep(0.55, 0.83, agg * 0.33 + agg2 * 0.36 + f * 0.31);
            t = clamp(0.16 + fb * 0.61, 0, 1);
            detail = tex * 29 + (aggregateGrain - 0.15) * p1 * 20 - pit * p2 * 57 - smallCrack * p3 * 35;
            shade -= damp * p4 * 26;
            break;
          }
          case "asphalt":
            detail = tex * 44 + pebbles * p2 * (32 + 27 * agg2) - pit * 19 - (P === "cracked" ? 0 : smallCrack * p3 * 46);
            shade -= stain * p4 * 25;
            break;
          case "road": {
            const k = (y * W + x) * 4,
              // Chips cluster in the aggregate and along cracks. Use periodic
              // material coordinates so the worn patches survive a resolution change.
              chips = 0.32 * a + 0.26 * f + 0.25 * agg2 + 0.17 * agg + pit * 0.12,
              loss = smoothstep(0.79 - p3 * 0.37, 0.89 - p3 * 0.37, chips),
              damage = (1 - loss * Math.min(1, p3 * 2.4)) * (1 - p4 * smallCrack * 0.78),
              abrasion = 1 - p3 * (0.08 + stain * 0.36 + pebbles * 0.16);
            roadPrimary = (roadInk[k] / 255) * damage * abrasion;
            roadSecondary = (roadInk[k + 1] / 255) * damage * abrasion;
            t = 0;
            detail =
              tex * (14 + p2 * 24) + (pebbles - 0.2) * p2 * (17 + 15 * agg2) - pit * 12 - smallCrack * p4 * 25;
            shade -= damp * wear * 18;
            break;
          }
          case "dirt":
            t = clamp(0.15 + fb * p3 * 1.8, 0, 1);
            detail =
              tex * 44 +
              (pebbles > 0.5 - p2 * 0.4 ? pebbles * (22 + agg2 * 30) * p2 : 0) +
              (a - 0.5) * p3 * 28 -
              pit * 16;
            shade -= damp * p4 * 45;
            break;
          case "grass":
          case "leaves": {
            // Actual overlapping blades/leaves, not periodic sinusoidal streaks.
            t = clamp(0.2 + fb * p4 * 1.6, 0, 1);
            detail = tex * 30 - pit * 12 + pebbles * 9;
            break;
          }
          case "flat":
            t = clamp(0.15 + (flatCloud(u, v) - 0.5) * p2 * 1.8, 0, 1);
            detail = tex * p3 * 48 + fb * p4 * 42;
            break;
        }
      }
      if (boardGrain) {
        const courses = Math.max(4, rows * 3),
          py = v * courses + (a - 0.5) * 0.05 + (f - 0.5) * 0.018,
          course = Math.floor(py),
          fy = frac(py),
          row = mod(course, courses);
        const endX = u * 2 + hash2(row, 0, seed + 802),
          board = mod(Math.floor(endX), 2),
          fx = frac(endX);
        const jointWidth = 0.004 + gap * 0.19,
          across = Math.min(fy, 1 - fy),
          end = Math.min(fx, 1 - fx);
        const endWidth = 0.0015 + gap * 0.018,
          pixel = 1 / W;
        const courseSeam = 1 - smoothstep(jointWidth * 0.42, jointWidth + 0.44 * courses * pixel, across);
        const buttSeam = 1 - smoothstep(endWidth * 0.35, endWidth + 0.85 * pixel, end);
        const tone = hash2(board, row, seed + 803),
          knot = hash2(board, row, seed + 804),
          knotY = 0.22 + 0.55 * knot;
        const knotRadius = Math.hypot((fx - 0.26 - knot * 0.38) * 4.4, (fy - knotY) * 0.83);
        const loop = (1 - smoothstep(0.025, 0.26, knotRadius)) * (knot > 0.37 ? 0.1 : 0);
        const fibers = boardGrain(u, v + (a - 0.5) * 0.0032 + loop / courses);
        const grainFrequency = mix(13, 20, tone),
          resolvable = smoothstep(1.3, 3.6, W / (courses * grainFrequency));
        const grainRidges = 0.5 - 0.5 * Math.cos(2 * Math.PI * (fy * grainFrequency + fibers * 0.86 + loop * 12));
        const transfer = 0.36 + 0.64 * smoothstep(0.28, 0.77, cloud(u, v) * 0.55 + fibers * 0.45);
        const imprint = ((grainRidges ** 5 - 0.2) * 0.58 * resolvable + (fibers - 0.5) * 0.42) * transfer;
        const seam = Math.max(courseSeam, buttSeam * 0.66);
        const shoulder =
          smoothstep(jointWidth, jointWidth + 0.018, across) *
          (1 - smoothstep(jointWidth + 0.024, jointWidth + 0.091, across));
        edgeDist = Math.max(0, across - jointWidth);
        edgeFace = 1 - seam;
        edgeScale = courses;
        mask = seam * 0.32;
        t = clamp(0.2 + (tone - 0.5) * 0.21 + fb * 0.48, 0, 1);
        detail = detail * 0.62 + imprint * (14 + p1 * 14) - loop * 28;
        shade += shoulder * 4 - courseSeam * 19 - buttSeam * 9;
        shapeHeight =
          0.52 +
          (tone - 0.5) * 0.037 +
          fb * 0.023 +
          imprint * (0.025 + p1 * 0.033) -
          pit * p2 * 0.045 -
          seam * 0.12 +
          shoulder * 0.019;
      } else if (T === "concrete" && P === "slabs") {
        const nx = Math.max(2, cols),
          ny = Math.max(2, rows),
          px = u * nx + (a - 0.5) * 0.016,
          py = v * ny + (f - 0.5) * 0.017;
        const fx = frac(px),
          fy = frac(py),
          edge = Math.min(fx, 1 - fx, fy, 1 - fy);
        const width = 0.009 + gap * 0.3,
          bevel = width + 0.032 + pit * p2 * 0.022,
          seam = 1 - smoothstep(width * 0.45, bevel, edge);
        const cell = hash2(mod(Math.floor(px), nx), mod(Math.floor(py), ny), seed + 802);
        edgeDist = Math.max(0, edge - width);
        edgeFace = 1 - seam;
        edgeScale = Math.max(nx, ny);
        mask = seam * 0.58;
        t = clamp(0.2 + (cell - 0.5) * 0.15 + fb * 0.61, 0, 1);
        shade -= seam * 15;
        shapeHeight = 0.54 + (cell - 0.5) * 0.035 + detail * 0.0013 - seam * 0.21;
      }
      if (mineralStones) {
        const stone = mineralStones(u + wx * 0.015, v + wy * 0.015),
          distance = stone.distance + (f - 0.5) * 0.24 + (q - 0.5) * 0.12;
        const cover = 1 - smoothstep(0.76, 1.1, distance),
          shoulder = 1 - smoothstep(1, 1.37, distance);
        const crest = cover * (0.33 + 0.67 * Math.sqrt(Math.max(0, 1 - distance)));
        const contact = shoulder * (1 - cover),
          colorContrast = exposedAggregate ? 41 : coarseAsphalt ? 12 + p2 * 39 : 32;
        const smallCrack = 1 - smoothstep(0.005, 0.022, crack),
          localGrit = tex * (exposedAggregate ? 21 : 32);
        detail =
          localGrit - pit * (exposedAggregate ? p2 * 41 : 18) - smallCrack * p3 * (exposedAggregate ? 18 : 24);
        detail += cover * ((stone.tone - 0.51) * colorContrast + 8) + crest * 9 - contact * 12;
        t = clamp(t + cover * (stone.tone - 0.45) * 0.48, 0, 1);
        shapeHeight =
          (exposedAggregate ? 0.45 : coarseAsphalt ? 0.42 : 0.4) +
          crest * stone.rise * (exposedAggregate ? 0.18 : coarseAsphalt ? 0.05 + 0.19 * p2 : 0.23) +
          tex * 0.041 -
          contact * 0.022 -
          pit * 0.018;
        if (exposedAggregate) advancedRough = 0.86 - cover * (0.19 + stone.tone * 0.09) + contact * 0.035;
      }
      if (T === "asphalt" && P === "patches") {
        // Saw-cut repairs and narrow trenches, chipped along the aggregate.
        const px = u + wx * 0.008,
          py = v + wy * 0.008,
          row = Math.floor(py * 4),
          band = mod(row, 4),
          across = px * 3 + hash2(band, 0, seed + 721),
          col = mod(Math.floor(across), 3),
          size = hash2(col, band, seed + 923),
          offset = (hash2(col, band, seed + 491) - 0.5) * 0.34,
          box = Math.max((Math.abs(frac(across) - 0.5) - 0.14 - size * 0.3) / 3,
            (Math.abs(frac(py * 4) - 0.5 + offset) - 0.28 + size * 0.17) / 4),
          trench = Math.max(Math.abs(frac(px + seed * 0.017) - 0.5) - 0.043,
            Math.abs(frac(py + seed * 0.023) - 0.5) - 0.38),
          cut = Math.min(size < 0.45 ? 1 : box, trench) + (f - 0.5) * 0.011 + (q - 0.5) * 0.006,
          border = 1 - smoothstep(0.001, 0.006, Math.abs(cut)),
          patchMask = 1 - smoothstep(-0.003, 0.003, cut);
        t = clamp(0.16 + patchMask * 0.58 + fb * 0.36, 0, 1);
        detail -= border * 37;
        shapeHeight = 0.44 + patchMask * 0.1 - border * 0.1 + tex * 0.05;
      }
      if (T === "asphalt" && P === "cracked") {
        const joint = patternCell(T, "random", uu + (f - 0.5) * 0.004, vv + (a - 0.5) * 0.012, 8, 8, seed, 0),
          stress = smoothstep(0.3, 0.63, m * 0.6 + a * 0.28 + f * 0.12),
          width = (0.009 + 0.029 * p3) * (0.3 + stress),
          fissure = (1 - smoothstep(width * 0.22, width, joint.ex)) * stress;
        detail -= fissure * 69;
        shapeHeight = 0.5 - fissure * 0.24 + tex * 0.09;
      }
      if (T === "dirt" && P === "cracked") {
        const poly = patternCell(T, "random", u + wx * 0.016, v + wy * 0.016, 10, 10, seed, 0),
          cr = 1 - smoothstep(0.012, 0.048, poly.ex);
        detail -= cr * 78;
        shapeHeight = 0.5 - cr * 0.32 + tex * 0.09;
      }
      if (T === "dirt" && P === "furrows") {
        const wave = 0.5 + 0.5 * Math.cos((v * 10 + wx * 0.32) * Math.PI * 2);
        detail += (wave - 0.5) * 75;
        shapeHeight = 0.24 + wave * 0.42 + tex * 0.08;
      }
      if (T === "flat" && P !== "classic") {
        t = flatProfile
          ? flatProfile[x]
          : clamp(0.5 + 0.47 * Math.sin(2 * Math.PI * (u + v) * Math.round(1 + p1 * 5) + cloud(u, v) * 7), 0, 1);
        t = clamp(0.5 + (t - 0.5) * (0.44 + p2 * 1.6), 0, 1);
      }
      const manufactured =
        (T === "metal" && P === "polished") || T === "plastic" || T === "mechanical" || T === "fence";
      shade +=
        detail +
        relief +
        (manufactured
          ? fb * wear * 24 + tex * grain * 6
          : T === "glass"
            ? fb * wear * 4 + tex * grain * 5
            : fb * wear * 44 + tex * grain * 25);
      let r = mix(mix(base[0], alt[0], t) + shade, joint[0] + detail * 0.38 + tex * 18, mask),
        gg = mix(mix(base[1], alt[1], t) + shade, joint[1] + detail * 0.38 + tex * 18, mask),
        b = mix(mix(base[2], alt[2], t) + shade, joint[2] + detail * 0.38 + tex * 18, mask);
      if (accent) {
        r = mix(r, accentR, accent);
        gg = mix(gg, accentG, accent);
        b = mix(b, accentB, accent);
      }
      if (panel) {
        const tint = surfaceRGB;
        r = mix(tint[0] + shade, joint[0] + detail * 0.38 + tex * 18, mask);
        gg = mix(tint[1] + shade, joint[1] + detail * 0.38 + tex * 18, mask);
        b = mix(tint[2] + shade, joint[2] + detail * 0.38 + tex * 18, mask);
      } else if (surfaceRGB) {
        [r, gg, b] = surfaceRGB;
      }
      let opacity = advancedAlpha,
        terrainCover = 0;
      if (decalInk) {
        const i = (y * W + x) * 4;
        opacity = decalInk[i + 3] / 255;
        r = decalInk[i] + tex * grain * 25;
        gg = decalInk[i + 1] + tex * grain * 25;
        b = decalInk[i + 2] + tex * grain * 25;
        shapeHeight = 0.5 + opacity * decalFinish.depth[y * W + x];
        advancedRough = decalFinish.rough[y * W + x];
      }
      if (T === "road") {
        const col = clamp(roadPrimary + roadSecondary, 0, 1),
          paintShade = tex * (20 + grain * 16) + fb * wear * 34 - stain * p3 * 23 - pit * p3 * 52,
          primary = roadPrimary / Math.max(roadPrimary + roadSecondary, 1e-6),
          blend = cutout ? 1 : col;
        r = mix(r, mix(joint[0], alt[0], primary) + paintShade, blend);
        gg = mix(gg, mix(joint[1], alt[1], primary) + paintShade, blend);
        b = mix(b, mix(joint[2], alt[2], primary) + paintShade, blend);
        if (cutout) opacity = col;
      }
      const terrainIndex = (y - startRow) * W + x;
      if (terrain) {
        const k = terrainIndex,
          leaf = T === "leaves";
        terrainCover = terrain.coverage[k] / 255;
        const tone = terrain.tone[k] / 255,
          local = terrain.shade[k] - 128;
        const surfaceNoise = tex * (leaf ? 17 : 7);
        const transmitted = (terrain.transmission?.[k] ?? 0) / 255;
        const fg = [
          mix(base[0], alt[0], tone) + local + surfaceNoise + transmitted * 32,
          mix(base[1], alt[1], tone) + local + surfaceNoise + transmitted * 43,
          mix(base[2], alt[2], tone) + local + surfaceNoise + transmitted * 11,
        ];
        const shadow = leaf ? terrain.shadow[k] * 0.14 : 0;
        const bg = [
            joint[0] + shade * 0.58 - shadow,
            joint[1] + shade * 0.58 - shadow,
            joint[2] + shade * 0.58 - shadow,
          ],
          coverage = cutout ? 1 : terrainCover;
        r = mix(bg[0], fg[0], coverage);
        gg = mix(bg[1], fg[1], coverage);
        b = mix(bg[2], fg[2], coverage);
        if (cutout) opacity = terrainCover;
      }
      if (foliageInk) {
        const j = (y * W + x) * 4;
        opacity = foliageInk[j + 3] / 255;
        const tint = tex * grain * 24 + fb * wear * 20;
        r = foliageInk[j] + tint;
        gg = foliageInk[j + 1] + tint;
        b = foliageInk[j + 2] + tint;
      }
      let height = patterned
        ? mix(0.68, 0.12, mask) + detail * 0.004 + fb * 0.055
        : 0.47 + detail * 0.0045 + fb * 0.12;
      if (roofHeight !== null) height = roofHeight;
      if (shapeHeight !== null) height = shapeHeight;
      if (T === "flat") height = 0.5 + detail * 0.005;
      if (T === "road")
        height = cutout
          ? 0.49 + 0.04 * (roadPrimary + roadSecondary) + tex * 0.018
          : 0.42 + detail * 0.003 + (roadPrimary + roadSecondary) * 0.018;
      if (terrain) height = mix(0.32 + tex * 0.065, terrain.relief[terrainIndex] / 255, terrainCover);
      if (foliageInk) {
        const light = (r * 0.26 + gg * 0.64 + b * 0.1) / 255;
        height = mix(0.5, 0.528 + (light - 0.36) * 0.038 + tex * 0.009, opacity);
        if (plant) {
          const j = (y * W + x) * 4;
          height = 0.5 + opacity * (plant[j + 3] ? (plant[j] / 255 - 0.5) * 1.65 : 0.08 + (light - 0.36) * 0.38);
        }
      }
      if (!architecture) {
        height = (height - 0.5) * calibration.relief;
        microHeight *= calibration.relief;
      }
      let materialID = semantic?.id ?? (mask > 0.55 ? 2 : accent > 0.36 ? 3 : 1),
        metallic =
          semantic?.metallic ??
          (T === "metal" || T === "fence" || T === "mechanical" || (T === "decal" && P === "metalSign")
            ? (1 - mask) * (1 - accent)
            : 0),
        thickness =
          semantic?.thickness ??
          fabricThickness ??
          (["foliage", "grass", "leaves"].includes(T)
            ? 0.12 + opacity * 0.33
            : T === "glass"
              ? 0.18
              : T === "decal"
                ? 0.06
                : 1);
      if (T === "grass") thickness = mix(cutout ? 0 : 1, terrain.thickness[terrainIndex] / 255, terrainCover);
      if (T === "road" && roadPrimary + roadSecondary > 0.5) materialID = 6;
      if (terrain && terrainCover > 0.5) materialID = 7;
      if (foliageInk) materialID = 7;
      if (metallic > 0.55 && !semantic) materialID = 8;
      if (emission > 0.18) materialID = 9;
      // Suppress the generic grain pass where the finish already supplies its own texture.
      const finishNoise = semantic
        ? 1 - Math.max(semantic.fittings || 0, metallic * 0.86, semantic.id === 4 ? 0.88 : 0)
        : T === "metal"
          ? mix(P === "polished" ? 0.05 : 0.18, 1, accent)
          : manufactured
            ? T === "plastic"
              ? 0.08
              : 0.16
            : T === "glass" || T === "marble"
              ? 0.14
              : T === "tile" || T === "checker"
                ? mix(0.16, 1, mask)
                : 1;
      let rough = clamp(
        (advancedRough ?? roughBase) +
          (tex * 0.2 + fb * 0.12) * finishNoise +
          mask * 0.14 +
          accent * 0.12 -
          (roadPrimary + roadSecondary) * 0.16,
        0,
        1,
      );
      if (plant) {
        const j = (y * W + x) * 4;
        if (plant[j + 3]) {
          rough = plant[j + 1] / 255 + tex * 0.034;
          thickness = plant[j + 2] / 255;
        }
      }
      const k = (y - startRow) * W + x;
      if (surface) {
        if (surface.paneTiltX) {
          const coverage = semantic ? semantic.paneCoverage : 1 - mask;
          if (coverage > 0) {
            const key = semantic ? semantic.paneKey : paneKey;
            const tile = semantic ? Math.floor(u * cols) + cols * Math.floor(v * rows) : 0;
            const angle = hash2(key, tile, seed + 1747) * Math.PI * 2;
            const slope = paneTilt * coverage * (0.28 + 0.72 * hash2(key, tile, seed + 1801));
            surface.paneTiltX[k] = Math.round(slope * Math.cos(angle));
            surface.paneTiltY[k] = Math.round(slope * Math.sin(angle));
          }
        }
        if (surface.glazing) {
          const reflectivity = semantic ? semantic.glazing ?? 0 : 0.48 * (1 - mask);
          surface.glazing[k] = Math.round(255 * clamp(reflectivity, 0, 1));
        }
        if (surface.contactShadow)
          surface.contactShadow[k] = plant ? plantContact(x, y) : Math.round(255 * (semantic?.contact ?? 0));
        if (surface.thickness) surface.thickness[k] = Math.round(clamp(thickness, 0, 1) * 255);
      }
      const fitting = semantic?.fittingHeight ?? 0;
      if (checkpoint) {
        saveLayerPixel(checkpoint.base, k, r, gg, b, height, rough, metallic, emission, materialID);
        const c = checkpoint.context, j = k * 7;
        c[j] = opacity;
        c[j + 1] = mask;
        c[j + 2] = edgeFace;
        c[j + 3] = edgeDist;
        c[j + 4] = edgeScale;
        c[j + 5] = microHeight;
        c[j + 6] = fitting;
      }
      composite(k, x, y, u, v, wx, uu, vv, f, pix, opacity, mask, edgeFace, edgeDist, edgeScale,
        microHeight, fitting, r, gg, b, height, rough, metallic, emission, materialID);
    }
  if (checkpoint && !reuse) {
    // Worker result buffers are transferred to the UI. Keep independent copies.
    for (const name of ["glazing", "contactShadow", "thickness", "glassCutout", "paneTiltX", "paneTiltY"])
      if (surface[name]) checkpoint.fixed[name] = surface[name].slice();
  }
  return rgba;

  function composite(k, x, y, u, v, wx, uu, vv, f, pix, opacity, mask, edgeFace, edgeDist, edgeScale,
    microHeight, fitting, r, gg, b, height, rough, metallic, emission, materialID) {
    for (let index = firstLayer; index < layerFns.length; index++) {
      if (checkpoint?.prefix && index === checkpoint.target && index !== checkpoint.start)
        saveLayerPixel(checkpoint.prefix, k, r, gg, b, height, rough, metallic, emission, materialID);
      const z = layerFns[index];
      if (!z) continue;
      // Empty marks leave only blendChannel's input clamp. Avoid sampling
      // three noise fields and any geometry mask across the unmarked area.
      if (z.marks && !z.marks[y * W + x]) {
        r = clamp(r, 0, 255);
        gg = clamp(gg, 0, 255);
        b = clamp(b, 0, 255);
        continue;
      }
      const {
          l,
          n,
          n2,
          wide,
          dx,
          dy,
          color,
          op,
          s,
          coverage,
          soft,
          detail: layerDetail,
          marks,
          patch,
          depthAtZero,
          depthAtOne,
        } = z,
        A = n(uu, vv),
        Q = n2(uu, vv),
        H = wide(u, v),
        threshold = 0.84 - coverage * 0.64,
        softness = 0.025 + soft * 0.25;
      let alpha = 0,
        shift = 0;
      const natural = A * 0.56 + Q * 0.28 + H * 0.16 + (Q - H) * (layerDetail - 0.5) * 0.24;
      const cov = (z) => smoothstep(threshold, threshold + softness, z);
      switch (l.type) {
        case "gradient": {
          const angle = (l.angle * Math.PI) / 180,
            cs = Math.cos(angle),
            sn = Math.sin(angle);
          let D =
            l.gradientMode === "linear"
              ? clamp(0.5 + (u - 0.5) * cs + (v - 0.5) * sn, 0, 1)
              : (1 - Math.cos(2 * Math.PI * ((u * dx) / 3 + (v * dy) / 3) * Math.max(1, s))) * 0.5; // periodic mode uses integer direction below
          if (l.gradientMode !== "linear")
            D = (1 - Math.cos(2 * Math.PI * (u * dx + v * dy) * Math.max(1, Math.round(s / 3)))) * 0.5;
          alpha = op * cov(D);
          break;
        }
        case "noise":
          alpha = op * mix(0.2, 1, coverage);
          shift = (A - 0.5) * 138 + (Q - 0.5) * 65;
          break;
        case "stains":
          alpha = cov(natural) * op;
          shift = (Q - 0.5) * 25;
          break;
        case "scratches": {
          if (marks) break;
          const line = frac((u * dx + v * dy) * Math.max(1, Math.round(s / 3)) + Q * 0.1);
          alpha = (1 - smoothstep(0.006, 0.009 + soft * 0.036, Math.min(line, 1 - line))) * cov(H) * op;
          break;
        }
        case "moss":
          alpha = cov(natural) * op * (patterned ? 0.53 + 0.47 * mask : 1);
          shift = (Q - 0.5) * 61;
          break;
        case "cracks":
          alpha = (1 - smoothstep(0.004, 0.007 + soft * 0.035, Math.abs(A - 0.5))) * cov(H) * op;
          break;
        case "rust":
          alpha = cov(natural) * op;
          shift = (Q - 0.5) * 91 - (f - 0.5) * 23;
          break;
        case "dust":
          alpha = cov(A * 0.44 + Q * 0.56) * op;
          break;
        case "speckles":
          alpha = cov(Q) * op;
          shift = (pix - 0.5) * 32;
          break;
        case "peel":
          alpha = cov(A * 0.44 + Q * 0.56) * op;
          shift = (f - 0.5) * 38;
          break;
        case "edge": {
          const width = (0.012 + (s / 48) * 0.14) * (0.52 + Q * 0.94),
            wearBand = edgeFace * (1 - smoothstep(width * (0.12 + 0.6 * (1 - soft)), width, edgeDist)),
            geometry = edgeSample
              ? edgeSample(
                  u,
                  v,
                  Math.max(0.004, Math.min(T === "window" || T === "door" ? 0.022 : 0.05, width / edgeScale)),
                  soft,
                  opacity,
                )
              : 0;
          // Coverage controls the gaps along the actual edge, never its location.
          const patch =
            coverage <= 0
              ? 0
              : coverage >= 0.995
                ? 1
                : smoothstep(0.73 - coverage * 0.62, 0.88 - coverage * 0.62, A * 0.65 + Q * 0.35);
          alpha = op * Math.max(wearBand, geometry) * patch;
          break;
        }
        case "water": {
          let streak = vertical(u + wx * 0.009, v) * 0.7 + A * 0.3;
          alpha = cov(streak) * op;
          shift = (Q - 0.5) * 20;
          break;
        }
        case "gravel":
          alpha = cov(Q * 0.65 + A * 0.35) * op;
          shift = (Q - 0.5) * 70;
          break;
      }
      if (marks)
        alpha = (marks[y * W + x] / 255) * op * (l.type === "moss" && patterned ? 0.53 + 0.47 * mask : 1);
      if (patch) {
        const distance = Math.hypot(u - patch.x, v - patch.y) / patch.radius;
        alpha *= 1 - smoothstep(1 - patch.fade, 1, distance);
      }
      if (z.geometryMask) alpha *= z.geometryMask(u, v);
      if (
        surface?.materialId &&
        alpha > 0.5 &&
        ["rust", "moss", "dust", "gravel", "peel", "stains"].includes(l.type)
      )
        materialID = 16 + Math.min(7, index);
      if (["rust", "moss", "dust", "peel", "stains"].includes(l.type)) {
        metallic *= 1 - alpha;
        emission *= 1 - alpha * 0.8;
      }
      if (surface) {
        height += alpha * mix(depthAtZero, depthAtOne, l.type === "noise" ? A : Q);
        if (l.type === "water") rough -= alpha * 0.24;
        else if (["rust", "moss", "dust", "gravel", "peel"].includes(l.type)) rough += alpha * 0.19;
        else if (l.type === "edge") rough -= alpha * 0.16;
      }
      r = blendChannel(r, color[0] + shift, l.blend, alpha);
      gg = blendChannel(gg, color[1] + shift, l.blend, alpha);
      b = blendChannel(b, color[2] + shift, l.blend, alpha);
    }
    if (surface) {
      surface.height[k] = clamp(0.5 + height / heightRange, 0, 1);
      if (surface.microHeight) surface.microHeight[k] = microHeight / heightRange;
      if (surface.fittingHeight) surface.fittingHeight[k] = fitting / heightRange;
      surface.roughness[k] = clamp(rough, 0, 1);
      if (surface.materialId) {
        surface.materialId[k] = opacity > 0.02 ? materialID : 0;
        surface.metallic[k] = Math.round(clamp(metallic, 0, 1) * 255);
        surface.emission[k] = Math.round(clamp(emission, 0, 1) * 255);
      }
    }
    const i = k * 4;
    rgba[i] = r;
    rgba[i + 1] = gg;
    rgba[i + 2] = b;
    rgba[i + 3] = Math.round(opacity * 255);
  }
}
