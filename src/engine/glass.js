"use strict";

// A scalar material model: geometry controls coverage and height, while noise
// perturbs the surface in local space. All fields use wrapped UV coordinates.
function makeGlassBake(g) {
  const mode = g.glassReflection,
    amount = (g.detail?.[3] ?? 58) / 100;
  if (!amount || !["strips", "softbox", "window"].includes(mode)) return null;
  const angle = ((g.detail?.[5] ?? 50) / 100 - 0.5) * Math.PI,
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  const size = mix(0.4, 1.7, (g.detail?.[6] ?? 50) / 100),
    position = mix(-0.46, 0.46, (g.detail?.[7] ?? 50) / 100);
  return (u, v) => {
    const x = ((u - 0.5) * cos + (v - 0.5) * sin - position) / size,
      y = ((v - 0.5) * cos - (u - 0.5) * sin) / size;
    if (mode === "strips") {
      const wide = 1 - smoothstep(0.035, 0.15, Math.abs(x + 0.19)),
        narrow = 1 - smoothstep(0.012, 0.055, Math.abs(x - 0.19));
      return (wide * 46 + narrow * 30) * amount;
    }
    const rectangle = (px, py, w, h, soft) => 1 - smoothstep(0, soft, Math.max(Math.abs(px) - w, Math.abs(py) - h));
    if (mode === "softbox") return rectangle(x, y, 0.16, 0.29, 0.115) * 65 * amount;
    const glazing = rectangle(x, y, 0.22, 0.31, 0.028);
    const bars = smoothstep(0.012, 0.033, Math.abs(x)) * smoothstep(0.013, 0.034, Math.abs(y + 0.041));
    return glazing * bars * 57 * amount;
  };
}
function makeTemperedFracture(g, W, energy, scale, lines, edges, facets) {
  const count = Math.round(17 + scale * 44),
    sites = new Float32Array(count * count * 4);
  for (let y = 0; y < count; y++)
    for (let x = 0; x < count; x++) {
      const i = (y * count + x) * 4;
      sites[i] = 0.04 + hash2(x, y, g.seed + 491) * 0.92;
      sites[i + 1] = 0.04 + hash2(x, y, g.seed + 537) * 0.92;
      sites[i + 2] = hash2(x, y, g.seed + 611) - 0.5;
      sites[i + 3] = hash2(x, y, g.seed + 751) - 0.5;
    }
  const frequency = count / W,
    edgeWidth = 0.054,
    filter = Math.max(frequency * 0.5, edgeWidth * 0.6),
    warp = periodicField(g.seed + 846, Math.round(count / 5));
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) * frequency + (warp(x / W, y / W) - 0.5) * 1.52,
        v = (y + 0.5) * frequency + (warp(y / W, -x / W) - 0.5) * 1.52;
      const ix = Math.floor(u),
        iy = Math.floor(v);
      let first = Infinity,
        second = Infinity,
        dx = 0,
        dy = 0,
        dx2 = 0,
        dy2 = 0,
        site = 0;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const j = (mod(iy + oy, count) * count + mod(ix + ox, count)) * 4,
            px = ix + ox + sites[j] - u,
            py = iy + oy + sites[j + 1] - v,
            d = px * px + py * py;
          if (d < first) {
            second = first;
            dx2 = dx;
            dy2 = dy;
            first = d;
            dx = px;
            dy = py;
            site = j;
          } else if (d < second) {
            second = d;
            dx2 = px;
            dy2 = py;
          }
        }
      const length = Math.hypot(dx - dx2, dy - dy2) || 1,
        dist = (second - first) / (2 * length);
      // Integrate the thin fracture over a pixel without widening it in low-res previews.
      const boundary = clamp(
        (Math.min(dist + filter, edgeWidth) - Math.max(dist - filter, -edgeWidth)) / (2 * filter),
        0,
        1,
      );
      const profile = boundary * (0.3 + energy * 0.38),
        facing = ((dx - dx2) * 0.76 - (dy - dy2) * 0.65) / length,
        i = y * W + x;
      lines[i] = Math.round(profile * 255);
      edges[i] = Math.round(boundary * facing * (0.3 + energy * 0.48) * 127);
      facets[i] = ((dx * sites[site + 2] + dy * sites[site + 3]) * (0.42 + energy * 0.59)) / count;
    }
}
function makeGlassCrackWriter(W, seed, lines, edges, continuous = false) {
  return (x, y, bx, by, radius, strength, phase) => {
    const dx = bx - x,
      dy = by - y,
      length = Math.hypot(dx, dy);
    if (length < 0.001) return;
    const nx = dx / length,
      ny = dy / length;
    if (continuous) radius = Math.max(0.46, radius);
    const pad = radius * 1.27 + 0.72;
    const x0 = Math.max(0, Math.floor(Math.min(x, bx) - pad)),
      x1 = Math.min(W - 1, Math.ceil(Math.max(x, bx) + pad));
    const y0 = Math.max(0, Math.floor(Math.min(y, by) - pad)),
      y1 = Math.min(W - 1, Math.ceil(Math.max(y, by) + pad));
    const step = Math.max(1.2, W * 0.0038),
      facing = 0.28 + 0.72 * Math.abs(nx * 0.78 + ny * 0.62);
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const sx = px + 0.5 - x,
          sy = py + 0.5 - y,
          t = clamp(sx * nx + sy * ny, 0, length),
          across = nx * sy - ny * sx;
        const d = Math.hypot(sx - t * nx, sy - t * ny);
        if (d > pad) continue;
        const grain = t / step + phase,
          k = Math.floor(grain);
        const variation = mix(hash2(k, phase | 0, seed), hash2(k + 1, phase | 0, seed), smooth(frac(grain)));
        const r = radius * (continuous ? mix(0.92, 1.08, variation) : mix(0.63, 1.22, variation));
        const coverage = (1 - smoothstep(Math.max(0, r - 0.35), r + 0.64, d)) * strength,
          i = py * W + px;
        if (coverage * 255 <= lines[i]) continue;
        lines[i] = Math.round(coverage * 255);
        edges[i] = Math.round(
          coverage *
            clamp(across / Math.max(0.32, r), -1, 1) *
            facing *
            (continuous ? mix(0.72, 1, variation) : mix(0.25, 1, variation)) *
            127,
        );
      }
  };
}
function glassPaneRatio(aspect) {
  return { portrait2x3: 2 / 3, portrait1x2: 0.5, landscape3x2: 1.5, landscape2x1: 2 }[aspect] || 1;
}
function makeBrokenGlassFracture(g, W, energy, scale, cx, cy, facets, gaps, stamp) {
  const rand = (i, k) => hash2(i, k, g.seed + 513),
    turn = Math.PI * 2,
    spin = rand(0, 1) * turn;
  const aspect = glassPaneRatio(g.glassPaneAspect);
  const xRate = Math.min(1, 1 / aspect),
    yRate = Math.min(1, aspect),
    releaseEdge = g.glassCrackReach === "release",
    toFrame = g.glassCrackReach === "frame" || releaseEdge;
  const shatter = (g.detail?.[14] ?? 48) / 100,
    loss = (g.detail?.[10] ?? 52) / 100;
  const count = Math.round(6 + 7 * energy + 3 * scale),
    opening = loss * energy ** 0.61 * 0.35;
  const weights = Array.from({ length: count }, (_, i) => mix(0.46, 1.58, rand(i, 4)));
  const total = weights.reduce((sum, weight) => sum + weight, 0),
    angles = [spin];
  for (const weight of weights) angles.push(angles.at(-1) + (weight / total) * turn);
  const origin = [cx, cy],
    step = 0.022;
  const inside = ([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
  // Grow radial cracks first. Later cross cracks end at the paths already formed.
  const rays = angles.slice(0, count).map((heading, i) => {
    const limit = (Math.min(weights[i], weights[mod(i - 1, count)]) / total) * turn * 0.24;
    const bend = mix(-1, 1, rand(i, 8)) * limit,
      phase = rand(i, 9) * turn,
      path = [origin];
    const first = mix(0.09, 0.24, rand(i, 10)),
      second = mix(0.27, 0.48, rand(i, 11));
    const steps = Math.ceil(Math.hypot(1 / xRate, 1 / yRate) / step);
    for (let k = 1; k <= steps; k++) {
      const r = k * step,
        offset = smoothstep(first, first + 0.058, r) * 0.69 - smoothstep(second, second + 0.083, r) * 0.46;
      const angle = heading + bend * (offset + 0.16 * Math.sin(r * 13 + phase) * Math.min(1, r * 6));
      const target = [cx + r * Math.cos(angle) * xRate, cy + r * Math.sin(angle) * yRate];
      if (inside(target)) {
        path.push(target);
        continue;
      }
      const [x, y] = path.at(-1),
        dx = target[0] - x,
        dy = target[1] - y;
      const crossX = dx > 0 ? (1 - x) / dx : dx < 0 ? -x / dx : Infinity,
        crossY = dy > 0 ? (1 - y) / dy : dy < 0 ? -y / dy : Infinity;
      const t = Math.min(crossX, crossY);
      path.push([x + t * dx, y + t * dy]);
      break;
    }
    return path;
  });
  function point(path, distance) {
    const t = clamp(distance / step, 0, path.length - 1),
      k = Math.floor(t),
      a = path[k],
      b = path[Math.min(k + 1, path.length - 1)];
    return [mix(a[0], b[0], t - k), mix(a[1], b[1], t - k)];
  }
  function along(path, from, to) {
    const a = clamp(from / step, 0, path.length - 1),
      b = clamp(to / step, 0, path.length - 1);
    return [point(path, from), ...path.slice(Math.floor(a) + 1, Math.ceil(b)), point(path, to)];
  }
  function draw(path, width, strength, phase) {
    for (let k = 1; k < path.length; k++)
      stamp(path[k - 1][0] * W, path[k - 1][1] * W, path[k][0] * W, path[k][1] * W, width, strength, phase + k);
  }
  function paintPolygon(path, cover) {
    const lo = Math.max(0, Math.floor(Math.min(...path.map((p) => p[1])) * W)),
      hi = Math.min(W, Math.ceil(Math.max(...path.map((p) => p[1])) * W));
    for (let y = lo; y < hi; y++) {
      const v = (y + 0.5) / W,
        hits = [];
      for (let i = 0; i < path.length; i++) {
        const a = path[i],
          b = path[(i + 1) % path.length];
        if (a[1] > v !== b[1] > v) hits.push(mix(a[0], b[0], (v - a[1]) / (b[1] - a[1])) * W);
      }
      hits.sort((a, b) => a - b);
      for (let k = 0; k + 1 < hits.length; k += 2) {
        const left = hits[k],
          right = hits[k + 1];
        for (let x = Math.max(0, Math.floor(left)); x < Math.min(W, Math.ceil(right)); x++)
          cover(x, y, Math.min(x + 1, right) - Math.max(x, left));
      }
    }
  }
  const primaryWidth = Math.max(0.18, W * 0.00058);
  const rimAtRay = angles.slice(0, count).map((angle, i) => {
    const theta = angle - spin,
      shape = 0.87 + 0.19 * Math.sin(theta + 0.67) + 0.15 * Math.cos(2 * theta - 0.42);
    return opening * shape * mix(0.61, 1.32, rand(i, 13));
  });
  const rayEnd = rays.map(
    (ray, i) => (ray.length - 1) * step * (toFrame ? 1 : mix(0.6, 1, Math.pow(rand(i, 47), 0.37))),
  );
  let released = -1;
  if (releaseEdge && loss > 0) {
    // Release a whole sector bounded by two primary fractures and one side of the pane.
    const boundarySide = ([x, y]) => {
      const d = [x, 1 - x, y, 1 - y];
      return d.indexOf(Math.min(...d));
    };
    let best = Infinity;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count,
        a = rays[i].at(-1),
        b = rays[j].at(-1);
      if (boundarySide(a) !== boundarySide(b)) continue;
      const span = Math.hypot((a[0] - b[0]) / xRate, (a[1] - b[1]) / yRate);
      const score = (rayEnd[i] + rayEnd[j]) / Math.max(0.07, Math.sqrt(span));
      if (score < best) {
        best = score;
        released = i;
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count,
      a = rays[i],
      b = rays[j];
    const offset = (rand(i, 18) - 0.5) * opening * 0.53;
    const limitA = rayEnd[i],
      limitB = rayEnd[j];
    const release = i === released ? smoothstep(0, 1, loss) : 0;
    const left = loss ? mix(Math.min(rimAtRay[i] + offset, (a.length - 1) * step * 0.94), limitA, release) : 0;
    const right = loss ? mix(Math.min(rimAtRay[j] + offset, (b.length - 1) * step * 0.94), limitB, release) : 0;
    function across(t, da, db, curve) {
      const pa = point(a, da),
        pb = point(b, db);
      const rounding = Math.sin(t * Math.PI) * curve;
      const x = mix(pa[0], pb[0], t),
        y = mix(pa[1], pb[1], t);
      return [mix(x, cx, -rounding), mix(y, cy, -rounding)];
    }
    const rim = [point(a, left)];
    if (loss) {
      // The opening is bounded by complete fractures from one radial crack to the next.
      const bend = rand(i, 21),
        bow = mix(-0.17, 0.19, rand(i, 22)) * (1 - release);
      if (bend > 0.25) rim.push(across(mix(0.29, 0.53, rand(i, 23)), left, right, bow));
      if (bend > 0.76) rim.push(across(mix(0.65, 0.83, rand(i, 30)), left, right, bow * 0.67));
      rim.push(point(b, right));
      paintPolygon(
        [...along(a, 0, left), ...rim.slice(1, -1), ...along(b, 0, right).reverse()],
        (x, y, coverage) => {
          const k = y * W + x;
          gaps[k] = Math.min(255, gaps[k] + Math.round(coverage * 255));
        },
      );
      if (release < 1) draw(rim, primaryWidth * mix(0.7, 1.35, rand(i, 24)), mix(0.67, 0.94, rand(i, 26)), i * 29);
    } else rim.push(origin);
    const begin = Math.min(left, rimAtRay[i]),
      end = rayEnd[i];
    const main = along(a, begin, Math.max(end, begin));
    for (let k = 1; k < main.length; k++) {
      const t = k / main.length;
      draw(
        [main[k - 1], main[k]],
        primaryWidth * mix(1.16, toFrame ? 0.5 : 0.3, t) * mix(0.78, 1.24, rand(i, 48)),
        mix(0.86, toFrame ? 0.49 : 0.32, t) * mix(0.65, 1, rand(i, 49)),
        i * 97 + k,
      );
    }
    // Neighboring sectors can share a heavily fractured region, while others keep their long shards.
    const theta = angles[i] - spin;
    const cluster = clamp(
      0.44 + 0.32 * Math.cos(theta * 2 + 0.86) + 0.18 * Math.cos(theta * 3 - 1.38) + 0.28 * (rand(i, 52) - 0.5),
      0,
      1,
    );
    const density = shatter * (0.32 + 0.68 * cluster) * mix(0.76, 1.14, energy);
    const bands = (rand(i, 57) < 0.35 + density * 0.54 ? 1 : 0) + Math.floor(density * 6);
    const spread = mix(0.068, 0.156, cluster) * mix(0.83, 1.12, energy);
    let innerA = left,
      innerB = right,
      inner = rim;
    for (let k = 0; k < bands; k++) {
      const id = i * 11 + k,
        stepSize = mix(0.022, 0.052, rand(id, 78)) * mix(0.76, 1.18, scale) * (1 + k * 0.37);
      const roomA = Math.min(limitA, left + spread) - innerA,
        roomB = Math.min(limitB, right + spread) - innerB;
      const stepA = Math.min(roomA, stepSize * mix(0.53, 1.46, rand(id, 79)));
      const stepB = Math.min(roomB, stepSize * mix(0.53, 1.46, rand(id, 80)));
      if (stepA < 0.011 || stepB < 0.011) break;
      const da = innerA + stepA,
        db = innerB + stepB;
      const mid = across(mix(0.22, 0.8, rand(id, 81)), da, db, mix(-0.045, 0.075, rand(id, 82)));
      const cross = [point(a, da), mid, point(b, db)];
      draw(
        cross,
        primaryWidth * mix(0.56, 1.04, rand(id, 83)),
        mix(0.62, 0.96, rand(id, 84)) * mix(1, 0.73, k / Math.max(1, bands - 1)),
        i * 67 + k * 7,
      );

      // A short split closes against a previously formed fracture, producing two separate pieces.
      const innerEdge = rand(id, 85) < 0.5 ? 0 : inner.length - 2;
      const outerEdge = rand(id, 86) < 0.5 ? 0 : 1;
      const canSplit = loss || k > 0;
      const split = canSplit && rand(id, 87) < density * 1.18;
      const onEdge = (path, index, t) => [
        mix(path[index][0], path[index + 1][0], t),
        mix(path[index][1], path[index + 1][1], t),
      ];
      const low = onEdge(inner, innerEdge, mix(0.19, 0.78, rand(id, 88)));
      const high = onEdge(cross, outerEdge, mix(0.19, 0.78, rand(id, 89)));
      const sideA = along(a, innerA, da),
        sideB = along(b, innerB, db).reverse();
      const polygon = [...sideA, mid, ...sideB, ...inner.slice(1, -1).reverse()];
      const pieces = split
        ? [
            [...sideA, ...cross.slice(1, outerEdge + 1), high, low, ...inner.slice(1, innerEdge + 1).reverse()],
            [low, high, ...cross.slice(outerEdge + 1, -1), ...sideB, ...inner.slice(innerEdge + 1, -1).reverse()],
          ]
        : [polygon];
      if (split)
        draw(
          [low, high],
          primaryWidth * mix(0.53, 0.78, rand(id, 90)),
          mix(0.62, 0.91, rand(id, 91)),
          i * 73 + k * 5,
        );
      for (const [pieceIndex, piece] of pieces.entries()) {
        const tilt = mix(0.012, 0.058, rand(id, pieceIndex + 92)) * mix(0.64, 1, density);
        const angle = rand(id, pieceIndex + 94) * turn,
          fx = Math.cos(angle) * tilt,
          fy = Math.sin(angle) * tilt;
        const px = piece.reduce((sum, p) => sum + p[0], 0) / piece.length,
          py = piece.reduce((sum, p) => sum + p[1], 0) / piece.length;
        paintPolygon(piece, (x, y, coverage) => {
          if (coverage > 0.5) facets[y * W + x] = ((x + 0.5) / W - px) * fx + ((y + 0.5) / W - py) * fy;
        });
      }
      inner = cross;
      innerA = da;
      innerB = db;
    }
    const branchCount = Math.round(mix(1, 5, shatter) * mix(0.42, 1, rand(i, 60)));
    for (let k = 0; k < branchCount; k++) {
      const id = i * 13 + k,
        start = mix(left + 0.025, Math.max(left + 0.025, end * 0.86), rand(id, 61));
      if (start >= end) continue;
      const size = mix(0.021, 0.115, rand(id, 62) ** 2) * (0.56 + energy * 0.53),
        depth = Math.min(start + size, (b.length - 1) * step * 0.97);
      const from = point(a, start),
        elbow = across(mix(0.11, 0.29, rand(id, 63)), start + size * 0.43, depth, 0.01),
        tip = across(mix(0.23, 0.6, rand(id, 64)), start + size * 0.74, depth, 0);
      draw([from, elbow], primaryWidth * 0.62, mix(0.41, 0.76, rand(id, 65)), id + 93);
      draw([elbow, tip], primaryWidth * 0.32, mix(0.28, 0.5, rand(id, 66)), id + 122);
    }
  }
}
function makeGlassFracture(g, W) {
  const energy = (g.detail?.[1] ?? 30) / 100,
    scale = (g.detail?.[2] ?? 48) / 100,
    broken = g.surfacePattern === "broken";
  const lines = new Uint8Array(W * W),
    edges = new Int8Array(W * W),
    facets = new Float32Array(W * W);
  const gaps = broken ? new Uint8Array(W * W) : null,
    core = g.surfacePattern === "cracked" ? new Uint8Array(W * W) : null;
  const result = { lines, edges, facets, gaps, core };
  if (!energy) return result;
  if (g.surfacePattern === "tempered") {
    makeTemperedFracture(g, W, energy, scale, lines, edges, facets);
    return result;
  }
  const stamp = makeGlassCrackWriter(W, g.seed + 381, lines, edges, broken);
  const cx = mix(0.08, 0.92, (g.detail?.[8] ?? 50) / 100),
    cy = mix(0.08, 0.92, (g.detail?.[9] ?? 50) / 100);
  if (broken) {
    makeBrokenGlassFracture(g, W, energy, scale, cx, cy, facets, gaps, stamp);
    return result;
  }
  const rand = (i, k) => hash2(i, k, g.seed + 1187),
    x0 = cx * W,
    y0 = cy * W;
  const count = Math.round(4 + energy * 9),
    spin = rand(0, 3) * Math.PI * 2,
    width = Math.max(0.22, W * (0.0004 + energy * 0.00042));
  const radius = W * (0.006 + energy * 0.023),
    weights = Array.from({ length: count }, (_, i) => mix(0.26, 1.93, rand(i, 4)));
  const sum = weights.reduce((n, v) => n + v, 0);
  let angle = spin;
  for (let i = 0; i < count; i++) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    angle += (weights[i] / sum) * Math.PI * 2;
    const reach = W * mix(0.047, 0.56, rand(i, 5) ** 1.5) * (0.64 + energy * 0.53);
    const origin = radius * mix(0.21, 0.84, rand(i, 6)),
      steps = 9,
      bend = (rand(i, 8) - 0.5) * reach * 0.15;
    let jog = 0,
      from = [x0 + dx * origin, y0 + dy * origin];
    for (let k = 1; k <= steps; k++) {
      const t = k / steps,
        along = origin + t * reach;
      jog = mix(jog, (rand(i, 9 + k) - 0.5) * reach * 0.058, 0.46);
      const lateral = t * (jog + bend * Math.sin(t * Math.PI)),
        point = [x0 + dx * along - dy * lateral, y0 + dy * along + dx * lateral];
      const strength = mix(0.7, 0.21, t) * mix(0.5, 1.25, rand(i, 27 + k));
      stamp(...from, ...point, width * mix(1.27, 0.37, t), strength, i * 20 + k);
      if (k >= 2 && k <= 7 && rand(i, 40 + k) < energy * 0.48) {
        const length = reach * mix(0.052, 0.23, rand(i, 55 + k)),
          side = rand(i, 60 + k) < 0.5 ? -1 : 1;
        const elbow = [
          from[0] + length * (dx * 0.49 - dy * side * 0.54),
          from[1] + length * (dy * 0.49 + dx * side * 0.54),
        ];
        const tip = [
          elbow[0] + length * (dx * 0.61 - dy * side * 0.18),
          elbow[1] + length * (dy * 0.61 + dx * side * 0.18),
        ];
        stamp(...from, ...elbow, width * 0.68, 0.38, i + k);
        stamp(...elbow, ...tip, width * 0.3, 0.23, i - k);
      }
      from = point;
    }
  }
  // Short incomplete arcs describe the chip cone in the top ply of the laminate.
  const arcs = Math.round(2 + scale * 4);
  for (let i = 0; i < arcs; i++) {
    const r = radius * mix(0.55, 2.23, rand(i, 75)),
      start = spin + rand(i, 76) * Math.PI * 2,
      span = mix(0.31, 1.58, rand(i, 77));
    const steps = Math.max(5, Math.ceil((r * span) / 3)),
      aspect = mix(0.61, 1.13, rand(i, 78));
    const ox = (rand(i, 79) - 0.5) * radius * 0.7,
      oy = (rand(i, 82) - 0.5) * radius * 0.63;
    let before = [x0 + ox + Math.cos(start) * r, y0 + oy + Math.sin(start) * r * aspect];
    for (let k = 1; k <= steps; k++) {
      const t = k / steps,
        a = start + span * t,
        curve = r * (1 + Math.sin(a * 5) * 0.05 + Math.cos(a * 9) * 0.025);
      const point = [x0 + ox + Math.cos(a) * curve, y0 + oy + Math.sin(a) * curve * aspect];
      stamp(...before, ...point, width * 0.74, 0.59 * Math.sin(t * Math.PI * 0.9 + 0.14), i * 7 + k);
      before = point;
    }
  }
  const sx = Math.cos(spin),
    sy = Math.sin(spin);
  for (let y = Math.max(0, Math.floor(y0 - radius * 1.7)); y < Math.min(W, Math.ceil(y0 + radius * 1.7)); y++)
    for (let x = Math.max(0, Math.floor(x0 - radius * 1.7)); x < Math.min(W, Math.ceil(x0 + radius * 1.7)); x++) {
      const dx = (x + 0.5 - x0) / radius,
        dy = (y + 0.5 - y0) / radius,
        a = dx * sx + dy * sy,
        b = dy * sx - dx * sy;
      const theta = Math.atan2(b, a),
        d =
          Math.hypot((a - 0.11) * 0.87, b * 1.22) * (1 + 0.14 * Math.sin(theta * 7) + 0.08 * Math.cos(theta * 13));
      const mottling = hash2(
        Math.floor(x / Math.max(1, W * 0.0014)),
        Math.floor(y / Math.max(1, W * 0.0014)),
        g.seed + 513,
      );
      const crushed = (1 - smoothstep(0.19, 0.87, d)) * (0.38 + mottling * 0.55),
        lip = (1 - smoothstep(0.05, 0.16, Math.abs(d - 0.74))) * smoothstep(-0.7, 0.34, a) * 0.5;
      core[y * W + x] = Math.round(255 * Math.max(crushed, lip));
    }
  return result;
}

// Standalone panels use the same ornament coordinates as rectangular window lights.
function glassPanelConfig(g) {
  const p = g.type === "door" ? g.detail.slice(8) : g.detail,
    pattern = g.stainPattern || "auto",
    mode = g.windowLight || "auto";
  const rose = pattern === "rose";
  return {
    pattern,
    seed: g.seed,
    head: "flat",
    rose,
    roseMotif: g.roseMotif,
    roseFlower: g.roseFlower,
    palette: stainedPalette(g, [hexRGB(g.base), hexRGB(g.alt)]),
    repeats: p[15],
    strength: p[16] / 100,
    mottle: p[17] / 100,
    density: p[18] / 100,
    leadWidth: p[19] / 100,
    mode,
    lit: mode !== "auto" && mode !== "off",
    intensity: p[20] / 100,
    warmth: p[21] / 100,
    reach: p[22] / 100,
    variation: p[23] / 100,
    medallionScale: p[24] / 100,
    petals: p[25],
    bloomScale: p[26] / 100,
    stemBend: p[27] / 100,
    foliage: p[28] / 100,
  };
}

// Measure artwork in units of the shorter half-axis so circles stay circular.
// The signed aperture distance clips the border to curved and pointed heads.
function glassPanelPixel(c, u, v, W, halfWidth = 1, halfHeight = 1, distance = Infinity, lightU = u, lightV = v) {
  const unit = Math.min(halfWidth, halfHeight),
    w = halfWidth / unit,
    h = halfHeight / unit,
    x = (frac(u * c.repeats) * 2 - 1) * w,
    y = (frac(v * c.repeats) * 2 - 1) * h,
    aa = (c.repeats * 1.22) / W,
    rim = Math.min(w - Math.abs(x), h - Math.abs(y), (distance * c.repeats) / unit);
  let edge, tone, piece, facet = 0;
  if (c.rose) {
    [edge, tone, piece] = stainedRose(c, x, y, w, h, rim, 0, false, false, aa, 1, 0);
  } else if (c.pattern === "dawn" || c.pattern === "deco") {
    [edge, tone, piece] = stainedPanel(c, x, y, w, h, rim, 0, 0);
  } else {
    const count = Math.round(2 + 9 * c.density),
      X = (x * count + Math.round(w * count) - 1) / 2,
      Y = (y * count + Math.round(h * count) - 1) / 2;
    if (c.pattern === "plain") {
      edge = 0.5 - Math.max(Math.abs(X - Math.round(X)), Math.abs(Y - Math.round(Y)));
      piece = hash2(Math.round(X), Math.round(Y), c.seed);
      tone = -1;
    } else [edge, tone, piece, facet] = stainedGrid(c.pattern, X, Y, c.seed, c.aperture ? 0 : count);
    if (tone < 0) tone = Math.floor(piece * 5) % 5;
    piece = Math.floor(piece * 65535);
    edge *= 2 / count;
  }
  const width = Math.max(aa * 0.48, 0.002 + c.leadWidth * 0.022),
    lead = 1 - smoothstep(Math.max(0, width - aa), width + aa, Math.min(edge, rim)),
    color = c.palette[mod(tone, 5)],
    variation = hash2(piece, 11, c.seed) - 0.5;
  let light = 0;
  if (c.lit) {
    const falloff =
      c.mode === "top"
        ? c.aperture
          ? lightV
          : (y + 1) * 0.5
        : c.mode === "center"
          ? (c.aperture ? Math.hypot(2 * lightU - 1, 2 * lightV - 1) : Math.hypot(x, y)) * 0.72
          : 0;
    light =
      Math.min(1, c.intensity) *
      (1 - smoothstep(0, 0.25 + 1.25 * c.reach, falloff)) *
      (1 - c.variation * (0.5 + variation)) *
      (1 - smoothstep(0, 0.96, lead));
  }
  const tile = Math.floor(u * c.repeats) + c.repeats * Math.floor(v * c.repeats);
  const paneKey = Math.floor(hash2(piece, tile * 32 + facet * 5 + tone, c.seed) * 0xffffff);
  return { lead, color, light, variation, paneKey };
}
