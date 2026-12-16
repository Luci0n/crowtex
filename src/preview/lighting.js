"use strict";

const skyboxSize = [256, 128],
  skyboxCache = new Map();
function environmentRotation() {
  const yaw = (+$("reflectionYaw").value * Math.PI) / 180,
    pitch = (+$("reflectionPitch").value * Math.PI) / 180;
  return [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
}
function skyboxPixels(preset) {
  if (skyboxCache.has(preset)) return skyboxCache.get(preset);
  const [w, h] = skyboxSize,
    data = new Uint8Array(w * h * 4),
    cloud = periodicField(2304, 13, 7);
  const palette = {
    daylight: [
      [0.7, 0.78, 0.83],
      [0.15, 0.38, 0.69],
      [0.27, 0.31, 0.25],
      [1, 0.94, 0.79],
    ],
    overcast: [
      [0.64, 0.67, 0.69],
      [0.33, 0.37, 0.43],
      [0.23, 0.28, 0.27],
      [0.92, 0.96, 1],
    ],
    sunset: [
      [0.82, 0.39, 0.24],
      [0.23, 0.25, 0.5],
      [0.17, 0.12, 0.15],
      [1, 0.74, 0.4],
    ],
    night: [
      [0.24, 0.3, 0.46],
      [0.055, 0.08, 0.2],
      [0.07, 0.085, 0.12],
      [0.63, 0.78, 1],
    ],
  }[preset];
  const sun = unit(
    preset === "sunset" ? [0.66, 0.06, 0.75] : preset === "night" ? [-0.44, 0.39, 0.78] : [0.57, 0.67, 0.62],
  );
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w,
        v = (y + 0.5) / h,
        phi = (u - 0.5) * Math.PI * 2,
        lat = v * Math.PI,
        height = Math.cos(lat),
        flat = Math.sin(lat);
      const facing = (Math.sin(phi) * sun[0] + Math.cos(phi) * sun[2]) * flat + height * sun[1];
      let rgb;
      if (palette) {
        const [horizon, top, ground, sunlight] = palette,
          clouds = smoothstep(0.38, 0.77, cloud(u + v * 0.24, v * 0.7));
        const glow =
          preset === "overcast"
            ? Math.max(0, facing) ** 7 * 0.28
            : Math.max(0, facing) ** (preset === "sunset" ? 17 : 40) * 0.27 +
              smoothstep(0.998, 0.9997, facing) * 0.67;
        const stars =
          preset === "night" && height > 0.12 && hash2(x, y, 135) > 0.9975 ? 0.34 * hash2(x, y, 325) : 0;
        rgb = horizon.map((color, i) =>
          height >= 0
            ? mix(color, top[i], height ** 0.6) +
              (sunlight[i] - top[i]) * glow +
              stars +
              (clouds - 0.4) * (preset === "overcast" ? 0.16 : 0.075) * Math.min(1, height * 7)
            : mix(color, ground[i], smoothstep(0, -0.27, height)),
        );
      } else {
        const panel =
          (1 - smoothstep(0.031, 0.046, Math.abs(frac(u * 4 + 0.24) - 0.5))) *
          smoothstep(0.23, 0.39, height) *
          (1 - smoothstep(0.76, 0.88, height));
        const window =
          (1 - smoothstep(0.045, 0.065, Math.abs(frac(u * 3 + 0.12) - 0.5))) *
          smoothstep(-0.1, -0.04, height) *
          (1 - smoothstep(0.25, 0.29, height));
        const base = 0.12 + 0.12 * smoothstep(-0.14, 0.52, height),
          brightness = panel * 0.72 + window * 0.51;
        rgb =
          preset === "warehouse"
            ? [base * 0.91 + brightness, base + brightness * 0.96, base * 1.05 + brightness * 0.84]
            : [0.17, 0.17, 0.17];
      }
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(clamp(rgb[c], 0, 1) * 255);
      data[i + 3] = 255;
    }
  skyboxCache.set(preset, data);
  return data;
}
function rotateEnvironment(x, y, z, [cy, sy, cp, sp]) {
  const u = x * cy - z * sy,
    v = x * sy + z * cy;
  return [u, y * cp - v * sp, y * sp + v * cp];
}
// Cache the blurred sky levels for the software preview. Background rays use level zero.
const skyLevels = new WeakMap();
function sampleEnvironment(data, x, y, z, lod = 0) {
  let [w, h] = skyboxSize;
  if (lod > 0) {
    let levels = skyLevels.get(data);
    if (!levels) {
      levels = [data];
      skyLevels.set(data, levels);
    }
    const level = Math.min(6, Math.floor(lod));
    for (let n = 1; n <= level; n++) {
      if (!levels[n]) {
        const dst = new Uint8ClampedArray(w * h);
        for (let j = 0; j < h; j += 2)
          for (let i = 0; i < w; i += 2)
            for (let c = 0; c < 3; c++) {
              const k = (j * w + i) * 4 + c,
                b = k + w * 4;
              dst[j * w + i * 2 + c] = (data[k] + data[k + 4] + data[b] + data[b + 4]) * 0.25;
            }
        levels[n] = dst;
      }
      data = levels[n];
      w /= 2;
      h /= 2;
    }
  }
  const u = frac(Math.atan2(x, z) / (Math.PI * 2) + 0.5) * w - 0.5,
    v = (Math.acos(clamp(y, -1, 1)) / Math.PI) * h - 0.5;
  const xi = Math.floor(u),
    yi = Math.floor(v),
    dx = frac(u),
    dy = frac(v),
    left = mod(xi, w) * 4,
    right = mod(xi + 1, w) * 4;
  const top = clamp(yi, 0, h - 1) * w * 4,
    bottom = clamp(yi + 1, 0, h - 1) * w * 4;
  return [0, 1, 2].map(
    (c) =>
      mix(
        mix(data[top + left + c], data[top + right + c], dx),
        mix(data[bottom + left + c], data[bottom + right + c], dx),
        dy,
      ) / 255,
  );
}
function currentLighting() {
  $("studioReflectionsOut").textContent = $("studioReflections").value + "%";
  const az = (meshState.light * Math.PI) / 180,
    el = (meshState.elevation * Math.PI) / 180,
    dir = unit([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]),
    scene = isScene(meshState.type),
    lamps =
      scene && meshState.sceneLights
        ? (sceneAtmospheres[meshState.type]?.lamps || [])
            .slice(0, 3)
            .map((l) => ({ ...l, power: l.power * meshState.lampPower }))
        : [];
  const skybox = $("skyboxPreset").value;
  return {
    dir,
    skybox,
    environment: skybox === "studio" ? null : skyboxPixels(skybox),
    environmentRotation: environmentRotation(),
    studio: (+$("studioReflections").value / 100) * (scene ? 0.54 : 1),
    color: hexRGB(meshState.lightColor).map((x) => x / 255),
    power: meshState.lightPower,
    ambient: meshState.ambient * (scene ? 0.72 : 1),
    fill: meshState.fill,
    point: meshState.lightType === "point",
    distance: meshState.lightDistance,
    normalInfluence: meshState.normalInfluence,
    softness: meshState.shadowSoftness,
    shadowStrength: meshState.shadowEnabled ? meshState.shadowStrength : 0,
    aoStrength:
      meshState.aoEnabled && $("postAO").checked ? (meshState.aoStrength * +$("postAOStrength").value) / 100 : 0,
    lamps,
    fogDensity: scene && meshState.sceneFog ? meshState.fogDensity * 0.115 : 0,
    fogColor: hexRGB(meshState.fogColor).map((x) => x / 255),
  };
}
/* Geometry-sampled visibility. Ray tests include displaced triangles and every
   wall, floor, column and prop, regardless of rendering backface culling. */
function buildRayTree(mesh) {
  const v = mesh.vertices,
    idx = mesh.indices,
    tri = [],
    items = [];
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 11,
      b = idx[k + 1] * 11,
      c = idx[k + 2] * 11,
      ax = v[a],
      ay = v[a + 1],
      az = v[a + 2],
      bx = v[b],
      by = v[b + 1],
      bz = v[b + 2],
      cx = v[c],
      cy = v[c + 1],
      cz = v[c + 2],
      e1x = bx - ax,
      e1y = by - ay,
      e1z = bz - az,
      e2x = cx - ax,
      e2y = cy - ay,
      e2z = cz - az;
    if (Math.hypot(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x) < 1e-9) continue;
    const i = tri.length / 9;
    tri.push(ax, ay, az, e1x, e1y, e1z, e2x, e2y, e2z);
    items.push({
      i,
      min: [Math.min(ax, bx, cx), Math.min(ay, by, cy), Math.min(az, bz, cz)],
      max: [Math.max(ax, bx, cx), Math.max(ay, by, cy), Math.max(az, bz, cz)],
      center: [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3],
    });
  }
  function node(list) {
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    for (const t of list)
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], t.min[i]);
        max[i] = Math.max(max[i], t.max[i]);
      }
    if (list.length <= 9) return { min, max, ids: list.map((t) => t.i) };
    let axis = 0;
    if (max[1] - min[1] > max[0] - min[0]) axis = 1;
    if (max[2] - min[2] > max[axis] - min[axis]) axis = 2;
    list.sort((a, b) => a.center[axis] - b.center[axis]);
    const mid = list.length >> 1;
    return { min, max, left: node(list.slice(0, mid)), right: node(list.slice(mid)) };
  }
  return { root: node(items), tri: new Float32Array(tri) };
}
function rayOccluded(tree, ox, oy, oz, dx, dy, dz, maxDist) {
  const tri = tree.tri,
    ix = 1 / dx,
    iy = 1 / dy,
    iz = 1 / dz;
  function visit(n) {
    let lo = 0.003,
      hi = maxDist;
    for (let k = 0; k < 3; k++) {
      const o = k === 0 ? ox : k === 1 ? oy : oz,
        d = k === 0 ? dx : k === 1 ? dy : dz,
        inv = k === 0 ? ix : k === 1 ? iy : iz;
      if (Math.abs(d) < 1e-9) {
        if (o < n.min[k] - 0.0001 || o > n.max[k] + 0.0001) return false;
        continue;
      }
      let a = (n.min[k] - o) * inv,
        b = (n.max[k] - o) * inv;
      if (a > b) {
        const t = a;
        a = b;
        b = t;
      }
      lo = Math.max(lo, a);
      hi = Math.min(hi, b);
      if (hi < lo) return false;
    }
    if (!n.ids) return visit(n.left) || visit(n.right);
    for (const id of n.ids) {
      const k = id * 9,
        ax = tri[k],
        ay = tri[k + 1],
        az = tri[k + 2],
        ex = tri[k + 3],
        ey = tri[k + 4],
        ez = tri[k + 5],
        fx = tri[k + 6],
        fy = tri[k + 7],
        fz = tri[k + 8],
        px = dy * fz - dz * fy,
        py = dz * fx - dx * fz,
        pz = dx * fy - dy * fx,
        det = ex * px + ey * py + ez * pz;
      if (Math.abs(det) < 1e-8) continue;
      const inv = 1 / det,
        tx = ox - ax,
        ty = oy - ay,
        tz = oz - az,
        u = (tx * px + ty * py + tz * pz) * inv;
      if (u < -0.0001 || u > 1.0001) continue;
      const qx = ty * ez - tz * ey,
        qy = tz * ex - tx * ez,
        qz = tx * ey - ty * ex,
        v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < -0.0001 || u + v > 1.0001) continue;
      const t = (fx * qx + fy * qy + fz * qz) * inv;
      if (t > 0.005 && t < maxDist) return true;
    }
    return false;
  }
  return visit(tree.root);
}
function bakeAO(mesh, tree, radius) {
  const v = mesh.vertices,
    out = new Float32Array(v.length / 11),
    rayCount = 6;
  for (let j = 0; j < out.length; j++) {
    let k = j * 11,
      n = unit([v[k + 3], v[k + 4], v[k + 5]]),
      t = unit(Math.abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross([1, 0, 0], n)),
      b = cross(n, t),
      ox = v[k] + n[0] * 0.018,
      oy = v[k + 1] + n[1] * 0.018,
      oz = v[k + 2] + n[2] * 0.018,
      hit = 0;
    for (let i = 0; i < rayCount; i++) {
      const angle = ((i * 0.61803398875) % 1) * 2 * Math.PI,
        rad = Math.sqrt((i + 0.5) / rayCount) * 0.94,
        z = Math.sqrt(1 - rad * rad),
        tx = Math.cos(angle) * rad,
        ty = Math.sin(angle) * rad,
        dx = t[0] * tx + b[0] * ty + n[0] * z,
        dy = t[1] * tx + b[1] * ty + n[1] * z,
        dz = t[2] * tx + b[2] * ty + n[2] * z;
      if (rayOccluded(tree, ox, oy, oz, dx, dy, dz, radius)) hit++;
    }
    out[j] = 1 - hit / rayCount;
  }
  return out;
}
function bakeShadows(mesh, tree, light) {
  const v = mesh.vertices,
    out = new Float32Array(v.length / 11),
    soft = light.softness ?? 0,
    count = soft > 0.01 ? 3 : 1;
  for (let j = 0; j < out.length; j++) {
    const k = j * 11,
      n = unit([v[k + 3], v[k + 4], v[k + 5]]),
      ox = v[k] + n[0] * 0.016,
      oy = v[k + 1] + n[1] * 0.016,
      oz = v[k + 2] + n[2] * 0.016,
      delta = light.point
        ? [
            light.dir[0] * light.distance - ox,
            light.dir[1] * light.distance - oy,
            light.dir[2] * light.distance - oz,
          ]
        : light.dir,
      d = unit(delta);
    if (dot(n, d) < 0.01) {
      out[j] = 1;
      continue;
    }
    const t = unit(Math.abs(d[1]) < 0.9 ? cross([0, 1, 0], d) : cross([1, 0, 0], d)),
      b = cross(d, t),
      dist = light.point ? Math.hypot(...delta) : 40,
      rad = soft * (light.point ? 0.45 : 0.08);
    let hit = 0;
    for (let i = 0; i < count; i++) {
      let angle = i * 2.399963,
        offset = i === 0 ? 0 : rad,
        dir = unit([
          d[0] + (t[0] * Math.cos(angle) + b[0] * Math.sin(angle)) * offset,
          d[1] + (t[1] * Math.cos(angle) + b[1] * Math.sin(angle)) * offset,
          d[2] + (t[2] * Math.cos(angle) + b[2] * Math.sin(angle)) * offset,
        ]);
      if (rayOccluded(tree, ox, oy, oz, dir[0], dir[1], dir[2], dist - 0.025)) hit++;
    }
    out[j] = 1 - hit / count;
  }
  return out;
}
let visibilityCache = null;
function getVisibility(mesh, light) {
  if (!visibilityCache || visibilityCache.mesh !== mesh)
    visibilityCache = {
      mesh,
      tree: null,
      ao: null,
      shadow: null,
      lamps: null,
      key: "",
      lampKey: "",
      packed: null,
    };
  const c = visibilityCache,
    n = mesh.vertices.length / 11,
    key = JSON.stringify([light.dir, light.point, light.distance, light.softness]),
    lampKey = JSON.stringify((light.lamps || []).map((l) => l.pos));
  if ((meshState.aoEnabled || meshState.shadowEnabled) && !c.tree) c.tree = buildRayTree(mesh);
  if (meshState.aoEnabled && !c.ao) {
    c.ao = bakeAO(mesh, c.tree, mesh.scene ? 1.15 : 0.58);
    c.packed = null;
  }
  if (meshState.shadowEnabled && (!c.shadow || c.key !== key)) {
    c.shadow = bakeShadows(mesh, c.tree, light);
    c.key = key;
    c.packed = null;
  }
  if (meshState.shadowEnabled && c.lampKey !== lampKey) {
    c.lamps = (light.lamps || []).map((l) =>
      bakeShadows(mesh, c.tree, { dir: unit(l.pos), distance: Math.hypot(...l.pos), point: true, softness: 0 }),
    );
    c.lampKey = lampKey;
    c.packed = null;
  }
  if (!c.packed) {
    c.packed = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) {
      c.packed[i * 5] = c.shadow ? c.shadow[i] : 1;
      c.packed[i * 5 + 1] = c.ao ? c.ao[i] : 1;
      for (let j = 0; j < 3; j++) c.packed[i * 5 + 2 + j] = c.lamps?.[j]?.[i] ?? 1;
    }
  }
  return c.packed;
}
