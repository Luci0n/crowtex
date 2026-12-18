"use strict";

const cameraAxes = {
  px: { vector: [1, 0, 0], yaw: Math.PI / 2, pitch: 0, name: "Right" },
  nx: { vector: [-1, 0, 0], yaw: -Math.PI / 2, pitch: 0, name: "Left" },
  py: { vector: [0, 1, 0], yaw: 0, pitch: Math.PI / 2, name: "Top" },
  ny: { vector: [0, -1, 0], yaw: 0, pitch: -Math.PI / 2, name: "Bottom" },
  pz: { vector: [0, 0, 1], yaw: 0, pitch: 0, name: "Front" },
  nz: { vector: [0, 0, -1], yaw: Math.PI, pitch: 0, name: "Back" },
};

// Viewport shortcuts reuse the inspector's inputs and their normal event paths.
let viewTool = "orbit",
  panOffset = [0, 0, 0],
  bypassPost = false,
  cameraTween = 0;
function movePivot(dx, dy, stage, scale = meshState.distance) {
  const w = stage.clientWidth,
    h = stage.clientHeight;
  const perPixel =
    meshState.projection === "orthographic"
      ? (2 * scale * Math.tan(Math.PI / 6)) / Math.min(w, h)
      : (2 * scale * Math.tan((meshState.fov * Math.PI) / 360)) / h;
  const axes = lookAt(currentCamera(), orbitTarget(), meshState.yaw);
  panOffset = panOffset.map((v, i) => v + perPixel * (dy * axes[i * 4 + 1] - dx * axes[i * 4]));
}
function focusZoom(stage, x, y, distance) {
  const rect = stage.getBoundingClientRect(),
    next = clampOrbitZoom(distance);
  movePivot(x - rect.left - rect.width / 2, y - rect.top - rect.height / 2, stage, next - meshState.distance);
  meshState.distance = next;
}
function easeCamera(yaw, pitch) {
  cancelAnimationFrame(cameraTween);
  const from = meshState.yaw,
    tilt = meshState.pitch,
    delta = Math.atan2(Math.sin(yaw - from), Math.cos(yaw - from)),
    start = performance.now();
  function tick(now) {
    const t = previewMotion.matches ? 1 : clamp((now - start) / 220, 0, 1),
      k = t * t * (3 - 2 * t);
    meshState.yaw = from + delta * k;
    meshState.pitch = tilt + (pitch - tilt) * k;
    drawMesh();
    if (t < 1) cameraTween = requestAnimationFrame(tick);
  }
  tick(start);
}
function initViewportTools(stage) {
  const dock = $("cameraStepTools"),
    nav = $("cameraNavigation"),
    bar = $("meshToolbar");
  function button(id, title, path) {
    const b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.title = title;
    b.setAttribute("aria-label", title);
    b.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
    return b;
  }
  function rule() {
    const el = document.createElement("span");
    el.className = "dock-rule";
    return el;
  }
  const lens = document.createElement("div");
  lens.className = "lens-row";
  nav.prepend(lens);
  lens.append($("meshProjection"));
  const fov = button("quickLens", "Camera settings", "");
  lens.append(fov);
  const geometry = button(
    "quickGeometry",
    "Geometry",
    "M12 2 2.8 7v10l9.2 5 9.2-5V7L12 2Zm0 20V12m-9.2-5 9.2 5 9.2-5",
  );
  const shading = button(
    "quickShading",
    "Shading and wireframe",
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 3v18m0-5 7-9m-7 3 4-5m-2 15 7-9",
  );
  const lighting = button(
    "quickLighting",
    "Environment and lighting · Alt + drag to rotate reflections",
    "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  );
  bar.prepend(geometry, shading, lighting, rule());
  const tools = [
    button("orbit", "Orbit", "M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM6 8C1 11 1 17 11 17s14-7 6-10m-1-2 1 3 3-1"),
    button(
      "pan",
      "Pan · middle mouse drag",
      "M12 2v20M2 12h20M8 6l4-4 4 4m-8 12 4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4",
    ),
    button("toolZoom", "Zoom · drag up or down", "M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-2 4 7 7M7 10h6m-3-3v6"),
  ];
  function choose(id) {
    stage.dataset.tool = viewTool = id === "toolZoom" ? "zoom" : id;
    for (const b of tools) b.setAttribute("aria-pressed", String(b.id === id));
  }
  for (const b of tools) b.onclick = () => choose(b.id);
  choose("orbit");
  const fit = button("viewFit", "Frame object (F)", "M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M8 9h8v6H8z");
  const reset = button("viewReset", "Reset camera", "M3 10a9 9 0 1 1 2 8M3 4v6h6");
  const rotate = button(
    "viewRotate",
    "Rotation steps",
    "M3 11a9 9 0 0 1 15-6l2 3m0-5v5h-5M21 13a9 9 0 0 1-15 6l-2-3m0 5v-5h5",
  );
  rotate.onclick = () => rotate.setAttribute("aria-expanded", String(dock.classList.toggle("steps-open")));
  dock.prepend(...tools, rule(), rotate);
  dock.append(rule(), fit, reset);
  reset.onclick = () => {
    stopCameraSpin();
    choose("orbit");
    resetCamera();
  };
  fit.onclick = () => {
    const yaw = meshState.yaw,
      pitch = meshState.pitch;
    resetCamera(false);
    Object.assign(meshState, { yaw, pitch });
    if (meshState.projection === "perspective")
      meshState.distance = clampOrbitZoom(
        (meshState.distance * Math.tan(Math.PI / 6)) /
          Math.tan((meshState.fov * Math.PI) / 360) /
          Math.min(1, stage.clientWidth / stage.clientHeight),
      );
    drawMesh();
  };
  $("axisGizmo").ondblclick = reset.onclick;
  const sheet = document.createElement("div");
  sheet.className = "quick-sheet";
  sheet.hidden = true;
  stage.append(sheet);
  let owner = null;
  function close() {
    owner?.setAttribute("aria-expanded", "false");
    owner = null;
    sheet.hidden = true;
    sheet.replaceChildren();
  }
  function field(id, name) {
    if ((id==="animateMaterial" || id==="motionSpeed" || id==="motionQuality") && $("materialMotion").hidden) return;
    if (["skyPower","skyBlur"].includes(id) && $("skyboxPreset").value === "studio") return;
    const source = $(id),
      label = document.createElement("label"),
      input = source.cloneNode(true),
      value = document.createElement("output");
    input.removeAttribute("id");
    input.removeAttribute("aria-valuetext");
    input.dataset.source = id;
    input.value = source.value;
    input.checked = source.checked;
    if (id === "skyBlur") label.hidden = !$("showSkybox").checked;
    label.append(name);
    if (input.type === "range") {
      label.append(value);
      value.textContent = input.value + ($(id + "Out")?.textContent.endsWith("°") ? "°" : "%");
    }
    label.append(input);
    sheet.append(label);
    const event = ["meshSelect", "previewMode", "lightPreset"].includes(id) ? "change" : "input";
    input.addEventListener(event, () => {
      if (source.type === "checkbox") source.checked = input.checked;
      else source.value = input.value;
      source.dispatchEvent(new Event(event, { bubbles: true }));
      if (input.type === "range") value.textContent = $(id + "Out")?.textContent || input.value;
      if (id === "showSkybox") {
        const blur = sheet.querySelector('[data-source="skyBlur"]');
        if (blur) blur.parentElement.hidden = !source.checked;
      }
      if (input.tagName === "SELECT" && id !== "previewMode") close();
    });
  }
  function menu(b, items) {
    b.setAttribute("aria-expanded", "false");
    b.onclick = () => {
      const open = owner !== b;
      close();
      if (!open) return;
      owner = b;
      b.setAttribute("aria-expanded", "true");
      sheet.dataset.side = b === fov ? "left" : "right";
      const fields =
        b === shading && stage.clientWidth <= 395
          ? [["meshSelect", "Geometry"], ...motionFields, ...items, ["skyboxPreset", "Environment"], ["showSkybox", "Show background"],
             ["skyBlur", "Background blur"], ["reflectionYaw", "Rotation"]]
          : items;
      for (const [id, name] of fields)
        if (id !== "meshFov" || meshState.projection === "perspective") field(id, name);
      sheet.hidden = false;
      revealUI(sheet, 0.1, -6);
    };
  }
  const motionFields = [["animateMaterial","Animate material"],["motionSpeed","Playback speed"],["motionQuality","Playback quality"]];
  menu(geometry, [["meshSelect", "Geometry"], ...motionFields]);
  menu(shading, [
    ["previewMode", "Shading"],
    ["meshWire", "Wireframe"],
  ]);
  menu(lighting, [
    ["skyboxPreset", "Environment"],
    ["showSkybox", "Show background"],
    ["skyPower", "HDR sky lighting"],
    ["skyBlur", "Background blur"],
    ["reflectionYaw", "Rotation"],
    ["studioReflections", "Reflection strength"],
    ["lightPreset", "Lighting"],
  ]);
  menu(fov, [
    ["meshFov", "Field of view"],
    ["meshProjection", "Projection"],
  ]);
  document.addEventListener("pointerdown", (ev) => {
    if (!sheet.contains(ev.target) && !owner?.contains(ev.target)) close();
  });
  stage.addEventListener("dblclick", (ev) => {
    if (ev.target.tagName !== "CANVAS" || meshState.cameraMode !== "orbit") return;
    movePivot(
      ev.clientX - stage.getBoundingClientRect().left - stage.clientWidth / 2,
      ev.clientY - stage.getBoundingClientRect().top - stage.clientHeight / 2,
      stage,
      -meshState.distance,
    );
    meshState.distance = clampOrbitZoom(meshState.distance * 0.58);
    drawMesh();
  });
  function release() {
    stage.classList.remove("hide-tools");
    if (bypassPost) {
      bypassPost = false;
      drawMesh();
    }
  }
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") close();
    if (
      ev.defaultPrevented ||
      ev.ctrlKey ||
      ev.metaKey ||
      ev.altKey ||
      $("previews").dataset.view !== "three" ||
      meshState.cameraMode !== "orbit" ||
      document.querySelector("dialog[open]") ||
      ev.target.closest("input,textarea,select,[contenteditable],button:focus-visible")
    )
      return;
    if (!["Space", "KeyB", "KeyF"].includes(ev.code)) return;
    ev.preventDefault();
    if (ev.repeat) return;
    if (ev.code === "Space") stage.classList.add("hide-tools");
    if (ev.code === "KeyB") {
      bypassPost = true;
      drawMesh();
    }
    if (ev.code === "KeyF") fit.click();
  });
  window.addEventListener("keyup", (ev) => {
    if (ev.code === "Space") stage.classList.remove("hide-tools");
    if (ev.code === "KeyB" && bypassPost) {
      bypassPost = false;
      drawMesh();
    }
  });
  window.addEventListener("blur", release);
  new ResizeObserver(() => {
    close();
    shading.title = stage.clientWidth <= 395 ? "Geometry, shading and environment" : "Shading and wireframe";
    shading.setAttribute("aria-label", shading.title);
  }).observe(stage);
  let timer;
  stage.addEventListener("pointermove", () => {
    stage.classList.remove("viewport-idle");
    clearTimeout(timer);
    if (!previewMotion.matches && !owner) timer = setTimeout(() => stage.classList.add("viewport-idle"), 3200);
  });
}

let cameraToolsKey = "",
  cameraAxisMeshes = null;
function stopCameraSpin() {
  meshState.spin = false;
  $("meshSpin").checked = false;
  if (meshState.frame) {
    cancelAnimationFrame(meshState.frame);
    meshState.frame = 0;
  }
  meshState.last = 0;
}
function snapCameraAxis(axis) {
  const view = cameraAxes[axis];
  if (!view) return;
  stopCameraSpin();
  if (meshState.cameraMode !== "orbit") setCameraMode("orbit");
  meshState.projection = "orthographic";
  easeCamera(view.yaw, view.pitch);
}
function stepCamera(direction) {
  cancelAnimationFrame(cameraTween);
  stopCameraSpin();
  const step = (meshState.angleStep * Math.PI) / 180;
  if (direction === "left") meshState.yaw -= step;
  else if (direction === "right") meshState.yaw += step;
  else if (direction === "up") meshState.pitch = Math.min(Math.PI / 2, meshState.pitch + step);
  else if (direction === "down") meshState.pitch = Math.max(-Math.PI / 2, meshState.pitch - step);
  drawMesh();
}
function syncCameraTools() {
  const lens = $("quickLens");
  if (lens) lens.textContent = meshState.projection === "perspective" ? meshState.fov + "°" : "···";
  if (historyRestoring) return;
  const key = [
    meshState.yaw,
    meshState.pitch,
    meshState.projection,
    meshState.angleStep,
    meshState.cameraMode,
  ].join("|");
  if (key === cameraToolsKey) return;
  cameraToolsKey = key;
  setDisclosure(
    $("meshFovField"),
    meshState.projection === "perspective" && meshState.cameraMode === "orbit",
    true,
    $("meshProjection"),
  );
  $("meshProjection").value = meshState.projection;
  $("meshAngleStep").value = String(meshState.angleStep);
  $("meshSnap").checked = meshState.snap;
  for (const b of document.querySelectorAll("[data-camera-step]"))
    b.title = "Rotate " + b.dataset.cameraStep + " " + meshState.angleStep + "°";
  const cp = Math.cos(meshState.pitch),
    eye = [Math.sin(meshState.yaw) * cp, Math.sin(meshState.pitch), Math.cos(meshState.yaw) * cp],
    view = lookAt(eye, [0,0,0], meshState.yaw),
    gizmo = $("axisGizmo");
  let label = "Orbit";
  const project = (v, scale = 43) => [
    56 + (view[0] * v[0] + view[4] * v[1] + view[8] * v[2]) * scale,
    56 - (view[1] * v[0] + view[5] * v[1] + view[9] * v[2]) * scale,
  ];
  if (!cameraAxisMeshes) {
    cameraAxisMeshes = {};
    const face = (vertices, normal) => ({ vertices, normal });
    for (const [id, axis] of Object.entries(cameraAxes)) {
      const v = axis.vector,
        u = unit(cross(Math.abs(v[1]) > 0.5 ? [0, 0, 1] : [0, 1, 0], v)),
        t = cross(v, u),
        positive = id[0] === "p",
        faces = [],
        at = (z, x, y) => v.map((n, i) => n * z + u[i] * x + t[i] * y);
      const box = (lo, hi, r) => {
        const ring = [
            [-r, -r],
            [r, -r],
            [r, r],
            [-r, r],
          ],
          bottom = ring.map(([x, y]) => at(lo, x, y)),
          top = ring.map(([x, y]) => at(hi, x, y));
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4,
            mid = [(ring[j][0] + ring[k][0]) * 0.5, (ring[j][1] + ring[k][1]) * 0.5],
            normal = unit(u.map((n, i) => n * mid[0] + t[i] * mid[1]));
          faces.push(face([bottom[j], bottom[k], top[k], top[j]], normal));
        }
        faces.push(
          face(
            bottom,
            v.map((n) => -n),
          ),
          face(top, v),
        );
      };
      box(0.15, positive ? 0.66 : 0.67, positive ? 0.027 : 0.022);
      if (positive) {
        const ring = Array.from({ length: 10 }, (_, i) =>
            at(0.61, Math.cos((i * Math.PI) / 5) * 0.12, Math.sin((i * Math.PI) / 5) * 0.12),
          ),
          tip = at(0.98, 0, 0);
        for (let j = 0; j < 10; j++) {
          const a = ring[j],
            b = ring[(j + 1) % 10],
            normal = unit(
              cross(
                b.map((n, i) => n - a[i]),
                tip.map((n, i) => n - a[i]),
              ),
            ),
            radial = a.map((n, i) => n - v[i] * 0.61);
          if (dot(normal, radial) < 0) for (let i = 0; i < 3; i++) normal[i] *= -1;
          faces.push(face([a, b, tip], normal));
        }
        faces.push(
          face(
            ring,
            v.map((n) => -n),
          ),
        );
      } else box(0.62, 0.72, 0.045);
      cameraAxisMeshes[id] = faces;
      const group = gizmo.querySelector('[data-camera-axis="' + id + '"]');
      group.replaceChildren(...faces.map(() => document.createElementNS("http://www.w3.org/2000/svg", "polygon")));
      const hit = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      hit.setAttribute("r", positive ? 11 : 9);
      hit.setAttribute("fill", "transparent");
      hit.setAttribute("data-gizmo-hit", "");
      group.append(hit);
      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.textContent = positive ? id[1].toUpperCase() : "";
      group.append(text);
    }
    const corners = [
        [-1, -1, -1],
        [1, -1, -1],
        [1, 1, -1],
        [-1, 1, -1],
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ],
      indices = {
        px: [1, 2, 6, 5],
        nx: [4, 7, 3, 0],
        py: [3, 7, 6, 2],
        ny: [0, 1, 5, 4],
        pz: [4, 5, 6, 7],
        nz: [1, 0, 3, 2],
      };
    cameraAxisMeshes.center = Object.entries(indices).map(([id, list]) =>
      face(
        list.map((i) => corners[i].map((n) => n * 0.13)),
        cameraAxes[id].vector,
      ),
    );
    $("cameraGizmoCenter").replaceChildren(
      ...cameraAxisMeshes.center.map(() => document.createElementNS("http://www.w3.org/2000/svg", "polygon")),
    );
  }
  const lights = unit([-0.4, 0.7, 1]),
    ordered = [
      ...Object.entries(cameraAxes).map(([id, axis]) => ({ id, depth: dot(eye, axis.vector) })),
      { id: "center", depth: 0 },
    ].sort((a, b) => a.depth - b.depth);
  for (const { id, depth } of ordered) {
    const center = id === "center",
      group = center ? $("cameraGizmoCenter") : gizmo.querySelector('[data-camera-axis="' + id + '"]'),
      polys = group.querySelectorAll("polygon"),
      color = center
        ? [181, 192, 200]
        : id[0] === "n"
          ? [102, 113, 121]
          : id[1] === "x"
            ? [215, 68, 67]
            : id[1] === "y"
              ? [99, 172, 69]
              : [64, 133, 207];
    group.style.display = "";
    if (!center) {
      group.setAttribute("aria-pressed", String(depth > 0.999999));
      if (depth > 0.999999) label = cameraAxes[id].name;
    }
    cameraAxisMeshes[id].forEach((f, i) => {
      const poly = polys[i],
        visible = dot(eye, f.normal) > 0.000001;
      poly.style.display = visible ? "" : "none";
      poly.setAttribute("points", f.vertices.map((v) => project(v).join(",")).join(" "));
      const shade = 0.64 + Math.max(0, dot(f.normal, lights)) * 0.4;
      poly.style.fill = "rgb(" + color.map((n) => Math.round(n * shade)).join(",") + ")";
    });
    if (!center) {
      const axis = cameraAxes[id].vector,
        p = project(axis.map((n) => n * (id[0] === "p" ? 0.85 : 0.67))),
        hit = group.querySelector("circle"),
        text = group.querySelector("text");
      hit.setAttribute("cx", p[0]);
      hit.setAttribute("cy", p[1]);
      const lp = project(axis, 50);
      text.setAttribute("x", lp[0]);
      text.setAttribute("y", lp[1]);
      text.style.fill = id[0] === "p" ? "rgb(" + color.join(",") + ")" : "none";
      if (Math.hypot(lp[0] - 56, lp[1] - 56) < 10) {
        text.setAttribute("x", 56);
        text.setAttribute("y", 42);
      }
    }
    $("gizmoShapes").append(group);
  }
  $("cameraViewName").textContent = label;
  gizmo.dataset.yaw = ((meshState.yaw * 180) / Math.PI).toFixed(3);
  gizmo.dataset.pitch = ((meshState.pitch * 180) / Math.PI).toFixed(3);
  gizmo.setAttribute("aria-label", "Orientation axes · " + label);
}
function orbitTarget(type = meshState.type) {
  return unshiftedTarget(type).map((n, i) => n + panOffset[i]);
}
function unshiftedTarget(type) {
  const def = sceneDefinitions[type];
  if (!def) return [0, 0, 0];
  const [xmin, xmax, zmin, zmax] = def.bounds;
  return [(xmin + xmax) / 2, (def.floor + def.wallTop) / 2, (zmin + zmax) / 2];
}
function currentCamera() {
  if (meshState.cameraMode === "walk" && isScene(meshState.type)) return meshState.walkPos.slice();
  const d = Math.max(meshState.distance, orbitZoomLimits()[0]),
    cp = Math.cos(meshState.pitch),
    pivot = orbitTarget();
  return [
    pivot[0] + Math.sin(meshState.yaw) * cp * d,
    pivot[1] + Math.sin(meshState.pitch) * d,
    pivot[2] + Math.cos(meshState.yaw) * cp * d,
  ];
}
// Fit displaced vertices in camera space. Perspective requires more room
// for near corners than for distant ones, especially on a narrow canvas.
function fittedExportCamera(mesh, aspect, settings) {
  const {yaw,pitch,ortho,fill,fov,crop}=settings;
  const direction=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const basis=lookAt(direction,[0,0,0],yaw);
  const target=unshiftedTarget(meshState.type);
  const tangent=Math.tan(fov*Math.PI/360);
  let halfH=.001,distance=.1,back=0;
  const v=mesh.vertices;
  for(let i=0;i<v.length;i+=11){
    const x=v[i]-target[0],y=v[i+1]-target[1],z=v[i+2]-target[2];
    const u=basis[0]*x+basis[4]*y+basis[8]*z;
    const t=basis[1]*x+basis[5]*y+basis[9]*z;
    const depth=basis[2]*x+basis[6]*y+basis[10]*z;
    const extent=Math.max(Math.abs(u)/aspect,Math.abs(t))/fill;
    halfH=Math.max(halfH,extent);
    distance=Math.max(distance,depth+Math.max(.1,extent/tangent));
    back=Math.min(back,depth);
  }
  const eye=target.map((n,i)=>n+direction[i]*distance);
  const view=lookAt(eye,target,yaw);
  const far=Math.max(60,distance-back+1);
  const projection=ortho ? orthographic(-halfH*aspect,halfH*aspect,-halfH,halfH,.045,far)
    : perspective(fov*Math.PI/180,aspect,.045,far);
  // Zoom in projection space so even extreme crops keep the near plane clear.
  const zoom=(settings.zoom ?? 1)*(crop?.scale ?? 1);
  projection[0]*=zoom;
  projection[5]*=zoom;
  const mvp=matMultiply(projection,view);
  // A transparent cutout can occupy a small, off-center part of a plane.
  // Reframe the projection and rasterize again at the requested resolution.
  if(crop)for(let i=0;i<16;i+=4){
    mvp[i]-=crop.x*mvp[i+3]*crop.scale;
    mvp[i+1]-=crop.y*mvp[i+3]*crop.scale;
  }
  return {eye,mvp,orthoDirection:ortho?direction:null,skyView:view,
    skyWidth:ortho ? .58*aspect/zoom : 1/projection[0],skyHeight:ortho ? .58/zoom : 1/projection[5]};
}
function cameraProjection(mesh, w, h, exportCamera) {
  if(exportCamera)return fittedExportCamera(mesh,w/h,exportCamera);
  const eye = currentCamera(),
    walk = meshState.cameraMode === "walk" && isScene(meshState.type),
    aspect = w / h;
  const target = walk
    ? [
        eye[0] + Math.sin(meshState.walkYaw) * Math.cos(meshState.walkPitch),
        eye[1] + Math.sin(meshState.walkPitch),
        eye[2] + Math.cos(meshState.walkYaw) * Math.cos(meshState.walkPitch),
      ]
    : orbitTarget();
  const view = lookAt(eye, target, walk ? undefined : meshState.yaw),
    closeZoom = walk ? 1 : Math.max(1, orbitZoomLimits()[0] / meshState.distance);
  const radians = Math.PI / 180;
  let projection;
  if (!walk && meshState.projection === "orthographic") {
    const halfH = (meshState.distance * Math.tan(30 * radians)) / Math.min(aspect, 1);
    projection = orthographic(-halfH * aspect, halfH * aspect, -halfH, halfH, 0.045, 60);
  } else {
    const verticalFov = walk
      ? Math.min(100 * radians, Math.max(68 * radians, 2 * Math.atan(Math.tan(35 * radians) / aspect)))
      : meshState.fov * radians;
    projection = perspective(2 * Math.atan(Math.tan(verticalFov / 2) / closeZoom), aspect, 0.045, 60);
  }
  const ortho = !walk && meshState.projection === "orthographic";
  return {
    eye,
    mvp: matMultiply(projection, view),
    orthoDirection: ortho ? [view[2], view[6], view[10]] : null,
    skyView: view,
    skyWidth: ortho ? (0.58 * aspect) / closeZoom : 1 / projection[0],
    skyHeight: ortho ? 0.58 / closeZoom : 1 / projection[5],
  };
}
// Bilinear panorama lookup without allocating per-pixel vectors. Longitude wraps
// through the join, while latitude clamps at the poles.
function backgroundSampler(pixels, level) {
  const src = skyMip(pixels, level), w = skyDimensions(pixels)[0] >> level, h = w >> 1;
  return (u, v, dst, i, blend) => {
    const x = u * w - .5, y = clamp(v * h - .5, 0, h - 1);
    const ix = Math.floor(x), iy = Math.floor(y), dx = x - ix, dy = y - iy;
    const a = (iy * w + (ix & (w - 1))) * 4, b = (iy * w + ((ix + 1) & (w - 1))) * 4;
    const stride = iy === h - 1 ? 0 : w * 4;
    for (let c = 0; c < 3; c++) {
      const value = mix(mix(src[a+c], src[b+c], dx), mix(src[a+stride+c], src[b+stride+c], dx), dy);
      dst[i+c] = mix(dst[i+c], value, blend);
    }
  };
}
// Keep the panorama resident on the GPU. The separate sky canvas also
// participates in material transitions, so preserve its last rendered frame.
let skyProjector;
function createSkyProjector(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha:false, depth:false, antialias:false, preserveDrawingBuffer:true,
  });
  if (!gl) return null;
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, `#version 300 es
    uniform mat3 axes;
    out vec3 ray;
    void main(){
      vec2 p = gl_VertexID == 0 ? vec2(-1,-1) : gl_VertexID == 1 ? vec2(3,-1) : vec2(-1,3);
      ray = axes * vec3(p, -1.);
      gl_Position = vec4(p,0.,1.);
    }`);
  attach(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform sampler2D panorama;
    uniform float blurLevel;
    in vec3 ray;
    out vec4 color;
    void main(){
      vec3 d=normalize(ray);
      vec2 uv=vec2(atan(d.x,d.z)/6.28318530718+.5, acos(clamp(d.y,-1.,1.))/3.14159265359);
      color=vec4(textureLod(panorama,uv,blurLevel).rgb,1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const axes = gl.getUniformLocation(program,"axes"), blur = gl.getUniformLocation(program,"blurLevel");
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  let source;
  return (pixels, lod, camera, right, up, back) => {
    if (source !== pixels) {
      const [w,h] = skyDimensions(pixels);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      gl.generateMipmap(gl.TEXTURE_2D);
      source = pixels;
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniformMatrix3fv(axes,false,[...right.map(x=>x*camera.skyWidth),...up.map(x=>x*camera.skyHeight),...back]);
    gl.uniform1f(blur,lod);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}
function useSoftwareSky(canvas) {
  skyProjector = null;
  const replacement = canvas.cloneNode(false);
  delete replacement.dataset.frame;
  canvas.replaceWith(replacement);
  requestAnimationFrame(() => drawMesh());
  return replacement;
}
function paintSkybox(camera, w, h, light, capture) {
  const preview = $("meshSkybox"),
    visible = !!light.environment && (capture ? capture.skybox : $("showSkybox").checked);
  if (!capture) preview.hidden = !visible;
  if (!visible) return null;
  const out = capture ? exportCanvas(1, 1) : preview,
    blur = +$("skyBlur").value / 100,
    size = skyDimensions(light.environment)[0],
    limit = capture ? 1200 : 480,
    s = Math.min(1, limit / Math.max(w, h));
  const width = Math.max(1, Math.round(w * s)),
    height = Math.max(1, Math.round(h * s));
  if (out.width !== width || out.height !== height) {
    out.width = width;
    out.height = height;
  }
  const frame = camera.skyView,
    rotation = light.environmentRotation;
  const key = [
    light.skybox, size, blur,
    width,
    height,
    camera.skyWidth,
    camera.skyHeight,
    ...rotation,
    ...frame.slice(0, 12),
  ].join(",");
  if (!capture && preview.dataset.frame === key) return out;
  // Mip footprints double at every level. Map the slider to a blur radius
  // first so small adjustments have a visible effect throughout its range.
  const lod = Math.log2(1 + (size / 2048) * 100 * blur ** 1.8);
  const axis = index => rotateEnvironment(frame[index], frame[index+4], frame[index+8], rotation);
  const right = axis(0), up = axis(1), back = axis(2);
  if (!capture && skyProjector !== null) {
    try {
      if (!skyProjector) {
        skyProjector = createSkyProjector(out);
        if (skyProjector) out.addEventListener("webglcontextlost", () => useSoftwareSky(out), {once:true});
      }
      if (skyProjector) {
        skyProjector(light.environment,lod,camera,right,up,back);
        preview.dataset.frame = key;
        return out;
      }
    } catch (error) {
      console.warn("Using software sky projection",error);
      useSoftwareSky(out);
      return paintSkybox(camera,w,h,light,capture);
    }
  }
  const image = out.getContext("2d").createImageData(width, height);
  const sample = backgroundSampler(light.environment, Math.floor(lod));
  const softer = frac(lod) ? backgroundSampler(light.environment, Math.ceil(lod)) : null;
  for (let y = 0; y < height; y++) {
    const v = (1 - ((y + .5) * 2) / height) * camera.skyHeight;
    const rx = v * up[0] - back[0], ry = v * up[1] - back[1], rz = v * up[2] - back[2];
    for (let x = 0; x < width; x++) {
      const u = (((x + .5) * 2) / width - 1) * camera.skyWidth;
      const lon = Math.atan2(rx + u * right[0], rz + u * right[2]) / (2 * Math.PI) + .5;
      const lat = Math.acos(clamp((ry + u * right[1]) / Math.sqrt(1 + u*u + v*v), -1, 1)) / Math.PI;
      const i = 4 * (y * width + x);
      sample(lon, lat, image.data, i, 1);
      if (softer) softer(lon, lat, image.data, i, frac(lod));
      image.data[i+3] = 255;
    }
  }
  out.getContext("2d").putImageData(image, 0, 0);
  if (!capture) preview.dataset.frame = key;
  return out;
}
function orbitZoomLimits() {
  const def = sceneDefinitions[meshState.type];
  if (!def) return [2.25, 9];
  const [xmin, xmax, zmin, zmax] = def.bounds,
    r = Math.hypot((xmax - xmin) / 2, (def.wallTop - def.floor) / 2, (zmax - zmin) / 2);
  return [r + 0.45, def.distance * 2.2];
}
function clampOrbitZoom(value) {
  const [lo, hi] = orbitZoomLimits();
  return clamp(value, lo / 5, hi);
}
function sceneGroupVisible(group, eye) {
  if (meshState.cameraMode === "walk" || !isScene(meshState.type)) return true;
  if (group.orbitHidden || group.ceilingFixture) return false;
  const [xmin, xmax, zmin, zmax] = sceneDefinitions[meshState.type].bounds;
  if (group.wallMount === "back") return eye[2] > zmin;
  if (group.wallMount === "front") return eye[2] < zmax;
  if (group.wallMount === "left") return eye[0] > xmin;
  if (group.wallMount === "right") return eye[0] < xmax;
  return true;
}
function clearJoystick() {
  meshState.joy = [0, 0];
  const thumb = $("stickThumb");
  if (thumb) thumb.style.transform = "translate(0,0)";
}
let meshFullscreenActive = false,
  meshFullscreenAnchor = null,
  nativeMeshFullscreen = false;
let walkLookFallback = false,
  walkLookFrame = 0,
  walkLockPending = false;
function desktopWalk() {
  return matchMedia("(hover: hover) and (pointer: fine)").matches;
}
function walkLookTarget() {
  return $("meshCanvas").parentElement;
}
function syncWalkLookHint() {
  const locked = document.pointerLockElement === walkLookTarget(),
    text = !desktopWalk()
      ? "Drag to look · Use joystick"
      : locked
        ? "WASD · Mouse look · Esc to release"
        : walkLookFallback
          ? "WASD · Move mouse to look · Esc to release"
          : "Click viewport to capture mouse · WASD";
  $("walkTip").textContent = text;
  walkLookTarget().style.cursor = locked || walkLookFallback ? "none" : "";
}
function stopMouseLook() {
  walkLockPending = false;
  walkLookFallback = false;
  meshState.activePointers.clear();
  meshState.walkKeys.clear();
  if (document.pointerLockElement === walkLookTarget()) document.exitPointerLock?.();
  syncWalkLookHint();
}
function captureWalkMouse() {
  if (
    meshState.cameraMode !== "walk" ||
    document.pointerLockElement === walkLookTarget() ||
    walkLockPending ||
    walkLookFallback
  )
    return;
  const target = walkLookTarget(),
    fallback = () => {
      walkLockPending = false;
      if (meshState.cameraMode === "walk") {
        walkLookFallback = true;
        syncWalkLookHint();
      }
    };
  if (!target.requestPointerLock) {
    fallback();
    return;
  }
  try {
    walkLockPending = true;
    const result = target.requestPointerLock();
    if (result && typeof result.catch === "function") result.catch(fallback);
  } catch {
    fallback();
  }
}
function applyMouseLook(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
  meshState.walkYaw -= clamp(dx, -160, 160) * 0.0026;
  meshState.walkPitch = clamp(meshState.walkPitch - clamp(dy, -160, 160) * 0.0026, -1.3, 1.3);
  if (!walkLookFrame)
    walkLookFrame = requestAnimationFrame(() => {
      walkLookFrame = 0;
      if (meshState.cameraMode === "walk") drawMesh();
    });
}

function updateMeshViewport() {
  if (meshFullscreenActive) {
    const h = window.visualViewport?.height || window.innerHeight;
    document.body.style.setProperty("--mesh-vh", Math.round(h) + "px");
    requestAnimationFrame(drawMesh);
  }
}
function enterMeshFullscreen(native = true) {
  if (meshFullscreenActive) return;
  const pane = $("meshPane");
  meshFullscreenAnchor = document.createComment("mesh viewport");
  pane.before(meshFullscreenAnchor);
  document.body.append(pane);
  meshFullscreenActive = true;
  document.body.classList.add("mesh-fullscreen");
  $("meshFullscreen").setAttribute("aria-label", "Exit fullscreen 3D preview");
  $("meshFullscreen").title = "Exit fullscreen";
  $("meshFullscreen").querySelector("span").textContent = "Exit fullscreen";
  updateMeshViewport();
  if (native && pane.requestFullscreen && !document.fullscreenElement) {
    pane
      .requestFullscreen()
      .then(() => {
        nativeMeshFullscreen = true;
        updateMeshViewport();
      })
      .catch(() => {
        /* CSS fullscreen remains active */
      });
  }
}
function exitMeshFullscreen() {
  if (!meshFullscreenActive) return;
  meshFullscreenActive = false;
  nativeMeshFullscreen = false;
  document.body.classList.remove("mesh-fullscreen");
  document.body.style.removeProperty("--mesh-vh");
  if (document.fullscreenElement === $("meshPane")) document.exitFullscreen().catch(() => {});
  if (meshFullscreenAnchor) {
    meshFullscreenAnchor.replaceWith($("meshPane"));
    meshFullscreenAnchor = null;
  }
  $("meshFullscreen").setAttribute("aria-label", "Fullscreen 3D preview");
  $("meshFullscreen").title = "Fullscreen 3D preview";
  $("meshFullscreen").querySelector("span").textContent = "Fullscreen";
  requestAnimationFrame(drawMesh);
}
function resetWalk() {
  const d = sceneDefinitions[meshState.type];
  if (!d) return;
  meshState.walkPos = d.spawn.slice();
  meshState.walkYaw = d.yaw;
  meshState.walkPitch = 0;
  meshState.walkKeys.clear();
  clearJoystick();
  drawMesh();
}
function setCameraMode(mode) {
  meshState.cameraMode = mode === "walk" && isScene(meshState.type) ? "walk" : "orbit";
  $("cameraMode").value = meshState.cameraMode;
  $("cameraOrbit").setAttribute("aria-pressed", String(meshState.cameraMode === "orbit"));
  $("cameraWalk").setAttribute("aria-pressed", String(meshState.cameraMode === "walk"));
  const walk = meshState.cameraMode === "walk";
  $("walkHUD").hidden = !walk;
  $("meshHint").hidden = walk;
  document.body.classList.toggle("walk-active", walk);
  $("meshSpin").disabled = walk;
  if (walk) {
    meshState.spin = false;
    $("meshSpin").checked = false;
    document.activeElement?.blur();
    resetWalk();
    enterMeshFullscreen(!desktopWalk());
    syncWalkLookHint();
  } else {
    stopMouseLook();
    meshState.walkKeys.clear();
    clearJoystick();
    if (meshFullscreenActive) exitMeshFullscreen();
    drawMesh();
  }
  requestAnimationFrame(drawMesh);
}
function canWalk(x, z, def) {
  const [xmin, xmax, zmin, zmax] = def.bounds,
    r = 0.19;
  if (x < xmin + r || x > xmax - r || z < zmin + r || z > zmax - r) return false;
  for (const [x0, x1, z0, z1] of [...def.obstacles, ...propBounds(def)])
    if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) return false;
  return true;
}
function walkStep(position, yaw, keys, dt, def, joy = [0, 0]) {
  let f = Number(keys.has("forward")) - Number(keys.has("back")) - joy[1],
    r = Number(keys.has("right")) - Number(keys.has("left")) + joy[0];
  const len = Math.max(1, Math.hypot(f, r)),
    speed = (1.8 * dt) / len,
    dx = (Math.sin(yaw) * f - Math.cos(yaw) * r) * speed,
    dz = (Math.cos(yaw) * f + Math.sin(yaw) * r) * speed,
    p = position.slice(),
    steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.055));
  for (let i = 0; i < steps; i++) {
    if (canWalk(p[0] + dx / steps, p[2], def)) p[0] += dx / steps;
    if (canWalk(p[0], p[2] + dz / steps, def)) p[2] += dz / steps;
  }
  return p;
}
function walkLoop(time) {
  meshState.walkFrame = 0;
  if (
    meshState.cameraMode !== "walk" ||
    $("previews").dataset.view !== "three" ||
    (!meshState.walkKeys.size && Math.hypot(...meshState.joy) < 0.04)
  ) {
    meshState.walkLast = 0;
    return;
  }
  const dt = meshState.walkLast ? Math.min(0.12, (time - meshState.walkLast) / 1000) : 0.016;
  meshState.walkLast = time;
  const def = sceneDefinitions[meshState.type];
  if (!def) return;
  meshState.walkPos = walkStep(meshState.walkPos, meshState.walkYaw, meshState.walkKeys, dt, def, meshState.joy);
  drawMesh();
  meshState.walkFrame = requestAnimationFrame(walkLoop);
}
function startWalking() {
  if (meshState.cameraMode === "walk" && !meshState.walkFrame) {
    meshState.walkLast = 0;
    meshState.walkFrame = requestAnimationFrame(walkLoop);
  }
}
function initWalkControls() {
  $("cameraMode").addEventListener("change", () => setCameraMode($("cameraMode").value));
  $("cameraOrbit").addEventListener("click", () => setCameraMode("orbit"));
  $("cameraWalk").addEventListener("click", () => setCameraMode("walk"));
  $("walkExit").addEventListener("click", () => setCameraMode("orbit"));
  $("meshFullscreen").addEventListener("click", () => {
    if (meshFullscreenActive) exitMeshFullscreen();
    else enterMeshFullscreen(true);
  });
  document.addEventListener("fullscreenchange", () => {
    if (nativeMeshFullscreen && !document.fullscreenElement) {
      if (meshState.cameraMode === "walk") setCameraMode("orbit");
      else exitMeshFullscreen();
    } else updateMeshViewport();
  });
  window.addEventListener("resize", updateMeshViewport);
  window.visualViewport?.addEventListener("resize", updateMeshViewport);
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && meshFullscreenActive && meshState.cameraMode !== "walk") exitMeshFullscreen();
  });
  const keymap = {
    w: "forward",
    arrowup: "forward",
    s: "back",
    arrowdown: "back",
    a: "left",
    arrowleft: "left",
    d: "right",
    arrowright: "right",
  };
  window.addEventListener("keydown", (ev) => {
    if (meshState.cameraMode !== "walk" || $("previews").dataset.view !== "three") return;
    if (ev.key === "Escape") {
      if (document.pointerLockElement === walkLookTarget() || walkLookFallback || walkLockPending) {
        stopMouseLook();
        return;
      }
      setCameraMode("orbit");
      return;
    }
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
    const action = keymap[ev.key.toLowerCase()];
    if (!action) return;
    ev.preventDefault();
    meshState.walkKeys.add(action);
    startWalking();
  });
  window.addEventListener("keyup", (ev) => {
    const action = keymap[ev.key.toLowerCase()];
    if (action) meshState.walkKeys.delete(action);
  });
  window.addEventListener("blur", () => {
    meshState.walkKeys.clear();
    clearJoystick();
    if (walkLookFallback) stopMouseLook();
  });
  const stick = $("walkStick"),
    thumb = $("stickThumb");
  let pointer = null;
  function move(ev) {
    const rect = stick.getBoundingClientRect(),
      radius = rect.width * 0.34,
      x = ev.clientX - (rect.left + rect.width / 2),
      y = ev.clientY - (rect.top + rect.height / 2),
      len = Math.hypot(x, y),
      max = Math.max(radius, len),
      nx = x / max,
      ny = y / max,
      mag = Math.hypot(nx, ny),
      dead = 0.12,
      scaled = mag < dead ? 0 : (mag - dead) / (1 - dead);
    meshState.joy = mag ? [(nx / mag) * scaled, (ny / mag) * scaled] : [0, 0];
    thumb.style.transform = "translate(" + nx * radius + "px," + ny * radius + "px)";
    startWalking();
  }
  stick.addEventListener("pointerdown", (ev) => {
    if (pointer !== null) return;
    ev.stopPropagation();
    ev.preventDefault();
    document.activeElement?.blur();
    pointer = ev.pointerId;
    stick.setPointerCapture(pointer);
    move(ev);
  });
  stick.addEventListener("pointermove", (ev) => {
    if (ev.pointerId === pointer) {
      ev.stopPropagation();
      ev.preventDefault();
      move(ev);
    }
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    stick.addEventListener(type, (ev) => {
      if (ev.pointerId === pointer) {
        ev.stopPropagation();
        pointer = null;
        clearJoystick();
      }
    });
}
