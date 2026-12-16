"use strict";

function geometryBase(g, W) {
  // The mask source depends on the bare material only. Hold at most one per worker.
  const N = Math.min(W, 256),
    bare = { ...g, layers: [] },
    key = N + ":" + JSON.stringify(bare);
  if (geometryBase.last?.key === key) return geometryBase.last;
  const sf = { height: new Float32Array(N * N), roughness: new Float32Array(N * N) },
    rgba = makeProcedural(bare, N, sf);
  const calibration = sf.heightCalibration;
  // Match the generator-relative thresholds used by saved layer masks.
  if (calibration?.relief)
    for (let i = 0; i < sf.height.length; i++)
      sf.height[i] = clamp(0.5 + ((sf.height[i] - 0.5) * calibration.range) / calibration.relief, 0, 1);
  return (geometryBase.last = { key, N, raw: sf.height, rgba, wrap: sf.wrap ?? true });
}
function geometryLayerSampler(base, l) {
  const { N, raw, wrap } = base,
    mode = l.maskMode,
    r = Math.max(1, Math.round(((l.maskRadius ?? 5) * N) / 256)),
    f = mode === "height" || mode === "low" ? raw : blurField(raw, N, N, 1, wrap),
    out = new Float32Array(N * N),
    index = (x, y) => (wrap ? mod(y, N) : clamp(y, 0, N - 1)) * N + mod(x, N),
    at = (x, y) => f[index(x, y)],
    cut = (l.maskThreshold ?? 50) / 100,
    fall = Math.max(0.005, ((l.maskFalloff ?? 25) / 100) * 0.32);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        h = f[i];
      let v = h;
      if (mode === "low") v = 1 - h;
      if (mode === "convex" || mode === "cavity") {
        const ring =
          (at(x + r, y) +
            at(x - r, y) +
            at(x, y + r) +
            at(x, y - r) +
            at(x + r, y + r) +
            at(x - r, y + r) +
            at(x + r, y - r) +
            at(x - r, y - r)) /
          8;
        v = clamp((mode === "convex" ? h - ring : ring - h) * 5, 0, 1);
      }
      let m = smoothstep(cut - fall, cut + fall, v);
      if ((mode === "convex" || mode === "cavity") && v < 0.0001) m = 0;
      out[i] = l.maskInvert ? 1 - m : m;
    }
  return (u, v) => {
    const x = frac(u) * N - 0.5,
      y = frac(v) * N - 0.5,
      ix = Math.floor(x),
      iy = Math.floor(y),
      a = x - ix,
      b = y - iy,
      read = (x, y) => out[index(x, y)];
    return mix(mix(read(ix, iy), read(ix + 1, iy), a), mix(read(ix, iy + 1), read(ix + 1, iy + 1), a), b);
  };
}
function structuralEdgeSampler(g, W, base) {
  const { N, raw, rgba, wrap } = base || geometryBase(g, W),
    h = new Float32Array(N * N),
    alphaDist = alphaEdgeDistance(rgba, N, 24, wrap);
  const index = (x, y) => (wrap ? mod(y, N) : clamp(y, 0, N - 1)) * N + mod(x, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let total = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) total += raw[index(x + dx, y + dy)] * (dx === 0 && dy === 0 ? 4 : 1);
      h[y * N + x] = total / 12;
    }
  const sample = (x, y) => h[index(x, y)];
  return (u, v, width, soft, alpha) => {
    const x = Math.floor(frac(u) * N),
      y = Math.floor(frac(v) * N),
      i = y * N + x,
      r = Math.max(1, Math.round(width * N)),
      here = h[i];
    // Sample lower neighboring geometry from the raised side only. A minimum
    // relief threshold rejects ordinary grain and flat surfaces.
    let low = here,
      high = here;
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue;
        const val = sample(x + a * r, y + b * r);
        low = Math.min(low, val);
        high = Math.max(high, val);
      }
    const cliff = smoothstep(0.075, 0.18, here - low) * (1 - smoothstep(0.035, 0.15, high - here));
    const silhouette =
      (1 - smoothstep(Math.max(0.4, r * (0.28 + soft * 0.25)), r + 0.5, alphaDist[i])) *
      smoothstep(0.08, 0.65, alpha);
    return Math.max(cliff, silhouette);
  };
}
function makeScratchMask(l, W, salt) {
  const mask = new Uint8Array(W * W),
    rand = (i, k) => hash2(i, k, salt);
  const count = Math.round(2 + l.scale * 2.2),
    coverage = (l.coverage ?? 55) / 100,
    detail = (l.detail ?? 50) / 100;
  const lengthScale = mix(0.012, 0.27, ((l.markSize ?? 48) / 100) ** 1.32) * W;
  const widthScale = mix(0.00019, 0.0043, ((l.markWidth ?? 27) / 100) ** 1.65) * W;
  const soft = (l.softness ?? 45) / 100,
    angle = (l.angle * Math.PI) / 180,
    scattered = l.pattern === "scattered";
  for (let i = 0; i < count; i++) {
    if (rand(i, 0) >= coverage) continue;
    const heading = scattered
      ? rand(i, 1) * Math.PI * 2
      : angle + (rand(i, 1) - 0.5) * mix(0.12, 0.82, detail) + (rand(i, 2) < 0.5 ? Math.PI : 0);
    const ux = Math.cos(heading),
      uy = Math.sin(heading),
      length = lengthScale * mix(0.3, 1.28, rand(i, 3)),
      width = Math.max(0.14, widthScale * mix(0.48, 1.35, rand(i, 4))),
      x0 = rand(i, 5) * W,
      y0 = rand(i, 6) * W,
      strength = mix(0.49, 0.98, rand(i, 7));
    let x = x0 - ux * length * 0.5,
      y = y0 - uy * length * 0.5;
    for (let segment = 1; segment <= 5; segment++) {
      const t = segment / 5,
        jog = (rand(i, 8 + segment) - 0.5) * length * detail * 0.061,
        bx = x0 + ux * length * (t - 0.5) - uy * jog,
        by = y0 + uy * length * (t - 0.5) + ux * jog;
      const dx = bx - x,
        dy = by - y,
        len2 = Math.max(0.001, dx * dx + dy * dy),
        pad = width + 1,
        rough = rand(i, 21 + segment);
      for (let py = Math.floor(Math.min(y, by) - pad); py <= Math.ceil(Math.max(y, by) + pad); py++)
        for (let px = Math.floor(Math.min(x, bx) - pad); px <= Math.ceil(Math.max(x, bx) + pad); px++) {
          const cx = px + 0.5 - x,
            cy = py + 0.5 - y,
            along = clamp((cx * dx + cy * dy) / len2, 0, 1),
            progress = (segment - 1 + along) / 5;
          const distance = Math.hypot(cx - dx * along, cy - dy * along);
          if (distance > pad) continue;
          const taper = 0.16 + 0.84 * Math.sin(progress * Math.PI) ** 0.58,
            r = width * taper * mix(0.78, 1, rough);
          const grain = mix(1, 0.48 + 0.52 * hash2(Math.floor(progress * 27), i, salt + 81), detail);
          const value =
            (1 - smoothstep(Math.max(0, r - 0.51 - soft * 0.21), r + 0.57 + soft * 0.27, distance)) *
            strength *
            grain;
          const index = mod(py, W) * W + mod(px, W);
          mask[index] = Math.max(mask[index], Math.round(value * 255));
        }
      x = bx;
      y = by;
    }
  }
  return mask;
}
function makeLayerMarkMask(l, W, salt) {
  const mask = new Uint8Array(W * W),
    count = l.scale,
    cell = W / count,
    rand = (i, k) => hash2(i, k, salt);
  const coverage = (l.coverage ?? 55) / 100,
    detail = (l.detail ?? 50) / 100,
    soft = (l.softness ?? 45) / 100;
  const radius = mix(0.14, 0.96, ((l.markSize ?? 48) / 100) ** 1.38) * cell;
  const grain = periodicField(salt + 46, Math.min(210, count * 5));
  for (let y = 0; y < count; y++)
    for (let x = 0; x < count; x++) {
      const i = y * count + x;
      if (rand(i, 0) >= coverage) continue;
      const cx = (x + rand(i, 1)) * cell,
        cy = (y + rand(i, 2)) * cell,
        r = radius * mix(0.45, 1.22, rand(i, 3));
      const angle = rand(i, 4) * Math.PI * 2,
        co = Math.cos(angle),
        si = Math.sin(angle),
        aspect = mix(0.5, 1, rand(i, 5));
      const pad = r * (1 + detail * 0.44) + 1,
        strength = mix(0.48, 0.98, rand(i, 6));
      for (let py = Math.floor(cy - pad); py <= Math.ceil(cy + pad); py++)
        for (let px = Math.floor(cx - pad); px <= Math.ceil(cx + pad); px++) {
          const dx = px + 0.5 - cx,
            dy = py + 0.5 - cy,
            d = Math.hypot(dx * co + dy * si, (dy * co - dx * si) / aspect) / Math.max(0.01, r);
          if (d > 1 + detail * 0.44 + 1 / Math.max(0.1, r)) continue;
          const texture = grain((px + 0.5) / W, (py + 0.5) / W),
            cut = d + (texture - 0.5) * detail * 0.81;
          const edge = Math.max(0.55 / Math.max(0.1, r), 0.12 + soft * 0.64);
          const value =
            (1 - smoothstep(1 - edge, 1 + edge, cut)) *
            strength *
            mix(1, 0.39 + 0.61 * smoothstep(0.18, 0.82, texture), detail);
          const index = mod(py, W) * W + mod(px, W);
          mask[index] = Math.max(mask[index], Math.round(value * 255));
        }
    }
  return mask;
}

// Preview workers keep the bare pixels plus one movable checkpoint immediately
// below the edited layer. Never cache normalized height or rounded albedo.
function layerCheckpoint(g, size, previous) {
  const key = size + ":" + JSON.stringify({ ...g, layers: [] });
  const old = previous?.key === key ? previous : null;
  const keys = g.layers.map((l) => JSON.stringify(l));
  let changed = 0;
  while (changed < keys.length && old?.keys[changed] === keys[changed]) changed++;
  const count = keys.length;
  const target = Math.max(0, Math.min(count - 1, old ? changed : count - 1));
  const start = old?.target && old.target <= target ? old.target : 0;
  const buffer = () => new Float64Array(size * size * 8);
  const base = old?.base || buffer();
  const prefix = target ? old?.prefix || buffer() : null;
  return {
    key, keys, start, target, base, prefix,
    input: old ? (start ? old.prefix : base) : null,
    context: old?.context || new Float64Array(size * size * 7),
    fixed: old?.fixed || {},
    marks: old?.marks,
  };
}

function saveLayerPixel(buffer, k, r, g, b, height, rough, metallic, emission, id) {
  const i = k * 8;
  buffer[i] = r;
  buffer[i + 1] = g;
  buffer[i + 2] = b;
  buffer[i + 3] = height;
  buffer[i + 4] = rough;
  buffer[i + 5] = metallic;
  buffer[i + 6] = emission;
  buffer[i + 7] = id;
}
