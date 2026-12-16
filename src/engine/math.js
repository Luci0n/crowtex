"use strict";

const markerFont = globalThis.CROW_MARKER_FONT || null;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v)),
  luma = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

function hash2(x, y, salt = 0) {
  let n = Math.imul(x + salt * 71, 374761393) + Math.imul(y + salt * 119, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

const frac = (x) => x - Math.floor(x),
  mod = (x, n) => ((x % n) + n) % n,
  mix = (a, b, t) => a + (b - a) * t,
  smooth = (t) => t * t * (3 - 2 * t),
  smoothstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
function periodicField(seed, nx, ny = nx) {
  const grid = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) grid[y * nx + x] = hash2(x, y, seed);
  return (u, v) => {
    let x = frac(u) * nx,
      y = frac(v) * ny,
      ix = Math.floor(x),
      iy = Math.floor(y),
      fx = smooth(x - ix),
      fy = smooth(y - iy),
      a = grid[iy * nx + ix],
      b = grid[iy * nx + ((ix + 1) % nx)],
      c = grid[((iy + 1) % ny) * nx + ix],
      d = grid[((iy + 1) % ny) * nx + ((ix + 1) % nx)];
    return mix(mix(a, b, fx), mix(c, d, fx), fy);
  };
}
const hexRGB = (s) => {
  let n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function makeSurfaceBuffers(W, rows = W) {
  return {
    size: W,
    height: new Float32Array(W * rows),
    roughness: new Float32Array(W * rows),
    metallic: new Uint8Array(W * rows),
    emission: new Uint8Array(W * rows),
    thickness: new Uint8Array(W * rows),
    materialId: new Uint8Array(W * rows),
  };
}
