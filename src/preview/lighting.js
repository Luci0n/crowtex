"use strict";

// Local tone-mapped panoramas. Keep the small procedural skies for offline
// fallback and the first frame while a selected photograph decodes.
const skyboxPhotos = new Map([
  ["daylight", "kloofendal_38d_partly_cloudy"],
  ["overcast", "farmland_overcast"],
  ["sunset", "belfast_sunset"],
  ["canal", "venice_sunset"],
  ["night", "moonlit_golf"],
  ["lake", "lakeside_night"],
  ["warehouse", "empty_warehouse_01"],
]);
// Hold the outgoing panorama and its HDR data through asynchronous selection,
// even if another selection evicts them from the two-entry cache.
let liveSky = null, skySwitch = null;
const photoSkies = new Map(), pendingSkies = new Map(), failedSkies = new Set();
const photoSize = [2048, 1024];
// First seven regions hold GGX radiance at roughness 0..1. The last
// holds cosine-integrated diffuse irradiance divided by pi.
const skyAtlasRects = [
  [0,0,512], [0,512,256], [512,512,128], [512,640,128],
  [768,512,64], [896,512,64], [768,576,64], [896,576,64],
];
const skyLighting = new WeakMap();
async function readSkyImage(url, w, h) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0, w, h);
  return new Uint8Array(ctx.getImageData(0, 0, w, h).data.buffer);
}
function sampleSkyAtlas(atlas, level, u, v) {
  const [left, top, h] = skyAtlasRects[level], w = 2*h;
  const x = u*w - .5, y = clamp(v*h - .5, 0, h-1);
  const col = Math.floor(x), row = Math.floor(y);
  const base = (top+row)*1024 + left;
  const a = (base + (col & (w-1)))*4, b = (base + ((col+1) & (w-1)))*4;
  const stride = row < h-1 ? 4096 : 0;
  const dx = x-col, dy = y-row;
  return [0,1,2].map(c => {
    const log = mix(mix(atlas[a+c],atlas[b+c],dx),
      mix(atlas[a+stride+c],atlas[b+stride+c],dx),dy);
    return (2**(log * (24/255)) - 1) / 256;
  });
}
function skyRadiance(atlas, x, y, z, roughness) {
  const u = Math.atan2(x,z) / (2*Math.PI) + .5, v = Math.acos(clamp(y,-1,1))/Math.PI;
  if (roughness === undefined) return sampleSkyAtlas(atlas,7,u,v);
  const lod = clamp(roughness,0,1)*6, level = Math.floor(lod);
  const a = sampleSkyAtlas(atlas,level,u,v);
  if (lod === level) return a;
  const b = sampleSkyAtlas(atlas,level+1,u,v);
  return a.map((c,i) => mix(c,b[i],lod-level));
}
function skyDimensions(data) {
  return data?.length === photoSize[0] * photoSize[1] * 4 ? photoSize : skyboxSize;
}
function loadSkybox(preset) {
  if (!skyboxPhotos.has(preset) || failedSkies.has(preset)) return;
  if (photoSkies.has(preset)) return photoSkies.get(preset);
  if (pendingSkies.has(preset)) return pendingSkies.get(preset);
  const path = "assets/environments/" + skyboxPhotos.get(preset);
  const task = Promise.all([
    readSkyImage(path + ".webp", ...photoSize),
    readSkyImage(path + ".ibl.png", 1024, 768).catch(() => null),
  ]).then(([pixels, atlas]) => {
    if (atlas) skyLighting.set(pixels, atlas);
    // Cap decoded memory and protect the active selection from late responses.
    const active = $("skyboxPreset").value;
    if (photoSkies.size >= 2) {
      const victim = [...photoSkies.keys()].find(key => key !== active);
      photoSkies.delete(victim);
    }
    photoSkies.set(preset, pixels);
    if (preset === active) {
      if (!atlas) notify("HDR lighting unavailable. Using the background for reflections.");
      if (!skySwitch) requestAnimationFrame(() => drawMesh());
      if($("previews").dataset.view==="map" && mapTab==="lit" && $("litSource").value==="scene")drawOutput();
    }
    return pixels;
  }).catch(() => {
    failedSkies.add(preset);
  }).finally(() => pendingSkies.delete(preset));
  pendingSkies.set(preset, task);
  return task;
}
const skyboxSize = [256, 128],
  skyboxCache = new Map();
// Project files and exports always read the exact controls. Only the live
// viewport follows the input between pointer events.
let displayedSkyAngles = null;
function environmentRotation(capture = false) {
  const target = [+$("reflectionYaw").value, +$("reflectionPitch").value];
  if (!capture && !environmentAnimating) displayedSkyAngles = target;
  const angles = capture ? target : displayedSkyAngles || target;
  const yaw = angles[0] * Math.PI / 180, pitch = angles[1] * Math.PI / 180;
  return [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
}
function skyboxPixels(preset) {
  if (photoSkies.has(preset)) return photoSkies.get(preset);
  if (liveSky?.skybox === preset && skyLighting.has(liveSky.environment)) return liveSky.environment;
  loadSkybox(preset);
  if (skyboxCache.has(preset)) return skyboxCache.get(preset);
  if (preset === "canal") preset = "sunset";
  if (preset === "lake") preset = "night";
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
function skyMip(data, lod) {
  let [w, h] = skyDimensions(data);
  if (lod > 0) {
    let levels = skyLevels.get(data);
    if (!levels) {
      levels = [data];
      skyLevels.set(data, levels);
    }
    const level = Math.min(Math.log2(h) - 1, Math.floor(lod));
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
  return data;
}
function sampleEnvironment(data, x, y, z, lod = 0) {
  let [w,h] = skyDimensions(data);
  if (lod > 0) {
    const level = Math.floor(lod * (w === photoSize[0] ? 1.5 : 1));
    data = skyMip(data, level);
    w >>= level;
    h >>= level;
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
// Estimate the direct part already present in the diffuse HDR atlas. Wide
// hazy sunsets need a larger integration area than a clear solar disc.
const skyDiscRadius = {daylight: 12, sunset: 40, canal: 32, night: 8};
const skyDiscs = new WeakMap();
function skyDisc(atlas, radius) {
  if (skyDiscs.has(atlas)) return skyDiscs.get(atlas);
  const step = Math.PI / 512;
  let peak = -1, px = 0, py = 0;
  for (let y=0; y<256; y++) for (let x=0; x<1024; x++) {
    const i = (y*1024+x)*4;
    const value = atlas[i]*.2126 + atlas[i+1]*.7152 + atlas[i+2]*.0722;
    if (value > peak) { peak=value; px=x; py=y; }
  }
  const az = (px+.5-512)*step, polar = (py+.5)*step;
  const dir = [Math.sin(az)*Math.sin(polar), Math.cos(polar), Math.cos(az)*Math.sin(polar)];
  const energy = [0,0,0];
  for (let dy=-radius; dy<=radius; dy++) for (let dx=-radius; dx<=radius; dx++) {
    if (dx*dx+dy*dy > radius*radius || py+dy < 0) continue;
    const offset = ((py+dy)*1024 + ((px+dx)&1023))*4;
    const solidAngle = Math.sin(polar+dy*step)*step*step;
    for (let c=0;c<3;c++) energy[c] += (2**(atlas[offset+c]*24/255)-1)*solidAngle/(256*Math.PI);
  }
  const disc = {dir,energy};
  skyDiscs.set(atlas,disc);
  return disc;
}
function worldSkyDirection([x,y,z], [cy,sy,cp,sp]) {
  // Undo pitch first, then yaw. Background rays apply these in reverse.
  const depth = z*cp-y*sp;
  return [x*cy+depth*sy, y*cp+z*sp, depth*cy-x*sy];
}
function currentLighting(capture = false) {
  $("studioReflectionsOut").textContent = $("studioReflections").value + "%";
  const az = (meshState.light * Math.PI) / 180,
    el = (meshState.elevation * Math.PI) / 180,
    dir = unit([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]),
    scene = isScene(meshState.type),
    lamps =
      scene && meshState.sceneLights
        ? (sceneAtmospheres[meshState.type]?.lamps || [])
            .slice(0, 3)
            .map((l,i) => ({ ...l, power: l.power * meshState.lampPower, shadow:meshState.lampShadows[i] }))
        : [];
  const selected = $("skyboxPreset").value;
  const held = !capture && skySwitch?.target === selected && liveSky;
  const skybox = held ? held.skybox : selected;
  const environment = held ? held.environment : skybox === "studio" ? null : skyboxPixels(skybox);
  if (!capture && !held) liveSky = { skybox, environment };
  const atlas = skyLighting.get(environment);
  const solo = atlas && $("skyOnly").checked;
  const sceneAO = meshState.aoEnabled && $("postAO").checked && +$("postAOStrength").value > 0;
  const rotation = environmentRotation(capture);
  const disc = atlas && skyDiscRadius[skybox] && $("skyShadows").checked && +$("skyPower").value
    ? skyDisc(atlas,skyDiscRadius[skybox]) : null;
  return {
    dir,
    skybox,
    environment, atlas,
    skyPower: atlas ? +$("skyPower").value / 100 : 0,
    environmentRotation: rotation,
    sun: disc ? {dir: worldSkyDirection(disc.dir,rotation), energy:disc.energy} : null,
    studio: (+$("studioReflections").value / 100) * (scene ? 0.54 : 1),
    color: hexRGB(meshState.lightColor).map((x) => x / 255),
    power: solo ? 0 : meshState.lightPower,
    ambient: solo ? 0 : meshState.ambient * (scene ? 0.72 : 1),
    fill: solo ? 0 : meshState.fill,
    point: meshState.lightType === "point",
    distance: meshState.lightDistance,
    normalInfluence: meshState.normalInfluence,
    softness: meshState.shadowSoftness,
    bias: meshState.shadowBias,
    specularStrength: meshState.specularStrength,
    specularMap: $("previewUse_occlusion").checked,
    shadowStrength: !solo && meshState.shadowEnabled ? meshState.shadowStrength : 0,
    aoRadius: sceneAO ? +$("postAORadius").value / 100 : 1,
    aoSamples: sceneAO ? +$("postAOSamples").value : 6,
    aoContrast: +$("postAOContrast").value / 100,
    aoStrength:
      sceneAO ? (meshState.aoStrength * +$("postAOStrength").value) / 100 : 0,
    lamps: solo ? [] : lamps,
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
function bakeAO(mesh, tree, radius, rayCount = 6) {
  const v = mesh.vertices,
    out = new Float32Array(v.length / 11);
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
    bias = light.bias ?? .005,
    count = soft > 0.01 ? 5 : 1;
  for (let j = 0; j < out.length; j++) {
    const k = j * 11,
      n = unit([v[k + 3], v[k + 4], v[k + 5]]),
      ox = v[k] + n[0] * bias,
      oy = v[k + 1] + n[1] * bias,
      oz = v[k + 2] + n[2] * bias,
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
      rad = soft * (light.point ? 0.45/Math.max(.4,dist) : 0.12);
    let hit = 0;
    for (let i = 0; i < count; i++) {
      let angle = i * 2.399963,
        offset = rad * Math.sqrt(i/count),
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
// Native previews only pre-bake single-material meshes without scene lamps.
function visibilityInputs(light) {
  const {dir,point,distance,softness,bias,shadowStrength,aoStrength,specularStrength,aoRadius,aoSamples}=light;
  return {dir,point,distance,softness,bias,shadowStrength,aoStrength,specularStrength,aoRadius,aoSamples};
}
function getVisibility(mesh, light, deferBake = false) {
  const bakeKey=mesh.motion || mesh.baked ? JSON.stringify(visibilityInputs(light)) : null;
  if (mesh.baked && !light.lamps?.length && mesh.baked.key===bakeKey)
    return mesh.baked.values;
  // Animation and unrelated redraws can also arrive while lighting is being edited.
  if (deferBake && visibilityCache?.mesh === mesh && visibilityCache.packed) return visibilityCache.packed;
  if (!visibilityCache || visibilityCache.mesh !== mesh)
    visibilityCache = {
      mesh,
      tree: null,
      ao: null,
      shadow: null,
      lamps: [],
      key: "",
      lampKey: [],
      packed: null,
    };
  const c = visibilityCache,
    n = mesh.vertices.length / 11,
    key = JSON.stringify([light.dir, light.point, light.distance, light.softness,light.bias]),
    lamps=light.lamps || [],
    needAO=light.aoStrength>0 || light.specularStrength>0,
    needLamps=lamps.some(l=>l.shadow.strength>0);
  if ((needAO || light.shadowStrength>0 || needLamps) && !c.tree) c.tree = buildRayTree(mesh);
  const radius = (mesh.scene ? 1.15 : .58) * (light.aoRadius ?? 1);
  const samples = light.aoSamples ?? 6;
  if (needAO && (!c.ao || c.radius !== radius || c.samples !== samples)) {
    c.ao = bakeAO(mesh, c.tree, radius, samples);
    c.radius = radius;
    c.samples = samples;
    c.packed = null;
  }
  if (light.shadowStrength>0 && (!c.shadow || c.key !== key)) {
    c.shadow = bakeShadows(mesh, c.tree, light);
    c.key = key;
    c.packed = null;
  }
  for (const [i,l] of lamps.entries()) {
    const lampKey=JSON.stringify([l.pos,l.shadow.softness,light.bias]);
    if (!l.shadow.strength || c.lampKey[i]===lampKey) continue;
    c.lamps[i]=bakeShadows(mesh,c.tree,{
      dir:unit(l.pos),distance:Math.hypot(...l.pos),point:true,softness:l.shadow.softness,bias:light.bias
    });
    c.lampKey[i]=lampKey;
    c.packed=null;
  }
  if (!c.packed) {
    c.packed = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) {
      c.packed[i * 5] = c.shadow ? c.shadow[i] : 1;
      c.packed[i * 5 + 1] = c.ao ? c.ao[i] : 1;
      for (let j = 0; j < 3; j++) c.packed[i * 5 + 2 + j] = c.lamps?.[j]?.[i] ?? 1;
    }
  }
  if(mesh.motion && !lamps.length)mesh.baked={key:bakeKey,values:c.packed};
  return c.packed;
}
