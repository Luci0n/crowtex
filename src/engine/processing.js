"use strict";

const bayer4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
  bayer8 = Array.from({ length: 64 }, (_, i) => {
    let x = i % 8,
      y = i >> 3;
    return (
      bayer4[(y & 3) * 4 + (x & 3)] * 4 +
      [
        [0, 2],
        [3, 1],
      ][y >> 2][x >> 2]
    );
  });

function parsePalette(value) {
  const raw = value
    .trim()
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (raw.length < 2 || raw.length > 64 || raw.some((v) => !/^#?[0-9a-fA-F]{6}$/.test(v))) return null;
  return raw.map((v) => {
    let n = parseInt(v.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  });
}
function closest(r, g, b, pal) {
  let best = pal[0],
    dist = Infinity;
  for (const c of pal) {
    let d = (r - c[0]) ** 2 * 0.3 + (g - c[1]) ** 2 * 0.59 + (b - c[2]) ** 2 * 0.11;
    if (d < dist) {
      best = c;
      dist = d;
    }
  }
  return best;
}
function edgeBlend(data, w, h, amount) {
  if (!amount) return;
  const orig = new Uint8ClampedArray(data),
    bx = Math.max(1, Math.round(w * amount)),
    by = Math.max(1, Math.round(h * amount));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let dx = Math.min(x, w - 1 - x),
        dy = Math.min(y, h - 1 - y),
        wx = dx < bx ? 0.5 * (1 - dx / bx) : 0,
        wy = dy < by ? 0.5 * (1 - dy / by) : 0;
      let i = (y * w + x) * 4,
        j = (y * w + (w - 1 - x)) * 4,
        k = ((h - 1 - y) * w + x) * 4,
        l = ((h - 1 - y) * w + (w - 1 - x)) * 4;
      for (let c = 0; c < 4; c++)
        data[i + c] =
          orig[i + c] * (1 - wx) * (1 - wy) +
          orig[j + c] * wx * (1 - wy) +
          orig[k + c] * (1 - wx) * wy +
          orig[l + c] * wx * wy;
    }
}
const matrices = {
  bayer2: { n: 2, m: [0, 2, 3, 1], levels: 4 },
  bayer4: { n: 4, m: bayer4, levels: 16 },
  bayer8: { n: 8, m: bayer8, levels: 64 },
  checker: { n: 2, m: [0, 1, 1, 0], levels: 2 },
  cluster: { n: 4, m: [12, 5, 6, 13, 4, 0, 1, 7, 11, 3, 2, 8, 15, 10, 9, 14], levels: 16 },
};
const diffusionKernels = {
  diffusion: [
    [1, 0, 7 / 16],
    [-1, 1, 3 / 16],
    [0, 1, 5 / 16],
    [1, 1, 1 / 16],
  ],
  atkinson: [
    [1, 0, 1 / 8],
    [2, 0, 1 / 8],
    [-1, 1, 1 / 8],
    [0, 1, 1 / 8],
    [1, 1, 1 / 8],
    [0, 2, 1 / 8],
  ],
  sierra: [
    [1, 0, 2 / 4],
    [-1, 1, 1 / 4],
    [0, 1, 1 / 4],
  ],
  burkes: [
    [1, 0, 8 / 32],
    [2, 0, 4 / 32],
    [-2, 1, 2 / 32],
    [-1, 1, 4 / 32],
    [0, 1, 8 / 32],
    [1, 1, 4 / 32],
    [2, 1, 2 / 32],
  ],
  stucki: [
    [1, 0, 8 / 42],
    [2, 0, 4 / 42],
    [-2, 1, 2 / 42],
    [-1, 1, 4 / 42],
    [0, 1, 8 / 42],
    [1, 1, 4 / 42],
    [2, 1, 2 / 42],
    [-2, 2, 1 / 42],
    [-1, 2, 2 / 42],
    [0, 2, 4 / 42],
    [1, 2, 2 / 42],
    [2, 2, 1 / 42],
  ],
};

function bakeEffects(data, w, h, cfg) {
  const {
    grain = 0,
    sharp = 0,
    scan = 0,
    vignette = 0,
    blur = 0,
    pixel = 0,
    solar = 0,
    solarLimit = 0.5,
    invert = 0,
    sepia = 0,
    hue = 0,
    poster = 0,
    chroma = 0,
    bleed = 0,
    jitter = 0,
  } = cfg;
  if (
    !(
      grain ||
      sharp ||
      scan ||
      vignette ||
      blur ||
      pixel ||
      solar ||
      invert ||
      sepia ||
      hue ||
      poster ||
      chroma ||
      bleed ||
      jitter
    )
  )
    return;
  if (blur) {
    const r = Math.max(1, Math.round(blur * Math.max(2, Math.min(8, Math.max(w, h) / 128)))),
      N = w * h,
      weights = new Float32Array(N);
    for (let i = 0; i < N; i++) weights[i] = data[i * 4 + 3] / 255;
    const denom = blurField(weights, w, h, r, true);
    for (let c = 0; c < 3; c++) {
      const values = new Float32Array(N);
      for (let i = 0; i < N; i++) values[i] = data[i * 4 + c] * weights[i];
      const v = blurField(values, w, h, r, true);
      for (let i = 0; i < N; i++)
        if (weights[i] && denom[i] > 0.0001) data[i * 4 + c] = mix(data[i * 4 + c], v[i] / denom[i], blur);
    }
  }
  const spatial = sharp || pixel || chroma || bleed || jitter,
    orig = spatial ? new Uint8ClampedArray(data) : null,
    block = pixel ? Math.max(2, Math.round(1 + pixel * Math.min(24, Math.max(w, h) / 8))) : 1,
    offset = Math.max(1, Math.round(chroma * Math.max(2, Math.max(w, h) * 0.035))),
    bleedWidth = Math.max(1, Math.round(bleed * Math.max(2, Math.max(w, h) * 0.02))),
    jitterWidth = Math.round(jitter * Math.max(2, Math.max(w, h) * 0.08)),
    rad = (hue * Math.PI) / 180,
    cs = Math.cos(rad),
    sn = Math.sin(rad);
  const p = (x, y, c, fallback) => {
    const i = (mod(y, h) * w + mod(x, w)) * 4;
    return orig[i + 3] ? orig[i + c] : fallback;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!data[i + 3]) continue;
      const dx = w > 1 ? (2 * x) / (w - 1) - 1 : 0,
        dy = h > 1 ? (2 * y) / (h - 1) - 1 : 0,
        edge = clamp((Math.sqrt(dx * dx + dy * dy) - 0.2) / 1.2, 0, 1),
        shade = (1 - vignette * edge * edge * 0.8) * (y % 2 ? 1 - scan * 0.65 : 1),
        noise = (hash2(x, y, 9) - 0.5) * 100 * grain;
      let rr = data[i],
        gg = data[i + 1],
        bb = data[i + 2];
      if (spatial) {
        const shift =
            jitterWidth && hash2(0, y, 83) > 0.76 ? Math.round((hash2(1, y, 83) - 0.5) * 2 * jitterWidth) : 0,
          xx = block > 1 ? Math.floor(x / block) * block + Math.floor(block / 2) + shift : x + shift,
          yy = block > 1 ? Math.floor(y / block) * block + Math.floor(block / 2) : y;
        rr = p(xx + (chroma ? offset : 0), yy, 0, rr);
        gg = p(xx, yy, 1, gg);
        bb = p(xx - (chroma ? offset : 0), yy, 2, bb);
        if (bleed) {
          rr = mix(rr, (p(xx - bleedWidth, yy, 0, rr) + p(xx + bleedWidth, yy, 0, rr)) * 0.5, bleed * 0.75);
          bb = mix(bb, (p(xx - bleedWidth, yy, 2, bb) + p(xx + bleedWidth, yy, 2, bb)) * 0.5, bleed * 0.75);
        }
        if (sharp) {
          const vals = [rr, gg, bb];
          for (let c = 0; c < 3; c++) {
            const avg =
              (p(x - 1, y, c, vals[c]) +
                p(x + 1, y, c, vals[c]) +
                p(x, y - 1, c, vals[c]) +
                p(x, y + 1, c, vals[c])) *
              0.25;
            vals[c] += (orig[i + c] - avg) * sharp * 1.8;
          }
          [rr, gg, bb] = vals;
        }
      }
      if (hue) {
        const lum = 0.299 * rr + 0.587 * gg + 0.114 * bb,
          I = 0.596 * rr - 0.274 * gg - 0.322 * bb,
          Q = 0.211 * rr - 0.523 * gg + 0.312 * bb,
          J = I * cs - Q * sn,
          K = I * sn + Q * cs;
        rr = lum + 0.956 * J + 0.621 * K;
        gg = lum - 0.272 * J - 0.647 * K;
        bb = lum - 1.106 * J + 1.703 * K;
      }
      if (sepia) {
        const a = rr,
          b = gg,
          c = bb;
        rr = mix(a, 0.393 * a + 0.769 * b + 0.189 * c, sepia);
        gg = mix(b, 0.349 * a + 0.686 * b + 0.168 * c, sepia);
        bb = mix(c, 0.272 * a + 0.534 * b + 0.131 * c, sepia);
      }
      const rgb = [rr, gg, bb];
      for (let c = 0; c < 3; c++) {
        let v = clamp(rgb[c], 0, 255);
        if (solar && v >= solarLimit * 255) v = mix(v, 255 - v, solar);
        if (invert) v = mix(v, 255 - v, invert);
        if (poster) {
          const levels = Math.max(2, poster) - 1;
          v = (Math.round((v / 255) * levels) / levels) * 255;
        }
        data[i + c] = clamp((v + noise) * shade, 0, 255);
      }
    }
}
function process(data, w, h, cfg, palette) {
  edgeBlend(data, w, h, cfg.seam || 0);
  bakeEffects(data, w, h, cfg);
  const quantize = cfg.mode !== "full";
  if (!quantize && cfg.sat === 1 && cfg.contrast === 1 && cfg.bright === 1 && cfg.gamma === 1 && !cfg.alpha)
    return data;
  const levels = (1 << cfg.bits) - 1,
    step = 255 / levels,
    palStep = 255 / Math.max(2, Math.cbrt(palette.length || 1) * 2);
  const kernel = quantize ? diffusionKernels[cfg.method] : null,
    diff = !!kernel && cfg.dither > 0;
  const buffer = diff ? new Float32Array(w * h * 3) : null,
    mat = quantize ? matrices[cfg.method] : null,
    scale = Math.max(1, cfg.scale || 1);
  for (let y = 0; y < h; y++) {
    let direction = diff && cfg.serpentine && y % 2 ? -1 : 1;
    for (let col = 0; col < w; col++) {
      const x = direction === 1 ? col : w - 1 - col;
      let i = (y * w + x) * 4,
        rgb = [data[i], data[i + 1], data[i + 2]],
        lum = luma(...rgb);
      for (let c = 0; c < 3; c++) {
        let v = cfg.mode === "mono" ? lum : lum + (rgb[c] - lum) * cfg.sat;
        v = clamp((v - 127.5) * cfg.contrast + 127.5, 0, 255) * cfg.bright;
        rgb[c] = 255 * Math.pow(clamp(v / 255, 0, 1), 1 / cfg.gamma);
      }
      if (diff) {
        for (let c = 0; c < 3; c++) rgb[c] = clamp(rgb[c] + buffer[(y * w + x) * 3 + c], 0, 255);
      } else if (quantize && (mat || cfg.method === "noise")) {
        let sx = Math.floor(x / scale),
          sy = Math.floor(y / scale),
          threshold = mat ? (mat.m[(sy % mat.n) * mat.n + (sx % mat.n)] + 0.5) / mat.levels : hash2(sx, sy, 3),
          bias = (threshold - 0.5) * (cfg.mode === "palette" ? palStep : step) * cfg.dither;
        rgb = rgb.map((v) => clamp(v + bias, 0, 255));
      }
      const out = !quantize
        ? rgb
        : cfg.mode === "palette" && palette.length
          ? closest(...rgb, palette)
          : rgb.map((v) => Math.round(clamp(Math.round(v / step), 0, levels) * step));
      if (cfg.alpha > 0) data[i + 3] = data[i + 3] >= cfg.alpha ? 255 : 0;
      if (diff && data[i + 3] > 0) {
        for (const [kx, ky, weight] of kernel) {
          const nx = x + kx * direction,
            ny = y + ky;
          if (nx < 0 || nx >= w || ny >= h || data[(ny * w + nx) * 4 + 3] === 0) continue;
          for (let c = 0; c < 3; c++) buffer[(ny * w + nx) * 3 + c] += (rgb[c] - out[c]) * weight * cfg.dither;
        }
      }
      for (let c = 0; c < 3; c++) data[i + c] = out[c];
    }
  }
  return data;
}
