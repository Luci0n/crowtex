"use strict";

function fabricLayout(pattern) {
  if (pattern === "drapes" || pattern === "drawnCurtains" || fabricIsSheer(pattern)) return "curtain";
  if (["persianMedallion", "persianHerati", "persianGarden", "persianBoteh"].includes(pattern)) return "rug";
  if (
    [
      "gingham",
      "tartan",
      "herringbone",
      "damask",
      "lace",
      "pinstripe",
      "houndstooth",
      "argyle",
      "basketweave",
      "seersucker",
    ].includes(pattern)
  )
    return "pattern";
  return "weave";
}
function fabricIsSheer(pattern) {
  return (
    pattern === "sheerCurtain" || pattern === "laceCurtain" || pattern === "stripedVoile" || pattern === "dotVoile"
  );
}
function fabricLace(x, y, weight, aa) {
  const dx = frac(x) - 0.5,
    dy = frac(y) - 0.5,
    r = Math.hypot(dx, dy),
    angle = Math.atan2(dy, dx);
  const stitch = (d, w) => 1 - smoothstep(w - aa, w + aa, d);
  const thread = 0.012 + weight * 0.03;
  const petals = stitch(Math.abs(r - (0.203 + 0.093 * Math.cos(angle * 6))), thread);
  const center = stitch(Math.abs(r - 0.069), thread * 0.78);
  const stems = stitch(Math.min(Math.abs(dx), Math.abs(dy)), thread * 0.57) * smoothstep(0.03, 0.07, r);
  const scallops = stitch(Math.abs(Math.hypot(0.5 - Math.abs(dx), 0.5 - Math.abs(dy)) - 0.143), thread * 0.9);
  const diagonal =
    Math.min(Math.abs(frac((dx + dy) * 2 + 0.5) - 0.5), Math.abs(frac((dx - dy) * 2 + 0.5) - 0.5)) /
    Math.SQRT2 /
    2;
  const ground = stitch(diagonal, 0.009 + weight * 0.009) * 0.58;
  return Math.max(petals, center, stems, scallops, ground);
}
function fabricYarnCoverage(phase, width, footprint) {
  // The integral keeps sub-pixel yarns visible at low resolutions.
  const integral = (x) => Math.floor(x) * width + clamp(frac(x) - (0.5 - width * 0.5), 0, width);
  return clamp((integral(phase + footprint * 0.5) - integral(phase - footprint * 0.5)) / footprint, 0, 1);
}
function fabricMotifCoordinate(value, size = 50) {
  if (size === 50) return value;
  const cell = Math.floor(value),
    center = frac(value) - 0.5;
  const power = 0.57 + size * 0.0086;
  return cell + 0.5 + Math.sign(center) * 0.5 * Math.pow(2 * Math.abs(center), power);
}
function fabricPatternPixel(g, u, v, tex, fb, q, p1, p2, p3, p4, W) {
  const P = g.surfacePattern,
    d = g.detail || [],
    curtain = fabricLayout(P) === "curtain",
    open = P === "drawnCurtains",
    lace = P === "lace" || P === "laceCurtain";
  const tile = curtain && g.curtainEdges === "tile",
    sheer = fabricIsSheer(P);
  const strength = (d[4] ?? 65) / 100,
    laceWeight = (d[5] ?? 46) / 100,
    opacity = (d[9] ?? 38) / 100,
    aa = 0.8 / W;
  let x = u,
    y = v,
    hem = 0,
    tie = 0,
    coverage = 1,
    fold = 0,
    foldDepth = 0;
  if (curtain) {
    const sweep = (d[7] ?? 36) / 100;
    foldDepth = (d[6] ?? 60) / 100;
    const turn = 2 * Math.PI * v;
    const gather = tile
      ? 0.5 - 0.5 * Math.cos(turn)
      : smoothstep(0.05, 0.6, v) * (1 - 0.42 * smoothstep(0.61, 1, v));
    const gap = open ? (d[8] ?? 53) * 0.00335 * (0.31 + 0.69 * gather) : 0;
    const outer = tile ? 0.5 : 0.482 - sweep * 0.02 * gather,
      side = Math.abs(u - 0.5);
    const panelU = open
      ? clamp((side - gap) / Math.max(0.08, outer - gap), 0, 1)
      : tile
        ? u
        : clamp((u - 0.5) / (2 * outer) + 0.5, 0, 1);
    const count = clamp(g.cols, 2, 24);
    const sway = sweep * (tile ? 0.12 * Math.sin(turn) : 0.16 * Math.sin(v * Math.PI * 1.25));
    const waveShift = open ? sway * (1 - panelU) : sway * Math.sin(panelU * 2 * Math.PI);
    const phase = (panelU + waveShift) * count;
    const scallop = 0.5 + 0.5 * Math.cos(2 * Math.PI * phase);
    fold = Math.pow(scallop, 1.38);
    const top = 0.05 + 0.004 * Math.cos(2 * Math.PI * phase),
      bottom = 0.959 - foldDepth * 0.014 * (1 - scallop) + 0.005 * Math.sin(u * 14);
    const edge = Math.min(gap > 0 ? side - gap : 1, tile ? 1 : Math.min(outer - side, v - top, bottom - v));
    coverage = smoothstep(-aa, aa, edge);
    if (!tile) {
      const hemWidth = 0.005 + (d[10] ?? 44) * 0.00043;
      hem = Math.max(
        1 - smoothstep(0.004, hemWidth, Math.abs(v - bottom)),
        1 - smoothstep(0.005, hemWidth * 0.57, Math.abs(edge)),
      );
      if (open) {
        const cord = Math.abs(v - (0.574 + 0.047 * panelU + 0.017 * Math.sin(Math.PI * panelU)));
        tie = (1 - smoothstep(0.005, 0.012, cord)) * coverage;
      }
    }
    x = panelU + 0.012 * foldDepth * Math.sin(phase * 2 * Math.PI);
  }
  const freqX = Math.max(12, 2 * Math.round((20 + p1 * 90) / 2)),
    freqY = Math.max(12, 2 * Math.round((22 + p1 * 86) / 2));
  const yarnX = x * freqX,
    yarnY = y * freqY,
    dx = Math.abs(frac(yarnX) - 0.5),
    dy = Math.abs(frac(yarnY) - 0.5),
    width = 0.19 + p2 * 0.2;
  const warp = 1 - smoothstep(width, width + 0.13, dx),
    weft = 1 - smoothstep(width, width + 0.13, dy);
  const weave = mod(Math.floor(yarnX) + Math.floor(yarnY), 2) ? warp : weft;
  const angle = curtain ? "0" : g.fabricPatternRotation;
  const rx = angle === "90" ? y : angle === "180" ? 1 - x : angle === "270" ? 1 - y : x;
  const ry = angle === "90" ? 1 - x : angle === "180" ? 1 - y : angle === "270" ? x : y;
  const shiftX = ((g.fabricOffsetX ?? 50) - 50) * 0.01,
    shiftY = ((g.fabricOffsetY ?? 50) - 50) * 0.01;
  const px = fabricMotifCoordinate(rx * (curtain ? (open ? 5 : 10) : g.cols) + shiftX, g.fabricMotifWidth);
  const py = fabricMotifCoordinate(ry * (curtain ? 11 : g.rows) + shiftY, g.fabricMotifHeight);
  const edgeX = Math.min(0.19, aa * (curtain ? 10 : g.cols)),
    edgeY = Math.min(0.19, aa * (curtain ? 11 : g.rows));
  let pattern = 0,
    accent = 0,
    thread = 1,
    designRelief = 0;
  if (P === "gingham" || P === "tartan") {
    const stripes = (s, w, edge) => 1 - smoothstep(w - edge, w + edge, Math.abs(frac(s) - 0.5));
    const a = stripes(px, P === "tartan" ? 0.24 : 0.25, edgeX),
      b = stripes(py, P === "tartan" ? 0.24 : 0.25, edgeY);
    pattern = (a + b) * 0.42;
    accent = a * b * 0.65;
    if (P === "tartan")
      accent = Math.max(
        accent * 0.57,
        (stripes(px + 0.33, 0.047, edgeX) + stripes(py + 0.33, 0.047, edgeY)) * 0.43,
      );
  } else if (P === "herringbone") {
    const band = mod(Math.floor(px * 2), 2);
    const offset = (frac(px * 2) - 0.5) * (band ? 0.62 : -0.62) + band * 0.27;
    pattern = (1 - smoothstep(0.22 - edgeY, 0.22 + edgeY, Math.abs(frac(py + offset) - 0.5))) * 0.85;
    designRelief = pattern * 0.038;
  } else if (P === "pinstripe" || P === "seersucker") {
    const near = Math.abs(frac(px) - 0.5),
      stripe = 1 - smoothstep(0.07 - edgeX, 0.085 + edgeX, near);
    if (P === "pinstripe") accent = stripe * 0.92;
    else {
      pattern = 1 - smoothstep(0.224 - edgeX, 0.25 + edgeX, near);
      const puckers = 0.5 + 0.5 * Math.cos(2 * Math.PI * (py * 2 + 0.24 * Math.sin(px * 6.283)));
      designRelief = pattern * (0.041 + puckers * 0.092);
      accent = stripe * 0.19;
    }
  } else if (P === "houndstooth") {
    const x = frac(px),
      y = frac(py),
      aa = Math.max(edgeX, edgeY);
    const checker = 1 - Math.abs(smoothstep(0.5 - aa, 0.5 + aa, x) - smoothstep(0.5 - aa, 0.5 + aa, y));
    const twill = smoothstep(0.42 - aa, 0.49 + aa, frac(2 * (x - y)));
    accent = mix(twill, 1 - smoothstep(0.5 - aa, 0.5 + aa, x), checker) * 0.93;
  } else if (P === "argyle") {
    const x = Math.abs(frac(px) - 0.5),
      y = Math.abs(frac(py) - 0.5),
      aa = Math.max(edgeX, edgeY);
    pattern = 1 - smoothstep(0.47 - aa, 0.5 + aa, x + y);
    const stitch = Math.abs(Math.abs(x - y) - 0.23);
    accent = (1 - smoothstep(0.014, 0.032 + aa, stitch)) * 0.86;
    designRelief = 0.026 * pattern;
  } else if (P === "basketweave") {
    const vertical = mod(Math.floor(px) + Math.floor(py), 2) === 0;
    const ribbon = vertical ? px : py,
      ribs = 1 - smoothstep(0.26, 0.48, Math.abs(frac(ribbon * 3) - 0.5));
    const across = vertical ? py : px;
    const end = smoothstep(0.03, 0.15, Math.min(frac(across), 1 - frac(across)));
    pattern = 0.7 * ribs;
    accent = (1 - end) * 0.54;
    designRelief = (ribs * 0.11 + 0.047) * end;
  } else if (P === "stripedVoile" || P === "dotVoile") {
    if (P === "stripedVoile") {
      const near = Math.abs(frac(px) - 0.5);
      thread = Math.max(
        1 - smoothstep(0.033, 0.053 + edgeX, near),
        0.65 * (1 - smoothstep(0.015, 0.03 + edgeX, Math.abs(near - 0.128))),
      );
    } else {
      const stagger = mod(Math.floor(py), 2) * 0.5;
      thread = 1 - smoothstep(0.081, 0.134 + 0.35 * edgeY, Math.hypot(frac(px + stagger) - 0.5, frac(py) - 0.5));
    }
    thread *= strength;
    pattern = thread * 0.35;
    accent = thread * 0.48;
    designRelief = thread * 0.07;
  } else if (P === "damask") {
    const cx = frac(px) - 0.5,
      cy = frac(py) - 0.5,
      ax = Math.abs(cx),
      ay = Math.abs(cy),
      aa = Math.max(edgeX, edgeY);
    const leaf = (along, cross, length, width) => {
      const taper = Math.max(0, 1 - Math.abs(along) / length);
      return (
        (1 - smoothstep(length - aa, length + aa, Math.abs(along))) *
        (1 - smoothstep(width * taper - aa, width * taper + aa, Math.abs(cross)))
      );
    };
    const outer = leaf(
      (ax - 0.15) * 0.73 + (ay - 0.2) * 0.68,
      (ax - 0.15) * 0.68 - (ay - 0.2) * 0.73,
      0.147,
      0.052,
    );
    const inner = leaf(
      (ax - 0.08) * 0.57 + (ay - 0.13) * 0.82,
      (ax - 0.08) * 0.82 - (ay - 0.13) * 0.57,
      0.106,
      0.041,
    );
    const crown = leaf(ay - 0.281, cx, 0.152, 0.065);
    const curl = 1 - smoothstep(0.012, 0.021 + aa, Math.abs(Math.hypot(ax - 0.255, ay - 0.053) - 0.07));
    const stem = (1 - smoothstep(0.01, 0.018 + aa, ax)) * (1 - smoothstep(0.28, 0.34, ay));
    pattern = Math.max(outer, inner, crown, curl * 0.51, stem * 0.7);
    accent = (1 - smoothstep(0.028, 0.058, Math.hypot(cx, cy))) * 0.83;
    designRelief = pattern * 0.045;
  } else if (lace) {
    thread = fabricLace(px, py, laceWeight, Math.min(0.07, Math.max(edgeX, edgeY)));
    pattern = thread * 0.36;
    accent = thread * 0.46;
    designRelief = thread * 0.09;
  }
  let yarn = 0,
    clothAlpha = 1;
  if (sheer) {
    const density = Math.round(152 + p1 * 188),
      crossDensity = Math.round(density * 0.83);
    const fiberWidth = 0.17 + p2 * 0.28,
      slub = (q - 0.5) * p3 * 0.075;
    const upright = fabricYarnCoverage(x * density, fiberWidth + slub, density / W);
    const cross = fabricYarnCoverage(y * crossDensity, fiberWidth * 0.86, crossDensity / W);
    yarn = upright + cross * (1 - upright);
    const singleLayer = (0.075 + 0.87 * opacity) * (0.19 + 0.81 * yarn);
    const folds = 1 + foldDepth * fold * 0.85;
    clothAlpha = 1 - Math.pow(1 - singleLayer, folds);
    if (lace || P === "stripedVoile" || P === "dotVoile") clothAlpha += thread * 0.76 * (1 - clothAlpha);
    clothAlpha = mix(clothAlpha, 0.99, hem * 0.95);
  } else if (lace) clothAlpha = thread;
  const alpha = g.surfaceCutout ? coverage * clothAlpha : 1;
  const backing = g.surfaceCutout ? 0 : Math.max(1 - coverage, lace && !sheer ? (1 - thread) * (1 - hem) : 0);
  const sideLight = curtain ? foldDepth * ((fold - 0.44) * 66 + (fold - 0.5) * Math.cos(u * 4 * Math.PI) * 8) : 0;
  return {
    t: clamp(0.2 + pattern * strength + fb * 0.12, 0, 1),
    mask: clamp(Math.max(backing, accent * strength, tie * 0.9), 0, 1),
    shade:
      (sheer ? (yarn - 0.4) * p4 * 13 : (weave - 0.5) * p4 * 37) +
      (q - 0.5) * p3 * 18 +
      tex * 16 +
      sideLight -
      hem * 9 +
      tie * 12,
    h: clamp(
      0.5 +
        foldDepth * (fold - 0.5) * 0.82 +
        (lace || sheer ? 0 : (weave - 0.5) * 0.057 + designRelief) +
        hem * 0.051 +
        tie * 0.06,
      0,
      1,
    ),
    microHeight: sheer ? (yarn - 0.4) * 0.018 + designRelief : lace ? designRelief + (weave - 0.5) * 0.035 : 0,
    alpha: clamp(alpha, 0, 1),
    rough: mix(0.91, 0.7, pattern * 0.55 + fold * 0.3),
    thickness:
      coverage *
      (sheer
        ? 0.08 + yarn * 0.14 + hem * 0.23 + (lace ? thread * 0.12 : 0)
        : lace
          ? thread * 0.29
          : curtain
            ? 0.4
            : 0.29),
  };
}

function carpetRosette(x, y, radius, lobes, aa) {
  const angle = Math.atan2(y, x),
    edge = radius * (0.76 + 0.24 * Math.cos(angle * lobes));
  return 1 - smoothstep(edge - aa, edge + aa, Math.hypot(x, y));
}
function carpetStroke(distance, width, aa) {
  return 1 - smoothstep(width - aa, width + aa, Math.abs(distance));
}
function carpetLeaf(x, y, length, width, curve, aa) {
  const t = clamp(x / length, -1, 1),
    taper = Math.pow(Math.max(0, 1 - Math.abs(t)), 0.68);
  const cross = y - curve * (1 - t * t);
  return (
    (1 - smoothstep(length - aa, length + aa, Math.abs(x))) *
    (1 - smoothstep(width * taper - aa, width * taper + aa, Math.abs(cross)))
  );
}
function carpetFloralCell(x, y, aa) {
  const r = Math.hypot(x, y);
  const flower = carpetRosette(x, y, 0.227, 8, aa);
  const innerFlower = carpetRosette(x, y, 0.148, 8, aa);
  const center = 1 - smoothstep(0.046 - aa, 0.046 + aa, r);
  const leaf = carpetLeaf(
    Math.abs(x) * 0.72 + Math.abs(y) * 0.69 - 0.395,
    Math.abs(y) * 0.72 - Math.abs(x) * 0.69,
    0.22,
    0.073,
    0.046,
    aa,
  );
  const tendril =
    carpetStroke(Math.abs(y) - (0.31 + 0.092 * Math.sin(x * 6.283)), 0.014, aa) *
    smoothstep(0.09, 0.24, Math.abs(x));
  const bud = carpetRosette(Math.abs(x) - 0.325, Math.abs(y) - 0.186, 0.094, 5, aa);
  return { flower, innerFlower, center, leaf, tendril, bud };
}
function carpetFieldMotif(shape, x, y, aa) {
  const ax = Math.abs(x),
    ay = Math.abs(y),
    r = Math.hypot(x, y);
  const filled = (distance, edge) => 1 - smoothstep(edge - aa, edge + aa, distance);
  const stitch = (dist, width) => carpetStroke(dist, width, aa);
  if (shape === "star" || shape === "lozenge") {
    const edge =
      shape === "star"
        ? Math.min(Math.max(ax, ay), Math.max(Math.abs(x + y), Math.abs(x - y)) * Math.SQRT1_2)
        : ax + Math.round(ay * 15) / 15;
    const extent = shape === "star" ? 0.228 : 0.329;
    const flower = filled(edge, extent);
    return {
      flower,
      innerFlower: stitch(edge - extent * 0.72, 0.019) * flower,
      center: filled(ax + ay, extent * 0.31),
    };
  }
  if (shape === "lotus") {
    const axis = carpetLeaf(-y - 0.132, x, 0.21, 0.088, 0, aa);
    const side = carpetLeaf(
      (ax - 0.092) * 0.68 - (y + 0.08) * 0.73,
      (ax - 0.092) * 0.73 + (y + 0.08) * 0.68,
      0.219,
      0.084,
      -0.031,
      aa,
    );
    const outer = carpetLeaf(
      (ax - 0.171) * 0.9 - (y - 0.052) * 0.44,
      (ax - 0.171) * 0.44 + (y - 0.052) * 0.9,
      0.186,
      0.067,
      0.039,
      aa,
    );
    const bowl = filled(Math.hypot(x, (y - 0.102) * 1.53), 0.145) * filled(y, 0.171);
    const stem = stitch(x, 0.023) * smoothstep(0.12, 0.143, y) * filled(y, 0.326);
    const flower = Math.max(axis, side, outer, bowl, stem);
    return {
      flower,
      innerFlower: Math.max(axis * 0.67, bowl * 0.79),
      center: filled(Math.hypot(x, (y - 0.1) * 1.55), 0.068),
    };
  }
  if (shape === "carnation") {
    const hy = y + 0.047,
      angle = Math.atan2(x, -hy),
      radius = Math.hypot(x, hy);
    const frill = 0.281 + 0.037 * Math.cos(angle * 23) + 0.019 * Math.cos(angle * 11);
    const fan = filled(radius, frill) * filled(Math.abs(angle), 1.23);
    const calyx = carpetLeaf(hy - 0.018, x, 0.1, 0.115, 0, aa);
    const stem = stitch(x, 0.024) * smoothstep(0.052, 0.079, y) * filled(y, 0.346);
    const leaves = carpetLeaf(
      (ax - 0.106) * 0.75 - (y - 0.213) * 0.66,
      (ax - 0.106) * 0.66 + (y - 0.213) * 0.75,
      0.124,
      0.041,
      0.028,
      aa,
    );
    return {
      flower: Math.max(fan, calyx, stem, leaves),
      innerFlower: stitch(radius - (frill - 0.064), 0.023) * fan,
      center: calyx * 0.92,
    };
  }
  if (shape === "cypress") {
    const tier = frac((y + 0.39) * 8);
    const width = 0.185 * smoothstep(-0.34, 0.205, y) * (0.78 + 0.22 * Math.sin(Math.PI * tier));
    const tree = filled(ax, width) * smoothstep(-0.371, -0.328, y) * filled(y, 0.235);
    const trunk = stitch(x, 0.025) * smoothstep(0.187, 0.216, y) * filled(y, 0.349);
    const needles = stitch(frac((y - ax * 0.54) * 8) - 0.28, 0.095) * tree;
    return { flower: Math.max(tree, trunk), innerFlower: needles, center: stitch(x, 0.015) * tree };
  }
  return {
    flower: carpetRosette(x, y, 0.302, 7, aa),
    innerFlower: carpetRosette(x, y, 0.207, 7, aa),
    center: filled(r, 0.069),
  };
}
function carpetDeformationBudget(detail) {
  return (detail?.[16] ?? 0) * 0.00055 + (detail?.[18] ?? 0) * 0.00042;
}
function carpetDeformation(x, y, detail) {
  const wave = (detail[16] ?? 0) * 0.00055,
    crease = (detail[18] ?? 0) * 0.00042;
  if (!wave && !crease) return 0;
  const cycles = mix(3.4, 0.65, (detail[17] ?? 54) / 100);
  const phase = (y * 0.48 + x * 0.155 + Math.sin(x * 2.3) * 0.065) * cycles * 2 * Math.PI;
  const ripple = (Math.sin(phase) * 0.76 + Math.sin(phase * 2 + 0.34) * 0.24) * (0.77 + 0.23 * Math.cos(x * 1.8));
  const angle = ((detail[19] ?? 50) * Math.PI) / 100,
    sin = Math.sin(angle),
    cos = Math.cos(angle);
  const along = x * cos + y * sin,
    across = -x * sin + y * cos;
  const position = ((detail[20] ?? 50) - 50) * 0.013;
  const dist = across - position + 0.093 * Math.sin(along * 2.17);
  const peak = Math.exp(-((dist / 0.086) ** 2)),
    dip = Math.exp(-(((dist + 0.116) / 0.126) ** 2));
  return wave * ripple + crease * (peak - dip * 0.28) * mix(0.6, 1, 1 - smoothstep(0.55, 1.21, Math.abs(along)));
}
function persianCarpetPixel(g, u, v, tex, fb, q, p1, p2, p3, p4, W, palette) {
  const P = g.surfacePattern,
    d = g.detail || [],
    aa = 0.65 / W;
  const x = (u - 0.5) / 0.302,
    y = (v - 0.5) / 0.429,
    ax = Math.abs(x),
    ay = Math.abs(y),
    edge = Math.max(ax, ay);
  const softness = aa * 2.7,
    stroke = (dist, width) => carpetStroke(dist, width, softness);
  const fill = (dist, width) => 1 - smoothstep(width - softness, width + softness, dist);
  const phase = (s, count) => frac(s * count) - 0.5;
  const band = 0.145 + (d[11] ?? 51) * 0.00165,
    inner = 1 - band,
    across = (edge - inner) / band;
  const cornerBlend = smoothstep(0.16, 0.84, (Math.min(ax, ay) - inner) / band);
  const along = ax > ay ? y : x,
    borderX = phase(along, ax > ay ? 6.5 : 4.5);
  const aaMotif = Math.max(0.008, aa * 8);
  const borderStyle = g.rugBorderMotif || "floral",
    geometric = borderStyle === "geometric",
    bands = borderStyle === "bands";
  const wave = geometric ? 1 - 4 * Math.abs(borderX) : Math.sin(borderX * 2 * Math.PI),
    borderY = (across - 0.5) * 1.23;
  const diamond = Math.abs(borderX) + Math.abs(borderY) * 0.83;
  const vine = carpetStroke(bands ? borderY - 0.23 : borderY - 0.24 * wave, bands ? 0.038 : 0.022, aaMotif);
  const borderFlower = bands
    ? 0
    : geometric
      ? fill(diamond, 0.26)
      : carpetRosette(borderX, borderY, 0.25, 7, aaMotif);
  const borderInner = bands
    ? stroke(borderY + 0.23, 0.033)
    : geometric
      ? fill(diamond, 0.141)
      : carpetRosette(borderX, borderY, 0.16, 7, aaMotif);
  const sideLeaf = bands
    ? stroke(borderY, 0.085)
    : geometric
      ? fill(Math.abs(Math.abs(borderX) - 0.38) + Math.abs(borderY) * 0.7, 0.123)
      : carpetLeaf(Math.abs(borderX) - 0.317, borderY - 0.148 * wave, 0.2, 0.105, -0.046, aaMotif);
  const sideBud = bands
    ? 0
    : geometric
      ? stroke(diamond - 0.307, 0.024)
      : carpetRosette(Math.abs(borderX) - 0.36, borderY + 0.22 * wave, 0.091, 5, aaMotif);
  const cornerX = (ax - inner) / band - 0.5,
    cornerY = (ay - inner) / band - 0.5;
  const cornerFlower = bands
    ? 0
    : geometric
      ? fill(Math.abs(cornerX) + Math.abs(cornerY), 0.44)
      : carpetRosette(cornerX, cornerY, 0.4, 8, aaMotif);
  const guard = Math.max(stroke(edge - inner, 0.012), stroke(edge - 1 + band * 0.115, 0.013));
  const guardLine = Math.max(stroke(edge - inner - band * 0.08, 0.008), stroke(edge - 1 + band * 0.054, 0.006));
  const guardWeave =
    (stroke(edge - inner - band * 0.143, 0.013) + stroke(edge - 1 + band * 0.177, 0.013)) *
    (0.42 + 0.58 * fill(Math.abs(phase(along, 63)), 0.27));
  const border = smoothstep(inner - softness, inner + softness, edge);
  const strength = (d[4] ?? 65) / 100,
    center = (d[12] ?? 58) / 100,
    pile = (d[14] ?? 54) / 100,
    detail = (d[15] ?? 64) / 100;
  const cols = Math.max(1, g.cols),
    rows = Math.max(1, g.rows);
  const motifAA = Math.min(0.052, aa * Math.max(cols, rows) * 1.15);
  const shiftX = ((g.fabricOffsetX ?? 50) - 50) * 0.01,
    shiftY = ((g.fabricOffsetY ?? 50) - 50) * 0.01;
  const gx = (x + 1) * 0.5 * cols + shiftX,
    gy = (y + 1) * 0.5 * rows + shiftY;
  const stagger = g.rugFieldLayout !== "aligned";
  const bx =
    frac(fabricMotifCoordinate(gx + (stagger ? mod(Math.floor(gy), 2) * 0.5 : 0), g.fabricMotifWidth)) - 0.5;
  const by = frac(fabricMotifCoordinate(gy, g.fabricMotifHeight)) - 0.5;
  const motif = g.rugFieldMotif || "layout",
    customMotif = motif !== "layout";
  const bz = carpetFloralCell(bx, by, motifAA);
  if (customMotif) Object.assign(bz, carpetFieldMotif(motif, bx, by, motifAA));
  let ground = 0,
    stem = 0,
    petal = 0,
    lining = 0,
    rim = 0;
  if (P === "persianGarden") {
    const canalX = Math.abs(ax - 0.303),
      canalY = Math.abs(ay - 0.303);
    const channel = Math.min(ax / 0.143, canalY / 0.061);
    const water = 1 - smoothstep(0.94, 1.06, channel),
      bank = stroke(channel - 1.15, 0.085);
    const poolR = Math.hypot(x * 1.06, (ay - 0.303) * 1.29),
      pool = fill(poolR, 0.171);
    const bedX =
      frac(
        fabricMotifCoordinate(
          ((ax - 0.12) / inner) * Math.max(2, Math.round(cols * 0.47)) + shiftX,
          g.fabricMotifWidth,
        ),
      ) - 0.5;
    const bedY =
      frac(
        fabricMotifCoordinate((ay / inner) * Math.max(2, Math.round(rows * 0.39)) + shiftY, g.fabricMotifHeight),
      ) - 0.5;
    const tree = carpetLeaf(bedY - 0.054, bedX, 0.3, 0.142, 0.032, motifAA);
    const branches = carpetStroke(Math.abs(bedX) - 0.16 * (bedY + 0.37), 0.021, motifAA) * tree;
    const blossom = carpetRosette(Math.abs(bedX) - 0.298, bedY + 0.16, 0.18, 6, motifAA);
    const bed = carpetStroke(Math.max(Math.abs(bedX), Math.abs(bedY)) - 0.411, 0.022, motifAA);
    ground = Math.max(water, pool, bed * 0.37);
    stem = Math.max(tree * (1 - water) * 0.93, branches * 0.58, bed * 0.67, bank * 0.66);
    const ripple = stroke(Math.abs(phase(y + 0.08 * Math.sin(x * 8), 18)) - 0.22, 0.075);
    lining = water * ripple * 0.53 + pool * carpetRosette(x, ay - 0.303, 0.112, 8, softness) * 0.84;
    const dry = 1 - Math.max(water, pool);
    if (customMotif) {
      const planting = carpetFieldMotif(motif, bedX, bedY, motifAA);
      stem = Math.max(tree * dry * 0.24, bed * 0.67, bank * 0.66);
      petal = planting.flower * dry * 0.94;
      lining = Math.max(lining, planting.innerFlower * dry * 0.91, planting.center * dry);
    } else petal = blossom * dry * 0.94;
    rim = Math.max(stroke(poolR - 0.167, 0.012), canalX < 0.038 ? bank * 0.34 : 0);
  } else if (P === "persianBoteh") {
    const mirror = mod(Math.floor(gy), 2) === 0 ? 1 : -1;
    const rise = smoothstep(0.01, 0.385, -by),
      curl = bx * mirror - 0.29 * rise * rise;
    const width = (0.271 - 0.211 * rise) * Math.sqrt(Math.max(0, 1 - ((by + 0.012) / 0.413) ** 2));
    const profile = Math.max(Math.abs(curl) - width, Math.abs(by + 0.012) - 0.413);
    ground = fill(profile, 0) * 0.91;
    stem = Math.max(bz.tendril * 0.55, bz.leaf * 0.62) * (1 - ground);
    petal = Math.max(carpetRosette(curl, by - 0.036, 0.142, 7, motifAA) * ground, bz.bud * (1 - ground) * 0.54);
    lining =
      Math.max(
        carpetRosette(curl, by - 0.036, 0.085, 5, motifAA),
        carpetStroke(curl + 0.051 + by * 0.07, 0.014, motifAA) * (1 - smoothstep(-0.14, 0.08, by)),
      ) * ground;
    rim = Math.max(carpetStroke(profile, 0.017, motifAA), carpetStroke(profile + 0.044, 0.01, motifAA));
    if (customMotif) {
      const inset = carpetFieldMotif(motif, curl * 1.88, (by - 0.043) * 1.49, motifAA * 1.5);
      petal = Math.max(inset.flower * ground, bz.bud * (1 - ground) * 0.54);
      lining = Math.max(inset.innerFlower, inset.center) * ground;
    }
  } else if (P === "persianHerati") {
    const diamond = Math.abs(bx) + Math.abs(by);
    const near = (Math.abs(bx) + Math.abs(by) - 0.547) * 0.707;
    const tangent = (Math.abs(bx) - Math.abs(by)) * 0.707;
    const leaves = carpetLeaf(tangent, near, 0.237, 0.067, 0.058, motifAA);
    const leafVein = carpetStroke(near - 0.058, 0.014, motifAA) * leaves;
    const cornerBud = carpetRosette(Math.abs(bx) - 0.326, Math.abs(by) - 0.047, 0.105, 5, motifAA);
    ground = fill(diamond, 0.3) * 0.67;
    stem = Math.max(leaves, bz.tendril * 0.5);
    petal = Math.max(bz.flower, cornerBud * 0.83);
    lining = Math.max(bz.innerFlower, leafVein * 0.71);
    rim = Math.max(carpetStroke(diamond - 0.339, 0.018, motifAA), bz.center);
  } else {
    const pz = y * 1.14,
      theta = Math.atan2(pz, x),
      size = 0.294 + center * 0.319,
      shape = g.rugMedallionShape || "lobed";
    const r = shape === "diamond" ? (ax + Math.abs(pz)) * 0.88 : Math.hypot(x, pz);
    const lobed =
      shape === "lobed" ? size * (0.864 + 0.11 * Math.cos(theta * 8) + 0.026 * Math.cos(theta * 16)) : size * 0.92;
    const medallion = fill(r, lobed),
      innerMedallion = fill(r, lobed * 0.79);
    const cornerR = Math.hypot(inner - ax, (inner - ay) * 1.18);
    const cornerAngle = Math.atan2((inner - ay) * 1.18, inner - ax);
    const cornerRim = 0.287 + 0.038 * Math.cos(cornerAngle * 9);
    const corners = fill(cornerR, cornerRim);
    const pendantY = ay - size * 0.88 - 0.124;
    const pendant = carpetRosette(x, pendantY * 1.33, 0.165, 6, softness);
    const chain = stroke(ax, 0.017) * fill(Math.abs(pendantY), 0.176);
    const ornament = carpetRosette(x, y * 1.14, size * 0.43, 10, softness);
    const core = carpetRosette(x, y * 1.14, size * 0.23, 8, softness);
    const medVine = stroke(r - lobed * (0.51 + 0.075 * Math.sin(theta * 8)), 0.011) * innerMedallion;
    const circlet = carpetRosette(phase(theta / 6.283, 9), r / lobed - 0.62, 0.135, 5, 0.022) * innerMedallion;
    ground = Math.max(medallion * 0.89, corners * 0.85, pendant * 0.94);
    stem = Math.max(Math.max(bz.leaf, bz.tendril) * (1 - medallion * 0.48), medVine, chain);
    petal = Math.max(bz.flower * (1 - medallion), circlet, ornament * 0.91, pendant * 0.74);
    lining = Math.max(
      bz.innerFlower * (1 - medallion),
      core,
      stroke(cornerR - cornerRim * 0.72, 0.009),
      medVine * 0.84,
    );
    rim = Math.max(
      stroke(r - lobed, 0.017),
      stroke(r - lobed * 0.91, 0.009),
      stroke(r - lobed * 0.79, 0.009),
      stroke(cornerR - cornerRim, 0.015),
      bz.center * (1 - medallion),
    );
  }
  const bodyEdge = Math.min(0.302 - Math.abs(u - 0.5), 0.429 - Math.abs(v - 0.5));
  const body = smoothstep(-aa, aa, bodyEdge);
  const knotRows = Math.round(91 + p1 * 169),
    ends = Math.abs(v - 0.5) - 0.429;
  const fringeLength = (v < 0.5 ? (d[13] ?? 40) : (d[21] ?? d[13] ?? 40)) * 0.00077;
  const fringeCount = Math.round(57 + p1 * 61),
    fringePitch = (x * 0.5 + 0.5) * fringeCount;
  const strand = Math.floor(fringePitch),
    side = v < 0.5 ? 17 : 53;
  const strandNoise = hash2(strand, side, g.seed),
    curl = hash2(strand, side + 1, g.seed) - 0.5;
  const strandLength = fringeLength * (0.7 + 0.29 * strandNoise);
  const fall = fringeLength ? clamp(ends / Math.max(0.001, strandLength), 0, 1) : 0;
  const local = frac(fringePitch) - 0.5 - curl * fall * fall * 0.52;
  const fan = smoothstep(0.48, 0.98, fall),
    strandWidth = (0.39 + p2 * 0.18) * (1 - fan * 0.42);
  const fringeAA = Math.max(0.026, (0.53 * fringeCount) / (W * 0.604));
  const core = 1 - smoothstep(strandWidth - fringeAA, strandWidth + fringeAA, Math.abs(local));
  const split = 1 - smoothstep(0.083 - fringeAA * 0.48, 0.12 + fringeAA * 0.48, Math.abs(Math.abs(local) - 0.19));
  const tassel = mix(core, split, fan * 0.68) * (1 - smoothstep(strandLength - aa, strandLength + aa, ends));
  const fringe =
    fringeLength > 0 ? tassel * smoothstep(-aa, aa, 0.302 - Math.abs(u - 0.5)) * smoothstep(-aa, aa, ends) : 0;
  const fineKnot = hash2(Math.floor(u * knotRows), Math.floor(v * knotRows * 1.31), g.seed + 361);
  const nap = 0.5 + 0.5 * Math.cos(u * 3.7 + v * 21 + fb * 3.9);
  const yarnY = frac(v * knotRows * 1.31);
  const yarnX = frac(u * knotRows + Math.floor(v * knotRows * 1.31) * 0.5);
  const crown = Math.sqrt(Math.max(0, 1 - ((yarnX - 0.5) * 1.88) ** 2)) * Math.sin(Math.PI * yarnY);
  const fiber = Math.sin(yarnX * 6.283 * 2 + yarnY * 3.8 + fineKnot * 0.88) * 0.021;
  const wear = g.wear / 100;
  const worn = smoothstep(0.37, 0.72, Math.abs(y) * 0.54 + Math.abs(x) * 0.18 + (fb + 0.12) * 0.3) * wear;
  const variation = (q - 0.5) * p3 * 31 + (fineKnot - 0.5) * (7 + 8 * p4) + tex * 11 + fb * 24 + (nap - 0.5) * 13;
  let rgb;
  if (palette) {
    const [base, alternate, trim, accent] = palette;
    rgb = base.slice();
    const dye = (color, mask) => {
      const a = clamp(mask, 0, 1);
      for (let c = 0; c < 3; c++) rgb[c] = mix(rgb[c], color[c], a);
    };
    const fieldMask = 1 - border;
    dye(alternate, ground * 0.92 * fieldMask);
    dye(accent, stem * strength * (0.6 + detail * 0.34) * fieldMask);
    dye(alternate, petal * strength * 0.91 * fieldMask);
    dye(trim, lining * strength * (0.61 + detail * 0.35) * fieldMask);
    dye(trim, rim * 0.79 * fieldMask);
    const borderMask = border * 0.97;
    dye(alternate, borderMask);
    dye(accent, Math.max(sideLeaf * 0.83, vine * 0.9, cornerFlower * 0.66 * cornerBlend) * borderMask);
    dye(base, Math.max(borderFlower, sideBud * 0.77) * borderMask * (1 - cornerBlend * 0.7));
    dye(
      trim,
      Math.max(borderInner * 0.82, guard * 0.9, guardWeave * 0.73, cornerFlower * 0.83 * cornerBlend) * borderMask,
    );
    dye(accent, guardLine * 0.95);
    const strandColor = trim.map(
      (c) => c * (0.81 + 0.16 * strandNoise + 0.1 * core) - Math.max(0, fall - 0.7) * 17,
    );
    dye(strandColor, fringe * (1 - body));
    if (!g.surfaceCutout) dye(alternate, (1 - body) * (1 - fringe));
    for (let c = 0; c < 3; c++)
      rgb[c] = clamp(mix(rgb[c], mix(rgb[c], trim[c], 0.44), worn) + variation - guardLine * 4, 0, 255);
  }
  const selvedge = 1 - smoothstep(0.002, 0.012, Math.abs(bodyEdge - 0.006));
  const borderHeight = (1 - border) * 0.047 + guard * 0.034 + selvedge * 0.071;
  const padding =
    body * smoothstep(-0.002, 0.025, bodyEdge) * (0.153 + borderHeight + pile * 0.205 - worn * 0.077);
  const fringeRise = fringe * (0.046 + 0.067 * (1 - fall) + 0.029 * Math.sin(fall * 4.4 + strandNoise * 4));
  const bend = carpetDeformation(x, y, d) / 0.024;
  const microHeight =
    body * ((crown * 0.32 + fiber) * (1 - worn * 0.46) + fineKnot * 0.12 + (nap - 0.5) * 0.096) * pile +
    fringe * core * 0.034;
  return {
    rgb,
    t: 0,
    mask: 0,
    shade: 0,
    h: 0.5 + padding + fringeRise + lining * pile * 0.023 * (1 - border) + bend * Math.max(body, fringe),
    rough: clamp(mix(0.8 + (fineKnot - 0.5) * 0.14 + (1 - nap) * 0.13, 0.95, fringe * (1 - body)), 0, 1),
    alpha: g.surfaceCutout ? Math.max(body, fringe) : 1,
    microHeight,
    thickness: Math.max(body * (0.48 + pile * 0.24), fringe * 0.19),
  };
}
