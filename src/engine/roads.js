"use strict";

/* Road markings are separate vector paint masks over a continuous asphalt surface.
   Longitudinal markings occupy a chosen lane, rather than repeating across the tile. */
const roadLayouts = {
  dashed: {
    label: "Single dashed line",
    group: "Lane lines",
    controls: ["width", "count", "dash"],
    hint: "Dash length sets the painted fraction of each repeat.",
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
  twoLane: { label: "Two-lane road", network: true },
  multiLane: { label: "Multi-lane road", network: true },
  curve: { label: "Sweeping curve", network: true },
  corner: { label: "Tight corner", network: true },
  junction: { label: "Four-way intersection", network: true },
  tJunction: { label: "T-junction", network: true, repeat: true },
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
for (const [key, layout] of Object.entries(roadLayouts)) {
  if (layout.network) {
    layout.group = "Connected roads";
    layout.yellow = true;
    layout.controls = ["divider", "width", "spacing"];
    if (key !== "twoLane") layout.controls.splice(1, 0, "lanes");
    if (key === "junction" || key === "tJunction") layout.controls.push("size");
    else layout.controls.push("count", "dash");
    layout.hint =
      "Switch between Connected roads to keep the same lane spacing and paint. Rotate in Position. Leave offsets at zero for matching seams.";
  }
  layout.allowEdges =
    key !== "edge" && ["Lane lines", "Arrows and symbols", "Words and numbers"].includes(layout.group);
}
function roadLayoutDefaults(key) {
  if (roadLayouts[key]?.network)
    return {
      roadCount: 3,
      roadSize: 55,
      roadWidth: 2,
      roadSpacing: 18,
      roadDash: 48,
      roadLanes: key === "multiLane" ? 4 : 2,
      roadDivider: 0,
      roadRepeat: true,
      roadFullSpan: false,
      roadEdges: false,
      roadX: 0,
      roadY: 0,
    };
  const roadCount =
    { crosswalk: 7, crossStop: 7, ladder: 7, yield: 6, parking: 4, angleParking: 4, chevron: 5, hatch: 6 }[key] ??
    3;
  const roadSize =
    {
      crosswalk: 53,
      ladder: 54,
      parking: 54,
      angleParking: 58,
      chevron: 49,
      hatch: 49,
      bike: 82,
      speedText: 79,
    }[key] ?? 82;
  const roadWidth =
    {
      crossStop: 3.2,
      stopLine: 4,
      parking: 1.6,
      angleParking: 1.6,
      ladder: 2.4,
      bike: 4.2,
    }[key] ?? 2.8;
  return { roadCount, roadSize, roadWidth, roadRepeat: true, roadFullSpan: false, roadEdges: false };
}
const roadControlDefs = {
  divider: {
    key: "roadDivider",
    label: "Divider",
    options: [
      [0, "Dashed"],
      [1, "Solid"],
      [2, "Double solid"],
      [3, "Double dashed"],
      [4, "Edges only"],
    ],
  },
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
// One symmetric cross section for every open end, in tile coordinates.
// Dividers are centered on lane boundaries, including a pair of parallel
// strokes for a double line. Cap paint width before adjacent stripes touch.
function connectedRoad(ctx, mode, g, primary, secondary) {
  const lanes = mode === "twoLane" ? 2 : Math.round(roadValue(g, "roadLanes")),
    style = roadValue(g, "roadDivider"),
    dashed = style === 0 || style === 3,
    pair = style === 2 || style === 3,
    margin = roadValue(g, "roadSpacing") / 100,
    half = 0.5 - margin,
    pitch = (2 * half) / lanes,
    width = Math.min(roadValue(g, "roadWidth") / 100, pitch * (pair ? 0.21 : 0.36), margin * 0.48),
    count = Math.round(roadValue(g, "roadCount")),
    duty = roadValue(g, "roadDash") / 100;
  const stripes = [
    [-half, secondary, false],
    [half, secondary, false],
  ];
  if (style !== 4) {
    for (let i = 1; i < lanes; i++) {
      const offset = i * pitch - half;
      // Distinguish the opposing lanes from same-direction lane dividers.
      const paint = lanes % 2 === 0 && i !== lanes / 2 ? secondary : primary;
      if (pair) stripes.push([offset - width, paint, true], [offset + width, paint, true]);
      else stripes.push([offset, paint, true]);
    }
  }
  ctx.save();
  ctx.lineWidth = width;
  if (mode === "junction" || mode === "tJunction") {
    const four = mode === "junction",
      end = four || g.roadRepeat ? 0 : Math.min(0.045, margin * 0.22),
      reach = margin - end,
      radius = Math.max(width * 0.6, reach * 0.38),
      stopWidth = Math.min(width * 1.65, reach * 0.18),
      stop = end + reach * (0.51 - roadValue(g, "roadSize") * 0.0017);
    // Terminate each incoming divider at the stop line. A dash is centered
    // on the tile boundary, so a solid approach also joins a dashed road.
    ctx.translate(0.5, 0.5);
    for (let side = 0; side < 4; side++) {
      const arm = four || side !== 2,
        next = four || side !== 1;
      if (arm) {
        for (const [x, color, divider] of stripes)
          if (divider) {
            ctx.fillStyle = color;
            ctx.fillRect(x - width / 2, end - 0.5, width, stop - end);
          }
        ctx.fillStyle = secondary;
        const stopEnd = -half + Math.floor(lanes / 2) * pitch;
        ctx.fillRect(-half + width, stop - 0.5, stopEnd + half - width, stopWidth);
      }
      ctx.strokeStyle = secondary;
      ctx.beginPath();
      if (arm && next) {
        ctx.moveTo(half, end - 0.5);
        ctx.lineTo(half, -half - radius);
        ctx.arcTo(half, -half, half + radius, -half, radius);
        ctx.lineTo(0.5 - end, -half);
      } else if (!arm) {
        ctx.moveTo(end - 0.5, -half);
        ctx.lineTo(0.5 - end, -half);
      }
      ctx.stroke();
      ctx.rotate(Math.PI / 2);
    }
  } else {
    const bend = mode === "curve" || mode === "corner";
    for (const [offset, color, divider] of stripes) {
      // Travel up from the bottom edge, then right. Concentric curves keep
      // constant lane widths. The tighter elbow uses shorter nested fillets.
      const x = 0.5 + offset,
        extent = 1 - x,
        radius = mode === "curve" ? extent - Math.min(0.025, margin * 0.32) : extent * 0.31,
        stub = extent - radius,
        length = bend ? 2 * stub + (Math.PI * radius) / 2 : 1;
      ctx.strokeStyle = color;
      if (divider && dashed) {
        // Fit whole periods by arc length, preserving the same half dash
        // on each end even for concentric lanes of different lengths.
        // Even spacing keeps a dash over the apex of a tight turn.
        const periods =
            mode === "corner"
              ? Math.max(2, 2 * Math.round((length * count) / 2))
              : Math.max(1, Math.round(length * count)),
          period = length / periods,
          painted = Math.min(duty / count, period * 0.94);
        ctx.setLineDash([painted, period - painted]);
        ctx.lineDashOffset = painted / 2;
      } else ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x, 1);
      if (bend) {
        ctx.lineTo(x, 1 - stub);
        ctx.arc(x + radius, 1 - stub, radius, Math.PI, 1.5 * Math.PI);
        ctx.lineTo(1, x);
      } else ctx.lineTo(x, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (mode === "tJunction" && !g.roadRepeat) return;
  const sides = mode === "junction" ? [0, 1, 2, 3] : mode === "tJunction" ? [0, 1, 3]
    : mode === "curve" || mode === "corner" ? [1, 2] : [0, 2];
  // Arc and rectangle antialiasing varies by orientation. Integrate stripe
  // coverage analytically at the boundary before rotating the tile.
  return (data, W) => {
    for (let i = 0; i < W; i++) {
      const x = Math.min(i, W - 1 - i);
      let red = 0, green = 0;
      for (const [offset, color] of stripes) {
        const start = (0.5 + offset - width / 2) * W;
        const coverage = Math.max(0, Math.min(x + 1, start + width * W) - Math.max(x, start));
        if (color === primary) red += coverage;
        else green += coverage;
      }
      for (const side of sides) {
        const pixel = side === 0 ? i : side === 1 ? (i + 1) * W - 1 : side === 2 ? W * (W - 1) + i : i * W;
        data[4 * pixel] = 255 * red;
        data[4 * pixel + 1] = 255 * green;
      }
    }
  };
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
    size = (roadValue(g, "roadSize") / 100) * (g.roadEdges && roadLayouts[mode].allowEdges ? 0.81 : 1);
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
  const arrow = (direction, combined = false) => {
    ctx.save();
    ctx.translate(0.5, 0.5);
    ctx.scale((direction === "left" ? -1 : 1) * size, size);
    // Tapered shoulders and a swept branch keep combination arrows readable.
    const shaft = 0.041 + 0.89 * w,
      half = shaft / 2,
      wing = 0.079 + shaft * 0.51,
      length = 0.245 + 0.46 * shaft;
    const head = (x, y, angle, factor = 1) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      const h = length * factor,
        a = wing * factor;
      poly([
        [0, 0],
        [a, h],
        [half, h * 0.81],
        [-half, h * 0.81],
        [-a, h],
      ]);
      ctx.restore();
    };
    const up = () => {
      rect(-half, -0.47 + length * 0.68, shaft, 0.94 - length * 0.68);
      head(0, -0.47, 0);
    };
    ctx.lineWidth = shaft;
    ctx.strokeStyle = primary;
    if (direction === "straight") up();
    else if (direction === "uturn") {
      ctx.beginPath();
      ctx.moveTo(0.19, 0.47);
      ctx.lineTo(0.19, -0.2);
      ctx.arc(-0.02, -0.2, 0.21, 0, -Math.PI, true);
      ctx.lineTo(-0.23, 0.31 - length * 0.69);
      ctx.stroke();
      head(-0.23, 0.31, Math.PI);
    } else {
      if (combined) up();
      const x = combined ? 0 : -0.19,
        y = combined ? -0.015 : -0.22,
        tip = combined ? 0.47 : 0.39,
        bend = combined ? 0.18 : 0.26,
        factor = combined ? 0.84 : 1;
      ctx.beginPath();
      ctx.moveTo(x, 0.47);
      ctx.lineTo(x, y + bend);
      ctx.quadraticCurveTo(x, y, x + bend, y);
      ctx.lineTo(tip - length * 0.68 * factor, y);
      ctx.stroke();
      head(tip, y, Math.PI / 2, factor);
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
  let finishPorts;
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
    case "multiLane":
    case "curve":
    case "corner":
    case "junction":
    case "tJunction":
      finishPorts = connectedRoad(ctx, mode, g, primary, secondary);
      break;
    case "crosswalk":
      cross(0.5, full ? 1 : repeat ? size : size * 0.9);
      break;
    case "crossStop": {
      const bar = w * 1.35,
        length = Math.min(size * 0.62, 0.92 - spacing - bar),
        top = (1 - length - spacing - bar) / 2;
      cross(top + length / 2, length);
      rect(repeat ? 0 : 0.09, top + length + spacing, repeat ? 1 : 0.82, bar);
      break;
    }
    case "stopLine": {
      const span = repeat ? 1 : size * 0.92;
      rect((1 - span) / 2, 0.5 - w * 0.75, span, w * 1.5);
      break;
    }
    case "yield": {
      const n = Math.max(1, count),
        span = repeat ? 1 : size,
        step = span / n;
      for (let i = 0; i < n; i++) {
        const x = (1 - span) / 2 + (i + 0.5) * step,
          hw = step * (0.25 + 1.85 * w),
          hh = Math.min(0.44, hw * (1.05 + size * 0.56));
        poly([
          [x - hw, 0.5 - hh],
          [x + hw, 0.5 - hh],
          [x, 0.5 + hh],
        ]);
      }
      break;
    }
    case "ladder": {
      const extent = full ? 1 : size * (repeat ? 1 : 0.86),
        rail = Math.min(w, extent * 0.22),
        y = (1 - extent) / 2;
      cross(0.5, extent - rail);
      for (const at of [y, 1 - y - rail]) rect(repeat ? 0 : 0.09, at, repeat ? 1 : 0.82, rail);
      break;
    }
    case "chevron":
    case "hatch": {
      const span = full ? 1 : size * (repeat ? 0.93 : 0.82),
        left = (1 - span) / 2,
        right = 1 - left,
        top = repeat ? 0 : 0.5 - size * 0.45,
        extent = 1 - 2 * top,
        step = extent / count,
        chevron = mode === "chevron",
        rise = chevron ? span * 0.32 : full ? Math.max(1, Math.round(count * 0.74)) * step : span * 0.76,
        slope = (rise * (chevron ? 2 : 1)) / span,
        band = Math.min(w * 1.55, (step * 0.58) / Math.hypot(1, slope), span * 0.21),
        border = Math.min(w * 0.8, span * 0.12, step * 0.35);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, span, extent);
      ctx.clip();
      const extra = Math.ceil(rise / step) + 2;
      for (let i = -extra; i < count + extra; i++) {
        const y = top + (i + 0.5) * step;
        if (chevron) {
          // Continue past the clip so the outside miters meet across a tile.
          stroke(
            [
              [left - span / 2, y],
              [left, y + rise],
              [0.5, y],
              [right, y + rise],
              [right + span / 2, y],
            ],
            band,
          );
        } else line(left - span, y + rise * 1.5, right + span, y - rise * 1.5, band);
      }
      ctx.restore();
      if (!full) {
        line(left, top, left, 1 - top, border);
        line(right, top, right, 1 - top, border);
        if (!repeat) {
          line(left - border / 2, top, right + border / 2, top, border);
          line(left - border / 2, 1 - top, right + border / 2, 1 - top, border);
        }
      }
      break;
    }
    case "parking":
    case "angleParking": {
      const depth = size * (repeat ? 0.94 : 0.81),
        top = (1 - depth) / 2,
        bottom = 1 - top,
        slant = mode === "angleParking" ? Math.min(depth * 0.52, 0.31) : 0,
        start = repeat ? 0 : 0.07,
        step = (repeat ? 1 : 0.86 - slant) / count,
        stripe = Math.min(w, (step * 0.32) / Math.hypot(1, slant / depth), depth * 0.23);
      const extra = repeat ? Math.ceil(slant / step) + 1 : 0;
      for (let i = -extra; i <= count + extra; i++) {
        const x = start + i * step;
        line(x, top, x + slant, bottom, stripe);
      }
      line(start - stripe / 2, top, repeat ? 1 + stripe : 1 - start - slant + stripe / 2, top, stripe);
      break;
    }
    case "bike": {
      ctx.save();
      ctx.translate(0.5, 0.5);
      ctx.scale(size, size);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      const tube = 0.022 + w * 0.32;
      const ring = (x, y, r, th) => {
        ctx.strokeStyle = primary;
        ctx.lineWidth = th;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      };
      for (const hub of [-0.27, 0.27]) ring(hub, 0.135, 0.179, tube * 1.12);
      stroke(
        [
          [-0.27, 0.135],
          [-0.135, -0.131],
          [0.16, -0.158],
          [-0.044, 0.135],
          [-0.27, 0.135],
        ],
        tube,
      );
      line(-0.044, 0.135, -0.17, -0.233, tube);
      line(-0.235, -0.234, -0.111, -0.234, tube * 1.4);
      stroke(
        [
          [0.27, 0.135],
          [0.112, -0.29],
          [0.227, -0.29],
          [0.25, -0.244],
        ],
        tube,
      );
      ring(-0.044, 0.135, 0.047, tube * 0.65);
      stroke(
        [
          [-0.044, 0.135],
          [0.014, 0.198],
          [0.055, 0.198],
        ],
        tube * 0.69,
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
      // Condensed pavement lettering. Paths live in a shared 100-unit em,
      // with wider stems than crossbars to compensate for foreshortening.
      const glyphs = {
        S: "M56 25 Q56 9 40 9 H26 Q10 9 10 24 V31 Q10 41 23 45 L44 53 Q56 57 56 68 V76 Q56 91 40 91 H26 Q10 91 10 75",
        T: "M2 9 H64 M33 9 V100",
        O: "M33 9 H28 Q10 9 10 28 V72 Q10 91 28 91 H38 Q56 91 56 72 V28 Q56 9 38 9 Z",
        P: "M10 100 V9 H39 Q56 9 56 26 V38 Q56 54 39 54 H10",
        L: "M10 0 V91 H61",
        W: "M8 1 L22 94 L46 35 L70 94 L84 1",
        B: "M10 50 H38 Q54 50 54 33 V25 Q54 9 38 9 H10 V91 H39 Q56 91 56 75 V66 Q56 50 38 50",
        U: "M10 0 V73 Q10 91 28 91 H38 Q56 91 56 73 V0",
        1: "M12 27 L32 9 H35 V100",
        2: "M10 27 Q10 9 27 9 H39 Q56 9 56 26 V31 Q56 40 44 51 L10 82 V91 H62",
        3: "M10 25 Q10 9 26 9 H39 Q55 9 55 25 V33 Q55 49 38 49 H24 M38 49 Q56 49 56 66 V75 Q56 91 40 91 H26 Q10 91 10 75",
        4: "M46 100 V9 H41 L7 60 V66 H65",
        5: "M59 9 H13 L11 46 H39 Q56 46 56 63 V75 Q56 91 40 91 H26 Q10 91 10 76",
        6: "M52 8 H36 Q10 8 10 44 V74 Q10 91 27 91 H39 Q56 91 56 74 V63 Q56 46 39 46 H27 Q10 46 10 63",
        7: "M5 9 H56 V16 L23 98",
        8: "M28 50 Q10 50 10 67 V75 Q10 91 28 91 H38 Q56 91 56 75 V67 Q56 50 38 50 H28 Q12 50 12 33 V25 Q12 9 28 9 H38 Q54 9 54 25 V33 Q54 50 38 50",
        9: "M14 92 H30 Q56 92 56 56 V26 Q56 9 39 9 H27 Q10 9 10 26 V37 Q10 54 27 54 H39 Q56 54 56 37",
      };
      glyphs[0] = glyphs.O;
      const widths = [...txt].map((ch) => (ch === "W" ? 92 : ch === "1" ? 48 : 66)),
        span = widths.reduce((a, b) => a + b, 0) + 11 * (txt.length - 1),
        scaleX = size * Math.min(0.98 / span, 0.0041),
        scaleY = size * (mode === "speedText" ? 0.0088 : 0.0068);
      ctx.save();
      ctx.translate(0.5 - (span * scaleX) / 2, 0.5 - 50 * scaleY);
      ctx.scale(scaleX, scaleY);
      ctx.lineWidth = 16;
      ctx.lineJoin = "bevel";
      ctx.strokeStyle = primary;
      for (let i = 0; i < txt.length; i++) {
        ctx.stroke(new Path2D(glyphs[txt[i]]));
        ctx.translate(widths[i] + 11, 0);
      }
      ctx.restore();
      break;
    }
  }
  if (g.roadEdges && roadLayouts[mode].allowEdges) {
    const stripe = Math.min(0.032, w);
    for (const x of [0.05, 0.95]) rect(x - stripe / 2, 0, stripe, 1, secondary);
  }
  // Rotate and translate the entire canonical mask as a periodic tile, never crop
  // geometry at the border. Integer pixel offsets avoid resampling artifacts.
  const data = ctx.getImageData(0, 0, W, W).data,
    dx = Math.round((roadValue(g, "roadX") * W) / 100),
    dy = Math.round((roadValue(g, "roadY") * W) / 100),
    turn = mod(Math.round(roadValue(g, "roadRotation") / 90), 4);
  finishPorts?.(data, W);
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
    joint: yellow || layout === "multiLane" ? roadWhite : roadYellow,
  };
}
