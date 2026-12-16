"use strict";

function leafProfile(kind, t) {
  const a = 2 * t - 1,
    k = Math.max(0, 1 - a * a);
  switch (kind) {
    case "lance":
      return Math.pow(k, 1.25) * (0.77 + 0.23 * (1 - t));
    case "birch":
      return Math.pow(k, 0.9) * (0.78 + 0.32 * (1 - t)) * (0.93 + 0.07 * Math.cos(t * Math.PI * 32));
    case "oak":
      return Math.pow(k, 0.6) * (0.74 + 0.26 * Math.cos((t - 0.19) * Math.PI * 10));
    case "maple": {
      const pts = [
        [0, 0],
        [0.12, 0.42],
        [0.31, 0.79],
        [0.33, 0.44],
        [0.55, 1],
        [0.58, 0.36],
        [0.79, 0.44],
        [0.9, 0.23],
        [1, 0],
      ];
      for (let i = 1; i < pts.length; i++)
        if (t <= pts[i][0])
          return mix(pts[i - 1][1], pts[i][1], (t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
      return 0;
    }
    case "ginkgo":
      return Math.pow(t, 0.85) * Math.pow(Math.max(0, 1 - t), 0.14) * 1.48;
    case "heart":
      return Math.pow(k, 0.68) * (0.81 + 0.35 * (1 - t));
    case "needle":
      return Math.pow(k, 0.28) * (1 - 0.45 * t);
    default:
      return Math.pow(k, 0.82);
  }
}

const grassStyles = {
  natural: {
    label: "Natural turf",
    grids: [99, 67],
    length: [1, 1],
    width: 1,
    curl: 1,
    contrast: 1,
    relief: 1,
    exposure: [0.42, 0.54],
    clumping: 0,
    alignment: 1,
  },
  fine: {
    label: "Fine lawn",
    grids: [146, 103],
    length: [0.98, 0.95],
    width: 0.87,
    curl: 0.52,
    contrast: 0.82,
    relief: 0.55,
    exposure: [0.38, 0.49],
    clumping: 0,
    alignment: 0.9,
  },
  coarse: {
    label: "Broad-blade turf",
    grids: [88, 61],
    length: [1, 1],
    width: 1.78,
    curl: 0.77,
    contrast: 1.15,
    relief: 1.15,
    exposure: [0.38, 0.51],
    clumping: 0.12,
    alignment: 1.08,
    rounded: true,
  },
  meadow: {
    label: "Meadow grass",
    grids: [91, 55],
    length: [1.07, 1.24],
    width: 1.07,
    curl: 1.62,
    contrast: 1.12,
    relief: 1.46,
    exposure: [0.44, 0.66],
    clumping: 0.32,
    alignment: 0.67,
  },
};

// Overhead turf with a continuous mat of short growth and scattered oblique tips.
function makeGrassTerrain(g, W, startRow = 0, endRow = W) {
  const [density, spread, bare, variation, width, lean, detail, shadows, depth, scatter] = detailDefaults(
    "grass",
  ).map((value, i) => (g.detail?.[i] ?? value) / 100);
  const coverage = new Uint8Array(W * (endRow - startRow)),
    tone = new Uint8Array(W * (endRow - startRow)),
    shade = new Uint8Array(W * (endRow - startRow)),
    relief = new Uint8Array(W * (endRow - startRow));
  const thickness = new Uint8Array(W * (endRow - startRow)),
    transmission = scatter ? new Uint8Array(W * (endRow - startRow)) : null;
  const lightSize = Math.min(W, 160),
    occlusion = shadows ? new Float32Array(lightSize * lightSize) : null;
  const pattern = g.surfacePattern || "classic",
    clustered = pattern === "tufts",
    sparse = pattern === "patchy",
    wind = pattern === "wind";
  const style = Object.hasOwn(grassStyles, g.grassStyle) ? grassStyles[g.grassStyle] : grassStyles.natural;
  const seed = g.seed,
    patches = periodicField(seed + 381, clustered ? 11 : 5),
    growth = periodicField(seed + 847, 23, 23);
  const grainSize = Math.min(145, Math.max(16, Math.floor(W * 0.64)));
  const grain = periodicField(seed + 547, grainSize, grainSize),
    flow = periodicField(seed + 973, 9, 9);
  // Let bare soil thin sparse growth without pushing every clump outside the habitat range.
  const threshold = sparse
    ? mix(0.91, 0.12, density) + bare * density * 0.64
    : 0.88 - density * 0.91 + bare * 0.78 + (clustered ? 0.009 : -0.07);
  const closedMat = sparse || clustered ? 0 : smoothstep(0.84, 1, density) * (1 - smoothstep(0, 0.12, bare));
  const habitat = (u, v) =>
    patches(u, v) * (sparse ? 0.79 : clustered ? 0.68 : 0.53) +
    growth(u, v) * (sparse ? 0.21 : clustered ? 0.32 : 0.47);
  for (let y = startRow; y < endRow; y++)
    for (let x = 0; x < W; x++) {
      const i = (y - startRow) * W + x,
        u = (x + 0.5) / W,
        v = (y + 0.5) / W,
        mid = growth(u, v) - 0.5,
        micro = grain(u, v) - 0.5;
      const field = habitat(u, v),
        mat =
          mix(smoothstep(-0.07, 0.2, field - threshold + micro * 0.055), 1, closedMat) *
          (sparse ? smoothstep(0, 0.15, density) * (1 - smoothstep(0.85, 1, bare)) : 1);
      coverage[i] = Math.round(mat * 255);
      tone[i] = Math.round(255 * clamp(0.61 + (field - 0.48) * variation * 0.58 + mid * variation * 0.18, 0, 1));
      shade[i] = Math.round(118 + (field - 0.5) * (17 + variation * 15) + mid * 10 + micro * 6);
      relief[i] = Math.round(124 + mid * 12 + micro * 2);
      thickness[i] = Math.round(146 + field * 57);
    }

  const azimuth = hash2(2, 7, seed) * Math.PI * 2,
    sun = Math.cos(azimuth),
    wear = (g.wear ?? 45) / 100;
  // Short shaded growth fills the gaps. Taller blades catch light along an
  // off-center fold and overlap independently without a shared radial origin.
  const reliefScale = style.relief * depth * 2;
  for (const pass of detail > 0 ? [0, 2, 1] : [0, 1]) {
    const extra = pass === 2,
      tall = pass === 1,
      tier = tall ? 1 : 0;
    const grid = Math.round(style.grids[tier] * (tall && !wind ? 0.77 : 1)) + (extra ? 12 : 0),
      spacing = W / grid,
      salt = extra ? 1291 : tall ? 1807 : 541;
    const peak = style.rounded ? 0.66 : 0.59;
    for (let row = 0; row < grid; row++)
      for (let col = 0; col < grid; col++) {
        const rand = (k) => hash2(col, row, seed + salt + k * 157);
        const cx = (col + rand(1)) * spacing,
          cy = (row + rand(2)) * spacing,
          u = cx / W,
          v = cy / W,
          field = habitat(u, v);
        const growing =
          smoothstep(-0.1, 0.18, field - threshold) *
          (sparse ? smoothstep(0, 0.15, density) * (1 - smoothstep(0.85, 1, bare)) : 1);
        const pocket = 1 + style.clumping * (growth(u, v) - 0.5) * 2;
        const frequency = tall ? mix(0.19, 0.84, density) : mix(0.24, 0.97, density) * (extra ? detail : 1);
        if (rand(0) > frequency * growing) continue;
        const heading = flow(u, v),
          turn = wind ? azimuth + (heading - 0.5) * 1.46 : azimuth + (heading - 0.5) * 5.4;
        // Upper blades share local wind direction, with shorter undergrowth crossing beneath.
        const tuft = tall && !wind;
        const angle =
          turn +
          (rand(3) - 0.5) * mix(wind ? 3.15 : 4.25, wind ? 1.12 : 2.45, lean) * style.alignment * (tuft ? 0.53 : 1) +
          (rand(4) < (wind || tuft ? 0.09 : 0.24) ? Math.PI : 0);
        const dx = Math.cos(angle),
          dy = Math.sin(angle);
        const length =
          spacing * (0.61 + spread * 0.75) * mix(0.43, tall ? 1.46 : 1.25, rand(5)) * style.length[tier] * pocket * (tuft ? 1.48 : 1);
        const breadth =
          spacing * (0.059 + width * 0.131) * mix(0.6, 1.4, rand(6)) * style.width * (extra ? 0.82 : tuft ? 1.32 : 1);
        const curl = length * (rand(7) - 0.5) * (0.38 + lean * 0.71) * style.curl;
        if (tall && occlusion) {
          // Accumulate canopy occlusion independently of the blade raster and its order.
          const unit = lightSize / W,
            sx = (cx + length * (0.2 * dx + 0.26)) * unit,
            sy = (cy + length * (0.2 * dy + 0.18)) * unit;
          const radius = Math.max(1.25, spacing * unit * 1.22 + length * unit * 0.48),
            extent = Math.ceil(radius);
          const strength = growing * mix(0.28, 0.49, rand(12));
          for (let oy = Math.floor(sy) - extent; oy <= Math.floor(sy) + extent; oy++)
            for (let ox = Math.floor(sx) - extent; ox <= Math.floor(sx) + extent; ox++) {
              const rx = (ox + 0.5 - sx) / radius,
                ry = (oy + 0.5 - sy) / radius,
                core = Math.max(0, 1 - rx * rx - ry * ry);
              occlusion[mod(oy, lightSize) * lightSize + mod(ox, lightSize)] += strength * core * core;
            }
        }
        const reach = breadth + Math.abs(curl) + 1.15,
          boundX = Math.ceil(Math.abs(dx) * length * 0.5 + Math.abs(dy) * reach + 1),
          boundY = Math.ceil(Math.abs(dy) * length * 0.5 + Math.abs(dx) * reach + 1);
        // Keep the complete shadow field above, but rasterize only this worker's rows.
        if (
          (cy + boundY + 1 < startRow && cy - boundY - 1 >= 0) ||
          (cy - boundY - 1 >= endRow && cy + boundY + 1 < W)
        )
          continue;
        const faded = tall && rand(11) < wear * 0.13,
          face = rand(9),
          fold = 0.24 + 0.3 * face,
          slope = dx * 0.61 - dy * sun * 0.39;
        const color =
          255 *
          clamp(
            (tall ? 0.5 : 0.59) +
              (field - 0.5) * variation * 0.61 +
              (rand(8) - 0.5) * (0.11 + variation * 0.57) -
              (faded ? 0.16 : 0),
            0,
            1,
          );
        const light = (tuft ? 99 : tall ? 111 : 105) + face * (tuft ? 45 : tall ? 26 : 23) + (faded ? 6 : 0),
          ink = (tall ? mix(0.56, 0.87, rand(10)) : mix(0.5, 0.77, rand(10))) * growing;
        const backlight = 0.38 + 0.62 * smoothstep(-0.4, 0.85, -dx * 0.8 - dy * 0.6);
        const y0 = Math.floor(cy) - boundY,
          x0 = Math.floor(cx) - boundX;
        for (let y = y0; y <= y0 + 2 * boundY; y++) {
          const rowIndex = mod(y, W);
          if (rowIndex < startRow || rowIndex >= endRow) continue;
          for (let x = x0; x <= x0 + 2 * boundX; x++) {
            const px = x + 0.5 - cx,
              py = y + 0.5 - cy,
              t = (px * dx + py * dy) / length + 0.5;
            if (t < -0.6 / length || t > 1 + 0.6 / length) continue;
            const s = clamp(t, 0, 1),
              cross = -px * dy + py * dx - curl * s * s * s;
            const half = breadth * mix(0.48, 1, smoothstep(0.05, 0.56, s)) * (1 - 0.95 * smoothstep(peak, 1, s));
            const distance = Math.max(Math.abs(cross) - half, -t * length, (t - 1) * length);
            if (distance > 0.76) continue;
            const rise = smoothstep(0.06, style.exposure[tier], s),
              alpha = (1 - smoothstep(-0.39, 0.58, distance)) * ink * rise;
            const i = (rowIndex - startRow) * W + mod(x, W);
            if (tall && coverage[i] > 128)
              shade[i] = Math.round(shade[i] - 4 * growing * rise * (1 - smoothstep(0.15, 0.76, distance)));
            if (alpha < 0.025) continue;
            const across = clamp(0.5 + cross / Math.max(0.7, 2 * half), 0, 1),
              ridge = 1 - smoothstep(0.08, 0.57, Math.abs(across - fold));
            const lit = light - 9 * (1 - rise) + s * 10 + ridge * (tuft ? 24 : tall ? 15 : 8) + (across - 0.5) * slope * 17;
            const next = alpha + (coverage[i] / 255) * (1 - alpha),
              weight = alpha / next;
            const thinness = (0.24 + 0.52 * smoothstep(0.3, 0.96, s) + 0.24 * (1 - ridge)) * (faded ? 0.78 : 1);
            coverage[i] = Math.round(next * 255);
            tone[i] = Math.round(mix(tone[i], color, weight));
            shade[i] = Math.round(mix(shade[i], mix(118, lit, style.contrast), weight));
            relief[i] = Math.round(
              mix(relief[i], 124 + ((tall ? 4 : -2) + ridge * 8 + rise * 14) * reliefScale, weight),
            );
            thickness[i] = Math.round(mix(thickness[i], 103 - 68 * thinness, weight));
            if (transmission)
              transmission[i] = Math.round(
                mix(transmission[i], 255 * thinness * backlight * scatter * (tall ? 1 : 0.49), weight),
              );
          }
        }
      }
  }
  if (occlusion) {
    // Two wrapped blur passes approximate the penumbra without blurring albedo.
    const soft = blurField(blurField(occlusion, lightSize, lightSize, 2), lightSize, lightSize, 2);
    for (let y = startRow; y < endRow; y++)
      for (let x = 0; x < W; x++) {
        const px = ((x + 0.5) * lightSize) / W - 0.5,
          py = ((y + 0.5) * lightSize) / W - 0.5,
          ix = Math.floor(px),
          iy = Math.floor(py);
        const a = mod(iy, lightSize) * lightSize,
          b = mod(iy + 1, lightSize) * lightSize,
          c = mod(ix, lightSize),
          d = mod(ix + 1, lightSize);
        const density = mix(
          mix(soft[a + c], soft[a + d], frac(px)),
          mix(soft[b + c], soft[b + d], frac(px)),
          frac(py),
        );
        const k = (y - startRow) * W + x,
          canopy = smoothstep(0.08, 0.72, coverage[k] / 255),
          lightness = mix(1, 0.52, smoothstep(123, 157, shade[k]));
        const strength = (1 - Math.exp(-density * 1.27)) * shadows * canopy * lightness;
        shade[k] = Math.round(shade[k] * (1 - strength * 0.17));
      }
  }
  return { coverage, tone, shade, relief, thickness, transmission };
}

function makeTerrainStamps(g, W) {
  if (g.type === "grass") return makeGrassTerrain(g, W);
  const [density, size, detail, variation, width, bend] = detailDefaults("leaves").map(
      (v, i) => (g.detail?.[i] ?? v) / 100,
    ),
    wear = g.wear / 100;
  const coverage = new Uint8Array(W * W),
    tone = new Uint8Array(W * W),
    shade = new Uint8Array(W * W),
    relief = new Uint8Array(W * W),
    shadow = new Uint8Array(W * W);
  const grid = Math.round(11 + 22 * density),
    seed = g.seed,
    pattern = g.surfacePattern || "classic",
    patches = periodicField(seed + 381, 5, 5);
  const types = ["oval", "lance", "birch", "oak", "maple", "ginkgo", "heart", "needle"],
    shapeWidths = { lance: 0.58, needle: 0.16, maple: 1.28, ginkgo: 1.23, heart: 1.12 };
  const weather = periodicField(seed + 617, Math.max(12, grid * 3), Math.max(12, grid * 3));
  function stamp(cx, cy, angle, kind, rand, lengthFactor = 1) {
    const needle = kind === "needle",
      L = W * (0.021 + 0.06 * size) * (0.55 + rand(3) * 0.85) * (needle ? 1.36 : 1) * lengthFactor;
    const B = L * (0.17 + 0.31 * width) * (shapeWidths[kind] || 1) * (0.64 + rand(4) * 0.65);
    const cs = Math.cos(angle),
      sn = Math.sin(angle),
      curve = (rand(6) - 0.5) * bend * 0.62,
      color = clamp(0.5 + (rand(7) - 0.5) * variation, 0, 1),
      fold = rand(8) - 0.5;
    const ex = Math.ceil(Math.abs(cs) * L * 0.72 + Math.abs(sn) * B * 1.65 + 2),
      ey = Math.ceil(Math.abs(sn) * L * 0.72 + Math.abs(cs) * B * 1.65 + 2);
    const aa = Math.min(0.82, 0.65 / Math.max(0.4, B)),
      aaT = Math.min(0.23, 0.68 / L),
      phase = rand(9) * Math.PI * 2;
    const asym = (rand(11) - 0.5) * 0.3,
      damageT = 0.24 + rand(12) * 0.53,
      damageSide = rand(13) < 0.5 ? -1 : 1,
      veinCount = kind === "oak" ? 5 : kind === "birch" ? 8 : 6,
      age = (0.42 + 0.58 * rand(15)) * wear;
    for (let y = Math.floor(cy) - ey; y <= Math.floor(cy) + ey; y++)
      for (let x = Math.floor(cx) - ex; x <= Math.floor(cx) + ex; x++) {
        const dx = x + 0.5 - cx,
          dy = y + 0.5 - cy,
          along = (dx * cs + dy * sn) / Math.max(0.5, L * 0.5),
          side = (-dx * sn + dy * cs) / Math.max(0.35, B);
        const t = (along + 1) * 0.5;
        if (t < -0.18 - aaT || t > 1 + aaT) continue;
        const s = clamp(t, 0, 1),
          center = curve * (s * s - 0.25),
          cross = side - center,
          sign = cross < 0 ? -1 : 1,
          q = Math.abs(cross);
        const notch =
          sign === damageSide && !needle ? Math.max(0, 1 - Math.abs(s - damageT) * 19) * bend * age * 0.56 : 0;
        const shape =
          leafProfile(kind, s) * (1 + sign * asym + 0.1 * bend * Math.sin(s * 31 + sign * phase) - notch);
        const edgeDistance = shape - q,
          window = smoothstep(-aaT, aaT, t) * (1 - smoothstep(1 - aaT, 1 + aaT, t));
        let a = (1 - smoothstep(-aa, aa, -edgeDistance)) * window;
        if (kind === "heart" && s < 0.18) a *= smoothstep(0.02, 0.09, q + s * 0.7 - 0.065);
        if (kind === "ginkgo" && s > 0.8) a *= smoothstep(0.01, 0.16, q + (1 - s) * 2.0 - 0.16);
        const stalk =
          !needle && t < 0.06
            ? smoothstep(-0.18 - aaT, -0.18 + aaT, t) *
              (1 - smoothstep(0.025, 0.065, t)) *
              (1 - smoothstep(0.035 - aa, 0.035 + aa, q))
            : 0;
        a = Math.max(a, stalk);
        const k = mod(y, W) * W + mod(x, W);
        if (edgeDistance > -aa * 2.5 && t > -0.04 && t < 1.03)
          shadow[k] = Math.max(shadow[k], Math.round(135 * smoothstep(-aa * 2.5, aa, edgeDistance)));
        if (a < 0.025) continue;
        const across = clamp(q / Math.max(0.035, shape), 0, 1),
          edge = Math.pow(across, 3);
        const vein = (1 - smoothstep(0.015, 0.045 + aa * 0.25, q)) * detail * (1 - s * 0.72);
        let lateral = 0;
        if (!needle && detail > 0 && L >= 9) {
          // Curving secondary veins stem from the midrib. Fan leaves share a basal origin.
          const fan = kind === "maple" || kind === "ginkgo",
            p = fan ? (q / Math.max(0.12, s)) * 4 : (s - q * (0.2 + 0.14 * q) + sign * 0.01) * veinCount;
          const distance = Math.abs(p - Math.round(p)),
            band = 1 - smoothstep(0.027, 0.052 + aaT * veinCount * 0.34, distance);
          const fork = 1 - smoothstep(0.018, 0.053, Math.abs(distance - 0.19 * Math.max(0, across - 0.35)));
          lateral =
            detail *
            (band * 0.68 + fork * 0.32 * smoothstep(0.31, 0.82, across)) *
            (1 - smoothstep(0.77, 1.03, across)) *
            smoothstep(0.08, 0.23, s) *
            Math.min(1, B * 0.27);
        }
        const fleck = age > 0 ? smoothstep(0.57, 0.83, weather(x / W, y / W)) : 0;
        const curl = edge * bend * (0.5 + 0.5 * Math.sin(s * 9 + phase + sign * 0.8));
        const crease = sign * fold * (0.6 + across * 0.4) * 36 + Math.cos(angle) * cross * 7;
        const bright = clamp(
          128 +
            fold * 34 +
            crease -
            21 * edge +
            31 * curl +
            27 * vein +
            27 * lateral -
            35 * age * fleck -
            12 * stalk,
          0,
          255,
        );
        const old = coverage[k] / 255,
          next = a + old * (1 - a),
          weight = a / Math.max(next, 1e-6);
        const height = clamp(
          0.6 + fold * 0.1 - 0.12 * across + 0.28 * curl + 0.06 * vein + 0.025 * lateral - 0.12 * stalk,
          0.36,
          0.9,
        );
        coverage[k] = Math.round(next * 255);
        tone[k] = Math.round(mix(tone[k], clamp(color + age * (edge * 0.21 + fleck * 0.31), 0, 1) * 255, weight));
        shade[k] = Math.round(mix(shade[k], bright, weight));
        relief[k] = Math.round(mix(relief[k], height * 255, weight));
      }
  }
  for (let iy = 0; iy < grid; iy++)
    for (let ix = 0; ix < grid; ix++) {
      const rand = (k) => hash2(ix, iy, seed + 41 + k * 13);
      const cluster = patches((ix + 0.5) / grid, (iy + 0.5) / grid),
        coverageFactor =
          pattern === "tufts"
            ? smoothstep(0.25, 0.67, cluster)
            : pattern === "patchy"
              ? smoothstep(0.43, 0.78, cluster)
              : 1;
      if (rand(0) > density * coverageFactor) continue;
      const cx = ((ix + rand(1)) * W) / grid,
        cy = ((iy + rand(2)) * W) / grid;
      const kind =
        g.leafShape === "mixed" || !g.leafShape
          ? types[Math.min(types.length - 1, Math.floor(rand(10) * types.length))]
          : g.leafShape;
      const angle =
        pattern === "wind"
          ? (rand(5) - 0.5) * 1.1 + Math.PI * (rand(14) < 0.27 ? 1.28 : 0.28)
          : rand(5) * Math.PI * 2;
      stamp(cx, cy, angle, kind, rand);
      // Some fallen pine needles still share their basal sheath.
      if (kind === "needle" && rand(17) < 0.55) {
        const delta = (rand(18) < 0.5 ? -1 : 1) * (0.16 + 0.49 * rand(19)),
          offset = W * (0.021 + 0.06 * size) * (0.55 + rand(3) * 0.85) * 0.66;
        stamp(
          cx + (Math.cos(angle + delta) - Math.cos(angle)) * offset,
          cy + (Math.sin(angle + delta) - Math.sin(angle)) * offset,
          angle + delta,
          kind,
          rand,
          0.88,
        );
      }
    }
  return { coverage, tone, shade, relief, shadow };
}

function makeFoliageCard(g, W, fields) {
  const cv = createSurfaceCanvas();
  cv.width = cv.height = W;
  const c = cv.getContext("2d", { willReadFrequently: true });
  c.scale(W, W);
  const [
      density,
      height,
      spread,
      width,
      bend,
      variation,
      clumps,
      heightVar,
      dry,
      detail,
      edge,
      stemWidth,
      spacing,
      droop,
      branching,
      flowerSize,
      bloomStage,
      ageSpread,
      leafRotation,
      leafTwist,
    ] = detailDefaults("foliage").map((v, i) => (g.detail?.[i] ?? v) / 100),
    kind = g.foliageType || "grass",
    base = hexRGB(g.base),
    alt = hexRGB(g.alt),
    accent = hexRGB(g.joint),
    seed = g.seed;
  // Paint relief, roughness and thickness in the same draw order as the color card.
  let relief = null;
  if (fields) {
    const cv = createSurfaceCanvas();
    cv.width = cv.height = W;
    relief = cv.getContext("2d", { willReadFrequently: true });
    relief.scale(W, W);
  }
  const rnd = (i, k) => hash2(i, k, seed + 509),
    css = (col, d = 0) => "rgb(" + col.map((v) => Math.round(clamp(v + d, 0, 255))).join(",") + ")",
    palette = (i) => {
      const tone = clamp(0.12 + rnd(i, 19) * variation, 0, 1),
        wilt = rnd(i, 23) < dry * 0.8 ? mix(0.38, 0.88, rnd(i, 24)) : 0;
      return base.map((v, j) => mix(mix(v, alt[j], tone), accent[j], wilt));
    },
    H = 0.38 + height * 0.58,
    S = 0.18 + spread * 0.75,
    rootY = 1.035,
    limit = (x) => clamp(x, 0.025, 0.975);
  function paintAxis(path, th, col, rooted = false) {
    const points = Array.from({ length: 25 }, (_, i) => path(i / 24)),
      a = points[0],
      b = points[24],
      grad = c.createLinearGradient(...a, ...b);
    grad.addColorStop(0, css(col, -38));
    grad.addColorStop(0.43, css(col, -12));
    grad.addColorStop(1, css(col, 10));
    const sides = points.map((p, i) => {
      const p0 = points[Math.max(0, i - 1)],
        p1 = points[Math.min(24, i + 1)],
        dx = p1[0] - p0[0],
        dy = p1[1] - p0[1],
        l = Math.hypot(dx, dy) || 1,
        t = i / 24,
        w = th * 0.5 * (0.27 + 0.73 * Math.pow(1 - t, 0.68)) * (rooted ? 1 + 0.5 * Math.pow(1 - t, 5) : 1);
      return [
        [p[0] - (dy / l) * w, p[1] + (dx / l) * w],
        [p[0] + (dy / l) * w, p[1] - (dx / l) * w],
      ];
    });
    c.beginPath();
    c.moveTo(...sides[0][0]);
    for (const pair of sides) c.lineTo(...pair[0]);
    for (let i = sides.length - 1; i >= 0; i--) c.lineTo(...sides[i][1]);
    c.closePath();
    c.fillStyle = grad;
    c.fill();
    if (relief) {
      const m = relief;
      m.beginPath();
      for (const pair of sides) m.lineTo(...pair[0]);
      for (let i = sides.length - 1; i >= 0; i--) m.lineTo(...sides[i][1]);
      m.closePath();
      m.fillStyle = "rgb(108,183,147)";
      m.fill();
      m.save();
      m.clip();
      for (const f of [0.76, 0.49, 0.23]) {
        m.lineWidth = th * f;
        m.strokeStyle = css([133 + (1 - f) * 38, 159, 219]);
        m.beginPath();
        for (const p of points) m.lineTo(...p);
        m.stroke();
      }
      m.restore();
    }
    if (detail > 0.15) {
      c.globalAlpha = 0.32 * detail;
      c.strokeStyle = css(col, 23);
      c.lineWidth = Math.max(0.001, 0.33 / W);
      c.beginPath();
      c.moveTo(...points[0]);
      for (const p of points) c.lineTo(...p);
      c.stroke();
      c.globalAlpha = 1;
    }
  }
  function stem(a, b, col, th = 0.008, curve = 0) {
    const ctrl = [limit((a[0] + b[0]) / 2 + curve), (a[1] + b[1]) / 2];
    const path = (t) => [
      (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * ctrl[0] + t * t * b[0],
      (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * ctrl[1] + t * t * b[1],
    ];
    paintAxis(path, th, col, a[1] > 0.98);
  }
  let bladeSerial = 0;
  function blade(a, b, bw, col, curve = 0, shape = "blade", vein = false) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy);
    if (len < 0.008) return;
    const serial = ++bladeSerial,
      nx = -dy / len,
      ny = dx / len,
      isLeaf = shape !== "blade",
      th = bw * (isLeaf ? 1 : 0.8),
      twist = (rnd(serial, 70) - 0.5) * bend * 0.45,
      edgePhase = rnd(serial, 71) * 6.283,
      tipDry = !isLeaf && rnd(serial, 72) < dry * 0.7 ? dry : 0,
      tipCol = col.map((v, j) => mix(v, accent[j], tipDry * 0.82)),
      grad = c.createLinearGradient(a[0], a[1], b[0], b[1]);
    grad.addColorStop(0, css(col, isLeaf ? -27 : -49));
    grad.addColorStop(0.27, css(col, -8));
    grad.addColorStop(0.58, css(col, 13));
    grad.addColorStop(1, css(tipCol, 24));
    const P = (t, side = 0) => [
      limit(a[0] + dx * t + nx * (side + curve * Math.sin(Math.PI * t) * (1 + 0.35 * t))),
      clamp(
        a[1] +
          dy * t +
          ny * (side + curve * Math.sin(Math.PI * t)) +
          (!isLeaf ? droop * len * 0.16 * t * t * t : 0),
        0.025,
        1.06,
      ),
    ];
    const profile = (t) => {
      let w = isLeaf
        ? shape === "round"
          ? Math.pow(Math.sin(Math.PI * t), 0.48)
          : Math.pow(Math.sin(Math.PI * Math.pow(t, 0.74)), 0.88) * (1.21 - 0.38 * t)
        : (0.28 + 0.72 * Math.sin(Math.PI * Math.pow(t, 0.72))) *
          Math.pow(1 - t, 0.48) *
          mix(0.5 + stemWidth, 1, Math.min(1, t * 4));
      if (t <= 0 || t >= 1) return 0;
      if (shape === "heart")
        w = Math.pow(Math.sin(Math.PI * t ** 0.67), 0.86) * (1 - 0.29 * t) * (1 - 0.09 * frac(18 * t));
      if (isLeaf) w *= 1 + 0.075 * Math.sin(t * 11 + edgePhase) + 0.05 * Math.cos(t * 19 + edgePhase);
      if (shape === "lobed") w *= 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.cos(t * 26 + edgePhase), 0.65);
      if (isLeaf)
        w *= 1 - edge * 0.21 * (0.5 + 0.5 * Math.cos(t * Math.PI * (shape === "fernleaf" ? 22 : 14) + edgePhase));
      else w *= 1 + edge * 0.12 * Math.sin(t * 17 + edgePhase);
      return th * w;
    };
    const segments = shape === "heart" ? 76 : isLeaf ? 34 : 18;
    const shapePath = new Path2D();
    shapePath.moveTo(...P(0));
    for (let j = 1; j <= segments; j++) {
      const t = j / segments;
      shapePath.lineTo(...P(t, profile(t) * (1 + twist)));
    }
    for (let j = segments - 1; j >= 0; j--) {
      const t = j / segments;
      shapePath.lineTo(...P(t, -profile(t) * (1 - twist)));
    }
    shapePath.closePath();
    c.fillStyle = grad;
    c.fill(shapePath);

    if (relief) {
      // Nested contours follow each blade's bend, taper and midrib.
      const m = relief,
        offset = (rnd(serial, 219) - 0.5) * 32;
      m.save();
      m.clip(shapePath);
      m.fillStyle = css([99 + offset, 184, 49]);
      m.fill(shapePath);
      const strips = Math.max(2, Math.min(24, Math.round(th * W)));
      for (let j = 0; j < strips; j++) {
        const f = 1 - j / strips,
          mid = 1 - f;
        m.beginPath();
        for (let k = 0; k <= 16; k++) m.lineTo(...P(k / 16, profile(k / 16) * f * (1 + twist)));
        for (let k = 16; k >= 0; k--) m.lineTo(...P(k / 16, -profile(k / 16) * f * (1 - twist)));
        m.fillStyle = css([111 + offset + mid * 36, 177 - mid * 38, 52 + mid * 53]);
        m.fill();
      }
      m.beginPath();
      for (let j = 0; j <= 18; j++) m.lineTo(...P(j / 18));
      m.lineWidth = Math.max(0.5 / W, th * 0.12);
      m.strokeStyle = css([157 + offset, 174, 145]);
      m.globalAlpha = 0.78 * detail;
      m.stroke();
      m.restore();
    }
    if (detail > 0.01 && len * W > 4) {
      c.save();
      c.clip(shapePath);
      const lit = nx > 0 ? 1 : -1,
        across = c.createLinearGradient(...P(0.44, -th * lit), ...P(0.44, th * lit));
      across.addColorStop(0, "#0006");
      across.addColorStop(0.42, "#0001");
      across.addColorStop(0.5, "#0003");
      across.addColorStop(0.68, "#fff2");
      across.addColorStop(1, "#0003");
      c.fillStyle = across;
      c.globalAlpha = 0.4 + detail * 0.55;
      c.fillRect(0, 0, 1, 1.08);
      c.globalAlpha = 0.22 + detail * 0.36;
      c.strokeStyle = css(col, 29);
      c.lineCap = "round";
      c.lineWidth = Math.max(0.0011, 0.34 / W) * (0.65 + detail * 0.5);
      c.beginPath();
      c.moveTo(...P(0.1));
      for (let j = 3; j <= 16; j++) c.lineTo(...P(j / 18));
      c.stroke();
      if (isLeaf && vein) {
        if (len * W > 10) {
          // Vary the light across the folded blade and follow the curved midrib.
          const turn = Math.sin(edgePhase),
            side = turn > 0 ? 1 : -1;
          c.beginPath();
          c.moveTo(...P(0));
          for (let j = 1; j <= 20; j++) c.lineTo(...P(j / 20));
          for (let j = 20; j >= 0; j--) c.lineTo(...P(j / 20, side * profile(j / 20) * 1.5));
          c.globalAlpha = 0.13 + 0.19 * Math.abs(turn);
          c.fillStyle = "#142219";
          c.fill();
          c.globalAlpha = 0.42 * detail;
          c.strokeStyle = css(col, 49);
          c.lineWidth = Math.max(0.33 / W, th * 0.045);
          c.beginPath();
          c.moveTo(...P(0.02));
          for (let j = 1; j <= 17; j++) c.lineTo(...P(j / 19));
          c.stroke();
        }
        const veins = shape === "fernleaf" ? 4 : shape === "heart" ? 9 : 6;
        c.globalAlpha = detail * 0.46;
        c.lineWidth = Math.max(0.0007, 0.28 / W);
        for (const sign of [-1, 1])
          for (let j = 0; j < veins; j++) {
            const t = 0.17 + ((j + (sign > 0 ? 0.27 : 0)) * 0.58) / veins + (rnd(serial, 100 + j) - 0.5) * 0.035,
              end = t + 0.15;
            const w = profile(end) * (1 + sign * twist) * sign;
            const rib = new Path2D();
            rib.moveTo(...P(t));
            rib.quadraticCurveTo(...P(t + 0.081, w * 0.47), ...P(end, w * 0.88));
            c.stroke(rib);
            if (relief && bw * W > 3) {
              relief.save();
              relief.clip(shapePath);
              relief.globalAlpha = detail * 0.32;
              relief.strokeStyle = "rgb(169,163,114)";
              relief.lineWidth = c.lineWidth;
              relief.stroke(rib);
              relief.restore();
            }
            if (len * W > 24 && bw * W > 4) {
              c.beginPath();
              c.moveTo(...P(t + 0.078, w * 0.48));
              c.quadraticCurveTo(...P(t + 0.14, w * 0.48), ...P(t + 0.173, w * 0.65));
              c.stroke();
            }
          }
        if (shape === "round") {
          c.strokeStyle = css(col, 56);
          c.lineWidth = Math.max(0.002, 0.7 / W);
          c.globalAlpha = 0.38 * detail;
          c.beginPath();
          c.moveTo(...P(0.43, -profile(0.43) * 0.74));
          c.lineTo(...P(0.57));
          c.lineTo(...P(0.43, profile(0.43) * 0.74));
          c.stroke();
        }
      }
      // Small natural spots, especially on older leaf surfaces.
      if (isLeaf && detail > 0.25 && len * W > 12) {
        c.globalAlpha = (0.14 + dry * 0.26) * detail;
        c.fillStyle = css(col, -41);
        for (let j = 0; j < 3; j++) {
          const t = 0.2 + rnd(serial, 80 + j) * 0.6,
            p = P(t, (rnd(serial, 90 + j) - 0.5) * profile(t)),
            r = Math.max(0.3 / W, bw * (0.045 + rnd(serial, 120 + j) * 0.09));
          c.beginPath();
          c.ellipse(p[0], p[1], r, r * 0.69, Math.atan2(dy, dx), 0, Math.PI * 2);
          c.fill();
        }
      }
      c.restore();
    }
  }
  const clusters = Math.round(1 + clumps * 3);
  const root = (i) => {
    const cluster = i % clusters,
      center = clusters === 1 ? 0.5 : 0.5 + ((cluster + 0.5) / clusters - 0.5) * S * 0.62;
    return [limit(center + (rnd(i, 1) - 0.5) * S * (0.17 + 0.12 / clusters)), rootY - rnd(i, 2) * 0.006];
  };
  const heightFactor = (i, min = 0.35) => mix(1 - heightVar * 0.27, min + (1 - min) * rnd(i, 3), heightVar);
  const stemScale = 0.35 + stemWidth * 1.35;
  if (kind === "grass" || kind === "reeds") {
    const n = Math.round(8 + 62 * density);
    // Back-to-front: different lengths, lean, thickness and seed color.
    for (let i = 0; i < n; i++) {
      const a = root(i),
        h = H * heightFactor(i, 0.23),
        lean = (rnd(i, 4) - 0.5) * S * (0.4 + bend * 1.05) * (0.65 + spacing * 0.7),
        x = limit(a[0] + lean),
        b = [x, Math.max(0.035, a[1] - h)],
        col = palette(i);
      const bw = (0.004 + 0.026 * width) * (0.5 + rnd(i, 5) * 1.05),
        cur = ((rnd(i, 6) - 0.5) * 0.1 - Math.sign(lean) * Math.abs(lean) * 0.27) * bend;
      blade(a, b, bw, col, cur, "blade", false);
      if (kind === "reeds" && i % 3 === 0) {
        const tip = [
          limit(0.5 + (rnd(i, 13) - 0.5) * S * 0.6),
          Math.max(0.04, a[1] - H * (0.72 + rnd(i, 14) * 0.28)),
        ];
        stem(a, [tip[0], Math.max(0.072 + 0.057 * width, tip[1])], col, 0.006 * stemScale, cur * 0.25);
        const ry = 0.046 + 0.057 * width,
          lean = (rnd(i, 16) - 0.5) * bend * 0.82;
        c.save();
        c.translate(tip[0], Math.max(ry + 0.026, tip[1]));
        c.rotate(lean);
        if (relief) {
          relief.save();
          relief.setTransform(c.getTransform());
          const g = relief.createLinearGradient(-0.2 * ry, 0, 0.2 * ry, 0);
          g.addColorStop(0, "rgb(108,206,79)");
          g.addColorStop(0.5, "rgb(156,216,142)");
          g.addColorStop(1, "rgb(108,206,79)");
          relief.fillStyle = g;
          relief.beginPath();
          relief.ellipse(0, 0, ry * 0.21, ry * 0.86, 0, 0, 6.283);
          relief.fill();
          relief.restore();
        }
        const hairs = Math.round(28 + detail * 74);
        for (let j = 0; j < hairs; j++) {
          const t = rnd(i, j + 241),
            side = j % 2 ? 1 : -1,
            x = side * ry * (0.035 + 0.22 * rnd(i, j + 452)) * Math.sin(Math.PI * (0.12 + t * 0.82)),
            y = ry * (0.85 - 1.57 * t),
            l = ry * (0.09 + 0.26 * rnd(i, j + 602));
          c.beginPath();
          c.moveTo(0, y);
          c.quadraticCurveTo(x * 0.82, y - l * 0.3, x, y - l);
          c.strokeStyle = css(accent, (rnd(i, j + 900) - 0.54) * 85);
          c.lineWidth = 0.0012 + 0.002 * width;
          c.stroke();
          c.fillStyle = css(accent, (rnd(i, j + 955) - 0.44) * 76);
          c.beginPath();
          c.ellipse(x, y - l, 0.0015 + 0.001 * width, l * 0.26, side * 0.38, 0, 6.283);
          c.fill();
        }
        c.restore();
      }
    }
  } else if (kind === "fern") {
    const n = Math.round(3 + 10 * density),
      leaflets = Math.round(7 + (1 - spacing) * 11);
    for (let i = 0; i < n; i++) {
      const a = root(i),
        side = i % 2 ? 1 : -1,
        tip = [
          limit(a[0] + side * S * (0.17 + 0.41 * rnd(i, 4))),
          Math.max(0.045, a[1] - H * heightFactor(i, 0.48) + droop * 0.17),
        ],
        ctrl = [limit(a[0] + side * S * bend * 0.27), a[1] - H * 0.94],
        col = palette(i);
      paintAxis(
        (t) => [
          (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * ctrl[0] + t * t * tip[0],
          (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * ctrl[1] + t * t * tip[1],
        ],
        0.012 * Math.max(0.8, stemScale),
        col,
        true,
      );
      for (let j = 1; j <= leaflets; j++)
        for (const sign of [-1, 1]) {
          const t = 0.14 + (0.85 * (j + (sign > 0 ? 0.21 : 0))) / (leaflets + 1),
            x = (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * ctrl[0] + t * t * tip[0],
            y = (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * ctrl[1] + t * t * tip[1],
            dx = 2 * (1 - t) * (ctrl[0] - a[0]) + 2 * t * (tip[0] - ctrl[0]),
            dy = 2 * (1 - t) * (ctrl[1] - a[1]) + 2 * t * (tip[1] - ctrl[1]),
            len = Math.hypot(dx, dy) || 1,
            nx = -dy / len,
            ny = dx / len;
          const l =
            (0.04 + 0.13 * width) *
            Math.pow(Math.sin(Math.PI * Math.pow(t, 0.76)), 0.85) *
            (0.65 + 0.35 * rnd(i, j * 2 + 31 + sign));
          const leafletColor = col.map((v) => v + (rnd(i, j * 2 + 81 + sign) - 0.42) * 16);
          blade(
            [x, y],
            [
              limit(x + nx * l * sign + (dx / len) * l * 0.44),
              clamp(y + ny * l * sign + (dy / len) * l * 0.44, 0.025, 0.97),
            ],
            l * 0.145,
            leafletColor,
            sign * l * 0.12,
            "fernleaf",
            true,
          );
        }
      blade(
        [tip[0] - (tip[0] - ctrl[0]) * 0.09, tip[1] - (tip[1] - ctrl[1]) * 0.09],
        tip,
        0.013,
        col,
        0,
        "leaf",
        false,
      );
    }
  } else if (kind === "branches") {
    // Space colonization (Runions, Lane & Prusinkiewicz). Each crown sample
    // votes for its nearest joint. Only new shoots can change that assignment.
    const step = 0.015 + (1 - branching) * 0.017,
      reach = step * (1.22 + spacing * 0.88),
      buds = [],
      nodes = [];
    const trunks = 1 + Math.floor(clumps * 2.99);
    for (let i = 0; i < trunks; i++) {
      nodes.push({ x: 0.5 + ((i + 0.5) / trunks - 0.5) * S * 0.36, y: 1.03, p: -1, dx: 0, dy: -1, load: 0 });
    }
    for (let i = 0; i < Math.round(76 + 730 * density); i++) {
      const angle = rnd(i, 50) * Math.PI * 2,
        r = Math.sqrt(rnd(i, 51)),
        x = Math.cos(angle) * r,
        y = Math.sin(angle) * r;
      buds.push({
        x: 0.5 + x * S * 0.53 + (rnd(17, 12) - 0.5) * bend * 0.12 * (1 - y),
        y: 1 - H * (0.63 - 0.37 * y) + droop * x * x * 0.21,
        d: Infinity,
      });
    }
    let start = 0;
    for (let gen = 0; gen < 84 && buds.length; gen++) {
      const end = nodes.length;
      for (let i = buds.length - 1; i >= 0; i--) {
        const b = buds[i];
        for (let j = start; j < end; j++) {
          const n = nodes[j],
            d = (b.x - n.x) ** 2 + (b.y - n.y) ** 2;
          if (d < b.d) {
            b.d = d;
            b.closest = j;
          }
        }
        if (b.d < reach * reach) {
          buds.splice(i, 1);
          continue;
        }
        const n = nodes[b.closest],
          dist = Math.sqrt(b.d);
        n.sx = (n.sx || 0) + (b.x - n.x) / dist;
        n.sy = (n.sy || 0) + (b.y - n.y) / dist;
      }
      for (let i = 0; i < end; i++) {
        const n = nodes[i];
        if (n.sx === undefined) continue;
        const l = Math.hypot(n.sx, n.sy) || 1,
          dx = n.sx / l + n.dx * 0.36 + (rnd(i, gen + 220) - 0.5) * bend * 0.56,
          dy = n.sy / l + n.dy * 0.36 - 0.055,
          dl = Math.hypot(dx, dy) || 1;
        delete n.sx;
        delete n.sy;
        const len = step * (1 + (rnd(i, gen + 90) - 0.5) * heightVar * 0.57);
        nodes.push({
          x: n.x + (len * dx) / dl,
          y: n.y + (len * dy) / dl,
          dx: dx / dl,
          dy: dy / dl,
          p: i,
          load: 0,
        });
      }
      if (end === nodes.length) break;
      start = end;
    }
    let extent = 0.001,
      top = 0.99;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      extent = Math.max(extent, Math.abs(n.x - 0.5));
      top = Math.min(top, n.y);
      n.tip = !n.load;
      n.load += n.tip ? 1 : 0.075;
      if (n.p >= 0) nodes[n.p].load += n.load;
    }
    const scale = Math.min(0.432 / extent, 0.924 / (1 - top), 1.08);
    for (const n of nodes) {
      n.x = 0.5 + (n.x - 0.5) * scale;
      n.y = 1 + (n.y - 1) * scale;
      n.w =
        (0.00083 + 0.00253 * stemWidth) *
        Math.pow(n.load, 0.505) *
        (0.8 + 0.42 * width) *
        (1 + Math.max(0, n.y - 0.88) * 2.8);
    }
    c.lineCap = "round";
    for (let i = trunks; i < nodes.length; i++) {
      const n = nodes[i],
        p = nodes[n.p],
        dx = n.x - p.x,
        dy = n.y - p.y,
        len = Math.hypot(dx, dy) || 1,
        nx = -dy / len,
        ny = dx / len,
        w = n.w,
        v = Math.min(p.w, w * 1.26),
        bark = base.map((a, k) => mix(a, alt[k], 0.43 + dry * 0.32 + (rnd(i, 33) - 0.5) * variation * 0.26)),
        grad = c.createLinearGradient(p.x - nx * v, p.y - ny * v, p.x + nx * v, p.y + ny * v);
      grad.addColorStop(0, css(bark, 8));
      grad.addColorStop(0.22, css(bark, 31));
      grad.addColorStop(0.52, css(bark, -4));
      grad.addColorStop(0.87, css(bark, -37));
      grad.addColorStop(1, css(bark, -18));
      const path = (t, z) => [p.x + t * dx + nx * z, p.y + t * dy + ny * z];
      const shapePath = new Path2D();
      shapePath.moveTo(...path(0, -v));
      for (const s of [-1, 1]) {
        if (s === 1) shapePath.lineTo(...path(1, w));
        for (let j = 1; j <= 5; j++) {
          const t = s === 1 ? 1 - j / 5 : j / 5;
          shapePath.lineTo(...path(t, s * mix(v, w, t) * (1 + edge * (rnd(i, 34 + j + s) - 0.5) * 0.42)));
        }
      }
      shapePath.closePath();
      c.fillStyle = grad;
      c.fill(shapePath);

      if (relief) {
        const m = relief,
          g = m.createLinearGradient(...path(0, -v), ...path(0, v));
        g.addColorStop(0, "rgb(103,208,108)");
        g.addColorStop(0.5, "rgb(161,197,203)");
        g.addColorStop(1, "rgb(103,208,108)");
        m.fillStyle = g;
        m.fill(shapePath);
        m.beginPath();
        m.arc(p.x, p.y, v, 0, Math.PI * 2);
        m.fill();
      }
      c.beginPath();
      c.arc(p.x, p.y, v, 0, Math.PI * 2);
      c.fill();
      if (w * W > 1 && detail > 0) {
        for (let j = 0; j < Math.floor(detail * 9); j++) {
          const z = (rnd(i, j + 110) - 0.5) * w * 1.68;
          c.beginPath();
          c.moveTo(...path(0.04, z));
          c.lineTo(...path(0.49, z + w * 0.13));
          c.lineTo(...path(0.94, z * 0.9));
          c.strokeStyle = j % 3 ? "#24180f55" : "#ffe0b244";
          c.lineWidth = w * 0.11;
          c.stroke();
        }
      }
      // Alternate short lateral spurs and taper the ends into bud-bearing twigs.
      if (n.tip || (n.load < 6 && rnd(i, 75) < branching * 0.51)) {
        const fork = (x, y, a, l, th, depth, id) => {
          const mid = [x + Math.cos(a) * l * 0.56, y + Math.sin(a) * l * 0.56],
            turn = a + (rnd(id, 83) - 0.5) * 0.86,
            q = [mid[0] + Math.cos(turn) * l * 0.44, mid[1] + Math.sin(turn) * l * 0.44];
          if (q[0] < 0.009 || q[0] > 0.991 || q[1] < 0.009) return;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(...mid);
          c.lineTo(...q);
          c.strokeStyle = css(bark, 4);
          c.lineWidth = th;
          c.stroke();
          if (depth > 0) {
            fork(...q, turn * 0.87 - 0.21, l * 0.68, th * 0.73, depth - 1, id * 3 + 1);
            if (rnd(id, 90) < branching + 0.18)
              fork(...mid, a + (rnd(id, 89) < 0.5 ? -1 : 1) * 0.78, l * 0.55, th * 0.64, depth - 1, id * 3 + 2);
          } else if (rnd(id, 72) < detail) {
            c.beginPath();
            c.ellipse(...q, th * 1.88, th * 0.99, turn, 0, Math.PI * 2);
            c.fillStyle = css(accent, -28);
            c.fill();
          }
        };
        const heading = Math.atan2(dy, dx),
          side = rnd(i, 52) < 0.5 ? -1 : 1;
        if (n.tip) fork(n.x, n.y, heading, 0.017 + rnd(i, 61) * 0.022, w * 1.21, 2, i);
        fork(
          n.x,
          n.y,
          heading + side * (0.48 + rnd(i, 53) * 0.68),
          0.01 + rnd(i, 70) * 0.021,
          w * 0.81,
          1,
          i + 401,
        );
      }
    }
  } else if (kind === "mushrooms") {
    // Fan out from shared bases. Older, broader fruiting bodies rise behind buttons.
    const count = 1 + Math.round(14 * density),
      groups = Math.min(count, 1 + Math.floor(3 * clumps)),
      list = [];
    for (let i = 0; i < count; i++) {
      const group = i % groups,
        j = Math.floor(i / groups),
        n = Math.ceil((count - group) / groups),
        center = 0.5 + ((group + 0.5) / groups - 0.5) * S * 0.68,
        fan = (j + 0.5) / n - 0.5,
        age = clamp(0.87 - 0.61 * Math.abs(fan) * 2 + (rnd(i, 3) - 0.5) * heightVar * 0.95, 0.06, 1),
        radius = (0.058 + 0.121 * width) * (0.49 + 0.61 * age) * (0.85 + 0.27 * rnd(i, 5)),
        h = H * (0.105 + 0.594 * age) * (0.88 + 0.17 * rnd(i, 8)),
        x = clamp(
          center + (fan * S * (0.33 + 0.64 * spacing)) / Math.sqrt(groups) + (rnd(i, 4) - 0.5) * 0.062,
          radius + 0.026,
          0.974 - radius,
        ),
        y = Math.max(radius * 1.19 + 0.027, 1 - h),
        rootX = count === 1 ? 0.5 : center + fan * S * 0.17 + (rnd(i, 2) - 0.5) * S * 0.06;
      list.push({ i, x: count === 1 ? 0.5 : x, y, rootX, radius, age });
    }
    list.sort((a, b) => a.y - b.y);
    for (const { i, x, y, rootX, radius: r, age } of list) {
      const cap = palette(i),
        stalk = accent.map((v) => v + 18),
        angle = (rnd(i, 15) - 0.5) * (0.27 + bend * 0.68) + (x - rootX) * 0.58,
        rise = 1.22 - 0.87 * age + 0.18 * droop,
        lip = 0.075 + 0.19 * age + 0.065 * rnd(i, 17),
        sw = r * (0.095 + 0.21 * stemWidth) * (0.79 + 0.44 * rnd(i, 18)),
        phase = rnd(i, 28) * 6.28;
      const shift = (t) => Math.sin(Math.PI * t) * bend * r * (rnd(i, 12) - 0.5) * 1.24,
        stemP = (t, k) => [
          mix(rootX, x, t * t * (3 - 2 * t)) +
            shift(t) +
            sw * k * (1 + 0.21 * Math.cos(t * 5.6) + 0.12 * Math.cos(10 * t + phase)),
          mix(1.04, y, t),
        ];
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(r, r);
      const lipPoint = (a) => [Math.cos(a), Math.sin(a) * lip + 0.026 * edge * Math.sin(a * 8 + phase)];
      const gill = c.createRadialGradient(0, 0, 0.03, 0, 0, 1);
      gill.addColorStop(0, css(stalk, -123));
      gill.addColorStop(0.74, css(stalk, -45));
      gill.addColorStop(1, css(stalk, -9));
      c.beginPath();
      for (let j = 0; j < 96; j++) c.lineTo(...lipPoint((j * Math.PI) / 48));
      c.closePath();
      c.fillStyle = gill;
      c.fill();
      if (relief) {
        relief.save();
        relief.setTransform(c.getTransform());
        const g = relief.createLinearGradient(0, 0, 0, lip);
        g.addColorStop(0, "rgb(53,215,173)");
        g.addColorStop(1, "rgb(114,181,53)");
        relief.fillStyle = g;
        relief.beginPath();
        for (let j = 0; j < 96; j++) relief.lineTo(...lipPoint((j * Math.PI) / 48));
        relief.closePath();
        relief.fill();
        relief.strokeStyle = "rgb(114,174,93)";
        relief.lineWidth = 0.009;
        relief.globalAlpha = 0.44 * detail * Math.min(1, 640 / W);
      }
      const rays = Math.round(32 + 102 * detail);
      for (let j = 0; j < rays; j++) {
        const a = (j * Math.PI * 2) / rays,
          [gx, gy] = lipPoint(a),
          from = j % 3 ? 0.13 : 0.48;
        c.beginPath();
        c.moveTo(gx * from, gy * from);
        c.quadraticCurveTo(gx * 0.62, gy * 0.73 + 0.015, gx, gy);
        if (relief) {
          relief.beginPath();
          relief.moveTo(gx * from, gy * from);
          relief.quadraticCurveTo(gx * 0.62, gy * 0.73 + 0.015, gx, gy);
          relief.stroke();
        }
        c.lineWidth = 0.006;
        c.strokeStyle = j % 2 ? "#39211273" : "#fff4cb70";
        c.stroke();
      }
      c.restore();
      if (relief) relief.restore();
      c.save();
      c.beginPath();
      for (let j = 0; j <= 40; j++) c.lineTo(...stemP(j / 40, -1));
      for (let j = 40; j >= 0; j--) c.lineTo(...stemP(j / 40, 1));
      c.closePath();
      c.clip();
      if (relief) {
        // Smooth cylindrical sections follow the stalk centre, recessed at the cap.
        const m = relief,
          steps = Math.min(96, Math.max(14, Math.round(sw * W * 2)));
        for (let j = 0; j < steps; j++) {
          const k = 1 - j / steps,
            d = Math.sqrt(1 - k * k);
          const g = m.createLinearGradient(0, y, 0, 1.04);
          for (const [t, drop] of [
            [0, 62],
            [0.19, 9],
            [0.53, 0],
            [1, 32],
          ])
            g.addColorStop(t, css([86 + d * 67 - drop, 195 - 29 * d, 88 + 121 * d]));
          m.fillStyle = g;
          m.beginPath();
          for (let h = 0; h <= 40; h++) m.lineTo(...stemP(h / 40, -k));
          for (let h = 40; h >= 0; h--) m.lineTo(...stemP(h / 40, k));
          m.fill();
        }
      }
      const shade = c.createLinearGradient(0, y, 0, 1.04);
      for (const [t, v] of [
        [0, -107],
        [0.14, -45],
        [0.39, 5],
        [0.73, -20],
        [1, -102],
      ])
        shade.addColorStop(t, css(stalk, v));
      c.fillStyle = shade;
      c.fillRect(0, 0, 1, 1.05);
      // Wrap the side light around the curved stem instead of a straight gradient.
      for (let strip = 0; strip < 32; strip++) {
        const a = strip / 16 - 1,
          b = a + 0.078;
        c.beginPath();
        for (let j = 0; j <= 30; j++) c.lineTo(...stemP(j / 30, a));
        for (let j = 30; j >= 0; j--) c.lineTo(...stemP(j / 30, b));
        const sideLight = Math.sqrt(Math.max(0, 1 - a * a)) * 0.86 - a * 0.42;
        c.fillStyle = "rgba(51,21,8," + clamp((0.86 - sideLight) * 0.51, 0, 0.68) + ")";
        c.fill();
      }
      for (let j = 0; j < 38; j++) {
        const k = j / 18.5 - 1;
        c.beginPath();
        for (let l = 0; l <= 23; l++) c.lineTo(...stemP(l / 23, k + 0.036 * Math.sin(l * 0.54 + j)));
        c.strokeStyle = k > 0.32 ? "#3c201622" : k < -0.82 ? "#351e1226" : j % 3 ? "#fff1cf20" : "#63341513";
        c.lineWidth = sw * (0.065 + detail * rnd(i, 140 + j) * 0.03);
        c.stroke();
      }
      // Contact shadow spreads across the stem beneath the overhanging cap.
      const contact = c.createRadialGradient(x, y, 0, x, y, r * 0.87);
      contact.addColorStop(0, "#331904bc");
      contact.addColorStop(0.52, "#53280645");
      contact.addColorStop(1, "#53280600");
      c.fillStyle = contact;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
      c.restore();
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(r, r);
      const rim = (t) =>
          Math.sqrt(Math.max(0, 1 - t * t)) * (0.16 - 0.27 * age + droop * 0.092) +
          edge * 0.034 * (Math.sin(9 * t + phase) + 0.46 * Math.sin(24 * t)),
        top = (t) =>
          -rise *
          Math.pow(Math.max(0, 1 - t * t), 0.63 + 0.29 * age) *
          (1 + 0.093 * t * Math.cos(phase) + edge * 0.048 * Math.sin(8 * t + phase)),
        surface = (t, h) => [t, mix(top(t), rim(t), h)];
      const shapePath = new Path2D();
      for (let j = 0; j <= 100; j++) shapePath.lineTo(...surface(j / 50 - 1, 0));
      for (let j = 100; j >= 0; j--) shapePath.lineTo(...surface(j / 50 - 1, 1));
      shapePath.closePath();

      if (relief) {
        const m = relief;
        m.save();
        m.setTransform(c.getTransform());
        m.clip(shapePath);
        m.scale(1, rise + 0.12);
        const crown = m.createRadialGradient(0, -0.24, 0, 0, -0.24, 1.05);
        for (const [f, z] of [
          [0, 218],
          [0.42, 207],
          [0.71, 176],
          [0.88, 139],
          [1, 80],
        ])
          crown.addColorStop(f, css([z, 109 + 69 * f, 231 - 142 * f * f]));
        m.fillStyle = crown;
        m.fillRect(-1.1, -1.6, 2.2, 2.5);
        m.setTransform(c.getTransform());
        m.lineWidth = 0.044;
        m.strokeStyle = "rgb(127,174,74)";
        m.beginPath();
        for (let j = 0; j <= 100; j++) m.lineTo(...surface(j / 50 - 1, 1));
        m.stroke();
        m.restore();
      }
      const dome = c.createRadialGradient(-0.34, -rise * 0.67, 0.01, -0.14, -rise * 0.6, 1.14);
      for (const [t, v] of [
        [0, 59],
        [0.26, 24],
        [0.52, 0],
        [0.82, -38],
        [1, -67],
      ])
        dome.addColorStop(t, css(cap, v));
      c.fillStyle = dome;
      c.fill(shapePath);
      c.clip(shapePath);
      const rimLight = c.createLinearGradient(0, -rise, 0, 0.1);
      rimLight.addColorStop(0, "#5d2a1270");
      rimLight.addColorStop(0.42, "#b4541400");
      rimLight.addColorStop(0.85, "#ffdc8b44");
      rimLight.addColorStop(1, "#ffe7aeed");
      c.fillStyle = rimLight;
      c.fillRect(-1, -1.6, 2, 2);
      for (let j = 0; j < Math.floor(190 * detail); j++) {
        const t = rnd(i, 900 + j) * 2 - 1,
          v = rnd(i, 1150 + j),
          p = surface(t, v);
        c.fillStyle = j % 3 ? "#46220d15" : "#f6c18620";
        c.beginPath();
        c.ellipse(
          ...p,
          0.018 + 0.09 * rnd(i, j + 1400),
          0.007 + 0.035 * rnd(i, 1630 + j),
          t * 0.6,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
      for (let j = 0; j < Math.round(148 * detail); j++) {
        const t = rnd(i, j + 230) * 2 - 1;
        c.beginPath();
        c.moveTo(...surface(t, 1));
        c.lineTo(...surface(t * 0.92, 0.79 + 0.19 * rnd(i, j + 450)));
        c.strokeStyle = j % 2 ? "#6c361839" : "#fff1ca60";
        c.lineWidth = 0.007;
        c.stroke();
      }
      for (let j = 0; j < Math.round(250 * detail); j++) {
        const t = rnd(i, j + 710) * 2 - 1,
          h = rnd(i, j + 1020),
          size = 0.003 + 0.023 * Math.pow(rnd(i, j + 1410), 3);
        c.fillStyle = j % 4 ? "#5f310e31" : "#fff6d865";
        c.beginPath();
        c.ellipse(...surface(t, h), size, size * 0.63, t, 0, Math.PI * 2);
        c.fill();
      }
      c.beginPath();
      for (let j = 0; j <= 100; j++) c.lineTo(...surface(j / 50 - 1, 1));
      c.strokeStyle = css(stalk, 12);
      c.lineWidth = 0.041;
      c.stroke();
      c.restore();
    }
  } else if (["ivy", "bush", "vines"].includes(kind)) {
    const woody = accent.map((v, j) => mix(v, alt[j], 0.32)),
      isVine = kind === "ivy" || kind === "vines",
      count = Math.round(3 + 10 * density);
    function ivyLeaf(a, b, w, col, i) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        angle = Math.atan2(dy, dx) + Math.PI / 2,
        L = Math.hypot(dx, dy);
      // Preserve the lobe silhouette on outer shoots instead of clipping it.
      const breadth = w * (1.05 + 0.67 * rnd(i, 34)),
        reach = Math.hypot(1.22 * breadth, 1.13 * L),
        fit = Math.min(1, (Math.min(a[0], 1 - a[0], a[1]) - 0.005) / Math.max(0.001, reach));
      c.save();
      c.translate(...a);
      c.rotate(angle);
      c.scale(breadth * fit, L * fit);
      const shade = c.createLinearGradient(-0.65, 0, 0.45, -1);
      shade.addColorStop(0, css(col, -39));
      shade.addColorStop(0.45, css(col, -10));
      shade.addColorStop(0.72, css(col, 7));
      shade.addColorStop(1, css(col, 27));
      // Five apices radiate from one petiole. Recessed sinuses separate the lobes.
      const tips = [];
      const shapePath = new Path2D();
      shapePath.moveTo(0, 0);
      for (const sign of [-1, 1]) {
        const f = sign * (0.86 + 0.28 * rnd(i, 102 + sign)),
          lobes = 0.48 + 0.23 * rnd(i, 115 + sign);
        const side = [f * 1.02, -lobes],
          low = [f * 0.74, 0.12],
          tip = [0.08 * (rnd(i, 66) - 0.5), -1.12];
        if (sign === 1) shapePath.moveTo(0, 0);
        shapePath.bezierCurveTo(0.23 * f, 0.16, 0.47 * f, 0.02, ...low);
        shapePath.quadraticCurveTo(0.66 * f, -0.05, 0.55 * f, -0.24);
        shapePath.bezierCurveTo(0.81 * f, -0.27, 0.82 * f, -0.44, ...side);
        shapePath.quadraticCurveTo(0.68 * f, -0.53, 0.38 * f, -0.47);
        shapePath.bezierCurveTo(0.26 * f, -0.83, 0.1 * f, -0.9, ...tip);
        shapePath.closePath();
        tips.push(low, side);
        if (sign === 1) tips.push(tip);
      }
      c.fillStyle = shade;
      c.fill(shapePath);
      c.clip(shapePath);

      if (relief) {
        const m = relief;
        m.save();
        m.setTransform(c.getTransform());
        m.clip(shapePath);
        const g = m.createRadialGradient(0, -0.4, 0, 0, -0.4, 1.14);
        g.addColorStop(0, "rgb(160,118,112)");
        g.addColorStop(1, "rgb(81,183,42)");
        m.fillStyle = g;
        m.fill(shapePath);
        m.strokeStyle = "rgb(181,164,132)";
        m.lineWidth = 0.035;
        m.globalAlpha = 0.64 * detail;
        for (const [x, y] of tips) {
          m.beginPath();
          m.moveTo(0, 0);
          m.quadraticCurveTo(x * 0.55, y * 0.44, x * 0.96, y * 0.96);
          m.stroke();
        }
        m.restore();
      }
      c.fillStyle = "#112c2238";
      c.fillRect(-1.1, -1.2, 1.1, 1.5);
      c.lineCap = "round";
      for (const [x, y] of tips) {
        c.strokeStyle = css(col, 71);
        c.globalAlpha = detail * 0.74;
        c.lineWidth = 0.021;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(x * 0.55, y * 0.44, x * 0.96, y * 0.96);
        c.stroke();
        c.lineWidth = 0.009;
        c.globalAlpha = detail * 0.61;
        for (let k = 1; k < 6; k++)
          for (const side of [-1, 1]) {
            const t = k / 7,
              offset = side * (1 - t) * 0.29;
            c.beginPath();
            c.moveTo(x * t * (1.1 - 0.1 * t), y * t * (0.88 + 0.12 * t));
            c.quadraticCurveTo(
              x * (t + 0.09) - y * offset * 0.78,
              y * (t + 0.09) + x * offset * 0.78,
              x * (t + 0.22) - y * offset,
              y * (t + 0.22) + x * offset,
            );
            c.stroke();
          }
      }
      c.restore();
    }
    for (let i = 0; i < count; i++) {
      const a = root(i),
        h = H * heightFactor(i, 0.35) * (isVine ? 1 : 0.8),
        lean = (rnd(i, 5) - 0.5) * S * (isVine ? 0.75 : 1.15),
        tip = [limit(a[0] + lean), Math.max(0.05, a[1] - h)],
        col = palette(i),
        phase = rnd(i, 8) * 6.28;
      const path = (t) => [
        limit(
          a[0] +
            (tip[0] - a[0]) * t +
            Math.sin(t * 6.28 * (isVine ? 1.7 : 0.4) + phase) * Math.sin(t * Math.PI) * bend * 0.075,
        ),
        a[1] + (tip[1] - a[1]) * t,
      ];
      paintAxis(path, 0.012 * stemScale, woody, true);
      const nodes = Math.round(4 + (1 - spacing) * 9);
      for (let j = 0; j < nodes; j++) {
        const t = 0.11 + ((j + 0.5) / nodes) * 0.8,
          p = path(t),
          side = (i + j) % 2 ? 1 : -1,
          L = (0.055 + 0.095 * width) * (1 - 0.35 * t) * (0.7 + rnd(i, j + 40) * 0.5),
          b = [limit(p[0] + side * L * 0.89), Math.max(0.03, p[1] - L * (0.5 + rnd(i, j + 70) * 0.6))];
        const pet = [mix(p[0], b[0], 0.18), mix(p[1], b[1], 0.18)],
          tilt = (rnd(i, j + 167) - 0.5) * L * 0.69;
        b[1] = Math.max(0.03, b[1] + tilt + droop * L * 0.52);
        stem(p, pet, woody, 0.0038 * stemScale, 0);
        const leafCol = col.map((v, k) => mix(v, palette(i * 31 + j + 92)[k], 0.42) + (t - 0.6) * 34);
        if (kind === "ivy") ivyLeaf(pet, b, L * 0.47, leafCol, i * nodes + j);
        else {
          blade(pet, b, L * (kind === "bush" ? 0.36 : 0.29), leafCol, side * bend * 0.015, "leaf", true);
          if (kind === "bush" && rnd(i, j + 78) < branching) {
            const e = [
              limit(pet[0] + side * L * (0.12 + 0.76 * rnd(i, j + 145))),
              Math.max(0.025, pet[1] - L * (0.67 + 0.57 * rnd(i, j + 146))),
            ];
            blade(pet, e, L * 0.245, palette(i + j + 51), side * 0.01, "leaf", true);
          }
        }
      }
      const end = path(0.92),
        last = [tip[0], Math.max(0.03, tip[1] - 0.035)];
      if (kind === "ivy") ivyLeaf(end, last, 0.034, col, i + 700);
      else blade(end, last, 0.025, col, 0.004, "leaf", true);
    }
  } else if (kind === "clover") {
    function petiole(a, b, col, th, curve) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy) || 1,
        nx = -dy / l,
        ny = dx / l;
      const P = (t, side = 0) => [
        a[0] + dx * t + nx * (curve * Math.sin(t * Math.PI) + side),
        a[1] + dy * t + ny * side,
      ];
      const w = (t) => th * (0.3 + 0.7 * Math.pow(1 - t, 0.75));
      const grad = c.createLinearGradient(...a, ...b);
      grad.addColorStop(0, css(col, -35));
      grad.addColorStop(0.65, css(col, -9));
      grad.addColorStop(1, css(col, 7));
      const shapePath = new Path2D();
      shapePath.moveTo(...P(0, w(0)));
      for (let j = 1; j <= 18; j++) shapePath.lineTo(...P(j / 18, w(j / 18)));
      for (let j = 18; j >= 0; j--) shapePath.lineTo(...P(j / 18, -w(j / 18)));
      shapePath.closePath();
      c.fillStyle = grad;
      c.fill(shapePath);

      if (relief) {
        relief.fillStyle = "rgb(149,165,157)";
        relief.fill(shapePath);
      }
      if (detail > 0.25) {
        c.strokeStyle = css(col, 16);
        c.globalAlpha = 0.28 * detail;
        c.lineWidth = Math.max(0.001, 0.33 / W);
        c.beginPath();
        c.moveTo(...P(0, w(0) * 0.28));
        for (let j = 1; j <= 18; j++) c.lineTo(...P(j / 18, w(j / 18) * 0.28));
        c.stroke();
        c.globalAlpha = 1;
      }
    }
    function leaflet(node, ang, L, B, col, i) {
      const dx = Math.cos(ang),
        dy = Math.sin(ang),
        nx = -dy,
        ny = dx,
        asym = (rnd(i, 151) - 0.5) * edge * 0.18;
      const P = (t, h = 0) => [node[0] + dx * L * t + nx * B * h, node[1] + dy * L * t + ny * B * h];
      const base = P(0.015),
        tip = P(0.96),
        grad = c.createLinearGradient(...base, ...tip);
      grad.addColorStop(0, css(col, -28));
      grad.addColorStop(0.45, css(col, 3));
      grad.addColorStop(1, css(col, 18));
      const shapePath = new Path2D();
      shapePath.moveTo(...base);
      shapePath.bezierCurveTo(...P(0.16, 0.62), ...P(0.48, 1.05 + asym), ...P(0.73, 0.93 + asym));
      shapePath.bezierCurveTo(...P(1.01, 0.82), ...P(1.035, 0.24), ...P(0.95, 0));
      shapePath.bezierCurveTo(...P(1.03, -0.23), ...P(1.005, -0.81), ...P(0.75, -0.93 + asym));
      shapePath.bezierCurveTo(...P(0.48, -1.05 + asym), ...P(0.16, -0.62), ...base);
      shapePath.closePath();
      c.fillStyle = grad;
      c.fill(shapePath);
      c.save();
      c.clip(shapePath);

      if (relief) {
        const m = relief;
        m.save();
        m.setTransform(c.getTransform());
        const g = m.createLinearGradient(...P(0.58, -1), ...P(0.58, 1));
        const z = (rnd(i, 412) - 0.5) * 40;
        for (const [u, v] of [
          [0, 99],
          [0.32, 149],
          [0.5, 124],
          [0.73, 153],
          [1, 97],
        ])
          g.addColorStop(u, css([v + z, 233 - v * 0.57, 20 + v * 0.48]));
        m.fillStyle = g;
        m.fill(shapePath);
        m.restore();
      }
      // Curved, soft cross-light gives the leaflet a rounded surface without
      // turning each leaf into a pair of hard geometric triangles.
      const across = c.createLinearGradient(...P(0.58, -1), ...P(0.58, 1));
      across.addColorStop(0, "rgba(0,0,0,0.20)");
      across.addColorStop(0.43, "rgba(0,0,0,0.03)");
      across.addColorStop(0.68, "rgba(220,238,170,0.12)");
      across.addColorStop(1, "rgba(0,0,0,0.12)");
      c.fillStyle = across;
      c.fillRect(node[0] - L - B, node[1] - L - B, (L + B) * 2, (L + B) * 2);
      if (detail > 0.01) {
        c.strokeStyle = css(col, 28);
        c.lineWidth = Math.max(0.0012, 0.38 / W);
        c.globalAlpha = 0.45 * detail;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(...P(0.22));
        c.lineTo(...P(0.91));
        c.stroke();
        for (let k = 0; k < 4; k++) {
          const t = 0.32 + k * 0.13;
          for (const sign of [-1, 1]) {
            c.beginPath();
            c.moveTo(...P(t));
            c.quadraticCurveTo(...P(t + 0.05, sign * 0.4), ...P(t + 0.13, sign * 0.82));
            c.stroke();
          }
        }
        // The characteristic pale V-shaped marking of white clover.
        c.strokeStyle = css(col, 62);
        c.globalAlpha = (0.23 + 0.27 * rnd(i, 159)) * detail;
        c.lineWidth = Math.max(0.0017, L * 0.048);
        c.beginPath();
        c.moveTo(...P(0.57, -0.83));
        c.quadraticCurveTo(...P(0.72, -0.31), ...P(0.72));
        c.quadraticCurveTo(...P(0.72, 0.31), ...P(0.57, 0.83));
        c.stroke();
      }
      c.restore();
    }
    // White clover grows from prostrate runners; a single petiole carries
    // a palmately compound leaf. All three leaflets share one compact joint.
    const n = Math.round(5 + 15 * density),
      heads = [],
      tiers = 3,
      perTier = Math.ceil(n / tiers);
    for (let i = 0; i < n; i++) {
      const tier = Math.floor(i / perTier) / (tiers - 1),
        slot = i % perTier,
        rank = (slot + 0.5 + (rnd(i, 4) - 0.5) * 0.53) / perTier,
        x = 0.5 + (rank - 0.5) * S * 0.94 + (rnd(i, 17) - 0.5) * clumps * 0.065,
        h = H * (0.26 + 0.33 * (1 - tier)) * (1 + (rnd(i, 3) - 0.5) * heightVar * 0.38),
        r = (0.091 + 0.091 * width) * (0.86 + 0.22 * rnd(i, 61)) * (1 - 0.19 * tier),
        y = clamp(rootY - h, 0.17, 0.89),
        phase = (rnd(i, 62) - 0.5) * 0.88,
        ax = clamp(x + (rnd(i, 1) - 0.5) * S * bend * 0.21, 0.075, 0.925);
      heads.push({
        i,
        a: [ax, rootY - rnd(i, 2) * 0.006],
        node: [clamp(x, r * 0.94, 1 - r * 0.94), y],
        r,
        phase,
        h,
        tilt: mix(0.64, 0.98, rnd(i, 66)),
      });
    }
    heads.sort((a, b) => b.h - a.h);
    for (const { i, a, node, r, phase, tilt } of heads) {
      // Strong leaf-to-leaf color coherence; age affects the entire compound leaf.
      const health = rnd(i, 23) < dry * 0.45 ? dry * 0.48 : 0,
        shade = 0.12 + variation * rnd(i, 19) * 0.58,
        col = base.map((v, j) => mix(mix(v, alt[j], shade), accent[j], health)),
        th = (0.0028 + 0.0032 * stemWidth) * (0.8 + 0.35 * rnd(i, 81)),
        cur = (rnd(i, 6) - 0.5) * bend * 0.022;
      petiole(a, node, col, th, cur);
      c.save();
      c.translate(...node);
      c.rotate(phase);
      c.scale(1, tilt * (1 - droop * 0.16));
      for (let j = 0; j < 3; j++) {
        const ang = -Math.PI / 2 + (j * 2 * Math.PI) / 3 + (rnd(i, 90 + j) - 0.5) * (0.05 + spacing * 0.12),
          L = r * (0.9 + 0.17 * rnd(i, 94 + j)),
          B = L * (0.39 + 0.15 * width),
          tone = col.map((v) => clamp(v + (rnd(i, 98 + j) - 0.5) * 10, 0, 255));
        leaflet([0, 0], ang, L, B, tone, i * 3 + j);
      }
      c.restore();
    }
  } else {
    // Position-dependent growth: construct the main shoot, attach organs at its
    // internodes, then optionally grow short axillary shoots from those nodes.
    const isFlower = kind === "wildflower",
      sunflower = isFlower && g.flowerType === "sunflower",
      spike = isFlower && g.flowerType === "foxglove",
      lace = isFlower && g.flowerType === "lace",
      n = Math.round(isFlower ? 1 + 11 * density : 3 + 9 * density),
      shoots = [];
    for (let i = 0; i < n; i++) {
      const a = root(i),
        tier = clamp((i + 0.5) / n + (rnd(i, 3) - 0.5) * 0.15, 0, 1),
        h = H * mix(0.76, 0.4 + 0.57 * tier, heightVar),
        lean = (rnd(i, 4) - 0.5) * S * 0.86;
      const margin = isFlower ? (sunflower || lace ? 0.145 : spike ? 0.085 : 0.105) : 0.036;
      const headX =
        isFlower && n === 1
          ? 0.5 + lean * 0.35
          : sunflower && n <= 5
            ? 0.5 + ((i + 0.5) / n - 0.5) * S * 1.14 + lean * 0.13
            : a[0] + lean;
      if (sunflower && n <= 5) a[0] = mix(a[0], headX, 0.79);
      const tip = [clamp(headX, margin, 1 - margin), Math.max(margin, a[1] - h + droop * 0.045)],
        col = palette(i);
      // Keep nearby blooms from converging on the same point as stems bend.
      if (isFlower) {
        let best = tip.slice(),
          clearance = 0;
        for (let attempt = 0; attempt < 7; attempt++) {
          const px = clamp(tip[0] + (attempt ? (rnd(i, 480 + attempt) - 0.5) * S * 0.47 : 0), margin, 1 - margin);
          const py = clamp(tip[1] + (attempt ? (rnd(i, 490 + attempt) - 0.5) * 0.21 : 0), margin, 0.88);
          let nearest = 1;
          for (const other of shoots)
            nearest = Math.min(nearest, Math.hypot(other.tip[0] - px, (other.tip[1] - py) * 1.17));
          if (nearest > clearance) {
            best = [px, py];
            clearance = nearest;
          }
          if (clearance > (0.042 + 0.117 * flowerSize) * (sunflower ? 1.45 : 1)) break;
        }
        tip[0] = best[0];
        tip[1] = best[1];
      }
      shoots.push({ i, a, tip, col, h });
    }
    shoots.sort((a, b) => b.h - a.h);
    // Age offsets are strongest halfway through development, so both endpoints
    // still yield an entirely closed or open plant for any spread.
    function maturity(offset) {
      return clamp(bloomStage - 4 * bloomStage * (1 - bloomStage) * ageSpread * offset, 0, 1);
    }
    function flower(node, i, scale, age, tilt) {
      const open = clamp((age - 0.14) / 0.68, 0, 1),
        bud = age < 0.15;
      const type = g.flowerType,
        poppy = type === "poppy",
        sun = type === "sunflower",
        cosmos = type === "cosmos",
        corn = type === "cornflower";
      const R = (k) => rnd(i + 20001, k),
        tau = 2 * Math.PI;
      const radius =
        (0.019 + 0.061 * flowerSize) *
        scale *
        (sun ? 1.44 : poppy ? 1.12 : 1) *
        (0.79 + 0.38 * R(77)) *
        (0.71 + 0.29 * open);
      const phase = R(79) * tau,
        view = ((sun ? 0.59 : poppy ? 0.35 : 0.32) + R(86) * (sun ? 0.37 : 0.63)) * (0.52 + 0.48 * open),
        lift = Math.sqrt(1 - view * view);
      const tone = (R(51) - 0.45) * variation * 45,
        petals = poppy ? 4 : cosmos ? 8 : sun ? 32 : corn ? 13 : 14 + Math.floor(R(78) * 8);
      const disc = sun ? 0.49 : poppy ? 0.21 : corn ? 0.33 : cosmos ? 0.23 : 0.28;
      c.save();
      c.translate(...node);
      c.rotate(tilt * 0.56 + (R(82) - 0.5) * (sun ? 0.68 : 1.1));
      c.scale(radius, radius);
      if (relief) {
        relief.save();
        relief.setTransform(c.getTransform());
      }
      if (bud) {
        if (relief) {
          relief.fillStyle = "rgb(174,168,146)";
          relief.beginPath();
          relief.ellipse(0, -0.19, 0.27, 0.43, 0, 0, tau);
          relief.fill();
          relief.restore();
        }
        c.rotate((R(99) - 0.5) * 0.86);
        const shell = c.createLinearGradient(-0.26, 0, 0.28, 0);
        shell.addColorStop(0, css(alt, -32));
        shell.addColorStop(0.38, css(base, 33));
        shell.addColorStop(1, css(alt, -22));
        c.fillStyle = shell;
        c.beginPath();
        c.ellipse(0, -0.19, 0.27, 0.43, 0, 0, tau);
        c.fill();
        c.fillStyle = css(accent, tone - 18);
        c.beginPath();
        c.moveTo(-0.13, -0.52);
        c.quadraticCurveTo(0.07, -0.88, 0.16, -0.52);
        c.lineTo(0.06, -0.14);
        c.fill();
        c.restore();
        return;
      }
      // Project each ray from a tilted flower head. Height along the ray bends the tips
      // out of the plane, and the folds on the two edges have different phases.
      const rays = Array.from({ length: petals }, (_, j) => {
        const angle = phase + (tau * (j + 0.14 * (R(100 + j) - 0.5))) / petals;
        return { j, x: Math.cos(angle), y: Math.sin(angle) };
      }).sort((a, b) => a.y - b.y);
      function ray({ j, x, y }) {
        const len = 0.83 + R(150 + j) * 0.28,
          spread =
            (poppy ? 0.81 : cosmos ? 0.44 : sun ? 0.119 : corn ? 0.225 : 2.65 / petals) *
            (0.77 + 0.36 * R(180 + j));
        const curl = (R(220 + j) - 0.5) * 0.34,
          twist = (R(250 + j) - 0.5) * 0.48;
        const cup =
          0.81 * (1 - open) +
          (poppy ? 0.32 : cosmos ? 0.18 : sun ? -0.1 : 0.06) +
          0.29 * (R(280 + j) - 0.5) -
          droop * 0.14;
        const fold = R(350 + j) * tau,
          back = 1 - y * lift;
        function point(t, k) {
          const w =
            spread *
            (poppy
              ? Math.sin(Math.PI * t ** 1.24) ** 0.68
              : cosmos || corn
                ? Math.sin(1.98 * t) ** 1.2
                : Math.sin(Math.PI * t ** 1.34) ** (sun ? 0.86 : 0.48));
          const dir =
            (disc * 0.49 + (len - disc * 0.49) * t) * (0.25 + 0.75 * open) +
            (poppy ? 0.052 * Math.sin(19 * t + k * 5 + fold) * t : 0);
          const lateral = (w * k + curl * t * t) * (0.39 + 0.61 * open);
          // Extra extension near the margin gives a fluted rim as petals expand.
          const ripple =
            (poppy ? 0.115 : cosmos ? 0.071 : 0.036) * open * k * k * t * Math.sin(13 * t + 4 * k + fold);
          const z =
            ripple +
            cup * t * (1 - open + t * open) +
            0.13 * Math.sin(Math.PI * t) +
            w * (twist * k + 0.14 * k * k + 0.053 * Math.sin(fold + 12 * k + 3 * t));
          return [dir * x - y * lateral, (dir * y + x * lateral) * view - z * lift];
        }
        const light = tone + back * 11 + (R(398 + j) - 0.5) * 31 - 15,
          grad = c.createLinearGradient(...point(0.02, 0), ...point(1, 0));
        grad.addColorStop(0, css(poppy ? [33, 15, 24] : accent, -65));
        grad.addColorStop(0.31, css(accent, light - 36));
        grad.addColorStop(0.71, css(accent, light + 9));
        grad.addColorStop(1, css(accent, light + 31));
        c.save();
        const petal = new Path2D();
        for (let n = 0; n <= 12; n++) petal.lineTo(...point(n / 12, -1));
        if (cosmos || corn) {
          const steps = corn ? 10 : 24;
          for (let n = 1; n < steps; n++) {
            const k = (n * 2) / steps - 1;
            const scallop = corn
              ? n % 2
                ? 0.21
                : 0
              : cosmos
                ? 0.041 * (1 + Math.cos(k * 12))
                : 0.026 * Math.sin(17 * k + fold);
            petal.lineTo(...point(clamp(1 - 0.17 * k * k - scallop, 0.58, 1), k));
          }
        }
        for (let n = 12; n >= 0; n--) petal.lineTo(...point(n / 12, 1));
        petal.closePath();
        c.fillStyle = grad;
        c.fill(petal);
        c.clip(petal);
        if (relief) {
          const g = relief.createLinearGradient(...point(0, 0), ...point(1, 0));
          g.addColorStop(0, "rgb(116,184,86)");
          g.addColorStop(0.55, css([172 + 20 * y, 141, 57]));
          g.addColorStop(1, css([108 + 38 * y + 32 * cup, 180, 29]));
          relief.fillStyle = g;
          relief.fill(petal);
          relief.save();
          relief.clip(petal);
          relief.globalAlpha = 0.23 * detail;
          relief.strokeStyle = "rgb(201,154,73)";
          relief.lineWidth = 0.024;
          relief.beginPath();
          relief.moveTo(...point(0.18, 0));
          relief.quadraticCurveTo(...point(0.55, 0), ...point(0.95, 0));
          relief.stroke();
          relief.restore();
        }
        const flutes = c.createLinearGradient(...point(0.72, -1), ...point(0.72, 1));
        for (let n = 0; n <= 12; n++) {
          const v = 0.7 * Math.cos(n * 1.75 + fold) + 0.54 * Math.sin(n * 0.47);
          flutes.addColorStop(
            n / 12,
            v > 0 ? "rgba(255,231,189," + v * 0.18 + ")" : "rgba(49,13,9," + -v * 0.21 + ")",
          );
        }
        c.fillStyle = flutes;
        c.fillRect(-2, -2, 4, 4);
        if (detail > 0.1 && radius * W > 8) {
          c.lineWidth = Math.max(0.008, 0.42 / (radius * W));
          c.globalAlpha = 0.32 * detail;
          for (let n = -3; n <= 3; n++) {
            const k = n * 0.25;
            c.strokeStyle = css(accent, n % 2 ? -68 : 61);
            c.beginPath();
            c.moveTo(...point(0.15, k));
            c.quadraticCurveTo(...point(0.56, k + 0.08), ...point(0.97, k));
            c.stroke();
          }
        }
        c.restore();
      }
      const front = mix(0.02, poppy ? 0.76 : 1.01, open);
      for (const petal of rays) if (petal.y < front) ray(petal);
      c.save();
      c.scale(0.32 + 0.68 * open, (view + 0.16 * (1 - view)) * open);
      if (relief) {
        relief.save();
        relief.setTransform(c.getTransform());
        const dome = relief.createRadialGradient(0, 0, 0, 0, 0, disc);
        dome.addColorStop(0, "rgb(215,214,239)");
        dome.addColorStop(0.7, "rgb(198,205,217)");
        dome.addColorStop(1, "rgb(135,188,148)");
        relief.fillStyle = dome;
        relief.beginPath();
        relief.arc(0, 0, disc, 0, tau);
        relief.fill();
      }
      const disk = poppy ? [46, 30, 37] : sun ? [78, 47, 22] : corn ? [47, 33, 95] : [208, 139, 31];
      const grad = c.createRadialGradient(-disc * 0.17, -disc * 0.3, 0, 0, 0, disc);
      grad.addColorStop(0, css(disk, -22));
      grad.addColorStop(0.79, css(disk, 28));
      grad.addColorStop(1, css(disk, -39));
      c.fillStyle = grad;
      c.beginPath();
      c.arc(0, 0, disc, 0, tau);
      c.fill();
      const florets = Math.round((sun ? 344 : 65) * (0.45 + 0.7 * detail)),
        golden = Math.PI * (3 - Math.sqrt(5));
      for (let j = 0; j < florets; j++) {
        const t = Math.sqrt((j + 0.5) / florets),
          a = j * golden + phase,
          d = disc * t;
        const x = Math.cos(a) * d,
          y = Math.sin(a) * d,
          size = (disc / Math.sqrt(florets)) * (0.55 + 0.58 * R(500 + j));
        c.fillStyle = css(sun && t > 0.87 ? [170, 108, 23] : disk, R(1000 + j) * 61 - 32 - (24 * y) / disc);
        c.beginPath();
        c.ellipse(x, y, size, size * 0.64, a, 0, tau);
        c.fill();
        if (relief) {
          relief.fillStyle = css([211 - 45 * t + R(500 + j) * 32, 224, 213]);
          relief.beginPath();
          relief.ellipse(x, y, size, size * 0.64, a, 0, tau);
          relief.fill();
        }
      }
      if (poppy) {
        for (let n = 0; n < 32; n++) {
          const a = (n * tau) / 32,
            d = 0.18 + 0.11 * R(1870 + n);
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
          c.strokeStyle = "#1b1725";
          c.lineWidth = 0.015;
          c.stroke();
          c.beginPath();
          c.ellipse(Math.cos(a) * d, Math.sin(a) * d, 0.025, 0.012, a, 0, tau);
          c.fillStyle = css([69, 48, 58], R(1520 + n) * 55 - 32);
          c.fill();
        }
        c.fillStyle = "#89924f";
        c.beginPath();
        c.arc(0, 0, 0.094, 0, tau);
        c.fill();
        c.strokeStyle = "#31331a";
        c.lineWidth = 0.013;
        for (let n = 0; n < 10; n++) {
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(0.083 * Math.cos((tau * n) / 10), 0.083 * Math.sin((tau * n) / 10));
          c.stroke();
        }
      }
      c.restore();
      if (relief) relief.restore();
      for (const petal of rays) if (petal.y >= front) ray(petal);
      if (relief) relief.restore();
      c.restore();
    }
    // A raceme opens from the base upwards. Individual pedicels project
    // around one side of the axis, with the near bells drawn last.
    function raceme(path, i, col, scale, offset) {
      const count = Math.round(13 + 11 * (1 - spacing)),
        side = path(1)[0] > 0.83 ? -1 : path(1)[0] < 0.17 ? 1 : rnd(i, 431) < 0.5 ? -1 : 1;
      const bells = Array.from({ length: count }, (_, j) => {
        const f = (j + 0.24 * rnd(i, j + 718)) / (count - 0.75),
          angle = 1.36 * Math.sin(j * 2.4 + i);
        return { f, j, angle, depth: Math.sin(angle) };
      }).sort((a, b) => a.depth - b.depth);
      for (const { f, j, angle, depth } of bells) {
        const R = (k) => rnd(i * 41 + j + 7302, k),
          age = maturity(offset + 1.45 * f - 0.48);
        const open = clamp((age - 0.13) * 1.6, 0, 1),
          p = path(0.49 + 0.51 * f);
        const size = (0.027 + 0.057 * flowerSize) * scale * (1 - 0.44 * f) * (0.78 + 0.28 * R(2));
        const x = side * Math.cos(angle),
          q = [limit(p[0] + x * size * 0.31), p[1] - size * 0.14];
        stem(p, q, col, 0.003 * scale, -0.002);
        c.save();
        c.translate(...q);
        c.scale(side * size, size);
        c.rotate(-1.26 + open * (1.54 + droop * 0.68) + 0.31 * (R(4) - 0.5));
        c.scale((0.58 + 0.42 * Math.abs(x)) * (0.56 + 0.44 * open), 0.58 + 0.42 * open);
        const tint = depth * 21 - 15 + variation * (R(7) - 0.5) * 54;
        const color = accent.map((v, k) => mix(col[k], v, Math.min(1, age * 3)));
        const skin = c.createLinearGradient(0, -0.3, 0, 0.35);
        skin.addColorStop(0, css(color, tint - 28));
        skin.addColorStop(0.27, css(color, tint + 52));
        skin.addColorStop(0.64, css(color, tint + 5));
        skin.addColorStop(1, css(color, tint - 70));
        c.beginPath();
        c.moveTo(-0.06, 0);
        c.bezierCurveTo(0.09, -0.33, 0.62, -0.19, 0.86, -0.32);
        c.bezierCurveTo(1.06, -0.2, 0.91, 0.13, 1.12, 0.28);
        c.bezierCurveTo(0.65, 0.46, 0.63, 0.2, 0.31, 0.2);
        c.quadraticCurveTo(0.08, 0.18, -0.06, 0);
        c.fillStyle = skin;
        c.fill();
        if (open > 0.1 && depth > -0.68) {
          c.save();
          c.translate(0.91, 0.026);
          c.scale(open * (0.38 + 0.61 * depth + 0.42), open);
          const throat = c.createLinearGradient(0, -0.3, 0, 0.32);
          throat.addColorStop(0, css(color, -96));
          throat.addColorStop(0.55, css(color, 2));
          throat.addColorStop(1, "#fff1e0");
          c.fillStyle = throat;
          c.beginPath();
          c.ellipse(0, 0, 0.22, 0.307, -0.27, 0, Math.PI * 2);
          c.fill();
          c.clip();
          for (let n = 0; n < 18 * detail; n++) {
            c.beginPath();
            c.arc((R(10 + n) - 0.5) * 0.39, R(40 + n) * 0.34 - 0.06, 0.012 + 0.023 * R(70 + n), 0, Math.PI * 2);
            c.strokeStyle = "#ffebda";
            c.lineWidth = 0.016;
            c.stroke();
            c.fillStyle = css(color, -103);
            c.fill();
          }
          c.restore();
        }
        c.fillStyle = css(col, tint);
        c.beginPath();
        c.moveTo(-0.14, 0);
        c.lineTo(0.26, -0.2);
        c.lineTo(0.1, 0);
        c.lineTo(0.28, 0.13);
        c.fill();
        c.restore();
      }
    }
    // Compound umbel: two branching orders with a cupped immature head.
    function umbel(tip, i, col, scale, age) {
      const radius = (0.033 + 0.088 * flowerSize) * scale,
        phase = rnd(i, 95) * 6.28;
      const count = 14 + Math.round(7 * detail),
        clusters = [];
      for (let j = 0; j < count; j++) {
        const a = j * 2.399963 + phase,
          r = Math.sqrt((j + 0.5) / count),
          x = r * Math.cos(a),
          z = r * Math.sin(a);
        const p = [
          tip[0] + radius * x * (0.27 + 0.73 * age),
          tip[1] +
            radius *
              (0.28 * z -
                0.58 +
                (0.38 * age - 0.24) * r * r +
                0.13 * x * Math.sin(phase) +
                0.09 * rnd(i, 420 + j)),
        ];
        stem(tip, p, col, 0.0016 * scale, x * radius * 0.08);
        clusters.push({ p, z, j, r });
      }
      for (const { p, z, j, r } of clusters.sort((a, b) => a.z - b.z)) {
        const local = clamp(age * 1.23 + 0.38 * r - 0.36, 0, 1);
        for (let k = 0; k < 9 + detail * 9; k++) {
          const R = (q) => rnd(i * 100 + j, k * 7 + q),
            a = k * 2.399963 + phase,
            l = radius * (0.09 + 0.14 * local) * Math.sqrt(k / 18);
          const q = [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l * 0.48 - radius * 0.082];
          c.strokeStyle = css(col, 16);
          c.lineWidth = 0.00086 * scale;
          c.beginPath();
          c.moveTo(...p);
          c.lineTo(...q);
          c.stroke();
          const size = radius * (0.019 + 0.044 * local) * (0.62 + 0.55 * R(1));
          const color = accent.map((v, b) => mix(col[b], v, local));
          c.fillStyle = css(color, 30 * z + R(3) * 49 - 34);
          for (let m = 0; m < 5; m++) {
            const b = a + m * 1.257;
            c.beginPath();
            c.ellipse(
              q[0] + size * 0.56 * Math.cos(b),
              q[1] + size * 0.39 * Math.sin(b),
              size * 0.58,
              size * 0.39,
              b,
              0,
              Math.PI * 2,
            );
            c.fill();
          }
          c.fillStyle = css(col, 42);
          c.beginPath();
          c.arc(...q, size * 0.22, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    // Follow the stem centreline for longitudinal highlights and fine hairs.
    function botanicalAxis(path, th, col, id, rooted) {
      paintAxis(path, th, col, rooted);
      if (th * W < 1.4) return;
      function side(t, k) {
        const p = path(t),
          a = path(Math.max(0, t - 0.01)),
          b = path(Math.min(1, t + 0.01));
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          w = th * 0.5 * (0.27 + 0.73 * (1 - t) ** 0.68) * (rooted ? 1 + 0.5 * (1 - t) ** 5 : 1);
        const f = (k * w) / (Math.hypot(dx, dy) || 1);
        return [p[0] - dy * f, p[1] + dx * f];
      }
      c.save();
      for (const k of [-0.82, -0.51, -0.24, 0.22, 0.67]) {
        c.strokeStyle = k === -0.51 ? "#ecf699" : k === -0.24 ? "#b9c97f" : "#182515";
        c.globalAlpha = (k === -0.51 ? 0.33 : 0.22) * (0.6 + 0.4 * detail);
        c.lineWidth = th * (k === 0.67 ? 0.14 : 0.068);
        c.beginPath();
        for (let j = 0; j <= 28; j++) c.lineTo(...side(j / 28, k));
        c.stroke();
      }
      if ((sunflower || spike || g.flowerType === "poppy") && W >= 480) {
        c.lineWidth = 0.00046;
        c.globalAlpha = 0.54 * detail;
        c.strokeStyle = "#eef4ce";
        c.beginPath();
        for (let j = 0; j < 150 * detail; j++) {
          const t = rnd(id, j + 1211),
            k = j % 2 ? 1 : -1,
            p = side(t, k);
          c.moveTo(...p);
          c.lineTo(p[0] + k * (0.001 + 0.003 * rnd(id, j + 1411)), p[1] - 0.003 * rnd(id, j + 1611));
        }
        c.stroke();
      }
      c.restore();
    }
    // Project a hanging blade around a curved midrib. Its basal lobes extend
    // back over the petiole. The same mapping anchors the vein network.
    function broadBlade(pos, angle, t, projection, L, col, id, scale) {
      const R = (k) => rnd(id + 60171, k),
        phase = R(1) * 6.28;
      const pitch = R(13),
        rise = spike ? 0.52 + 0.37 * t : -0.07 + 0.65 * t + 0.73 * pitch;
      // Roll changes along the blade. Near edge-on leaves can turn through
      // the viewing plane and reveal their underside at the tip.
      const roll0 = leafRotation * (R(2) - 0.5) * (spike ? 1.4 : 4.35);
      const twist = (R(11) - 0.5) * leafTwist * (spike ? 1.8 : 3.7);
      const roll = (u) => roll0 + twist * (u - 0.28) + 0.12 * Math.sin(phase + 5 * u);
      const bearing = R(14) * 2 - 1;
      const foot = [
        pos[0] + angle * L * projection * (spike ? 0.12 : 0.3 + 0.15 * R(4)),
        pos[1] - L * (spike ? 0.07 : 0.13 + 0.19 * R(5)),
      ];
      const pet = (u) => [mix(pos[0], foot[0], u), mix(pos[1], foot[1], u) - 0.045 * L * Math.sin(Math.PI * u)];
      paintAxis(pet, scale * (0.004 + 0.006 * stemWidth), col);
      const len = L * (0.9 + 0.19 * R(12)),
        fall = (0.09 + droop * (0.39 + R(15)) + 0.44 * R(7) + 0.4 * (1 - t)) * (spike ? 0.56 : 1);
      const half = (sunflower ? 0.39 : 0.225) * (0.5 + 0.5 * width) * (0.57 + 0.43 * R(8));
      const steps = 18 + Math.floor(R(10) * 9);
      function P(u, k = 0) {
        const w = half * Math.sin(Math.PI * u ** (sunflower ? 0.56 : 0.91)) ** (sunflower ? 0.81 : 0.72);
        const v = k * w * (1 + 0.09 * Math.sin(phase + u * 17 + k * 1.9));
        const r = roll(u),
          face = Math.cos(r),
          depth = Math.sin(r);
        const x =
          u * projection * (1 - 0.18 * fall * u * u) -
          Math.abs(v) * (sunflower ? 0.55 : 0.06) * (1 - u) ** 3 +
          v * ((rise - 2.34 * fall * u ** 1.34) * 0.48 * face + bearing * 0.52 * depth) +
          0.1 * bend * bearing * Math.sin(Math.PI * u);
        const y =
          -rise * u +
          fall * u ** 2.34 +
          v * face +
          0.15 * Math.abs(v) * face +
          0.029 * bend * Math.sin(u * 8 + phase) * u;
        return [foot[0] + angle * len * x, foot[1] + len * y];
      }
      c.save();
      const outline = new Path2D();
      outline.moveTo(...foot);
      for (const sign of [1, -1])
        for (let j = 1; j <= steps; j++) {
          const u = sign === 1 ? j / steps : 1 - j / steps,
            noise = R(50 + j + sign * 30);
          const tooth = (spike ? 0.04 : 0.085) * (0.45 + edge * 1.55) * (0.6 + noise);
          outline.lineTo(...P(u - (sign * (0.17 + 0.34 * noise)) / steps, sign * (1 + tooth)));
          outline.lineTo(...P(u, sign));
        }
      outline.closePath();
      c.clip(outline);
      if (relief) {
        const m = relief;
        m.save();
        m.clip(outline);
        const cross = m.createLinearGradient(...P(0.38, -1), ...P(0.38, 1));
        const lean = Math.sin(roll(0.38)) * 34,
          baseHeight = 119 + bearing * 27;
        cross.addColorStop(0, css([baseHeight - lean - 16, 185, 58]));
        cross.addColorStop(0.49, css([baseHeight + 24, 139, 91]));
        cross.addColorStop(1, css([baseHeight + lean - 16, 176, 56]));
        m.fillStyle = cross;
        m.fillRect(0, 0, 1, 1.08);
        const arch = m.createLinearGradient(...P(0), ...P(1));
        arch.addColorStop(0, "rgb(74,195,128)");
        arch.addColorStop(0.46, "rgb(216,128,93)");
        arch.addColorStop(1, "rgb(54,202,44)");
        m.globalAlpha = 0.43;
        m.fillStyle = arch;
        m.fillRect(0, 0, 1, 1.08);
        m.globalAlpha = 0.49 * detail;
        m.strokeStyle = "rgb(197,178,161)";
        m.lineWidth = 0.021 * len;
        m.beginPath();
        for (let j = 0; j <= 24; j++) m.lineTo(...P(j / 24));
        m.stroke();
      }
      const grad = c.createLinearGradient(...P(0), ...P(1));
      grad.addColorStop(0, css(col, -36));
      grad.addColorStop(0.35, css(col, 3 + 18 * Math.sin(roll(0.35))));
      grad.addColorStop(0.66, css(col, 12 + 23 * Math.sin(roll(0.66))));
      grad.addColorStop(1, css(col, -16 + 24 * Math.sin(roll(1))));
      c.fillStyle = grad;
      c.fillRect(0, 0, 1, 1.08);
      for (const sign of [-1, 1]) {
        const shade = c.createLinearGradient(...P(0.41, 0), ...P(0.41, sign));
        shade.addColorStop(0, "#13261966");
        shade.addColorStop(0.39, sign < 0 ? "#f6ffbb30" : "#1b271a18");
        shade.addColorStop(1, "#0c20155e");
        c.beginPath();
        for (let m = 0; m <= 20; m++) c.lineTo(...P(m / 20));
        for (let m = 20; m >= 0; m--) c.lineTo(...P(m / 20, sign * 1.5));
        c.fillStyle = shade;
        c.fill();
        const count = sunflower ? 6 : 10;
        for (let j = 0; j < count; j++) {
          const a = j === 0 ? 0.01 : 0.09 + (0.73 * j) / count + (R(j + 114 + sign * 11) - 0.5) * 0.05;
          const b = Math.min(0.98, a + (sunflower && j === 0 ? 0.34 : 0.15 + 0.09 * R(j + 82)));
          const vein = (f) => P(mix(a, b, f) + 0.025 * Math.sin(3.14 * f), sign * f ** 0.83);
          c.globalAlpha = 0.36 * detail;
          c.strokeStyle = css(col, 58);
          c.lineWidth = len * (j === 0 ? 0.013 : 0.006);
          const rib = new Path2D();
          for (let m = 0; m <= 9; m++) rib.lineTo(...vein(m / 9));
          c.stroke(rib);
          if (relief) {
            relief.globalAlpha = 0.26 * detail;
            relief.lineWidth = c.lineWidth;
            relief.stroke(rib);
          }
          if (len * W > 36) {
            c.lineWidth = len * 0.0035;
            c.globalAlpha = 0.36 * detail;
            c.beginPath();
            for (let m = 1; m <= 4; m++) {
              const f = m * 0.18;
              c.moveTo(...vein(f));
              c.lineTo(...P(mix(a, b, f) + 0.07, sign * (f + 0.19)));
            }
            c.stroke();
          }
        }
        c.globalAlpha = 1;
      }
      if (len * W > 18) {
        for (let m = 0; m < 44 * detail; m++) {
          const u = R(201 + m),
            q = P(u, R(301 + m) * 2 - 1),
            r = len * (0.009 + 0.057 * R(401 + m));
          c.globalAlpha = 0.074 * detail;
          c.fillStyle = m % 2 ? "#bec475" : "#203216";
          c.beginPath();
          c.ellipse(...q, r, r * 0.54, u * 4, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.globalAlpha = 0.56 * detail;
      c.strokeStyle = css(col, 61);
      for (let m = 0; m < 20; m++) {
        c.lineWidth = len * (0.018 - 0.0008 * m);
        c.beginPath();
        c.moveTo(...P(m / 20));
        c.lineTo(...P((m + 1) / 20));
        c.stroke();
      }
      if (relief) relief.restore();
      c.restore();
    }
    function shoot(a, tip, col, i, scale = 1, secondary = false, delay = 0) {
      const dx = tip[0] - a[0],
        dy = tip[1] - a[1],
        curve = (rnd(i, 6) - 0.5) * bend * 0.14 * scale,
        ctrl1 = [limit(a[0] + dx * 0.26 + curve), a[1] + dy * 0.32],
        ctrl2 = [limit(a[0] + dx * 0.7 - curve * 0.4), a[1] + dy * 0.69];
      const path = (t) => {
        const q = 1 - t;
        return [
          q * q * q * a[0] + 3 * q * q * t * ctrl1[0] + 3 * q * t * t * ctrl2[0] + t * t * t * tip[0],
          q * q * q * a[1] + 3 * q * q * t * ctrl1[1] + 3 * q * t * t * ctrl2[1] + t * t * t * tip[1],
        ];
      };
      if (isFlower)
        botanicalAxis(
          path,
          (sunflower ? 0.008 + 0.012 * stemWidth : 0.004 + 0.009 * stemWidth) * scale,
          col,
          i,
          !secondary,
        );
      else paintAxis(path, (0.009 + 0.01 * stemWidth) * scale, col, !secondary);
      const nodes = Math.round(
          (sunflower ? 7 : spike ? 9 : isFlower ? 4 : 5) + (1 - spacing) * (isFlower ? 4 : 5),
        ),
        branches = [];
      for (let j = 0; j < nodes; j++) {
        const t =
            0.09 +
            ((j + 0.6 + (rnd(i, j + 11) - 0.5) * 0.68) / (nodes + 0.2)) *
              (spike ? 0.43 : sunflower ? 0.87 : isFlower ? 0.67 : 0.78),
          pos = path(t),
          azimuth =
            i * 2.39996323 +
            j * (isFlower ? 2.39996323 : Math.PI) +
            (sunflower ? rnd(i, 218) * 6.28 + 0.53 * rnd(i, j + 511) : 0),
          facing = Math.cos(azimuth),
          angle = facing < 0 ? -1 : 1,
          leafLen = (0.085 + 0.115 * width) * scale * (0.85 + 0.35 * rnd(i, j + 45)) * (0.95 - 0.48 * t),
          spreadLeaf = 0.65 + 0.35 * spread,
          L = leafLen * spreadLeaf * (sunflower || spike ? 1.38 : 1),
          projection = 0.3 + 0.7 * Math.abs(facing),
          petioleLen = L * 0.21,
          pet = [
            limit(pos[0] + angle * petioleLen * 0.83 * projection),
            Math.max(0.035, pos[1] - petioleLen * 0.38),
          ],
          end = [
            limit(pet[0] + angle * L * 0.84 * projection),
            Math.max(
              0.025,
              pet[1] - L * (0.05 + 0.8 * rnd(i, j + 70)) + droop * L * 0.44 + (sunflower ? 0.38 * L : 0),
            ),
          ];
        if (!sunflower && !spike) stem(pos, pet, col, 0.0046 * scale, 0);
        const leafColor = col.map((v) => clamp(v + (rnd(i, j + 110) - 0.5) * 22 + Math.sin(azimuth) * 8, 0, 255));
        const leafWidth = isFlower
          ? ({ lace: 0.024, cornflower: 0.077, poppy: 0.18 }[g.flowerType] ?? 0.24)
          : 0.34;
        if (sunflower || spike) {
          for (const side of sunflower && j < 2 ? [-1, 1] : [angle]) {
            const room = side > 0 ? 0.985 - pos[0] : pos[0] - 0.015;
            const size = Math.min(
              room / (1.36 * projection + 0.16),
              L * (sunflower ? 1.04 - 0.39 * t : 1.18 - 1.5 * t),
            );
            broadBlade(pos, side, t, projection, size, leafColor, i * 71 + j + side * 26, scale);
          }
        } else {
          if (lace)
            for (let k = 1; k < 7; k++) {
              const f = (k + 0.47 * rnd(i, 754 + j + k)) / 8,
                origin = [mix(pet[0], end[0], f), mix(pet[1], end[1], f)],
                l = L * (1 - f) * (0.32 + 0.23 * rnd(i, j * 7 + k + 640));
              for (const side of [-1, 1])
                blade(
                  origin,
                  [limit(origin[0] + angle * l), origin[1] + side * l * 0.72],
                  L * 0.035,
                  leafColor,
                  side * l * 0.12,
                  "fernleaf",
                  true,
                );
            }
          if (isFlower && g.flowerType === "cosmos") {
            const opposite = [
              limit(pos[0] - angle * L * 0.87 * projection),
              pos[1] - L * (0.21 + 0.42 * rnd(i, j + 161)),
            ];
            for (const [p, q] of [
              [pet, end],
              [pos, opposite],
            ]) {
              stem(p, q, leafColor, 0.0026 * scale);
              for (let m = 1; m <= 4; m++)
                for (const side of [-1, 1]) {
                  const f = 0.18 * m + 0.07 * rnd(i, m + j * 21 + 456),
                    origin = [mix(p[0], q[0], f), mix(p[1], q[1], f)];
                  const d = side * (1 - f) * (0.26 + 0.21 * rnd(i, m + j * 8 + 377));
                  blade(
                    origin,
                    [
                      limit(origin[0] + (q[0] - p[0]) * 0.29 - d * (q[1] - p[1])),
                      origin[1] + (q[1] - p[1]) * 0.29 + d * (q[0] - p[0]),
                    ],
                    L * 0.025,
                    leafColor,
                    side * L * (0.008 + 0.024 * rnd(i, m + j + 201)),
                    "leaf",
                  );
                }
            }
          } else {
            blade(
              pet,
              end,
              L * leafWidth * (0.56 + 0.46 * projection),
              leafColor,
              lace ? 0 : angle * (bend + 0.24) * L * (0.06 + 0.21 * rnd(i, j + 84)),
              isFlower && g.flowerType === "poppy" ? "lobed" : "leaf",
              true,
            );
          }
        }
        if (!secondary && j >= 1 && j < nodes - 1 && rnd(i, j + 240) < branching * 0.46) {
          const branchTip = [
            clamp(pos[0] + angle * (0.09 + 0.17 * spread) * scale, isFlower ? 0.1 : 0.025, isFlower ? 0.9 : 0.975),
            Math.max(isFlower ? 0.1 : 0.07, pos[1] - Math.abs(dy) * (0.34 + 0.2 * rnd(i, j + 280))),
          ];
          if (Math.hypot(branchTip[0] - pos[0], branchTip[1] - pos[1]) > 0.065)
            branches.push({
              a: pos,
              b: branchTip,
              id: i * 31 + j + 500,
              delay: 0.45 + 0.84 * t,
              scale: scale * (0.48 + 0.18 * rnd(i, j + 300)),
            });
        }
      }
      for (const branch of branches) shoot(branch.a, branch.b, col, branch.id, branch.scale, true, branch.delay);
      if (isFlower) {
        const offset = (rnd(i, 817) - 0.42) * 0.9 + delay;
        if (spike) raceme(path, i, col, scale, offset);
        else if (lace) umbel(tip, i, col, scale, maturity(offset));
        else flower(tip, i, scale, maturity(offset), Math.atan2(tip[0] - ctrl2[0], ctrl2[1] - tip[1]));
      } else {
        const l = (0.07 + 0.08 * width) * scale;
        blade(
          path(0.94),
          [limit(tip[0] + dx * 0.06), Math.max(0.025, tip[1] - l * 0.7)],
          l * 0.3,
          col,
          curve * 0.14,
          "leaf",
          true,
        );
      }
    }
    for (const { i, a, tip, col } of shoots) shoot(a, tip, col, i);
  }
  if (relief) fields.pixels = relief.getImageData(0, 0, W, W).data;
  return c.getImageData(0, 0, W, W).data;
}

function fieldBlade(u, v, blade, q, cols, seed) {
  return Math.sin(6.283 * (u * 124 + v * 17 + blade * 0.9)) * (0.35 + 0.65 * q);
}
