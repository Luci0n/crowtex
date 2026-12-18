"use strict";

/* Clip software-rendered triangles at the same near plane as the GPU. */
function clipSoftwareMesh(mesh, mvp, visibility) {
  const src = mesh.vertices,
    idx = mesh.indices,
    w = new Float32Array(src.length / 11);
  let behind = false;
  const near = 0.046;
  for (let j = 0; j < w.length; j++) {
    const i = j * 11;
    w[j] = mvp[3] * src[i] + mvp[7] * src[i + 1] + mvp[11] * src[i + 2] + mvp[15];
    if (w[j] < near) behind = true;
  }
  if (!behind) return { mesh, visibility };
  const verts = Array.from(src),
    vis = Array.from(visibility),
    indices = [],
    groups = [];
  function intersect(a, b) {
    const t = clamp((near - w[a]) / (w[b] - w[a]), 0, 1),
      v = verts.length / 11;
    for (let k = 0; k < 11; k++) verts.push(mix(src[a * 11 + k], src[b * 11 + k], t));
    for (let k = 0; k < 5; k++) vis.push(mix(visibility[a * 5 + k], visibility[b * 5 + k], t));
    return v;
  }
  for (const g of mesh.groups) {
    const start = indices.length;
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const a = idx[i],
        b = idx[i + 1],
        c = idx[i + 2],
        frontA = w[a] >= near,
        frontB = w[b] >= near,
        frontC = w[c] >= near;
      if (frontA && frontB && frontC) {
        indices.push(a, b, c);
        continue;
      }
      if (!frontA && !frontB && !frontC) continue;
      const tri = [a, b, c],
        poly = [];
      for (let k = 0; k < 3; k++) {
        const p = tri[k],
          q = tri[(k + 1) % 3],
          fp = w[p] >= near,
          fq = w[q] >= near;
        if (fp) poly.push(p);
        if (fp !== fq) poly.push(intersect(p, q));
      }
      for (let j = 1; j < poly.length - 1; j++) indices.push(poly[0], poly[j], poly[j + 1]);
    }
    groups.push({ ...g, start, count: indices.length - start });
  }
  return {
    mesh: { ...mesh, vertices: new Float32Array(verts), indices: new Uint32Array(indices), groups },
    visibility: new Float32Array(vis),
  };
}

function studioLight(rx, ry, rz, roughness) {
  const spread = 0.021 + 0.3 * roughness,
    front = smoothstep(0.12, 0.64, rz);
  const key =
    (1 - smoothstep(0.14, 0.14 + spread, Math.abs(rx + 0.29 - ry * 0.34))) *
    (1 - smoothstep(0.38, 0.38 + spread, Math.abs(ry - 0.22)));
  const strip =
    (1 - smoothstep(0.075, 0.075 + spread, Math.abs(rx - 0.43 + ry * 0.23))) *
    (1 - smoothstep(0.38, 0.38 + spread, Math.abs(ry + 0.15)));
  const bank =
    smoothstep(0.58 - spread, 0.7, Math.abs(rx)) * (1 - smoothstep(0.28, 0.34 + spread, Math.abs(ry - 0.1)));
  const rib = 1 - smoothstep(0.015, 0.02 + spread * 0.48, Math.abs(rz - 0.45 + ry * 0.16));
  const bounce = 1 - smoothstep(-0.48, -0.06, ry),
    sky = smoothstep(-0.08, 0.68, ry);
  return [0.045, 0.05, 0.063].map((base, i) => {
    const room = mix(base, [0.23, 0.265, 0.31][i], sky) + [0.095, 0.078, 0.062][i] * bounce;
    const panels =
      front * ([1.32, 1.26, 1.17][i] * key + [0.72, 0.84, 0.98][i] * strip) +
      [0.76, 0.84, 0.93][i] * bank * (1 - rib * 0.85);
    return room + panels * (1 - roughness * 0.85);
  });
}
function softwareSunTree(mesh, eye) {
  const groups = mesh.groups.filter(group => sceneGroupVisible(group,eye));
  const key = groups.map(g => g.start).join(",");
  if(visibilityCache?.mesh!==mesh)visibilityCache={mesh,lamps:[],lampKey:[]};
  const cache = visibilityCache;
  if (cache.sunGroups !== key) {
    cache.sunGroups = key;
    if (groups.length === mesh.groups.length) {
      cache.sunTree = cache.tree ??= buildRayTree(mesh);
    } else {
      const indices = new Uint32Array(groups.reduce((sum,g) => sum+g.count, 0));
      let offset = 0;
      for (const group of groups) {
        indices.set(mesh.indices.subarray(group.start,group.start+group.count), offset);
        offset += group.count;
      }
      cache.sunTree = buildRayTree({vertices:mesh.vertices, indices});
    }
  }
  return cache.sunTree;
}
function sunBlocked(light, pos, nx, ny, nz) {
  if (!light.sunTree) return false;
  const [x,y,z] = light.sun.dir, bias = light.bias;
  return rayOccluded(light.sunTree,pos[0]+bias*nx,pos[1]+bias*ny,pos[2]+bias*nz,x,y,z,Infinity);
}
function diffuseSky(x, y, z, light, blocked) {
  if (!light.skyPower || !light.atlas) return null;
  const ray = rotateEnvironment(x,y,z,light.environmentRotation);
  const cosine = blocked ? Math.max(0,dot([x,y,z],light.sun.dir)) : 0;
  return skyRadiance(light.atlas,...ray).map((value,i) => {
    const direct = blocked ? Math.min(.9*value, light.sun.energy[i]*cosine) : 0;
    return (value-direct)*light.skyPower;
  });
}
function environmentLight(x, y, z, roughness, light) {
  const direction = light.environmentRotation ? rotateEnvironment(x, y, z, light.environmentRotation) : [x, y, z];
  if (light.atlas) return skyRadiance(light.atlas, ...direction, roughness);
  if (light.environment)
    return sampleEnvironment(light.environment, ...direction, roughness * 6).map((c) =>
      mix(c * c * (1.55 + 1.65 * smoothstep(0.62, 1, c)), 0.23, roughness * 0.85),
    );
  return studioLight(...direction, roughness);
}
function glassLightingProfile(profile) {
  return profile === "cracked" || profile === "broken" ? 2 : +!!profile;
}
function previewSampleAt(w, h, fu, fv, stride = 4) {
  const ix = Math.floor(fu),
    iy = Math.floor(fv),
    wx = frac(fu),
    wy = frac(fv);
  const left = clamp(ix, 0, w - 1) * stride,
    right = clamp(ix + 1, 0, w - 1) * stride,
    top = clamp(iy, 0, h - 1) * w * stride,
    bottom = clamp(iy + 1, 0, h - 1) * w * stride;
  return (map, c) =>
    mix(
      mix(map[top + left + c], map[top + right + c], wx),
      mix(map[bottom + left + c], map[bottom + right + c], wx),
      wy,
    );
}
function previewGlassWall(cutout, tw, th, u, v, face, tangent, view) {
  const bitangent = cross(face, tangent),
    s = -0.0046 / Math.max(0.3, Math.abs(dot(view, face)));
  const x = u * tw - 0.5,
    y = (1 - v) * th - 0.5,
    shiftX = s * dot(view, tangent) * tw,
    shiftY = -s * dot(view, bitangent) * th;
  const gap = (x, y) => previewSampleAt(tw, th, x, y, 1)(cutout, 0) / 255;
  const front = gap(x, y);
  if (front <= 0.55) return null;
  const innerX = x + shiftX,
    innerY = y + shiftY,
    wall = smoothstep(0.1, 0.72, front - gap(innerX, innerY));
  if (wall <= 0.015) return null;
  const edgeX = x + shiftX * 0.5,
    edgeY = y + shiftY * 0.5;
  let gx = gap(edgeX + 1, edgeY) - gap(edgeX - 1, edgeY),
    gy = gap(edgeX, edgeY - 1) - gap(edgeX, edgeY + 1);
  if (Math.hypot(gx, gy) <= 0.002) {
    gx = -shiftX / tw;
    gy = shiftY / th;
  }
  const length = Math.hypot(gx, gy) || 1;
  const normal = unit(
    tangent.map((t, i) => (t * gx + bitangent[i] * gy) / length + face[i] * 0.22 * Math.sign(dot(view, face))),
  );
  const facing = dot(view, normal),
    fresnel = 0.04 + 0.96 * (1 - clamp(Math.abs(facing), 0, 1)) ** 5;
  const reflected = normal.map((n, i) => 2 * facing * n - view[i]);
  return { wall, normal, fresnel, reflected, innerX, innerY };
}
function softwareParallax(tex, u, v, du, dv, steps, clampUV) {
  const address = clampUV ? (value) => clamp(value, 0, 1) : frac;
  let x = u + du * 0.5,
    y = v + dv * 0.5,
    previous = -1;
  const dx = du / steps,
    dy = dv / steps;
  for (let i = 0; i <= steps; i++) {
    const ix = Math.min(tex.w - 1, Math.floor(address(x) * tex.w));
    const iy = Math.min(tex.h - 1, Math.floor((1 - address(y)) * tex.h));
    const hit = i / steps + tex.height[(iy * tex.w + ix) * 4] / 255 - 1;
    if (hit >= 0 || i === steps) {
      const weight = clamp(hit / Math.max(0.0001, hit - previous), 0, 1);
      return [address(x + dx * weight), address(y + dy * weight)];
    }
    previous = hit;
    x -= dx;
    y -= dy;
  }
  return [address(u), address(v)];
}
function rasterizeMaterial(
  mesh,
  view,
  eye,
  light,
  repeat,
  mode,
  materials,
  w,
  h,
  wire = false,
  visibility = null,
  sceneRange = 1,
  thumbnail = false,
  orthoDirection = null,
  bloomBoost = false,
  bake = null,
) {
  const rgba = new Uint8ClampedArray(w * h * 4),
    depth = new Float32Array(w * h).fill(Infinity),
    verts = mesh.vertices,
    idx = mesh.indices,
    trans = new Float32Array((verts.length / 11) * 4);
  for (let j = 0; j < verts.length / 11; j++) {
    let i = j * 11,
      k = j * 4,
      x = verts[i],
      y = verts[i + 1],
      z = verts[i + 2],
      cw = view[3] * x + view[7] * y + view[11] * z + view[15],
      cx = view[0] * x + view[4] * y + view[8] * z + view[12],
      cy = view[1] * x + view[5] * y + view[9] * z + view[13],
      cz = view[2] * x + view[6] * y + view[10] * z + view[14];
    trans[k] = ((cx / cw) * 0.5 + 0.5) * w;
    trans[k + 1] = (0.5 - (cy / cw) * 0.5) * h;
    trans[k + 2] = cz / cw;
    trans[k + 3] = 1 / cw;
  }
  const edge = (ax, ay, bx, by, x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax),
    inv255 = 1 / 255;
  const mapMask = bake?.mask || (thumbnail ? allPreviewMaps : previewMapUsage()),
    card = thumbnail || (!bake && isCardMesh(meshState.type));
  const wireOnly = mode === "wireframe";
  wire = wire || wireOnly;
  for (const group of mesh.groups) {
    if (!thumbnail && !sceneGroupVisible(group, eye)) continue;
    const tex = materials[group.surface] || materials.main,
      tw = tex.w,
      th = tex.h,
      color = tex.albedo,
      norm = tex.normal,
      rough = tex.roughness,
      flip = tex.flip,
      mask = previewMaskFor(group.surface, mapMask),
      diagnostic = shadingMaps.has(mode) ? diagnosticPixels(tex, mode) : null,
      filtered = !!(tex.hasGlazing || tex.maps?.source.contactShadow || tex.glassProfile),
      outScale = 1 / sceneRange;
    const gain = emissionGain(tex),
      pane = mode === "lit" && glassLightingProfile(tex.glassProfile) === 2,
      brokenPane = tex.glassProfile === "broken";
    const cutout = pane && mask.opacity ? tex.maps?.source.glassCutout : null;
    const rep = group.imported ? 1 : repeat,
      parallax = thumbnail || bake ? null : parallaxDepth(group, tex, mask, rep, mode);
    const clampRelief = rep === 1 && mesh.plane && tex.maps?.source.wrap === false;
    for (let t = group.start; t < group.start + group.count; t += 3) {
      let ia = idx[t],
        ib = idx[t + 1],
        ic = idx[t + 2],
        a = ia * 4,
        b = ib * 4,
        c = ic * 4,
        ax = trans[a],
        ay = trans[a + 1],
        bx = trans[b],
        by = trans[b + 1],
        cx = trans[c],
        cy = trans[c + 1];
      if (trans[a + 3] <= 0 || trans[b + 3] <= 0 || trans[c + 3] <= 0) continue;
      const area = edge(ax, ay, bx, by, cx, cy);
      if (Math.abs(area) < 0.0001 || (mesh.scene && area > 0)) continue;
      const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
        maxX = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx))),
        minY = Math.max(0, Math.floor(Math.min(ay, by, cy))),
        maxY = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy))),
        va = ia * 11,
        vb = ib * 11,
        vc = ic * 11;
      let taps = null;
      if (brokenPane && mode === "lit") {
        // Approximate the texel footprint of a screen pixel on this projected triangle.
        const ub = (verts[vb + 9] - verts[va + 9]) * tw * rep,
          uc = (verts[vc + 9] - verts[va + 9]) * tw * rep;
        const vbTex = (verts[va + 10] - verts[vb + 10]) * th * rep,
          vcTex = (verts[va + 10] - verts[vc + 10]) * th * rep;
        const ux = (ub * (cy - ay) - uc * (by - ay)) / area,
          uy = (uc * (bx - ax) - ub * (cx - ax)) / area;
        const vx = (vbTex * (cy - ay) - vcTex * (by - ay)) / area,
          vy = (vcTex * (bx - ax) - vbTex * (cx - ax)) / area;
        if (Math.max(Math.hypot(ux, vx), Math.hypot(uy, vy)) > 1.6)
          taps = [
            [clamp((ux + uy) * 0.25, -4, 4), clamp((vx + vy) * 0.25, -4, 4)],
            [clamp((ux - uy) * 0.25, -4, 4), clamp((vx - vy) * 0.25, -4, 4)],
          ];
      }
      for (let y = minY; y <= maxY; y++)
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5,
            py = y + 0.5,
            a0 = edge(bx, by, cx, cy, px, py) / area,
            b0 = edge(cx, cy, ax, ay, px, py) / area,
            c0 = 1 - a0 - b0;
          if (a0 < -0.00001 || b0 < -0.00001 || c0 < -0.00001) continue;
          const p = y * w + x,
            z = a0 * trans[a + 2] + b0 * trans[b + 2] + c0 * trans[c + 2];
          if (z >= depth[p]) continue;
          const edgePx = wire
            ? Math.min(
                (a0 * Math.abs(area)) / (Math.hypot(cx - bx, cy - by) || 1),
                (b0 * Math.abs(area)) / (Math.hypot(ax - cx, ay - cy) || 1),
                (c0 * Math.abs(area)) / (Math.hypot(bx - ax, by - ay) || 1),
              )
            : Infinity;
          if (wireOnly) {
            depth[p] = z;
            const out = p * 4;
            rgba[out] = 184;
            rgba[out + 1] = 201;
            rgba[out + 2] = 207;
            rgba[out + 3] = Math.round(255 * (1 - smoothstep(0.25, 0.88, edgePx)));
            continue;
          }
          let k0 = a0 * trans[a + 3],
            k1 = b0 * trans[b + 3],
            k2 = c0 * trans[c + 3],
            den = k0 + k1 + k2;
          k0 /= den;
          k1 /= den;
          k2 /= den;
          const interpolate = (k) => verts[va + k] * k0 + verts[vb + k] * k1 + verts[vc + k] * k2;
          const vis = visibility
              ? mix(
                  1,
                  visibility[ia * 5] * k0 + visibility[ib * 5] * k1 + visibility[ic * 5] * k2,
                  light.shadowStrength ?? 0,
                )
              : 1,
            access = visibility ? visibility[ia * 5 + 1] * k0 + visibility[ib * 5 + 1] * k1 + visibility[ic * 5 + 1] * k2 : 1,
            occ = mix(1, Math.max(0, access) ** (light.aoContrast ?? 1), light.aoStrength ?? 0);
          let u = card ? clamp(interpolate(9), 0, 1) : frac(interpolate(9) * rep),
            v = card ? clamp(interpolate(10), 0, 1) : frac(interpolate(10) * rep);
          if (parallax) {
            const n = unit([interpolate(3), interpolate(4), interpolate(5)]);
            const tangent = [interpolate(6), interpolate(7), interpolate(8)],
              along = dot(tangent, n);
            const t = unit(tangent.map((value, i) => value - along * n[i])),
              b = cross(n, t);
            const look =
              orthoDirection || unit([eye[0] - interpolate(0), eye[1] - interpolate(1), eye[2] - interpolate(2)]);
            const facing = Math.abs(dot(look, n)),
              divisor = Math.max(0.18, facing),
              fade = smoothstep(0.045, 0.19, facing);
            [u, v] = softwareParallax(
              tex,
              interpolate(9) * rep,
              interpolate(10) * rep,
              clamp((dot(look, t) * parallax[0]) / divisor, -0.18, 0.18) * fade,
              clamp((dot(look, b) * parallax[1]) / divisor, -0.18, 0.18) * fade,
              Math.round(mix(16, 8, facing)),
              clampRelief,
            );
          }
          const sx = Math.min(tw - 1, Math.floor(u * tw)),
            sy = Math.min(th - 1, Math.floor((1 - v) * th)),
            q = (sy * tw + sx) * 4;
          let sample = null;
          if (filtered && !diagnostic && (mode === "lit" || (brokenPane && mode === "unlit"))) {
            const fu = u * tw - 0.5,
              fv = (1 - v) * th - 0.5;
            sample = previewSampleAt(tw, th, fu, fv);
            if (taps) {
              const [[dx, dy], [ex, ey]] = taps;
              const aTap = previewSampleAt(tw, th, fu + dx, fv + dy),
                bTap = previewSampleAt(tw, th, fu - dx, fv - dy);
              const cTap = previewSampleAt(tw, th, fu + ex, fv + ey),
                dTap = previewSampleAt(tw, th, fu - ex, fv - ey);
              sample = (map, c) => (aTap(map, c) + bTap(map, c) + cTap(map, c) + dTap(map, c)) * 0.25;
            }
          }
          let opacity = diagnostic
            ? isCardMesh(meshState.type) && mode !== "opacity"
              ? (tex.aux || color)[q + 3] * inv255
              : 1
            : mode === "geometry" || !mask.opacity
              ? 1
              : (brokenPane && sample ? sample(tex.aux || color, 3) : (tex.aux?.[q + 3] ?? color[q + 3])) * inv255;
          if (cutout && cutout[q / 4] > 70) {
            const face = unit([interpolate(3), interpolate(4), interpolate(5)]),
              t = [interpolate(6), interpolate(7), interpolate(8)];
            const tangent = unit(t.map((v, i) => v - face[i] * dot(t, face))),
              pos = [interpolate(0), interpolate(1), interpolate(2)];
            const view = unit(eye.map((v, i) => v - pos[i]));
            const wall = previewGlassWall(cutout, tw, th, u, v, face, tangent, view);
            if (wall) {
              depth[p] = z;
              const delta = light.dir.map((d, i) => d * light.distance - pos[i]),
                atten = light.point ? 1 / (1 + 0.19 * dot(delta, delta)) : 1;
              const L = light.point ? unit(delta) : light.dir,
                H = unit(L.map((v, i) => v + view[i]));
              const key = Math.max(0, dot(wall.normal, H)) ** 24 * 0.48 * light.power * atten * vis;
              const specVis=mix(1,access*(light.specularMap ? (tex.aux?.[q] ?? 255)*inv255 : 1),light.specularStrength ?? 0);
              const lighting = environmentLight(...wall.reflected, 0.18, light).map((c) =>
                clamp(c * (light.studio || 0) * wall.fresnel * specVis + key, 0, 0.85),
              );
              const fog =
                1 -
                Math.exp(
                  -(light.fogDensity || 0) * Math.max(0, Math.hypot(...eye.map((v, i) => v - pos[i])) - 0.8),
                );
              const wallSky = diffuseSky(...wall.normal, light, sunBlocked(light,pos,...face));
              const tint = previewSampleAt(tw, th, wall.innerX, wall.innerY),
                out = p * 4;
              for (let c = 0; c < 3; c++)
                rgba[out + c] =
                  mix(
                    (mask.albedo ? tint(color, c) * inv255 : 0.48) * ([0.48, 0.56, 0.53][c] + (wallSky?.[c] ?? 0)*.35) + lighting[c],
                    light.fogColor?.[c] ?? 0,
                    fog,
                  ) *
                  255 *
                  outScale;
              rgba[out + 3] =
                clamp(
                  opacity +
                    wall.wall *
                      (0.28 + (0.2126 * lighting[0] + 0.7152 * lighting[1] + 0.0722 * lighting[2]) * 0.6),
                  0,
                  1,
                ) * 255;
              continue;
            }
          }
          if (opacity < 0.02) continue;
          depth[p] = z;
          const out = p * 4;
          if (diagnostic) {
            rgba[out] = diagnostic[q];
            rgba[out + 1] = diagnostic[q + 1];
            rgba[out + 2] = diagnostic[q + 2];
          } else if (mode === "unlit") {
            for (let c = 0; c < 3; c++)
              rgba[out + c] = (mask.albedo ? (sample?.(color, c) ?? color[q + c]) : 163) * outScale;
          } else {
            let nx = interpolate(3),
              ny = interpolate(4),
              nz = interpolate(5),
              nlen = Math.hypot(nx, ny, nz) || 1;
            nx /= nlen;
            ny /= nlen;
            nz /= nlen;
            let tx = interpolate(6),
              ty = interpolate(7),
              tz = interpolate(8),
              dp = tx * nx + ty * ny + tz * nz;
            tx -= nx * dp;
            ty -= ny * dp;
            tz -= nz * dp;
            let tl = Math.hypot(tx, ty, tz) || 1;
            tx /= tl;
            ty /= tl;
            tz /= tl;
            let nxMap = norm[q],
              nyMap = norm[q + 1],
              nzMap = norm[q + 2],
              roughMap = rough[q],
              glassColor = null;
            if (sample) {
              nxMap = sample(norm, 0);
              nyMap = sample(norm, 1);
              nzMap = sample(norm, 2);
              roughMap = sample(rough, 0);
              if (tex.glassProfile) glassColor = [sample(color, 0), sample(color, 1), sample(color, 2)];
            }
            const influence = mode === "geometry" || !mask.normal ? 0 : light.normalInfluence,
              bx2 = ny * tz - nz * ty,
              by2 = nz * tx - nx * tz,
              bz2 = nx * ty - ny * tx,
              lx = (nxMap * inv255 * 2 - 1) * influence,
              ly = (nyMap * inv255 * 2 - 1) * flip * influence,
              lz = mask.normal ? nzMap * inv255 * 2 - 1 : 1;
            let X = tx * lx + bx2 * ly + nx * lz,
              Y = ty * lx + by2 * ly + ny * lz,
              Z = tz * lx + bz2 * ly + nz * lz,
              N = Math.hypot(X, Y, Z) || 1;
            X /= N;
            Y /= N;
            Z /= N;
            let vx = orthoDirection?.[0] ?? (eye[0] - interpolate(0)),
              vy = orthoDirection?.[1] ?? (eye[1] - interpolate(1)),
              vz = orthoDirection?.[2] ?? (eye[2] - interpolate(2)),
              vl = Math.hypot(vx, vy, vz) || 1;
            vx /= vl;
            vy /= vl;
            vz /= vl;
            const pos = [interpolate(0), interpolate(1), interpolate(2)],
              delta = light.dir.map((d, i) => d * light.distance - pos[i]),
              atten = light.point ? 1 / (1 + 0.19 * dot(delta, delta)) : 1,
              L = light.point ? unit(delta) : light.dir,
              F = unit([-L[0], 0.35, -L[2]]);
            let hx = L[0] + vx,
              hy = L[1] + vy,
              hz = L[2] + vz,
              hl = Math.hypot(hx, hy, hz) || 1;
            hx /= hl;
            hy /= hl;
            hz /= hl;
            const diff = Math.max(0, X * L[0] + Y * L[1] + Z * L[2]) * light.power * atten * vis,
              fill = Math.max(0, X * F[0] + Y * F[1] + Z * F[2]) * light.fill,
              r = mode === "geometry" || !mask.roughness ? 0.65 : roughMap * inv255,
              sp =
                Math.pow(Math.max(0, X * hx + Y * hy + Z * hz), mix(92, 5, r)) *
                (1 - r) *
                0.44 *
                0.37 *
                light.power *
                atten *
                vis,
              ao =
                mode === "geometry" || !mask.occlusion
                  ? 1
                  : mix(1, ((tex.aux?.[q] ?? 255) * inv255) ** (light.aoContrast ?? 1), +mask.occlusion),
              metal = mode === "geometry" || !mask.metallic ? 0 : (tex.aux?.[q + 1] ?? 0) * inv255,
              emission =
                mode === "geometry" || !mask.emission ? 0 : (tex.aux?.[q + 2] ?? 0) * inv255 * +mask.emission;
            let dr = 0,
              dg = 0,
              db = 0,
              sr = 0,
              sg = 0,
              sb = 0;
            for (let j = 0; j < (light.lamps?.length || 0); j++) {
              const lamp = light.lamps[j],
                dx = lamp.pos[0] - pos[0],
                dy = lamp.pos[1] - pos[1],
                dz = lamp.pos[2] - pos[2],
                d2 = dx * dx + dy * dy + dz * dz,
                dl = Math.sqrt(d2) || 1,
                ux = dx / dl,
                uy = dy / dl,
                uz = dz / dl,
                lv = visibility
                  ? mix(
                      1,
                      visibility[ia * 5 + 2 + j] * k0 +
                        visibility[ib * 5 + 2 + j] * k1 +
                        visibility[ic * 5 + 2 + j] * k2,
                      lamp.shadow?.strength ?? light.shadowStrength ?? 0,
                    )
                  : 1,
                fall = (lamp.power / (1 + 0.85 * d2)) * lv,
                df = Math.max(0, X * ux + Y * uy + Z * uz) * fall;
              let qx = ux + vx,
                qy = uy + vy,
                qz = uz + vz,
                ql = Math.hypot(qx, qy, qz) || 1;
              const sf =
                Math.pow(Math.max(0, (X * qx + Y * qy + Z * qz) / ql), mix(92, 5, r)) * (1 - r) * fall * 0.15;
              dr += lamp.color[0] * df;
              dg += lamp.color[1] * df;
              db += lamp.color[2] * df;
              sr += lamp.color[0] * sf;
              sg += lamp.color[1] * sf;
              sb += lamp.color[2] * sf;
            }
            const facing = clamp(X * vx + Y * vy + Z * vz, 0, 1),
              refl = (1 - facing) ** 5,
              transmission = pane ? 0.53 + 0.47 * opacity : 1;
            const glazing =
              tex.hasGlazing && mode === "lit" ? (sample ? sample(rough, 1) : rough[q + 1]) * inv255 : 0;
            const gloss = tex.glassProfile ? 0 : (1 - smoothstep(0.065, 0.21, r)) * (1 - metal) * (1 - glazing);
            const paneTransmission = (1 - clamp(glazing * light.studio * (0.32 + 0.36 * refl) * (1 - r), 0, 0.85))
              * (1 - gloss * (0.075 + 0.70 * refl) * Math.min(1, light.studio));
            const specAccess=clamp(access*(light.specularMap ? (tex.aux?.[q] ?? 255)*inv255 : 1),0,1);
            const specVis=mix(1,specAccess**(1+(1-r)*(1+refl)),light.specularStrength ?? 0);
            const studioScale =
                mode === "geometry"
                  ? 0
                  : light.studio *
                    specVis *
                    mix(
                      (1 - r) ** 2 *
                        (tex.glassProfile ? 1.95 : mix(0.54, 1.95, Math.sqrt(glazing))) *
                        (1 + glazing * r),
                      1,
                      metal,
                    ),
              studio = studioScale
                ? environmentLight(2 * facing * X - vx, 2 * facing * Y - vy, 2 * facing * Z - vz, r, light)
                : null;
            const blocked = sunBlocked(light,pos,nx,ny,nz);
            const sky = diffuseSky(X,Y,Z,light,blocked);
            if (blocked && studio) {
              const ray = [2*facing*X-vx,2*facing*Y-vy,2*facing*Z-vz];
              const lobe = smoothstep(1-Math.max(.002,r*r*.65),1,dot(ray,light.sun.dir));
              for (let i=0;i<3;i++) studio[i] *= 1-.92*lobe;
            }
            const limit = light.atlas ? sceneRange ** 2.2 : 1;
            const fog = 1 - Math.exp(-(light.fogDensity || 0) * Math.max(0, vl - 0.8));
            for (let channel = 0; channel < 3; channel++) {
              const source = (glassColor?.[channel] ?? color[q + channel]) * inv255,
                base = mode === "geometry" || !mask.albedo ? 0.64 : source,
                key = light.color[channel],
                ld = channel === 0 ? dr : channel === 1 ? dg : db,
                ls = channel === 0 ? sr : channel === 1 ? sg : sb;
              const reflected = (studio?.[channel] ?? 0) * mix(
                studioScale * mix(mix(0.04 + 0.36 * glazing, Math.pow(base, 2.2), metal), 1, refl),
                light.studio * specVis * mix(0.125, 0.94, refl) * (1 - r), gloss);
              let val = Math.pow(
                clamp(
                  (Math.pow(base, 2.2) *
                    ((light.ambient + (sky?.[channel] ?? 0)) * occ + key * diff * 0.9 + fill * [0.6, 0.8, 1][channel] * occ + ld) *
                    ao *
                    (1 - metal * 0.72) *
                    transmission +
                    (key * sp + ls) * mix(0.35, Math.pow(base, 2.2) * 3, metal)) *
                    paneTransmission +
                    reflected,
                  0,
                  limit,
                ),
                1 / 2.2,
              );
              if (mode !== "geometry") {
                const emit = tex.emissive ? 1 : emission * gain;
                const tint = tex.emissionRGB ? tex.emissionRGB[(q>>2)*3+channel]*inv255 : source;
                const backlit = glazing && emit && mask.albedo
                  ? Math.pow(Math.min(limit, Math.pow(tint, 2.2) + reflected * smoothstep(0, 0.12, glazing)), 1 / 2.2)
                  : tint;
                val =
                  mix(val, backlit, Math.min(1, emit)) +
                  tint * (Math.max(0, emit - 1) + emit * 0.82 * Number(bloomBoost));
              }
              rgba[out + channel] = mix(val, light.fogColor?.[channel] ?? 0, fog) * 255 * outScale;
            }
            if (pane)
              opacity += (1 - opacity) * refl * smoothstep(0.05, 0.28, opacity) * Math.min(1, light.studio ?? 0);
          }
          if (edgePx < 0.6) {
            rgba[out] = mix(rgba[out], 188 * outScale, 0.75);
            rgba[out + 1] = mix(rgba[out + 1], 200 * outScale, 0.75);
            rgba[out + 2] = mix(rgba[out + 2], 205 * outScale, 0.75);
          }
          rgba[out + 3] = opacity * 255;
        }
    }
  }
  return rgba;
}
function postBackdrop(u, v, p) {
  if (p.walk) return p.background;
  const d = Math.hypot((u - 0.5) / 0.71, (v - 0.42) / 0.82),
    a = d < 0.53 ? clamp(d / 0.53, 0, 1) : clamp((d - 0.53) / 0.32, 0, 1);
  return d < 0.53
    ? [mix(0.157, 0.078, a), mix(0.161, 0.082, a), mix(0.161, 0.082, a)]
    : [mix(0.078, 0.035, a), mix(0.082, 0.035, a), mix(0.082, 0.035, a)];
}
function gradePreviewRGB(rgb, p) {
  const luminosity = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2],
    exposure = Math.pow(2, p.exposure * 2),
    filmic = (x) => (x * (0.15 * x + 0.05) + 0.004) / (x * (0.15 * x + 0.5) + 0.06) - 0.02 / 0.3;
  for (let c = 0; c < 3; c++) {
    let x = rgb[c];
    if (p.tone) {
      x = Math.pow(Math.max(0, x), 2.2) * exposure;
      x =
        p.tone === 1
          ? filmic(x) / filmic(11.2)
          : p.tone === 2
            ? (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)
            : x / (1 + x);
      x = Math.pow(clamp(x, 0, 1), 1 / 2.2);
    } else x *= Math.pow(exposure, 1 / 2.2);
    rgb[c] = (Math.pow(Math.max(0, x), 1 / Math.max(0.5, p.gamma)) - 0.5) * p.contrast + 0.5 + p.brightness;
  }
  let l = luminosity(rgb);
  for (let c = 0; c < 3; c++) rgb[c] = mix(l, rgb[c], p.saturation);
  if (p.balance) {
    l = clamp(luminosity(rgb), 0, 1);
    const lo = 1 - smoothstep(0.15, 0.56, l),
      hi = smoothstep(0.45, 0.88, l),
      mid = Math.max(0, 1 - lo - hi),
      t = [0, 1, 2].map(
        (c) => (p.shadows[c] * lo + p.midtones[c] * mid + p.highlights[c] * hi) * p.balance * 0.33,
      ),
      bias = p.preserve ? luminosity(t) : 0;
    for (let c = 0; c < 3; c++) rgb[c] += t[c] - bias;
  }
  return rgb.map((v) => clamp(v, 0, 1));
}
function grainPermute(x) {
  return ((x * 13 + 19) * x) % 509;
}
function filmRandom(x, y, seed) {
  const a = (x + grainPermute(seed % 509)) % 509;
  const b = grainPermute((y * 11 + seed * 17 + a * 3) % 509);
  return grainPermute((a + b * 13 + grainPermute((seed * 3 + y * 7) % 509)) % 509) / 508;
}
function filmNoise(x, y, seed) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = smooth(x - ix),
    fy = smooth(y - iy);
  return mix(
    mix(filmRandom(ix, iy, seed), filmRandom(ix + 1, iy, seed), fx),
    mix(filmRandom(ix, iy + 1, seed), filmRandom(ix + 1, iy + 1, seed), fx),
    fy,
  );
}
function screenGrain(rgb, x, y, p) {
  const l = clamp(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2], 0, 1);
  const response =
    0.25 + 0.75 * mix(Math.sqrt(Math.max(0, 4 * l * (1 - l))), p.grainBias < 0 ? 1 - l : l, Math.abs(p.grainBias));
  const gx = (x + 0.5) / p.grainSize,
    gy = (y + 0.5) / p.grainSize,
    seed = p.grainFrame % 509;
  const sample = (offset) =>
    (filmNoise(gx, gy, seed + offset) - 0.5) * 0.7 +
    (filmNoise(gx * 1.9, gy * 1.9, seed + offset + 17) - 0.5) * 0.3;
  const noise = sample(0),
    scale = response * p.grain * 0.18;
  for (let c = 0; c < 3; c++)
    rgb[c] += mix(noise, p.grainColor ? sample(3 + c * 12) : noise, p.grainColor) * scale;
}
function applyScreenEffects(pixels, w, h, p, sceneRange = 1, replay = null) {
  p = {
    tone: 0,
    gamma: 1,
    brightness: 0,
    balance: 0,
    grainSize: 2,
    grainColor: 0,
    grainFrame: 0,
    grainBias: 0,
    knee: 0.1,
    chromaStart: 0,
    vignetteStart: 0.25,
    vignetteFeather: 1.12,
    scanPitch: 2,
    scanWidth: 0.5,
    ...p,
  };
  if (!postEnabled(p)) return pixels;
  const src = new Uint8ClampedArray(pixels),
    count = w * h,
    glow = p.bloom ? [] : null;
  if (glow) {
    const radius = Math.max(1, Math.round(((p.radius * Math.max(w, h)) / 750) * 0.62)),
      gate = new Float32Array(count),
      knee = Math.max(0.001, p.knee);
    for (let i = 0; i < count; i++) {
      const k = i * 4,
        brightness = (Math.max(src[k], src[k + 1], src[k + 2]) * sceneRange) / 255;
      const strength = smoothstep(p.threshold - knee, p.threshold + knee, brightness);
      gate[i] = (strength * strength * src[k + 3]) / 255;
    }
    for (let c = 0; c < 3; c++) {
      const field = new Float32Array(count);
      for (let i = 0; i < count; i++) field[i] = ((src[i * 4 + c] * sceneRange) / 255) * gate[i];
      glow[c] = blurField(
        blurField(blurField(field, w, h, radius, false), w, h, radius, false),
        w,
        h,
        radius,
        false,
      );
    }
  }
  const image = new Float32Array(count * 3),
    base = replay ? new Float32Array(count * 4) : null;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        k = i * 4,
        bg = p.transparent ? null : postBackdrop((x + 0.5) / w, (y + 0.5) / h, p),
        alpha = src[k + 3] / 255;
      for (let c = 0; c < 3; c++)
        image[i * 3 + c] = bg
          ? mix(bg[c], (src[k + c] * sceneRange) / 255, alpha)
          : (src[k + c] * sceneRange) / 255;
    }
  const at = (x, y) => clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1);
  const shifted = (x, y, c, center) => {
    const xx = clamp(x, 0, w - 1),
      yy = clamp(y, 0, h - 1),
      ix = Math.floor(xx),
      iy = Math.floor(yy),
      fx = xx - ix,
      fy = yy - iy;
    const alpha = src[center * 4 + 3],
      centerColor = image[center * 3 + c];
    const sample = (sx, sy) => {
      const index = at(sx, sy),
        color = image[index * 3 + c];
      return p.transparent ? mix(centerColor, color, clamp(src[index * 4 + 3] / Math.max(1, alpha), 0, 1)) : color;
    };
    return mix(
      mix(sample(ix, iy), sample(ix + 1, iy), fx),
      mix(sample(ix, iy + 1), sample(ix + 1, iy + 1), fx),
      fy,
    );
  };
  const needsGrade =
    p.tone || p.gamma !== 1 || p.brightness || p.exposure || p.saturation !== 1 || p.contrast !== 1 || p.balance;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        k = i * 4,
        sx = p.pixel > 1 ? Math.floor(x / p.pixel) * p.pixel + (p.pixel - 1) * 0.5 : x,
        sy = p.pixel > 1 ? Math.floor(y / p.pixel) * p.pixel + (p.pixel - 1) * 0.5 : y;
      const index = at(sx, sy),
        j = index * 3,
        nx = (x + 0.5) / w - 0.5,
        ny = (y + 0.5) / h - 0.5,
        lensRadius = Math.hypot(nx, ny) * 2;
      let rgb = [image[j], image[j + 1], image[j + 2]];
      if (p.chroma) {
        const strength = p.chroma * 0.018 * (p.chromaStart ? smoothstep(p.chromaStart, 1, lensRadius) : 1);
        rgb[0] = shifted(sx + nx * w * strength, sy + ny * h * strength, 0, index);
        rgb[2] = shifted(sx - nx * w * strength, sy - ny * h * strength, 2, index);
      }
      if (glow) {
        for (let c = 0; c < 3; c++) rgb[c] += glow[c][i] * p.bloom * 0.75 * (1 - clamp(rgb[c], 0, 1) * 0.65);
        if (!p.tone) {
          const peak = Math.max(1, ...rgb);
          for (let c = 0; c < 3; c++) rgb[c] /= peak;
        }
      }
      if (needsGrade) rgb = gradePreviewRGB(rgb, p);
      const edge = smoothstep(p.vignetteStart, p.vignetteStart + p.vignetteFeather, lensRadius);
      const line = clamp((y % p.scanPitch) + 1 - p.scanPitch * (1 - p.scanWidth), 0, 1);
      const shade = (1 - edge * p.vignette * 0.83) * (1 - line * p.scan * 0.6);
      if (base) {
        base[k] = rgb[0];
        base[k + 1] = rgb[1];
        base[k + 2] = rgb[2];
        base[k + 3] = shade;
      }
      if (p.grain) screenGrain(rgb, x, y, p);
      for (let c = 0; c < 3; c++) pixels[k + c] = clamp(rgb[c] * shade, 0, 1) * 255;
      pixels[k + 3] = p.transparent ? src[index * 4 + 3] : 255;
    }
  if (replay) replay.base = base;
  return pixels;
}
function replaySoftwareGrain(pixels, w, h, p, base) {
  const rgb = [0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      if (pixels[k + 3] === 0) continue;
      for (let c = 0; c < 3; c++) rgb[c] = base[k + c];
      screenGrain(rgb, x, y, p);
      for (let c = 0; c < 3; c++) pixels[k + c] = clamp(rgb[c] * base[k + 3], 0, 1) * 255;
    }
}
// A neutral backing keeps dark ink readable on the preview stage. Use
// processed pixels so palettes, layers and custom ink colors are respected.
const decalBackingCache = new WeakMap();
function needsLightBacking(albedo) {
  if (!decalBackingCache.has(albedo)) {
    let weight = 0, brightness = 0;
    const step = 4 * Math.max(1, Math.floor(albedo.length / (4 * 65536)));
    for (let i = 0; i < albedo.length; i += step) {
      const alpha = albedo[i + 3];
      if (alpha < 48) continue;
      weight += alpha;
      brightness += alpha * (0.213 * albedo[i] + 0.715 * albedo[i + 1] + 0.072 * albedo[i + 2]);
    }
    decalBackingCache.set(albedo, weight > 0 && brightness < 105 * weight);
  }
  return decalBackingCache.get(albedo);
}
function setMeshBackdrop(live, sky, capture, post) {
  if (sky) post.transparent = true;
  if (capture) return;
  const light = !sky && !live.wallPreview && genActive && projectGenerator().type === "decal" && !isScene(meshState.type) &&
    ["lit", "unlit"].includes(meshState.mode) && needsLightBacking(live.albedo);
  const stage = $("meshCanvas").parentElement;
  if (light) {
    stage.style.background = "#b7b6b1";
    post.transparent = true;
  } else if (stage.style.background) stage.style.removeProperty("background");
}
function renderPostOptions(capture) {
  if(capture?.bake)return {...capture.bake.post};
  const post = getPostSettings();
  if (capture) {
    post.grainFrame = 0;
    post.transparent = capture.transparent;
    post.walk = true;
    post.background = hexRGB(capture.color).map((value) => value / 255);
  }
  return post;
}

function drawSoftwareMesh(capture = null) {
  const canvas = capture ? exportCanvas(capture.width, capture.height) : $("meshSoftCanvas");
  const bake=capture?.bake,mode=bake?"lit":meshState.mode;
  const live = bake?.live || viewportMaterial(capture);
  if (!live) return;
  if (!capture) {
    $("meshCanvas").hidden = true;
    canvas.hidden = false;
    $("meshFallback").hidden = true;
  }
  const rect = canvas.getBoundingClientRect();
  if (!capture && (!rect.width || !rect.height)) return;
  const s = Math.min(1, (meshState.cameraMode === "walk" ? 400 : 480) / Math.max(rect.width, rect.height)),
    w = capture?.width ?? Math.max(1, Math.round(rect.width * s)),
    h = capture?.height ?? Math.max(1, Math.round(rect.height * s));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const mats = sceneMaterials(live),
    mesh = bake?.mesh || getDisplacedGeometry(mats),
    camera = bake?.camera || cameraProjection(mesh, w, h, capture?.camera),
    { eye, mvp } = camera,
    light = bake?.light || currentLighting(capture),
    visibility = getVisibility(mesh, light, !capture && lightingSettle),
    sky = paintSkybox(camera, w, h, light, capture),
    clipped = !bake && meshState.cameraMode === "walk" ? clipSoftwareMesh(mesh, mvp, visibility) : { mesh, visibility };
  if (light.sun && ["lit","geometry"].includes(mode))
    light.sunTree = softwareSunTree(mesh,eye);
  const post = renderPostOptions(capture),
    usePost =
      (capture ? capture.post : !bypassPost) &&
      (mode === "lit" || mode === "unlit") &&
      postEnabled(post),
    ctx = canvas.getContext("2d"),
    sceneRange = usePost && (post.bloom || (light.atlas && post.tone)) ? 2 : 1,
    pixels = rasterizeMaterial(
      clipped.mesh,
      mvp,
      eye,
      light,
      bake?1:meshState.repeat,
      mode,
      mats,
      w,
      h,
      !bake && meshState.wire,
      clipped.visibility,
      sceneRange,
      false,
      camera.orthoDirection,
      !!(usePost && post.bloom),
      bake,
    );
  setMeshBackdrop(live, sky, capture, post);
  if (sky && usePost) {
    ctx.drawImage(sky, 0, 0, w, h);
    const background = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i+3] / 255;
      for (let c = 0; c < 3; c++)
        pixels[i+c] = mix(background[i+c] / sceneRange, pixels[i+c], alpha);
      pixels[i+3] = 255;
    }
  }
  if (capture) {
    if (usePost) applyScreenEffects(pixels, w, h, post, sceneRange);
    if (sky && !usePost) {
      const foreground = exportCanvas(w, h);
      foreground.getContext("2d").putImageData(new ImageData(pixels, w, h), 0, 0);
      ctx.drawImage(sky, 0, 0, w, h);
      ctx.drawImage(foreground, 0, 0);
      return canvas;
    }
    ctx.putImageData(new ImageData(pixels, w, h), 0, 0);
    return canvas;
  }
  if (usePost) {
    const replay = post.grainAnimated && post.grain ? {} : null;
    applyScreenEffects(pixels, w, h, post, sceneRange, replay);
    postReplay = replay
      ? (p) => {
          replaySoftwareGrain(pixels, w, h, p, replay.base);
          ctx.putImageData(new ImageData(pixels, w, h), 0, 0);
        }
      : null;
    startPostAnimation();
  } else postReplay = null;
  ctx.putImageData(new ImageData(pixels, w, h), 0, 0);
  rememberPreviewFrame(canvas);
  $("previewStatus").textContent = "3D · standard";
}
