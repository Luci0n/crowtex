"use strict";

function patternCell(T, P, u, v, cols, rows, seed, stagger, widthVar = 0, lengthVar = 0) {
  let x = u,
    y = v,
    cn = cols,
    rn = rows,
    flip = false,
    offset = 0;
  if (P === "vertical" || P === "horizontal" || P === "lap") {
    x = v;
    y = u;
    flip = true;
  }
  if (P === "diagonal") {
    x = u + v;
    y = v - u;
    flip = true;
  }
  if (P === "chevron") {
    const n = Math.max(1, Math.round(rows / 2)),
      z = frac(v * n),
      zig = 1 - Math.abs(z * 2 - 1);
    x = u + (zig / n) * 0.42;
    y = v;
  }
  if (P === "herringbone") {
    const k = 3,
      n = Math.max(6, 6 * Math.round(cols / 3)),
      px = u * n,
      py = v * n,
      ix = Math.floor(px),
      iy = Math.floor(py),
      part = mod(ix + iy, 2 * k),
      turn = part < k,
      sx = turn ? ix - part : ix,
      sy = turn ? iy : iy - (part - k),
      fx = turn ? frac(py) : frac(px),
      fy = turn ? (px - sx) / k : (py - sy) / k;
    return {
      ix: mod(sx, n),
      row: mod(sy, n),
      fx,
      fy,
      ex: Math.min(fx, 1 - fx),
      ey: Math.min(fy, 1 - fy) * k,
      flip: turn,
      x: turn ? v : u,
      y: turn ? u : v,
      parity: mod(sx + sy, 2),
    };
  }
  if (P === "basket") {
    const n = Math.max(2, 2 * Math.round(cols / 2)),
      bx = Math.floor(u * n),
      by = Math.floor(v * n),
      a = frac(u * n),
      b = frac(v * n),
      turn = mod(bx + by, 2) === 1;
    const cross = turn ? b : a,
      along = turn ? a : b,
      j = Math.floor(cross * 2),
      fx = frac(cross * 2),
      fy = along;
    return {
      ix: mod(bx, n) * 2 + j,
      row: mod(by, n),
      fx,
      fy,
      ex: Math.min(fx, 1 - fx) * 0.5,
      ey: Math.min(fy, 1 - fy),
      flip: turn,
      x: turn ? v : u,
      y: turn ? u : v,
      parity: mod(bx + by + j, 2),
    };
  }
  if (P === "hex" || P === "random") {
    // Toroidal nearest-center polygons. The runner-up gives a joint-distance
    // estimate, so polygon silhouettes have actual recessed seams and relief.
    if (P === "hex") rn = Math.max(2, 2 * Math.round(rows / 2));
    const px = u * cn,
      py = v * rn,
      bx = Math.floor(px),
      by = Math.floor(py),
      jitter = P === "random" ? 0.68 : 0;
    let d1 = 1e9,
      d2 = 1e9,
      ix = 0,
      row = 0,
      fx = 0.5,
      fy = 0.5;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = bx + i,
          cy = by + j,
          wx = mod(cx, cn),
          wy = mod(cy, rn),
          off = P === "hex" ? mod(cy, 2) * 0.5 : 0,
          dx = px - (cx + 0.5 + off + (hash2(wx, wy, seed + 31) - 0.5) * jitter),
          dy = py - (cy + 0.5 + (hash2(wx, wy, seed + 32) - 0.5) * jitter),
          d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          ix = wx;
          row = wy;
          fx = clamp(0.5 + dx, 0, 1);
          fy = clamp(0.5 + dy, 0, 1);
        } else if (d < d2) d2 = d;
      }
    const edge = clamp((Math.sqrt(d2) - Math.sqrt(d1)) * 0.47, 0, 0.5);
    return { ix, row, fx, fy, ex: edge, ey: edge, flip: false, x: u, y: v, parity: mod(ix + row, 2) };
  }
  if (P === "endgrain") rn = Math.max(2, rows === 1 ? cols : rows);
  if (P === "slats") {
    cn = Math.min(48, cols * 3);
    rn = 1;
  }
  if (P === "ledge") {
    rn = Math.min(32, rows * 2);
    cn = Math.max(2, Math.round(cols * 0.75));
  }
  if (P === "stagger") rn = Math.max(2, 2 * Math.round(rn / 2));
  const wood = T === "wood";
  let woodCol = mod(Math.floor(x * cn), cn);
  if (wood && rn > 1 && P !== "endgrain")
    offset = P === "aligned" ? 0 : P === "staggered" ? mod(woodCol, 2) * 0.5 : hash2(woodCol, 0, seed + 38);
  if (wood && !["endgrain", "chevron"].includes(P)) {
    const shift = (i) => (hash2(mod(i, cn), 0, seed + 442) - 0.5) * widthVar * 0.85,
      px = x * cn,
      raw = Math.floor(px);
    let col = raw;
    if (px < raw + shift(raw)) col--;
    else if (px >= raw + 1 + shift(raw + 1)) col++;
    woodCol = mod(col, cn);
    const left = col + shift(col),
      right = col + 1 + shift(col + 1),
      fw = clamp((px - left) / (right - left), 0, 1);
    if (P === "lap") rn = 1;
    offset =
      rn > 1
        ? P === "aligned"
          ? 0
          : P === "staggered"
            ? mod(woodCol, 2) * 0.5
            : hash2(woodCol, 0, seed + 38)
        : 0;
    const sy = y * rn + offset,
      j = Math.floor(sy),
      jitter = (i) => (rn > 1 ? (hash2(woodCol, mod(i, rn), seed + 443) - 0.5) * lengthVar * 0.75 : 0);
    let rr = j;
    if (sy < j + jitter(j)) rr--;
    else if (sy >= j + 1 + jitter(j + 1)) rr++;
    const top = rr + jitter(rr),
      bottom = rr + 1 + jitter(rr + 1),
      fy = clamp((sy - top) / (bottom - top), 0, 1);
    return {
      ix: woodCol,
      row: mod(rr, rn),
      fx: fw,
      fy,
      ex: Math.min(px - left, right - px),
      ey: rn === 1 ? 1 : Math.min(sy - top, bottom - sy),
      flip,
      x,
      y,
      parity: mod(woodCol + rr, 2),
    };
  }
  const py = y * rn + offset,
    row = mod(Math.floor(py), rn),
    fy = frac(py);
  let shift = P === "stack" ? 0 : P === "stagger" ? 0.5 : stagger;
  if (P === "flemish") {
    const groups = Math.max(1, Math.round(cn / 2)),
      p = x * groups + mod(row, 2) * 0.5,
      j = frac(p) * 3,
      short = j >= 2,
      ix = mod(Math.floor(p), groups) * 2 + (short ? 1 : 0),
      fx = short ? j - 2 : j / 2;
    return {
      ix,
      row,
      fx,
      fy,
      ex: Math.min(fx, 1 - fx) * (short ? 0.66 : 1.32),
      ey: Math.min(fy, 1 - fy),
      flip,
      x,
      y,
      parity: mod(ix + row, 2),
    };
  }
  if (P === "chevron") {
    shift = 0;
    offset = 0;
  }
  const px = x * cn + mod(row, 2) * shift,
    ix = mod(Math.floor(px), cn),
    fx = frac(px);
  return {
    ix,
    row,
    fx,
    fy,
    ex: Math.min(fx, 1 - fx),
    ey: rn === 1 && P === "slats" ? 1 : Math.min(fy, 1 - fy),
    flip,
    x,
    y,
    parity: mod(ix + row, 2),
  };
}

function advancedPixel(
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
  glassCracks = null,
  glassIndex = 0,
  reflected = 0,
  brokenMargin = 0,
  rugPalette = null,
  panel = null,
) {
  const T = g.type,
    P = g.surfacePattern || "classic",
    seed = g.seed,
    cols = Math.max(1, g.cols),
    rows = Math.max(1, g.rows),
    fx = frac(u * cols),
    fy = frac(v * rows),
    ix = mod(Math.floor(u * cols), cols),
    iy = mod(Math.floor(v * rows), rows),
    cell = hash2(ix, iy, seed + 541),
    dist = (x) => Math.min(frac(x), 1 - frac(x)),
    wave = (x) => 0.5 - 0.5 * Math.cos(x * Math.PI * 2),
    grid = Math.min(dist(u * cols), dist(v * rows)),
    noise = n * 0.42 + m * 0.34 + a * 0.24,
    rough = materials[T].rough;
  let t = 0.24 + fb * 0.35,
    mask = 0,
    shade = tex * 32,
    h = 0.5 + tex * 0.075,
    alpha = 1,
    rgh = rough,
    emission = 0,
    rgb, paneKey = 0, microHeight = 0;
  const poly = (nx, ny, jitter = 0.025) =>
    patternCell(T, "random", u + wx * jitter, v + wy * jitter, Math.max(2, nx), Math.max(2, ny), seed, 0);
  const fract = (poly) => 1 - smoothstep(0.012, 0.052, poly.ex);
  const ridge = (val, th) => 1 - smoothstep(th * 0.65, th, val);
  const dots = (x, y, r) => 1 - smoothstep(r * 0.78, r, Math.hypot(frac(x) - 0.5, frac(y) - 0.5));
  switch (T) {
    case "plaster": {
      const peel = smoothstep(0.52 - p3 * 0.17, 0.6 - p3 * 0.17, noise),
        edge = 1 - smoothstep(0.012, 0.045, Math.abs(noise - (0.56 - p3 * 0.17))),
        pore = smoothstep(0.65, 0.9, q * 0.5 + f * 0.5);
      const stucco = P === "stucco" ? smoothstep(0.28, 0.8, aggregate(u, v)) : 0;
      shade +=
        stucco * (32 + p1 * 28) -
        pore * p2 * 45 -
        smoothstep(0.48, 0.82, vertical(u, v) * 0.5 + m * 0.5) * p4 * 32;
      h = 0.59 + stucco * 0.18 - pore * p2 * 0.12 + tex * 0.07;
      if (P === "peeling" || P === "exposed") {
        mask = peel * 0.95;
        shade -= edge * 31;
        h -= peel * 0.27;
        if (P === "exposed") {
          const b = patternCell("brick", "classic", u, v, cols, Math.max(2, 2 * Math.round(rows / 2)), seed, 0.5),
            j = 1 - smoothstep(0.025, 0.08, Math.min(b.ex, b.ey));
          mask = peel * (0.65 + 0.15 * hash2(b.ix, b.row, seed));
          shade -= peel * j * 48;
          h -= peel * j * 0.095;
        }
      }
      if (P === "cracked") {
        const c = fract(poly(6, 7, 0.035));
        shade -= c * (28 + p3 * 75);
        h -= c * 0.19;
      }
      t = clamp(0.12 + fb * 0.8, 0, 1);
      break;
    }
    case "fabric": {
      const layout = fabricLayout(P);
      if (layout === "rug") return persianCarpetPixel(g, u, v, tex, fb, q, p1, p2, p3, p4, W, rugPalette);
      if (layout !== "weave") return fabricPatternPixel(g, u, v, tex, fb, q, p1, p2, p3, p4, W);
      const freq = 4 * Math.round((12 + cols * 2 + p1 * 28) / 4),
        f2 = 4 * Math.round((12 + rows * 2 + p1 * 28) / 4),
        x = u * freq,
        y = v * f2,
        dx = frac(x),
        dy = frac(y),
        par = mod(Math.floor(x) + Math.floor(y), 2),
        w = 0.22 + p2 * 0.23,
        warp = 1 - smoothstep(w, w + 0.11, Math.abs(dx - 0.5)),
        weft = 1 - smoothstep(w, w + 0.11, Math.abs(dy - 0.5));
      let weave = par ? warp : weft;
      if (P === "twill") weave = mod(Math.floor(x) + Math.floor(y), 4) < 3 ? warp : weft;
      if (P === "burlap") weave = par ? warp * 0.8 : weft * 0.8;
      if (P === "knit")
        weave =
          1 - smoothstep(0.045 + 0.14 * p2, 0.175 + 0.14 * p2, Math.abs(Math.abs(dx - 0.5) - (0.12 + dy * 0.29)));
      // Integrate yarn crossings over the pixel footprint when only a few samples span a thread.
      if (W < Math.max(freq, f2) * 6 && P !== "carpet") {
        let sum = 0;
        for (const i of [-0.25, 0.25])
          for (const j of [-0.25, 0.25]) {
            const sx = x + (i * freq) / W,
              sy = y + (j * f2) / W,
              ax = Math.abs(frac(sx) - 0.5),
              ay = Math.abs(frac(sy) - 0.5);
            const k = Math.floor(sx) + Math.floor(sy),
              over = P === "twill" ? mod(k, 4) < 3 : mod(k, 2);
            sum +=
              P === "knit"
                ? 1 - smoothstep(0.045 + 0.14 * p2, 0.175 + 0.14 * p2, Math.abs(ax - (0.12 + frac(sy) * 0.29)))
                : (P === "burlap" ? 0.8 : 1) * (1 - smoothstep(w, w + 0.11, over ? ax : ay));
          }
        weave = sum * 0.25;
      }
      if (P === "carpet") {
        const tuft = 0.5 + 0.5 * Math.cos(2 * Math.PI * (x + 0.13 * Math.sin(y * Math.PI * 2)));
        const pile = smoothstep(0.33 - 0.17 * p2, 0.83 - 0.17 * p2, q * 0.48 + f * 0.32 + tuft * 0.2);
        weave = mix(0.5, pile, smoothstep(48, 174, W));
        rgh = 0.93 - 0.08 * pile;
      }
      if (P === "upholstery") weave = weave * 0.7 + 0.3 * wave(u * cols + v * rows) * wave(u * cols - v * rows);
      t = clamp(0.15 + (0.65 - weave) * p4 * 0.85 + fb * 0.33, 0, 1);
      shade += (weave - 0.5) * 55 + (q - 0.5) * p3 * 35;
      h = 0.35 + weave * 0.28 + tex * 0.045;
      break;
    }
    case "fence": {
      const count = Math.max(2, Math.round(cols * (1.24 - p2 * 0.38))),
        th = 0.013 + p1 * 0.057;
      const aaX = (0.56 * count) / W;
      let wire = 0,
        body = 0,
        light = 0,
        occlusion = 0;
      const cover = (d, r, aa) => smoothstep(-r - aa, -r + aa, d) - smoothstep(r - aa, r + aa, d);
      const round = (d, r) => Math.sqrt(Math.max(0, 1 - (d / r) ** 2));
      if (P === "classic") {
        // Continuous flattened helices, staggered by half a turn. Adjacent
        // wires cross twice around each bend, exchanging which one is nearer.
        const x = u * count,
          y = v * count,
          angle = y * 2 * Math.PI,
          strand = Math.round(x * 2);
        const sine = Math.sin(angle),
          cosine = Math.cos(angle),
          bend = 0.95 + p2 * 0.03,
          span = 0.28 + p2 * 0.03;
        const waveX = (span * Math.asin(bend * cosine)) / Math.asin(bend);
        const slope =
          (-span * 2 * Math.PI * bend * sine) / (Math.asin(bend) * Math.sqrt(1 - (bend * cosine) ** 2));
        const norm = Math.sqrt(1 + slope * slope);
        let frontAlpha = 0,
          frontHeight = -1,
          frontLight = 0,
          backAlpha = 0,
          backHeight = 0,
          backLight = 0;
        for (let i = strand - 1; i <= strand + 1; i++) {
          const sign = i % 2 === 0 ? 1 : -1,
            d = (x - i * 0.5 - waveX * sign) / norm;
          const alpha = cover(d, th, aaX);
          if (alpha < 0.002) continue;
          const cylinder = round(d, th),
            depth = sine * sign,
            side = clamp(d / th, -1, 1);
          const height = 0.43 + depth * 0.17 + cylinder * 0.25,
            lit = cylinder * 46 - side * 17 + depth * 9 - slope * sign * 3;
          if (height > frontHeight) {
            backAlpha = frontAlpha;
            backHeight = frontHeight;
            backLight = frontLight;
            frontAlpha = alpha;
            frontHeight = height;
            frontLight = lit;
          } else {
            backAlpha = alpha;
            backHeight = height;
            backLight = lit;
          }
        }
        wire = frontAlpha + backAlpha * (1 - frontAlpha);
        if (wire > 0) {
          const edge = frontAlpha / wire;
          body = mix(backHeight, frontHeight, edge);
          light = mix(backLight - 25, frontLight, edge) - backAlpha * edge * 5;
          occlusion = frontAlpha * backAlpha;
        }
      } else if (P === "expanded") {
        const x = u * count,
          y = v * count * 4,
          row = Math.floor(y);
        const dx = frac(x + row * 0.5 + 0.5) - 0.5,
          nextX = frac(x + (row + 1) * 0.5 + 0.5) - 0.5,
          dy = y - row;
        // A slit and stretched sheet has a single solid bond at each bridge.
        const here = Math.hypot(dx, 0.022) * 1.97 + Math.hypot(dy, 0.025) * 0.98;
        const next = Math.hypot(nextX, 0.022) * 1.97 + Math.hypot(1 - dy, 0.025) * 0.98,
          diamond = Math.min(here, next);
        const opening = 0.98 - p1 * 0.44,
          bevel = 0.045 + p3 * 0.075,
          aa = aaX * 3.5;
        wire = smoothstep(opening - aa, opening + aa, diamond);
        const rim = smoothstep(opening, opening + bevel, diamond);
        const face = 0.86 + 0.16 * (1 - rim) * clamp((here <= next ? dx : nextX) * 5, -1, 1);
        body = 0.23 + rim * 0.49 + face * 0.14;
        light = (face - 0.84) * 62 + (1 - rim) * 12;
      } else if (P === "mesh" || P === "grate") {
        const grate = P === "grate",
          ny = grate ? Math.max(2, Math.round(rows / 2)) : Math.max(2, rows),
          aaY = (0.56 * ny) / W;
        const dx = frac(u * count + 0.5) - 0.5,
          dy = frac(v * ny + 0.5) - 0.5;
        const widthX = grate ? 0.044 + p1 * 0.16 : th,
          widthY = ((grate ? 0.02 + p1 * 0.1 : th * 0.86) * ny) / count;
        const cross = cover(dy, widthY, aaY),
          bearing = cover(dx, widthX, aaX);
        const vRound = round(dx, widthX),
          hRound = round(dy, widthY);
        const junction = Math.hypot(dx / widthX, dy / widthY);
        const weld = (1 - smoothstep(0.95, 1.6, junction)) * (grate ? 0.6 : 1);
        const crossDepth = grate ? 0.31 + hRound * 0.27 : 0.34 + hRound * 0.26;
        const bearingDepth = grate
          ? 0.48 + 0.35 * smoothstep(0, 0.45, 1 - Math.abs(dx) / widthX)
          : 0.43 + vRound * 0.28;
        wire = bearing + cross * (1 - bearing);
        wire = Math.max(wire, weld * 0.84);
        const front = bearing / Math.max(wire, 1e-6);
        const twist = grate ? Math.cos(u * count * Math.PI * 4) * cross * (1 - bearing) : 0;
        body = mix(crossDepth, bearingDepth, front) + weld * 0.035 + twist * 0.031;
        light = mix(hRound * (grate ? 25 : 38), vRound * (grate ? 22 : 42), front) + twist * 13 - weld * 11;
        occlusion = weld;
      } else {
        const ny = Math.max(2, rows),
          dx = frac(u * count) - 0.5,
          dy = ((frac(v * ny) - 0.5) * count) / ny,
          r = 0.13 + p2 * 0.27,
          d = Math.hypot(dx, dy);
        wire = smoothstep(r - aaX, r + aaX, d);
        const edge = smoothstep(r, r + 0.04 + p3 * 0.065, d);
        body = 0.42 + 0.31 * edge;
        light = (1 - edge) * (dx + dy) * 57;
      }
      if (g.surfaceCutout !== false) alpha = wire;
      else mask = 1 - wire;
      const corrosion = p4 * smoothstep(0.46, 0.79, noise + occlusion * 0.1);
      h = mix(0.15, 0.24 + body * (0.38 + p3 * 0.28), wire);
      shade = tex * 7 + light - 18 - corrosion * 24;
      t = clamp(0.1 + fb * 0.42 + corrosion * 0.68, 0, 1);
      rgh = clamp(rough + corrosion * 0.28 + occlusion * 0.1 + tex * 0.016, 0.16, 0.91);
      break;
    }

    case "bark": {
      if (P === "birch") {
        const lent = horizontal(u, v),
          dash = smoothstep(0.65, 0.82, lent) * smoothstep(0.49, 0.75, m);
        mask = dash * 0.9;
        shade += fb * 30 + tex * 16;
        h = 0.54 - dash * 0.1 + tex * 0.055;
        t = 0.1 + fb * 0.4;
        break;
      }
      if (P === "stripped") {
        const fibers = wave(u * (12 + Math.round(p1 * 34)) + vertical(u, v) * 1.3);
        shade -= fibers * p2 * 30;
        h = 0.5 + fibers * 0.12 + tex * 0.04;
        break;
      }
      if (P === "classic") {
        const frequency = Math.max(4, Math.round(cols * (0.8 + p1 * 0.7))),
          flow = u * frequency + (vertical(u, v) - 0.5) * 2.15 + (m - 0.5) * 0.58 + wy * 0.22,
          groove = 1 - smoothstep(0.028 + p2 * 0.025, 0.12 + p2 * 0.08, dist(flow)),
          secondary = (1 - smoothstep(0.015, 0.08, dist(flow * 2 + 0.4))) * smoothstep(0.44, 0.72, m),
          fiss = smoothstep(0.42, 0.76, vertical(u, v)),
          plate = wave(flow);
        mask = clamp(groove * 0.86 + secondary * 0.32, 0, 1);
        shade += (plate - 0.5) * 57 - groove * 49 + (f - 0.5) * p4 * 34;
        h = 0.26 + plate * 0.4 + fiss * p3 * 0.13 - groove * p2 * 0.14 + tex * 0.055;
        t = clamp(0.16 + fb * 0.5 + fiss * 0.22, 0, 1);
        break;
      }
      const nx = Math.max(3, Math.round(cols * (0.6 + p1))),
        ny = P === "pine" ? Math.max(4, rows * 2) : Math.max(2, Math.round(rows * (0.25 + p3 * 0.55))),
        c = poly(nx, ny, 0.025),
        groove = 1 - smoothstep(0.018, 0.11, c.ex);
      const fibers = vertical(u, v),
        ridgeH = smoothstep(0.08, 0.4, c.ex);
      mask = groove * (0.45 + p2 * 0.4);
      shade += ridgeH * 35 - groove * 48 + (fibers - 0.5) * p4 * 46;
      h = 0.25 + ridgeH * 0.45 - groove * 0.12 + tex * 0.06;
      t = clamp(0.15 + hash2(c.ix, c.row, seed + 502) * 0.55 + fb * 0.35, 0, 1);
      break;
    }
    case "rock": {
      const nx = Math.round(3 + p1 * 8),
        ny = P === "slate" ? nx * 2 : nx,
        c = poly(nx, ny, 0.04),
        cr = fract(c),
        layer = wave(v * Math.round(4 + p4 * 16) + vertical(u, v) * 1.25),
        stone = hash2(c.ix, c.row, seed + 25);
      const mountain = clamp(0.5 + fb * 0.85 + (a - 0.5) * 0.3, 0, 1),
        ridgeLine = 1 - smoothstep(0.015, 0.07, Math.abs(m - 0.49)),
        fault = cr * smoothstep(0.58, 0.84, n);
      t = clamp(0.13 + mountain * 0.46 + fb * 0.3, 0, 1);
      shade += tex * p3 * 69 - fault * p2 * 55 + (mountain - 0.5) * 65 - ridgeLine * p2 * 24;
      h = 0.26 + mountain * 0.47 + tex * p3 * 0.13 - fault * p2 * 0.15;
      if (P === "granite") {
        const chips = smoothstep(0.51, 0.78, aggregate(u, v)),
          speck = smoothstep(0.7, 0.86, q);
        mask = chips * 0.48;
        shade += chips * 26 - speck * 43;
        h = 0.49 + tex * 0.13 + chips * 0.04;
      }
      if (P === "slate" || P === "sandstone") {
        const strata = wave(v * Math.round(3 + p4 * 11) + cloud(u, v) * 0.65 + vertical(u, v) * 0.28),
          weight = P === "slate" ? 1 : 0.6;
        shade += (strata - 0.5) * 75 * weight;
        h = 0.35 + strata * p4 * 0.4 + mountain * 0.16 + tex * 0.04;
      }
      if (P === "limestone") {
        shade -= smoothstep(0.56, 0.84, noise) * p4 * 38;
        h += ridgeLine * 0.06;
      }
      break;
    }
    case "mechanical": {
      shade = tex * 7;
      const th = 0.025 + p2 * 0.09;
      if (P === "classic" || P === "heatsink") {
        const slots = frac(v * Math.round(rows * (2 + p1 * 5))),
          bar = smoothstep(0.12, 0.23, slots) * (1 - smoothstep(0.68, 0.82, slots)),
          end = smoothstep(0.02, 0.11, fx) * (1 - smoothstep(0.89, 0.98, fx));
        mask = (1 - bar * end) * 0.92;
        shade += bar * end * 42;
        h = 0.12 + bar * end * 0.69;
        if (P === "heatsink") {
          const fin = wave(u * cols * 3);
          h = 0.35 + fin * 0.4;
          mask = (1 - fin) * 0.6;
          shade += (fin - 0.5) * 60;
        }
      } else if (P === "pipes") {
        const w = frac(u * Math.max(2, cols)),
          c = Math.abs(w - 0.5),
          bar = 1 - smoothstep(0.3, 0.37, c),
          crown = Math.sqrt(clamp(1 - (c / 0.37) ** 2, 0, 1)),
          band = ridge(dist(v * Math.max(2, rows)), th);
        mask = 1 - bar;
        shade += (crown - 0.4) * 76 + band * bar * 24;
        h = 0.16 + bar * crown * 0.6 + band * bar * 0.1;
      } else if (P === "electronic") {
        // Keep bus lanes aligned across modules. Each package fans out to plated pads.
        const aa = Math.min(0.04, Math.max(cols, rows) * 0.55 / W),
          strip = (d, w) => 1 - smoothstep(w - aa, w + aa, Math.abs(d)),
          flip = cell < 0.5,
          x = (flip ? fy : fx) - 0.5,
          y = (flip ? fx : fy) - 0.5,
          half = 0.12 + hash2(ix, iy, seed + 14) * 0.17,
          pitch = 0.105 - p1 * 0.043,
          pins = 1 + Math.floor(hash2(ix, iy, seed + 28) * 3),
          end = pitch * (pins + 0.55),
          side = Math.abs(x) - half,
          chip = 1 - smoothstep(-aa, aa + 0.019, Math.max(side, Math.abs(y) - end)),
          lane = Math.round(y / pitch),
          dy = y - lane * pitch,
          pad = 0.36 + (lane % 2 ? 0.043 : 0),
          via = Math.hypot(Math.abs(x) - pad, dy),
          active = Math.abs(lane) <= pins && side >= 0 && Math.abs(x) <= pad,
          pin = active && side < 0.058 ? strip(dy, 0.019) : 0,
          land = Math.abs(lane) <= pins ? strip(via - 0.019, 0.009 + p3 * 0.004) : 0,
          bus = strip(grid - 0.039, 0.009),
          jog = clamp(Math.abs(x) - half - 0.055, 0, 0.027) - clamp(Math.abs(x) - pad + 0.04, 0, 0.027),
          trace = Math.max(bus, active ? strip(dy - jog, 0.009) : 0),
          solder = Math.max(pin, land);
        mask = chip * 0.94;
        shade += trace * 43 + solder * (96 - p4 * 22) - chip * 24;
        h = 0.29 + trace * 0.038 + solder * 0.087 + chip * (0.12 + p2 * 0.29);
        rgh = mix(0.58 + chip * 0.14, 0.24, solder);
      } else {
        const panel = smoothstep(0.035, 0.09, grid),
          bolt = dots(u * cols * 2, v * rows * 2, 0.055 + p3 * 0.04);
        mask = (1 - panel) * 0.85;
        shade += panel * 16 + bolt * 35;
        h = 0.2 + panel * 0.4 + bolt * 0.13;
      }
      shade -= p4 * smoothstep(0.5, 0.78, noise) * 28;
      break;
    }
    case "sand": {
      const frequency = Math.round(3 + p1 * 21),
        r = wave(v * frequency + cloud(u, v) * (0.2 + p4 * 0.55)),
        dune = wave(v * Math.max(2, Math.round(frequency / 4)) + m * 0.55),
        amp = P === "smooth" ? 0 : P === "dunes" ? dune : P === "wet" ? r * 0.32 : r,
        gr = (q - 0.5) * (10 + p3 * 18);
      shade += (amp - 0.5) * p2 * 78 + gr + (P === "wet" ? -22 : 0);
      h = 0.42 + (amp - 0.5) * p2 * 0.39 + tex * 0.08;
      t = clamp(0.14 + fb * 0.36 + (P === "wet" ? 0.22 : 0), 0, 1);
      rgh = P === "wet" ? 0.48 : rough;
      break;
    }
    case "snow": {
      const drift =
          P === "drifts"
            ? wave(v * (3 + Math.round(p1 * 7)) + n * 1.8)
            : smoothstep(0.23, 0.78, n * 0.65 + m * 0.35),
        crystal = smoothstep(0.72, 0.91, q),
        packed = P === "packed" ? 0.38 : P === "slush" ? 0.7 : p4 * 0.18;
      t = clamp(0.06 + (1 - drift) * 0.17 + packed * smoothstep(0.34, 0.68, noise) * 0.85, 0, 1);
      shade += (drift - 0.5) * p2 * 45 + crystal * p3 * 20;
      if (P === "slush") {
        mask = smoothstep(0.38, 0.68, noise) * 0.62;
        shade -= mask * 25;
      }
      h = 0.48 + (drift - 0.5) * p2 * 0.43 + tex * 0.06;
      rgh = P === "slush" ? 0.48 : rough;
      break;
    }
    case "ice": {
      const c = poly(Math.round(3 + p1 * 7), Math.round(4 + p1 * 7), 0.018),
        cr = 1 - smoothstep(0.005 + p2 * 0.014, 0.025 + p2 * 0.045, c.ex),
        frost = smoothstep(0.45, 0.8, noise) * p3,
        bubble = dots(u * Math.round(12 + p4 * 12), v * Math.round(12 + p4 * 12), 0.11) * smoothstep(0.3, 0.8, a);
      const crackStrength = P === "clear" ? 0.12 : P === "frosted" ? 0.24 : 1;
      shade += cr * crackStrength * 72 + bubble * p4 * 40 + frost * 37;
      h = 0.51 - cr * crackStrength * 0.09 + frost * 0.07;
      t = clamp(0.19 + fb * 0.36 - frost * 0.18, 0, 1);
      if (P === "frosted") {
        shade += q * 22 + frost * 24;
        rgh = 0.66;
      }
      if (P === "layered") {
        const z = wave(v * 9 + vertical(u, v) * 1.4);
        shade += (z - 0.5) * 40;
        h += z * 0.1;
      }
      break;
    }
    case "moss": {
      const bed = smoothstep(0.45 - p2 * 0.28, 0.67 - p2 * 0.25, m * 0.7 + n * 0.3),
        // Fold two scales of growth around the same irregular habitat.
        x = u + wx * 0.061 + (a - 0.5) * 0.016,
        y = v + wy * 0.061 + (f - 0.5) * 0.006,
        lobes = aggregate(x, y) * 0.8 + cloud(x, y) * 0.2,
        cushion = smoothstep(0.2, 0.78, lobes * 0.7 + a * 0.21 + f * 0.09);
      const cover = P === "carpet" ? Math.max(0.7, bed) : P === "patches" ? bed * 0.8 : bed;
      mask = 1 - cover;
      shade += (cushion - 0.5) * p4 * 52 + (q - 0.5) * p3 * 62;
      h = 0.21 + cover * (0.24 + cushion * p4 * 0.31);
      t = 0.15 + fb * 0.32;
      if (P === "lichen") {
        shade += cushion * 30;
        h = 0.35 + cover * cushion * 0.13;
      }
      break;
    }
    case "lava": {
      const c = poly(Math.round(3 + p1 * 7), Math.round(3 + p1 * 7), 0.04),
        glow =
          1 - smoothstep(0.009 + p2 * 0.035, 0.043 + p2 * 0.065, c.ex + (f - 0.5) * 0.018 + (m - 0.5) * 0.025),
        flow = wave(v * 5 + cloud(u, v) * 2.8),
        hot = P === "flow" ? Math.max(glow, flow * 0.8) : P === "pahoehoe" ? flow * 0.42 : glow;
      mask = 1 - hot;
      t = clamp(0.06 + (1 - hot) * 0.42 + fb * 0.32, 0, 1);
      shade += hot * p4 * 38 + (q - 0.5) * p3 * 35 + (1 - hot) * (n - 0.5) * 42;
      h = 0.31 + (1 - hot) * 0.34 + tex * 0.08;
      if (P === "cooled") {
        mask = 0.85 + glow * 0.1;
        shade -= glow * 16;
      }
      if (P === "pahoehoe") h = 0.35 + flow * 0.35;
      emission = P === "cooled" ? 0 : hot * p4;
      break;
    }
    case "water": {
      const k = Math.round(3 + p1 * 11),
        w1 = wave(u * k + v * 2 + cloud(u, v) * p3 * 2),
        w2 = wave(v * Math.max(2, k - 1) - u * 3 + mid(u, v) * p3),
        crest = w1 * 0.56 + w2 * 0.44;
      const caustic = 1 - smoothstep(0.01, 0.1, Math.abs(w1 - w2));
      h = 0.5 + (crest - 0.5) * p2 * 0.3;
      shade += (crest - 0.5) * p2 * 74;
      t = clamp(0.15 + (1 - crest) * 0.61 + fb * 0.16, 0, 1);
      if (P === "waves") {
        shade += (w1 - 0.5) * 28;
        h += (w1 - 0.5) * p2 * 0.15;
      }
      if (P === "caustics") {
        mask = caustic * 0.75;
        shade += caustic * 30;
      }
      if (P === "foam" || p4 > 0.5) {
        mask = Math.max(mask, smoothstep(0.67 - p4 * 0.08, 0.83, crest) * (0.5 + p4 * 0.5));
      }
      break;
    }
    case "glass": {
      const scale = Math.round(4 + p3 * 15),
        opacity = (g.detail?.[4] ?? 53) / 100,
        finish = P === "classic" ? "frosted" : P;
      const glassGap = (glassCracks?.gaps?.[glassIndex] ?? 0) / 255;
      t = clamp(0.19 + p1 * 0.12 + (m - 0.5) * 0.09, 0, 1);
      shade = reflected;
      h = 0.5;
      const haze = P === "classic" ? mix(0.46, 0.88, p1) : P === "fluted" ? 0.22 : P === "hammered" ? 0.29 : 0.09;
      alpha = clamp(opacity + (1 - opacity) * haze * 0.34, 0.025, 1);
      rgh = 0.055 + p1 * 0.22;
      if (P === "classic") {
        const acid = (q - 0.5) * 0.62 + (f - 0.5) * 0.38;
        microHeight = acid * (0.018 + p1 * 0.021);
        shade = reflected * 0.56 + acid * (11 + 17 * p1);
        rgh = 0.33 + p1 * 0.42;
      } else if (glassCracks) {
        const crack = glassCracks.lines[glassIndex] / 255,
          edge = glassCracks.edges[glassIndex] / 127,
          facet = glassCracks.facets[glassIndex];
        const core = (glassCracks.core?.[glassIndex] ?? 0) / 255,
          tempered = P === "tempered";
        const rim = P === "broken" && g.surfaceCutout ? smoothstep(0.22, 0.46, brokenMargin) * (1 - glassGap) : 0;
        microHeight =
          (facet * (1 - crack * 0.28) -
            crack * (tempered ? 0.008 : P === "broken" ? 0.0055 : 0.005) +
            edge * (tempered ? 0.007 : 0.0034) -
            core * 0.013) *
            (1 - glassGap) -
          rim * 0.008;
        shade =
          (reflected * (1 - core * 0.38) +
            crack * (tempered ? 32 : P === "broken" ? 9 : 49) +
            edge * (tempered ? 34 : P === "cracked" ? 54 : 23) +
            core * 86) *
            (1 - glassGap) -
          glassGap * 95;
        alpha = mix(alpha, 0.93, Math.max(crack * (tempered ? 0.73 : P === "broken" ? 0.38 : 0.76), core * 0.74));
        rgh = mix(rgh * 0.83, 0.46, Math.max(crack * (tempered ? 0.63 : P === "broken" ? 0.17 : 0.51), core));
        rgh = mix(rgh, 0.22, rim * 0.62);
      } else if (panel) {
        const piece = glassPanelPixel(panel, u, v, W);
        mask = piece.lead;
        paneKey = piece.paneKey;
        const cloud = (m - 0.5) * 0.68 + (f - 0.5) * 0.32;
        const warmth = (panel.warmth - 0.5) * piece.light;
        const neutral = luma(...piece.color);
        const tint = 1 + piece.variation * 0.15 + panel.mottle * cloud * 0.95 + piece.light * 0.21;
        rgb = piece.color.map(
          (value, k) => mix(neutral, value, panel.strength) * tint * (1 + (1 - k) * warmth * 0.65),
        );
        emission = piece.light;
        h += mask * 0.07;
        microHeight = glazingRelief(finish, u, v, f, q) * (0.25 + panel.mottle) * (1 - mask);
        alpha = mix(alpha, 1, mask);
        rgh = mix(0.09 + 0.4 * p1, 0.53, mask);
      } else if (P === "stained" || P === "wire") {
        const dx = (u + v) * scale,
          dy = (u - v) * scale,
          trace = Math.min(dist(dx), dist(dy));
        const aa = Math.min(0.12, (0.7 * scale) / W),
          width = P === "stained" ? 0.064 : 0.035;
        mask = 1 - smoothstep(Math.max(0, width - aa), width + aa, trace);
        if (P === "stained") {
          t = mix(0.17, 0.9, hash2(mod(Math.floor(dx), scale), mod(Math.floor(dy), scale), seed + 15));
          paneKey = Math.floor(t * 0xffffff);
          h += mask * 0.07;
          microHeight = glazingRelief(finish, u, v, f, q) * 0.7 * (1 - mask);
          alpha = mix(alpha, 1, mask);
          rgh = mix(0.09 + 0.4 * p1, 0.53, mask);
        } else {
          alpha = mix(alpha, 0.95, mask * 0.82);
          rgh = 0.12 + p1 * 0.12;
        }
      } else if (P === "fluted") {
        const profile = wave(u * scale),
          rim = smoothstep(0.72, 0.98, profile);
        h = 0.48 + profile * (0.052 + p1 * 0.059);
        shade += (profile - 0.5) * 5;
        alpha = mix(alpha, 0.78, rim * 0.37);
        rgh = 0.1 + p1 * 0.15;
      } else if (P === "hammered") {
        const ripple = mid(u + wx * 0.013, v + wy * 0.013) - 0.5,
          dent = smoothstep(0.12, 0.91, ripple + 0.5) - 0.5;
        h += dent * (0.058 + p1 * 0.061);
        shade += dent * 7;
        alpha = mix(alpha, 0.83, Math.abs(ripple) * 0.52);
        rgh = 0.11 + p1 * 0.2;
      } else if (P === "block") {
        const cells = Math.max(2, Math.round(2 + p3 * 6)),
          x = dist(u * cells),
          y = dist(v * cells);
        const inset = Math.min(x, y),
          aa = Math.min(0.08, (cells / W) * 0.62);
        mask = 1 - smoothstep(0.033 - aa, 0.033 + aa, inset);
        const shoulder = smoothstep(0.04, 0.17, inset),
          center = smoothstep(0.05, 0.49, x) * smoothstep(0.05, 0.49, y);
        h = mix(0.46 + shoulder * 0.083 + center * 0.041, 0.37, mask);
        shade += (1 - shoulder) * (1 - mask) * 8;
        alpha = mix(alpha + (1 - alpha) * (1 - shoulder) * 0.34, 1, mask);
        rgh = mix(0.11 + p1 * 0.16, 0.74, mask);
      } else if (P === "clear" || P === "tinted") {
        microHeight =
          (Math.sin(u * Math.PI * 2) * Math.sin(v * Math.PI * 2) + Math.sin((u + v) * Math.PI * 2) * 0.28) *
          (0.0015 + p1 * 0.004);
      }
      const grime = (g.detail?.[11] ?? 0) / 100,
        runoff = (g.detail?.[12] ?? 0) / 100,
        buildup = (g.detail?.[13] ?? 0) / 100;
      if (grime || runoff || buildup) {
        const patches = smoothstep(0.32, 0.83, m * 0.51 + a * 0.33 + f * 0.16);
        const tiled = P !== "broken" && P !== "cracked",
          drip = vertical(u + wx * 0.007, v * (tiled ? 1 : 0.64) + 0.13),
          gravity = tiled ? 0.65 - 0.26 * Math.sin(2 * Math.PI * v) : mix(0.39, 0.91, v),
          trail = smoothstep(0.53, 0.8, drip) * smoothstep(0.25, 0.74, n * 0.46 + horizontal(u, v) * 0.54);
        const perimeter = 1 - smoothstep(0.006, P === "broken" ? 0.034 : 0.068, Math.min(u, 1 - u, v, 1 - v));
        const deposit =
          clamp(
            grime * (patches * 0.67 + q * 0.19) +
              runoff * trail * 0.72 +
              buildup *
                Math.max(perimeter * gravity, smoothstep(0.01, 0.45, brokenMargin)) *
                (0.24 + patches * 0.76),
            0,
            0.94,
          ) *
          (1 - glassGap);
        shade = shade * (1 - deposit * 0.66) + deposit * (f - 0.58) * 21;
        mask = mix(mask, 0.77, deposit);
        alpha = mix(alpha, 0.96, deposit * 0.78);
        rgh = mix(rgh, 0.83, deposit * 0.87);
        microHeight += deposit * (0.00035 + q * 0.00055);
      }
      alpha = g.surfaceCutout ? alpha * (1 - glassGap) : 1;
      break;
    }
    case "leather": {
      const size = P === "reptile" ? Math.round(4 + p1 * 9) : Math.round(12 + p1 * 18),
        c = poly(size, size, 0.014),
        grain = smoothstep(0.015, 0.2, c.ex);
      shade += (grain - 0.5) * p2 * 53 - p3 * smoothstep(0.55, 0.82, noise) * 24;
      h = 0.39 + grain * p2 * 0.21 + tex * 0.06;
      t = 0.18 + fb * 0.41;
      if (P === "smooth") {
        h = 0.5 + tex * 0.035;
        shade = tex * 22 - fb * 22;
      }
      if (P === "stitched") {
        const seam = ridge(dist(u * cols), 0.035),
          stitch = ridge(dist(u * cols + 0.1), 0.035) * smoothstep(0.4, 0.69, wave(v * rows * 4));
        mask = stitch * p4;
        shade -= seam * 50;
        h += stitch * 0.1 - seam * 0.07;
      }
      if (P === "reptile") {
        shade += (grain - 0.5) * 45;
        h = 0.26 + grain * 0.46;
      }
      break;
    }
    case "rubber": {
      let tread = 0;
      if (P === "classic") tread = dots(u * cols * 2, v * rows * 2, 0.19 + p2 * 0.18);
      if (P === "tire") {
        const zig = Math.abs(frac(v * rows) * 2 - 1),
          line = dist(u * cols + zig * 0.62);
        tread = smoothstep(0.04 + p2 * 0.07, 0.13 + p2 * 0.13, line) * smoothstep(0.08, 0.19, dist(v * rows));
      }
      if (P === "mat") tread = smoothstep(0.1, 0.2, dist(u * cols * 2));
      h = 0.25 + tread * (0.28 + p1 * 0.42) + tex * 0.06;
      shade += tread * (38 + p1 * 15) + (q - 0.5) * p3 * 30 - p4 * smoothstep(0.5, 0.8, noise) * 17;
      t = 0.1 + fb * 0.35;
      break;
    }
    case "plastic": {
      const line = ridge(grid, 0.024 + p1 * 0.035),
        rib = wave(u * cols * 2),
        scratches = smoothstep(0.83, 0.98, vertical(u, v)) * p3;
      h = 0.53 + (m - 0.5) * 0.002 + (f - 0.5) * p2 * 0.0006;
      shade = (q - 0.5) * p2 * 10 + fb * p4 * 15;
      if (P === "classic") {
        mask = line * 0.55;
        h -= line * 0.15;
      }
      if (P === "ribbed") {
        shade += (rib - 0.5) * 60;
        h = 0.28 + rib * 0.4;
      }
      if (P === "scratch") shade += scratches * 60;
      if (P === "translucent") {
        t = 0.13 + fb * 0.55;
        rgh = 0.23;
        alpha = g.surfaceCutout ? 0.46 : 1;
      }
      break;
    }
    case "paper": {
      const fibers = vertical(u, v) * 0.6 + horizontal(u, v) * 0.4,
        crease = 1 - smoothstep(0.008, 0.029, Math.abs(mid(u + wx * 0.025, v + wy * 0.025) - 0.5));
      shade += (fibers - 0.5) * p2 * 60 + tex * p1 * 35 - crease * p3 * 24;
      h = 0.48 + tex * 0.05 - crease * p3 * 0.045;
      t = clamp(0.1 + fb * 0.38 + smoothstep(0.43, 0.78, n) * p4 * 0.35, 0, 1);
      if (P === "parchment") {
        shade += (n - 0.5) * 54 - smoothstep(0.65, 0.85, m) * 27;
        h = 0.5 + tex * 0.025;
      }
      if (P === "corrugated") {
        const z = wave(u * cols * 4);
        shade += (z - 0.5) * 51;
        h = 0.29 + z * 0.4;
      }
      if (P === "wallpaper") {
        const petals = wave(u * cols + v * rows) * wave(u * cols - v * rows);
        mask = smoothstep(0.48, 0.65, petals) * 0.8;
        h += mask * 0.025;
      }
      if (P === "torn") {
        const peel = smoothstep(0.45, 0.59, noise);
        mask = peel * 0.85;
        h -= peel * 0.18;
      }
      break;
    }
    case "marble": {
      const scale = Math.round(2 + p1 * 7),
        phase = (u + v) * scale + cloud(u, v) * p3 * 3 + mid(u, v) * p3 * 0.65,
        vein = 1 - smoothstep(0.015 + p2 * 0.025, 0.055 + p2 * 0.11, dist(phase)),
        fineVein = 1 - smoothstep(0.007, 0.035, dist(phase * 2 + 0.15));
      mask = Math.max(vein * 0.92, fineVein * 0.27);
      t = clamp(0.1 + fb * 0.55, 0, 1);
      shade += (q - 0.5) * p4 * 16;
      h = 0.51 + fb * 0.004;
      if (P === "onyx") {
        const z = wave(v * scale + cloud(u, v) * 1.8);
        t = z;
        mask = mix(fineVein, vein, p2) * 0.33;
      }
      if (P === "terrazzo") {
        const c = poly(Math.round(12 + p1 * 12), Math.round(12 + p1 * 12), 0.003 + p3 * 0.022);
        mask = smoothstep(0.022 + p2 * 0.08, 0.082 + p2 * 0.08, c.ex) * (0.38 + hash2(c.ix, c.row, seed) * 0.58);
        h = 0.5 + mask * 0.025;
      }
      break;
    }
    case "organic": {
      const size = Math.round(6 + p1 * 16),
        c = poly(size, size, 0.03),
        plate = smoothstep(0.02, 0.28, c.ex),
        pores = smoothstep(0.71, 0.89, q);
      shade -= pores * p3 * 38;
      h = 0.51 - pores * 0.05;
      if (P === "scales" || P === "chitin") {
        mask = (1 - plate) * 0.8;
        shade += plate * p2 * 45;
        h = 0.24 + plate * p2 * 0.62;
      }
      if (P === "bone") {
        shade += (vertical(u, v) - 0.5) * p2 * 55;
        h = 0.47 + tex * 0.07;
      }
      t = clamp(0.12 + fb * p4 * 1.2, 0, 1);
      break;
    }
    case "crystal": {
      const nx = Math.round(4 + p1 * 8),
        c = poly(nx, nx, 0.025),
        ang = Math.atan2(c.fy - 0.5, c.fx - 0.5),
        facet =
          mod(Math.floor((ang + Math.PI) / (Math.PI / (P === "gem" ? 4 : 3))), P === "gem" ? 8 : 6) /
          (P === "gem" ? 7 : 5),
        body = smoothstep(0.01, 0.28, c.ex);
      mask = (1 - body) * 0.65;
      shade += (facet - 0.5) * p2 * 110 + body * 36 + (q - 0.5) * p3 * 35;
      h = 0.23 + body * (0.32 + p2 * 0.34) + facet * 0.1;
      t = clamp(0.12 + hash2(c.ix, c.row, seed + 40) * p4 * 0.68, 0, 1);
      if (P === "geode") {
        const bands = wave(Math.hypot(c.fx - 0.5, c.fy - 0.5) * 8 + noise * 0.4);
        shade += bands * 45;
        mask = Math.max(mask, bands * 0.33);
        h += bands * 0.06;
      }
      if (P === "gem") {
        rgh = 0.13;
        shade += (facet - 0.5) * 40;
      }
      if (P === "quartz") {
        shade += body * 30;
      }
      break;
    }
    case "ceiling": {
      const seam = ridge(grid, 0.015 + p1 * 0.07),
        pore = smoothstep(0.6, 0.83, q * 0.65 + f * 0.35),
        lamp = P === "fluorescent" && hash2(ix, iy, seed + 81) < p4 * 0.65;
      mask = seam * 0.98;
      shade -= pore * p3 * 52;
      h = 0.48 + seam * p2 * 0.22 - pore * 0.065;
      if (P === "suspended") {
        shade -= seam * 24;
        h = 0.39 + seam * 0.26;
      }
      if (P === "woodslats") {
        const slat = wave(u * cols * 3);
        mask = 1 - slat;
        h = 0.3 + slat * 0.43;
        shade += (vertical(u, v) - 0.5) * 32;
      }
      if (P === "fluorescent") {
        // Adjacent diffusers share the same rail, including its bevel and finish.
        const face = 1 - seam;
        shade += (lamp ? 48 + pore * p3 * 52 : 0) * face;
        h = mix(0.48 + p2 * 0.22, lamp ? 0.44 : 0.48 - pore * 0.065, face);
        rgh = mix(0.54, lamp ? 0.37 : rough, face);
        emission = lamp ? face * 0.92 : 0;
      }
      break;
    }
  }
  return {
    rgb,
    t: clamp(t, 0, 1),
    mask: clamp(mask, 0, 1),
    shade,
    h: clamp(h, 0, 1),
    alpha: clamp(alpha, 0, 1),
    rough: clamp(rgh, 0, 1),
    emission,
    paneKey,
    microHeight,
  };
}
