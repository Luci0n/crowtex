"use strict";

/* Road markings are separate vector paint masks over a continuous asphalt surface.
   Longitudinal markings occupy a chosen lane, rather than repeating across the tile. */
const roadLayouts = {
  dashed: {
    label: "Single dashed line",
    group: "Lane lines",
    controls: ["width", "count", "dash"],
    hint: "A single repeatable broken line down the center.",
  },
  solid: { label: "Single solid line", group: "Lane lines", controls: ["width"], hint: "Continuous center line." },
  doubleSolid: { label: "Double solid line", group: "Lane lines", controls: ["width", "spacing"], yellow: true },
  doubleDash: {
    label: "Double dashed line",
    group: "Lane lines",
    controls: ["width", "spacing", "count", "dash"],
  },
  solidDash: {
    label: "Solid + dashed line",
    group: "Lane lines",
    controls: ["width", "spacing", "count", "dash"],
    yellow: true,
  },
  edge: {
    label: "Single road edge",
    group: "Lane lines",
    controls: ["width"],
    hint: "Shift the line sideways in Placement.",
  },
  twoLane: {
    label: "Two-lane road",
    group: "Road layouts",
    controls: ["width", "count", "dash", "spacing"],
    yellow: true,
    hint: "Yellow center dashes with white shoulder lines.",
  },
  multiLane: {
    label: "Multi-lane road",
    group: "Road layouts",
    controls: ["width", "lanes", "count", "dash", "spacing"],
    hint: "Lane dividers and edge lines; adjust lane count.",
  },
  junction: {
    label: "Four-way intersection",
    group: "Road layouts",
    controls: ["width", "size", "spacing"],
    hint: "Interrupted approach lines and stop bars.",
  },
  tJunction: {
    label: "T-junction",
    group: "Road layouts",
    controls: ["width", "size", "spacing"],
    repeat: true,
    hint: "Closed edges for a standalone tile, or open approaches for modular junctions.",
  },
  crosswalk: {
    label: "Zebra crossing",
    group: "Crossings and priority",
    controls: ["stripe", "count", "size"],
    repeat: true,
    full: true,
    hint: "Continuous row repeats horizontally; Full tile extends every stripe across the tile.",
  },
  crossStop: {
    label: "Crossing + stop line",
    group: "Crossings and priority",
    controls: ["stripe", "count", "size", "spacing", "width"],
    repeat: true,
    hint: "The crossing and stop bar span the tile horizontally when seamless span is enabled.",
  },
  stopLine: {
    label: "Stop line",
    group: "Crossings and priority",
    controls: ["width", "size"],
    repeat: true,
    hint: "Continuous row spans the tile horizontally.",
  },
  yield: {
    label: "Yield triangles",
    group: "Crossings and priority",
    controls: ["width", "count", "size"],
    repeat: true,
  },
  ladder: {
    label: "Ladder crosswalk",
    group: "Crossings and priority",
    controls: ["stripe", "count", "size", "width"],
    repeat: true,
    full: true,
  },
  chevron: {
    label: "Chevron island",
    group: "Islands and parking",
    controls: ["width", "count", "size"],
    repeat: true,
    full: true,
  },
  hatch: {
    label: "Diagonal hatched island",
    group: "Islands and parking",
    controls: ["width", "count", "size"],
    repeat: true,
    full: true,
  },
  parking: {
    label: "Perpendicular parking bays",
    group: "Islands and parking",
    controls: ["width", "count", "size"],
    repeat: true,
  },
  angleParking: {
    label: "Angled parking bays",
    group: "Islands and parking",
    controls: ["width", "count", "size"],
    repeat: true,
  },
  bike: { label: "Bicycle lane symbol", group: "Arrows and symbols", controls: ["width", "size"] },
  straight: { label: "Straight arrow", group: "Arrows and symbols", controls: ["width", "size"] },
  left: { label: "Left turn arrow", group: "Arrows and symbols", controls: ["width", "size"] },
  right: { label: "Right turn arrow", group: "Arrows and symbols", controls: ["width", "size"] },
  straightLeft: { label: "Straight + left arrow", group: "Arrows and symbols", controls: ["width", "size"] },
  straightRight: { label: "Straight + right arrow", group: "Arrows and symbols", controls: ["width", "size"] },
  uturn: { label: "U-turn arrow", group: "Arrows and symbols", controls: ["width", "size"] },
  stopText: { label: "STOP", group: "Words and numbers", controls: ["size"] },
  slowText: { label: "SLOW", group: "Words and numbers", controls: ["size"] },
  busText: { label: "BUS", group: "Words and numbers", controls: ["size"] },
  speedText: { label: "Speed limit number", group: "Words and numbers", controls: ["size", "speed"] },
};
const roadControlDefs = {
  width: { key: "roadWidth", label: "Line width", min: 0.6, max: 10, step: 0.2, suffix: "%", decimal: 1 },
  count: { key: "roadCount", label: "Repeat count", min: 1, max: 12, step: 1 },
  dash: { key: "roadDash", label: "Dash length", min: 15, max: 90, step: 1, suffix: "%" },
  spacing: { key: "roadSpacing", label: "Line spacing", min: 3, max: 25, step: 1, suffix: "%" },
  lanes: { key: "roadLanes", label: "Lanes", min: 2, max: 6, step: 1 },
  size: { key: "roadSize", label: "Marking size", min: 10, max: 100, step: 1, suffix: "%" },
  stripe: { key: "roadStripeWidth", label: "Stripe coverage", min: 10, max: 90, step: 1, suffix: "%" },
  repeat: { key: "roadRepeat", label: "Seamless span", toggle: true },
  wear: { key: "wear", label: "Weathering", min: 0, max: 100, step: 1, suffix: "%" },
  grain: { key: "grain", label: "Surface grain", min: 0, max: 100, step: 1, suffix: "%" },
  speed: {
    key: "roadSpeed",
    label: "Speed number",
    options: [20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120],
  },
  rotation: {
    key: "roadRotation",
    label: "Orientation",
    options: [
      [0, "Up"],
      [90, "Right"],
      [180, "Down"],
      [270, "Left"],
    ],
  },
  x: { key: "roadX", label: "Horizontal offset", min: -40, max: 40, step: 1, suffix: "%" },
  y: { key: "roadY", label: "Vertical offset", min: -40, max: 40, step: 1, suffix: "%" },
  edges: { key: "roadEdges", label: "Extra edge lines", toggle: true },
};
const roadWhite = "#e4e1d5",
  roadYellow = "#ddc264";
function roadValue(g, k) {
  return g[k] ?? materials.road[k] ?? (k === "roadSpeed" ? 30 : 0);
}
function roadPaintMask(g, W) {
  const cv = createSurfaceCanvas();
  cv.width = cv.height = W;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, W);
  ctx.scale(W, W);
  const mode = roadLayouts[g.roadLayout] ? g.roadLayout : "dashed",
    w = roadValue(g, "roadWidth") / 100,
    spacing = Math.max(w * 1.3, roadValue(g, "roadSpacing") / 100),
    count = Math.round(roadValue(g, "roadCount")),
    dash = roadValue(g, "roadDash") / 100,
    size = roadValue(g, "roadSize") / 100,
    lanes = Math.round(roadValue(g, "roadLanes"));
  const primary = "#ff0000",
    secondary = "#00ff00",
    repeat = !!roadValue(g, "roadRepeat"),
    full = repeat && !!g.roadFullSpan && !!roadLayouts[mode].full;
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  const rect = (x, y, a, b, col = primary) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, a, b);
  };
  const line = (x1, y1, x2, y2, th = w, col = primary) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = th;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const poly = (pts, col = primary) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  };
  const stroke = (pts, th = w, col = primary) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = th;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  const solid = (x, col = primary) => rect(x - w / 2, -2, w, 5, col);
  const broken = (x, col = primary) => {
    for (let i = -count * 2; i < count * 3; i++) {
      const step = 1 / count;
      rect(x - w / 2, (i + (1 - dash) / 2) * step, w, dash * step, col);
    }
  };
  const edgeLines = (offset = 0.08, col = secondary) => {
    solid(offset, col);
    solid(1 - offset, col);
  };
  const arrow = (direction, combined = false) => {
    ctx.save();
    ctx.translate(0.5, 0.5);
    ctx.scale(Math.min(1.24, size / 0.72), Math.min(1.24, size / 0.72));
    ctx.translate(-0.5, -0.5);
    const shaft = Math.max(0.035, w * 1.65),
      half = shaft / 2,
      tip = 0.15,
      head = Math.max(0.095, shaft * 2.0);
    const up = () => {
      rect(0.5 - half, 0.28, shaft, 0.57);
      poly([
        [0.5, tip],
        [0.5 - head, 0.38],
        [0.5 + head, 0.38],
      ]);
    };
    if (direction === "straight") {
      up();
    } else if (direction === "uturn") {
      ctx.strokeStyle = primary;
      ctx.lineWidth = shaft;
      ctx.beginPath();
      ctx.moveTo(0.37, 0.84);
      ctx.lineTo(0.37, 0.4);
      ctx.bezierCurveTo(0.37, 0.13, 0.68, 0.13, 0.68, 0.4);
      ctx.lineTo(0.68, 0.56);
      ctx.stroke();
      poly([
        [0.68, 0.69],
        [0.68 - head, 0.47],
        [0.68 + head, 0.47],
      ]);
    } else {
      if (combined) up();
      const d = direction === "left" ? -1 : 1,
        rx = 0.5 + d * 0.25,
        turnY = 0.46;
      stroke(
        [
          [0.5, 0.85],
          [0.5, 0.55],
          [0.5 + d * 0.09, turnY],
          [rx, turnY],
        ],
        shaft,
      );
      poly([
        [rx + d * 0.105, turnY],
        [rx - d * 0.09, turnY - head],
        [rx - d * 0.09, turnY + head],
      ]);
    }
    ctx.restore();
  };
  const cross = (at = 0.5, extent = size) => {
    const n = Math.max(1, count),
      span = repeat ? 1 : 0.82,
      start = (1 - span) / 2,
      step = span / n,
      sw = (step * roadValue(g, "roadStripeWidth")) / 100;
    for (let i = 0; i < n; i++) rect(start + i * step + (step - sw) / 2, at - extent / 2, sw, extent);
  };
  switch (mode) {
    case "dashed":
      broken(0.5);
      break;
    case "solid":
      solid(0.5);
      break;
    case "doubleSolid":
      solid(0.5 - spacing / 2);
      solid(0.5 + spacing / 2);
      break;
    case "doubleDash":
      broken(0.5 - spacing / 2);
      broken(0.5 + spacing / 2);
      break;
    case "solidDash":
      solid(0.5 - spacing / 2);
      broken(0.5 + spacing / 2);
      break;
    case "edge":
      solid(0.12);
      break;
    case "twoLane":
      broken(0.5);
      edgeLines(Math.min(0.22, spacing), secondary);
      break;
    case "multiLane":
      for (let i = 1; i < lanes; i++) broken(spacing + ((1 - 2 * spacing) * i) / lanes);
      edgeLines(Math.min(0.24, spacing), secondary);
      break;
    case "junction":
    case "tJunction": {
      const z = Math.max(0.16, Math.min(0.3, size * 0.34)),
        b = 0.5 - z,
        c = 0.5 + z,
        setback = Math.min(spacing * 0.4, Math.max(0, b - w * 2 - 0.03)),
        approach = Math.max(0.035, b - w * 2 - setback),
        bar = Math.max(w * 0.55 + 0.025, b - w - setback);
      const open = mode === "junction" || repeat,
        lo = open ? -1 : Math.max(0.06, w * 0.7),
        hi = 1 - lo;
      if (open || lo < approach) line(0.5, lo, 0.5, approach, w, secondary);
      if (mode === "junction") line(0.5, 1 - approach, 0.5, hi, w, secondary);
      if (open || lo < approach) {
        line(lo, 0.5, approach, 0.5, w, secondary);
        line(1 - approach, 0.5, hi, 0.5, w, secondary);
      }
      line(b, bar, 0.5, bar);
      if (mode === "junction") line(0.5, 1 - bar, c, 1 - bar);
      line(bar, 0.5, bar, c);
      line(1 - bar, b, 1 - bar, 0.5);
      break;
    }
    case "crosswalk":
      cross(0.5, full ? 1 : repeat ? size : size * 0.9);
      break;
    case "crossStop": {
      const length = size * 0.6,
        top = 0.1,
        end = top + length,
        bar = Math.min(0.96 - w * 1.25, end + spacing);
      cross(top + length / 2, length);
      rect(repeat ? 0 : 0.05, bar, repeat ? 1 : 0.9, w * 1.25);
      break;
    }
    case "stopLine": {
      const span = repeat ? 1 : size * 0.92;
      rect((1 - span) / 2, 0.5 - w / 2, span, w * 1.5);
      break;
    }
    case "yield": {
      const n = Math.max(1, count),
        span = repeat ? 1 : size,
        step = span / n;
      for (let i = 0; i < n; i++) {
        const x = (1 - span) / 2 + (i + 0.5) * step,
          hw = Math.min(step * 0.46, Math.max(w * 1.7, step * 0.3)),
          hh = Math.min(0.46, (hw * 1.35 * size) / 0.72);
        poly([
          [x - hw, 0.5 + hh],
          [x + hw, 0.5 + hh],
          [x, 0.5 - hh],
        ]);
      }
      break;
    }
    case "ladder": {
      if (full) {
        cross(0.5, 1);
        line(-1, 0, 2, 0, w);
        line(-1, 1, 2, 1, w);
      } else {
        const extent = repeat ? size : size * 0.84,
          a = Math.max(w / 2, 0.5 - extent / 2),
          b = Math.min(1 - w / 2, 0.5 + extent / 2);
        cross(0.5, b - a);
        line(repeat ? 0 : 0.07, a, repeat ? 1 : 0.93, a, w);
        line(repeat ? 0 : 0.07, b, repeat ? 1 : 0.93, b, w);
      }
      break;
    }
    case "chevron":
    case "hatch": {
      const n = Math.max(1, count),
        span = repeat ? Math.min(1 - w, size) : size * 0.8,
        left = 0.5 - span / 2,
        right = 0.5 + span / 2;
      // Continuous strip: the pitch is exactly 1/n and strokes extend beyond
      // both tile edges before clipping. Never clip at a padded top/bottom.
      if (repeat) {
        const step = 1 / n,
          rise = step * Math.max(1, Math.round(n * 0.35));
        if (full) {
          // The diagonal displacement over one tile equals an integer number of
          // stripe pitches. Chevron endpoints likewise have identical phase.
          for (let i = -2 * n - 3; i <= 3 * n + 3; i++) {
            const y = i * step;
            if (mode === "hatch") line(-1, y + rise, 2, y - 2 * rise, w);
            else
              stroke(
                [
                  [-1, y + step * 0.6],
                  [-0.5, y],
                  [0, y + step * 0.6],
                  [0.5, y],
                  [1, y + step * 0.6],
                  [1.5, y],
                  [2, y + step * 0.6],
                ],
                w,
              );
          }
        } else {
          ctx.save();
          ctx.beginPath();
          ctx.rect(left, -2, span, 5);
          ctx.clip();
          for (let i = -n - 3; i <= 2 * n + 3; i++) {
            const y = i * step;
            if (mode === "hatch") line(left, y + rise / 2, right, y - rise / 2, w);
            else
              stroke(
                [
                  [left, y + step * 0.6],
                  [0.5, y],
                  [right, y + step * 0.6],
                ],
                w,
              );
          }
          ctx.restore();
          solid(left);
          solid(right);
        }
      } else {
        const top = 0.5 - size * 0.46,
          bottom = 0.5 + size * 0.46,
          step = (bottom - top) / n;
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, top, right - left, bottom - top);
        ctx.clip();
        for (let i = -1; i <= n + 1; i++) {
          const y = top + i * step;
          if (mode === "chevron")
            stroke(
              [
                [left, y + step * 0.6],
                [0.5, y],
                [right, y + step * 0.6],
              ],
              w,
            );
          else line(left, y + step, right, y - step * 0.15);
        }
        ctx.restore();
        line(left, top, left, bottom);
        line(right, top, right, bottom);
      }
      break;
    }
    case "parking":
    case "angleParking": {
      const n = Math.max(1, count),
        depth = repeat ? size : size * 0.72,
        top = 0.5 - depth / 2,
        bottom = 0.5 + depth / 2,
        slant = mode === "angleParking" ? Math.min(((repeat ? 1 : 0.84) / n) * 0.65, 0.16) : 0,
        step = repeat ? 1 / n : (0.84 - slant) / n;
      if (repeat) {
        for (let i = -1; i <= n + 1; i++) {
          const x = i * step;
          line(x, top, x + slant, bottom);
        }
        for (const dy of [-1, 0, 1]) line(-1, top + dy, 2, top + dy);
      } else {
        for (let i = 0; i <= n; i++) {
          const x = 0.08 + i * step;
          line(x, top, x + slant, bottom);
        }
        line(0.08, top, 0.92 - slant, top);
      }
      break;
    }
    case "bike": {
      ctx.save();
      ctx.translate(0.5, 0.5);
      ctx.scale(size, size);
      ctx.translate(-0.5, -0.5);
      const circle = (x, y, r) => {
        ctx.strokeStyle = primary;
        ctx.lineWidth = Math.max(0.024, w);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      };
      const t = Math.max(0.024, w);
      circle(0.23, 0.68, 0.15);
      circle(0.77, 0.68, 0.15);
      stroke(
        [
          [0.23, 0.68],
          [0.42, 0.38],
          [0.54, 0.68],
          [0.23, 0.68],
          [0.42, 0.38],
          [0.65, 0.38],
          [0.77, 0.68],
        ],
        t,
      );
      line(0.38, 0.32, 0.48, 0.32, t);
      stroke(
        [
          [0.65, 0.38],
          [0.6, 0.25],
          [0.74, 0.25],
        ],
        t,
      );
      ctx.restore();
      break;
    }
    case "straight":
      arrow("straight");
      break;
    case "left":
      arrow("left");
      break;
    case "right":
      arrow("right");
      break;
    case "straightLeft":
      arrow("left", true);
      break;
    case "straightRight":
      arrow("right", true);
      break;
    case "uturn":
      arrow("uturn");
      break;
    default: {
      const txt =
        mode === "stopText"
          ? "STOP"
          : mode === "slowText"
            ? "SLOW"
            : mode === "busText"
              ? "BUS"
              : String(roadValue(g, "roadSpeed"));
      const glyphs = {
        S: [
          [
            [0.9, 0.1],
            [0.12, 0.1],
            [0.12, 0.5],
            [0.88, 0.5],
            [0.88, 0.9],
            [0.1, 0.9],
          ],
        ],
        T: [
          [
            [0.08, 0.1],
            [0.92, 0.1],
          ],
          [
            [0.5, 0.1],
            [0.5, 0.9],
          ],
        ],
        O: [
          [
            [0.22, 0.1],
            [0.78, 0.1],
            [0.91, 0.24],
            [0.91, 0.76],
            [0.78, 0.9],
            [0.22, 0.9],
            [0.09, 0.76],
            [0.09, 0.24],
            [0.22, 0.1],
          ],
        ],
        P: [
          [
            [0.12, 0.9],
            [0.12, 0.1],
            [0.78, 0.1],
            [0.91, 0.24],
            [0.91, 0.4],
            [0.78, 0.54],
            [0.12, 0.54],
          ],
        ],
        L: [
          [
            [0.12, 0.1],
            [0.12, 0.9],
            [0.9, 0.9],
          ],
        ],
        W: [
          [
            [0.09, 0.1],
            [0.24, 0.9],
            [0.5, 0.56],
            [0.76, 0.9],
            [0.91, 0.1],
          ],
        ],
        B: [
          [
            [0.12, 0.1],
            [0.74, 0.1],
            [0.88, 0.23],
            [0.88, 0.4],
            [0.74, 0.5],
            [0.12, 0.5],
          ],
          [
            [0.12, 0.9],
            [0.78, 0.9],
            [0.91, 0.78],
            [0.91, 0.63],
            [0.74, 0.5],
          ],
          [
            [0.12, 0.1],
            [0.12, 0.9],
          ],
        ],
        U: [
          [
            [0.12, 0.1],
            [0.12, 0.75],
            [0.28, 0.9],
            [0.72, 0.9],
            [0.88, 0.75],
            [0.88, 0.1],
          ],
        ],
        0: [
          [
            [0.22, 0.1],
            [0.78, 0.1],
            [0.9, 0.24],
            [0.9, 0.76],
            [0.78, 0.9],
            [0.22, 0.9],
            [0.1, 0.76],
            [0.1, 0.24],
            [0.22, 0.1],
          ],
        ],
        1: [
          [
            [0.25, 0.25],
            [0.5, 0.1],
            [0.5, 0.9],
          ],
          [
            [0.25, 0.9],
            [0.75, 0.9],
          ],
        ],
        2: [
          [
            [0.1, 0.24],
            [0.23, 0.1],
            [0.78, 0.1],
            [0.9, 0.24],
            [0.9, 0.4],
            [0.1, 0.9],
            [0.9, 0.9],
          ],
        ],
        3: [
          [
            [0.12, 0.1],
            [0.78, 0.1],
            [0.9, 0.24],
            [0.9, 0.4],
            [0.75, 0.5],
            [0.45, 0.5],
          ],
          [
            [0.75, 0.5],
            [0.9, 0.62],
            [0.9, 0.76],
            [0.78, 0.9],
            [0.12, 0.9],
          ],
        ],
        4: [
          [
            [0.75, 0.9],
            [0.75, 0.1],
            [0.1, 0.65],
            [0.93, 0.65],
          ],
        ],
        5: [
          [
            [0.9, 0.1],
            [0.1, 0.1],
            [0.1, 0.5],
            [0.78, 0.5],
            [0.9, 0.63],
            [0.9, 0.77],
            [0.78, 0.9],
            [0.1, 0.9],
          ],
        ],
        6: [
          [
            [0.88, 0.1],
            [0.24, 0.1],
            [0.1, 0.28],
            [0.1, 0.76],
            [0.24, 0.9],
            [0.78, 0.9],
            [0.9, 0.76],
            [0.9, 0.63],
            [0.78, 0.5],
            [0.1, 0.5],
          ],
        ],
        7: [
          [
            [0.1, 0.1],
            [0.9, 0.1],
            [0.32, 0.9],
          ],
        ],
        8: [
          [
            [0.22, 0.5],
            [0.1, 0.37],
            [0.1, 0.23],
            [0.22, 0.1],
            [0.78, 0.1],
            [0.9, 0.23],
            [0.9, 0.37],
            [0.78, 0.5],
            [0.22, 0.5],
            [0.1, 0.63],
            [0.1, 0.77],
            [0.22, 0.9],
            [0.78, 0.9],
            [0.9, 0.77],
            [0.9, 0.63],
            [0.78, 0.5],
          ],
        ],
        9: [
          [
            [0.9, 0.5],
            [0.22, 0.5],
            [0.1, 0.37],
            [0.1, 0.24],
            [0.22, 0.1],
            [0.78, 0.1],
            [0.9, 0.24],
            [0.9, 0.76],
            [0.76, 0.9],
            [0.12, 0.9],
          ],
        ],
      };
      const glyphW = Math.min(size * 0.31, (size * 0.91) / (txt.length * 1.13)),
        glyphH = size * 0.7,
        total = glyphW * (txt.length * 1.13 - 0.13),
        start = 0.5 - total / 2;
      for (let i = 0; i < txt.length; i++) {
        for (const path of glyphs[txt[i]] || []) {
          stroke(
            path.map(([x, y]) => [start + i * glyphW * 1.13 + x * glyphW, 0.5 - glyphH / 2 + y * glyphH]),
            Math.max(0.009, glyphW * 0.115),
          );
        }
      }
      break;
    }
  }
  if (g.roadEdges && !["twoLane", "multiLane"].includes(mode)) edgeLines(0.08, secondary);
  // Rotate and translate the entire canonical mask as a periodic tile, never crop
  // geometry at the border. Integer pixel offsets avoid resampling artifacts.
  const data = ctx.getImageData(0, 0, W, W).data,
    dx = Math.round((roadValue(g, "roadX") * W) / 100),
    dy = Math.round((roadValue(g, "roadY") * W) / 100),
    turn = mod(Math.round(roadValue(g, "roadRotation") / 90), 4);
  if (!dx && !dy && !turn) return data;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const tx = mod(x - dx, W),
        ty = mod(y - dy, W);
      const sx = turn === 1 ? ty : turn === 2 ? W - 1 - tx : turn === 3 ? W - 1 - ty : tx;
      const sy = turn === 1 ? W - 1 - tx : turn === 2 ? W - 1 - ty : turn === 3 ? tx : ty;
      const i = (y * W + x) * 4,
        j = (sy * W + sx) * 4;
      out[i] = data[j];
      out[i + 1] = data[j + 1];
      out[i + 2] = data[j + 2];
      out[i + 3] = data[j + 3];
    }
  return out;
}

function roadPaintDefaults(layout) {
  const yellow = roadLayouts[layout].yellow;
  return {
    alt: yellow ? roadYellow : roadWhite,
    joint: yellow || ["junction", "tJunction", "multiLane"].includes(layout) ? roadWhite : roadYellow,
  };
}
