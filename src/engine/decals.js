"use strict";

// Canvas alpha records contact pressure for large shapes and wipes.
// Drops and narrow trails write directly into the same film thickness grid.
function paintBloodDecal(c, g, W, P, p, s, span, runs, patch) {
  const [, density, breakup, , spread, , , detail, stroke, , , , , variation, satellites, absorb, , irregularity] =
      p,
    R = (i, k) => hash2(i, k, g.seed + 3517),
    tau = Math.PI * 2;
  c.globalAlpha = 1;
  c.fillStyle = "#fff";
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
    if (P === "bloodAbsorb") {
      contour(x, y, rx, ry, angle, i, rough);
      c.globalAlpha = alpha;
      c.fill();
      return;
    }
    patch(x, y, rx, ry, angle, alpha);
    // Surface texture interrupts the advancing rim of larger drops.
    const count = Math.round(rough * irregularity * Math.min(9, ry * 330));
    for (let n = 0; n < count; n++) {
      const a = R(i, 310 + n) * tau,
        d = 0.78 + R(i, 325 + n) * 0.26,
        u = Math.cos(a) * rx * d,
        v = Math.sin(a) * ry * d,
        r = ry * (0.07 + R(i, 340 + n) * 0.14);
      patch(
        x + u * Math.cos(angle) - v * Math.sin(angle),
        y + u * Math.sin(angle) + v * Math.cos(angle),
        r,
        r,
        a,
        alpha * 0.65,
      );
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
  const maxR = s * (0.009 + stroke * 0.047);
  if (P === "bloodPool" || P === "bloodPerimeter" || P === "bloodAbsorb") {
    const pool = P === "bloodPool",
      ring = P === "bloodPerimeter",
      soak = P === "bloodAbsorb",
      rr = s * (pool ? 0.33 : ring ? 0.31 : 0.3);
    if (ring) {
      // A worn residual ring, with a visibly irregular interior rather than a solid splat.
      contour(0.5, 0.5, rr, rr * 0.72, -0.18, 1, 1.4);
      c.globalAlpha = 0.91;
      c.fill();
      c.globalCompositeOperation = "destination-out";
      contour(0.5, 0.5, rr * 0.87, rr * 0.62, -0.18, 1, 1.49);
      c.globalAlpha = 0.88;
      c.fill();
      c.globalCompositeOperation = "source-over";
    } else {
      if (soak) {
        for (let i = 0; i < 64; i++) {
          const x = 0.5 + randNorm(i, 19) * rr * 0.3,
            y = 0.5 + randNorm(i, 22) * rr * 0.28;
          drop(
            x,
            y,
            rr * (0.68 + R(i, 2) * 0.39),
            rr * (0.48 + R(i, 3) * 0.45),
            R(i, 4) * tau,
            i,
            0.033 + R(i, 5) * 0.058,
            1.7,
          );
        }
      } else {
        // One continuous asymmetric perimeter. A pool is not a stack of drops:
        // pigment collects toward the edge without internal concentric rings.
        const cx = 0.49 + (R(31, 1) - 0.5) * rr * 0.25,
          cy = 0.49 + (R(31, 2) - 0.5) * rr * 0.2,
          rx = rr * 1.16,
          ry = rr * 0.8,
          ph = R(31, 6) * tau;
        const puddlePath = (scale) => {
          const pts = [],
            N = 288;
          for (let j = 0; j < N; j++) {
            const a = (j / N) * tau,
              rad =
                1 +
                (0.13 + irregularity * 0.11) * Math.sin(a * 3 + ph) +
                (0.06 + breakup * 0.08) * Math.sin(a * 7 + ph * 1.7) +
                0.045 * Math.sin(a * 13 + ph * 0.6) +
                irregularity *
                  (0.025 * Math.sin(a * 29 - ph) + 0.015 * Math.sin(a * 51 + ph) + 0.036 * (R(j, 404) - 0.5)) +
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
        c.globalAlpha = 0.14 * absorb;
        puddlePath(1 + absorb * 0.1);
        c.fill();
        c.globalAlpha = 1;
        const g0 = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
        g0.addColorStop(0, "white");
        g0.addColorStop(0.72, "rgba(255,255,255,.86)");
        g0.addColorStop(1, "rgba(255,255,255,.56)");
        puddlePath(1);
        c.fillStyle = g0;
        c.fill();
      }
      if (pool)
        for (let i = 0; i < Math.round(satellites * 27); i++) {
          const a = R(i, 407) * tau,
            d = rr * (1.02 + R(i, 408) * spread);
          const r = rr * (0.009 + R(i, 409) ** 2 * 0.056);
          drop(
            0.49 + Math.cos(a) * d * 1.16,
            0.49 + Math.sin(a) * d * 0.8,
            r * (1 + detail * R(i, 410)),
            r,
            a,
            i + 915,
          );
        }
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
      if (!mist && R(i, 15) < satellites * 0.07) smallSat(x, y, r, i + 399, a);
    }
  } else if (P === "bloodDrops" || P === "bloodTrail") {
    const trail = P === "bloodTrail",
      N = Math.round(3 + density * 24);
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N,
        x = trail ? 0.5 + (R(i, 1) - 0.5) * s * 0.2 + Math.sin(t * 5) * s * 0.15 : 0.5 + (R(i, 1) - 0.5) * s * span,
        y = trail ? 0.5 - s * 0.43 + t * s * 0.86 : 0.5 + (R(i, 2) - 0.5) * s * span;
      const r = maxR * (0.21 + R(i, 6) ** 1.6 * 0.92),
        a = R(i, 4) * tau;
      drop(x, y, r * (1 + detail * 0.18 * R(i, 8)), r, a, i, 0.7 + R(i, 9) * 0.3, 1.3);
      if (R(i, 14) < satellites * 0.64) smallSat(x, y, r, i);
    }
  } else if (P === "dripping") {
    const count = Math.round(2 + density * 16);
    for (let i = 0; i < count; i++) {
      const source = Math.floor(i / 2),
        offset = i % 2,
        x =
          0.5 +
          ((source + R(source, 11) * 0.9) / Math.ceil(count / 2) - 0.5) * s * span +
          (R(i, 12) - 0.5) * s * 0.12,
        y = 0.5 - s * (0.18 + R(source, 14) * 0.23) + (R(i, 15) - 0.5) * s * 0.092,
        charge = (offset === 0 ? 0.57 : 0.06) + R(i, 17) ** 2 * 0.71,
        w = maxR * (0.14 + charge * 0.39),
        length = s * charge * (0.1 + detail * 1.14) * (0.41 + R(i, 18) * 0.91);
      runs.push({ x, y, w, length });
      for (let j = 0; j < satellites * 13; j++) {
        const px = x + randNorm(i * 31 + j, 42) * w * 1.59,
          py = y + randNorm(i * 31 + j, 44) * w * 1.09,
          r = w * (0.049 + 0.21 * R(i, j + 102) ** 2);
        drop(px, py, r, r * 1.26, R(i, j) * tau, i * 31 + j, 0.74, 0.85);
      }
    }
  } else if (P === "smear" || P === "bloodWipe") {
    const wipe = P === "bloodWipe",
      run = s * (0.62 + spread * 0.25),
      bend = (wipe ? -0.19 : 0.085) * s;
    // Follow one curved stroke. Bundles lose pigment at different rates.
    for (let i = 0; i < 80 + density * 210; i++) {
      const group = i % 16,
        offset = (R(group, 1) - 0.5) * 0.32 + randNorm(i, 4) * 0.012,
        start = R(i, 7) * 0.18 + Math.abs(offset) * 0.41,
        end = 0.43 + R(group, 8) * 0.36 + R(i, 11) * 0.15 + detail * 0.08,
        width = maxR * (0.045 + R(i, 13) ** 3 * (wipe ? 0.19 : 0.44)),
        x = (t) => 0.5 + (t - 0.5) * run,
        y = (t) => 0.5 + s * offset * (1 - t * 0.38) + bend * (t * t - 0.32) + (R(i, 6) - 0.5) * t * 0.03,
        mid = (start + end) / 2,
        cy = 2 * y(mid) - (y(start) + y(end)) / 2,
        gr = c.createLinearGradient(x(start), 0, x(end), 0);
      gr.addColorStop(0, "rgba(255,255,255,.15)");
      gr.addColorStop(0.12, "rgba(255,255,255,.92)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      c.globalAlpha = 0.32 + R(i, 12) * 0.67;
      c.fillStyle = gr;
      c.beginPath();
      c.moveTo(x(start), y(start) - width);
      c.quadraticCurveTo(x(mid), cy - width * 0.7, x(end), y(end));
      c.quadraticCurveTo(x(mid), cy + width * 0.7, x(start), y(start) + width);
      c.fill();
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
          const finger = pad * (1 - clamp(fold * (0.53 + detail) * (0.8 + 0.29 * R(j, 83)), 0, 0.96));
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
        contact = (0.08 + contact * 0.85) * (1 - creases * (0.47 + detail * 0.5));
        const transfer = smoothstep(
          0.14,
          0.85,
          contact + (pressure - 0.53) * 0.34 + (nu - 0.5) * (0.53 + absorb * 0.48) + (nf - 0.5) * 0.22,
        );
        const grainLoss = smoothstep(0.45 + pressure * 0.18, 0.88, nf) * absorb * 0.43;
        const alpha = clamp(transfer * (1 - grainLoss) * (1 - ridge * irregularity * 0.52), 0, 1);
        data[id + 3] *= alpha;
      }
    h.setTransform(1, 0, 0, 1, 0, 0);
    h.putImageData(img, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(hand, 0.5 - unit * 0.5, 0.5 - unit * 0.5, unit, unit);
  }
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
function paintGraffitiDecal(c, g, W, P, p, C, s, runs) {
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
    N = Math.max(256, Math.min(2048, W)),
    layer = createSurfaceCanvas();
  layer.width = layer.height = N;
  const z = layer.getContext("2d", { willReadFrequently: true }),
    str = (g.decalText || ["CROW", "VOID", "NOISE", "ZERO"][Math.floor(R(4, 4) * 4) % 4]).slice(0, 32),
    marker = P === "graffitiTag",
    throwup = P === "graffitiThrow",
    stencil = P === "stencil",
    wide = s * 0.98,
    letterHeight = s * Math.min(0.26 + detail * 0.21, (stencil ? 1.68 : 3.3) / str.length),
    baseY = stencil || marker ? 0.5 : 0.467,
    gesture = R(
      Array.from(str).reduce((h, ch) => h + ch.codePointAt(0), 0),
      641,
    );
  z.lineJoin = "round";
  z.lineCap = "round";
  z.textBaseline = "middle";
  z.textAlign = "center";
  // Rounded paint strokes for the throw-up alphabet, in local cap units.
  const roundLetters = {
    1: [
      [-0.22, -0.19, 0.08, -0.36],
      [0.08, -0.36, 0.04, 0.36],
    ],
    2: [
      [-0.24, -0.22, 0.14, -0.65, 0.59, -0.17, -0.24, 0.32],
      [-0.24, 0.32, 0.26, 0.36],
    ],
    3: [[-0.2, -0.28, 0.22, -0.57, 0.37, -0.05, -0.06, -0.02, 0.41, -0.03, 0.32, 0.54, -0.24, 0.29]],
    4: [
      [-0.16, -0.34, -0.26, 0.1],
      [-0.26, 0.1, 0.24, 0.07],
      [0.12, -0.25, 0.12, 0.36],
    ],
    5: [
      [0.22, -0.36, -0.19, -0.35],
      [-0.19, -0.35, -0.22, 0.01],
      [-0.22, 0.01, 0.39, -0.26, 0.38, 0.59, -0.23, 0.31],
    ],
    6: [[0.15, -0.38, -0.35, -0.33, -0.37, 0.43, 0.05, 0.34, 0.46, 0.3, 0.26, -0.18, -0.18, 0.03]],
    7: [
      [-0.23, -0.34, 0.26, -0.35],
      [0.26, -0.35, -0.15, 0.36],
    ],
    8: [
      [
        0, 0, -0.36, -0.12, -0.2, -0.4, 0, -0.36, 0.35, -0.32, 0.24, -0.08, 0, 0, -0.4, 0.14, -0.28, 0.34, 0, 0.36,
        0.35, 0.36, 0.34, 0.11, 0, 0,
      ],
    ],
    9: [[-0.15, 0.38, 0.35, 0.33, 0.37, -0.43, -0.05, -0.34, -0.46, -0.3, -0.26, 0.18, 0.18, -0.03]],
    A: [
      [-0.31, 0.35, -0.04, -0.35],
      [0.01, -0.35, 0.3, 0.36],
      [-0.18, 0.12, 0.18, 0.12],
    ],
    B: [
      [-0.23, -0.36, -0.23, 0.36],
      [-0.23, -0.36, 0.36, -0.46, 0.36, -0.03, -0.12, -0.02, 0.45, -0.01, 0.39, 0.43, -0.23, 0.36],
    ],
    C: [[0.24, -0.31, -0.49, -0.65, -0.46, 0.69, 0.25, 0.31]],
    E: [
      [-0.22, -0.35, -0.22, 0.35],
      [-0.22, -0.35, 0.22, -0.36],
      [-0.22, 0, 0.12, -0.02],
      [-0.22, 0.35, 0.24, 0.35],
    ],
    F: [
      [-0.19, -0.35, -0.2, 0.35],
      [-0.19, -0.35, 0.22, -0.36],
      [-0.2, 0, 0.12, -0.02],
    ],
    G: [
      [0.21, -0.32, -0.47, -0.65, -0.53, 0.55, 0.12, 0.35, 0.26, 0.32, 0.26, 0.15, 0.26, 0.04],
      [0.26, 0.04, 0.04, 0.04],
    ],
    H: [
      [-0.24, -0.36, -0.24, 0.36],
      [0.24, -0.36, 0.24, 0.36],
      [-0.23, 0.02, 0.24, -0.03],
    ],
    J: [[0.14, -0.36, 0.14, 0.15, 0.22, 0.63, -0.17, 0.25]],
    K: [
      [-0.24, -0.36, -0.24, 0.36],
      [0.24, -0.36, -0.21, 0.04],
      [-0.12, 0, 0.26, 0.35],
    ],
    L: [
      [-0.2, -0.36, -0.2, 0.36],
      [-0.2, 0.36, 0.21, 0.33],
    ],
    M: [
      [-0.36, 0.36, -0.32, -0.36],
      [-0.32, -0.36, 0, 0.11],
      [0, 0.11, 0.32, -0.36],
      [0.32, -0.36, 0.36, 0.36],
    ],
    N: [
      [-0.25, 0.36, -0.25, -0.36],
      [-0.25, -0.36, 0.25, 0.36],
      [0.25, 0.36, 0.25, -0.36],
    ],
    P: [
      [-0.21, 0.36, -0.21, -0.36],
      [-0.21, -0.36, 0.39, -0.49, 0.38, 0.12, -0.19, 0.09],
    ],
    Q: [
      [0, -0.36, 0.34, -0.36, 0.34, 0.36, 0, 0.36, -0.34, 0.36, -0.34, -0.36, 0, -0.36],
      [0.12, 0.2, 0.3, 0.4],
    ],
    R: [
      [-0.23, 0.36, -0.23, -0.36],
      [-0.23, -0.36, 0.37, -0.49, 0.4, 0.05, -0.12, 0.03],
      [-0.12, 0.03, 0.25, 0.36],
    ],
    S: [[0.2, -0.31, -0.29, -0.57, -0.42, -0.01, 0, -0.01, 0.41, -0.01, 0.35, 0.56, -0.21, 0.31]],
    T: [
      [-0.24, -0.34, 0.24, -0.36],
      [0, -0.32, 0, 0.36],
    ],
    U: [[-0.25, -0.36, -0.38, 0.61, 0.38, 0.61, 0.25, -0.36]],
    W: [
      [-0.46, -0.35, -0.29, 0.35],
      [-0.29, 0.35, 0, -0.16],
      [0, -0.16, 0.29, 0.35],
      [0.29, 0.35, 0.46, -0.35],
    ],
    X: [
      [-0.24, -0.35, 0.24, 0.35],
      [0.24, -0.35, -0.24, 0.35],
    ],
    Y: [
      [-0.25, -0.35, 0, 0.03],
      [0, 0.03, 0.25, -0.35],
      [0, 0.03, 0, 0.35],
    ],
    Z: [
      [-0.23, -0.35, 0.23, -0.35],
      [0.23, -0.35, -0.23, 0.35],
      [-0.23, 0.35, 0.23, 0.35],
    ],
    V: [[-0.32, -0.36, -0.09, 0.34, 0.03, 0.34, 0.32, -0.35]],
    O: [[0, -0.36, 0.34, -0.36, 0.34, 0.36, 0, 0.36, -0.34, 0.36, -0.34, -0.36, 0, -0.36]],
    I: [[0, -0.31, 0, 0.32]],
    D: [
      [-0.23, -0.36, -0.23, 0.36],
      [-0.23, 0.36, 0.45, 0.4, 0.45, -0.36, -0.23, -0.36],
    ],
  };
  roundLetters[0] = roundLetters.O;
  const hollow = P === "graffitiHollow",
    quick = P === "graffitiFlare",
    tag = marker || quick,
    bubble = throwup || hollow,
    piece = !tag && !bubble && !stencil;
  if (tag)
    Object.assign(roundLetters, {
      C: [[0.22, -0.18, 0.47, -0.68, -0.28, -0.39, -0.29, 0.15, -0.31, 0.61, 0.16, 0.27, 0.41, 0.12]],
      R: [
        [-0.21, -0.41, -0.24, 0.45],
        [-0.36, -0.2, 0.32, -0.67, 0.53, -0.23, -0.12, 0.02, -0.03, 0.03, 0.23, 0.23, 0.48, 0.4],
      ],
      E: [[0.32, -0.43, -0.19, -0.39, -0.54, -0.08, 0.04, -0.05, -0.34, 0.08, -0.55, 0.58, 0.35, 0.24]],
      W: [
        [-0.44, -0.42, -0.29, 0.34],
        [-0.29, 0.34, 0.02, -0.25],
        [0.02, -0.25, 0.19, 0.32],
        [0.19, 0.32, 0.56, -0.28, 0.69, -0.62, 0.3, -0.4],
      ],
      F: [
        [-0.1, -0.37, -0.21, 0.41],
        [-0.29, -0.29, 0.46, -0.45],
        [-0.32, 0.07, 0.23, -0.04],
      ],
      J: [
        [-0.25, -0.31, 0.33, -0.4],
        [0.17, -0.35, 0.28, 0.45, 0.16, 0.64, -0.42, 0.12],
      ],
      T: [
        [-0.43, -0.28, 0.44, -0.43],
        [0, -0.3, -0.12, 0.47],
      ],
    });
  const upper = hexRGB(hollow ? C[2] : C[0]),
    shadowRGB = hexRGB(C[2]);
  const chars = Array.from(stencil ? str : str.replace(/[a-z]/g, (ch) => ch.toUpperCase()));
  z.font = "900 " + letterHeight * N + "px sans-serif";
  const widths = chars.map((ch, i) => {
    if (stencil) return Math.max(0.05, z.measureText(ch).width / (letterHeight * N));
    const w = { I: 0.34, W: 1.06, M: 0.94, J: 0.55, L: 0.61, " ": 0.42 }[ch] || 0.76;
    return w * (1 + (R(i, 71) - 0.5) * 0.31 * letterJitter);
  });
  const total = widths.reduce((a, b) => a + b, 0),
    advance = Math.min(wide / (total + (stencil ? 0 : tag ? 0.86 : 0.61)), letterHeight * (tag ? 0.76 : 1)),
    actual = total * advance,
    cap = Math.min(letterHeight, advance * (tag ? 2.15 : 1.72)),
    weight = tag
      ? (quick ? 0.095 : 0.05) + stroke * 0.107
      : bubble
        ? 0.272 + stroke * 0.117
        : 0.148 + stroke * 0.13,
    lean = tag ? 0.22 + 0.25 * R(1, 84) : piece ? 0.24 : 0.065,
    lift = (tag ? -0.17 : -0.045) * letterJitter;
  // Build one seeded set of pen trajectories. The fill, outline and shadow
  // follow the same gestures, with small differences between paint passes.
  let cursor = -total / 2;
  const word = chars.map((ch, i) => {
    const x = cursor + widths[i] / 2;
    cursor += widths[i];
    const a = (R(i, 4) - 0.5) * letterJitter * (tag ? 0.72 : 0.44),
      height = 1 + letterJitter * ((R(i, 5) - 0.5) * 0.48 + (i === 0 ? 0.17 : 0)),
      y = (R(i, 3) - 0.5) * letterJitter * 0.22 + x * lift + Math.sin(x * 1.6) * letterJitter * 0.062;
    const paths = (roundLetters[ch] || []).map((path, j) => {
      const knots = [],
        phase = R(i, 520 + j) * 6.28;
      for (let k = 0; k < path.length; k += 2) {
        const u = path[k],
          v = path[k + 1];
        // Preserve common joints when changing the slant and shape.
        knots.push([
          u - lean * v + letterJitter * (0.062 * Math.sin(v * 7 + i) + 0.043 * Math.sin(5 * u + 4 * v + i)),
          v + letterJitter * 0.07 * Math.sin(6 * u + 5 * v + i),
        ]);
      }
      const samples = [];
      for (let k = 0; k <= 24; k++) {
        const t = k / 24,
          m = knots.length === 2 ? 1 : (knots.length - 1) / 3,
          segment = Math.min(m - 1, Math.floor(t * m)),
          b = t * m - segment,
          h = 1 - b;
        const at = (axis) => {
          if (knots.length === 2) return mix(knots[0][axis], knots[1][axis], t);
          const n = segment * 3;
          return (
            h * h * h * knots[n][axis] +
            3 * b * h * h * knots[n + 1][axis] +
            3 * b * b * h * knots[n + 2][axis] +
            b * b * b * knots[n + 3][axis]
          );
        };
        const wave = Math.sin(Math.PI * t) * letterJitter,
          pressure =
            (1 + (0.12 + 0.16 * variation) * Math.sin(4 * t + phase) + 0.036 * Math.sin(17 * t + phase)) *
            (tag ? 0.66 + 0.59 * Math.sin(Math.PI * t) ** 0.5 : 1);
        samples.push([
          at(0) + wave * (tag ? 0.098 : 0.046) * Math.cos(phase),
          at(1) + wave * (tag ? 0.079 : 0.032) * Math.sin(phase),
          pressure,
        ]);
      }
      return samples;
    });
    return { ch, x, y, a, height, paths, i };
  });
  z.save();
  z.translate(0.5 * N, baseY * N);
  z.scale(advance * N, cap * N);
  if (stencil) {
    z.font = "900 1px sans-serif";
    z.fillStyle = C[0];
    for (const { ch, x } of word) z.fillText(ch, x, 0);
    z.globalCompositeOperation = "destination-out";
    for (const { ch, x } of word)
      if (/[ABDOPQR04689]/i.test(ch)) z.fillRect(x - 0.023, -0.6, 0.024 + stroke * 0.052, 1.2);
  } else {
    const fill = z.createLinearGradient(0, -0.37, 0.12, 0.5);
    fill.addColorStop(0, C[0]);
    fill.addColorStop(piece ? 0.43 : 0.7, C[0]);
    fill.addColorStop(1, C[1]);
    const rim = 0.025 + stroke * 0.068;
    function pass(letter, color, extra, dx = 0, dy = 0, offset = 0) {
      const { ch, x, y, a, height, paths, i } = letter;
      z.save();
      z.translate(x + dx, y + dy);
      z.rotate(a);
      z.scale(1, height);
      z.strokeStyle = z.fillStyle = color;
      if (!paths.length && ch !== " ") {
        z.font = "900 0.94px sans-serif";
        z.lineWidth = Math.max(0.008, extra + 0.036);
        if (extra > 0 || hollow) z.strokeText(ch, 0, 0, 0.68);
        if (!hollow) z.fillText(ch, 0, 0, 0.68);
      }
      for (const path of paths) {
        const points = path.map(([u, v, p], k) => {
          const prev = path[Math.max(0, k - 1)],
            next = path[Math.min(24, k + 1)],
            tx = next[0] - prev[0],
            ty = next[1] - prev[1],
            len = Math.hypot(tx, ty) || 1,
            r = Math.max(0.005, weight * p + extra) * 0.5;
          const extend = piece ? ((k === 0 ? -1 : k === 24 ? 1 : 0) * r * 0.84) / len : 0;
          return [
            u + tx * extend + offset * Math.sin(k * 0.22 + i),
            v + ty * extend + offset * Math.cos(k * 0.17 + i),
            (-ty * r) / len,
            (tx * r) / len,
            r,
          ];
        });
        z.beginPath();
        for (const [u, v, nx, ny] of points) z.lineTo(u + nx, v + ny);
        for (let k = 24; k >= 0; k--) {
          const [u, v, nx, ny] = points[k];
          z.lineTo(u - nx, v - ny);
        }
        z.closePath();
        if (!piece)
          for (const [u, v, , , r] of [points[0], points[24]]) {
            z.moveTo(u + r, v);
            z.arc(u, v, r, 0, Math.PI * 2, true);
          }
        z.fill();
      }
      z.restore();
    }
    if (tag) {
      for (const letter of word) pass(letter, C[0], 0);
      const half = actual / advance / 2;
      z.strokeStyle = C[0];
      z.lineWidth = weight * 0.48;
      z.beginPath();
      z.moveTo(-half - 0.12, 0.64 - half * lift);
      z.bezierCurveTo(
        -half * 0.4,
        0.5 + gesture * 0.4,
        half * 1.45,
        0.28 + half * lift,
        half * 0.88,
        0.5 + half * lift,
      );
      if (gesture < 0.51) z.quadraticCurveTo(half * 0.46, 0.67, 0.12, 0.74);
      else z.lineTo(half * 0.52, 0.42 + half * lift);
      z.stroke();
      if (detail > 0.45) {
        z.lineWidth = weight * 0.34;
        if (gesture < 0.38) {
          z.beginPath();
          z.ellipse(-half * 0.48, -0.78 - half * lift * 0.48, 0.55, 0.104, -0.16, 0, 6.28);
          z.stroke();
        } else if (gesture < 0.74) {
          z.beginPath();
          z.moveTo(-0.47, -0.58);
          z.lineTo(-0.51, -0.83);
          z.lineTo(-0.2, -0.68);
          z.lineTo(0.03, -0.96);
          z.lineTo(0.16, -0.72);
          z.lineTo(0.48, -0.93);
          z.lineTo(0.31, -0.64);
          z.closePath();
          z.stroke();
        }
        for (let i = 0; i < 2; i++) {
          z.beginPath();
          z.moveTo(half + 0.03 + i * 0.15, -0.62 + half * lift);
          z.lineTo(half - 0.06 + i * 0.15, -0.44 + half * lift);
          z.stroke();
        }
      }
    } else {
      if (!hollow) {
        if (piece) for (const letter of word) pass(letter, C[1], rim * 3.6, -0.04, 0.038);
        for (const letter of word) pass(letter, C[2], rim * 1.85, 0.064, 0.077);
      }
      for (const letter of word) {
        pass(letter, C[2], rim * 1.55);
        if (hollow) z.globalCompositeOperation = "destination-out";
        pass(letter, hollow ? "#000" : fill, 0, 0, 0, letterJitter * 0.021);
        z.globalCompositeOperation = "source-over";
      }
      if (!hollow) {
        z.globalCompositeOperation = "source-atop";
        for (let i = 0; i < total * 14; i++) {
          const x = R(i, 304) * total - total / 2;
          z.strokeStyle = R(i, 305) < 0.5 ? "#fff" : C[2];
          z.globalAlpha = 0.03 + R(i, 307) * 0.11;
          z.lineWidth = 0.012 + R(i, 306) * 0.067;
          z.beginPath();
          z.moveTo(x - 0.3, 0.65);
          z.quadraticCurveTo(x, 0.13, x + 0.1, -0.64);
          z.stroke();
        }
        z.globalAlpha = 0.82;
        z.strokeStyle = "#fff9df";
        z.lineWidth = 0.028;
        for (const { x, y, paths } of word)
          if (paths.length) {
            const [u, v] = paths[0].reduce((a, b) => (a[1] < b[1] ? a : b));
            z.beginPath();
            z.moveTo(x + u - 0.117, y + v - 0.026);
            z.quadraticCurveTo(x + u - 0.09, y + v - 0.13, x + u + 0.056, y + v - 0.124);
            z.stroke();
          }
      }
    }
  }
  z.restore();
  if (g.decalSubtext) {
    const signature = Array.from(g.decalSubtext, (ch) => markerFont?.glyphs[ch.toUpperCase()]);
    z.save();
    z.fillStyle = C[1];
    z.translate((0.5 + actual * 0.5) * N, (baseY + cap * 0.76 + 0.04) * N);
    if (!stencil && signature.every(Boolean)) {
      const width = signature.reduce((sum, glyph) => sum + glyph.advance, 0);
      const unit = N * Math.min((s * 0.075) / markerFont.capHeight, wide / Math.max(1, width));
      z.scale(unit, -unit);
      z.translate(-width, 0);
      for (const glyph of signature) {
        traceMarkerGlyph(z, glyph);
        z.fill();
        z.translate(glyph.advance, 0);
      }
    } else {
      z.font = "bold " + s * 0.075 * N + "px sans-serif";
      z.textAlign = "right";
      z.fillText(g.decalSubtext, 0, 0, wide * N);
    }
    z.restore();
  }
  if (!stencil) {
    z.save();
    z.globalCompositeOperation = "destination-over";
    for (let i = 0; i < overspray * 220; i++) {
      const t = R(i, 218) - 0.5;
      z.fillStyle = tag ? C[0] : C[2];
      z.globalAlpha = 0.26 + R(i, 219) * 0.65;
      z.beginPath();
      z.arc(
        (0.5 + actual * t * 1.15) * N,
        (baseY + cap * ((R(i, 217) - 0.5) * 1.44 + t * lift * total)) * N,
        N * cap * (0.0015 + 0.018 * R(i, 220) ** 6),
        0,
        6.29,
      );
      z.fill();
    }
    z.restore();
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
    if (runLength > 0 && buildup > 0) runs.push({ x, y: y - 0.002, length: L, w, col });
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
// Sample deposits in decal space. Shared boundaries drive pigment, cutout,
// physical depth and finish, even when the user rotates or stretches the mark.
function weatherDecal(g, W, P, p, finish) {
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
  ] = p;
  const seed = g.seed,
    rand = (i, j) => hash2(i, j, seed + 903 + P.length * 37),
    colors = [g.base, g.alt, g.joint].map(hexRGB),
    scale = 0.18 + size * 0.68,
    angle = (rotation - 0.5) * 2 * Math.PI,
    cs = Math.cos(angle),
    sn = Math.sin(angle),
    aa = 0.75 / (W * scale),
    coarse = periodicField(seed + 55, 5),
    mid = periodicField(seed + 56, 14),
    fine = periodicField(seed + 57, Math.round(34 + 80 * variation)),
    grit = periodicField(seed + 58, 173),
    flow = periodicField(seed + 59, 43, 5),
    data = new Uint8ClampedArray(W * W * 4),
    runoff = ["leaks", "oilDrips", "rustLeaks"].includes(P),
    impact = P === "impact" || P === "bullet",
    blast = P === "blast",
    oil = P === "oil",
    dust = P === "dust";
  // Vary the spacing and length within each source of runoff.
  const sites = [];
  if (runoff) {
    const count = Math.round(2 + 9 * density);
    for (let i = 0; i < count; i++) {
      const center = ((i + rand(i, 1) * 0.74) / count - 0.5) * (0.4 + spread * 0.78);
      for (let j = 0; j <= Math.round(3 * detail); j++) {
        const id = i * 9 + j;
        sites.push([
          center + (rand(id, 4) - 0.5) * 0.076,
          -0.4 + rand(i, 8) * 0.22 + rand(id, 5) * 0.045,
          (0.18 + rand(id, 7) ** 1.5 * 0.73) * (j ? 0.74 : 1),
          (0.002 + stroke * (P === "oilDrips" ? 0.012 : 0.021)) * (0.38 + rand(id, 3)) * (j ? 0.55 : 1),
        ]);
      }
    }
  } else if (impact) {
    const single = P === "impact";
    for (let i = 0; i < (single ? 1 : Math.round(2 + density * 10)); i++) {
      let x = 0,
        y = 0;
      if (!single) {
        const reach = 0.19 + spread * 0.56;
        for (let j = 0; j < 24; j++) {
          x = (rand(i, 50 + j) + rand(i, 83 + j) - 1) * reach;
          y = (rand(i, 110 + j) + rand(i, 140 + j) - 1) * reach - x * 0.27;
          if (sites.every(([u, v]) => Math.hypot(x - u, y - v) > 0.135 - j * 0.003)) break;
        }
      }
      sites.push([x, y, (single ? 0.32 : 0.074) * (0.73 + rand(i, 4) * 0.47)]);
    }
  }
  for (let y = 0; y < W; y++) {
    const dy = ((y + 0.5) / W - 0.5 - (offY - 0.5) * 0.5) / scale;
    for (let x = 0; x < W; x++) {
      const k = y * W + x,
        dx = ((x + 0.5) / W - 0.5 - (offX - 0.5) * 0.5) / scale,
        u = (dx * cs + dy * sn) / (0.6 + aspect * 0.8),
        v = dy * cs - dx * sn;
      if (Math.abs(u) > 0.82 || Math.abs(v) > 0.8) continue;
      const a = coarse(u, v) - 0.5,
        b = mid(u + a * 0.064, v) - 0.5,
        f = fine(u, v) - 0.5,
        q = grit(u, v) - 0.5,
        grain = hash2(x, y, seed + 736) - 0.5,
        noise = a * 0.56 + b * 0.27 + f * 0.12 + q * 0.05,
        radius = Math.hypot(u / (0.69 + spread * 0.65), v),
        fade = 1 - smoothstep(0.4, 0.64, radius);
      let alpha = 0,
        tone = 0,
        accent = 0,
        light = 0,
        depth = 0,
        rough = 0.88,
        sheen = 0;
      if (runoff) {
        const drift = ((flow(u, v) - 0.5) * 0.036 + b * 0.013 + f * 0.005) * (0.44 + breakup),
          porosity = clamp(0.69 + noise * 1.4 + f * 0.39 + q * 0.43, 0, 1);
        let body = 0,
          halo = 0,
          bead = 0;
        for (const [cx, cy, length, width] of sites) {
          if (Math.abs(u - cx) > width * 9 + 0.04) continue;
          const t = (v - cy) / length;
          if (t < -0.6 || t > 1.2) continue;
          const d = Math.abs(u - cx + drift * (0.4 + t)),
            w = width * (1.38 - t + f * 0.35 + a * 0.56),
            tail = (t - 1) * length,
            head = -t * length - width * (0.85 + b + f) + d * 0.53;
          const source = 1 - smoothstep(width, width * 3 + aa, Math.hypot(d, t * length * 1.36));
          body = Math.max(body, source);
          body = Math.max(
            body,
            (1 - smoothstep(-aa, aa + w * softness, Math.max(d - w, head, tail))) * (1 - 0.52 * t),
          );
          halo = Math.max(halo, (1 - smoothstep(0, width * 9, Math.max(d, head, tail))) * (1 - t * 0.75));
          bead = Math.max(bead, 1 - smoothstep(width * 0.45, width + aa, Math.hypot(d, tail)));
        }
        const rust = P === "rustLeaks",
          wet = P === "oilDrips";
        const sediment = wet
          ? body * 0.92 + bead + halo * 0.19
          : (halo * (rust ? 1.05 : 0.72) + body * 0.49 + bead * 0.4) * porosity;
        alpha = sediment * (wet ? 1 : 0.84 + q * 0.27);
        tone = clamp(body * 0.92 + noise + (wet ? 0.38 : 0), 0, 1);
        accent = clamp((halo - body) * 0.7 + f * 0.48 + bead * 0.28, 0, 1);
        depth = (rust ? 0.076 : 0.026) * (body + q * 0.33) + bead * 0.043;
        rough = rust ? 0.86 - 0.12 * body : wet ? 0.16 : 0.78 - body * 0.44;
      } else if (impact) {
        let r = 100,
          theta = 0;
        for (const [cx, cy, size] of sites) {
          const d = Math.hypot(u - cx, (v - cy) * 1.08) / size;
          if (d < r) {
            r = d;
            theta = Math.atan2(v - cy, u - cx);
          }
        }
        if (r > 1.9) continue;
        const facet = mid(Math.cos(theta) * 0.23, Math.sin(theta) * 0.23) - 0.5,
          d = r * (1 + facet * 0.38) + (b * 0.23 + f * 0.26 + q * 0.2) * (0.54 + breakup),
          pit = 1 - smoothstep(0.19 + stroke * 0.23, 0.48 + stroke * 0.31, d),
          rim = 1 - smoothstep(0.01, 0.22, Math.abs(d - 0.64)),
          flake = smoothstep(0.32, 0.46, f + q * 0.61 + b * 0.38);
        alpha = Math.max(
          1 - smoothstep(0.7, 0.95 + softness * 0.25, d + noise * 0.38),
          flake * detail * (1 - smoothstep(0.92, 1.62, d)),
        );
        tone = pit;
        accent = clamp((1 - pit) * (rim * 0.62 + 0.19 + facet * 0.4 + f * 0.54), 0, 1);
        light = (1 - pit) * (q * 72 + facet * 35 - Math.sin(theta + 0.68) * rim * 30);
        depth = -0.41 * pit - 0.12 * (1 - smoothstep(0.44, 0.96, d)) + rim * (0.11 + f * 0.12) + q * 0.035;
        rough = 0.91 - rim * 0.29;
      } else if (oil) {
        const d =
            Math.hypot(u + b * 0.12, (v + a * 0.21) * 1.63) +
            noise * (0.38 + breakup * 0.41) -
            0.27 -
            density * 0.21,
          pool = (1 - smoothstep(-aa, aa, d)) * fade,
          ring = 1 - smoothstep(0, 0.02 + stroke * 0.017, Math.abs(d));
        alpha = Math.max(pool, (1 - smoothstep(0, 0.065, d)) * 0.32 * fade);
        tone = clamp(0.88 + d * 0.85 + b * 0.5, 0, 1);
        accent = ring * 0.49 + smoothstep(0.02, 0.22, a) * 0.15;
        sheen = detail * (1 - smoothstep(0.02, 0.24, Math.abs(d))) * 27;
        light = ring * 9;
        depth = 0.024 + ring * 0.012;
        rough = 0.1 + ring * 0.15 + 0.13 * (1 - pool);
      } else if (P === "blast" || P === "scorch") {
        const theta = Math.atan2(v, u) + b * 0.14 + f * 0.041,
          ray = fine(Math.cos(theta) * 0.21, Math.sin(theta) * 0.21) - 0.5,
          dist = Math.hypot(u, v * (blast ? 1.07 : 1.36)) * (1 + (blast ? ray * 0.46 + a * 0.41 : b * 0.23)),
          soot = 1 - smoothstep(0.045, 0.37 + spread * 0.24, dist + noise * (0.19 + breakup * 0.43));
        alpha = fade * (soot * (0.57 + density * 0.77) + (q * 0.25 + f * 0.34) * Math.sqrt(soot));
        tone = smoothstep(0.15, 0.81, soot + b * 0.31);
        accent = (1 - soot) * 0.44 + smoothstep(0.3, 0.5, q) * detail * 0.2;
        depth = (q * 0.027 - soot * 0.048) * (0.4 + detail);
        rough = 0.96;
      } else {
        const bed = 1 - smoothstep(0.04, 0.54, radius + noise * (0.28 + breakup * 0.49)),
          deposit = bed * (0.4 + density * 0.68) - b * 0.32 + f * 0.39 + q * 0.32,
          chips = P === "paintChips",
          edge = bed * 0.74 - b * 0.71 + f * 0.29 + q * 0.18 - (0.67 - density * 0.32);
        if (chips) {
          alpha = smoothstep(-aa * 4, aa * 4 + 0.039, edge) * fade;
          accent = 1 - smoothstep(0.01, 0.13, edge);
          tone = smoothstep(0.08, 0.35, edge);
          depth = accent * 0.065 - tone * 0.13;
          rough = 0.82 - tone * 0.29;
        } else {
          alpha = fade * smoothstep(0.13, 0.86, deposit + grain * detail * 0.26) * (dust ? 0.67 : 0.94);
          tone = clamp(deposit + a * 0.67, 0, 1);
          accent = clamp((dust ? 0.67 : 0.18) + q * 0.78 + f * 0.45, 0, 1);
          depth = (0.024 + f * 0.034 + q * 0.024) * (0.4 + detail);
        }
      }
      if (!(alpha > 0)) continue;
      const i = k * 4;
      for (let j = 0; j < 3; j++)
        data[i + j] =
          mix(mix(colors[0][j], colors[1][j], tone), colors[2][j], accent) +
          (light + grain * 14 + q * 12) * contrast +
          (sheen ? sheen * Math.cos(radius * 61 + a * 8 + j * 2.1) : 0);
      data[i + 3] = Math.round(255 * opacity * clamp(alpha, 0, 1));
      finish.depth[k] = depth;
      finish.rough[k] = rough;
    }
  }
  return data;
}
// Print and transfer marks in local object space. Keep wear attached to the mark
// when it is moved, stretched or rotated.
function paintStreetDecal(c, g, P, p, C, s) {
  const [, density, breakup, , spread, , , detail, stroke] = p,
    rand = (i, k) => hash2(i, k, g.seed + 431),
    [ink, accent, dark] = C;
  c.save();
  c.translate(0.5, 0.5);
  c.scale(s, s);
  function shape(points, color = ink) {
    c.fillStyle = color;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fill();
  }
  function rect(x, y, w, h, color = ink) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function type(text, y, w, h, color) {
    c.font = "900 " + h + "px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(text, 0, y, w);
  }
  if (P === "bootPrint") {
    // Separate curved forefoot, arch and heel with clipped lug rows.
    c.beginPath();
    c.moveTo(-0.154, -0.29);
    c.bezierCurveTo(-0.146, -0.57, 0.171, -0.53, 0.184, -0.23);
    c.bezierCurveTo(0.2, -0.07, 0.091, 0.071, 0.129, 0.27);
    c.bezierCurveTo(0.176, 0.54, -0.165, 0.53, -0.143, 0.29);
    c.bezierCurveTo(-0.103, 0.03, -0.19, -0.03, -0.154, -0.29);
    c.clip();
    const gap = 1 / Math.round(8 + 12 * density),
      w = gap * (0.32 + 0.51 * stroke);
    for (let y = -0.5; y < 0.51; y += gap) {
      if (y > 0.069 && y < 0.17) continue;
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0, y);
        c.scale(side, y < 0.1 ? 1 : -1);
        const dx = 0.076 + 0.042 * spread;
        shape([
          [0.008, 0.03],
          [dx - 0.012, -0.017],
          [dx - 0.012, w - 0.017],
          [0.008, w + 0.03],
        ]);
        shape([
          [dx, 0.003],
          [dx + 0.023, -0.017],
          [0.21, -0.017],
          [0.21, w],
          [dx, w],
        ]);
        if (detail > 0.15) rect(dx + 0.017, w * 0.28, 0.091, 0.009 * detail, accent);
        c.restore();
      }
    }
    rect(-0.137, 0.078, 0.062, 0.1, dark);
    rect(-0.084, 0.106, 0.046, 0.045, accent);
  } else if (P === "tireTrack") {
    const pitch = 1 / Math.round(7 + density * 17),
      w = pitch * (0.4 + stroke * 0.48),
      lanes = 2 + Math.round(spread * 3),
      dx = 0.43 / lanes;
    for (let j = 0; j < lanes; j++) {
      const x = (j - lanes / 2) * dx,
        dir = j < lanes / 2 ? -1 : 1;
      for (let i = 0; i < 1 / pitch; i++) {
        const y = -0.46 + i * pitch * 0.9 + rand(j, 3) * pitch * 0.33;
        c.save();
        c.translate(x, y);
        c.transform(1, dir * 0.23, 0, 1, 0, 0);
        shape([
          [0.004, 0],
          [dx * 0.58, 0],
          [dx * 0.67, w * 0.21],
          [dx - 0.005, w * 0.21],
          [dx - 0.005, w],
          [0.004, w],
        ]);
        for (let k = 1; k <= detail * 5; k++)
          rect(0.01, (w * k) / (1 + Math.floor(detail * 5)), dx * 0.6, 0.002, accent);
        c.restore();
      }
    }
  } else if (P === "cupRing") {
    const r = 0.26 + spread * 0.14;
    for (let i = 0; i < 3 + density * 16; i++) {
      const angle = rand(i, 7) * 6.28;
      c.globalAlpha = p[3] * (0.09 + 0.29 * rand(i, 9));
      c.beginPath();
      c.arc(
        0.012 * rand(i, 10),
        0.013 * rand(i, 12),
        r + (rand(i, 3) - 0.5) * 0.044,
        angle,
        angle + 0.34 + rand(i, 4) * 4,
      );
      c.strokeStyle = i % 3 ? ink : dark;
      c.lineWidth = 0.006 + stroke * 0.063 * rand(i, 5);
      c.stroke();
    }
    for (let j = 0; j < detail * 62; j++) {
      const t = rand(j, 34) * 6.28,
        d = r + 0.02 + rand(j, 35) ** 2 * 0.11;
      c.beginPath();
      c.arc(d * Math.cos(t), d * Math.sin(t), 0.002 + 0.022 * rand(j, 36) ** 4, 0, 6.29);
      c.fillStyle = j % 2 ? accent : ink;
      c.fill();
    }
  } else if (P === "roller") {
    const count = 1 + Math.round(density * 4),
      height = 0.18 + 0.22 * stroke;
    for (let i = 0; i < count; i++) {
      c.save();
      c.translate(0, (i - (count - 1) / 2) * (0.08 + spread * 0.09));
      c.rotate((rand(i, 51) - 0.5) * 0.34);
      const start = -0.43 + rand(i, 31) * 0.14,
        end = 0.43 - rand(i, 41) * 0.12;
      for (let j = 0; j < 170; j++) {
        const left = start + rand(j, i + 230) * 0.029,
          length = end - left + rand(j, i + 12) * 0.023;
        c.globalAlpha = p[3] * (0.42 + rand(j, 50) * 0.51);
        rect(left, (j / 170 - 0.5) * height, length, height / 145, rand(j, 17) < detail * 0.21 ? accent : ink);
      }
      c.restore();
    }
  } else if (P === "poster") {
    // Torn paper edge from a hierarchy of correlated fibres.
    const tear = periodicField(g.seed + 91, 13);
    c.beginPath();
    c.moveTo(-0.324, -0.456);
    c.lineTo(0.324, -0.456);
    for (let i = 200; i >= 0; i--) {
      const t = i / 200;
      c.lineTo((t - 0.5) * 0.648, 0.45 - breakup * (0.24 * t + 0.17 * tear(t, 0.4) + rand(i, 6) * 0.044));
    }
    c.closePath();
    c.clip();
    rect(-0.33, -0.46, 0.66, 0.92);
    rect(-0.3, -0.43, 0.6, 0.692, dark);
    type(g.decalText || "STATIC", -0.363, 0.56, 0.124, ink);
    c.save();
    c.beginPath();
    c.rect(-0.291, -0.284, 0.582, 0.447);
    c.clip();
    c.fillStyle = accent;
    c.beginPath();
    c.arc(0.045, -0.092, 0.105 + spread * 0.088, 0, 6.29);
    c.fill();
    const lines = 12 + Math.round(density * 40);
    for (let i = 0; i < lines; i++) {
      c.beginPath();
      for (let j = 0; j <= 85; j++) {
        const x = j / 85 - 0.5,
          y = i / lines;
        c.lineTo(
          x * 0.6,
          0.182 - y * 0.24 - (0.08 + detail * 0.23) * Math.exp(-x * x * 24) * (0.3 + tear(x * 0.59, y * 0.3)),
        );
      }
      c.strokeStyle = ink;
      c.lineWidth = 0.001 + stroke * 0.006;
      c.stroke();
    }
    c.restore();
    type(g.decalSubtext || "LIVE   /   08.24", 0.214, 0.55, 0.065, ink);
    for (let i = 0; i < 4; i++) rect(-0.293, 0.287 + i * 0.017, 0.57 * rand(i, 82), 0.008, dark);
  } else {
    const h = 0.23 + spread * 0.12;
    rect(-0.414, -h / 2, 0.828, h);
    rect(-0.397, -h / 2 + 0.016, 0.794, h * 0.27, accent);
    type(g.decalText || "PROPERTY ID", -h * 0.36 + 0.017, 0.73, h * 0.245, ink);
    for (let x = -0.37, i = 0; x < 0.368; i++) {
      const w = (0.004 + rand(i, 81) ** 2 * 0.024) * (1.2 - density * 0.8);
      rect(x, -h * 0.16 + 0.01, w, h * (0.19 + detail * 0.18), dark);
      x += w + 0.004 + (1 - stroke) * 0.009;
    }
    type(g.decalSubtext || "A  00318  09", h * 0.34, 0.72, h * 0.208, dark);
  }
  c.restore();
}

// Accumulate overlapping contact patches before shading. The shared contour
// lets adjacent deposits merge without drawing rims inside the wet stain.
function bloodPatch(W, transform, g, p, depth) {
  const absorb = p[15],
    irregularity = p[17];
  const warpX = periodicField(g.seed + 751, 88),
    warpY = periodicField(g.seed + 752, 96);
  const m = transform,
    inv = m.inverse(),
    scale = Math.hypot(m.a, m.b);
  function patch(x, y, rx, ry, a, mass) {
    const cx = m.a * x + m.c * y + m.e,
      cy = m.b * x + m.d * y + m.f,
      limit = Math.ceil(Math.max(rx, ry) * Math.max(W, scale) * 1.4 + 1),
      cs = Math.cos(a),
      sn = Math.sin(a),
      ux = (inv.a * cs + inv.b * sn) / rx,
      uy = (inv.c * cs + inv.d * sn) / rx,
      vx = (inv.b * cs - inv.a * sn) / ry,
      vy = (inv.d * cs - inv.c * sn) / ry;
    // Give subpixel mist a finite footprint with proportional coverage.
    const warp = W * Math.min(0.008, ry * 0.59) * irregularity * (0.54 + absorb);
    const blur = 0.32 / (W * Math.min(rx, ry)),
      extent = 1 + blur * blur;
    for (let j = Math.max(0, Math.floor(cy - limit)); j < Math.min(W, cy + limit); j++) {
      const dy = j + 0.5 - cy;
      for (let i = Math.max(0, Math.floor(cx - limit)); i < Math.min(W, cx + limit); i++) {
        const dx = i + 0.5 - cx + warp * (warpX(i / W, j / W) - 0.5),
          sy = dy + warp * (warpY(i / W, j / W) - 0.5),
          u = ux * dx + uy * sy,
          v = vx * dx + vy * sy,
          t = 1 - (u * u + v * v) / extent;
        if (t > 0) depth[j * W + i] += (mass * t * t) / extent;
      }
    }
  }
  return patch;
}

function depositSplatter(g, p, patch) {
  const [size, density, , , spread, , , , stroke, , , , , variation, satellites, , , irregularity] = p;
  const rand = (i, k) => hash2(i, k, g.seed + 8165);
  const radius = (0.18 + size * 0.68) * 0.16,
    tau = 2 * Math.PI;
  // Model a group of overlapping drops. Smaller drops retain a rounder
  // footprint. Neighboring contacts share one liquid field.
  const axis = rand(1, 22) * tau,
    ca = Math.cos(axis),
    sa = Math.sin(axis);
  const spacing = 0.4 + 0.9 * variation;
  function deposit(id, x, y, r, angle, elongation) {
    const length = r * elongation;
    patch(x, y, length, r, angle, 1.23);
    const count = Math.round((4 + rand(id, 90) * 13) * irregularity * Math.min(1, r * 40));
    for (let n = 0; n < count; n++) {
      const k = id * 53 + n,
        a = rand(k, 220) * tau,
        u = Math.cos(a),
        v = Math.sin(a);
      const d = 0.73 + rand(k, 221) ** 2 * 0.48;
      const w = r * (0.04 + rand(k, 222) ** 2 * 0.19);
      patch(
        x + d * (u * length * Math.cos(angle) - v * r * Math.sin(angle)),
        y + d * (u * length * Math.sin(angle) + v * r * Math.cos(angle)),
        w,
        w,
        a,
        0.6,
      );
    }
  }
  deposit(0, 0.5, 0.49, radius * 0.62, axis, 1 + 0.63 * p[7]);
  for (let i = 1; i <= Math.round(4 + density * 14); i++) {
    const t = (rand(i, 1) - 0.48) * 2.9 * spacing,
      lateral = (rand(i, 2) + rand(i, 3) - 1) * spacing * 1.45;
    const x = 0.5 + radius * (t * ca - lateral * sa),
      y = 0.49 + radius * (t * sa + lateral * ca);
    const r = radius * (0.055 + rand(i, 4) ** 2.2 * (0.29 + stroke * 0.42));
    deposit(i, x, y, r, axis + (rand(i, 5) - 0.5) * 1.3, 1 + p[7] * rand(i, 6) * 1.65);
  }
  // Detached beads land in loose groups around independent centres.
  for (let i = 0; i < Math.round(10 + 32 * density); i++) {
    const a = rand(i, 17) * tau,
      d = radius * (0.56 + rand(i, 18) ** 1.7 * (1 + spread * 4));
    const x = 0.5 + d * Math.cos(a) + ca * radius * 0.54,
      y = 0.49 + d * Math.sin(a) + sa * radius * 0.54;
    const r = radius * (0.024 + rand(i, 19) ** 2 * (0.075 + 0.24 * stroke));
    const angle = axis + (rand(i, 20) - 0.5) * 2.8;
    deposit(i + 80, x, y, r, angle, 1 + p[7] * rand(i, 21) * 1.5);
    for (let j = 0; j < Math.round(satellites * (4 + rand(i, 23) * 36)); j++) {
      const k = i * 64 + j + 2000,
        u = (rand(k, 24) + rand(k, 25) - 0.8) * radius * (0.31 + spread * 1.58),
        v = (rand(k, 26) + rand(k, 27) - 1) * radius * (0.15 + variation * 0.68),
        rad = radius * (0.007 + rand(k, 28) ** 3 * (0.027 + stroke * 0.082));
      patch(
        x + u * Math.cos(angle) - v * Math.sin(angle),
        y + u * Math.sin(angle) + v * Math.cos(angle),
        rad * (1 + rand(k, 29) * p[7]),
        rad,
        angle,
        0.96,
      );
    }
  }
}

// All blood layouts share this liquid pass. Alpha is applied only at output
// so lowering opacity doesn't change which drops touch or merge.
function settleBlood(data, W, g, p, depth, P, transform) {
  const [, , breakup, opacity, , , , , , contrast, softness, , , , , absorb, , irregularity] = p;
  const base = hexRGB(g.base),
    dark = hexRGB(g.alt),
    rim = hexRGB(g.joint);
  const wipe = P === "bloodWipe",
    drag = wipe || P === "smear",
    contact = P === "bloodTransfer",
    ring = P === "bloodPerimeter",
    pool = P === "bloodPool",
    soak = P === "bloodAbsorb";
  const inv = transform.inverse();
  // Level the film by exchanging equal and opposite amounts between
  // adjacent wet cells. Dry cells resist advances across rough patches.
  const grain = periodicField(g.seed + 86, 205),
    flow = periodicField(g.seed + 87, 58);
  const pin = new Uint8Array(depth.length),
    change = new Float32Array(depth.length);
  let left = W,
    right = 0,
    top = W,
    bottom = 0;
  for (let k = 0; k < depth.length; k++) {
    const pressure = data[4 * k + 3] / 255;
    if (pressure) {
      let mass = pressure;
      if (drag) {
        const t = clamp((k % W) * inv.a + Math.floor(k / W) * inv.c + inv.e, 0, 1);
        mass *= Math.exp(-t * (wipe ? 2.5 : 1.55)) * (wipe ? 0.58 : 1.22);
      } else if (contact) mass *= 0.52 * pressure + 0.07;
      else if (pool) mass *= 0.96 + 0.18 * flow((k % W) / W, Math.floor(k / W) / W);
      else if (ring) mass *= 0.32 + 0.91 * flow((k % W) / W, Math.floor(k / W) / W);
      else if (soak) mass *= 0.6;
      depth[k] += mass;
      data[4 * k + 3] = 0;
    }
    if (!depth[k]) continue;
    const x = k % W,
      y = Math.floor(k / W);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    depth[k] = Math.min(depth[k], 1.55);
  }
  // Diffusion distance grows with the square root of the number of passes.
  const duration = Math.min(14, (contact || drag ? 0.55 : soak ? 11 : pool ? 7 : 4) * (W / 512) ** 2);
  const steps = Math.ceil(duration);
  left = Math.max(0, left - steps);
  right = Math.min(W - 1, right + steps);
  top = Math.max(0, top - steps);
  bottom = Math.min(W - 1, bottom + steps);
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const u = x / W,
        v = y / W;
      pin[y * W + x] = 255 * (0.52 * grain(u, v) + 0.48 * flow(u, v));
    }
  function exchange(i, j) {
    const diff = depth[i] - depth[j] + (P === "dripping" && j - i === W ? depth[i] * 0.18 : 0);
    if (!diff) return;
    const low = diff > 0 ? j : i;
    const barrier =
      depth[low] < 0.07 ? (0.09 + (pin[low] / 255) * (0.22 + breakup * 0.56)) * (1 - absorb * 0.83) : 0;
    const flux = Math.sign(diff) * Math.max(0, Math.abs(diff) - barrier) * ((0.155 * duration) / steps);
    change[i] -= flux;
    change[j] += flux;
  }
  for (let t = 0; t < steps; t++) {
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const k = y * W + x;
        if (x < right) exchange(k, k + 1);
        if (y < bottom) exchange(k, k + W);
      }
    for (let y = top; y <= bottom; y++)
      for (let k = y * W + left; k <= y * W + right; k++) {
        depth[k] += change[k];
        change[k] = 0;
      }
  }
  for (let k = 0; k < depth.length; k++) {
    if (!depth[k]) continue;
    const pore = pin[k] / 255 - 0.5,
      amount = depth[k] * (1 + pore * (0.2 + irregularity * 0.8)),
      coverage = smoothstep(0.009, 0.072 + softness * 0.067, amount),
      residue =
        drag || contact || soak || ring ? 1 - Math.exp(-amount * (wipe ? 6 : contact ? 4 : soak ? 1.4 : 3)) : 1,
      film = 1 - Math.exp(-amount * 2.6),
      edge = 1 - smoothstep(0.045, 0.24, amount),
      pigment = clamp(0.03 + film * 0.84 + contrast * pore * 0.12, 0, 1);
    depth[k] = coverage * (0.05 + film * 0.88) * (soak ? 0.36 : 1);
    for (let j = 0; j < 3; j++) data[4 * k + j] = mix(mix(base[j], dark[j], pigment), rim[j], edge * absorb * 0.53);
    data[k * 4 + 3] = 255 * opacity * residue * coverage * (0.86 + 0.14 * film);
  }
}

// A falling bead deposits a film, loses volume to the surface and sticks
// when the remaining charge can no longer overcome the local resistance.
// Integrate in decal space, independent of output resolution.
function depositRuns(data, W, runs, transform, g, p, depth) {
  if (!runs.length) return;
  const blood = g.surfacePattern === "dripping",
    absorb = blood ? p[15] : 0.09,
    dry = blood ? p[16] : 0,
    surface = periodicField(g.seed + 822, 54, 42),
    pores = periodicField(g.seed + 823, 238),
    aspect = Math.hypot(transform.a, transform.b) / W,
    tx = transform.e,
    ty = transform.f;
  // Rasterize a short swept segment. Neighbouring samples share one
  // thickness field, so a stationary bead doesn't accumulate dark rings.
  function lay(x, y, rx, ry, mass, col, film) {
    const cx = x * W,
      cy = y * W,
      ax = rx * aspect * W,
      ay = ry * W,
      bw = Math.ceil(ax + 2),
      bh = Math.ceil(ay + 2),
      aa = 0.52 / Math.max(0.1, Math.min(ax, ay));
    for (let j = Math.max(0, Math.floor(cy - bh)); j < Math.min(W, cy + bh); j++)
      for (let i = Math.max(0, Math.floor(cx - bw)); i < Math.min(W, cx + bw); i++) {
        const dx = i + 0.5 - cx,
          dy = j + 0.5 - cy,
          u = dx / ax,
          v = dy / ay,
          tooth = pores(i / W, j / W) - 0.5,
          radius = Math.sqrt(u * u + v * v) + tooth * (0.08 + absorb * 0.4),
          coverage = (1 - smoothstep(1 - aa, 1 + aa, radius)) * Math.min(1, ax * 2, ay * 2);
        if (coverage <= 0) continue;
        const k = j * W + i,
          q = 4 * k,
          dome = Math.sqrt(Math.max(0, 1 - radius * radius)),
          h = mass * (0.24 + 0.76 * dome) * coverage;
        if (h <= depth[k]) continue;
        depth[k] = h;
        if (blood) continue;
        const alpha = p[3] * coverage * clamp(0.76 + mass * 0.34 + tooth * absorb, 0, 1),
          edge = smoothstep(0.53, 1, radius);
        if (data[q + 3] < alpha * 255 || !film) {
          for (let channel = 0; channel < 3; channel++)
            data[q + channel] = col[channel] * (1 - 0.12 * edge) + tooth * 6;
          data[q + 3] = Math.max(data[q + 3], alpha * 255);
        }
      }
  }
  runs.forEach(({ x, y, w, length, col }, i) => {
    // Transform the attachment point, then integrate in wall space so gravity
    // stays vertical even on angled text.
    const startX = (transform.a * x + transform.c * y + tx) / W;
    y = (transform.b * x + transform.d * y + ty) / W;
    x = startX;
    const rand = (k) => hash2(i + 182, k, g.seed + 356),
      charge = 0.49 + rand(1) * 0.84,
      step = 0.002,
      mobility = blood ? 0.97 : 0.62,
      base = w * (blood ? 0.61 : 0.49);
    let volume = charge,
      speed = 0,
      lateral = 0,
      travel = 0;
    // The contact patch spreads at the source. Fine droplets can stay pinned.
    if (blood) {
      for (let n = 0; n < 7; n++) {
        const branch = base * (0.18 + rand(n + 52) * 0.71);
        lay(
          x + (rand(n + 24) - 0.5) * base * 2.7,
          y + (rand(n + 36) - 0.5) * base * 1.38,
          branch,
          branch * 1.24,
          0.55,
          col,
          true,
        );
      }
    }
    lay(x, y, base * 0.9, base * 1.18, 0.49, col, true);
    const retention = rand(38) * (1 - dry * 0.45);
    while (volume > 0.16 && travel < length * 1.35 && y < 0.97) {
      const fibre = surface(x, y),
        drag = (0.62 + fibre * 0.74) * (1 + absorb * 0.53),
        excess = Math.max(0, volume - 0.13 * drag);
      speed = 0.76 * speed + (0.24 * mobility * excess) / drag;
      const slope = surface(x + 0.005, y) - surface(x - 0.005, y);
      lateral = 0.84 * lateral - 0.16 * slope * (0.37 + absorb * 0.88);
      x += step * lateral;
      y += step;
      travel += step;
      const drying = (1 - smoothstep(0.16, 0.38, volume)) * (1 - retention),
        neck = (0.34 + 0.66 * Math.exp(-travel / (base * 3))) * (1 - drying * 0.8),
        width = base * neck * (0.54 + Math.sqrt(volume) * 0.58) * (1.38 - 0.67 * fibre),
        film = (0.16 + 0.26 * volume) * (0.82 + 0.27 * drag - speed * 0.28) * (1 - drying);
      lay(x, y, width, Math.max(width * 1.25, step * 1.7), film, col, true);
      volume -= (step * drag * (0.66 + width / (base * 3))) / (0.004 + length);
    }
    if (retention < 0.22) return;
    const tip = base * (0.16 + retention * 0.81 + 0.18 * rand(3));
    lay(x, y - tip * 0.81, tip * 0.72, tip * 1.53, 0.51, col, true);
    lay(x, y, tip, tip * 1.31, 0.53 + 0.44 * retention, col, false);
    if (blood && rand(8) < p[14] * 0.7)
      lay(
        x + (rand(9) - 0.5) * tip * 1.4,
        y + tip * (2.6 + rand(10) * 5),
        tip * 0.38,
        tip * 0.46,
        0.71,
        col,
        false,
      );
  });
}

function makeDecal(g, W, finish = {}) {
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
  const studs = [],
    runs = [];
  finish.depth = new Float32Array(W * W);
  finish.rough = new Float32Array(W * W);
  if (
    [
      "impact",
      "bullet",
      "oil",
      "oilDrips",
      "leaks",
      "rustLeaks",
      "blast",
      "scorch",
      "grime",
      "dust",
      "paintChips",
    ].includes(P)
  )
    return weatherDecal(g, W, P, params, finish);
  const canvas = createSurfaceCanvas();
  canvas.width = canvas.height = W;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  c.scale(W, W);
  const ellipse = (x, y, rx, ry, color, rot = 0) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, Math.max(0.0005, rx), Math.max(0.0005, ry), rot, 0, Math.PI * 2);
    c.fill();
  };
  let grooves;
  const line = (points, width, color, ctx = c) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.0008, width);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const p of points.slice(1)) ctx.lineTo(...p);
    ctx.stroke();
  };
  const polygon = (points, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.closePath();
    c.fill();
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
  let data;
  const blood = P === "classic" || P.startsWith("blood") || ["smear", "dripping", "spray"].includes(P);
  if (blood) {
    const patch = bloodPatch(W, c.getTransform(), g, params, finish.depth);
    if (P === "classic") depositSplatter(g, params, patch);
    else paintBloodDecal(c, g, W, P, params, s, span, runs, patch);
    if (!["bloodPool", "bloodAbsorb", "bloodPerimeter", "smear", "bloodWipe", "bloodTransfer"].includes(P))
      data = new Uint8ClampedArray(W * W * 4);
  } else if (
    ["graffiti", "graffitiTag", "graffitiThrow", "graffitiFlare", "graffitiHollow", "stencil"].includes(P)
  ) {
    paintGraffitiDecal(c, g, W, P, params, C, s, runs);
  } else if (P === "cracks" || P === "fissure" || P === "scratches") {
    const scratch = P === "scratches",
      fissure = P === "fissure";
    const mask = createSurfaceCanvas();
    mask.width = mask.height = W;
    grooves = mask.getContext("2d", { willReadFrequently: true });
    grooves.setTransform(c.getTransform());
    // Midpoint subdivision keeps forks attached to the parent fracture.
    function cut(x, y, angle, length, width, id, order) {
      const path = [
        [x, y],
        [x + Math.cos(angle) * length, y + Math.sin(angle) * length],
      ];
      for (let pass = 0; pass < (scratch ? 3 : 5 - order); pass++) {
        for (let j = path.length - 1; j > 0; j--) {
          const [x0, y0] = path[j - 1],
            [x1, y1] = path[j];
          const bend = (R(id, pass * 60 + j) - 0.5) * (scratch ? 0.022 : 0.23 + breakup * 0.57);
          path.splice(j, 0, [(x0 + x1) / 2 - (y1 - y0) * bend, (y0 + y1) / 2 + (x1 - x0) * bend]);
        }
      }
      for (let j = 1; j < path.length; j++) {
        const t = j / (path.length - 1),
          [px, py] = path[j],
          w =
            width *
            (0.58 + R(id, j + 922) * 0.77) *
            (scratch ? Math.sin(Math.PI * (t - 0.06)) ** 0.65 : 1 - t * 0.93);
        const segment = [path[j - 1], path[j]];
        line(segment, w * 1.9, rgba(C[0], 0.54));
        line(
          segment.map(([a, b]) => [a + w * 0.38, b + w * 0.41]),
          w * 0.72,
          rgba(C[2], 0.78),
        );
        line(segment, w * 0.96, C[1]);
        line(segment, w * 0.96, "#fff", grooves);
        if (!scratch && order < 2 && j > 2 && t < 0.88 && R(id, j + 608) < (0.036 + detail * 0.22) / (order + 1)) {
          const side = R(id, j + 611) < 0.5 ? -1 : 1;
          cut(
            px,
            py,
            angle + side * (0.43 + R(id, j + 613) * 0.93),
            length * (0.12 + R(id, j + 616) * 0.25),
            w * 0.53,
            id * 61 + j,
            order + 1,
          );
        }
      }
    }
    const count = scratch ? Math.round(2 + density * 7) : fissure ? 1 : Math.round(2 + density * 5);
    for (let i = 0; i < count; i++) {
      const angle = scratch ? -0.56 + (R(i, 45) - 0.5) * (0.37 + breakup * 1.26) : -1.38 + i * 2.41;
      const len = s * (fissure ? 0.92 : scratch ? 0.17 + R(i, 76) * 0.48 : 0.26 + spread * 0.28);
      const x = scratch ? jx(i, 281) - (Math.cos(angle) * len) / 2 : fissure ? 0.42 : 0.47,
        y = scratch ? jy(i, 282) - (Math.sin(angle) * len) / 2 : fissure ? 0.5 + len / 2 : 0.54;
      cut(x, y, angle, len, wf * (scratch ? 0.69 : fissure ? 1.23 : 0.73), i + 21, 0);
      if (scratch)
        for (let j = 0; j < 2 + detail * 9; j++) {
          const a = R(i, 52 + j) * 0.47,
            d = (R(i, 352 + j) - 0.5) * wf * 3;
          cut(
            x + Math.cos(angle) * a * len,
            y + Math.sin(angle) * a * len + d,
            angle + d,
            len * (0.13 + R(i, j + 732) * 0.44),
            wf * (0.06 + 0.11 * R(i, j)),
            i * 113 + j,
            0,
          );
        }
    }
  } else if (["bootPrint", "tireTrack", "cupRing", "roller", "poster", "assetLabel"].includes(P)) {
    paintStreetDecal(c, g, P, params, C, s);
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
      c.beginPath();
      c.roundRect(x, y, w, h, h * 0.056);
      c.fillStyle = C[0];
      c.fill();
      const inset = h * 0.038;
      c.beginPath();
      c.roundRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, h * 0.032);
      c.lineWidth = Math.min(h * 0.022, border * 0.4);
      c.strokeStyle = C[2];
      c.stroke();
      c.fillStyle = C[1];
      c.fillRect(x + w * 0.046, y + h * 0.068, w * 0.908, h * 0.38);
      font(g.decalText || "DANGER", 0.5, y + h * 0.274, w * 0.78, h * (0.19 + detail * 0.11), C[0], "900");
      font(g.decalSubtext || "KEEP OUT", 0.5, y + h * 0.667, w * 0.809, h * 0.22, C[2], "900");
      c.fillStyle = C[2];
      for (let i = 0; i < 29; i++) {
        const left = x + w * (0.14 + i * 0.025);
        polygon(
          [
            [left, y + h * 0.86],
            [left + w * 0.014, y + h * 0.86],
            [left + w * 0.027, y + h * 0.823],
            [left + w * 0.013, y + h * 0.823],
          ],
          C[2],
        );
      }
      if (P === "metalSign" || bolts) {
        const r = Math.min(border * 0.62, h * 0.031);
        for (const X of [x + w * 0.069, x + w * 0.931])
          for (const Y of [y + h * 0.114, y + h * 0.886]) {
            const angle = R(Math.round(X * 100), Math.round(Y * 100)) * Math.PI;
            studs.push([X, Y, r]);
            ellipse(X, Y + r * 0.22, r * 1.35, r * 1.35, rgba(C[2], 0.62));
            const cap = c.createLinearGradient(X - r, Y - r, X + r, Y + r);
            cap.addColorStop(0, "#fff7db");
            cap.addColorStop(0.48, "#a6a296");
            cap.addColorStop(1, "#363636");
            ellipse(X, Y, r, r, cap);
            line(
              [-1, 1].map((t) => [X + t * Math.cos(angle) * r * 0.68, Y + t * Math.sin(angle) * r * 0.68]),
              r * 0.24,
              C[2],
            );
          }
      }
    }
  }
  const transform = blood || runs.length ? c.getTransform() : null;
  c.restore();
  const coverage = grooves?.getImageData(0, 0, W, W).data;
  function boltsAt(u, v) {
    const dx = u - 0.5 - (offX - 0.5) * 0.5,
      dy = v - 0.5 - (offY - 0.5) * 0.5,
      angle = (rotation - 0.5) * Math.PI * 2,
      cs = Math.cos(angle),
      sn = Math.sin(angle),
      px = 0.5 + (cs * dx + sn * dy) / (0.6 + aspect * 0.8),
      py = 0.5 + cs * dy - sn * dx;
    for (const [x, y, r] of studs) {
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d < r * r) return 1 - smoothstep(0, r * r, d);
    }
    return 0;
  }
  data ??= c.getImageData(0, 0, W, W).data;
  depositRuns(data, W, runs, transform, g, params, finish.depth);
  if (blood) settleBlood(data, W, g, params, finish.depth, P, transform);
  // Shrinkage fractures only develop where enough residue dries. Warp the
  // cell boundaries and interrupt them in thin or porous patches.
  function dryingCrack(x, y) {
    let first = Infinity,
      second = Infinity;
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
      for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
        const d = (i + hash2(i, j, seed + 742) - x) ** 2 + (j + hash2(i, j, seed + 743) - y) ** 2;
        if (d < first) {
          second = first;
          first = d;
        } else if (d < second) second = d;
      }
    const gap = Math.sqrt(second) - Math.sqrt(first),
      aa = 26 / W;
    return (1 - smoothstep(0.009, 0.046 + aa, gap)) * Math.min(1, W / 700);
  }
  const noise = periodicField(seed + 493, Math.max(5, Math.round(6 + variation * 32))),
    grit = periodicField(seed + 494, 97),
    fine = periodicField(seed + 495, 221),
    edgeDistance = alphaEdgeDistance(data, W, 24, P === "hazardTile"),
    paint = P.startsWith("graffiti"),
    transfer = ["bootPrint", "tireTrack", "cupRing", "roller"].includes(P),
    plate = P === "sign" || P === "metalSign",
    cut = P === "cracks" || P === "fissure" || P === "scratches",
    drying = params[16] ?? 0.45,
    wear = g.wear / 100;
  for (let k = 0; k < W * W; k++) {
    const i = k * 4;
    if (!data[i + 3]) continue;
    const u = ((k % W) + 0.5) / W,
      v = (Math.floor(k / W) + 0.5) / W,
      a = noise(u, v),
      f = grit(u, v),
      q = fine(u, v),
      distance = Math.max(0, edgeDistance[k] - 0.5) / W,
      edge = 1 - smoothstep(0, 0.004 + breakup * 0.049, distance),
      tooth = a * 0.47 + f * 0.34 + q * 0.19,
      erosion = smoothstep(0.73 - breakup * 0.28, 0.8 - breakup * 0.24 + softness * 0.085, tooth),
      chips = edge * erosion * Math.min(1, breakup * 3.8),
      scuff = smoothstep(0.88 - wear * 0.29, 0.94 - wear * 0.25, tooth),
      ridge = 1 - smoothstep(0, 0.007, distance);
    let delta = ((q - 0.5) * 30 + (f - 0.5) * 22 + (a - 0.5) * 28) * contrast;
    const fluid = finish.depth[k];
    if (blood) {
      // Drying advances from the pinned perimeter. Deep areas stay
      // reflective longest, while pores retain a thin, matte residue.
      const absorption = params[15],
        thickness = fluid,
        front = clamp(0.12 + thickness * 0.67 + 0.13 * (a - 0.5) - absorption * 0.11, 0.05, 0.82),
        dry = smoothstep(front - 0.05, front + 0.18, drying),
        wet = (1 - dry) * (1 - absorption * 0.66),
        margin = ridge * dry * (0.55 + 0.45 * f),
        concentration = 1 - 0.23 * margin - 0.12 * dry;
      for (let j = 0; j < 3; j++) {
        const tint = j === 0 ? 1 - 0.21 * dry : j === 1 ? 1 + 0.13 * dry : 1 - 0.33 * dry;
        data[i + j] *= tint * concentration;
      }
      if (P === "bloodPerimeter" || P === "bloodAbsorb" || P === "bloodWipe")
        data[i + 3] *= 1 - smoothstep(0.45, 0.83, tooth) * (P === "bloodAbsorb" ? 0.48 : 0.75);
      data[i + 3] *= 1 - chips * (0.12 + absorption * 0.42) - scuff * (P === "bloodTransfer" ? 0.77 : 0.09);
      finish.depth[k] = 0.004 + thickness * (0.016 + 0.047 * wet) * (1 - absorption * 0.52) + 0.009 * margin;
      finish.rough[k] = clamp(
        0.12 + 0.63 * dry + absorption * 0.23 + 0.11 * ridge + (q - 0.5) * dry * 0.14,
        0.1,
        0.96,
      );
      if (drying > 0.64 && thickness > 0.22) {
        const crack =
          dryingCrack(u * 43 + f * 0.39, v * 43 + a * 0.83 + q * 0.08) *
          smoothstep(0.64, 0.99, drying) *
          smoothstep(0.22, 0.64, thickness) *
          dry *
          (1 - 0.7 * absorption);
        finish.depth[k] *= 1 - crack * 0.8;
        finish.rough[k] += crack * (1 - finish.rough[k]);
        data[i + 3] *= 1 - crack * 0.48;
        delta -= crack * 35;
      }
      delta = delta * (0.12 + dry * 0.42 + absorption * 0.15) - wet * thickness * 16;
    } else if (fluid > 0) {
      finish.depth[k] = 0.011 + fluid * 0.062;
      finish.rough[k] = clamp(0.56 - fluid * params[15] * 0.51, 0.09, 0.91);
      delta *= 0.24;
    } else if (plate) {
      const bolt = boltsAt(u, v);
      delta += bolt * 49 - scuff * 51 - edge * 19 + ridge * 37;
      finish.depth[k] = 0.14 - 0.064 * ridge + bolt * 0.13 - chips * 0.046;
      finish.rough[k] = 0.46 + scuff * 0.34 - bolt * 0.21 + f * 0.12;
      data[i + 3] *= 1 - chips * 0.28;
    } else if (cut) {
      const cavity = coverage[i + 3] / 255;
      finish.depth[k] = 0.049 - 0.29 * cavity;
      finish.rough[k] = 0.48 + cavity * 0.39;
      data[i + 3] *= 1 - chips * 0.6;
    } else if (paint) {
      const buildup = params[15],
        skips = smoothstep(0.49, 0.86, tooth + 0.14 * (q - 0.5));
      data[i + 3] *= (1 - chips) * (1 - skips * (0.78 - 0.57 * buildup)) * (1 - 0.34 * ridge * (1 - f));
      delta += (q - 0.5) * 22 + (a - 0.5) * 22 - scuff * 19;
      finish.depth[k] = (0.014 + 0.041 * buildup) * (1 - ridge * 0.42);
      finish.rough[k] = 0.81 - buildup * 0.36 + 0.11 * f;
    } else if (transfer) {
      const dry = smoothstep(0.73 - breakup * 0.46, 0.94 - breakup * 0.45, tooth);
      data[i + 3] *= 1 - dry;
      delta += (tooth - 0.5) * 48;
      finish.depth[k] = (P === "roller" ? 0.028 : 0.014) * (1 - dry * 0.42);
      finish.rough[k] = P === "cupRing" ? 0.46 + 0.34 * tooth : 0.74 + 0.18 * tooth;
    } else {
      const lost = Math.max(chips, scuff * wear, q > 0.82 && f > 0.61 ? wear : 0);
      data[i + 3] *= 1 - lost;
      delta -= 17 * edge + 29 * scuff;
      finish.depth[k] = 0.036 - ridge * 0.012 + (f - 0.5) * 0.013;
      finish.rough[k] = 0.62 + scuff * 0.24 + f * 0.1;
    }
    for (let j = 0; j < 3; j++) data[i + j] += delta;
  }
  return data;
}
