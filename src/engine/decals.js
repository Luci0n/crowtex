"use strict";

// Stylized liquid deposition: correlated smooth contours, separate satellite
// droplets, pigment and absorption. These are visual recipes, not a forensic model.
function paintBloodDecal(c, g, W, P, p, C, s, span) {
  const [
      size,
      density,
      breakup,
      opacity,
      spread,
      aspect,
      rotation,
      detail,
      stroke,
      contrast,
      softness,
      offX,
      offY,
      variation,
      satellites,
      absorb,
      drying,
      irregularity,
    ] = p,
    R = (i, k) => hash2(i, k, g.seed + 3517),
    A = opacity,
    base = hexRGB(C[0]),
    dark = hexRGB(C[1]),
    edge = hexRGB(C[2]),
    tau = Math.PI * 2;
  const color = (t, alpha = 1, light = 0) => {
    const rgb = base.map((v, k) =>
      Math.round(clamp(mix(v, dark[k], clamp(t + drying * 0.35, 0, 1)) + light, 0, 255)),
    );
    return "rgba(" + rgb.join(",") + "," + clamp(alpha, 0, 1) + ")";
  };
  const rim = (alpha = 1) =>
    "rgba(" +
    edge.map((v, k) => Math.round(mix(v, dark[k], drying * 0.76))).join(",") +
    "," +
    clamp(alpha, 0, 1) +
    ")";
  const randNorm = (i, k) => Math.sqrt(-2 * Math.log(Math.max(1e-5, R(i, k)))) * Math.cos(tau * R(i, k + 1));
  function contour(x, y, rx, ry, angle, i, rough = 1) {
    const cs = Math.cos(angle),
      sn = Math.sin(angle),
      pts = [],
      phase = R(i, 7) * tau,
      N = 40;
    for (let j = 0; j < N; j++) {
      const a = (j / N) * tau,
        rad =
          1 +
          rough *
            irregularity *
            (0.075 * Math.sin(3 * a + phase) +
              0.065 * Math.sin(7 * a + R(i, 8) * tau) +
              0.032 * Math.sin(13 * a + R(i, 9) * tau)),
        u = Math.cos(a) * rx * rad,
        v = Math.sin(a) * ry * rad;
      pts.push([x + u * cs - v * sn, y + u * sn + v * cs]);
    }
    c.beginPath();
    const middle = (a, b) => [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
    c.moveTo(...middle(pts[N - 1], pts[0]));
    for (let j = 0; j < N; j++) c.quadraticCurveTo(...pts[j], ...middle(pts[j], pts[(j + 1) % N]));
    c.closePath();
  }
  function drop(x, y, rx, ry, angle, i, alpha = 1, rough = 1) {
    if (rx <= 0 || ry <= 0 || x < -0.1 || x > 1.1 || y < -0.1 || y > 1.1) return;
    const r = Math.max(rx, ry),
      tone = 0.16 + R(i, 31) * variation * 0.46;
    c.globalAlpha = A * alpha;
    if (absorb > 0.02 && r * W > 1.1) {
      contour(x, y, rx * (1 + absorb * 0.14), ry * (1 + absorb * 0.14), angle, i, rough);
      c.fillStyle = rim(0.12 + absorb * 0.25);
      c.fill();
    }
    contour(x, y, rx, ry, angle, i, rough);
    if (r * W > 2) {
      const grd = c.createRadialGradient(x - rx * 0.15, y - ry * 0.14, 0, x, y, r * 1.02);
      grd.addColorStop(0, color(tone + 0.22, 1, contrast * 10));
      grd.addColorStop(0.62, color(tone, 1));
      grd.addColorStop(1, color(tone + 0.32 + drying * 0.15, 1));
      c.fillStyle = grd;
    } else c.fillStyle = color(tone, 1);
    c.fill();
    if (r * W > 5 && drying < 0.55 && contrast > 0.2) {
      c.globalAlpha = A * alpha * (1 - drying) * contrast * 0.28;
      c.strokeStyle = color(0.12, 0.7, 22);
      c.lineWidth = Math.max(0.0007, 0.38 / W);
      c.beginPath();
      c.ellipse(
        x - rx * 0.08,
        y - ry * 0.1,
        Math.max(0.001, rx * 0.55),
        Math.max(0.001, ry * 0.55),
        angle,
        Math.PI * 1.15,
        Math.PI * 1.65,
      );
      c.stroke();
    }
  }
  function smallSat(x, y, r, i, angle = null) {
    const N = Math.round(satellites * (3 + detail * 9));
    for (let j = 0; j < N; j++) {
      const id = i * 71 + j + 2001,
        a = angle === null ? R(id, 3) * tau : angle + (R(id, 3) - 0.5) * 1.8,
        d = r * (1.08 + R(id, 4) * (0.7 + spread * 1.8)),
        rr = Math.max(0.00065, r * (0.028 + 0.15 * R(id, 5) ** 2));
      drop(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        rr * (1 + detail * R(id, 8)),
        rr,
        a,
        id,
        0.58 + R(id, 9) * 0.42,
        0.6,
      );
    }
  }
  function flow(x, y, length, w, i, alpha = 1) {
    const left = [],
      right = [],
      count = 22,
      phase = R(i, 9) * tau;
    for (let k = 0; k <= count; k++) {
      const t = k / count,
        px = x + Math.sin(t * 5 + phase) * Math.sin(t * Math.PI) * w * 0.45 + (R(i, 18) - 0.5) * w * 0.65 * t,
        width =
          w * (0.65 + 0.25 * Math.sin(t * 6 + phase) + 0.17 * Math.sin(t * 17 + phase)) * (1 - t * 0.67) +
          w * 0.36 * Math.exp(-((t - 0.94) ** 2) * 120);
      left.push([px - width * 0.5, y + length * t]);
      right.push([px + width * 0.5, y + length * t]);
    }
    c.globalAlpha = A * alpha;
    c.beginPath();
    c.moveTo(...left[0]);
    for (const a of left.slice(1)) c.lineTo(...a);
    for (const a of right.reverse()) c.lineTo(...a);
    c.closePath();
    const grad = c.createLinearGradient(x - w, y, x + w, y + length * 0.32);
    grad.addColorStop(0, color(0.62));
    grad.addColorStop(0.48, color(0.13, 1, 6));
    grad.addColorStop(1, color(0.58));
    c.fillStyle = grad;
    c.fill();
  }
  const maxR = s * (0.009 + stroke * 0.047);
  if (P === "classic" || P === "bloodPool" || P === "bloodPerimeter" || P === "bloodAbsorb") {
    const pool = P === "bloodPool",
      ring = P === "bloodPerimeter",
      soak = P === "bloodAbsorb",
      rr = s * (pool ? 0.33 : ring ? 0.31 : soak ? 0.3 : 0.16);
    if (ring) {
      // A worn residual ring, with a visibly irregular interior rather than a solid splat.
      c.globalAlpha = A;
      contour(0.5, 0.5, rr, rr * 0.72, -0.18, 1, 1.4);
      c.fillStyle = color(0.65);
      c.fill();
      c.globalCompositeOperation = "destination-out";
      contour(0.5, 0.5, rr * 0.81, rr * 0.57, -0.18, 1, 1.2);
      c.fillStyle = "rgba(0,0,0,.86)";
      c.fill();
      c.globalCompositeOperation = "source-over";
    } else {
      const layerN = Math.round(3 + density * 9);
      if (soak) {
        for (let i = 0; i < 12; i++) {
          const x = 0.5 + randNorm(i, 19) * rr * 0.3,
            y = 0.5 + randNorm(i, 22) * rr * 0.28;
          drop(
            x,
            y,
            rr * (0.68 + R(i, 2) * 0.39),
            rr * (0.48 + R(i, 3) * 0.45),
            R(i, 4) * tau,
            i,
            0.18 + R(i, 5) * 0.26,
            1.7,
          );
        }
      } else {
        // One continuous asymmetric perimeter. A pool is not a stack of drops:
        // pigment collects toward the edge without internal concentric rings.
        const cx = 0.49 + (R(31, 1) - 0.5) * rr * 0.25,
          cy = 0.49 + (R(31, 2) - 0.5) * rr * 0.2,
          rx = rr * (pool ? 1.16 : 1.02),
          ry = rr * (pool ? 0.8 : 0.81),
          ph = R(31, 6) * tau;
        const puddlePath = (scale) => {
          const pts = [],
            N = 72;
          for (let j = 0; j < N; j++) {
            const a = (j / N) * tau,
              rad =
                1 +
                (0.13 + irregularity * 0.11) * Math.sin(a * 3 + ph) +
                (0.06 + breakup * 0.08) * Math.sin(a * 7 + ph * 1.7) +
                0.045 * Math.sin(a * 13 + ph * 0.6) +
                0.1 * Math.cos(a - ph);
            pts.push([cx + Math.cos(a) * rx * rad * scale, cy + Math.sin(a) * ry * rad * scale]);
          }
          c.beginPath();
          for (let j = 0; j < N; j++) {
            const q = pts[j],
              next = pts[(j + 1) % N],
              mx = (q[0] + next[0]) / 2,
              my = (q[1] + next[1]) / 2;
            if (j === 0) c.moveTo((pts[N - 1][0] + q[0]) / 2, (pts[N - 1][1] + q[1]) / 2);
            c.quadraticCurveTo(q[0], q[1], mx, my);
          }
          c.closePath();
        };
        c.globalAlpha = A * (0.45 + absorb * 0.2);
        puddlePath(1 + absorb * 0.14);
        c.fillStyle = rim(0.46);
        c.fill();
        c.globalAlpha = A;
        const g0 = c.createRadialGradient(cx - rx * 0.19, cy - ry * 0.14, 0, cx, cy, Math.max(rx, ry));
        g0.addColorStop(0, color(0.24, 1, contrast * 12));
        g0.addColorStop(0.68, color(0.13));
        g0.addColorStop(0.93, color(0.42));
        g0.addColorStop(1, color(0.6));
        puddlePath(1);
        c.fillStyle = g0;
        c.fill();
        if (!pool)
          for (let i = 0; i < Math.round(3 + density * 6); i++) {
            const a = R(i, 30) * tau,
              dist = rr * (0.75 + R(i, 33) * 0.62),
              r = maxR * (0.5 + R(i, 35) * 0.5);
            drop(
              cx + Math.cos(a) * dist,
              cy + Math.sin(a) * dist * 0.8,
              r * (0.75 + R(i, 37) * 0.55),
              r * 0.58,
              a,
              i + 600,
              0.84,
              1.0,
            );
          }
      }
      if (!pool && !soak)
        for (let i = 0; i < Math.round(8 + density * 46); i++) {
          const a = R(i, 4) * tau,
            dist = rr * (1.02 + R(i, 5) * (1.2 + spread * 1.9)),
            r = maxR * (0.12 + R(i, 6) ** 2 * 0.63);
          drop(
            0.5 + Math.cos(a) * dist,
            0.49 + Math.sin(a) * dist * 0.82,
            r * (1 + R(i, 8) * detail * 0.8),
            r,
            a,
            i + 120,
            0.68 + R(i, 9) * 0.32,
            1.2,
          );
        }
      if (!soak) smallSat(0.5, 0.49, rr * 1.15, 99);
    }
  } else if (P === "spray" || P === "bloodSpatter" || P === "bloodArc") {
    const mist = P === "spray",
      arc = P === "bloodArc",
      N = Math.round((mist ? 65 : 18) + density * (mist ? 330 : 120)),
      clusters = 3 + Math.round(variation * 4);
    for (let i = 0; i < N; i++) {
      const j = i % clusters,
        ang = R(j, 100) * tau,
        cx = 0.5 + Math.cos(ang) * s * spread * 0.15,
        cy = 0.5 + Math.sin(ang) * s * spread * 0.15;
      let x, y, a;
      if (arc) {
        const t = R(i, 5),
          theta = -Math.PI * 0.6 + t * Math.PI * 1.2,
          rr = s * (0.19 + spread * 0.2 + R(i, 17) * 0.055);
        x = 0.5 + Math.cos(theta) * rr + randNorm(i, 20) * s * 0.042;
        y = 0.5 + Math.sin(theta) * rr + randNorm(i, 23) * s * 0.042;
        a = theta + Math.PI * 0.5;
      } else {
        x = cx + randNorm(i, 20) * s * (0.045 + spread * 0.17);
        y = cy + randNorm(i, 23) * s * (0.032 + spread * 0.12);
        a = Math.atan2(y - cy, x - cx) + (R(i, 8) - 0.5) * 0.9;
      }
      const r = Math.max(
          mist ? 0.0017 : 0.00115,
          maxR * (mist ? 0.25 : 0.8) * (0.17 + Math.pow(R(i, 6), 2.15)) * (0.65 + variation * 0.62),
        ),
        elong = 1 + (mist ? 0.5 : 1.9) * detail * R(i, 8);
      drop(x, y, r * elong, r, a, i + 200, 0.65 + R(i, 9) * 0.35, mist ? 0.5 : 1.0);
      if (!mist && R(i, 15) < satellites * 0.07 && r * W > 1.6) smallSat(x, y, r, i + 399, a);
    }
  } else if (P === "bloodDrops" || P === "bloodTrail") {
    const trail = P === "bloodTrail",
      N = Math.round(3 + density * 24);
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N,
        x = trail
          ? 0.5 + (R(i, 1) - 0.5) * s * 0.2 + Math.sin(t * 5) * s * 0.15
          : 0.5 + (R(i, 1) - 0.5) * s * span,
        y = trail ? 0.5 - s * 0.43 + t * s * 0.86 : 0.5 + (R(i, 2) - 0.5) * s * span;
      const r = maxR * (0.21 + R(i, 6) ** 1.6 * 0.92),
        a = R(i, 4) * tau;
      drop(x, y, r * (1 + detail * 0.18 * R(i, 8)), r, a, i, 0.7 + R(i, 9) * 0.3, 1.3);
      if (r * W > 2.5 && R(i, 14) < satellites * 0.64) smallSat(x, y, r, i);
    }
  } else if (P === "dripping") {
    const count = Math.round(2 + density * 12);
    for (let i = 0; i < count; i++) {
      const x = 0.5 + (R(i, 1) - 0.5) * s * span,
        y = 0.5 - s * 0.32 + (R(i, 2) - 0.5) * s * 0.24,
        r = maxR * (0.28 + R(i, 4) * 0.62),
        length = s * (0.13 + detail * 0.28 + R(i, 3) * 0.37),
        w = r * (0.44 + R(i, 5) * 0.46);
      drop(x, y, r * (1 + R(i, 8) * 0.45), r * 0.63, R(i, 9) * tau, i, 0.88, 1.5);
      flow(x, y + r * 0.22, Math.min(0.96 - y, length), w, i, 0.88 + R(i, 19) * 0.12);
      if (R(i, 17) < satellites * 0.35)
        drop(x + (R(i, 10) - 0.5) * r, y + length + maxR * 0.35, r * 0.22, r * 0.3, 0, i + 700, 0.8);
    }
  } else if (P === "smear" || P === "bloodWipe") {
    const wipe = P === "bloodWipe",
      rr = s * 0.23,
      x0 = 0.5 - s * 0.28,
      y0 = 0.5,
      run = s * (0.55 + spread * 0.25);
    // A broad continuous transfer patch, feathered with tapered striations.
    for (let i = 0; i < Math.round(5 + density * 18); i++) {
      const y = y0 + randNorm(i, 20) * rr * 0.32,
        x = x0 + R(i, 6) * run * 0.42,
        rx = rr * (0.48 + R(i, 2) * 0.58),
        ry = rr * (0.2 + R(i, 3) * 0.35);
      drop(x, y, rx, ry, (R(i, 8) - 0.5) * 0.28, i, 0.43 + R(i, 9) * 0.45, 1.7);
    }
    for (let i = 0; i < Math.round(25 + density * 68); i++) {
      const y = y0 + (R(i, 1) - 0.5) * rr * 1.55,
        x = x0 + R(i, 2) * run * 0.32,
        L = run * (0.3 + detail * 0.22 + R(i, 3) * 0.38),
        w = maxR * (0.09 + R(i, 5) * 0.27);
      c.globalAlpha = A * (0.22 + R(i, 7) * 0.62);
      const gr = c.createLinearGradient(x, y, x + L, y);
      gr.addColorStop(0, color(0.25, 0.9));
      gr.addColorStop(0.47, color(0.34, 0.74));
      gr.addColorStop(1, color(0.5, 0));
      c.beginPath();
      c.moveTo(x, y - w);
      c.quadraticCurveTo(x + L * 0.4, y - w * 0.5, x + L, y + (R(i, 8) - 0.5) * rr * 0.22);
      c.quadraticCurveTo(x + L * 0.35, y + w * 0.4, x, y + w);
      c.closePath();
      c.fillStyle = gr;
      c.fill();
    }
    if (wipe) {
      c.globalCompositeOperation = "destination-out";
      c.globalAlpha = 0.72;
      for (let i = 0; i < Math.round(7 + detail * 15); i++) {
        const y = y0 + (R(i, 3) - 0.5) * rr * 1.05;
        c.lineWidth = maxR * (0.1 + R(i, 5) * 0.23);
        c.strokeStyle = "#000";
        c.beginPath();
        c.moveTo(x0 - 0.02, y);
        c.quadraticCurveTo(x0 + run * 0.42, y + (R(i, 7) - 0.5) * 0.03, x0 + run * 0.95, y);
        c.stroke();
      }
      c.globalCompositeOperation = "source-over";
    }
  } else if (P === "bloodTransfer") {
    // Contact transfer: a connected anatomical silhouette with pressure concentrated
    // on finger pads, thenar/hypothenar muscles and the base of the fingers.
    const N = Math.max(192, Math.min(640, W)),
      hand = createSurfaceCanvas();
    hand.width = hand.height = N;
    const h = hand.getContext("2d", { willReadFrequently: true }),
      unit = s * 0.98,
      fingers = [
        { a: [0.37, 0.57], b: [0.32, 0.15], w: 0.052 },
        { a: [0.49, 0.55], b: [0.48, 0.085], w: 0.056 },
        { a: [0.61, 0.56], b: [0.635, 0.135], w: 0.052 },
        { a: [0.72, 0.59], b: [0.785, 0.259], w: 0.046 },
        { a: [0.35, 0.69], b: [0.13, 0.46], w: 0.064 },
      ];
    const pressure = 0.2 + density * 0.8,
      fan = (spread - 0.5) * 0.16;
    for (let j = 0; j < fingers.length; j++) {
      const k = fingers[j];
      k.b[0] += (j === 4 ? -1 : (j - 1.5) / 1.5) * fan + (R(j, 70) - 0.5) * variation * 0.022;
      k.b[1] += (R(j, 71) - 0.5) * variation * 0.035;
      k.w *= 0.76 + stroke * 0.48;
      k.bend = (R(j, 75) - 0.5) * (0.013 + variation * 0.05);
    }
    h.scale(N, N);
    h.fillStyle = "#fff";
    // Wrist narrows into the heel of the palm; thumb saddle and knuckle scallops
    // are continuous, with distinct thenar and hypothenar sides instead of an oval.
    h.beginPath();
    h.moveTo(0.33, 0.83);
    h.bezierCurveTo(0.27, 0.77, 0.24, 0.67, 0.25, 0.6);
    h.bezierCurveTo(0.25, 0.55, 0.29, 0.53, 0.34, 0.54);
    h.bezierCurveTo(0.39, 0.49, 0.42, 0.51, 0.48, 0.52);
    h.bezierCurveTo(0.56, 0.49, 0.59, 0.51, 0.64, 0.54);
    h.bezierCurveTo(0.71, 0.52, 0.76, 0.55, 0.77, 0.61);
    h.bezierCurveTo(0.82, 0.72, 0.73, 0.83, 0.66, 0.88);
    h.bezierCurveTo(0.59, 0.94, 0.45, 0.92, 0.39, 0.88);
    h.closePath();
    h.fill();
    for (const f of fingers) {
      const [ax, ay] = f.a,
        [bx, by] = f.b,
        dx = bx - ax,
        dy = by - ay,
        L = Math.hypot(dx, dy),
        nx = -dy / L,
        ny = dx / L,
        w = f.w;
      const point = (t, side, width) => {
        const d = w * side * width + f.bend * Math.sin(Math.PI * t);
        return [ax + dx * t + nx * d, ay + dy * t + ny * d];
      };
      h.beginPath();
      h.moveTo(...point(0, -1, 1.12));
      h.bezierCurveTo(...point(0.22, -1, 1.06), ...point(0.52, -1, 0.74), ...point(0.78, -1, 0.85));
      h.bezierCurveTo(...point(0.98, -1, 0.85), ...point(1.075, -1, 0.38), ...point(1.075, 0, 0));
      h.bezierCurveTo(...point(1.075, 1, 0.38), ...point(0.98, 1, 0.85), ...point(0.78, 1, 0.84));
      h.bezierCurveTo(...point(0.52, 1, 0.77), ...point(0.22, 1, 1.04), ...point(0, 1, 1.12));
      h.closePath();
      h.fill();
    }
    const img = h.getImageData(0, 0, N, N),
      data = img.data,
      patch = periodicField(g.seed + 723, 29),
      fine = periodicField(g.seed + 724, 83);
    const gauss = (x, y, cx, cy, sx, sy, angle = 0) => {
      const dx = x - cx,
        dy = y - cy,
        cs = Math.cos(angle),
        sn = Math.sin(angle);
      return Math.exp(-(((dx * cs + dy * sn) / sx) ** 2 + ((dy * cs - dx * sn) / sy) ** 2));
    };
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const id = (y * N + x) * 4;
        if (!data[id + 3]) continue;
        const u = (x + 0.5) / N,
          v = (y + 0.5) / N,
          nu = patch(u, v),
          nf = fine(u, v),
          heel = gauss(u, v, 0.51, 0.854, 0.125, 0.061, -0.05),
          thumb = gauss(u, v, 0.36, 0.72, 0.08, 0.123, -0.55),
          outer = gauss(u, v, 0.69, 0.73, 0.075, 0.14, 0.3),
          knuckle = gauss(u, v, 0.54, 0.57, 0.22, 0.065, 0.05);
        let contact = Math.max(heel * 0.88, thumb * 0.97, outer * 0.9, knuckle * 0.73),
          ridge = 0;
        // The hollow of the palm is lower pressure; the curved crease following the
        // thumb muscle and the transverse palmar creases interrupt its transfer.
        const crease1 = Math.abs(u - (0.445 + 0.45 * (v - 0.63) + 0.58 * (v - 0.73) ** 2)),
          crease2 = Math.abs(v - (0.654 - 0.16 * (u - 0.52) + 0.32 * (u - 0.52) ** 2)),
          crease3 = Math.abs(v - (0.595 + 0.105 * (u - 0.53) + 0.48 * (u - 0.53) ** 2));
        let creases = Math.max(
          (1 - smoothstep(0.002, 0.012, crease1)) * smoothstep(0.58, 0.64, v) * (1 - smoothstep(0.83, 0.88, v)),
          (1 - smoothstep(0.002, 0.01, crease2)) * smoothstep(0.38, 0.45, u) * (1 - smoothstep(0.7, 0.76, u)),
          (1 - smoothstep(0.002, 0.008, crease3)) * smoothstep(0.36, 0.41, u) * (1 - smoothstep(0.72, 0.77, u)),
        );
        for (let j = 0; j < fingers.length; j++) {
          const f = fingers[j],
            dx = f.b[0] - f.a[0],
            dy = f.b[1] - f.a[1],
            L2 = dx * dx + dy * dy,
            t = ((u - f.a[0]) * dx + (v - f.a[1]) * dy) / L2,
            d = (((u - f.a[0]) * -dy + (v - f.a[1]) * dx) / Math.sqrt(L2) - f.bend * Math.sin(Math.PI * t)) / f.w;
          if (t < -0.12 || t > 1.12 || Math.abs(d) > 1.35) continue;
          const pad =
            Math.exp(-d * d * 0.7) *
            (0.48 + 0.4 * Math.exp(-(((t - 0.86) / 0.18) ** 2)) + 0.15 * Math.exp(-(((t - 0.48) / 0.13) ** 2))) *
            (1 - smoothstep(1, 1.1, t));
          const fold =
            j === 4
              ? 1 - smoothstep(0.006, 0.026, Math.abs(t - 0.51 + 0.05 * d * d))
              : 1 -
                smoothstep(
                  0.004,
                  0.024,
                  Math.abs(t - (0.32 + R(j, 81) * 0.07) + 0.068 * d * d + (nu - 0.5) * 0.032),
                ) +
                0.8 *
                  (1 -
                    smoothstep(
                      0.004,
                      0.023,
                      Math.abs(t - (0.65 + R(j, 82) * 0.045) - 0.055 * d * d + (nu - 0.5) * 0.02),
                    ));
          const finger = pad * (1 - clamp(fold * detail * (0.27 + 0.25 * R(j, 83)) * (0.5 + 0.5 * nu), 0, 0.68));
          contact = Math.max(contact, finger);
          // Arcing skin ridge texture, present only at contact pads and resolved at
          // sufficiently high resolution; no drawn circular holes.
          if (t > 0.7 && N >= 256) {
            const q = Math.hypot(d * 0.62, (t - 0.94) * 4.2);
            ridge = Math.max(
              ridge,
              (0.5 + 0.5 * Math.sin(q * 70 + j)) * smoothstep(0.7, 0.86, t) * Math.exp(-d * d * 1.8),
            );
          }
        }
        contact = Math.max(0.065, contact) * (1 - creases * detail * (0.4 + 0.32 * nu));
        const transfer = smoothstep(
          0.045,
          0.77,
          contact + (pressure - 0.53) * 0.34 + (nu - 0.5) * (0.2 + absorb * 0.35),
        );
        const grainLoss = smoothstep(0.45 + pressure * 0.18, 0.88, nf) * absorb * 0.43;
        const alpha = clamp(transfer * (1 - grainLoss) * (1 - ridge * irregularity * 0.22), 0, 1);
        const tone = clamp(0.18 + drying * 0.4 + (1 - transfer) * 0.28 + (nu - 0.5) * 0.25, 0, 1);
        for (let k = 0; k < 3; k++)
          data[id + k] = clamp(mix(base[k], dark[k], tone) + contrast * (nf - 0.5) * 17, 0, 255);
        data[id + 3] *= alpha;
      }
    h.setTransform(1, 0, 0, 1, 0, 0);
    h.putImageData(img, 0, 0);
    c.globalAlpha = A;
    c.drawImage(hand, 0.5 - unit * 0.5, 0.5 - unit * 0.5, unit, unit);
  }
  c.globalAlpha = opacity;
}

// Graffiti lettering is rendered to a paint layer first. Every runoff source
// is sampled from a real downward-facing ink boundary, preserving its color.
function traceMarkerGlyph(ctx, glyph) {
  ctx.beginPath();
  for (const c of glyph.path) {
    if (c[0] === 0) ctx.moveTo(c[1], c[2]);
    else if (c[0] === 1) ctx.lineTo(c[1], c[2]);
    else if (c[0] === 2) ctx.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
    else ctx.closePath();
  }
}
function paintGraffitiDecal(c, g, W, P, p, C, s) {
  const [
      size,
      density,
      breakup,
      opacity,
      spread,
      aspect,
      rotation,
      detail,
      stroke,
      contrast,
      softness,
      offX,
      offY,
      variation,
      runLength,
      buildup,
      overspray,
      letterJitter,
    ] = p,
    R = (i, k) => hash2(i, k, g.seed + 8131),
    N = Math.max(256, Math.min(1024, W)),
    layer = createSurfaceCanvas();
  layer.width = layer.height = N;
  const z = layer.getContext("2d", { willReadFrequently: true }),
    str = (g.decalText || ["CROW", "VOID", "NOISE", "ZERO"][Math.floor(R(4, 4) * 4) % 4]).slice(0, 32),
    marker = P === "graffitiTag",
    throwup = P === "graffitiThrow",
    stencil = P === "stencil",
    wide = s * 0.98,
    letterHeight = s * (0.26 + detail * 0.21),
    baseY = 0.45,
    outline = 0.003 + stroke * 0.025;
  z.lineJoin = "round";
  z.lineCap = "round";
  z.textBaseline = "middle";
  z.textAlign = "center";
  const family = stencil ? "sans-serif" : marker ? "sans-serif" : "sans-serif",
    fontStyle = stencil ? "900" : marker ? "italic 600" : "italic 900";
  z.font = fontStyle + " " + letterHeight * N + "px " + family;
  const chars = Array.from(str),
    metrics = chars.map((ch) =>
      Math.max(
        0.02,
        marker && markerFont?.glyphs[ch]
          ? (markerFont.glyphs[ch].advance / markerFont.capHeight) * letterHeight
          : z.measureText(ch).width / N,
      ),
    ),
    total = metrics.reduce((a, b) => a + b, 0),
    tracking = marker ? 0.012 : throwup ? -0.014 : 0,
    scale = Math.min(1, wide / Math.max(0.001, total + (marker ? tracking * (chars.length - 1) : 0))),
    spacing = tracking * (marker ? scale : 1),
    actual = total * scale + spacing * (chars.length - 1),
    paintHeight = letterHeight * (marker ? scale : 1);
  let cursor = 0.5 - actual / 2;
  const glyphs = chars.map((ch, i) => {
    const w = metrics[i] * scale,
      x = cursor + w / 2;
    cursor += w + spacing;
    return {
      ch,
      i,
      x,
      y: baseY + (stencil ? 0 : (R(i, 3) - 0.5) * letterJitter * (marker ? 0.018 : 0.057)),
      w,
      rot: stencil ? 0 : (R(i, 4) - 0.5) * letterJitter * (marker ? 0.07 : 0.37),
      sy: stencil ? 1 : 1 + (R(i, 5) - 0.5) * letterJitter * (marker ? 0.09 : 0.24),
    };
  });
  function letters(mode, color, dx = 0, dy = 0, width = outline) {
    for (const { ch, i, x, y, w, rot, sy } of glyphs) {
      if (ch === " ") continue;
      z.save();
      z.translate((x + dx) * N, (y + dy) * N);
      z.rotate(rot);
      z.scale(scale, sy * (marker ? scale : 1));
      z.font = fontStyle + " " + letterHeight * N + "px " + family;
      z.fillStyle = color;
      z.strokeStyle = color;
      z.lineWidth = (width * N) / Math.max(0.25, scale);
      if (marker && markerFont?.glyphs[ch]) {
        const glyph = markerFont.glyphs[ch],
          k = (letterHeight * N) / markerFont.capHeight;
        z.translate(0, letterHeight * N * 0.5);
        z.scale(k, -k);
        z.translate(-glyph.advance * 0.5, 0);
        z.lineWidth = (width * N) / (k * Math.max(0.25, scale));
        traceMarkerGlyph(z, glyph);
        if (mode === "stroke") z.stroke();
        else z.fill();
      } else if (mode === "stroke") z.strokeText(ch, 0, 0);
      else z.fillText(ch, 0, 0);
      z.restore();
    }
  }
  const upper = hexRGB(C[0]),
    lower = hexRGB(C[1]),
    shadow = C[2],
    shadowRGB = hexRGB(C[2]);
  const grad = z.createLinearGradient(0, (baseY - letterHeight * 0.48) * N, 0, (baseY + letterHeight * 0.48) * N);
  grad.addColorStop(0, C[0]);
  grad.addColorStop(0.58, C[0]);
  grad.addColorStop(1, C[1]);
  if (throwup) {
    letters("stroke", shadow, 0.016, 0.018, outline * 2.5);
    letters("fill", shadow, 0.016, 0.018);
    letters("stroke", shadow, 0, 0, outline * 2.4);
    letters("stroke", C[1], 0, 0, outline * 1.2);
    letters("fill", grad);
  } else if (marker) {
    letters("fill", C[0]);
    letters("stroke", C[0], 0, 0, 0.0004 + stroke * 0.003);
    if (detail > 0.35) {
      z.strokeStyle = C[0];
      z.lineWidth = (0.0015 + stroke * 0.0025) * N;
      z.beginPath();
      z.moveTo((0.5 - actual * 0.51) * N, (baseY + paintHeight * 0.59) * N);
      z.quadraticCurveTo(
        0.5 * N,
        (baseY + paintHeight * 0.73) * N,
        (0.5 + actual * 0.53) * N,
        (baseY + paintHeight * 0.48) * N,
      );
      z.stroke();
    }
  } else if (stencil) {
    letters("fill", C[0]);
    z.globalCompositeOperation = "destination-out";
    z.fillStyle = "#000";
    for (const { x, w } of glyphs)
      z.fillRect(
        (x - w * 0.06) * N,
        (baseY - letterHeight * 0.65) * N,
        Math.min(w * 0.18, Math.max(0.002, outline * 0.3)) * N,
        letterHeight * 1.3 * N,
      );
    z.globalCompositeOperation = "source-over";
  } else {
    letters("stroke", shadow, 0.008, 0.01, outline * 1.85);
    letters("stroke", shadow, 0, 0, outline * 1.65);
    letters("stroke", C[1], 0, 0, outline * 0.72);
    letters("fill", grad);
  }
  if (g.decalSubtext) {
    z.font = "italic 600 " + s * 0.075 * N + "px sans-serif";
    z.textAlign = "right";
    z.fillStyle = C[1];
    z.fillText(g.decalSubtext, (0.5 + actual * 0.5) * N, (baseY + letterHeight * 0.8) * N, wide * N);
  }
  // Collect the real letter boundary at each x. Only painted source pixels
  // can spawn a runoff trail. Color is sampled from just inside the paint.
  const im = z.getImageData(0, 0, N, N),
    d = im.data,
    mask = new Uint8Array(N * N),
    dist = new Float32Array(N * N);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = d[i * 4 + 3] > 100 ? 1 : 0;
    dist[i] = mask[i] ? 0 : 1e4;
  }
  for (let y = 1; y < N; y++)
    for (let x = 1; x < N; x++) {
      const i = y * N + x;
      dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - N] + 1, dist[i - N - 1] + 1.414);
    }
  for (let y = N - 2; y >= 0; y--)
    for (let x = N - 2; x >= 0; x--) {
      const i = y * N + x;
      dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + N] + 1, dist[i + N + 1] + 1.414);
    }
  const oversprayCanvas = createSurfaceCanvas();
  oversprayCanvas.width = oversprayCanvas.height = N;
  const oz = oversprayCanvas.getContext("2d"),
    out = oz.createImageData(N, N),
    falloff = Math.max(1, N * (0.003 + spread * 0.035) * (stencil ? 1.1 : marker ? 0.45 : 1));
  for (let i = 0; i < mask.length; i++)
    if (!mask[i] && dist[i] <= falloff * 2 && overspray > 0) {
      const x = i % N,
        y = Math.floor(i / N),
        a = Math.exp((-dist[i] / falloff) * 3.2) * overspray * (0.28 + 0.72 * R(x, y + 33));
      if (a < 0.012) continue;
      out.data[i * 4] = upper[0];
      out.data[i * 4 + 1] = upper[1];
      out.data[i * 4 + 2] = upper[2];
      out.data[i * 4 + 3] = Math.round(clamp(a, 0, 1) * 150);
    }
  oz.putImageData(out, 0, 0);
  c.globalAlpha = opacity;
  c.drawImage(oversprayCanvas, 0, 0, 1, 1);
  const candidates = [];
  for (let x = 2; x < N - 2; x += Math.max(1, Math.round(N * 0.006))) {
    // Use each bottom-facing boundary, including internal letter openings.
    for (let y = 2; y < N - 3; y++) {
      const i = y * N + x;
      if (!mask[i] || !mask[i - N]) continue;
      const q0 = i * 4,
        q1 = (i + N) * 4,
        delta = Math.hypot(d[q0] - d[q1], d[q0 + 1] - d[q1 + 1], d[q0 + 2] - d[q1 + 2]),
        colorEdge = mask[i + N] && delta > 43 && y / N > baseY - letterHeight * 0.06,
        isFill =
          Math.hypot(d[q0] - upper[0], d[q0 + 1] - upper[1], d[q0 + 2] - upper[2]) <
          Math.hypot(d[q0] - shadowRGB[0], d[q0 + 1] - shadowRGB[1], d[q0 + 2] - shadowRGB[2]);
      if (mask[i + N] && !(colorEdge && isFill)) continue;
      let thick = 0;
      for (let j = 0; j < Math.round(N * 0.018); j++) {
        if (y - j < 0 || !mask[(y - j) * N + x]) break;
        thick++;
      }
      if (thick < Math.max(2, N * 0.004)) continue;
      const q = (Math.max(0, y - 2) * N + x) * 4;
      candidates.push({
        x: x / N,
        y: y / N,
        col: [d[q], d[q + 1], d[q + 2]],
        score: R(x, y + 77) * (1 + (thick / N) * 12) * ((y / N) * 0.9 + 0.2) * (isFill ? 2.4 : 1),
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  c.globalAlpha = opacity;
  c.drawImage(layer, 0, 0, 1, 1);
  const used = [],
    count = stencil
      ? Math.round(density * 2 * buildup)
      : marker
        ? Math.round(density * 10 * (0.4 + 0.6 * buildup))
        : Math.round(density * 27 * (0.35 + 0.65 * buildup));
  for (const item of candidates) {
    if (used.length >= count) break;
    if (used.some((p) => Math.abs(p.x - item.x) < 0.017 && Math.abs(p.y - item.y) < 0.08)) continue;
    const i = used.length;
    used.push(item);
    const { x, y, col } = item,
      L = Math.min(0.97 - y, (0.012 + runLength * 0.3) * (0.19 + R(i, 6) ** 1.5 * 0.95) * (marker ? 0.78 : 1)),
      w = (0.0024 + buildup * 0.0105) * (0.55 + R(i, 2) * 0.85) * (marker ? 0.85 : 1);
    if (L < 0.004) continue;
    const left = [],
      right = [],
      phase = R(i, 5) * Math.PI * 2,
      steps = 28;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        dx = Math.sin(t * 5 + phase) * Math.sin(t * Math.PI) * w * 0.38 + (R(i, 8) - 0.5) * w * 0.4 * t,
        hw =
          w * (0.68 + 0.32 * Math.sin(t * 8 + phase)) * (1 - t * 0.5) +
          w * 0.33 * Math.exp(-((t - 0.92) ** 2) * 90);
      left.push([x + dx - hw * 0.5, y + L * t]);
      right.push([x + dx + hw * 0.5, y + L * t]);
    }
    const rgb = (d = 0, alpha = 1) =>
      "rgba(" + col.map((v) => Math.round(clamp(v + d, 0, 255))).join(",") + "," + alpha + ")";
    const gr = c.createLinearGradient(x - w, y, x + w, y + L * 0.22);
    gr.addColorStop(0, rgb(-15, 0.84));
    gr.addColorStop(0.5, rgb(7, 0.98));
    gr.addColorStop(1, rgb(-8, 0.77));
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(...left[0]);
    for (const p of left.slice(1)) c.lineTo(...p);
    for (const p of right.reverse()) c.lineTo(...p);
    c.closePath();
    c.fill();
  }
  // Runoff begins inside the sampled pigment and extends over the lower edge.
  c.globalAlpha = opacity;
}

// Distance to actual transparent regions, tile-wrapped. No artificial frame
// at the canvas borders. The two-direction chamfer passes are linear-cost.
function alphaEdgeDistance(data, W, threshold = 24, wrap = true) {
  const d = new Float32Array(W * W);
  let outside = false;
  for (let i = 0; i < d.length; i++) {
    const empty = data[i * 4 + 3] <= threshold;
    d[i] = empty ? 0 : W * 2;
    outside ||= empty;
  }
  if (!outside) return d;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          l = (x + W - 1) % W,
          up = wrap ? (y + W - 1) % W : Math.max(0, y - 1);
        d[i] = Math.min(
          d[i],
          d[y * W + l] + 1,
          d[up * W + x] + 1,
          d[up * W + l] + 1.414,
          d[up * W + ((x + 1) % W)] + 1.414,
        );
      }
    for (let y = W - 1; y >= 0; y--)
      for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x,
          rt = (x + 1) % W,
          dn = wrap ? (y + 1) % W : Math.min(W - 1, y + 1);
        d[i] = Math.min(
          d[i],
          d[y * W + rt] + 1,
          d[dn * W + x] + 1,
          d[dn * W + rt] + 1.414,
          d[dn * W + ((x + W - 1) % W)] + 1.414,
        );
      }
  }
  return d;
}
function makeDecal(g, W) {
  const canvas = createSurfaceCanvas();
  canvas.width = canvas.height = W;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  c.scale(W, W);
  const P = g.surfacePattern || "classic",
    params = detailDefaults("decal").map((v, i) => (g.detail?.[i] ?? v) / 100),
    [
      size,
      density,
      breakup,
      opacity,
      spread,
      aspect,
      rotation,
      detail,
      stroke,
      contrast,
      softness,
      offX,
      offY,
      variation,
    ] = params,
    seed = g.seed,
    R = (i, k) => hash2(i, k, seed + 903),
    C = [g.base, g.alt, g.joint],
    s = 0.18 + size * 0.68,
    span = 0.27 + spread * 0.72,
    A = opacity;
  const rgba = (hex, a) => {
    const [r, g, b] = hexRGB(hex);
    return "rgba(" + r + "," + g + "," + b + "," + clamp(a, 0, 1) + ")";
  };
  const shade = (hex, d) => {
    const col = hexRGB(hex);
    return "rgb(" + col.map((v) => Math.round(clamp(v + d, 0, 255))).join(",") + ")";
  };
  const ellipse = (x, y, rx, ry, color, rot = 0) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, Math.max(0.0005, rx), Math.max(0.0005, ry), rot, 0, Math.PI * 2);
    c.fill();
  };
  const line = (points, width, color) => {
    c.strokeStyle = color;
    c.lineWidth = Math.max(0.0008, width);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.stroke();
  };
  const polygon = (points, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.closePath();
    c.fill();
  };
  const radial = (x, y, r, center, mid, edge) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, center);
    g.addColorStop(0.48, mid);
    g.addColorStop(1, edge);
    return g;
  };
  const irregular = (x, y, rx, ry, color, i, rough = 0.3) => {
    const pts = [];
    for (let j = 0; j < 64; j++) {
      const a = (j / 64) * Math.PI * 2,
        r =
          1 +
          rough * ((R(i, j + 20) - 0.5) * 0.8 + Math.sin(a * 5 + R(i, 9) * 6.28) * 0.25 + Math.sin(a * 11) * 0.13);
      pts.push([x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r]);
    }
    polygon(pts, color);
  };
  const font = (txt, x, y, width, height, color, style = "bold") => {
    c.font = style + " " + Math.max(0.008, height) + "px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(txt, x, y, width);
  };
  const jx = (i, k) => 0.5 + (R(i, k) - 0.5) * s * span,
    jy = (i, k) => 0.5 + (R(i, k) - 0.5) * s * span;
  const wf = 0.003 + stroke * 0.032;
  c.save();
  if (P !== "hazardTile") {
    c.translate(0.5 + (offX - 0.5) * 0.5, 0.5 + (offY - 0.5) * 0.5);
    c.rotate((rotation - 0.5) * Math.PI * 2);
    c.scale(0.6 + aspect * 0.8, 1);
    c.translate(-0.5, -0.5);
  }
  c.globalAlpha = A;
  if (
    [
      "classic",
      "spray",
      "smear",
      "dripping",
      "bloodPool",
      "bloodPerimeter",
      "bloodAbsorb",
      "bloodSpatter",
      "bloodArc",
      "bloodDrops",
      "bloodTrail",
      "bloodWipe",
      "bloodTransfer",
    ].includes(P)
  ) {
    paintBloodDecal(c, g, W, P, params, C, s, span);
  } else if (["graffiti", "graffitiTag", "graffitiThrow", "stencil"].includes(P)) {
    paintGraffitiDecal(c, g, W, P, params, C, s);
  } else if (P === "bullet" || P === "impact") {
    const count = P === "impact" ? 1 : Math.round(2 + density * 12);
    for (let i = 0; i < count; i++) {
      const x = P === "impact" ? 0.5 : jx(i, 1),
        y = P === "impact" ? 0.5 : jy(i, 2),
        r = s * (P === "impact" ? 0.12 : 0.048) * (0.65 + R(i, 4) * 0.55),
        rim = r * (1.3 + detail * 0.8);
      irregular(x, y, rim, rim * 0.9, C[2], i, 0.2 + breakup * 0.5);
      irregular(x, y, r * 1.17, r * 1.1, shade(C[0], 28), i + 80, 0.3);
      irregular(x, y, r * 0.84, r * 0.79, radial(x, y, r, C[1], C[1], C[0]), i + 160, 0.25);
      ellipse(x - r * 0.12, y + r * 0.1, r * 0.52, r * 0.52, C[1]);
      for (let j = 0; j < Math.round(4 + detail * 9); j++) {
        const a = R(i, j + 31) * 6.28,
          L = r * (1.3 + R(i, j + 45) * 2.2 * spread);
        line(
          [
            [x + Math.cos(a) * r, y + Math.sin(a) * r],
            [x + Math.cos(a + 0.1) * L * 0.7, y + Math.sin(a + 0.1) * L * 0.7],
            [x + Math.cos(a) * L, y + Math.sin(a) * L],
          ],
          Math.max(0.001, wf * 0.13),
          C[0],
        );
      }
    }
  } else if (P === "cracks" || P === "fissure") {
    const count = P === "fissure" ? 1 : Math.round(2 + density * 9);
    for (let i = 0; i < count; i++) {
      const ang = P === "fissure" ? -Math.PI / 2 : (i / count) * 6.28 + R(i, 4) * 0.32,
        r = s * (P === "fissure" ? 0.83 : 0.32 + spread * 0.26),
        p0 = P === "fissure" ? [0.5, 0.5 + r * 0.5] : [0.5, 0.5],
        points = [p0],
        segments = Math.round(8 + detail * 10);
      for (let j = 1; j <= segments; j++) {
        const t = j / segments,
          theta = ang + (R(i, j + 40) - 0.5) * breakup * 0.44;
        points.push([p0[0] + Math.cos(theta) * r * t, p0[1] + Math.sin(theta) * r * t]);
      }
      for (let j = 1; j < points.length; j++) {
        const t = j / (points.length - 1),
          w = wf * (P === "fissure" ? 0.75 : 0.38) * (1 - t * 0.75);
        line([points[j - 1], points[j]], w * 2, C[2]);
        line([points[j - 1], points[j]], w, C[1]);
      }
      for (let k = 1; k < segments; k++) {
        if (R(i, k + 200) > detail * density) continue;
        const p = points[k],
          theta = ang + (R(i, k + 90) < 0.5 ? -1 : 1) * (0.35 + R(i, k + 112)),
          L = r * (0.06 + R(i, k + 120) * 0.19);
        line(
          [
            p,
            [p[0] + Math.cos(theta) * L * 0.55, p[1] + Math.sin(theta) * L * 0.55],
            [p[0] + Math.cos(theta + 0.25) * L, p[1] + Math.sin(theta + 0.25) * L],
          ],
          wf * 0.09,
          C[0],
        );
      }
    }
  } else if (P === "oil" || P === "oilDrips") {
    if (P === "oil") {
      const rx = s * 0.42,
        ry = s * 0.26,
        grad = radial(0.49, 0.5, rx, C[1], C[0], C[0]);
      irregular(0.49, 0.5, rx, ry, grad, 1, 0.17 + breakup * 0.38);
      for (let j = 0; j < Math.round(4 + detail * 14); j++) {
        const x = 0.25 + R(j, 3) * s * 0.65,
          y = 0.45 + (R(j, 2) - 0.5) * ry * 1.3,
          L = s * 0.15 * (0.5 + R(j, 6));
        c.globalAlpha = A * (0.1 + contrast * 0.32);
        line(
          [
            [x - L, y],
            [x, y - 0.006],
            [x + L, y + 0.003],
          ],
          0.002 + stroke * 0.007,
          C[2],
        );
      }
      c.globalAlpha = A * 0.75;
      for (let i = 0; i < Math.round(density * 15); i++) {
        const a = R(i, 4) * 6.28,
          d = s * (0.17 + 0.3 * spread * R(i, 5));
        ellipse(
          0.5 + Math.cos(a) * d,
          0.5 + Math.sin(a) * d * 0.67,
          0.004 + R(i, 9) * 0.019,
          0.003 + R(i, 8) * 0.01,
          C[0],
          a,
        );
      }
    } else {
      for (let i = 0; i < Math.round(3 + density * 18); i++) {
        const x = jx(i, 1),
          y = 0.3 + R(i, 2) * 0.16,
          L = s * (0.17 + detail * 0.22 + R(i, 3) * 0.58),
          w = wf * (0.45 + R(i, 4)),
          grad = c.createLinearGradient(x, y, x, y + L);
        grad.addColorStop(0, C[1]);
        grad.addColorStop(0.58, C[0]);
        grad.addColorStop(1, rgba(C[0], 0.1));
        line(
          [
            [x, y],
            [x, y + L * 0.85],
          ],
          w,
          grad,
        );
        ellipse(x, y, w * 1.35, w * 0.65, C[1]);
      }
    }
  } else if (P === "grime" || P === "dust" || P === "scorch" || P === "blast") {
    if (P === "grime" || P === "dust") {
      const count = Math.round(60 + density * 260);
      for (let i = 0; i < count; i++) {
        const x = jx(i, 1),
          y = jy(i, 2),
          d = Math.hypot(x - 0.5, y - 0.5) / (s * 0.48),
          r = (0.003 + R(i, 4) * s * (0.019 + detail * 0.068)) * (P === "dust" ? 0.65 : 1);
        c.globalAlpha = A * clamp((1 - d) * (0.3 + contrast * 0.84) * (0.38 + R(i, 6) * 0.62), 0, 1);
        const col = P === "dust" ? C[2] : C[i % 2];
        ellipse(
          x,
          y,
          r,
          r * (0.55 + R(i, 5) * 0.65),
          radial(x, y, r, col, rgba(col, 0.4), rgba(col, 0)),
          R(i, 8) * 6.28,
        );
      }
    } else {
      const r = s * 0.4,
        g0 = radial(0.5, 0.5, r, C[1], C[0], rgba(C[0], 0));
      irregular(0.5, 0.5, r, r * (P === "blast" ? 0.91 : 0.65), g0, 2, 0.3 + breakup * 0.35);
      if (P === "blast") {
        for (let j = 0; j < Math.round(12 + detail * 30); j++) {
          const a = R(j, 5) * 6.28,
            L = r * (0.4 + R(j, 6) * 0.85),
            w = wf * 0.65;
          const x = 0.5 + Math.cos(a) * L,
            y = 0.5 + Math.sin(a) * L;
          c.globalAlpha = A * (0.2 + R(j, 7) * 0.5);
          polygon(
            [
              [0.5 + Math.sin(a) * w, 0.5 - Math.cos(a) * w],
              [x, y],
              [0.5 - Math.sin(a) * w, 0.5 + Math.cos(a) * w],
            ],
            C[1],
          );
        }
      }
      c.globalAlpha = A * 0.35;
      for (let j = 0; j < Math.round(45 + density * 150); j++) {
        const a = R(j, 3) * 6.28,
          rad = r * Math.sqrt(R(j, 4)),
          x = 0.5 + Math.cos(a) * rad,
          y = 0.5 + Math.sin(a) * rad * 0.8;
        ellipse(x, y, 0.001 + R(j, 6) * 0.008, 0.002, C[2], a);
      }
    }
  } else if (P === "leaks" || P === "rustLeaks") {
    for (let i = 0; i < Math.round(5 + density * 55); i++) {
      const x = jx(i, 1),
        y = 0.5 - s * 0.42 + R(i, 2) * s * 0.17,
        len = s * (0.22 + detail * 0.24 + R(i, 3) * 0.5),
        w = (0.002 + stroke * 0.019) * (0.35 + R(i, 4)),
        grad = c.createLinearGradient(x, y, x, y + len);
      grad.addColorStop(0, rgba(C[0], 0));
      grad.addColorStop(0.1, C[1]);
      grad.addColorStop(0.45, C[0]);
      grad.addColorStop(1, rgba(C[0], 0));
      c.globalAlpha = A * (0.35 + R(i, 5) * 0.6);
      polygon(
        [
          [x - w, y],
          [x + w, y],
          [x + w * 0.45, y + len * 0.55],
          [x + w * 0.1, y + len],
          [x - w * 0.25, y + len * 0.6],
        ],
        grad,
      );
    }
    if (P === "rustLeaks") {
      c.globalAlpha = A;
      for (let i = 0; i < Math.round(2 + density * 5); i++) {
        const x = jx(i, 1),
          y = 0.5 - s * 0.4 + R(i, 2) * 0.04;
        irregular(x, y, 0.012 + s * 0.035, 0.008 + s * 0.018, C[1], i, 0.55);
      }
    }
  } else if (P === "scratches" || P === "paintChips") {
    const N = Math.round(4 + density * 36);
    for (let i = 0; i < N; i++) {
      const x = jx(i, 1),
        y = jy(i, 2),
        l = s * (0.08 + detail * 0.22 + R(i, 3) * 0.4),
        angle = (R(i, 4) - 0.5) * spread * 1.1 - 0.6;
      if (P === "scratches") {
        line(
          [
            [x - Math.cos(angle) * l * 0.5, y - Math.sin(angle) * l * 0.5],
            [x, y],
            [x + Math.cos(angle) * l * 0.5, y + Math.sin(angle) * l * 0.5],
          ],
          wf * 0.16 * (0.5 + R(i, 6)),
          C[2],
        );
        line(
          [
            [x - Math.cos(angle) * l * 0.5, y - Math.sin(angle) * l * 0.5 + 0.003],
            [x + Math.cos(angle) * l * 0.5, y + Math.sin(angle) * l * 0.5 + 0.003],
          ],
          wf * 0.07,
          C[1],
        );
      } else {
        irregular(x, y, l * 0.22, l * 0.14, C[2], i, 0.25 + breakup * 0.5);
        irregular(x, y, l * 0.17, l * 0.1, C[1], i + 33, 0.3 + detail * 0.25);
      }
    }
  } else if (["warning", "hazard", "hazardTile", "arrow", "sign", "metalSign"].includes(P)) {
    const w = s * 0.95,
      h = s * 0.68,
      x = 0.5 - w / 2,
      y = 0.5 - h / 2,
      border = 0.008 + stroke * 0.025,
      bolts = detail > 0.25;
    if (P === "warning") {
      const pts = [
        [0.5, 0.5 - h * 0.57],
        [0.5 + w * 0.49, 0.5 + h * 0.46],
        [0.5 - w * 0.49, 0.5 + h * 0.46],
      ];
      polygon(pts, C[0]);
      line([...pts, pts[0]], border, C[1]);
      line(
        [
          [0.5, 0.5 - h * 0.24],
          [0.5, 0.5 + h * 0.17],
        ],
        border * 1.75,
        C[1],
      );
      ellipse(0.5, 0.5 + h * 0.32, border * 0.78, border * 0.78, C[1]);
    } else if (P === "hazard" || P === "hazardTile") {
      const tile = P === "hazardTile",
        left = tile ? 0 : x,
        length = tile ? 1 : w,
        height = tile ? 0.1 + stroke * 0.65 : h * (0.25 + stroke * 0.67),
        top = 0.5 - height * 0.5 + (tile ? (offY - 0.5) * 0.5 : 0),
        count = Math.max(1, Math.round(2 + density * 15)),
        pitch = length / count,
        ratio = 0.2 + detail * 0.6,
        angle = ((15 + spread * 60) * Math.PI) / 180,
        shift = height / Math.tan(angle);
      c.save();
      c.beginPath();
      c.rect(left, top, length, height);
      c.clip();
      c.fillStyle = C[0];
      c.fillRect(left - 1, top, length + 2, height);
      const start = Math.floor(-Math.abs(shift) / pitch) - 2,
        end = count + Math.ceil(Math.abs(shift) / pitch) + 2;
      for (let i = start; i <= end; i++) {
        const X = left + i * pitch;
        polygon(
          [
            [X, top],
            [X + pitch * ratio, top],
            [X + pitch * ratio - shift, top + height],
            [X - shift, top + height],
          ],
          C[1],
        );
      }
      c.restore();
    } else if (P === "arrow") {
      const shaft = h * (0.05 + stroke * 0.2),
        tip = 0.5 + w * (0.0 + detail * 0.22);
      polygon(
        [
          [x, 0.5 - shaft],
          [tip, 0.5 - shaft],
          [tip, y],
          [x + w, 0.5],
          [tip, y + h],
          [tip, 0.5 + shaft],
          [x, 0.5 + shaft],
        ],
        C[0],
      );
    } else if (P === "sign" || P === "metalSign") {
      c.fillStyle = C[0];
      c.fillRect(x, y, w, h);
      line(
        [
          [x + border, y + border],
          [x + w - border, y + border],
          [x + w - border, y + h - border],
          [x + border, y + h - border],
          [x + border, y + border],
        ],
        border * 0.45,
        C[2],
      );
      c.fillStyle = C[1];
      c.fillRect(x + w * 0.04, y + h * 0.07, w * 0.92, h * 0.36);
      font(g.decalText || "DANGER", 0.5, y + h * 0.25, w * 0.84, h * (0.17 + detail * 0.12), C[2]);
      font(g.decalSubtext || "KEEP OUT", 0.5, y + h * 0.68, w * 0.85, h * 0.2, C[2]);
      if (P === "metalSign" || bolts) {
        for (const X of [x + w * 0.06, x + w * 0.94])
          for (const Y of [y + h * 0.08, y + h * 0.92]) {
            ellipse(X, Y, border * 0.65, border * 0.65, C[2]);
            line(
              [
                [X - border * 0.4, Y],
                [X + border * 0.4, Y],
              ],
              border * 0.15,
              C[1],
            );
          }
      }
    }
  }
  c.restore();
  const data = c.getImageData(0, 0, W, W).data,
    noise = periodicField(seed + 493, Math.max(5, Math.round(6 + variation * 32))),
    edgeDistance = breakup > 0 ? alphaEdgeDistance(data, W) : null;
  // Abrade actual exposed decal edges. Interior texture is pigment variation,
  // not random holes mislabeled as edge wear.
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (data[i + 3]) {
        const a = noise((x + 0.5) / W, (y + 0.5) / W),
          edgeWidth = Math.max(1, W * (0.001 + breakup * 0.027)),
          edgeBand = edgeDistance ? 1 - smoothstep(edgeWidth * 0.22, edgeWidth, edgeDistance[y * W + x]) : 0,
          damage = edgeBand * smoothstep(0.29, 0.79, a) * breakup;
        data[i + 3] *= 1 - damage * (0.36 + softness * 0.6);
        const delta = (P === "hazardTile" ? a - 0.5 : hash2(x, y, seed + 19) - 0.5) * contrast * 18;
        data[i] += delta;
        data[i + 1] += delta;
        data[i + 2] += delta;
      }
    }
  return data;
}
